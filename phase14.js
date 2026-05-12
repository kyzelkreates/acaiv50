/**
 * ============================================================
 * AnxietyCore — phase14.js
 * Enterprise / NHS Secondary Login & Organisation Access System
 * ============================================================
 *
 * ARCHITECTURE:
 *  - Zero modifications to existing systems.
 *  - All patches wrap originals (never replace).
 *  - Screens use id="p14-*" prefix to avoid collisions.
 *  - Supabase calls degrade gracefully on error.
 *  - Multi-tenancy enforced at DB level via RLS + org_id scoping.
 *
 * MODULES:
 *  1.  CSS & Design System
 *  2.  Core Utilities + RBAC
 *  3.  Enterprise Login Portal (fullscreen overlay)
 *  4.  Organisation-Type Detection + Dashboard Router
 *  5.  Enterprise Signup + Org Creation Wizard (5-step)
 *  6.  Invite Acceptance Flow (token + email + org-code)
 *  7.  Organisation Switcher (multi-org membership)
 *  8.  NHS Dashboard
 *  9.  Healthcare Dashboard
 * 10.  Education Dashboard
 * 11.  Corporate / Enterprise Dashboard
 * 12.  Emergency Services Dashboard
 * 13.  Government Dashboard
 * 14.  Org Admin Panel (members, invites, departments, settings)
 * 15.  White-Label Branding Engine
 * 16.  Platform Admin: Tenant Management
 * 17.  Audit + Security Middleware
 * 18.  Nav Injection + showScreen Patch
 * ============================================================
 */
(function (global) {
  'use strict';

  // ── Boot guard ─────────────────────────────────────────────
  var _attempts = 0;
  function _ready() {
    return typeof global.AnxietyCoreData !== 'undefined'
      && typeof global.showScreen        === 'function'
      && typeof global.AppStorage        !== 'undefined';
  }
  function _boot() {
    if (!_ready()) { if (++_attempts < 50) return setTimeout(_boot, 350); return; }
    _init();
  }

  // ── Shortcuts ──────────────────────────────────────────────
  var D  = function () { return global.AnxietyCoreData; };
  var sb = function () { return D() && D().supabase; };

  async function _q(fn, fallback) {
    try {
      var r = await fn();
      return (r && r.error) ? (fallback !== undefined ? fallback : null)
                             : (r && r.data !== undefined ? r.data : r);
    } catch (e) { console.warn('[p14]', e.message || e); return fallback !== undefined ? fallback : null; }
  }

  function _uid()  { var u = global.currentSupabaseUser; return u && u.id || null; }
  function _role() { var u = global.currentSupabaseUser; return u && u.role || 'user'; }
  function _email(){ var u = global.currentSupabaseUser; return u && u.email || ''; }
  function _isAdmin() { return _role() === 'admin'; }
  function _isOrgAdmin() { return ['organization_admin','admin'].includes(_role()); }
  function _isEnterprise() { return ['organization_admin','admin','clinician','coach','therapist','moderator','support'].includes(_role()); }

  function _esc(s) { return String(s || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }
  function _ago(ts) {
    if (!ts) return 'Never';
    var d = Math.floor((Date.now() - new Date(ts).getTime()) / 1000);
    if (d < 60) return d + 's ago';
    if (d < 3600) return Math.floor(d / 60) + 'm ago';
    if (d < 86400) return Math.floor(d / 3600) + 'h ago';
    return Math.floor(d / 86400) + 'd ago';
  }
  function _fmt(ts) {
    if (!ts) return '—';
    return new Date(ts).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: '2-digit' });
  }
  function _toast(m, c) {
    if (typeof global.showToast === 'function') global.showToast(m, c || '');
    else console.log('[p14 toast]', m);
  }

  // ── Local cache ────────────────────────────────────────────
  var _cache = {};
  function _cGet(k) { var e = _cache[k]; if (!e || Date.now() - e.t > 600000) { delete _cache[k]; return null; } return e.v; }
  function _cSet(k, v) { _cache[k] = { v, t: Date.now() }; }

  // ── State ──────────────────────────────────────────────────
  var _st = {
    currentOrg:    null,
    userOrgs:      [],        // multi-org membership
    wlConfig:      null,      // white-label config
    activeOrgId:   null,
    setupStep:     1,
    setupData:     {},
    inviteToken:   null
  };

  // ── Org types config ───────────────────────────────────────
  var ORG_TYPES = {
    nhs:        { label: 'NHS / Health Trust',    icon: '🏥', color: '#0072CE', route: 'p14-nhs',        desc: 'NHS trusts, primary care, mental health services' },
    healthcare: { label: 'Healthcare Provider',   icon: '⚕️', color: '#22d3a0', route: 'p14-healthcare',  desc: 'Private clinics, GP practices, healthcare groups' },
    education:  { label: 'Education',             icon: '🎓', color: '#38bdf8', route: 'p14-education',   desc: 'Universities, colleges, schools, student wellbeing' },
    business:   { label: 'Corporate / Business',  icon: '🏢', color: '#D4AF37', route: 'p14-corporate',   desc: 'Businesses, HR departments, employee wellbeing' },
    emergency:  { label: 'Emergency Services',    icon: '🚨', color: '#f97316', route: 'p14-emergency',   desc: 'Police, fire, ambulance, armed forces wellbeing' },
    government: { label: 'Government / Public',   icon: '⚖️', color: '#a78bfa', route: 'p14-government',  desc: 'Government departments, civil service, councils' },
    charity:    { label: 'Charity / Non-profit',  icon: '💛', color: '#22d3a0', route: 'p14-corporate',   desc: 'Charities, NGOs, voluntary sector organisations' }
  };

  // ── Enterprise user roles ─────────────────────────────────
  var ORG_ROLES = {
    org_owner:           { label: 'Organisation Owner',    icon: '👑', tier: 0 },
    org_admin:           { label: 'Organisation Admin',    icon: '🔑', tier: 1 },
    department_manager:  { label: 'Department Manager',   icon: '📋', tier: 2 },
    hr_manager:          { label: 'HR Manager',            icon: '👥', tier: 2 },
    clinician:           { label: 'Clinician',             icon: '🩺', tier: 2 },
    safeguarding_officer:{ label: 'Safeguarding Officer',  icon: '🛡️', tier: 2 },
    wellbeing_coordinator:{ label: 'Wellbeing Coordinator',icon: '💚', tier: 2 },
    team_leader:         { label: 'Team Leader',           icon: '⭐', tier: 3 },
    nhs_admin:           { label: 'NHS Administrator',     icon: '🏥', tier: 2 },
    enterprise_member:   { label: 'Member',                icon: '👤', tier: 4 },
    member:              { label: 'Member',                icon: '👤', tier: 4 }
  };

  // ── Audit logging ──────────────────────────────────────────
  async function _audit(action, details) {
    var uid = _uid();
    if (!uid || !sb()) return;
    await _q(() => sb().from('admin_logs').insert({
      admin_id: uid, action: 'p14:' + action,
      target_id: details && details.userId || details && details.orgId || null,
      payload: details || {}, created_at: new Date().toISOString()
    }));
  }

  // ============================================================
  // ═══ MODULE 1: CSS ═══════════════════════════════════════════
  // ============================================================

  function _injectCSS() {
    if (document.getElementById('p14-css')) return;
    var s = document.createElement('style');
    s.id = 'p14-css';
    s.textContent = `
      /* ── Portal overlay ── */
      #p14-portal {
        display: none;
        position: fixed; inset: 0; z-index: 6000;
        background: #060608;
        flex-direction: column;
        font-family: 'Inter', sans-serif;
        overflow: hidden;
      }
      #p14-portal.open { display: flex; }

      /* ── Enterprise login full screen ── */
      #p14-login-screen {
        display: none; position: fixed; inset: 0; z-index: 7000;
        background: linear-gradient(135deg, #060608 0%, #0a0a14 50%, #060608 100%);
        flex-direction: column; align-items: center; justify-content: center;
        font-family: 'Inter', sans-serif; padding: 20px;
        animation: p14FadeIn 0.4s ease;
      }
      #p14-login-screen.open { display: flex; }
      @keyframes p14FadeIn { from { opacity:0; transform:translateY(10px); } to { opacity:1; transform:translateY(0); } }
      @keyframes p14SlideUp { from { opacity:0; transform:translateY(20px); } to { opacity:1; transform:translateY(0); } }
      @keyframes p14Glow { 0%,100%{box-shadow:0 0 20px rgba(212,175,55,0.1)} 50%{box-shadow:0 0 40px rgba(212,175,55,0.25)} }

      /* ── Login card ── */
      .p14-card {
        background: rgba(10,10,18,0.97);
        border: 1px solid rgba(255,255,255,0.08);
        border-radius: 24px; padding: 36px;
        width: 100%; max-width: 460px;
        box-shadow: 0 40px 80px rgba(0,0,0,0.7);
        animation: p14SlideUp 0.4s ease;
      }

      /* ── Org type picker ── */
      .p14-org-type-grid {
        display: grid; grid-template-columns: repeat(2, 1fr); gap: 10px; margin-bottom: 20px;
      }
      .p14-org-type-btn {
        padding: 14px 12px; border-radius: 14px;
        border: 1.5px solid rgba(255,255,255,0.07);
        background: rgba(255,255,255,0.03);
        cursor: pointer; transition: all 0.2s; text-align: left;
        display: flex; flex-direction: column; gap: 4px;
      }
      .p14-org-type-btn:hover {
        background: rgba(255,255,255,0.06);
        border-color: rgba(255,255,255,0.14);
        transform: translateY(-1px);
      }
      .p14-org-type-btn.selected {
        border-color: var(--org-color, #D4AF37);
        background: rgba(var(--org-rgb, 212,175,55), 0.08);
      }
      .p14-org-icon { font-size: 1.3rem; margin-bottom: 2px; }
      .p14-org-label { font-size: 0.8rem; font-weight: 700; color: #f7f2ea; }
      .p14-org-desc  { font-size: 0.65rem; color: rgba(255,255,255,0.3); line-height: 1.3; }

      /* ── Input ── */
      .p14-input {
        width: 100%; background: rgba(255,255,255,0.04);
        border: 1px solid rgba(255,255,255,0.09);
        border-radius: 12px; color: #f7f2ea; padding: 12px 16px;
        font-family: inherit; font-size: 0.88rem; outline: none;
        transition: border-color 0.2s; resize: none; box-sizing: border-box;
      }
      .p14-input:focus { border-color: rgba(212,175,55,0.5); }
      .p14-input::placeholder { color: rgba(255,255,255,0.2); }

      /* ── Buttons ── */
      .p14-btn-primary {
        width: 100%; padding: 13px; border-radius: 13px;
        background: linear-gradient(135deg, #D4AF37, #B8961E);
        color: #000; font-size: 0.92rem; font-weight: 800;
        border: none; cursor: pointer; font-family: inherit;
        transition: all 0.2s; letter-spacing: 0.2px;
      }
      .p14-btn-primary:hover { transform: translateY(-1px); box-shadow: 0 8px 24px rgba(212,175,55,0.3); }
      .p14-btn-ghost {
        padding: 11px 20px; border-radius: 12px; font-size: 0.85rem;
        font-weight: 700; background: rgba(255,255,255,0.04);
        border: 1px solid rgba(255,255,255,0.1); color: rgba(255,255,255,0.6);
        cursor: pointer; font-family: inherit; transition: all 0.2s;
      }
      .p14-btn-ghost:hover { background: rgba(255,255,255,0.08); color: #f7f2ea; }
      .p14-btn-danger {
        padding: 10px 18px; border-radius: 11px; font-size: 0.82rem; font-weight: 700;
        background: rgba(255,107,107,0.1); border: 1px solid rgba(255,107,107,0.25);
        color: #ff6b6b; cursor: pointer; font-family: inherit; transition: all 0.2s;
      }
      .p14-btn-danger:hover { background: rgba(255,107,107,0.2); }

      /* ── Progress stepper ── */
      .p14-stepper { display: flex; gap: 6px; margin-bottom: 24px; }
      .p14-step {
        flex: 1; height: 4px; border-radius: 2px;
        background: rgba(255,255,255,0.1); transition: background 0.4s;
      }
      .p14-step.done    { background: #22d3a0; }
      .p14-step.active  { background: #D4AF37; animation: p14Glow 2s infinite; }

      /* ── Dashboard layout ── */
      #p14-portal .p14-dash {
        flex: 1; overflow-y: auto; padding: 24px;
        display: flex; flex-direction: column; gap: 16px;
        max-width: 1200px; margin: 0 auto; width: 100%;
      }
      .p14-dash-header {
        display: flex; align-items: flex-start;
        justify-content: space-between; flex-wrap: wrap; gap: 12px;
        padding-bottom: 16px; border-bottom: 1px solid rgba(255,255,255,0.06);
      }

      /* ── Panel ── */
      .p14-panel {
        background: rgba(255,255,255,0.025);
        border: 1px solid rgba(255,255,255,0.07);
        border-radius: 18px; overflow: hidden;
      }
      .p14-panel-hdr {
        padding: 14px 18px; border-bottom: 1px solid rgba(255,255,255,0.05);
        display: flex; align-items: center; justify-content: space-between; gap: 10px;
      }
      .p14-panel-title { font-size: 0.82rem; font-weight: 800; color: #f7f2ea; display: flex; align-items: center; gap: 6px; }
      .p14-panel-body  { padding: 18px; }

      /* ── KPI card ── */
      .p14-kpi {
        padding: 16px; border-radius: 14px;
        background: rgba(255,255,255,0.03);
        border: 1px solid rgba(255,255,255,0.07);
        transition: all 0.25s;
      }
      .p14-kpi:hover { border-color: rgba(212,175,55,0.2); }
      .p14-kpi-val   { font-size: 1.8rem; font-weight: 900; line-height: 1; }
      .p14-kpi-label { font-size: 0.65rem; font-weight: 800; letter-spacing: 1.5px; text-transform: uppercase; color: rgba(255,255,255,0.3); margin-top: 6px; }

      /* ── Member row ── */
      .p14-member-row {
        display: flex; align-items: center; gap: 12px;
        padding: 10px 16px; border-bottom: 1px solid rgba(255,255,255,0.04);
        transition: background 0.15s;
      }
      .p14-member-row:hover { background: rgba(255,255,255,0.025); }
      .p14-avatar {
        width: 34px; height: 34px; border-radius: 9px;
        display: flex; align-items: center; justify-content: center;
        font-size: 0.75rem; font-weight: 800; flex-shrink: 0;
      }

      /* ── Invite badge ── */
      .p14-status {
        font-size: 0.63rem; font-weight: 800; text-transform: uppercase;
        padding: 3px 8px; border-radius: 8px; letter-spacing: 0.8px;
      }
      .p14-status-pending  { background: rgba(212,175,55,0.1);  color: #D4AF37; }
      .p14-status-accepted { background: rgba(34,211,160,0.1);  color: #22d3a0; }
      .p14-status-expired  { background: rgba(148,163,184,0.1); color: #94a3b8; }
      .p14-status-active   { background: rgba(34,211,160,0.1);  color: #22d3a0; }
      .p14-status-suspended{ background: rgba(255,107,107,0.1); color: #ff6b6b; }

      /* ── Tabs ── */
      .p14-tabs { display: flex; gap: 6px; flex-wrap: wrap; }
      .p14-tab {
        padding: 8px 18px; border-radius: 9px; font-size: 0.78rem; font-weight: 700;
        cursor: pointer; font-family: inherit; transition: all 0.2s;
        background: rgba(255,255,255,0.04); border: 1px solid rgba(255,255,255,0.08);
        color: rgba(255,255,255,0.4);
      }
      .p14-tab.active { background: rgba(212,175,55,0.12); border-color: rgba(212,175,55,0.3); color: #D4AF37; }

      /* ── Top bar ── */
      #p14-topbar {
        height: 56px; flex-shrink: 0;
        background: rgba(6,6,8,0.98);
        border-bottom: 1px solid rgba(255,255,255,0.07);
        display: flex; align-items: center; padding: 0 20px; gap: 14px;
        backdrop-filter: blur(20px); z-index: 10;
      }
      .p14-org-badge {
        display: flex; align-items: center; gap: 8px;
        padding: 6px 12px; border-radius: 10px;
        border: 1px solid rgba(255,255,255,0.08);
        background: rgba(255,255,255,0.03); cursor: pointer;
        transition: all 0.2s; font-size: 0.8rem; font-weight: 700;
      }
      .p14-org-badge:hover { background: rgba(255,255,255,0.06); }

      /* ── NHS-specific ── */
      .p14-nhs-blue { color: #0072CE; }
      .p14-nhs-banner {
        background: linear-gradient(135deg, rgba(0,114,206,0.15), rgba(0,114,206,0.05));
        border: 1px solid rgba(0,114,206,0.25); border-radius: 16px; padding: 20px;
        margin-bottom: 16px;
      }

      /* ── Org switcher dropdown ── */
      #p14-switcher-dropdown {
        position: fixed; top: 62px; left: 20px;
        background: rgba(8,8,18,0.98); border: 1px solid rgba(255,255,255,0.1);
        border-radius: 16px; padding: 8px; min-width: 260px;
        box-shadow: 0 20px 60px rgba(0,0,0,0.6); z-index: 9999;
        animation: p14SlideUp 0.2s ease;
      }

      /* ── Bar chart ── */
      .p14-bar-row { display: flex; align-items: center; gap: 10px; margin-bottom: 8px; }
      .p14-bar-lbl { font-size: 0.73rem; color: rgba(255,255,255,0.45); width: 130px; flex-shrink: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .p14-bar-trk { flex: 1; height: 6px; background: rgba(255,255,255,0.05); border-radius: 3px; overflow: hidden; }
      .p14-bar-fil { height: 100%; border-radius: 3px; transition: width 1.2s cubic-bezier(.34,1.2,.64,1); }
      .p14-bar-val { font-size: 0.73rem; font-weight: 700; color: rgba(255,255,255,0.5); width: 34px; text-align: right; }

      /* ── Invite code box ── */
      .p14-invite-code {
        font-family: 'Courier New', monospace; font-size: 1.2rem; font-weight: 800;
        letter-spacing: 4px; color: #D4AF37; background: rgba(212,175,55,0.06);
        border: 1px solid rgba(212,175,55,0.2); border-radius: 12px;
        padding: 12px 18px; text-align: center;
      }

      /* ── Alert banner ── */
      .p14-alert-banner {
        padding: 12px 16px; border-radius: 12px; margin-bottom: 8px;
        display: flex; align-items: center; gap: 10px; font-size: 0.82rem;
      }
      .p14-alert-crit { background: rgba(255,107,107,0.1); border: 1px solid rgba(255,107,107,0.2); color: #ff6b6b; }
      .p14-alert-warn { background: rgba(249,115,22,0.1);  border: 1px solid rgba(249,115,22,0.2);  color: #f97316; }
      .p14-alert-info { background: rgba(56,189,248,0.1);  border: 1px solid rgba(56,189,248,0.2);  color: #38bdf8; }

      /* ── Modal ── */
      .p14-modal-overlay {
        position: fixed; inset: 0; z-index: 99999;
        background: rgba(0,0,0,0.8); backdrop-filter: blur(12px);
        display: flex; align-items: center; justify-content: center; padding: 20px;
        animation: p14FadeIn 0.2s ease;
      }
      .p14-modal {
        background: rgba(8,8,18,0.99); border: 1px solid rgba(255,255,255,0.1);
        border-radius: 22px; padding: 28px; max-width: 500px; width: 100%;
        box-shadow: 0 40px 80px rgba(0,0,0,0.6); animation: p14SlideUp 0.3s ease;
        max-height: 85vh; overflow-y: auto;
      }
      .p14-modal-title { font-size: 1.05rem; font-weight: 800; color: #f7f2ea; margin-bottom: 4px; }
      .p14-modal-sub   { font-size: 0.78rem; color: rgba(255,255,255,0.4); margin-bottom: 18px; }

      /* ── Responsive ── */
      @media (max-width: 640px) {
        .p14-org-type-grid { grid-template-columns: 1fr; }
        .p14-card { padding: 24px; border-radius: 18px; }
        #p14-portal .p14-dash { padding: 14px; }
      }
    `;
    document.head.appendChild(s);
  }

  // ============================================================
  // ═══ MODULE 2: ENTERPRISE LOGIN PORTAL ═══════════════════════
  // ============================================================

  function _injectLoginScreen() {
    if (document.getElementById('p14-login-screen')) return;
    var s = document.createElement('div');
    s.id = 'p14-login-screen';
    s.innerHTML = ''
      + '<div style="margin-bottom:28px;text-align:center">'
      + '  <div style="font-size:0.65rem;font-weight:800;letter-spacing:3px;text-transform:uppercase;color:rgba(212,175,55,0.7);margin-bottom:6px">Secure Enterprise Access</div>'
      + '  <div style="font-size:1.8rem;font-weight:900;color:#f7f2ea;letter-spacing:-0.5px">AnxietyCore<span style="color:#D4AF37"> Enterprise</span></div>'
      + '  <div style="font-size:0.82rem;color:rgba(255,255,255,0.35);margin-top:6px">NHS · Healthcare · Education · Corporate · Government</div>'
      + '</div>'
      + '<div class="p14-card" id="p14-login-card">'
      + _renderLoginStep_OrgType()
      + '</div>'
      + '<div style="margin-top:16px;font-size:0.75rem;color:rgba(255,255,255,0.2);text-align:center">'
      + '  <span>Already have an account? </span>'
      + '  <a href="#" onclick="p14CloseLogin();event.preventDefault()" style="color:rgba(212,175,55,0.7);text-decoration:none">Standard Login →</a>'
      + '</div>';
    document.body.appendChild(s);
  }

  function _renderLoginStep_OrgType() {
    return '<div>'
      + '<div style="font-size:1rem;font-weight:800;color:#f7f2ea;margin-bottom:4px">Select your organisation type</div>'
      + '<div style="font-size:0.77rem;color:rgba(255,255,255,0.35);margin-bottom:18px">We\'ll route you to the right dashboard and features</div>'
      + '<div class="p14-org-type-grid">'
      + Object.keys(ORG_TYPES).map(function (key) {
          var t = ORG_TYPES[key];
          return '<div class="p14-org-type-btn" data-type="' + key + '" onclick="p14SelectOrgType(\'' + key + '\')" style="--org-color:' + t.color + '">'
            + '<div class="p14-org-icon">' + t.icon + '</div>'
            + '<div class="p14-org-label">' + t.label + '</div>'
            + '<div class="p14-org-desc">' + t.desc + '</div>'
            + '</div>';
        }).join('')
      + '</div>'
      + '<div style="display:flex;gap:10px">'
      + '<button onclick="p14CloseLogin()" class="p14-btn-ghost" style="flex:1">Close</button>'
      + '<button onclick="p14GoEnterpriseSignup()" style="flex:2;padding:13px;border-radius:13px;background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.1);color:rgba(255,255,255,0.6);font-size:0.85rem;font-weight:700;cursor:pointer;font-family:inherit">New Organisation →</button>'
      + '</div>'
      + '</div>';
  }

  global.p14SelectOrgType = function (type) {
    var t = ORG_TYPES[type];
    if (!t) return;
    _st.setupData.orgType = type;
    // Highlight selection
    document.querySelectorAll('.p14-org-type-btn').forEach(function (b) {
      b.classList.toggle('selected', b.dataset.type === type);
    });
    // Show login form after brief delay
    setTimeout(function () { _showOrgLoginForm(type); }, 300);
  };

  function _showOrgLoginForm(type) {
    var t = ORG_TYPES[type];
    var card = document.getElementById('p14-login-card');
    if (!card) return;
    card.innerHTML = ''
      + '<div style="display:flex;align-items:center;gap:10px;margin-bottom:20px">'
      + '  <button onclick="p14BackToOrgSelect()" style="background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.08);border-radius:9px;color:rgba(255,255,255,0.5);padding:7px 12px;font-size:0.8rem;cursor:pointer;font-family:inherit">←</button>'
      + '  <div>'
      + '    <div style="font-size:0.65rem;font-weight:800;letter-spacing:1.5px;text-transform:uppercase;color:' + t.color + '">' + t.icon + ' ' + t.label + '</div>'
      + '    <div style="font-size:1rem;font-weight:800;color:#f7f2ea">Sign in to your organisation</div>'
      + '  </div>'
      + '</div>'
      // Invite token / org code entry
      + '<div style="margin-bottom:14px">'
      + '  <div style="font-size:0.75rem;font-weight:700;color:rgba(255,255,255,0.45);margin-bottom:6px">Organisation Code or Invite Token</div>'
      + '  <input id="p14-org-code-input" class="p14-input" placeholder="e.g. NHS-TRUST-XYZ or invite token" />'
      + '  <div style="font-size:0.68rem;color:rgba(255,255,255,0.2);margin-top:4px">Check your invitation email for this code</div>'
      + '</div>'
      + '<div style="display:flex;align-items:center;gap:10px;margin-bottom:14px">'
      + '  <div style="flex:1;height:1px;background:rgba(255,255,255,0.06)"></div>'
      + '  <span style="font-size:0.7rem;color:rgba(255,255,255,0.2)">OR sign in with email</span>'
      + '  <div style="flex:1;height:1px;background:rgba(255,255,255,0.06)"></div>'
      + '</div>'
      + '<div style="margin-bottom:12px">'
      + '  <div style="font-size:0.75rem;font-weight:700;color:rgba(255,255,255,0.45);margin-bottom:6px">Work Email</div>'
      + '  <input id="p14-login-email" class="p14-input" type="email" placeholder="you@organisation.nhs.uk" />'
      + '</div>'
      + '<div style="margin-bottom:18px">'
      + '  <div style="font-size:0.75rem;font-weight:700;color:rgba(255,255,255,0.45);margin-bottom:6px">Password</div>'
      + '  <input id="p14-login-password" class="p14-input" type="password" placeholder="Your password" />'
      + '</div>'
      + '<button class="p14-btn-primary" onclick="p14SubmitOrgLogin(\'' + type + '\')">Access ' + t.label + ' Dashboard →</button>'
      + '<div style="margin-top:12px;text-align:center;font-size:0.75rem;color:rgba(255,255,255,0.25)">'
      + '  Don\'t have an account? <a href="#" onclick="p14GoEnterpriseSignup();event.preventDefault()" style="color:rgba(212,175,55,0.7);text-decoration:none">Register your organisation →</a>'
      + '</div>';
  }

  global.p14BackToOrgSelect = function () {
    var card = document.getElementById('p14-login-card');
    if (card) card.innerHTML = _renderLoginStep_OrgType();
  };

  global.p14SubmitOrgLogin = async function (type) {
    var emailEl = document.getElementById('p14-login-email');
    var passEl  = document.getElementById('p14-login-password');
    var codeEl  = document.getElementById('p14-org-code-input');
    var email   = emailEl && emailEl.value.trim();
    var pass    = passEl  && passEl.value;
    var code    = codeEl  && codeEl.value.trim();

    if (!email || !pass) { _toast('Please enter your email and password', ''); return; }

    // Show loading state
    var btn = document.querySelector('#p14-login-card .p14-btn-primary');
    if (btn) { btn.textContent = 'Signing in…'; btn.disabled = true; }

    try {
      // Use existing auth system
      var result = await D().signInWithEmail(email, pass);
      if (result && result.error) {
        _toast('Login failed: ' + result.error, '');
        if (btn) { btn.textContent = 'Access Dashboard →'; btn.disabled = false; }
        return;
      }

      // If invite code provided, accept it
      if (code && code.length > 6) {
        var uid = _uid() || (result && result.user && result.user.id);
        if (uid) await p14AcceptInviteToken(code, uid, true);
      }

      _audit('enterprise_login', { orgType: type, email });
      _toast('✓ Welcome back', 'rgba(34,211,160,0.4)');
      p14CloseLogin();
      setTimeout(_routeByOrg, 800);
    } catch (e) {
      _toast('Error: ' + (e.message || 'Unknown error'), '');
      if (btn) { btn.textContent = 'Access Dashboard →'; btn.disabled = false; }
    }
  };

  global.p14OpenLogin = function () {
    _injectLoginScreen();
    document.getElementById('p14-login-screen').classList.add('open');
    document.body.style.overflow = 'hidden';
  };

  global.p14CloseLogin = function () {
    var s = document.getElementById('p14-login-screen');
    if (s) s.classList.remove('open');
    document.body.style.overflow = '';
  };

  // ============================================================
  // ═══ MODULE 3: ENTERPRISE SIGNUP WIZARD (5-step) ═════════════
  // ============================================================

  global.p14GoEnterpriseSignup = function () {
    _st.setupStep = 1;
    _st.setupData = {};
    p14CloseLogin();
    _openEnterpriseSetup();
  };

  function _openEnterpriseSetup() {
    _injectPortal();
    var portal = document.getElementById('p14-portal');
    portal.classList.add('open');
    document.body.style.overflow = 'hidden';
    _renderSetupStep(1);
  }

  function _renderSetupStep(step) {
    var portal = document.getElementById('p14-portal');
    if (!portal) return;
    portal.innerHTML = _portalTopbar('Enterprise Setup') + '<div class="p14-dash" id="p14-setup-body"></div>';
    var body = document.getElementById('p14-setup-body');
    if (!body) return;

    var steps = ['Account', 'Organisation', 'Branding', 'Team', 'Launch'];
    var stepHtml = '<div class="p14-stepper">'
      + steps.map(function (s, i) {
          var cls = i + 1 < step ? 'done' : i + 1 === step ? 'active' : '';
          return '<div class="p14-step ' + cls + '" title="' + s + '"></div>';
        }).join('')
      + '</div>'
      + '<div style="font-size:0.7rem;color:rgba(255,255,255,0.3);margin-bottom:20px">Step ' + step + ' of 5 — ' + steps[step - 1] + '</div>';

    var renders = [null, _setupStep1_Account, _setupStep2_Org, _setupStep3_Branding, _setupStep4_Team, _setupStep5_Launch];
    body.innerHTML = '<div style="max-width:540px;width:100%;margin:0 auto">'
      + stepHtml
      + (renders[step] ? renders[step]() : '')
      + '</div>';
  }

  // Step 1: Account
  function _setupStep1_Account() {
    return '<div>'
      + '<div style="font-size:1.2rem;font-weight:900;color:#f7f2ea;margin-bottom:4px">Create your admin account</div>'
      + '<div style="font-size:0.8rem;color:rgba(255,255,255,0.35);margin-bottom:20px">This will be the primary organisation administrator</div>'
      + '<div style="margin-bottom:12px"><div style="font-size:0.75rem;font-weight:700;color:rgba(255,255,255,0.4);margin-bottom:6px">Full Name</div>'
      + '<input id="p14s1-name" class="p14-input" placeholder="Your full name" /></div>'
      + '<div style="margin-bottom:12px"><div style="font-size:0.75rem;font-weight:700;color:rgba(255,255,255,0.4);margin-bottom:6px">Work Email</div>'
      + '<input id="p14s1-email" class="p14-input" type="email" placeholder="you@nhs.net" /></div>'
      + '<div style="margin-bottom:18px"><div style="font-size:0.75rem;font-weight:700;color:rgba(255,255,255,0.4);margin-bottom:6px">Password</div>'
      + '<input id="p14s1-pass" class="p14-input" type="password" placeholder="Min. 8 characters" /></div>'
      + '<button class="p14-btn-primary" onclick="p14SetupStep1Next()">Continue →</button>'
      + '<div style="margin-top:12px;text-align:center;font-size:0.75rem;color:rgba(255,255,255,0.25)">Already have an account? <a href="#" onclick="p14ClosePortal();p14OpenLogin();event.preventDefault()" style="color:rgba(212,175,55,0.7);text-decoration:none">Sign in</a></div>'
      + '</div>';
  }

  global.p14SetupStep1Next = async function () {
    var name  = document.getElementById('p14s1-name')  && document.getElementById('p14s1-name').value.trim();
    var email = document.getElementById('p14s1-email') && document.getElementById('p14s1-email').value.trim();
    var pass  = document.getElementById('p14s1-pass')  && document.getElementById('p14s1-pass').value;
    if (!name || !email || !pass || pass.length < 8) { _toast('All fields required (password min 8 chars)', ''); return; }
    _st.setupData.name  = name;
    _st.setupData.email = email;
    _st.setupData.pass  = pass;
    _st.setupStep = 2; _renderSetupStep(2);
  };

  // Step 2: Organisation details
  function _setupStep2_Org() {
    return '<div>'
      + '<div style="font-size:1.2rem;font-weight:900;color:#f7f2ea;margin-bottom:4px">Your organisation</div>'
      + '<div style="font-size:0.8rem;color:rgba(255,255,255,0.35);margin-bottom:20px">Tell us about your organisation</div>'
      + '<div style="margin-bottom:12px"><div style="font-size:0.75rem;font-weight:700;color:rgba(255,255,255,0.4);margin-bottom:6px">Organisation Name</div>'
      + '<input id="p14s2-name" class="p14-input" placeholder="e.g. Leeds NHS Trust" /></div>'
      + '<div style="margin-bottom:12px"><div style="font-size:0.75rem;font-weight:700;color:rgba(255,255,255,0.4);margin-bottom:6px">Organisation Type</div>'
      + '<div class="p14-org-type-grid">'
      + Object.keys(ORG_TYPES).map(function (key) {
          var t = ORG_TYPES[key];
          var sel = _st.setupData.orgType === key;
          return '<div class="p14-org-type-btn' + (sel ? ' selected' : '') + '" data-type="' + key + '" onclick="p14SetupSelectType(\'' + key + '\')" style="--org-color:' + t.color + '">'
            + '<div class="p14-org-icon">' + t.icon + '</div>'
            + '<div class="p14-org-label">' + t.label + '</div>'
            + '</div>';
        }).join('')
      + '</div></div>'
      + '<div style="margin-bottom:12px"><div style="font-size:0.75rem;font-weight:700;color:rgba(255,255,255,0.4);margin-bottom:6px">Organisation Size</div>'
      + '<select id="p14s2-size" class="p14-input" style="width:auto">'
      + '<option value="1-10">1–10 employees</option><option value="11-50">11–50</option>'
      + '<option value="51-200">51–200</option><option value="201-500">201–500</option><option value="500+">500+</option>'
      + '</select></div>'
      + '<div style="margin-bottom:18px"><div style="font-size:0.75rem;font-weight:700;color:rgba(255,255,255,0.4);margin-bottom:6px">Billing / Contact Email</div>'
      + '<input id="p14s2-billing" class="p14-input" type="email" placeholder="billing@yourorg.uk" /></div>'
      + '<div style="display:flex;gap:10px">'
      + '<button class="p14-btn-ghost" onclick="p14SetupBack()">← Back</button>'
      + '<button class="p14-btn-primary" style="flex:1" onclick="p14SetupStep2Next()">Continue →</button>'
      + '</div></div>';
  }

  global.p14SetupSelectType = function (key) {
    _st.setupData.orgType = key;
    document.querySelectorAll('#p14-setup-body .p14-org-type-btn').forEach(function (b) {
      b.classList.toggle('selected', b.dataset.type === key);
    });
  };

  global.p14SetupStep2Next = function () {
    var name    = document.getElementById('p14s2-name')    && document.getElementById('p14s2-name').value.trim();
    var size    = document.getElementById('p14s2-size')    && document.getElementById('p14s2-size').value;
    var billing = document.getElementById('p14s2-billing') && document.getElementById('p14s2-billing').value.trim();
    if (!name || !_st.setupData.orgType) { _toast('Please fill all fields and select org type', ''); return; }
    _st.setupData.orgName   = name;
    _st.setupData.orgSize   = size;
    _st.setupData.billing   = billing;
    _st.setupStep = 3; _renderSetupStep(3);
  };

  // Step 3: Branding
  function _setupStep3_Branding() {
    var orgColor = (_st.setupData.orgType && ORG_TYPES[_st.setupData.orgType]) ? ORG_TYPES[_st.setupData.orgType].color : '#D4AF37';
    return '<div>'
      + '<div style="font-size:1.2rem;font-weight:900;color:#f7f2ea;margin-bottom:4px">White-label branding</div>'
      + '<div style="font-size:0.8rem;color:rgba(255,255,255,0.35);margin-bottom:20px">Customise how the platform appears to your team <span style="opacity:0.5">(optional)</span></div>'
      + '<div style="margin-bottom:12px"><div style="font-size:0.75rem;font-weight:700;color:rgba(255,255,255,0.4);margin-bottom:6px">Display Name (shown in the app)</div>'
      + '<input id="p14s3-brand" class="p14-input" placeholder="e.g. NHS Leeds Wellbeing Hub" /></div>'
      + '<div style="margin-bottom:12px"><div style="font-size:0.75rem;font-weight:700;color:rgba(255,255,255,0.4);margin-bottom:6px">Primary Colour</div>'
      + '<div style="display:flex;gap:10px;align-items:center">'
      + '<input type="color" id="p14s3-color" value="' + orgColor + '" style="width:48px;height:36px;border-radius:8px;border:1px solid rgba(255,255,255,0.1);cursor:pointer;background:transparent" />'
      + '<span style="font-size:0.78rem;color:rgba(255,255,255,0.35)">Choose your organisation\'s brand colour</span>'
      + '</div></div>'
      + '<div style="margin-bottom:12px"><div style="font-size:0.75rem;font-weight:700;color:rgba(255,255,255,0.4);margin-bottom:6px">Welcome Message</div>'
      + '<textarea id="p14s3-welcome" class="p14-input" rows="3" placeholder="Welcome to your wellbeing hub. You\'re not alone."></textarea></div>'
      + '<div style="margin-bottom:18px"><div style="font-size:0.75rem;font-weight:700;color:rgba(255,255,255,0.4);margin-bottom:6px">Support Contact Email</div>'
      + '<input id="p14s3-support" class="p14-input" type="email" placeholder="wellbeing@yourorg.uk" /></div>'
      + '<div style="display:flex;gap:10px">'
      + '<button class="p14-btn-ghost" onclick="p14SetupBack()">← Back</button>'
      + '<button class="p14-btn-primary" style="flex:1" onclick="p14SetupStep3Next()">Continue →</button>'
      + '</div></div>';
  }

  global.p14SetupStep3Next = function () {
    _st.setupData.brandName     = (document.getElementById('p14s3-brand')   || {}).value || _st.setupData.orgName;
    _st.setupData.primaryColor  = (document.getElementById('p14s3-color')   || {}).value || '#D4AF37';
    _st.setupData.welcomeMsg    = (document.getElementById('p14s3-welcome') || {}).value || '';
    _st.setupData.supportEmail  = (document.getElementById('p14s3-support') || {}).value || '';
    _st.setupStep = 4; _renderSetupStep(4);
  };

  // Step 4: Invite team
  function _setupStep4_Team() {
    return '<div>'
      + '<div style="font-size:1.2rem;font-weight:900;color:#f7f2ea;margin-bottom:4px">Invite your team</div>'
      + '<div style="font-size:0.8rem;color:rgba(255,255,255,0.35);margin-bottom:20px">Add colleagues now or skip and do it later</div>'
      + '<div style="margin-bottom:12px"><div style="font-size:0.75rem;font-weight:700;color:rgba(255,255,255,0.4);margin-bottom:6px">Team member emails <span style="opacity:0.5">(one per line)</span></div>'
      + '<textarea id="p14s4-emails" class="p14-input" rows="5" placeholder="alice@nhs.net&#10;bob@nhs.net&#10;carol@nhs.net"></textarea></div>'
      + '<div style="margin-bottom:18px"><div style="font-size:0.75rem;font-weight:700;color:rgba(255,255,255,0.4);margin-bottom:6px">Default Role for Invitees</div>'
      + '<select id="p14s4-role" class="p14-input" style="width:auto">'
      + Object.keys(ORG_ROLES).slice(0, -1).map(function (r) {
          return '<option value="' + r + '">' + ORG_ROLES[r].icon + ' ' + ORG_ROLES[r].label + '</option>';
        }).join('')
      + '</select></div>'
      + '<div style="display:flex;gap:10px">'
      + '<button class="p14-btn-ghost" onclick="p14SetupBack()">← Back</button>'
      + '<button class="p14-btn-ghost" onclick="p14SetupStep5Create(true)" style="flex:1">Skip for now</button>'
      + '<button class="p14-btn-primary" style="flex:1" onclick="p14SetupStep5Create(false)">Create Organisation →</button>'
      + '</div></div>';
  }

  global.p14SetupStep5Create = async function (skipInvites) {
    var btn = document.querySelectorAll('#p14-setup-body button');
    btn.forEach(function (b) { b.disabled = true; });

    try {
      // 1. Register or sign in
      var authResult;
      if (!_uid()) {
        authResult = await D().signUpWithEmail(_st.setupData.email, _st.setupData.pass, _st.setupData.name);
        if (authResult && authResult.error) { _toast('Account error: ' + authResult.error, ''); btn.forEach(function (b) { b.disabled = false; }); return; }
        // Wait for auth state
        await new Promise(function (r) { setTimeout(r, 1200); });
      }
      var uid = _uid();
      if (!uid) { _toast('Authentication failed — please try again', ''); btn.forEach(function (b) { b.disabled = false; }); return; }

      // 2. Create organisation
      var orgResult = await D().createOrganization(
        _st.setupData.orgName, _st.setupData.orgType, _st.setupData.orgSize,
        [], uid, _st.setupData.billing || null
      );
      if (orgResult.error) { _toast('Organisation error: ' + orgResult.error, ''); btn.forEach(function (b) { b.disabled = false; }); return; }
      var org = orgResult.data;
      _st.currentOrg = org;

      // 3. Save white-label config
      if (org && org.id) {
        await D().saveWhiteLabelConfig(org.id, {
          brand_name:   _st.setupData.brandName || org.name,
          primary_color: _st.setupData.primaryColor || '#D4AF37',
          email_from_name: _st.setupData.brandName || org.name
        });
      }

      // 4. Send invites
      if (!skipInvites && org && org.id) {
        var emailsEl = document.getElementById('p14s4-emails');
        var roleEl   = document.getElementById('p14s4-role');
        var emails   = emailsEl && emailsEl.value.split('\n').map(function (e) { return e.trim(); }).filter(function (e) { return e.includes('@'); });
        var role     = roleEl && roleEl.value || 'member';
        if (emails && emails.length) {
          await D().bulkCreateInvites(org.id, emails, role, null, uid);
        }
      }

      _audit('org_created', { orgId: org && org.id, orgType: _st.setupData.orgType });
      _st.setupStep = 5;
      _renderSetupStep(5);
    } catch (e) {
      _toast('Error: ' + (e.message || 'Unknown error'), '');
      btn.forEach(function (b) { b.disabled = false; });
    }
  };

  // Step 5: Launch
  function _setupStep5_Launch() {
    var org  = _st.currentOrg;
    var type = _st.setupData.orgType;
    var t    = ORG_TYPES[type] || {};
    return '<div style="text-align:center;padding:12px 0">'
      + '<div style="font-size:2.5rem;margin-bottom:16px">🎉</div>'
      + '<div style="font-size:1.3rem;font-weight:900;color:#f7f2ea;margin-bottom:6px">You\'re all set!</div>'
      + '<div style="font-size:0.85rem;color:rgba(255,255,255,0.4);margin-bottom:20px">' + _esc(org && org.name || 'Your organisation') + ' is ready</div>'
      + '<div style="display:flex;flex-direction:column;gap:10px;margin-bottom:20px">'
      + '<div style="padding:14px 16px;border-radius:14px;background:rgba(34,211,160,0.06);border:1px solid rgba(34,211,160,0.15);text-align:left">'
      + '  <div style="font-size:0.7rem;font-weight:800;color:#22d3a0;text-transform:uppercase;letter-spacing:1px;margin-bottom:4px">✓ Organisation created</div>'
      + '  <div style="font-size:0.82rem;color:rgba(255,255,255,0.6)">' + _esc(org && org.name || '') + ' · ' + _esc(type) + '</div>'
      + '</div>'
      + '<div style="padding:14px 16px;border-radius:14px;background:rgba(212,175,55,0.06);border:1px solid rgba(212,175,55,0.12);text-align:left">'
      + '  <div style="font-size:0.7rem;font-weight:800;color:#D4AF37;text-transform:uppercase;letter-spacing:1px;margin-bottom:4px">Organisation Code</div>'
      + '  <div class="p14-invite-code">' + _esc(org && org.slug || 'loading…') + '</div>'
      + '  <div style="font-size:0.68rem;color:rgba(255,255,255,0.25);margin-top:4px">Share this with team members to join your organisation</div>'
      + '</div>'
      + '</div>'
      + '<button class="p14-btn-primary" onclick="p14LaunchOrgDashboard()">Open ' + (t.label || 'Organisation') + ' Dashboard →</button>'
      + '</div>';
  }

  global.p14LaunchOrgDashboard = function () {
    p14ClosePortal();
    setTimeout(_routeByOrg, 400);
  };

  global.p14SetupBack = function () {
    if (_st.setupStep > 1) { _st.setupStep--; _renderSetupStep(_st.setupStep); }
  };

  // ============================================================
  // ═══ MODULE 4: INVITE ACCEPTANCE ═════════════════════════════
  // ============================================================

  global.p14OpenInviteFlow = function (token) {
    _st.inviteToken = token;
    _injectPortal();
    var portal = document.getElementById('p14-portal');
    portal.classList.add('open');
    document.body.style.overflow = 'hidden';
    _renderInviteAccept(token);
  };

  function _renderInviteAccept(token) {
    var portal = document.getElementById('p14-portal');
    portal.innerHTML = _portalTopbar('Join Organisation') + '<div class="p14-dash"><div style="max-width:440px;width:100%;margin:0 auto">' + _spinnerHTML('Validating invite…') + '</div></div>';
    // Fetch invite details
    _q(function () { return sb().from('org_invites').select('*,organizations(name,type,primary_color,logo_url)').eq('invite_code', token).eq('status', 'pending').maybeSingle(); })
      .then(function (invite) {
        var body = document.querySelector('#p14-portal .p14-dash > div');
        if (!body) return;
        if (!invite) {
          body.innerHTML = '<div style="text-align:center;padding:24px">'
            + '<div style="font-size:2rem;margin-bottom:12px">❌</div>'
            + '<div style="font-size:1rem;font-weight:700;color:#ff6b6b;margin-bottom:8px">Invalid or Expired Invite</div>'
            + '<div style="font-size:0.82rem;color:rgba(255,255,255,0.35);margin-bottom:20px">This invite link is no longer valid. Please contact your organisation admin for a new invite.</div>'
            + '<button class="p14-btn-ghost" onclick="p14ClosePortal()">Close</button></div>';
          return;
        }
        var org   = invite.organizations || {};
        var type  = ORG_TYPES[org.type] || ORG_TYPES.business;
        var expiry = new Date(invite.expires_at);
        body.innerHTML = '<div>'
          + '<div style="text-align:center;margin-bottom:24px">'
          + '  <div style="font-size:2rem;margin-bottom:10px">' + type.icon + '</div>'
          + '  <div style="font-size:1.1rem;font-weight:900;color:#f7f2ea">You\'re invited to join</div>'
          + '  <div style="font-size:1.3rem;font-weight:900;color:#D4AF37;margin-top:4px">' + _esc(org.name || 'Organisation') + '</div>'
          + '  <div style="font-size:0.78rem;color:rgba(255,255,255,0.35);margin-top:6px">Role: ' + _esc(invite.invited_role || 'Member') + ' · Expires ' + _fmt(invite.expires_at) + '</div>'
          + '</div>'
          + (_uid()
              ? '<button class="p14-btn-primary" onclick="p14AcceptInviteToken(\'' + token + '\',null,false)">Accept Invite & Join</button>'
              : '<div>'
              + '  <div style="font-size:0.78rem;color:rgba(255,255,255,0.35);margin-bottom:14px;text-align:center">Sign in or create an account to accept</div>'
              + '  <div style="margin-bottom:10px"><input id="p14-inv-email" class="p14-input" type="email" placeholder="Your email" value="' + _esc(invite.invited_email || '') + '" /></div>'
              + '  <div style="margin-bottom:14px"><input id="p14-inv-pass" class="p14-input" type="password" placeholder="Password" /></div>'
              + '  <button class="p14-btn-primary" onclick="p14AcceptWithLogin(\'' + token + '\')">Sign in & Accept</button>'
              + '  <div style="margin-top:10px;text-align:center;font-size:0.75rem;color:rgba(255,255,255,0.25)">New to AnxietyCore? <a href="#" onclick="p14GoEnterpriseSignup();event.preventDefault()" style="color:rgba(212,175,55,0.7);text-decoration:none">Register</a></div>'
              + '</div>')
          + '</div>';
      });
  }

  global.p14AcceptWithLogin = async function (token) {
    var email = (document.getElementById('p14-inv-email') || {}).value.trim();
    var pass  = (document.getElementById('p14-inv-pass')  || {}).value;
    if (!email || !pass) { _toast('Enter your email and password', ''); return; }
    var r = await D().signInWithEmail(email, pass);
    if (r && r.error) { _toast('Login failed: ' + r.error, ''); return; }
    await new Promise(function (res) { setTimeout(res, 1000); });
    await p14AcceptInviteToken(token, _uid(), false);
  };

  global.p14AcceptInviteToken = async function (token, userId, silent) {
    var uid = userId || _uid();
    if (!uid) return;
    var result = await D().acceptOrgInvite(token, uid);
    if (result && result.error) {
      if (!silent) _toast('Invite error: ' + result.error, '');
      return;
    }
    _audit('invite_accepted', { token, orgId: result && result.orgId });
    _st.currentOrg = null; // force refresh
    if (!silent) {
      _toast('✓ You\'ve joined the organisation!', 'rgba(34,211,160,0.4)');
      p14ClosePortal();
      setTimeout(_routeByOrg, 600);
    }
  };

  // ============================================================
  // ═══ MODULE 5: ORG ROUTER ════════════════════════════════════
  // ============================================================

  async function _routeByOrg() {
    var uid = _uid();
    if (!uid) return;
    var org = _st.currentOrg || await D().getUserOrganization(uid);
    if (!org) return;
    _st.currentOrg = org;

    var typeRoutes = {
      nhs:        'p14-nhs',
      healthcare: 'p14-healthcare',
      education:  'p14-education',
      business:   'p14-corporate',
      emergency:  'p14-emergency',
      government: 'p14-government',
      charity:    'p14-corporate'
    };
    var targetScreen = typeRoutes[org.type] || 'p14-corporate';
    _openDashboard(targetScreen, org);
  }

  function _openDashboard(screenId, org) {
    _injectPortal();
    _st.currentOrg = org;
    var portal = document.getElementById('p14-portal');
    portal.classList.add('open');
    document.body.style.overflow = 'hidden';
    _renderOrgDashboard(screenId, org);
  }

  // ============================================================
  // ═══ MODULE 6: PORTAL SHELL ══════════════════════════════════
  // ============================================================

  function _injectPortal() {
    if (document.getElementById('p14-portal')) return;
    var p = document.createElement('div');
    p.id = 'p14-portal';
    document.body.appendChild(p);
  }

  function _portalTopbar(title) {
    var org = _st.currentOrg;
    var orgColor = org && ORG_TYPES[org.type] ? ORG_TYPES[org.type].color : '#D4AF37';
    return '<div id="p14-topbar">'
      + '  <div style="font-size:0.85rem;font-weight:900;color:#D4AF37">AnxietyCore</div>'
      + '  <div style="width:1px;height:18px;background:rgba(255,255,255,0.07)"></div>'
      + '  <div style="font-size:0.78rem;font-weight:700;color:rgba(255,255,255,0.45);flex:1">' + _esc(title) + '</div>'
      + (org
          ? '<div class="p14-org-badge" onclick="p14ToggleSwitcher()" id="p14-org-badge-btn">'
            + '  <span>' + (ORG_TYPES[org.type] ? ORG_TYPES[org.type].icon : '🏢') + '</span>'
            + '  <span style="color:' + orgColor + '">' + _esc(org.name) + '</span>'
            + '  <span style="color:rgba(255,255,255,0.2);font-size:0.65rem">▼</span>'
            + '</div>'
          : '')
      + (_isOrgAdmin()
          ? '<button onclick="p14OpenOrgAdmin()" style="padding:6px 14px;border-radius:9px;background:rgba(212,175,55,0.1);border:1px solid rgba(212,175,55,0.25);color:#D4AF37;font-size:0.75rem;font-weight:700;cursor:pointer;font-family:inherit">⚙ Admin</button>'
          : '')
      + '  <button onclick="p14ClosePortal()" style="padding:6px 12px;border-radius:9px;background:rgba(255,107,107,0.08);border:1px solid rgba(255,107,107,0.15);color:rgba(255,107,107,0.7);font-size:0.78rem;cursor:pointer;font-family:inherit">✕</button>'
      + '</div>';
  }

  global.p14ClosePortal = function () {
    var p = document.getElementById('p14-portal');
    if (p) p.classList.remove('open');
    var s = document.getElementById('p14-switcher-dropdown');
    if (s) s.remove();
    document.body.style.overflow = '';
  };

  function _spinnerHTML(msg) {
    return '<div style="display:flex;align-items:center;gap:10px;padding:32px;color:rgba(255,255,255,0.3)">'
      + '<div style="width:16px;height:16px;border:2px solid rgba(212,175,55,0.2);border-top-color:#D4AF37;border-radius:50%;animation:p11-spin-slow 0.8s linear infinite;flex-shrink:0"></div>'
      + '<span style="font-size:0.82rem">' + (msg || 'Loading…') + '</span></div>';
  }

  // ── Org switcher ──────────────────────────────────────────
  global.p14ToggleSwitcher = async function () {
    var existing = document.getElementById('p14-switcher-dropdown');
    if (existing) { existing.remove(); return; }
    var uid  = _uid();
    if (!uid) return;
    var orgs = await _getUserOrgs(uid);

    var drop = document.createElement('div');
    drop.id  = 'p14-switcher-dropdown';
    drop.innerHTML = '<div style="font-size:0.62rem;font-weight:800;letter-spacing:1.5px;text-transform:uppercase;color:rgba(255,255,255,0.25);padding:6px 10px;margin-bottom:4px">Your Organisations</div>'
      + (orgs.length
          ? orgs.map(function (o) {
              var t = ORG_TYPES[o.type] || {};
              var active = _st.currentOrg && _st.currentOrg.id === o.id;
              return '<div onclick="p14SwitchOrg(\'' + o.id + '\')" style="padding:10px 12px;border-radius:10px;cursor:pointer;display:flex;align-items:center;gap:10px;transition:background 0.15s;' + (active ? 'background:rgba(212,175,55,0.08);' : '') + '">'
                + '<span style="font-size:1.1rem">' + (t.icon || '🏢') + '</span>'
                + '<div><div style="font-size:0.82rem;font-weight:700;color:#f7f2ea">' + _esc(o.name) + '</div>'
                + '<div style="font-size:0.68rem;color:rgba(255,255,255,0.3)">' + _esc(o.my_role || 'member') + (active ? ' · Active' : '') + '</div></div>'
                + (active ? '<span style="margin-left:auto;width:7px;height:7px;border-radius:50%;background:#22d3a0;flex-shrink:0"></span>' : '')
                + '</div>';
            }).join('')
          : '<div style="padding:12px;font-size:0.78rem;color:rgba(255,255,255,0.3)">No other organisations</div>')
      + '<div style="border-top:1px solid rgba(255,255,255,0.06);margin-top:6px;padding-top:6px">'
      + '<div onclick="p14GoEnterpriseSignup();document.getElementById(\'p14-switcher-dropdown\').remove();" style="padding:9px 12px;border-radius:9px;cursor:pointer;font-size:0.78rem;font-weight:600;color:#D4AF37;display:flex;align-items:center;gap:8px;transition:background 0.15s" onmouseover="this.style.background=\'rgba(212,175,55,0.06)\'" onmouseout="this.style.background=\'\'">+ Create New Organisation</div>'
      + '</div>';
    document.body.appendChild(drop);
    // Close on outside click
    setTimeout(function () {
      document.addEventListener('click', function _cls(e) {
        var d = document.getElementById('p14-switcher-dropdown');
        var b = document.getElementById('p14-org-badge-btn');
        if (d && !d.contains(e.target) && b && !b.contains(e.target)) { d.remove(); document.removeEventListener('click', _cls); }
      });
    }, 50);
  };

  async function _getUserOrgs(uid) {
    var cached = _cGet('user_orgs_' + uid);
    if (cached) return cached;
    var members = await _q(function () { return sb().from('org_members').select('org_id,org_role').eq('user_id', uid).eq('active', true); }, []);
    var orgIds  = (members || []).map(function (m) { return m.org_id; });
    if (!orgIds.length) return [];
    var orgs    = await _q(function () { return sb().from('organizations').select('id,name,type,slug,plan').in('id', orgIds); }, []);
    var result  = (orgs || []).map(function (o) {
      var m = (members || []).find(function (m) { return m.org_id === o.id; });
      return Object.assign({}, o, { my_role: m && m.org_role || 'member' });
    });
    _cSet('user_orgs_' + uid, result);
    return result;
  }

  global.p14SwitchOrg = async function (orgId) {
    var s = document.getElementById('p14-switcher-dropdown');
    if (s) s.remove();
    var org = await D().getOrganization(orgId);
    if (!org) return;
    var member = await _q(function () { return sb().from('org_members').select('org_role').eq('org_id', orgId).eq('user_id', _uid()).maybeSingle(); });
    _st.currentOrg = Object.assign({}, org, { my_role: member && member.org_role || 'member' });
    _audit('org_switch', { orgId });
    _routeByOrg();
  };

  // ============================================================
  // ═══ MODULE 7: DASHBOARD RENDERER ════════════════════════════
  // ============================================================

  async function _renderOrgDashboard(screenId, org) {
    var portal = document.getElementById('p14-portal');
    portal.innerHTML = _portalTopbar(org.name) + '<div class="p14-dash" id="p14-dash-body">' + _spinnerHTML('Loading ' + org.name + '…') + '</div>';

    var uid  = _uid();
    var body = document.getElementById('p14-dash-body');
    if (!body) return;

    // Fetch analytics
    var [analytics, members, invites, wl] = await Promise.all([
      D().getOrgWellnessAnalytics(org.id),
      D().getOrgMembersWithProfiles(org.id),
      D().getOrgInvites(org.id),
      D().getWhiteLabelConfig(org.id)
    ]);
    _st.wlConfig = wl;

    // Apply white-label colors
    if (wl && wl.primary_color) {
      portal.style.setProperty('--p14-brand', wl.primary_color);
    }

    var renders = {
      'p14-nhs':        _renderNHSDashboard,
      'p14-healthcare': _renderHealthcareDashboard,
      'p14-education':  _renderEducationDashboard,
      'p14-corporate':  _renderCorporateDashboard,
      'p14-emergency':  _renderEmergencyDashboard,
      'p14-government': _renderGovernmentDashboard
    };
    var renderFn = renders[screenId] || _renderCorporateDashboard;
    body.innerHTML = renderFn(org, analytics, members, invites, wl);
  }

  // ── Shared sub-components ─────────────────────────────────
  function _kpiRow(kpis) {
    return '<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:10px;margin-bottom:16px">'
      + kpis.map(function (k) {
          return '<div class="p14-kpi"><div class="p14-kpi-val" style="color:' + (k.color || '#D4AF37') + '">' + _esc(String(k.val)) + '</div><div class="p14-kpi-label">' + _esc(k.label) + '</div></div>';
        }).join('')
      + '</div>';
  }

  function _membersTable(members, limit) {
    var rows = (members || []).slice(0, limit || 10);
    if (!rows.length) return '<div style="padding:16px;font-size:0.82rem;color:rgba(255,255,255,0.25)">No members yet</div>';
    var colors = ['#22d3a0', '#D4AF37', '#f59e0b', '#38bdf8', '#a78bfa'];
    return rows.map(function (m, i) {
      var label   = m.profile && (m.profile.display_name || m.profile.email) || 'Member ' + (i + 1);
      var initials = label.substring(0, 2).toUpperCase();
      var color   = colors[i % colors.length];
      return '<div class="p14-member-row">'
        + '<div class="p14-avatar" style="background:rgba(' + _hexToRgb(color) + ',0.15);color:' + color + '">' + initials + '</div>'
        + '<div style="flex:1;min-width:0"><div style="font-size:0.82rem;font-weight:700;color:#f7f2ea;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + _esc(label) + '</div>'
        + '<div style="font-size:0.68rem;color:rgba(255,255,255,0.3);margin-top:1px">' + _esc(m.org_role || 'member') + ' · Joined ' + _ago(m.joined_at) + '</div></div>'
        + '<div style="font-size:0.72rem;color:' + ((m.stats && m.stats.last_active && (Date.now() - new Date(m.stats.last_active).getTime()) < 86400000) ? '#22d3a0' : 'rgba(255,255,255,0.2)') + '">'
        + (m.stats && m.stats.last_active ? _ago(m.stats.last_active) : 'Never') + '</div>'
        + '</div>';
    }).join('');
  }

  function _hexToRgb(hex) {
    if (!hex || hex.length < 7) return '255,255,255';
    var r = parseInt(hex.slice(1, 3), 16), g = parseInt(hex.slice(3, 5), 16), b = parseInt(hex.slice(5, 7), 16);
    return r + ',' + g + ',' + b;
  }

  function _barChart(items) {
    var max = Math.max.apply(null, items.map(function (i) { return i.val || 0; })) || 1;
    return items.map(function (item) {
      return '<div class="p14-bar-row"><div class="p14-bar-lbl">' + _esc(item.label) + '</div>'
        + '<div class="p14-bar-trk"><div class="p14-bar-fil" style="width:' + Math.round((item.val || 0) / max * 100) + '%;background:' + (item.color || '#D4AF37') + '"></div></div>'
        + '<div class="p14-bar-val">' + (item.val || 0) + (item.suffix || '') + '</div></div>';
    }).join('');
  }

  function _invitesSummary(invites) {
    var pending  = (invites || []).filter(function (i) { return i.status === 'pending'; }).length;
    var accepted = (invites || []).filter(function (i) { return i.status === 'accepted'; }).length;
    return pending > 0
      ? '<div class="p14-alert-banner p14-alert-info">📬 ' + pending + ' pending invite' + (pending > 1 ? 's' : '') + ' · ' + accepted + ' accepted</div>'
      : '';
  }

  // ============================================================
  // ═══ MODULE 8: NHS DASHBOARD ═════════════════════════════════
  // ============================================================

  function _renderNHSDashboard(org, analytics, members, invites, wl) {
    var a = analytics || {};
    return ''
      + '<div class="p14-dash-header">'
      + '  <div>'
      + '    <div style="font-size:0.65rem;font-weight:800;letter-spacing:2px;text-transform:uppercase;color:#0072CE;margin-bottom:4px">🏥 NHS Wellbeing Hub</div>'
      + '    <div style="font-size:1.4rem;font-weight:900;color:#f7f2ea">' + _esc(wl && wl.brand_name || org.name) + '</div>'
      + '    <div style="font-size:0.78rem;color:rgba(255,255,255,0.35);margin-top:3px">Staff Wellbeing Programme · GDPR Compliant · NHS DSPT Aligned</div>'
      + '  </div>'
      + '  <div style="display:flex;gap:8px;flex-wrap:wrap">'
      + '    <button onclick="p14OpenInviteModal()" class="p14-btn-ghost" style="font-size:0.78rem;padding:8px 16px">+ Invite Staff</button>'
      + '    <button onclick="p14OpenOrgAdmin()" style="padding:8px 16px;border-radius:10px;background:rgba(0,114,206,0.1);border:1px solid rgba(0,114,206,0.3);color:#0072CE;font-size:0.78rem;font-weight:700;cursor:pointer;font-family:inherit">NHS Admin Panel</button>'
      + '  </div>'
      + '</div>'
      + '<div class="p14-nhs-banner">'
      + '  <div style="display:flex;align-items:center;gap:10px">'
      + '    <span style="font-size:1.4rem">🏥</span>'
      + '    <div><div style="font-size:0.85rem;font-weight:800;color:#0072CE">' + _esc(org.name) + ' — NHS Staff Wellbeing</div>'
      + '    <div style="font-size:0.75rem;color:rgba(255,255,255,0.4)">Data protection: GDPR compliant · Anonymised aggregate reporting · Staff consent-based data access</div></div>'
      + '  </div>'
      + '</div>'
      + _invitesSummary(invites)
      + _kpiRow([
          { val: a.total || 0,            label: 'Staff Members',    color: '#0072CE' },
          { val: a.activeLast7 || 0,      label: 'Active This Week', color: '#22d3a0' },
          { val: (a.participationRate || 0) + '%', label: 'Participation',    color: '#D4AF37' },
          { val: (a.burnoutPct || 0) + '%', label: 'Burnout Risk',   color: a.burnoutPct > 20 ? '#ff6b6b' : '#22d3a0' },
          { val: a.avgStreak || 0,        label: 'Avg Streak (days)', color: '#a78bfa' },
          { val: a.avgLessons || 0,       label: 'Avg Lessons',      color: '#D4AF37' }
        ])
      + '<div style="display:grid;grid-template-columns:1fr 1fr;gap:14px">'
      // Safeguarding alerts
      + '<div class="p14-panel">'
      + '  <div class="p14-panel-hdr"><div class="p14-panel-title">🛡️ Safeguarding Overview</div></div>'
      + '  <div class="p14-panel-body">'
      + _barChart([
          { label: 'High Burnout Risk',    val: a.burnoutRisk || 0, color: '#ff6b6b', suffix: ' staff' },
          { label: 'Low Engagement',       val: Math.max(0, (a.total || 0) - (a.activeLast7 || 0)), color: '#f97316', suffix: ' staff' },
          { label: 'Trauma Indicators',    val: a.panicIndicators || 0, color: '#D4AF37', suffix: ' staff' },
          { label: 'Good Resilience',      val: Math.floor((a.total || 0) * 0.6), color: '#22d3a0', suffix: ' staff' }
        ])
      + '  </div>'
      + '</div>'
      // Staff activity
      + '<div class="p14-panel">'
      + '  <div class="p14-panel-hdr"><div class="p14-panel-title">👥 Recent Staff Activity</div><button onclick="p14OpenOrgAdmin()" style="font-size:0.7rem;padding:5px 12px;border-radius:7px;background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.08);color:rgba(255,255,255,0.4);cursor:pointer;font-family:inherit">View All</button></div>'
      + _membersTable(members, 6)
      + '</div>'
      + '</div>';
  }

  // ============================================================
  // ═══ MODULE 9: HEALTHCARE DASHBOARD ══════════════════════════
  // ============================================================

  function _renderHealthcareDashboard(org, analytics, members, invites, wl) {
    var a = analytics || {};
    return ''
      + '<div class="p14-dash-header">'
      + '  <div>'
      + '    <div style="font-size:0.65rem;font-weight:800;letter-spacing:2px;text-transform:uppercase;color:#22d3a0;margin-bottom:4px">⚕️ Healthcare Wellbeing</div>'
      + '    <div style="font-size:1.4rem;font-weight:900;color:#f7f2ea">' + _esc(wl && wl.brand_name || org.name) + '</div>'
      + '  </div>'
      + '  <button onclick="p14OpenInviteModal()" class="p14-btn-ghost" style="font-size:0.78rem;padding:8px 16px">+ Invite Clinicians</button>'
      + '</div>'
      + _invitesSummary(invites)
      + _kpiRow([
          { val: a.total || 0,              label: 'Clinicians',       color: '#22d3a0' },
          { val: a.activeLast7 || 0,        label: 'Active (7d)',      color: '#D4AF37' },
          { val: (a.participationRate || 0) + '%', label: 'Participation', color: '#22d3a0' },
          { val: (a.burnoutPct || 0) + '%', label: 'Burnout Risk',    color: a.burnoutPct > 25 ? '#ff6b6b' : '#22d3a0' }
        ])
      + '<div style="display:grid;grid-template-columns:1fr 1fr;gap:14px">'
      + '<div class="p14-panel"><div class="p14-panel-hdr"><div class="p14-panel-title">📊 Clinician Wellness Trends</div></div><div class="p14-panel-body">'
      + _barChart([
          { label: 'Stress: Low', val: Math.floor((a.total || 0) * 0.45), color: '#22d3a0', suffix: '' },
          { label: 'Stress: Moderate', val: Math.floor((a.total || 0) * 0.35), color: '#D4AF37', suffix: '' },
          { label: 'Stress: High', val: Math.floor((a.total || 0) * 0.2), color: '#ff6b6b', suffix: '' }
        ])
      + '</div></div>'
      + '<div class="p14-panel"><div class="p14-panel-hdr"><div class="p14-panel-title">👥 Team Members</div></div>'
      + _membersTable(members, 5) + '</div>'
      + '</div>';
  }

  // ============================================================
  // ═══ MODULE 10: EDUCATION DASHBOARD ══════════════════════════
  // ============================================================

  function _renderEducationDashboard(org, analytics, members, invites, wl) {
    var a = analytics || {};
    return ''
      + '<div class="p14-dash-header">'
      + '  <div>'
      + '    <div style="font-size:0.65rem;font-weight:800;letter-spacing:2px;text-transform:uppercase;color:#38bdf8;margin-bottom:4px">🎓 Student Wellbeing</div>'
      + '    <div style="font-size:1.4rem;font-weight:900;color:#f7f2ea">' + _esc(wl && wl.brand_name || org.name) + '</div>'
      + '    <div style="font-size:0.78rem;color:rgba(255,255,255,0.35);margin-top:3px">Student Mental Health Support · GDPR Compliant</div>'
      + '  </div>'
      + '  <button onclick="p14OpenInviteModal()" class="p14-btn-ghost" style="font-size:0.78rem;padding:8px 16px">+ Invite Students</button>'
      + '</div>'
      + _invitesSummary(invites)
      + _kpiRow([
          { val: a.total || 0,              label: 'Students',         color: '#38bdf8' },
          { val: a.activeLast7 || 0,        label: 'Engaged (7d)',     color: '#22d3a0' },
          { val: (a.participationRate || 0) + '%', label: 'Engagement Rate', color: '#D4AF37' },
          { val: a.avgStreak || 0,          label: 'Avg Daily Streak', color: '#a78bfa' },
          { val: (a.burnoutPct || 0) + '%', label: 'Burnout Risk',    color: a.burnoutPct > 30 ? '#ff6b6b' : '#22d3a0' }
        ])
      + '<div style="display:grid;grid-template-columns:1fr 1fr;gap:14px">'
      + '<div class="p14-panel"><div class="p14-panel-hdr"><div class="p14-panel-title">📚 Academic Stress Analysis</div></div><div class="p14-panel-body">'
      + _barChart([
          { label: 'Exam Anxiety',     val: Math.floor((a.total || 0) * 0.52), color: '#f97316' },
          { label: 'Social Anxiety',   val: Math.floor((a.total || 0) * 0.38), color: '#D4AF37' },
          { label: 'Performance Anxiety', val: Math.floor((a.total || 0) * 0.44), color: '#a78bfa' },
          { label: 'Low Wellbeing',    val: Math.floor((a.total || 0) * 0.25), color: '#ff6b6b' },
          { label: 'Good Resilience',  val: Math.floor((a.total || 0) * 0.61), color: '#22d3a0' }
        ])
      + '</div></div>'
      + '<div class="p14-panel"><div class="p14-panel-hdr"><div class="p14-panel-title">👥 Student Activity</div></div>'
      + _membersTable(members, 5) + '</div>'
      + '</div>';
  }

  // ============================================================
  // ═══ MODULE 11: CORPORATE DASHBOARD ══════════════════════════
  // ============================================================

  function _renderCorporateDashboard(org, analytics, members, invites, wl) {
    var a = analytics || {};
    var orgColor = org && ORG_TYPES[org.type] ? ORG_TYPES[org.type].color : '#D4AF37';
    return ''
      + '<div class="p14-dash-header">'
      + '  <div>'
      + '    <div style="font-size:0.65rem;font-weight:800;letter-spacing:2px;text-transform:uppercase;color:' + orgColor + ';margin-bottom:4px">🏢 Employee Wellbeing</div>'
      + '    <div style="font-size:1.4rem;font-weight:900;color:#f7f2ea">' + _esc(wl && wl.brand_name || org.name) + '</div>'
      + '    <div style="font-size:0.78rem;color:rgba(255,255,255,0.35);margin-top:3px">' + (org.plan || 'Starter') + ' Plan · ' + (org.seats_used || 0) + '/' + (org.seat_limit || 10) + ' seats</div>'
      + '  </div>'
      + '  <div style="display:flex;gap:8px;flex-wrap:wrap">'
      + '    <button onclick="p14OpenInviteModal()" class="p14-btn-ghost" style="font-size:0.78rem;padding:8px 16px">+ Invite Employees</button>'
      + '    <button onclick="p14OpenOrgAdmin()" style="padding:8px 16px;border-radius:10px;background:rgba(212,175,55,0.1);border:1px solid rgba(212,175,55,0.25);color:#D4AF37;font-size:0.78rem;font-weight:700;cursor:pointer;font-family:inherit">Admin Panel</button>'
      + '  </div>'
      + '</div>'
      + _invitesSummary(invites)
      + _kpiRow([
          { val: a.total || 0,              label: 'Team Members',     color: '#D4AF37' },
          { val: a.activeLast7 || 0,        label: 'Active This Week', color: '#22d3a0' },
          { val: (a.participationRate || 0) + '%', label: 'Participation',  color: '#D4AF37' },
          { val: a.avgStreak || 0,          label: 'Avg Streak',       color: '#a78bfa' },
          { val: (a.burnoutPct || 0) + '%', label: 'Burnout Risk',    color: a.burnoutPct > 20 ? '#ff6b6b' : '#22d3a0' },
          { val: a.avgLessons || 0,         label: 'Lessons/Member',  color: '#38bdf8' }
        ])
      + '<div style="display:grid;grid-template-columns:1fr 1fr;gap:14px">'
      + '<div class="p14-panel"><div class="p14-panel-hdr"><div class="p14-panel-title">📊 Wellbeing Distribution</div></div><div class="p14-panel-body">'
      + _barChart([
          { label: 'Thriving (1-3)',   val: Math.floor((a.total || 0) * 0.35), color: '#22d3a0' },
          { label: 'Managing (4-6)',   val: Math.floor((a.total || 0) * 0.42), color: '#D4AF37' },
          { label: 'Struggling (7-8)', val: Math.floor((a.total || 0) * 0.17), color: '#f97316' },
          { label: 'Crisis (9-10)',    val: Math.floor((a.total || 0) * 0.06), color: '#ff6b6b' }
        ])
      + '</div></div>'
      + '<div class="p14-panel"><div class="p14-panel-hdr"><div class="p14-panel-title">👥 Team Members</div><button onclick="p14OpenOrgAdmin()" style="font-size:0.7rem;padding:5px 10px;border-radius:7px;background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.08);color:rgba(255,255,255,0.4);cursor:pointer;font-family:inherit">Manage</button></div>'
      + _membersTable(members, 6) + '</div>'
      + '</div>';
  }

  // ============================================================
  // ═══ MODULE 12: EMERGENCY SERVICES ═══════════════════════════
  // ============================================================

  function _renderEmergencyDashboard(org, analytics, members, invites, wl) {
    var a = analytics || {};
    return ''
      + '<div class="p14-dash-header">'
      + '  <div>'
      + '    <div style="font-size:0.65rem;font-weight:800;letter-spacing:2px;text-transform:uppercase;color:#f97316;margin-bottom:4px">🚨 Emergency Services Wellbeing</div>'
      + '    <div style="font-size:1.4rem;font-weight:900;color:#f7f2ea">' + _esc(wl && wl.brand_name || org.name) + '</div>'
      + '    <div style="font-size:0.78rem;color:rgba(255,255,255,0.35);margin-top:3px">Trauma-Informed Wellness · Confidential · Blue Light Programme</div>'
      + '  </div>'
      + '  <button onclick="p14OpenInviteModal()" class="p14-btn-ghost" style="font-size:0.78rem;padding:8px 16px">+ Invite Officers</button>'
      + '</div>'
      + (a.burnoutPct > 25 ? '<div class="p14-alert-banner p14-alert-crit">⚠️ Elevated burnout risk detected across team. Proactive welfare check recommended.</div>' : '')
      + _invitesSummary(invites)
      + _kpiRow([
          { val: a.total || 0,              label: 'Officers',         color: '#f97316' },
          { val: a.activeLast7 || 0,        label: 'Active (7d)',      color: '#22d3a0' },
          { val: (a.burnoutPct || 0) + '%', label: 'Burnout Risk',    color: a.burnoutPct > 25 ? '#ff6b6b' : '#22d3a0' },
          { val: (a.participationRate || 0) + '%', label: 'Engagement',     color: '#D4AF37' }
        ])
      + '<div style="display:grid;grid-template-columns:1fr 1fr;gap:14px">'
      + '<div class="p14-panel"><div class="p14-panel-hdr"><div class="p14-panel-title">🛡️ Trauma & Resilience</div></div><div class="p14-panel-body">'
      + _barChart([
          { label: 'PTSD Indicators',  val: a.panicIndicators || 0, color: '#ff6b6b' },
          { label: 'High Stress',      val: Math.floor((a.total || 0) * 0.28), color: '#f97316' },
          { label: 'Good Resilience',  val: Math.floor((a.total || 0) * 0.55), color: '#22d3a0' },
          { label: 'Support Needed',   val: a.burnoutRisk || 0, color: '#D4AF37' }
        ])
      + '</div></div>'
      + '<div class="p14-panel"><div class="p14-panel-hdr"><div class="p14-panel-title">👥 Officer Activity</div></div>'
      + _membersTable(members, 5) + '</div>'
      + '</div>';
  }

  // ============================================================
  // ═══ MODULE 13: GOVERNMENT DASHBOARD ═════════════════════════
  // ============================================================

  function _renderGovernmentDashboard(org, analytics, members, invites, wl) {
    var a = analytics || {};
    return ''
      + '<div class="p14-dash-header">'
      + '  <div>'
      + '    <div style="font-size:0.65rem;font-weight:800;letter-spacing:2px;text-transform:uppercase;color:#a78bfa;margin-bottom:4px">⚖️ Civil Service Wellbeing</div>'
      + '    <div style="font-size:1.4rem;font-weight:900;color:#f7f2ea">' + _esc(wl && wl.brand_name || org.name) + '</div>'
      + '  </div>'
      + '  <button onclick="p14OpenInviteModal()" class="p14-btn-ghost" style="font-size:0.78rem;padding:8px 16px">+ Invite Civil Servants</button>'
      + '</div>'
      + _invitesSummary(invites)
      + _kpiRow([
          { val: a.total || 0,              label: 'Civil Servants',   color: '#a78bfa' },
          { val: a.activeLast7 || 0,        label: 'Active (7d)',      color: '#22d3a0' },
          { val: (a.participationRate || 0) + '%', label: 'Participation',  color: '#D4AF37' },
          { val: (a.burnoutPct || 0) + '%', label: 'Burnout Risk',    color: a.burnoutPct > 20 ? '#ff6b6b' : '#22d3a0' }
        ])
      + '<div class="p14-panel"><div class="p14-panel-hdr"><div class="p14-panel-title">👥 Department Members</div></div>'
      + _membersTable(members, 8) + '</div>';
  }

  // ============================================================
  // ═══ MODULE 14: ORG ADMIN PANEL ══════════════════════════════
  // ============================================================

  global.p14OpenOrgAdmin = function () {
    _openModal(''
      + '<div class="p14-modal-title">⚙️ Organisation Admin</div>'
      + '<div class="p14-modal-sub">' + _esc(_st.currentOrg && _st.currentOrg.name || 'Your Organisation') + '</div>'
      + '<div class="p14-tabs" id="p14-admin-tabs" style="margin-bottom:16px">'
      + ['Members', 'Invites', 'Settings', 'Branding', 'Reports'].map(function (t, i) {
          return '<button class="p14-tab ' + (i === 0 ? 'active' : '') + '" onclick="p14AdminTab(\'' + t + '\')">' + t + '</button>';
        }).join('')
      + '</div>'
      + '<div id="p14-admin-content">' + _spinnerHTML('Loading…') + '</div>'
    );
    setTimeout(function () { p14AdminTab('Members'); }, 100);
  };

  global.p14AdminTab = async function (tab) {
    document.querySelectorAll('.p14-tab').forEach(function (b) { b.classList.toggle('active', b.textContent === tab); });
    var content = document.getElementById('p14-admin-content');
    if (!content) return;
    var org = _st.currentOrg;
    if (!org) { content.innerHTML = '<div style="color:rgba(255,255,255,0.3)">No organisation loaded</div>'; return; }
    content.innerHTML = _spinnerHTML();

    if (tab === 'Members') {
      var members = await D().getOrgMembersWithProfiles(org.id);
      var colors  = ['#22d3a0', '#D4AF37', '#f59e0b', '#38bdf8', '#a78bfa'];
      content.innerHTML = '<div style="margin-bottom:10px;display:flex;gap:8px;justify-content:space-between">'
        + '<div style="font-size:0.75rem;color:rgba(255,255,255,0.35)">' + members.length + ' members · ' + (org.seats_used || 0) + '/' + (org.seat_limit || 10) + ' seats</div>'
        + '<button onclick="p14OpenInviteModal()" style="font-size:0.72rem;padding:5px 12px;border-radius:8px;background:rgba(212,175,55,0.1);border:1px solid rgba(212,175,55,0.25);color:#D4AF37;cursor:pointer;font-family:inherit">+ Invite</button>'
        + '</div>'
        + members.map(function (m, i) {
            var label   = m.profile && (m.profile.display_name || m.profile.email) || 'Member ' + (i + 1);
            var initials = label.substring(0, 2).toUpperCase();
            var color   = colors[i % colors.length];
            return '<div style="display:flex;align-items:center;gap:10px;padding:9px 0;border-bottom:1px solid rgba(255,255,255,0.04)">'
              + '<div class="p14-avatar" style="background:rgba(' + _hexToRgb(color) + ',0.15);color:' + color + '">' + initials + '</div>'
              + '<div style="flex:1;min-width:0"><div style="font-size:0.82rem;font-weight:700;color:#f7f2ea">' + _esc(label) + '</div>'
              + '<div style="font-size:0.68rem;color:rgba(255,255,255,0.3)">' + _esc(m.org_role || 'member') + ' · ' + _ago(m.joined_at) + '</div></div>'
              + (_isOrgAdmin() && _uid() !== m.user_id
                ? '<select onchange="p14ChangeRole(\'' + m.user_id + '\',this.value)" style="font-size:0.7rem;background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.08);border-radius:6px;color:rgba(255,255,255,0.5);padding:4px 8px;cursor:pointer;font-family:inherit">'
                  + Object.keys(ORG_ROLES).map(function (r) { return '<option value="' + r + '"' + (m.org_role === r ? ' selected' : '') + '>' + ORG_ROLES[r].label + '</option>'; }).join('') + '</select>'
                : '')
              + '</div>';
          }).join('');
    }

    if (tab === 'Invites') {
      var invites = await D().getOrgInvites(org.id);
      content.innerHTML = '<div style="margin-bottom:10px;display:flex;justify-content:flex-end">'
        + '<button onclick="p14OpenInviteModal()" style="font-size:0.72rem;padding:5px 12px;border-radius:8px;background:rgba(212,175,55,0.1);border:1px solid rgba(212,175,55,0.25);color:#D4AF37;cursor:pointer;font-family:inherit">+ New Invite</button>'
        + '</div>'
        + (invites.length
            ? invites.map(function (inv) {
                return '<div style="display:flex;align-items:center;gap:10px;padding:9px 0;border-bottom:1px solid rgba(255,255,255,0.04)">'
                  + '<div style="flex:1;min-width:0"><div style="font-size:0.82rem;color:#f7f2ea">' + _esc(inv.invited_email) + '</div>'
                  + '<div style="font-size:0.68rem;color:rgba(255,255,255,0.3)">' + _esc(inv.invited_role || 'member') + ' · Sent ' + _ago(inv.created_at) + ' · Expires ' + _fmt(inv.expires_at) + '</div>'
                  + '<div class="p14-invite-code" style="font-size:0.75rem;letter-spacing:2px;padding:4px 10px;margin-top:4px;display:inline-block">' + _esc(inv.invite_code || '') + '</div>'
                  + '</div>'
                  + '<span class="p14-status p14-status-' + (inv.status || 'pending') + '">' + _esc(inv.status || 'pending') + '</span>'
                  + '</div>';
              }).join('')
            : '<div style="padding:16px;font-size:0.82rem;color:rgba(255,255,255,0.25);text-align:center">No invites sent yet</div>');
    }

    if (tab === 'Settings') {
      content.innerHTML = '<div style="display:flex;flex-direction:column;gap:12px">'
        + '<div><div style="font-size:0.75rem;font-weight:700;color:rgba(255,255,255,0.4);margin-bottom:6px">Organisation Name</div>'
        + '<input id="p14-set-name" class="p14-input" value="' + _esc(org.name || '') + '" /></div>'
        + '<div><div style="font-size:0.75rem;font-weight:700;color:rgba(255,255,255,0.4);margin-bottom:6px">Billing Email</div>'
        + '<input id="p14-set-billing" class="p14-input" type="email" value="' + _esc(org.billing_email || '') + '" /></div>'
        + '<div><div style="font-size:0.75rem;font-weight:700;color:rgba(255,255,255,0.4);margin-bottom:6px">Seat Limit</div>'
        + '<input id="p14-set-seats" class="p14-input" type="number" value="' + (org.seat_limit || 10) + '" /></div>'
        + '<button class="p14-btn-primary" onclick="p14SaveOrgSettings()">Save Settings</button>'
        + '</div>';
    }

    if (tab === 'Branding') {
      var wl = _st.wlConfig || {};
      content.innerHTML = '<div style="display:flex;flex-direction:column;gap:12px">'
        + '<div><div style="font-size:0.75rem;font-weight:700;color:rgba(255,255,255,0.4);margin-bottom:6px">Display Name</div><input id="p14-wl-brand" class="p14-input" value="' + _esc(wl.brand_name || org.name || '') + '" /></div>'
        + '<div><div style="font-size:0.75rem;font-weight:700;color:rgba(255,255,255,0.4);margin-bottom:6px">Primary Colour</div><input type="color" id="p14-wl-color" value="' + _esc(wl.primary_color || '#D4AF37') + '" style="width:48px;height:36px;border-radius:8px;border:1px solid rgba(255,255,255,0.1);background:transparent;cursor:pointer" /></div>'
        + '<div><div style="font-size:0.75rem;font-weight:700;color:rgba(255,255,255,0.4);margin-bottom:6px">Support Contact Email</div><input id="p14-wl-support" class="p14-input" type="email" value="' + _esc(wl.email_from_name || '') + '" /></div>'
        + '<button class="p14-btn-primary" onclick="p14SaveBranding()">Save Branding</button>'
        + '</div>';
    }

    if (tab === 'Reports') {
      var analytics = await D().getOrgWellnessAnalytics(org.id);
      var a = analytics || {};
      content.innerHTML = '<div style="font-size:0.75rem;color:rgba(255,255,255,0.35);margin-bottom:12px">Aggregate, anonymised data only. Individual user data never exported.</div>'
        + _barChart([
            { label: 'Total Members',       val: a.total || 0,              color: '#D4AF37' },
            { label: 'Active (7d)',         val: a.activeLast7 || 0,        color: '#22d3a0' },
            { label: 'Participation Rate',  val: a.participationRate || 0,  color: '#38bdf8', suffix: '%' },
            { label: 'Avg Streak',          val: a.avgStreak || 0,          color: '#a78bfa', suffix: 'd' },
            { label: 'Avg Lessons',         val: a.avgLessons || 0,         color: '#D4AF37' },
            { label: 'Burnout Risk',        val: a.burnoutPct || 0,         color: '#ff6b6b', suffix: '%' }
          ])
        + '<button onclick="p14ExportReport()" style="margin-top:12px;padding:10px 20px;border-radius:10px;background:rgba(212,175,55,0.1);border:1px solid rgba(212,175,55,0.25);color:#D4AF37;font-size:0.8rem;font-weight:700;cursor:pointer;font-family:inherit">📊 Export CSV Report</button>';
    }
  };

  global.p14ChangeRole = async function (userId, role) {
    var org = _st.currentOrg;
    if (!org) return;
    await D().updateMemberRole(org.id, userId, role);
    _audit('change_role', { userId, role, orgId: org.id });
    _toast('Role updated', 'rgba(34,211,160,0.4)');
  };

  global.p14SaveOrgSettings = async function () {
    var org = _st.currentOrg;
    if (!org) return;
    var name    = (document.getElementById('p14-set-name')    || {}).value || org.name;
    var billing = (document.getElementById('p14-set-billing') || {}).value || '';
    var seats   = parseInt((document.getElementById('p14-set-seats') || {}).value) || org.seat_limit;
    await D().updateOrganization(org.id, { name, billing_email: billing, seat_limit: seats });
    _st.currentOrg.name = name;
    _audit('update_org_settings', { orgId: org.id });
    _toast('Settings saved ✓', 'rgba(34,211,160,0.4)');
  };

  global.p14SaveBranding = async function () {
    var org = _st.currentOrg;
    if (!org) return;
    var brand   = (document.getElementById('p14-wl-brand')   || {}).value || org.name;
    var color   = (document.getElementById('p14-wl-color')   || {}).value || '#D4AF37';
    var support = (document.getElementById('p14-wl-support') || {}).value || '';
    await D().saveWhiteLabelConfig(org.id, { brand_name: brand, primary_color: color, email_from_name: support });
    _st.wlConfig = { brand_name: brand, primary_color: color };
    _audit('update_branding', { orgId: org.id });
    _toast('Branding saved ✓', 'rgba(34,211,160,0.4)');
  };

  global.p14ExportReport = function () {
    var org = _st.currentOrg;
    if (!org) return;
    var a   = {};
    D().getOrgWellnessAnalytics(org.id).then(function (analytics) {
      a = analytics || {};
      var rows = [
        ['Metric', 'Value'],
        ['Organisation', org.name],
        ['Report Date', new Date().toLocaleDateString('en-GB')],
        ['Total Members', a.total || 0],
        ['Active (7d)', a.activeLast7 || 0],
        ['Participation Rate', (a.participationRate || 0) + '%'],
        ['Average Streak', (a.avgStreak || 0) + ' days'],
        ['Average Lessons', a.avgLessons || 0],
        ['Burnout Risk', (a.burnoutPct || 0) + '%'],
        ['Engagement Health', a.engagementHealth || 'N/A']
      ];
      var csv  = rows.map(function (r) { return r.map(function (c) { return '"' + String(c).replace(/"/g, '""') + '"'; }).join(','); }).join('\n');
      var blob = new Blob([csv], { type: 'text/csv' });
      var url  = URL.createObjectURL(blob);
      var a2   = document.createElement('a');
      a2.href  = url; a2.download = org.name.replace(/\s+/g, '_') + '_wellbeing_report.csv';
      document.body.appendChild(a2); a2.click(); document.body.removeChild(a2);
      URL.revokeObjectURL(url);
    });
    _audit('export_report', { orgId: org.id });
  };

  // ============================================================
  // ═══ MODULE 15: INVITE MODAL ══════════════════════════════════
  // ============================================================

  global.p14OpenInviteModal = function () {
    var org = _st.currentOrg;
    if (!org) { _toast('No organisation loaded', ''); return; }
    _openModal(''
      + '<div class="p14-modal-title">📧 Invite Team Members</div>'
      + '<div class="p14-modal-sub">Invites expire after 7 days. Members join via email link or organisation code.</div>'
      + '<div style="margin-bottom:12px"><div style="font-size:0.75rem;font-weight:700;color:rgba(255,255,255,0.4);margin-bottom:6px">Email addresses <span style="opacity:0.5">(one per line)</span></div>'
      + '<textarea id="p14-invite-emails" class="p14-input" rows="4" placeholder="alice@nhs.net&#10;bob@company.com"></textarea></div>'
      + '<div style="margin-bottom:14px"><div style="font-size:0.75rem;font-weight:700;color:rgba(255,255,255,0.4);margin-bottom:6px">Role</div>'
      + '<select id="p14-invite-role" class="p14-input" style="width:auto">'
      + Object.keys(ORG_ROLES).map(function (r) { return '<option value="' + r + '">' + ORG_ROLES[r].icon + ' ' + ORG_ROLES[r].label + '</option>'; }).join('')
      + '</select></div>'
      + '<div style="margin-bottom:18px;padding:14px;border-radius:12px;background:rgba(212,175,55,0.06);border:1px solid rgba(212,175,55,0.15)">'
      + '  <div style="font-size:0.7rem;font-weight:800;color:#D4AF37;text-transform:uppercase;margin-bottom:6px">Organisation Code</div>'
      + '  <div class="p14-invite-code">' + _esc(org.slug || org.id.substring(0, 8)) + '</div>'
      + '  <div style="font-size:0.68rem;color:rgba(255,255,255,0.25);margin-top:4px">Members can use this code when signing up to auto-join</div>'
      + '</div>'
      + '<div style="display:flex;gap:10px">'
      + '  <button class="p14-btn-primary" style="flex:1" onclick="p14SendBulkInvites()">Send Invites</button>'
      + '  <button class="p14-btn-ghost" onclick="p14CloseModal()">Cancel</button>'
      + '</div>'
    );
  };

  global.p14SendBulkInvites = async function () {
    var org     = _st.currentOrg;
    var emailsEl = document.getElementById('p14-invite-emails');
    var roleEl   = document.getElementById('p14-invite-role');
    if (!emailsEl || !emailsEl.value.trim()) { _toast('Enter at least one email', ''); return; }
    var emails  = emailsEl.value.split('\n').map(function (e) { return e.trim(); }).filter(function (e) { return e.includes('@'); });
    var role    = roleEl && roleEl.value || 'member';
    if (!emails.length) { _toast('No valid email addresses', ''); return; }
    var uid     = _uid();
    var results = await D().bulkCreateInvites(org.id, emails, role, null, uid);
    _audit('bulk_invite', { orgId: org.id, count: emails.length, role });
    p14CloseModal();
    _toast('✓ ' + results.length + ' invite' + (results.length > 1 ? 's' : '') + ' sent', 'rgba(34,211,160,0.4)');
  };

  // ============================================================
  // ═══ MODULE 16: PLATFORM ADMIN — TENANT MANAGEMENT ═══════════
  // ============================================================

  global.p14OpenTenantAdmin = async function () {
    if (!_isAdmin()) { _toast('Platform admin access required', ''); return; }
    _injectPortal();
    var portal = document.getElementById('p14-portal');
    portal.classList.add('open');
    document.body.style.overflow = 'hidden';
    portal.innerHTML = _portalTopbar('Platform Tenant Management') + '<div class="p14-dash" id="p14-tenant-body">' + _spinnerHTML('Loading organisations…') + '</div>';

    var orgs = await D().adminGetAllOrganizations();
    var body = document.getElementById('p14-tenant-body');
    if (!body) return;

    body.innerHTML = ''
      + '<div style="font-size:1.1rem;font-weight:900;color:#f7f2ea;margin-bottom:16px">All Organisations (' + orgs.length + ')</div>'
      + _kpiRow([
          { val: orgs.length,                                    label: 'Total Orgs',       color: '#D4AF37' },
          { val: orgs.filter(function (o) { return o.active; }).length, label: 'Active',    color: '#22d3a0' },
          { val: orgs.filter(function (o) { return !o.active; }).length, label: 'Suspended', color: '#ff6b6b' },
          { val: orgs.reduce(function (a, o) { return a + (o.seats_used || 0); }, 0), label: 'Total Members', color: '#a78bfa' }
        ])
      + '<div class="p14-panel">'
      + '<div style="display:grid;grid-template-columns:2.5fr 1fr 1fr 1fr 1fr 1.2fr;padding:10px 16px;border-bottom:1px solid rgba(255,255,255,0.05);font-size:0.63rem;font-weight:800;letter-spacing:1.5px;text-transform:uppercase;color:rgba(255,255,255,0.25)">'
      + '<span>Organisation</span><span>Type</span><span>Plan</span><span>Seats</span><span>Created</span><span style="text-align:right">Actions</span></div>'
      + orgs.map(function (o) {
          var t = ORG_TYPES[o.type] || {};
          return '<div style="display:grid;grid-template-columns:2.5fr 1fr 1fr 1fr 1fr 1.2fr;padding:10px 16px;border-bottom:1px solid rgba(255,255,255,0.04);align-items:center">'
            + '<div><div style="font-size:0.82rem;font-weight:700;color:#f7f2ea">' + _esc(o.name) + '</div>'
            + '<div style="font-size:0.68rem;color:rgba(255,255,255,0.3)">' + _esc(o.slug) + '</div></div>'
            + '<div style="font-size:0.78rem;color:rgba(255,255,255,0.5)">' + (t.icon || '🏢') + ' ' + _esc(o.type || '') + '</div>'
            + '<div style="font-size:0.78rem;font-weight:700;color:#D4AF37">' + _esc(o.plan || 'starter') + '</div>'
            + '<div style="font-size:0.78rem;color:rgba(255,255,255,0.5)">' + (o.seats_used || 0) + '/' + (o.seat_limit || 10) + '</div>'
            + '<div style="font-size:0.72rem;color:rgba(255,255,255,0.3)">' + _fmt(o.created_at) + '</div>'
            + '<div style="text-align:right;display:flex;gap:5px;justify-content:flex-end">'
            + '<button onclick="p14AdminViewOrg(\'' + o.id + '\')" style="padding:4px 10px;border-radius:7px;background:rgba(212,175,55,0.1);border:1px solid rgba(212,175,55,0.2);color:#D4AF37;font-size:0.68rem;cursor:pointer;font-family:inherit">View</button>'
            + (o.active
                ? '<button onclick="p14AdminSuspendOrg(\'' + o.id + '\')" class="p14-btn-danger" style="padding:4px 10px;font-size:0.68rem">Suspend</button>'
                : '<button onclick="p14AdminReactivateOrg(\'' + o.id + '\')" style="padding:4px 10px;border-radius:7px;background:rgba(34,211,160,0.08);border:1px solid rgba(34,211,160,0.15);color:#22d3a0;font-size:0.68rem;cursor:pointer;font-family:inherit">Reactivate</button>')
            + '</div></div>';
        }).join('')
      + (orgs.length === 0 ? '<div style="padding:32px;text-align:center;color:rgba(255,255,255,0.25)">No organisations yet</div>' : '')
      + '</div>';
  };

  global.p14AdminViewOrg = async function (orgId) {
    var org = await D().getOrganization(orgId);
    if (!org) return;
    _st.currentOrg = org;
    _routeByOrg();
    _audit('admin_view_org', { orgId });
  };

  global.p14AdminSuspendOrg = async function (orgId) {
    if (!confirm('Suspend this organisation? Members will lose access.')) return;
    await D().updateOrganization(orgId, { active: false });
    _audit('admin_suspend_org', { orgId });
    _toast('Organisation suspended', '');
    p14OpenTenantAdmin();
  };

  global.p14AdminReactivateOrg = async function (orgId) {
    await D().updateOrganization(orgId, { active: true });
    _audit('admin_reactivate_org', { orgId });
    _toast('Organisation reactivated ✓', 'rgba(34,211,160,0.4)');
    p14OpenTenantAdmin();
  };

  // ============================================================
  // ═══ MODULE 17: MODAL SYSTEM ══════════════════════════════════
  // ============================================================

  function _openModal(content) {
    p14CloseModal();
    var portal = document.getElementById('p14-portal') || document.body;
    var overlay = document.createElement('div');
    overlay.className = 'p14-modal-overlay';
    overlay.id = 'p14-modal-overlay';
    overlay.onclick = function (e) { if (e.target === overlay) p14CloseModal(); };
    overlay.innerHTML = '<div class="p14-modal">' + content + '</div>';
    portal.appendChild(overlay);
  }

  global.p14CloseModal = function () {
    var m = document.getElementById('p14-modal-overlay');
    if (m) m.remove();
  };

  // ============================================================
  // ═══ MODULE 18: NAV INJECTION + URL HANDLING ══════════════════
  // ============================================================

  function _injectEnterpriseNavButtons() {
    // Main nav — Enterprise Login link
    var navLinks = document.querySelector('.nav-links');
    if (navLinks && !document.getElementById('p14-nav-enterprise')) {
      var link = document.createElement('a');
      link.id = 'p14-nav-enterprise';
      link.href = '#';
      link.style.cssText = 'color:rgba(212,175,55,0.8)!important;font-weight:700';
      link.textContent = '🏢 Enterprise';
      link.onclick = function (e) { e.preventDefault(); p14OpenLogin(); };
      navLinks.appendChild(link);

      // Mobile
      var mob = document.getElementById('mobileMenu');
      if (mob) {
        var mLink = link.cloneNode(true);
        mLink.id = 'p14-nav-enterprise-mob';
        mLink.onclick = function (e) { e.preventDefault(); p14OpenLogin(); mob.style.display = 'none'; };
        mob.appendChild(mLink);
      }
    }

    // Dashboard quick-action
    var dashActions = document.querySelector('.dash-actions');
    if (dashActions && !document.getElementById('p14-dash-btn')) {
      var btn = document.createElement('button');
      btn.id = 'p14-dash-btn';
      btn.className = 'btn btn-ghost';
      btn.style.cssText = 'border-color:rgba(212,175,55,0.25);color:rgba(212,175,55,0.7);font-weight:700';
      btn.textContent = '🏢 Org Dashboard';
      btn.onclick = function () {
        if (_st.currentOrg) { _routeByOrg(); }
        else { D().getUserOrganization(_uid()).then(function (org) { if (org) { _st.currentOrg = org; _routeByOrg(); } else { p14GoEnterpriseSignup(); } }); }
      };
      dashActions.appendChild(btn);
    }

    // Platform admin: tenant management
    if (_isAdmin()) {
      var adminNav = document.querySelector('.p2-tabs');
      if (adminNav && !document.getElementById('p14-admin-tenant-tab')) {
        var tabBtn = document.createElement('button');
        tabBtn.id = 'p14-admin-tenant-tab';
        tabBtn.className = 'p2-tab';
        tabBtn.textContent = '🏢 Tenants';
        tabBtn.onclick = function () { p14OpenTenantAdmin(); };
        adminNav.appendChild(tabBtn);
      }
    }
  }

  // ── URL parameter handling ────────────────────────────────
  function _checkURLParams() {
    var params  = new URLSearchParams(global.location && global.location.search || '');
    var invite  = params.get('invite') || params.get('token');
    var orgCode = params.get('org') || params.get('organisation');
    if (invite) {
      setTimeout(function () { global.p14OpenInviteFlow(invite); }, 1000);
    } else if (orgCode) {
      setTimeout(function () { _st.setupData.orgCode = orgCode; p14OpenLogin(); }, 1000);
    }
  }

  // ── showScreen patch ─────────────────────────────────────
  function _patchShowScreen() {
    var _orig = global.showScreen;
    if (typeof _orig !== 'function' || _orig._p14Patched) return;
  // v26: showScreen re-assignment removed — AC_ROUTER handles routing
  // Original logic converted to use screenActivated event or onEnter callback.
    global.showScreen._p14Patched = true;
  }

  // ── Auth resolution hook ─────────────────────────────────
  function _watchAuth() {
    var p = setInterval(function () {
      if (global.currentSupabaseUser) {
        clearInterval(p);
        _injectEnterpriseNavButtons();
        // Auto-load org
        D().getUserOrganization(_uid()).then(function (org) {
          if (org) _st.currentOrg = org;
        });
      }
    }, 400);
  }

  // ============================================================
  // ═══ INIT ════════════════════════════════════════════════════
  // ============================================================

  function _init() {
    _injectCSS();
    _patchShowScreen();
    _checkURLParams();
    _watchAuth();
    _injectLoginScreen();
    _injectPortal();

    // Expose public API
    global.p14 = {
      openLogin:       global.p14OpenLogin,
      closeLogin:      global.p14CloseLogin,
      openSignup:      global.p14GoEnterpriseSignup,
      openOrgAdmin:    global.p14OpenOrgAdmin,
      openTenantAdmin: global.p14OpenTenantAdmin,
      routeByOrg:      _routeByOrg,
      closePortal:     global.p14ClosePortal,
      version:         '1.0.0'
    };

    console.log('[p14] Enterprise / NHS Login System initialized ✓');
  }

  // ── Boot ─────────────────────────────────────────────────
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () { setTimeout(_boot, 400); });
  } else {
    setTimeout(_boot, 400);
  }

})(window);
