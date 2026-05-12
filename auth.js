/**
 * AnxietyCore — auth.js  (Phase 1A)
 * Supabase auth bridge — wires session state into the existing static app.
 *
 * ══════════════════════════════════════════════════════════════
 * ARCHITECTURE (non-destructive parallel bridge)
 *
 *   Supabase Auth session  → window.currentSupabaseUser  (in-memory)
 *   Username/password auth → AppStorage.currentUser      (unchanged)
 *   Access control         → AnxietyCoreAccess (hydrated on auth event)
 *   Admin detection        → profiles.role via Supabase (primary)
 *                            localStorage admin session (fallback)
 *   Onboarding redirect    → profiles.onboarding_completed
 *   Onboarding save        → AnxietyCoreData.saveOnboardingProfile
 *   Trial start            → AnxietyCoreData.startTrial
 *   Session tracking       → user_sessions + 5-min heartbeat
 *
 * FUNCTION PATCHES (additive — all call _orig first):
 *   doLogin            — parallel Supabase signIn
 *   doRegister         — parallel Supabase signUp
 *   doLogout           — parallel Supabase signOut
 *   finishOnboarding   — saves to Supabase + marks profile complete
 *   startFreeTrial     — records trial in Supabase subscriptions
 *   isAdminLoggedIn    — extended to accept Supabase admin role
 *   showScreen         — extended to accept Supabase session as auth
 *   hasEntitlement     — extended to accept Supabase subscription
 *   canAccessLesson    — extended to use AnxietyCoreAccess.hasLessonAccess
 *
 * RULES:
 *  - NEVER calls supabase.* directly (routes through AnxietyCoreData)
 *  - NEVER modifies storage.js or AppStorage
 *  - NEVER replaces existing functions (only wraps with _orig.apply)
 *  - NEVER writes to localStorage for auth
 * ══════════════════════════════════════════════════════════════
 */

(function (global) {
  'use strict';

  // ─────────────────────────────────────────────────────────────────────────
  // IN-MEMORY STATE  (no localStorage)
  // ─────────────────────────────────────────────────────────────────────────
  var _activeSessionId = null;
  var _heartbeat       = null;
  var _hydrated        = false;
  var _initializing    = false;

  // ─────────────────────────────────────────────────────────────────────────
  // DEPENDENCY GUARD
  // ─────────────────────────────────────────────────────────────────────────
  function _depsReady() {
    if (typeof global.AnxietyCoreData === 'undefined') {
      console.error('[auth.js] AnxietyCoreData not found — load data.js first.');
      return false;
    }
    return true;
  }

  // ─────────────────────────────────────────────────────────────────────────
  // HEARTBEAT
  // ─────────────────────────────────────────────────────────────────────────
  function _startHeartbeat(sessionId) {
    _stopHeartbeat();
    _heartbeat = setInterval(function () {
      if (sessionId) AnxietyCoreData.updateSessionActivity(sessionId);
    }, 5 * 60 * 1000);
  }

  function _stopHeartbeat() {
    if (_heartbeat) { clearInterval(_heartbeat); _heartbeat = null; }
  }

  // ─────────────────────────────────────────────────────────────────────────
  // HYDRATION
  // Runs after every auth event. Populates window.currentSupabaseUser
  // and AnxietyCoreAccess cache.
  // ─────────────────────────────────────────────────────────────────────────
  async function _hydrateUser(user) {
    if (!user || _initializing) return;
    _initializing = true;

    try {
      // 1. Ensure profile exists + fetch role/tier/onboarding state
      var profile = await AnxietyCoreData.createProfileIfNotExists(user);

      // 2. Set global in-memory Supabase user
      global.currentSupabaseUser = {
        id:          user.id,
        email:       user.email,
        displayName: (user.user_metadata && user.user_metadata.display_name) || '',
        role:        (profile && profile.role)                || 'user',
        tier:        (profile && profile.tier)                || null,
        banned:      !!(profile && profile.banned),
        onboarding:  !!(profile && profile.onboarding_completed),
        provider:    'supabase'
      };

      // 3. Hydrate access control cache
      if (typeof AnxietyCoreAccess !== 'undefined') {
        await AnxietyCoreAccess.hydrateAccessState(user.id);
      }

      // 3b. Apply settings-engine behavior after hydration
      if (typeof AC_Settings !== 'undefined') {
        // Sync latest settings into access-control cache then re-apply gates
        await AC_Settings.fetchAll();
        AC_Settings.applyBehavior();
      }

      // 4. Activate admin bridge if role is admin
      if (global.currentSupabaseUser.role === 'admin') {
        global._supabaseAdminActive = true;
      }

      // 5. Start session tracking
      if (!_activeSessionId) {
        var sessionResult = await AnxietyCoreData.startSession(user.id);
        if (sessionResult && sessionResult.data && sessionResult.data.id) {
          _activeSessionId = sessionResult.data.id;
          _startHeartbeat(_activeSessionId);
        }
      }

      _hydrated = true;
      console.log('[auth.js] User hydrated:', global.currentSupabaseUser.email,
                  '| role:', global.currentSupabaseUser.role,
                  '| onboarding:', global.currentSupabaseUser.onboarding);
    } catch (err) {
      console.error('[auth.js] _hydrateUser error:', err);
    } finally {
      _initializing = false;
    }
  }

  // ─────────────────────────────────────────────────────────────────────────
  // GLOBAL AUTH STATE LISTENER
  // Single source of session truth.
  // ─────────────────────────────────────────────────────────────────────────
  function _initAuthListener() {
    var _sb = AnxietyCoreData.supabase;

    // Restore session on page load (handles refresh — prevents flashing)
    _sb.auth.getSession().then(function (result) {
      if (result.data && result.data.session && result.data.session.user) {
        _hydrateUser(result.data.session.user);
      }
    });

    // Listen for all auth events
    _sb.auth.onAuthStateChange(async function (event, session) {
      // SIGNED_IN or TOKEN_REFRESHED — refresh user state
      if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED' || event === 'USER_UPDATED') {
        if (session && session.user) {
          await _hydrateUser(session.user);
        }
      } else if (event === 'SIGNED_OUT') {
        // Explicit sign out — clean up all state
        if (_activeSessionId) {
          await AnxietyCoreData.endSession(_activeSessionId);
          _activeSessionId = null;
        }
        _stopHeartbeat();
        global.currentSupabaseUser  = null;
        global._supabaseAdminActive = false;
        _hydrated                   = false;
        if (typeof AnxietyCoreAccess !== 'undefined') {
          AnxietyCoreAccess.hydrateAccessState(null);
        }
      } else if (session && session.user) {
        // Catch-all: any event with a valid session — ensure hydrated
        if (!_hydrated) {
          await _hydrateUser(session.user);
        }
      } else if (!session) {
        // No session — clean up
        if (_activeSessionId) {
          await AnxietyCoreData.endSession(_activeSessionId);
          _activeSessionId = null;
        }
        _stopHeartbeat();
        global.currentSupabaseUser  = null;
        global._supabaseAdminActive = false;
        _hydrated                   = false;
        if (typeof AnxietyCoreAccess !== 'undefined') {
          AnxietyCoreAccess.hydrateAccessState(null);
        }
      }
    });
  }

  // ─────────────────────────────────────────────────────────────────────────
  // PATCH: isAdminLoggedIn
  // Primary: Supabase role. Fallback: existing localStorage admin session.
  // ─────────────────────────────────────────────────────────────────────────
  function _patchIsAdminLoggedIn() {
    var _orig = global.isAdminLoggedIn;
    if (typeof _orig !== 'function') return;
    global.isAdminLoggedIn = function () {
      if (global._supabaseAdminActive === true) return true;
      return _orig.apply(this, arguments);
    };
  }

  // ─────────────────────────────────────────────────────────────────────────
  // PATCH: showScreen
  // Extends auth gate to accept Supabase session in addition to AppStorage user.
  // Also handles onboarding redirect: if Supabase user has onboarding=false,
  // redirect to onboarding instead of dashboard.
  // ─────────────────────────────────────────────────────────────────────────
  function _patchShowScreen() {
    var _orig = global.showScreen;
    if (typeof _orig !== 'function') return;

    var PROTECTED = ['dashboard', 'lessons', 'coach', 'checkin', 'addonLessons', 'settings'];

  // v26: showScreen re-assignment removed — AC_ROUTER handles routing
  // Original logic converted to use screenActivated event or onEnter callback.
  }

  // Bare screen activator — used when Supabase auth is valid but local auth isn't set
  function _activateScreen(id) {
    document.querySelectorAll('.screen').forEach(function (s) { s.classList.remove('active'); });
    document.querySelectorAll('.nav-links a').forEach(function (a) { a.classList.remove('active'); });
    var el = document.getElementById(id);
    if (el) {
      el.classList.add('active');
      var navLink = document.querySelector('.nav-links a[onclick*="\'' + id + '\'"]');
      if (navLink) navLink.classList.add('active');
    }
    // Trigger screen render if applicable
    var renderMap = {
      dashboard:    typeof global.renderDashboard    === 'function' ? global.renderDashboard    : null,
      lessons:      typeof global.renderLessons      === 'function' ? function(){ global.renderLessons(); } : null,
      admin:        typeof global.renderAdminDashboard === 'function' ? global.renderAdminDashboard : null,
    };
    if (renderMap[id]) renderMap[id]();
  }

  // ─────────────────────────────────────────────────────────────────────────
  // PATCH: hasEntitlement
  // Extends to also accept Supabase subscription as valid entitlement.
  // ─────────────────────────────────────────────────────────────────────────
  function _patchHasEntitlement() {
    var _orig = global.hasEntitlement;
    if (typeof _orig !== 'function') return;

    global.hasEntitlement = function (courseId) {
      // Admin via Supabase role bypasses all
      if (global._supabaseAdminActive === true) return true;

      // Check Supabase access control cache
      if (typeof AnxietyCoreAccess !== 'undefined') {
        if (AnxietyCoreAccess.isAdmin()) return true;
        if (AnxietyCoreAccess.hasPremiumAccess()) return true;
      }

      // Fall through to original
      return _orig.apply(this, arguments);
    };
  }

  // ─────────────────────────────────────────────────────────────────────────
  // PATCH: canAccessLesson
  // Uses AnxietyCoreAccess.hasLessonAccess() for Supabase-authenticated users.
  // ─────────────────────────────────────────────────────────────────────────
  function _patchCanAccessLesson() {
    var _orig = global.canAccessLesson;
    if (typeof _orig !== 'function') return;

    global.canAccessLesson = function () {
      // Admin
      if (global._supabaseAdminActive === true) return true;

      // Supabase-authenticated user: use access control cache
      if (global.currentSupabaseUser && typeof AnxietyCoreAccess !== 'undefined') {
        return AnxietyCoreAccess.hasLessonAccess();
      }

      // Fallback to original (local auth path)
      return _orig.apply(this, arguments);
    };
  }

  // ─────────────────────────────────────────────────────────────────────────
  // PATCH: doLogin
  // Fires Supabase signIn in parallel after existing login succeeds.
  // ─────────────────────────────────────────────────────────────────────────
  function _patchDoLogin() {
    var _orig = global.doLogin;
    if (typeof _orig !== 'function') return;

    global.doLogin = function () {
      var passwordEl = document.getElementById('loginPass');
      var password   = passwordEl ? passwordEl.value : '';

      _orig.apply(this, arguments);

      var cu = (typeof getCurrentUser === 'function') ? getCurrentUser() : null;
      if (!cu) return;

      var users    = (typeof getUsers === 'function') ? getUsers() : {};
      var email    = users[cu] && users[cu].email;

      if (email && password) {
        AnxietyCoreData.signInWithEmail(email, password).then(function (res) {
          if (res.error) console.warn('[auth.js] Supabase sign-in failed:', res.error.message);
        });
      }
    };
  }

  // ─────────────────────────────────────────────────────────────────────────
  // PATCH: doRegister
  // Fires Supabase signUp in parallel after existing registration succeeds.
  // ─────────────────────────────────────────────────────────────────────────
  function _patchDoRegister() {
    var _orig = global.doRegister;
    if (typeof _orig !== 'function') return;

    global.doRegister = function () {
      var email    = (document.getElementById('regEmail')    || {}).value || '';
      var password = (document.getElementById('regPass')     || {}).value || '';
      var username = (document.getElementById('regUser')     || {}).value || '';

      email    = email.trim();
      username = username.trim();

      _orig.apply(this, arguments);

      var cu = (typeof getCurrentUser === 'function') ? getCurrentUser() : null;
      if (!cu) return;

      if (email && password) {
        AnxietyCoreData.signUpWithEmail(email, password, username).then(function (res) {
          if (res.error) console.warn('[auth.js] Supabase sign-up failed:', res.error.message);
          else console.log('[auth.js] Supabase account created:', email);
        });
      }
    };
  }

  // ─────────────────────────────────────────────────────────────────────────
  // PATCH: doLogout
  // Signs out from Supabase when existing logout is called.
  // ─────────────────────────────────────────────────────────────────────────
  function _patchDoLogout() {
    var _orig = global.doLogout;
    if (typeof _orig !== 'function') return;

    global.doLogout = function () {
      _orig.apply(this, arguments);
      AnxietyCoreData.signOutUser().catch(function (err) {
        console.warn('[auth.js] Supabase sign-out error:', err);
      });
    };
  }

  // ─────────────────────────────────────────────────────────────────────────
  // PATCH: finishOnboarding
  // After existing function: saves to Supabase + marks profile complete.
  // ─────────────────────────────────────────────────────────────────────────
  function _patchFinishOnboarding() {
    var _orig = global.finishOnboarding;
    if (typeof _orig !== 'function') return;

    global.finishOnboarding = async function () {
      await _orig.apply(this, arguments);

      var sUser = global.currentSupabaseUser;
      if (!sUser || !sUser.id) {
        console.warn('[auth.js] finishOnboarding: no Supabase user — skipping cloud save');
        return;
      }

      var up = (typeof userProfile !== 'undefined') ? userProfile : {};

      // Save onboarding answers
      await AnxietyCoreData.saveOnboardingProfile(sUser.id, {
        anxiety_type:             up.anxiety_type_clean || up.anxiety_type || null,
        severity_score:           parseFloat(up.baseline_severity)  || 5,
        primary_triggers:         up.trigger ? [up.trigger] : [],
        physical_symptoms:        Array.isArray(up.physical_symptoms) ? up.physical_symptoms : [],
        tier:                     up.tier || null,
        recovery_potential_score: up.recovery_score || 0,
        raw_answers:              up
      });

      // Mark profile as onboarding complete + set tier
      await AnxietyCoreData.markOnboardingComplete(sUser.id, up.tier || null);

      // Update in-memory state
      global.currentSupabaseUser.onboarding = true;
      if (up.tier) global.currentSupabaseUser.tier = up.tier;
      if (typeof AnxietyCoreAccess !== 'undefined') {
        AnxietyCoreAccess.updateCachedProfile({ onboarding_completed: true, tier: up.tier });
      }

      console.log('[auth.js] Onboarding saved to Supabase:', sUser.email);
    };
  }

  // ─────────────────────────────────────────────────────────────────────────
  // PATCH: startFreeTrial
  // After existing function: records trial in Supabase subscriptions table.
  // ─────────────────────────────────────────────────────────────────────────
  function _patchStartFreeTrial() {
    var _orig = global.startFreeTrial;
    if (typeof _orig !== 'function') return;

    global.startFreeTrial = async function (tier) {
      _orig.apply(this, [tier]);

      var sUser = global.currentSupabaseUser;
      if (!sUser || !sUser.id) return;

      var result = await AnxietyCoreData.startTrial(sUser.id, tier);
      if (!result.error) {
        global.currentSupabaseUser.tier = tier;
        if (typeof AnxietyCoreAccess !== 'undefined') {
          AnxietyCoreAccess.updateCachedProfile({ tier });
          // Refresh subscription in cache
          AnxietyCoreData.getSubscription(sUser.id).then(function (sub) {
            AnxietyCoreAccess.updateCachedSubscription(sub);
          });
        }
        console.log('[auth.js] Trial started in Supabase:', tier, 'for', sUser.email);
      }
    };
  }

  // ─────────────────────────────────────────────────────────────────────────
  // PATCH: ac_admin_test_mode checks
  // Redirect admin test mode to use _supabaseAdminActive instead of localStorage
  // ─────────────────────────────────────────────────────────────────────────
  function _patchAdminTestMode() {
    // Override localStorage.getItem for the specific ac_admin_test_mode key
    // to also check the Supabase admin flag
    var _origGet = global.localStorage.getItem.bind(global.localStorage);
    Object.defineProperty(global.localStorage, 'getItem', {
      value: function (key) {
        if (key === 'ac_admin_test_mode') {
          // If Supabase admin is active, return '1'
          if (global._supabaseAdminActive === true) return '1';
        }
        return _origGet(key);
      },
      writable:   true,
      configurable: true
    });
  }

  // ─────────────────────────────────────────────────────────────────────────
  // FORGOT PASSWORD  (new public function — no existing equivalent)
  // ─────────────────────────────────────────────────────────────────────────
  function sendForgotPassword(email) {
    if (!email) return Promise.resolve({ error: 'No email' });
    return AnxietyCoreData.sendPasswordReset(email).then(function (res) {
      if (!res.error) {
        if (typeof showToast === 'function') showToast('Password reset email sent! Check your inbox.', 'success');
      } else {
        if (typeof showToast === 'function') showToast('Error: ' + res.error.message, 'error');
      }
      return res;
    });
  }

  // ─────────────────────────────────────────────────────────────────────────
  // PUBLIC API — window.AnxietyCoreAuth
  // ─────────────────────────────────────────────────────────────────────────
  function signOutSupabase() {
    return AnxietyCoreData.signOutUser();
  }

  function saveProgress(courseId, lessonId, percent, tasksState) {
    var user = global.currentSupabaseUser;
    if (!user || !user.id) return Promise.resolve({ error: 'Not authenticated' });
    return AnxietyCoreData.saveProgress(user.id, courseId, lessonId, percent, tasksState);
  }

  function getProgress(courseId) {
    var user = global.currentSupabaseUser;
    if (!user || !user.id) return Promise.resolve({ data: [] });
    return AnxietyCoreData.getProgress(user.id, courseId);
  }

  function getCurrentSupabaseUser() {
    return global.currentSupabaseUser || null;
  }

  function isSupabaseAdmin() {
    return !!(global.currentSupabaseUser && global.currentSupabaseUser.role === 'admin');
  }

  function isHydrated() {
    return _hydrated;
  }



  // ─────────────────────────────────────────────────────────────────────────
  // PHASE 2 PATCHES
  // ─────────────────────────────────────────────────────────────────────────

  /**
   * _patchUpdateTrialBanner (Phase 2)
   * Extends the trial banner to show Supabase-sourced premium/beta state:
   *   - Global beta mode active
   *   - Founding tester (beta_access)
   *   - Paid subscription
   *   - Trial
   */
  function _patchUpdateTrialBanner() {
    var _orig = global.updateTrialBanner;
    if (typeof _orig !== 'function') return;

    global.updateTrialBanner = function () {
      var banner = document.getElementById('trialBanner');
      if (!banner) { _orig.apply(this, arguments); return; }

      var sUser = global.currentSupabaseUser;
      if (!sUser) { _orig.apply(this, arguments); return; }

      var ac = global.AnxietyCoreAccess;
      if (!ac) { _orig.apply(this, arguments); return; }

      // Global beta mode
      if (ac.isGlobalBetaModeOn()) {
        banner.style.background    = 'linear-gradient(135deg,rgba(212,175,55,0.10),rgba(168,132,44,0.08))';
        banner.style.borderColor   = 'rgba(212,175,55,0.3)';
        banner.style.display       = '';
        banner.innerHTML = '<div class="tb-left"><div class="tb-dot" style="background:#D4AF37"></div>'
          + '<div class="tb-text">✨ <span style="color:#D4AF37;font-weight:700">FOUNDING TESTER ACCESS ACTIVE</span>'
          + ' — Full premium access during beta</div></div>';
        return;
      }

      // Global override
      if (ac.isGlobalOverrideOn() && !ac.isAdmin()) {
        banner.style.background    = 'linear-gradient(135deg,rgba(124,58,237,0.12),rgba(157,92,255,0.12))';
        banner.style.borderColor   = 'rgba(157,92,255,0.3)';
        banner.style.display       = '';
        banner.innerHTML = '<div class="tb-left"><div class="tb-dot" style="background:var(--purple3,#9d5cff)"></div>'
          + '<div class="tb-text">✨ <span style="color:var(--purple3,#9d5cff);font-weight:700">PREMIUM ACCESS ACTIVE</span>'
          + ' — Your premium features are currently unlocked</div></div>';
        return;
      }

      // Beta tester
      if (ac.isBetaTester()) {
        banner.style.background    = 'linear-gradient(135deg,rgba(34,211,160,0.10),rgba(16,185,129,0.08))';
        banner.style.borderColor   = 'rgba(34,211,160,0.3)';
        banner.style.display       = '';
        banner.innerHTML = '<div class="tb-left"><div class="tb-dot" style="background:var(--green,#22d3a0)"></div>'
          + '<div class="tb-text">🎯 <span style="color:var(--green,#22d3a0);font-weight:700">FOUNDING TESTER ACCESS ACTIVE</span>'
          + ' — You currently have full premium access during beta</div></div>';
        return;
      }

      // Admin
      if (ac.isAdmin()) {
        banner.style.background    = 'linear-gradient(135deg,rgba(212,175,55,0.08),rgba(168,132,44,0.06))';
        banner.style.borderColor   = 'rgba(212,175,55,0.2)';
        banner.style.display       = '';
        banner.innerHTML = '<div class="tb-left"><div class="tb-dot" style="background:#D4AF37"></div>'
          + '<div class="tb-text">🔐 <span style="color:#D4AF37;font-weight:700">ADMIN — Full Access</span>'
          + ' — All content and features unlocked</div></div>';
        return;
      }

      // Paid subscription
      if (ac.hasPremiumAccess()) {
        var tier = (sUser.tier) || 'Premium';
        banner.style.background    = 'linear-gradient(135deg,rgba(124,58,237,0.12),rgba(157,92,255,0.12))';
        banner.style.borderColor   = 'rgba(212,175,55,0.18)';
        banner.style.display       = '';
        banner.innerHTML = '<div class="tb-left"><div class="tb-dot" style="background:var(--purple3,#9d5cff)"></div>'
          + '<div class="tb-text">✨ <span style="color:var(--purple3,#9d5cff)">Full ' + tier + ' Access Active</span>'
          + ' — All lessons unlocked</div></div>';
        return;
      }

      // Fallback to original (trial state from AppStorage)
      _orig.apply(this, arguments);
    };
  }

  /**
   * _patchDoRegisterWithTesterCheck (Phase 2)
   * Before registration: check tester limit + registrations_open via Supabase.
   */
  function _patchDoRegisterWithTesterCheck() {
    var _orig = global.doRegister;
    if (typeof _orig !== 'function') return;

    global.doRegister = async function () {
      // Check if registrations are open (uses access-control cache populated on page load)
      if (typeof AnxietyCoreAccess !== 'undefined') {
        var check = await AnxietyCoreAccess.checkRegistrationAvailable();
        if (!check.open) {
          var reason = check.reason === 'tester_limit_reached'
            ? ('Registration is currently closed — ' + check.count + '/' + check.limit + ' founding member spots filled.')
            : 'Registration is currently closed. Join the waitlist to be notified.';
          if (typeof showAuthError === 'function') showAuthError(reason);
          return;
        }
      }
      // Run original (which itself runs doRegister and the auth.js parallel Supabase signUp)
      _orig.apply(this, arguments);
    };
  }

  /**
   * _patchShowPaywallModal (Phase 2)
   * Suppresses paywall modal when paywall is hidden in site_settings.
   */
  function _patchShowPaywallModal() {
    var _orig = global.showPaywallModal;
    if (typeof _orig !== 'function') return;

    global.showPaywallModal = function (reason) {
      var ac = global.AnxietyCoreAccess;
      if (ac && (ac.isPaywallHidden() || ac.isGlobalBetaModeOn() || ac.isGlobalOverrideOn())) {
        // Silently allow access — no modal shown
        return;
      }
      _orig.apply(this, arguments);
    };
  }


  // ─────────────────────────────────────────────────────────────────────────
  // PHASE 3 PATCHES
  // ─────────────────────────────────────────────────────────────────────────

  /**
   * _captureRefParam
   * Reads ?ref=CODE from URL on page load and stores it in memory.
   * Attributed during/after registration.
   */
  var _pendingRefCode = null;
  function _captureRefParam() {
    try {
      var params = new URLSearchParams(global.location.search);
      var ref = params.get('ref');
      if (ref) {
        _pendingRefCode = ref.toUpperCase();
        sessionStorage.setItem('ac_ref', _pendingRefCode);
        console.log('[auth.js] Referral code captured:', _pendingRefCode);
      } else {
        _pendingRefCode = sessionStorage.getItem('ac_ref') || null;
      }
    } catch (e) {}
  }

  /**
   * _patchDoRegisterForReferral (Phase 3)
   * After successful registration: attributes referral code if present.
   */
  function _patchDoRegisterForReferral() {
    var _orig = global.doRegister;
    if (typeof _orig !== 'function') return;
    global.doRegister = async function () {
      // Run original (which already runs the Supabase signUp parallel)
      await _orig.apply(this, arguments);
      // After hydration: attribute referral if we have a pending code
      setTimeout(async function () {
        var sUser = global.currentSupabaseUser;
        if (!sUser || !sUser.id) return;
        var ref = _pendingRefCode || sessionStorage.getItem('ac_ref');
        if (ref && typeof AnxietyCoreData !== 'undefined' && AnxietyCoreData.attributeReferral) {
          await AnxietyCoreData.attributeReferral(sUser.id, ref);
          sessionStorage.removeItem('ac_ref');
          _pendingRefCode = null;
          console.log('[auth.js] Referral attributed after registration:', ref);
        }
      }, 2000); // wait for Supabase auth + hydration
    };
  }

  /**
   * _patchSubmitCheckIn (Phase 3)
   * After existing submitCheckIn: saves mood log to Supabase, records active day,
   * and triggers referral qualification check.
   */
  function _patchSubmitCheckIn() {
    var _orig = global.submitCheckIn;
    if (typeof _orig !== 'function') return;
    global.submitCheckIn = function () {
      _orig.apply(this, arguments);
      var sUser = global.currentSupabaseUser;
      if (!sUser || !sUser.id) return;
      // Get values from DOM (already read by original function)
      var anxietyEl = document.getElementById('ciVal');
      var anxiety = anxietyEl ? parseFloat(anxietyEl.textContent) : 5;
      var mood     = (typeof selectedMood  !== 'undefined' && selectedMood)  ? selectedMood  : 'Neutral';
      var sleep    = (typeof selectedSleep !== 'undefined' && selectedSleep) ? selectedSleep : 'Fair';
      AnxietyCoreData.saveMoodLog(sUser.id, anxiety, mood, sleep, null).then(function () {
        AnxietyCoreData.recordActiveDay(sUser.id).then(function () {
          AnxietyCoreData.tryRewardReferral(sUser.id).then(function (result) {
            if (result && result.rewarded) {
              if (typeof showToast === 'function') showToast('🎉 Your referral qualified! Referrer earned +7 beta days.', 'success');
            }
          });
        });
      });
    };
  }

  /**
   * _patchSendMessageForMemory (Phase 3)
   * After sendMessage: persists user + AI messages to Supabase.
   * Extracts memory signals from user input.
   */
  var _activeConvId = null;

  function _patchSendMessageForMemory() {
    var _orig = global.sendMessage;
    if (typeof _orig !== 'function') return;
    global.sendMessage = function () {
      var inputEl = document.getElementById('chatInput');
      var userMsg = inputEl ? inputEl.value.trim() : '';
      _orig.apply(this, arguments);
      var sUser = global.currentSupabaseUser;
      if (!sUser || !sUser.id || !userMsg) return;

      // Ensure we have an active conversation
      (async function () {
        if (!_activeConvId) {
          var archetype = (typeof _coachProfile !== 'undefined' && _coachProfile.archetype)
            ? _coachProfile.archetype : null;
          _activeConvId = await AnxietyCoreData.startAIConversation(sUser.id, archetype);
        }
        if (!_activeConvId) return;

        // Save user message
        var arch = (typeof _coachProfile !== 'undefined') ? _coachProfile.archetype : null;
        await AnxietyCoreData.saveAIMessage(sUser.id, _activeConvId, 'user', userMsg, arch);

        // Extract memory signals
        var lower = userMsg.toLowerCase();
        var memTasks = [];
        if (lower.includes('always') || lower.includes('every night') || lower.includes('for years')) {
          memTasks.push(['pattern', 'User reports: "' + userMsg.slice(0, 120) + '"', 7, 'coach_message']);
        }
        if (lower.includes("can't") || lower.includes('never') || lower.includes('impossible')) {
          memTasks.push(['fear', 'User stated: "' + userMsg.slice(0, 120) + '"', 6, 'coach_message']);
        }
        if (lower.includes('panic') || lower.includes('terrif') || lower.includes('scared')) {
          memTasks.push(['trigger', 'Panic/fear reported: "' + userMsg.slice(0, 120) + '"', 8, 'coach_message']);
        }
        if (lower.includes('better') || lower.includes('worked') || lower.includes('helped')) {
          memTasks.push(['coping', 'Positive outcome noted: "' + userMsg.slice(0, 120) + '"', 7, 'coach_message']);
        }
        if (lower.includes('goal') || lower.includes('want to') || lower.includes('hope to')) {
          memTasks.push(['goal', 'User goal: "' + userMsg.slice(0, 120) + '"', 6, 'coach_message']);
        }
        for (var i = 0; i < memTasks.length; i++) {
          var t = memTasks[i];
          await AnxietyCoreData.saveMemory(sUser.id, t[0], t[1], t[2], t[3]);
        }

        // Capture AI response after the 1300ms delay used in sendMessage
        setTimeout(async function () {
          var chat = document.getElementById('chatWindow');
          if (!chat) return;
          var msgs = chat.querySelectorAll('.msg.ai:not(.typing)');
          if (msgs.length > 0) {
            var lastAI = msgs[msgs.length - 1];
            var aiText = lastAI.innerText || lastAI.textContent || '';
            if (aiText && aiText.length > 10) {
              await AnxietyCoreData.saveAIMessage(sUser.id, _activeConvId, 'assistant', aiText.slice(0, 2000), arch);
            }
          }
          // Record active day + check referral qual
          await AnxietyCoreData.recordActiveDay(sUser.id);
          var result = await AnxietyCoreData.tryRewardReferral(sUser.id);
          if (result && result.rewarded && typeof showToast === 'function') {
            showToast('🎉 Your referral qualified! Referrer earned +7 beta days.', 'success');
          }
        }, 1600);
      })();
    };
  }

  /**
   * _initCoachWithMemory (Phase 3)
   * On coach screen open: loads top memories and injects as context hint.
   * Resets conversation ID.
   */
  function _patchShowScreenForCoach() {
    var _orig = global.showScreen;
    if (typeof _orig !== 'function') return;
  // v26: showScreen re-assignment removed — AC_ROUTER handles routing
  // Original logic converted to use screenActivated event or onEnter callback.
  }

  async function _loadCoachMemoryContext() {
    var sUser = global.currentSupabaseUser;
    if (!sUser || !sUser.id) return;
    var memories = await AnxietyCoreData.getMemory(sUser.id, 8);
    if (!memories.length) return;
    var chat = document.getElementById('chatWindow');
    if (!chat) return;
    // Inject a soft context message if memories exist
    var patterns = memories.filter(function (m) { return m.category === 'pattern' || m.category === 'trigger'; });
    var copeItems = memories.filter(function (m) { return m.category === 'coping'; });
    var goals     = memories.filter(function (m) { return m.category === 'goal'; });
    var parts = [];
    if (patterns.length) parts.push('Based on our previous sessions, I remember: ' + patterns.slice(0,2).map(function(m){return '"' + m.content.slice(0,80) + '"';}).join(' and ') + '.');
    if (goals.length) parts.push("You have mentioned your goal: " + goals[0].content.slice(0, 100) + ".");
    if (copeItems.length) parts.push("We have found that " + copeItems[0].content.slice(0, 80) + ".");
    if (!parts.length) return;
    // Find and update the initial AI message
    var firstMsg = chat.querySelector('.msg.ai');
    if (firstMsg) {
      firstMsg.innerHTML = '<div style="font-size:0.75rem;font-weight:700;letter-spacing:1.5px;text-transform:uppercase;color:rgba(196,160,255,0.5);margin-bottom:8px">🧠 Memory Recall</div>'
        + parts.join(' ')
        + '<br><br>How are you feeling today?';
    }
  }

  /**
   * _captureOnboardingMemory (Phase 3)
   * After finishOnboarding: seeds AI memory from onboarding answers.
   */
  function _patchFinishOnboardingForMemory() {
    var _orig = global.finishOnboarding;
    if (typeof _orig !== 'function') return;
    global.finishOnboarding = async function () {
      await _orig.apply(this, arguments);
      var sUser = global.currentSupabaseUser;
      if (!sUser || !sUser.id) return;
      var up = (typeof userProfile !== 'undefined') ? userProfile : {};
      // Seed memory from onboarding
      if (up.anxiety_type || up.anxiety_type_clean) {
        await AnxietyCoreData.saveMemory(sUser.id, 'pattern',
          'Primary anxiety pattern from onboarding: ' + (up.anxiety_type_clean || up.anxiety_type),
          8, 'onboarding');
      }
      if (up.trigger) {
        await AnxietyCoreData.saveMemory(sUser.id, 'trigger',
          'Primary trigger from onboarding: ' + up.trigger, 8, 'onboarding');
      }
      if (up.goal) {
        await AnxietyCoreData.saveMemory(sUser.id, 'goal',
          'Recovery goal from onboarding: ' + up.goal, 7, 'onboarding');
      }
    };
  }

  // ─────────────────────────────────────────────────────────────────────────
  // BOOT
  // ─────────────────────────────────────────────────────────────────────────
  function _boot() {
    if (!_depsReady()) return;

    // Auth listener starts immediately — handles session restore on page load
    _initAuthListener();

    // Function patches applied after a tick (inline scripts are guaranteed loaded)
    setTimeout(function () {
      _patchDoLogin();
      _patchDoRegister();
      _patchDoLogout();
      _patchFinishOnboarding();
      _patchStartFreeTrial();
      _patchIsAdminLoggedIn();
      _patchShowScreen();
      _patchHasEntitlement();
      _patchCanAccessLesson();
      _patchAdminTestMode();
      // Phase 2 patches
      _patchUpdateTrialBanner();
      _patchDoRegisterWithTesterCheck();
      _patchShowPaywallModal();
      // Phase 3 patches
      _captureRefParam();
      _patchDoRegisterForReferral();
      _patchSubmitCheckIn();
      _patchSendMessageForMemory();
      _patchShowScreenForCoach();
      _patchFinishOnboardingForMemory();
      console.log('[auth.js] All patches applied (19 total).');
    }, 0);

    console.log('[auth.js] Auth system booted.');
  }

  if (document.readyState === 'complete') {
    _boot();
  } else {
    global.addEventListener('load', _boot, { once: true });
  }

  // ─────────────────────────────────────────────────────────────────────────
  // EXPOSE
  // ─────────────────────────────────────────────────────────────────────────
  global.AnxietyCoreAuth = {
    signOut:                signOutSupabase,
    sendForgotPassword:     sendForgotPassword,
    saveProgress:           saveProgress,
    getProgress:            getProgress,
    getCurrentSupabaseUser: getCurrentSupabaseUser,
    isAdmin:                isSupabaseAdmin,
    isHydrated:             isHydrated
  };

}(window));
