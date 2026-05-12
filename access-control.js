/**
 * AnxietyCore — access-control.js  (Phase 1A)
 * Centralized access control. Exposes window.AnxietyCoreAccess.
 *
 * RULES:
 *  - Reads from in-memory cache populated by hydrateAccessState()
 *  - Synchronous helpers are instant — no DB round-trips
 *  - Depends on: data.js (AnxietyCoreData)
 *
 * Functions:
 *  isAdmin()            — profiles.role === 'admin'
 *  isBanned()           — profiles.banned === true
 *  isBetaTester()       — has beta_access row
 *  hasPremiumAccess(tier?) — active subscription or profile tier (admins always pass)
 *  hasLessonAccess()    — trial active + within daily limit, or paid
 *  hasAIAccess()        — Core tier or above, or beta
 *  checkMaintenanceMode() — site_settings.maintenance (admins bypass)
 */

(function (global) {
  'use strict';

  if (typeof global.AnxietyCoreData === 'undefined') {
    console.error('[access-control.js] AnxietyCoreData not found. Load data.js first.');
    return;
  }

  // ─────────────────────────────────────────────────────────────────────────
  // IN-MEMORY CACHE  (no localStorage — reset on page load)
  // ─────────────────────────────────────────────────────────────────────────
  var _cache = {
    profile:      null,   // from profiles table
    subscription: null,   // from subscriptions table
    isBeta:       false,
    settings:     {}      // from site_settings
  };

  // ─────────────────────────────────────────────────────────────────────────
  // HYDRATION
  // Called by auth.js after every successful login/session restore.
  // ─────────────────────────────────────────────────────────────────────────
  async function hydrateAccessState(userId) {
    if (!userId) {
      _cache = { profile: null, subscription: null, isBeta: false, settings: {} };
      return;
    }

    var results = await Promise.all([
      AnxietyCoreData.getProfile(userId),
      AnxietyCoreData.getSubscription(userId),
      AnxietyCoreData.checkBetaAccess(userId),
      AnxietyCoreData.getSiteSettings()
    ]);

    _cache.profile      = results[0];
    _cache.subscription = results[1];
    _cache.isBeta       = results[2];
    _cache.settings     = results[3] || {};

    // Store beta expiry for banner (async, non-blocking)
    if (_cache.isBeta && typeof AnxietyCoreData.getBetaAccessDetails === 'function') {
      AnxietyCoreData.getBetaAccessDetails(userId).then(function (d) {
        if (d && d.beta_expires_at) {
          if (typeof window !== 'undefined') window._userBetaExpiry = d.beta_expires_at;
        }
      }).catch(function () {});
    }

    console.log('[access-control.js] Hydrated — role:', (_cache.profile && _cache.profile.role),
                'tier:', (_cache.subscription && _cache.subscription.plan) || (_cache.profile && _cache.profile.tier));
  }

  // ─────────────────────────────────────────────────────────────────────────
  // HELPERS
  // ─────────────────────────────────────────────────────────────────────────

  function isAdmin() {
    // First check: Supabase profile role
    if (_cache.profile && _cache.profile.role === 'admin') return true;
    // Second check: in-memory flag set by auth.js after Supabase confirmation
    if (global._supabaseAdminActive === true) return true;
    return false;
  }

  function isBanned() {
    return !!((_cache.profile && _cache.profile.banned));
  }

  function isBetaTester() {
    return _cache.isBeta === true;
  }

  /**
   * hasPremiumAccess(requiredTier?)
   * Returns true if user has an active subscription at or above requiredTier.
   * No requiredTier = any paid plan is sufficient.
   * Tier hierarchy: Core < Executive < Elite
   */
  function hasPremiumAccess(requiredTier) {
    if (isAdmin()) return true;

    // Check active subscription
    var sub  = _cache.subscription;
    var plan = (sub && (sub.status === 'active' || sub.status === 'trial')) ? sub.plan : null;

    // Fallback to profile.tier
    if (!plan && _cache.profile) plan = _cache.profile.tier;

    if (!plan) return false;
    if (!requiredTier) return true;

    var TIERS = { 'Core': 1, 'Executive': 2, 'Elite': 3 };
    var userLevel     = TIERS[plan]          || 0;
    var requiredLevel = TIERS[requiredTier]  || 1;
    return userLevel >= requiredLevel;
  }

  /**
   * hasLessonAccess()
   * Returns true if user can access a lesson right now.
   * Paid users: unlimited. Trial users: within 7 days + daily limit.
   */
  function hasLessonAccess() {
    if (isAdmin()) return true;
    if (isBetaTester()) return true;

    var sub = _cache.subscription;
    if (!sub) return false;

    // Paid (non-trial) — unlimited
    if (sub.status === 'active') return true;

    // Trial — check expiry
    if (sub.status === 'trial') {
      if (sub.expires_at && new Date(sub.expires_at) < new Date()) return false;

      // Daily lesson limit check — read from site_settings
      var limit = parseInt(_cache.settings['daily_lesson_limit']) || 2;
      var dailyCount = _getDailyLessonCountFromCache();
      return dailyCount < limit;
    }

    return false;
  }

  /**
   * hasAIAccess()
   * AI coach requires Core tier or above, or beta access.
   */
  function hasAIAccess() {
    if (isAdmin()) return true;
    if (isBetaTester()) return true;
    // Read required tier from site_settings (default: Core)
    var requiredTier = _cache.settings['ai_access_tier'] || 'Core';
    // Remove JSON quotes if value is a JSON string
    if (typeof requiredTier === 'string') {
      requiredTier = requiredTier.replace(/^"|"$/g, '');
    }
    return hasPremiumAccess(requiredTier);
  }

  function checkMaintenanceMode() {
    if (isAdmin()) return false;
    return _cache.settings.maintenance === 'true' || _cache.settings.maintenance === true;
  }

  // ─────────────────────────────────────────────────────────────────────────
  // DAILY LESSON COUNT (in-memory — only used for trial users)
  // Stored in _cache to avoid AppStorage during Phase 1
  // ─────────────────────────────────────────────────────────────────────────
  var _dailyLessonCache = {};  // { "YYYY-MM-DD": count }

  function _getDailyLessonCountFromCache() {
    var today = new Date().toISOString().split('T')[0];
    return _dailyLessonCache[today] || 0;
  }

  function incrementDailyLessonCount() {
    var today = new Date().toISOString().split('T')[0];
    _dailyLessonCache[today] = (_dailyLessonCache[today] || 0) + 1;
  }

  // ─────────────────────────────────────────────────────────────────────────
  // CACHE UPDATERS  (called by auth.js after mutations)
  // ─────────────────────────────────────────────────────────────────────────
  function updateCachedProfile(patch) {
    if (_cache.profile) {
      _cache.profile = Object.assign({}, _cache.profile, patch);
    }
  }

  function updateCachedSubscription(sub) {
    _cache.subscription = sub;
  }

  // ─────────────────────────────────────────────────────────────────────────
  // PHASE 2 — EXTENDED ACCESS HELPERS
  // ─────────────────────────────────────────────────────────────────────────

  /**
   * isGlobalBetaModeOn()
   * Returns true if site_settings.beta_mode === 'true'.
   * When on: ALL users get full premium access.
   */
  function isGlobalBetaModeOn() {
    var v = _cache.settings['beta_mode'];
    return v === 'true' || v === true;
  }

  /**
   * isGlobalOverrideOn()
   * Returns true if site_settings.global_override === 'true'.
   * Admin master switch — unlocks everything for everyone.
   */
  function isGlobalOverrideOn() {
    var v = _cache.settings['global_override'];
    return v === 'true' || v === true;
  }

  /**
   * isPaywallHidden()
   * site_settings.hide_paywall — removes upgrade prompts when true.
   */
  function isPaywallHidden() {
    var v = _cache.settings['hide_paywall'];
    return v === 'true' || v === true;
  }

  /**
   * isPricingHidden()
   * site_settings.hide_pricing — hides the pricing screen when true.
   */
  function isPricingHidden() {
    var v = _cache.settings['hide_pricing'];
    return v === 'true' || v === true;
  }

  /**
   * isRegistrationOpen()
   * Returns false when registrations_open=false OR tester count >= tester_limit.
   * NOTE: count check requires async — see checkRegistrationAvailable() below.
   */
  function isRegistrationOpen() {
    var v = _cache.settings['registrations_open'];
    return v === undefined || v === 'true' || v === true;
  }

  /**
   * getTesterLimit()
   * Returns tester_limit as integer. Default: 500.
   */
  function getTesterLimit() {
    return parseInt(_cache.settings['tester_limit']) || 500;
  }

  /**
   * hasDashboardPremium()
   * Returns true if user can access premium dashboard features.
   * Unlocked by: paid plan, beta, global beta mode, admin.
   */
  function hasDashboardPremium() {
    if (isAdmin()) return true;
    if (isGlobalBetaModeOn()) return true;
    if (isGlobalOverrideOn()) return true;
    if (isBetaTester()) return true;
    return hasPremiumAccess();
  }

  // Override hasPremiumAccess to also check global beta / global override
  // We re-wrap here so the cache check is always authoritative
  var _origHasPremiumAccess = hasPremiumAccess;
  function hasPremiumAccessP2(requiredTier) {
    if (isAdmin()) return true;
    if (isGlobalBetaModeOn()) return true;
    if (isGlobalOverrideOn()) return true;
    return _origHasPremiumAccess(requiredTier);
  }
  hasPremiumAccess = hasPremiumAccessP2;

  // Override hasLessonAccess to check global beta/override
  var _origHasLessonAccess = hasLessonAccess;
  function hasLessonAccessP2() {
    if (isAdmin()) return true;
    if (isGlobalBetaModeOn()) return true;
    if (isGlobalOverrideOn()) return true;
    if (isPaywallHidden()) return true;  // hide_paywall also unlocks lessons
    if (isBetaTester()) return true;     // personal beta tester always has access
    return _origHasLessonAccess();
  }
  hasLessonAccess = hasLessonAccessP2;

  // Override hasAIAccess to check global beta/override
  var _origHasAIAccess = hasAIAccess;
  function hasAIAccessP2() {
    if (isAdmin()) return true;
    if (isGlobalBetaModeOn()) return true;
    if (isGlobalOverrideOn()) return true;
    return _origHasAIAccess();
  }
  hasAIAccess = hasAIAccessP2;

  /**
   * refreshSettingsCache()
   * Re-fetches site_settings from Supabase into cache.
   * Call after admin changes a setting to propagate instantly.
   */
  async function refreshSettingsCache() {
    if (typeof AnxietyCoreData === 'undefined') return;
    _cache.settings = await AnxietyCoreData.getSiteSettings();
    console.log('[access-control.js] Settings cache refreshed.');
  }

  /**
   * checkRegistrationAvailable()
   * Async check: is registration open AND under tester limit?
   * Returns { open: bool, count: int, limit: int }
   */
  async function checkRegistrationAvailable() {
    if (!isRegistrationOpen()) {
      return { open: false, count: 0, limit: getTesterLimit(), reason: 'registrations_closed' };
    }
    if (typeof AnxietyCoreData === 'undefined') {
      return { open: true, count: 0, limit: getTesterLimit() };
    }
    var count = await AnxietyCoreData.getRegistrationCount();
    var limit = getTesterLimit();
    return {
      open:   count < limit,
      count:  count,
      limit:  limit,
      reason: count >= limit ? 'tester_limit_reached' : null
    };
  }


  // ─────────────────────────────────────────────────────────────────────────
  // EXPOSE
  // ─────────────────────────────────────────────────────────────────────────
  global.AnxietyCoreAccess = {
    // Hydration
    hydrateAccessState,

    // Core helpers
    isAdmin,
    isBanned,
    isBetaTester,
    hasPremiumAccess,
    hasLessonAccess,
    hasAIAccess,
    checkMaintenanceMode,

    // Daily lesson tracking (trial users)
    incrementDailyLessonCount,

    // Cache updaters
    updateCachedProfile,
    updateCachedSubscription,

    // Phase 2 extended helpers
    isGlobalBetaModeOn,
    isGlobalOverrideOn,
    isPaywallHidden,
    isPricingHidden,
    isRegistrationOpen,
    getTesterLimit,
    hasDashboardPremium,
    refreshSettingsCache,
    checkRegistrationAvailable,

    // Beta state helpers
    isHidePaymentMentions: function () {
      var v = _cache.settings['hide_payment_mentions'];
      return v === 'true' || v === true || isGlobalBetaModeOn() || isGlobalOverrideOn();
    },
    isEnablePremiumAfterBeta: function () {
      var v = _cache.settings['enable_premium_after_beta'];
      return v === 'true' || v === true;
    },
    getBetaExpiry: function () {
      return typeof window !== 'undefined' ? window._userBetaExpiry || null : null;
    },

    // Debug
    getCache: function () { return Object.assign({}, _cache); }
  };

  console.log('[access-control.js] AnxietyCoreAccess ready.');

}(window));
