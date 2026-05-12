/**
 * AnxietyCore — app.js  v26
 * ═══════════════════════════════════════════════════════════════════
 * MASTER ROUTER + FEATURE TOGGLE SYSTEM
 *
 * Replaces all scattered showScreen patches with ONE authoritative router.
 * Every phase, module and auth file calls THIS — not their own wrapper.
 *
 * LOAD ORDER (must load last, after all phase files):
 *   config.js → storage.js → data.js → auth.js → auth_guard.js →
 *   phase2..15 → portal.js → settings-engine.js → app.js
 *
 * ═══════════════════════════════════════════════════════════════════
 */

;(function (W) {
  'use strict';

  /* ─── ROUTE MAP ──────────────────────────────────────────────────
   * Maps every valid screen ID to its config.
   * auth: minimum role required (null = public)
   * onEnter: callback fired after screen activates
   * ──────────────────────────────────────────────────────────────── */
  var ROUTES = {
    // ── Public ───────────────────────────────────────────────────
    'home':             { auth: null },
    'about':            { auth: null },
    'testimonials':     { auth: null },
    'pricing':          { auth: null, onEnter: _onEnterPricing },
    'payment-success':  { auth: null },

    // ── Auth portals ─────────────────────────────────────────────
    'portal_signin':    { auth: null },
    'portal_register':  { auth: null },
    'portal_admin':     { auth: null },
    'portal_enterprise':{ auth: null },
    'admin_bootstrap':  { auth: null },

    // ── Onboarding ───────────────────────────────────────────────
    'onboarding':       { auth: null, onEnter: _onEnterOnboarding },

    // ── User screens ─────────────────────────────────────────────
    'dashboard':        { auth: 'user',  onEnter: _onEnterDashboard },
    'lessons':          { auth: 'user',  onEnter: _onEnterLessons },
    'coach':            { auth: 'user',  onEnter: _onEnterCoach },
    'checkin':          { auth: 'user' },
    'settings':         { auth: 'user' },
    'addonLessons':     { auth: 'user' },

    // ── Role dashboards (dynamically injected by phase files) ─────
    'therapy':          { auth: 'therapist',    dynamic: true },
    'organisation':     { auth: 'organisation', dynamic: true },
    'orgdash':          { auth: 'organisation', dynamic: true },
    'enterprise':       { auth: 'organisation', dynamic: true },
    'enterprise_create':{ auth: null },
    'community':        { auth: 'user',         dynamic: true },
    'journeys':         { auth: 'user',         dynamic: true },

    // ── Admin ─────────────────────────────────────────────────────
    'admin':            { auth: 'admin',       onEnter: _onEnterAdmin },
    'super_admin':      { auth: 'super_admin', dynamic: true },
  };

  /* ─── FEATURE TOGGLES ────────────────────────────────────────────
   * Check AC_CONFIG.features or AC_Settings.
   * Set window.AC_FEATURES to override at runtime.
   * ──────────────────────────────────────────────────────────────── */
  var FEATURE_DEFAULTS = {
    therapy:       true,
    organisation:  true,
    community:     true,
    journeys:      true,
    referrals:     true,
    enterprise:    true,
    ai_coach:      true,
    analytics:     true,
    payments:      true,
  };

  function _featureEnabled(name) {
    var features = W.AC_FEATURES || (W.AC_CONFIG && W.AC_CONFIG.features) || {};
    return features[name] !== undefined ? features[name] : (FEATURE_DEFAULTS[name] !== false);
  }

  /* ─── TRANSITION STATE ───────────────────────────────────────────── */
  var _transitioning = false;
  var _currentScreen = null;
  var _history = [];

  /* ─── HELPERS ────────────────────────────────────────────────────── */
  function _log()  { var a=[].slice.call(arguments); a.unshift('[Router]'); console.log.apply(console, a); }
  function _warn() { var a=[].slice.call(arguments); a.unshift('[Router]'); console.warn.apply(console, a); }

  function _guard() {
    return W.AC_AUTH_GUARD || null;
  }

  function _role() {
    var g = _guard();
    return g ? g.getRole() : 'guest';
  }

  function _isAuthenticated() {
    var g = _guard();
    return g ? g.isAuthenticated() : false;
  }

  function _roleRank(role) {
    var ranks = { guest:0, user:1, therapist:2, organisation:3, admin:4, super_admin:5 };
    return ranks[role] || 0;
  }

  function _hasRole(required) {
    if (!required) return true;
    if (!_isAuthenticated()) return false;
    return _roleRank(_role()) >= _roleRank(required);
  }

  /* ─── MAINTENANCE CHECK ──────────────────────────────────────────── */
  function _isMaintenanceMode() {
    try {
      return W.AC_Settings && W.AC_Settings.getBool('maintenance') && !(_guard() && _guard().isAdmin());
    } catch(e) { return false; }
  }

  /* ─── GET OR WAIT FOR SCREEN ELEMENT ─────────────────────────────── */
  function _getScreenEl(id, cb) {
    var el = document.getElementById(id);
    if (el) { cb(el); return; }

    // Wait up to 2s for dynamic screen to be injected
    var attempts = 0;
    var poll = setInterval(function() {
      el = document.getElementById(id);
      if (el) { clearInterval(poll); cb(el); return; }
      if (++attempts > 20) {
        clearInterval(poll);
        _warn('Screen not found after wait:', id);
        cb(null);
      }
    }, 100);
  }

  /* ─── ACTIVATE SCREEN ────────────────────────────────────────────── */
  function _activate(id, el) {
    // Deactivate all
    document.querySelectorAll('.screen').forEach(function(s) {
      s.classList.remove('active');
    });

    // Activate target
    el.classList.add('active');
    _currentScreen = id;
    _history.push(id);
    if (_history.length > 20) _history.shift();

    // Sync nav highlights
    document.querySelectorAll('.nav-links a, .mobile-menu a').forEach(function(a) {
      var href = a.getAttribute('onclick') || '';
      a.classList.toggle('active', href.indexOf("'" + id + "'") > -1 || href.indexOf('"' + id + '"') > -1);
    });

    // Scroll to top
    window.scrollTo(0, 0);

    // Update nav state (sign in/out visibility)
    if (_guard()) _guard().whenReady(function() {}); // triggers UI update

    _log('→', id);

    // Fire custom event for legacy listeners
    try {
      var ev = new CustomEvent('screenActivated', { detail: { screen: id } });
      document.dispatchEvent(ev);
    } catch(e) {}
  }

  /* ─── INJECT PLACEHOLDER SCREENS FOR MISSING ROUTES ─────────────── */
  function _ensureStubScreens() {
    var stubs = {
      'therapy': {
        icon: '🧘',
        title: 'Therapist Portal',
        subtitle: 'Your clinician dashboard is loading…',
        color: '#6c63ff'
      },
      'organisation': {
        icon: '🏢',
        title: 'Organisation Dashboard',
        subtitle: 'Your organisation workspace is loading…',
        color: '#D4AF37'
      },
      'orgdash': {
        icon: '📊',
        title: 'Organisation Dashboard',
        subtitle: 'Redirecting to your workspace…',
        color: '#D4AF37',
        redirect: 'organisation'
      },
      'community': {
        icon: '🤝',
        title: 'Community',
        subtitle: 'The community module is loading…',
        color: '#4CAF50'
      },
      'journeys': {
        icon: '🗺️',
        title: 'Wellness Journeys',
        subtitle: 'Your recovery journeys are loading…',
        color: '#FF6B6B'
      },
      'super_admin': {
        icon: '⚡',
        title: 'Super Admin Console',
        subtitle: 'Advanced system controls',
        color: '#FF6B6B'
      }
    };

    Object.keys(stubs).forEach(function(id) {
      if (document.getElementById(id)) return; // already exists
      var cfg = stubs[id];
      var div = document.createElement('div');
      div.id = id;
      div.className = 'screen';
      div.innerHTML = '<div style="min-height:80vh;display:flex;align-items:center;justify-content:center;padding:40px 20px">' +
        '<div style="text-align:center;max-width:400px">' +
        '<div style="font-size:4rem;margin-bottom:20px">' + cfg.icon + '</div>' +
        '<h2 style="color:' + cfg.color + ';margin-bottom:8px">' + cfg.title + '</h2>' +
        '<p style="opacity:0.6;margin-bottom:24px">' + cfg.subtitle + '</p>' +
        (cfg.redirect
          ? '<p style="opacity:0.4;font-size:0.8rem">Redirecting…</p>'
          : '<button class="btn btn-ghost" onclick="showScreen(\'dashboard\')">← Back to Dashboard</button>') +
        '</div></div>';
      document.body.appendChild(div);
      if (cfg.redirect) {
        div.addEventListener('click', function() { W.showScreen(cfg.redirect); });
      }
      _log('Stub screen created:', id);
    });
  }

  /* ─── MASTER showScreen ──────────────────────────────────────────── */
  function showScreen(id) {
    if (!id) { _warn('showScreen called with no id'); return; }

    // Maintenance mode
    if (_isMaintenanceMode() && id !== 'home') {
      _warn('Maintenance mode — blocking nav to', id);
      return;
    }

    // Pricing hidden?
    if (id === 'pricing') {
      try {
        if (W.AC_Settings && W.AC_Settings.getBool('hide_pricing')) id = 'home';
      } catch(e) {}
    }

    // Feature toggle gates
    if (id === 'community'  && !_featureEnabled('community'))     { id = 'dashboard'; }
    if (id === 'journeys'   && !_featureEnabled('journeys'))      { id = 'dashboard'; }
    if (id === 'therapy'    && !_featureEnabled('therapy'))       { id = 'dashboard'; }
    if (id === 'enterprise' && !_featureEnabled('enterprise'))    { id = 'dashboard'; }

    var route = ROUTES[id];
    if (!route) {
      _warn('Unknown route:', id, '— falling back to home');
      id = 'home';
      route = ROUTES['home'];
    }

    // Auth gate
    if (route.auth) {
      if (!_isAuthenticated()) {
        _log('Auth required for', id, '— redirecting to portal_signin');
        _doActivate('portal_signin');
        return;
      }
      if (!_hasRole(route.auth)) {
        _log('Insufficient role for', id, '(need', route.auth, ', have', _role(), ')');
        _redirectByRole();
        return;
      }
    }

    _doActivate(id, route);
  }

  function _doActivate(id, route) {
    route = route || ROUTES[id] || {};

    _getScreenEl(id, function(el) {
      if (!el) {
        _warn('Screen element missing:', id);
        if (id !== 'home') _doActivate('home', ROUTES['home']);
        return;
      }

      _activate(id, el);

      // onEnter callback
      if (route.onEnter) {
        try { route.onEnter(id); } catch(e) { _warn('onEnter error for', id, e); }
      }
    });
  }

  /* ─── REDIRECT BY ROLE ───────────────────────────────────────────── */
  function _redirectByRole() {
    var role = _role();
    var target;
    switch (role) {
      case 'super_admin': target = 'admin'; break;
      case 'admin':       target = 'admin'; break;
      case 'organisation':target = 'organisation'; break;
      case 'therapist':   target = 'therapy'; break;
      case 'user':        target = 'dashboard'; break;
      default:            target = 'home'; break;
    }
    _doActivate(target, ROUTES[target]);
  }

  /* ─── onEnter CALLBACKS ─────────────────────────────────────────── */
  function _onEnterOnboarding() {
    try {
      // Reset onboarding state
      if (typeof currentQuestion !== 'undefined') currentQuestion = 0;
      if (typeof selectedPlan   !== 'undefined') selectedPlan   = null;
      var qw = document.getElementById('obQuizWrap');
      var pp = document.getElementById('obPlanPicker');
      if (qw) qw.style.display = '';
      if (pp) pp.style.display = 'none';
      if (typeof renderQuestion === 'function')  renderQuestion();
      if (typeof OB !== 'undefined' && OB) { OB.current = 0; if (typeof obRenderQuestion === 'function') obRenderQuestion(); }
    } catch(e) { _warn('onEnterOnboarding:', e); }
  }

  function _onEnterLessons() {
    try {
      if (typeof updateTrialBanner === 'function') updateTrialBanner();
      if (typeof renderLessons === 'function') {
        var phase = typeof getActivePhase === 'function' ? getActivePhase() : 1;
        renderLessons(phase);
      }
    } catch(e) { _warn('onEnterLessons:', e); }
  }

  function _onEnterDashboard() {
    try {
      if (typeof updateTrialBanner === 'function') updateTrialBanner();
    } catch(e) {}
  }

  function _onEnterAdmin() {
    try {
      if (typeof renderAdminDashboard === 'function') renderAdminDashboard();
    } catch(e) { _warn('onEnterAdmin:', e); }
  }

  function _onEnterCoach() {
    try {
      if (typeof initCoach === 'function') initCoach();
    } catch(e) {}
  }

  function _onEnterPricing() {
    try {
      if (typeof renderAddonCoursesGrid === 'function') setTimeout(renderAddonCoursesGrid, 50);
    } catch(e) {}
  }

  /* ─── navTo HELPER (for hamburger — closes menu then navigates) ──── */
  function navTo(id) {
    // Close hamburger
    var ham = document.getElementById('hamburger');
    var mob = document.getElementById('mobileMenu');
    if (ham) ham.classList.remove('open');
    if (mob) mob.classList.remove('open');
    document.body.style.overflow = '';
    showScreen(id);
  }

  /* ─── BACK NAVIGATION ────────────────────────────────────────────── */
  function goBack() {
    if (_history.length > 1) {
      _history.pop(); // remove current
      var prev = _history[_history.length - 1];
      if (prev) { _doActivate(prev, ROUTES[prev] || {}); return; }
    }
    _doActivate('home', ROUTES['home']);
  }

  /* ─── LEGACY BRIDGE: openAuth → portal_signin ───────────────────── */
  W.openAuth = function(tab) {
    _log('openAuth bridge → portal_signin (tab:', tab, ')');
    showScreen('portal_signin');
  };

  /* ─── EXPOSE ─────────────────────────────────────────────────────── */
  W.showScreen       = showScreen;
  W.navTo            = navTo;
  W.goBack           = goBack;
  W.AC_ROUTER        = {
    showScreen:      showScreen,
    navTo:           navTo,
    goBack:          goBack,
    getCurrentScreen: function() { return _currentScreen; },
    getHistory:      function() { return _history.slice(); },
    featureEnabled:  _featureEnabled,
    setFeature:      function(name, val) {
      W.AC_FEATURES = W.AC_FEATURES || {};
      W.AC_FEATURES[name] = val;
    },
    ROUTES:          ROUTES,
  };

  /* ─── BOOT ───────────────────────────────────────────────────────── */
  function _boot() {
    _ensureStubScreens();

    // Determine initial screen
    var active = document.querySelector('.screen.active');
    if (active) {
      _currentScreen = active.id;
      _history.push(active.id);
    }

    _log('v26 boot ✓ | routes:', Object.keys(ROUTES).length, '| active:', _currentScreen);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function() { setTimeout(_boot, 50); }, { once: true });
  } else {
    setTimeout(_boot, 50);
  }

}(window));
