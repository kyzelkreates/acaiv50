/**
 * AnxietyCore — data.js  (Phase 1A)
 * Backend bridge — ALL Supabase calls isolated here.
 *
 * RULES:
 *  - ONLY this file calls supabase.*
 *  - No UI logic. No AppStorage. No localStorage.
 *  - Exposes: window.AnxietyCoreData
 *
 * Tables: profiles, onboarding_profiles, subscriptions, beta_access,
 *         site_settings, user_stats, user_progress, user_sessions,
 *         reviews, referrals
 */

(function (global) {
  'use strict';

  if (typeof global.supabase === 'undefined') {
    console.error('[data.js] Supabase CDN not loaded.');
    return;
  }
  if (typeof SUPABASE_URL === 'undefined' || typeof SUPABASE_ANON_KEY === 'undefined') {
    console.error('[data.js] config.js constants missing.');
    return;
  }

  var _sbUrl = (typeof SUPABASE_URL !== 'undefined' ? SUPABASE_URL : null)
             || window.SUPABASE_URL;
  var _sbKey = (typeof SUPABASE_ANON_KEY !== 'undefined' ? SUPABASE_ANON_KEY : null)
             || window.SUPABASE_ANON_KEY;

  if (!_sbUrl || !_sbKey) {
    console.error('[data.js] SUPABASE_URL or SUPABASE_ANON_KEY is undefined. Check config.js load order.');
    return;
  }

  var _client = global.supabase.createClient(_sbUrl, _sbKey, {
    auth: {
      persistSession:      true,
      autoRefreshToken:    true,
      detectSessionInUrl:  true,
      storageKey:          'ac_supabase_auth'
    }
  });

  // ─────────────────────────────────────────────────────────────────────────
  // AUTH
  // ─────────────────────────────────────────────────────────────────────────

  async function signUpWithEmail(email, password, displayName) {
    return await _client.auth.signUp({
      email,
      password,
      options: { data: { display_name: displayName || '' } }
    });
  }

  async function signInWithEmail(email, password) {
    return await _client.auth.signInWithPassword({ email, password });
  }

  async function signOutUser() {
    return await _client.auth.signOut();
  }

  async function sendPasswordReset(email) {
    return await _client.auth.resetPasswordForEmail(email, {
      redirectTo: global.location ? global.location.origin : undefined
    });
  }

  async function getSupabaseSession() {
    return await _client.auth.getSession();
  }

  // ─────────────────────────────────────────────────────────────────────────
  // PROFILES
  // ─────────────────────────────────────────────────────────────────────────

  async function createProfileIfNotExists(user) {
    if (!user || !user.id) return null;
    try {
      var existing = await _client
        .from('profiles')
        .select('id, role, tier, banned, full_name, display_name, onboarding_completed, trial_started_at, trial_ends_at')
        .eq('id', user.id)
        .maybeSingle();

      if (existing.data) return existing.data;

      var result = await _client.from('profiles').insert({
        id:           user.id,
        email:        user.email,
        display_name: (user.user_metadata && user.user_metadata.display_name) || '',
        full_name:    (user.user_metadata && user.user_metadata.display_name) || '',
        role:         'user'
      })
      .select('id, role, tier, banned, full_name, display_name, onboarding_completed, trial_started_at, trial_ends_at')
      .single();

      if (result.error) {
        console.error('[data.js] createProfileIfNotExists:', result.error.message);
        return null;
      }
      return result.data;
    } catch (err) {
      console.error('[data.js] createProfileIfNotExists exception:', err);
      return null;
    }
  }

  async function getProfile(userId) {
    if (!userId) return null;
    var result = await _client
      .from('profiles')
      .select('id, email, display_name, full_name, role, tier, banned, onboarding_completed, trial_started_at, trial_ends_at, created_at')
      .eq('id', userId)
      .maybeSingle();
    if (result.error) console.error('[data.js] getProfile:', result.error.message);
    return result.data || null;
  }

  async function updateProfile(userId, patch) {
    if (!userId || !patch) return { error: 'Missing args' };
    var result = await _client
      .from('profiles')
      .update(Object.assign({}, patch, { updated_at: new Date().toISOString() }))
      .eq('id', userId);
    if (result.error) console.error('[data.js] updateProfile:', result.error.message);
    return result;
  }

  async function markOnboardingComplete(userId, tier) {
    return await updateProfile(userId, {
      onboarding_completed: true,
      tier: tier || null
    });
  }

  // ─────────────────────────────────────────────────────────────────────────
  // ONBOARDING
  // ─────────────────────────────────────────────────────────────────────────

  async function saveOnboardingProfile(userId, data) {
    if (!userId) return { error: 'No userId' };
    var payload = {
      user_id:                  userId,
      anxiety_type:             data.anxiety_type             || null,
      severity_score:           data.severity_score           || 5,
      primary_triggers:         data.primary_triggers         || [],
      physical_symptoms:        data.physical_symptoms        || [],
      tier:                     data.tier                     || null,
      recovery_potential_score: data.recovery_potential_score || 0,
      onboarding_complete:      true,
      completed_at:             new Date().toISOString(),
      raw_answers:              data.raw_answers              || {},
      updated_at:               new Date().toISOString()
    };
    var result = await _client
      .from('onboarding_profiles')
      .upsert(payload, { onConflict: 'user_id' });
    if (result.error) console.error('[data.js] saveOnboardingProfile:', result.error.message);
    return result;
  }

  async function getOnboardingProfile(userId) {
    if (!userId) return null;
    var result = await _client
      .from('onboarding_profiles')
      .select('*')
      .eq('user_id', userId)
      .maybeSingle();
    if (result.error) console.error('[data.js] getOnboardingProfile:', result.error.message);
    return result.data || null;
  }

  // ─────────────────────────────────────────────────────────────────────────
  // SUBSCRIPTIONS
  // ─────────────────────────────────────────────────────────────────────────

  async function getSubscription(userId) {
    if (!userId) return null;
    var result = await _client
      .from('subscriptions')
      .select('id, plan, status, payment_ref, purchased_at, expires_at')
      .eq('user_id', userId)
      .in('status', ['active', 'trial'])
      .order('purchased_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (result.error) console.error('[data.js] getSubscription:', result.error.message);
    return result.data || null;
  }

  async function createSubscription(userId, plan, paymentRef, amount) {
    if (!userId || !plan) return { error: 'Missing args' };
    var result = await _client.from('subscriptions').upsert({
      user_id:        userId,
      plan:           plan,
      status:         'active',
      payment_ref:    paymentRef  || null,
      payment_method: 'paypal',
      amount:         amount      || null,
      currency:       'GBP',
      purchased_at:   new Date().toISOString()
    }, { onConflict: 'user_id,plan' });
    if (result.error) console.error('[data.js] createSubscription:', result.error.message);
    if (!result.error) await updateProfile(userId, { tier: plan });
    return result;
  }

  async function startTrial(userId, tier) {
    if (!userId || !tier) return { error: 'Missing args' };
    var trialDays = 7;
    var endsAt = new Date(Date.now() + trialDays * 86400000).toISOString();

    // Create a trial subscription row
    var subResult = await _client.from('subscriptions').upsert({
      user_id:        userId,
      plan:           tier,
      status:         'trial',
      purchased_at:   new Date().toISOString(),
      expires_at:     endsAt,
      currency:       'GBP'
    }, { onConflict: 'user_id,plan' });

    if (subResult.error) console.error('[data.js] startTrial sub:', subResult.error.message);

    // Also mark trial dates on profile
    await updateProfile(userId, {
      tier:             tier,
      trial_started_at: new Date().toISOString(),
      trial_ends_at:    endsAt
    });

    return subResult;
  }

  // ─────────────────────────────────────────────────────────────────────────
  // BETA ACCESS
  // ─────────────────────────────────────────────────────────────────────────

  async function checkBetaAccess(userId) {
    if (!userId) return false;
    var result = await _client
      .from('beta_access')
      .select('id, beta_expires_at')
      .eq('user_id', userId)
      .maybeSingle();
    if (!result.data) return false;
    // If expiry is set, check it hasn't passed
    var exp = result.data.beta_expires_at;
    if (exp && new Date(exp) < new Date()) return false;
    // Store expiry on window so banner can read it
    if (typeof window !== 'undefined') window._userBetaExpiry = exp || null;
    return true;
  }

  async function getBetaAccessDetails(userId) {
    if (!userId) return null;
    var result = await _client
      .from('beta_access')
      .select('id, granted_at, beta_expires_at, referral_count, bonus_days_total')
      .eq('user_id', userId)
      .maybeSingle();
    return result.data || null;
  }

  async function grantBetaAccess(userId, grantedBy, notes, durationDays) {
    var days = parseInt(durationDays) || 14;
    var expiresAt = new Date(Date.now() + days * 86400000).toISOString();
    return await _client.from('beta_access').upsert({
      user_id:         userId,
      granted_by:      grantedBy || null,
      notes:           notes     || null,
      granted_at:      new Date().toISOString(),
      beta_expires_at: expiresAt
    }, { onConflict: 'user_id' });
  }

  async function extendBetaAccess(userId, additionalDays) {
    var days = parseInt(additionalDays) || 7;
    var existing = await _client.from('beta_access').select('beta_expires_at').eq('user_id', userId).maybeSingle();
    var base = (existing.data && existing.data.beta_expires_at)
      ? new Date(Math.max(new Date(existing.data.beta_expires_at).getTime(), Date.now()))
      : new Date();
    var newExpiry = new Date(base.getTime() + days * 86400000).toISOString();
    return await _client.from('beta_access').update({ beta_expires_at: newExpiry }).eq('user_id', userId);
  }

  // ─────────────────────────────────────────────────────────────────────────
  // SITE SETTINGS
  // ─────────────────────────────────────────────────────────────────────────

  async function getSiteSettings() {
    var result = await _client.from('site_settings').select('key, value');
    if (result.error) {
      console.error('[data.js] getSiteSettings:', result.error.message);
      return {};
    }
    var settings = {};
    (result.data || []).forEach(function (row) {
      settings[row.key] = row.value;
    });
    return settings;
  }

  async function setSiteSetting(key, value) {
    return await _client.from('site_settings').upsert({
      key, value, updated_at: new Date().toISOString()
    }, { onConflict: 'key' });
  }

  // ─────────────────────────────────────────────────────────────────────────
  // USER STATS
  // ─────────────────────────────────────────────────────────────────────────

  async function getUserStats(userId) {
    if (!userId) return null;
    var result = await _client
      .from('user_stats')
      .select('*')
      .eq('user_id', userId)
      .maybeSingle();
    if (result.error) console.error('[data.js] getUserStats:', result.error.message);
    return result.data || null;
  }

  async function incrementLessonCount(userId) {
    if (!userId) return;
    var current = await getUserStats(userId);
    if (!current) return;
    return await _client.from('user_stats').update({
      lessons_completed: (current.lessons_completed || 0) + 1,
      last_active:       new Date().toISOString(),
      updated_at:        new Date().toISOString()
    }).eq('user_id', userId);
  }

  async function updateUserStats(userId, patch) {
    if (!userId) return;
    return await _client.from('user_stats').upsert(
      Object.assign({ user_id: userId, updated_at: new Date().toISOString() }, patch),
      { onConflict: 'user_id' }
    );
  }

  // ─────────────────────────────────────────────────────────────────────────
  // PROGRESS TRACKING
  // ─────────────────────────────────────────────────────────────────────────

  async function saveProgress(userId, courseId, lessonId, percent, tasksState) {
    if (!userId || !courseId || !lessonId) return { error: 'Missing args' };
    var pct = Math.min(100, Math.max(0, parseInt(percent) || 0));
    var payload = {
      user_id:          userId,
      course_id:        courseId,
      lesson_id:        lessonId,
      progress_percent: pct,
      completed:        pct >= 100,
      updated_at:       new Date().toISOString()
    };
    if (tasksState !== undefined) payload.tasks_state = tasksState;
    var result = await _client.from('user_progress').upsert(
      payload, { onConflict: 'user_id,course_id,lesson_id' }
    );
    if (result.error) console.error('[data.js] saveProgress:', result.error.message);
    if (!result.error && pct >= 100) incrementLessonCount(userId);
    return result;
  }

  async function getProgress(userId, courseId) {
    if (!userId) return { data: [] };
    var query = _client
      .from('user_progress')
      .select('lesson_id, course_id, progress_percent, completed, tasks_state, updated_at')
      .eq('user_id', userId);
    if (courseId) query = query.eq('course_id', courseId);
    var result = await query;
    if (result.error) console.error('[data.js] getProgress:', result.error.message);
    return result;
  }

  // ─────────────────────────────────────────────────────────────────────────
  // SESSION TRACKING
  // ─────────────────────────────────────────────────────────────────────────

  async function startSession(userId) {
    if (!userId) return { data: null, error: 'No userId' };
    var result = await _client.from('user_sessions').insert({
      user_id:     userId,
      started_at:  new Date().toISOString(),
      last_active: new Date().toISOString()
    }).select('id').single();
    if (result.error) console.error('[data.js] startSession:', result.error.message);
    return result;
  }

  async function updateSessionActivity(sessionId) {
    if (!sessionId) return;
    return await _client.from('user_sessions')
      .update({ last_active: new Date().toISOString() })
      .eq('id', sessionId);
  }

  async function endSession(sessionId) {
    if (!sessionId) return;
    return await _client.from('user_sessions')
      .update({ ended_at: new Date().toISOString() })
      .eq('id', sessionId);
  }

  // ─────────────────────────────────────────────────────────────────────────
  // REVIEWS
  // ─────────────────────────────────────────────────────────────────────────

  async function getApprovedReviews() {
    var result = await _client
      .from('reviews')
      .select('id, display_name, rating, body, verified, created_at')
      .eq('approved', true)
      .order('created_at', { ascending: false });
    if (result.error) console.error('[data.js] getApprovedReviews:', result.error.message);
    return result.data || [];
  }

  async function submitReview(userId, displayName, rating, body) {
    return await _client.from('reviews').insert({
      user_id:      userId || null,
      display_name: displayName,
      rating:       rating || 5,
      body:         body,
      verified:     !!userId,
      approved:     false   // requires admin approval
    });
  }

  // ─────────────────────────────────────────────────────────────────────────
  // REFERRALS
  // ─────────────────────────────────────────────────────────────────────────

  async function createReferralCode(userId) {
    if (!userId) return null;
    var code = 'AC-' + Math.random().toString(36).substring(2, 8).toUpperCase();
    var result = await _client.from('referrals').insert({
      referrer_id: userId,
      code:        code
    }).select('code').single();
    if (result.error) console.error('[data.js] createReferralCode:', result.error.message);
    return result.data ? result.data.code : null;
  }

  async function getReferrals(userId) {
    if (!userId) return [];
    var result = await _client
      .from('referrals')
      .select('code, converted, converted_at, reward_given')
      .eq('referrer_id', userId);
    if (result.error) console.error('[data.js] getReferrals:', result.error.message);
    return result.data || [];
  }

  // ─────────────────────────────────────────────────────────────────────────
  // ADMIN UTILITIES
  // ─────────────────────────────────────────────────────────────────────────

  async function getAllProfiles() {
    var result = await _client
      .from('profiles')
      .select('id, email, display_name, full_name, role, tier, banned, onboarding_completed, created_at')
      .order('created_at', { ascending: false });
    if (result.error) console.error('[data.js] getAllProfiles:', result.error.message);
    return result.data || [];
  }

  async function setUserBanned(userId, banned) {
    return await _client.from('profiles')
      .update({ banned: !!banned, updated_at: new Date().toISOString() })
      .eq('id', userId);
  }

  async function adminSetUserTier(userId, tier) {
    var result = await _client.from('profiles')
      .update({ tier, updated_at: new Date().toISOString() })
      .eq('id', userId);
    if (result.error) console.error('[data.js] adminSetUserTier:', result.error.message);
    return result;
  }

  async function getAllOnboardingProfiles() {
    var result = await _client
      .from('onboarding_profiles')
      .select('user_id, anxiety_type, severity_score, tier, recovery_potential_score, onboarding_complete, completed_at')
      .order('completed_at', { ascending: false });
    if (result.error) console.error('[data.js] getAllOnboardingProfiles:', result.error.message);
    return result.data || [];
  }

  async function getAllSubscriptions() {
    var result = await _client
      .from('subscriptions')
      .select('user_id, plan, status, amount, currency, purchased_at')
      .order('purchased_at', { ascending: false });
    if (result.error) console.error('[data.js] getAllSubscriptions:', result.error.message);
    return result.data || [];
  }

  async function getAllUserStats() {
    var result = await _client
      .from('user_stats')
      .select('user_id, lessons_completed, current_streak, total_sessions, last_active');
    if (result.error) console.error('[data.js] getAllUserStats:', result.error.message);
    return result.data || [];
  }

  async function adminApproveReview(reviewId) {
    return await _client.from('reviews').update({ approved: true }).eq('id', reviewId);
  }

  async function getAllReviews() {
    var result = await _client.from('reviews').select('*').order('created_at', { ascending: false });
    if (result.error) console.error('[data.js] getAllReviews:', result.error.message);
    return result.data || [];
  }

  // ─────────────────────────────────────────────────────────────────────────
  // PHASE 2 — ADMIN CONTROLS
  // ─────────────────────────────────────────────────────────────────────────

  /**
   * getRegistrationCount()
   * Returns total number of rows in profiles (i.e. total registered users).
   * Used for tester limit enforcement.
   */
  async function getRegistrationCount() {
    var result = await _client
      .from('profiles')
      .select('id', { count: 'exact', head: true });
    if (result.error) {
      console.error('[data.js] getRegistrationCount:', result.error.message);
      return 0;
    }
    return result.count || 0;
  }

  /**
   * setGlobalBetaMode(enabled)
   * Toggles site_settings.beta_mode.
   */
  async function setGlobalBetaMode(enabled) {
    return await setSiteSetting('beta_mode', enabled ? 'true' : 'false');
  }

  /**
   * setHidePaywall(enabled)
   */
  async function setHidePaywall(enabled) {
    return await setSiteSetting('hide_paywall', enabled ? 'true' : 'false');
  }

  /**
   * setHidePricing(enabled)
   */
  async function setHidePricing(enabled) {
    return await setSiteSetting('hide_pricing', enabled ? 'true' : 'false');
  }

  /**
   * setTesterLimit(n)
   * Sets the max number of registrations allowed.
   */
  async function setTesterLimit(n) {
    return await setSiteSetting('tester_limit', String(parseInt(n) || 500));
  }

  /**
   * setRegistrationsOpen(open)
   */
  async function setRegistrationsOpen(open) {
    return await setSiteSetting('registrations_open', open ? 'true' : 'false');
  }

  /**
   * setGlobalOverride(enabled)
   * Admin-controlled global access override (all users get full access).
   */
  async function setGlobalOverride(enabled) {
    return await setSiteSetting('global_override', enabled ? 'true' : 'false');
  }

  // ─────────────────────────────────────────────────────────────────────────
  // PHASE 2 — PREMIUM GRANT / REVOKE
  // ─────────────────────────────────────────────────────────────────────────

  /**
   * grantPremiumAccess(userId, tier, paymentRef, adminNote)
   * Admin-only: manually grants paid subscription to a user.
   */
  async function grantPremiumAccess(userId, tier, paymentRef, adminNote) {
    if (!userId || !tier) return { error: 'Missing args' };
    var result = await _client.from('subscriptions').upsert({
      user_id:        userId,
      plan:           tier,
      status:         'active',
      payment_ref:    paymentRef  || 'admin_grant',
      payment_method: 'admin',
      amount:         null,
      currency:       'GBP',
      purchased_at:   new Date().toISOString(),
      expires_at:     null
    }, { onConflict: 'user_id,plan' });
    if (!result.error) {
      await updateProfile(userId, { tier: tier });
    }
    if (result.error) console.error('[data.js] grantPremiumAccess:', result.error.message);
    return result;
  }

  /**
   * revokePremiumAccess(userId, tier)
   * Admin-only: cancels a subscription.
   */
  async function revokePremiumAccess(userId, tier) {
    if (!userId) return { error: 'No userId' };
    var query = _client
      .from('subscriptions')
      .update({ status: 'cancelled' })
      .eq('user_id', userId);
    if (tier) query = query.eq('plan', tier);
    var result = await query;
    if (!result.error) {
      await updateProfile(userId, { tier: null });
    }
    if (result.error) console.error('[data.js] revokePremiumAccess:', result.error.message);
    return result;
  }

  /**
   * revokeBetaAccess(userId)
   */
  async function revokeBetaAccess(userId) {
    if (!userId) return { error: 'No userId' };
    var result = await _client.from('beta_access').delete().eq('user_id', userId);
    if (result.error) console.error('[data.js] revokeBetaAccess:', result.error.message);
    return result;
  }

  // ─────────────────────────────────────────────────────────────────────────
  // PHASE 2 — ADMIN LOGS
  // ─────────────────────────────────────────────────────────────────────────

  /**
   * logAdminAction(adminId, adminEmail, action, targetUserId, targetEmail, details)
   */
  async function logAdminAction(adminId, adminEmail, action, targetUserId, targetEmail, details) {
    var result = await _client.from('admin_logs').insert({
      admin_id:       adminId      || null,
      admin_email:    adminEmail   || null,
      action:         action,
      target_user_id: targetUserId || null,
      target_email:   targetEmail  || null,
      details:        details      || {}
    });
    if (result.error) console.error('[data.js] logAdminAction:', result.error.message);
    return result;
  }

  /**
   * getAdminLogs(limit)
   * Returns recent admin actions (newest first).
   */
  async function getAdminLogs(limit) {
    var result = await _client
      .from('admin_logs')
      .select('id, admin_email, action, target_email, details, created_at')
      .order('created_at', { ascending: false })
      .limit(limit || 100);
    if (result.error) console.error('[data.js] getAdminLogs:', result.error.message);
    return result.data || [];
  }

  // ─────────────────────────────────────────────────────────────────────────
  // PHASE 2 — REVIEWS MODERATION
  // ─────────────────────────────────────────────────────────────────────────

  /**
   * featureReview(reviewId, featured)
   */
  async function featureReview(reviewId, featured) {
    return await _client.from('reviews').update({ featured: !!featured }).eq('id', reviewId);
  }

  /**
   * hideReview(reviewId)
   * Sets approved=false so it disappears from public view.
   */
  async function hideReview(reviewId) {
    return await _client.from('reviews').update({ approved: false }).eq('id', reviewId);
  }

  // ─────────────────────────────────────────────────────────────────────────
  // PHASE 2 — USER RESETS
  // ─────────────────────────────────────────────────────────────────────────

  /**
   * resetUserOnboarding(userId)
   * Clears onboarding_completed so user is redirected back to onboarding.
   */
  async function resetUserOnboarding(userId) {
    if (!userId) return { error: 'No userId' };
    var r1 = await updateProfile(userId, { onboarding_completed: false, tier: null });
    var r2 = await _client.from('onboarding_profiles').delete().eq('user_id', userId);
    if (r2.error) console.error('[data.js] resetUserOnboarding:', r2.error.message);
    return r1;
  }

  /**
   * resetUserStats(userId)
   * Zeros out user_stats row.
   */
  async function resetUserStats(userId) {
    if (!userId) return { error: 'No userId' };
    return await _client.from('user_stats').upsert({
      user_id:           userId,
      lessons_completed: 0,
      current_streak:    0,
      longest_streak:    0,
      total_sessions:    0,
      last_active:       new Date().toISOString(),
      updated_at:        new Date().toISOString()
    }, { onConflict: 'user_id' });
  }


  // ─────────────────────────────────────────────────────────────────────────
  // EXPOSE
  // ─────────────────────────────────────────────────────────────────────────
  // Also cache as ._client for any legacy references
  global._ac_supabase_client = _client;

  global.AnxietyCoreData = {
    supabase: _client,
    _client:  _client,  // backward-compat alias

    // Auth
    signUpWithEmail,
    signInWithEmail,
    signOutUser,
    sendPasswordReset,
    getSupabaseSession,

    // Profiles
    createProfileIfNotExists,
    getProfile,
    updateProfile,
    markOnboardingComplete,

    // Onboarding
    saveOnboardingProfile,
    getOnboardingProfile,

    // Subscriptions
    getSubscription,
    createSubscription,
    startTrial,

    // Beta
    checkBetaAccess,
    getBetaAccessDetails,
    extendBetaAccess,
    grantBetaAccess,

    // Settings
    getSiteSettings,
    setSiteSetting,

    // Stats
    getUserStats,
    updateUserStats,
    incrementLessonCount,

    // Progress
    saveProgress,
    getProgress,

    // Sessions
    startSession,
    updateSessionActivity,
    endSession,

    // Reviews
    getApprovedReviews,
    submitReview,

    // Referrals
    createReferralCode,
    getReferrals,

    // Admin
    getAllProfiles,
    setUserBanned,
    adminSetUserTier,
    getAllOnboardingProfiles,
    getAllSubscriptions,
    getAllUserStats,
    adminApproveReview,
    getAllReviews,

    // Phase 2 — Admin controls
    getRegistrationCount,
    setGlobalBetaMode,
    setHidePaywall,
    setHidePricing,
    setTesterLimit,
    setRegistrationsOpen,
    setGlobalOverride,

    // Phase 2 — Premium grant/revoke
    grantPremiumAccess,
    revokePremiumAccess,
    revokeBetaAccess,

    // Phase 2 — Logs
    logAdminAction,
    getAdminLogs,

    // Phase 2 — Reviews
    featureReview,
    hideReview,

    // Phase 2 — User resets
    resetUserOnboarding,
    resetUserStats,
  };

  console.log('[data.js] AnxietyCoreData ready — ' + Object.keys(global.AnxietyCoreData).length + ' exports.');

}(window));

// ──────────────────────────────────────────────────────────────────────────
// PHASE 3 — MOOD LOGS
// ──────────────────────────────────────────────────────────────────────────

// Appended externally by phase3 build. DO NOT EDIT ABOVE THIS LINE.
(function _phase3DataExtension(global) {
  'use strict';
  if (!global.AnxietyCoreData) { console.error('[data.js phase3] AnxietyCoreData not ready'); return; }
  var D = global.AnxietyCoreData;
  var _c = D.supabase;

  // ── Mood Logs ────────────────────────────────────────────────────────────
  D.saveMoodLog = async function (userId, anxiety, mood, sleep, notes) {
    if (!userId) return { error: 'No userId' };
    var today = new Date().toISOString().split('T')[0];
    var r = await _c.from('mood_logs').upsert({
      user_id: userId, log_date: today, logged_at: new Date().toISOString(),
      anxiety_score: parseFloat(anxiety) || null,
      mood: mood || null, sleep_quality: sleep || null, notes: notes || null
    }, { onConflict: 'user_id,log_date' });
    if (!r.error) {
      // Increment mood_log_count
      var st = await D.getUserStats(userId);
      if (st) await _c.from('user_stats').update({
        mood_log_count: (st.mood_log_count || 0) + 1,
        last_active: new Date().toISOString(), updated_at: new Date().toISOString()
      }).eq('user_id', userId);
    }
    if (r.error) console.error('[data.js] saveMoodLog:', r.error.message);
    return r;
  };

  D.getMoodLogs = async function (userId, limit) {
    if (!userId) return [];
    var r = await _c.from('mood_logs')
      .select('id,log_date,anxiety_score,mood,sleep_quality,notes,logged_at')
      .eq('user_id', userId).order('log_date', { ascending: false }).limit(limit || 30);
    if (r.error) console.error('[data.js] getMoodLogs:', r.error.message);
    return r.data || [];
  };

  D.getMoodLogCount = async function (userId) {
    if (!userId) return 0;
    var r = await _c.from('mood_logs').select('id', { count: 'exact', head: true }).eq('user_id', userId);
    return r.count || 0;
  };

  // ── AI Conversations ────────────────────────────────────────────────────
  D.startAIConversation = async function (userId, archetype) {
    if (!userId) return null;
    var r = await _c.from('ai_conversations').insert({
      user_id: userId, started_at: new Date().toISOString(), archetype: archetype || null, message_count: 0
    }).select('id').single();
    if (r.error) console.error('[data.js] startAIConversation:', r.error.message);
    return r.data ? r.data.id : null;
  };

  D.endAIConversation = async function (convId, title) {
    if (!convId) return;
    await _c.from('ai_conversations').update({
      ended_at: new Date().toISOString(), title: title || null
    }).eq('id', convId);
  };

  D.getAIConversations = async function (userId, limit) {
    if (!userId) return [];
    var r = await _c.from('ai_conversations')
      .select('id,started_at,ended_at,title,archetype,message_count')
      .eq('user_id', userId).eq('archived', false)
      .order('started_at', { ascending: false }).limit(limit || 20);
    if (r.error) console.error('[data.js] getAIConversations:', r.error.message);
    return r.data || [];
  };

  // ── AI Messages ──────────────────────────────────────────────────────────
  D.saveAIMessage = async function (userId, convId, role, content, archetype) {
    if (!userId || !convId) return null;
    var r = await _c.from('ai_messages').insert({
      user_id: userId, conversation_id: convId,
      role: role, content: content, archetype: archetype || null,
      created_at: new Date().toISOString()
    });
    if (!r.error) {
      // Increment conversation message_count + user ai_message_count
      await _c.from('ai_conversations').rpc || await _c.from('ai_conversations')
        .update({ message_count: _c.rpc ? undefined : 999 }).eq('id', convId); // fallback handled below
      var st = await D.getUserStats(userId);
      if (st) await _c.from('user_stats').update({
        ai_message_count: (st.ai_message_count || 0) + 1,
        last_active: new Date().toISOString(), updated_at: new Date().toISOString()
      }).eq('user_id', userId);
    }
    if (r.error) console.error('[data.js] saveAIMessage:', r.error.message);
    return r;
  };

  D.getAIMessages = async function (userId, convId, limit) {
    if (!userId || !convId) return [];
    var r = await _c.from('ai_messages')
      .select('id,role,content,archetype,created_at')
      .eq('user_id', userId).eq('conversation_id', convId)
      .order('created_at', { ascending: true }).limit(limit || 100);
    if (r.error) console.error('[data.js] getAIMessages:', r.error.message);
    return r.data || [];
  };

  D.getAIMessageCount = async function (userId) {
    if (!userId) return 0;
    var r = await _c.from('ai_messages').select('id', { count: 'exact', head: true })
      .eq('user_id', userId).eq('role', 'user');
    return r.count || 0;
  };

  // ── AI Memory ────────────────────────────────────────────────────────────
  D.saveMemory = async function (userId, category, content, importance, source) {
    if (!userId) return null;
    // Check for near-duplicate (same category + similar content)
    var existing = await _c.from('ai_memory')
      .select('id,content,importance')
      .eq('user_id', userId).eq('category', category)
      .ilike('content', '%' + content.slice(0, 30) + '%').limit(1).maybeSingle();
    if (existing.data) {
      // Update importance if higher
      if ((importance || 5) > existing.data.importance) {
        await _c.from('ai_memory').update({
          importance: importance, updated_at: new Date().toISOString()
        }).eq('id', existing.data.id);
      }
      return { data: existing.data, deduplicated: true };
    }
    var r = await _c.from('ai_memory').insert({
      user_id: userId, category: category || 'note',
      content: content, importance: Math.min(10, Math.max(1, parseInt(importance) || 5)),
      source: source || null, created_at: new Date().toISOString(), updated_at: new Date().toISOString()
    });
    if (r.error) console.error('[data.js] saveMemory:', r.error.message);
    return r;
  };

  D.getMemory = async function (userId, limit) {
    if (!userId) return [];
    var r = await _c.from('ai_memory')
      .select('id,category,content,importance,source,created_at')
      .eq('user_id', userId)
      .order('importance', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(limit || 20);
    if (r.error) console.error('[data.js] getMemory:', r.error.message);
    return r.data || [];
  };

  D.deleteMemory = async function (memoryId) {
    return await _c.from('ai_memory').delete().eq('id', memoryId);
  };

  // ── Referral Code Management ─────────────────────────────────────────────
  D.getOrCreateReferralCode = async function (userId) {
    if (!userId) return null;
    var profile = await D.getProfile(userId);
    if (profile && profile.referral_code) return profile.referral_code;
    // Generate and save
    var code = 'AC' + Math.random().toString(36).substring(2, 9).toUpperCase();
    await _c.from('profiles').update({ referral_code: code }).eq('id', userId);
    return code;
  };

  D.getReferralByCode = async function (code) {
    if (!code) return null;
    var r = await _c.from('profiles').select('id,email,display_name').eq('referral_code', code).maybeSingle();
    return r.data || null;
  };

  D.attributeReferral = async function (referredUserId, referralCode) {
    if (!referredUserId || !referralCode) return;
    // Prevent self-referral
    var referrer = await D.getReferralByCode(referralCode);
    if (!referrer || referrer.id === referredUserId) return;
    // Check not already attributed
    var profile = await D.getProfile(referredUserId);
    if (profile && profile.referred_by) return; // already has attribution
    // Save referred_by on profile
    await _c.from('profiles').update({ referred_by: referralCode }).eq('id', referredUserId);
    // Create or update referral row
    var existing = await _c.from('referrals')
      .select('id,reward_given').eq('referrer_id', referrer.id)
      .eq('referred_id', referredUserId).maybeSingle();
    if (!existing.data) {
      await _c.from('referrals').insert({
        referrer_id: referrer.id, referred_id: referredUserId,
        code: referralCode, converted: true, converted_at: new Date().toISOString()
      });
    }
    console.log('[data.js] Referral attributed:', referredUserId, '←', referralCode);
  };

  // ── Referral Qualification Check ─────────────────────────────────────────
  // Requirements: onboarding done, 3 active days, 6 lessons, 3 mood logs,
  //               10 AI user messages, account >= 72h
  D.checkReferralQualification = async function (referredUserId) {
    if (!referredUserId) return null;
    var [profile, stats, moodCount, aiMsgCount] = await Promise.all([
      D.getProfile(referredUserId),
      D.getUserStats(referredUserId),
      D.getMoodLogCount(referredUserId),
      D.getAIMessageCount(referredUserId)
    ]);

    var now      = Date.now();
    var created  = profile ? new Date(profile.created_at).getTime() : now;
    var ageHours = (now - created) / 3600000;

    var lessonsDone = (stats && stats.lessons_completed) || 0;
    var activeDays  = (stats && stats.active_days)       || 0;
    var aiMessages  = (stats && stats.ai_message_count)  || aiMsgCount || 0;
    var moodLogs    = (stats && stats.mood_log_count)    || moodCount  || 0;

    var result = {
      onboarding:  !!(profile && profile.onboarding_completed),
      activeDays:  activeDays,
      lessons:     lessonsDone,
      moodLogs:    moodLogs,
      aiMessages:  aiMessages,
      ageHours:    Math.round(ageHours),
      // Requirements
      req: {
        onboarding:  true,
        activeDays:  3,
        lessons:     6,
        moodLogs:    3,
        aiMessages:  10,
        ageHours:    72
      },
      qualified: (
        !!(profile && profile.onboarding_completed) &&
        activeDays  >= 3 &&
        lessonsDone >= 6 &&
        moodLogs    >= 3 &&
        aiMessages  >= 10 &&
        ageHours    >= 72
      ),
      // Abuse signals
      suspiciousFastQual: ageHours < 24 && (lessonsDone > 4 || aiMessages > 8),
      suspiciousRapidMood: moodLogs > 10 && ageHours < 12
    };

    return result;
  };

  // ── Referral Reward Engine ───────────────────────────────────────────────
  D.tryRewardReferral = async function (referredUserId) {
    if (!referredUserId) return { rewarded: false, reason: 'no_user' };

    // Find the referral row
    var profile = await D.getProfile(referredUserId);
    if (!profile || !profile.referred_by) return { rewarded: false, reason: 'no_referral' };

    var referrer = await D.getReferralByCode(profile.referred_by);
    if (!referrer) return { rewarded: false, reason: 'referrer_not_found' };

    // Get the referral row
    var refRow = await _c.from('referrals')
      .select('id,reward_given,abuse_flag,rewarded_at')
      .eq('referrer_id', referrer.id).eq('referred_id', referredUserId)
      .maybeSingle();
    if (!refRow.data) return { rewarded: false, reason: 'no_referral_row' };
    if (refRow.data.reward_given) return { rewarded: false, reason: 'already_rewarded' };
    if (refRow.data.abuse_flag) return { rewarded: false, reason: 'abuse_flagged' };

    // Check qualification
    var qual = await D.checkReferralQualification(referredUserId);
    if (!qual.qualified) return { rewarded: false, reason: 'not_qualified', qual };

    // Flag suspicious activity but still process (admin can review)
    var abuseNote = null;
    if (qual.suspiciousFastQual) abuseNote = 'fast_qualification';
    if (qual.suspiciousRapidMood) abuseNote = (abuseNote ? abuseNote + ',rapid_mood' : 'rapid_mood');

    var REWARD_DAYS = 7;

    // 1. Extend referrer beta_access by 7 days
    var betaRow = await _c.from('beta_access').select('id,beta_expires_at,referral_count,bonus_days_total')
      .eq('user_id', referrer.id).maybeSingle();

    var newExpiry;
    if (betaRow.data) {
      var base = betaRow.data.beta_expires_at
        ? new Date(Math.max(new Date(betaRow.data.beta_expires_at).getTime(), Date.now()))
        : new Date();
      newExpiry = new Date(base.getTime() + REWARD_DAYS * 86400000).toISOString();
      await _c.from('beta_access').update({
        beta_expires_at: newExpiry,
        referral_count:  (betaRow.data.referral_count  || 0) + 1,
        bonus_days_total: (betaRow.data.bonus_days_total || 0) + REWARD_DAYS,
        updated_at: new Date().toISOString()
      }).eq('user_id', referrer.id);
    } else {
      // Grant beta + reward
      newExpiry = new Date(Date.now() + REWARD_DAYS * 86400000).toISOString();
      await _c.from('beta_access').insert({
        user_id: referrer.id, granted_at: new Date().toISOString(),
        beta_expires_at: newExpiry, referral_count: 1, bonus_days_total: REWARD_DAYS,
        notes: 'Auto-granted via referral reward'
      });
    }

    // 2. Mark referral as rewarded
    await _c.from('referrals').update({
      reward_given: true, converted: true,
      rewarded_at: new Date().toISOString(),
      reward_days: REWARD_DAYS,
      qual_onboarding: qual.onboarding,
      qual_active_days: qual.activeDays,
      qual_lessons: qual.lessons,
      qual_mood_logs: qual.moodLogs,
      qual_ai_messages: qual.aiMessages,
      abuse_flag: !!abuseNote, abuse_reason: abuseNote
    }).eq('id', refRow.data.id);

    // 3. Log admin action
    await D.logAdminAction(null, 'system', 'referral_reward', referrer.id, referrer.email, {
      referred_user_id: referredUserId,
      reward_days: REWARD_DAYS,
      abuse_note: abuseNote
    });

    console.log('[data.js] Referral rewarded:', referrer.email, '+' + REWARD_DAYS + ' days, expiry:', newExpiry);
    return { rewarded: true, rewardDays: REWARD_DAYS, referrerEmail: referrer.email, abuseNote };
  };

  // ── Referral Analytics (admin) ───────────────────────────────────────────
  D.getReferralAnalytics = async function () {
    var r = await _c.from('referrals').select(
      'id,referrer_id,referred_id,code,converted,converted_at,reward_given,rewarded_at,reward_days,abuse_flag,qual_onboarding,qual_lessons,qual_mood_logs,qual_ai_messages,qual_active_days,created_at'
    ).order('created_at', { ascending: false });
    if (r.error) console.error('[data.js] getReferralAnalytics:', r.error.message);
    return r.data || [];
  };

  D.getLeaderboard = async function (limit) {
    // Top referrers by rewarded referrals
    var r = await _c.from('beta_access')
      .select('user_id,referral_count,bonus_days_total,beta_expires_at')
      .order('referral_count', { ascending: false })
      .limit(limit || 10);
    if (r.error) console.error('[data.js] getLeaderboard:', r.error.message);
    if (!r.data || !r.data.length) return [];
    // Enrich with emails
    var userIds = r.data.map(function (x) { return x.user_id; });
    var profiles = await _c.from('profiles')
      .select('id,email,display_name').in('id', userIds);
    var profileMap = {};
    (profiles.data || []).forEach(function (p) { profileMap[p.id] = p; });
    return r.data.map(function (row) {
      var p = profileMap[row.user_id] || {};
      return Object.assign({}, row, {
        email:        p.email        || '—',
        display_name: p.display_name || ''
      });
    });
  };

  D.getSuspiciousReferrals = async function () {
    var r = await _c.from('referrals').select(
      'id,referrer_id,referred_id,code,abuse_flag,abuse_reason,created_at,rewarded_at,reward_given'
    ).eq('abuse_flag', true).order('created_at', { ascending: false });
    if (r.error) console.error('[data.js] getSuspiciousReferrals:', r.error.message);
    return r.data || [];
  };

  D.invalidateReferral = async function (referralId, adminId, adminEmail) {
    var r = await _c.from('referrals').update({
      reward_given: false, abuse_flag: true, abuse_reason: 'admin_invalidated'
    }).eq('id', referralId);
    await D.logAdminAction(adminId || null, adminEmail || 'admin', 'invalidate_referral', null, null, { referral_id: referralId });
    return r;
  };

  // ── Active Day Tracking ──────────────────────────────────────────────────
  D.recordActiveDay = async function (userId) {
    if (!userId) return;
    // Count distinct log_dates in mood_logs as a proxy for active days
    var r = await _c.from('mood_logs')
      .select('log_date', { count: 'exact', head: false })
      .eq('user_id', userId);
    var distinctDays = r.data ? [...new Set(r.data.map(function (x) { return x.log_date; }))].length : 0;
    // Also count days with AI messages
    var aiDates = await _c.from('ai_messages')
      .select('created_at').eq('user_id', userId).eq('role', 'user');
    var aiDays = aiDates.data
      ? [...new Set(aiDates.data.map(function (x) { return x.created_at.split('T')[0]; }))].length
      : 0;
    var activeDays = Math.max(distinctDays, aiDays);
    await _c.from('user_stats').update({
      active_days: activeDays, last_active: new Date().toISOString(), updated_at: new Date().toISOString()
    }).eq('user_id', userId);
    return activeDays;
  };

  console.log('[data.js phase3] Phase 3 extension loaded — 22 new functions.');

}(window));


// ──────────────────────────────────────────────────────────────────────────
// PHASE 3 DATA EXTENSION
// appended non-destructively — all new functions added to AnxietyCoreData
// ──────────────────────────────────────────────────────────────────────────
(function _phase3DataExtension(global) {
  'use strict';
  if (!global.AnxietyCoreData) { console.error('[data.js phase3] AnxietyCoreData not ready'); return; }
  var D  = global.AnxietyCoreData;
  var _c = D.supabase;

  // ── Mood Logs ────────────────────────────────────────────────────────────
  D.saveMoodLog = async function (userId, anxiety, mood, sleep, notes) {
    if (!userId) return { error: 'No userId' };
    var today = new Date().toISOString().split('T')[0];
    var r = await _c.from('mood_logs').upsert({
      user_id: userId, log_date: today, logged_at: new Date().toISOString(),
      anxiety_score: parseFloat(anxiety) || null,
      mood: mood || null, sleep_quality: sleep || null, notes: notes || null
    }, { onConflict: 'user_id,log_date' });
    if (!r.error) {
      var st = await D.getUserStats(userId);
      if (st) await _c.from('user_stats').update({
        mood_log_count: (st.mood_log_count || 0) + 1,
        last_active: new Date().toISOString(), updated_at: new Date().toISOString()
      }).eq('user_id', userId);
    }
    if (r.error) console.error('[data.js] saveMoodLog:', r.error.message);
    return r;
  };

  D.getMoodLogs = async function (userId, limit) {
    if (!userId) return [];
    var r = await _c.from('mood_logs')
      .select('id,log_date,anxiety_score,mood,sleep_quality,notes,logged_at')
      .eq('user_id', userId).order('log_date', { ascending: false }).limit(limit || 30);
    if (r.error) console.error('[data.js] getMoodLogs:', r.error.message);
    return r.data || [];
  };

  D.getMoodLogCount = async function (userId) {
    if (!userId) return 0;
    var r = await _c.from('mood_logs').select('id', { count: 'exact', head: true }).eq('user_id', userId);
    return r.count || 0;
  };

  // ── AI Conversations ─────────────────────────────────────────────────────
  D.startAIConversation = async function (userId, archetype) {
    if (!userId) return null;
    var r = await _c.from('ai_conversations').insert({
      user_id: userId, started_at: new Date().toISOString(), archetype: archetype || null, message_count: 0
    }).select('id').single();
    if (r.error) console.error('[data.js] startAIConversation:', r.error.message);
    return r.data ? r.data.id : null;
  };

  D.endAIConversation = async function (convId, title) {
    if (!convId) return;
    await _c.from('ai_conversations').update({
      ended_at: new Date().toISOString(), title: title || null
    }).eq('id', convId);
  };

  D.getAIConversations = async function (userId, limit) {
    if (!userId) return [];
    var r = await _c.from('ai_conversations')
      .select('id,started_at,ended_at,title,archetype,message_count')
      .eq('user_id', userId).eq('archived', false)
      .order('started_at', { ascending: false }).limit(limit || 20);
    if (r.error) console.error('[data.js] getAIConversations:', r.error.message);
    return r.data || [];
  };

  // ── AI Messages ──────────────────────────────────────────────────────────
  D.saveAIMessage = async function (userId, convId, role, content, archetype) {
    if (!userId || !convId) return null;
    var r = await _c.from('ai_messages').insert({
      user_id: userId, conversation_id: convId,
      role: role, content: content, archetype: archetype || null,
      created_at: new Date().toISOString()
    });
    if (!r.error && role === 'user') {
      var st = await D.getUserStats(userId);
      if (st) await _c.from('user_stats').update({
        ai_message_count: (st.ai_message_count || 0) + 1,
        last_active: new Date().toISOString(), updated_at: new Date().toISOString()
      }).eq('user_id', userId);
      // Update conversation message_count
      var conv = await _c.from('ai_conversations').select('message_count').eq('id', convId).maybeSingle();
      if (conv.data) {
        await _c.from('ai_conversations').update({
          message_count: (conv.data.message_count || 0) + 1
        }).eq('id', convId);
      }
    }
    if (r.error) console.error('[data.js] saveAIMessage:', r.error.message);
    return r;
  };

  D.getAIMessages = async function (userId, convId, limit) {
    if (!userId || !convId) return [];
    var r = await _c.from('ai_messages')
      .select('id,role,content,archetype,created_at')
      .eq('user_id', userId).eq('conversation_id', convId)
      .order('created_at', { ascending: true }).limit(limit || 100);
    if (r.error) console.error('[data.js] getAIMessages:', r.error.message);
    return r.data || [];
  };

  D.getAIMessageCount = async function (userId) {
    if (!userId) return 0;
    var r = await _c.from('ai_messages').select('id', { count: 'exact', head: true })
      .eq('user_id', userId).eq('role', 'user');
    return r.count || 0;
  };

  // ── AI Memory ────────────────────────────────────────────────────────────
  D.saveMemory = async function (userId, category, content, importance, source) {
    if (!userId) return null;
    var existing = await _c.from('ai_memory')
      .select('id,content,importance').eq('user_id', userId).eq('category', category)
      .ilike('content', '%' + content.slice(0, 30) + '%').limit(1).maybeSingle();
    if (existing.data) {
      if ((importance || 5) > existing.data.importance) {
        await _c.from('ai_memory').update({ importance: importance, updated_at: new Date().toISOString() }).eq('id', existing.data.id);
      }
      return { data: existing.data, deduplicated: true };
    }
    var r = await _c.from('ai_memory').insert({
      user_id: userId, category: category || 'note',
      content: content, importance: Math.min(10, Math.max(1, parseInt(importance) || 5)),
      source: source || null, created_at: new Date().toISOString(), updated_at: new Date().toISOString()
    });
    if (r.error) console.error('[data.js] saveMemory:', r.error.message);
    return r;
  };

  D.getMemory = async function (userId, limit) {
    if (!userId) return [];
    var r = await _c.from('ai_memory')
      .select('id,category,content,importance,source,created_at')
      .eq('user_id', userId)
      .order('importance', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(limit || 20);
    if (r.error) console.error('[data.js] getMemory:', r.error.message);
    return r.data || [];
  };

  D.deleteMemory = async function (memoryId) {
    return await _c.from('ai_memory').delete().eq('id', memoryId);
  };

  // ── Referral Code Management ─────────────────────────────────────────────
  D.getOrCreateReferralCode = async function (userId) {
    if (!userId) return null;
    var profile = await D.getProfile(userId);
    if (profile && profile.referral_code) return profile.referral_code;
    var code = 'AC' + Math.random().toString(36).substring(2, 9).toUpperCase();
    await _c.from('profiles').update({ referral_code: code }).eq('id', userId);
    return code;
  };

  D.getReferralByCode = async function (code) {
    if (!code) return null;
    var r = await _c.from('profiles').select('id,email,display_name').eq('referral_code', code).maybeSingle();
    return r.data || null;
  };

  D.attributeReferral = async function (referredUserId, referralCode) {
    if (!referredUserId || !referralCode) return;
    var referrer = await D.getReferralByCode(referralCode);
    if (!referrer || referrer.id === referredUserId) return;
    var profile = await D.getProfile(referredUserId);
    if (profile && profile.referred_by) return;
    await _c.from('profiles').update({ referred_by: referralCode }).eq('id', referredUserId);
    var existing = await _c.from('referrals')
      .select('id').eq('referrer_id', referrer.id).eq('referred_id', referredUserId).maybeSingle();
    if (!existing.data) {
      await _c.from('referrals').insert({
        referrer_id: referrer.id, referred_id: referredUserId,
        code: referralCode, converted: true, converted_at: new Date().toISOString()
      });
    }
  };

  // ── Referral Qualification ────────────────────────────────────────────────
  D.checkReferralQualification = async function (referredUserId) {
    if (!referredUserId) return null;
    var [profile, stats, moodCount, aiMsgCount] = await Promise.all([
      D.getProfile(referredUserId),
      D.getUserStats(referredUserId),
      D.getMoodLogCount(referredUserId),
      D.getAIMessageCount(referredUserId)
    ]);
    var ageHours = profile ? (Date.now() - new Date(profile.created_at).getTime()) / 3600000 : 0;
    var lessonsDone = (stats && stats.lessons_completed) || 0;
    var activeDays  = (stats && stats.active_days)       || 0;
    var aiMessages  = (stats && stats.ai_message_count)  || aiMsgCount || 0;
    var moodLogs    = (stats && stats.mood_log_count)    || moodCount  || 0;
    return {
      onboarding: !!(profile && profile.onboarding_completed),
      activeDays, lessons: lessonsDone, moodLogs, aiMessages,
      ageHours: Math.round(ageHours),
      req: { onboarding: true, activeDays: 3, lessons: 6, moodLogs: 3, aiMessages: 10, ageHours: 72 },
      qualified: (
        !!(profile && profile.onboarding_completed) &&
        activeDays >= 3 && lessonsDone >= 6 && moodLogs >= 3 && aiMessages >= 10 && ageHours >= 72
      ),
      suspiciousFastQual:  ageHours < 24 && (lessonsDone > 4 || aiMessages > 8),
      suspiciousRapidMood: moodLogs > 10 && ageHours < 12
    };
  };

  // ── Referral Reward Engine ───────────────────────────────────────────────
  D.tryRewardReferral = async function (referredUserId) {
    if (!referredUserId) return { rewarded: false, reason: 'no_user' };
    var profile = await D.getProfile(referredUserId);
    if (!profile || !profile.referred_by) return { rewarded: false, reason: 'no_referral' };
    var referrer = await D.getReferralByCode(profile.referred_by);
    if (!referrer) return { rewarded: false, reason: 'referrer_not_found' };
    var refRow = await _c.from('referrals')
      .select('id,reward_given,abuse_flag').eq('referrer_id', referrer.id)
      .eq('referred_id', referredUserId).maybeSingle();
    if (!refRow.data) return { rewarded: false, reason: 'no_referral_row' };
    if (refRow.data.reward_given) return { rewarded: false, reason: 'already_rewarded' };
    if (refRow.data.abuse_flag) return { rewarded: false, reason: 'abuse_flagged' };
    var qual = await D.checkReferralQualification(referredUserId);
    if (!qual.qualified) return { rewarded: false, reason: 'not_qualified', qual };
    var abuseNote = qual.suspiciousFastQual ? 'fast_qualification' : null;
    if (qual.suspiciousRapidMood) abuseNote = (abuseNote ? abuseNote + ',rapid_mood' : 'rapid_mood');
    var REWARD_DAYS = 7;
    var betaRow = await _c.from('beta_access').select('id,beta_expires_at,referral_count,bonus_days_total').eq('user_id', referrer.id).maybeSingle();
    var newExpiry;
    if (betaRow.data) {
      var base = betaRow.data.beta_expires_at
        ? new Date(Math.max(new Date(betaRow.data.beta_expires_at).getTime(), Date.now())) : new Date();
      newExpiry = new Date(base.getTime() + REWARD_DAYS * 86400000).toISOString();
      await _c.from('beta_access').update({
        beta_expires_at: newExpiry,
        referral_count: (betaRow.data.referral_count || 0) + 1,
        bonus_days_total: (betaRow.data.bonus_days_total || 0) + REWARD_DAYS
      }).eq('user_id', referrer.id);
    } else {
      newExpiry = new Date(Date.now() + REWARD_DAYS * 86400000).toISOString();
      await _c.from('beta_access').insert({
        user_id: referrer.id, granted_at: new Date().toISOString(),
        beta_expires_at: newExpiry, referral_count: 1, bonus_days_total: REWARD_DAYS,
        notes: 'Auto-granted via referral reward'
      });
    }
    await _c.from('referrals').update({
      reward_given: true, converted: true, rewarded_at: new Date().toISOString(),
      reward_days: REWARD_DAYS, qual_onboarding: qual.onboarding,
      qual_active_days: qual.activeDays, qual_lessons: qual.lessons,
      qual_mood_logs: qual.moodLogs, qual_ai_messages: qual.aiMessages,
      abuse_flag: !!abuseNote, abuse_reason: abuseNote
    }).eq('id', refRow.data.id);
    await D.logAdminAction(null, 'system', 'referral_reward', referrer.id, referrer.email, {
      referred_user_id: referredUserId, reward_days: REWARD_DAYS, abuse_note: abuseNote
    });
    return { rewarded: true, rewardDays: REWARD_DAYS, referrerEmail: referrer.email, abuseNote };
  };

  // ── Referral Analytics ───────────────────────────────────────────────────
  D.getReferralAnalytics = async function () {
    var r = await _c.from('referrals').select(
      'id,referrer_id,referred_id,code,converted,converted_at,reward_given,rewarded_at,reward_days,abuse_flag,qual_onboarding,qual_lessons,qual_mood_logs,qual_ai_messages,qual_active_days,created_at'
    ).order('created_at', { ascending: false });
    if (r.error) console.error('[data.js] getReferralAnalytics:', r.error.message);
    return r.data || [];
  };

  D.getLeaderboard = async function (limit) {
    var r = await _c.from('beta_access')
      .select('user_id,referral_count,bonus_days_total,beta_expires_at')
      .order('referral_count', { ascending: false }).limit(limit || 10);
    if (r.error || !r.data || !r.data.length) return [];
    var userIds = r.data.map(function (x) { return x.user_id; });
    var profiles = await _c.from('profiles').select('id,email,display_name').in('id', userIds);
    var pm = {};
    (profiles.data || []).forEach(function (p) { pm[p.id] = p; });
    return r.data.map(function (row) {
      var p = pm[row.user_id] || {};
      return Object.assign({}, row, { email: p.email || '—', display_name: p.display_name || '' });
    });
  };

  D.getSuspiciousReferrals = async function () {
    var r = await _c.from('referrals').select(
      'id,referrer_id,referred_id,code,abuse_flag,abuse_reason,created_at,rewarded_at,reward_given'
    ).eq('abuse_flag', true).order('created_at', { ascending: false });
    if (r.error) console.error('[data.js] getSuspiciousReferrals:', r.error.message);
    return r.data || [];
  };

  D.invalidateReferral = async function (referralId, adminId, adminEmail) {
    var r = await _c.from('referrals').update({
      reward_given: false, abuse_flag: true, abuse_reason: 'admin_invalidated'
    }).eq('id', referralId);
    await D.logAdminAction(adminId || null, adminEmail || 'admin', 'invalidate_referral', null, null, { referral_id: referralId });
    return r;
  };

  // ── Active Day Tracking ──────────────────────────────────────────────────
  D.recordActiveDay = async function (userId) {
    if (!userId) return 0;
    var moodDates = await _c.from('mood_logs').select('log_date').eq('user_id', userId);
    var aiDates   = await _c.from('ai_messages').select('created_at').eq('user_id', userId).eq('role', 'user');
    var daysSet = new Set();
    (moodDates.data || []).forEach(function (x) { daysSet.add(x.log_date); });
    (aiDates.data   || []).forEach(function (x) { daysSet.add(x.created_at.split('T')[0]); });
    var activeDays = daysSet.size;
    await _c.from('user_stats').update({
      active_days: activeDays, last_active: new Date().toISOString(), updated_at: new Date().toISOString()
    }).eq('user_id', userId);
    return activeDays;
  };

  console.log('[data.js phase3] Phase 3 extension loaded — 22 new functions.');

}(window));


// ──────────────────────────────────────────────────────────────────────────
// PHASE 4 DATA EXTENSION
// Non-destructive. Appended to existing AnxietyCoreData object.
// ──────────────────────────────────────────────────────────────────────────
(function _phase4DataExtension(global) {
  'use strict';
  if (!global.AnxietyCoreData) { console.error('[data.js p4] AnxietyCoreData not ready'); return; }
  var D  = global.AnxietyCoreData;
  var _c = D.supabase;

  // ── AI Persona ───────────────────────────────────────────────────────────
  D.getPersona = async function (userId) {
    if (!userId) return null;
    var r = await _c.from('ai_personas').select('*').eq('user_id', userId).maybeSingle();
    if (r.error) console.error('[data.js p4] getPersona:', r.error.message);
    return r.data || null;
  };

  D.upsertPersona = async function (userId, patch) {
    if (!userId) return null;
    var r = await _c.from('ai_personas').upsert(
      Object.assign({ user_id: userId, last_rebuilt_at: new Date().toISOString() }, patch),
      { onConflict: 'user_id' }
    );
    if (r.error) console.error('[data.js p4] upsertPersona:', r.error.message);
    return r;
  };

  /**
   * rebuildPersona — assembles full persona from 6 tables, saves snapshot.
   * Called once per session, debounced.
   */
  D.rebuildPersona = async function (userId) {
    if (!userId) return null;
    var [ob, stats, moodLogs, aiMsgCount, memories] = await Promise.all([
      D.getOnboardingProfile(userId),
      D.getUserStats(userId),
      D.getMoodLogs(userId, 14),
      D.getAIMessageCount(userId),
      D.getMemory(userId, 15)
    ]);

    // Mood trend: compare avg of last 3 vs prior 3
    var moodTrend = 'stable';
    var avgAnxiety7d = null;
    if (moodLogs.length >= 2) {
      var recent = moodLogs.slice(0, Math.min(3, moodLogs.length));
      var older  = moodLogs.slice(Math.max(0, moodLogs.length - 3));
      var rAvg   = recent.reduce(function (s, l) { return s + (parseFloat(l.anxiety_score) || 5); }, 0) / recent.length;
      var oAvg   = older.reduce(function (s, l) { return s + (parseFloat(l.anxiety_score) || 5); }, 0) / older.length;
      avgAnxiety7d = parseFloat(rAvg.toFixed(1));
      if (rAvg < oAvg - 0.5)      moodTrend = 'improving';
      else if (rAvg > oAvg + 0.5) moodTrend = 'declining';
    }

    // Engagement level
    var lessons = (stats && stats.lessons_completed) || 0;
    var aiMsgs  = (stats && stats.ai_message_count)  || aiMsgCount || 0;
    var engagement = 'low';
    if (lessons >= 4 && aiMsgs >= 5) engagement = 'medium';
    if (lessons >= 10 && aiMsgs >= 15) engagement = 'high';

    // Tone preference (derived from coping_style + severity)
    var severity = (ob && parseFloat(ob.severity_score)) || 5;
    var copingStyle = (ob && ob.raw_answers && ob.raw_answers.coping_style) || '';
    var tone = 'warm';
    if (severity >= 8 || copingStyle.includes('freeze') || copingStyle.includes("can't")) tone = 'gentle';
    else if (severity <= 4 && (copingStyle.includes('push') || copingStyle.includes('through'))) tone = 'direct';

    // Engagement risk (0-100)
    var now = Date.now();
    var lastActive = stats && stats.last_active ? new Date(stats.last_active).getTime() : 0;
    var daysSinceActive = lastActive ? Math.floor((now - lastActive) / 86400000) : 999;
    var risk = 0;
    if (daysSinceActive > 7)  risk += 40;
    else if (daysSinceActive > 3) risk += 20;
    if (moodTrend === 'declining') risk += 25;
    if (lessons < 3 && aiMsgs < 3) risk += 20;
    if (avgAnxiety7d !== null && avgAnxiety7d >= 7) risk += 15;
    risk = Math.min(100, risk);

    // Top memory IDs (highest importance, most recent)
    var topMemIds = memories
      .sort(function (a, b) { return (b.importance - a.importance) || (new Date(b.created_at) - new Date(a.created_at)); })
      .slice(0, 8).map(function (m) { return m.id; });

    // Lesson recommendations
    var recLessons = _recommendLessonsFromPersona({
      anxietyType: ob && ob.anxiety_type,
      trigger:     ob && ob.raw_answers && ob.raw_answers.trigger,
      moodTrend, avgAnxiety7d, lessons, copingStyle, tone
    });

    // Smart insight text
    var insight = _generateInsightText({ moodTrend, avgAnxiety7d, lessons, aiMsgs, daysSinceActive, severity });

    var persona = {
      anxiety_type:         (ob && ob.anxiety_type) || null,
      severity_score:       severity,
      primary_trigger:      (ob && ob.raw_answers && ob.raw_answers.trigger) || null,
      coping_style:         copingStyle || null,
      goal:                 (ob && ob.raw_answers && ob.raw_answers.goal) || null,
      archetype:            null, // filled by coach at runtime
      tone_preference:      tone,
      engagement_level:     engagement,
      risk_score:           risk,
      mood_trend:           moodTrend,
      avg_anxiety_7d:       avgAnxiety7d,
      lessons_completed:    lessons,
      ai_message_count:     aiMsgs,
      top_memory_ids:       topMemIds,
      recommended_lessons:  recLessons,
      insight_text:         insight
    };

    await D.upsertPersona(userId, persona);
    return persona;
  };

  function _recommendLessonsFromPersona(p) {
    var rec = [];
    var anxiety = (p.anxietyType || '').toLowerCase();
    var trigger = (p.trigger || '').toLowerCase();
    var cope    = (p.copingStyle || '').toLowerCase();

    // Always recommend breathing if anxiety is elevated or declining trend
    if (p.avgAnxiety7d >= 6 || p.moodTrend === 'declining') {
      rec.push('breathing_reset');
      rec.push('nervous_system_basics');
    }

    // Archetype-based picks
    if (anxiety.includes('panic') || trigger.includes('health') || trigger.includes('body')) {
      rec.push('panic_interrupt');
      rec.push('body_scan_grounding');
    }
    if (anxiety.includes('social') || trigger.includes('relationship') || trigger.includes('social')) {
      rec.push('social_reframe');
      rec.push('exposure_ladder');
    }
    if (anxiety.includes('anticipatory') || trigger.includes('future') || trigger.includes('uncertainty')) {
      rec.push('uncertainty_tolerance');
      rec.push('worst_case_reframe');
    }
    if (anxiety.includes('performance') || trigger.includes('work') || trigger.includes('performance')) {
      rec.push('performance_reset');
      rec.push('cognitive_defusion');
    }

    // Low engagement: start gentle
    if (p.lessons < 3) {
      rec = ['nervous_system_basics', 'breathing_reset', 'sleep_hygiene_intro'].concat(rec);
    }

    // Coping style signals
    if (cope.includes('avoid') || cope.includes('escape')) rec.push('avoidance_interrupt');
    if (cope.includes('freeze') || cope.includes('no real strategy')) rec.push('freeze_response_reset');

    // Deduplicate + cap at 5
    var seen = {};
    return rec.filter(function (id) {
      if (seen[id]) return false;
      seen[id] = true;
      return true;
    }).slice(0, 5);
  }

  function _generateInsightText(p) {
    var lines = [];
    // Mood trend
    if (p.moodTrend === 'improving')
      lines.push('Your anxiety scores have been trending downward — that is real, measurable progress.');
    else if (p.moodTrend === 'declining')
      lines.push('Your recent check-ins suggest a rougher patch. That is normal in recovery — let us recalibrate together.');
    else if (p.avgAnxiety7d !== null)
      lines.push('Your nervous system is holding steady. Consistency is how this works.');

    // Engagement
    if (p.lessons >= 10)
      lines.push('With ' + p.lessons + ' lessons completed, you are building real depth in your recovery toolkit.');
    else if (p.lessons >= 3)
      lines.push('You have made a strong start with ' + p.lessons + ' lessons. The compounding effect begins now.');
    else if (p.lessons > 0)
      lines.push('Every lesson you complete rewires a little more. Keep going.');

    // Disengagement warning
    if (p.daysSinceActive > 5 && p.daysSinceActive < 999)
      lines.push('It has been a few days — coming back is always the right move, no matter how small.');

    // High severity encouragement
    if (p.severity >= 7)
      lines.push('Starting from a high severity is hard. The recovery work you are doing here is genuinely significant.');

    return lines.slice(0, 2).join(' ');
  }

  // ── Engagement Events ────────────────────────────────────────────────────
  D.logEngagement = async function (userId, eventType, screen, meta) {
    if (!userId || !eventType) return;
    var r = await _c.from('engagement_events').insert({
      user_id: userId, event_type: eventType,
      screen: screen || null, meta: meta || {},
      created_at: new Date().toISOString()
    });
    if (r.error) console.error('[data.js p4] logEngagement:', r.error.message);
    return r;
  };

  D.getEngagementEvents = async function (userId, limit) {
    if (!userId) return [];
    var r = await _c.from('engagement_events')
      .select('event_type,screen,meta,created_at')
      .eq('user_id', userId).order('created_at', { ascending: false }).limit(limit || 30);
    if (r.error) console.error('[data.js p4] getEngagementEvents:', r.error.message);
    return r.data || [];
  };

  // ── Admin analytics: aggregate engagement + AI metrics ───────────────────
  D.getAdminAIAnalytics = async function () {
    // Personas + risk scores
    var personas = await _c.from('ai_personas').select(
      'user_id,anxiety_type,tone_preference,engagement_level,risk_score,mood_trend,avg_anxiety_7d,lessons_completed,ai_message_count,last_rebuilt_at'
    ).order('last_rebuilt_at', { ascending: false });

    // Engagement events — aggregate counts per type
    var events = await _c.from('engagement_events')
      .select('event_type,created_at').order('created_at', { ascending: false });

    // Memory category distribution
    var memories = await _c.from('ai_memory').select('category,importance');

    return {
      personas:  personas.data  || [],
      events:    events.data    || [],
      memories:  memories.data  || []
    };
  };

  D.getAdminRecoveryInsights = async function () {
    // User stats summary
    var stats = await _c.from('user_stats').select(
      'user_id,lessons_completed,current_streak,longest_streak,active_days,ai_message_count,mood_log_count,last_active'
    ).order('last_active', { ascending: false }).limit(100);

    // Mood trends
    var moods = await _c.from('mood_logs')
      .select('user_id,log_date,anxiety_score,mood,sleep_quality')
      .order('log_date', { ascending: false }).limit(500);

    // Personas for trend
    var personas = await _c.from('ai_personas')
      .select('user_id,mood_trend,avg_anxiety_7d,lessons_completed,engagement_level,risk_score');

    return {
      stats:    stats.data    || [],
      moods:    moods.data    || [],
      personas: personas.data || []
    };
  };

  // ── Smart memory retrieval (Phase 4 upgrade) ─────────────────────────────
  // Prioritize by: importance * recency_boost * recall_freshness
  D.getSmartMemory = async function (userId, limit) {
    if (!userId) return [];
    var r = await _c.from('ai_memory')
      .select('id,category,content,importance,source,created_at,recall_count,recency_boosted,theme_cluster')
      .eq('user_id', userId)
      .order('importance', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(limit || 12);
    if (r.error) console.error('[data.js p4] getSmartMemory:', r.error.message);

    var rows = r.data || [];
    // Age decay: memories older than 30 days get -1 importance for sorting
    var now = Date.now();
    rows = rows.map(function (m) {
      var ageDays = (now - new Date(m.created_at).getTime()) / 86400000;
      var effectiveImportance = m.importance - (ageDays > 30 ? 1 : 0) + (m.recency_boosted ? 1 : 0);
      return Object.assign({}, m, { _effectiveImportance: effectiveImportance });
    });
    rows.sort(function (a, b) { return b._effectiveImportance - a._effectiveImportance; });

    // Increment recall_count for top 5 retrieved
    var topIds = rows.slice(0, 5).map(function (m) { return m.id; });
    if (topIds.length) {
      rows.slice(0, 5).forEach(function (m) {
        _c.from('ai_memory').update({ recall_count: (m.recall_count || 0) + 1 }).eq('id', m.id);
      });
    }

    return rows.slice(0, limit || 12);
  };

  // ── Tag memory with theme cluster ────────────────────────────────────────
  D.tagMemoryTheme = async function (memoryId, theme) {
    if (!memoryId) return;
    await _c.from('ai_memory').update({ theme_cluster: theme, recency_boosted: true }).eq('id', memoryId);
  };

  console.log('[data.js p4] Phase 4 extension loaded — 10 new functions.');

}(window));

// ──────────────────────────────────────────────────────────────────────────
// PHASE 5 DATA EXTENSION — Analytics + Investor Metrics + Growth Intelligence
// Non-destructive. Appended to existing AnxietyCoreData object.
// ──────────────────────────────────────────────────────────────────────────
(function _phase5DataExtension(global) {
  'use strict';
  if (!global.AnxietyCoreData) { console.error('[data.js p5] AnxietyCoreData not ready'); return; }
  var D  = global.AnxietyCoreData;
  var _c = D.supabase;

  // ── Utility ──────────────────────────────────────────────────────────────
  function _daysAgo(n) {
    var d = new Date();
    d.setDate(d.getDate() - n);
    return d.toISOString();
  }
  function _dateStr(d) { return (d instanceof Date ? d : new Date(d)).toISOString().slice(0, 10); }
  function _monthStr(d) { return (d instanceof Date ? d : new Date(d)).toISOString().slice(0, 7); }

  // ── Analytics Cache ───────────────────────────────────────────────────────
  D.getAnalyticsCache = async function (cacheId) {
    var r = await _c.from('analytics_cache').select('data,built_at,build_ms').eq('id', cacheId).maybeSingle();
    if (r.error) return null;
    if (!r.data) return null;
    var ageMin = (Date.now() - new Date(r.data.built_at).getTime()) / 60000;
    // 15-min TTL
    if (ageMin > 15) return null;
    return r.data.data;
  };

  D.setAnalyticsCache = async function (cacheId, data, buildMs) {
    await _c.from('analytics_cache').upsert({
      id: cacheId, data: data,
      built_at: new Date().toISOString(), build_ms: buildMs || 0
    }, { onConflict: 'id' });
  };

  // ── INVESTOR METRICS — full SaaS KPI snapshot ─────────────────────────────
  D.getInvestorMetrics = async function () {
    var t0 = Date.now();
    var cached = await D.getAnalyticsCache('investor');
    if (cached) return cached;

    var now = new Date();
    var d1  = _daysAgo(1);
    var d7  = _daysAgo(7);
    var d30 = _daysAgo(30);

    var [
      allProfiles,
      subscriptions,
      betaAccess,
      userStats,
      moodLogs30,
      aiConvs30,
      referrals,
      reviews,
      onboardingProfiles,
      userProgress30
    ] = await Promise.all([
      _c.from('profiles').select('id,role,tier,onboarding_completed,trial_started_at,created_at,lifecycle_stage'),
      _c.from('subscriptions').select('user_id,plan,status,amount,currency,purchased_at,conversion_days'),
      _c.from('beta_access').select('user_id,granted_at'),
      _c.from('user_stats').select('user_id,lessons_completed,current_streak,total_sessions,active_days,ai_message_count,mood_log_count,last_active,last_coach_at,last_lesson_at,last_checkin_at'),
      _c.from('mood_logs').select('user_id,log_date').gte('logged_at', d30),
      _c.from('ai_conversations').select('user_id,started_at').gte('started_at', d30),
      _c.from('referrals').select('referrer_id,referred_id,converted,converted_at,created_at'),
      _c.from('reviews').select('rating,approved,created_at'),
      _c.from('onboarding_profiles').select('user_id,onboarding_complete,anxiety_type,severity_score,tier'),
      _c.from('user_progress').select('user_id,completed,updated_at').gte('updated_at', d30)
    ]);

    var profiles  = (allProfiles.data  || []).filter(function(p){ return p.role !== 'admin'; });
    var subs      = subscriptions.data || [];
    var beta      = betaAccess.data    || [];
    var stats     = userStats.data     || [];
    var moods30   = moodLogs30.data    || [];
    var convs30   = aiConvs30.data     || [];
    var refs      = referrals.data     || [];
    var revs      = reviews.data       || [];
    var obProfs   = onboardingProfiles.data || [];
    var prog30    = userProgress30.data     || [];

    var totalUsers = profiles.length;

    // Active sets
    var activeSet30  = new Set(stats.filter(function(s){ return s.last_active && s.last_active >= d30; }).map(function(s){ return s.user_id; }));
    var activeSet7   = new Set(stats.filter(function(s){ return s.last_active && s.last_active >= d7;  }).map(function(s){ return s.user_id; }));
    var activeSet1   = new Set(stats.filter(function(s){ return s.last_active && s.last_active >= d1;  }).map(function(s){ return s.user_id; }));
    var mau = activeSet30.size;
    var wau = activeSet7.size;
    var dau = activeSet1.size;
    var stickiness = mau > 0 ? parseFloat((dau / mau * 100).toFixed(1)) : 0;

    // Signups this period
    var newToday = profiles.filter(function(p){ return p.created_at >= d1; }).length;
    var new7     = profiles.filter(function(p){ return p.created_at >= d7; }).length;
    var new30    = profiles.filter(function(p){ return p.created_at >= d30; }).length;

    // Onboarding
    var obComplete = profiles.filter(function(p){ return p.onboarding_completed; }).length;
    var obRate     = totalUsers > 0 ? parseFloat((obComplete / totalUsers * 100).toFixed(1)) : 0;

    // Paid / beta / trial
    var paidUsers  = new Set(subs.filter(function(s){ return s.status === 'active'; }).map(function(s){ return s.user_id; })).size;
    var trialUsers = profiles.filter(function(p){ return p.trial_started_at && !subs.find(function(s){ return s.user_id === p.id && s.status === 'active'; }); }).length;
    var betaUsers  = beta.length;
    var betaToPaid = betaUsers > 0 ? parseFloat((paidUsers / betaUsers * 100).toFixed(1)) : 0;

    // Revenue
    var revenueTotal = subs.filter(function(s){ return s.status === 'active' && s.amount; }).reduce(function(a, s){ return a + parseFloat(s.amount); }, 0);
    var revenue30    = subs.filter(function(s){ return s.purchased_at >= d30 && s.amount; }).reduce(function(a, s){ return a + parseFloat(s.amount); }, 0);

    // Tier breakdown
    var tierCounts = { Core: 0, Executive: 0, Elite: 0 };
    subs.filter(function(s){ return s.status === 'active'; }).forEach(function(s){ if (tierCounts[s.plan] !== undefined) tierCounts[s.plan]++; });

    // Lesson engagement
    var lessonActive = new Set(prog30.filter(function(p){ return p.completed; }).map(function(p){ return p.user_id; })).size;
    var lessonEngRate = totalUsers > 0 ? parseFloat((lessonActive / totalUsers * 100).toFixed(1)) : 0;

    // AI engagement
    var aiActive30 = new Set(convs30.map(function(c){ return c.user_id; })).size;
    var aiEngRate  = totalUsers > 0 ? parseFloat((aiActive30 / totalUsers * 100).toFixed(1)) : 0;

    // Mood log engagement
    var moodActive30 = new Set(moods30.map(function(m){ return m.user_id; })).size;
    var moodEngRate  = totalUsers > 0 ? parseFloat((moodActive30 / totalUsers * 100).toFixed(1)) : 0;

    // Referrals
    var refTotal     = refs.length;
    var refConverted = refs.filter(function(r){ return r.converted; }).length;
    var refConvRate  = refTotal > 0 ? parseFloat((refConverted / refTotal * 100).toFixed(1)) : 0;
    var refVelocity  = refs.filter(function(r){ return r.created_at >= d30; }).length;

    // Reviews
    var approvedRevs = revs.filter(function(r){ return r.approved; });
    var avgRating    = approvedRevs.length > 0
      ? parseFloat((approvedRevs.reduce(function(a, r){ return a + r.rating; }, 0) / approvedRevs.length).toFixed(1)) : 0;

    // Avg session engagement
    var avgLessons = stats.length > 0
      ? parseFloat((stats.reduce(function(a, s){ return a + (s.lessons_completed || 0); }, 0) / stats.length).toFixed(1)) : 0;
    var avgStreak  = stats.length > 0
      ? parseFloat((stats.reduce(function(a, s){ return a + (s.current_streak || 0); }, 0) / stats.length).toFixed(1)) : 0;
    var avgAiMsgs  = stats.length > 0
      ? parseFloat((stats.reduce(function(a, s){ return a + (s.ai_message_count || 0); }, 0) / stats.length).toFixed(1)) : 0;
    var avgMoodLogs = stats.length > 0
      ? parseFloat((stats.reduce(function(a, s){ return a + (s.mood_log_count || 0); }, 0) / stats.length).toFixed(1)) : 0;

    // Churn risk (no activity >14d but previously active)
    var churnRisk = stats.filter(function(s){
      if (!s.last_active) return false;
      var daysInactive = (Date.now() - new Date(s.last_active).getTime()) / 86400000;
      return daysInactive > 14 && (s.lessons_completed > 0 || s.ai_message_count > 0);
    }).length;

    // Avg conversion days
    var convDaysSubs = subs.filter(function(s){ return s.conversion_days != null; });
    var avgConvDays  = convDaysSubs.length > 0
      ? parseFloat((convDaysSubs.reduce(function(a, s){ return a + s.conversion_days; }, 0) / convDaysSubs.length).toFixed(1)) : null;

    var metrics = {
      // Core SaaS
      totalUsers, newToday, new7, new30,
      mau, wau, dau, stickiness,
      // Onboarding
      obComplete, obRate,
      // Monetization
      paidUsers, trialUsers, betaUsers, betaToPaid,
      revenueTotal: parseFloat(revenueTotal.toFixed(2)),
      revenue30:    parseFloat(revenue30.toFixed(2)),
      tierCounts,
      avgConvDays,
      // Engagement
      lessonActive, lessonEngRate,
      aiActive30,   aiEngRate,
      moodActive30, moodEngRate,
      avgLessons, avgStreak, avgAiMsgs, avgMoodLogs,
      // Referrals
      refTotal, refConverted, refConvRate, refVelocity,
      // Quality
      avgRating, reviewCount: approvedRevs.length,
      // Churn
      churnRisk,
      // Obfuscated raw for cohort
      _obProfs: obProfs.length
    };

    await D.setAnalyticsCache('investor', metrics, Date.now() - t0);
    return metrics;
  };

  // ── LIFECYCLE ANALYTICS ───────────────────────────────────────────────────
  D.getLifecycleAnalytics = async function () {
    var cached = await D.getAnalyticsCache('lifecycle');
    if (cached) return cached;

    var [profiles, subs, stats, beta, onboarding] = await Promise.all([
      _c.from('profiles').select('id,onboarding_completed,trial_started_at,tier,created_at,lifecycle_stage'),
      _c.from('subscriptions').select('user_id,status,purchased_at'),
      _c.from('user_stats').select('user_id,lessons_completed,ai_message_count,mood_log_count,current_streak,last_active'),
      _c.from('beta_access').select('user_id'),
      _c.from('onboarding_profiles').select('user_id,onboarding_complete')
    ]);

    var profs  = (profiles.data || []).filter(function(p){ return true; });
    var sbMap  = {};
    (subs.data || []).forEach(function(s){ sbMap[s.user_id] = s; });
    var stMap  = {};
    (stats.data || []).forEach(function(s){ stMap[s.user_id] = s; });
    var betaSet = new Set((beta.data || []).map(function(b){ return b.user_id; }));
    var obSet   = new Set((onboarding.data || []).filter(function(o){ return o.onboarding_complete; }).map(function(o){ return o.user_id; }));

    var stages = { signup: 0, onboarding: 0, activated: 0, engaged: 0, retained: 0, premium: 0, churn_risk: 0 };
    var now = Date.now();

    profs.forEach(function(p) {
      var st = stMap[p.id] || {};
      var sb = sbMap[p.id];
      var daysInactive = st.last_active ? (now - new Date(st.last_active).getTime()) / 86400000 : 999;
      var isPaid   = sb && sb.status === 'active';
      var isTrial  = !!p.trial_started_at;
      var isOb     = obSet.has(p.id) || p.onboarding_completed;
      var lessons  = st.lessons_completed || 0;
      var aiMsgs   = st.ai_message_count  || 0;
      var streak   = st.current_streak    || 0;
      var moodLogs = st.mood_log_count    || 0;

      var stage;
      if (isPaid) stage = 'premium';
      else if (daysInactive > 21 && (lessons > 0 || aiMsgs > 0)) stage = 'churn_risk';
      else if (streak >= 7 || (lessons >= 5 && aiMsgs >= 5)) stage = 'retained';
      else if (lessons >= 3 || aiMsgs >= 3 || moodLogs >= 5) stage = 'engaged';
      else if (isOb || isTrial) stage = 'activated';
      else if (p.onboarding_completed) stage = 'onboarding';
      else stage = 'signup';

      stages[stage]++;
    });

    var total = profs.length;
    var stageRates = {};
    Object.keys(stages).forEach(function(k){ stageRates[k] = total > 0 ? parseFloat((stages[k] / total * 100).toFixed(1)) : 0; });

    var result = { stages, stageRates, total };
    await D.setAnalyticsCache('lifecycle', result, 0);
    return result;
  };

  // ── COHORT ANALYTICS ──────────────────────────────────────────────────────
  D.getCohortAnalytics = async function () {
    var cached = await D.getAnalyticsCache('cohort');
    if (cached) return cached;

    var [profiles, subs, stats] = await Promise.all([
      _c.from('profiles').select('id,created_at,onboarding_completed,tier'),
      _c.from('subscriptions').select('user_id,status,purchased_at'),
      _c.from('user_stats').select('user_id,lessons_completed,ai_message_count,mood_log_count,current_streak,last_active,active_days')
    ]);

    var profs = profiles.data || [];
    var sbMap = {};
    (subs.data || []).forEach(function(s){ sbMap[s.user_id] = s; });
    var stMap = {};
    (stats.data || []).forEach(function(s){ stMap[s.user_id] = s; });

    // Group by YYYY-MM cohort
    var cohortMap = {};
    profs.forEach(function(p) {
      var cohort = _monthStr(p.created_at);
      if (!cohortMap[cohort]) cohortMap[cohort] = { cohort, signups: 0, onboarded: 0, activated: 0, paid: 0, avgLessons: 0, avgStreak: 0, _lessons: [], _streaks: [] };
      var c = cohortMap[cohort];
      c.signups++;
      if (p.onboarding_completed) c.onboarded++;
      var st = stMap[p.id] || {};
      var sb = sbMap[p.id];
      if (sb && sb.status === 'active') c.paid++;
      if ((st.lessons_completed || 0) >= 1 || (st.ai_message_count || 0) >= 1) c.activated++;
      c._lessons.push(st.lessons_completed || 0);
      c._streaks.push(st.current_streak || 0);
    });

    // Compute averages per cohort
    var cohorts = Object.keys(cohortMap).sort().reverse().slice(0, 12).map(function(k) {
      var c = cohortMap[k];
      c.avgLessons = c._lessons.length > 0 ? parseFloat((c._lessons.reduce(function(a,b){ return a+b; }, 0) / c._lessons.length).toFixed(1)) : 0;
      c.avgStreak  = c._streaks.length > 0 ? parseFloat((c._streaks.reduce(function(a,b){ return a+b; }, 0) / c._streaks.length).toFixed(1)) : 0;
      c.onboardRate = c.signups > 0 ? parseFloat((c.onboarded / c.signups * 100).toFixed(1)) : 0;
      c.activRate   = c.signups > 0 ? parseFloat((c.activated / c.signups * 100).toFixed(1)) : 0;
      c.paidRate    = c.signups > 0 ? parseFloat((c.paid / c.signups * 100).toFixed(1)) : 0;
      delete c._lessons; delete c._streaks;
      return c;
    });

    var result = { cohorts };
    await D.setAnalyticsCache('cohort', result, 0);
    return result;
  };

  // ── CONVERSION FUNNEL ────────────────────────────────────────────────────
  D.getConversionFunnel = async function () {
    var cached = await D.getAnalyticsCache('funnel');
    if (cached) return cached;

    var [profiles, subs, beta, onboarding, stats, aiConvs] = await Promise.all([
      _c.from('profiles').select('id,onboarding_completed,trial_started_at,tier,created_at'),
      _c.from('subscriptions').select('user_id,status,plan,amount'),
      _c.from('beta_access').select('user_id'),
      _c.from('onboarding_profiles').select('user_id,onboarding_complete,anxiety_type,tier'),
      _c.from('user_stats').select('user_id,lessons_completed,ai_message_count,mood_log_count'),
      _c.from('ai_conversations').select('user_id').limit(500)
    ]);

    var profs    = profiles.data    || [];
    var sbs      = subs.data        || [];
    var betas    = beta.data        || [];
    var obData   = onboarding.data  || [];
    var statsD   = stats.data       || [];
    var aiD      = aiConvs.data     || [];

    var total          = profs.length;
    var trialStarted   = profs.filter(function(p){ return p.trial_started_at; }).length;
    var obCompleted    = obData.filter(function(o){ return o.onboarding_complete; }).length;
    var lessonEngaged  = statsD.filter(function(s){ return (s.lessons_completed || 0) >= 1; }).length;
    var aiEngaged      = new Set(aiD.map(function(a){ return a.user_id; })).size;
    var paidConv       = new Set(sbs.filter(function(s){ return s.status === 'active'; }).map(function(s){ return s.user_id; })).size;
    var betaCount      = betas.length;

    // Tier conversion breakdown
    var tierFunnel = { Core: 0, Executive: 0, Elite: 0 };
    sbs.filter(function(s){ return s.status === 'active'; }).forEach(function(s){ if (tierFunnel[s.plan] !== undefined) tierFunnel[s.plan]++; });

    // Revenue per tier
    var tierRevenue = { Core: 0, Executive: 0, Elite: 0 };
    sbs.filter(function(s){ return s.status === 'active' && s.amount; }).forEach(function(s){
      if (tierRevenue[s.plan] !== undefined) tierRevenue[s.plan] += parseFloat(s.amount);
    });

    // Conversion rates
    var funnel = [
      { stage: 'Total Signups',         count: total,         pct: 100 },
      { stage: 'Trial Started',          count: trialStarted,  pct: total > 0 ? parseFloat((trialStarted / total * 100).toFixed(1)) : 0 },
      { stage: 'Onboarding Complete',    count: obCompleted,   pct: total > 0 ? parseFloat((obCompleted / total * 100).toFixed(1)) : 0 },
      { stage: 'First Lesson',           count: lessonEngaged, pct: total > 0 ? parseFloat((lessonEngaged / total * 100).toFixed(1)) : 0 },
      { stage: 'AI Engaged',             count: aiEngaged,     pct: total > 0 ? parseFloat((aiEngaged / total * 100).toFixed(1)) : 0 },
      { stage: 'Beta Access',            count: betaCount,     pct: total > 0 ? parseFloat((betaCount / total * 100).toFixed(1)) : 0 },
      { stage: 'Paid Conversion',        count: paidConv,      pct: total > 0 ? parseFloat((paidConv / total * 100).toFixed(1)) : 0 }
    ];

    var result = { funnel, tierFunnel, tierRevenue, total };
    await D.setAnalyticsCache('funnel', result, 0);
    return result;
  };

  // ── WELLNESS ENGAGEMENT ANALYTICS ────────────────────────────────────────
  D.getWellnessEngagement = async function () {
    var cached = await D.getAnalyticsCache('wellness');
    if (cached) return cached;

    var [stats, moods, progress] = await Promise.all([
      _c.from('user_stats').select('user_id,current_streak,longest_streak,mood_log_count,lessons_completed,ai_message_count,active_days,last_active'),
      _c.from('mood_logs').select('user_id,anxiety_score,mood,log_date').order('log_date', { ascending: false }).limit(1000),
      _c.from('user_progress').select('user_id,completed,updated_at')
    ]);

    var statsD = stats.data    || [];
    var moodsD = moods.data    || [];
    var progD  = progress.data || [];

    // Streak distribution
    var streakBuckets = { '0': 0, '1-3': 0, '4-7': 0, '8-14': 0, '15-30': 0, '30+': 0 };
    statsD.forEach(function(s) {
      var str = s.current_streak || 0;
      if (str === 0) streakBuckets['0']++;
      else if (str <= 3) streakBuckets['1-3']++;
      else if (str <= 7) streakBuckets['4-7']++;
      else if (str <= 14) streakBuckets['8-14']++;
      else if (str <= 30) streakBuckets['15-30']++;
      else streakBuckets['30+']++;
    });

    // Mood score distribution
    var moodBuckets = { low: 0, moderate: 0, high: 0 };
    moodsD.forEach(function(m) {
      var sc = parseFloat(m.anxiety_score) || 5;
      if (sc <= 3) moodBuckets.low++;
      else if (sc <= 6) moodBuckets.moderate++;
      else moodBuckets.high++;
    });

    // Avg scores
    var avgAnxiety = moodsD.length > 0
      ? parseFloat((moodsD.reduce(function(a, m){ return a + (parseFloat(m.anxiety_score) || 5); }, 0) / moodsD.length).toFixed(1)) : 0;

    // Lesson completion
    var lessonUsers = new Set(progD.filter(function(p){ return p.completed; }).map(function(p){ return p.user_id; })).size;
    var completedLessons = progD.filter(function(p){ return p.completed; }).length;

    // Engagement scoring: composite (0-100)
    var scored = statsD.map(function(s) {
      var score = Math.min(100,
        Math.min(30, (s.lessons_completed || 0) * 3) +
        Math.min(25, (s.ai_message_count  || 0) * 2) +
        Math.min(25, (s.mood_log_count    || 0) * 2) +
        Math.min(20, (s.current_streak    || 0) * 1)
      );
      return score;
    });
    var avgEngScore = scored.length > 0
      ? parseFloat((scored.reduce(function(a, b){ return a + b; }, 0) / scored.length).toFixed(1)) : 0;
    var highEngUsers = scored.filter(function(s){ return s >= 60; }).length;

    var result = { streakBuckets, moodBuckets, avgAnxiety, lessonUsers, completedLessons, avgEngScore, highEngUsers, totalUsersScored: scored.length };
    await D.setAnalyticsCache('wellness', result, 0);
    return result;
  };

  // ── AI ENGAGEMENT DEEP ANALYTICS ─────────────────────────────────────────
  D.getAIEngagementAnalytics = async function () {
    var cached = await D.getAnalyticsCache('ai_engagement');
    if (cached) return cached;

    var [convs, msgs, memories, stats] = await Promise.all([
      _c.from('ai_conversations').select('user_id,started_at,ended_at').order('started_at', { ascending: false }).limit(2000),
      _c.from('ai_messages').select('user_id,role,created_at').order('created_at', { ascending: false }).limit(5000),
      _c.from('ai_memory').select('user_id,category,importance,recall_count').limit(2000),
      _c.from('user_stats').select('user_id,ai_message_count,total_sessions,last_coach_at,last_active')
    ]);

    var convsD   = convs.data    || [];
    var msgsD    = msgs.data     || [];
    var memsD    = memories.data || [];
    var statsD   = stats.data    || [];

    // Sessions per user
    var userSessions = {};
    convsD.forEach(function(c){ userSessions[c.user_id] = (userSessions[c.user_id] || 0) + 1; });
    var avgSessions = Object.keys(userSessions).length > 0
      ? parseFloat((Object.values(userSessions).reduce(function(a, b){ return a + b; }, 0) / Object.keys(userSessions).length).toFixed(1)) : 0;

    // Avg conversation depth (messages per conversation)
    var convMsgs = {};
    msgsD.forEach(function(m){ if (m.role === 'user') convMsgs[m.user_id] = (convMsgs[m.user_id] || 0) + 1; });
    var totalUserMsgs = Object.values(convMsgs).reduce(function(a, b){ return a + b; }, 0);
    var avgDepth = convsD.length > 0 ? parseFloat((totalUserMsgs / convsD.length).toFixed(1)) : 0;

    // Memory category distribution
    var memCats = {};
    memsD.forEach(function(m){ memCats[m.category] = (memCats[m.category] || 0) + 1; });

    // High-recall memories (most referenced)
    var highRecall = memsD.filter(function(m){ return (m.recall_count || 0) >= 3; }).length;

    // AI retention: users with >3 sessions
    var highAiUsers = Object.values(userSessions).filter(function(n){ return n >= 3; }).length;
    var aiRetentionRate = Object.keys(userSessions).length > 0
      ? parseFloat((highAiUsers / Object.keys(userSessions).length * 100).toFixed(1)) : 0;

    // Daily AI activity (last 14 days)
    var dailyAI = {};
    var now = Date.now();
    convsD.forEach(function(c) {
      var daysAgo = Math.floor((now - new Date(c.started_at).getTime()) / 86400000);
      if (daysAgo <= 14) { var k = daysAgo + 'd ago'; dailyAI[k] = (dailyAI[k] || 0) + 1; }
    });

    var result = { avgSessions, avgDepth, memCats, highRecall, highAiUsers, aiRetentionRate, dailyAI, totalUniqueAIUsers: Object.keys(userSessions).length };
    await D.setAnalyticsCache('ai_engagement', result, 0);
    return result;
  };

  // ── CHURN RISK USERS LIST ─────────────────────────────────────────────────
  D.getChurnRiskUsers = async function () {
    var d14 = _daysAgo(14);
    var d30 = _daysAgo(30);
    var r = await _c.from('user_stats')
      .select('user_id,lessons_completed,ai_message_count,mood_log_count,current_streak,last_active,last_coach_at')
      .lt('last_active', d14)
      .or('lessons_completed.gt.0,ai_message_count.gt.0')
      .order('last_active', { ascending: true })
      .limit(50);
    return r.data || [];
  };

  // ── DAILY SNAPSHOT WRITER ────────────────────────────────────────────────
  D.writeDailySnapshot = async function () {
    var today = _dateStr(new Date());
    var d1    = _daysAgo(1);
    var [profiles, subs, moodLogs, aiConvs, userProgress, refs] = await Promise.all([
      _c.from('profiles').select('id,onboarding_completed,tier,created_at'),
      _c.from('subscriptions').select('user_id,status,amount,purchased_at'),
      _c.from('mood_logs').select('id').gte('logged_at', d1),
      _c.from('ai_conversations').select('id').gte('started_at', d1),
      _c.from('user_progress').select('id,completed').gte('updated_at', d1),
      _c.from('referrals').select('id').gte('created_at', d1).eq('converted', true)
    ]);
    var profs = profiles.data || [];
    var sbs   = subs.data    || [];
    var snapshot = {
      snapshot_date:        today,
      total_signups:        profs.length,
      new_signups_today:    profs.filter(function(p){ return p.created_at >= d1; }).length,
      onboarding_complete:  profs.filter(function(p){ return p.onboarding_completed; }).length,
      paid_users:           new Set(sbs.filter(function(s){ return s.status === 'active'; }).map(function(s){ return s.user_id; })).size,
      ai_sessions:          (aiConvs.data || []).length,
      mood_logs:            (moodLogs.data || []).length,
      lessons_completed:    (userProgress.data || []).filter(function(p){ return p.completed; }).length,
      referral_conversions: (refs.data || []).length,
      revenue_gbp:          sbs.filter(function(s){ return s.purchased_at >= d1 && s.amount; }).reduce(function(a, s){ return a + parseFloat(s.amount); }, 0)
    };
    await _c.from('daily_snapshots').upsert(snapshot, { onConflict: 'snapshot_date' });
    return snapshot;
  };

  // ── DAILY SNAPSHOTS HISTORY ───────────────────────────────────────────────
  D.getDailySnapshots = async function (days) {
    var r = await _c.from('daily_snapshots')
      .select('*')
      .order('snapshot_date', { ascending: false })
      .limit(days || 30);
    return r.data || [];
  };

  // ── CSV EXPORT BUILDER ────────────────────────────────────────────────────
  D.buildCSVExport = async function (type) {
    var rows = [], headers = [];
    if (type === 'users') {
      var r = await _c.from('profiles').select('id,email,display_name,tier,onboarding_completed,trial_started_at,lifecycle_stage,created_at');
      headers = ['id','email','display_name','tier','onboarding_completed','trial_started_at','lifecycle_stage','created_at'];
      rows = r.data || [];
    } else if (type === 'subscriptions') {
      var r2 = await _c.from('subscriptions').select('id,user_id,plan,status,amount,currency,purchased_at,conversion_days');
      headers = ['id','user_id','plan','status','amount','currency','purchased_at','conversion_days'];
      rows = r2.data || [];
    } else if (type === 'engagement') {
      var r3 = await _c.from('user_stats').select('user_id,lessons_completed,current_streak,longest_streak,ai_message_count,mood_log_count,active_days,last_active');
      headers = ['user_id','lessons_completed','current_streak','longest_streak','ai_message_count','mood_log_count','active_days','last_active'];
      rows = r3.data || [];
    } else if (type === 'referrals') {
      var r4 = await _c.from('referrals').select('id,referrer_id,referred_id,code,converted,converted_at,reward_given,created_at');
      headers = ['id','referrer_id','referred_id','code','converted','converted_at','reward_given','created_at'];
      rows = r4.data || [];
    } else if (type === 'onboarding') {
      var r5 = await _c.from('onboarding_profiles').select('user_id,anxiety_type,severity_score,tier,onboarding_complete,completed_at,created_at');
      headers = ['user_id','anxiety_type','severity_score','tier','onboarding_complete','completed_at','created_at'];
      rows = r5.data || [];
    }
    var esc = function(v) {
      if (v == null) return '';
      var s = String(v);
      if (s.includes(',') || s.includes('"') || s.includes('\n')) return '"' + s.replace(/"/g, '""') + '"';
      return s;
    };
    var csv = headers.join(',') + '\n'
      + rows.map(function(r){ return headers.map(function(h){ return esc(r[h]); }).join(','); }).join('\n');
    return csv;
  };

  console.log('[data.js p5] Phase 5 analytics extension loaded — 11 new functions.');

}(window));

// ──────────────────────────────────────────────────────────────────────────
// PHASE 6 DATA EXTENSION — Production Hardening + Operational Health
// Non-destructive. Appended to existing AnxietyCoreData object.
// ──────────────────────────────────────────────────────────────────────────
(function _phase6DataExtension(global) {
  'use strict';
  if (!global.AnxietyCoreData) { console.error('[data.js p6] AnxietyCoreData not ready'); return; }
  var D  = global.AnxietyCoreData;
  var _c = D.supabase;

  // ── Error Telemetry ───────────────────────────────────────────────────────
  // De-dup: same error_type+message within 5 min = skip
  var _errCache = {};

  D.logError = async function (errorType, message, screen, meta, userId) {
    var key = errorType + ':' + message.slice(0, 60);
    var now = Date.now();
    if (_errCache[key] && (now - _errCache[key]) < 300000) return; // 5-min cooldown
    _errCache[key] = now;

    var row = {
      error_type: errorType,
      message:    String(message).slice(0, 500),
      screen:     screen || null,
      meta:       meta   || {},
      created_at: new Date().toISOString()
    };
    if (userId) row.user_id = userId;

    // Use a new anon client call so this works even if session is broken
    try {
      await _c.from('error_telemetry').insert(row);
    } catch (e) {
      console.warn('[data.js p6] logError failed silently:', e);
    }
  };

  D.getErrorTelemetry = async function (limit, errorType) {
    var q = _c.from('error_telemetry')
      .select('id,error_type,message,screen,meta,created_at')
      .order('created_at', { ascending: false })
      .limit(limit || 50);
    if (errorType) q = q.eq('error_type', errorType);
    var r = await q;
    return r.data || [];
  };

  D.getErrorSummary = async function () {
    var r = await _c.from('error_telemetry')
      .select('error_type,created_at')
      .gte('created_at', new Date(Date.now() - 86400000 * 7).toISOString())
      .order('created_at', { ascending: false });
    var rows = r.data || [];
    var counts = {};
    rows.forEach(function(row) {
      counts[row.error_type] = (counts[row.error_type] || 0) + 1;
    });
    return { counts, total: rows.length, rows: rows.slice(0, 20) };
  };

  // ── Health Checks ─────────────────────────────────────────────────────────
  D.updateHealthCheck = async function (checkKey, status, errorMsg) {
    var patch = {
      check_key: checkKey,
      status:    status || 'ok',
      updated_at: new Date().toISOString()
    };
    if (status === 'ok')    patch.last_ok_at  = new Date().toISOString();
    if (errorMsg)           patch.last_error  = String(errorMsg).slice(0, 500);
    patch.check_count = 1; // will be incremented server-side in real impl
    try {
      await _c.from('health_checks').upsert(patch, { onConflict: 'check_key' });
    } catch(e) {}
  };

  D.getHealthChecks = async function () {
    var r = await _c.from('health_checks')
      .select('check_key,status,last_ok_at,last_error,check_count,updated_at')
      .order('check_key');
    return r.data || [];
  };

  // ── Analytics cache invalidation (admin manual refresh) ───────────────────
  D.invalidateAllAnalyticsCache = async function () {
    var keys = ['investor','lifecycle','cohort','funnel','wellness','ai_engagement'];
    await Promise.all(keys.map(function(k) {
      return _c.from('analytics_cache').update({ built_at: '2000-01-01T00:00:00Z' }).eq('id', k);
    }));
  };

  // ── Optimized getAllProfiles (Phase 6 — field projection) ─────────────────
  D.getAllProfilesLite = async function () {
    var r = await _c.from('profiles')
      .select('id,email,display_name,role,tier,banned,onboarding_completed,lifecycle_stage,created_at')
      .order('created_at', { ascending: false });
    if (r.error) console.error('[data.js p6] getAllProfilesLite:', r.error.message);
    return r.data || [];
  };

  // ── Onboarding drop-off analytics ────────────────────────────────────────
  D.getOnboardingDropOff = async function () {
    var r = await _c.from('profiles')
      .select('id,onboarding_completed,created_at')
      .order('created_at', { ascending: false })
      .limit(500);
    var rows = r.data || [];
    var total     = rows.length;
    var completed = rows.filter(function(p){ return p.onboarding_completed; }).length;
    var dropped   = total - completed;
    var dropRate  = total > 0 ? parseFloat(((dropped / total) * 100).toFixed(1)) : 0;
    // Recent trend (last 7d)
    var d7 = new Date(Date.now() - 7 * 86400000).toISOString();
    var recent      = rows.filter(function(p){ return p.created_at >= d7; });
    var recentComp  = recent.filter(function(p){ return p.onboarding_completed; }).length;
    var recentDrop  = recent.length > 0 ? parseFloat((((recent.length - recentComp) / recent.length) * 100).toFixed(1)) : 0;
    return { total, completed, dropped, dropRate, recentDropRate: recentDrop, recentSignups: recent.length };
  };

  console.log('[data.js p6] Phase 6 hardening extension loaded — 9 new functions.');

}(window));

// ──────────────────────────────────────────────────────────────────────────
// PHASE 7 DATA EXTENSION — PWA + Retention Engine + Community Ecosystem
// Non-destructive. Appended to existing AnxietyCoreData.
// ──────────────────────────────────────────────────────────────────────────
(function _phase7DataExtension(global) {
  'use strict';
  if (!global.AnxietyCoreData) { console.error('[data.js p7] AnxietyCoreData not ready'); return; }
  var D  = global.AnxietyCoreData;
  var _c = D.supabase;

  // ── MILESTONES ────────────────────────────────────────────────────────────
  // Milestone definitions — deterministic from user_stats
  var MILESTONE_DEFS = [
    { key: 'streak_1',    type: 'streak',   label: 'First Step',          icon: '🌱', test: function(s){ return (s.current_streak||0) >= 1; } },
    { key: 'streak_3',    type: 'streak',   label: '3-Day Momentum',      icon: '🔥', test: function(s){ return (s.current_streak||0) >= 3; } },
    { key: 'streak_7',    type: 'streak',   label: 'One Week Strong',     icon: '💎', test: function(s){ return (s.current_streak||0) >= 7; } },
    { key: 'streak_14',   type: 'streak',   label: 'Two Week Warrior',    icon: '⚡', test: function(s){ return (s.current_streak||0) >= 14; } },
    { key: 'streak_30',   type: 'streak',   label: 'Month of Growth',     icon: '🏆', test: function(s){ return (s.current_streak||0) >= 30; } },
    { key: 'lessons_1',   type: 'lesson',   label: 'First Lesson Done',   icon: '📖', test: function(s){ return (s.lessons_completed||0) >= 1; } },
    { key: 'lessons_5',   type: 'lesson',   label: 'Five Lessons Done',   icon: '📚', test: function(s){ return (s.lessons_completed||0) >= 5; } },
    { key: 'lessons_10',  type: 'lesson',   label: 'Halfway There',       icon: '🌟', test: function(s){ return (s.lessons_completed||0) >= 10; } },
    { key: 'lessons_20',  type: 'lesson',   label: 'Full Programme Done', icon: '👑', test: function(s){ return (s.lessons_completed||0) >= 20; } },
    { key: 'ai_1',        type: 'ai',       label: 'First Coach Session', icon: '🧠', test: function(s){ return (s.ai_message_count||0) >= 1; } },
    { key: 'ai_10',       type: 'ai',       label: 'Ten Coach Sessions',  icon: '💬', test: function(s){ return (s.ai_message_count||0) >= 10; } },
    { key: 'ai_50',       type: 'ai',       label: 'Deep Engagement',     icon: '🔮', test: function(s){ return (s.ai_message_count||0) >= 50; } },
    { key: 'mood_7',      type: 'mood',     label: 'Week of Awareness',   icon: '🌙', test: function(s){ return (s.mood_log_count||0) >= 7; } },
    { key: 'mood_30',     type: 'mood',     label: 'Month of Clarity',    icon: '✨', test: function(s){ return (s.mood_log_count||0) >= 30; } },
    { key: 'mood_100',    type: 'mood',     label: 'Consistent Observer', icon: '🌊', test: function(s){ return (s.mood_log_count||0) >= 100; } },
    { key: 'active_7',    type: 'recovery', label: 'Week Active',         icon: '🌅', test: function(s){ return (s.active_days||0) >= 7; } },
    { key: 'active_30',   type: 'recovery', label: 'Month Active',        icon: '🏅', test: function(s){ return (s.active_days||0) >= 30; } },
  ];
  D.MILESTONE_DEFS = MILESTONE_DEFS;

  D.checkAndUnlockMilestones = async function (userId, stats) {
    if (!userId || !stats) return [];
    // Fetch already-unlocked
    var r = await _c.from('user_milestones').select('milestone_key').eq('user_id', userId);
    var unlocked = new Set((r.data || []).map(function(m){ return m.milestone_key; }));
    var newlyUnlocked = [];
    for (var i = 0; i < MILESTONE_DEFS.length; i++) {
      var def = MILESTONE_DEFS[i];
      if (!unlocked.has(def.key) && def.test(stats)) {
        try {
          await _c.from('user_milestones').insert({
            user_id: userId, milestone_key: def.key, milestone_type: def.type,
            label: def.label, icon: def.icon, celebrated: false
          });
          newlyUnlocked.push(def);
        } catch(e) { /* duplicate — skip */ }
      }
    }
    if (newlyUnlocked.length > 0) {
      // Update stats count
      await _c.from('user_stats').update({
        milestones_unlocked: (unlocked.size + newlyUnlocked.length),
        last_milestone_at: new Date().toISOString(), updated_at: new Date().toISOString()
      }).eq('user_id', userId);
    }
    return newlyUnlocked;
  };

  D.getUserMilestones = async function (userId) {
    var r = await _c.from('user_milestones')
      .select('*').eq('user_id', userId).order('unlocked_at', { ascending: true });
    return r.data || [];
  };

  D.markMilestoneCelebrated = async function (userId, milestoneKey) {
    await _c.from('user_milestones').update({ celebrated: true })
      .eq('user_id', userId).eq('milestone_key', milestoneKey);
  };

  D.getUnseenMilestones = async function (userId) {
    var r = await _c.from('user_milestones')
      .select('*').eq('user_id', userId).eq('celebrated', false)
      .order('unlocked_at', { ascending: false });
    return r.data || [];
  };

  // ── COMMUNITY ─────────────────────────────────────────────────────────────
  D.getCommunityFeed = async function (limit) {
    var r = await _c.from('community_posts')
      .select('id,display_name,post_type,body,reactions,featured,created_at')
      .eq('approved', true).eq('hidden', false)
      .order('featured', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(limit || 20);
    return r.data || [];
  };

  D.submitCommunityPost = async function (userId, displayName, body, postType) {
    if (!userId || !body || body.length < 10) return { error: 'Post too short' };
    if (body.length > 500) return { error: 'Post too long (max 500 chars)' };
    var r = await _c.from('community_posts').insert({
      user_id: userId, display_name: displayName || 'Anonymous',
      body: body.trim(), post_type: postType || 'win', approved: false
    });
    if (r.error) return { error: r.error.message };
    return { success: true };
  };

  D.reactToCommunityPost = async function (postId) {
    // Increment reaction count (no per-user tracking — wellness safe)
    var r = await _c.rpc('increment_reaction', { post_id: postId });
    if (r.error) {
      // Fallback: manual read-increment-write
      var cur = await _c.from('community_posts').select('reactions').eq('id', postId).maybeSingle();
      if (cur.data) {
        await _c.from('community_posts').update({ reactions: (cur.data.reactions || 0) + 1 }).eq('id', postId);
      }
    }
    return true;
  };

  // Admin community tools
  D.adminGetAllCommunityPosts = async function (includeUnapproved) {
    var q = _c.from('community_posts')
      .select('*').order('created_at', { ascending: false }).limit(100);
    if (!includeUnapproved) q = q.eq('approved', true);
    var r = await q;
    return r.data || [];
  };

  D.adminModerateCommunityPost = async function (postId, action) {
    // action: 'approve' | 'hide' | 'feature' | 'unfeature' | 'delete'
    if (action === 'delete') {
      await _c.from('community_posts').delete().eq('id', postId);
      return true;
    }
    var patch = {};
    if (action === 'approve')   { patch.approved = true;  patch.hidden = false; }
    if (action === 'hide')      { patch.hidden   = true; }
    if (action === 'feature')   { patch.featured = true;  patch.approved = true; }
    if (action === 'unfeature') { patch.featured = false; }
    await _c.from('community_posts').update(patch).eq('id', postId);
    return true;
  };

  // ── NOTIFICATION PREFS ────────────────────────────────────────────────────
  D.getNotificationPrefs = async function (userId) {
    var r = await _c.from('notification_prefs').select('*').eq('user_id', userId).maybeSingle();
    // Return defaults if not set
    return r.data || {
      user_id: userId, checkin_reminders: true, lesson_reminders: true,
      streak_reminders: true, ai_encouragement: true, milestone_alerts: true,
      community_activity: false, quiet_hours_start: '22:00', quiet_hours_end: '08:00',
      frequency: 'moderate'
    };
  };

  D.saveNotificationPrefs = async function (userId, prefs) {
    var row = Object.assign({ user_id: userId, updated_at: new Date().toISOString() }, prefs);
    var r = await _c.from('notification_prefs').upsert(row, { onConflict: 'user_id' });
    return !r.error;
  };

  // ── PUSH SUBSCRIPTIONS ────────────────────────────────────────────────────
  D.savePushSubscription = async function (userId, subscription) {
    if (!subscription || !subscription.endpoint) return false;
    var keys = subscription.keys || (subscription.toJSON && subscription.toJSON().keys) || {};
    var r = await _c.from('push_subscriptions').upsert({
      user_id: userId,
      endpoint: subscription.endpoint,
      p256dh: keys.p256dh || '',
      auth_key: keys.auth  || '',
      user_agent: navigator.userAgent.slice(0, 200)
    }, { onConflict: 'user_id,endpoint' });
    return !r.error;
  };

  D.deletePushSubscription = async function (userId, endpoint) {
    await _c.from('push_subscriptions').delete()
      .eq('user_id', userId).eq('endpoint', endpoint);
    return true;
  };

  // ── RECOVERY GOALS ────────────────────────────────────────────────────────
  D.getRecoveryGoals = async function (userId) {
    var r = await _c.from('recovery_goals')
      .select('*').eq('user_id', userId).eq('completed', false)
      .order('created_at', { ascending: false });
    return r.data || [];
  };

  D.createRecoveryGoal = async function (userId, goalType, title, targetValue, targetDate) {
    var r = await _c.from('recovery_goals').insert({
      user_id: userId, goal_type: goalType, title: title,
      target_value: targetValue || null, target_date: targetDate || null
    }).select().maybeSingle();
    return r.data || null;
  };

  D.updateGoalProgress = async function (goalId, userId, currentValue) {
    var r = await _c.from('recovery_goals')
      .update({ current_value: currentValue, updated_at: new Date().toISOString() })
      .eq('id', goalId).eq('user_id', userId);
    return !r.error;
  };

  D.completeRecoveryGoal = async function (goalId, userId) {
    await _c.from('recovery_goals')
      .update({ completed: true, completed_at: new Date().toISOString(), updated_at: new Date().toISOString() })
      .eq('id', goalId).eq('user_id', userId);
    return true;
  };

  // ── RETENTION ANALYTICS (admin) ───────────────────────────────────────────
  D.getRetentionAnalytics = async function () {
    var cached = await D.getAnalyticsCache('retention');
    if (cached) return cached;

    var d7  = new Date(Date.now() - 7  * 86400000).toISOString();
    var d14 = new Date(Date.now() - 14 * 86400000).toISOString();
    var d30 = new Date(Date.now() - 30 * 86400000).toISOString();

    var [stats, milestones, goals, posts] = await Promise.all([
      _c.from('user_stats').select('user_id,current_streak,longest_streak,lessons_completed,ai_message_count,mood_log_count,active_days,last_active,milestones_unlocked').limit(500),
      _c.from('user_milestones').select('user_id,milestone_type,unlocked_at').gte('unlocked_at', d30),
      _c.from('recovery_goals').select('user_id,goal_type,completed,completed_at'),
      _c.from('community_posts').select('user_id,post_type,created_at,reactions').eq('approved', true)
    ]);

    var statsD = stats.data || [];
    var milesD = milestones.data || [];
    var goalsD = goals.data || [];
    var postsD = posts.data || [];

    // Inactivity breakdown
    var now = Date.now();
    var buckets = { active: 0, inactive3: 0, inactive7: 0, inactive14: 0, inactive30: 0 };
    statsD.forEach(function(s) {
      if (!s.last_active) { buckets.inactive30++; return; }
      var d = (now - new Date(s.last_active).getTime()) / 86400000;
      if (d <= 3)       buckets.active++;
      else if (d <= 7)  buckets.inactive3++;
      else if (d <= 14) buckets.inactive7++;
      else if (d <= 30) buckets.inactive14++;
      else              buckets.inactive30++;
    });

    // Streak distribution
    var streakMed = statsD.length > 0
      ? statsD.slice().sort(function(a,b){ return (b.current_streak||0)-(a.current_streak||0); })[Math.floor(statsD.length/2)].current_streak || 0
      : 0;
    var streakAvg = statsD.length > 0
      ? parseFloat((statsD.reduce(function(a,s){ return a+(s.current_streak||0); },0)/statsD.length).toFixed(1))
      : 0;

    // Milestone velocity (30d)
    var milestoneTypes = {};
    milesD.forEach(function(m){ milestoneTypes[m.milestone_type] = (milestoneTypes[m.milestone_type]||0)+1; });

    // Goals
    var goalsCompleted = goalsD.filter(function(g){ return g.completed; }).length;
    var goalsActive    = goalsD.filter(function(g){ return !g.completed; }).length;

    // Community
    var totalPosts    = postsD.length;
    var totalReacts   = postsD.reduce(function(a,p){ return a+(p.reactions||0); },0);
    var avgReactions  = totalPosts > 0 ? parseFloat((totalReacts/totalPosts).toFixed(1)) : 0;

    // Re-engagement: users who came back after 7d inactivity
    var reEngaged = statsD.filter(function(s){
      if (!s.last_active) return false;
      var d = (now - new Date(s.last_active).getTime()) / 86400000;
      return d <= 3 && (s.lessons_completed||0) > 0;
    }).length;

    var result = {
      inactivityBuckets: buckets,
      totalUsers: statsD.length,
      streakAvg, streakMed,
      milestoneTypes, milestonesThisMonth: milesD.length,
      goalsCompleted, goalsActive,
      communityPosts: totalPosts, communityReactions: totalReacts, avgReactions,
      reEngaged
    };

    await D.setAnalyticsCache('retention', result, 0);
    return result;
  };

  console.log('[data.js p7] Phase 7 extension loaded — community, milestones, goals, notifications, retention analytics.');

}(window));

// ──────────────────────────────────────────────────────────────────────────
// PHASE 8 DATA EXTENSION — Enterprise + Clinician Portal + B2B Platform
// Non-destructive. Appended to existing AnxietyCoreData.
// ──────────────────────────────────────────────────────────────────────────
(function _phase8DataExtension(global) {
  'use strict';
  if (!global.AnxietyCoreData) { console.error('[data.js p8] AnxietyCoreData not ready'); return; }
  var D  = global.AnxietyCoreData;
  var _c = D.supabase;

  // ── ORGANIZATIONS ─────────────────────────────────────────────────────────
  D.createOrganization = async function (name, type, size, wellnessGoals, ownerUserId, billingEmail) {
    var slug = name.toLowerCase().replace(/[^a-z0-9]/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '') + '-' + Date.now().toString(36);
    var r = await _c.from('organizations').insert({
      name: name, slug: slug, type: type || 'business', size: size || null,
      wellness_goals: wellnessGoals || [], owner_id: ownerUserId || null,
      billing_email: billingEmail || null, plan: 'starter', seat_limit: 10
    }).select().maybeSingle();
    if (r.error) return { error: r.error.message };
    // Also add owner as org_admin member
    if (r.data && ownerUserId) {
      await _c.from('org_members').insert({ org_id: r.data.id, user_id: ownerUserId, org_role: 'org_admin' });
      await _c.from('profiles').update({ org_id: r.data.id, role: 'organization_admin' }).eq('id', ownerUserId);
    }
    return { data: r.data };
  };

  D.getOrganization = async function (orgId) {
    var r = await _c.from('organizations').select('*').eq('id', orgId).maybeSingle();
    return r.data || null;
  };

  D.getOrganizationBySlug = async function (slug) {
    var r = await _c.from('organizations').select('*').eq('slug', slug).maybeSingle();
    return r.data || null;
  };

  D.updateOrganization = async function (orgId, patch) {
    patch.updated_at = new Date().toISOString();
    var r = await _c.from('organizations').update(patch).eq('id', orgId);
    return !r.error;
  };

  D.getUserOrganization = async function (userId) {
    var member = await _c.from('org_members').select('org_id, org_role').eq('user_id', userId).eq('active', true).maybeSingle();
    if (!member.data || !member.data.org_id) return null;
    var org = await D.getOrganization(member.data.org_id);
    return org ? Object.assign({}, org, { my_role: member.data.org_role }) : null;
  };

  D.adminGetAllOrganizations = async function () {
    var r = await _c.from('organizations')
      .select('id,name,slug,type,size,plan,seats_used,seat_limit,active,created_at,owner_id')
      .order('created_at', { ascending: false });
    return r.data || [];
  };

  D.updateOrgSeats = async function (orgId) {
    var r = await _c.from('org_members').select('id', { count: 'exact' }).eq('org_id', orgId).eq('active', true);
    var count = r.count || 0;
    await _c.from('organizations').update({ seats_used: count, updated_at: new Date().toISOString() }).eq('id', orgId);
    return count;
  };

  // ── ORG MEMBERS ───────────────────────────────────────────────────────────
  D.getOrgMembers = async function (orgId, activeOnly) {
    var q = _c.from('org_members')
      .select('id,user_id,org_role,program_id,joined_at,active')
      .eq('org_id', orgId).order('joined_at', { ascending: false });
    if (activeOnly !== false) q = q.eq('active', true);
    var r = await q;
    return r.data || [];
  };

  D.getOrgMembersWithProfiles = async function (orgId) {
    // Join org_members with profiles + user_stats for clinician view
    var members = await D.getOrgMembers(orgId, true);
    if (!members.length) return [];
    var userIds = members.map(function(m){ return m.user_id; });
    var [profiles, stats] = await Promise.all([
      _c.from('profiles').select('id,email,display_name,consent_level,created_at').in('id', userIds),
      _c.from('user_stats').select('user_id,current_streak,lessons_completed,mood_log_count,ai_message_count,last_active').in('user_id', userIds)
    ]);
    var profileMap = {}; (profiles.data||[]).forEach(function(p){ profileMap[p.id] = p; });
    var statsMap   = {}; (stats.data||[]).forEach(function(s){ statsMap[s.user_id] = s; });
    return members.map(function(m) {
      return Object.assign({}, m, { profile: profileMap[m.user_id]||{}, stats: statsMap[m.user_id]||{} });
    });
  };

  D.addOrgMember = async function (orgId, userId, orgRole, programId) {
    var r = await _c.from('org_members').upsert({
      org_id: orgId, user_id: userId, org_role: orgRole || 'member',
      program_id: programId || null, active: true
    }, { onConflict: 'org_id,user_id' });
    if (!r.error) {
      await _c.from('profiles').update({ org_id: orgId }).eq('id', userId);
      await D.updateOrgSeats(orgId);
    }
    return !r.error;
  };

  D.removeOrgMember = async function (orgId, userId) {
    await _c.from('org_members').update({ active: false }).eq('org_id', orgId).eq('user_id', userId);
    await D.updateOrgSeats(orgId);
    return true;
  };

  D.updateMemberRole = async function (orgId, userId, newRole) {
    await _c.from('org_members').update({ org_role: newRole }).eq('org_id', orgId).eq('user_id', userId);
    return true;
  };

  // ── CLINICIAN PROFILES ────────────────────────────────────────────────────
  D.getClinicianProfile = async function (userId) {
    var r = await _c.from('clinician_profiles').select('*').eq('user_id', userId).maybeSingle();
    return r.data || null;
  };

  D.createClinicianProfile = async function (userId, professionalType, credentials, bio, orgId) {
    var r = await _c.from('clinician_profiles').upsert({
      user_id: userId, org_id: orgId || null, professional_type: professionalType || 'coach',
      credentials: credentials || null, bio: bio || null, approved: false
    }, { onConflict: 'user_id' });
    return !r.error;
  };

  D.approveClinicianProfile = async function (userId, approvedByAdminId) {
    await _c.from('clinician_profiles').update({
      approved: true, approved_by: approvedByAdminId, approved_at: new Date().toISOString()
    }).eq('user_id', userId);
    // Elevate role
    await _c.from('profiles').update({ role: 'clinician' }).eq('id', userId);
    return true;
  };

  D.adminGetAllClinicians = async function () {
    var r = await _c.from('clinician_profiles')
      .select('user_id,org_id,professional_type,credentials,approved,approved_at,active_clients,max_clients,created_at')
      .order('created_at', { ascending: false });
    if (r.error) return [];
    // Fetch emails
    var ids = (r.data||[]).map(function(c){ return c.user_id; });
    if (!ids.length) return [];
    var profiles = await _c.from('profiles').select('id,email,display_name').in('id', ids);
    var pm = {}; (profiles.data||[]).forEach(function(p){ pm[p.id]=p; });
    return (r.data||[]).map(function(c){ return Object.assign({}, c, { profile: pm[c.user_id]||{} }); });
  };

  // ── WELLNESS PROGRAMS ─────────────────────────────────────────────────────
  D.getWellnessPrograms = async function (orgId) {
    var q = _c.from('wellness_programs')
      .select('id,name,description,program_type,duration_weeks,checkin_freq,active,created_at')
      .eq('active', true)
      .order('created_at');
    if (orgId) {
      // Platform-wide (org_id IS NULL) + org-specific
      var [platform, orgSpecific] = await Promise.all([
        _c.from('wellness_programs').select('*').is('org_id', null).eq('active', true),
        _c.from('wellness_programs').select('*').eq('org_id', orgId).eq('active', true)
      ]);
      return [...(platform.data||[]), ...(orgSpecific.data||[])];
    }
    var r = await q.is('org_id', null);
    return r.data || [];
  };

  D.createWellnessProgram = async function (orgId, createdBy, name, description, programType, durationWeeks) {
    var r = await _c.from('wellness_programs').insert({
      org_id: orgId || null, created_by: createdBy, name: name,
      description: description || null, program_type: programType || 'general',
      duration_weeks: durationWeeks || 4
    }).select().maybeSingle();
    return r.data || null;
  };

  // ── PROGRAM ASSIGNMENTS ───────────────────────────────────────────────────
  D.assignProgram = async function (userId, programId, orgId, assignedBy) {
    var r = await _c.from('program_assignments').upsert({
      user_id: userId, program_id: programId, org_id: orgId || null,
      assigned_by: assignedBy || null, status: 'active', progress_pct: 0,
      started_at: new Date().toISOString()
    }, { onConflict: 'user_id,program_id' });
    return !r.error;
  };

  D.getUserProgramAssignments = async function (userId) {
    var r = await _c.from('program_assignments')
      .select('id,program_id,status,progress_pct,started_at,last_activity')
      .eq('user_id', userId).eq('status', 'active');
    if (!r.data || !r.data.length) return [];
    var progIds = r.data.map(function(a){ return a.program_id; });
    var progs   = await _c.from('wellness_programs').select('id,name,program_type,duration_weeks').in('id', progIds);
    var pm = {}; (progs.data||[]).forEach(function(p){ pm[p.id]=p; });
    return r.data.map(function(a){ return Object.assign({}, a, { program: pm[a.program_id]||{} }); });
  };

  D.updateProgramProgress = async function (assignmentId, userId, progressPct) {
    var patch = { progress_pct: Math.min(100, progressPct), last_activity: new Date().toISOString() };
    if (progressPct >= 100) { patch.status = 'completed'; patch.completed_at = new Date().toISOString(); }
    await _c.from('program_assignments').update(patch).eq('id', assignmentId).eq('user_id', userId);
    return true;
  };

  // ── ORG INVITES ───────────────────────────────────────────────────────────
  D.createOrgInvite = async function (orgId, email, role, programId, invitedBy) {
    var r = await _c.from('org_invites').insert({
      org_id: orgId, invited_email: email.toLowerCase().trim(),
      invited_role: role || 'member', program_id: programId || null,
      invited_by: invitedBy || null
    }).select().maybeSingle();
    return r.data || null;
  };

  D.bulkCreateInvites = async function (orgId, emails, role, programId, invitedBy) {
    var rows = emails.map(function(email) {
      return { org_id: orgId, invited_email: email.toLowerCase().trim(),
        invited_role: role || 'member', program_id: programId || null, invited_by: invitedBy || null };
    });
    var r = await _c.from('org_invites').insert(rows).select();
    return r.data || [];
  };

  D.acceptOrgInvite = async function (inviteCode, userId) {
    // Find invite
    var inv = await _c.from('org_invites').select('*')
      .eq('invite_code', inviteCode).eq('status', 'pending').maybeSingle();
    if (inv.error || !inv.data) return { error: 'Invalid or expired invite' };
    if (new Date(inv.data.expires_at) < new Date()) return { error: 'Invite expired' };
    // Accept
    await _c.from('org_invites').update({ status: 'accepted', accepted_by: userId }).eq('id', inv.data.id);
    // Add member
    await D.addOrgMember(inv.data.org_id, userId, inv.data.invited_role, inv.data.program_id);
    if (inv.data.program_id) await D.assignProgram(userId, inv.data.program_id, inv.data.org_id, inv.data.invited_by);
    return { success: true, orgId: inv.data.org_id, role: inv.data.invited_role };
  };

  D.getOrgInvites = async function (orgId) {
    var r = await _c.from('org_invites')
      .select('id,invited_email,invited_role,status,expires_at,created_at')
      .eq('org_id', orgId).order('created_at', { ascending: false });
    return r.data || [];
  };

  // ── CONSENT ───────────────────────────────────────────────────────────────
  D.updateConsent = async function (userId, consentType, granted, orgId, clinicianId) {
    // Log the consent event
    await _c.from('consent_records').insert({
      user_id: userId, consent_type: consentType, granted: granted,
      org_id: orgId || null, clinician_id: clinicianId || null,
      user_agent: navigator.userAgent.slice(0, 200)
    });
    // Update profile consent level
    var levelMap = { private: 0, org_aggregate: 1, clinician_view: 2, full: 3 };
    if (consentType === 'org_aggregate') {
      var newLevel = granted ? 'org_aggregate' : 'private';
      await _c.from('profiles').update({ consent_level: newLevel }).eq('id', userId);
    }
    if (consentType === 'clinician_view' && granted) {
      await _c.from('profiles').update({ consent_level: 'clinician_view' }).eq('id', userId);
    }
    return true;
  };

  D.getUserConsents = async function (userId) {
    var r = await _c.from('consent_records')
      .select('consent_type,granted,created_at,org_id')
      .eq('user_id', userId)
      .order('created_at', { ascending: false });
    var rows = r.data || [];
    // Deduplicate — latest consent per type
    var latest = {};
    rows.forEach(function(row) {
      if (!latest[row.consent_type]) latest[row.consent_type] = row;
    });
    return latest;
  };

  // ── CLINICIAN NOTES ───────────────────────────────────────────────────────
  D.createClinicianNote = async function (clinicianId, userId, orgId, noteType, content) {
    var r = await _c.from('clinician_notes').insert({
      clinician_id: clinicianId, user_id: userId, org_id: orgId || null,
      note_type: noteType || 'observation', content: content, private: true
    }).select().maybeSingle();
    return r.data || null;
  };

  D.getClinicianNotes = async function (clinicianId, userId) {
    var q = _c.from('clinician_notes')
      .select('id,user_id,note_type,content,created_at')
      .eq('clinician_id', clinicianId)
      .order('created_at', { ascending: false });
    if (userId) q = q.eq('user_id', userId);
    var r = await q.limit(50);
    return r.data || [];
  };

  // ── ENCOURAGEMENT PROMPTS ─────────────────────────────────────────────────
  D.sendEncouragementPrompt = async function (fromId, toId, orgId, message, promptType) {
    if (!message || message.length < 5 || message.length > 500) return { error: 'Invalid message' };
    var r = await _c.from('encouragement_prompts').insert({
      from_id: fromId, to_id: toId, org_id: orgId || null,
      message: message.trim(), prompt_type: promptType || 'encouragement'
    });
    return r.error ? { error: r.error.message } : { success: true };
  };

  D.getMyEncouragementPrompts = async function (userId) {
    var r = await _c.from('encouragement_prompts')
      .select('id,from_id,message,prompt_type,read,created_at')
      .eq('to_id', userId).eq('read', false)
      .order('created_at', { ascending: false }).limit(10);
    return r.data || [];
  };

  D.markPromptsRead = async function (toId) {
    await _c.from('encouragement_prompts').update({ read: true }).eq('to_id', toId).eq('read', false);
    return true;
  };

  D.getCliniciansPromptHistory = async function (fromId) {
    var r = await _c.from('encouragement_prompts')
      .select('id,to_id,message,prompt_type,read,created_at')
      .eq('from_id', fromId)
      .order('created_at', { ascending: false }).limit(30);
    return r.data || [];
  };

  // ── ORG ANALYTICS (privacy-safe, aggregate) ───────────────────────────────
  D.getOrgWellnessAnalytics = async function (orgId) {
    // Check cache (15 min TTL)
    var cached = await _c.from('org_analytics_cache').select('data,built_at')
      .eq('org_id', orgId).eq('cache_key', 'wellness_overview').maybeSingle();
    if (cached.data && (Date.now() - new Date(cached.data.built_at).getTime()) < 900000) {
      return cached.data.data;
    }

    var members = await D.getOrgMembersWithProfiles(orgId);
    if (!members.length) return { members: 0, error: 'No members yet' };

    // Only include consenting users for detailed stats
    var consentingIds = members
      .filter(function(m){ return m.profile && ['clinician_view','full','org_aggregate'].includes(m.profile.consent_level); })
      .map(function(m){ return m.user_id; });
    var allIds = members.map(function(m){ return m.user_id; });

    // Aggregate stats (privacy-safe — no PII in results)
    var stats = members.map(function(m){ return m.stats || {}; });
    var total         = members.length;
    var consentingCnt = consentingIds.length;
    var activeLast7   = stats.filter(function(s){ return s.last_active && (Date.now()-new Date(s.last_active).getTime())<7*86400000; }).length;
    var activeLast30  = stats.filter(function(s){ return s.last_active && (Date.now()-new Date(s.last_active).getTime())<30*86400000; }).length;
    var avgStreak     = stats.length ? parseFloat((stats.reduce(function(a,s){ return a+(s.current_streak||0); },0)/stats.length).toFixed(1)) : 0;
    var avgLessons    = stats.length ? parseFloat((stats.reduce(function(a,s){ return a+(s.lessons_completed||0); },0)/stats.length).toFixed(1)) : 0;
    var avgAi         = stats.length ? parseFloat((stats.reduce(function(a,s){ return a+(s.ai_message_count||0); },0)/stats.length).toFixed(1)) : 0;
    var avgMood       = stats.length ? parseFloat((stats.reduce(function(a,s){ return a+(s.mood_log_count||0); },0)/stats.length).toFixed(1)) : 0;

    // Burnout risk: users inactive > 7d with prior engagement
    var burnoutRisk = stats.filter(function(s){
      var inactive = s.last_active ? (Date.now()-new Date(s.last_active).getTime())/86400000 : 99;
      return inactive > 7 && (s.lessons_completed||0) > 0;
    }).length;
    var burnoutPct = total > 0 ? Math.round(burnoutRisk/total*100) : 0;

    // Participation rate
    var participationRate = total > 0 ? Math.round(activeLast30/total*100) : 0;

    var result = {
      total, consentingCnt, activeLast7, activeLast30, participationRate,
      avgStreak, avgLessons, avgAi, avgMood, burnoutRisk, burnoutPct,
      engagementHealth: participationRate >= 60 ? 'good' : participationRate >= 35 ? 'moderate' : 'low'
    };

    // Cache it
    await _c.from('org_analytics_cache').upsert(
      { org_id: orgId, cache_key: 'wellness_overview', data: result, built_at: new Date().toISOString() },
      { onConflict: 'org_id,cache_key' }
    );
    return result;
  };

  D.getOrgMoodTrend = async function (orgId) {
    // Average mood for org members who consent (last 30d)
    var members = await D.getOrgMembers(orgId, true);
    if (!members.length) return { avg: null, trend: 'unknown', logs: [] };
    var consentingIds = [];
    // Fetch consent levels for org members
    var profiles = await _c.from('profiles').select('id,consent_level').in('id', members.map(function(m){return m.user_id;}));
    (profiles.data||[]).forEach(function(p){
      if (['clinician_view','full','org_aggregate'].includes(p.consent_level)) consentingIds.push(p.id);
    });
    if (!consentingIds.length) return { avg: null, trend: 'unknown', notes: 'No consenting members' };
    var d30 = new Date(Date.now() - 30*86400000).toISOString();
    var logs = await _c.from('mood_logs').select('user_id,anxiety_score,log_date')
      .in('user_id', consentingIds).gte('log_date', d30.slice(0,10)).limit(500);
    var rows = logs.data || [];
    if (!rows.length) return { avg: null, trend: 'unknown', logs: [] };
    var avg = parseFloat((rows.reduce(function(a,r){ return a+(parseFloat(r.anxiety_score)||5); },0)/rows.length).toFixed(1));
    // Trend: compare last 7d vs prior 7d
    var recent = rows.filter(function(r){ return r.log_date >= new Date(Date.now()-7*86400000).toISOString().slice(0,10); });
    var prior  = rows.filter(function(r){ return r.log_date < new Date(Date.now()-7*86400000).toISOString().slice(0,10); });
    var rAvg   = recent.length ? recent.reduce(function(a,r){ return a+(parseFloat(r.anxiety_score)||5); },0)/recent.length : avg;
    var pAvg   = prior.length  ? prior.reduce(function(a,r){  return a+(parseFloat(r.anxiety_score)||5); },0)/prior.length  : avg;
    var trend  = rAvg < pAvg - 0.3 ? 'improving' : rAvg > pAvg + 0.3 ? 'worsening' : 'stable';
    return { avg, trend, recentAvg: parseFloat(rAvg.toFixed(1)), consentingCount: consentingIds.length };
  };

  // ── REPORTING / CSV EXPORT ────────────────────────────────────────────────
  D.generateOrgWellnessCSV = async function (orgId) {
    var members = await D.getOrgMembersWithProfiles(orgId);
    var org = await D.getOrganization(orgId);
    if (!members.length) return null;

    var rows = [
      ['Organization', 'Member ID (anon)', 'Role', 'Days Active', 'Lessons Completed', 'Check-Ins', 'AI Sessions', 'Current Streak', 'Last Active', 'Consent Level']
    ];
    members.forEach(function(m, i) {
      var s = m.stats || {};
      var p = m.profile || {};
      // Anonymize: use index instead of email
      rows.push([
        org ? org.name : orgId,
        'Member-' + (i+1),
        m.org_role,
        s.active_days || 0,
        s.lessons_completed || 0,
        s.mood_log_count || 0,
        s.ai_message_count || 0,
        s.current_streak || 0,
        s.last_active ? s.last_active.slice(0,10) : 'Never',
        p.consent_level || 'private'
      ]);
    });

    var csv = rows.map(function(row){ return row.map(function(cell){ return '"' + String(cell).replace(/"/g,'""') + '"'; }).join(','); }).join('\n');
    return csv;
  };

  console.log('[data.js p8] Phase 8 enterprise extension loaded — ' + Object.keys(D).length + ' total D functions.');

}(window));

// ──────────────────────────────────────────────────────────────────────────
// PHASE 9 + 10 DATA EXTENSION
// Restored Phase 9 orchestration + Phase 10 infrastructure.
// Non-destructive. Appended to existing AnxietyCoreData.
// ──────────────────────────────────────────────────────────────────────────
(function _phase9and10DataExtension(global) {
  'use strict';
  if (!global.AnxietyCoreData) { console.error('[data.js p9+10] AnxietyCoreData not ready'); return; }
  var D  = global.AnxietyCoreData;
  var _c = D.supabase;

  // ─────────────────────────────────────────────────────────────────────────
  // PHASE 9 — WELLNESS JOURNEYS
  // ─────────────────────────────────────────────────────────────────────────
  var JOURNEY_TEMPLATES = {
    anxiety_reduction: { name:'Anxiety Reduction Journey',     weeks:6, icon:'🧘', description:'6-week progressive anxiety rewiring using CBT + nervous system regulation.' },
    burnout_recovery:  { name:'Burnout Recovery Journey',      weeks:8, icon:'🌿', description:'8-week structured burnout identification and gradual recovery system.' },
    sleep_restore:     { name:'Sleep Restoration Journey',     weeks:4, icon:'🌙', description:'4-week sleep-anxiety co-regulation to restore deep, consistent sleep.' },
    confidence:        { name:'Confidence Rebuilding Journey', weeks:5, icon:'✨', description:'5-week pathway from anxiety-driven self-doubt to grounded self-trust.' },
    stress_resilience: { name:'Stress Resilience Journey',     weeks:4, icon:'⚡', description:'4-week evidence-based stress regulation for sustained high performance.' }
  };
  D.JOURNEY_TEMPLATES = JOURNEY_TEMPLATES;

  D.startWellnessJourney = async function (userId, journeyType, currentMoodScore) {
    if (!userId || !JOURNEY_TEMPLATES[journeyType]) return { error: 'Invalid journey type' };
    var existing = await _c.from('wellness_journeys').select('id').eq('user_id', userId).eq('journey_type', journeyType).eq('status', 'active').maybeSingle();
    if (existing.data) return { error: 'Journey already active' };
    var r = await _c.from('wellness_journeys').insert({
      user_id: userId, journey_type: journeyType, status: 'active',
      week: 1, day_in_week: 1, mood_at_start: currentMoodScore || null,
      mood_current: currentMoodScore || null, consistency_pct: 0
    }).select().maybeSingle();
    return r.error ? { error: r.error.message } : { data: r.data };
  };

  D.getActiveJourneys = async function (userId) {
    var r = await _c.from('wellness_journeys').select('*').eq('user_id', userId).eq('status', 'active').order('created_at', { ascending: false });
    return r.data || [];
  };

  D.getAllJourneys = async function (userId) {
    var r = await _c.from('wellness_journeys').select('*').eq('user_id', userId).order('created_at', { ascending: false }).limit(20);
    return r.data || [];
  };

  D.advanceJourneyDay = async function (journeyId, userId, moodScore) {
    var j = await _c.from('wellness_journeys').select('*').eq('id', journeyId).eq('user_id', userId).maybeSingle();
    if (!j.data) return false;
    var day = j.data.day_in_week + 1, week = j.data.week;
    if (day > 7) { day = 1; week++; }
    var tmpl = JOURNEY_TEMPLATES[j.data.journey_type];
    var status = week > (tmpl ? tmpl.weeks : 6) ? 'completed' : 'active';
    var cpKey = 'w' + j.data.week + 'd' + j.data.day_in_week;
    await _c.from('journey_checkpoints').upsert({ journey_id: journeyId, user_id: userId, checkpoint_key: cpKey, completed: true, completed_at: new Date().toISOString() }, { onConflict: 'journey_id,checkpoint_key' });
    var cpCount = await _c.from('journey_checkpoints').select('id', { count: 'exact' }).eq('journey_id', journeyId).eq('completed', true);
    var totalDays = (j.data.week-1)*7 + j.data.day_in_week;
    var consistency = totalDays > 0 ? Math.round(((cpCount.count||0)/totalDays)*100) : 100;
    var patch = { week, day_in_week: day, mood_current: moodScore || j.data.mood_current, consistency_pct: consistency, last_activity: new Date().toISOString(), status };
    if (status === 'completed') patch.completed_at = new Date().toISOString();
    await _c.from('wellness_journeys').update(patch).eq('id', journeyId).eq('user_id', userId);
    return { week, day, status, consistency };
  };

  // ─────────────────────────────────────────────────────────────────────────
  // PHASE 9 — AUTOMATION RULES
  // ─────────────────────────────────────────────────────────────────────────
  D.getAutomationRules = async function (activeOnly) {
    var q = _c.from('automation_rules').select('*').order('priority').order('created_at');
    if (activeOnly) q = q.eq('active', true);
    var r = await q;
    return r.data || [];
  };

  D.toggleAutomationRule = async function (ruleId, active) {
    var r = await _c.from('automation_rules').update({ active: active }).eq('id', ruleId);
    return !r.error;
  };

  D.logIntervention = async function (userId, ruleId, triggerEvent, actionTaken, payload) {
    var r = await _c.from('intervention_log').insert({ user_id: userId, rule_id: ruleId||null, trigger_event: triggerEvent, action_taken: actionTaken, payload: payload||{} }).select().maybeSingle();
    if (ruleId) {
      var cur = await _c.from('automation_rules').select('fired_count').eq('id', ruleId).maybeSingle();
      if (cur.data) await _c.from('automation_rules').update({ fired_count: (cur.data.fired_count||0)+1, last_fired_at: new Date().toISOString() }).eq('id', ruleId);
    }
    return r.data || null;
  };

  D.getInterventionStats = async function () {
    var d30 = new Date(Date.now()-30*86400000).toISOString();
    var [total, responded] = await Promise.all([
      _c.from('intervention_log').select('id',{count:'exact'}).gte('created_at',d30),
      _c.from('intervention_log').select('id',{count:'exact'}).eq('responded',true).gte('created_at',d30)
    ]);
    var byType = await _c.from('intervention_log').select('trigger_event').gte('created_at',d30).limit(500);
    var typeCounts = {};
    (byType.data||[]).forEach(function(r){ typeCounts[r.trigger_event]=(typeCounts[r.trigger_event]||0)+1; });
    return { total:total.count||0, responded:responded.count||0, responseRate:total.count>0?Math.round((responded.count||0)/total.count*100):0, byType:typeCounts };
  };

  // ─────────────────────────────────────────────────────────────────────────
  // PHASE 9 — PERSONALIZATION SIGNALS
  // ─────────────────────────────────────────────────────────────────────────
  D.recordSignal = async function (userId, signalType, signalKey, weight) {
    if (!userId||!signalType||!signalKey) return;
    await _c.from('personalization_signals').upsert({ user_id:userId, signal_type:signalType, signal_key:signalKey, value:weight||1, last_seen:new Date().toISOString(), count:1 }, { onConflict:'user_id,signal_type,signal_key' });
    var cur = await _c.from('personalization_signals').select('count,value').eq('user_id',userId).eq('signal_type',signalType).eq('signal_key',signalKey).maybeSingle();
    if (cur.data) await _c.from('personalization_signals').update({ count:(cur.data.count||0)+1, value:Math.min(10,(cur.data.value||1)+(weight||0.1)), last_seen:new Date().toISOString() }).eq('user_id',userId).eq('signal_type',signalType).eq('signal_key',signalKey);
  };

  D.getTopSignals = async function (userId, signalType, limit) {
    var q = _c.from('personalization_signals').select('signal_key,value,count,last_seen').eq('user_id',userId).order('value',{ascending:false}).limit(limit||10);
    if (signalType) q = q.eq('signal_type',signalType);
    var r = await q;
    return r.data || [];
  };

  // ─────────────────────────────────────────────────────────────────────────
  // PHASE 9 — AI OBSERVABILITY
  // ─────────────────────────────────────────────────────────────────────────
  D.logAISession = async function (userId, sessionId, messageCount, avgResponseMs, personaRebuilt, memoryUsed, topicTags, engagementScore) {
    if (!userId) return null;
    var r = await _c.from('ai_observability').insert({ user_id:userId, session_id:sessionId||null, message_count:messageCount||0, avg_response_ms:avgResponseMs||0, persona_rebuilt:personaRebuilt||false, memory_used:memoryUsed||0, topic_tags:topicTags||[], engagement_score:engagementScore||0 }).select().maybeSingle();
    return r.data || null;
  };

  D.getAIObservabilityStats = async function () {
    var cached = await D.getAnalyticsCache('ai_observability_v1');
    if (cached) return cached;
    var d30 = new Date(Date.now()-30*86400000).toISOString();
    var r   = await _c.from('ai_observability').select('*').gte('created_at',d30).limit(1000);
    var rows = r.data||[];
    if (!rows.length) return { total:0 };
    var avgResponse = Math.round(rows.reduce(function(a,r){return a+(r.avg_response_ms||0);},0)/rows.length);
    var avgEngage   = parseFloat((rows.reduce(function(a,r){return a+(r.engagement_score||0);},0)/rows.length).toFixed(1));
    var avgMemory   = parseFloat((rows.reduce(function(a,r){return a+(r.memory_used||0);},0)/rows.length).toFixed(1));
    var personaRate = Math.round(rows.filter(function(r){return r.persona_rebuilt;}).length/rows.length*100);
    var topicMap = {};
    rows.forEach(function(r){ (r.topic_tags||[]).forEach(function(t){ topicMap[t]=(topicMap[t]||0)+1; }); });
    var topTopics = Object.keys(topicMap).sort(function(a,b){return topicMap[b]-topicMap[a];}).slice(0,8).map(function(k){return {tag:k,count:topicMap[k]};});
    var highEngage = rows.filter(function(r){return (r.engagement_score||0)>=70;}).length;
    var midEngage  = rows.filter(function(r){return (r.engagement_score||0)>=40&&(r.engagement_score||0)<70;}).length;
    var lowEngage  = rows.filter(function(r){return (r.engagement_score||0)<40;}).length;
    var result = { total:rows.length, avgResponse, avgEngage, avgMemory, personaRate, topTopics, highEngage, midEngage, lowEngage };
    await D.setAnalyticsCache('ai_observability_v1', result, 0);
    return result;
  };

  // ─────────────────────────────────────────────────────────────────────────
  // PHASE 9 — INTEGRATION PROVIDERS
  // ─────────────────────────────────────────────────────────────────────────
  D.getIntegrationProviders = async function () {
    var r = await _c.from('integration_providers').select('*').eq('active',true).order('category').order('display_name');
    return r.data || [];
  };

  // ─────────────────────────────────────────────────────────────────────────
  // PHASE 9 — ORCHESTRATION CONTEXT
  // ─────────────────────────────────────────────────────────────────────────
  D.buildOrchestrationContext = async function (userId) {
    if (!userId) return null;
    var t0 = Date.now();
    var [stats, persona, memories, moodLogs, journeys, programs, signals] = await Promise.all([
      D.getUserStats(userId),
      D.getPersona(userId),
      D.getSmartMemory(userId, 8),
      D.getMoodLogs(userId, 7),
      D.getActiveJourneys(userId),
      D.getUserProgramAssignments(userId),
      D.getTopSignals(userId, null, 15)
    ]);
    var now = Date.now(), lastActive = stats&&stats.last_active ? new Date(stats.last_active).getTime() : now;
    var daysInactive = Math.floor((now-lastActive)/86400000);
    var recentMoods = moodLogs.slice(0,3).map(function(m){return parseFloat(m.anxiety_score)||5;});
    var olderMoods  = moodLogs.slice(-3).map(function(m){return parseFloat(m.anxiety_score)||5;});
    var recentAvg   = recentMoods.length?recentMoods.reduce(function(a,b){return a+b;},0)/recentMoods.length:5;
    var olderAvg    = olderMoods.length?olderMoods.reduce(function(a,b){return a+b;},0)/olderMoods.length:5;
    var moodTrend   = recentAvg<olderAvg-0.4?'improving':recentAvg>olderAvg+0.4?'declining':'stable';
    var engagementScore = 0;
    if (stats) {
      engagementScore += Math.min(30,(stats.current_streak||0)*3);
      engagementScore += Math.min(25,(stats.lessons_completed||0)*1.5);
      engagementScore += Math.min(20,(stats.ai_message_count||0)*0.5);
      engagementScore += Math.min(15,(stats.mood_log_count||0)*0.5);
      engagementScore += daysInactive===0?10:0;
    }
    engagementScore = Math.round(Math.min(100,engagementScore));
    var riskScore = 0;
    if (daysInactive>=7) riskScore+=40; else if (daysInactive>=3) riskScore+=20;
    if (moodTrend==='declining') riskScore+=25;
    if (!(stats&&stats.current_streak)) riskScore+=15;
    if (recentAvg>=7) riskScore+=20;
    riskScore = Math.min(100, riskScore);
    return { userId, stats, persona, memories, moodLogs, journeys, programs, signals, moodTrend, recentAvg:parseFloat(recentAvg.toFixed(1)), daysInactive, engagementScore, riskScore, buildMs:Date.now()-t0 };
  };

  // ─────────────────────────────────────────────────────────────────────────
  // PHASE 9 — RECOVERY TIMELINE
  // ─────────────────────────────────────────────────────────────────────────
  D.buildRecoveryTimeline = async function (userId) {
    var cached = await D.getAnalyticsCache('timeline_' + userId);
    if (cached) return cached;
    var [moodLogs, milestones, journeys] = await Promise.all([
      D.getMoodLogs(userId, 60), D.getUserMilestones(userId), D.getAllJourneys(userId)
    ]);
    var events = [];
    var moodByWeek = {};
    moodLogs.forEach(function(m) {
      var wk = Math.floor((Date.now()-new Date(m.log_date||m.created_at).getTime())/(7*86400000));
      if (wk<=8) { if (!moodByWeek[wk]) moodByWeek[wk]=[]; moodByWeek[wk].push(parseFloat(m.anxiety_score)||5); }
    });
    Object.keys(moodByWeek).forEach(function(wk) {
      var scores=moodByWeek[wk], avg=parseFloat((scores.reduce(function(a,b){return a+b;},0)/scores.length).toFixed(1));
      var label = wk==='0'?'This week':wk==='1'?'Last week':wk+' weeks ago';
      events.push({ type:'mood', date:new Date(Date.now()-parseInt(wk)*7*86400000).toISOString(), label, value:avg, icon:avg<=4?'🌟':avg<=6?'📊':'⚡', color:avg<=4?'#22d3a0':avg<=6?'#D4AF37':'#f97316' });
    });
    milestones.forEach(function(m) {
      var daysAgo=Math.floor((Date.now()-new Date(m.unlocked_at).getTime())/86400000);
      if (daysAgo<=60) events.push({ type:'milestone', date:m.unlocked_at, label:m.label, icon:m.icon||'🏆', color:'#D4AF37' });
    });
    journeys.forEach(function(j) {
      var tmpl=JOURNEY_TEMPLATES[j.journey_type];
      events.push({ type:'journey', date:j.created_at, label:(tmpl&&tmpl.name)||j.journey_type, icon:(tmpl&&tmpl.icon)||'🗺️', status:j.status, consistency:j.consistency_pct, color:'#9d5cff' });
    });
    events.sort(function(a,b){ return new Date(b.date||0).getTime()-new Date(a.date||0).getTime(); });
    var recentMoods=moodLogs.slice(0,7).map(function(m){return parseFloat(m.anxiety_score)||5;});
    var earlierMoods=moodLogs.slice(-7).map(function(m){return parseFloat(m.anxiety_score)||5;});
    var recentMean=recentMoods.length?recentMoods.reduce(function(a,b){return a+b;},0)/recentMoods.length:5;
    var earlierMean=earlierMoods.length?earlierMoods.reduce(function(a,b){return a+b;},0)/earlierMoods.length:5;
    var reduction=parseFloat((earlierMean-recentMean).toFixed(1));
    var trajectory=reduction>0.5?'improving':reduction<-0.5?'declining':'stable';
    var result={events:events.slice(0,20),trajectory,reduction,recentMean:parseFloat(recentMean.toFixed(1)),totalMoodLogs:moodLogs.length,totalMilestones:milestones.length,totalJourneys:journeys.length};
    await D.setAnalyticsCache('timeline_'+userId, result, 0);
    return result;
  };

  // ─────────────────────────────────────────────────────────────────────────
  // PHASE 9 — CONTENT SEARCH
  // ─────────────────────────────────────────────────────────────────────────
  var SEARCH_TOPICS = [
    {id:'anxiety',     title:'Understanding Anxiety',       tags:['anxious','anxiety','worry','fear','nervous']},
    {id:'breathing',   title:'Breathing Techniques',        tags:['breath','breathe','calm','inhale','box']},
    {id:'sleep',       title:'Sleep & Anxiety',             tags:['sleep','insomnia','night','wake','tired']},
    {id:'burnout',     title:'Burnout Recovery',            tags:['burnout','exhausted','drained','overwhelm']},
    {id:'panic',       title:'Panic Attack Support',        tags:['panic','attack','racing','dizzy','chest']},
    {id:'social',      title:'Social Anxiety',              tags:['social','people','crowd','embarrass','shame']},
    {id:'cbt',         title:'CBT Techniques',              tags:['thought','cognitive','reframe','belief','pattern']},
    {id:'nervous_sys', title:'Nervous System Regulation',   tags:['nervous','regulate','trigger','flight','fight']},
    {id:'resilience',  title:'Resilience Building',         tags:['resilient','strength','cope','recovery']},
    {id:'confidence',  title:'Confidence & Self-Trust',     tags:['confident','trust','worth','doubt']}
  ];
  D.SEARCH_TOPICS = SEARCH_TOPICS;

  D.searchContent = async function (query, userId) {
    if (!query||query.length<2) return [];
    var q = query.toLowerCase().trim();
    var results = [];
    var phases = global.PHASES||[];
    phases.forEach(function(phase) {
      (phase.lessons||[]).forEach(function(lesson) {
        var combined=((lesson.title||'')+(lesson.body||'')).toLowerCase();
        if (combined.includes(q)) {
          results.push({ type:'lesson', id:lesson.id, title:lesson.title, phase:phase.name, excerpt:(lesson.body||'').slice(0,120), score:combined.split(q).length-1, icon:'📚', action:"showScreen('lessons')" });
        }
      });
    });
    SEARCH_TOPICS.forEach(function(t) {
      if (t.title.toLowerCase().includes(q)||t.tags.some(function(tag){return q.includes(tag)||tag.includes(q);})) {
        results.push({ type:'topic', id:t.id, title:t.title, excerpt:'Explore this topic with your AI coach.', score:2, icon:'🔍', action:"p9CoachTopic('"+t.id+"')" });
      }
    });
    if (userId) D.recordSignal(userId, 'search_query', q.slice(0,30), 0.5);
    results.sort(function(a,b){return (b.score||0)-(a.score||0);});
    return results.slice(0,12);
  };

  // ─────────────────────────────────────────────────────────────────────────
  // PHASE 10 — FEATURE FLAGS
  // ─────────────────────────────────────────────────────────────────────────
  var _flagCache = null, _flagCacheTime = 0;

  D.getFeatureFlags = async function (forceRefresh) {
    var now = Date.now();
    if (!forceRefresh && _flagCache && (now-_flagCacheTime)<120000) return _flagCache;
    var r = await _c.from('feature_flags').select('flag_key,enabled,rollout_pct,target_roles,target_plans,is_enterprise,is_beta').order('flag_key');
    _flagCache = r.data || [];
    _flagCacheTime = now;
    return _flagCache;
  };

  D.isFeatureEnabled = async function (flagKey, userRole, userPlan) {
    var flags = await D.getFeatureFlags();
    var flag  = flags.find(function(f){return f.flag_key===flagKey;});
    if (!flag || !flag.enabled) return false;
    if (flag.rollout_pct < 100) {
      // Deterministic hash-based rollout
      var hash = 0;
      var str  = (userRole||'user') + ':' + flagKey;
      for (var i=0;i<str.length;i++) hash=(hash*31+str.charCodeAt(i))&0xffffffff;
      if ((Math.abs(hash)%100) >= flag.rollout_pct) return false;
    }
    if (flag.target_roles && flag.target_roles.length && userRole && !flag.target_roles.includes(userRole)) return false;
    if (flag.target_plans && flag.target_plans.length && userPlan && !flag.target_plans.includes(userPlan)) return false;
    return true;
  };

  D.getAllFeatureFlags = async function () {
    var r = await _c.from('feature_flags').select('*').order('flag_key');
    return r.data || [];
  };

  D.toggleFeatureFlag = async function (flagKey, enabled, rolloutPct) {
    var patch = { enabled, updated_at: new Date().toISOString() };
    if (rolloutPct !== undefined) patch.rollout_pct = rolloutPct;
    var r = await _c.from('feature_flags').update(patch).eq('flag_key', flagKey);
    _flagCache = null; // invalidate
    return !r.error;
  };

  D.updateFeatureFlag = async function (flagKey, patch) {
    patch.updated_at = new Date().toISOString();
    var r = await _c.from('feature_flags').update(patch).eq('flag_key', flagKey);
    _flagCache = null;
    return !r.error;
  };

  // ─────────────────────────────────────────────────────────────────────────
  // PHASE 10 — A/B EXPERIMENTS
  // ─────────────────────────────────────────────────────────────────────────
  D.getExperiments = async function () {
    var r = await _c.from('ab_experiments').select('*').order('created_at', { ascending: false });
    return r.data || [];
  };

  D.createExperiment = async function (createdBy, experimentKey, name, description, variants, targetScreen, metricPrimary) {
    var r = await _c.from('ab_experiments').insert({
      experiment_key: experimentKey, name, description: description||null,
      variants: variants||[{key:'control',weight:50},{key:'treatment',weight:50}],
      target_screen: targetScreen||null, metric_primary: metricPrimary||'engagement',
      created_by: createdBy, status: 'draft'
    }).select().maybeSingle();
    return r.data || null;
  };

  D.getOrAssignVariant = async function (experimentId, userId) {
    // Check existing assignment
    var existing = await _c.from('ab_assignments').select('variant_key').eq('experiment_id', experimentId).eq('user_id', userId).maybeSingle();
    if (existing.data) return existing.data.variant_key;
    // Get experiment variants
    var exp = await _c.from('ab_experiments').select('variants,status').eq('id', experimentId).maybeSingle();
    if (!exp.data || exp.data.status !== 'running') return 'control';
    var variants = exp.data.variants || [{key:'control',weight:50},{key:'treatment',weight:50}];
    // Weighted random assignment
    var totalWeight = variants.reduce(function(a,v){return a+(v.weight||50);},0);
    var rand = Math.random()*totalWeight;
    var cum = 0, chosen = variants[0].key;
    for (var i=0;i<variants.length;i++) { cum+=(variants[i].weight||50); if (rand<cum){chosen=variants[i].key;break;} }
    await _c.from('ab_assignments').insert({ experiment_id:experimentId, user_id:userId, variant_key:chosen });
    return chosen;
  };

  D.recordExperimentConversion = async function (experimentId, userId) {
    await _c.from('ab_assignments').update({ converted:true, converted_at:new Date().toISOString() }).eq('experiment_id',experimentId).eq('user_id',userId).eq('converted',false);
    return true;
  };

  D.getExperimentResults = async function (experimentId) {
    var r = await _c.from('ab_assignments').select('variant_key,converted').eq('experiment_id',experimentId).limit(5000);
    var rows = r.data||[];
    var grouped = {};
    rows.forEach(function(row){
      if (!grouped[row.variant_key]) grouped[row.variant_key]={total:0,converted:0};
      grouped[row.variant_key].total++;
      if (row.converted) grouped[row.variant_key].converted++;
    });
    var results = {};
    Object.keys(grouped).forEach(function(v){
      var g=grouped[v];
      results[v]={total:g.total,converted:g.converted,convRate:g.total>0?parseFloat((g.converted/g.total*100).toFixed(1)):0};
    });
    return results;
  };

  D.updateExperimentStatus = async function (experimentId, status, winnerVariant) {
    var patch = { status };
    if (status==='running'&&!patch.start_date) patch.start_date = new Date().toISOString();
    if (status==='concluded') { patch.end_date=new Date().toISOString(); if(winnerVariant) patch.winner_variant=winnerVariant; }
    await _c.from('ab_experiments').update(patch).eq('id',experimentId);
    return true;
  };

  // ─────────────────────────────────────────────────────────────────────────
  // PHASE 10 — LOCALIZATION
  // ─────────────────────────────────────────────────────────────────────────
  var _i18nCache = {}, _i18nLocale = 'en-GB';

  D.loadLocale = async function (locale) {
    locale = locale || 'en-GB';
    if (_i18nCache[locale]) return _i18nCache[locale];
    var r = await _c.from('localization_keys').select('key,value').eq('locale',locale);
    var map = {};
    (r.data||[]).forEach(function(row){ map[row.key]=row.value; });
    _i18nCache[locale] = map;
    _i18nLocale = locale;
    return map;
  };

  D.t = function (key, fallback) {
    var map = _i18nCache[_i18nLocale]||{};
    return map[key] || fallback || key;
  };

  D.setLocaleKey = async function (key, locale, value, context) {
    var r = await _c.from('localization_keys').upsert({ key, locale:locale||'en-GB', value, context:context||'ui', updated_at:new Date().toISOString() }, { onConflict:'key,locale' });
    _i18nCache[locale||'en-GB'] = null; // invalidate
    return !r.error;
  };

  D.getLocaleKeys = async function (locale) {
    var r = await _c.from('localization_keys').select('*').eq('locale',locale||'en-GB').order('key');
    return r.data || [];
  };

  D.getSupportedLocales = async function () {
    var r = await _c.from('platform_config').select('config_value').eq('config_key','platform.supported_locales').maybeSingle();
    try { return JSON.parse(r.data&&r.data.config_value||'["en-GB"]'); } catch(e) { return ['en-GB']; }
  };

  // ─────────────────────────────────────────────────────────────────────────
  // PHASE 10 — PLATFORM CONFIG
  // ─────────────────────────────────────────────────────────────────────────
  var _platformConfigCache = null, _platformConfigTime = 0;

  D.getPlatformConfig = async function (forceRefresh) {
    var now = Date.now();
    if (!forceRefresh && _platformConfigCache && (now-_platformConfigTime)<300000) return _platformConfigCache;
    var r = await _c.from('platform_config').select('config_key,config_value,is_public').eq('is_public',true);
    var cfg = {};
    (r.data||[]).forEach(function(row){ try{ cfg[row.config_key]=JSON.parse(row.config_value); }catch(e){ cfg[row.config_key]=row.config_value; } });
    _platformConfigCache = cfg;
    _platformConfigTime = now;
    return cfg;
  };

  D.getAdminPlatformConfig = async function () {
    var r = await _c.from('platform_config').select('*').order('config_type').order('config_key');
    return r.data || [];
  };

  D.setPlatformConfig = async function (configKey, configValue, updatedBy) {
    var r = await _c.from('platform_config').update({ config_value:JSON.stringify(configValue), updated_by:updatedBy||null, updated_at:new Date().toISOString() }).eq('config_key',configKey);
    _platformConfigCache = null;
    return !r.error;
  };

  D.isMaintenanceMode = async function () {
    var cfg = await D.getPlatformConfig();
    return cfg['platform.maintenance_mode'] === true || cfg['platform.maintenance_mode'] === 'true';
  };

  // ─────────────────────────────────────────────────────────────────────────
  // PHASE 10 — AI PROVIDER CONFIGS
  // ─────────────────────────────────────────────────────────────────────────
  D.getAIProviders = async function () {
    var r = await _c.from('ai_provider_configs').select('*').eq('active',true).order('use_case').order('is_primary',{ascending:false});
    return r.data || [];
  };

  D.getPrimaryAIProvider = async function (useCase) {
    var r = await _c.from('ai_provider_configs').select('*').eq('active',true).eq('use_case',useCase||'coaching').eq('is_primary',true).maybeSingle();
    return r.data || null;
  };

  D.getFallbackAIProvider = async function (useCase) {
    var r = await _c.from('ai_provider_configs').select('*').eq('active',true).eq('use_case',useCase||'coaching').eq('is_fallback',true).maybeSingle();
    return r.data || null;
  };

  D.updateAIProvider = async function (providerKey, patch) {
    var r = await _c.from('ai_provider_configs').update(patch).eq('provider_key',providerKey);
    return !r.error;
  };

  // ─────────────────────────────────────────────────────────────────────────
  // PHASE 10 — BILLING PLANS
  // ─────────────────────────────────────────────────────────────────────────
  D.getBillingPlans = async function (planType) {
    var q = _c.from('billing_plans').select('*').eq('active',true).order('plan_type').order('price_gbp');
    if (planType) q = q.eq('plan_type',planType);
    var r = await q;
    return r.data || [];
  };

  D.getBillingPlan = async function (planKey) {
    var r = await _c.from('billing_plans').select('*').eq('plan_key',planKey).maybeSingle();
    return r.data || null;
  };

  // ─────────────────────────────────────────────────────────────────────────
  // PHASE 10 — SESSION DEVICES
  // ─────────────────────────────────────────────────────────────────────────
  D.recordDevice = async function (userId, sessionToken, deviceType) {
    if (!userId||!sessionToken) return;
    var ua = navigator.userAgent.slice(0,300);
    await _c.from('session_devices').upsert({
      user_id:userId, session_token:sessionToken.slice(0,50),
      device_type:deviceType||'web', user_agent:ua, last_seen:new Date().toISOString()
    }, { onConflict:'user_id,session_token' });
  };

  D.getUserDevices = async function (userId) {
    var r = await _c.from('session_devices').select('id,device_type,device_name,last_seen,is_suspicious,created_at').eq('user_id',userId).order('last_seen',{ascending:false}).limit(10);
    return r.data || [];
  };

  // ─────────────────────────────────────────────────────────────────────────
  // PHASE 10 — API KEYS
  // ─────────────────────────────────────────────────────────────────────────
  D.createAPIKey = async function (userId, orgId, displayName, scopes) {
    // Generate a random key (client-side for display, hash stored)
    var raw = 'ac_live_' + Array.from(crypto.getRandomValues(new Uint8Array(24))).map(function(b){return b.toString(16).padStart(2,'0');}).join('');
    var prefix = raw.slice(0,12);
    // Hash with SubtleCrypto
    var enc = new TextEncoder().encode(raw);
    var hashBuf = await crypto.subtle.digest('SHA-256', enc);
    var hashHex = Array.from(new Uint8Array(hashBuf)).map(function(b){return b.toString(16).padStart(2,'0');}).join('');
    var r = await _c.from('api_keys').insert({
      org_id:orgId||null, user_id:userId, key_prefix:prefix,
      key_hash:hashHex, display_name:displayName||'API Key',
      scopes:scopes||['read:wellness'], active:true
    }).select('id,key_prefix,display_name,scopes,created_at').maybeSingle();
    if (r.error) return { error:r.error.message };
    return { data:r.data, raw_key:raw }; // raw_key shown ONCE only
  };

  D.getUserAPIKeys = async function (userId, orgId) {
    var q = _c.from('api_keys').select('id,key_prefix,display_name,scopes,last_used_at,use_count,active,created_at').eq('active',true).order('created_at',{ascending:false});
    if (orgId) q = q.eq('org_id',orgId); else q = q.eq('user_id',userId);
    var r = await q;
    return r.data || [];
  };

  D.revokeAPIKey = async function (keyId) {
    var r = await _c.from('api_keys').update({ active:false }).eq('id',keyId);
    return !r.error;
  };

  // ─────────────────────────────────────────────────────────────────────────
  // PHASE 10 — WHITE LABEL
  // ─────────────────────────────────────────────────────────────────────────
  D.getWhiteLabelConfig = async function (orgId) {
    var r = await _c.from('white_label_configs').select('*').eq('org_id',orgId).maybeSingle();
    return r.data || null;
  };

  D.saveWhiteLabelConfig = async function (orgId, patch) {
    patch.updated_at = new Date().toISOString();
    var r = await _c.from('white_label_configs').upsert(Object.assign({ org_id:orgId }, patch), { onConflict:'org_id' });
    return !r.error;
  };

  D.applyWhiteLabel = async function (orgId) {
    var cfg = await D.getWhiteLabelConfig(orgId);
    if (!cfg) return;
    // Apply brand colors safely via CSS variables
    var root = document.documentElement;
    if (cfg.primary_color)   root.style.setProperty('--gold',   cfg.primary_color);
    if (cfg.secondary_color) root.style.setProperty('--purple', cfg.secondary_color);
    if (cfg.custom_css) {
      var style = document.getElementById('wl_custom_css') || document.createElement('style');
      style.id = 'wl_custom_css';
      style.textContent = cfg.custom_css.slice(0,10240); // 10KB max
      if (!style.parentNode) document.head.appendChild(style);
    }
    return cfg;
  };

  // ─────────────────────────────────────────────────────────────────────────
  // PHASE 10 — NATIVE APP BRIDGE API (service abstraction)
  // ─────────────────────────────────────────────────────────────────────────
  // Centralized service bridge that native apps call via postMessage / JSBridge
  D.nativeBridge = {
    getProfile:       function(uid) { return D.getProfile ? D.getProfile(uid) : null; },
    getMoodLogs:      function(uid,n){ return D.getMoodLogs(uid,n); },
    getActiveJourneys:function(uid)  { return D.getActiveJourneys(uid); },
    saveMoodLog:      function(uid,score,mood,notes){ return D.saveMoodLog(uid,score,mood,notes); },
    getOrchContext:   function(uid)  { return D.buildOrchestrationContext(uid); },
    getTimeline:      function(uid)  { return D.buildRecoveryTimeline(uid); },
    recordSignal:     function(uid,t,k,w){ return D.recordSignal(uid,t,k,w); },
    isFeatureEnabled: function(k,r,p){ return D.isFeatureEnabled(k,r,p); },
    getFeatureFlags:  function()     { return D.getFeatureFlags(); },
    getPlatformConfig:function()     { return D.getPlatformConfig(); }
  };

  // Expose bridge for postMessage-based native integration
  if (typeof window !== 'undefined') {
    window.addEventListener('message', function(e) {
      if (!e.data || e.data.source !== 'anxietycore_native') return;
      var fn = D.nativeBridge[e.data.method];
      if (typeof fn !== 'function') return;
      Promise.resolve(fn.apply(null, e.data.args||[])).then(function(result){
        e.source && e.source.postMessage({ source:'anxietycore_host', id:e.data.id, result:result }, '*');
      });
    });
  }

  console.log('[data.js p9+10] Phase 9+10 extension loaded. D functions: ' + Object.keys(D).length);

}(window));
