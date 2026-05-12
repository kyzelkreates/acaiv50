/**
 * ============================================================
 * AnxietyCore — phase13.js
 * Enterprise Coach / Therapist Intelligence Dashboard
 * ============================================================
 *
 * ARCHITECTURE:
 *  - Additive only. Zero modifications to existing systems.
 *  - All patches use _orig chaining (never replace, always wrap).
 *  - Screens use id="p13-*" to avoid collisions.
 *  - All Supabase ops degrade gracefully on error.
 *  - RBAC enforced client-side and via Supabase RLS.
 *  - Mobile-first, responsive layout throughout.
 *
 * MODULES:
 *  1.  Multi-Role Staff System           (RBAC)
 *  2.  Staff Portal Shell                (shell, nav, routing)
 *  3.  Client Intelligence Dashboard     (overview, search, filters)
 *  4.  Client Deep-Profile View          (full profile, EDT, timeline)
 *  5.  Real-Time Alert System            (detection, severity, workflow)
 *  6.  Coach Notes System                (write, categorise, history)
 *  7.  Secure Messaging                  (coach ↔ client)
 *  8.  Intervention Management           (assign, track, adjust)
 *  9.  AI Wellness Summaries             (generated, cached, streamed)
 * 10.  Analytics & Reporting             (outcomes, trends, heatmaps)
 * 11.  Audit Logging                     (every staff action logged)
 * 12.  Performance & Caching             (realtime, lazy, optimised)
 * ============================================================
 */
(function (global) {
  'use strict';

  // ── Constants ────────────────────────────────────────────
  var P13 = 'p13';

  // ── Staff roles & permissions ─────────────────────────────
  var ROLES = {
    admin:       { label: 'Admin',       icon: '👑', color: '#D4AF37', canViewAll: true,  canMessage: true,  canNote: true,  canIntervene: true, canAnalytics: true, canAudit: true  },
    therapist:   { label: 'Therapist',   icon: '🧠', color: '#22d3a0', canViewAll: false, canMessage: true,  canNote: true,  canIntervene: true, canAnalytics: true, canAudit: false },
    coach:       { label: 'Coach',       icon: '⚡', color: '#f59e0b', canViewAll: false, canMessage: true,  canNote: true,  canIntervene: true, canAnalytics: false, canAudit: false },
    moderator:   { label: 'Moderator',   icon: '🛡️', color: '#38bdf8', canViewAll: false, canMessage: true,  canNote: false, canIntervene: false, canAnalytics: false, canAudit: false },
    support:     { label: 'Support',     icon: '💬', color: '#a78bfa', canViewAll: false, canMessage: true,  canNote: true,  canIntervene: false, canAnalytics: false, canAudit: false },
    clinician:   { label: 'Clinician',   icon: '🩺', color: '#22d3a0', canViewAll: false, canMessage: true,  canNote: true,  canIntervene: true, canAnalytics: true, canAudit: false }
  };

  var STAFF_ROLES = Object.keys(ROLES);

  // ── Boot guard ────────────────────────────────────────────
  var _attempts = 0;
  function _ready() {
    return typeof global.AnxietyCoreData !== 'undefined'
      && typeof global.showScreen === 'function'
      && typeof global.AppStorage  !== 'undefined';
  }
  function _boot() {
    if (!_ready()) { if (++_attempts < 45) return setTimeout(_boot, 350); return; }
    _init();
  }

  // ── Helpers ───────────────────────────────────────────────
  var D = function() { return global.AnxietyCoreData; };
  var sb = function() { return D() && D().supabase; };

  async function _q(fn, fallback) {
    try { var r = await fn(); return (r && r.error) ? (fallback !== undefined ? fallback : null) : (r && r.data !== undefined ? r.data : r); }
    catch(e) { console.warn('[p13]', e.message||e); return fallback !== undefined ? fallback : null; }
  }

  function _uid() {
    return (global.currentSupabaseUser && global.currentSupabaseUser.id)
      || (global.AppStorage && global.AppStorage.getState().userId) || null;
  }

  function _role() {
    var u = global.currentSupabaseUser;
    if (!u) return 'user';
    return u.role || (global.AppStorage && global.AppStorage.getState().userRole) || 'user';
  }

  function _isStaff() { return STAFF_ROLES.includes(_role()); }
  function _perm(key) { var r = ROLES[_role()]; return r ? !!r[key] : false; }

  function _toast(m, t) { if (typeof global.showToast === 'function') global.showToast(m, t||''); }

  function _esc(s) {
    return String(s||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  }

  function _ago(ts) {
    if (!ts) return 'Never';
    var d = Math.floor((Date.now()-new Date(ts).getTime())/1000);
    if (d < 60)    return d + 's ago';
    if (d < 3600)  return Math.floor(d/60) + 'm ago';
    if (d < 86400) return Math.floor(d/3600) + 'h ago';
    if (d < 604800) return Math.floor(d/86400) + 'd ago';
    return new Date(ts).toLocaleDateString('en-GB',{day:'numeric',month:'short'});
  }

  function _fmt(ts) {
    if (!ts) return '—';
    return new Date(ts).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'2-digit',hour:'2-digit',minute:'2-digit'});
  }

  // ── Local cache (10-min TTL) ──────────────────────────────
  var _cache = {};
  function _cGet(k) { var e=_cache[k]; if (!e||Date.now()-e.t>600000){delete _cache[k];return null;} return e.v; }
  function _cSet(k,v) { _cache[k]={v,t:Date.now()}; }
  function _cDel(k) { delete _cache[k]; }

  // ── State ─────────────────────────────────────────────────
  var _state = {
    clients:         [],
    filteredClients: [],
    selectedClient:  null,
    alerts:          [],
    staffProfile:    null,
    org:             null,
    searchQuery:     '',
    sortBy:          'risk',       // risk | streak | lessons | active
    filterRole:      'all',
    activeTab:       'overview',
    unreadAlerts:    0,
    unreadMessages:  0
  };

  // ── Audit logging ─────────────────────────────────────────
  async function _audit(action, details) {
    var uid = _uid();
    if (!uid || !sb()) return;
    var s = sb();
    await _q(() => s.from('admin_logs').insert({
      admin_id: uid,
      action: 'staff:' + action,
      target_id: details && details.userId || null,
      payload: details || {},
      created_at: new Date().toISOString()
    }));
  }

  // ============================================================
  // ═══ MODULE 1: CSS LAYER ════════════════════════════════════
  // ============================================================

  function _injectCSS() {
    if (document.getElementById('p13-css')) return;
    var s = document.createElement('style');
    s.id = 'p13-css';
    s.textContent = `
      /* ── Portal shell ── */
      #p13-portal {
        display: none;
        position: fixed;
        inset: 0;
        z-index: 5000;
        background: #060608;
        overflow: hidden;
        flex-direction: column;
        font-family: 'Inter', sans-serif;
        animation: p11-fade-in 0.3s ease;
      }
      #p13-portal.open { display: flex; }

      /* ── Top bar ── */
      #p13-topbar {
        height: 56px;
        flex-shrink: 0;
        background: rgba(8,8,18,0.98);
        border-bottom: 1px solid rgba(255,255,255,0.07);
        display: flex;
        align-items: center;
        padding: 0 20px;
        gap: 16px;
        backdrop-filter: blur(20px);
        z-index: 10;
      }
      .p13-topbar-logo {
        font-size: 0.82rem;
        font-weight: 900;
        letter-spacing: -0.3px;
        color: #D4AF37;
        display: flex;
        align-items: center;
        gap: 7px;
      }
      .p13-topbar-sep { width: 1px; height: 20px; background: rgba(255,255,255,0.08); }
      .p13-topbar-title {
        font-size: 0.78rem;
        font-weight: 700;
        color: rgba(255,255,255,0.5);
        letter-spacing: 0.5px;
      }
      .p13-badge-role {
        font-size: 0.62rem;
        font-weight: 800;
        letter-spacing: 1px;
        text-transform: uppercase;
        padding: 3px 9px;
        border-radius: 20px;
      }
      .p13-topbar-actions { margin-left: auto; display: flex; gap: 8px; align-items: center; }
      .p13-icon-btn {
        width: 34px; height: 34px;
        border-radius: 8px;
        display: flex; align-items: center; justify-content: center;
        font-size: 1rem;
        background: rgba(255,255,255,0.04);
        border: 1px solid rgba(255,255,255,0.07);
        cursor: pointer;
        transition: all 0.2s;
        position: relative;
      }
      .p13-icon-btn:hover { background: rgba(255,255,255,0.09); }
      .p13-icon-btn .p13-dot {
        position: absolute;
        top: 3px; right: 3px;
        width: 7px; height: 7px;
        border-radius: 50%;
        background: #ff6b6b;
        border: 1.5px solid #060608;
        animation: p11-glow-pulse 2s infinite;
      }

      /* ── Body layout ── */
      #p13-body {
        flex: 1;
        display: flex;
        overflow: hidden;
      }

      /* ── Sidebar ── */
      #p13-sidebar {
        width: 72px;
        flex-shrink: 0;
        background: rgba(8,8,16,0.9);
        border-right: 1px solid rgba(255,255,255,0.06);
        display: flex;
        flex-direction: column;
        align-items: center;
        padding: 12px 0;
        gap: 4px;
        overflow-y: auto;
        transition: width 0.25s ease;
      }
      #p13-sidebar.expanded { width: 220px; align-items: flex-start; padding: 12px 10px; }
      .p13-nav-item {
        width: 48px; height: 44px;
        border-radius: 10px;
        display: flex; align-items: center; justify-content: center;
        font-size: 1.1rem;
        cursor: pointer;
        transition: all 0.2s;
        color: rgba(255,255,255,0.35);
        position: relative;
        border: 1px solid transparent;
        flex-shrink: 0;
      }
      #p13-sidebar.expanded .p13-nav-item { width: 100%; gap: 10px; justify-content: flex-start; padding: 0 10px; }
      .p13-nav-item:hover { background: rgba(255,255,255,0.05); color: rgba(255,255,255,0.7); }
      .p13-nav-item.active {
        background: rgba(212,175,55,0.1);
        border-color: rgba(212,175,55,0.25);
        color: #D4AF37;
      }
      .p13-nav-label { font-size: 0.78rem; font-weight: 600; display: none; white-space: nowrap; }
      #p13-sidebar.expanded .p13-nav-label { display: block; }
      .p13-nav-count {
        position: absolute; top: 4px; right: 4px;
        min-width: 16px; height: 16px;
        border-radius: 8px;
        background: #ff6b6b;
        color: #fff;
        font-size: 0.6rem;
        font-weight: 800;
        display: flex; align-items: center; justify-content: center;
        padding: 0 3px;
        border: 1.5px solid #060608;
      }
      #p13-sidebar.expanded .p13-nav-count { position: static; margin-left: auto; }

      /* ── Main content ── */
      #p13-main {
        flex: 1;
        overflow-y: auto;
        padding: 24px;
        display: flex;
        flex-direction: column;
        gap: 20px;
      }

      /* ── Content panels ── */
      .p13-panel {
        background: rgba(255,255,255,0.03);
        border: 1px solid rgba(255,255,255,0.07);
        border-radius: 18px;
        overflow: hidden;
      }
      .p13-panel-header {
        padding: 16px 20px;
        border-bottom: 1px solid rgba(255,255,255,0.05);
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
      }
      .p13-panel-title {
        font-size: 0.82rem;
        font-weight: 800;
        color: var(--text, #f7f2ea);
        display: flex; align-items: center; gap: 7px;
      }
      .p13-panel-body { padding: 20px; }

      /* ── Client list ── */
      .p13-client-row {
        display: flex;
        align-items: center;
        gap: 12px;
        padding: 12px 16px;
        cursor: pointer;
        transition: all 0.2s;
        border-bottom: 1px solid rgba(255,255,255,0.04);
      }
      .p13-client-row:hover { background: rgba(255,255,255,0.03); }
      .p13-client-row.selected { background: rgba(212,175,55,0.06); border-left: 3px solid #D4AF37; }
      .p13-client-avatar {
        width: 36px; height: 36px;
        border-radius: 10px;
        display: flex; align-items: center; justify-content: center;
        font-size: 0.8rem;
        font-weight: 800;
        flex-shrink: 0;
      }
      .p13-risk-dot {
        width: 9px; height: 9px;
        border-radius: 50%;
        flex-shrink: 0;
      }

      /* ── Metric card ── */
      .p13-metric {
        padding: 14px 16px;
        border-radius: 14px;
        background: rgba(255,255,255,0.03);
        border: 1px solid rgba(255,255,255,0.07);
        transition: all 0.25s;
      }
      .p13-metric:hover { border-color: rgba(212,175,55,0.2); background: rgba(212,175,55,0.03); }
      .p13-metric-val { font-size: 1.6rem; font-weight: 900; line-height: 1; }
      .p13-metric-label { font-size: 0.68rem; font-weight: 700; letter-spacing: 1px; text-transform: uppercase; color: rgba(255,255,255,0.35); margin-top: 5px; }

      /* ── Alert row ── */
      .p13-alert-row {
        padding: 12px 16px;
        border-bottom: 1px solid rgba(255,255,255,0.04);
        display: flex;
        align-items: flex-start;
        gap: 12px;
        transition: all 0.2s;
        cursor: pointer;
      }
      .p13-alert-row:hover { background: rgba(255,255,255,0.03); }
      .p13-alert-row.resolved { opacity: 0.4; }
      .p13-alert-sev {
        width: 8px; border-radius: 4px; flex-shrink: 0; margin-top: 4px;
        align-self: stretch;
      }

      /* ── Note card ── */
      .p13-note {
        padding: 14px 16px;
        border-radius: 12px;
        background: rgba(255,255,255,0.03);
        border: 1px solid rgba(255,255,255,0.06);
        margin-bottom: 8px;
        transition: all 0.2s;
      }
      .p13-note:hover { border-color: rgba(255,255,255,0.12); }

      /* ── Trend mini-chart ── */
      .p13-sparkline { display: flex; align-items: flex-end; gap: 2px; height: 40px; }
      .p13-spark-bar { border-radius: 2px 2px 0 0; min-width: 4px; flex: 1; opacity: 0.85; transition: height 0.8s ease; }

      /* ── Profile tabs ── */
      .p13-tabs { display: flex; gap: 6px; flex-wrap: wrap; }
      .p13-tab {
        padding: 7px 16px; border-radius: 8px; font-size: 0.78rem; font-weight: 700;
        cursor: pointer; font-family: inherit; transition: all 0.2s;
        background: rgba(255,255,255,0.04); border: 1px solid rgba(255,255,255,0.08);
        color: rgba(255,255,255,0.4);
      }
      .p13-tab.active { background: rgba(212,175,55,0.12); border-color: rgba(212,175,55,0.3); color: #D4AF37; }

      /* ── Section label ── */
      .p13-sec { font-size: 0.65rem; font-weight: 800; letter-spacing: 2px; text-transform: uppercase; color: rgba(255,255,255,0.25); margin-bottom: 10px; }

      /* ── Bar chart ── */
      .p13-bar-row { display: flex; align-items: center; gap: 10px; margin-bottom: 8px; }
      .p13-bar-label { font-size: 0.73rem; color: rgba(255,255,255,0.5); width: 120px; flex-shrink: 0; }
      .p13-bar-track { flex: 1; height: 6px; background: rgba(255,255,255,0.05); border-radius: 3px; overflow: hidden; }
      .p13-bar-fill { height: 100%; border-radius: 3px; transition: width 1.2s cubic-bezier(0.34,1.2,0.64,1); }
      .p13-bar-val { font-size: 0.73rem; font-weight: 700; color: rgba(255,255,255,0.6); width: 32px; text-align: right; }

      /* ── Input / textarea ── */
      .p13-input {
        width: 100%; background: rgba(255,255,255,0.04); border: 1px solid rgba(255,255,255,0.08);
        border-radius: 10px; color: #f7f2ea; padding: 10px 14px; font-family: inherit;
        font-size: 0.88rem; outline: none; transition: border-color 0.2s;
        resize: none;
      }
      .p13-input:focus { border-color: rgba(212,175,55,0.4); }

      /* ── Primary btn ── */
      .p13-btn-primary {
        padding: 10px 22px; border-radius: 11px; font-size: 0.85rem; font-weight: 800;
        background: linear-gradient(135deg,#D4AF37,#C49B2E); color: #000;
        border: none; cursor: pointer; font-family: inherit; transition: all 0.2s;
      }
      .p13-btn-primary:hover { transform: translateY(-1px); box-shadow: 0 6px 20px rgba(212,175,55,0.25); }
      .p13-btn-ghost {
        padding: 9px 18px; border-radius: 11px; font-size: 0.82rem; font-weight: 700;
        background: rgba(255,255,255,0.04); border: 1px solid rgba(255,255,255,0.1);
        color: rgba(255,255,255,0.6); cursor: pointer; font-family: inherit; transition: all 0.2s;
      }
      .p13-btn-ghost:hover { background: rgba(255,255,255,0.08); color: #f7f2ea; }
      .p13-btn-danger {
        padding: 9px 18px; border-radius: 11px; font-size: 0.82rem; font-weight: 700;
        background: rgba(255,107,107,0.1); border: 1px solid rgba(255,107,107,0.25);
        color: #ff6b6b; cursor: pointer; font-family: inherit; transition: all 0.2s;
      }
      .p13-btn-danger:hover { background: rgba(255,107,107,0.2); }

      /* ── Modal overlay ── */
      .p13-modal-overlay {
        position: fixed; inset: 0; z-index: 99990;
        background: rgba(0,0,0,0.75); backdrop-filter: blur(12px);
        display: flex; align-items: center; justify-content: center; padding: 20px;
        animation: p11-fade-in 0.25s ease;
      }
      .p13-modal {
        background: rgba(8,8,18,0.98); border: 1px solid rgba(255,255,255,0.1);
        border-radius: 22px; padding: 28px; max-width: 520px; width: 100%;
        box-shadow: 0 40px 80px rgba(0,0,0,0.6);
        animation: p11-bounce-in 0.35s ease;
      }
      .p13-modal-title { font-size: 1.05rem; font-weight: 800; color: #f7f2ea; margin-bottom: 4px; }
      .p13-modal-sub   { font-size: 0.78rem; color: rgba(255,255,255,0.4); margin-bottom:20px; }

      /* ── Split layout for client view ── */
      #p13-split {
        display: grid;
        grid-template-columns: 320px 1fr;
        gap: 16px;
        height: 100%;
        overflow: hidden;
      }
      #p13-split-left { overflow-y: auto; display: flex; flex-direction: column; gap: 12px; }
      #p13-split-right { overflow-y: auto; }

      /* ── Heatmap ── */
      .p13-heatmap { display: flex; flex-wrap: wrap; gap: 3px; }
      .p13-heatmap-cell {
        width: 24px; height: 24px; border-radius: 5px;
        display: flex; align-items: center; justify-content: center;
        font-size: 0.6rem; font-weight: 700; cursor: default;
        transition: transform 0.15s;
      }
      .p13-heatmap-cell:hover { transform: scale(1.3); }

      /* ── Timeline ── */
      .p13-timeline { position: relative; padding-left: 22px; }
      .p13-timeline::before { content:''; position:absolute; left:9px; top:6px; bottom:6px; width:2px; background:rgba(255,255,255,0.05); }
      .p13-tl-item { position: relative; margin-bottom: 16px; }
      .p13-tl-dot {
        position: absolute; left: -16px; top: 3px;
        width: 12px; height: 12px; border-radius: 50%;
        border: 2px solid #060608; z-index: 1;
      }

      /* ── Realtime indicator ── */
      .p13-live {
        display: inline-flex; align-items: center; gap: 5px;
        font-size: 0.65rem; font-weight: 700; letter-spacing: 1px;
        color: #22d3a0; text-transform: uppercase;
      }
      .p13-live-dot { width: 6px; height: 6px; border-radius: 50%; background: #22d3a0; animation: p11-glow-pulse 1.5s infinite; }

      /* ── Severity colors ── */
      .sev-critical { color: #ff6b6b; }
      .sev-high     { color: #f97316; }
      .sev-medium   { color: #D4AF37; }
      .sev-low      { color: #22d3a0; }

      /* ── Responsive ── */
      @media (max-width: 768px) {
        #p13-split { grid-template-columns: 1fr; }
        #p13-split-left { max-height: 40vh; }
        #p13-sidebar { width: 56px; }
        #p13-sidebar.expanded { width: 56px; }
        #p13-sidebar.expanded .p13-nav-label { display: none; }
        #p13-main { padding: 14px; }
      }
    `;
    document.head.appendChild(s);
  }

  // ============================================================
  // ═══ MODULE 2: PORTAL SHELL ══════════════════════════════════
  // ============================================================

  function _injectPortal() {
    if (document.getElementById('p13-portal')) return;

    var portal = document.createElement('div');
    portal.id  = 'p13-portal';
    portal.innerHTML = ''
      // Top bar
      + '<div id="p13-topbar">'
      + '  <div class="p13-topbar-logo">🧠 AnxietyCore <span style="color:rgba(255,255,255,0.3)">Staff</span></div>'
      + '  <div class="p13-topbar-sep"></div>'
      + '  <div class="p13-topbar-title" id="p13-view-title">Intelligence Dashboard</div>'
      + '  <div class="p13-topbar-actions">'
      + '    <div class="p13-live"><div class="p13-live-dot"></div>Live</div>'
      + '    <div class="p13-icon-btn" id="p13-alert-btn" onclick="p13Portal.goTo(\'alerts\')" title="Alerts"><span>🔔</span></div>'
      + '    <div class="p13-icon-btn" id="p13-msg-btn" onclick="p13Portal.goTo(\'messages\')" title="Messages"><span>💬</span></div>'
      + '    <div class="p13-icon-btn" onclick="p13ClosePortal()" title="Close portal" style="border-color:rgba(255,107,107,0.2);color:#ff6b6b"><span>✕</span></div>'
      + '  </div>'
      + '</div>'
      // Body
      + '<div id="p13-body">'
      // Sidebar
      + '  <div id="p13-sidebar" id="p13-nav">'
      + '    <div class="p13-nav-item active" data-view="overview"       onclick="p13Portal.goTo(\'overview\')"   title="Overview"><span>📊</span><span class="p13-nav-label">Overview</span></div>'
      + '    <div class="p13-nav-item"         data-view="clients"       onclick="p13Portal.goTo(\'clients\')"    title="Clients"><span>👥</span><span class="p13-nav-label">Clients</span></div>'
      + '    <div class="p13-nav-item"         data-view="alerts"        onclick="p13Portal.goTo(\'alerts\')"     title="Alerts"><span>🚨</span><span class="p13-nav-label">Alerts</span></div>'
      + '    <div class="p13-nav-item"         data-view="interventions" onclick="p13Portal.goTo(\'interventions\')" title="Interventions"><span>🎯</span><span class="p13-nav-label">Interventions</span></div>'
      + '    <div class="p13-nav-item"         data-view="messages"      onclick="p13Portal.goTo(\'messages\')"   title="Messages"><span>💬</span><span class="p13-nav-label">Messages</span></div>'
      + '    <div class="p13-nav-item"         data-view="analytics"     onclick="p13Portal.goTo(\'analytics\')"  title="Analytics"><span>📈</span><span class="p13-nav-label">Analytics</span></div>'
      + '    <div class="p13-nav-item"         data-view="audit"         onclick="p13Portal.goTo(\'audit\')"      title="Audit Log" id="p13-nav-audit" style="display:none"><span>🔍</span><span class="p13-nav-label">Audit Log</span></div>'
      + '    <div style="flex:1"></div>'
      + '    <div class="p13-nav-item" style="font-size:0.85rem" onclick="document.getElementById(\'p13-sidebar\').classList.toggle(\'expanded\')" title="Expand"><span>☰</span></div>'
      + '  </div>'
      // Main content area
      + '  <div id="p13-main" id="p13-content"><div id="p13-view"></div></div>'
      + '</div>';

    document.body.appendChild(portal);
  }

  // ── Portal open / close ──────────────────────────────────
  global.p13OpenPortal = function () {
    if (!_isStaff()) { _toast('Staff access required', ''); return; }
    var portal = document.getElementById('p13-portal');
    if (!portal) { _injectPortal(); portal = document.getElementById('p13-portal'); }
    portal.classList.add('open');
    document.body.style.overflow = 'hidden';
    _audit('portal_open', {});
    p13Portal.init();
  };

  global.p13ClosePortal = function () {
    var portal = document.getElementById('p13-portal');
    if (portal) portal.classList.remove('open');
    document.body.style.overflow = '';
  };

  // ── View router ──────────────────────────────────────────
  var p13Portal = global.p13Portal = {
    currentView: 'overview',
    initialized: false,

    init: function() {
      if (this.initialized) { this.goTo('overview'); return; }
      this.initialized = true;
      // Show audit for admin
      if (_perm('canAudit')) {
        var auditNav = document.getElementById('p13-nav-audit');
        if (auditNav) auditNav.style.display = '';
      }
      this.goTo('overview');
      this._pollAlerts();
    },

    goTo: function(view) {
      this.currentView = view;
      // Update nav
      document.querySelectorAll('.p13-nav-item').forEach(function(el) {
        el.classList.toggle('active', el.dataset.view === view);
      });
      // Update title
      var titles = { overview:'Intelligence Overview', clients:'Client Management', alerts:'Alert System', interventions:'Interventions', messages:'Messages', analytics:'Analytics & Reports', audit:'Audit Log' };
      var titleEl = document.getElementById('p13-view-title');
      if (titleEl) titleEl.textContent = titles[view] || 'Staff Portal';

      // Render view
      var viewEl = document.getElementById('p13-view');
      if (!viewEl) return;
      viewEl.innerHTML = _spinnerHTML();
      var renders = {
        overview:      _renderOverview,
        clients:       _renderClients,
        alerts:        _renderAlerts,
        interventions: _renderInterventions,
        messages:      _renderMessages,
        analytics:     _renderAnalytics,
        audit:         _renderAuditLog
      };
      var fn = renders[view];
      if (fn) fn(viewEl);
    },

    _alertPoll: null,
    _pollAlerts: function() {
      var self = this;
      var tick = function() {
        _computeAlerts().then(function(alerts) {
          _state.alerts = alerts;
          _state.unreadAlerts = alerts.filter(function(a){return !a.resolved;}).length;
          _updateBadges();
        });
      };
      tick();
      if (this._alertPoll) clearInterval(this._alertPoll);
      this._alertPoll = setInterval(tick, 90000); // every 90s
    }
  };

  function _spinnerHTML(msg) {
    return '<div style="display:flex;align-items:center;gap:10px;padding:32px;color:rgba(255,255,255,0.3)">'
      + '<div style="width:18px;height:18px;border:2px solid rgba(212,175,55,0.2);border-top-color:#D4AF37;border-radius:50%;animation:p11-spin-slow 0.8s linear infinite;flex-shrink:0"></div>'
      + '<span style="font-size:0.82rem">' + (msg||'Loading…') + '</span></div>';
  }

  function _updateBadges() {
    var alertBtn = document.getElementById('p13-alert-btn');
    if (alertBtn) {
      var dot = alertBtn.querySelector('.p13-dot');
      if (_state.unreadAlerts > 0 && !dot) {
        var d = document.createElement('div'); d.className='p13-dot'; alertBtn.appendChild(d);
      } else if (_state.unreadAlerts === 0 && dot) {
        dot.remove();
      }
    }
    // Nav badge
    var alertNav = document.querySelector('.p13-nav-item[data-view="alerts"]');
    if (alertNav) {
      var cnt = alertNav.querySelector('.p13-nav-count');
      if (_state.unreadAlerts > 0) {
        if (!cnt) { cnt = document.createElement('div'); cnt.className='p13-nav-count'; alertNav.appendChild(cnt); }
        cnt.textContent = _state.unreadAlerts;
      } else if (cnt) { cnt.remove(); }
    }
  }

  // ============================================================
  // ═══ MODULE 3: OVERVIEW DASHBOARD ════════════════════════════
  // ============================================================

  async function _renderOverview(el) {
    var uid   = _uid();
    var role  = ROLES[_role()];

    el.innerHTML = _spinnerHTML('Loading intelligence overview…');

    try {
      var [clients, alerts] = await Promise.all([
        _fetchClients(uid),
        _computeAlerts()
      ]);
      _state.clients  = clients;
      _state.alerts   = alerts;

      var activeAlerts  = alerts.filter(function(a){return !a.resolved;});
      var critAlerts    = activeAlerts.filter(function(a){return a.severity==='critical';});
      var highRisk      = clients.filter(function(c){return _clientRisk(c)>=70;});
      var activeToday   = clients.filter(function(c){ return c.stats && c.stats.last_active && (Date.now()-new Date(c.stats.last_active).getTime())<86400000; });
      var avgStreak     = clients.length ? Math.round(clients.reduce(function(a,c){return a+(c.stats&&c.stats.current_streak||0);},0)/clients.length) : 0;

      el.innerHTML = ''
        // Welcome header
        + '<div style="margin-bottom:20px">'
        + '  <div style="font-size:1.3rem;font-weight:900;color:#f7f2ea;letter-spacing:-0.3px">Intelligence Overview</div>'
        + '  <div style="font-size:0.78rem;color:rgba(255,255,255,0.35);margin-top:4px">' + _ago(new Date().toISOString()) + ' · ' + clients.length + ' clients monitored</div>'
        + '</div>'

        // KPI row
        + '<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(140px,1fr));gap:12px;margin-bottom:20px">'
        + _kpiCard(clients.length,      'Total Clients',  '👥', '#D4AF37')
        + _kpiCard(activeAlerts.length, 'Active Alerts',  '🚨', activeAlerts.length > 0 ? '#ff6b6b' : '#22d3a0')
        + _kpiCard(critAlerts.length,   'Critical',       '⚡', critAlerts.length > 0 ? '#ff6b6b' : '#22d3a0')
        + _kpiCard(highRisk.length,     'High Risk',      '📊', highRisk.length > 0 ? '#f97316' : '#22d3a0')
        + _kpiCard(activeToday.length,  'Active Today',   '✅', '#22d3a0')
        + _kpiCard(avgStreak,           'Avg Streak',     '🔥', '#D4AF37', 'd')
        + '</div>'

        // Two-column layout
        + '<div style="display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-bottom:16px">'

        // Active alerts panel
        + '<div class="p13-panel">'
        + '  <div class="p13-panel-header">'
        + '    <div class="p13-panel-title">🚨 Active Alerts</div>'
        + (activeAlerts.length ? '<span style="font-size:0.72rem;padding:3px 9px;border-radius:20px;background:rgba(255,107,107,0.12);color:#ff6b6b;font-weight:700">' + activeAlerts.length + ' open</span>' : '')
        + '  </div>'
        + (activeAlerts.slice(0,5).map(function(a) {
            var sc = {critical:'#ff6b6b',high:'#f97316',medium:'#D4AF37',low:'#22d3a0'};
            return '<div class="p13-alert-row" onclick="p13Portal.goTo(\'alerts\')">'
              + '<div class="p13-alert-sev" style="background:' + (sc[a.severity]||'#888') + '"></div>'
              + '<div style="flex:1;min-width:0">'
              + '  <div style="font-size:0.8rem;font-weight:700;color:#f7f2ea;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">' + _esc(a.title) + '</div>'
              + '  <div style="font-size:0.7rem;color:rgba(255,255,255,0.35);margin-top:2px">' + a.clientLabel + ' · ' + _ago(a.ts) + '</div>'
              + '</div>'
              + '<span class="sev-' + a.severity + '" style="font-size:0.65rem;font-weight:800;text-transform:uppercase;flex-shrink:0">' + a.severity + '</span>'
              + '</div>';
          }).join('') || '<div style="padding:20px 16px;font-size:0.82rem;color:rgba(255,255,255,0.25);text-align:center">No active alerts 🟢</div>')
        + '</div>'

        // High-risk clients
        + '<div class="p13-panel">'
        + '  <div class="p13-panel-header"><div class="p13-panel-title">⚡ High-Risk Clients</div></div>'
        + (highRisk.slice(0,5).map(function(c) {
            return '<div class="p13-client-row" onclick="p13OpenClientProfile(\'' + c.user_id + '\')">'
              + _clientAvatar(c)
              + '<div style="flex:1;min-width:0">'
              + '  <div style="font-size:0.82rem;font-weight:700;color:#f7f2ea">' + _clientLabel(c) + '</div>'
              + '  <div style="font-size:0.7rem;color:rgba(255,255,255,0.35);margin-top:1px">Risk: ' + _clientRisk(c) + '% · ' + _ago(c.stats&&c.stats.last_active) + '</div>'
              + '</div>'
              + '<div style="font-size:0.72rem;font-weight:800;color:#ff6b6b">' + _clientRisk(c) + '%</div>'
              + '</div>';
          }).join('') || '<div style="padding:20px 16px;font-size:0.82rem;color:rgba(255,255,255,0.25);text-align:center">No high-risk clients 🟢</div>')
        + '</div>'
        + '</div>'

        // Platform-wide mood trend
        + '<div class="p13-panel">'
        + '  <div class="p13-panel-header"><div class="p13-panel-title">📊 Platform Anxiety Distribution</div><div class="p13-live"><div class="p13-live-dot"></div>Live</div></div>'
        + '  <div class="p13-panel-body">' + _renderMoodDistribution(clients) + '</div>'
        + '</div>';

    } catch(e) {
      el.innerHTML = '<div style="padding:24px;color:#ff6b6b;font-size:0.85rem">Error loading overview: ' + _esc(e.message||'unknown') + '</div>';
    }
  }

  function _kpiCard(val, label, icon, color, suffix) {
    return '<div class="p13-metric">'
      + '<div style="display:flex;align-items:flex-start;justify-content:space-between;margin-bottom:6px">'
      + '<span style="font-size:1.2rem">' + icon + '</span>'
      + '</div>'
      + '<div class="p13-metric-val" style="color:' + color + '">' + val + (suffix||'') + '</div>'
      + '<div class="p13-metric-label">' + label + '</div>'
      + '</div>';
  }

  function _renderMoodDistribution(clients) {
    var buckets = [0,0,0,0,0]; // 1-2, 3-4, 5-6, 7-8, 9-10
    var total   = 0;
    clients.forEach(function(c) {
      var score = c.stats && c.stats.last_anxiety_score;
      if (!score) return;
      total++;
      var idx = Math.min(4, Math.floor((parseFloat(score)-1)/2));
      buckets[idx]++;
    });
    if (!total) return '<div style="color:rgba(255,255,255,0.25);font-size:0.82rem">No check-in data yet</div>';
    var labels  = ['1-2 Calm', '3-4 Mild', '5-6 Moderate', '7-8 Elevated', '9-10 Severe'];
    var colors  = ['#22d3a0',   '#a3e635',  '#D4AF37',       '#f97316',      '#ff6b6b'];
    return labels.map(function(l, i) {
      var pct = total ? Math.round(buckets[i]/total*100) : 0;
      return '<div class="p13-bar-row">'
        + '<div class="p13-bar-label">' + l + '</div>'
        + '<div class="p13-bar-track"><div class="p13-bar-fill" style="width:' + pct + '%;background:' + colors[i] + '"></div></div>'
        + '<div class="p13-bar-val">' + pct + '%</div>'
        + '</div>';
    }).join('');
  }

  // ============================================================
  // ═══ MODULE 3: CLIENT MANAGEMENT LIST ════════════════════════
  // ============================================================

  async function _fetchClients(uid) {
    var cached = _cGet('clients_' + uid);
    if (cached) return cached;
    var s = sb();
    if (!s) return [];

    // Admin sees all; clinician sees org
    var profilesRes, statsRes;
    if (_perm('canViewAll')) {
      [profilesRes, statsRes] = await Promise.all([
        _q(() => s.from('profiles').select('id,email,display_name,role,tier,created_at').neq('role','admin').order('created_at',{ascending:false}).limit(200), []),
        _q(() => s.from('user_stats').select('*').limit(200), [])
      ]);
    } else {
      // Org-scoped
      var org = await _q(() => s.from('org_members').select('org_id').eq('user_id',uid).maybeSingle());
      if (!org) return [];
      var orgId = org.org_id;
      var membersRes = await _q(() => s.from('org_members').select('user_id').eq('org_id',orgId).eq('org_role','member'), []);
      var memberIds  = (membersRes||[]).map(function(m){return m.user_id;});
      if (!memberIds.length) return [];
      [profilesRes, statsRes] = await Promise.all([
        _q(() => s.from('profiles').select('id,email,display_name,role,tier,created_at').in('id',memberIds), []),
        _q(() => s.from('user_stats').select('*').in('user_id',memberIds), [])
      ]);
    }

    var profiles = profilesRes || [];
    var statsMap  = {};
    (statsRes||[]).forEach(function(st){ statsMap[st.user_id]=st; });

    // Fetch last mood log per user
    var moodRes = await _q(() => s.from('mood_logs').select('user_id,anxiety_score,log_date').order('log_date',{ascending:false}).limit(500), []);
    var lastMood = {};
    (moodRes||[]).forEach(function(m){ if (!lastMood[m.user_id]) lastMood[m.user_id]=m; });

    var clients = profiles.map(function(p) {
      var st = statsMap[p.id] || {};
      var lm = lastMood[p.id] || {};
      st.last_anxiety_score = lm.anxiety_score;
      st.last_mood_date     = lm.log_date;
      return { user_id: p.id, profile: p, stats: st };
    });

    _cSet('clients_' + uid, clients);
    return clients;
  }

  function _clientLabel(c) {
    var p = c.profile||{};
    if (p.display_name) return p.display_name;
    if (p.email) return p.email.split('@')[0];
    return 'Client ' + (c.user_id||'').substring(0,6);
  }

  function _clientAvatar(c) {
    var label = _clientLabel(c);
    var initials = label.substring(0,2).toUpperCase();
    var colors   = ['#22d3a0','#D4AF37','#f59e0b','#38bdf8','#a78bfa','#f97316'];
    var colorIdx = (c.user_id||'').charCodeAt(0) % colors.length;
    return '<div class="p13-client-avatar" style="background:rgba(' + _hexToRgb(colors[colorIdx]) + ',0.15);color:' + colors[colorIdx] + '">' + initials + '</div>';
  }

  function _hexToRgb(hex) {
    var r = parseInt(hex.slice(1,3),16), g = parseInt(hex.slice(3,5),16), b = parseInt(hex.slice(5,7),16);
    return r + ',' + g + ',' + b;
  }

  function _clientRisk(c) {
    var s = c.stats||{};
    var score = parseFloat(s.last_anxiety_score||5);
    var risk  = 0;
    if (score >= 8) risk += 40; else if (score >= 6) risk += 20;
    var lastActive = s.last_active ? new Date(s.last_active).getTime() : 0;
    var daysSince  = Math.floor((Date.now()-lastActive)/86400000);
    if (daysSince >= 7) risk += 35; else if (daysSince >= 3) risk += 15;
    if (!s.current_streak) risk += 15;
    if ((s.lessons_completed||0) < 2) risk += 10;
    return Math.min(100, risk);
  }

  async function _renderClients(el) {
    var uid = _uid();
    el.innerHTML = _spinnerHTML('Loading clients…');
    var clients = await _fetchClients(uid);
    _state.clients = clients;
    _applyClientSort();
    _renderClientList(el);
  }

  function _applyClientSort() {
    var cl = _state.clients.slice();
    if (_state.searchQuery) {
      var q = _state.searchQuery.toLowerCase();
      cl = cl.filter(function(c){ return _clientLabel(c).toLowerCase().includes(q); });
    }
    cl.sort(function(a,b){
      if (_state.sortBy==='risk')    return _clientRisk(b)-_clientRisk(a);
      if (_state.sortBy==='streak')  return ((b.stats&&b.stats.current_streak)||0)-((a.stats&&a.stats.current_streak)||0);
      if (_state.sortBy==='lessons') return ((b.stats&&b.stats.lessons_completed)||0)-((a.stats&&a.stats.lessons_completed)||0);
      if (_state.sortBy==='active')  return new Date(b.stats&&b.stats.last_active||0)-new Date(a.stats&&a.stats.last_active||0);
      return 0;
    });
    _state.filteredClients = cl;
  }

  function _renderClientList(el) {
    var clients = _state.filteredClients;
    el.innerHTML = ''
      // Search + sort bar
      + '<div style="display:flex;gap:10px;margin-bottom:16px;flex-wrap:wrap">'
      + '  <input class="p13-input" style="flex:1;min-width:200px" placeholder="🔍 Search clients…" value="' + _esc(_state.searchQuery) + '" oninput="p13SearchClients(this.value)" />'
      + '  <select class="p13-input" style="width:auto;flex-shrink:0" onchange="p13SortClients(this.value)">'
      + '    <option value="risk"    ' + (_state.sortBy==='risk'?'selected':'')    + '>Sort: Risk</option>'
      + '    <option value="active"  ' + (_state.sortBy==='active'?'selected':'')  + '>Sort: Last Active</option>'
      + '    <option value="streak"  ' + (_state.sortBy==='streak'?'selected':'')  + '>Sort: Streak</option>'
      + '    <option value="lessons" ' + (_state.sortBy==='lessons'?'selected':'') + '>Sort: Lessons</option>'
      + '  </select>'
      + '</div>'
      // Stats bar
      + '<div style="display:flex;gap:8px;margin-bottom:16px;flex-wrap:wrap;font-size:0.72rem;color:rgba(255,255,255,0.35)">'
      + '  <span>' + clients.length + ' clients</span>'
      + '  <span>·</span>'
      + '  <span>' + clients.filter(function(c){return _clientRisk(c)>=70;}).length + ' high-risk</span>'
      + '  <span>·</span>'
      + '  <span>' + clients.filter(function(c){return c.stats&&c.stats.last_active&&(Date.now()-new Date(c.stats.last_active).getTime())<86400000;}).length + ' active today</span>'
      + '</div>'
      // Table
      + '<div class="p13-panel">'
      + '  <div style="display:grid;grid-template-columns:2fr 80px 80px 80px 80px 100px 80px;gap:0;padding:10px 16px;border-bottom:1px solid rgba(255,255,255,0.05);font-size:0.65rem;font-weight:800;letter-spacing:1.5px;text-transform:uppercase;color:rgba(255,255,255,0.25)">'
      + '    <span>Client</span><span>Risk</span><span>Anxiety</span><span>Streak</span><span>Lessons</span><span>Last Active</span><span style="text-align:right">Action</span>'
      + '  </div>'
      + clients.slice(0,60).map(function(c) {
          var risk = _clientRisk(c);
          var riskColor = risk>=70?'#ff6b6b':risk>=40?'#f97316':'#22d3a0';
          var score = c.stats&&c.stats.last_anxiety_score ? parseFloat(c.stats.last_anxiety_score).toFixed(1) : '—';
          var scoreColor = parseFloat(score)>=7?'#ff6b6b':parseFloat(score)>=5?'#D4AF37':'#22d3a0';
          return '<div style="display:grid;grid-template-columns:2fr 80px 80px 80px 80px 100px 80px;gap:0;padding:10px 16px;border-bottom:1px solid rgba(255,255,255,0.04);cursor:pointer;transition:background 0.15s" onmouseover="this.style.background=\'rgba(255,255,255,0.02)\'" onmouseout="this.style.background=\'\'" onclick="p13OpenClientProfile(\'' + c.user_id + '\')">'
            + '<div style="display:flex;align-items:center;gap:10px;min-width:0">'
            + '  <div class="p13-risk-dot" style="background:' + riskColor + '"></div>'
            + _clientAvatar(c)
            + '  <div style="min-width:0"><div style="font-size:0.83rem;font-weight:700;color:#f7f2ea;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">' + _esc(_clientLabel(c)) + '</div>'
            + '  <div style="font-size:0.68rem;color:rgba(255,255,255,0.3)">' + _esc(c.profile&&c.profile.tier||'Trial') + '</div></div>'
            + '</div>'
            + '<div style="font-size:0.82rem;font-weight:800;color:' + riskColor + '">' + risk + '%</div>'
            + '<div style="font-size:0.82rem;font-weight:800;color:' + (isNaN(parseFloat(score))?'rgba(255,255,255,0.3)':scoreColor) + '">' + score + '</div>'
            + '<div style="font-size:0.82rem;color:rgba(255,255,255,0.6)">' + (c.stats&&c.stats.current_streak||0) + 'd</div>'
            + '<div style="font-size:0.82rem;color:rgba(255,255,255,0.6)">' + (c.stats&&c.stats.lessons_completed||0) + '</div>'
            + '<div style="font-size:0.72rem;color:rgba(255,255,255,0.35)">' + _ago(c.stats&&c.stats.last_active) + '</div>'
            + '<div style="text-align:right"><button onclick="event.stopPropagation();p13OpenClientProfile(\'' + c.user_id + '\')" style="padding:5px 12px;border-radius:8px;background:rgba(212,175,55,0.1);border:1px solid rgba(212,175,55,0.25);color:#D4AF37;font-size:0.72rem;font-weight:700;cursor:pointer;font-family:inherit">View</button></div>'
            + '</div>';
        }).join('')
      + (clients.length === 0 ? '<div style="padding:32px;text-align:center;color:rgba(255,255,255,0.25);font-size:0.85rem">No clients found</div>' : '')
      + '</div>';
  }

  global.p13SearchClients = function(q) {
    _state.searchQuery = q;
    _applyClientSort();
    var el = document.getElementById('p13-view');
    if (el) _renderClientList(el);
  };

  global.p13SortClients = function(by) {
    _state.sortBy = by;
    _applyClientSort();
    var el = document.getElementById('p13-view');
    if (el) _renderClientList(el);
  };

  // ============================================================
  // ═══ MODULE 4: CLIENT DEEP PROFILE ═══════════════════════════
  // ============================================================

  global.p13OpenClientProfile = async function (userId) {
    _audit('view_client', { userId });
    var viewEl = document.getElementById('p13-view');
    if (!viewEl) return;
    viewEl.innerHTML = _spinnerHTML('Loading client profile…');

    var client = _state.clients.find(function(c){return c.user_id===userId;});
    if (!client) {
      var s = sb();
      var [pRes, stRes] = await Promise.all([
        _q(() => s.from('profiles').select('*').eq('id',userId).single()),
        _q(() => s.from('user_stats').select('*').eq('user_id',userId).single())
      ]);
      client = { user_id: userId, profile: pRes||{}, stats: stRes||{} };
    }

    _state.selectedClient = client;

    var uid    = _uid();
    var s      = sb();
    var clientId = client.user_id;

    // Parallel data fetch
    var [moodLogs, notes, programs, journal, achievements, edt] = await Promise.all([
      _q(() => s.from('mood_logs').select('*').eq('user_id',clientId).order('log_date',{ascending:false}).limit(30), []),
      _q(() => s.from('clinician_notes').select('*').eq('clinician_id',uid).eq('user_id',clientId).order('created_at',{ascending:false}).limit(20), []),
      _q(() => s.from('program_assignments').select('*').eq('user_id',clientId).limit(10), []),
      _q(() => s.from('intelligent_journal_entries').select('id,mood_score,detected_patterns,ai_reflection,created_at').eq('user_id',clientId).order('created_at',{ascending:false}).limit(10), []),
      _q(() => s.from('emotional_achievements').select('*').eq('user_id',clientId).order('unlocked_at',{ascending:false}).limit(10), []),
      _q(() => s.from('emotional_digital_twin').select('*').eq('user_id',clientId).maybeSingle())
    ]);

    var st      = client.stats || {};
    var profile = client.profile || {};
    var riskPct = _clientRisk(client);
    var riskColor = riskPct>=70?'#ff6b6b':riskPct>=40?'#f97316':'#22d3a0';
    var alertsForClient = _state.alerts.filter(function(a){return a.userId===clientId;});

    viewEl.innerHTML = ''
      // Back + header
      + '<div style="display:flex;align-items:center;gap:12px;margin-bottom:20px;flex-wrap:wrap">'
      + '  <button onclick="p13Portal.goTo(\'clients\')" class="p13-btn-ghost" style="padding:7px 14px;font-size:0.78rem">← Back</button>'
      + '  <div style="display:flex;align-items:center;gap:12px;flex:1">'
      + _clientAvatar(client)
      + '    <div>'
      + '      <div style="font-size:1.1rem;font-weight:900;color:#f7f2ea">' + _esc(_clientLabel(client)) + '</div>'
      + '      <div style="font-size:0.72rem;color:rgba(255,255,255,0.35);margin-top:2px">' + _esc(profile.email||'') + ' · ' + _esc(profile.tier||'Trial') + ' · Joined ' + _ago(profile.created_at) + '</div>'
      + '    </div>'
      + '  </div>'
      + '  <div style="display:flex;gap:8px;flex-wrap:wrap">'
      + (_perm('canMessage') ? '<button onclick="p13OpenMessageModal(\'' + clientId + '\')" class="p13-btn-ghost" style="font-size:0.78rem;padding:7px 14px">💬 Message</button>' : '')
      + (_perm('canNote')    ? '<button onclick="p13OpenNoteModal(\'' + clientId + '\')" class="p13-btn-ghost" style="font-size:0.78rem;padding:7px 14px">📝 Note</button>' : '')
      + (_perm('canIntervene') ? '<button onclick="p13OpenInterventionModal(\'' + clientId + '\')" class="p13-btn-primary" style="font-size:0.78rem;padding:7px 18px">🎯 Intervene</button>' : '')
      + '  </div>'
      + '</div>'

      // Risk + KPI strip
      + '<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(110px,1fr));gap:10px;margin-bottom:20px">'
      + _kpiCard(riskPct + '%',             'Risk Score',     '⚡', riskColor)
      + _kpiCard(st.current_streak||0,      'Streak',         '🔥', '#D4AF37', 'd')
      + _kpiCard(st.lessons_completed||0,   'Lessons',        '📚', '#a78bfa')
      + _kpiCard(st.mood_log_count||0,      'Check-Ins',      '✅', '#22d3a0')
      + _kpiCard(st.ai_message_count||0,    'Coach Sessions', '🧠', '#38bdf8')
      + _kpiCard(st.journal_count||0,       'Journal Entries','📓', '#f59e0b')
      + '</div>'

      // Profile tabs
      + '<div class="p13-tabs" id="p13-profile-tabs" style="margin-bottom:16px">'
      + ['Overview','Mood Trend','EDT','Journal','Notes','Timeline','Achievements'].map(function(t,i) {
          return '<button class="p13-tab ' + (i===0?'active':'') + '" onclick="p13ProfileTab(\'' + t + '\')">' + t + '</button>';
        }).join('')
      + '</div>'
      + '<div id="p13-profile-content">'
      + _renderProfileTab_Overview(client, moodLogs, notes, alertsForClient, edt)
      + '</div>';

    // Store data for tab switching
    viewEl._clientData = { client, moodLogs, notes, programs, journal, achievements, edt, uid, clientId };
  };

  global.p13ProfileTab = function(tab) {
    var viewEl = document.getElementById('p13-view');
    if (!viewEl || !viewEl._clientData) return;
    document.querySelectorAll('.p13-tab').forEach(function(b){ b.classList.toggle('active', b.textContent===tab); });
    var el = document.getElementById('p13-profile-content');
    if (!el) return;
    var d  = viewEl._clientData;
    var renders = {
      'Overview':    function(){ return _renderProfileTab_Overview(d.client, d.moodLogs, d.notes, _state.alerts.filter(function(a){return a.userId===d.clientId;}), d.edt); },
      'Mood Trend':  function(){ return _renderProfileTab_MoodTrend(d.moodLogs); },
      'EDT':         function(){ return _renderProfileTab_EDT(d.edt, d.moodLogs); },
      'Journal':     function(){ return _renderProfileTab_Journal(d.journal); },
      'Notes':       function(){ return _renderProfileTab_Notes(d.notes, d.clientId); },
      'Timeline':    function(){ return _renderProfileTab_Timeline(d.moodLogs, d.achievements); },
      'Achievements':function(){ return _renderProfileTab_Achievements(d.achievements); }
    };
    var fn = renders[tab];
    if (fn) el.innerHTML = fn();
  };

  // ── Overview tab ─────────────────────────────────────────
  function _renderProfileTab_Overview(client, moodLogs, notes, alerts, edt) {
    var st  = client.stats || {};
    var avg7 = moodLogs.slice(0,7).length
      ? (moodLogs.slice(0,7).reduce(function(a,m){return a+parseFloat(m.anxiety_score||5);},0) / Math.min(7, moodLogs.slice(0,7).length)).toFixed(1)
      : '—';
    var trend7 = moodLogs.length >= 7
      ? (parseFloat(moodLogs[0].anxiety_score||5) - parseFloat(moodLogs[6].anxiety_score||5)).toFixed(1)
      : null;
    var trendLabel = trend7 === null ? '' : parseFloat(trend7)>0.5 ? '↑ Rising' : parseFloat(trend7)<-0.5 ? '↓ Improving' : '→ Stable';
    var trendColor = trend7 === null ? '#888' : parseFloat(trend7)>0.5 ? '#ff6b6b' : parseFloat(trend7)<-0.5 ? '#22d3a0' : '#D4AF37';

    return '<div style="display:grid;grid-template-columns:1fr 1fr;gap:14px">'
      // Summary
      + '<div class="p13-panel">'
      + '  <div class="p13-panel-header"><div class="p13-panel-title">📊 7-Day Summary</div></div>'
      + '  <div class="p13-panel-body">'
      + '    <div class="p13-bar-row"><div class="p13-bar-label">Avg Anxiety (7d)</div><div class="p13-bar-track"><div class="p13-bar-fill" style="width:' + (avg7/10*100) + '%;background:' + (avg7>=7?'#ff6b6b':avg7>=5?'#D4AF37':'#22d3a0') + '"></div></div><div class="p13-bar-val">' + avg7 + '</div></div>'
      + '    <div class="p13-bar-row"><div class="p13-bar-label">Recovery Velocity</div><div class="p13-bar-track"><div class="p13-bar-fill" style="width:60%;background:#a78bfa"></div></div><div class="p13-bar-val" style="color:' + trendColor + '">' + trendLabel + '</div></div>'
      + '    <div class="p13-bar-row"><div class="p13-bar-label">Engagement</div><div class="p13-bar-track"><div class="p13-bar-fill" style="width:' + Math.min(100,((st.current_streak||0)*4+(st.lessons_completed||0)*3)) + '%;background:#D4AF37"></div></div><div class="p13-bar-val">' + Math.min(100,((st.current_streak||0)*4+(st.lessons_completed||0)*3)) + '%</div></div>'
      + (edt ? '    <div class="p13-bar-row"><div class="p13-bar-label">Resilience</div><div class="p13-bar-track"><div class="p13-bar-fill" style="width:' + (edt.resilience_score||0) + '%;background:#22d3a0"></div></div><div class="p13-bar-val">' + Math.round(edt.resilience_score||0) + '</div></div>' : '')
      + '  </div>'
      + '</div>'
      // Alerts for client
      + '<div class="p13-panel">'
      + '  <div class="p13-panel-header"><div class="p13-panel-title">🚨 Active Alerts</div></div>'
      + (alerts.filter(function(a){return !a.resolved;}).map(function(a) {
          var sc = {critical:'#ff6b6b',high:'#f97316',medium:'#D4AF37',low:'#22d3a0'};
          return '<div class="p13-alert-row">'
            + '<div class="p13-alert-sev" style="background:' + (sc[a.severity]||'#888') + '"></div>'
            + '<div><div style="font-size:0.8rem;font-weight:700;color:#f7f2ea">' + _esc(a.title) + '</div>'
            + '<div style="font-size:0.7rem;color:rgba(255,255,255,0.35);margin-top:2px">' + _esc(a.message) + '</div></div>'
            + '</div>';
        }).join('') || '<div style="padding:16px;font-size:0.8rem;color:rgba(255,255,255,0.25)">No active alerts for this client</div>')
      + '</div>'
      // Recent notes
      + '<div class="p13-panel">'
      + '  <div class="p13-panel-header"><div class="p13-panel-title">📝 Recent Notes</div><button onclick="p13OpenNoteModal(\'' + (client.user_id) + '\')" class="p13-btn-ghost" style="font-size:0.72rem;padding:5px 12px">+ Add</button></div>'
      + '  <div class="p13-panel-body">'
      + (notes.slice(0,3).map(function(n) {
          var noteColors = {observation:'#D4AF37',goal:'#22d3a0',intervention:'#f97316',progress:'#a78bfa'};
          return '<div class="p13-note">'
            + '  <div style="display:flex;justify-content:space-between;margin-bottom:5px">'
            + '    <span style="font-size:0.65rem;font-weight:800;text-transform:uppercase;color:' + (noteColors[n.note_type]||'#888') + '">' + (n.note_type||'note') + '</span>'
            + '    <span style="font-size:0.65rem;color:rgba(255,255,255,0.25)">' + _ago(n.created_at) + '</span>'
            + '  </div>'
            + '  <div style="font-size:0.82rem;color:rgba(255,255,255,0.75);line-height:1.6">' + _esc(n.content).substring(0,120) + (n.content&&n.content.length>120?'…':'') + '</div>'
            + '</div>';
        }).join('') || '<div style="color:rgba(255,255,255,0.25);font-size:0.82rem">No notes yet</div>')
      + '  </div>'
      + '</div>'
      // Mood sparkline
      + '<div class="p13-panel">'
      + '  <div class="p13-panel-header"><div class="p13-panel-title">📉 Mood Trend (30d)</div></div>'
      + '  <div class="p13-panel-body">' + _renderSparkline(moodLogs) + '</div>'
      + '</div>'
      + '</div>';
  }

  function _renderSparkline(moodLogs) {
    if (!moodLogs.length) return '<div style="color:rgba(255,255,255,0.25);font-size:0.82rem">No data</div>';
    var data = moodLogs.slice(0,30).reverse();
    return '<div class="p13-sparkline">'
      + data.map(function(m) {
          var score = parseFloat(m.anxiety_score)||5;
          var h = Math.round((score/10)*60);
          var c = score>=8?'#ff6b6b':score>=6?'#D4AF37':'#22d3a0';
          return '<div class="p13-spark-bar" style="height:' + h + 'px;background:' + c + '" title="' + score + '/10 · ' + (m.log_date||'') + '"></div>';
        }).join('')
      + '</div>'
      + '<div style="display:flex;justify-content:space-between;font-size:0.62rem;color:rgba(255,255,255,0.2);margin-top:4px"><span>30d ago</span><span>Today</span></div>';
  }

  // ── Mood Trend tab ────────────────────────────────────────
  function _renderProfileTab_MoodTrend(moodLogs) {
    if (!moodLogs.length) return '<div style="color:rgba(255,255,255,0.3);font-size:0.85rem;padding:20px">No mood data available</div>';
    var data = moodLogs.slice(0,30).reverse();
    return '<div class="p13-panel"><div class="p13-panel-body">'
      + '<div class="p13-sec" style="margin-bottom:16px">30-Day Anxiety Trend</div>'
      + '<div style="display:flex;align-items:flex-end;gap:4px;height:100px;margin-bottom:12px">'
      + data.map(function(m) {
          var score = parseFloat(m.anxiety_score)||5;
          var h     = Math.round((score/10)*100);
          var c     = score>=8?'#ff6b6b':score>=6?'#D4AF37':'#22d3a0';
          return '<div style="flex:1;height:' + h + 'px;background:' + c + ';border-radius:3px 3px 0 0;opacity:0.85;min-width:6px" title="' + (m.log_date||'') + ': ' + score + '/10"></div>';
        }).join('')
      + '</div>'
      + '<div style="display:flex;justify-content:space-between;font-size:0.65rem;color:rgba(255,255,255,0.25)"><span>30d ago</span><span>Today</span></div>'
      + '<div style="display:flex;gap:16px;margin-top:16px">'
      + '<span style="font-size:0.72rem;color:#22d3a0">● Low (1-5)</span>'
      + '<span style="font-size:0.72rem;color:#D4AF37">● Medium (6-7)</span>'
      + '<span style="font-size:0.72rem;color:#ff6b6b">● High (8-10)</span>'
      + '</div>'
      // Heatmap
      + '<div class="p13-sec" style="margin-top:24px;margin-bottom:10px">Emotional Heatmap</div>'
      + '<div class="p13-heatmap">'
      + moodLogs.slice(0,30).map(function(m) {
          var score = parseFloat(m.anxiety_score)||5;
          var bg = score>=8?'rgba(255,107,107,0.5)':score>=6?'rgba(212,175,55,0.45)':score>=4?'rgba(34,211,160,0.35)':'rgba(34,211,160,0.6)';
          return '<div class="p13-heatmap-cell" style="background:' + bg + '" title="' + (m.log_date||'') + ': ' + score + '/10">' + score + '</div>';
        }).join('')
      + '</div>'
      + '</div></div>';
  }

  // ── EDT tab ───────────────────────────────────────────────
  function _renderProfileTab_EDT(edt, moodLogs) {
    if (!edt) return '<div style="color:rgba(255,255,255,0.3);font-size:0.85rem;padding:20px">No digital twin data yet — client needs to complete check-ins first.</div>';
    var scores = moodLogs.map(function(m){return parseFloat(m.anxiety_score)||5;});
    var avg    = scores.length ? (scores.reduce(function(a,b){return a+b;},0)/scores.length).toFixed(1) : '—';
    return '<div class="p13-panel"><div class="p13-panel-body">'
      + '<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:12px;margin-bottom:16px">'
      + [
          {label:'Burnout Risk',     val:Math.round(edt.burnout_risk_score||0),  color:'#f97316', suffix:'%'},
          {label:'Resilience',       val:Math.round(edt.resilience_score||0),    color:'#22d3a0', suffix:'%'},
          {label:'Panic Probability',val:Math.round(edt.panic_probability||0),   color:'#ff6b6b', suffix:'%'},
          {label:'Recovery Velocity',val:(edt.recovery_velocity||0).toFixed(1),  color:'#a78bfa', suffix:'pt/wk'},
          {label:'Avg Anxiety (30d)',val:avg,                                    color:'#D4AF37', suffix:'/10'}
        ].map(function(m) {
          return '<div class="p13-metric"><div class="p13-metric-val" style="color:' + m.color + '">' + m.val + m.suffix + '</div><div class="p13-metric-label">' + m.label + '</div></div>';
        }).join('')
      + '</div>'
      + '<div class="p13-sec">Baseline Trend</div>'
      + '<div style="font-size:0.85rem;color:rgba(255,255,255,0.6)">'
      + '  ' + (function(b){return b&&b.trend==='falling'?'↓ Improving':b&&b.trend==='rising'?'↑ Rising':'→ Stable';})(edt.emotional_baseline)
      + '  · Last updated: ' + _ago(edt.last_computed_at||edt.updated_at)
      + '</div>'
      + '</div></div>';
  }

  // ── Journal tab ───────────────────────────────────────────
  function _renderProfileTab_Journal(journal) {
    if (!journal||!journal.length) return '<div style="color:rgba(255,255,255,0.3);font-size:0.85rem;padding:20px">No journal entries available (requires client consent)</div>';
    return '<div class="p13-panel"><div class="p13-panel-body">'
      + journal.map(function(e) {
          var score = e.mood_score||5;
          var sc    = score<=4?'#22d3a0':score<=6?'#D4AF37':'#ff6b6b';
          var pats  = e.detected_patterns ? JSON.parse(typeof e.detected_patterns==='string'?e.detected_patterns:'[]') : [];
          return '<div style="padding:14px 0;border-bottom:1px solid rgba(255,255,255,0.05)">'
            + '<div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:6px">'
            + '  <span style="font-size:0.72rem;color:rgba(255,255,255,0.35)">' + _fmt(e.created_at) + '</span>'
            + '  <span style="font-size:0.78rem;font-weight:800;color:' + sc + '">' + score + '/10</span>'
            + '</div>'
            + (pats.length ? '<div style="display:flex;gap:4px;flex-wrap:wrap;margin-bottom:6px">' + pats.map(function(p){return '<span style="font-size:0.62rem;padding:2px 8px;border-radius:10px;background:rgba(255,255,255,0.05);color:rgba(255,255,255,0.4)">' + (p.label||p.type||p) + '</span>';}).join('') + '</div>' : '')
            + (e.ai_reflection ? '<div style="font-size:0.8rem;color:rgba(255,255,255,0.5);line-height:1.6">🧠 ' + _esc(e.ai_reflection).substring(0,200) + '…</div>' : '')
            + '</div>';
        }).join('')
      + '</div></div>';
  }

  // ── Notes tab ────────────────────────────────────────────
  function _renderProfileTab_Notes(notes, clientId) {
    return '<div>'
      + (_perm('canNote') ? '<div style="margin-bottom:16px"><button onclick="p13OpenNoteModal(\'' + clientId + '\')" class="p13-btn-primary">+ Add Note</button></div>' : '')
      + (notes.map(function(n) {
          var noteColors = {observation:'#D4AF37',goal:'#22d3a0',intervention:'#f97316',progress:'#a78bfa'};
          return '<div class="p13-note">'
            + '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">'
            + '  <span style="font-size:0.65rem;font-weight:800;text-transform:uppercase;color:' + (noteColors[n.note_type]||'#888') + ';padding:3px 8px;border-radius:6px;background:rgba(255,255,255,0.04)">' + (n.note_type||'note') + '</span>'
            + '  <span style="font-size:0.65rem;color:rgba(255,255,255,0.25)">' + _fmt(n.created_at) + '</span>'
            + '</div>'
            + '<div style="font-size:0.85rem;color:#f7f2ea;line-height:1.7">' + _esc(n.content) + '</div>'
            + '</div>';
        }).join('') || '<div style="color:rgba(255,255,255,0.25);font-size:0.85rem;padding:20px 0">No notes yet. Click "+ Add Note" to start.</div>')
      + '</div>';
  }

  // ── Timeline tab ─────────────────────────────────────────
  function _renderProfileTab_Timeline(moodLogs, achievements) {
    var events = [];
    (achievements||[]).forEach(function(a) { events.push({ type:'achievement', ts:a.unlocked_at, label:a.achievement_title||'Achievement', icon:'🏆', color:'#D4AF37' }); });
    moodLogs.slice(0,10).forEach(function(m) {
      var score = parseFloat(m.anxiety_score||5);
      var color = score>=7?'#ff6b6b':score>=5?'#D4AF37':'#22d3a0';
      events.push({ type:'mood', ts:m.created_at||m.log_date, label:'Anxiety ' + score + '/10', icon:score>=7?'⚡':'✅', color });
    });
    events.sort(function(a,b){ return new Date(b.ts)-new Date(a.ts); });

    return '<div class="p13-timeline">'
      + events.slice(0,20).map(function(e) {
          return '<div class="p13-tl-item">'
            + '<div class="p13-tl-dot" style="background:' + e.color + '"></div>'
            + '<div style="font-size:0.82rem;color:#f7f2ea">' + e.icon + ' ' + _esc(e.label) + '</div>'
            + '<div style="font-size:0.68rem;color:rgba(255,255,255,0.3);margin-top:2px">' + _fmt(e.ts) + '</div>'
            + '</div>';
        }).join('')
      + (events.length===0?'<div style="color:rgba(255,255,255,0.25);font-size:0.85rem">No timeline events yet</div>':'')
      + '</div>';
  }

  // ── Achievements tab ─────────────────────────────────────
  function _renderProfileTab_Achievements(achievements) {
    if (!achievements||!achievements.length) return '<div style="color:rgba(255,255,255,0.3);font-size:0.85rem;padding:20px">No achievements yet</div>';
    return '<div style="display:grid;gap:8px">'
      + achievements.map(function(a) {
          return '<div style="display:flex;align-items:center;gap:12px;padding:12px 14px;border-radius:12px;border:1px solid rgba(212,175,55,0.15);background:rgba(212,175,55,0.04)">'
            + '<div style="font-size:1.3rem">🏆</div>'
            + '<div style="flex:1"><div style="font-size:0.85rem;font-weight:700;color:#f7f2ea">' + _esc(a.achievement_title||'Achievement') + '</div>'
            + '<div style="font-size:0.7rem;color:rgba(255,255,255,0.35);margin-top:2px">' + _fmt(a.unlocked_at) + '</div></div>'
            + '<div style="font-size:0.75rem;font-weight:800;color:#D4AF37">+' + (a.emotional_growth_score||0) + ' XP</div>'
            + '</div>';
        }).join('')
      + '</div>';
  }

  // ============================================================
  // ═══ MODULE 5: ALERT SYSTEM ══════════════════════════════════
  // ============================================================

  async function _computeAlerts() {
    var uid     = _uid();
    var clients = _state.clients.length ? _state.clients : await _fetchClients(uid);
    var alerts  = [];

    clients.forEach(function(c) {
      var st     = c.stats || {};
      var score  = parseFloat(st.last_anxiety_score || 0);
      var lastTs = st.last_active ? new Date(st.last_active).getTime() : 0;
      var daysSince = Math.floor((Date.now()-lastTs)/86400000);
      var label  = _clientLabel(c);

      if (score >= 9) alerts.push({ id:'alert_crit_'+c.user_id, userId:c.user_id, clientLabel:label, severity:'critical', title:'Critical Anxiety Level', message:'Anxiety score ' + score + '/10 — immediate attention needed', ts:st.last_mood_date||new Date().toISOString(), resolved:false, type:'anxiety_spike' });
      else if (score >= 8) alerts.push({ id:'alert_hi_'+c.user_id, userId:c.user_id, clientLabel:label, severity:'high', title:'High Anxiety Score', message:'Anxiety score ' + score + '/10 over threshold', ts:st.last_mood_date||new Date().toISOString(), resolved:false, type:'anxiety_spike' });

      if (daysSince >= 7) alerts.push({ id:'alert_inactive_'+c.user_id, userId:c.user_id, clientLabel:label, severity:daysSince>=14?'high':'medium', title:'Extended Inactivity', message:daysSince + ' days since last check-in', ts:new Date().toISOString(), resolved:false, type:'inactivity' });
      else if (daysSince >= 4) alerts.push({ id:'alert_lapse_'+c.user_id, userId:c.user_id, clientLabel:label, severity:'low', title:'Engagement Lapse', message:daysSince + ' days since last activity', ts:new Date().toISOString(), resolved:false, type:'engagement' });

      if (_clientRisk(c) >= 80) alerts.push({ id:'alert_burnout_'+c.user_id, userId:c.user_id, clientLabel:label, severity:'high', title:'High Burnout Risk', message:'Risk score ' + _clientRisk(c) + '% — consider proactive outreach', ts:new Date().toISOString(), resolved:false, type:'burnout' });
    });

    // Sort: critical first
    var order = {critical:0,high:1,medium:2,low:3};
    alerts.sort(function(a,b){ return (order[a.severity]||4)-(order[b.severity]||4); });
    return alerts;
  }

  async function _renderAlerts(el) {
    var alerts = _state.alerts.length ? _state.alerts : await _computeAlerts();
    _state.alerts = alerts;
    var sc = {critical:'#ff6b6b',high:'#f97316',medium:'#D4AF37',low:'#22d3a0'};
    var active = alerts.filter(function(a){return !a.resolved;});
    var resolved = alerts.filter(function(a){return a.resolved;});

    el.innerHTML = ''
      + '<div style="margin-bottom:16px;display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px">'
      + '<div style="font-size:1.1rem;font-weight:900;color:#f7f2ea">Alert System</div>'
      + '<div style="display:flex;gap:8px">'
      + '<button onclick="p13Portal.goTo(\'alerts\')" class="p13-btn-ghost" style="font-size:0.75rem;padding:6px 14px">🔄 Refresh</button>'
      + '</div>'
      + '</div>'
      // KPI row
      + '<div style="display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin-bottom:16px">'
      + _kpiCard(active.filter(function(a){return a.severity==='critical';}).length, 'Critical', '🔴', '#ff6b6b')
      + _kpiCard(active.filter(function(a){return a.severity==='high';}).length,     'High',     '🟠', '#f97316')
      + _kpiCard(active.filter(function(a){return a.severity==='medium';}).length,   'Medium',   '🟡', '#D4AF37')
      + _kpiCard(active.filter(function(a){return a.severity==='low';}).length,      'Low',      '🟢', '#22d3a0')
      + '</div>'
      + '<div class="p13-panel">'
      + '  <div class="p13-panel-header"><div class="p13-panel-title">🚨 Active Alerts (' + active.length + ')</div></div>'
      + (active.map(function(a) {
          return '<div class="p13-alert-row" id="p13-alert-' + a.id + '">'
            + '<div class="p13-alert-sev" style="background:' + (sc[a.severity]||'#888') + '"></div>'
            + '<div style="flex:1;min-width:0">'
            + '  <div style="font-size:0.85rem;font-weight:700;color:#f7f2ea">' + _esc(a.title) + '</div>'
            + '  <div style="font-size:0.75rem;color:rgba(255,255,255,0.4);margin-top:2px">' + _esc(a.clientLabel) + ' · ' + _esc(a.message) + '</div>'
            + '  <div style="font-size:0.68rem;color:rgba(255,255,255,0.2);margin-top:2px">' + _ago(a.ts) + '</div>'
            + '</div>'
            + '<div style="display:flex;flex-direction:column;gap:5px;flex-shrink:0">'
            + '  <span class="sev-' + a.severity + '" style="font-size:0.62rem;font-weight:800;text-transform:uppercase;text-align:right">' + a.severity + '</span>'
            + '  <button onclick="p13OpenClientProfile(\'' + a.userId + '\')" style="padding:4px 10px;border-radius:7px;background:rgba(212,175,55,0.1);border:1px solid rgba(212,175,55,0.2);color:#D4AF37;font-size:0.68rem;cursor:pointer;font-family:inherit">View Client</button>'
            + (_perm('canIntervene') ? '  <button onclick="p13ResolveAlert(\'' + a.id + '\')" style="padding:4px 10px;border-radius:7px;background:rgba(34,211,160,0.08);border:1px solid rgba(34,211,160,0.15);color:#22d3a0;font-size:0.68rem;cursor:pointer;font-family:inherit">Resolve</button>' : '')
            + '</div>'
            + '</div>';
        }).join('') || '<div style="padding:24px;text-align:center;color:rgba(255,255,255,0.25);font-size:0.85rem">🟢 No active alerts</div>')
      + '</div>';
  }

  global.p13ResolveAlert = function(alertId) {
    var alert = _state.alerts.find(function(a){return a.id===alertId;});
    if (alert) { alert.resolved = true; _state.unreadAlerts = Math.max(0, _state.unreadAlerts-1); }
    var row = document.getElementById('p13-alert-' + alertId);
    if (row) { row.style.opacity='0'; setTimeout(function(){ row.remove(); },300); }
    _audit('resolve_alert', { alertId, type: alert&&alert.type });
    _updateBadges();
    _toast('Alert resolved', 'success');
  };

  // ============================================================
  // ═══ MODULE 6: NOTES MODAL ═══════════════════════════════════
  // ============================================================

  global.p13OpenNoteModal = function(clientId) {
    if (!_perm('canNote')) { _toast('Note permission required', ''); return; }
    _openModal(''
      + '<div class="p13-modal-title">📝 Add Coaching Note</div>'
      + '<div class="p13-modal-sub">Private to staff. Client cannot see this note.</div>'
      + '<div style="margin-bottom:12px">'
      + '  <div style="font-size:0.75rem;color:rgba(255,255,255,0.4);margin-bottom:6px">Note Type</div>'
      + '  <select id="p13-note-type" class="p13-input" style="width:auto">'
      + '    <option value="observation">🔍 Observation</option>'
      + '    <option value="goal">🎯 Goal</option>'
      + '    <option value="intervention">⚡ Intervention</option>'
      + '    <option value="progress">📈 Progress</option>'
      + '  </select>'
      + '</div>'
      + '<textarea id="p13-note-text" class="p13-input" rows="5" placeholder="Write your clinical note here…" style="margin-bottom:14px"></textarea>'
      + '<div style="display:flex;gap:10px">'
      + '  <button onclick="p13SubmitNote(\'' + clientId + '\')" class="p13-btn-primary">Save Note</button>'
      + '  <button onclick="p13CloseModal()" class="p13-btn-ghost">Cancel</button>'
      + '</div>'
    );
  };

  global.p13SubmitNote = async function(clientId) {
    var text = document.getElementById('p13-note-text');
    var type = document.getElementById('p13-note-type');
    if (!text||!text.value.trim()) { _toast('Note cannot be empty', ''); return; }
    var uid = _uid();
    await _q(() => sb().from('clinician_notes').insert({ clinician_id: uid, user_id: clientId, note_type: type&&type.value||'observation', content: text.value.trim(), private: true, created_at: new Date().toISOString() }));
    _audit('add_note', { userId:clientId, type:type&&type.value });
    p13CloseModal();
    _toast('Note saved 📝', 'success');
    // Refresh client profile notes
    if (_state.selectedClient && _state.selectedClient.user_id===clientId) {
      setTimeout(function(){ p13OpenClientProfile(clientId); }, 300);
    }
  };

  // ============================================================
  // ═══ MODULE 7: MESSAGE MODAL ══════════════════════════════════
  // ============================================================

  var _MESSAGE_TEMPLATES = [
    'Great progress this week! Your streak shows real commitment to your recovery.',
    'I noticed your scores have been elevated lately. Remember — this is temporary. You have the tools.',
    'Just checking in. How are you feeling today? Don\'t hesitate to use the coach if you need support.',
    'You\'ve completed [X] lessons. That\'s real neural rewiring happening. Keep going.',
    'Your check-in consistency is building real patterns of self-awareness. This is clinical progress.'
  ];

  global.p13OpenMessageModal = function(clientId) {
    if (!_perm('canMessage')) { _toast('Message permission required', ''); return; }
    _openModal(''
      + '<div class="p13-modal-title">💬 Send Encouragement</div>'
      + '<div class="p13-modal-sub">Delivered directly to the client\'s dashboard.</div>'
      + '<div style="margin-bottom:12px">'
      + '  <div style="font-size:0.72rem;color:rgba(255,255,255,0.35);margin-bottom:6px">Quick Templates</div>'
      + '  <div style="display:flex;flex-direction:column;gap:5px">'
      + _MESSAGE_TEMPLATES.map(function(t,i) {
          return '<div style="padding:8px 12px;border-radius:9px;background:rgba(255,255,255,0.03);border:1px solid rgba(255,255,255,0.07);cursor:pointer;font-size:0.75rem;color:rgba(255,255,255,0.5);transition:all 0.15s" onclick="p13UseTemplate(' + i + ')" onmouseover="this.style.background=\'rgba(212,175,55,0.06)\'" onmouseout="this.style.background=\'rgba(255,255,255,0.03)\'">' + _esc(t.substring(0,70)) + '…</div>';
        }).join('')
      + '  </div>'
      + '</div>'
      + '<textarea id="p13-msg-text" class="p13-input" rows="4" placeholder="Write a personalised message…" style="margin-bottom:6px"></textarea>'
      + '<div style="margin-bottom:14px">'
      + '  <select id="p13-msg-type" class="p13-input" style="width:auto">'
      + '    <option value="encouragement">💛 Encouragement</option>'
      + '    <option value="check_in">✅ Check-In Prompt</option>'
      + '    <option value="milestone">🏆 Milestone Note</option>'
      + '    <option value="pathway_note">🗺️ Pathway Note</option>'
      + '  </select>'
      + '</div>'
      + '<div style="display:flex;gap:10px">'
      + '  <button onclick="p13SendMessage(\'' + clientId + '\')" class="p13-btn-primary">Send Message</button>'
      + '  <button onclick="p13CloseModal()" class="p13-btn-ghost">Cancel</button>'
      + '</div>'
    );
    // Store templates
    document.getElementById('p13-msg-modal-templates-data') && null;
  };

  global._p13Templates = _MESSAGE_TEMPLATES;
  global.p13UseTemplate = function(i) {
    var ta = document.getElementById('p13-msg-text');
    if (ta) ta.value = global._p13Templates[i];
  };

  global.p13SendMessage = async function(clientId) {
    var ta   = document.getElementById('p13-msg-text');
    var type = document.getElementById('p13-msg-type');
    if (!ta||!ta.value.trim()) { _toast('Message cannot be empty', ''); return; }
    var uid = _uid();
    var result = await _q(() => sb().from('encouragement_prompts').insert({
      from_id: uid, to_id: clientId,
      message: ta.value.trim(), prompt_type: type&&type.value||'encouragement',
      created_at: new Date().toISOString()
    }));
    _audit('send_message', { userId:clientId, type:type&&type.value });
    p13CloseModal();
    _toast('Message sent 💬', 'success');
  };

  // ============================================================
  // ═══ MODULE 8: INTERVENTIONS ══════════════════════════════════
  // ============================================================

  var _INTERVENTIONS = [
    { key:'breathing_protocol', label:'🫁 Breathing Protocol', desc:'Assign 4-7-8 breathing — 3× daily for 7 days', type:'exercise' },
    { key:'grounding_daily',    label:'🌱 Daily Grounding',    desc:'5-4-3-2-1 grounding exercise each morning', type:'exercise' },
    { key:'journal_prompt',     label:'📓 Journal Prompt',     desc:'Guided CBT reflection prompt for 5 days', type:'reflection' },
    { key:'checkin_reminder',   label:'✅ Check-In Reminder',  desc:'Daily check-in reminder via app notification', type:'habit' },
    { key:'crisis_awareness',   label:'🆘 Crisis Awareness',   desc:'Send crisis resources + breathing guide', type:'support' },
    { key:'lesson_assignment',  label:'📚 Lesson Assignment',  desc:'Assign specific lesson directly to client', type:'learning' },
    { key:'coach_session',      label:'🧠 Coach Session',      desc:'Prompt client to open AI coach now', type:'coaching' },
    { key:'recovery_plan',      label:'🗺️ Recovery Plan Reset', desc:'Trigger adaptive recovery plan recalculation', type:'plan' }
  ];

  global.p13OpenInterventionModal = function(clientId) {
    if (!_perm('canIntervene')) { _toast('Intervention permission required', ''); return; }
    _openModal(''
      + '<div class="p13-modal-title">🎯 Trigger Intervention</div>'
      + '<div class="p13-modal-sub">Select an intervention to assign to this client.</div>'
      + '<div style="display:grid;gap:8px;margin-bottom:16px">'
      + _INTERVENTIONS.map(function(iv) {
          var typeColors = {exercise:'rgba(34,211,160,0.1)',reflection:'rgba(212,175,55,0.08)',habit:'rgba(167,139,250,0.1)',support:'rgba(255,107,107,0.1)',learning:'rgba(56,189,248,0.1)',coaching:'rgba(249,115,22,0.1)',plan:'rgba(212,175,55,0.08)'};
          var typeBorders= {exercise:'rgba(34,211,160,0.25)',reflection:'rgba(212,175,55,0.2)',habit:'rgba(167,139,250,0.25)',support:'rgba(255,107,107,0.25)',learning:'rgba(56,189,248,0.25)',coaching:'rgba(249,115,22,0.25)',plan:'rgba(212,175,55,0.2)'};
          return '<div style="padding:12px 14px;border-radius:12px;border:1px solid ' + (typeBorders[iv.type]||'rgba(255,255,255,0.08)') + ';background:' + (typeColors[iv.type]||'rgba(255,255,255,0.03)') + ';cursor:pointer;transition:all 0.2s" onclick="p13TriggerIntervention(\'' + clientId + '\',\'' + iv.key + '\')" onmouseover="this.style.opacity=\'0.8\'" onmouseout="this.style.opacity=\'1\'">'
            + '  <div style="font-size:0.85rem;font-weight:700;color:#f7f2ea">' + iv.label + '</div>'
            + '  <div style="font-size:0.72rem;color:rgba(255,255,255,0.4);margin-top:3px">' + iv.desc + '</div>'
            + '</div>';
        }).join('')
      + '</div>'
      + '<button onclick="p13CloseModal()" class="p13-btn-ghost">Cancel</button>'
    );
  };

  global.p13TriggerIntervention = async function(clientId, interventionKey) {
    var iv = _INTERVENTIONS.find(function(i){return i.key===interventionKey;});
    if (!iv) return;
    var uid = _uid();
    // Log intervention
    await _q(() => sb().from('intervention_log').insert({
      user_id: clientId,
      trigger_event: 'staff_manual',
      action_taken: interventionKey,
      payload: { label: iv.label, assigned_by: uid, type: iv.type },
      created_at: new Date().toISOString()
    }));
    // Send encouragement message for support interventions
    if (iv.type === 'support' || iv.type === 'coaching') {
      await _q(() => sb().from('encouragement_prompts').insert({
        from_id: uid, to_id: clientId,
        message: 'Your coach has assigned a ' + iv.label + ' for you. Please check it in your Wellness Hub.',
        prompt_type: 'pathway_note', created_at: new Date().toISOString()
      }));
    }
    _audit('trigger_intervention', { userId:clientId, intervention:interventionKey });
    p13CloseModal();
    _toast(iv.label + ' triggered ✓', 'success');
    // Invalidate client cache
    _cDel('clients_' + uid);
  };

  async function _renderInterventions(el) {
    var uid = _uid();
    var s   = sb();
    var interventions = await _q(() => s.from('intervention_log').select('*').order('created_at',{ascending:false}).limit(100), []);
    var clients = _state.clients;

    el.innerHTML = ''
      + '<div style="margin-bottom:16px;font-size:1.1rem;font-weight:900;color:#f7f2ea">Intervention History</div>'
      + '<div class="p13-panel">'
      + '  <div style="display:grid;grid-template-columns:2fr 2fr 1.5fr 1fr;padding:10px 16px;border-bottom:1px solid rgba(255,255,255,0.05);font-size:0.65rem;font-weight:800;letter-spacing:1.5px;text-transform:uppercase;color:rgba(255,255,255,0.25)">'
      + '    <span>Client</span><span>Intervention</span><span>Date</span><span>Status</span>'
      + '  </div>'
      + interventions.slice(0,50).map(function(iv) {
          var client = clients.find(function(c){return c.user_id===iv.user_id;});
          var label  = client ? _clientLabel(client) : iv.user_id.substring(0,8)+'…';
          var action = iv.action_taken||'—';
          var ivObj  = _INTERVENTIONS.find(function(i){return i.key===action;});
          return '<div style="display:grid;grid-template-columns:2fr 2fr 1.5fr 1fr;padding:10px 16px;border-bottom:1px solid rgba(255,255,255,0.04);cursor:pointer;transition:background 0.15s" onmouseover="this.style.background=\'rgba(255,255,255,0.02)\'" onmouseout="this.style.background=\'\'" onclick="p13OpenClientProfile(\'' + iv.user_id + '\')">'
            + '<div style="font-size:0.8rem;font-weight:700;color:#f7f2ea">' + _esc(label) + '</div>'
            + '<div style="font-size:0.78rem;color:rgba(255,255,255,0.6)">' + _esc(ivObj?ivObj.label:action) + '</div>'
            + '<div style="font-size:0.72rem;color:rgba(255,255,255,0.35)">' + _fmt(iv.created_at) + '</div>'
            + '<div><span style="font-size:0.65rem;padding:3px 8px;border-radius:8px;background:' + (iv.responded?'rgba(34,211,160,0.1)':'rgba(212,175,55,0.1)') + ';color:' + (iv.responded?'#22d3a0':'#D4AF37') + ';font-weight:700">' + (iv.responded?'Responded':'Pending') + '</span></div>'
            + '</div>';
        }).join('')
      + (interventions.length===0?'<div style="padding:32px;text-align:center;color:rgba(255,255,255,0.25)">No interventions yet</div>':'')
      + '</div>';
  }

  // ============================================================
  // ═══ MODULE 9: AI WELLNESS SUMMARIES ═════════════════════════
  // ============================================================

  function _generateAISummary(client, moodLogs, notes, achievements) {
    var st    = client.stats || {};
    var score = parseFloat(st.last_anxiety_score||5);
    var trend = moodLogs.length >= 7
      ? parseFloat(moodLogs[0].anxiety_score||5) - parseFloat(moodLogs[6].anxiety_score||5)
      : 0;

    var lines = [];
    lines.push('Client has completed ' + (st.lessons_completed||0) + ' lessons with a current ' + (st.current_streak||0) + '-day streak.');
    lines.push('Latest anxiety score: ' + score + '/10. 7-day trend: ' + (trend>0.5?'rising ↑':trend<-0.5?'improving ↓':'stable →') + '.');
    if (achievements&&achievements.length) lines.push('Recent achievement: "' + achievements[0].achievement_title + '" — demonstrating positive momentum.');
    if (score >= 8) lines.push('⚠️ Elevated distress indicators. Proactive outreach recommended within 24 hours.');
    if ((st.current_streak||0) >= 7) lines.push('Strong engagement consistency — ' + st.current_streak + '-day streak indicates high motivation.');
    if (notes&&notes.length) lines.push('Last staff note (' + _ago(notes[0].created_at) + '): "' + (notes[0].content||'').substring(0,60) + '…"');
    lines.push('Recovery velocity: ' + (trend<-0.5?'positive — anxiety decreasing':trend>0.5?'negative — anxiety increasing':'neutral') + '.');
    lines.push('Recommendation: ' + (score>=8?'Immediate check-in and breathing protocol assignment.':score>=6?'Monitor daily, consider grounding exercise assignment.':'Continue current trajectory. Positive reinforcement advised.'));

    return lines.join(' ');
  }

  // ============================================================
  // ═══ MODULE 10: ANALYTICS ════════════════════════════════════
  // ============================================================

  async function _renderAnalytics(el) {
    if (!_perm('canAnalytics')) { el.innerHTML = '<div style="padding:24px;color:rgba(255,255,255,0.3)">Analytics access requires Therapist or Admin role</div>'; return; }
    var uid     = _uid();
    var clients = _state.clients.length ? _state.clients : await _fetchClients(uid);
    el.innerHTML = _spinnerHTML('Building analytics…');
    await new Promise(function(r){setTimeout(r,200);});

    var scores = clients.map(function(c){return parseFloat(c.stats&&c.stats.last_anxiety_score||0);}).filter(Boolean);
    var avgScore = scores.length ? (scores.reduce(function(a,b){return a+b;},0)/scores.length).toFixed(1) : '—';
    var streaks  = clients.map(function(c){return c.stats&&c.stats.current_streak||0;});
    var avgStreak = streaks.length ? Math.round(streaks.reduce(function(a,b){return a+b;},0)/streaks.length) : 0;
    var lessons  = clients.reduce(function(a,c){return a+(c.stats&&c.stats.lessons_completed||0);},0);
    var highRisk = clients.filter(function(c){return _clientRisk(c)>=70;});
    var improving = clients.filter(function(c){return c.stats&&c.stats.last_anxiety_score<=5;});
    var inactive  = clients.filter(function(c){
      if (!c.stats||!c.stats.last_active) return true;
      return (Date.now()-new Date(c.stats.last_active).getTime())>7*86400000;
    });

    // Tier distribution
    var tierDist = {};
    clients.forEach(function(c){ var t=c.profile&&c.profile.tier||'Trial'; tierDist[t]=(tierDist[t]||0)+1; });
    var tierTotal = Object.values(tierDist).reduce(function(a,b){return a+b;},0);

    el.innerHTML = ''
      + '<div style="margin-bottom:20px;font-size:1.1rem;font-weight:900;color:#f7f2ea">Analytics & Reports</div>'
      + '<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(140px,1fr));gap:12px;margin-bottom:20px">'
      + _kpiCard(clients.length,   'Total Clients',   '👥', '#D4AF37')
      + _kpiCard(avgScore,         'Avg Anxiety',     '📊', parseFloat(avgScore)>=7?'#ff6b6b':parseFloat(avgScore)>=5?'#D4AF37':'#22d3a0','/10')
      + _kpiCard(avgStreak,        'Avg Streak',      '🔥', '#D4AF37','d')
      + _kpiCard(lessons,          'Total Lessons',   '📚', '#a78bfa')
      + _kpiCard(highRisk.length,  'High Risk',       '⚡', '#f97316')
      + _kpiCard(improving.length, 'Improving',       '📈', '#22d3a0')
      + _kpiCard(inactive.length,  'Inactive 7d',     '⏸️', '#94a3b8')
      + '</div>'

      + '<div style="display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-bottom:16px">'
      // Anxiety distribution
      + '<div class="p13-panel"><div class="p13-panel-header"><div class="p13-panel-title">📊 Anxiety Distribution</div></div><div class="p13-panel-body">'
      + _renderMoodDistribution(clients)
      + '</div></div>'
      // Tier distribution
      + '<div class="p13-panel"><div class="p13-panel-header"><div class="p13-panel-title">💎 Tier Distribution</div></div><div class="p13-panel-body">'
      + Object.keys(tierDist).map(function(tier) {
          var pct = tierTotal ? Math.round(tierDist[tier]/tierTotal*100) : 0;
          var c   = {Elite:'#D4AF37',Executive:'#a78bfa',Core:'#38bdf8',Trial:'#94a3b8'}[tier]||'#888';
          return '<div class="p13-bar-row"><div class="p13-bar-label">' + tier + '</div><div class="p13-bar-track"><div class="p13-bar-fill" style="width:' + pct + '%;background:' + c + '"></div></div><div class="p13-bar-val">' + pct + '%</div></div>';
        }).join('')
      + '</div></div>'
      + '</div>'

      // Risk breakdown
      + '<div class="p13-panel"><div class="p13-panel-header"><div class="p13-panel-title">⚡ Risk Breakdown</div></div><div class="p13-panel-body">'
      + '<div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:10px">'
      + _kpiCard(clients.filter(function(c){return _clientRisk(c)<30;}).length, 'Low Risk (<30%)',    '🟢', '#22d3a0')
      + _kpiCard(clients.filter(function(c){var r=_clientRisk(c);return r>=30&&r<70;}).length, 'Medium Risk (30-70%)', '🟡', '#D4AF37')
      + _kpiCard(clients.filter(function(c){return _clientRisk(c)>=70;}).length, 'High Risk (>70%)',  '🔴', '#ff6b6b')
      + '</div>'
      + '</div></div>';
  }

  // ============================================================
  // ═══ MODULE 11: AUDIT LOG ════════════════════════════════════
  // ============================================================

  async function _renderAuditLog(el) {
    if (!_perm('canAudit')) { el.innerHTML = '<div style="padding:24px;color:rgba(255,255,255,0.3)">Admin access required for audit log</div>'; return; }
    var uid = _uid();
    var s   = sb();
    var logs = await _q(() => s.from('admin_logs').select('*').like('action','staff:%').order('created_at',{ascending:false}).limit(100), []);

    el.innerHTML = ''
      + '<div style="margin-bottom:16px;font-size:1.1rem;font-weight:900;color:#f7f2ea">Audit Log</div>'
      + '<div class="p13-panel">'
      + '  <div style="display:grid;grid-template-columns:2fr 2fr 2fr 1.5fr;padding:10px 16px;border-bottom:1px solid rgba(255,255,255,0.05);font-size:0.65rem;font-weight:800;letter-spacing:1.5px;text-transform:uppercase;color:rgba(255,255,255,0.25)">'
      + '    <span>Action</span><span>Staff</span><span>Target</span><span>Time</span>'
      + '  </div>'
      + logs.map(function(log) {
          return '<div style="display:grid;grid-template-columns:2fr 2fr 2fr 1.5fr;padding:9px 16px;border-bottom:1px solid rgba(255,255,255,0.03)">'
            + '<div style="font-size:0.78rem;color:#f7f2ea;font-weight:600">' + _esc(log.action||'—') + '</div>'
            + '<div style="font-size:0.72rem;color:rgba(255,255,255,0.4)">' + _esc(log.admin_id&&log.admin_id.substring(0,8)+'…'||'—') + '</div>'
            + '<div style="font-size:0.72rem;color:rgba(255,255,255,0.4)">' + _esc(log.target_id&&log.target_id.substring(0,8)+'…'||'—') + '</div>'
            + '<div style="font-size:0.7rem;color:rgba(255,255,255,0.25)">' + _ago(log.created_at) + '</div>'
            + '</div>';
        }).join('')
      + (logs.length===0?'<div style="padding:32px;text-align:center;color:rgba(255,255,255,0.25)">No audit entries yet</div>':'')
      + '</div>';
  }

  // ============================================================
  // ═══ MODULE 7: MESSAGES VIEW ═════════════════════════════════
  // ============================================================

  async function _renderMessages(el) {
    var uid = _uid();
    var s   = sb();
    var sent = await _q(() => s.from('encouragement_prompts').select('*').eq('from_id',uid).order('created_at',{ascending:false}).limit(50), []);

    el.innerHTML = ''
      + '<div style="margin-bottom:16px;font-size:1.1rem;font-weight:900;color:#f7f2ea">Messages Sent</div>'
      + '<div class="p13-panel">'
      + (sent.map(function(m) {
          var typeEmoji = {encouragement:'💛',check_in:'✅',milestone:'🏆',pathway_note:'🗺️'};
          var client = _state.clients.find(function(c){return c.user_id===m.to_id;});
          var label  = client ? _clientLabel(client) : m.to_id.substring(0,8)+'…';
          return '<div style="padding:14px 16px;border-bottom:1px solid rgba(255,255,255,0.04)">'
            + '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:5px">'
            + '  <div style="font-size:0.82rem;font-weight:700;color:#f7f2ea">' + (typeEmoji[m.prompt_type]||'💬') + ' → ' + _esc(label) + '</div>'
            + '  <div style="display:flex;align-items:center;gap:6px">'
            + '    <span style="font-size:0.65rem;padding:2px 7px;border-radius:8px;background:' + (m.read?'rgba(34,211,160,0.08)':'rgba(212,175,55,0.1)') + ';color:' + (m.read?'#22d3a0':'#D4AF37') + ';font-weight:700">' + (m.read?'Read':'Unread') + '</span>'
            + '    <span style="font-size:0.65rem;color:rgba(255,255,255,0.25)">' + _ago(m.created_at) + '</span>'
            + '  </div>'
            + '</div>'
            + '<div style="font-size:0.78rem;color:rgba(255,255,255,0.5);line-height:1.6">' + _esc(m.message||'') + '</div>'
            + '</div>';
        }).join('') || '<div style="padding:32px;text-align:center;color:rgba(255,255,255,0.25)">No messages sent yet</div>')
      + '</div>';
  }

  // ============================================================
  // ═══ MODAL SYSTEM ════════════════════════════════════════════
  // ============================================================

  function _openModal(content) {
    p13CloseModal();
    var overlay = document.createElement('div');
    overlay.className = 'p13-modal-overlay';
    overlay.id = 'p13-modal-overlay';
    overlay.onclick = function(e){ if(e.target===overlay) p13CloseModal(); };
    overlay.innerHTML = '<div class="p13-modal">' + content + '</div>';
    document.getElementById('p13-portal').appendChild(overlay);
  }

  global.p13CloseModal = function() {
    var m = document.getElementById('p13-modal-overlay');
    if (m) m.remove();
  };

  // ============================================================
  // ═══ NAV + DASHBOARD BUTTON INJECTION ════════════════════════
  // ============================================================

  function _injectStaffButton() {
    if (document.getElementById('p13-staff-btn')) return;

    // Dashboard quick-action button
    var dashActions = document.querySelector('.dash-actions');
    if (dashActions) {
      var btn = document.createElement('button');
      btn.id  = 'p13-staff-btn';
      btn.className = 'btn btn-ghost';
      btn.style.cssText = 'border-color:rgba(212,175,55,0.3);color:#D4AF37;font-weight:700';
      btn.innerHTML = '🩺 Staff Portal';
      btn.onclick = global.p13OpenPortal;
      dashActions.appendChild(btn);
    }

    // Admin nav link
    var navLinks = document.querySelector('.nav-links');
    if (navLinks && !document.getElementById('p13-nav-link')) {
      var link = document.createElement('a');
      link.id = 'p13-nav-link';
      link.href = '#';
      link.style.cssText = 'color:#D4AF37!important;font-weight:700';
      link.textContent = '🩺 Staff';
      link.onclick = function(e){ e.preventDefault(); global.p13OpenPortal(); };
      navLinks.appendChild(link);
    }
  }

  // ============================================================
  // ═══ SHOW-SCREEN PATCH ═══════════════════════════════════════
  // ============================================================

  function _patchShowScreen() {
    var _orig = global.showScreen;
    if (typeof _orig !== 'function' || _orig._p13Patched) return;
  // v26: showScreen re-assignment removed — AC_ROUTER handles routing
  // Original logic converted to use screenActivated event or onEnter callback.
    global.showScreen._p13Patched = true;
  }

  // ============================================================
  // ═══ INIT ════════════════════════════════════════════════════
  // ============================================================

  function _init() {
    _injectCSS();
    _patchShowScreen();

    // Try to inject immediately if dashboard active
    var isDash = document.getElementById('dashboard') && document.getElementById('dashboard').classList.contains('active');
    if (isDash && _isStaff()) {
      setTimeout(_injectStaffButton, 800);
    }

    // Also inject portal shell immediately for staff
    if (_isStaff()) {
      _injectPortal();
    }

    // Poll for auth resolution
    var p = setInterval(function() {
      if (global.currentSupabaseUser) {
        clearInterval(p);
        if (_isStaff()) {
          _injectStaffButton();
          _injectPortal();
        }
      }
    }, 500);

    // Expose API
    global.p13 = {
      openPortal:  global.p13OpenPortal,
      closePortal: global.p13ClosePortal,
      isStaff:     _isStaff,
      getRole:     _role,
      version:     '1.0.0'
    };

    console.log('[p13] Coach Intelligence Dashboard initialized ✓');
  }

  // ── Boot ─────────────────────────────────────────────────
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function(){ setTimeout(_boot, 500); });
  } else {
    setTimeout(_boot, 500);
  }

})(window);
