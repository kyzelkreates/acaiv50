/**
 * AnxietyCore — auth_guard.js  v26
 * ═══════════════════════════════════════════════════════════════════
 *
 * FULL 5-ROLE AUTH GUARD
 * Roles: user | therapist | organisation | admin | super_admin
 *
 * FEATURES:
 *  - Session persistence across refresh (Supabase + sessionStorage fast-path)
 *  - Role-based route protection + auto-redirect
 *  - Bootstrap detection (no admin exists → show bootstrap screen)
 *  - Server-side role verification (never trust frontend only)
 *  - Token auto-refresh
 *  - Suspended account handling
 *
 * LOAD ORDER: config.js → data.js → storage.js → auth.js → auth_guard.js
 * ═══════════════════════════════════════════════════════════════════
 */

(function (global) {
  'use strict';

  /* ─── CONSTANTS ─────────────────────────────────────────────────── */
  var SESSION_KEY    = 'ac_session_v2';
  var ROLE_FLAG_KEY  = 'ac_role_flag';
  var INIT_TIMEOUT   = 8000;

  /* ─── ROLE HIERARCHY ─────────────────────────────────────────────── */
  var ROLE_RANK = {
    'user':          1,
    'therapist':     2,
    'organisation':  3,
    'admin':         4,
    'super_admin':   5
  };

  /* ─── ROUTE → MINIMUM ROLE ───────────────────────────────────────── */
  var ROUTE_PERMISSIONS = {
    'dashboard':      'user',
    'lessons':        'user',
    'coach':          'user',
    'checkin':        'user',
    'settings':       'user',
    'therapy':        'therapist',
    'organisation':   'organisation',
    'enterprise':     'organisation',
    'portal_enterprise': 'organisation',
    'admin':          'admin',
    'portal_admin':   'admin',
    'super_admin':    'super_admin'
  };

  /* ─── STATE ──────────────────────────────────────────────────────── */
  var _state = {
    initialized:   false,
    initializing:  false,
    session:       null,
    profile:       null,
    role:          'guest',
    deferredQueue: [],
    initPromise:   null,
    initResolver:  null
  };

  /* ─── HELPERS ────────────────────────────────────────────────────── */
  function _log()  { var a=[].slice.call(arguments); a.unshift('[AuthGuard]'); console.log.apply(console,a); }
  function _warn() { var a=[].slice.call(arguments); a.unshift('[AuthGuard]'); console.warn.apply(console,a); }

  function _rankOf(role) { return ROLE_RANK[role] || 0; }

  function _hasMinRole(role, minRole) {
    return _rankOf(role) >= _rankOf(minRole);
  }

  function _sb() {
    return global._ac_supabase_client ||
           (global.AnxietyCoreData && global.AnxietyCoreData.supabase) ||
           null;
  }

  /* ─── SESSION PERSISTENCE ────────────────────────────────────────── */
  function _saveSession(profile, role) {
    try {
      sessionStorage.setItem(ROLE_FLAG_KEY, role);
      var snap = { role: role, email: profile && profile.email, ts: Date.now() };
      sessionStorage.setItem(SESSION_KEY, JSON.stringify(snap));
    } catch(e) {}
  }

  function _fastPathRole() {
    try {
      var snap = JSON.parse(sessionStorage.getItem(SESSION_KEY) || 'null');
      if (snap && snap.ts && (Date.now() - snap.ts) < 3600000) return snap.role;
    } catch(e) {}
    return null;
  }

  function _clearSession() {
    try {
      sessionStorage.removeItem(SESSION_KEY);
      sessionStorage.removeItem(ROLE_FLAG_KEY);
    } catch(e) {}
    _state.session = null;
    _state.profile = null;
    _state.role    = 'guest';
  }

  /* ─── BOOTSTRAP CHECK ────────────────────────────────────────────── */
  // Returns true if no admin/super_admin exists in the system
  function _checkNeedsBootstrap(cb) {
    var client = _sb();
    if (!client) { cb(false); return; }
    client
      .from('profiles')
      .select('id', { count: 'exact', head: true })
      .in('role', ['admin', 'super_admin'])
      .then(function(r) {
        var count = (r && r.count) || 0;
        cb(count === 0);
      })
      .catch(function() { cb(false); });
  }

  /* ─── PROFILE FETCH ──────────────────────────────────────────────── */
  function _fetchProfile(uid, cb) {
    var client = _sb();
    if (!client) { cb(null); return; }
    client
      .from('profiles')
      .select('id, email, full_name, role, suspended, onboarding_completed, organisation_id, avatar_url')
      .eq('id', uid)
      .single()
      .then(function(r) { cb(r && r.data ? r.data : null); })
      .catch(function() { cb(null); });
  }

  /* ─── INIT ───────────────────────────────────────────────────────── */
  function _init() {
    if (_state.initPromise) return _state.initPromise;

    _state.initPromise = new Promise(function(resolve) {
      _state.initResolver = resolve;
    });

    _state.initializing = true;

    // Timeout safety
    var timer = setTimeout(function() {
      _warn('Auth init timed out — defaulting to guest');
      _finalize(null, null);
    }, INIT_TIMEOUT);

    var client = _sb();
    if (!client) {
      clearTimeout(timer);
      _finalize(null, null);
      return _state.initPromise;
    }

    // Try fast-path first (avoids network on refresh)
    var fastRole = _fastPathRole();
    if (fastRole) {
      _log('Fast-path role:', fastRole);
      _state.role = fastRole;
    }

    client.auth.getSession().then(function(r) {
      clearTimeout(timer);
      var session = r && r.data && r.data.session;
      if (!session) {
        _finalize(null, null);
        return;
      }
      _state.session = session;
      _fetchProfile(session.user.id, function(profile) {
        _finalize(session, profile);
      });
    }).catch(function(e) {
      clearTimeout(timer);
      _warn('getSession error:', e);
      _finalize(null, null);
    });

    // Listen for auth state changes (token refresh, logout)
    client.auth.onAuthStateChange(function(event, session) {
      _log('Auth state change:', event);
      if (event === 'SIGNED_OUT' || !session) {
        _clearSession();
        _updateUI();
        if (global.showScreen) global.showScreen('portal_signin');
        return;
      }
      if (event === 'TOKEN_REFRESHED' || event === 'SIGNED_IN') {
        _fetchProfile(session.user.id, function(profile) {
          if (profile) {
            _state.session = session;
            _state.profile = profile;
            _state.role    = profile.role || 'user';
            _saveSession(profile, _state.role);
            _updateUI();
          }
        });
      }
    });

    return _state.initPromise;
  }

  function _finalize(session, profile) {
    _state.initialized  = true;
    _state.initializing = false;
    _state.session  = session;
    _state.profile  = profile;
    _state.role     = (profile && profile.role) || 'guest';

    if (session && profile) {
      _saveSession(profile, _state.role);
      _log('Auth ready — role:', _state.role, '| user:', profile.email);

      // Expose to global for other scripts
      global.currentSupabaseUser = {
        id:       session.user.id,
        email:    profile.email,
        name:     profile.full_name,
        role:     profile.role,
        profile:  profile
      };

      // Check suspended
      if (profile.suspended) {
        _warn('Account suspended');
        if (global.showScreen) global.showScreen('portal_signin');
        if (global.showToast)  global.showToast('Your account has been suspended. Contact support.', 'error');
        _state.initResolver && _state.initResolver();
        return;
      }
    } else {
      global.currentSupabaseUser = null;
      _log('Auth ready — no session (guest)');
    }

    _updateUI();
    _flushDeferred();
    _state.initResolver && _state.initResolver();
  }

  /* ─── UI UPDATES ─────────────────────────────────────────────────── */
  function _updateUI() {
    var role = _state.role;
    var isLoggedIn = !!_state.session;

    // Show/hide elements based on role attributes
    // data-auth="guest"         → visible to guests only
    // data-auth="user"          → any logged-in user
    // data-auth="admin"         → admin or super_admin
    // data-auth="super_admin"   → super_admin only
    // data-role="therapist"     → therapist only
    document.querySelectorAll('[data-auth]').forEach(function(el) {
      var req = el.getAttribute('data-auth');
      var show = false;
      if (req === 'guest')       show = !isLoggedIn;
      else if (req === 'user')   show = isLoggedIn;
      else if (req === 'admin')  show = _hasMinRole(role, 'admin');
      else if (req === 'super_admin') show = role === 'super_admin';
      el.style.display = show ? '' : 'none';
    });

    document.querySelectorAll('[data-role]').forEach(function(el) {
      var req = el.getAttribute('data-role');
      el.style.display = (role === req || (req === 'admin' && _hasMinRole(role,'admin'))) ? '' : 'none';
    });

    // Nav items
    var mmSignIn = document.getElementById('mmSignIn');
    var mmSignOut = document.getElementById('mmSignOut');
    var navAdmin = document.getElementById('navAdmin');
    if (mmSignIn)  mmSignIn.style.display  = isLoggedIn ? 'none' : '';
    if (mmSignOut) mmSignOut.style.display  = isLoggedIn ? '' : 'none';
    if (navAdmin)  navAdmin.style.display   = _hasMinRole(role,'admin') ? '' : 'none';
  }

  /* ─── DEFERRED QUEUE ─────────────────────────────────────────────── */
  function _flushDeferred() {
    _state.deferredQueue.forEach(function(fn) {
      try { fn(); } catch(e) { _warn('Deferred error:', e); }
    });
    _state.deferredQueue = [];
  }

  /* ─── PUBLIC API ─────────────────────────────────────────────────── */

  // Check if user has at least the given role
  function hasRole(minRole) {
    return _hasMinRole(_state.role, minRole);
  }

  // Protect a screen — redirect if insufficient role
  function guardRoute(screenId, cb) {
    var minRole = ROUTE_PERMISSIONS[screenId];
    if (!minRole) { cb && cb(); return; } // unprotected route

    _init().then(function() {
      if (!_state.session) {
        _log('Route guard: no session → portal_signin');
        if (global.showScreen) global.showScreen('portal_signin');
        return;
      }
      if (!_hasMinRole(_state.role, minRole)) {
        _log('Route guard: insufficient role for', screenId, '(need', minRole, ', have', _state.role, ')');
        _showPermissionError(screenId, minRole);
        return;
      }
      cb && cb();
    });
  }

  function _showPermissionError(screenId, minRole) {
    if (global.showToast) {
      global.showToast('Access denied — ' + minRole + ' account required', 'error');
    }
    // Redirect to appropriate home
    var role = _state.role;
    if (global.showScreen) {
      if (_hasMinRole(role, 'admin'))        global.showScreen('admin');
      else if (_hasMinRole(role, 'organisation')) global.showScreen('organisation');
      else if (_hasMinRole(role, 'therapist'))    global.showScreen('therapy');
      else global.showScreen('dashboard');
    }
  }

  // Get current profile (cached)
  function getProfile() { return _state.profile; }

  // Get current role
  function getRole() { return _state.role; }

  // Is admin or super_admin
  function isAdmin() { return _hasMinRole(_state.role, 'admin'); }

  // Is authenticated
  function isAuthenticated() { return !!_state.session; }

  // Wait for auth to be ready then run fn
  function whenReady(fn) {
    if (_state.initialized) { try { fn(); } catch(e) {} return; }
    _state.deferredQueue.push(fn);
    _init();
  }

  // Sign out
  function signOut() {
    var client = _sb();
    _clearSession();
    if (client) client.auth.signOut();
    _updateUI();
    if (global.showScreen) global.showScreen('portal_signin');
    if (global.showToast)  global.showToast('Signed out successfully', 'success');
  }

  // Redirect based on role after login
  function redirectByRole(role) {
    var target;
    switch(role) {
      case 'super_admin': target = 'admin'; break;
      case 'admin':       target = 'admin'; break;
      case 'organisation':target = 'organisation'; break;
      case 'therapist':   target = 'therapy'; break;
      default:            target = 'dashboard'; break;
    }
    _log('Redirecting role', role, '→', target);

    // Check onboarding
    var profile = _state.profile;
    if (profile && !profile.onboarding_completed && role === 'user') {
      if (global.showScreen) global.showScreen('onboarding');
      return;
    }

    if (global.showScreen) global.showScreen(target);
  }

  /* ─── BOOTSTRAP ──────────────────────────────────────────────────── */
  // Run on boot — checks if admin setup needed
  function _bootCheck() {
    // Only show bootstrap if not logged in + on portal_signin screen
    var active = document.querySelector('.screen.active');
    var onSignIn = active && (active.id === 'portal_signin' || active.id === 'home');
    if (!onSignIn) return;

    _checkNeedsBootstrap(function(needsBootstrap) {
      if (needsBootstrap) {
        _log('No admin found — showing bootstrap screen');
        if (global.showScreen) global.showScreen('admin_bootstrap');
        if (global.showToast)  global.showToast('Welcome! Set up your first admin account to get started.', 'info');
      }
    });
  }

  /* ─── PATCH showScreen ───────────────────────────────────────────── */
  // Route protection is now handled by AC_ROUTER (app.js) which reads
  // AC_AUTH_GUARD.isAuthenticated() and AC_AUTH_GUARD.hasRole() directly.
  // No showScreen patch needed here.
  var _originalShowScreen = null;
  function _patchShowScreen() {
    // No-op: app.js AC_ROUTER owns route gating.
  }

  /* ─── EXPOSE ─────────────────────────────────────────────────────── */
  global.AC_AUTH_GUARD = {
    init:           _init,
    hasRole:        hasRole,
    guardRoute:     guardRoute,
    getProfile:     getProfile,
    getRole:        getRole,
    isAdmin:        isAdmin,
    isAuthenticated:isAuthenticated,
    whenReady:      whenReady,
    signOut:        signOut,
    redirectByRole: redirectByRole,
    getRoleRank:    _rankOf,
    hasMinRole:     _hasMinRole
  };

  // Legacy compat
  global.isAdminLoggedIn = function() { return isAdmin(); };

  /* ─── BOOT ───────────────────────────────────────────────────────── */
  function _boot() {
    _patchShowScreen();
    _init().then(function() {
      if (!_state.session) _bootCheck();
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function() { setTimeout(_boot, 150); }, { once: true });
  } else {
    setTimeout(_boot, 150);
  }

  _log('v26 loaded ✓');

}(window));
