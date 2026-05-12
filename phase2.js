/**
 * AnxietyCore — phase2.js
 * Phase 2: Premium Access + Beta Control + Admin Overrides
 *
 * Adds to existing admin dashboard (non-destructive):
 *  - Global Beta Mode master toggle
 *  - Hide Paywall / Hide Pricing toggles
 *  - Tester Limit control
 *  - Registrations Open toggle
 *  - Global Override toggle
 *  - Admin user management (Supabase-powered: grant/revoke premium, beta, ban)
 *  - Reviews moderation tab
 *  - Admin logs tab
 *  - Premium banners (dynamic based on Supabase access state)
 *  - Live Supabase-backed testimonials page
 *
 * RULES:
 *  - NEVER rewrites existing admin HTML from scratch
 *  - ONLY injects new tabs + sections into existing admin screen
 *  - NEVER modifies storage.js
 *  - Routes all mutations through AnxietyCoreData + logs via logAdminAction
 */

(function (global) {
  'use strict';

  // ─────────────────────────────────────────────────────────────────────────
  // BOOT GUARD
  // ─────────────────────────────────────────────────────────────────────────
  function _depsReady() {
    return (
      typeof global.AnxietyCoreData   !== 'undefined' &&
      typeof global.AnxietyCoreAccess !== 'undefined'
    );
  }

  // ─────────────────────────────────────────────────────────────────────────
  // ADMIN HELPERS
  // ─────────────────────────────────────────────────────────────────────────
  function _getAdminUser() {
    return global.currentSupabaseUser || null;
  }

  async function _log(action, targetUserId, targetEmail, details) {
    var admin = _getAdminUser();
    if (!admin) return;
    await AnxietyCoreData.logAdminAction(
      admin.id, admin.email, action, targetUserId || null, targetEmail || null, details || {}
    );
  }

  function _showAdminToast(msg, type) {
    if (typeof showToast === 'function') showToast(msg, type || 'success');
  }

  // ─────────────────────────────────────────────────────────────────────────
  // 1. ADMIN DASHBOARD EXTENSION — inject Phase 2 sections
  // ─────────────────────────────────────────────────────────────────────────

  function _injectPhase2UI() {
    var adminScreen = document.getElementById('admin');
    if (!adminScreen) return;

    // Avoid double-injection
    if (document.getElementById('p2AdminControls')) return;

    var wrap = adminScreen.querySelector('div[style*="max-width:1100px"]');
    if (!wrap) return;

    // ── Phase 2 panel HTML ────────────────────────────────────────────────
    var panel = document.createElement('div');
    panel.id = 'p2AdminControls';
    panel.style.cssText = 'margin-top:24px';
    panel.innerHTML = _buildPhase2PanelHTML();
    wrap.appendChild(panel);

    // Populate immediately
    _renderP2Panel();
  }

  function _buildPhase2PanelHTML() {
    return `
      <!-- ═══ PHASE 2 ADMIN TABS ═══ -->
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:16px">
        <button id="p2Tab_controls"  class="p2-tab p2-tab-active" onclick="p2SwitchTab('controls')">⚙ Controls</button>
        <button id="p2Tab_users"     class="p2-tab"               onclick="p2SwitchTab('users')">👥 Users (Supabase)</button>
        <button id="p2Tab_reviews"   class="p2-tab"               onclick="p2SwitchTab('reviews')">⭐ Reviews</button>
        <button id="p2Tab_logs"      class="p2-tab"               onclick="p2SwitchTab('logs')">📋 Audit Log</button>
      </div>

      <style>
        .p2-tab {
          background: rgba(255,255,255,0.05);
          border: 1px solid rgba(212,175,55,0.15);
          border-radius: 10px;
          color: var(--muted, #888);
          padding: 8px 16px;
          font-size: 0.8rem;
          font-weight: 700;
          cursor: pointer;
          transition: all 0.2s;
          font-family: inherit;
          letter-spacing: 0.3px;
        }
        .p2-tab:hover { border-color: rgba(212,175,55,0.4); color: var(--text,#f0f0ff); }
        .p2-tab-active { background: rgba(212,175,55,0.12); border-color: rgba(212,175,55,0.4); color: #D4AF37 !important; }
        .p2-section { display:none; }
        .p2-section-active { display:block; }
        .p2-card { background: var(--bg2,#0e0e1a); border: 1px solid var(--border,rgba(255,255,255,0.07)); border-radius:16px; padding:24px; margin-bottom:16px; }
        .p2-toggle-row { display:flex; align-items:center; justify-content:space-between; padding:12px 0; border-bottom:1px solid rgba(255,255,255,0.05); }
        .p2-toggle-row:last-child { border-bottom:none; }
        .p2-toggle-label { font-size:0.9rem; font-weight:600; }
        .p2-toggle-desc  { font-size:0.78rem; color:var(--muted,#888); margin-top:2px; }
        .p2-toggle-btn   { background:rgba(255,255,255,0.07); border:1px solid rgba(255,255,255,0.12); border-radius:8px; color:var(--text); padding:6px 16px; font-size:0.8rem; font-weight:700; cursor:pointer; transition:all 0.2s; font-family:inherit; min-width:80px; }
        .p2-toggle-btn.on { background:rgba(34,211,160,0.15); border-color:rgba(34,211,160,0.4); color:#22d3a0; }
        .p2-toggle-btn.danger { background:rgba(255,107,107,0.1); border-color:rgba(255,107,107,0.3); color:#ff6b6b; }
        .p2-toggle-btn.gold { background:rgba(212,175,55,0.15); border-color:rgba(212,175,55,0.4); color:#D4AF37; }
        .p2-user-row { display:grid; grid-template-columns:1fr 1fr 1fr 1fr 120px; gap:12px; align-items:center; padding:12px 16px; border-bottom:1px solid rgba(255,255,255,0.04); font-size:0.82rem; }
        .p2-user-row:hover { background:rgba(255,255,255,0.02); }
        .p2-user-header { font-size:0.72rem; font-weight:700; letter-spacing:1.5px; text-transform:uppercase; color:var(--muted,#888); }
        .p2-badge { display:inline-flex; align-items:center; padding:2px 8px; border-radius:20px; font-size:0.68rem; font-weight:700; }
        .p2-badge.paid { background:rgba(34,211,160,0.12); color:#22d3a0; border:1px solid rgba(34,211,160,0.25); }
        .p2-badge.trial { background:rgba(212,175,55,0.12); color:#D4AF37; border:1px solid rgba(212,175,55,0.25); }
        .p2-badge.beta { background:rgba(124,58,237,0.12); color:#9d5cff; border:1px solid rgba(124,58,237,0.25); }
        .p2-badge.admin { background:rgba(212,175,55,0.2); color:#D4AF37; border:1px solid rgba(212,175,55,0.4); }
        .p2-badge.banned { background:rgba(255,107,107,0.1); color:#ff6b6b; border:1px solid rgba(255,107,107,0.25); }
        .p2-badge.none { background:rgba(255,255,255,0.04); color:var(--muted,#888); border:1px solid rgba(255,255,255,0.08); }
        .p2-review-card { background:rgba(255,255,255,0.03); border:1px solid rgba(255,255,255,0.07); border-radius:12px; padding:16px; margin-bottom:12px; }
        .p2-input { background:rgba(255,255,255,0.05); border:1px solid rgba(255,255,255,0.1); border-radius:8px; color:var(--text,#f0f0ff); padding:8px 12px; font-size:0.85rem; font-family:inherit; }
        .p2-mini-btn { background:rgba(255,255,255,0.05); border:1px solid rgba(255,255,255,0.1); border-radius:6px; color:var(--text); padding:4px 10px; font-size:0.72rem; font-weight:600; cursor:pointer; font-family:inherit; transition:all 0.15s; }
        .p2-mini-btn:hover { background:rgba(255,255,255,0.1); }
        .p2-log-row { padding:10px 0; border-bottom:1px solid rgba(255,255,255,0.04); font-size:0.82rem; display:grid; grid-template-columns:140px 140px 1fr 200px; gap:12px; align-items:start; }
      </style>

      <!-- ─── CONTROLS TAB ─── -->
      <div id="p2Section_controls" class="p2-section p2-section-active">
        <div class="p2-card">
          <div style="font-size:0.72rem;font-weight:700;letter-spacing:2px;text-transform:uppercase;color:#D4AF37;margin-bottom:16px">🌐 Global Access Controls</div>
          <div id="p2ControlsGrid">
            <div style="color:var(--muted);font-size:0.85rem;padding:20px 0">Loading settings…</div>
          </div>
        </div>
        <div class="p2-card">
          <div style="font-size:0.72rem;font-weight:700;letter-spacing:2px;text-transform:uppercase;color:#D4AF37;margin-bottom:16px">👥 Registration Limits</div>
          <div id="p2RegStats" style="margin-bottom:16px;font-size:0.88rem">Loading…</div>
          <div id="p2BetaStatRow" style="display:flex;gap:10px;margin-bottom:16px;font-size:0.88rem"></div>
          <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
            <input id="p2TesterLimitInput" type="number" class="p2-input" placeholder="Tester limit (default 500)" style="width:200px"/>
            <button class="p2-toggle-btn" onclick="p2SetTesterLimit()">Set Limit</button>
            <div id="p2TesterLimitMsg" style="font-size:0.82rem;color:#22d3a0"></div>
          </div>
        </div>
      </div>

      <!-- ─── USERS TAB ─── -->
      <div id="p2Section_users" class="p2-section">
        <div class="p2-card">
          <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:16px;gap:12px;flex-wrap:wrap">
            <div style="font-size:0.72rem;font-weight:700;letter-spacing:2px;text-transform:uppercase;color:#D4AF37">Supabase Users</div>
            <input id="p2UserSearch" type="text" class="p2-input" placeholder="Search email…" oninput="p2FilterUsers()" style="width:200px"/>
          </div>
          <div id="p2UsersPanel">
            <div style="color:var(--muted);font-size:0.85rem;padding:20px 0">Loading users…</div>
          </div>
        </div>
      </div>

      <!-- ─── REVIEWS TAB ─── -->
      <div id="p2Section_reviews" class="p2-section">
        <div class="p2-card">
          <div style="font-size:0.72rem;font-weight:700;letter-spacing:2px;text-transform:uppercase;color:#D4AF37;margin-bottom:16px">Review Moderation</div>
          <div id="p2ReviewsPanel">
            <div style="color:var(--muted);font-size:0.85rem;padding:20px 0">Loading reviews…</div>
          </div>
        </div>
      </div>

      <!-- ─── LOGS TAB ─── -->
      <div id="p2Section_logs" class="p2-section">
        <div class="p2-card">
          <div style="font-size:0.72rem;font-weight:700;letter-spacing:2px;text-transform:uppercase;color:#D4AF37;margin-bottom:16px">Admin Audit Log</div>
          <div id="p2LogsPanel">
            <div style="color:var(--muted);font-size:0.85rem;padding:20px 0">Loading logs…</div>
          </div>
        </div>
      </div>
    `;
  }

  // ─────────────────────────────────────────────────────────────────────────
  // 2. TAB SWITCHING
  // ─────────────────────────────────────────────────────────────────────────
  global.p2SwitchTab = function (tab) {
    var tabs     = ['controls', 'users', 'reviews', 'logs'];
    var sections = ['controls', 'users', 'reviews', 'logs'];

    tabs.forEach(function (t) {
      var btn = document.getElementById('p2Tab_' + t);
      if (btn) { btn.classList.remove('p2-tab-active'); }
    });
    sections.forEach(function (s) {
      var sec = document.getElementById('p2Section_' + s);
      if (sec) { sec.classList.remove('p2-section-active'); }
    });

    var activeBtn = document.getElementById('p2Tab_' + tab);
    var activeSec = document.getElementById('p2Section_' + tab);
    if (activeBtn) activeBtn.classList.add('p2-tab-active');
    if (activeSec) activeSec.classList.add('p2-section-active');

    // Load data on tab open
    if (tab === 'controls') _renderP2Controls();
    if (tab === 'users')    _renderP2Users();
    if (tab === 'reviews')  _renderP2Reviews();
    if (tab === 'logs')     _renderP2Logs();
  };

  // ─────────────────────────────────────────────────────────────────────────
  // 3. CONTROLS TAB RENDER
  // ─────────────────────────────────────────────────────────────────────────
  async function _renderP2Panel() {
    await _renderP2Controls();
    await _renderP2RegStats();
  }

  async function _renderP2Controls() {
    // Delegate to Settings Engine — animated toggles, debounce, live sync
    if (typeof AC_Settings !== 'undefined') {
      if (!AC_Settings.getState().lastFetch) await AC_Settings.fetchAll();
      AC_Settings.renderControlsGrid('p2ControlsGrid');
    } else {
      var el = document.getElementById('p2ControlsGrid');
      if (el) el.innerHTML = '<div style="color:#ff6b6b;font-size:0.83rem;padding:16px">⚠️ Settings engine not loaded. Refresh the page.</div>';
    }
  }

  async function _renderP2RegStats() {
    var el = document.getElementById('p2RegStats');
    if (!el) return;
    var count    = await AnxietyCoreData.getRegistrationCount();
    var settings = await AnxietyCoreData.getSiteSettings();
    var limit    = parseInt(settings['tester_limit']) || 500;
    var pct      = Math.min(100, Math.round((count / limit) * 100));
    var remaining = Math.max(0, limit - count);

    el.innerHTML = '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:12px;margin-bottom:12px">'
      + _p2StatBox('Registered', count, '#D4AF37')
      + _p2StatBox('Limit', limit, 'var(--muted,#888)')
      + _p2StatBox('Remaining', remaining, remaining < 50 ? '#ff6b6b' : '#22d3a0')
      + _p2StatBox('Filled', pct + '%', '#9d5cff')
      + '</div>';
    // Beta user count
    try {
      var betaResult = await AnxietyCoreData.supabase.from('beta_access').select('id', { count: 'exact', head: true });
      var betaCount  = betaResult.count || 0;
      var betaExpired = 0;
      try {
        var expiredR = await AnxietyCoreData.supabase.from('beta_access')
          .select('id', { count: 'exact', head: true })
          .lt('beta_expires_at', new Date().toISOString())
          .not('beta_expires_at', 'is', null);
        betaExpired = expiredR.count || 0;
      } catch(e) {}
      var betaStatEl = document.getElementById('p2BetaStatRow');
      if (betaStatEl) {
        betaStatEl.innerHTML = _p2StatCard(betaCount, 'Beta Users', 'var(--gold)')
          + _p2StatCard(betaExpired, 'Beta Expired', betaExpired > 0 ? 'var(--red)' : 'var(--muted)');
      }
    } catch(e) {}
  }

  function _p2StatBox(label, value, color) {
    return '<div style="background:rgba(255,255,255,0.03);border:1px solid rgba(255,255,255,0.07);border-radius:10px;padding:14px">'
      + '<div style="font-size:1.4rem;font-weight:800;color:' + color + '">' + value + '</div>'
      + '<div style="font-size:0.72rem;color:var(--muted,#888);font-weight:600;letter-spacing:1px;text-transform:uppercase;margin-top:4px">' + label + '</div>'
      + '</div>';
  }

  // p2ToggleSetting is kept for backward compatibility.
  // New code: AC_Settings.toggle() handles all saves with debounce + optimistic UI.
  global.p2ToggleSetting = async function (key, value) {
    if (typeof AC_Settings !== 'undefined') {
      await AC_Settings.toggle(key, value);
      // Refresh reg stats after any setting save
      await _renderP2RegStats();
    } else {
      // Fallback path (settings-engine.js not loaded)
      var result = await AnxietyCoreData.setSiteSetting(key, value ? 'true' : 'false');
      if (result && result.error) { _showAdminToast('Error: ' + result.error.message, 'error'); return; }
      await _log('set_' + key, null, null, { key: key, value: value });
      if (typeof AnxietyCoreAccess !== 'undefined') await AnxietyCoreAccess.refreshSettingsCache();
      await _renderP2Controls();
      await _renderP2RegStats();
      if (typeof updateTrialBanner === 'function') updateTrialBanner();
      _showAdminToast('Setting updated: ' + key + ' → ' + (value ? 'ON' : 'OFF'), 'success');
    }
  };

  global.p2SetTesterLimit = async function () {
    var input = document.getElementById('p2TesterLimitInput');
    var msg   = document.getElementById('p2TesterLimitMsg');
    var n = parseInt(input ? input.value : '') || 0;
    if (n < 1 || n > 100000) {
      if (msg) msg.style.color = '#ff6b6b', msg.textContent = 'Enter a number between 1 and 100,000.';
      return;
    }
    var result = await AnxietyCoreData.setTesterLimit(n);
    if (result && result.error) {
      if (msg) msg.style.color = '#ff6b6b', msg.textContent = 'Error: ' + result.error.message;
      return;
    }
    await _log('set_tester_limit', null, null, { limit: n });
    if (typeof AnxietyCoreAccess !== 'undefined') await AnxietyCoreAccess.refreshSettingsCache();
    if (msg) { msg.style.color = '#22d3a0'; msg.textContent = '✓ Limit set to ' + n; }
    await _renderP2RegStats();
    if (input) input.value = '';
  };

  // ─────────────────────────────────────────────────────────────────────────
  // 4. USERS TAB
  // ─────────────────────────────────────────────────────────────────────────
  var _p2UsersCache = [];

  async function _renderP2Users() {
    var el = document.getElementById('p2UsersPanel');
    if (!el) return;
    el.innerHTML = '<div style="color:var(--muted);font-size:0.85rem;padding:20px 0">Loading from Supabase…</div>';

    var [profiles, subscriptions, betaList] = await Promise.all([
      AnxietyCoreData.getAllProfiles(),
      AnxietyCoreData.getAllSubscriptions(),
      (async function () {
        // beta_access doesn't have a getAll — fetch via supabase directly
        var r = await AnxietyCoreData.supabase.from('beta_access').select('user_id');
        return (r.data || []).map(function (b) { return b.user_id; });
      })()
    ]);

    // Build a lookup
    var subMap  = {};
    subscriptions.forEach(function (s) { subMap[s.user_id] = s; });
    var betaSet = new Set(betaList);

    _p2UsersCache = profiles.map(function (p) {
      return {
        id:          p.id,
        email:       p.email       || '—',
        role:        p.role        || 'user',
        tier:        p.tier,
        banned:      p.banned,
        onboarding:  p.onboarding_completed,
        joined:      p.created_at ? new Date(p.created_at).toLocaleDateString('en-GB') : '—',
        sub:         subMap[p.id]  || null,
        isBeta:      betaSet.has(p.id)
      };
    });

    _p2RenderUsersTable(_p2UsersCache);
  }

  function _p2RenderUsersTable(users) {
    var el = document.getElementById('p2UsersPanel');
    if (!el) return;
    if (!users.length) {
      el.innerHTML = '<div style="color:var(--muted);font-size:0.85rem;padding:20px 0">No users found.</div>';
      return;
    }

    var headerRow = '<div class="p2-user-row p2-user-header" style="padding-bottom:8px">'
      + '<div>Email</div><div>Status</div><div>Tier / Sub</div><div>Joined</div><div>Actions</div></div>';

    var rows = users.map(function (u) {
      var statusBadge = u.banned
        ? '<span class="p2-badge banned">BANNED</span>'
        : u.role === 'admin' ? '<span class="p2-badge admin">ADMIN</span>'
        : u.isBeta ? '<span class="p2-badge beta">BETA</span>'
        : '<span class="p2-badge none">User</span>';

      var subBadge = u.sub && u.sub.status === 'active'
        ? '<span class="p2-badge paid">' + (u.sub.plan || '—') + '</span>'
        : u.sub && u.sub.status === 'trial'
        ? '<span class="p2-badge trial">Trial ' + (u.sub.plan || '') + '</span>'
        : u.tier ? '<span class="p2-badge trial">' + u.tier + '</span>'
        : '<span class="p2-badge none">Free</span>';

      var uid = JSON.stringify(u.id);
      var em  = JSON.stringify(u.email);

      var actions = '<div style="display:flex;gap:4px;flex-wrap:wrap">'
        + '<button class="p2-mini-btn" onclick="p2GrantPremium(' + uid + ',' + em + ')"  title="Grant premium">⚡</button>'
        + '<button class="p2-mini-btn" onclick="p2RevokePremium(' + uid + ',' + em + ')" title="Revoke premium">✕</button>'
        + (u.isBeta
          ? '<button class="p2-mini-btn" onclick="p2RevokeBeta(' + uid + ',' + em + ')" title="Revoke beta" style="color:#ff6b6b">β✕</button>'
            + '<button class="p2-mini-btn" onclick="p2ExtendBeta(' + uid + ',' + em + ')" title="Extend +7 days" style="color:#D4AF37;margin-left:2px">β+7</button>'
          : '<button class="p2-mini-btn" onclick="p2GrantBeta(' + uid + ',' + em + ')"  title="Grant 14-day beta">β+14</button>'
        )
        + (u.banned
          ? '<button class="p2-mini-btn" onclick="p2UnbanUser(' + uid + ',' + em + ')"  title="Unban" style="color:#22d3a0">🔓</button>'
          : '<button class="p2-mini-btn" onclick="p2BanUser(' + uid + ',' + em + ')"    title="Ban" style="color:#ff6b6b">🚫</button>'
        )
        + '<button class="p2-mini-btn" onclick="p2ResetOnboarding(' + uid + ',' + em + ')" title="Reset onboarding">↺</button>'
        + '</div>';

      return '<div class="p2-user-row">'
        + '<div style="font-size:0.8rem;word-break:break-all">' + u.email + '</div>'
        + '<div>' + statusBadge + '</div>'
        + '<div>' + subBadge + '</div>'
        + '<div style="color:var(--muted,#888)">' + u.joined + '</div>'
        + '<div>' + actions + '</div>'
        + '</div>';
    });

    el.innerHTML = '<div style="overflow-x:auto">' + headerRow + rows.join('') + '</div>';
  }

  global.p2FilterUsers = function () {
    var q = (document.getElementById('p2UserSearch') || {}).value || '';
    q = q.toLowerCase();
    var filtered = q
      ? _p2UsersCache.filter(function (u) { return u.email.toLowerCase().includes(q); })
      : _p2UsersCache;
    _p2RenderUsersTable(filtered);
  };

  // ── User action helpers ──────────────────────────────────────────────────
  global.p2GrantPremium = async function (userId, email) {
    var tier = prompt('Grant premium access to ' + email + '\nEnter tier: Core, Executive, or Elite', 'Core');
    if (!tier || !['Core','Executive','Elite'].includes(tier.trim())) return;
    tier = tier.trim();
    var result = await AnxietyCoreData.grantPremiumAccess(userId, tier, 'admin_grant', null);
    if (result && result.error) { _showAdminToast('Error: ' + result.error.message, 'error'); return; }
    await _log('grant_premium', userId, email, { tier });
    _showAdminToast('✓ ' + email + ' granted ' + tier + ' access', 'success');
    _renderP2Users();
  };

  global.p2RevokePremium = async function (userId, email) {
    if (!confirm('Revoke premium access for ' + email + '?')) return;
    var result = await AnxietyCoreData.revokePremiumAccess(userId, null);
    if (result && result.error) { _showAdminToast('Error: ' + result.error.message, 'error'); return; }
    await _log('revoke_premium', userId, email, {});
    _showAdminToast('✓ Premium revoked for ' + email, 'success');
    _renderP2Users();
  };

  global.p2GrantBeta = async function (userId, email) {
    var admin = _getAdminUser();
    var result = await AnxietyCoreData.grantBetaAccess(userId, admin ? admin.id : null, 'Admin grant');
    if (result && result.error) { _showAdminToast('Error: ' + result.error.message, 'error'); return; }
    await _log('grant_beta', userId, email, {});
    _showAdminToast('✓ Beta access granted to ' + email, 'success');
    _renderP2Users();
  };

  global.p2RevokeBeta = async function (userId, email) {
    if (!confirm('Revoke beta access for ' + email + '?')) return;
    var result = await AnxietyCoreData.revokeBetaAccess(userId);
    if (result && result.error) { _showAdminToast('Error: ' + result.error.message, 'error'); return; }
    await _log('revoke_beta', userId, email, {});
    _showAdminToast('✓ Beta access revoked for ' + email, 'success');
    _renderP2Users();
  };

  global.p2ExtendBeta = async function (userId, email) {
    if (!confirm('Extend beta access by 7 days for ' + email + '?')) return;
    if (typeof AnxietyCoreData.extendBetaAccess === 'function') {
      var result = await AnxietyCoreData.extendBetaAccess(userId, 7);
      if (result && result.error) { _showAdminToast('Error: ' + result.error.message, 'error'); return; }
    } else {
      var sb = window.AnxietyCoreData && window.AnxietyCoreData.supabase;
      if (!sb) { _showAdminToast('Supabase not available', 'error'); return; }
      var existing = await sb.from('beta_access').select('beta_expires_at').eq('user_id', userId).maybeSingle();
      var base = (existing.data && existing.data.beta_expires_at)
        ? new Date(Math.max(new Date(existing.data.beta_expires_at).getTime(), Date.now()))
        : new Date();
      var newExpiry = new Date(base.getTime() + 7 * 86400000).toISOString();
      var r = await sb.from('beta_access').update({ beta_expires_at: newExpiry }).eq('user_id', userId);
      if (r.error) { _showAdminToast('Error: ' + r.error.message, 'error'); return; }
    }
    await _log('extend_beta', userId, email, { days: 7 });
    _showAdminToast('Beta extended +7 days for ' + email, 'success');
    _renderP2Users();
  };

  global.p2BanUser = async function (userId, email) {
    if (!confirm('Ban user ' + email + '? They will lose access immediately.')) return;
    var result = await AnxietyCoreData.setUserBanned(userId, true);
    if (result && result.error) { _showAdminToast('Error: ' + result.error.message, 'error'); return; }
    await _log('ban_user', userId, email, {});
    _showAdminToast('✓ ' + email + ' banned', 'success');
    _renderP2Users();
  };

  global.p2UnbanUser = async function (userId, email) {
    var result = await AnxietyCoreData.setUserBanned(userId, false);
    if (result && result.error) { _showAdminToast('Error: ' + result.error.message, 'error'); return; }
    await _log('unban_user', userId, email, {});
    _showAdminToast('✓ ' + email + ' unbanned', 'success');
    _renderP2Users();
  };

  global.p2ResetOnboarding = async function (userId, email) {
    if (!confirm('Reset onboarding for ' + email + '? They will see the quiz again on next login.')) return;
    var result = await AnxietyCoreData.resetUserOnboarding(userId);
    if (result && result.error) { _showAdminToast('Error: ' + result.error.message, 'error'); return; }
    await _log('reset_onboarding', userId, email, {});
    _showAdminToast('✓ Onboarding reset for ' + email, 'success');
    _renderP2Users();
  };

  // ─────────────────────────────────────────────────────────────────────────
  // 5. REVIEWS TAB
  // ─────────────────────────────────────────────────────────────────────────
  async function _renderP2Reviews() {
    var el = document.getElementById('p2ReviewsPanel');
    if (!el) return;
    el.innerHTML = '<div style="color:var(--muted);font-size:0.85rem;padding:20px 0">Loading reviews…</div>';

    var reviews = await AnxietyCoreData.getAllReviews();
    if (!reviews.length) {
      el.innerHTML = '<div style="color:var(--muted);font-size:0.85rem;padding:20px 0">No reviews yet.</div>';
      return;
    }

    el.innerHTML = reviews.map(function (r) {
      var stars   = '★'.repeat(r.rating || 5);
      var status  = r.approved ? (r.featured ? '⭐ Featured' : '✅ Approved') : '⏳ Pending';
      var statusColor = r.approved ? (r.featured ? '#D4AF37' : '#22d3a0') : '#888';
      var rid = JSON.stringify(r.id);

      return '<div class="p2-review-card">'
        + '<div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap">'
        + '<div>'
        + '<div style="font-weight:700;font-size:0.9rem">' + (r.display_name || 'Anonymous') + '</div>'
        + '<div style="color:#D4AF37;font-size:0.9rem;margin:4px 0">' + stars + '</div>'
        + '<div style="font-size:0.85rem;color:var(--text);margin-top:6px;line-height:1.5">' + (r.body || '') + '</div>'
        + '<div style="font-size:0.72rem;color:var(--muted,#888);margin-top:8px">'
        + new Date(r.created_at).toLocaleDateString('en-GB') + ' &nbsp;·&nbsp; '
        + '<span style="color:' + statusColor + '">' + status + '</span>'
        + (r.verified ? ' &nbsp;·&nbsp; ✔ Verified' : '') + '</div>'
        + '</div>'
        + '<div style="display:flex;gap:6px;flex-shrink:0;flex-wrap:wrap">'
        + (!r.approved ? '<button class="p2-mini-btn" style="color:#22d3a0" onclick="p2ApproveReview(' + rid + ')">Approve</button>' : '')
        + (r.approved && !r.featured ? '<button class="p2-mini-btn" style="color:#D4AF37" onclick="p2FeatureReview(' + rid + ',true)">Feature</button>' : '')
        + (r.featured ? '<button class="p2-mini-btn" onclick="p2FeatureReview(' + rid + ',false)">Unfeature</button>' : '')
        + (r.approved ? '<button class="p2-mini-btn" style="color:#ff6b6b" onclick="p2HideReview(' + rid + ')">Hide</button>' : '')
        + '<button class="p2-mini-btn" style="color:#ff6b6b" onclick="p2DeleteReview(' + rid + ')">Delete</button>'
        + '</div>'
        + '</div>'
        + '</div>';
    }).join('');
  }

  global.p2ApproveReview = async function (id) {
    await AnxietyCoreData.adminApproveReview(id);
    await _log('approve_review', null, null, { review_id: id });
    _showAdminToast('Review approved', 'success');
    _renderP2Reviews();
    _refreshTestimonialsPage();
  };

  global.p2FeatureReview = async function (id, featured) {
    await AnxietyCoreData.featureReview(id, featured);
    await _log('feature_review', null, null, { review_id: id, featured: featured });
    _showAdminToast(featured ? 'Review featured' : 'Review unfeatured', 'success');
    _renderP2Reviews();
    _refreshTestimonialsPage();
  };

  global.p2HideReview = async function (id) {
    await AnxietyCoreData.hideReview(id);
    await _log('hide_review', null, null, { review_id: id });
    _showAdminToast('Review hidden', 'success');
    _renderP2Reviews();
    _refreshTestimonialsPage();
  };

  global.p2DeleteReview = async function (id) {
    if (!confirm('Permanently delete this review?')) return;
    await AnxietyCoreData.supabase.from('reviews').delete().eq('id', id);
    await _log('delete_review', null, null, { review_id: id });
    _showAdminToast('Review deleted', 'success');
    _renderP2Reviews();
    _refreshTestimonialsPage();
  };

  // ─────────────────────────────────────────────────────────────────────────
  // 6. LOGS TAB
  // ─────────────────────────────────────────────────────────────────────────
  async function _renderP2Logs() {
    var el = document.getElementById('p2LogsPanel');
    if (!el) return;
    el.innerHTML = '<div style="color:var(--muted);font-size:0.85rem;padding:20px 0">Loading logs…</div>';

    var logs = await AnxietyCoreData.getAdminLogs(200);
    if (!logs.length) {
      el.innerHTML = '<div style="color:var(--muted);font-size:0.85rem;padding:20px 0">No actions logged yet.</div>';
      return;
    }

    var header = '<div class="p2-log-row p2-user-header" style="padding-bottom:8px">'
      + '<div>Time</div><div>Admin</div><div>Action</div><div>Target</div></div>';

    var rows = logs.map(function (l) {
      var actionColor = l.action.includes('ban') ? '#ff6b6b'
        : l.action.includes('grant') ? '#22d3a0'
        : l.action.includes('revoke') || l.action.includes('delete') ? '#ff6b6b'
        : l.action.includes('set_') ? '#D4AF37'
        : 'var(--text)';

      return '<div class="p2-log-row">'
        + '<div style="color:var(--muted,#888);font-size:0.75rem">'
        + new Date(l.created_at).toLocaleString('en-GB', { day:'numeric',month:'short',hour:'2-digit',minute:'2-digit' })
        + '</div>'
        + '<div style="font-size:0.78rem;word-break:break-all">' + (l.admin_email || '—') + '</div>'
        + '<div style="color:' + actionColor + ';font-weight:600;font-size:0.82rem">' + l.action + '</div>'
        + '<div style="font-size:0.78rem;color:var(--muted,#888);word-break:break-all">' + (l.target_email || '—') + '</div>'
        + '</div>';
    });

    el.innerHTML = '<div style="overflow-x:auto">' + header + rows.join('') + '</div>';
  }

  // ─────────────────────────────────────────────────────────────────────────
  // 7. LIVE TESTIMONIALS PAGE (Supabase-backed)
  // ─────────────────────────────────────────────────────────────────────────
  async function _renderSupabaseTestimonials() {
    var el = document.getElementById('allTestimonialsGrid');
    if (!el) return;

    var reviews = await AnxietyCoreData.getApprovedReviews();

    if (!reviews.length) {
      // Fallback to static TESTIMONIALS array if no Supabase reviews yet
      if (typeof renderAllTestimonials === 'function') renderAllTestimonials();
      return;
    }

    // Update stats bar
    var statsEl = el.parentElement && el.parentElement.querySelector('[style*="5.0 average"]');
    if (!statsEl) {
      // Find the star rating summary div
      var ratingEl = document.querySelector('#testimonials .section-sub ~ div');
      if (ratingEl) {
        var avg = (reviews.reduce(function (a, r) { return a + (r.rating || 5); }, 0) / reviews.length).toFixed(1);
        var featuredCount = reviews.filter(function (r) { return r.featured; }).length;
        ratingEl.innerHTML = '<div style="color:var(--gold);font-size:1.3rem">' + '★'.repeat(Math.round(parseFloat(avg))) + '</div>'
          + '<div style="font-size:0.9rem;color:var(--text);font-weight:600">' + avg + ' average</div>'
          + '<div style="font-size:0.85rem;color:var(--muted)">· ' + reviews.length + ' verified reviews</div>';
      }
    }

    // Featured reviews first
    reviews.sort(function (a, b) { return (b.featured ? 1 : 0) - (a.featured ? 1 : 0); });

    el.innerHTML = reviews.map(function (r) {
      var initials = (r.display_name || 'A').split(' ').map(function (w) { return w[0]; }).join('').slice(0, 2).toUpperCase();
      var quote    = (r.body || '').length > 240 ? r.body.slice(0, 240) + '…' : (r.body || '');
      var stars    = '★'.repeat(r.rating || 5);
      var badge    = r.featured ? '<div style="background:rgba(212,175,55,0.12);border:1px solid rgba(212,175,55,0.3);border-radius:20px;padding:3px 10px;font-size:0.65rem;font-weight:700;color:#D4AF37">⭐ Featured</div>'
                    : r.verified ? '<div style="background:rgba(34,211,160,0.1);border:1px solid rgba(34,211,160,0.25);border-radius:20px;padding:3px 10px;font-size:0.65rem;font-weight:700;color:#22d3a0">✔ Verified</div>'
                    : '';
      return '<div class="testi-card" style="display:flex;flex-direction:column;height:100%">'
        + '<div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:14px">'
        + '<div style="color:var(--gold,#D4AF37);font-size:1rem;letter-spacing:2px">' + stars + '</div>'
        + badge
        + '</div>'
        + '<p style="font-size:0.9rem;line-height:1.65;color:var(--text);flex:1;margin:0 0 18px">"' + quote + '"</p>'
        + '<div style="display:flex;align-items:center;gap:10px;margin-top:auto">'
        + '<div style="width:36px;height:36px;border-radius:50%;background:linear-gradient(135deg,#D4AF37,#A8842C);display:flex;align-items:center;justify-content:center;font-size:0.8rem;font-weight:800;color:#000;flex-shrink:0">' + initials + '</div>'
        + '<div><div style="font-size:0.85rem;font-weight:700">' + (r.display_name || 'Anonymous') + '</div>'
        + '<div style="font-size:0.75rem;color:var(--muted)">' + new Date(r.created_at).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' }) + '</div>'
        + '</div></div>'
        + '</div>';
    }).join('');
  }

  function _refreshTestimonialsPage() {
    // Refresh the testimonials page if it's currently visible
    var screen = document.getElementById('testimonials');
    if (screen && screen.classList.contains('active')) {
      _renderSupabaseTestimonials();
    }
  }

  // ─────────────────────────────────────────────────────────────────────────
  // 8. PATCH renderAdminDashboard to also call Phase 2 init
  // ─────────────────────────────────────────────────────────────────────────
  function _patchRenderAdminDashboard() {
    var _orig = global.renderAdminDashboard;
    if (typeof _orig !== 'function') return;

    global.renderAdminDashboard = function () {
      _orig.apply(this, arguments);
      // Inject Phase 2 UI after original runs
      setTimeout(function () {
        _injectPhase2UI();
      }, 50);
    };
  }

  // ─────────────────────────────────────────────────────────────────────────
  // 9. PATCH showScreen to load Supabase testimonials
  // ─────────────────────────────────────────────────────────────────────────
  function _patchShowScreenForTestimonials() {
    var _orig = global.showScreen;
    if (typeof _orig !== 'function') return;

  // v26: showScreen re-assignment removed — AC_ROUTER handles routing
  // Original logic converted to use screenActivated event or onEnter callback.
  }

  // ─────────────────────────────────────────────────────────────────────────
  // 10. PAGE INIT — sync access state + apply paywall visibility
  // ─────────────────────────────────────────────────────────────────────────
  async function _applyGlobalAccessState() {
    if (typeof AnxietyCoreAccess === 'undefined') return;

    // Refresh settings into cache (first load or re-load)
    await AnxietyCoreAccess.refreshSettingsCache();

    // Apply paywall hiding
    if (AnxietyCoreAccess.isPaywallHidden() || AnxietyCoreAccess.isGlobalBetaModeOn() || AnxietyCoreAccess.isGlobalOverrideOn()) {
      // Inject a style to hide paywall overlays and upgrade prompts
      var styleId = 'p2PaywallHideStyle';
      if (!document.getElementById(styleId)) {
        var style = document.createElement('style');
        style.id = styleId;
        style.textContent = [
          '.paywall-overlay',
          '.premium-lock',
          '[data-paywall]',
          '.upgrade-prompt',
          '.trial-cta',
          '.lock-overlay'
        ].join(',') + ' { display: none !important; }';
        document.head.appendChild(style);
      }
    }

    // Update trial banner
    if (typeof updateTrialBanner === 'function') updateTrialBanner();
  }

  // ─────────────────────────────────────────────────────────────────────────
  // BOOT
  // ─────────────────────────────────────────────────────────────────────────
  function _boot() {
    if (!_depsReady()) {
      // Retry once after 1s in case scripts are still loading
      setTimeout(_boot, 1000);
      return;
    }

    setTimeout(function () {
      _patchRenderAdminDashboard();
      _patchShowScreenForTestimonials();
      // Fetch settings cache on page load so access-control helpers are ready
      _applyGlobalAccessState();
      console.log('[phase2.js] Phase 2 booted.');
    }, 0);
  }

  if (document.readyState === 'complete' || document.readyState === 'interactive') {
    _boot();
  } else {
    document.addEventListener('DOMContentLoaded', _boot, { once: true });
  }

  // Expose for external use
  global.AnxietyCorePhase2 = {
    refreshAdminControls: _renderP2Controls,
    refreshUsers:         _renderP2Users,
    refreshReviews:       _renderP2Reviews,
    refreshLogs:          _renderP2Logs,
    renderTestimonials:   _renderSupabaseTestimonials,
    applyGlobalAccess:    _applyGlobalAccessState
  };

}(window));
