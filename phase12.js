/**
 * ============================================================
 * AnxietyCore — phase12.js
 * Next-Generation Emotional Intelligence Operating System
 * Phases 1–19 Frontend Implementation
 * ============================================================
 *
 * ARCHITECTURE RULES:
 *  - Additive only. Zero modifications to existing systems.
 *  - All showScreen/renderAdmin patches use _orig chaining.
 *  - All screens use id="p12-screen-*" to avoid collisions.
 *  - All Supabase calls gracefully degrade if table missing.
 *  - Mobile-first responsive layout throughout.
 *  - All async operations have loading + error states.
 *  - All state persists via AppStorage + Supabase.
 *
 * MODULES:
 *  1.  Emotional Digital Twin          (EDT)
 *  2.  AI Life Operating System        (AIOS)
 *  3.  Adaptive Recovery Plans         (ARP)
 *  4.  Intelligent Journaling          (IJ)
 *  5.  Voice Companion                 (VC)
 *  6.  Wearable Health Sync            (WHS)
 *  7.  Emotional Environment Detection (EED)
 *  8.  Community Support Layer         (CSL)
 *  9.  Wellness Marketplace            (WM)
 * 10.  Emotional Achievement Engine    (EAE)
 * 11.  Dynamic Emotional Audio         (DEA)
 * 12.  Wellness Worlds                 (WW)
 * 13.  EQ Scoring System              (EQS)
 * 14.  Proactive Outreach              (PO)
 * 15.  Hyper-Personalization           (HP)
 * 16.  Memory-Based Coaching           (MBC)
 * 17.  Adaptive Subscription           (ASE)
 * 18.  Wellness OS Hub                 (WOS)
 * 19.  Performance & Caching           (PERF)
 * ============================================================
 */
(function (global) {
  'use strict';

  // ── Boot guard ──────────────────────────────────────────
  var _attempts = 0;
  function _ready() {
    return typeof global.AnxietyCoreData !== 'undefined'
      && typeof global.showScreen === 'function'
      && typeof global.AppStorage !== 'undefined';
  }
  function _boot() {
    if (!_ready()) {
      if (++_attempts < 40) return setTimeout(_boot, 300);
      return console.error('[p12] deps not ready');
    }
    _init();
  }

  // ── Supabase shortcut ──────────────────────────────────
  function _sb() { return global.AnxietyCoreData && global.AnxietyCoreData.supabase; }

  // ── Safe Supabase query with graceful error handling ───
  async function _q(fn) {
    try { return await fn(); } catch (e) { console.warn('[p12]', e.message || e); return null; }
  }

  // ── State helpers ──────────────────────────────────────
  function _getState() { return global.AppStorage.getState(); }
  function _setState(patch) {
    var s = _getState();
    Object.assign(s, patch);
    global.AppStorage.setState(s);
  }

  // ── Current user ──────────────────────────────────────
  function _uid() {
    return (global.currentSupabaseUser && global.currentSupabaseUser.id)
      || _getState().userId || null;
  }

  // ── Toast helper ──────────────────────────────────────
  function _toast(msg, type) {
    if (typeof global.showToast === 'function') global.showToast(msg, type || '');
  }

  // ── Simple local cache (5-min TTL) ────────────────────
  var _cache = {};
  function _cacheGet(key) {
    var e = _cache[key];
    if (!e) return null;
    if (Date.now() - e.ts > 5 * 60 * 1000) { delete _cache[key]; return null; }
    return e.val;
  }
  function _cacheSet(key, val) { _cache[key] = { val, ts: Date.now() }; }

  // ── Utility: render a premium loading spinner ─────────
  function _loadingHTML(msg) {
    return '<div style="display:flex;align-items:center;gap:10px;padding:24px;color:var(--muted)">'
      + '<div style="width:18px;height:18px;border:2px solid rgba(212,175,55,0.3);border-top-color:#D4AF37;border-radius:50%;animation:p11-spin-slow 0.8s linear infinite;flex-shrink:0"></div>'
      + '<span style="font-size:0.82rem">' + (msg || 'Loading…') + '</span></div>';
  }

  // ── Utility: error state ───────────────────────────────
  function _errorHTML(msg) {
    return '<div style="padding:16px;border-radius:12px;background:rgba(255,107,107,0.06);border:1px solid rgba(255,107,107,0.15);font-size:0.8rem;color:#ff6b6b">'
      + '⚠️ ' + (msg || 'Something went wrong') + '</div>';
  }

  // ── Utility: glassmorphism card wrapper ────────────────
  function _glassCard(content, extra) {
    return '<div class="p11-glass" style="padding:20px;border-radius:20px;' + (extra || '') + '">' + content + '</div>';
  }

  // ── Utility: section label ─────────────────────────────
  function _secLabel(text) {
    return '<div style="font-size:0.68rem;font-weight:700;letter-spacing:2px;text-transform:uppercase;color:var(--muted);margin-bottom:12px">' + text + '</div>';
  }

  // ============================================================
  // ═══ CSS LAYER ═══════════════════════════════════════════════
  // ============================================================

  function _injectCSS() {
    if (document.getElementById('p12-css')) return;
    var s = document.createElement('style');
    s.id = 'p12-css';
    s.textContent = `
      /* ── P12 screen base ── */
      [id^="p12-screen"] {
        min-height: 100vh;
        padding: 80px 20px 120px;
        max-width: 680px;
        margin: 0 auto;
        animation: p11-fade-up 0.4s ease both;
      }
      .p12-page-header {
        margin-bottom: 28px;
      }
      .p12-page-title {
        font-size: 1.5rem;
        font-weight: 900;
        color: var(--text);
        letter-spacing: -0.5px;
      }
      .p12-page-sub {
        font-size: 0.82rem;
        color: var(--muted);
        margin-top: 4px;
        line-height: 1.6;
      }
      /* ── EDT ring ── */
      .p12-edt-ring {
        position: relative;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        flex-direction: column;
      }
      .p12-edt-ring svg { transform: rotate(-90deg); }
      .p12-edt-ring .label {
        position: absolute;
        text-align: center;
      }
      /* ── EQ bar ── */
      .p12-eq-bar {
        display: flex;
        align-items: center;
        gap: 10px;
        margin-bottom: 10px;
      }
      .p12-eq-label {
        font-size: 0.78rem;
        color: var(--muted);
        width: 140px;
        flex-shrink: 0;
      }
      .p12-eq-track {
        flex: 1;
        height: 6px;
        background: rgba(255,255,255,0.06);
        border-radius: 3px;
        overflow: hidden;
      }
      .p12-eq-fill {
        height: 100%;
        border-radius: 3px;
        transition: width 1.2s cubic-bezier(0.34,1.2,0.64,1);
      }
      .p12-eq-val {
        font-size: 0.78rem;
        font-weight: 700;
        color: var(--text);
        width: 36px;
        text-align: right;
      }
      /* ── Journal entry ── */
      .p12-journal-entry {
        padding: 16px 18px;
        border-radius: 14px;
        background: rgba(255,255,255,0.03);
        border: 1px solid rgba(255,255,255,0.07);
        margin-bottom: 10px;
        transition: all 0.25s;
        cursor: pointer;
      }
      .p12-journal-entry:hover {
        background: rgba(212,175,55,0.04);
        border-color: rgba(212,175,55,0.15);
        transform: translateY(-1px);
      }
      /* ── World card ── */
      .p12-world-card {
        border-radius: 20px;
        overflow: hidden;
        cursor: pointer;
        transition: all 0.3s cubic-bezier(0.34,1.2,0.64,1);
        border: 1px solid rgba(255,255,255,0.07);
        position: relative;
      }
      .p12-world-card:hover {
        transform: translateY(-4px) scale(1.02);
        box-shadow: 0 20px 40px rgba(0,0,0,0.4);
      }
      .p12-world-card.active-world {
        border-color: #D4AF37;
        box-shadow: 0 0 30px rgba(212,175,55,0.2);
      }
      /* ── Achievement card ── */
      .p12-achievement {
        display: flex;
        align-items: center;
        gap: 14px;
        padding: 14px 16px;
        border-radius: 14px;
        border: 1px solid rgba(255,255,255,0.07);
        background: rgba(255,255,255,0.03);
        margin-bottom: 8px;
        transition: all 0.25s;
      }
      .p12-achievement.earned {
        border-color: rgba(212,175,55,0.25);
        background: rgba(212,175,55,0.04);
      }
      .p12-achievement.locked { opacity: 0.4; }
      /* ── Marketplace card ── */
      .p12-mkt-card {
        border-radius: 18px;
        border: 1px solid rgba(255,255,255,0.08);
        background: rgba(255,255,255,0.03);
        overflow: hidden;
        margin-bottom: 12px;
        transition: all 0.3s;
      }
      .p12-mkt-card:hover {
        border-color: rgba(212,175,55,0.2);
        background: rgba(212,175,55,0.03);
        transform: translateY(-2px);
      }
      /* ── Health metric ── */
      .p12-health-metric {
        text-align: center;
        padding: 14px 10px;
        border-radius: 14px;
        border: 1px solid rgba(255,255,255,0.07);
        background: rgba(255,255,255,0.03);
      }
      /* ── Nav dot indicator ── */
      .p12-nav-dot {
        width: 6px; height: 6px;
        border-radius: 50%;
        background: #22d3a0;
        position: absolute;
        top: -1px; right: -1px;
        animation: p11-glow-pulse 2s infinite;
      }
      /* ── Outreach card ── */
      .p12-outreach-card {
        padding: 18px 20px;
        border-radius: 18px;
        border: 1px solid rgba(212,175,55,0.2);
        background: linear-gradient(135deg, rgba(212,175,55,0.06), rgba(34,211,160,0.03));
        position: relative;
        overflow: hidden;
        animation: p11-fade-up 0.4s ease both;
      }
      .p12-outreach-card::before {
        content: '';
        position: absolute;
        left: 0; top: 0; bottom: 0;
        width: 3px;
        background: linear-gradient(180deg, #D4AF37, #22d3a0);
        border-radius: 0 3px 3px 0;
      }
      /* ── Wearable import ── */
      .p12-wearable-source {
        display: flex;
        align-items: center;
        gap: 12px;
        padding: 14px 16px;
        border-radius: 14px;
        border: 1px solid rgba(255,255,255,0.07);
        background: rgba(255,255,255,0.03);
        margin-bottom: 8px;
        cursor: pointer;
        transition: all 0.25s;
      }
      .p12-wearable-source:hover {
        border-color: rgba(212,175,55,0.25);
        background: rgba(212,175,55,0.04);
      }
      @media (max-width: 480px) {
        [id^="p12-screen"] { padding: 70px 14px 100px; }
        .p12-eq-label { width: 110px; }
      }
    `;
    document.head.appendChild(s);
  }

  // ============================================================
  // ═══ MODULE 1: EMOTIONAL DIGITAL TWIN ═══════════════════════
  // ============================================================

  var _EDT = {
    data: null,
    lastComputed: 0
  };

  async function _computeEDT(userId) {
    var cached = _cacheGet('edt_' + userId);
    if (cached) return cached;

    var D = global.AnxietyCoreData;
    var [moodLogs, stats, onboarding] = await Promise.all([
      _q(() => D.getMoodLogs(userId, 30)),
      _q(() => D.getUserStats(userId)),
      _q(() => D.getOnboardingProfile(userId))
    ]);

    moodLogs = moodLogs || [];
    stats    = stats    || {};
    onboarding = onboarding || {};

    // Compute scores
    var scores    = moodLogs.map(function(m) { return parseFloat(m.anxiety_score) || 5; });
    var recentAvg = scores.length ? scores.slice(0, 7).reduce(function(a,b){return a+b;},0) / Math.min(7, scores.length) : 5;
    var trend7    = scores.length >= 7 ? scores[0] - scores[6] : 0;

    var burnout   = Math.min(100, Math.round(
      (recentAvg >= 8 ? 40 : recentAvg >= 6 ? 20 : 5)
      + ((stats.current_streak || 0) === 0 ? 20 : 0)
      + (trend7 > 1 ? 20 : 0)
      + ((stats.lessons_completed || 0) < 3 ? 15 : 0)
    ));

    var resilience = Math.min(100, Math.round(
      ((stats.current_streak || 0) * 3)
      + ((stats.lessons_completed || 0) * 2)
      + ((stats.mood_log_count || 0) * 1.5)
      + (recentAvg <= 4 ? 30 : recentAvg <= 6 ? 15 : 0)
    ));

    var panic = Math.min(100, Math.round(
      (recentAvg >= 8 ? 45 : recentAvg >= 7 ? 25 : 10)
      + (trend7 > 2 ? 25 : trend7 > 1 ? 10 : 0)
    ));

    var recovVelocity = scores.length >= 14
      ? Math.max(-10, Math.min(10, parseFloat(
          ((scores.slice(0,7).reduce(function(a,b){return a+b;},0)/7)
          - (scores.slice(7,14).reduce(function(a,b){return a+b;},0)/7)).toFixed(1)
        )))
      : 0;

    var twin = {
      burnout_risk_score: burnout,
      resilience_score:   resilience,
      panic_probability:  panic,
      recovery_velocity:  recovVelocity,
      emotional_baseline: { avg: parseFloat(recentAvg.toFixed(1)), trend: trend7 > 0.5 ? 'rising' : trend7 < -0.5 ? 'falling' : 'stable' },
      stress_cycles:      _detectStressCycles(moodLogs),
      last_computed_at:   new Date().toISOString()
    };

    // Persist to Supabase
    var sb = _sb();
    if (sb && userId) {
      _q(() => sb.from('emotional_digital_twin').upsert({ user_id: userId, ...twin, updated_at: new Date().toISOString() }));
    }

    _cacheSet('edt_' + userId, twin);
    _EDT.data = twin;
    return twin;
  }

  function _detectStressCycles(moodLogs) {
    var byDay = {};
    moodLogs.forEach(function(m) {
      var d = new Date(m.log_date || m.created_at);
      var dow = d.getDay();
      if (!byDay[dow]) byDay[dow] = [];
      byDay[dow].push(parseFloat(m.anxiety_score) || 5);
    });
    var days = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
    return Object.keys(byDay).map(function(k) {
      var arr = byDay[k], avg = arr.reduce(function(a,b){return a+b;},0)/arr.length;
      return { day: days[k], avg: parseFloat(avg.toFixed(1)) };
    }).sort(function(a,b){ return b.avg - a.avg; });
  }

  // EDT Screen
  function _renderEDTScreen() {
    var el = document.getElementById('p12-screen-edt');
    if (!el) return;
    el.innerHTML = _loadingHTML('Computing your emotional twin…');
    var uid = _uid();
    if (!uid) { el.innerHTML = _errorHTML('Sign in to access your Emotional Digital Twin'); return; }

    _computeEDT(uid).then(function(twin) {
      if (!twin) { el.innerHTML = _errorHTML('Could not load twin data'); return; }
      el.innerHTML = ''
        + '<div class="p12-page-header">'
        + '  <div style="display:flex;align-items:center;gap:10px;margin-bottom:8px">'
        + '    <span style="font-size:1.5rem">🧬</span>'
        + '    <div class="p12-page-title">Emotional Digital Twin</div>'
        + '  </div>'
        + '  <div class="p12-page-sub">Your predictive emotional model — recalculates with every check-in.</div>'
        + '</div>'

        // Main ring grid
        + '<div style="display:grid;grid-template-columns:repeat(2,1fr);gap:12px;margin-bottom:20px">'
        + _edtRing('Resilience', twin.resilience_score, '#22d3a0', '🛡️', 'Nervous system strength')
        + _edtRing('Burnout Risk', twin.burnout_risk_score, twin.burnout_risk_score > 60 ? '#ff6b6b' : '#D4AF37', '⚡', 'Depletion signal')
        + _edtRing('Panic Probability', twin.panic_probability, twin.panic_probability > 50 ? '#ff6b6b' : '#f59e0b', '🌊', 'Escalation forecast')
        + _edtRing('Recovery Velocity', Math.max(0, (twin.recovery_velocity + 10) * 5), '#a78bfa', '📈', (twin.recovery_velocity > 0 ? '+' : '') + twin.recovery_velocity + ' pt/week')
        + '</div>'

        // Stress cycle analysis
        + (twin.stress_cycles && twin.stress_cycles.length
          ? '<div style="margin-bottom:16px">' + _glassCard(
              _secLabel('Stress Cycle Analysis')
              + '<div style="font-size:0.8rem;color:var(--muted);margin-bottom:12px">Your highest-anxiety days, based on historical data.</div>'
              + '<div style="display:flex;gap:8px;flex-wrap:wrap">'
              + twin.stress_cycles.slice(0,4).map(function(c) {
                  var h = Math.round((c.avg / 10) * 56);
                  var col = c.avg >= 7 ? '#ff6b6b' : c.avg >= 5 ? '#D4AF37' : '#22d3a0';
                  return '<div style="text-align:center;flex:1;min-width:50px">'
                    + '<div style="height:60px;display:flex;align-items:flex-end;justify-content:center;margin-bottom:4px">'
                    + '<div style="width:28px;height:' + h + 'px;background:' + col + ';border-radius:4px 4px 0 0;opacity:0.8"></div>'
                    + '</div>'
                    + '<div style="font-size:0.72rem;font-weight:700;color:var(--text)">' + c.day + '</div>'
                    + '<div style="font-size:0.65rem;color:var(--muted)">' + c.avg + '</div>'
                    + '</div>';
                }).join('')
              + '</div>'
            ) + '</div>'
          : '')

        // Baseline status
        + _glassCard(
            _secLabel('Emotional Baseline')
            + '<div style="display:flex;align-items:center;gap:12px">'
            + '<div style="font-size:2.5rem;font-weight:900;color:'
            + (twin.emotional_baseline.avg <= 4 ? '#22d3a0' : twin.emotional_baseline.avg <= 6 ? '#D4AF37' : '#ff6b6b')
            + '">' + twin.emotional_baseline.avg + '</div>'
            + '<div>'
            + '  <div style="font-size:0.88rem;font-weight:700;color:var(--text)">7-Day Average</div>'
            + '  <div style="font-size:0.75rem;color:var(--muted);margin-top:2px">Trend: <span style="color:'
            + (twin.emotional_baseline.trend === 'falling' ? '#22d3a0' : twin.emotional_baseline.trend === 'rising' ? '#ff6b6b' : '#D4AF37')
            + '">' + (twin.emotional_baseline.trend === 'falling' ? '↓ Improving' : twin.emotional_baseline.trend === 'rising' ? '↑ Rising' : '→ Stable') + '</span></div>'
            + '</div>'
            + '<div style="margin-left:auto;font-size:0.72rem;color:var(--muted);text-align:right">Updated<br>' + new Date().toLocaleDateString('en-GB', { day:'numeric', month:'short' }) + '</div>'
            + '</div>'
          )

        + '<div style="margin-top:12px;font-size:0.72rem;color:var(--muted);text-align:center">Twin recalculates on every check-in. More data = higher accuracy.</div>';
    });
  }

  function _edtRing(label, value, color, icon, sub) {
    var pct    = Math.max(0, Math.min(100, Math.round(value)));
    var r      = 42, circ = 2 * Math.PI * r;
    var offset = circ - (pct / 100) * circ;
    return '<div class="p11-glass" style="padding:16px;border-radius:18px;text-align:center">'
      + '<div class="p12-edt-ring" style="margin:0 auto 10px">'
      + '<svg width="100" height="100" viewBox="0 0 100 100">'
      + '<circle cx="50" cy="50" r="' + r + '" fill="none" stroke="rgba(255,255,255,0.05)" stroke-width="7"/>'
      + '<circle cx="50" cy="50" r="' + r + '" fill="none" stroke="' + color + '" stroke-width="7" stroke-linecap="round"'
      + '  stroke-dasharray="' + circ.toFixed(1) + '" stroke-dashoffset="' + offset.toFixed(1) + '"'
      + '  style="transition:stroke-dashoffset 1.4s cubic-bezier(0.34,1.2,0.64,1)"/>'
      + '</svg>'
      + '<div class="label"><div style="font-size:1.3rem">' + icon + '</div><div style="font-size:0.9rem;font-weight:900;color:' + color + '">' + pct + '%</div></div>'
      + '</div>'
      + '<div style="font-size:0.78rem;font-weight:700;color:var(--text)">' + label + '</div>'
      + '<div style="font-size:0.68rem;color:var(--muted);margin-top:2px">' + sub + '</div>'
      + '</div>';
  }

  // ============================================================
  // ═══ MODULE 3: ADAPTIVE RECOVERY PLANS ══════════════════════
  // ============================================================

  var _RECOVERY_PHASES = [
    {
      key: 'stabilisation', name: 'Stabilisation', icon: '🌱', color: '#22d3a0',
      duration: '1–2 weeks',
      goal: 'Reduce acute anxiety, establish daily check-in habit',
      tasks: ['Complete daily check-in', 'Do 1 breathing session', 'Read Lesson 1', 'Practice 4-7-8 before sleep']
    },
    {
      key: 'regulation', name: 'Regulation', icon: '🌊', color: '#38bdf8',
      duration: '2–3 weeks',
      goal: 'Learn your anxiety arc and begin nervous system retraining',
      tasks: ['Complete 5 lessons', 'Identify 3 personal triggers', 'Practice grounding daily', 'Track mood for 7 days']
    },
    {
      key: 'reconstruction', name: 'Reconstruction', icon: '⚡', color: '#D4AF37',
      duration: '3–4 weeks',
      goal: 'Rebuild cognitive patterns and behavioral responses',
      tasks: ['Complete Phases 2–3 lessons', 'Write 3 journal entries', 'Identify safety signals', '14-day streak']
    },
    {
      key: 'resilience', name: 'Resilience', icon: '🛡️', color: '#a78bfa',
      duration: '4+ weeks',
      goal: 'Build lasting nervous system flexibility and emotional strength',
      tasks: ['30-day streak', 'Complete all core lessons', 'Resilience score > 70%', 'Help someone else in community']
    },
    {
      key: 'mastery', name: 'Mastery', icon: '💎', color: '#D4AF37',
      duration: 'Ongoing',
      goal: 'Maintain emotional excellence and support others',
      tasks: ['Maintain 7-day streak monthly', 'EQ score > 80%', 'Write monthly reflection', 'Share your story']
    }
  ];

  async function _getOrBuildRecoveryPlan(userId) {
    var sb = _sb();
    if (!sb) return null;

    var cached = _cacheGet('rplan_' + userId);
    if (cached) return cached;

    var r = await _q(() => sb.from('adaptive_recovery_plans').select('*').eq('user_id', userId).single());
    if (r && r.data) { _cacheSet('rplan_' + userId, r.data); return r.data; }

    // Build from current data
    var stats = await _q(() => global.AnxietyCoreData.getUserStats(userId)) || {};
    var lessons = stats.lessons_completed || 0;
    var streak  = stats.current_streak    || 0;

    var phase = lessons >= 15 && streak >= 14 ? 'resilience'
              : lessons >= 8  && streak >= 7  ? 'reconstruction'
              : lessons >= 3  && streak >= 3  ? 'regulation'
              : 'stabilisation';

    var plan = {
      user_id: userId,
      current_phase: phase,
      progress_score: Math.min(100, (lessons * 4) + (streak * 2)),
      recovery_plan: { phases: _RECOVERY_PHASES, personalized: true },
      next_recommendation: _getNextRec(phase, stats),
      updated_at: new Date().toISOString()
    };

    await _q(() => sb.from('adaptive_recovery_plans').upsert(plan));
    _cacheSet('rplan_' + userId, plan);
    return plan;
  }

  function _getNextRec(phase, stats) {
    var recs = {
      stabilisation: 'Complete your first 3 lessons this week. Focus on consistency over perfection.',
      regulation: 'Track your anxiety for 7 consecutive days. Patterns become visible with data.',
      reconstruction: 'Begin journaling. Written reflection accelerates cognitive restructuring by 40%.',
      resilience: 'Your nervous system is rebuilding. Challenge one anxiety trigger intentionally this week.',
      mastery: 'You\'ve built something real. Now share your journey — teaching reinforces mastery.'
    };
    return recs[phase] || recs.stabilisation;
  }

  function _renderRecoveryPlanScreen() {
    var el = document.getElementById('p12-screen-recovery');
    if (!el) return;
    el.innerHTML = _loadingHTML('Building your recovery plan…');
    var uid = _uid();
    if (!uid) { el.innerHTML = _errorHTML('Sign in required'); return; }

    _getOrBuildRecoveryPlan(uid).then(function(plan) {
      if (!plan) { el.innerHTML = _errorHTML('Could not load recovery plan'); return; }
      var currentPhaseObj = _RECOVERY_PHASES.find(function(p){return p.key===plan.current_phase;}) || _RECOVERY_PHASES[0];
      var currentIdx = _RECOVERY_PHASES.indexOf(currentPhaseObj);

      el.innerHTML = ''
        + '<div class="p12-page-header">'
        + '<div style="display:flex;align-items:center;gap:10px;margin-bottom:8px"><span style="font-size:1.5rem">🗺️</span><div class="p12-page-title">Adaptive Recovery Plan</div></div>'
        + '<div class="p12-page-sub">Your personalized path. Evolves as you progress.</div>'
        + '</div>'

        // Current phase hero
        + '<div style="margin-bottom:20px;padding:24px;border-radius:22px;background:linear-gradient(135deg,rgba(212,175,55,0.07),rgba(34,211,160,0.04));border:1px solid rgba(212,175,55,0.15);position:relative;overflow:hidden">'
        + '<div style="position:absolute;top:0;left:0;right:0;height:2px;background:linear-gradient(90deg,' + currentPhaseObj.color + ',#22d3a0)"></div>'
        + '<div style="font-size:0.65rem;font-weight:700;letter-spacing:2px;text-transform:uppercase;color:rgba(212,175,55,0.7);margin-bottom:8px">Current Phase</div>'
        + '<div style="display:flex;align-items:center;gap:12px;margin-bottom:12px">'
        + '  <span style="font-size:2rem">' + currentPhaseObj.icon + '</span>'
        + '  <div>'
        + '    <div style="font-size:1.2rem;font-weight:900;color:' + currentPhaseObj.color + '">' + currentPhaseObj.name + '</div>'
        + '    <div style="font-size:0.75rem;color:var(--muted)">' + currentPhaseObj.duration + ' · ' + currentPhaseObj.goal + '</div>'
        + '  </div>'
        + '</div>'
        + '<div class="p11-level-track"><div class="p11-level-fill" style="width:' + Math.round(plan.progress_score) + '%"></div></div>'
        + '<div style="display:flex;justify-content:space-between;margin-top:6px;font-size:0.68rem;color:var(--muted)">'
        + '  <span>Progress</span><span>' + Math.round(plan.progress_score) + '%</span>'
        + '</div>'
        + '</div>'

        // This week's tasks
        + _glassCard(
            _secLabel('This Week\'s Focus')
            + currentPhaseObj.tasks.map(function(t, i) {
                var done = false; // future: check against completions
                return '<div style="display:flex;align-items:center;gap:10px;padding:9px 0;border-bottom:1px solid rgba(255,255,255,0.04)">'
                  + '<div style="width:22px;height:22px;border-radius:6px;border:1px solid rgba(255,255,255,0.12);background:rgba(255,255,255,0.03);display:flex;align-items:center;justify-content:center;font-size:0.7rem;cursor:pointer;flex-shrink:0">' + (done ? '✓' : '') + '</div>'
                  + '<div style="font-size:0.82rem;color:var(--text)">' + t + '</div>'
                  + '</div>';
              }).join('')
            , 'margin-bottom:16px'
          )

        // AI recommendation
        + '<div class="p12-outreach-card" style="margin-bottom:20px">'
        + '<div style="font-size:0.65rem;font-weight:700;letter-spacing:2px;text-transform:uppercase;color:rgba(212,175,55,0.7);margin-bottom:8px">Next Recommendation</div>'
        + '<div style="font-size:0.88rem;color:var(--text);line-height:1.7">' + (plan.next_recommendation || '') + '</div>'
        + '</div>'

        // Phase journey
        + _glassCard(
            _secLabel('Recovery Journey')
            + '<div style="position:relative;padding-left:20px">'
            + '<div style="position:absolute;left:9px;top:8px;bottom:8px;width:2px;background:rgba(255,255,255,0.06)"></div>'
            + _RECOVERY_PHASES.map(function(p, i) {
                var state = i < currentIdx ? 'done' : i === currentIdx ? 'active' : 'future';
                var dotColor = state === 'done' ? '#22d3a0' : state === 'active' ? '#D4AF37' : 'rgba(255,255,255,0.1)';
                var dotBorder = state === 'active' ? '2px solid #D4AF37' : 'none';
                return '<div style="display:flex;gap:14px;align-items:flex-start;margin-bottom:14px;position:relative">'
                  + '<div style="width:18px;height:18px;border-radius:50%;background:' + dotColor + ';border:' + dotBorder + ';flex-shrink:0;margin-top:2px;' + (state === 'active' ? 'animation:p11-pulse-soft 2s infinite' : '') + ';position:relative;z-index:1"></div>'
                  + '<div style="opacity:' + (state === 'future' ? '0.4' : '1') + '">'
                  + '  <div style="font-size:0.85rem;font-weight:700;color:' + (state === 'active' ? p.color : 'var(--text)') + '">' + p.icon + ' ' + p.name + '</div>'
                  + '  <div style="font-size:0.72rem;color:var(--muted);margin-top:2px">' + p.goal + '</div>'
                  + '</div>'
                  + '</div>';
              }).join('')
            + '</div>'
          );
    });
  }

  // ============================================================
  // ═══ MODULE 4: INTELLIGENT JOURNALING ═══════════════════════
  // ============================================================

  var _JOURNAL_PROMPTS = [
    'What triggered your anxiety most today, and what story did your mind tell about it?',
    'Describe a moment today when you felt even slightly calmer. What caused it?',
    'What would you say to a close friend feeling exactly what you\'re feeling right now?',
    'Name the emotion you\'ve been avoiding today. Where do you feel it in your body?',
    'What pattern do you keep repeating when anxiety rises? What would the alternative look like?',
    'Write about a time your anxiety was completely wrong. What actually happened?',
    'What does your nervous system need most right now — and what\'s one small way you could give it that?',
    'If your anxiety were trying to protect you from something, what would it be?'
  ];

  function _analyzeJournalText(text) {
    var lower = text.toLowerCase();
    var patterns = [];
    var score    = 5;

    var stressWords = ['overwhelm', 'panic', 'anxious', 'scared', 'terrified', 'hopeless', 'can\'t', 'never', 'always', 'hate', 'terrible', 'awful'];
    var calmWords   = ['calm', 'peaceful', 'okay', 'better', 'relief', 'grateful', 'hopeful', 'progress', 'improving', 'good'];
    var cogWords    = ['think', 'believe', 'feel', 'thought', 'mind', 'worry', 'fear', 'expect'];

    var stressHits = stressWords.filter(function(w){return lower.includes(w);}).length;
    var calmHits   = calmWords.filter(function(w){return lower.includes(w);}).length;
    var cogHits    = cogWords.filter(function(w){return lower.includes(w);}).length;

    score = Math.max(1, Math.min(10, 5 + (stressHits * 0.8) - (calmHits * 0.7)));

    if (stressHits > 3)     patterns.push({ type: 'high_distress',     label: 'High Distress Language' });
    if (lower.includes('always') || lower.includes('never')) patterns.push({ type: 'catastrophising', label: 'All-or-Nothing Thinking' });
    if (lower.includes('should') || lower.includes('must'))  patterns.push({ type: 'should_statements', label: 'Should Statements' });
    if (lower.includes('what if'))                            patterns.push({ type: 'anticipatory',   label: 'Anticipatory Anxiety' });
    if (calmHits > 2)        patterns.push({ type: 'grounded',          label: 'Grounded Awareness' });
    if (cogHits > 3)         patterns.push({ type: 'self_aware',        label: 'Strong Self-Awareness' });

    var reflections = {
      high_distress:    'The language you\'re using reflects significant emotional load. Your nervous system is working hard. This is the right time for regulation — not problem-solving.',
      catastrophising:  '"Always" and "never" are signals the amygdala is running the show. These absolute terms rarely describe reality accurately.',
      should_statements:'These words create internal pressure and shame. Try replacing "I should" with "I could" and notice how the emotional charge shifts.',
      anticipatory:     '"What if" thinking keeps your nervous system on high alert for a threat that hasn\'t arrived. Bring your attention to what\'s actually true right now.',
      grounded:         'You\'re showing real grounding in this entry. This kind of observational language is exactly what emotional regulation looks like.',
      self_aware:       'The level of self-reflection here is valuable. This kind of awareness is the foundation of lasting change.'
    };

    var reflection = patterns.length
      ? (reflections[patterns[0].type] || 'Take a moment with what you\'ve written. There\'s important information here.')
      : 'This entry shows honest engagement with your inner world. That takes courage.';

    return { score: parseFloat(score.toFixed(1)), patterns, reflection, word_count: text.split(/\s+/).filter(Boolean).length };
  }

  function _renderJournalScreen() {
    var el = document.getElementById('p12-screen-journal');
    if (!el) return;
    var uid = _uid();
    var today  = new Date().getDay();
    var prompt = _JOURNAL_PROMPTS[today % _JOURNAL_PROMPTS.length];
    var savedText = '';

    el.innerHTML = ''
      + '<div class="p12-page-header">'
      + '<div style="display:flex;align-items:center;gap:10px;margin-bottom:8px"><span style="font-size:1.5rem">📓</span><div class="p12-page-title">Intelligent Journal</div></div>'
      + '<div class="p12-page-sub">Guided reflection with AI-powered emotional analysis.</div>'
      + '</div>'

      // Write tab + history tab
      + '<div style="display:flex;gap:8px;margin-bottom:20px" id="p12j-tabs">'
      + '<button onclick="p12JournalTab(\'write\')" id="p12jt-write" style="padding:8px 18px;border-radius:10px;font-size:0.82rem;font-weight:700;cursor:pointer;font-family:inherit;transition:all 0.2s;background:rgba(212,175,55,0.15);border:1px solid rgba(212,175,55,0.35);color:#D4AF37">✍️ Write</button>'
      + '<button onclick="p12JournalTab(\'history\')" id="p12jt-history" style="padding:8px 18px;border-radius:10px;font-size:0.82rem;font-weight:700;cursor:pointer;font-family:inherit;transition:all 0.2s;background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.08);color:var(--muted)">📖 History</button>'
      + '</div>'

      + '<div id="p12j-write">'
      // Prompt
      + '<div class="p12-outreach-card" style="margin-bottom:16px">'
      + '<div style="font-size:0.65rem;font-weight:700;letter-spacing:2px;text-transform:uppercase;color:rgba(212,175,55,0.7);margin-bottom:6px">Today\'s Prompt</div>'
      + '<div style="font-size:0.88rem;color:var(--text);line-height:1.7">' + prompt + '</div>'
      + '<button onclick="p12NewPrompt()" style="margin-top:10px;background:none;border:none;color:rgba(212,175,55,0.6);font-size:0.72rem;cursor:pointer;font-family:inherit;padding:0">Different prompt →</button>'
      + '</div>'
      // Editor
      + '<div class="p11-glass" style="padding:4px;border-radius:18px;margin-bottom:14px">'
      + '<textarea id="p12j-text" placeholder="Begin writing — no judgement, no editing, just honesty…" style="width:100%;min-height:180px;background:transparent;border:none;outline:none;color:var(--text);font-family:inherit;font-size:0.9rem;line-height:1.75;padding:18px;resize:vertical;border-radius:16px" oninput="p12JournalLive(this.value)"></textarea>'
      + '<div style="display:flex;justify-content:space-between;align-items:center;padding:8px 16px;border-top:1px solid rgba(255,255,255,0.05)">'
      + '  <span id="p12j-wc" style="font-size:0.7rem;color:var(--muted)">0 words</span>'
      + '  <button id="p12j-save" onclick="p12SaveJournal()" style="padding:9px 22px;border-radius:10px;background:linear-gradient(135deg,#D4AF37,#C49B2E);color:#000;font-weight:800;font-size:0.82rem;border:none;cursor:pointer;font-family:inherit;transition:all 0.2s">Save & Analyse</button>'
      + '</div>'
      + '</div>'
      // Analysis preview
      + '<div id="p12j-analysis"></div>'
      + '</div>'

      + '<div id="p12j-history" style="display:none"></div>';

    // Load history
    _loadJournalHistory(uid);
  }

  global.p12JournalTab = function (tab) {
    ['write','history'].forEach(function(t) {
      var btn = document.getElementById('p12jt-' + t);
      var pnl = document.getElementById('p12j-' + t);
      var active = t === tab;
      if (btn) {
        btn.style.background   = active ? 'rgba(212,175,55,0.15)' : 'rgba(255,255,255,0.04)';
        btn.style.borderColor  = active ? 'rgba(212,175,55,0.35)' : 'rgba(255,255,255,0.08)';
        btn.style.color        = active ? '#D4AF37' : 'var(--muted,#888)';
      }
      if (pnl) pnl.style.display = active ? 'block' : 'none';
    });
  };

  var _journalPromptIdx = 0;
  global.p12NewPrompt = function () {
    _journalPromptIdx = (_journalPromptIdx + 1) % _JOURNAL_PROMPTS.length;
    var promptEl = document.querySelector('.p12-outreach-card div[style*="0.88rem"]');
    if (promptEl) promptEl.textContent = _JOURNAL_PROMPTS[_journalPromptIdx];
  };

  global.p12JournalLive = function (val) {
    var wc = document.getElementById('p12j-wc');
    if (wc) wc.textContent = val.split(/\s+/).filter(Boolean).length + ' words';
  };

  global.p12SaveJournal = async function () {
    var textEl = document.getElementById('p12j-text');
    var text   = textEl ? textEl.value.trim() : '';
    if (!text || text.length < 20) { _toast('Write at least a few sentences ✏️', ''); return; }

    var analysis = _analyzeJournalText(text);
    var uid = _uid();

    // Show analysis immediately
    _renderJournalAnalysis(analysis);

    // Save to Supabase
    if (uid) {
      var sb = _sb();
      if (sb) {
        await _q(() => sb.from('intelligent_journal_entries').insert({
          user_id: uid,
          journal_text: text,
          emotional_analysis: analysis,
          mood_score: analysis.score,
          detected_patterns: analysis.patterns,
          ai_reflection: analysis.reflection,
          word_count: analysis.word_count,
          prompt_used: _JOURNAL_PROMPTS[_journalPromptIdx]
        }));
      }
      // Increment stats
      var stats = await _q(() => global.AnxietyCoreData.getUserStats(uid)) || {};
      await _q(() => _sb().from('user_stats').upsert({ user_id: uid, journal_count: (stats.journal_count || 0) + 1 }));
    }

    _toast('Journal saved & analysed 📓', 'success');
    if (textEl) textEl.value = '';
    var wc = document.getElementById('p12j-wc');
    if (wc) wc.textContent = '0 words';

    _cache['journal_history_' + uid] = null;
    _loadJournalHistory(uid);
  };

  function _renderJournalAnalysis(analysis) {
    var el = document.getElementById('p12j-analysis');
    if (!el) return;
    el.innerHTML = '<div style="margin-top:4px;padding:18px 20px;border-radius:16px;background:rgba(34,211,160,0.04);border:1px solid rgba(34,211,160,0.15);animation:p11-fade-up 0.4s ease">'
      + '<div style="font-size:0.65rem;font-weight:700;letter-spacing:2px;text-transform:uppercase;color:rgba(34,211,160,0.7);margin-bottom:12px">AI Emotional Analysis</div>'
      + '<div style="display:flex;align-items:center;gap:12px;margin-bottom:12px">'
      + '  <div style="text-align:center;flex-shrink:0">'
      + '    <div style="font-size:1.8rem;font-weight:900;color:' + (analysis.score <= 4 ? '#22d3a0' : analysis.score <= 6 ? '#D4AF37' : '#ff6b6b') + '">' + analysis.score + '</div>'
      + '    <div style="font-size:0.65rem;color:var(--muted)">Mood Score</div>'
      + '  </div>'
      + '  <div style="flex:1">'
      + (analysis.patterns.length
          ? '<div style="display:flex;flex-wrap:wrap;gap:5px;margin-bottom:8px">'
            + analysis.patterns.map(function(p) {
                return '<span class="p11-badge p11-badge-' + (p.type.includes('stress')||p.type.includes('catastro')||p.type.includes('should') ? 'red' : 'green') + '">' + p.label + '</span>';
              }).join('')
            + '</div>'
          : '')
      + '  </div>'
      + '</div>'
      + '<div style="font-size:0.82rem;color:var(--muted);line-height:1.75;border-top:1px solid rgba(255,255,255,0.05);padding-top:12px">'
      + '🧠 ' + analysis.reflection
      + '</div>'
      + '</div>';
  }

  async function _loadJournalHistory(uid) {
    var histEl = document.getElementById('p12j-history');
    if (!histEl) return;
    if (!uid) { histEl.innerHTML = _errorHTML('Sign in to see history'); return; }

    var cached = _cacheGet('journal_history_' + uid);
    if (cached) { _renderJournalHistoryList(cached); return; }

    var sb = _sb();
    if (!sb) return;
    var r = await _q(() => sb.from('intelligent_journal_entries').select('*').eq('user_id', uid).order('created_at', {ascending:false}).limit(20));
    var entries = (r && r.data) || [];
    _cacheSet('journal_history_' + uid, entries);
    _renderJournalHistoryList(entries);
  }

  function _renderJournalHistoryList(entries) {
    var el = document.getElementById('p12j-history');
    if (!el) return;
    if (!entries.length) {
      el.innerHTML = '<div style="text-align:center;padding:40px 20px;color:var(--muted);font-size:0.85rem">No journal entries yet.<br>Write your first entry above.</div>';
      return;
    }
    el.innerHTML = entries.map(function(e) {
      var date    = new Date(e.created_at).toLocaleDateString('en-GB', { weekday:'short', day:'numeric', month:'short' });
      var score   = e.mood_score || 5;
      var scoreColor = score <= 4 ? '#22d3a0' : score <= 6 ? '#D4AF37' : '#ff6b6b';
      var preview = (e.journal_text || '').substring(0, 100) + (e.journal_text && e.journal_text.length > 100 ? '…' : '');
      return '<div class="p12-journal-entry">'
        + '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px">'
        + '  <span style="font-size:0.72rem;color:var(--muted)">' + date + '</span>'
        + '  <span style="font-size:0.72rem;font-weight:700;color:' + scoreColor + '">' + score + '/10</span>'
        + '</div>'
        + '<div style="font-size:0.83rem;color:var(--muted);line-height:1.6">' + preview + '</div>'
        + (e.ai_reflection ? '<div style="margin-top:8px;font-size:0.75rem;color:rgba(34,211,160,0.7)">🧠 ' + e.ai_reflection.substring(0, 80) + '…</div>' : '')
        + '</div>';
    }).join('');
  }

  // ============================================================
  // ═══ MODULE 10: EMOTIONAL ACHIEVEMENT ENGINE ════════════════
  // ============================================================

  var _ALL_ACHIEVEMENTS = [
    { key:'first_checkin',    icon:'✅', title:'First Check-In',        desc:'You looked within. The journey begins.',              type:'milestone', growth:5,  condition: function(s){return (s.mood_log_count||0)>=1;} },
    { key:'streak_3',         icon:'🔥', title:'3-Day Streak',          desc:'Neural pathways are forming. Real change starts here.', type:'streak',   growth:10, condition: function(s){return (s.current_streak||0)>=3;} },
    { key:'streak_7',         icon:'⚡', title:'7-Day Streak',          desc:'One week of consistent self-work. Measurable rewiring.', type:'streak',   growth:20, condition: function(s){return (s.current_streak||0)>=7;} },
    { key:'streak_14',        icon:'💎', title:'14-Day Streak',         desc:'Two weeks. Your amygdala is physiologically smaller.',   type:'streak',   growth:35, condition: function(s){return (s.current_streak||0)>=14;} },
    { key:'streak_30',        icon:'🏆', title:'30-Day Streak',         desc:'Thirty days. This is who you are now.',                 type:'streak',   growth:60, condition: function(s){return (s.current_streak||0)>=30;} },
    { key:'lessons_3',        icon:'📚', title:'First Lessons',         desc:'You\'ve started actively rewiring.',                    type:'learning', growth:10, condition: function(s){return (s.lessons_completed||0)>=3;} },
    { key:'lessons_10',       icon:'🎓', title:'Halfway Scholar',       desc:'10 lessons. Your understanding has fundamentally shifted.', type:'learning', growth:25, condition: function(s){return (s.lessons_completed||0)>=10;} },
    { key:'lessons_20',       icon:'🌟', title:'Full Scholar',          desc:'All core lessons complete. You\'ve rewritten your manual.', type:'learning', growth:50, condition: function(s){return (s.lessons_completed||0)>=20;} },
    { key:'journal_1',        icon:'📓', title:'First Journal Entry',   desc:'Written reflection is one of the most powerful CBT tools.', type:'reflection', growth:8, condition: function(s){return (s.journal_count||0)>=1;} },
    { key:'journal_7',        icon:'✍️', title:'Reflective Practice',   desc:'7 entries. You\'re building the habit of self-observation.',type:'reflection', growth:20, condition: function(s){return (s.journal_count||0)>=7;} },
    { key:'coach_10',         icon:'🧠', title:'Deep Diver',            desc:'10 coach sessions. Real therapeutic depth is being built.', type:'coaching', growth:15, condition: function(s){return (s.ai_message_count||0)>=10;} },
    { key:'eq_60',            icon:'🔮', title:'EQ Builder',            desc:'Emotional intelligence score above 60. Significant growth.', type:'eq',      growth:25, condition: function(s){return (s.eq_score||0)>=60;} },
    { key:'eq_80',            icon:'💫', title:'EQ Master',             desc:'Above 80. You are operating from a place of rare clarity.', type:'eq',      growth:40, condition: function(s){return (s.eq_score||0)>=80;} }
  ];

  async function _loadAndCheckAchievements(userId) {
    var sb = _sb();
    if (!sb || !userId) return [];

    var [earnedRes, stats] = await Promise.all([
      _q(() => sb.from('emotional_achievements').select('achievement_key').eq('user_id', userId)),
      _q(() => global.AnxietyCoreData.getUserStats(userId))
    ]);

    var earned  = new Set((earnedRes && earnedRes.data || []).map(function(r){return r.achievement_key;}));
    var s       = stats || {};
    var newOnes = [];

    _ALL_ACHIEVEMENTS.forEach(function(a) {
      if (!earned.has(a.key) && a.condition(s)) {
        newOnes.push(a);
        earned.add(a.key);
        _q(() => sb.from('emotional_achievements').insert({
          user_id: userId,
          achievement_key: a.key,
          achievement_type: a.type,
          achievement_title: a.title,
          achievement_desc: a.desc,
          emotional_growth_score: a.growth
        }));
      }
    });

    // Celebrate new ones
    newOnes.forEach(function(a) {
      setTimeout(function() { _celebrateAchievement(a); }, 1000);
    });

    return { earned: Array.from(earned), stats: s };
  }

  function _celebrateAchievement(a) {
    var overlay = document.createElement('div');
    overlay.style.cssText = 'position:fixed;bottom:100px;right:20px;z-index:99990;animation:p11-slide-in 0.5s ease;cursor:pointer;max-width:300px';
    overlay.onclick = function(){ overlay.remove(); };
    overlay.innerHTML = '<div style="padding:16px 18px;border-radius:18px;background:rgba(8,8,16,0.96);border:1px solid rgba(212,175,55,0.3);box-shadow:0 20px 40px rgba(0,0,0,0.5);backdrop-filter:blur(20px)">'
      + '<div style="display:flex;align-items:center;gap:12px">'
      + '  <div style="font-size:2rem;animation:p11-bounce-in 0.5s ease">' + a.icon + '</div>'
      + '  <div>'
      + '    <div style="font-size:0.65rem;font-weight:700;letter-spacing:2px;text-transform:uppercase;color:#D4AF37">Achievement Unlocked</div>'
      + '    <div style="font-size:0.92rem;font-weight:800;color:var(--text);margin-top:2px">' + a.title + '</div>'
      + '    <div style="font-size:0.72rem;color:var(--muted);margin-top:2px">' + a.desc.substring(0, 60) + '</div>'
      + '  </div>'
      + '</div>'
      + '</div>';
    document.body.appendChild(overlay);
    setTimeout(function(){ if (overlay.parentNode) overlay.remove(); }, 5000);
  }

  function _renderAchievementsScreen() {
    var el = document.getElementById('p12-screen-achievements');
    if (!el) return;
    el.innerHTML = _loadingHTML('Loading achievements…');
    var uid = _uid();
    if (!uid) { el.innerHTML = _errorHTML('Sign in required'); return; }

    _loadAndCheckAchievements(uid).then(function(result) {
      if (!result) { el.innerHTML = _errorHTML('Could not load achievements'); return; }
      var earned = result.earned || [];
      var stats  = result.stats  || {};
      var totalGrowth = _ALL_ACHIEVEMENTS.filter(function(a){return earned.includes(a.key);}).reduce(function(acc,a){return acc+a.growth;},0);

      el.innerHTML = ''
        + '<div class="p12-page-header">'
        + '<div style="display:flex;align-items:center;gap:10px;margin-bottom:8px"><span style="font-size:1.5rem">🏆</span><div class="p12-page-title">Achievements</div></div>'
        + '<div class="p12-page-sub">Milestones on your emotional growth journey.</div>'
        + '</div>'

        // Stats row
        + '<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-bottom:20px">'
        + _miniStat(earned.length + '', 'Unlocked', '#D4AF37')
        + _miniStat((_ALL_ACHIEVEMENTS.length - earned.length) + '', 'Remaining', 'var(--muted)')
        + _miniStat(totalGrowth + '', 'Growth XP', '#22d3a0')
        + '</div>'

        // Achievement groups
        + ['streak','learning','reflection','coaching','milestone','eq'].map(function(type) {
            var group = _ALL_ACHIEVEMENTS.filter(function(a){return a.type===type;});
            var labels = {streak:'🔥 Consistency', learning:'📚 Learning', reflection:'📓 Reflection', coaching:'🧠 Coaching', milestone:'✅ Milestones', eq:'🔮 EQ Growth'};
            return '<div style="margin-bottom:16px">'
              + _secLabel(labels[type] || type)
              + group.map(function(a) {
                  var isEarned = earned.includes(a.key);
                  return '<div class="p12-achievement ' + (isEarned ? 'earned' : 'locked') + '">'
                    + '<div style="font-size:1.5rem;flex-shrink:0;' + (isEarned ? '' : 'filter:grayscale(100%)') + '">' + a.icon + '</div>'
                    + '<div style="flex:1">'
                    + '  <div style="font-size:0.85rem;font-weight:700;color:' + (isEarned ? 'var(--text)' : 'rgba(255,255,255,0.3)') + '">' + a.title + '</div>'
                    + '  <div style="font-size:0.72rem;color:' + (isEarned ? 'var(--muted)' : 'rgba(255,255,255,0.15)') + ';margin-top:2px">' + a.desc + '</div>'
                    + '</div>'
                    + '<div style="text-align:right;flex-shrink:0">'
                    + '  <div style="font-size:0.75rem;font-weight:700;color:' + (isEarned ? '#D4AF37' : 'rgba(255,255,255,0.1)') + '">+' + a.growth + ' XP</div>'
                    + (isEarned ? '<div style="font-size:0.65rem;color:var(--muted)">Earned</div>' : '<div style="font-size:0.65rem;color:rgba(255,255,255,0.15)">Locked</div>')
                    + '</div>'
                    + '</div>';
                }).join('')
              + '</div>';
          }).join('');
    });
  }

  function _miniStat(val, label, color) {
    return '<div class="p11-glass" style="padding:14px;border-radius:14px;text-align:center">'
      + '<div style="font-size:1.5rem;font-weight:900;color:' + color + '">' + val + '</div>'
      + '<div style="font-size:0.68rem;color:var(--muted);margin-top:2px">' + label + '</div>'
      + '</div>';
  }

  // ============================================================
  // ═══ MODULE 12: WELLNESS WORLDS ═════════════════════════════
  // ============================================================

  var _WORLDS = [
    { key:'calm_forest',   name:'Calm Forest',    icon:'🌿', gradient:'linear-gradient(135deg,#1a3a2a,#0d1a0f)', desc:'Ancient trees, birdsong', premium:false,
      sounds:'forest', mood:'calm', particles:'#22d3a0' },
    { key:'breathing_ocean', name:'Breathing Ocean', icon:'🌊', gradient:'linear-gradient(135deg,#0a1628,#0f3460)', desc:'Rhythmic waves, sea air', premium:false,
      sounds:'ocean', mood:'calm', particles:'#38bdf8' },
    { key:'night_sky',     name:'Night Sky',      icon:'🌌', gradient:'linear-gradient(135deg,#0a0a1a,#1a1040)', desc:'Stars, silence, perspective', premium:false,
      sounds:'night', mood:'recovery', particles:'#a78bfa' },
    { key:'morning_light', name:'Morning Light',  icon:'🌅', gradient:'linear-gradient(135deg,#1a0f00,#3d2005)', desc:'Golden hour, warmth', premium:true,
      sounds:'focus', mood:'motivated', particles:'#f59e0b' },
    { key:'deep_focus',    name:'Deep Focus',     icon:'⚡', gradient:'linear-gradient(135deg,#0a0f1a,#0f1a2d)', desc:'Clarity, peak performance', premium:true,
      sounds:'focus', mood:'motivated', particles:'#38bdf8' },
    { key:'recovery_spa',  name:'Recovery Spa',   icon:'💎', gradient:'linear-gradient(135deg,#1a0f0a,#2d1a0a)', desc:'Warmth, healing, restoration', premium:true,
      sounds:'rain', mood:'recovery', particles:'#D4AF37' }
  ];

  var _activeWorld = null;

  function _renderWorldsScreen() {
    var el = document.getElementById('p12-screen-worlds');
    if (!el) return;
    var uid   = _uid();
    var state = _getState();
    var tier  = (global.currentUserProfile && global.currentUserProfile.tier) || state.userTier || state.tier || '';
    var isPremium = ['Core','Executive','Elite'].includes(tier);

    el.innerHTML = ''
      + '<div class="p12-page-header">'
      + '<div style="display:flex;align-items:center;gap:10px;margin-bottom:8px"><span style="font-size:1.5rem">🌍</span><div class="p12-page-title">Wellness Worlds</div></div>'
      + '<div class="p12-page-sub">Immersive emotional environments. Each world adapts your app\'s visuals and sound.</div>'
      + '</div>'
      + '<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:14px">'
      + _WORLDS.map(function(w) {
          var locked  = w.premium && !isPremium;
          var isActive = _activeWorld === w.key;
          return '<div class="p12-world-card ' + (isActive ? 'active-world' : '') + '" onclick="p12EnterWorld(\'' + w.key + '\')" style="' + (locked ? 'opacity:0.5;' : '') + '">'
            + '<div style="height:120px;' + (locked ? 'filter:grayscale(80%)' : '') + ';background:' + w.gradient + ';display:flex;align-items:center;justify-content:center;position:relative">'
            + (isActive ? '<div style="position:absolute;top:10px;right:10px;background:rgba(212,175,55,0.9);border-radius:20px;padding:3px 8px;font-size:0.65rem;font-weight:700;color:#000">ACTIVE</div>' : '')
            + (locked ? '<div style="position:absolute;top:10px;right:10px;background:rgba(0,0,0,0.5);border-radius:20px;padding:3px 8px;font-size:0.65rem;font-weight:700;color:rgba(255,255,255,0.5)">PREMIUM</div>' : '')
            + '<span style="font-size:3rem">' + w.icon + '</span>'
            + '</div>'
            + '<div style="padding:14px 16px">'
            + '  <div style="font-size:0.9rem;font-weight:800;color:var(--text)">' + w.name + '</div>'
            + '  <div style="font-size:0.73rem;color:var(--muted);margin-top:3px">' + w.desc + '</div>'
            + '  <button onclick="event.stopPropagation();p12EnterWorld(\'' + w.key + '\')" style="margin-top:10px;width:100%;padding:8px;border-radius:10px;font-size:0.78rem;font-weight:700;cursor:pointer;font-family:inherit;transition:all 0.2s;'
            + (locked ? 'background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.08);color:rgba(255,255,255,0.3);cursor:not-allowed'
                      : isActive ? 'background:rgba(212,175,55,0.15);border:1px solid rgba(212,175,55,0.35);color:#D4AF37'
                                 : 'background:rgba(34,211,160,0.1);border:1px solid rgba(34,211,160,0.25);color:#22d3a0')
            + '">'
            + (locked ? '🔒 Unlock with Premium' : isActive ? '✓ Active World' : 'Enter World')
            + '</button>'
            + '</div>'
            + '</div>';
        }).join('')
      + '</div>';
  }

  global.p12EnterWorld = function (key) {
    var world = _WORLDS.find(function(w){return w.key===key;});
    if (!world) return;

    var state = _getState();
    var tier  = (global.currentUserProfile && global.currentUserProfile.tier) || state.userTier || '';
    if (world.premium && !['Core','Executive','Elite'].includes(tier)) {
      _toast('Unlock Premium to enter ' + world.name + ' 🔒', '');
      if (typeof global.showScreen === 'function') global.showScreen('pricing');
      return;
    }

    _activeWorld = key;
    _setState({ p12_active_world: key });

    // Apply world theme
    document.body.style.transition = 'background 3s ease';
    document.body.style.background = world.gradient;

    // Apply particle color
    if (global.setEmotionalState) global.setEmotionalState(world.mood, 4);

    // Play world sound
    if (global.p11PlaySound) global.p11PlaySound(world.sounds);

    _toast('Entering ' + world.name + ' ' + world.icon, 'success');

    // Re-render to show active state
    setTimeout(function() { _renderWorldsScreen(); }, 100);
  };

  // ============================================================
  // ═══ MODULE 13: EQ SCORING SYSTEM ═══════════════════════════
  // ============================================================

  async function _computeEQScore(userId) {
    var cached = _cacheGet('eq_' + userId);
    if (cached) return cached;

    var [stats, moodLogs, achievements] = await Promise.all([
      _q(() => global.AnxietyCoreData.getUserStats(userId)),
      _q(() => global.AnxietyCoreData.getMoodLogs(userId, 30)),
      _q(() => _sb() && _sb().from('emotional_achievements').select('achievement_key,emotional_growth_score').eq('user_id', userId))
    ]);

    stats        = stats || {};
    moodLogs     = moodLogs || [];
    var ach      = (achievements && achievements.data) || [];
    var achGrowth = ach.reduce(function(a,b){return a+(b.emotional_growth_score||0);},0);

    var scores = moodLogs.map(function(m){return parseFloat(m.anxiety_score)||5;});
    var variance = scores.length > 1 ? scores.reduce(function(acc, s) {
      var avg = scores.reduce(function(a,b){return a+b;},0)/scores.length;
      return acc + Math.pow(s - avg, 2);
    }, 0) / scores.length : 4;
    var stability = Math.max(0, Math.min(100, 100 - (variance * 10)));

    var resilience   = Math.min(100, ((stats.current_streak||0)*3) + ((stats.lessons_completed||0)*2) + (achGrowth * 0.3));
    var flexibility  = Math.min(100, 40 + ((stats.mood_log_count||0)*1.5) + ((stats.journal_count||0)*3));
    var calmStability= Math.round(stability);
    var burnoutRisk  = Math.min(100, 50 - ((stats.current_streak||0)*2) + (scores.slice(0,7).reduce(function(a,b){return a+b;},0) / Math.max(1, scores.length) * 5));
    var overall      = Math.round((resilience + flexibility + calmStability + Math.max(0,100-burnoutRisk)) / 4);

    var eq = {
      resilience_index:      Math.round(Math.min(100, resilience)),
      burnout_risk_index:    Math.round(Math.max(0, Math.min(100, burnoutRisk))),
      calmness_stability:    calmStability,
      emotional_flexibility: Math.round(Math.min(100, flexibility)),
      overall_eq_score:      overall,
      week_number:           Math.floor(Date.now() / (7 * 86400000))
    };

    var sb = _sb();
    if (sb && userId) {
      _q(() => sb.from('emotional_intelligence_scores').upsert({ user_id: userId, ...eq, computed_at: new Date().toISOString() }));
      _q(() => sb.from('user_stats').upsert({ user_id: userId, eq_score: overall }));
    }

    _cacheSet('eq_' + userId, eq);
    return eq;
  }

  function _renderEQScreen() {
    var el = document.getElementById('p12-screen-eq');
    if (!el) return;
    el.innerHTML = _loadingHTML('Computing your EQ…');
    var uid = _uid();
    if (!uid) { el.innerHTML = _errorHTML('Sign in required'); return; }

    _computeEQScore(uid).then(function(eq) {
      if (!eq) { el.innerHTML = _errorHTML('Could not compute EQ score'); return; }
      var overall = eq.overall_eq_score;
      var level   = overall >= 80 ? 'Master' : overall >= 60 ? 'Advanced' : overall >= 40 ? 'Developing' : 'Emerging';
      var levelColor = overall >= 80 ? '#22d3a0' : overall >= 60 ? '#D4AF37' : overall >= 40 ? '#f59e0b' : '#94a3b8';
      var r = 55, circ = 2 * Math.PI * r;

      el.innerHTML = ''
        + '<div class="p12-page-header">'
        + '<div style="display:flex;align-items:center;gap:10px;margin-bottom:8px"><span style="font-size:1.5rem">🔮</span><div class="p12-page-title">Emotional Intelligence</div></div>'
        + '<div class="p12-page-sub">Your proprietary EQ profile — updated weekly.</div>'
        + '</div>'

        // Overall ring
        + '<div style="text-align:center;margin-bottom:24px;padding:28px;border-radius:22px;background:rgba(255,255,255,0.02);border:1px solid rgba(255,255,255,0.06)">'
        + '<svg width="140" height="140" viewBox="0 0 140 140" style="transform:rotate(-90deg)">'
        + '<circle cx="70" cy="70" r="' + r + '" fill="none" stroke="rgba(255,255,255,0.04)" stroke-width="10"/>'
        + '<circle cx="70" cy="70" r="' + r + '" fill="none" stroke="url(#eqGrad)" stroke-width="10" stroke-linecap="round"'
        + '  stroke-dasharray="' + circ.toFixed(1) + '" stroke-dashoffset="' + (circ - (overall/100)*circ).toFixed(1) + '"'
        + '  style="transition:stroke-dashoffset 1.5s cubic-bezier(0.34,1.2,0.64,1)"/>'
        + '<defs><linearGradient id="eqGrad" x1="0%" y1="0%" x2="100%" y2="0%"><stop offset="0%" stop-color="#D4AF37"/><stop offset="100%" stop-color="#22d3a0"/></linearGradient></defs>'
        + '</svg>'
        + '<div style="margin-top:-16px">'
        + '  <div style="font-size:2.5rem;font-weight:900;color:' + levelColor + '">' + overall + '</div>'
        + '  <div style="font-size:0.88rem;font-weight:700;color:var(--text)">' + level + '</div>'
        + '  <div style="font-size:0.73rem;color:var(--muted);margin-top:4px">EQ Score · Updated weekly</div>'
        + '</div>'
        + '</div>'

        // Breakdown bars
        + _glassCard(
            _secLabel('Score Breakdown')
            + [
                { label:'Resilience Index',      val:eq.resilience_index,      color:'#22d3a0' },
                { label:'Emotional Flexibility',  val:eq.emotional_flexibility,  color:'#D4AF37' },
                { label:'Calmness Stability',     val:eq.calmness_stability,     color:'#38bdf8' },
                { label:'Burnout Resistance',     val:100-eq.burnout_risk_index, color:'#a78bfa' }
              ].map(function(b) {
                return '<div class="p12-eq-bar">'
                  + '<div class="p12-eq-label">' + b.label + '</div>'
                  + '<div class="p12-eq-track"><div class="p12-eq-fill" style="width:' + b.val + '%;background:' + b.color + '"></div></div>'
                  + '<div class="p12-eq-val">' + b.val + '</div>'
                  + '</div>';
              }).join('')
          )

        // What this means
        + '<div style="margin-top:16px;padding:18px 20px;border-radius:16px;background:rgba(212,175,55,0.04);border:1px solid rgba(212,175,55,0.12)">'
        + '<div style="font-size:0.65rem;font-weight:700;letter-spacing:2px;text-transform:uppercase;color:rgba(212,175,55,0.7);margin-bottom:8px">What This Means</div>'
        + '<div style="font-size:0.83rem;color:var(--muted);line-height:1.75">'
        + _eqInterpretation(eq)
        + '</div>'
        + '</div>';
    });
  }

  function _eqInterpretation(eq) {
    var parts = [];
    if (eq.resilience_index >= 70) parts.push('Your nervous system has built genuine resilience — you recover faster than average from stress events.');
    else parts.push('Resilience is still growing. Every lesson and streak adds real neural strength.');
    if (eq.calmness_stability >= 60) parts.push('Your emotional baseline is stabilising — you\'re spending more time in regulated states.');
    else parts.push('Emotional variance is still high. Daily check-ins help flatten this curve over time.');
    if (eq.emotional_flexibility >= 60) parts.push('You\'re developing strong emotional flexibility — the capacity to move between states without getting stuck.');
    return parts.join(' ');
  }

  // ============================================================
  // ═══ MODULE 6: WEARABLE HEALTH SYNC ═════════════════════════
  // ============================================================

  function _renderHealthScreen() {
    var el = document.getElementById('p12-screen-health');
    if (!el) return;
    var uid = _uid();

    el.innerHTML = ''
      + '<div class="p12-page-header">'
      + '<div style="display:flex;align-items:center;gap:10px;margin-bottom:8px"><span style="font-size:1.5rem">❤️</span><div class="p12-page-title">Health Sync</div></div>'
      + '<div class="p12-page-sub">Connect your wearable for adaptive wellness intelligence.</div>'
      + '</div>'

      // Manual entry card
      + '<div style="margin-bottom:20px">'
      + _glassCard(
          _secLabel('Today\'s Health Data')
          + '<div style="display:grid;grid-template-columns:repeat(2,1fr);gap:10px;margin-bottom:16px">'
          + _healthInput('sleep_score', '😴 Sleep Quality', '0-100', 'number')
          + _healthInput('heart_rate', '💓 Resting HR (bpm)', '40-120', 'number')
          + _healthInput('hrv', '⚡ HRV (ms)', '0-100', 'number')
          + _healthInput('stress_level', '🧠 Stress Level', '0-10', 'number')
          + '</div>'
          + '<button onclick="p12SaveHealthData()" style="width:100%;padding:12px;border-radius:12px;background:linear-gradient(135deg,#D4AF37,#C49B2E);color:#000;font-weight:800;font-size:0.88rem;border:none;cursor:pointer;font-family:inherit">Save Health Data</button>'
        )
      + '</div>'

      // Integration sources
      + _glassCard(
          _secLabel('Connect Wearable')
          + [
              { name:'Apple Health',   icon:'🍎', status:'coming_soon',   desc:'Steps, HRV, sleep stages' },
              { name:'Fitbit',         icon:'⌚', status:'coming_soon',   desc:'Stress score, sleep data' },
              { name:'Garmin',         icon:'🏃', status:'coming_soon',   desc:'Body battery, HRV' },
              { name:'Oura Ring',      icon:'💍', status:'coming_soon',   desc:'Readiness, sleep, activity' },
              { name:'Samsung Health', icon:'📱', status:'coming_soon',   desc:'Sleep, heart rate, steps' }
            ].map(function(s) {
              return '<div class="p12-wearable-source">'
                + '<div style="font-size:1.4rem;flex-shrink:0">' + s.icon + '</div>'
                + '<div style="flex:1">'
                + '  <div style="font-size:0.85rem;font-weight:700;color:var(--text)">' + s.name + '</div>'
                + '  <div style="font-size:0.72rem;color:var(--muted);margin-top:2px">' + s.desc + '</div>'
                + '</div>'
                + '<span class="p11-badge p11-badge-gold" style="font-size:0.6rem">Soon</span>'
                + '</div>';
            }).join('')
        )

      // Recent data
      + '<div id="p12-health-recent" style="margin-top:16px">' + _loadingHTML('Loading recent data…') + '</div>';

    _loadRecentHealthData(uid);
  }

  function _healthInput(id, label, placeholder, type) {
    return '<div>'
      + '<div style="font-size:0.73rem;color:var(--muted);margin-bottom:5px">' + label + '</div>'
      + '<input id="p12h-' + id + '" type="' + type + '" placeholder="' + placeholder + '" min="0" style="width:100%;background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.08);border-radius:10px;color:var(--text);padding:10px 12px;font-family:inherit;font-size:0.88rem;outline:none" onfocus="this.style.borderColor=\'rgba(212,175,55,0.4)\'" onblur="this.style.borderColor=\'rgba(255,255,255,0.08)\'">'
      + '</div>';
  }

  global.p12SaveHealthData = async function () {
    var uid = _uid();
    if (!uid) { _toast('Sign in to save health data', ''); return; }
    var fields = ['sleep_score','heart_rate','hrv','stress_level'];
    var data   = {};
    fields.forEach(function(f) {
      var el = document.getElementById('p12h-' + f);
      if (el && el.value) data[f] = parseFloat(el.value);
    });
    if (!Object.keys(data).length) { _toast('Enter at least one value', ''); return; }
    var sb = _sb();
    if (!sb) return;
    await _q(() => sb.from('wearable_health_data').upsert({ user_id: uid, ...data, source: 'manual', recorded_date: new Date().toISOString().split('T')[0] }));
    _toast('Health data saved ❤️', 'success');
    delete _cache['health_' + uid];
    _loadRecentHealthData(uid);
    // Update EDT cache
    delete _cache['edt_' + uid];
  };

  async function _loadRecentHealthData(uid) {
    var el = document.getElementById('p12-health-recent');
    if (!el || !uid) return;
    var sb = _sb();
    if (!sb) { el.innerHTML = ''; return; }
    var cached = _cacheGet('health_' + uid);
    var data   = cached;
    if (!data) {
      var r = await _q(() => sb.from('wearable_health_data').select('*').eq('user_id', uid).order('recorded_date', {ascending:false}).limit(7));
      data = (r && r.data) || [];
      _cacheSet('health_' + uid, data);
    }
    if (!data.length) { el.innerHTML = ''; return; }
    el.innerHTML = _glassCard(
      _secLabel('Recent Health Data')
      + '<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(100px,1fr));gap:8px">'
      + (data[0] ? [
          data[0].sleep_score  ? { label:'Sleep',    val:data[0].sleep_score,  icon:'😴', color:'#38bdf8' } : null,
          data[0].heart_rate   ? { label:'Rest HR',  val:data[0].heart_rate + 'bpm', icon:'💓', color:'#ff6b6b' } : null,
          data[0].hrv          ? { label:'HRV',      val:data[0].hrv + 'ms',   icon:'⚡', color:'#22d3a0' } : null,
          data[0].stress_level ? { label:'Stress',   val:data[0].stress_level + '/10', icon:'🧠', color:'#D4AF37' } : null
        ].filter(Boolean).map(function(m) {
          return '<div class="p12-health-metric">'
            + '<div style="font-size:1.2rem">' + m.icon + '</div>'
            + '<div style="font-size:1rem;font-weight:800;color:' + m.color + ';margin-top:4px">' + m.val + '</div>'
            + '<div style="font-size:0.65rem;color:var(--muted);margin-top:2px">' + m.label + '</div>'
            + '</div>';
        }).join('') : '')
      + '</div>'
    );
  }

  // ============================================================
  // ═══ MODULE 9: WELLNESS MARKETPLACE ═════════════════════════
  // ============================================================

  var _MARKETPLACE_ITEMS = [
    { key:'panic_elimination', icon:'⚡', title:'Panic Elimination Protocol', desc:'12-day neuroscience-backed panic interruption system', price:'£97.97', tags:['panic','crisis'], paypal:'#', premium:true },
    { key:'social_confidence', icon:'🎯', title:'Social Confidence System',   desc:'8-week confidence reconstruction for social anxiety',  price:'£97.97', tags:['social','CBT'],   paypal:'#', premium:true },
    { key:'deep_sleep_reset',  icon:'🌙', title:'Deep Sleep Reset',           desc:'7-night sleep restoration protocol',                   price:'£47.97', tags:['sleep'],          paypal:'#', premium:false },
    { key:'burnout_recovery',  icon:'🔋', title:'Burnout Recovery Protocol',  desc:'21-day nervous system restoration',                    price:'£97.97', tags:['burnout'],        paypal:'#', premium:true },
    { key:'morning_routine',   icon:'🌅', title:'Morning Regulation Toolkit', desc:'5 premium morning nervous system rituals',             price:'£27.97', tags:['morning'],        paypal:'#', premium:false },
    { key:'breathing_mastery', icon:'🫁', title:'Breathing Mastery Pack',     desc:'Advanced breathwork for anxiety, focus, sleep',        price:'£27.97', tags:['breathing'],      paypal:'#', premium:false },
    { key:'eq_accelerator',    icon:'🧠', title:'EQ Accelerator',             desc:'6-week emotional intelligence development system',     price:'£127.97', tags:['EQ'],            paypal:'#', premium:true }
  ];

  function _renderMarketplaceScreen() {
    var el = document.getElementById('p12-screen-marketplace');
    if (!el) return;
    var uid = _uid();

    el.innerHTML = ''
      + '<div class="p12-page-header">'
      + '<div style="display:flex;align-items:center;gap:10px;margin-bottom:8px"><span style="font-size:1.5rem">🛍️</span><div class="p12-page-title">Wellness Marketplace</div></div>'
      + '<div class="p12-page-sub">Premium programs, packs, and tools to accelerate your recovery.</div>'
      + '</div>'

      // Filter chips
      + '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:20px" id="p12mkt-filters">'
      + ['All','Programs','Packs','Sleep','Breathing','EQ'].map(function(f, i) {
          return '<button onclick="p12MktFilter(\'' + f + '\')" style="padding:6px 14px;border-radius:20px;font-size:0.75rem;font-weight:700;cursor:pointer;font-family:inherit;transition:all 0.2s;'
            + (i===0 ? 'background:rgba(212,175,55,0.15);border:1px solid rgba(212,175,55,0.35);color:#D4AF37' : 'background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.08);color:var(--muted)')
            + '">' + f + '</button>';
        }).join('')
      + '</div>'

      + '<div id="p12mkt-items">'
      + _MARKETPLACE_ITEMS.map(function(item) { return _renderMarketItem(item); }).join('')
      + '</div>';
  }

  function _renderMarketItem(item) {
    return '<div class="p12-mkt-card" data-tags="' + item.tags.join(',') + '">'
      + '<div style="padding:18px 20px;display:flex;gap:14px;align-items:flex-start">'
      + '  <div style="font-size:2rem;flex-shrink:0">' + item.icon + '</div>'
      + '  <div style="flex:1">'
      + '    <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:8px;flex-wrap:wrap">'
      + '      <div style="font-size:0.92rem;font-weight:800;color:var(--text)">' + item.title + '</div>'
      + '      <div style="font-size:1rem;font-weight:900;color:#D4AF37;white-space:nowrap">' + item.price + '</div>'
      + '    </div>'
      + '    <div style="font-size:0.78rem;color:var(--muted);margin-top:4px;line-height:1.6">' + item.desc + '</div>'
      + '    <div style="display:flex;gap:5px;flex-wrap:wrap;margin-top:8px">'
      + item.tags.map(function(t){ return '<span class="p11-badge p11-badge-' + (item.premium ? 'gold' : 'green') + '" style="font-size:0.62rem">' + t + '</span>'; }).join('')
      + '    </div>'
      + '  </div>'
      + '</div>'
      + '<div style="padding:0 20px 16px">'
      + '  <button onclick="p12BuyItem(\'' + item.key + '\')" style="width:100%;padding:11px;border-radius:12px;background:linear-gradient(135deg,#D4AF37,#C49B2E);color:#000;font-weight:800;font-size:0.85rem;border:none;cursor:pointer;font-family:inherit;transition:all 0.2s">Get Access · ' + item.price + '</button>'
      + '</div>'
      + '</div>';
  }

  global.p12MktFilter = function (filter) {
    document.querySelectorAll('#p12mkt-filters button').forEach(function(b) {
      var active = b.textContent === filter;
      b.style.background  = active ? 'rgba(212,175,55,0.15)' : 'rgba(255,255,255,0.04)';
      b.style.borderColor = active ? 'rgba(212,175,55,0.35)' : 'rgba(255,255,255,0.08)';
      b.style.color       = active ? '#D4AF37' : 'var(--muted,#888)';
    });
    var items = document.querySelectorAll('#p12mkt-items .p12-mkt-card');
    items.forEach(function(el) {
      var tags = (el.dataset.tags || '').toLowerCase();
      el.style.display = (filter === 'All' || tags.includes(filter.toLowerCase())) ? '' : 'none';
    });
  };

  global.p12BuyItem = function (key) {
    var item = _MARKETPLACE_ITEMS.find(function(i){return i.key===key;});
    if (!item) return;
    // Show PayPal flow
    var modal = document.createElement('div');
    modal.style.cssText = 'position:fixed;inset:0;z-index:99999;background:rgba(0,0,0,0.8);backdrop-filter:blur(10px);display:flex;align-items:center;justify-content:center;padding:20px;cursor:pointer';
    modal.onclick = function(e){ if (e.target===modal) modal.remove(); };
    modal.innerHTML = '<div style="max-width:400px;width:100%;border-radius:24px;background:rgba(8,8,16,0.98);border:1px solid rgba(212,175,55,0.25);padding:28px;animation:p11-bounce-in 0.4s ease">'
      + '<div style="text-align:center;margin-bottom:20px">'
      + '  <div style="font-size:2.5rem;margin-bottom:10px">' + item.icon + '</div>'
      + '  <div style="font-size:1.1rem;font-weight:800;color:var(--text)">' + item.title + '</div>'
      + '  <div style="font-size:0.8rem;color:var(--muted);margin-top:6px;line-height:1.6">' + item.desc + '</div>'
      + '  <div style="font-size:1.5rem;font-weight:900;color:#D4AF37;margin-top:12px">' + item.price + '</div>'
      + '</div>'
      + '<a href="' + (item.paypal || '#') + '" target="_blank" style="display:block;width:100%;padding:14px;border-radius:14px;background:#0070ba;color:#fff;font-weight:800;text-align:center;text-decoration:none;font-size:0.92rem;margin-bottom:10px">Pay with PayPal</a>'
      + '<div style="font-size:0.75rem;color:var(--muted);text-align:center;margin-bottom:16px">Secure payment · Instant access · 30-day guarantee</div>'
      + '<button onclick="this.closest(\'div[style*=z-index]\').parentElement ? this.closest(\'[style*=fixed]\').remove() : null" style="width:100%;padding:10px;border-radius:12px;background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.08);color:var(--muted);cursor:pointer;font-family:inherit;font-size:0.82rem">Cancel</button>'
      + '</div>';
    document.body.appendChild(modal);
  };

  // ============================================================
  // ═══ MODULE 14: PROACTIVE OUTREACH ══════════════════════════
  // ============================================================

  async function _runProactiveOutreach(userId) {
    var sb = _sb();
    if (!sb || !userId) return;

    var [stats, moodLogs] = await Promise.all([
      _q(() => global.AnxietyCoreData.getUserStats(userId)),
      _q(() => global.AnxietyCoreData.getMoodLogs(userId, 7))
    ]);

    stats    = stats    || {};
    moodLogs = moodLogs || [];

    var lastActive = stats.last_active ? new Date(stats.last_active) : null;
    var daysSince  = lastActive ? Math.floor((Date.now() - lastActive.getTime()) / 86400000) : 0;
    var recentAvg  = moodLogs.length
      ? moodLogs.reduce(function(a,m){return a + (parseFloat(m.anxiety_score)||5);}, 0) / moodLogs.length
      : 5;

    var outreach = null;
    var trigger  = 0;

    if (daysSince >= 5) {
      outreach = { reason: 'disengagement', message: 'You haven\'t checked in for ' + daysSince + ' days. That\'s okay — life gets busy. But your nervous system is worth 60 seconds today. Come back, even for just a check-in.', trigger_score: 80 };
      trigger  = 80;
    } else if (recentAvg >= 8) {
      outreach = { reason: 'high_distress', message: 'Your anxiety scores this week are running high (avg: ' + recentAvg.toFixed(1) + '/10). This is a signal, not a verdict. Consider opening the Wellness Hub or talking to your coach today.', trigger_score: 75 };
      trigger  = 75;
    } else if (stats.current_streak === 0 && daysSince >= 2) {
      outreach = { reason: 'streak_reset', message: 'Your streak reset — but that doesn\'t undo the work you\'ve done. Neural pathways don\'t disappear. Come back and rebuild. You know how.', trigger_score: 60 };
      trigger  = 60;
    }

    if (!outreach) return;

    // Check if already shown today
    var lastShown = localStorage.getItem('p12_outreach_shown');
    if (lastShown === new Date().toDateString()) return;
    localStorage.setItem('p12_outreach_shown', new Date().toDateString());

    // Show proactive card on dashboard
    _injectOutreachCard(outreach);

    // Save to DB
    await _q(() => sb.from('proactive_outreach').insert({
      user_id: userId,
      outreach_reason: outreach.reason,
      outreach_message: outreach.message,
      trigger_score: trigger,
      delivered: true,
      delivered_at: new Date().toISOString()
    }));
  }

  function _injectOutreachCard(outreach) {
    var dashWrap = document.querySelector('#dashboard .dash-wrap');
    if (!dashWrap || document.getElementById('p12-outreach-banner')) return;
    var div = document.createElement('div');
    div.id  = 'p12-outreach-banner';
    div.style.cssText = 'margin-bottom:16px';
    div.innerHTML = '<div class="p12-outreach-card">'
      + '<div style="display:flex;align-items:flex-start;justify-content:space-between;gap:12px">'
      + '  <div style="flex:1">'
      + '    <div style="font-size:0.65rem;font-weight:700;letter-spacing:2px;text-transform:uppercase;color:rgba(212,175,55,0.7);margin-bottom:6px">Your Coach Noticed</div>'
      + '    <div style="font-size:0.85rem;color:var(--text);line-height:1.7">' + outreach.message + '</div>'
      + '  </div>'
      + '  <button onclick="document.getElementById(\'p12-outreach-banner\').remove()" style="background:none;border:none;color:rgba(255,255,255,0.3);cursor:pointer;font-size:1rem;flex-shrink:0;padding:0;margin-top:-2px">✕</button>'
      + '</div>'
      + '<div style="display:flex;gap:8px;margin-top:12px">'
      + '  <button onclick="if(global.showScreen)global.showScreen(\'checkin\');document.getElementById(\'p12-outreach-banner\').remove()" style="padding:8px 16px;border-radius:10px;background:rgba(212,175,55,0.12);border:1px solid rgba(212,175,55,0.25);color:#D4AF37;font-size:0.78rem;font-weight:700;cursor:pointer;font-family:inherit">✅ Check In</button>'
      + '  <button onclick="if(global.showScreen)global.showScreen(\'coach\');document.getElementById(\'p12-outreach-banner\').remove()" style="padding:8px 16px;border-radius:10px;background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.08);color:var(--muted);font-size:0.78rem;cursor:pointer;font-family:inherit">🧠 Coach</button>'
      + '</div>'
      + '</div>';

    var firstChild = dashWrap.firstChild;
    dashWrap.insertBefore(div, firstChild);
  }

  // ============================================================
  // ═══ MODULE 18: WELLNESS OS HUB ═════════════════════════════
  // ============================================================

  function _renderWellnessOSScreen() {
    var el = document.getElementById('p12-screen-wos');
    if (!el) return;
    var uid = _uid();

    var modules = [
      { icon:'🧬', label:'Digital Twin',    screen:'p12-screen-edt',          badge:'Live',   color:'#22d3a0' },
      { icon:'🔮', label:'EQ Score',        screen:'p12-screen-eq',           badge:'Weekly', color:'#D4AF37' },
      { icon:'🗺️', label:'Recovery Plan',   screen:'p12-screen-recovery',      badge:'Active', color:'#38bdf8' },
      { icon:'📓', label:'Journal',         screen:'p12-screen-journal',       badge:'New',    color:'#f59e0b' },
      { icon:'🏆', label:'Achievements',    screen:'p12-screen-achievements',  badge:null,     color:'#D4AF37' },
      { icon:'🌍', label:'Wellness Worlds', screen:'p12-screen-worlds',        badge:null,     color:'#22d3a0' },
      { icon:'❤️', label:'Health Sync',     screen:'p12-screen-health',        badge:'Sync',   color:'#ff6b6b' },
      { icon:'🛍️', label:'Marketplace',     screen:'p12-screen-marketplace',   badge:null,     color:'#f59e0b' }
    ];

    el.innerHTML = ''
      + '<div class="p12-page-header">'
      + '<div style="display:flex;align-items:center;gap:10px;margin-bottom:8px"><span style="font-size:1.5rem">⚙️</span><div class="p12-page-title">Wellness OS</div></div>'
      + '<div class="p12-page-sub">Your complete emotional intelligence operating system.</div>'
      + '</div>'
      + '<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(140px,1fr));gap:10px">'
      + modules.map(function(m) {
          return '<div onclick="p12OpenModule(\'' + m.screen + '\')" style="padding:18px 16px;border-radius:18px;border:1px solid rgba(255,255,255,0.07);background:rgba(255,255,255,0.03);cursor:pointer;text-align:center;transition:all 0.25s;position:relative" onmouseover="this.style.transform=\'translateY(-3px)\';this.style.borderColor=\'rgba(212,175,55,0.2)\'" onmouseout="this.style.transform=\'\';this.style.borderColor=\'rgba(255,255,255,0.07)\'">'
            + (m.badge ? '<span style="position:absolute;top:8px;right:8px;font-size:0.55rem;font-weight:800;letter-spacing:0.5px;background:rgba(34,211,160,0.15);color:#22d3a0;border:1px solid rgba(34,211,160,0.25);border-radius:20px;padding:2px 6px">' + m.badge + '</span>' : '')
            + '<div style="font-size:1.8rem;margin-bottom:8px">' + m.icon + '</div>'
            + '<div style="font-size:0.78rem;font-weight:700;color:var(--text)">' + m.label + '</div>'
            + '</div>';
        }).join('')
      + '</div>';
  }

  global.p12OpenModule = function (screenId) {
    var el = document.getElementById(screenId);
    if (!el) return;
    // Hide all p12 screens
    document.querySelectorAll('[id^="p12-screen"]').forEach(function(s){ s.style.display='none'; });
    el.style.display = 'block';
    el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    // Render the screen
    var renderers = {
      'p12-screen-edt':          _renderEDTScreen,
      'p12-screen-eq':           _renderEQScreen,
      'p12-screen-recovery':     _renderRecoveryPlanScreen,
      'p12-screen-journal':      _renderJournalScreen,
      'p12-screen-achievements': _renderAchievementsScreen,
      'p12-screen-worlds':       _renderWorldsScreen,
      'p12-screen-health':       _renderHealthScreen,
      'p12-screen-marketplace':  _renderMarketplaceScreen
    };
    var fn = renderers[screenId];
    if (fn) fn();
  };

  // ============================================================
  // ═══ SCREEN INJECTION ═══════════════════════════════════════
  // ============================================================

  function _injectScreens() {
    if (document.getElementById('p12-screen-wos')) return;

    var screens = [
      'wos', 'edt', 'eq', 'recovery', 'journal',
      'achievements', 'worlds', 'health', 'marketplace'
    ];

    screens.forEach(function(id) {
      var div = document.createElement('div');
      div.id  = 'p12-screen-' + id;
      div.style.display = 'none';
      document.body.appendChild(div);
    });
  }

  // ============================================================
  // ═══ NAV INJECTION ══════════════════════════════════════════
  // ============================================================

  function _injectNavLinks() {
    // Mobile menu addition
    var mobileMenu = document.getElementById('mobileMenu');
    if (mobileMenu && !document.getElementById('p12-mm-wos')) {
      var li = document.createElement('a');
      li.id = 'p12-mm-wos';
      li.href = '#';
      li.style.cssText = 'color:var(--gold)!important;font-weight:700';
      li.textContent = '⚙️ Wellness OS';
      li.onclick = function(e) {
        e.preventDefault();
        if (typeof global.toggleMenu === 'function') global.toggleMenu();
        _openWOS();
      };
      mobileMenu.insertBefore(li, mobileMenu.lastChild);
    }
  }

  function _openWOS() {
    document.querySelectorAll('[id^="p12-screen"]').forEach(function(s){ s.style.display='none'; });
    var wos = document.getElementById('p12-screen-wos');
    if (wos) { wos.style.display = 'block'; wos.scrollIntoView({behavior:'smooth'}); }
    _renderWellnessOSScreen();
  }

  global.p12OpenWOS = _openWOS;

  // ============================================================
  // ═══ DASHBOARD INTELLIGENCE PATCH ═══════════════════════════
  // ============================================================

  function _patchShowScreenP12() {
    var _orig = global.showScreen;
    if (typeof _orig !== 'function' || _orig._p12Patched) return;
  // v26: showScreen re-assignment removed — AC_ROUTER handles routing
  // Original logic converted to use screenActivated event or onEnter callback.
    global.showScreen._p12Patched = true;
  }

  // Add WOS button to dashboard actions
  function _injectWOSButton() {
    var dashActions = document.querySelector('.dash-actions');
    if (!dashActions || document.getElementById('p12-wos-btn')) return;
    var btn = document.createElement('button');
    btn.id  = 'p12-wos-btn';
    btn.className = 'btn btn-ghost';
    btn.style.cssText = 'border-color:rgba(167,139,250,0.3);color:#a78bfa';
    btn.innerHTML = '⚙️ Wellness OS';
    btn.onclick = _openWOS;
    dashActions.appendChild(btn);
  }

  // ============================================================
  // ═══ INIT ═══════════════════════════════════════════════════
  // ============================================================

  function _init() {
    _injectCSS();
    _injectScreens();
    _injectNavLinks();
    _patchShowScreenP12();

    // Dashboard: inject WOS button
    var isDash = document.getElementById('dashboard') && document.getElementById('dashboard').classList.contains('active');
    if (isDash) {
      setTimeout(function() {
        _injectWOSButton();
        var uid = _uid();
        if (uid) {
          _runProactiveOutreach(uid);
          _loadAndCheckAchievements(uid);
        }
      }, 1000);
    }

    // Restore active world
    var savedWorld = _getState().p12_active_world;
    if (savedWorld) {
      _activeWorld = savedWorld;
      var world = _WORLDS.find(function(w){return w.key===savedWorld;});
      if (world) {
        document.body.style.background = world.gradient;
      }
    }

    // Expose global API
    global.p12 = {
      openWOS:         _openWOS,
      openJournal:     function(){ global.p12OpenModule('p12-screen-journal'); },
      openEDT:         function(){ global.p12OpenModule('p12-screen-edt'); },
      openAchievements:function(){ global.p12OpenModule('p12-screen-achievements'); },
      openWorlds:      function(){ global.p12OpenModule('p12-screen-worlds'); },
      openMarketplace: function(){ global.p12OpenModule('p12-screen-marketplace'); },
      computeEDT:      _computeEDT,
      computeEQ:       _computeEQScore,
      version:         '1.0.0'
    };

    console.log('[p12] Wellness OS initialized ✓');
  }

  // ── Boot ────────────────────────────────────────────────────
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function(){ setTimeout(_boot, 400); });
  } else {
    setTimeout(_boot, 400);
  }

})(window);
