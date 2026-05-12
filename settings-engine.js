/**
 * ============================================================
 * AnxietyCore — Settings Engine  (settings-engine.js)
 * ============================================================
 * Production-grade centralized settings context provider.
 *
 * Responsibilities:
 *  1. SettingsContext  — single source of truth for site_settings
 *  2. Realtime sync    — Supabase subscription keeps all tabs in sync
 *  3. Optimistic UI    — instant local update before Supabase confirms
 *  4. App behavior     — wires settings changes to live app gates
 *  5. Admin controls   — replaces p2ToggleSetting with full UX
 *  6. Activity logging — every change logged with who/when/before/after
 *
 * LOAD ORDER: After data.js, access-control.js, before phase2.js
 * Exposes: window.AC_Settings
 * ============================================================
 */
(function (global) {
  'use strict';

  // ── Guard: require data.js ────────────────────────────────
  if (typeof global.AnxietyCoreData === 'undefined') {
    console.error('[settings-engine] AnxietyCoreData not found. Load data.js first.');
    return;
  }

  // ============================================================
  // CONSTANTS
  // ============================================================
  var DEFAULTS = {
    beta_mode:               'false',
    global_override:         'false',
    hide_paywall:            'false',
    hide_pricing:            'false',
    registrations_open:      'true',
    maintenance:             'false',
    tester_limit:            '500',
    trial_days:              '14',
    daily_lesson_limit:      '2',
    ai_access_tier:          '"Core"',
    hide_payment_mentions:   'false',
    enable_premium_after_beta: 'false'
  };

  var TOGGLE_KEYS = [
    'beta_mode', 'global_override', 'hide_paywall',
    'hide_pricing', 'registrations_open', 'maintenance',
    'hide_payment_mentions', 'enable_premium_after_beta'
  ];

  // Debounce delay per key (ms)
  var SAVE_DEBOUNCE_MS = 400;

  // ============================================================
  // SECTION 1 — SETTINGS CONTEXT (in-memory store)
  // ============================================================
  var _store = {
    data:      Object.assign({}, DEFAULTS),  // current settings
    loading:   false,                         // initial fetch in progress
    saving:    {},                            // key → bool (save in progress)
    error:     null,                          // last fetch error
    lastFetch: null,                          // ISO timestamp
    listeners: [],                            // onChange callbacks
    realtimeSub: null                         // Supabase channel
  };

  // Debounce timers per key
  var _debounceTimers = {};

  /** Notify all listeners with current state */
  function _notify(changedKey) {
    _store.listeners.forEach(function (fn) {
      try { fn(Object.assign({}, _store.data), changedKey); } catch (e) {}
    });
  }

  /** Get a setting value (returns string) */
  function get(key) {
    return (_store.data[key] !== undefined) ? _store.data[key] : (DEFAULTS[key] || null);
  }

  /** Get a setting as boolean */
  function getBool(key) {
    var v = get(key);
    return v === 'true' || v === true;
  }

  // ============================================================
  // SECTION 2 — FETCH (initial load)
  // ============================================================
  async function fetchAll() {
    _store.loading = true;
    _store.error   = null;
    _updateAllLoadingUI();

    try {
      var settings = await AnxietyCoreData.getSiteSettings();
      if (settings && typeof settings === 'object') {
        _store.data      = Object.assign(Object.assign({}, DEFAULTS), settings);
        _store.lastFetch = new Date().toISOString();
        _store.error     = null;
        console.log('[AC_Settings] Loaded:', Object.keys(_store.data).length, 'keys');
      }
    } catch (err) {
      _store.error = err && err.message ? err.message : String(err);
      console.error('[AC_Settings] fetchAll error:', _store.error);
    }

    _store.loading = false;
    _notify(null);
    _applyAppBehavior();
    return _store.data;
  }

  // ============================================================
  // SECTION 3 — SAVE (optimistic + debounced)
  // ============================================================

  /**
   * Toggle a boolean setting.
   * Instantly updates UI, debounces the Supabase write.
   */
  async function toggle(key, newBoolValue, callerEl) {
    // Prevent rapid double-clicks
    if (_store.saving[key]) return;

    var oldValue = _store.data[key];
    var newValue = newBoolValue ? 'true' : 'false';

    // ── 1. Optimistic local update ─────────────────────────
    _store.data[key] = newValue;
    _notify(key);
    _applyAppBehavior(key);

    // ── 2. Sync access-control cache immediately ───────────
    if (typeof global.AnxietyCoreAccess !== 'undefined') {
      try { global.AnxietyCoreAccess.getCache().settings[key] = newValue; } catch (e) {}
    }

    // ── 3. Update UI to "saving" state ─────────────────────
    _setToggleUISaving(key, true);

    // ── 4. Debounce the Supabase write ─────────────────────
    if (_debounceTimers[key]) clearTimeout(_debounceTimers[key]);
    _debounceTimers[key] = setTimeout(async function () {
      _store.saving[key] = true;
      var admin = global.currentSupabaseUser || null;

      try {
        // Write to Supabase with updated_by
        var result = await AnxietyCoreData.supabase
          .from('site_settings')
          .upsert({
            key:        key,
            value:      newValue,
            updated_at: new Date().toISOString(),
            updated_by: admin ? admin.id : null
          }, { onConflict: 'key' });

        if (result.error) throw result.error;

        // ── Log activity ───────────────────────────────────
        _logActivity(key, oldValue, newValue, admin);

        // ── Full cache refresh (access-control) ────────────
        if (typeof global.AnxietyCoreAccess !== 'undefined' &&
            typeof global.AnxietyCoreAccess.refreshSettingsCache === 'function') {
          await global.AnxietyCoreAccess.refreshSettingsCache();
        }

        // ── UI feedback: success ───────────────────────────
        _setToggleUISuccess(key, newBoolValue);
        if (typeof global.showToast === 'function') {
          global.showToast(_labelFor(key) + ' → ' + (newBoolValue ? 'ON ✓' : 'OFF ✓'), 'success');
        }

        console.log('[AC_Settings] Saved:', key, '=', newValue);

      } catch (err) {
        // ── Rollback on failure ────────────────────────────
        _store.data[key] = oldValue;
        _notify(key);
        _applyAppBehavior(key);
        if (typeof global.AnxietyCoreAccess !== 'undefined') {
          try { global.AnxietyCoreAccess.getCache().settings[key] = oldValue; } catch (e) {}
        }

        _setToggleUIError(key, getBool(key));
        var errMsg = err && err.message ? err.message : 'Save failed';
        if (typeof global.showToast === 'function') {
          global.showToast('Error saving ' + key + ': ' + errMsg, 'error');
        }
        console.error('[AC_Settings] Save failed for', key, ':', errMsg);
      }

      _store.saving[key] = false;
      _setToggleUISaving(key, false);
    }, SAVE_DEBOUNCE_MS);
  }

  // ============================================================
  // SECTION 4 — REALTIME SUBSCRIPTION
  // Subscribes to site_settings changes and syncs all open tabs
  // ============================================================
  function startRealtimeSync() {
    if (!AnxietyCoreData.supabase) return;
    if (_store.realtimeSub) return; // already subscribed

    try {
      _store.realtimeSub = AnxietyCoreData.supabase
        .channel('ac_site_settings_realtime')
        .on('postgres_changes', {
          event:  '*',
          schema: 'public',
          table:  'site_settings'
        }, function (payload) {
          _handleRealtimeChange(payload);
        })
        .subscribe(function (status) {
          console.log('[AC_Settings] Realtime subscription:', status);
        });
    } catch (err) {
      console.warn('[AC_Settings] Realtime not available:', err);
    }
  }

  function stopRealtimeSync() {
    if (_store.realtimeSub) {
      try { AnxietyCoreData.supabase.removeChannel(_store.realtimeSub); } catch (e) {}
      _store.realtimeSub = null;
    }
  }

  function _handleRealtimeChange(payload) {
    var row = (payload.new || payload.old || {});
    if (!row.key) return;

    var key      = row.key;
    var newValue = (payload.new && payload.new.value !== undefined) ? payload.new.value : null;

    if (newValue === null && payload.eventType === 'DELETE') {
      newValue = DEFAULTS[key] || 'false';
    }

    // Skip if this is our own write (optimistic already applied)
    if (_store.saving[key]) return;

    console.log('[AC_Settings] Realtime update:', key, '=', newValue);

    _store.data[key] = newValue;
    _notify(key);
    _applyAppBehavior(key);

    // Sync access-control cache
    if (typeof global.AnxietyCoreAccess !== 'undefined') {
      try { global.AnxietyCoreAccess.getCache().settings[key] = newValue; } catch (e) {}
    }

    // Refresh toggle UI
    _refreshToggleUI(key);

    // Toast (non-admin: silent. Admin: show sync notice)
    var ac = global.AnxietyCoreAccess;
    if (ac && typeof ac.isAdmin === 'function' && ac.isAdmin()) {
      if (typeof global.showToast === 'function') {
        global.showToast('↻ ' + _labelFor(key) + ' synced from another tab', '');
      }
    }
  }

  // ============================================================
  // SECTION 5 — APP BEHAVIOR WIRING
  // These functions gate the live application based on current settings.
  // Called after every settings change.
  // ============================================================
  function _applyAppBehavior(changedKey) {
    try { _applyMaintenanceMode(); }       catch (e) {}
    try { _applyPricingVisibility(); }     catch (e) {}
    try { _applyPaywallVisibility(); }     catch (e) {}
    try { _applyRegistrationState(); }     catch (e) {}
    try { _applyBetaAccess(); }            catch (e) {}
    try { _applyGlobalOverride(); }        catch (e) {}
    try { _applyPaymentMentions(); }       catch (e) {}
    try { _applyPremiumAfterBeta(); }      catch (e) {}
    // Update trial banner if visible
    try {
      if (typeof global.updateTrialBanner === 'function') global.updateTrialBanner();
    } catch (e) {}
  }

  // ── Hide Payment Mentions ─────────────────────────────────────
  function _applyPaymentMentions() {
    var hide = getBool('hide_payment_mentions') || getBool('beta_mode') || getBool('global_override');
    // Elements with data-payment-mention attribute or class
    document.querySelectorAll('[data-payment-mention], .payment-mention, .billing-copy, .upgrade-copy').forEach(function (el) {
      el.style.display = hide ? 'none' : '';
    });
    // Pricing nav links (if also hide_pricing)
    if (hide) {
      document.querySelectorAll('.nav-links a[onclick*="pricing"]').forEach(function (el) {
        el.style.display = 'none';
      });
    }
  }

  // ── Enable Premium After Beta ─────────────────────────────────
  function _applyPremiumAfterBeta() {
    var enabled = getBool('enable_premium_after_beta');
    if (!enabled) return;
    // When this is turned ON: ensure beta_mode and hide_paywall are OFF
    // (this is a signal to re-enable monetization)
    if (getBool('beta_mode') || getBool('hide_paywall') || getBool('global_override')) {
      // Warn admin — don't auto-toggle, just notify
      if (typeof global.showToast === 'function') {
        global.showToast('⚠️ Premium After Beta enabled — turn off Beta Mode & Hide Paywall to activate billing', 'warning');
      }
    } else {
      // Ensure paywalls are shown
      document.querySelectorAll('[data-paywall], .upgrade-prompt, .trial-limit-banner').forEach(function (el) {
        el.style.display = '';
      });
      if (global._origShowPaywallModal) {
        global.showPaywallModal = global._origShowPaywallModal;
      }
    }
  }

  // ── Maintenance Mode ─────────────────────────────────────────
  function _applyMaintenanceMode() {
    var isOn  = getBool('maintenance');
    var ac    = global.AnxietyCoreAccess;
    var isAdm = ac && typeof ac.isAdmin === 'function' && ac.isAdmin();

    // Ensure maintenance screen exists (inject if not)
    var mainEl = document.getElementById('maintenance-screen');
    if (!mainEl) {
      mainEl = document.createElement('div');
      mainEl.id = 'maintenance-screen';
      mainEl.style.cssText = [
        'position:fixed;inset:0;background:#080808;z-index:99999',
        'display:none;flex-direction:column;align-items:center;justify-content:center',
        'text-align:center;padding:32px;font-family:inherit'
      ].join(';');
      mainEl.innerHTML = ''
        + '<div style="font-size:3rem;margin-bottom:16px">🔧</div>'
        + '<h1 style="font-size:1.8rem;font-weight:800;color:#D4AF37;margin-bottom:12px">We\'ll be right back</h1>'
        + '<p style="color:#888;max-width:420px;line-height:1.7">'
        + 'AnxietyCore is currently undergoing maintenance. '
        + 'We\'re making improvements — check back shortly.</p>'
        + '<p style="color:#444;font-size:0.8rem;margin-top:24px">If you\'re an admin, <a href="#" onclick="AC_Settings._bypassMaintenance()" style="color:#D4AF37">click here to bypass</a>.</p>';
      document.body.appendChild(mainEl);
    }

    if (isOn && !isAdm) {
      mainEl.style.display = 'flex';
      // Freeze scroll
      document.body.style.overflow = 'hidden';
    } else {
      mainEl.style.display = 'none';
      document.body.style.overflow = '';
    }
  }

  // ── Pricing page visibility ───────────────────────────────────
  function _applyPricingVisibility() {
    var hide = getBool('hide_pricing');

    // Nav links to pricing
    document.querySelectorAll('a[onclick*="pricing"], a[href*="pricing"]').forEach(function (el) {
      el.style.display = hide ? 'none' : '';
    });

    // Pricing screen itself
    var pricingEl = document.getElementById('pricing');
    if (pricingEl) {
      // If currently visible and we just hid it, navigate away
      if (hide && pricingEl.classList.contains('active')) {
        if (typeof global.showScreen === 'function') global.showScreen('home');
      }
    }

    // CTAs that push to pricing
    document.querySelectorAll('[data-action="show-pricing"]').forEach(function (el) {
      el.style.display = hide ? 'none' : '';
    });
  }

  // ── Paywall visibility ────────────────────────────────────────
  function _applyPaywallVisibility() {
    var hide = getBool('hide_paywall') || getBool('beta_mode') || getBool('global_override');

    // Patch showPaywallModal globally
    if (!global._origShowPaywallModal && typeof global.showPaywallModal === 'function') {
      global._origShowPaywallModal = global.showPaywallModal;
    }
    if (global._origShowPaywallModal) {
      global.showPaywallModal = hide
        ? function () { /* suppressed */ }
        : global._origShowPaywallModal;
    }

    // Hide any currently open paywall overlays
    if (hide) {
      document.querySelectorAll('.paywall-overlay, [id*="paywall"], [class*="paywall"]').forEach(function (el) {
        el.style.display = 'none';
      });
    }

    // Hide upgrade prompt buttons / banners
    document.querySelectorAll('[data-paywall], .upgrade-prompt, .trial-limit-banner').forEach(function (el) {
      el.style.display = hide ? 'none' : '';
    });
  }

  // ── Registration state ────────────────────────────────────────
  function _applyRegistrationState() {
    var open = getBool('registrations_open');

    // Find register tab / form
    var registerTab = document.querySelector('[onclick*="switchAuthTab"][onclick*="register"]');
    var registerForm = document.getElementById('registerForm');
    var signupBtns   = document.querySelectorAll('[onclick*="doRegister"], [onclick*="openAuth"]');

    if (!open) {
      // Show closed message if register form is active
      if (registerForm) {
        var closedMsg = document.getElementById('ac-reg-closed-msg');
        if (!closedMsg) {
          closedMsg = document.createElement('div');
          closedMsg.id = 'ac-reg-closed-msg';
          closedMsg.style.cssText = 'padding:16px;background:rgba(255,107,107,0.08);border:1px solid rgba(255,107,107,0.2);border-radius:10px;color:#ff6b6b;font-size:0.85rem;text-align:center;margin-bottom:12px;';
          closedMsg.innerHTML = '<strong>Registrations are currently closed.</strong><br><span style="color:#888">Join our waitlist to be notified when we open again.</span>';
          registerForm.parentNode && registerForm.parentNode.insertBefore(closedMsg, registerForm);
        }
        closedMsg.style.display = 'block';
        registerForm.style.display = 'none';
      }
    } else {
      var closedMsg = document.getElementById('ac-reg-closed-msg');
      if (closedMsg) closedMsg.style.display = 'none';
      if (registerForm) registerForm.style.display = '';
    }
  }

  // ── Beta / Global Override — access wiring ────────────────────
  function _applyBetaAccess() {
    // access-control.js isGlobalBetaModeOn() reads from _cache.settings
    // We already synced the cache. Lesson/paywall gating is handled via
    // access-control.js on next check. Force refresh:
    _forceAccessRefresh();
  }

  function _applyGlobalOverride() {
    _forceAccessRefresh();
  }

  function _forceAccessRefresh() {
    var ac = global.AnxietyCoreAccess;
    if (!ac) return;
    // Sync our store into the access-control cache
    TOGGLE_KEYS.forEach(function (k) {
      try { ac.getCache().settings[k] = _store.data[k]; } catch (e) {}
    });
  }

  // ============================================================
  // SECTION 6 — ADMIN ACTIVITY LOGGING
  // ============================================================
  async function _logActivity(key, oldValue, newValue, admin) {
    if (!admin) return;
    try {
      var details = {
        key:       key,
        old_value: oldValue,
        new_value: newValue,
        label:     _labelFor(key)
      };
      if (typeof AnxietyCoreData.logAdminAction === 'function') {
        await AnxietyCoreData.logAdminAction(
          admin.id,
          admin.email || '',
          'toggle_setting',
          null, null,
          details
        );
      }
    } catch (e) {
      console.warn('[AC_Settings] Activity log error:', e);
    }
  }

  // ============================================================
  // SECTION 7 — TOGGLE UI COMPONENTS
  // Renders animated toggle switches into #p2ControlsGrid
  // ============================================================

  var CONTROLS_CONFIG = [
    {
      key:     'beta_mode',
      label:   '🌐 Global Beta Mode',
      desc:    'Unlocks ALL premium content for every user — no subscription required. Use for launch testing.',
      variant: 'warning',
      impact:  'Bypasses subscriptions · Hides paywalls · Unlocks all lessons'
    },
    {
      key:     'global_override',
      label:   '⚡ Global Access Override',
      desc:    'Gives every logged-in user full Elite access instantly. Master override.',
      variant: 'warning',
      impact:  'Forces Elite tier · Overrides all access checks'
    },
    {
      key:     'hide_paywall',
      label:   '🔓 Hide Paywalls',
      desc:    'Removes all upgrade prompts and paywall overlays app-wide.',
      variant: 'normal',
      impact:  'No upgrade modals · No locked overlays'
    },
    {
      key:     'hide_pricing',
      label:   '💰 Hide Pricing Page',
      desc:    'Hides the pricing screen and all pricing navigation links.',
      variant: 'normal',
      impact:  'Removes pricing from nav · Disables pricing routes'
    },
    {
      key:     'registrations_open',
      label:   '🚪 Registrations Open',
      desc:    'Allow new users to register. Turn OFF to close beta signups and show waitlist message.',
      variant: 'normal',
      impact:  'Controls signup availability · Shows "closed" message when OFF'
    },
    {
      key:     'maintenance',
      label:   '🔧 Maintenance Mode',
      desc:    'Blocks all non-admin users with a maintenance screen. Admins bypass automatically.',
      variant: 'danger',
      impact:  'Blocks all users · Admin bypass active · Screen overlay shown'
    },
    {
      key:     'hide_payment_mentions',
      label:   '🔇 Hide Payment Mentions',
      desc:    'Removes all pricing language, subscription copy, and payment references from the UI during beta.',
      variant: 'normal',
      impact:  'Removes pricing copy · Hides upgrade CTAs · Beta-friendly messaging'
    },
    {
      key:     'enable_premium_after_beta',
      label:   '💳 Enable Premium After Beta',
      desc:    'Restores full monetization when beta ends — paywalls reactivate, billing resumes, upgrade prompts return.',
      variant: 'warning',
      impact:  'Activates paywalls · Restores billing · Monetization live'
    }
  ];

  /** Inject toggle UI CSS once */
  function _injectToggleCSS() {
    if (document.getElementById('ac-settings-css')) return;
    var style = document.createElement('style');
    style.id = 'ac-settings-css';
    style.textContent = ''
      // ── Animated toggle switch ────────────────────────────
      + '.ac-toggle-wrap { display:flex; align-items:flex-start; justify-content:space-between; padding:16px 0; border-bottom:1px solid rgba(255,255,255,0.05); gap:16px; }'
      + '.ac-toggle-wrap:last-child { border-bottom:none; }'
      + '.ac-toggle-info { flex:1; min-width:0; }'
      + '.ac-toggle-label { font-size:0.9rem; font-weight:700; margin-bottom:4px; display:flex; align-items:center; gap:8px; }'
      + '.ac-toggle-desc  { font-size:0.78rem; color:var(--muted,#888); line-height:1.5; }'
      + '.ac-toggle-impact { font-size:0.72rem; color:rgba(212,175,55,0.6); margin-top:4px; }'
      + '.ac-toggle-right { display:flex; flex-direction:column; align-items:flex-end; gap:6px; flex-shrink:0; }'
      // Switch track
      + '.ac-switch { position:relative; display:inline-block; width:52px; height:28px; cursor:pointer; flex-shrink:0; }'
      + '.ac-switch input { opacity:0; width:0; height:0; position:absolute; }'
      + '.ac-switch-track { position:absolute; inset:0; border-radius:14px; transition:background 0.3s, border-color 0.3s; background:rgba(255,255,255,0.08); border:1.5px solid rgba(255,255,255,0.12); }'
      + '.ac-switch-thumb { position:absolute; top:3px; left:3px; width:20px; height:20px; border-radius:50%; background:#888; transition:transform 0.3s cubic-bezier(0.34,1.56,0.64,1), background 0.3s; }'
      // ON states
      + '.ac-switch.on .ac-switch-track { background:rgba(34,211,160,0.2); border-color:rgba(34,211,160,0.5); }'
      + '.ac-switch.on .ac-switch-thumb { transform:translateX(24px); background:#22d3a0; }'
      + '.ac-switch.warning.on .ac-switch-track { background:rgba(212,175,55,0.2); border-color:rgba(212,175,55,0.5); }'
      + '.ac-switch.warning.on .ac-switch-thumb { background:#D4AF37; }'
      + '.ac-switch.danger.on .ac-switch-track { background:rgba(255,107,107,0.2); border-color:rgba(255,107,107,0.5); }'
      + '.ac-switch.danger.on .ac-switch-thumb { background:#ff6b6b; }'
      // Saving / disabled state
      + '.ac-switch.saving .ac-switch-thumb { background:#555; animation:ac-pulse 0.8s ease-in-out infinite alternate; }'
      + '.ac-switch.saving { opacity:0.7; cursor:wait; }'
      + '.ac-switch.disabled { opacity:0.4; cursor:not-allowed; pointer-events:none; }'
      + '@keyframes ac-pulse { from{opacity:0.5} to{opacity:1} }'
      // Status badge
      + '.ac-status-badge { font-size:0.65rem; font-weight:700; letter-spacing:0.5px; padding:2px 8px; border-radius:20px; text-transform:uppercase; min-width:44px; text-align:center; transition:all 0.3s; }'
      + '.ac-status-badge.on  { background:rgba(34,211,160,0.12); color:#22d3a0; border:1px solid rgba(34,211,160,0.3); }'
      + '.ac-status-badge.off { background:rgba(255,255,255,0.04); color:var(--muted,#888); border:1px solid rgba(255,255,255,0.08); }'
      + '.ac-status-badge.saving { background:rgba(212,175,55,0.08); color:#D4AF37; border:1px solid rgba(212,175,55,0.2); }'
      + '.ac-status-badge.error  { background:rgba(255,107,107,0.08); color:#ff6b6b; border:1px solid rgba(255,107,107,0.2); }'
      + '.ac-status-badge.warning.on { background:rgba(212,175,55,0.12); color:#D4AF37; border:1px solid rgba(212,175,55,0.3); }'
      + '.ac-status-badge.danger.on  { background:rgba(255,107,107,0.1); color:#ff6b6b; border:1px solid rgba(255,107,107,0.25); }'
      // Settings header
      + '.ac-settings-header { display:flex; align-items:center; justify-content:space-between; margin-bottom:8px; }'
      + '.ac-settings-sync-dot { width:7px; height:7px; border-radius:50%; background:#22d3a0; display:inline-block; margin-right:6px; animation:ac-blink 2.5s ease-in-out infinite; }'
      + '@keyframes ac-blink { 0%,100%{opacity:1} 50%{opacity:0.3} }'
      + '.ac-settings-last-saved { font-size:0.7rem; color:var(--muted,#888); }'
      + '.ac-settings-loading { padding:28px 0; text-align:center; color:var(--muted,#888); font-size:0.85rem; }'
      + '.ac-settings-error { padding:16px; background:rgba(255,107,107,0.07); border:1px solid rgba(255,107,107,0.2); border-radius:10px; color:#ff6b6b; font-size:0.83rem; }';
    document.head.appendChild(style);
  }

  /** Render the full controls grid HTML */
  function renderControlsGrid(containerId) {
    var el = document.getElementById(containerId || 'p2ControlsGrid');
    if (!el) return;
    _injectToggleCSS();

    if (_store.loading) {
      el.innerHTML = '<div class="ac-settings-loading">'
        + '<div style="width:22px;height:22px;border:2px solid rgba(212,175,55,0.3);border-top-color:#D4AF37;border-radius:50%;animation:ac-pulse 0.7s linear infinite;margin:0 auto 10px"></div>'
        + 'Loading settings from Supabase…</div>';
      return;
    }

    if (_store.error) {
      el.innerHTML = '<div class="ac-settings-error">'
        + '⚠️ <strong>Failed to load settings:</strong> ' + _store.error
        + '<br><button onclick="AC_Settings.fetchAll()" style="margin-top:8px;padding:4px 12px;background:rgba(255,255,255,0.06);border:1px solid rgba(255,255,255,0.1);border-radius:6px;color:#ccc;cursor:pointer;font-family:inherit;font-size:0.78rem">Retry</button>'
        + '</div>';
      return;
    }

    var syncStatus = _store.realtimeSub
      ? '<span class="ac-settings-sync-dot"></span><span style="color:#22d3a0;font-size:0.7rem">Live sync active</span>'
      : '<span style="color:var(--muted,#888);font-size:0.7rem">Sync unavailable</span>';

    var lastSaved = _store.lastFetch
      ? 'Last fetched ' + _relativeTime(_store.lastFetch)
      : '';

    var header = '<div class="ac-settings-header">'
      + '<div>' + syncStatus + '</div>'
      + '<div class="ac-settings-last-saved">' + lastSaved + '</div>'
      + '</div>';

    var rows = CONTROLS_CONFIG.map(function (cfg) {
      return _buildToggleRow(cfg);
    }).join('');

    el.innerHTML = header + rows;
  }

  /** Build one animated toggle row */
  function _buildToggleRow(cfg) {
    var isOn    = getBool(cfg.key);
    var isSaving= !!_store.saving[cfg.key];
    var switchCls = 'ac-switch'
      + (cfg.variant === 'warning' ? ' warning' : cfg.variant === 'danger' ? ' danger' : '')
      + (isOn ? ' on' : '')
      + (isSaving ? ' saving' : '');
    var badgeCls = 'ac-status-badge'
      + (cfg.variant === 'warning' ? ' warning' : cfg.variant === 'danger' ? ' danger' : '')
      + (isSaving ? ' saving' : isOn ? ' on' : ' off');
    var badgeText = isSaving ? '…' : (isOn ? 'ON' : 'OFF');

    return '<div class="ac-toggle-wrap" id="ac-row-' + cfg.key + '">'
      + '<div class="ac-toggle-info">'
      + '  <div class="ac-toggle-label">'
      +    cfg.label
      +    (cfg.variant === 'warning' ? '<span style="font-size:0.65rem;background:rgba(212,175,55,0.12);color:#D4AF37;border:1px solid rgba(212,175,55,0.3);padding:1px 6px;border-radius:4px;font-weight:700">HIGH IMPACT</span>' : '')
      +    (cfg.variant === 'danger'  ? '<span style="font-size:0.65rem;background:rgba(255,107,107,0.1);color:#ff6b6b;border:1px solid rgba(255,107,107,0.25);padding:1px 6px;border-radius:4px;font-weight:700">DANGER</span>' : '')
      + '  </div>'
      + '  <div class="ac-toggle-desc">' + cfg.desc + '</div>'
      + '  <div class="ac-toggle-impact">' + cfg.impact + '</div>'
      + '</div>'
      + '<div class="ac-toggle-right">'
      + '  <label class="' + switchCls + '" id="ac-switch-' + cfg.key + '" title="' + cfg.label + '">'
      + '    <input type="checkbox"' + (isOn ? ' checked' : '') + (isSaving ? ' disabled' : '')
      + '      onchange="AC_Settings.toggle(\'' + cfg.key + '\', this.checked, this)">'
      + '    <span class="ac-switch-track"></span>'
      + '    <span class="ac-switch-thumb"></span>'
      + '  </label>'
      + '  <span class="' + badgeCls + '" id="ac-badge-' + cfg.key + '">' + badgeText + '</span>'
      + '</div>'
      + '</div>';
  }

  // ── UI state helpers ──────────────────────────────────────────

  function _updateAllLoadingUI() {
    var el = document.getElementById('p2ControlsGrid');
    if (el && _store.loading) {
      el.querySelectorAll('.ac-switch').forEach(function (sw) {
        sw.classList.add('saving');
        var inp = sw.querySelector('input');
        if (inp) inp.disabled = true;
      });
    }
  }

  function _setToggleUISaving(key, isSaving) {
    var sw    = document.getElementById('ac-switch-' + key);
    var badge = document.getElementById('ac-badge-' + key);
    if (sw) {
      isSaving ? sw.classList.add('saving') : sw.classList.remove('saving');
      var inp = sw.querySelector('input');
      if (inp) inp.disabled = isSaving;
    }
    if (badge) {
      if (isSaving) {
        badge.textContent  = '…';
        badge.className = 'ac-status-badge saving';
      }
    }
  }

  function _setToggleUISuccess(key, isOn) {
    var sw    = document.getElementById('ac-switch-' + key);
    var badge = document.getElementById('ac-badge-' + key);
    var cfg   = CONTROLS_CONFIG.find(function (c) { return c.key === key; }) || {};

    if (sw) {
      sw.classList.remove('saving');
      isOn ? sw.classList.add('on') : sw.classList.remove('on');
    }
    if (badge) {
      badge.textContent = isOn ? 'ON' : 'OFF';
      badge.className = 'ac-status-badge'
        + (cfg.variant === 'warning' ? ' warning' : cfg.variant === 'danger' ? ' danger' : '')
        + (isOn ? ' on' : ' off');
    }
  }

  function _setToggleUIError(key, currentVal) {
    var sw    = document.getElementById('ac-switch-' + key);
    var badge = document.getElementById('ac-badge-' + key);
    if (sw) {
      sw.classList.remove('saving');
      currentVal ? sw.classList.add('on') : sw.classList.remove('on');
      var inp = sw.querySelector('input');
      if (inp) { inp.disabled = false; inp.checked = currentVal; }
    }
    if (badge) {
      badge.textContent = 'ERR';
      badge.className = 'ac-status-badge error';
      setTimeout(function () {
        badge.textContent = currentVal ? 'ON' : 'OFF';
        badge.className   = 'ac-status-badge' + (currentVal ? ' on' : ' off');
      }, 2000);
    }
  }

  function _refreshToggleUI(key) {
    var isOn  = getBool(key);
    var sw    = document.getElementById('ac-switch-' + key);
    var badge = document.getElementById('ac-badge-' + key);
    var cfg   = CONTROLS_CONFIG.find(function (c) { return c.key === key; }) || {};
    if (sw) {
      isOn ? sw.classList.add('on') : sw.classList.remove('on');
      var inp = sw.querySelector('input');
      if (inp) inp.checked = isOn;
    }
    if (badge) {
      badge.textContent = isOn ? 'ON' : 'OFF';
      badge.className = 'ac-status-badge'
        + (cfg.variant === 'warning' ? ' warning' : cfg.variant === 'danger' ? ' danger' : '')
        + (isOn ? ' on' : ' off');
    }
  }

  // ============================================================
  // SECTION 8 — HELPERS
  // ============================================================
  function _labelFor(key) {
    var cfg = CONTROLS_CONFIG.find(function (c) { return c.key === key; });
    return cfg ? cfg.label : key;
  }

  function _relativeTime(isoStr) {
    var diff = Date.now() - new Date(isoStr).getTime();
    if (diff < 5000)   return 'just now';
    if (diff < 60000)  return Math.floor(diff / 1000) + 's ago';
    if (diff < 3600000) return Math.floor(diff / 60000) + 'm ago';
    return Math.floor(diff / 3600000) + 'h ago';
  }

  // Admin maintenance bypass
  function _bypassMaintenance() {
    var mainEl = document.getElementById('maintenance-screen');
    if (mainEl) mainEl.style.display = 'none';
    document.body.style.overflow = '';
  }

  // ============================================================
  // SECTION 9 — onChange SUBSCRIPTION
  // ============================================================
  function onChange(fn) {
    if (typeof fn === 'function') _store.listeners.push(fn);
    return function () {
      _store.listeners = _store.listeners.filter(function (f) { return f !== fn; });
    };
  }

  // ============================================================
  // SECTION 10 — INIT
  // Called on DOMContentLoaded (or immediately if already loaded)
  // ============================================================
  async function init() {
    // Fetch settings
    await fetchAll();
    // Start realtime
    startRealtimeSync();
    // Apply behavior
    _applyAppBehavior();
    console.log('[AC_Settings] Initialized.');
  }

  // ============================================================
  // PUBLIC API
  // ============================================================
  global.AC_Settings = {
    // Read
    get:            get,
    getBool:        getBool,
    getAll:         function () { return Object.assign({}, _store.data); },
    getState:       function () { return { loading: _store.loading, error: _store.error, lastFetch: _store.lastFetch }; },

    // Write
    toggle:         toggle,
    fetchAll:       fetchAll,

    // Realtime
    startRealtimeSync: startRealtimeSync,
    stopRealtimeSync:  stopRealtimeSync,

    // UI
    renderControlsGrid: renderControlsGrid,
    refreshToggleUI:    _refreshToggleUI,

    // App behavior (callable externally)
    applyBehavior:  _applyAppBehavior,

    // Subscription
    onChange:       onChange,

    // Admin
    _bypassMaintenance: _bypassMaintenance,

    // Config (for external reference)
    CONTROLS_CONFIG: CONTROLS_CONFIG,

    version: '1.0.0'
  };

  // ── Auto-init on DOM ready ────────────────────────────────────
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    // Defer slightly so data.js / access-control.js are fully ready
    setTimeout(init, 150);
  }

  console.log('[AC_Settings] Settings Engine loaded.');

})(window);
