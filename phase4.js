/**
 * AnxietyCore — phase4.js
 * Adaptive AI Recovery Engine + Personalization System
 *
 * Non-destructive. All existing systems preserved.
 * Adds:
 *  — User persona builder + caching
 *  — Adaptive coach response overlay (appends to existing response)
 *  — Smart memory retrieval + coach context enrichment
 *  — Personalized dashboard panel (greeting, insight, recommendations)
 *  — Lesson recommendation engine UI
 *  — Wellness streak + streak milestone cards
 *  — Predictive engagement risk detector
 *  — Admin: AI Intelligence tab
 *  — Admin: Recovery Insights tab
 */
(function (global) {
  'use strict';

  // ─────────────────────────────────────────────────────────────────────────
  // DEPS GUARD
  // ─────────────────────────────────────────────────────────────────────────
  function _depsReady() {
    return typeof global.AnxietyCoreData !== 'undefined'
      && typeof global.AnxietyCoreData.rebuildPersona === 'function';
  }

  var D; // alias — set at boot

  // ─────────────────────────────────────────────────────────────────────────
  // SHARED
  // ─────────────────────────────────────────────────────────────────────────
  function _sUser() { return global.currentSupabaseUser || null; }
  function _uid() { var u = _sUser(); return u ? u.id : null; }

  function _pbar(pct, color) {
    color = color || 'var(--gold,#D4AF37)';
    return '<div style="background:rgba(255,255,255,0.06);border-radius:99px;height:5px;overflow:hidden;margin-top:5px">'
      + '<div style="width:' + Math.min(100, pct) + '%;height:100%;background:' + color + ';border-radius:99px;transition:width 0.5s ease"></div></div>';
  }

  // Lesson ID → human name map (matches existing lesson keys in index.html)
  var LESSON_NAMES = {
    nervous_system_basics:  'Nervous System Basics',
    breathing_reset:        'Breathing Reset Protocol',
    sleep_hygiene_intro:    'Sleep Hygiene Foundation',
    panic_interrupt:        'Panic Interrupt Technique',
    body_scan_grounding:    'Body Scan Grounding',
    social_reframe:         'Social Situation Reframe',
    exposure_ladder:        'Graduated Exposure Ladder',
    uncertainty_tolerance:  'Uncertainty Tolerance Training',
    worst_case_reframe:     'Worst-Case Scenario Reframe',
    performance_reset:      'Performance Anxiety Reset',
    cognitive_defusion:     'Cognitive Defusion Method',
    avoidance_interrupt:    'Avoidance Pattern Interrupt',
    freeze_response_reset:  'Freeze Response Reset'
  };

  function _lessonName(id) {
    return LESSON_NAMES[id] || id.replace(/_/g, ' ').replace(/\b\w/g, function (c) { return c.toUpperCase(); });
  }

  // ─────────────────────────────────────────────────────────────────────────
  // 1. PERSONA — build once per session, cache in module scope
  // ─────────────────────────────────────────────────────────────────────────
  var _persona       = null;   // current session persona
  var _personaUserId = null;   // which user owns current persona
  var _buildingPersona = false;

  async function _getPersona() {
    var uid = _uid();
    if (!uid) return null;
    // Return cached persona if same user and fresh (< 10 min)
    if (_persona && _personaUserId === uid) return _persona;
    if (_buildingPersona) return null;
    _buildingPersona = true;
    try {
      // Try Supabase cache first
      var cached = await D.getPersona(uid);
      if (cached && cached.last_rebuilt_at) {
        var age = (Date.now() - new Date(cached.last_rebuilt_at).getTime()) / 60000;
        if (age < 30) { _persona = cached; _personaUserId = uid; return _persona; }
      }
      // Rebuild
      _persona = await D.rebuildPersona(uid);
      _personaUserId = uid;
      return _persona;
    } finally {
      _buildingPersona = false;
    }
  }

  function _invalidatePersona() {
    _persona = null;
    _personaUserId = null;
  }

  // ─────────────────────────────────────────────────────────────────────────
  // 2. ADAPTIVE COACH RESPONSE LAYER
  // Wraps the existing _coachGenerateResponse without replacing it.
  // The original HTML function generates its response — we APPEND
  // a personalized insight panel below it.
  // ─────────────────────────────────────────────────────────────────────────

  /**
   * _buildAdaptivePanel — builds the appended personalized panel HTML.
   * Called async; injected into DOM after original response renders.
   */
  async function _buildAdaptivePanel(userMsg, coachProfile) {
    var persona = await _getPersona();
    if (!persona) return null;

    var uid = _uid();
    var memories = uid ? await D.getSmartMemory(uid, 6) : [];

    var tone   = persona.tone_preference  || 'warm';
    var trend  = persona.mood_trend       || 'stable';
    var risk   = persona.risk_score       || 0;
    var severity = persona.severity_score || 5;
    var archetype = coachProfile && coachProfile.archetype
      ? coachProfile.archetype.replace(/_/g, ' ')
      : (persona.anxiety_type || 'Mixed Pattern');

    // Personalized opening line based on tone
    var toneLines = {
      warm:   'I want to acknowledge what you just shared — this is real work and you are doing it.',
      gentle: 'Take a breath first. What you are navigating is genuinely hard, and that matters.',
      direct: 'Noted. Here is exactly what your nervous system profile tells us to focus on next.'
    };

    // Memory context — find relevant memories for this message
    var msgLower = (userMsg || '').toLowerCase();
    var relevantMems = memories.filter(function (m) {
      var c = (m.content || '').toLowerCase();
      // Check keyword overlap
      var words = msgLower.split(/\s+/).filter(function (w) { return w.length > 4; });
      return words.some(function (w) { return c.includes(w); });
    }).slice(0, 2);

    // Mood trend context
    var trendInsight = '';
    if (trend === 'improving')
      trendInsight = 'Your mood logs show a downward anxiety trend — the work is landing.';
    else if (trend === 'declining')
      trendInsight = 'Your recent check-ins suggest elevated stress. Let us focus on regulation today.';

    // Recommendation — top unfinished lesson
    var topRec = persona.recommended_lessons && persona.recommended_lessons.length
      ? _lessonName(persona.recommended_lessons[0]) : null;

    // Gentle re-engagement if risk is high
    var reEngageNote = '';
    if (risk >= 60)
      reEngageNote = '<div style="margin-top:10px;padding:10px 14px;background:rgba(212,175,55,0.07);border-left:3px solid rgba(212,175,55,0.4);border-radius:0 8px 8px 0;font-size:0.8rem">Coming back here is the most important recovery action. Every session counts.</div>';

    // Build panel HTML
    var html = '<div class="p4-adaptive-panel" style="margin-top:16px;padding:14px 16px;background:rgba(255,255,255,0.02);border:1px solid rgba(196,160,255,0.1);border-radius:12px;font-size:0.82rem;line-height:1.7">'
      // Header
      + '<div style="font-size:0.68rem;font-weight:700;letter-spacing:2px;text-transform:uppercase;color:rgba(212,175,55,0.7);margin-bottom:10px">🧠 Personalised Recovery Context</div>'
      // Tone line
      + '<div style="color:var(--text,#f1f1f1);margin-bottom:10px;font-style:italic">' + (toneLines[tone] || toneLines.warm) + '</div>';

    // Relevant memories
    if (relevantMems.length) {
      html += '<div style="margin-bottom:10px">'
        + '<div style="font-size:0.68rem;font-weight:700;letter-spacing:1.5px;text-transform:uppercase;color:rgba(255,255,255,0.3);margin-bottom:6px">From our history</div>'
        + relevantMems.map(function (m) {
            var icon = m.category === 'trigger' ? '⚡' : m.category === 'coping' ? '✓' : m.category === 'goal' ? '🎯' : '◦';
            return '<div style="padding:5px 0;border-bottom:1px solid rgba(255,255,255,0.04)">' + icon + ' ' + m.content.slice(0, 100) + '</div>';
          }).join('')
        + '</div>';
    }

    // Trend insight
    if (trendInsight) {
      html += '<div style="padding:8px 12px;background:rgba(255,255,255,0.03);border-radius:8px;margin-bottom:10px;color:rgba(255,255,255,0.75)">'
        + '📊 ' + trendInsight + '</div>';
    }

    // Lesson recommendation
    if (topRec) {
      html += '<div style="display:flex;align-items:center;justify-content:space-between;background:rgba(124,58,237,0.08);border:1px solid rgba(124,58,237,0.15);border-radius:8px;padding:8px 12px;margin-bottom:10px">'
        + '<div><div style="font-size:0.75rem;font-weight:700;color:var(--purple3,#9d5cff)">Recommended for you</div>'
        + '<div style="font-size:0.82rem">' + topRec + '</div></div>'
        + '<button onclick="showScreen(\'lessons\')" style="background:rgba(124,58,237,0.2);border:1px solid rgba(124,58,237,0.3);border-radius:6px;color:var(--purple3,#9d5cff);padding:5px 10px;font-size:0.75rem;cursor:pointer;font-family:inherit">Open →</button>'
        + '</div>';
    }

    // Severity-adaptive encouragement
    if (severity >= 7) {
      html += '<div style="font-size:0.8rem;color:rgba(255,255,255,0.5);margin-bottom:6px">Starting recovery with high severity takes real courage. Every conversation here is part of the process.</div>';
    }

    html += reEngageNote + '</div>';
    return html;
  }

  /**
   * _wrapSendMessageP4 — wraps the existing sendMessage to inject adaptive panel
   * asynchronously after the coach response renders.
   */
  function _wrapSendMessageP4() {
    var _orig = global.sendMessage;
    if (typeof _orig !== 'function') return;

    global.sendMessage = function () {
      // Capture message before original clears the input
      var inputEl = document.getElementById('chatInput');
      var userMsg = inputEl ? inputEl.value.trim() : '';
      _orig.apply(this, arguments);

      var uid = _uid();
      if (!uid) return;

      // Log engagement event
      D.logEngagement(uid, 'coach_message', 'coach', { archetype: global._coachProfile && global._coachProfile.archetype });

      // Inject adaptive panel after existing response renders (1300ms + 400ms buffer)
      setTimeout(function () {
        var chat = document.getElementById('chatWindow');
        if (!chat) return;
        // Find the last AI message that does NOT already have adaptive panel
        var msgs = chat.querySelectorAll('.msg.ai:not(.typing)');
        if (!msgs.length) return;
        var lastMsg = msgs[msgs.length - 1];
        if (lastMsg.querySelector('.p4-adaptive-panel')) return; // already injected

        _buildAdaptivePanel(userMsg, global._coachProfile).then(function (panelHtml) {
          if (!panelHtml) return;
          // Re-find last message (may have changed)
          var allMsgs = chat.querySelectorAll('.msg.ai:not(.typing)');
          if (!allMsgs.length) return;
          var target = allMsgs[allMsgs.length - 1];
          if (target.querySelector('.p4-adaptive-panel')) return;
          var wrapper = document.createElement('div');
          wrapper.innerHTML = panelHtml;
          target.appendChild(wrapper.firstChild);
          chat.scrollTop = chat.scrollHeight;
          // Update last_coach_at
          AnxietyCoreData.updateUserStats(uid, { last_coach_at: new Date().toISOString() });
        });
      }, 1800);
    };
  }

  /**
   * _upgradeCoachContextP4 — replaces the phase3 coach context with richer version.
   * Chains after the existing _loadCoachMemoryContext so we only add — never remove.
   */
  function _upgradeCoachContextP4() {
    var _origShowScreen = global.showScreen;
    if (typeof _origShowScreen !== 'function') return;

  // v26: showScreen re-assignment removed — AC_ROUTER handles routing
  // Original logic converted to use screenActivated event or onEnter callback.
  }

  async function _enrichCoachGreeting() {
    var uid = _uid();
    if (!uid) return;
    var chat = document.getElementById('chatWindow');
    if (!chat) return;

    var [persona, memories] = await Promise.all([
      _getPersona(),
      D.getSmartMemory(uid, 5)
    ]);

    if (!persona) return;

    var tone    = persona.tone_preference  || 'warm';
    var trend   = persona.mood_trend       || 'stable';
    var lessons = persona.lessons_completed || 0;
    var risk    = persona.risk_score        || 0;
    var goal    = persona.goal;

    // Build contextual greeting
    var parts = [];

    if (trend === 'improving')
      parts.push('Your recent check-ins are showing real progress — your nervous system is responding.');
    else if (trend === 'declining')
      parts.push('I noticed things have felt harder recently. That is exactly why I am here — let us work through it.');
    else
      parts.push('Good to have you here. Your consistency is what makes this work.');

    if (goal)
      parts.push('You told me you want to: ' + goal.replace('goal:', '').trim() + '.');

    // High importance trigger memory
    var triggerMem = memories.find(function (m) { return m.category === 'trigger' && m.importance >= 7; });
    if (triggerMem)
      parts.push('I remember what you shared about: ' + triggerMem.content.slice(0, 80) + '.');

    if (risk >= 60)
      parts.push('Coming back matters more than any single session. How are you doing right now?');
    else
      parts.push('How is your nervous system feeling today?');

    if (parts.length < 2) return; // not enough context to be personal

    // Only update if current first message is the generic default
    var firstMsg = chat.querySelector('.msg.ai');
    if (firstMsg) {
      var currentText = firstMsg.textContent || '';
      if (currentText.length > 0 && !currentText.includes('I noticed') && !currentText.includes('progress')) {
        // Replace or augment
        firstMsg.innerHTML = '<div style="font-size:0.68rem;font-weight:700;letter-spacing:1.5px;text-transform:uppercase;color:rgba(212,175,55,0.6);margin-bottom:8px">🧠 Personalised Session</div>'
          + '<div style="line-height:1.7">' + parts.join(' ') + '</div>';
      }
    }
  }

  // ─────────────────────────────────────────────────────────────────────────
  // 3. PERSONALIZED DASHBOARD PANEL
  // Injected after phase3 engagement panel, before referral section
  // ─────────────────────────────────────────────────────────────────────────
  var _dashInjected = false;

  async function _injectPersonalizedDashboard() {
    var dashWrap = document.querySelector('#dashboard .dash-wrap');
    if (!dashWrap) return;
    if (document.getElementById('p4PersonalizedPanel')) return;

    var uid = _uid();
    if (!uid) return;

    // Rebuild persona
    _invalidatePersona();
    var persona = await _getPersona();
    if (!persona) return;

    var panel = document.createElement('div');
    panel.id = 'p4PersonalizedPanel';
    panel.style.cssText = 'margin-top:0';

    panel.innerHTML = _buildPersonalizedPanelHTML(persona);

    // Insert before p3EngagementPanel (after trial banner + stat cards)
    var engagPanel = document.getElementById('p3EngagementPanel');
    if (engagPanel) {
      dashWrap.insertBefore(panel, engagPanel);
    } else {
      // Insert after dash-actions
      var dashActions = dashWrap.querySelector('.dash-actions');
      if (dashActions && dashActions.nextSibling) {
        dashWrap.insertBefore(panel, dashActions.nextSibling);
      } else {
        dashWrap.appendChild(panel);
      }
    }

    _dashInjected = true;
  }

  function _buildPersonalizedPanelHTML(persona) {
    var trend    = persona.mood_trend       || 'stable';
    var lessons  = persona.lessons_completed || 0;
    var risk     = persona.risk_score        || 0;
    var tone     = persona.tone_preference   || 'warm';
    var insight  = persona.insight_text      || '';
    var recs     = persona.recommended_lessons || [];
    var anxiety  = persona.anxiety_type      || 'Mixed';
    var severity = persona.severity_score    || 5;
    var goal     = persona.goal;

    // Adaptive greeting
    var hour = new Date().getHours();
    var timePart = hour < 12 ? 'morning' : hour < 17 ? 'afternoon' : 'evening';
    var moodEmoji = trend === 'improving' ? '🌱' : trend === 'declining' ? '🌊' : '⚡';
    var trendLabel = trend === 'improving' ? 'Trending better' : trend === 'declining' ? 'Rougher patch detected' : 'Holding steady';
    var trendColor = trend === 'improving' ? '#22d3a0' : trend === 'declining' ? '#f97316' : '#D4AF37';

    // Risk re-engagement
    var reEngageHTML = '';
    if (risk >= 50) {
      reEngageHTML = '<div style="padding:12px 14px;background:rgba(249,115,22,0.06);border:1px solid rgba(249,115,22,0.2);border-radius:10px;font-size:0.82rem;margin-bottom:12px">'
        + '👋 <strong>We missed you.</strong> '
        + (risk >= 75 ? 'It has been a while — your recovery keeps going even when life gets in the way. What would help most right now?' : 'A small step today keeps the momentum alive. Even 5 minutes with the coach counts.')
        + '</div>';
    }

    // Lesson recommendations
    var recHTML = '';
    if (recs.length) {
      recHTML = '<div style="margin-top:14px">'
        + '<div style="font-size:0.68rem;font-weight:700;letter-spacing:2px;text-transform:uppercase;color:rgba(255,255,255,0.3);margin-bottom:10px">Recommended for you today</div>'
        + '<div style="display:flex;flex-wrap:wrap;gap:8px">'
        + recs.slice(0, 3).map(function (id) {
            return '<button onclick="showScreen(\'lessons\')" style="background:rgba(124,58,237,0.08);border:1px solid rgba(124,58,237,0.18);border-radius:20px;padding:6px 14px;font-size:0.78rem;color:var(--purple3,#9d5cff);cursor:pointer;font-family:inherit;transition:background 0.15s" onmouseover="this.style.background=\'rgba(124,58,237,0.16)\'" onmouseout="this.style.background=\'rgba(124,58,237,0.08)\'">'
              + _lessonName(id) + '</button>';
          }).join('')
        + '</div></div>';
    }

    // Smart next action
    var nextAction = _buildNextAction(persona);

    return `
      <style>
        .p4-insight-card { background:var(--bg2,#0e0e1a);border:1px solid rgba(212,175,55,0.12);border-radius:16px;padding:20px 22px;margin-bottom:12px }
        .p4-section-lbl { font-size:0.68rem;font-weight:700;letter-spacing:2px;text-transform:uppercase;color:rgba(212,175,55,0.7);margin-bottom:14px }
      </style>

      <div class="p4-insight-card">
        <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:12px;margin-bottom:14px;flex-wrap:wrap">
          <div>
            <div class="p4-section-lbl">${moodEmoji} Good ${timePart} — your recovery intelligence</div>
            <div style="font-size:0.85rem;line-height:1.7;color:var(--text,#f1f1f1)">
              ${insight || 'Your personalized recovery system is active and learning from your patterns.'}
            </div>
          </div>
          <div style="text-align:center;min-width:80px">
            <div style="font-size:1.1rem;font-weight:800;color:${trendColor}">${moodEmoji}</div>
            <div style="font-size:0.7rem;color:${trendColor};font-weight:700;white-space:nowrap">${trendLabel}</div>
          </div>
        </div>

        ${reEngageHTML}

        ${goal ? `<div style="background:rgba(255,255,255,0.03);border-radius:8px;padding:10px 14px;font-size:0.82rem;margin-bottom:12px">🎯 <strong>Your goal:</strong> ${goal.replace('Recovery goal from onboarding: ', '').replace('User goal: ', '')}</div>` : ''}

        ${nextAction}

        ${recHTML}
      </div>
    `;
  }

  function _buildNextAction(persona) {
    var lessons  = persona.lessons_completed || 0;
    var aiMsgs   = persona.ai_message_count  || 0;
    var trend    = persona.mood_trend        || 'stable';
    var recs     = persona.recommended_lessons || [];
    var risk     = persona.risk_score || 0;

    var actions = [];

    if (risk >= 50 || aiMsgs < 3) {
      actions.push({ icon: '🧠', label: 'Talk to your AI coach', sub: 'Personalized to your anxiety type', screen: 'coach' });
    }
    if (trend === 'declining' || lessons < 2) {
      actions.push({ icon: '📚', label: recs.length ? _lessonName(recs[0]) : 'Start your first lesson', sub: 'Recommended for your pattern', screen: 'lessons' });
    }
    actions.push({ icon: '✅', label: 'Log your check-in', sub: 'Keeps your recovery model accurate', screen: 'checkin' });

    var primary = actions[0];
    return '<div onclick="showScreen(\'' + primary.screen + '\')" style="display:flex;align-items:center;gap:14px;background:rgba(124,58,237,0.06);border:1px solid rgba(124,58,237,0.15);border-radius:10px;padding:12px 16px;cursor:pointer;transition:background 0.15s;margin-top:4px" onmouseover="this.style.background=\'rgba(124,58,237,0.12)\'" onmouseout="this.style.background=\'rgba(124,58,237,0.06)\'">'
      + '<span style="font-size:1.3rem">' + primary.icon + '</span>'
      + '<div><div style="font-weight:600;font-size:0.88rem">' + primary.label + '</div>'
      + '<div style="font-size:0.75rem;color:var(--muted,#888)">' + primary.sub + '</div></div>'
      + '<div style="margin-left:auto;color:var(--muted,#888);font-size:0.9rem">›</div>'
      + '</div>';
  }

  // ─────────────────────────────────────────────────────────────────────────
  // 4. WELLNESS STREAK MILESTONES
  // ─────────────────────────────────────────────────────────────────────────
  var _streakMilestonesShown = {};

  async function _checkStreakMilestones(uid) {
    if (!uid) return;
    var stats = await D.getUserStats(uid);
    if (!stats) return;
    var streak = stats.current_streak || 0;
    var milestones = [3, 7, 14, 21, 30];
    milestones.forEach(function (m) {
      if (streak >= m && !_streakMilestonesShown[m]) {
        _streakMilestonesShown[m] = true;
        _showStreakCelebration(streak, m);
      }
    });
  }

  function _showStreakCelebration(streak, milestone) {
    var celebEl = document.getElementById('p4StreakCelebration');
    if (!celebEl) {
      celebEl = document.createElement('div');
      celebEl.id = 'p4StreakCelebration';
      celebEl.style.cssText = 'position:fixed;bottom:80px;left:50%;transform:translateX(-50%);'
        + 'z-index:9999;padding:14px 24px;background:linear-gradient(135deg,rgba(212,175,55,0.18),rgba(124,58,237,0.18));'
        + 'border:1px solid rgba(212,175,55,0.4);border-radius:16px;backdrop-filter:blur(12px);'
        + 'font-size:0.88rem;font-weight:600;text-align:center;animation:p4FadeUp 0.4s ease;max-width:320px;width:90%';
      document.body.appendChild(celebEl);
      var style = document.createElement('style');
      style.textContent = '@keyframes p4FadeUp{from{opacity:0;transform:translateX(-50%) translateY(20px)}to{opacity:1;transform:translateX(-50%) translateY(0)}}';
      document.head.appendChild(style);
    }
    var msgs = {
      3:  { icon: '🌱', text: '3-day streak! Consistency is building real neural pathways.' },
      7:  { icon: '🔥', text: 'One full week of recovery work. That is genuinely remarkable.' },
      14: { icon: '💎', text: '14 days straight. You are rewiring your nervous system.' },
      21: { icon: '🏆', text: '21-day streak. Science says habits are forming. You are doing this.' },
      30: { icon: '⭐', text: '30 days. A completely new relationship with your anxiety.' }
    };
    var m = msgs[milestone] || { icon: '🔥', text: streak + '-day streak! Keep going.' };
    celebEl.innerHTML = m.icon + ' <strong>' + m.text + '</strong>'
      + '<div style="margin-top:8px;font-size:0.75rem;font-weight:400;opacity:0.7;cursor:pointer" onclick="this.parentElement.remove()">Dismiss</div>';
    celebEl.style.display = 'block';
    setTimeout(function () { if (celebEl && celebEl.parentNode) celebEl.remove(); }, 6000);
  }

  // ─────────────────────────────────────────────────────────────────────────
  // 5. PREDICTIVE ENGAGEMENT RISK
  // Silent. Runs after dashboard renders. Shows gentle prompt if risk >= 60.
  // ─────────────────────────────────────────────────────────────────────────
  var _riskPromptShown = false;

  async function _runEngagementRiskCheck() {
    if (_riskPromptShown) return;
    var uid = _uid();
    if (!uid) return;
    var persona = await _getPersona();
    if (!persona || persona.risk_score < 60) return;
    _riskPromptShown = true;
    _showReEngagementPrompt(persona);
  }

  function _showReEngagementPrompt(persona) {
    // Only show if not already on dashboard
    var riskEl = document.getElementById('p4RiskPrompt');
    if (riskEl) return;
    riskEl = document.createElement('div');
    riskEl.id = 'p4RiskPrompt';
    riskEl.style.cssText = 'position:fixed;bottom:80px;right:20px;z-index:9000;'
      + 'max-width:280px;padding:16px 18px;background:var(--bg2,#0e0e1a);'
      + 'border:1px solid rgba(212,175,55,0.25);border-radius:14px;'
      + 'box-shadow:0 8px 32px rgba(0,0,0,0.4);backdrop-filter:blur(12px);'
      + 'animation:p4FadeIn 0.4s ease';

    var tip = persona.mood_trend === 'declining'
      ? 'Your mood logs suggest you could use some support. Your AI coach is ready.'
      : 'Your recovery keeps momentum with regular engagement. Even a quick check-in helps.';

    riskEl.innerHTML = '<div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:8px">'
      + '<div style="font-size:0.72rem;font-weight:700;letter-spacing:1.5px;text-transform:uppercase;color:rgba(212,175,55,0.8)">Recovery Nudge</div>'
      + '<span onclick="document.getElementById(\'p4RiskPrompt\').remove()" style="cursor:pointer;opacity:0.4;font-size:0.9rem;line-height:1">✕</span>'
      + '</div>'
      + '<div style="font-size:0.82rem;color:var(--text,#f1f1f1);line-height:1.6;margin-bottom:12px">' + tip + '</div>'
      + '<button onclick="showScreen(\'coach\');document.getElementById(\'p4RiskPrompt\').remove()" style="width:100%;padding:8px;background:rgba(124,58,237,0.15);border:1px solid rgba(124,58,237,0.3);border-radius:8px;color:var(--purple3,#9d5cff);font-size:0.8rem;font-weight:600;cursor:pointer;font-family:inherit">Open AI Coach →</button>';

    var style = document.createElement('style');
    style.textContent = '@keyframes p4FadeIn{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:translateY(0)}}';
    document.head.appendChild(style);
    document.body.appendChild(riskEl);
    setTimeout(function () { if (riskEl && riskEl.parentNode) riskEl.remove(); }, 12000);
  }

  // ─────────────────────────────────────────────────────────────────────────
  // 6. ADMIN: AI INTELLIGENCE + RECOVERY INSIGHTS TABS
  // ─────────────────────────────────────────────────────────────────────────
  function _injectAdminPhase4Tabs() {
    // Find the Phase 3 tab bar (which already contains referrals + suspicious)
    var suspTab = document.getElementById('p3Tab_suspicious');
    if (!suspTab) return;
    if (document.getElementById('p4Tab_ai')) return;

    var aiTab = document.createElement('button');
    aiTab.id = 'p4Tab_ai';
    aiTab.className = 'p2-tab';
    aiTab.textContent = '🤖 AI Intelligence';
    aiTab.onclick = function () { p4SwitchAdminTab('ai'); };

    var riTab = document.createElement('button');
    riTab.id = 'p4Tab_ri';
    riTab.className = 'p2-tab';
    riTab.textContent = '📈 Recovery Insights';
    riTab.onclick = function () { p4SwitchAdminTab('ri'); };

    suspTab.parentElement.appendChild(aiTab);
    suspTab.parentElement.appendChild(riTab);

    // Add sections
    var ctrl = document.getElementById('p2AdminControls');
    if (!ctrl) return;

    var aiSection = document.createElement('div');
    aiSection.id = 'p4Section_ai';
    aiSection.className = 'p2-section';
    aiSection.innerHTML = _buildAIIntelHTML();
    ctrl.appendChild(aiSection);

    var riSection = document.createElement('div');
    riSection.id = 'p4Section_ri';
    riSection.className = 'p2-section';
    riSection.innerHTML = _buildRecoveryInsightsHTML();
    ctrl.appendChild(riSection);
  }

  global.p4SwitchAdminTab = function (tab) {
    ['controls','users','reviews','logs','referrals','suspicious'].forEach(function (t) {
      var btn = document.getElementById('p2Tab_' + t) || document.getElementById('p3Tab_' + t);
      var sec = document.getElementById('p2Section_' + t) || document.getElementById('p3Section_' + t);
      if (btn) btn.classList.remove('p2-tab-active');
      if (sec) sec.classList.remove('p2-section-active');
    });
    ['ai','ri'].forEach(function (t) {
      var btn = document.getElementById('p4Tab_' + t);
      var sec = document.getElementById('p4Section_' + t);
      if (btn) btn.classList.remove('p2-tab-active');
      if (sec) sec.classList.remove('p2-section-active');
    });
    var btn = document.getElementById('p4Tab_' + tab);
    var sec = document.getElementById('p4Section_' + tab);
    if (btn) btn.classList.add('p2-tab-active');
    if (sec) sec.classList.add('p2-section-active');
    if (tab === 'ai') _renderAdminAIIntel();
    if (tab === 'ri') _renderAdminRecoveryInsights();
  };

  function _buildAIIntelHTML() {
    return '<div class="p2-card">'
      + '<div style="font-size:0.72rem;font-weight:700;letter-spacing:2px;text-transform:uppercase;color:#D4AF37;margin-bottom:16px">🤖 AI Engagement Intelligence</div>'
      + '<div id="p4AIIntelContent"><div style="color:var(--muted);font-size:0.85rem;padding:20px 0">Loading…</div></div>'
      + '</div>';
  }

  function _buildRecoveryInsightsHTML() {
    return '<div class="p2-card">'
      + '<div style="font-size:0.72rem;font-weight:700;letter-spacing:2px;text-transform:uppercase;color:#D4AF37;margin-bottom:16px">📈 Recovery Insights</div>'
      + '<div id="p4RecInsightsContent"><div style="color:var(--muted);font-size:0.85rem;padding:20px 0">Loading…</div></div>'
      + '</div>';
  }

  async function _renderAdminAIIntel() {
    var el = document.getElementById('p4AIIntelContent');
    if (!el) return;
    el.innerHTML = '<div style="color:var(--muted);font-size:0.85rem">Loading AI analytics…</div>';

    var data = await D.getAdminAIAnalytics();
    var personas = data.personas || [];
    var events   = data.events   || [];
    var memories = data.memories || [];

    if (!personas.length && !events.length) {
      el.innerHTML = '<div style="color:var(--muted);font-size:0.85rem;padding:12px 0">No AI intelligence data yet. Data builds as users interact.</div>';
      return;
    }

    // Summary
    var totalPersonas   = personas.length;
    var highRisk        = personas.filter(function (p) { return p.risk_score >= 60; }).length;
    var highEngagement  = personas.filter(function (p) { return p.engagement_level === 'high'; }).length;
    var improving       = personas.filter(function (p) { return p.mood_trend === 'improving'; }).length;
    var declining       = personas.filter(function (p) { return p.mood_trend === 'declining'; }).length;

    // Tone distribution
    var tones = {};
    personas.forEach(function (p) { var t = p.tone_preference || 'warm'; tones[t] = (tones[t] || 0) + 1; });

    // Anxiety type distribution
    var anxTypes = {};
    personas.forEach(function (p) { if (p.anxiety_type) { anxTypes[p.anxiety_type] = (anxTypes[p.anxiety_type] || 0) + 1; } });

    // Event type counts
    var eventCounts = {};
    events.forEach(function (e) { eventCounts[e.event_type] = (eventCounts[e.event_type] || 0) + 1; });

    // Memory category distribution
    var memCats = {};
    memories.forEach(function (m) { memCats[m.category] = (memCats[m.category] || 0) + 1; });

    var html = '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:12px;margin-bottom:20px">'
      + _adminStat(totalPersonas, 'Users Tracked', '#D4AF37')
      + _adminStat(highRisk, 'At-Risk Users', '#ff6b6b')
      + _adminStat(highEngagement, 'High Engagement', '#22d3a0')
      + _adminStat(improving, 'Mood Improving', '#22d3a0')
      + _adminStat(declining, 'Mood Declining', '#f97316')
      + '</div>';

    // Engagement event chart
    if (Object.keys(eventCounts).length) {
      html += '<div style="margin-bottom:20px"><div style="font-size:0.72rem;font-weight:700;letter-spacing:1.5px;text-transform:uppercase;color:var(--muted,#888);margin-bottom:10px">Engagement Events</div>';
      var total = events.length;
      Object.keys(eventCounts).sort(function (a, b) { return eventCounts[b] - eventCounts[a]; }).forEach(function (type) {
        var cnt = eventCounts[type];
        var pct = total ? Math.round((cnt / total) * 100) : 0;
        html += '<div style="margin-bottom:8px"><div style="display:flex;justify-content:space-between;font-size:0.78rem;margin-bottom:3px">'
          + '<span>' + type + '</span><span style="color:var(--muted)">' + cnt + '</span></div>'
          + _pbar(pct, '#9d5cff') + '</div>';
      });
      html += '</div>';
    }

    // Anxiety type distribution
    if (Object.keys(anxTypes).length) {
      html += '<div style="margin-bottom:20px"><div style="font-size:0.72rem;font-weight:700;letter-spacing:1.5px;text-transform:uppercase;color:var(--muted,#888);margin-bottom:10px">Anxiety Type Distribution</div>'
        + '<div style="display:flex;flex-wrap:wrap;gap:8px">'
        + Object.keys(anxTypes).map(function (t) {
            return '<div style="background:rgba(124,58,237,0.08);border:1px solid rgba(124,58,237,0.15);border-radius:20px;padding:5px 12px;font-size:0.78rem">'
              + t + ' <span style="color:#9d5cff;font-weight:700">(' + anxTypes[t] + ')</span></div>';
          }).join('')
        + '</div></div>';
    }

    // Tone distribution
    html += '<div style="margin-bottom:20px"><div style="font-size:0.72rem;font-weight:700;letter-spacing:1.5px;text-transform:uppercase;color:var(--muted,#888);margin-bottom:10px">AI Tone Preferences</div>'
      + '<div style="display:flex;gap:12px;flex-wrap:wrap">'
      + Object.keys(tones).map(function (t) {
          var colors = { warm: '#D4AF37', gentle: '#22d3a0', direct: '#9d5cff' };
          return '<div style="text-align:center;padding:12px 20px;background:rgba(255,255,255,0.03);border-radius:10px">'
            + '<div style="font-size:1.2rem;font-weight:800;color:' + (colors[t] || '#888') + '">' + tones[t] + '</div>'
            + '<div style="font-size:0.72rem;color:var(--muted,#888);text-transform:capitalize">' + t + '</div></div>';
        }).join('')
      + '</div></div>';

    // Memory category dist
    if (Object.keys(memCats).length) {
      html += '<div><div style="font-size:0.72rem;font-weight:700;letter-spacing:1.5px;text-transform:uppercase;color:var(--muted,#888);margin-bottom:10px">AI Memory Categories</div>'
        + '<div style="display:flex;flex-wrap:wrap;gap:8px">'
        + Object.keys(memCats).map(function (c) {
            return '<div style="background:rgba(34,211,160,0.06);border:1px solid rgba(34,211,160,0.15);border-radius:20px;padding:5px 12px;font-size:0.78rem">'
              + c + ' <span style="color:#22d3a0;font-weight:700">(' + memCats[c] + ')</span></div>';
          }).join('')
        + '</div></div>';
    }

    el.innerHTML = html;
  }

  async function _renderAdminRecoveryInsights() {
    var el = document.getElementById('p4RecInsightsContent');
    if (!el) return;
    el.innerHTML = '<div style="color:var(--muted);font-size:0.85rem">Loading recovery data…</div>';

    var data = await D.getAdminRecoveryInsights();
    var stats    = data.stats    || [];
    var moods    = data.moods    || [];
    var personas = data.personas || [];

    if (!stats.length) {
      el.innerHTML = '<div style="color:var(--muted);font-size:0.85rem;padding:12px 0">No recovery data yet.</div>';
      return;
    }

    // Platform summary
    var totalUsers    = stats.length;
    var avgLessons    = stats.length ? (stats.reduce(function (s, x) { return s + (x.lessons_completed || 0); }, 0) / stats.length).toFixed(1) : 0;
    var avgStreak     = stats.length ? (stats.reduce(function (s, x) { return s + (x.current_streak || 0); }, 0) / stats.length).toFixed(1) : 0;
    var avgMoodLogs   = stats.length ? (stats.reduce(function (s, x) { return s + (x.mood_log_count || 0); }, 0) / stats.length).toFixed(1) : 0;
    var avgAIMsgs     = stats.length ? (stats.reduce(function (s, x) { return s + (x.ai_message_count || 0); }, 0) / stats.length).toFixed(1) : 0;

    // Mood trend distribution
    var trends = { improving: 0, stable: 0, declining: 0 };
    personas.forEach(function (p) { if (trends[p.mood_trend] !== undefined) trends[p.mood_trend]++; });

    // Engagement distribution
    var engLevels = { low: 0, medium: 0, high: 0 };
    personas.forEach(function (p) { if (engLevels[p.engagement_level] !== undefined) engLevels[p.engagement_level]++; });

    // Avg anxiety from mood logs
    var recentMoods = moods.slice(0, 50);
    var avgAnxiety = recentMoods.length
      ? (recentMoods.reduce(function (s, m) { return s + (parseFloat(m.anxiety_score) || 5); }, 0) / recentMoods.length).toFixed(1)
      : null;

    // Top streak users
    var topStreakers = stats.slice().sort(function (a, b) { return (b.current_streak || 0) - (a.current_streak || 0); }).slice(0, 5);

    var html = '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:12px;margin-bottom:20px">'
      + _adminStat(totalUsers, 'Total Users', '#D4AF37')
      + _adminStat(avgLessons, 'Avg Lessons', '#9d5cff')
      + _adminStat(avgStreak + 'd', 'Avg Streak', '#22d3a0')
      + _adminStat(avgMoodLogs, 'Avg Check-Ins', '#D4AF37')
      + (avgAnxiety !== null ? _adminStat(avgAnxiety + '/10', 'Avg Anxiety', avgAnxiety < 5 ? '#22d3a0' : avgAnxiety < 7 ? '#D4AF37' : '#ff6b6b') : '')
      + '</div>';

    // Mood trend distribution
    if (personas.length) {
      html += '<div style="margin-bottom:20px"><div style="font-size:0.72rem;font-weight:700;letter-spacing:1.5px;text-transform:uppercase;color:var(--muted,#888);margin-bottom:10px">Mood Trend Distribution</div>'
        + '<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:10px">'
        + [
            { key: 'improving', label: 'Improving', color: '#22d3a0', icon: '📈' },
            { key: 'stable',    label: 'Stable',    color: '#D4AF37', icon: '📊' },
            { key: 'declining', label: 'Declining', color: '#f97316', icon: '📉' }
          ].map(function (t) {
            return '<div style="text-align:center;padding:14px;background:rgba(255,255,255,0.02);border:1px solid rgba(255,255,255,0.06);border-radius:10px">'
              + '<div style="font-size:1.1rem">' + t.icon + '</div>'
              + '<div style="font-size:1.3rem;font-weight:800;color:' + t.color + '">' + trends[t.key] + '</div>'
              + '<div style="font-size:0.72rem;color:var(--muted,#888)">' + t.label + '</div></div>';
          }).join('')
        + '</div></div>';
    }

    // Engagement distribution
    if (personas.length) {
      html += '<div style="margin-bottom:20px"><div style="font-size:0.72rem;font-weight:700;letter-spacing:1.5px;text-transform:uppercase;color:var(--muted,#888);margin-bottom:10px">Engagement Levels</div>';
      var engTotal = personas.length;
      ['high','medium','low'].forEach(function (lvl) {
        var cnt = engLevels[lvl];
        var pct = engTotal ? Math.round((cnt / engTotal) * 100) : 0;
        var colors = { high: '#22d3a0', medium: '#D4AF37', low: '#f97316' };
        html += '<div style="margin-bottom:8px"><div style="display:flex;justify-content:space-between;font-size:0.78rem;margin-bottom:3px">'
          + '<span style="text-transform:capitalize">' + lvl + ' engagement</span><span style="color:var(--muted)">' + cnt + ' users (' + pct + '%)</span></div>'
          + _pbar(pct, colors[lvl]) + '</div>';
      });
      html += '</div>';
    }

    // Top streak users
    if (topStreakers.length) {
      html += '<div style="margin-bottom:20px"><div style="font-size:0.72rem;font-weight:700;letter-spacing:1.5px;text-transform:uppercase;color:var(--muted,#888);margin-bottom:10px">Top Streak Users</div>'
        + topStreakers.map(function (s, i) {
            return '<div style="display:flex;justify-content:space-between;padding:8px 12px;background:rgba(255,255,255,0.02);border-radius:8px;margin-bottom:6px;font-size:0.82rem">'
              + '<span style="color:var(--muted,#888)">#' + (i+1) + '</span>'
              + '<span>' + (s.current_streak || 0) + '-day streak</span>'
              + '<span style="color:var(--muted,#888)">' + (s.lessons_completed || 0) + ' lessons</span>'
              + '</div>';
          }).join('')
        + '</div>';
    }

    el.innerHTML = html;
  }

  function _adminStat(val, lbl, color) {
    return '<div style="background:rgba(255,255,255,0.03);border:1px solid rgba(255,255,255,0.06);border-radius:10px;padding:14px;text-align:center">'
      + '<div style="font-size:1.3rem;font-weight:800;color:' + color + '">' + val + '</div>'
      + '<div style="font-size:0.68rem;color:var(--muted,#888);font-weight:700;letter-spacing:1px;text-transform:uppercase;margin-top:4px">' + lbl + '</div>'
      + '</div>';
  }

  // ─────────────────────────────────────────────────────────────────────────
  // 7. PATCH showScreen to trigger all Phase 4 injections
  // ─────────────────────────────────────────────────────────────────────────
  function _patchShowScreenP4() {
    var _orig = global.showScreen;
    if (typeof _orig !== 'function') return;

  // v26: showScreen re-assignment removed — AC_ROUTER handles routing
  // Original logic converted to use screenActivated event or onEnter callback.
  }

  // ─────────────────────────────────────────────────────────────────────────
  // 8. PATCH renderAdminDashboard for Phase 4 tabs
  // ─────────────────────────────────────────────────────────────────────────
  function _patchRenderAdminDashboardP4() {
    var _orig = global.renderAdminDashboard;
    if (typeof _orig !== 'function') return;
    global.renderAdminDashboard = function () {
      _orig.apply(this, arguments);
      setTimeout(function () { _injectAdminPhase4Tabs(); }, 400);
    };
  }

  // ─────────────────────────────────────────────────────────────────────────
  // BOOT
  // ─────────────────────────────────────────────────────────────────────────
  function _boot() {
    if (!_depsReady()) { setTimeout(_boot, 1500); return; }
    D = global.AnxietyCoreData;

    setTimeout(function () {
      _patchShowScreenP4();
      _patchRenderAdminDashboardP4();
      _wrapSendMessageP4();
      _upgradeCoachContextP4();

      // If dashboard is active right now, inject immediately
      var dashEl = document.getElementById('dashboard');
      if (dashEl && dashEl.classList.contains('active')) {
        _injectPersonalizedDashboard().then(function () {
          var uid = _uid();
          if (uid) {
            _checkStreakMilestones(uid);
            setTimeout(function () { _runEngagementRiskCheck(); }, 3000);
          }
        });
      }

      // If admin controls are already visible, inject tabs
      if (document.getElementById('p2AdminControls')) {
        setTimeout(function () { _injectAdminPhase4Tabs(); }, 300);
      }

      console.log('[phase4.js] Phase 4 adaptive engine booted.');
    }, 100);
  }

  if (document.readyState === 'complete' || document.readyState === 'interactive') {
    _boot();
  } else {
    document.addEventListener('DOMContentLoaded', _boot, { once: true });
  }

  global.AnxietyCorePhase4 = {
    refreshDashboard:  _injectPersonalizedDashboard,
    invalidatePersona: _invalidatePersona,
    getPersona:        _getPersona,
    renderAIIntel:     _renderAdminAIIntel,
    renderRecovery:    _renderAdminRecoveryInsights
  };

}(window));
