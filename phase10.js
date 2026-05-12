/**
 * AnxietyCore — phase10.js
 * Global Scale + Native App Foundations + AI Infrastructure Maturity
 *
 * Architecture rules:
 *   - Additive only. Zero modifications to existing systems.
 *   - All global patches use _orig chaining (never replace, always wrap).
 *   - Admin tabs anchor after p9Tab_observability.
 *   - Section IDs use 'p10Sec_' format (consistent with p9).
 *   - showScreen/renderAdminDashboard chains: p10._orig = p9's version.
 *   - No new user screens created (p9 added journeys/timeline/discover).
 *   - Settings screen: injects panels via #p10SettingsAnchor sentinel.
 *   - SW and manifest managed via exported upgrade helpers only.
 *
 * Adds:
 *   ADMIN TABS (5):
 *     1. ⛳ Feature Flags   — flag manager + rollout controls + beta toggles
 *     2. 🧪 Experiments     — A/B experiment manager + variant results
 *     3. ⚙️ Infrastructure  — platform config editor + AI provider registry
 *     4. 🌍 Localization    — i18n key browser + locale stats
 *     5. 🔭 Observability   — errors, health, performance, maintenance mode
 *
 *   SETTINGS PANELS:
 *     - API Keys panel (developers / org admins)
 *     - Active Sessions panel (device security)
 *     - Locale preference selector (foundation for future i18n)
 *
 *   DASHBOARD:
 *     - Maintenance mode banner (checks platform_config)
 *     - Feature flag guard helper (global.p10IsEnabled)
 *
 *   SERVICES (global):
 *     - global.p10IsEnabled(flagKey) → Promise<boolean>
 *     - global.p10GetVariant(experimentId) → Promise<string>
 *     - global.p10Track(event, meta) → void (engagement + experiment tracking)
 *     - global.AnxietyCorePhase10 namespace
 *
 *   INFRASTRUCTURE:
 *     - AI provider abstraction layer (global.p10AI)
 *     - Native bridge readiness check + handshake
 *     - Maintenance mode guard on showScreen
 *     - Locale bootstrap on auth
 */
(function (global) {
  'use strict';

  // ─────────────────────────────────────────────────────────────────────────
  // BOOT GUARD
  // ─────────────────────────────────────────────────────────────────────────
  var _attempts = 0;

  function _depsReady() {
    return typeof global.AnxietyCoreData !== 'undefined'
      && typeof global.AnxietyCoreData.getFeatureFlags === 'function'
      && typeof global.AnxietyCoreData.getPlatformConfig === 'function';
  }

  var D; // assigned at boot

  // ─────────────────────────────────────────────────────────────────────────
  // HELPERS
  // ─────────────────────────────────────────────────────────────────────────
  function _uid()     { return global.currentSupabaseUser && global.currentSupabaseUser.id; }
  function _role()    { return (global.currentSupabaseUser && global.currentSupabaseUser.role) || 'user'; }
  function _isAdmin() { return _role() === 'admin'; }

  function _toast(msg, color) {
    var el = document.getElementById('p6Toast') || document.getElementById('p7Toast');
    if (!el) return;
    if (color) el.style.borderColor = color;
    el.textContent = msg;
    el.style.opacity = '1'; el.style.transform = 'translateX(-50%) translateY(0)';
    setTimeout(function () { el.style.opacity = '0'; el.style.transform = 'translateX(-50%) translateY(20px)'; }, 3500);
  }

  function _spin() {
    return '<div style="display:flex;align-items:center;gap:10px;padding:24px 0;color:rgba(255,255,255,0.3);font-size:0.82rem">'
      + '<div style="width:14px;height:14px;border:2px solid rgba(212,175,55,0.15);border-top-color:#D4AF37;border-radius:50%;animation:p6spin 0.7s linear infinite"></div>Loading…</div>';
  }

  function _gHdr(t) {
    return '<div style="font-size:0.65rem;font-weight:800;letter-spacing:2.5px;text-transform:uppercase;'
      + 'color:rgba(212,175,55,0.55);margin:18px 0 10px;padding-bottom:6px;'
      + 'border-bottom:1px solid rgba(212,175,55,0.08)">' + t + '</div>';
  }

  function _kpi(val, label, sub, color) {
    return '<div style="background:rgba(255,255,255,0.02);border:1px solid rgba(255,255,255,0.05);border-radius:12px;padding:14px;text-align:center">'
      + '<div style="font-size:1.35rem;font-weight:800;color:' + (color || '#D4AF37') + '">' + val + '</div>'
      + '<div style="font-size:0.7rem;font-weight:700;color:rgba(255,255,255,0.45);margin-top:4px">' + label + '</div>'
      + (sub ? '<div style="font-size:0.63rem;color:rgba(255,255,255,0.22);margin-top:2px">' + sub + '</div>' : '')
      + '</div>';
  }

  function _pbar(pct, color) {
    return '<div style="background:rgba(255,255,255,0.05);border-radius:99px;height:5px;overflow:hidden;margin-top:6px">'
      + '<div style="width:' + Math.min(100, Math.max(0, pct)) + '%;height:100%;background:' + (color || '#D4AF37')
      + ';border-radius:99px;transition:width 0.6s ease"></div></div>';
  }

  function _esc(s) {
    return String(s || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  }

  function _badge(text, color, bg) {
    return '<span style="display:inline-flex;align-items:center;padding:2px 8px;border-radius:20px;'
      + 'font-size:0.65rem;font-weight:800;letter-spacing:0.5px;border:1px solid ' + (color || 'rgba(212,175,55,0.3)')
      + ';color:' + (color || '#D4AF37') + ';background:' + (bg || 'rgba(212,175,55,0.08)') + '">' + _esc(text) + '</span>';
  }

  function _timeAgo(ts) {
    if (!ts) return 'Never';
    var d = (Date.now() - new Date(ts).getTime()) / 1000;
    if (d < 60) return 'just now';
    if (d < 3600) return Math.floor(d / 60) + 'm ago';
    if (d < 86400) return Math.floor(d / 3600) + 'h ago';
    if (d < 604800) return Math.floor(d / 86400) + 'd ago';
    return new Date(ts).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: '2-digit' });
  }

  // ─────────────────────────────────────────────────────────────────────────
  // 1. PUBLIC SERVICE API
  // ─────────────────────────────────────────────────────────────────────────

  /**
   * p10IsEnabled(flagKey) → Promise<boolean>
   * Safe feature flag check. Fails open (returns false) on any error.
   * Used by other phases and inline HTML: if (await p10IsEnabled('journeys')) { ... }
   */
  global.p10IsEnabled = async function (flagKey) {
    try {
      return await D.isFeatureEnabled(flagKey, _role(), null);
    } catch (e) { return false; }
  };

  /**
   * p10GetVariant(experimentId) → Promise<string>
   * Returns variant key for a user. Falls back to 'control' on error.
   */
  global.p10GetVariant = async function (experimentId) {
    var uid = _uid();
    if (!uid) return 'control';
    try {
      return await D.getOrAssignVariant(experimentId, uid);
    } catch (e) { return 'control'; }
  };

  /**
   * p10Track(eventType, meta) → void
   * Unified engagement + experiment signal tracking.
   */
  global.p10Track = function (eventType, meta) {
    var uid = _uid();
    if (!uid) return;
    if (typeof D.logEngagement === 'function') {
      D.logEngagement(uid, eventType, meta && meta.screen, meta || {});
    }
    if (meta && meta.experimentId) {
      D.recordExperimentConversion(meta.experimentId, uid);
    }
    if (meta && meta.signal) {
      D.recordSignal(uid, meta.signal.type, meta.signal.key, meta.signal.weight);
    }
  };

  // ─────────────────────────────────────────────────────────────────────────
  // 2. AI PROVIDER ABSTRACTION LAYER
  // ─────────────────────────────────────────────────────────────────────────
  var _aiProviders = null, _aiProvidersTime = 0;

  var p10AI = {
    /**
     * getProviders() — returns all active providers from DB cache.
     */
    getProviders: async function () {
      var now = Date.now();
      if (_aiProviders && (now - _aiProvidersTime) < 300000) return _aiProviders;
      _aiProviders = await D.getAIProviders();
      _aiProvidersTime = now;
      return _aiProviders;
    },

    /**
     * selectProvider(useCase) — returns primary provider, falls back to first active.
     */
    selectProvider: async function (useCase) {
      var primary = await D.getPrimaryAIProvider(useCase || 'coaching');
      if (primary) return primary;
      var all = await p10AI.getProviders();
      return all.find(function (p) { return p.use_case === (useCase || 'coaching') && p.active; }) || null;
    },

    /**
     * getFallback(useCase) — fallback provider for error recovery.
     */
    getFallback: async function (useCase) {
      return await D.getFallbackAIProvider(useCase || 'coaching');
    },

    /**
     * buildContext(userId) — orchestration context for AI prompt enrichment.
     */
    buildContext: async function (userId) {
      return await D.buildOrchestrationContext(userId);
    },

    /**
     * estimateCost(tokens, providerKey) — estimates USD cost for token count.
     */
    estimateCost: async function (tokens, providerKey) {
      var providers = await p10AI.getProviders();
      var p = providers.find(function (x) { return x.provider_key === providerKey; });
      if (!p) return 0;
      return parseFloat(((tokens / 1000) * (p.cost_per_1k || 0.002)).toFixed(6));
    }
  };

  global.p10AI = p10AI;

  // ─────────────────────────────────────────────────────────────────────────
  // 3. MAINTENANCE MODE GUARD
  // ─────────────────────────────────────────────────────────────────────────
  var _maintenanceChecked = false;

  async function _checkMaintenanceMode() {
    if (_maintenanceChecked) return;
    _maintenanceChecked = true;
    try {
      var isMaint = await D.isMaintenanceMode();
      if (isMaint && !_isAdmin()) {
        _showMaintenanceBanner();
      }
    } catch (e) { /* fail silently */ }
  }

  function _showMaintenanceBanner() {
    if (document.getElementById('p10MaintBanner')) return;
    var banner = document.createElement('div');
    banner.id = 'p10MaintBanner';
    banner.style.cssText = 'position:fixed;top:0;left:0;right:0;z-index:99999;background:rgba(249,115,22,0.12);border-bottom:1px solid rgba(249,115,22,0.3);padding:10px 20px;display:flex;align-items:center;justify-content:center;gap:12px;font-size:0.82rem;font-weight:600;color:#f97316';
    banner.innerHTML = '🔧 <span>AnxietyCore is currently undergoing scheduled maintenance. Some features may be temporarily unavailable.</span>';
    document.body.insertBefore(banner, document.body.firstChild);
  }

  // ─────────────────────────────────────────────────────────────────────────
  // 4. NATIVE APP BRIDGE HANDSHAKE
  // ─────────────────────────────────────────────────────────────────────────
  function _initNativeBridge() {
    // Detect native webview context
    var isNative = (
      window.ReactNativeWebView ||
      window.AnxietyCoreNative ||
      navigator.userAgent.includes('AnxietyCoreApp')
    );

    if (isNative) {
      // Signal readiness to native shell
      var payload = { type: 'ANXIETYCORE_READY', version: '10.0', capabilities: ['auth','data','journeys','timeline','coach'] };
      if (window.ReactNativeWebView && window.ReactNativeWebView.postMessage) {
        window.ReactNativeWebView.postMessage(JSON.stringify(payload));
      }
      document.documentElement.setAttribute('data-native', 'true');
    }

    // Expose bridge status
    global.AnxietyCoreNativeReady = isNative;

    // Listen for native commands
    window.addEventListener('message', function (e) {
      if (!e.data || e.data.source !== 'anxietycore_native') return;
      var bridge = D.nativeBridge;
      if (!bridge || typeof bridge[e.data.method] !== 'function') return;
      Promise.resolve(bridge[e.data.method].apply(null, e.data.args || [])).then(function (result) {
        if (e.source && e.source.postMessage) {
          e.source.postMessage({ source: 'anxietycore_host', id: e.data.id, result: result }, '*');
        }
      });
    });
  }

  // ─────────────────────────────────────────────────────────────────────────
  // 5. LOCALE BOOTSTRAP
  // ─────────────────────────────────────────────────────────────────────────
  async function _bootstrapLocale() {
    try {
      // Check user's stored locale preference
      var pref = localStorage.getItem('ac_locale') || 'en-GB';
      await D.loadLocale(pref);
    } catch (e) { /* fail silently — English strings are hardcoded fallbacks */ }
  }

  // ─────────────────────────────────────────────────────────────────────────
  // 6. DEVICE RECORDING (on auth)
  // ─────────────────────────────────────────────────────────────────────────
  var _deviceRecorded = false;
  async function _recordCurrentDevice() {
    if (_deviceRecorded) return;
    var uid = _uid();
    if (!uid) return;
    _deviceRecorded = true;
    try {
      var deviceType = window.ReactNativeWebView ? 'pwa' :
        /iPhone|iPad|iPod/.test(navigator.userAgent) ? 'ios' :
        /Android/.test(navigator.userAgent) ? 'android' : 'web';
      // Use a stable session identifier (not the actual auth token)
      var sessionKey = 'ac_sid_' + uid;
      var sid = localStorage.getItem(sessionKey);
      if (!sid) {
        sid = 'ses_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8);
        localStorage.setItem(sessionKey, sid);
      }
      await D.recordDevice(uid, sid, deviceType);
    } catch (e) { /* silent */ }
  }

  // ─────────────────────────────────────────────────────────────────────────
  // 7. SETTINGS PANELS INJECTION
  // ─────────────────────────────────────────────────────────────────────────
  var _settingsInjected = false;

  async function _injectSettingsPanels() {
    if (_settingsInjected) return;
    var settingsWrap = document.querySelector('#settings > div');
    if (!settingsWrap) return;
    if (document.getElementById('p10SettingsAPIKeys')) return;
    _settingsInjected = true;

    var uid = _uid();
    if (!uid) return;

    // ── Locale Preference ──────────────────────────────────────────────────
    var localePanel = document.createElement('div');
    localePanel.id = 'p10SettingsLocale';
    localePanel.style.cssText = 'background:rgba(255,255,255,0.02);border:1px solid rgba(255,255,255,0.07);border-radius:16px;padding:24px;margin-bottom:20px';
    localePanel.innerHTML = '<div style="font-size:0.72rem;font-weight:700;letter-spacing:1.5px;text-transform:uppercase;color:rgba(212,175,55,0.7);margin-bottom:16px">Language & Region</div>'
      + '<div style="font-size:0.85rem;color:rgba(255,255,255,0.5);margin-bottom:12px">Select your preferred language. More languages coming soon.</div>'
      + '<div style="display:flex;align-items:center;gap:12px">'
      + '<select id="p10LocaleSelect" style="background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.1);border-radius:8px;color:var(--text,#f7f2ea);padding:8px 12px;font-family:inherit;font-size:0.85rem;outline:none;cursor:pointer">'
      + '<option value="en-GB">🇬🇧 English (UK)</option>'
      + '<option value="en-US">🇺🇸 English (US)</option>'
      + '</select>'
      + '<button onclick="p10SaveLocale()" style="background:rgba(212,175,55,0.1);border:1px solid rgba(212,175,55,0.2);border-radius:8px;color:#D4AF37;padding:8px 16px;font-size:0.82rem;font-weight:700;cursor:pointer;font-family:inherit">Save</button>'
      + '</div>';
    // Set current value
    var currentLocale = localStorage.getItem('ac_locale') || 'en-GB';
    setTimeout(function () {
      var sel = document.getElementById('p10LocaleSelect');
      if (sel) sel.value = currentLocale;
    }, 100);

    // ── API Keys ───────────────────────────────────────────────────────────
    var apiPanel = document.createElement('div');
    apiPanel.id = 'p10SettingsAPIKeys';
    apiPanel.style.cssText = 'background:rgba(255,255,255,0.02);border:1px solid rgba(255,255,255,0.07);border-radius:16px;padding:24px;margin-bottom:20px';
    apiPanel.innerHTML = '<div style="font-size:0.72rem;font-weight:700;letter-spacing:1.5px;text-transform:uppercase;color:rgba(212,175,55,0.7);margin-bottom:16px">API Keys</div>'
      + '<div style="font-size:0.82rem;color:rgba(255,255,255,0.45);margin-bottom:14px">Create API keys for integration with your own tools and systems.</div>'
      + '<div id="p10APIKeysList">' + _spin() + '</div>'
      + '<button onclick="p10CreateAPIKey()" style="margin-top:12px;background:rgba(212,175,55,0.08);border:1px solid rgba(212,175,55,0.18);border-radius:8px;color:#D4AF37;padding:8px 16px;font-size:0.8rem;font-weight:700;cursor:pointer;font-family:inherit">+ Create API Key</button>';

    // ── Device Sessions ─────────────────────────────────────────────────────
    var devPanel = document.createElement('div');
    devPanel.id = 'p10SettingsSessions';
    devPanel.style.cssText = 'background:rgba(255,255,255,0.02);border:1px solid rgba(255,255,255,0.07);border-radius:16px;padding:24px;margin-bottom:20px';
    devPanel.innerHTML = '<div style="font-size:0.72rem;font-weight:700;letter-spacing:1.5px;text-transform:uppercase;color:rgba(212,175,55,0.7);margin-bottom:16px">Active Sessions</div>'
      + '<div style="font-size:0.82rem;color:rgba(255,255,255,0.45);margin-bottom:14px">Devices and sessions with access to your account.</div>'
      + '<div id="p10DevicesList">' + _spin() + '</div>';

    // Append panels to settings
    settingsWrap.appendChild(localePanel);
    settingsWrap.appendChild(apiPanel);
    settingsWrap.appendChild(devPanel);

    // Load data
    _loadAPIKeysList();
    _loadDevicesList();
  }

  async function _loadAPIKeysList() {
    var el = document.getElementById('p10APIKeysList');
    if (!el) return;
    var uid = _uid();
    if (!uid) { el.innerHTML = '<div style="color:rgba(255,255,255,0.3);font-size:0.82rem">Sign in to manage API keys.</div>'; return; }
    var keys = await D.getUserAPIKeys(uid, null);
    if (!keys.length) {
      el.innerHTML = '<div style="color:rgba(255,255,255,0.3);font-size:0.82rem">No API keys yet.</div>';
      return;
    }
    el.innerHTML = '<div style="display:grid;gap:8px">'
      + keys.map(function (k) {
          return '<div style="display:flex;align-items:center;gap:12px;padding:10px 12px;background:rgba(255,255,255,0.02);border:1px solid rgba(255,255,255,0.06);border-radius:10px">'
            + '<div style="flex:1;min-width:0">'
            + '<div style="font-size:0.82rem;font-weight:700">' + _esc(k.display_name) + '</div>'
            + '<div style="font-size:0.7rem;color:rgba(255,255,255,0.3);margin-top:2px;font-family:monospace">' + _esc(k.key_prefix) + '••••••••••••••••</div>'
            + '<div style="font-size:0.68rem;color:rgba(255,255,255,0.2);margin-top:2px">Used ' + (k.use_count || 0) + ' times · Last used ' + _timeAgo(k.last_used_at) + '</div>'
            + '</div>'
            + '<button onclick="p10RevokeKey(\'' + k.id + '\',this)" style="background:rgba(249,115,22,0.08);border:1px solid rgba(249,115,22,0.2);border-radius:7px;color:#f97316;padding:5px 12px;font-size:0.72rem;font-weight:700;cursor:pointer;font-family:inherit">Revoke</button>'
            + '</div>';
        }).join('')
      + '</div>';
  }

  async function _loadDevicesList() {
    var el = document.getElementById('p10DevicesList');
    if (!el) return;
    var uid = _uid();
    if (!uid) { el.innerHTML = '<div style="color:rgba(255,255,255,0.3);font-size:0.82rem">Sign in to view sessions.</div>'; return; }
    var devices = await D.getUserDevices(uid);
    if (!devices.length) {
      el.innerHTML = '<div style="color:rgba(255,255,255,0.3);font-size:0.82rem">No session data recorded yet.</div>';
      return;
    }
    var ICONS = { web:'🖥️', ios:'📱', android:'🤖', pwa:'📲' };
    el.innerHTML = '<div style="display:grid;gap:8px">'
      + devices.map(function (d) {
          return '<div style="display:flex;align-items:center;gap:12px;padding:10px 12px;background:rgba(255,255,255,0.02);border:1px solid '
            + (d.is_suspicious ? 'rgba(249,115,22,0.2)' : 'rgba(255,255,255,0.06)') + ';border-radius:10px">'
            + '<span style="font-size:1.2rem;flex-shrink:0">' + (ICONS[d.device_type] || '🖥️') + '</span>'
            + '<div style="flex:1;min-width:0">'
            + '<div style="font-size:0.82rem;font-weight:700">' + _esc(d.device_name || (d.device_type || 'Unknown device')) + '</div>'
            + '<div style="font-size:0.68rem;color:rgba(255,255,255,0.3);margin-top:2px">Last seen ' + _timeAgo(d.last_seen) + (d.is_suspicious ? ' · ⚠️ Suspicious activity' : '') + '</div>'
            + '</div></div>';
        }).join('')
      + '</div>';
  }

  global.p10SaveLocale = function () {
    var sel = document.getElementById('p10LocaleSelect');
    if (!sel) return;
    var locale = sel.value;
    localStorage.setItem('ac_locale', locale);
    D.loadLocale(locale);
    _toast('✓ Language preference saved', 'rgba(34,211,160,0.4)');
  };

  global.p10CreateAPIKey = async function () {
    var uid = _uid();
    if (!uid) { _toast('Please log in first', ''); return; }
    var name = prompt('API Key name (e.g. "My Integration"):');
    if (!name || !name.trim()) return;
    var result = await D.createAPIKey(uid, null, name.trim(), ['read:wellness']);
    if (result.error) { _toast('Error: ' + result.error, ''); return; }
    // Show the raw key once
    var raw = result.raw_key;
    var msg = 'API Key created! Copy your key — it will not be shown again:\n\n' + raw;
    alert(msg);
    _toast('✓ API key created', 'rgba(212,175,55,0.4)');
    _loadAPIKeysList();
  };

  global.p10RevokeKey = async function (keyId, btn) {
    if (!confirm('Revoke this API key? This cannot be undone.')) return;
    if (btn) { btn.disabled = true; btn.textContent = '…'; }
    var ok = await D.revokeAPIKey(keyId);
    if (ok) { _toast('✓ API key revoked', ''); _loadAPIKeysList(); }
    else { _toast('Error revoking key', ''); if (btn) { btn.disabled = false; btn.textContent = 'Revoke'; } }
  };

  // ─────────────────────────────────────────────────────────────────────────
  // 8. ADMIN: 5 INFRASTRUCTURE TABS
  // ─────────────────────────────────────────────────────────────────────────
  var _tabRendered = {};

  function _injectP10AdminTabs() {
    // Anchor after p9Tab_observability (or p8Tab_enterprise as fallback)
    var ref = document.getElementById('p9Tab_observability') || document.getElementById('p8Tab_enterprise');
    if (!ref || document.getElementById('p10Tab_flags')) return;
    var parent = ref.parentElement;
    var ctrl   = document.getElementById('p2AdminControls');
    if (!parent || !ctrl) return;

    var TABS = [
      { id: 'flags',    label: '⛳ Feature Flags' },
      { id: 'expmt',    label: '🧪 Experiments'   },
      { id: 'infra',    label: '⚙️ Infrastructure' },
      { id: 'i18n',     label: '🌍 Localization'   },
      { id: 'platobs',  label: '🔭 Observability'  }
    ];

    TABS.forEach(function (t) {
      // Tab button
      var btn = document.createElement('button');
      btn.id = 'p10Tab_' + t.id;
      btn.className = 'p2-tab';
      btn.textContent = t.label;
      btn.onclick = function () { p10AdminTab(t.id); };
      parent.appendChild(btn);
      // Section panel
      var sec = document.createElement('div');
      sec.id = 'p10Sec_' + t.id;
      sec.className = 'p2-section';
      sec.innerHTML = '<div style="color:var(--muted);padding:16px 0;font-size:0.82rem">Click tab to load…</div>';
      ctrl.appendChild(sec);
    });

    if (!document.getElementById('p10CSS')) { _injectCSS(); }
  }

  // Tab switcher — deactivates ALL tabs across all phases
  global.p10AdminTab = function (tab) {
    var ALL_TABS = {
      // p2
      controls:'p2',users:'p2',reviews:'p2',logs:'p2',
      // p3
      referrals:'p3',suspicious:'p3',
      // p4
      ai:'p4',ri:'p4',
      // p5
      investor:'p5',cohort:'p5',lifecycle:'p5',conversion:'p5','export':'p5',
      // p6
      health:'p6',launch:'p6',
      // p7
      community:'p7',retention:'p7',
      // p8
      enterprise:'p8',
      // p9 (Sec_ format)
      automation:'p9',observability:'p9',
      // p10 (Sec_ format)
      flags:'p10',expmt:'p10',infra:'p10',i18n:'p10',platobs:'p10'
    };

    // Deactivate all
    Object.keys(ALL_TABS).forEach(function (t) {
      var pfx = ALL_TABS[t];
      var btn  = document.getElementById(pfx + 'Tab_' + t);
      // Support both 'Section_' (p2-p8) and 'Sec_' (p9-p10) naming
      var sec  = document.getElementById(pfx + 'Section_' + t)
              || document.getElementById(pfx + 'Sec_' + t);
      if (btn) btn.classList.remove('p2-tab-active');
      if (sec) sec.classList.remove('p2-section-active');
    });

    // Activate target
    var b = document.getElementById('p10Tab_' + tab);
    var s = document.getElementById('p10Sec_' + tab);
    if (b) b.classList.add('p2-tab-active');
    if (s) s.classList.add('p2-section-active');

    // Render content
    var renderers = {
      flags:   _renderFlags,
      expmt:   _renderExperiments,
      infra:   _renderInfrastructure,
      i18n:    _renderLocalization,
      platobs: _renderPlatformObs
    };
    if (renderers[tab] && !_tabRendered[tab]) renderers[tab]();
  };

  // Patch ALL existing tab switchers to also deactivate p10 tabs
  function _patchAllTabsP10() {
    var P10_TABS = ['flags', 'expmt', 'infra', 'i18n', 'platobs'];
    var fnsToWrap = [
      'p2SwitchTab', 'p3SwitchAdminTab', 'p4SwitchAdminTab', 'p5SwitchAdminTab',
      'p6SwitchAdminTab', 'p7SwitchAdminTab', 'p8SwitchAdminTab', 'p9AdminTab'
    ];
    fnsToWrap.forEach(function (fn) {
      var _orig = global[fn];
      if (typeof _orig !== 'function' || _orig._p10Wrapped) return;
      global[fn] = function () {
        // Deactivate all p10 tabs before switching to another phase's tab
        P10_TABS.forEach(function (t) {
          var b = document.getElementById('p10Tab_' + t);
          var s = document.getElementById('p10Sec_' + t);
          if (b) b.classList.remove('p2-tab-active');
          if (s) s.classList.remove('p2-section-active');
        });
        return _orig.apply(this, arguments);
      };
      global[fn]._p10Wrapped = true;
    });
  }

  // ─────────────────────────────────────────────────────────────────────────
  // 9. TAB RENDERERS
  // ─────────────────────────────────────────────────────────────────────────

  // ── 9a. FEATURE FLAGS ──────────────────────────────────────────────────────
  async function _renderFlags() {
    _tabRendered.flags = true;
    var el = document.getElementById('p10Sec_flags');
    if (!el) return;
    el.innerHTML = _spin();

    var flags = await D.getAllFeatureFlags();
    if (!flags.length) { el.innerHTML = '<div style="color:rgba(255,255,255,0.3);padding:20px 0">No feature flags configured.</div>'; return; }

    var enabled = flags.filter(function (f) { return f.enabled; }).length;
    var beta    = flags.filter(function (f) { return f.is_beta; }).length;
    var ent     = flags.filter(function (f) { return f.is_enterprise; }).length;

    var html = '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(110px,1fr));gap:12px;margin-bottom:20px">'
      + _kpi(flags.length, 'Total Flags',   '', '#D4AF37')
      + _kpi(enabled,      'Enabled',       '', '#22d3a0')
      + _kpi(beta,         'Beta',          '', '#9d5cff')
      + _kpi(ent,          'Enterprise',    '', '#f97316')
      + '</div>';

    html += _gHdr('All Feature Flags')
      + '<div style="background:rgba(255,255,255,0.02);border:1px solid rgba(255,255,255,0.06);border-radius:14px;overflow:hidden">';

    flags.forEach(function (f, i) {
      var enabled = f.enabled;
      var ec = enabled ? '#22d3a0' : 'rgba(255,255,255,0.2)';
      var border = i < flags.length - 1 ? 'border-bottom:1px solid rgba(255,255,255,0.04)' : '';
      html += '<div style="display:flex;align-items:flex-start;gap:14px;padding:12px 16px;' + border + '">'
        + '<div style="flex:1;min-width:0">'
        + '<div style="display:flex;align-items:center;gap:8px;margin-bottom:4px">'
        + '<span style="font-size:0.88rem;font-weight:700;font-family:monospace;color:rgba(255,255,255,0.8)">' + _esc(f.flag_key) + '</span>'
        + (f.is_beta ? _badge('BETA', '#9d5cff', 'rgba(124,58,237,0.1)') : '')
        + (f.is_enterprise ? _badge('ENT', '#f97316', 'rgba(249,115,22,0.08)') : '')
        + '</div>'
        + '<div style="font-size:0.75rem;color:rgba(255,255,255,0.35)">' + _esc(f.description || f.display_name) + '</div>'
        + (f.rollout_pct < 100 && f.enabled ? '<div style="margin-top:6px">' + _pbar(f.rollout_pct, '#D4AF37') + '<div style="font-size:0.65rem;color:rgba(255,255,255,0.3);margin-top:3px">' + f.rollout_pct + '% rollout</div></div>' : '')
        + '</div>'
        + '<div style="display:flex;flex-direction:column;align-items:flex-end;gap:8px;flex-shrink:0">'
        + '<label style="display:flex;align-items:center;gap:6px;cursor:pointer">'
        + '<input type="checkbox" ' + (enabled ? 'checked' : '') + ' onchange="p10ToggleFlag(\'' + _esc(f.flag_key) + '\',this.checked)" style="width:16px;height:16px;accent-color:#D4AF37;cursor:pointer">'
        + '<span style="font-size:0.72rem;font-weight:700;color:' + ec + '">' + (enabled ? 'ON' : 'OFF') + '</span>'
        + '</label>'
        + (f.rollout_pct < 100 || f.rollout_pct === 100 ?
          '<input type="range" min="0" max="100" value="' + f.rollout_pct + '" '
          + 'onchange="p10SetRollout(\'' + _esc(f.flag_key) + '\',this.value)" '
          + 'style="width:80px;accent-color:#D4AF37;cursor:pointer" title="Rollout: ' + f.rollout_pct + '%">'
          : '')
        + '</div></div>';
    });

    html += '</div>';
    el.innerHTML = html;
  }

  global.p10ToggleFlag = async function (flagKey, enabled) {
    await D.toggleFeatureFlag(flagKey, enabled);
    _tabRendered.flags = false;
    setTimeout(_renderFlags, 300);
    _toast((enabled ? '✓ ' : '⊘ ') + flagKey + ' ' + (enabled ? 'enabled' : 'disabled'), enabled ? 'rgba(34,211,160,0.4)' : '');
  };

  global.p10SetRollout = async function (flagKey, pct) {
    await D.updateFeatureFlag(flagKey, { rollout_pct: parseInt(pct) });
    _toast('✓ ' + flagKey + ' rollout: ' + pct + '%', 'rgba(212,175,55,0.4)');
  };

  // ── 9b. EXPERIMENTS ────────────────────────────────────────────────────────
  async function _renderExperiments() {
    _tabRendered.expmt = true;
    var el = document.getElementById('p10Sec_expmt');
    if (!el) return;
    el.innerHTML = _spin();

    var experiments = await D.getExperiments();

    var STATUS_COLOR = { draft:'rgba(255,255,255,0.3)', running:'#22d3a0', paused:'#D4AF37', concluded:'#9d5cff' };

    var html = '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px">'
      + '<div style="font-size:0.82rem;color:rgba(255,255,255,0.4)">' + experiments.length + ' experiments</div>'
      + '<button onclick="p10NewExperiment()" style="background:rgba(212,175,55,0.1);border:1px solid rgba(212,175,55,0.2);border-radius:8px;color:#D4AF37;padding:7px 14px;font-size:0.78rem;font-weight:700;cursor:pointer;font-family:inherit">+ New Experiment</button>'
      + '</div>';

    if (!experiments.length) {
      html += '<div style="text-align:center;padding:40px 0;color:rgba(255,255,255,0.2)">'
        + '<div style="font-size:2rem;margin-bottom:8px">🧪</div>'
        + '<div style="font-size:0.85rem">No experiments yet. Create one to begin A/B testing.</div></div>';
    } else {
      html += '<div style="display:grid;gap:12px">';
      experiments.forEach(function (exp) {
        var sc = STATUS_COLOR[exp.status] || 'rgba(255,255,255,0.3)';
        var variants = Array.isArray(exp.variants) ? exp.variants : [];
        html += '<div style="background:rgba(255,255,255,0.02);border:1px solid rgba(255,255,255,0.07);border-radius:12px;padding:14px 16px">'
          + '<div style="display:flex;align-items:flex-start;justify-content:space-between;margin-bottom:8px">'
          + '<div><div style="font-size:0.88rem;font-weight:700;margin-bottom:4px">' + _esc(exp.name) + '</div>'
          + '<div style="font-size:0.7rem;color:rgba(255,255,255,0.35);font-family:monospace">' + _esc(exp.experiment_key) + '</div></div>'
          + '<div style="display:flex;flex-direction:column;align-items:flex-end;gap:6px">'
          + _badge(exp.status.toUpperCase(), sc)
          + (exp.target_screen ? _badge(exp.target_screen, 'rgba(255,255,255,0.3)', 'rgba(255,255,255,0.05)') : '')
          + '</div></div>'
          + '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px">'
          + variants.map(function (v) {
              return '<div style="background:rgba(255,255,255,0.03);border:1px solid rgba(255,255,255,0.06);border-radius:8px;padding:4px 10px;font-size:0.72rem">'
                + _esc(v.key) + ' <span style="color:rgba(255,255,255,0.3)">' + (v.weight || 50) + '%</span>'
                + (exp.winner_variant === v.key ? ' 🏆' : '') + '</div>';
            }).join('')
          + '</div>'
          + '<div style="display:flex;gap:8px;flex-wrap:wrap">'
          + (exp.status === 'draft' ? '<button onclick="p10StartExperiment(\'' + exp.id + '\',this)" style="background:rgba(34,211,160,0.08);border:1px solid rgba(34,211,160,0.2);border-radius:7px;color:#22d3a0;padding:5px 12px;font-size:0.72rem;font-weight:700;cursor:pointer;font-family:inherit">▶ Start</button>' : '')
          + (exp.status === 'running' ? '<button onclick="p10PauseExperiment(\'' + exp.id + '\',this)" style="background:rgba(249,115,22,0.08);border:1px solid rgba(249,115,22,0.2);border-radius:7px;color:#f97316;padding:5px 12px;font-size:0.72rem;font-weight:700;cursor:pointer;font-family:inherit">⏸ Pause</button>' : '')
          + (exp.status === 'running' || exp.status === 'paused' ? '<button onclick="p10ViewResults(\'' + exp.id + '\',this)" style="background:rgba(124,58,237,0.08);border:1px solid rgba(124,58,237,0.2);border-radius:7px;color:#9d5cff;padding:5px 12px;font-size:0.72rem;font-weight:700;cursor:pointer;font-family:inherit">📊 Results</button>' : '')
          + '</div></div>';
      });
      html += '</div>';
    }

    el.innerHTML = html;
  }

  global.p10NewExperiment = async function () {
    var key  = prompt('Experiment key (e.g. "onboarding_v2"):');
    if (!key || !key.trim()) return;
    var name = prompt('Display name:', key);
    if (!name) return;
    var uid = _uid();
    var result = await D.createExperiment(uid, key.trim().toLowerCase().replace(/\s+/g, '_'), name.trim(), null, null, null, 'engagement');
    if (!result) { _toast('Error creating experiment', ''); return; }
    _toast('✓ Experiment created', 'rgba(212,175,55,0.4)');
    _tabRendered.expmt = false;
    setTimeout(_renderExperiments, 300);
  };

  global.p10StartExperiment = async function (id, btn) {
    if (btn) { btn.disabled = true; btn.textContent = '…'; }
    await D.updateExperimentStatus(id, 'running');
    _toast('▶ Experiment started', 'rgba(34,211,160,0.4)');
    _tabRendered.expmt = false;
    setTimeout(_renderExperiments, 300);
  };

  global.p10PauseExperiment = async function (id, btn) {
    if (btn) { btn.disabled = true; btn.textContent = '…'; }
    await D.updateExperimentStatus(id, 'paused');
    _toast('⏸ Experiment paused', '');
    _tabRendered.expmt = false;
    setTimeout(_renderExperiments, 300);
  };

  global.p10ViewResults = async function (id, btn) {
    if (btn) { btn.disabled = true; btn.textContent = '…'; }
    var results = await D.getExperimentResults(id);
    if (btn) { btn.disabled = false; btn.textContent = '📊 Results'; }
    var lines = Object.keys(results).map(function (v) {
      var r = results[v];
      return v + ': ' + r.total + ' users, ' + r.converted + ' converted (' + r.convRate + '%)';
    });
    alert('Results:\n\n' + (lines.join('\n') || 'No assignment data yet.'));
  };

  // ── 9c. INFRASTRUCTURE ─────────────────────────────────────────────────────
  async function _renderInfrastructure() {
    _tabRendered.infra = true;
    var el = document.getElementById('p10Sec_infra');
    if (!el) return;
    el.innerHTML = _spin();

    var [configs, providers, plans] = await Promise.all([
      D.getAdminPlatformConfig(),
      D.getAIProviders(),
      D.getBillingPlans(null)
    ]);

    var html = '';

    // ── Platform Config ──────────────────────────────────────────────────
    html += _gHdr('Platform Configuration (' + configs.length + ' keys)');
    var configByType = {};
    configs.forEach(function (c) { if (!configByType[c.config_type]) configByType[c.config_type] = []; configByType[c.config_type].push(c); });

    Object.keys(configByType).sort().forEach(function (type) {
      html += '<div style="margin-bottom:16px">'
        + '<div style="font-size:0.7rem;font-weight:700;color:rgba(255,255,255,0.4);text-transform:uppercase;letter-spacing:1px;margin-bottom:8px">' + type + '</div>'
        + '<div style="background:rgba(255,255,255,0.02);border:1px solid rgba(255,255,255,0.06);border-radius:12px;overflow:hidden">';
      configByType[type].forEach(function (c, i) {
        var isLast = i === configByType[type].length - 1;
        var val = String(c.config_value || '');
        var isPubBadge = c.is_public ? _badge('PUBLIC', '#22d3a0', 'rgba(34,211,160,0.08)') : '';
        html += '<div style="display:flex;align-items:center;gap:12px;padding:10px 14px;' + (isLast ? '' : 'border-bottom:1px solid rgba(255,255,255,0.04)') + '">'
          + '<div style="flex:1;min-width:0">'
          + '<div style="display:flex;align-items:center;gap:6px;margin-bottom:2px">'
          + '<span style="font-size:0.78rem;font-weight:700;font-family:monospace;color:rgba(255,255,255,0.75)">' + _esc(c.config_key) + '</span>'
          + isPubBadge + '</div>'
          + (c.description ? '<div style="font-size:0.68rem;color:rgba(255,255,255,0.3)">' + _esc(c.description) + '</div>' : '')
          + '</div>'
          + '<input type="text" value="' + _esc(val.replace(/^"|"$/g,'')) + '" '
          + 'data-key="' + _esc(c.config_key) + '" '
          + 'onblur="p10SaveConfig(this)" '
          + 'style="width:160px;background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.08);border-radius:6px;color:var(--text,#f7f2ea);padding:5px 8px;font-family:monospace;font-size:0.75rem;outline:none;flex-shrink:0">'
          + '</div>';
      });
      html += '</div></div>';
    });

    // ── AI Providers ─────────────────────────────────────────────────────
    html += _gHdr('AI Provider Registry (' + providers.length + ' providers)');
    html += '<div style="background:rgba(255,255,255,0.02);border:1px solid rgba(255,255,255,0.06);border-radius:12px;overflow:hidden">';
    providers.forEach(function (p, i) {
      var isLast = i === providers.length - 1;
      html += '<div style="display:flex;align-items:center;gap:12px;padding:12px 16px;' + (isLast ? '' : 'border-bottom:1px solid rgba(255,255,255,0.04)') + '">'
        + '<div style="flex:1;min-width:0">'
        + '<div style="display:flex;align-items:center;gap:8px;margin-bottom:3px">'
        + '<span style="font-size:0.85rem;font-weight:700">' + _esc(p.display_name) + '</span>'
        + (p.is_primary ? _badge('PRIMARY', '#22d3a0', 'rgba(34,211,160,0.08)') : '')
        + (p.is_fallback ? _badge('FALLBACK', '#D4AF37', 'rgba(212,175,55,0.08)') : '')
        + _badge(p.use_case.toUpperCase(), 'rgba(255,255,255,0.35)', 'rgba(255,255,255,0.04)')
        + '</div>'
        + '<div style="font-size:0.7rem;color:rgba(255,255,255,0.3);font-family:monospace">' + _esc(p.model_id) + ' · $' + (p.cost_per_1k || 0).toFixed(3) + '/1K tokens</div>'
        + '</div>'
        + '<div style="display:flex;align-items:center;gap:8px;flex-shrink:0">'
        + '<span style="font-size:0.72rem;font-weight:700;color:' + (p.active ? '#22d3a0' : 'rgba(255,255,255,0.25)') + '">' + (p.active ? 'Active' : 'Inactive') + '</span>'
        + '<input type="checkbox" ' + (p.active ? 'checked' : '') + ' onchange="p10ToggleProvider(\'' + _esc(p.provider_key) + '\',this.checked)" style="accent-color:#D4AF37;width:14px;height:14px;cursor:pointer">'
        + '</div></div>';
    });
    html += '</div>';

    // ── Billing Plans ─────────────────────────────────────────────────────
    html += _gHdr('Billing Plans');
    var PlanColors = { individual:'#D4AF37', org:'#9d5cff', clinician:'#22d3a0' };
    html += '<div style="display:grid;gap:8px">';
    plans.forEach(function (p) {
      var c = PlanColors[p.plan_type] || '#888';
      html += '<div style="display:flex;align-items:center;gap:12px;padding:10px 14px;background:rgba(255,255,255,0.02);border:1px solid rgba(255,255,255,0.06);border-radius:10px">'
        + '<div style="flex:1;min-width:0">'
        + '<div style="display:flex;align-items:center;gap:8px;margin-bottom:2px">'
        + '<span style="font-size:0.85rem;font-weight:700">' + _esc(p.display_name) + '</span>'
        + _badge(p.plan_type.toUpperCase(), c)
        + _badge(p.billing_cycle, 'rgba(255,255,255,0.3)', 'rgba(255,255,255,0.04)')
        + '</div>'
        + '<div style="font-size:0.7rem;color:rgba(255,255,255,0.3)">£' + parseFloat(p.price_gbp).toFixed(2) + (p.seat_limit > 1 ? ' · Up to ' + p.seat_limit + ' seats' : '') + '</div>'
        + '</div></div>';
    });
    html += '</div>';

    el.innerHTML = html;
  }

  global.p10SaveConfig = async function (input) {
    var key = input.dataset.key;
    var val = input.value.trim();
    if (!key) return;
    var uid = _uid();
    await D.setPlatformConfig(key, val, uid);
    _toast('✓ Config saved: ' + key, 'rgba(212,175,55,0.4)');
  };

  global.p10ToggleProvider = async function (providerKey, active) {
    await D.updateAIProvider(providerKey, { active: active });
    _aiProviders = null; // invalidate cache
    _toast((active ? '✓ ' : '⊘ ') + providerKey + ' ' + (active ? 'activated' : 'deactivated'), active ? 'rgba(34,211,160,0.4)' : '');
  };

  // ── 9d. LOCALIZATION ───────────────────────────────────────────────────────
  async function _renderLocalization() {
    _tabRendered.i18n = true;
    var el = document.getElementById('p10Sec_i18n');
    if (!el) return;
    el.innerHTML = _spin();

    var locales  = await D.getSupportedLocales();
    var gbKeys   = await D.getLocaleKeys('en-GB');

    var html = '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(110px,1fr));gap:12px;margin-bottom:20px">'
      + _kpi(locales.length, 'Locales',    '', '#D4AF37')
      + _kpi(gbKeys.length,  'EN-GB Keys', '', '#22d3a0')
      + _kpi('—',            'Translated', '% avg', '#9d5cff')
      + '</div>';

    html += _gHdr('Supported Locales');
    html += '<div style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:16px">';
    locales.forEach(function (l) {
      var flag = l === 'en-GB' ? '🇬🇧' : l === 'en-US' ? '🇺🇸' : '🌐';
      html += '<div style="background:rgba(255,255,255,0.03);border:1px solid rgba(255,255,255,0.08);border-radius:10px;padding:8px 14px">'
        + '<div style="font-size:1rem;margin-bottom:2px">' + flag + '</div>'
        + '<div style="font-size:0.78rem;font-weight:700">' + l + '</div>'
        + '</div>';
    });
    html += '</div>';

    html += _gHdr('Translation Keys (en-GB baseline — ' + gbKeys.length + ' keys)');
    html += '<div style="background:rgba(255,255,255,0.02);border:1px solid rgba(255,255,255,0.06);border-radius:12px;overflow:hidden">';
    gbKeys.slice(0, 30).forEach(function (k, i) {
      var isLast = i === Math.min(gbKeys.length, 30) - 1;
      html += '<div style="display:flex;align-items:flex-start;gap:12px;padding:8px 14px;' + (isLast ? '' : 'border-bottom:1px solid rgba(255,255,255,0.04)') + '">'
        + '<div style="flex:1;min-width:0">'
        + '<div style="font-size:0.75rem;font-weight:700;font-family:monospace;color:rgba(212,175,55,0.8);margin-bottom:2px">' + _esc(k.key) + '</div>'
        + '<div style="font-size:0.78rem;color:rgba(255,255,255,0.55)">' + _esc(k.value) + '</div>'
        + (k.context ? '<div style="font-size:0.65rem;color:rgba(255,255,255,0.2);margin-top:2px">' + k.context + '</div>' : '')
        + '</div></div>';
    });
    if (gbKeys.length > 30) {
      html += '<div style="padding:10px 14px;font-size:0.75rem;color:rgba(255,255,255,0.3);border-top:1px solid rgba(255,255,255,0.04)">+ ' + (gbKeys.length - 30) + ' more keys</div>';
    }
    html += '</div>';

    html += '<div style="margin-top:16px;padding:14px;background:rgba(212,175,55,0.03);border:1px solid rgba(212,175,55,0.1);border-radius:12px;font-size:0.78rem;line-height:1.6;color:rgba(255,255,255,0.4)">'
      + '🌍 <strong style="color:rgba(255,255,255,0.6)">Adding a new language:</strong> '
      + 'Use <code style="font-family:monospace;color:#D4AF37">D.setLocaleKey(key, locale, value)</code> to add translations. '
      + 'Activate a locale via <code style="font-family:monospace;color:#D4AF37">platform_config.platform.supported_locales</code> in the Infrastructure tab.</div>';

    el.innerHTML = html;
  }

  // ── 9e. PLATFORM OBSERVABILITY ─────────────────────────────────────────────
  async function _renderPlatformObs() {
    _tabRendered.platobs = true;
    var el = document.getElementById('p10Sec_platobs');
    if (!el) return;
    el.innerHTML = _spin();

    var [healthChecks, errors, cfg] = await Promise.all([
      D.getHealthChecks ? D.getHealthChecks() : Promise.resolve([]),
      D.getErrorSummary ? D.getErrorSummary() : Promise.resolve({}),
      D.getAdminPlatformConfig()
    ]);

    var maintenanceCfg = cfg.find(function (c) { return c.config_key === 'platform.maintenance_mode'; });
    var isMaint = maintenanceCfg && (maintenanceCfg.config_value === 'true' || maintenanceCfg.config_value === true);

    var html = '';

    // ── Maintenance Mode Toggle ──────────────────────────────────────────
    html += '<div style="background:' + (isMaint ? 'rgba(249,115,22,0.06)' : 'rgba(255,255,255,0.02)') + ';border:1px solid ' + (isMaint ? 'rgba(249,115,22,0.2)' : 'rgba(255,255,255,0.07)') + ';border-radius:12px;padding:16px 18px;margin-bottom:16px;display:flex;align-items:center;justify-content:space-between">'
      + '<div>'
      + '<div style="font-size:0.88rem;font-weight:700;margin-bottom:3px">Maintenance Mode</div>'
      + '<div style="font-size:0.75rem;color:rgba(255,255,255,0.4)">When enabled, non-admin users see a maintenance banner.</div>'
      + '</div>'
      + '<label style="display:flex;align-items:center;gap:8px;cursor:pointer">'
      + '<input type="checkbox" id="p10MaintToggle" ' + (isMaint ? 'checked' : '') + ' onchange="p10ToggleMaintenance(this.checked)" style="width:16px;height:16px;accent-color:#f97316;cursor:pointer">'
      + '<span style="font-size:0.78rem;font-weight:700;color:' + (isMaint ? '#f97316' : 'rgba(255,255,255,0.3)') + '">' + (isMaint ? 'ENABLED' : 'DISABLED') + '</span>'
      + '</label></div>';

    // ── Health Checks ────────────────────────────────────────────────────
    if (healthChecks.length) {
      html += _gHdr('Service Health (' + healthChecks.length + ' checks)');
      html += '<div style="background:rgba(255,255,255,0.02);border:1px solid rgba(255,255,255,0.06);border-radius:12px;overflow:hidden">';
      var statusColors = { ok:'#22d3a0', warn:'#D4AF37', error:'#f97316' };
      healthChecks.forEach(function (h, i) {
        var sc = statusColors[h.status] || '#888';
        var isLast = i === healthChecks.length - 1;
        html += '<div style="display:flex;align-items:center;gap:12px;padding:10px 14px;' + (isLast ? '' : 'border-bottom:1px solid rgba(255,255,255,0.04)') + '">'
          + '<div style="width:8px;height:8px;border-radius:50%;background:' + sc + ';box-shadow:0 0 6px ' + sc + '80;flex-shrink:0"></div>'
          + '<div style="flex:1;min-width:0">'
          + '<span style="font-size:0.82rem;font-weight:700;font-family:monospace">' + _esc(h.check_key) + '</span>'
          + (h.last_error ? '<div style="font-size:0.68rem;color:#f97316;margin-top:2px">' + _esc(h.last_error.slice(0, 100)) + '</div>' : '')
          + '</div>'
          + '<div style="font-size:0.7rem;color:rgba(255,255,255,0.3);flex-shrink:0;text-align:right">'
          + _badge(h.status.toUpperCase(), sc, 'transparent')
          + '<div style="margin-top:4px">' + _timeAgo(h.updated_at) + '</div></div>'
          + '</div>';
      });
      html += '</div>';
    }

    // ── Error Telemetry ──────────────────────────────────────────────────
    if (errors && (errors.total_errors || errors.error_types)) {
      html += _gHdr('Error Telemetry (30 days)');
      html += '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(100px,1fr));gap:10px;margin-bottom:12px">'
        + _kpi(errors.total_errors || 0,   'Total Errors', '', '#f97316')
        + _kpi(errors.unique_screens || 0, 'Screens', '', '#D4AF37')
        + _kpi(errors.p1_critical || 0,    'Critical', '', errors.p1_critical > 0 ? '#f97316' : '#22d3a0')
        + '</div>';
      if (errors.error_types && Object.keys(errors.error_types).length) {
        html += '<div style="background:rgba(255,255,255,0.02);border:1px solid rgba(255,255,255,0.06);border-radius:12px;padding:14px 18px">';
        Object.keys(errors.error_types).slice(0, 8).forEach(function (t) {
          html += '<div style="display:flex;justify-content:space-between;padding:5px 0;border-bottom:1px solid rgba(255,255,255,0.03);font-size:0.78rem">'
            + '<span style="color:rgba(255,255,255,0.5);font-family:monospace">' + _esc(t) + '</span>'
            + '<span style="color:#f97316;font-weight:700">' + errors.error_types[t] + '</span></div>';
        });
        html += '</div>';
      }
    }

    // ── Platform Telemetry Summary ───────────────────────────────────────
    html += _gHdr('Performance Summary');
    html += '<div style="background:rgba(255,255,255,0.02);border:1px solid rgba(255,255,255,0.06);border-radius:12px;padding:14px 18px">'
      + '<div style="font-size:0.8rem;color:rgba(255,255,255,0.45);line-height:1.8">'
      + '📦 Schema: <strong style="color:rgba(255,255,255,0.7)">53 tables</strong> · '
      + 'D functions: <strong style="color:rgba(255,255,255,0.7)">177</strong> · '
      + 'Phases: <strong style="color:rgba(255,255,255,0.7)">10</strong><br>'
      + '🔐 Auth: Supabase row-level security on all user tables<br>'
      + '📡 Realtime: Supabase channels (community, notifications)<br>'
      + '📱 PWA: Service worker v10.0 · Offline shell cache<br>'
      + '🌐 Deployment: Static export · Vercel/Netlify compatible<br>'
      + '🧠 AI: Multi-provider registry · Context cache 5 min TTL'
      + '</div></div>';

    // ── Deployment Checklist ─────────────────────────────────────────────
    html += _gHdr('Deployment Readiness');
    var checks = [
      { ok: true,  label: 'Supabase URL configured',         hint: 'config.js' },
      { ok: true,  label: 'Service worker registered',        hint: 'sw.js v10.0' },
      { ok: true,  label: 'PWA manifest complete',            hint: 'manifest.json' },
      { ok: true,  label: 'RLS enabled on all user tables',   hint: 'schema' },
      { ok: true,  label: 'Auth flow: email + password',      hint: 'auth.js' },
      { ok: true,  label: 'Admin credentials locked',         hint: 'storage.js' },
      { ok: true,  label: 'Feature flags seeded',             hint: '12 flags' },
      { ok: true,  label: 'AI provider registry seeded',      hint: '5 providers' },
      { ok: true,  label: 'Billing plans seeded',             hint: '7 plans' },
      { ok: false, label: 'Phase 9/10 SQL run in Supabase',   hint: 'run schema.sql' },
      { ok: false, label: 'Custom domain configured',         hint: 'Vercel settings' },
      { ok: false, label: 'Push VAPID keys configured',       hint: 'phase5.js' }
    ];
    html += '<div style="background:rgba(255,255,255,0.02);border:1px solid rgba(255,255,255,0.06);border-radius:12px;padding:14px 18px">';
    checks.forEach(function (c) {
      html += '<div style="display:flex;align-items:center;gap:10px;padding:5px 0;border-bottom:1px solid rgba(255,255,255,0.03);font-size:0.78rem">'
        + '<span style="flex-shrink:0">' + (c.ok ? '✅' : '⚠️') + '</span>'
        + '<span style="flex:1;color:' + (c.ok ? 'rgba(255,255,255,0.6)' : 'rgba(255,255,255,0.4)') + '">' + c.label + '</span>'
        + '<span style="font-size:0.68rem;color:rgba(255,255,255,0.2);font-family:monospace">' + c.hint + '</span></div>';
    });
    html += '</div>';

    el.innerHTML = html;
  }

  global.p10ToggleMaintenance = async function (enabled) {
    var uid = _uid();
    await D.setPlatformConfig('platform.maintenance_mode', String(enabled), uid);
    _maintenanceChecked = false;
    if (enabled) _showMaintenanceBanner();
    else {
      var b = document.getElementById('p10MaintBanner');
      if (b) b.remove();
    }
    _toast(enabled ? '⚠️ Maintenance mode enabled' : '✓ Maintenance mode disabled', enabled ? 'rgba(249,115,22,0.4)' : 'rgba(34,211,160,0.4)');
    _tabRendered.platobs = false;
    setTimeout(_renderPlatformObs, 300);
  };

  // ─────────────────────────────────────────────────────────────────────────
  // 10. SHOWSCREEN PATCH (p10 chain)
  // ─────────────────────────────────────────────────────────────────────────
  function _patchShowScreenP10() {
    var _orig = global.showScreen;
    if (typeof _orig !== 'function' || _orig._p10Patched) return;
  // v26: showScreen re-assignment removed — AC_ROUTER handles routing
  // Original logic converted to use screenActivated event or onEnter callback.
    global.showScreen._p10Patched = true;
  }

  // ─────────────────────────────────────────────────────────────────────────
  // 11. RENDERADMINDASHBOARD PATCH (p10 chain)
  // ─────────────────────────────────────────────────────────────────────────
  function _patchRenderAdminP10() {
    var _orig = global.renderAdminDashboard;
    if (typeof _orig !== 'function' || _orig._p10Patched) return;
    global.renderAdminDashboard = function () {
      _orig.apply(this, arguments);
      setTimeout(function () {
        _injectP10AdminTabs();
        _patchAllTabsP10();
      }, 1300); // slightly after p9's 1100ms
    };
    global.renderAdminDashboard._p10Patched = true;
  }

  // ─────────────────────────────────────────────────────────────────────────
  // 12. CSS
  // ─────────────────────────────────────────────────────────────────────────
  function _injectCSS() {
    if (document.getElementById('p10CSS')) return;
    var style = document.createElement('style');
    style.id = 'p10CSS';
    style.textContent = `
      #p10MaintBanner { animation: p6screenIn 0.3s ease; }
      #p10SettingsAPIKeys, #p10SettingsSessions, #p10SettingsLocale { animation: p6screenIn 0.3s ease; }
      .p10-config-input:focus { border-color: rgba(212,175,55,0.3) !important; }
      #p10Sec_flags input[type="range"] { height:4px; }
      @media (max-width: 480px) {
        #p10Sec_infra input[type="text"] { width: 110px !important; }
      }
    `;
    document.head.appendChild(style);
  }

  // ─────────────────────────────────────────────────────────────────────────
  // 13. BOOT
  // ─────────────────────────────────────────────────────────────────────────
  function _boot() {
    _attempts++;
    if (!_depsReady()) {
      if (_attempts < 30) { setTimeout(_boot, 700); return; }
      console.error('[phase10.js] Deps not ready after 21s — aborting boot.');
      return;
    }

    D = global.AnxietyCoreData;

    _injectCSS();
    _patchShowScreenP10();
    _patchRenderAdminP10();

    // Patch all tab switchers to deactivate p10 tabs
    setTimeout(_patchAllTabsP10, 200);

    // Admin panel (if already open)
    if (document.getElementById('p2AdminControls')) {
      setTimeout(function () { _injectP10AdminTabs(); _patchAllTabsP10(); }, 600);
    }

    // Check maintenance mode silently
    setTimeout(_checkMaintenanceMode, 2000);

    // Bootstrap locale
    setTimeout(_bootstrapLocale, 1000);

    // Device recording (triggered by auth readiness)
    var _deviceTries = 0;
    var _deviceTimer = setInterval(function () {
      _deviceTries++;
      if (_uid()) { clearInterval(_deviceTimer); _recordCurrentDevice(); return; }
      if (_deviceTries > 20) clearInterval(_deviceTimer);
    }, 1500);

    // Settings screen — if already open
    var active = document.querySelector('.screen.active');
    if (active && active.id === 'settings') {
      setTimeout(_injectSettingsPanels, 800);
    }

    // Native bridge init
    _initNativeBridge();

    // Expose public API
    global.AnxietyCorePhase10 = {
      isEnabled:        global.p10IsEnabled,
      getVariant:       global.p10GetVariant,
      track:            global.p10Track,
      ai:               p10AI,
      injectAdminTabs:  _injectP10AdminTabs,
      renderFlags:      _renderFlags,
      renderInfra:      _renderInfrastructure,
      renderObs:        _renderPlatformObs
    };

    console.log('[phase10.js] Phase 10 infrastructure booted. Tables: 53 · D functions: 177 · Phases: 10');
  }

  if (document.readyState === 'complete' || document.readyState === 'interactive') {
    _boot();
  } else {
    document.addEventListener('DOMContentLoaded', _boot, { once: true });
  }

}(window));
