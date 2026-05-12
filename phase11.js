/**
 * ============================================================
 * AnxietyCore — phase11.js
 * Wellness Intelligence Platform Layer
 * ============================================================
 *
 * Additive only. Zero modifications to existing systems.
 * All patches use _orig chaining.
 *
 * Delivers:
 *  1.  Emotional Visual System    — mood-reactive gradients, adaptive lighting
 *  2.  Premium Visual Design      — glassmorphism, microinteractions, fluid UI
 *  3.  AI Companion System        — persistent memory, adaptive personality
 *  4.  Interactive Wellness       — breathing, grounding, mindfulness modules
 *  5.  Audio Immersion            — ambient sounds, breathing audio, controls
 *  6.  Smart Dashboard            — trend graphs, burnout risk, calmness score
 *  7.  Dopamine Retention         — streaks, milestones, wellness levels
 *  8.  Daily Dynamic Experience   — personalized insights, daily focus
 *  9.  Visual Storytelling        — emotional journey, recovery timeline viz
 * 10.  Crisis Mode                — instant calming, breathing, grounding
 * 11.  Smart Notifications        — caring, intelligent, non-spammy
 * 12.  Visual Media               — calming backgrounds, emotional states
 * 13.  Performance                — lazy loading, caching, optimized rendering
 * ============================================================
 */
(function (global) {
  'use strict';

  // ── Boot guard ────────────────────────────────────────────
  var _bootAttempts = 0;
  function _depsReady() {
    return typeof global.AnxietyCoreData !== 'undefined'
      && typeof global.showScreen === 'function';
  }
  function _boot() {
    if (!_depsReady()) {
      if (++_bootAttempts < 30) return setTimeout(_boot, 350);
      return console.error('[p11] deps not ready after 30 attempts');
    }
    _init();
  }

  // ============================================================
  // ═══ MODULE 1: EMOTIONAL VISUAL SYSTEM ══════════════════════
  // ============================================================

  var _emotionalState = {
    mood:       'neutral',   // calm, anxious, stressed, burnout, motivated, recovery
    intensity:  5,           // 1-10
    timeOfDay:  'day',       // morning, afternoon, evening, night
    lowStimMode: false
  };

  var _MOOD_THEMES = {
    calm: {
      bg:     'radial-gradient(ellipse at 20% 50%, rgba(34,211,160,0.07) 0%, transparent 60%), radial-gradient(ellipse at 80% 20%, rgba(14,165,233,0.06) 0%, transparent 55%), #080808',
      accent: '#22d3a0',
      glow:   'rgba(34,211,160,0.15)',
      particle: '#22d3a0'
    },
    anxious: {
      bg:     'radial-gradient(ellipse at 30% 40%, rgba(212,175,55,0.08) 0%, transparent 60%), radial-gradient(ellipse at 70% 60%, rgba(255,165,0,0.05) 0%, transparent 55%), #080808',
      accent: '#D4AF37',
      glow:   'rgba(212,175,55,0.15)',
      particle: '#D4AF37'
    },
    stressed: {
      bg:     'radial-gradient(ellipse at 60% 30%, rgba(239,68,68,0.06) 0%, transparent 60%), radial-gradient(ellipse at 30% 70%, rgba(212,175,55,0.05) 0%, transparent 55%), #080808',
      accent: '#f97316',
      glow:   'rgba(249,115,22,0.12)',
      particle: '#f97316'
    },
    burnout: {
      bg:     'radial-gradient(ellipse at 50% 50%, rgba(100,116,139,0.08) 0%, transparent 70%), #070709',
      accent: '#94a3b8',
      glow:   'rgba(148,163,184,0.10)',
      particle: '#64748b'
    },
    motivated: {
      bg:     'radial-gradient(ellipse at 20% 30%, rgba(212,175,55,0.10) 0%, transparent 55%), radial-gradient(ellipse at 80% 70%, rgba(34,211,160,0.07) 0%, transparent 55%), #080808',
      accent: '#D4AF37',
      glow:   'rgba(212,175,55,0.20)',
      particle: '#D4AF37'
    },
    recovery: {
      bg:     'radial-gradient(ellipse at 40% 60%, rgba(34,211,160,0.08) 0%, transparent 60%), radial-gradient(ellipse at 70% 20%, rgba(212,175,55,0.06) 0%, transparent 55%), #080808',
      accent: '#22d3a0',
      glow:   'rgba(34,211,160,0.18)',
      particle: '#22d3a0'
    },
    neutral: {
      bg:     '#080808',
      accent: '#D4AF37',
      glow:   'rgba(212,175,55,0.12)',
      particle: '#888'
    }
  };

  var _TIME_OVERLAYS = {
    morning: 'radial-gradient(ellipse at 30% 0%, rgba(251,191,36,0.04) 0%, transparent 50%)',
    afternoon: '',
    evening:  'radial-gradient(ellipse at 80% 0%, rgba(239,68,68,0.03) 0%, transparent 50%)',
    night:    'radial-gradient(ellipse at 50% 100%, rgba(124,58,237,0.04) 0%, transparent 60%)'
  };

  function _detectTimeOfDay() {
    var h = new Date().getHours();
    if (h >= 5  && h < 12) return 'morning';
    if (h >= 12 && h < 17) return 'afternoon';
    if (h >= 17 && h < 21) return 'evening';
    return 'night';
  }

  function _inferMoodFromData() {
    try {
      var state = global.AppStorage ? global.AppStorage.getState() : {};
      var profile = global.currentUserProfile || state.userProfile || {};
      var score = parseInt(state.lastAnxietyScore || profile.baseline_severity || 5);

      if (score <= 3) return { mood: 'calm', intensity: score };
      if (score <= 5) return { mood: 'recovery', intensity: score };
      if (score <= 7) return { mood: 'anxious', intensity: score };
      if (score <= 9) return { mood: 'stressed', intensity: score };
      return { mood: 'burnout', intensity: score };
    } catch (e) {
      return { mood: 'neutral', intensity: 5 };
    }
  }

  function setEmotionalState(mood, intensity) {
    _emotionalState.mood      = mood || 'neutral';
    _emotionalState.intensity = Math.max(1, Math.min(10, intensity || 5));
    _emotionalState.timeOfDay = _detectTimeOfDay();
    _applyEmotionalTheme();
    _updateParticles();
    _EVS.emit('mood_change', _emotionalState);
  }

  function _applyEmotionalTheme() {
    var theme   = _MOOD_THEMES[_emotionalState.mood] || _MOOD_THEMES.neutral;
    var timeOverlay = _TIME_OVERLAYS[_emotionalState.timeOfDay] || '';
    var lowStim = _emotionalState.lowStimMode;

    // Background
    var bg = lowStim ? '#060608' : theme.bg;
    if (timeOverlay && !lowStim) bg = timeOverlay + ', ' + bg;

    document.documentElement.style.setProperty('--p11-bg',     bg);
    document.documentElement.style.setProperty('--p11-accent', theme.accent);
    document.documentElement.style.setProperty('--p11-glow',   theme.glow);

    var bodyEl = document.body;
    if (bodyEl) {
      bodyEl.style.transition = 'background 2s ease';
      bodyEl.style.background = bg;
    }

    // Update ambient orb
    var orb = document.getElementById('p11-orb');
    if (orb) {
      orb.style.background = 'radial-gradient(ellipse at center, ' + theme.glow + ' 0%, transparent 70%)';
      orb.style.opacity = lowStim ? '0' : (0.4 + (_emotionalState.intensity / 10) * 0.3).toString();
    }
  }

  // ── Floating ambient orb ──────────────────────────────────
  function _injectAmbientOrb() {
    if (document.getElementById('p11-orb')) return;
    var orb = document.createElement('div');
    orb.id = 'p11-orb';
    orb.style.cssText = [
      'position:fixed;width:600px;height:600px;border-radius:50%',
      'pointer-events:none;z-index:0;transition:all 3s ease',
      'top:50%;left:50%;transform:translate(-50%,-50%)',
      'background:radial-gradient(ellipse at center,rgba(212,175,55,0.08) 0%,transparent 70%)',
      'animation:p11-orb-float 8s ease-in-out infinite'
    ].join(';');
    document.body.insertBefore(orb, document.body.firstChild);
  }

  // ── Particle canvas ───────────────────────────────────────
  var _particles = [];
  var _pCanvas, _pCtx;

  function _initParticles() {
    if (document.getElementById('p11-particles')) return;
    _pCanvas = document.createElement('canvas');
    _pCanvas.id = 'p11-particles';
    _pCanvas.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:1;opacity:0.4';
    document.body.insertBefore(_pCanvas, document.body.firstChild);
    _pCtx = _pCanvas.getContext('2d');
    _resizeCanvas();
    window.addEventListener('resize', _resizeCanvas);
    _spawnParticles();
    _animateParticles();
  }

  function _resizeCanvas() {
    if (!_pCanvas) return;
    _pCanvas.width  = window.innerWidth;
    _pCanvas.height = window.innerHeight;
  }

  function _spawnParticles() {
    _particles = [];
    var count = _emotionalState.lowStimMode ? 0 : 18;
    for (var i = 0; i < count; i++) {
      _particles.push({
        x:     Math.random() * window.innerWidth,
        y:     Math.random() * window.innerHeight,
        r:     Math.random() * 1.5 + 0.5,
        vx:    (Math.random() - 0.5) * 0.25,
        vy:    -Math.random() * 0.3 - 0.1,
        alpha: Math.random() * 0.4 + 0.1,
        life:  Math.random()
      });
    }
  }

  function _updateParticles() {
    var theme = _MOOD_THEMES[_emotionalState.mood] || _MOOD_THEMES.neutral;
    if (_pCanvas) _pCanvas.style.opacity = _emotionalState.lowStimMode ? '0' : '0.35';
    _spawnParticles();
  }

  var _pAnimFrame;
  function _animateParticles() {
    if (!_pCtx) return;
    _pCtx.clearRect(0, 0, _pCanvas.width, _pCanvas.height);
    var theme = _MOOD_THEMES[_emotionalState.mood] || _MOOD_THEMES.neutral;

    _particles.forEach(function (p, i) {
      p.x  += p.vx;
      p.y  += p.vy;
      p.life += 0.003;
      if (p.life > 1 || p.y < -10) {
        p.x    = Math.random() * _pCanvas.width;
        p.y    = _pCanvas.height + 5;
        p.life = 0;
      }
      var fade = Math.sin(p.life * Math.PI);
      _pCtx.beginPath();
      _pCtx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      _pCtx.fillStyle = theme.particle;
      _pCtx.globalAlpha = p.alpha * fade * 0.6;
      _pCtx.fill();
    });
    _pCtx.globalAlpha = 1;
    _pAnimFrame = requestAnimationFrame(_animateParticles);
  }

  // ============================================================
  // ═══ MODULE 2: CSS PREMIUM DESIGN LAYER ═════════════════════
  // ============================================================

  function _injectPremiumCSS() {
    if (document.getElementById('p11-premium-css')) return;
    var style = document.createElement('style');
    style.id = 'p11-premium-css';
    style.textContent = `
      /* ── P11 CSS Variables ── */
      :root {
        --p11-glass: rgba(255,255,255,0.04);
        --p11-glass2: rgba(255,255,255,0.07);
        --p11-blur: blur(20px);
        --p11-blur2: blur(40px);
        --p11-radius: 20px;
        --p11-radius2: 28px;
        --p11-shadow: 0 8px 32px rgba(0,0,0,0.4), 0 1px 0 rgba(255,255,255,0.05) inset;
        --p11-shadow2: 0 20px 60px rgba(0,0,0,0.5), 0 1px 0 rgba(255,255,255,0.06) inset;
        --p11-transition: all 0.35s cubic-bezier(0.34,1.2,0.64,1);
        --p11-transition-slow: all 0.6s cubic-bezier(0.22,1,0.36,1);
      }

      /* ── Global keyframes ── */
      @keyframes p11-orb-float {
        0%,100% { transform: translate(-50%,-50%) scale(1); }
        50%      { transform: translate(-50%,-52%) scale(1.05); }
      }
      @keyframes p11-fade-up {
        from { opacity:0; transform:translateY(16px); }
        to   { opacity:1; transform:translateY(0); }
      }
      @keyframes p11-fade-in {
        from { opacity:0; }
        to   { opacity:1; }
      }
      @keyframes p11-pulse-soft {
        0%,100% { box-shadow:0 0 0 0 var(--p11-glow,rgba(212,175,55,0.15)); }
        50%      { box-shadow:0 0 0 12px transparent; }
      }
      @keyframes p11-shimmer {
        0%   { background-position: -200% center; }
        100% { background-position:  200% center; }
      }
      @keyframes p11-breathe {
        0%,100% { transform:scale(1); opacity:0.8; }
        50%      { transform:scale(1.08); opacity:1; }
      }
      @keyframes p11-spin-slow {
        from { transform:rotate(0deg); }
        to   { transform:rotate(360deg); }
      }
      @keyframes p11-slide-in {
        from { transform:translateX(100%); opacity:0; }
        to   { transform:translateX(0);    opacity:1; }
      }
      @keyframes p11-bounce-in {
        0%   { transform:scale(0.7); opacity:0; }
        60%  { transform:scale(1.05); opacity:1; }
        100% { transform:scale(1); }
      }
      @keyframes p11-float {
        0%,100% { transform:translateY(0); }
        50%      { transform:translateY(-6px); }
      }
      @keyframes p11-glow-pulse {
        0%,100% { opacity:0.5; }
        50%      { opacity:1; }
      }

      /* ── Screen entrance animations ── */
      .screen.active { animation: p11-fade-up 0.45s cubic-bezier(0.22,1,0.36,1) both; }

      /* ── Glassmorphism card upgrade ── */
      .card, .p2-card, .ci-card, .stat-card, .ls-ring-card {
        backdrop-filter: var(--p11-blur) !important;
        -webkit-backdrop-filter: var(--p11-blur) !important;
        border: 1px solid rgba(255,255,255,0.07) !important;
        box-shadow: var(--p11-shadow) !important;
        transition: var(--p11-transition) !important;
      }
      .card:hover, .stat-card:hover {
        transform: translateY(-3px) !important;
        box-shadow: var(--p11-shadow2) !important;
        border-color: rgba(212,175,55,0.18) !important;
      }

      /* ── Premium stat cards ── */
      .stat-card {
        position: relative;
        overflow: hidden;
      }
      .stat-card::before {
        content: '';
        position: absolute;
        top: 0; left: 0; right: 0;
        height: 1px;
        background: linear-gradient(90deg, transparent, rgba(212,175,55,0.3), transparent);
      }

      /* ── Button microinteractions ── */
      .btn {
        transition: var(--p11-transition) !important;
        position: relative;
        overflow: hidden;
      }
      .btn::after {
        content: '';
        position: absolute;
        inset: 0;
        background: rgba(255,255,255,0);
        transition: background 0.2s;
        border-radius: inherit;
      }
      .btn:active::after { background: rgba(255,255,255,0.08); }
      .btn:hover { transform: translateY(-2px) !important; }
      .btn:active { transform: translateY(0) scale(0.98) !important; }

      /* ── Premium dashboard ── */
      .dash-wrap { position: relative; z-index: 2; }
      .dash-greeting {
        font-size: 1.6rem;
        font-weight: 800;
        background: linear-gradient(135deg, #f7f2ea, #D4AF37);
        -webkit-background-clip: text;
        -webkit-text-fill-color: transparent;
        background-clip: text;
        letter-spacing: -0.5px;
      }

      /* ── Mood-aware nav highlight ── */
      nav { backdrop-filter: var(--p11-blur2) !important; -webkit-backdrop-filter: var(--p11-blur2) !important; }

      /* ── Premium check-in cards ── */
      .mood-btn {
        transition: var(--p11-transition) !important;
        border-radius: 14px !important;
      }
      .mood-btn:hover {
        transform: scale(1.06) !important;
        background: rgba(212,175,55,0.1) !important;
        border-color: rgba(212,175,55,0.3) !important;
      }
      .mood-btn.selected {
        animation: p11-pulse-soft 2s infinite !important;
      }

      /* ── P11 glass panel ── */
      .p11-glass {
        background: var(--p11-glass);
        backdrop-filter: var(--p11-blur);
        -webkit-backdrop-filter: var(--p11-blur);
        border: 1px solid rgba(255,255,255,0.07);
        border-radius: var(--p11-radius);
        box-shadow: var(--p11-shadow);
      }
      .p11-glass2 {
        background: var(--p11-glass2);
        backdrop-filter: var(--p11-blur);
        -webkit-backdrop-filter: var(--p11-blur);
        border: 1px solid rgba(255,255,255,0.10);
        border-radius: var(--p11-radius);
        box-shadow: var(--p11-shadow2);
      }

      /* ── Shimmer loading skeleton ── */
      .p11-skeleton {
        background: linear-gradient(90deg,
          rgba(255,255,255,0.04) 0%,
          rgba(255,255,255,0.09) 50%,
          rgba(255,255,255,0.04) 100%);
        background-size: 200% 100%;
        animation: p11-shimmer 1.5s ease-in-out infinite;
        border-radius: 8px;
      }

      /* ── Wellness badge ── */
      .p11-badge {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        padding: 4px 12px;
        border-radius: 50px;
        font-size: 0.72rem;
        font-weight: 700;
        letter-spacing: 0.5px;
        text-transform: uppercase;
      }
      .p11-badge-gold  { background:rgba(212,175,55,0.12); color:#D4AF37; border:1px solid rgba(212,175,55,0.25); }
      .p11-badge-green { background:rgba(34,211,160,0.10); color:#22d3a0; border:1px solid rgba(34,211,160,0.2); }
      .p11-badge-blue  { background:rgba(14,165,233,0.10); color:#38bdf8; border:1px solid rgba(14,165,233,0.2); }
      .p11-badge-red   { background:rgba(255,107,107,0.10); color:#ff6b6b; border:1px solid rgba(255,107,107,0.2); }

      /* ── Notification toast premium ── */
      #toast {
        border-radius: 14px !important;
        backdrop-filter: blur(20px) !important;
        -webkit-backdrop-filter: blur(20px) !important;
        border: 1px solid rgba(255,255,255,0.1) !important;
        box-shadow: 0 20px 40px rgba(0,0,0,0.4), 0 1px 0 rgba(255,255,255,0.08) inset !important;
        font-weight: 500 !important;
        letter-spacing: 0.2px !important;
      }

      /* ── Crisis mode ── */
      #p11-crisis {
        display: none;
        position: fixed;
        inset: 0;
        z-index: 99998;
        background: #030308;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        animation: p11-fade-in 0.5s ease;
      }
      #p11-crisis.active { display: flex; }

      /* ── Audio player ── */
      #p11-audio-bar {
        position: fixed;
        bottom: 80px;
        right: 20px;
        z-index: 1000;
        display: none;
      }
      #p11-audio-bar.visible { display: block; animation: p11-slide-in 0.4s ease; }

      /* ── Wellness score ring ── */
      .p11-score-ring {
        position: relative;
        display: inline-flex;
        align-items: center;
        justify-content: center;
      }
      .p11-score-ring svg { transform: rotate(-90deg); }
      .p11-score-ring .ring-val {
        position: absolute;
        font-size: 1.5rem;
        font-weight: 800;
        color: var(--p11-accent, #D4AF37);
        text-align: center;
      }

      /* ── Breathing orb ── */
      .p11-breath-orb {
        width: 180px;
        height: 180px;
        border-radius: 50%;
        position: relative;
        cursor: pointer;
        transition: all 0.3s;
      }
      .p11-breath-orb-inner {
        position: absolute;
        inset: 10px;
        border-radius: 50%;
        background: radial-gradient(ellipse at 40% 40%,rgba(34,211,160,0.8),rgba(14,165,233,0.4));
        box-shadow: 0 0 40px rgba(34,211,160,0.3);
      }
      .p11-breath-orb.inhale .p11-breath-orb-inner {
        animation: p11-breathe 4s ease-in-out forwards;
      }
      .p11-breath-orb.hold .p11-breath-orb-inner {
        transform: scale(1.08);
      }
      .p11-breath-orb.exhale .p11-breath-orb-inner {
        animation: p11-breathe 6s ease-in-out reverse forwards;
      }

      /* ── Chart bars ── */
      .p11-bar-track {
        height: 6px;
        background: rgba(255,255,255,0.06);
        border-radius: 3px;
        overflow: hidden;
        margin-top: 4px;
      }
      .p11-bar-fill {
        height: 100%;
        border-radius: 3px;
        transition: width 1s cubic-bezier(0.34,1.2,0.64,1);
      }

      /* ── Emotion heatmap cell ── */
      .p11-heat-cell {
        width: 28px;
        height: 28px;
        border-radius: 6px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        font-size: 0.65rem;
        font-weight: 700;
        cursor: default;
        transition: transform 0.2s;
      }
      .p11-heat-cell:hover { transform: scale(1.2); }

      /* ── Wellness level bar ── */
      .p11-level-track {
        height: 8px;
        background: rgba(255,255,255,0.06);
        border-radius: 4px;
        overflow: hidden;
        position: relative;
      }
      .p11-level-fill {
        height: 100%;
        background: linear-gradient(90deg, #D4AF37, #22d3a0);
        border-radius: 4px;
        transition: width 1.2s cubic-bezier(0.34,1.2,0.64,1);
        position: relative;
      }
      .p11-level-fill::after {
        content: '';
        position: absolute;
        top: 0; right: 0;
        width: 20px; height: 100%;
        background: linear-gradient(90deg, transparent, rgba(255,255,255,0.4));
        animation: p11-shimmer 1.5s ease-in-out infinite;
      }

      /* ── Companion avatar pulse ── */
      .p11-companion-avatar {
        width: 56px; height: 56px;
        border-radius: 50%;
        display: flex; align-items: center; justify-content: center;
        font-size: 1.6rem;
        position: relative;
        animation: p11-float 4s ease-in-out infinite;
      }
      .p11-companion-avatar::before {
        content: '';
        position: absolute;
        inset: -4px;
        border-radius: 50%;
        background: conic-gradient(#D4AF37, #22d3a0, #D4AF37);
        animation: p11-spin-slow 4s linear infinite;
        opacity: 0.5;
      }
      .p11-companion-avatar::after {
        content: '';
        position: absolute;
        inset: -2px;
        border-radius: 50%;
        background: #080808;
      }
      .p11-companion-avatar span { position: relative; z-index: 1; }

      /* ── Daily insight card ── */
      .p11-insight-card {
        border-radius: 20px;
        padding: 24px;
        background: linear-gradient(135deg,
          rgba(212,175,55,0.06) 0%,
          rgba(34,211,160,0.04) 100%);
        border: 1px solid rgba(212,175,55,0.12);
        position: relative;
        overflow: hidden;
        animation: p11-fade-up 0.5s ease both;
      }
      .p11-insight-card::before {
        content: '';
        position: absolute;
        top: 0; left: 0; right: 0;
        height: 2px;
        background: linear-gradient(90deg, #D4AF37, #22d3a0);
      }

      /* ── Journey node ── */
      .p11-journey-node {
        width: 44px; height: 44px;
        border-radius: 50%;
        display: flex; align-items: center; justify-content: center;
        font-size: 1.1rem;
        transition: var(--p11-transition);
        cursor: pointer;
        position: relative;
      }
      .p11-journey-node:hover { transform: scale(1.15); }
      .p11-journey-node.done {
        background: linear-gradient(135deg, #D4AF37, #22d3a0);
        box-shadow: 0 0 20px rgba(212,175,55,0.3);
      }
      .p11-journey-node.active {
        background: rgba(212,175,55,0.15);
        border: 2px solid #D4AF37;
        animation: p11-pulse-soft 2s infinite;
      }
      .p11-journey-node.locked {
        background: rgba(255,255,255,0.04);
        border: 1px solid rgba(255,255,255,0.08);
        opacity: 0.5;
      }
    `;
    document.head.appendChild(style);
  }

  // ============================================================
  // ═══ MODULE 3: AI COMPANION SYSTEM ══════════════════════════
  // ============================================================

  var _companion = {
    personality: 'calm_therapist',
    userName: '',
    victories: [],
    lastCheckIn: null,
    conversationCount: 0,
    initialized: false
  };

  var _PERSONALITIES = {
    calm_therapist:     { name: 'Dr. Aria', emoji: '🌿', tone: 'gentle, clinical warmth', greeting: 'I\'m here. What\'s alive in you right now?' },
    motivational_mentor:{ name: 'Marcus', emoji: '⚡', tone: 'energizing, direct', greeting: 'Let\'s get into it. Where are you today on a 1-10?' },
    cbt_guide:          { name: 'ARIA', emoji: '🧠', tone: 'analytical, structured', greeting: 'Let\'s map what\'s happening. Describe the thought, not the feeling first.' },
    mindfulness:        { name: 'Sage', emoji: '🔮', tone: 'present-moment, soft', greeting: 'Take one breath. Now — what do you notice in your body right now?' },
    grounding_coach:    { name: 'Kira', emoji: '🌊', tone: 'grounding, somatic', greeting: 'Feel your feet on the floor. Good. Now — what brought you here today?' }
  };

  function _initCompanion() {
    try {
      var state   = global.AppStorage ? global.AppStorage.getState() : {};
      var profile = global.currentUserProfile || state.userProfile || {};
      _companion.userName = profile.name || state.name || 'friend';
      _companion.conversationCount = parseInt(state.p11_conv_count || 0);
      _companion.victories = JSON.parse(state.p11_victories || '[]');
      _companion.lastCheckIn = state.p11_last_checkin || null;
      _companion.initialized = true;

      // Auto-select personality based on profile
      var anxietyType = (profile.anxiety_type || '').toLowerCase();
      if (anxietyType.includes('panic'))      _companion.personality = 'grounding_coach';
      else if (anxietyType.includes('social')) _companion.personality = 'calm_therapist';
      else if (anxietyType.includes('perform')) _companion.personality = 'motivational_mentor';
      else if (anxietyType.includes('general')) _companion.personality = 'cbt_guide';
    } catch (e) {}
  }

  function _getCompanionPersonality() {
    return _PERSONALITIES[_companion.personality] || _PERSONALITIES.calm_therapist;
  }

  function _buildCompanionContext() {
    var p    = _getCompanionPersonality();
    var name = _companion.userName;
    var convNo = _companion.conversationCount + 1;

    var context = 'You are ' + p.name + ', an AI wellness companion with a ' + p.tone + ' personality. ';
    context += 'You are speaking with ' + name + '. ';

    if (convNo === 1) {
      context += 'This is your first conversation. Be warm and introduce yourself briefly. ';
    } else if (convNo > 5) {
      context += 'You know ' + name + ' well. Reference your ongoing journey together naturally. ';
    }

    if (_companion.victories.length > 0) {
      context += 'Recent wins you can reference: ' + _companion.victories.slice(-2).join(', ') + '. ';
    }

    var score = parseInt(global.AppStorage && global.AppStorage.getState().lastAnxietyScore || 5);
    if (score >= 8) {
      context += 'They are currently experiencing high distress (score ' + score + '/10). Be grounding and immediate. ';
    } else if (score <= 3) {
      context += 'They are in a calm state today (score ' + score + '/10). This is a good moment for deeper insight. ';
    }

    return context;
  }

  // Inject companion panel into coach screen
  function _injectCompanionUI() {
    var coachTop = document.querySelector('#coach .coach-top');
    if (!coachTop || document.getElementById('p11-companion-header')) return;

    var p     = _getCompanionPersonality();
    var wrap  = document.createElement('div');
    wrap.id   = 'p11-companion-header';
    wrap.style.cssText = 'display:flex;align-items:center;gap:16px;margin-bottom:20px;padding:16px 20px;border-radius:20px;background:rgba(255,255,255,0.03);border:1px solid rgba(255,255,255,0.07)';
    wrap.innerHTML = ''
      + '<div class="p11-companion-avatar"><span>' + p.emoji + '</span></div>'
      + '<div style="flex:1">'
      + '  <div style="font-weight:800;font-size:1rem;color:var(--text)">' + p.name + '</div>'
      + '  <div style="font-size:0.75rem;color:var(--muted);margin-top:2px">'
      + '    <span style="display:inline-block;width:7px;height:7px;background:#22d3a0;border-radius:50%;margin-right:5px;animation:p11-glow-pulse 2s infinite"></span>'
      + '    Active · Adapts to your emotional state'
      + '  </div>'
      + '</div>'
      + '<select id="p11-personality-picker" style="background:rgba(255,255,255,0.05);border:1px solid rgba(255,255,255,0.1);border-radius:10px;color:var(--text);padding:6px 10px;font-size:0.75rem;font-family:inherit;cursor:pointer" onchange="p11CompanionSwitch(this.value)">'
      + Object.keys(_PERSONALITIES).map(function (k) {
          var pp = _PERSONALITIES[k];
          return '<option value="' + k + '"' + (k === _companion.personality ? ' selected' : '') + '>' + pp.emoji + ' ' + pp.name + '</option>';
        }).join('')
      + '</select>';

    coachTop.insertBefore(wrap, coachTop.firstChild);
  }

  global.p11CompanionSwitch = function (personality) {
    _companion.personality = personality;
    var p = _getCompanionPersonality();
    var avatarEl = document.querySelector('#p11-companion-header .p11-companion-avatar span');
    var nameEl   = document.querySelector('#p11-companion-header div[style*="font-weight:800"]');
    if (avatarEl) avatarEl.textContent = p.emoji;
    if (nameEl)   nameEl.textContent   = p.name;
    // Add greeting in chat
    var win = document.getElementById('chatWindow');
    if (win) {
      var msg = document.createElement('div');
      msg.className = 'msg ai';
      msg.style.cssText = 'animation:p11-fade-up 0.4s ease';
      msg.textContent = p.greeting;
      win.appendChild(msg);
      win.scrollTop = win.scrollHeight;
    }
    if (typeof global.showToast === 'function') global.showToast('Switched to ' + p.name + ' ' + p.emoji, 'success');
  };

  // Patch sendMessage to inject companion context
  function _patchSendMessage() {
    var _orig = global.sendMessage;
    if (typeof _orig !== 'function' || _orig._p11Patched) return;
    global.sendMessage = async function () {
      _companion.conversationCount++;
      if (global.AppStorage) {
        var s = global.AppStorage.getState();
        s.p11_conv_count = _companion.conversationCount;
        global.AppStorage.setState(s);
      }

      // Inject companion context into coach system
      var ctx = _buildCompanionContext();
      var _origCtx = global._COACH_SYSTEM_CONTEXT;
      if (!global._COACH_SYSTEM_CONTEXT) global._COACH_SYSTEM_CONTEXT = '';
      global._COACH_SYSTEM_CONTEXT = ctx + (global._COACH_SYSTEM_CONTEXT || '');

      await _orig.apply(this, arguments);

      // Restore
      global._COACH_SYSTEM_CONTEXT = _origCtx;
    };
    global.sendMessage._p11Patched = true;
  }

  // ============================================================
  // ═══ MODULE 4: INTERACTIVE WELLNESS EXPERIENCES ══════════════
  // ============================================================

  var _breathingSession = {
    active:    false,
    phase:     'idle',      // inhale, hold, exhale, rest
    timer:     null,
    pattern:   '4-7-8',
    cycles:    0,
    totalCycles: 4
  };

  var _BREATH_PATTERNS = {
    '4-7-8':  { inhale:4, hold:7, exhale:8, name:'4-7-8 Calm' },
    'box':    { inhale:4, hold:4, exhale:4, rest:4, name:'Box Breathing' },
    'calm':   { inhale:4, hold:2, exhale:6, name:'Calm Breath' },
    'quick':  { inhale:2, hold:0, exhale:4, name:'Quick Reset' }
  };

  function _openWellnessHub(mode) {
    mode = mode || 'breathing';
    var existing = document.getElementById('p11-wellness-hub');
    if (existing) { existing.remove(); }

    var hub = document.createElement('div');
    hub.id  = 'p11-wellness-hub';
    hub.style.cssText = [
      'position:fixed;inset:0;z-index:10000',
      'background:rgba(3,3,8,0.97)',
      'backdrop-filter:blur(40px);-webkit-backdrop-filter:blur(40px)',
      'display:flex;flex-direction:column;align-items:center;justify-content:flex-start',
      'padding:24px 20px 32px;overflow-y:auto',
      'animation:p11-fade-in 0.4s ease'
    ].join(';');

    var tabs = [
      { id:'breathing', label:'🫁 Breathe' },
      { id:'grounding',  label:'🌱 Ground' },
      { id:'mindfulness', label:'🔮 Focus' },
      { id:'reset',      label:'⚡ Reset' },
      { id:'sleep',      label:'🌙 Sleep' }
    ];

    hub.innerHTML = ''
      + '<div style="width:100%;max-width:520px">'
      + '<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:24px">'
      + '  <div>'
      + '    <div style="font-size:1.2rem;font-weight:800;color:var(--text)">Wellness Hub</div>'
      + '    <div style="font-size:0.75rem;color:var(--muted);margin-top:2px">Interactive recovery tools</div>'
      + '  </div>'
      + '  <button onclick="document.getElementById(\'p11-wellness-hub\').remove();p11StopBreathing()" style="background:rgba(255,255,255,0.06);border:1px solid rgba(255,255,255,0.1);border-radius:10px;color:var(--muted);padding:8px 14px;cursor:pointer;font-family:inherit;font-size:0.8rem">✕ Close</button>'
      + '</div>'
      // Tab bar
      + '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:24px">'
      + tabs.map(function (t) {
          var active = t.id === mode;
          return '<button onclick="p11WellnessTab(\'' + t.id + '\')" id="p11wtab-' + t.id + '" style="'
            + 'padding:8px 14px;border-radius:10px;font-size:0.78rem;font-weight:700;cursor:pointer;font-family:inherit;transition:all 0.2s;'
            + (active
              ? 'background:rgba(212,175,55,0.15);border:1px solid rgba(212,175,55,0.35);color:#D4AF37'
              : 'background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.08);color:var(--muted)')
            + '">' + t.label + '</button>';
        }).join('')
      + '</div>'
      + '<div id="p11-wellness-content"></div>'
      + '</div>';

    document.body.appendChild(hub);
    global.p11WellnessTab(mode);
  }

  global.p11WellnessTab = function (mode) {
    document.querySelectorAll('[id^="p11wtab-"]').forEach(function (b) {
      var isActive = b.id === 'p11wtab-' + mode;
      b.style.background    = isActive ? 'rgba(212,175,55,0.15)' : 'rgba(255,255,255,0.04)';
      b.style.borderColor   = isActive ? 'rgba(212,175,55,0.35)' : 'rgba(255,255,255,0.08)';
      b.style.color         = isActive ? '#D4AF37' : 'var(--muted,#888)';
    });
    var content = document.getElementById('p11-wellness-content');
    if (!content) return;

    var renderers = {
      breathing:   _renderBreathingModule,
      grounding:   _renderGroundingModule,
      mindfulness: _renderMindfulnessModule,
      reset:       _renderResetModule,
      sleep:       _renderSleepModule
    };
    var fn = renderers[mode] || renderers.breathing;
    content.innerHTML = '';
    fn(content);
  };

  // ── Breathing module ──────────────────────────────────────
  function _renderBreathingModule(el) {
    el.innerHTML = ''
      + '<div style="text-align:center">'
      + '<div style="margin-bottom:20px">'
      + Object.keys(_BREATH_PATTERNS).map(function (k) {
          var bp = _BREATH_PATTERNS[k];
          var act = k === _breathingSession.pattern;
          return '<button onclick="p11SetBreathPattern(\'' + k + '\')" style="margin:3px;padding:6px 14px;border-radius:20px;font-size:0.75rem;font-weight:700;cursor:pointer;font-family:inherit;transition:all 0.2s;'
            + (act ? 'background:rgba(34,211,160,0.15);border:1px solid rgba(34,211,160,0.35);color:#22d3a0'
                   : 'background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.1);color:var(--muted)')
            + '">' + bp.name + '</button>';
        }).join('')
      + '</div>'
      + '<div style="position:relative;width:220px;height:220px;margin:0 auto 24px">'
      + '  <canvas id="p11-breath-canvas" width="220" height="220" style="position:absolute;inset:0"></canvas>'
      + '  <div id="p11-breath-orb" style="position:absolute;inset:20px;border-radius:50%;background:radial-gradient(ellipse at 40% 40%,rgba(34,211,160,0.7),rgba(14,165,233,0.3));box-shadow:0 0 60px rgba(34,211,160,0.3);transition:transform 0.5s ease,box-shadow 0.5s ease"></div>'
      + '  <div id="p11-breath-label" style="position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center">'
      + '    <div id="p11-breath-phase" style="font-size:1rem;font-weight:800;color:#fff">Tap to start</div>'
      + '    <div id="p11-breath-count" style="font-size:2rem;font-weight:900;color:#22d3a0;margin-top:4px"></div>'
      + '    <div id="p11-breath-cycles" style="font-size:0.7rem;color:rgba(255,255,255,0.4);margin-top:4px"></div>'
      + '  </div>'
      + '</div>'
      + '<button id="p11-breath-btn" onclick="p11ToggleBreathing()" style="padding:14px 32px;border-radius:14px;font-size:0.95rem;font-weight:700;cursor:pointer;font-family:inherit;background:linear-gradient(135deg,#22d3a0,#0d9488);color:#fff;border:none;box-shadow:0 4px 20px rgba(34,211,160,0.3);transition:all 0.3s">Start Breathing Exercise</button>'
      + '<div style="margin-top:16px;font-size:0.75rem;color:var(--muted)">Complete 4 cycles · ~2 minutes</div>'
      + '</div>';

    _drawBreathCircle(0);
  }

  function _drawBreathCircle(progress) {
    var canvas = document.getElementById('p11-breath-canvas');
    if (!canvas) return;
    var ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, 220, 220);
    var cx = 110, cy = 110, r = 90;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255,255,255,0.04)';
    ctx.lineWidth = 6;
    ctx.stroke();
    if (progress > 0) {
      ctx.beginPath();
      ctx.arc(cx, cy, r, -Math.PI/2, -Math.PI/2 + (progress * Math.PI * 2), false);
      var grad = ctx.createLinearGradient(cx-r, cy, cx+r, cy);
      grad.addColorStop(0, '#22d3a0');
      grad.addColorStop(1, '#D4AF37');
      ctx.strokeStyle = grad;
      ctx.lineWidth = 6;
      ctx.lineCap = 'round';
      ctx.stroke();
    }
  }

  global.p11SetBreathPattern = function (pattern) {
    _breathingSession.pattern = pattern;
    p11StopBreathing();
    var content = document.getElementById('p11-wellness-content');
    if (content) _renderBreathingModule(content);
  };

  global.p11ToggleBreathing = function () {
    if (_breathingSession.active) {
      p11StopBreathing();
    } else {
      _startBreathing();
    }
  };

  function _startBreathing() {
    _breathingSession.active = true;
    _breathingSession.cycles = 0;
    var btn = document.getElementById('p11-breath-btn');
    if (btn) { btn.textContent = 'Stop'; btn.style.background = 'rgba(255,107,107,0.2)'; btn.style.color = '#ff6b6b'; btn.style.boxShadow = 'none'; }
    setEmotionalState('calm', 3);
    _runBreathPhase('inhale');
  }

  global.p11StopBreathing = function () {
    _breathingSession.active = false;
    if (_breathingSession.timer) { clearTimeout(_breathingSession.timer); _breathingSession.timer = null; }
    var btn = document.getElementById('p11-breath-btn');
    if (btn) { btn.textContent = 'Start Breathing Exercise'; btn.style.background = 'linear-gradient(135deg,#22d3a0,#0d9488)'; btn.style.color = '#fff'; btn.style.boxShadow = '0 4px 20px rgba(34,211,160,0.3)'; }
    var phaseEl = document.getElementById('p11-breath-phase');
    var countEl = document.getElementById('p11-breath-count');
    if (phaseEl) phaseEl.textContent = 'Tap to start';
    if (countEl) countEl.textContent = '';
    var orb = document.getElementById('p11-breath-orb');
    if (orb) { orb.style.transform = 'scale(1)'; orb.style.boxShadow = '0 0 60px rgba(34,211,160,0.3)'; }
    _drawBreathCircle(0);
  };

  function _runBreathPhase(phase) {
    if (!_breathingSession.active) return;
    var pattern = _BREATH_PATTERNS[_breathingSession.pattern];
    var durations = { inhale: pattern.inhale, hold: pattern.hold || 0, exhale: pattern.exhale, rest: pattern.rest || 0 };
    var duration = durations[phase] || 0;
    if (!duration) {
      // Skip to next phase
      var next = { inhale:'hold', hold:'exhale', exhale:'rest', rest:'inhale' };
      return _runBreathPhase(next[phase] || 'inhale');
    }

    var phaseEl  = document.getElementById('p11-breath-phase');
    var countEl  = document.getElementById('p11-breath-count');
    var cycleEl  = document.getElementById('p11-breath-cycles');
    var orb      = document.getElementById('p11-breath-orb');
    var phaseLabels = { inhale:'Breathe In', hold:'Hold', exhale:'Breathe Out', rest:'Rest' };
    var orbScales   = { inhale:'scale(1.25)', hold:'scale(1.25)', exhale:'scale(0.85)', rest:'scale(1)' };
    var orbGlow     = { inhale:'0 0 80px rgba(34,211,160,0.5)', hold:'0 0 100px rgba(34,211,160,0.6)', exhale:'0 0 30px rgba(34,211,160,0.2)', rest:'0 0 40px rgba(34,211,160,0.25)' };

    if (phaseEl) phaseEl.textContent = phaseLabels[phase];
    if (orb) { orb.style.transform = orbScales[phase]; orb.style.boxShadow = orbGlow[phase]; }

    var elapsed = 0;
    var startT  = Date.now();
    var _tick = function () {
      if (!_breathingSession.active) return;
      elapsed = (Date.now() - startT) / 1000;
      var remaining = Math.max(0, duration - elapsed);
      if (countEl) countEl.textContent = Math.ceil(remaining);
      _drawBreathCircle(elapsed / duration);

      if (elapsed >= duration) {
        clearInterval(_breathingSession.timer);
        var phases = ['inhale','hold','exhale','rest'];
        var idx    = phases.indexOf(phase);
        var next   = phases[(idx + 1) % phases.length];
        if (next === 'inhale') {
          _breathingSession.cycles++;
          if (cycleEl) cycleEl.textContent = 'Cycle ' + _breathingSession.cycles + ' of ' + _breathingSession.totalCycles;
          if (_breathingSession.cycles >= _breathingSession.totalCycles) {
            _breathingSession.active = false;
            if (phaseEl) phaseEl.textContent = '✓ Complete';
            if (countEl) countEl.textContent = '';
            _drawBreathCircle(1);
            if (typeof global.showToast === 'function') global.showToast('Breathing complete 🌿 Nervous system reset.', 'success');
            var btn = document.getElementById('p11-breath-btn');
            if (btn) { btn.textContent = 'Start Again'; btn.style.background = 'linear-gradient(135deg,#22d3a0,#0d9488)'; btn.style.color = '#fff'; btn.style.boxShadow = '0 4px 20px rgba(34,211,160,0.3)'; }
            return;
          }
        }
        return _runBreathPhase(next);
      }
      _breathingSession.timer = setTimeout(_tick, 80);
    };
    _breathingSession.timer = setTimeout(_tick, 80);
  }

  // ── Grounding module (5-4-3-2-1) ─────────────────────────
  function _renderGroundingModule(el) {
    var steps = [
      { sense:'👀', count:5, title:'5 Things You Can SEE',    tip:'Look around. Name them quietly.' },
      { sense:'🤏', count:4, title:'4 Things You Can TOUCH',  tip:'Feel the texture. Notice temperature.' },
      { sense:'👂', count:3, title:'3 Things You Can HEAR',   tip:'Background, nearby, distant.' },
      { sense:'👃', count:2, title:'2 Things You Can SMELL',  tip:'Even faint — air, skin, nearby.' },
      { sense:'👅', count:1, title:'1 Thing You Can TASTE',   tip:'The inside of your mouth right now.' }
    ];

    el.innerHTML = '<div id="p11-ground-wrap">'
      + '<div style="text-align:center;margin-bottom:20px">'
      + '<div style="font-size:2.5rem;margin-bottom:8px">🌱</div>'
      + '<div style="font-size:1rem;font-weight:700;color:var(--text)">5-4-3-2-1 Grounding</div>'
      + '<div style="font-size:0.78rem;color:var(--muted);margin-top:4px">Pulls you from your head into your body</div>'
      + '</div>'
      + steps.map(function (s, i) {
          return '<div id="p11-ground-step-' + i + '" style="padding:14px 18px;border-radius:14px;margin-bottom:10px;border:1px solid rgba(255,255,255,0.06);background:rgba(255,255,255,0.03);opacity:' + (i === 0 ? '1' : '0.35') + ';transition:all 0.5s;cursor:pointer" onclick="p11GroundAdvance(' + i + ')">'
            + '<div style="display:flex;align-items:center;gap:12px">'
            + '  <div style="font-size:1.5rem">' + s.sense + '</div>'
            + '  <div>'
            + '    <div style="font-size:0.88rem;font-weight:700;color:var(--text)">' + s.title + '</div>'
            + '    <div style="font-size:0.73rem;color:var(--muted);margin-top:2px">' + s.tip + '</div>'
            + '  </div>'
            + '  <div style="margin-left:auto;width:28px;height:28px;border-radius:50%;background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.1);display:flex;align-items:center;justify-content:center;font-size:0.7rem;color:var(--muted)" id="p11-gcheck-' + i + '">○</div>'
            + '</div>'
            + '</div>';
        }).join('')
      + '<div id="p11-ground-complete" style="display:none;text-align:center;padding:24px;border-radius:16px;background:rgba(34,211,160,0.05);border:1px solid rgba(34,211,160,0.15);margin-top:16px;animation:p11-bounce-in 0.5s ease">'
      + '  <div style="font-size:2rem;margin-bottom:8px">✅</div>'
      + '  <div style="font-size:1rem;font-weight:800;color:#22d3a0">Grounding Complete</div>'
      + '  <div style="font-size:0.8rem;color:var(--muted);margin-top:6px">Your nervous system is recalibrating. Notice the shift.</div>'
      + '</div>'
      + '</div>';
  }

  global.p11GroundAdvance = function (idx) {
    var step = document.getElementById('p11-ground-step-' + idx);
    var check = document.getElementById('p11-gcheck-' + idx);
    if (step) { step.style.opacity = '1'; step.style.background = 'rgba(34,211,160,0.06)'; step.style.borderColor = 'rgba(34,211,160,0.2)'; }
    if (check) { check.textContent = '✓'; check.style.color = '#22d3a0'; check.style.borderColor = 'rgba(34,211,160,0.3)'; check.style.background = 'rgba(34,211,160,0.1)'; }
    var next = document.getElementById('p11-ground-step-' + (idx + 1));
    if (next) next.style.opacity = '1';
    else {
      var done = document.getElementById('p11-ground-complete');
      if (done) done.style.display = 'block';
      setEmotionalState('calm', 2);
    }
  };

  // ── Mindfulness module ────────────────────────────────────
  function _renderMindfulnessModule(el) {
    var sessions = [
      { duration:3, title:'Quick Presence Check', desc:'3-minute awareness reset', icon:'🔮' },
      { duration:5, title:'Body Scan',             desc:'5-minute somatic awareness', icon:'🌊' },
      { duration:10, title:'Mindful Observation',  desc:'10-minute focused calm', icon:'🌿' }
    ];

    el.innerHTML = '<div style="text-align:center;margin-bottom:20px">'
      + '<div style="font-size:0.88rem;color:var(--muted)">Choose your session length</div>'
      + '</div>'
      + sessions.map(function (s) {
          return '<div onclick="p11StartMindfulness(' + s.duration + ')" style="padding:18px 20px;border-radius:16px;margin-bottom:10px;border:1px solid rgba(255,255,255,0.07);background:rgba(255,255,255,0.03);cursor:pointer;transition:all 0.25s;display:flex;align-items:center;gap:14px" onmouseover="this.style.background=\'rgba(212,175,55,0.06)\';this.style.borderColor=\'rgba(212,175,55,0.2)\'" onmouseout="this.style.background=\'rgba(255,255,255,0.03)\';this.style.borderColor=\'rgba(255,255,255,0.07)\'">'
            + '<div style="font-size:1.8rem">' + s.icon + '</div>'
            + '<div style="flex:1">'
            + '  <div style="font-weight:700;font-size:0.9rem;color:var(--text)">' + s.title + '</div>'
            + '  <div style="font-size:0.73rem;color:var(--muted);margin-top:3px">' + s.desc + '</div>'
            + '</div>'
            + '<div style="font-size:0.8rem;color:var(--muted);background:rgba(255,255,255,0.04);padding:4px 10px;border-radius:20px">' + s.duration + ' min</div>'
            + '</div>';
        }).join('')
      + '<div id="p11-mindfulness-active" style="display:none;text-align:center;padding:32px 20px;border-radius:20px;border:1px solid rgba(212,175,55,0.15);background:rgba(212,175,55,0.04);margin-top:16px">'
      + '  <div id="p11-mind-timer" style="font-size:3.5rem;font-weight:900;color:#D4AF37;font-variant-numeric:tabular-nums"></div>'
      + '  <div id="p11-mind-prompt" style="font-size:0.88rem;color:var(--muted);max-width:280px;margin:12px auto 0;line-height:1.7"></div>'
      + '  <button onclick="p11StopMindfulness()" style="margin-top:20px;padding:8px 20px;border-radius:10px;background:rgba(255,255,255,0.06);border:1px solid rgba(255,255,255,0.1);color:var(--muted);cursor:pointer;font-family:inherit;font-size:0.8rem">End Session</button>'
      + '</div>';
  }

  var _mindTimer = null;
  var _MINDFULNESS_PROMPTS = [
    'Notice the weight of your body where it meets the surface beneath you.',
    'Observe your breath without changing it.',
    'Name 3 sensations you feel right now without judging them.',
    'Let thoughts pass like clouds — you don\'t have to follow them.',
    'Feel the space between your thoughts.',
    'You are the observer, not the thought.',
    'Let your jaw soften. Let your shoulders drop.',
    'Notice where you\'re holding tension. Breathe into it.',
    'You are safe. Right now, nothing needs to change.',
    'Just this breath. Just this moment.'
  ];

  global.p11StartMindfulness = function (minutes) {
    document.getElementById('p11-mindfulness-active').style.display = 'block';
    var total   = minutes * 60;
    var elapsed = 0;
    var promptIdx = 0;
    var promptEl = document.getElementById('p11-mind-prompt');
    var timerEl  = document.getElementById('p11-mind-timer');
    if (promptEl) promptEl.textContent = _MINDFULNESS_PROMPTS[0];

    _mindTimer = setInterval(function () {
      elapsed++;
      var remaining = total - elapsed;
      var m = Math.floor(remaining / 60);
      var s = remaining % 60;
      if (timerEl) timerEl.textContent = m + ':' + (s < 10 ? '0' : '') + s;

      // Rotate prompts every 30s
      if (elapsed % 30 === 0) {
        promptIdx = (promptIdx + 1) % _MINDFULNESS_PROMPTS.length;
        if (promptEl) {
          promptEl.style.opacity = '0';
          setTimeout(function () {
            if (promptEl) { promptEl.textContent = _MINDFULNESS_PROMPTS[promptIdx]; promptEl.style.opacity = '1'; }
          }, 400);
        }
      }

      if (elapsed >= total) {
        clearInterval(_mindTimer);
        if (timerEl) timerEl.textContent = '✓';
        if (promptEl) promptEl.textContent = 'Session complete. Take a moment before returning.';
        setEmotionalState('calm', 2);
        if (typeof global.showToast === 'function') global.showToast('Mindfulness session complete 🌿', 'success');
      }
    }, 1000);
  };

  global.p11StopMindfulness = function () {
    if (_mindTimer) clearInterval(_mindTimer);
    document.getElementById('p11-mindfulness-active').style.display = 'none';
  };

  // ── Reset module ──────────────────────────────────────────
  function _renderResetModule(el) {
    el.innerHTML = '<div style="text-align:center;padding:10px 0">'
      + '<div style="font-size:2.5rem;margin-bottom:12px">⚡</div>'
      + '<div style="font-size:1.05rem;font-weight:800;color:var(--text);margin-bottom:8px">Emergency Emotional Reset</div>'
      + '<div style="font-size:0.82rem;color:var(--muted);margin-bottom:24px;max-width:300px;margin-left:auto;margin-right:auto">A rapid 60-second protocol to interrupt the stress cycle.</div>'
      + '<div style="display:grid;gap:10px">'
      + _resetStep('1', 'Cold Stimulation', 'Splash cold water on your wrists and face for 15 seconds. Activates the dive reflex — drops heart rate.', '💧')
      + _resetStep('2', 'Power Stance', 'Stand up. Feet shoulder-width. Hands on hips. Hold for 10 seconds. Changes cortisol chemistry.', '🧍')
      + _resetStep('3', 'Sigh Breath', 'Double inhale through the nose (sniff-sniff), then long slow exhale through the mouth. Repeat 3×.', '💨')
      + _resetStep('4', 'Name It', 'Say out loud: "I am anxious. This is a feeling. It will pass." Naming reduces amygdala activation.', '🗣️')
      + '</div>'
      + '</div>';
  }

  function _resetStep(num, title, desc, icon) {
    return '<div style="padding:14px 16px;border-radius:14px;border:1px solid rgba(255,255,255,0.07);background:rgba(255,255,255,0.03);display:flex;gap:12px;text-align:left">'
      + '<div style="width:32px;height:32px;border-radius:50%;background:rgba(212,175,55,0.12);border:1px solid rgba(212,175,55,0.25);display:flex;align-items:center;justify-content:center;font-size:0.75rem;font-weight:800;color:#D4AF37;flex-shrink:0">' + num + '</div>'
      + '<div><div style="font-weight:700;font-size:0.85rem;color:var(--text);margin-bottom:3px">' + icon + ' ' + title + '</div>'
      + '<div style="font-size:0.75rem;color:var(--muted);line-height:1.6">' + desc + '</div></div>'
      + '</div>';
  }

  // ── Sleep wind-down module ────────────────────────────────
  function _renderSleepModule(el) {
    el.innerHTML = '<div style="text-align:center">'
      + '<div style="font-size:2.5rem;margin-bottom:12px">🌙</div>'
      + '<div style="font-size:1.05rem;font-weight:800;color:var(--text);margin-bottom:8px">Nighttime Wind-Down</div>'
      + '<div style="font-size:0.8rem;color:var(--muted);margin-bottom:20px">Prepare your nervous system for deep, uninterrupted sleep</div>'
      + '<div style="display:grid;gap:8px;margin-bottom:20px">'
      + _sleepCard('🌡️', 'Temperature Drop', 'Lower your room to 17-19°C. Core body temp drop signals sleep initiation.', 'rgba(14,165,233,0.1)', 'rgba(14,165,233,0.2)')
      + _sleepCard('🔆', 'Light Shift', 'All screens warm/dim. No overhead lighting. Use lamp or candle light only.', 'rgba(212,175,55,0.06)', 'rgba(212,175,55,0.15)')
      + _sleepCard('🧠', 'Cognitive Offload', 'Write tomorrow\'s 3 tasks. Brain stops rehearsing when it sees them written.', 'rgba(34,211,160,0.06)', 'rgba(34,211,160,0.15)')
      + '</div>'
      + '<button onclick="p11OpenBreathing()" style="padding:12px 28px;border-radius:12px;background:rgba(124,58,237,0.15);border:1px solid rgba(124,58,237,0.3);color:#c084fc;font-size:0.88rem;font-weight:700;cursor:pointer;font-family:inherit;transition:all 0.2s">🫁 Sleep Breathing (4-7-8)</button>'
      + '</div>';
  }

  global.p11OpenBreathing = function () { global.p11WellnessTab('breathing'); };

  function _sleepCard(icon, title, desc, bg, border) {
    return '<div style="padding:14px 16px;border-radius:14px;border:1px solid ' + border + ';background:' + bg + ';display:flex;gap:12px;text-align:left">'
      + '<div style="font-size:1.3rem;flex-shrink:0">' + icon + '</div>'
      + '<div><div style="font-weight:700;font-size:0.83rem;color:var(--text)">' + title + '</div>'
      + '<div style="font-size:0.73rem;color:var(--muted);margin-top:3px;line-height:1.5">' + desc + '</div></div>'
      + '</div>';
  }

  // ============================================================
  // ═══ MODULE 5: AUDIO IMMERSION ═══════════════════════════════
  // ============================================================

  var _audio = {
    context:  null,
    nodes:    {},
    current:  null,
    volume:   0.35,
    playing:  false
  };

  var _SOUND_CONFIGS = [
    { id:'rain',    label:'🌧️ Rain',     freq:100, type:'brown',  filter:800  },
    { id:'forest',  label:'🌿 Forest',   freq:200, type:'pink',   filter:1200 },
    { id:'ocean',   label:'🌊 Ocean',    freq:80,  type:'brown',  filter:600  },
    { id:'focus',   label:'⚡ Focus',    freq:40,  type:'white',  filter:2000 },
    { id:'night',   label:'🌙 Night',    freq:60,  type:'pink',   filter:400  }
  ];

  function _getAudioCtx() {
    if (!_audio.context) {
      try { _audio.context = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) {}
    }
    return _audio.context;
  }

  function _generateAmbientNoise(type, freq, filterFreq) {
    var ctx = _getAudioCtx();
    if (!ctx) return null;

    // Create noise buffer (2s looped)
    var bufSize = ctx.sampleRate * 2;
    var buf     = ctx.createBuffer(2, bufSize, ctx.sampleRate);
    for (var c = 0; c < 2; c++) {
      var data = buf.getChannelData(c);
      var lastOut = 0;
      for (var i = 0; i < bufSize; i++) {
        var white = Math.random() * 2 - 1;
        if (type === 'brown') {
          data[i] = (lastOut + (0.02 * white)) / 1.02;
          lastOut = data[i];
          data[i] *= 3.5;
        } else if (type === 'pink') {
          data[i] = white * 0.5;
        } else {
          data[i] = white;
        }
      }
    }

    var source  = ctx.createBufferSource();
    source.buffer = buf;
    source.loop = true;

    var gainNode  = ctx.createGain();
    gainNode.gain.value = 0;

    var filterNode = ctx.createBiquadFilter();
    filterNode.type = 'lowpass';
    filterNode.frequency.value = filterFreq;

    source.connect(filterNode);
    filterNode.connect(gainNode);
    gainNode.connect(ctx.destination);
    source.start();

    return { source, gainNode, filterNode };
  }

  function _playAmbient(id) {
    _stopAllAudio();
    var cfg = _SOUND_CONFIGS.find(function (s) { return s.id === id; });
    if (!cfg) return;

    var nodes = _generateAmbientNoise(cfg.type, cfg.freq, cfg.filter);
    if (!nodes) return;
    _audio.nodes[id] = nodes;
    _audio.current   = id;
    _audio.playing   = true;

    // Fade in
    var gain = nodes.gainNode;
    gain.gain.setValueAtTime(0, _audio.context.currentTime);
    gain.gain.linearRampToValueAtTime(_audio.volume, _audio.context.currentTime + 2);

    _updateAudioBarUI();
    _saveAudioPref(id);
  }

  function _stopAllAudio() {
    Object.keys(_audio.nodes).forEach(function (id) {
      try {
        var n = _audio.nodes[id];
        n.gainNode.gain.linearRampToValueAtTime(0, _audio.context.currentTime + 1.5);
        setTimeout(function () { try { n.source.stop(); } catch (e) {} }, 1600);
      } catch (e) {}
    });
    _audio.nodes   = {};
    _audio.current = null;
    _audio.playing = false;
    _updateAudioBarUI();
  }

  function _setVolume(v) {
    _audio.volume = Math.max(0, Math.min(1, v));
    if (_audio.current && _audio.nodes[_audio.current]) {
      _audio.nodes[_audio.current].gainNode.gain.value = _audio.volume;
    }
    _saveAudioPref(null, _audio.volume);
  }

  function _saveAudioPref(soundId, volume) {
    try {
      var prefs = { soundId: soundId || _audio.current, volume: volume || _audio.volume };
      localStorage.setItem('p11_audio_prefs', JSON.stringify(prefs));
    } catch (e) {}
  }

  function _loadAudioPref() {
    try { return JSON.parse(localStorage.getItem('p11_audio_prefs') || '{}'); } catch (e) { return {}; }
  }

  function _injectAudioBar() {
    if (document.getElementById('p11-audio-bar')) return;
    var bar = document.createElement('div');
    bar.id = 'p11-audio-bar';
    bar.innerHTML = ''
      + '<div class="p11-glass" style="padding:14px 16px;min-width:240px">'
      + '  <div style="font-size:0.7rem;font-weight:700;letter-spacing:1.5px;text-transform:uppercase;color:var(--muted);margin-bottom:10px">🎵 Ambient Sound</div>'
      + '  <div style="display:flex;flex-wrap:wrap;gap:5px;margin-bottom:10px">'
      + _SOUND_CONFIGS.map(function (s) {
          return '<button id="p11-asnd-' + s.id + '" onclick="p11PlaySound(\'' + s.id + '\')" style="padding:5px 10px;border-radius:8px;background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.08);color:var(--muted);font-size:0.72rem;cursor:pointer;font-family:inherit;transition:all 0.2s">' + s.label + '</button>';
        }).join('')
      + '  </div>'
      + '  <div style="display:flex;align-items:center;gap:8px">'
      + '    <span style="font-size:0.75rem">🔈</span>'
      + '    <input id="p11-vol-slider" type="range" min="0" max="100" value="35" oninput="p11SetVolume(this.value/100)" style="flex:1;accent-color:#D4AF37">'
      + '    <span style="font-size:0.75rem">🔊</span>'
      + '  </div>'
      + '  <div style="display:flex;justify-content:space-between;align-items:center;margin-top:8px">'
      + '    <span id="p11-audio-status" style="font-size:0.72rem;color:var(--muted)">No sound playing</span>'
      + '    <button onclick="p11StopSound()" style="font-size:0.7rem;padding:3px 8px;border-radius:6px;background:rgba(255,107,107,0.08);border:1px solid rgba(255,107,107,0.2);color:#ff6b6b;cursor:pointer;font-family:inherit">Stop</button>'
      + '  </div>'
      + '</div>';
    document.body.appendChild(bar);
  }

  function _updateAudioBarUI() {
    _SOUND_CONFIGS.forEach(function (s) {
      var btn = document.getElementById('p11-asnd-' + s.id);
      if (!btn) return;
      var active = _audio.current === s.id && _audio.playing;
      btn.style.background   = active ? 'rgba(212,175,55,0.15)' : 'rgba(255,255,255,0.04)';
      btn.style.borderColor  = active ? 'rgba(212,175,55,0.35)' : 'rgba(255,255,255,0.08)';
      btn.style.color        = active ? '#D4AF37' : 'var(--muted,#888)';
    });
    var status = document.getElementById('p11-audio-status');
    if (status) {
      var cfg = _SOUND_CONFIGS.find(function (s) { return s.id === _audio.current; });
      status.textContent = _audio.playing && cfg ? (cfg.label + ' playing') : 'No sound playing';
    }
  }

  global.p11PlaySound  = function (id) { _playAmbient(id); };
  global.p11StopSound  = function ()   { _stopAllAudio(); };
  global.p11SetVolume  = function (v)  { _setVolume(v); };
  global.p11ToggleAudio = function () {
    var bar = document.getElementById('p11-audio-bar');
    if (bar) bar.classList.toggle('visible');
  };

  // ============================================================
  // ═══ MODULE 6: SMART DASHBOARD ═══════════════════════════════
  // ============================================================

  async function _injectSmartDashboard() {
    var dashWrap = document.querySelector('#dashboard .dash-wrap');
    if (!dashWrap || document.getElementById('p11-smart-dash')) return;

    var user = global.currentSupabaseUser || {};
    var userId = user.id || (global.AppStorage && global.AppStorage.getState().userId);
    if (!userId) return;

    var panel = document.createElement('div');
    panel.id  = 'p11-smart-dash';
    panel.style.cssText = 'margin-top:24px;animation:p11-fade-up 0.5s ease 0.2s both';

    // Section title
    panel.innerHTML = ''
      + '<div style="font-size:0.7rem;font-weight:700;letter-spacing:2px;text-transform:uppercase;color:var(--muted);margin-bottom:14px">Wellness Intelligence</div>'
      + '<div id="p11-wi-grid" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:12px">'
      + _wiSkeletonCard() + _wiSkeletonCard() + _wiSkeletonCard() + _wiSkeletonCard()
      + '</div>'
      + '<div id="p11-trend-graph" style="margin-top:16px"></div>'
      + '<div id="p11-heatmap-wrap" style="margin-top:16px"></div>'
      + '<div id="p11-daily-insight" style="margin-top:16px"></div>';

    dashWrap.appendChild(panel);

    // Load data
    _loadWellnessIntelligence(userId);
  }

  function _wiSkeletonCard() {
    return '<div class="p11-skeleton" style="height:90px;border-radius:16px"></div>';
  }

  async function _loadWellnessIntelligence(userId) {
    try {
      var checkIns = [];
      if (typeof AnxietyCoreData !== 'undefined' && typeof AnxietyCoreData.getCheckIns === 'function') {
        var result = await AnxietyCoreData.getCheckIns(userId);
        checkIns = result || [];
      }

      var stats = {};
      if (typeof AnxietyCoreData !== 'undefined' && typeof AnxietyCoreData.getUserStats === 'function') {
        stats = (await AnxietyCoreData.getUserStats(userId)) || {};
      }

      _renderWellnessCards(checkIns, stats);
      _renderTrendGraph(checkIns);
      _renderHeatmap(checkIns);
      _renderDailyInsight(checkIns, stats);
    } catch (e) {
      console.warn('[p11] dashboard load error:', e);
      var grid = document.getElementById('p11-wi-grid');
      if (grid) grid.innerHTML = '';
    }
  }

  function _renderWellnessCards(checkIns, stats) {
    var grid = document.getElementById('p11-wi-grid');
    if (!grid) return;

    var recent    = checkIns.slice(-7);
    var avgScore  = recent.length
      ? Math.round(recent.reduce(function (a, c) { return a + (c.anxiety_score || 5); }, 0) / recent.length * 10) / 10
      : null;
    var trend     = recent.length >= 2 ? (recent[recent.length - 1].anxiety_score - recent[0].anxiety_score) : 0;
    var calmScore = avgScore ? Math.round(Math.max(0, (10 - avgScore) * 10)) : null;
    var burnoutRisk = avgScore ? (avgScore >= 8 ? 'High' : avgScore >= 6 ? 'Medium' : 'Low') : 'Unknown';
    var burnoutColor = { High:'#ff6b6b', Medium:'#D4AF37', Low:'#22d3a0', Unknown:'#888' };
    var streak    = stats.current_streak || 0;
    var trendIcon = trend > 0 ? '↑' : trend < 0 ? '↓' : '→';
    var trendColor = trend > 0 ? '#ff6b6b' : trend < 0 ? '#22d3a0' : '#888';

    grid.innerHTML = ''
      + _wiCard('Calmness', calmScore !== null ? calmScore + '%' : '—', 'vs. last week', '#22d3a0', '🌿', calmScore ? calmScore / 100 : 0)
      + _wiCard('Anxiety Trend', avgScore !== null ? avgScore + '/10' : '—', trendIcon + ' ' + (trend > 0 ? 'Rising' : trend < 0 ? 'Improving' : 'Stable'), trendColor, '📊', avgScore ? avgScore / 10 : 0.5)
      + _wiCard('Burnout Risk', burnoutRisk, 'Based on 7 days', burnoutColor[burnoutRisk], '⚡', burnoutRisk === 'High' ? 0.85 : burnoutRisk === 'Medium' ? 0.55 : 0.2)
      + _wiCard('Streak', streak + (streak === 1 ? ' day' : ' days'), streak >= 3 ? '🔥 Building momentum' : 'Keep going', '#D4AF37', '🔥', Math.min(streak / 30, 1));
  }

  function _wiCard(label, value, sub, color, icon, fillPct) {
    return '<div class="p11-glass" style="padding:16px;border-radius:16px;position:relative;overflow:hidden;animation:p11-fade-up 0.4s ease both">'
      + '<div style="display:flex;align-items:flex-start;justify-content:space-between;margin-bottom:10px">'
      + '  <div style="font-size:0.7rem;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:var(--muted)">' + label + '</div>'
      + '  <div style="font-size:1rem">' + icon + '</div>'
      + '</div>'
      + '<div style="font-size:1.7rem;font-weight:900;color:' + color + ';line-height:1">' + value + '</div>'
      + '<div style="font-size:0.72rem;color:var(--muted);margin-top:4px">' + sub + '</div>'
      + '<div class="p11-bar-track" style="margin-top:10px"><div class="p11-bar-fill" style="width:' + Math.round(fillPct * 100) + '%;background:' + color + '"></div></div>'
      + '</div>';
  }

  function _renderTrendGraph(checkIns) {
    var wrap = document.getElementById('p11-trend-graph');
    if (!wrap || !checkIns.length) return;

    var data    = checkIns.slice(-14);
    var maxH    = 80;
    var barW    = Math.floor(Math.min(100 / data.length, 7));
    var bars    = data.map(function (ci, i) {
      var score = ci.anxiety_score || 5;
      var h     = Math.round((score / 10) * maxH);
      var color = score >= 8 ? '#ff6b6b' : score >= 6 ? '#D4AF37' : '#22d3a0';
      var date  = ci.check_in_date ? new Date(ci.check_in_date).toLocaleDateString('en-GB', { weekday:'short' }) : '';
      return '<div title="' + date + ': ' + score + '/10" style="display:inline-flex;flex-direction:column;align-items:center;gap:3px;cursor:default">'
        + '<div style="width:' + barW + 'px;height:' + h + 'px;background:' + color + ';border-radius:3px 3px 0 0;opacity:0.8;transition:height 0.8s ease;flex-shrink:0"></div>'
        + '<div style="font-size:0.55rem;color:var(--muted);writing-mode:vertical-rl;transform:rotate(180deg);white-space:nowrap">' + date.charAt(0) + '</div>'
        + '</div>';
    }).join('');

    wrap.innerHTML = '<div class="p11-glass" style="padding:18px 20px;border-radius:16px">'
      + '<div style="font-size:0.7rem;font-weight:700;letter-spacing:1.5px;text-transform:uppercase;color:var(--muted);margin-bottom:12px">14-Day Anxiety Trend</div>'
      + '<div style="display:flex;align-items:flex-end;gap:3px;height:' + (maxH + 24) + 'px">'
      + '<div style="display:flex;flex-direction:column;justify-content:space-between;height:' + maxH + 'px;margin-right:6px">'
      + '<span style="font-size:0.6rem;color:var(--muted)">10</span><span style="font-size:0.6rem;color:var(--muted)">5</span><span style="font-size:0.6rem;color:var(--muted)">1</span>'
      + '</div>'
      + '<div style="display:flex;align-items:flex-end;gap:3px;flex:1">' + bars + '</div>'
      + '</div>'
      + '<div style="display:flex;gap:12px;margin-top:8px">'
      + '<span style="font-size:0.65rem;color:#22d3a0">● Low (1-5)</span>'
      + '<span style="font-size:0.65rem;color:#D4AF37">● Medium (6-7)</span>'
      + '<span style="font-size:0.65rem;color:#ff6b6b">● High (8-10)</span>'
      + '</div>'
      + '</div>';
  }

  function _renderHeatmap(checkIns) {
    var wrap = document.getElementById('p11-heatmap-wrap');
    if (!wrap || checkIns.length < 7) return;

    var last30 = checkIns.slice(-30);
    var cells  = last30.map(function (ci) {
      var score = ci.anxiety_score || 5;
      var bg    = score >= 8 ? 'rgba(255,107,107,0.5)' : score >= 6 ? 'rgba(212,175,55,0.45)' : score >= 4 ? 'rgba(34,211,160,0.35)' : 'rgba(34,211,160,0.6)';
      var date  = ci.check_in_date ? new Date(ci.check_in_date).toLocaleDateString('en-GB', { month:'short', day:'numeric' }) : '';
      return '<div class="p11-heat-cell" title="' + date + ': ' + score + '/10" style="background:' + bg + '">' + score + '</div>';
    }).join('');

    wrap.innerHTML = '<div class="p11-glass" style="padding:18px 20px;border-radius:16px">'
      + '<div style="font-size:0.7rem;font-weight:700;letter-spacing:1.5px;text-transform:uppercase;color:var(--muted);margin-bottom:12px">Emotional Heatmap · Last 30 Check-ins</div>'
      + '<div style="display:flex;flex-wrap:wrap;gap:4px">' + cells + '</div>'
      + '</div>';
  }

  function _renderDailyInsight(checkIns, stats) {
    var wrap = document.getElementById('p11-daily-insight');
    if (!wrap) return;

    var insights = [
      { icon:'🧠', title:'Neural Rewiring', text:'Every check-in reinforces a new circuit. Your brain is physically changing — not just "thinking differently". Consistency is the mechanism.' },
      { icon:'🌊', title:'The Anxiety Curve', text:'Anxiety always peaks and then descends. You have never stayed anxious forever. Your brain is protecting you — now you\'re learning to recalibrate the alarm.' },
      { icon:'⚡', title:'Window of Tolerance', text:'The goal isn\'t to eliminate anxiety. It\'s to widen your window — the zone where you feel alive but not overwhelmed. You\'re expanding it right now.' },
      { icon:'🌿', title:'Recovery Is Non-Linear', text:'Progress isn\'t a straight line. A hard day after a good week isn\'t regression — it\'s your nervous system integrating change. Trust the process.' },
      { icon:'🔮', title:'Present-Moment Anchor', text:'The most anxious thoughts live in the future. When you ground yourself in the present — sensations, breath, body — you interrupt the projection loop.' },
      { icon:'💡', title:'The Observer Effect', text:'The moment you notice anxiety without becoming it, you\'ve created space. That space is where healing happens. You\'re not the feeling — you\'re the one watching it.' }
    ];

    var today = new Date().getDay();
    var insight = insights[today % insights.length];

    wrap.innerHTML = '<div class="p11-insight-card">'
      + '<div style="font-size:0.7rem;font-weight:700;letter-spacing:2px;text-transform:uppercase;color:rgba(212,175,55,0.7);margin-bottom:10px">Today\'s Insight</div>'
      + '<div style="display:flex;gap:12px;align-items:flex-start">'
      + '  <div style="font-size:1.8rem;flex-shrink:0">' + insight.icon + '</div>'
      + '  <div>'
      + '    <div style="font-weight:800;font-size:0.95rem;color:var(--text);margin-bottom:6px">' + insight.title + '</div>'
      + '    <div style="font-size:0.83rem;color:var(--muted);line-height:1.7">' + insight.text + '</div>'
      + '  </div>'
      + '</div>'
      + '</div>';
  }

  // ============================================================
  // ═══ MODULE 7: DOPAMINE RETENTION SYSTEM ════════════════════
  // ============================================================

  var _WELLNESS_LEVELS = [
    { level:1, name:'Awakening',   xp:0,   color:'#64748b', icon:'🌱' },
    { level:2, name:'Steadying',   xp:100, color:'#22d3a0', icon:'🌿' },
    { level:3, name:'Grounding',   xp:250, color:'#0d9488', icon:'🌊' },
    { level:4, name:'Regulating',  xp:500, color:'#D4AF37', icon:'⚡' },
    { level:5, name:'Thriving',    xp:800, color:'#f59e0b', icon:'🔆' },
    { level:6, name:'Resilient',   xp:1200,color:'#D4AF37', icon:'💎' },
    { level:7, name:'Transformed', xp:2000,color:'#22d3a0', icon:'✨' }
  ];

  function _calculateWellnessLevel(stats) {
    var xp = ((stats.lessons_completed || 0) * 20)
           + ((stats.current_streak    || 0) * 15)
           + ((stats.check_ins_count   || 0) * 8)
           + ((stats.coach_sessions    || 0) * 10);

    var current = _WELLNESS_LEVELS[0];
    var next    = _WELLNESS_LEVELS[1];
    for (var i = 0; i < _WELLNESS_LEVELS.length; i++) {
      if (xp >= _WELLNESS_LEVELS[i].xp) {
        current = _WELLNESS_LEVELS[i];
        next    = _WELLNESS_LEVELS[i + 1] || _WELLNESS_LEVELS[_WELLNESS_LEVELS.length - 1];
      }
    }

    var progress = next.xp > current.xp
      ? Math.min(1, (xp - current.xp) / (next.xp - current.xp))
      : 1;

    return { current, next, xp, progress };
  }

  function _injectWellnessLevel(stats) {
    var dashTop = document.querySelector('#dashboard .dash-top');
    if (!dashTop || document.getElementById('p11-level-widget')) return;

    var wl   = _calculateWellnessLevel(stats || {});
    var pct  = Math.round(wl.progress * 100);
    var xpToNext = wl.next.xp - wl.xp;

    var widget = document.createElement('div');
    widget.id  = 'p11-level-widget';
    widget.style.cssText = 'margin-top:16px;padding:16px 18px;border-radius:16px;background:rgba(255,255,255,0.03);border:1px solid rgba(255,255,255,0.07);animation:p11-fade-up 0.4s ease';
    widget.innerHTML = ''
      + '<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:10px">'
      + '  <div style="display:flex;align-items:center;gap:8px">'
      + '    <span style="font-size:1.3rem">' + wl.current.icon + '</span>'
      + '    <div>'
      + '      <div style="font-size:0.65rem;font-weight:700;letter-spacing:1.5px;text-transform:uppercase;color:var(--muted)">Wellness Level ' + wl.current.level + '</div>'
      + '      <div style="font-size:0.95rem;font-weight:800;color:' + wl.current.color + '">' + wl.current.name + '</div>'
      + '    </div>'
      + '  </div>'
      + '  <div style="text-align:right">'
      + '    <div style="font-size:0.65rem;color:var(--muted)">' + wl.xp + ' XP total</div>'
      + '    <div style="font-size:0.65rem;color:var(--muted)">' + xpToNext + ' XP to ' + wl.next.name + '</div>'
      + '  </div>'
      + '</div>'
      + '<div class="p11-level-track"><div class="p11-level-fill" style="width:' + pct + '%"></div></div>';

    dashTop.parentNode.insertBefore(widget, dashTop.nextSibling);
  }

  // Milestone notification
  function _checkMilestone(stats) {
    var milestones = [
      { check: stats.current_streak >= 7,  key:'streak_7',  icon:'🔥', title:'7-Day Streak',    body:'Your amygdala is literally getting smaller. This is real neurological change.' },
      { check: stats.lessons_completed >= 5, key:'lessons_5', icon:'📚', title:'5 Lessons Done',  body:'You\'ve built more neural pathways in the last week than most people build in a year.' },
      { check: stats.lessons_completed >= 10, key:'lessons_10',icon:'⚡', title:'Halfway Through', body:'10 lessons. Your stress response is already recalibrating at a biological level.' },
      { check: stats.check_ins_count >= 14,  key:'checkins_14',icon:'✅', title:'14 Check-ins',   body:'Two weeks of self-awareness. You\'re now tracking patterns that most people never see.' }
    ];

    milestones.forEach(function (m) {
      if (!m.check) return;
      var seen = localStorage.getItem('p11_milestone_' + m.key);
      if (seen) return;
      localStorage.setItem('p11_milestone_' + m.key, '1');
      _showMilestoneCelebration(m);
    });
  }

  function _showMilestoneCelebration(m) {
    var overlay = document.createElement('div');
    overlay.style.cssText = [
      'position:fixed;inset:0;z-index:99997',
      'background:rgba(0,0,0,0.7);backdrop-filter:blur(10px)',
      'display:flex;align-items:center;justify-content:center',
      'animation:p11-fade-in 0.3s ease;cursor:pointer'
    ].join(';');
    overlay.onclick = function () { overlay.remove(); };

    overlay.innerHTML = '<div style="text-align:center;padding:40px 32px;max-width:360px;border-radius:28px;background:rgba(8,8,16,0.95);border:1px solid rgba(212,175,55,0.25);box-shadow:0 40px 80px rgba(0,0,0,0.6);animation:p11-bounce-in 0.6s ease">'
      + '<div style="font-size:4rem;margin-bottom:16px;animation:p11-float 2s ease-in-out infinite">' + m.icon + '</div>'
      + '<div style="font-size:0.7rem;font-weight:700;letter-spacing:2px;text-transform:uppercase;color:rgba(212,175,55,0.7);margin-bottom:8px">Milestone Reached</div>'
      + '<div style="font-size:1.4rem;font-weight:900;color:#D4AF37;margin-bottom:12px">' + m.title + '</div>'
      + '<div style="font-size:0.85rem;color:var(--muted);line-height:1.7;margin-bottom:24px">' + m.body + '</div>'
      + '<button style="padding:12px 28px;border-radius:12px;background:linear-gradient(135deg,#D4AF37,#22d3a0);color:#000;font-weight:800;font-size:0.9rem;border:none;cursor:pointer;font-family:inherit" onclick="this.closest(\'div[style]\').parentElement.remove()">Continue Your Journey</button>'
      + '</div>';

    document.body.appendChild(overlay);
  }

  // ============================================================
  // ═══ MODULE 8: DAILY DYNAMIC EXPERIENCE ═════════════════════
  // ============================================================

  var _DAILY_FOCUSES = [
    { icon:'🌿', focus:'Nervous System Reset',     prompt:'Your body is the starting point. Before anything else — slow the breath, soften the jaw, feel your feet.' },
    { icon:'🧠', focus:'Cognitive Reframing',       prompt:'One anxious thought today: identify it, name it, and write the realistic alternative.' },
    { icon:'🌊', focus:'Radical Acceptance',        prompt:'There is one thing you\'re fighting against today. Try — for just 60 seconds — to accept it exactly as it is.' },
    { icon:'⚡', focus:'Behavioural Activation',    prompt:'Anxiety shrinks when you act. Do one small thing that anxiety would usually stop you from doing.' },
    { icon:'🔮', focus:'Presence Practice',         prompt:'Set 3 micro-alarms today. When they fire: stop. Notice 3 things. Breathe. Return.' },
    { icon:'🌙', focus:'Recovery & Rest',           prompt:'Progress happens during recovery, not during effort. Give yourself full permission to rest today.' },
    { icon:'💡', focus:'Pattern Recognition',       prompt:'When did anxiety first appear today? What triggered it? Write down the chain: trigger → thought → sensation → action.' }
  ];

  function _injectDailyFocus() {
    var dashTop = document.querySelector('#dashboard .dash-top');
    if (!dashTop || document.getElementById('p11-daily-focus')) return;

    var today   = new Date().getDay();
    var focus   = _DAILY_FOCUSES[today % _DAILY_FOCUSES.length];
    var timeOfDay = _detectTimeOfDay();
    var greetings = {
      morning: 'Good morning', afternoon: 'Good afternoon',
      evening: 'Good evening', night: 'Late night check-in'
    };

    var wrap = document.createElement('div');
    wrap.id  = 'p11-daily-focus';
    wrap.style.cssText = 'margin-bottom:20px;animation:p11-fade-up 0.4s ease';
    wrap.innerHTML = '<div style="padding:18px 20px;border-radius:20px;background:linear-gradient(135deg,rgba(212,175,55,0.05),rgba(34,211,160,0.03));border:1px solid rgba(212,175,55,0.1);position:relative;overflow:hidden">'
      + '<div style="position:absolute;top:0;left:0;right:0;height:2px;background:linear-gradient(90deg,#D4AF37,#22d3a0)"></div>'
      + '<div style="display:flex;align-items:flex-start;gap:12px">'
      + '  <div style="font-size:1.5rem;flex-shrink:0">' + focus.icon + '</div>'
      + '  <div>'
      + '    <div style="font-size:0.65rem;font-weight:700;letter-spacing:2px;text-transform:uppercase;color:rgba(212,175,55,0.7);margin-bottom:4px">Today\'s Focus</div>'
      + '    <div style="font-size:0.95rem;font-weight:800;color:var(--text);margin-bottom:6px">' + focus.focus + '</div>'
      + '    <div style="font-size:0.8rem;color:var(--muted);line-height:1.65">' + focus.prompt + '</div>'
      + '  </div>'
      + '</div>'
      + '</div>';

    dashTop.insertAdjacentElement('afterend', wrap);
  }

  // ============================================================
  // ═══ MODULE 9: VISUAL STORYTELLING ══════════════════════════
  // ============================================================

  async function _renderRecoveryEvolution(userId) {
    var wrap = document.getElementById('p11-trend-graph');
    if (!wrap) return;
    // Already handled in Module 6 trend graph
  }

  // ============================================================
  // ═══ MODULE 10: CRISIS MODE ══════════════════════════════════
  // ============================================================

  function _injectCrisisMode() {
    if (document.getElementById('p11-crisis')) return;

    var crisis = document.createElement('div');
    crisis.id  = 'p11-crisis';
    crisis.innerHTML = '<div style="width:100%;max-width:400px;padding:24px;text-align:center">'
      + '<div style="font-size:0.7rem;font-weight:700;letter-spacing:3px;text-transform:uppercase;color:rgba(34,211,160,0.6);margin-bottom:24px">Emergency Calm Mode</div>'
      + '<div style="font-size:1.5rem;font-weight:800;color:#f7f2ea;margin-bottom:8px">You are safe.</div>'
      + '<div style="font-size:0.95rem;color:rgba(255,255,255,0.5);margin-bottom:32px;line-height:1.7">This feeling will pass.<br>Your brain is trying to protect you.</div>'

      // Breathing orb
      + '<div id="p11-crisis-orb" style="width:160px;height:160px;border-radius:50%;margin:0 auto 24px;background:radial-gradient(ellipse at 40% 40%,rgba(34,211,160,0.6),rgba(14,165,233,0.2));box-shadow:0 0 60px rgba(34,211,160,0.25);cursor:pointer;display:flex;align-items:center;justify-content:center;transition:all 3s ease" onclick="p11CrisisBreath()">'
      + '  <div style="text-align:center">'
      + '    <div id="p11-crisis-phase" style="font-size:0.9rem;font-weight:700;color:#fff">Tap to breathe</div>'
      + '    <div id="p11-crisis-count" style="font-size:2rem;font-weight:900;color:#22d3a0;margin-top:4px"></div>'
      + '  </div>'
      + '</div>'

      // Grounding steps
      + '<div style="margin-bottom:24px;padding:16px 20px;border-radius:16px;background:rgba(255,255,255,0.03);border:1px solid rgba(255,255,255,0.06);text-align:left">'
      + '<div style="font-size:0.75rem;font-weight:700;color:rgba(255,255,255,0.4);letter-spacing:1.5px;text-transform:uppercase;margin-bottom:12px">Grounding Right Now</div>'
      + '<div style="font-size:0.88rem;color:rgba(255,255,255,0.7);line-height:1.9">'
      + '  <div>👀 Name 5 things you can see</div>'
      + '  <div>🤏 Feel 4 textures around you</div>'
      + '  <div>👂 Identify 3 sounds</div>'
      + '  <div>💨 Take 2 slow breaths</div>'
      + '  <div>🌱 Feel 1 thing grounding you</div>'
      + '</div>'
      + '</div>'

      + '<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:20px">'
      + '<button onclick="p11WellnessTool(\'breathing\')" style="padding:14px;border-radius:14px;background:rgba(34,211,160,0.1);border:1px solid rgba(34,211,160,0.25);color:#22d3a0;font-weight:700;cursor:pointer;font-family:inherit;font-size:0.85rem;transition:all 0.2s">🫁 Guided Breathe</button>'
      + '<button onclick="p11WellnessTool(\'grounding\')" style="padding:14px;border-radius:14px;background:rgba(212,175,55,0.08);border:1px solid rgba(212,175,55,0.2);color:#D4AF37;font-weight:700;cursor:pointer;font-family:inherit;font-size:0.85rem;transition:all 0.2s">🌱 Ground Me</button>'
      + '</div>'

      + '<button onclick="p11CloseCrisis()" style="width:100%;padding:14px;border-radius:14px;background:rgba(255,255,255,0.06);border:1px solid rgba(255,255,255,0.1);color:rgba(255,255,255,0.5);font-size:0.85rem;cursor:pointer;font-family:inherit;transition:all 0.2s">I feel calmer — Close</button>'
      + '</div>';

    document.body.appendChild(crisis);
  }

  global.p11OpenCrisis = function () {
    var crisis = document.getElementById('p11-crisis');
    if (crisis) {
      crisis.classList.add('active');
      document.body.style.overflow = 'hidden';
      setEmotionalState('calm', 2);
    }
  };

  global.p11CloseCrisis = function () {
    var crisis = document.getElementById('p11-crisis');
    if (crisis) {
      crisis.classList.remove('active');
      document.body.style.overflow = '';
    }
  };

  var _crisisBreathing = false;
  global.p11CrisisBreath = function () {
    if (_crisisBreathing) return;
    _crisisBreathing = true;
    var phases = [
      { name:'Breathe In', dur:4 },
      { name:'Hold',       dur:4 },
      { name:'Breathe Out', dur:6 }
    ];
    var phaseIdx = 0;
    var count    = 0;
    var phaseEl  = document.getElementById('p11-crisis-phase');
    var countEl  = document.getElementById('p11-crisis-count');
    var orbEl    = document.getElementById('p11-crisis-orb');

    var _runPhase = function () {
      if (!document.getElementById('p11-crisis').classList.contains('active')) { _crisisBreathing = false; return; }
      var ph = phases[phaseIdx];
      if (phaseEl) phaseEl.textContent = ph.name;
      if (orbEl) {
        orbEl.style.transform   = phaseIdx === 0 ? 'scale(1.3)' : phaseIdx === 2 ? 'scale(0.85)' : 'scale(1.3)';
        orbEl.style.boxShadow   = phaseIdx === 0 ? '0 0 80px rgba(34,211,160,0.5)' : '0 0 30px rgba(34,211,160,0.2)';
      }
      count = ph.dur;
      var _tick = setInterval(function () {
        if (countEl) countEl.textContent = count;
        count--;
        if (count < 0) {
          clearInterval(_tick);
          phaseIdx = (phaseIdx + 1) % phases.length;
          setTimeout(_runPhase, 200);
        }
      }, 1000);
    };
    _runPhase();
  };

  global.p11WellnessTool = function (mode) {
    global.p11CloseCrisis();
    setTimeout(function () { _openWellnessHub(mode); }, 300);
  };

  // ============================================================
  // ═══ MODULE 11: SMART NOTIFICATIONS ═════════════════════════
  // ============================================================

  function _scheduleSmartReminders() {
    if (!('Notification' in window)) return;
    var h = new Date().getHours();

    // Evening check-in nudge (18:00-19:00)
    if (h === 18) {
      var lastCI = localStorage.getItem('p11_last_checkin_date');
      var today  = new Date().toDateString();
      if (lastCI !== today) {
        setTimeout(function () {
          if (typeof global.showToast === 'function') {
            global.showToast('✅ Evening check-in time. 60 seconds — how are you doing?', '');
          }
        }, 3000);
      }
    }

    // Morning encouragement (7:00-8:00)
    if (h === 7) {
      var state = global.AppStorage ? global.AppStorage.getState() : {};
      var name  = (global.currentUserProfile && global.currentUserProfile.name) || state.name || '';
      if (typeof global.showToast === 'function') {
        setTimeout(function () {
          global.showToast('Good morning' + (name ? ', ' + name : '') + ' 🌅 Your nervous system reset starts now.', '');
        }, 2000);
      }
    }
  }

  // ============================================================
  // ═══ MODULE 12: VISUAL MEDIA SYSTEM ═════════════════════════
  // ============================================================

  function _applyEmotionalBackground() {
    // Handled by Module 1 _applyEmotionalTheme()
  }

  // ============================================================
  // ═══ MODULE 13: PERFORMANCE ══════════════════════════════════
  // ============================================================

  // Lazy-load dashboard enhancements only when dashboard is visible
  function _patchShowScreenP11() {
    var _orig = global.showScreen;
    if (typeof _orig !== 'function' || _orig._p11Patched) return;

  // v26: showScreen re-assignment removed — AC_ROUTER handles routing
  // Original logic converted to use screenActivated event or onEnter callback.

    global.showScreen._p11Patched = true;
  }

  async function _loadLevelWidget() {
    if (document.getElementById('p11-level-widget')) return;
    var user = global.currentSupabaseUser || {};
    var userId = user.id || (global.AppStorage && global.AppStorage.getState().userId);
    if (!userId) return;
    try {
      var stats = typeof AnxietyCoreData !== 'undefined' && typeof AnxietyCoreData.getUserStats === 'function'
        ? (await AnxietyCoreData.getUserStats(userId) || {})
        : {};
      _injectWellnessLevel(stats);
      _checkMilestone(stats);
    } catch (e) {}
  }

  // ============================================================
  // ═══ FLOATING QUICK-ACTION BAR ═══════════════════════════════
  // ============================================================

  function _injectQuickActionBar() {
    if (document.getElementById('p11-qab')) return;

    var bar = document.createElement('div');
    bar.id  = 'p11-qab';
    bar.style.cssText = [
      'position:fixed;bottom:24px;left:50%;transform:translateX(-50%)',
      'z-index:900;display:flex;gap:8px;align-items:center',
      'padding:10px 16px;border-radius:50px',
      'background:rgba(8,8,16,0.85);backdrop-filter:blur(20px);-webkit-backdrop-filter:blur(20px)',
      'border:1px solid rgba(255,255,255,0.09);box-shadow:0 20px 40px rgba(0,0,0,0.4)',
      'animation:p11-fade-up 0.5s ease 1s both'
    ].join(';');

    var actions = [
      { icon:'🫁', label:'Breathe', fn:"p11OpenWellness('breathing')" },
      { icon:'🌱', label:'Ground',  fn:"p11OpenWellness('grounding')" },
      { icon:'🎵', label:'Sound',   fn:'p11ToggleAudio()' },
      { icon:'🚨', label:'Crisis',  fn:'p11OpenCrisis()', accent: '#ff6b6b' }
    ];

    bar.innerHTML = actions.map(function (a) {
      return '<button onclick="' + a.fn + '" title="' + a.label + '" style="'
        + 'width:42px;height:42px;border-radius:50%;display:flex;align-items:center;justify-content:center;'
        + 'font-size:1.1rem;cursor:pointer;transition:all 0.25s;border:1px solid rgba(255,255,255,0.08);'
        + 'background:rgba(255,255,255,0.05);' + (a.accent ? 'color:' + a.accent + ';' : '')
        + '" onmouseover="this.style.transform=\'scale(1.15)\';this.style.background=\'rgba(255,255,255,0.10)\'"'
        + ' onmouseout="this.style.transform=\'scale(1)\';this.style.background=\'rgba(255,255,255,0.05)\'">'
        + a.icon + '</button>';
    }).join('');

    document.body.appendChild(bar);
  }

  global.p11OpenWellness = function (mode) { _openWellnessHub(mode); };

  // ============================================================
  // ═══ EVENT EMITTER ════════════════════════════════════════════
  // ============================================================
  var _EVS = {
    _listeners: {},
    on: function (evt, fn) {
      if (!this._listeners[evt]) this._listeners[evt] = [];
      this._listeners[evt].push(fn);
    },
    emit: function (evt, data) {
      (_listeners[evt] || []).forEach(function (fn) { try { fn(data); } catch (e) {} });
    }
  };
  // Fix scoping
  _EVS.emit = function (evt, data) {
    (_EVS._listeners[evt] || []).forEach(function (fn) { try { fn(data); } catch (e) {} });
  };

  // ============================================================
  // ═══ SUBMIT CHECK-IN HOOK ════════════════════════════════════
  // ============================================================

  function _patchSubmitCheckIn() {
    var _orig = global.submitCheckIn;
    if (typeof _orig !== 'function' || _orig._p11Patched) return;
    global.submitCheckIn = async function () {
      await _orig.apply(this, arguments);

      // Update emotional state based on score
      var score = parseInt(global.todayAnxiety || 5);
      if (score >= 8)      setEmotionalState('stressed', score);
      else if (score >= 6) setEmotionalState('anxious', score);
      else if (score <= 3) setEmotionalState('calm', score);
      else                 setEmotionalState('recovery', score);

      // Record last check-in date
      localStorage.setItem('p11_last_checkin_date', new Date().toDateString());

      // Refresh dashboard if visible
      var dashWrap = document.querySelector('#dashboard.active .dash-wrap');
      if (dashWrap) {
        document.getElementById('p11-smart-dash')  && document.getElementById('p11-smart-dash').remove();
        document.getElementById('p11-level-widget') && document.getElementById('p11-level-widget').remove();
        document.getElementById('p11-daily-focus')  && document.getElementById('p11-daily-focus').remove();
        setTimeout(function () {
          _injectDailyFocus();
          _injectSmartDashboard();
          _loadLevelWidget();
        }, 400);
      }
    };
    global.submitCheckIn._p11Patched = true;
  }

  // ============================================================
  // ═══ INIT ════════════════════════════════════════════════════
  // ============================================================

  function _init() {
    // 1. Visual systems
    _injectPremiumCSS();
    _injectAmbientOrb();
    _initParticles();

    // 2. Emotional state
    var tod = _detectTimeOfDay();
    _emotionalState.timeOfDay = tod;
    var inferred = _inferMoodFromData();
    setEmotionalState(inferred.mood, inferred.intensity);

    // 3. UI injections
    _injectCrisisMode();
    _injectAudioBar();
    _injectQuickActionBar();

    // 4. Companion
    _initCompanion();
    _patchSendMessage();

    // 5. Screen hook
    _patchShowScreenP11();
    _patchSubmitCheckIn();

    // 6. Dashboard on first load if already active
    var isDash = document.getElementById('dashboard') && document.getElementById('dashboard').classList.contains('active');
    if (isDash) {
      setTimeout(function () {
        _injectDailyFocus();
        _injectSmartDashboard();
        _loadLevelWidget();
      }, 600);
    }

    // 7. Smart reminders
    _scheduleSmartReminders();

    // 8. Restore audio prefs
    var prefs = _loadAudioPref();
    if (prefs.volume) _audio.volume = prefs.volume;

    // 9. Low stim mode if night time
    if (tod === 'night') {
      _emotionalState.lowStimMode = false; // user opt-in only
    }

    console.log('[p11] Wellness Intelligence Platform initialized ✓');

    // Expose API
    global.p11 = {
      setMood:       setEmotionalState,
      openWellness:  _openWellnessHub,
      openCrisis:    global.p11OpenCrisis,
      playSound:     global.p11PlaySound,
      stopSound:     global.p11StopSound,
      companion:     _companion,
      getLevel:      function (stats) { return _calculateWellnessLevel(stats || {}); },
      version:       '1.0.0'
    };
  }

  // ── Boot ─────────────────────────────────────────────────────
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () { setTimeout(_boot, 200); });
  } else {
    setTimeout(_boot, 200);
  }

})(window);
