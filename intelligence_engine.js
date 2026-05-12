/**
 * ============================================================
 * AnxietyCore — Intelligence Engine v1.0
 * ============================================================
 * Production-grade pseudo-AI emotional intelligence system.
 * No external APIs. All logic is internal.
 *
 * MODULES:
 *  AC_IE.SemanticAnalyzer   — keyword scoring + intent detection
 *  AC_IE.EmotionClassifier  — emotional state classification
 *  AC_IE.MemoryEngine       — long-term contextual memory
 *  AC_IE.PatternTracker     — behavioral pattern recognition
 *  AC_IE.PersonaSelector    — dynamic coaching persona switching
 *  AC_IE.ResponseSynthesizer— modular response composition
 *  AC_IE.InterventionEngine — predictive intervention logic
 *  AC_IE.DecisionLogger     — AI decision audit trail
 *  AC_IE.AdaptiveLearner    — preference learning + engagement tracking
 *  AC_IE.ResponseGuard      — repetition prevention
 *
 * LOAD ORDER: After data.js, config.js
 * ============================================================
 */

(function (global) {
  'use strict';

  // ============================================================
  // SECTION 1 — SEMANTIC TRIGGER MAP
  // Keyword → { category, severityWeight, emotionalWeight,
  //             recommendedIntervention, persona }
  // ============================================================
  var TRIGGER_MAP = {
    // ── PANIC / CRISIS ──────────────────────────────────────
    'panic':         { cat:'panic',      sev:9, emo:9, intervention:'grounding_54321',      persona:'grounding_assistant' },
    'panicking':     { cat:'panic',      sev:9, emo:9, intervention:'grounding_54321',      persona:'grounding_assistant' },
    'heart racing':  { cat:'panic',      sev:8, emo:8, intervention:'box_breathing',        persona:'grounding_assistant' },
    'cant breathe':  { cat:'panic',      sev:9, emo:9, intervention:'box_breathing',        persona:'grounding_assistant' },
    "can't breathe": { cat:'panic',      sev:9, emo:9, intervention:'box_breathing',        persona:'grounding_assistant' },
    'heart attack':  { cat:'panic',      sev:10,emo:10,intervention:'emergency_calm',       persona:'grounding_assistant' },
    'dying':         { cat:'panic',      sev:10,emo:10,intervention:'emergency_calm',       persona:'grounding_assistant' },
    'unsafe':        { cat:'crisis',     sev:10,emo:10,intervention:'emergency_calm',       persona:'calm_therapist' },
    'suicidal':      { cat:'crisis',     sev:10,emo:10,intervention:'crisis_protocol',      persona:'calm_therapist' },
    'self harm':     { cat:'crisis',     sev:10,emo:10,intervention:'crisis_protocol',      persona:'calm_therapist' },
    'hurt myself':   { cat:'crisis',     sev:10,emo:10,intervention:'crisis_protocol',      persona:'calm_therapist' },

    // ── HOPELESSNESS ─────────────────────────────────────────
    'hopeless':      { cat:'hopeless',   sev:8, emo:9, intervention:'cbt_thought_reframe',  persona:'calm_therapist' },
    'hopelessness':  { cat:'hopeless',   sev:8, emo:9, intervention:'cbt_thought_reframe',  persona:'calm_therapist' },
    'pointless':     { cat:'hopeless',   sev:7, emo:8, intervention:'cbt_thought_reframe',  persona:'calm_therapist' },
    "it's hopeless": { cat:'hopeless',   sev:8, emo:8, intervention:'cbt_thought_reframe',  persona:'calm_therapist' },
    'no way out':    { cat:'hopeless',   sev:8, emo:9, intervention:'cbt_thought_reframe',  persona:'calm_therapist' },
    'trapped':       { cat:'hopeless',   sev:8, emo:8, intervention:'acceptance_act',       persona:'calm_therapist' },
    'stuck':         { cat:'hopeless',   sev:5, emo:6, intervention:'cbt_thought_reframe',  persona:'cbt_coach' },
    'give up':       { cat:'hopeless',   sev:7, emo:8, intervention:'motivational_boost',   persona:'motivational_mentor' },

    // ── OVERWHELM ────────────────────────────────────────────
    'overwhelmed':   { cat:'overwhelm',  sev:7, emo:7, intervention:'priority_triage',      persona:'cbt_coach' },
    'overwhelming':  { cat:'overwhelm',  sev:7, emo:7, intervention:'priority_triage',      persona:'cbt_coach' },
    'too much':      { cat:'overwhelm',  sev:6, emo:6, intervention:'grounding_54321',      persona:'grounding_assistant' },
    'everything':    { cat:'overwhelm',  sev:4, emo:5, intervention:'priority_triage',      persona:'cbt_coach' },
    'can\'t cope':   { cat:'overwhelm',  sev:7, emo:8, intervention:'priority_triage',      persona:'calm_therapist' },
    'cant cope':     { cat:'overwhelm',  sev:7, emo:8, intervention:'priority_triage',      persona:'calm_therapist' },
    'drowning':      { cat:'overwhelm',  sev:8, emo:8, intervention:'grounding_54321',      persona:'grounding_assistant' },

    // ── EXHAUSTION / BURNOUT ─────────────────────────────────
    'exhausted':     { cat:'burnout',    sev:6, emo:7, intervention:'recovery_protocol',    persona:'mindfulness_guide' },
    'exhaustion':    { cat:'burnout',    sev:6, emo:7, intervention:'recovery_protocol',    persona:'mindfulness_guide' },
    'burnout':       { cat:'burnout',    sev:7, emo:7, intervention:'recovery_protocol',    persona:'mindfulness_guide' },
    'drained':       { cat:'burnout',    sev:5, emo:6, intervention:'recovery_protocol',    persona:'mindfulness_guide' },
    'depleted':      { cat:'burnout',    sev:6, emo:6, intervention:'recovery_protocol',    persona:'mindfulness_guide' },
    'no energy':     { cat:'burnout',    sev:5, emo:5, intervention:'recovery_protocol',    persona:'mindfulness_guide' },
    'shattered':     { cat:'burnout',    sev:6, emo:7, intervention:'recovery_protocol',    persona:'mindfulness_guide' },
    'wired':         { cat:'burnout',    sev:5, emo:5, intervention:'evening_deactivation', persona:'mindfulness_guide' },
    'tired but':     { cat:'burnout',    sev:5, emo:6, intervention:'evening_deactivation', persona:'mindfulness_guide' },

    // ── ANXIETY / FEAR ───────────────────────────────────────
    'anxious':       { cat:'anxiety',    sev:6, emo:7, intervention:'cbt_worry_schedule',   persona:'cbt_coach' },
    'anxiety':       { cat:'anxiety',    sev:6, emo:7, intervention:'cbt_worry_schedule',   persona:'cbt_coach' },
    'worried':       { cat:'anxiety',    sev:5, emo:6, intervention:'cbt_worry_schedule',   persona:'cbt_coach' },
    'worrying':      { cat:'anxiety',    sev:5, emo:6, intervention:'cbt_worry_schedule',   persona:'cbt_coach' },
    'fear':          { cat:'anxiety',    sev:6, emo:7, intervention:'exposure_ladder',       persona:'cbt_coach' },
    'scared':        { cat:'anxiety',    sev:6, emo:7, intervention:'grounding_54321',       persona:'grounding_assistant' },
    'afraid':        { cat:'anxiety',    sev:6, emo:7, intervention:'exposure_ladder',       persona:'cbt_coach' },
    'dread':         { cat:'anxiety',    sev:6, emo:7, intervention:'cbt_worry_schedule',    persona:'cbt_coach' },
    'dreading':      { cat:'anxiety',    sev:6, emo:7, intervention:'cbt_worry_schedule',    persona:'cbt_coach' },
    'social':        { cat:'social',     sev:5, emo:5, intervention:'social_confidence',     persona:'cbt_coach' },
    'judged':        { cat:'social',     sev:5, emo:6, intervention:'social_confidence',     persona:'cbt_coach' },
    'embarrassed':   { cat:'social',     sev:4, emo:5, intervention:'social_confidence',     persona:'motivational_mentor' },

    // ── INTRUSIVE THOUGHTS / SPIRALING ───────────────────────
    'spiraling':     { cat:'cognitive',  sev:7, emo:7, intervention:'thought_defusion',     persona:'cbt_coach' },
    'spiralling':    { cat:'cognitive',  sev:7, emo:7, intervention:'thought_defusion',     persona:'cbt_coach' },
    'racing thoughts': { cat:'cognitive', sev:7, emo:7, intervention:'thought_defusion',   persona:'cbt_coach' },
    'racing mind':   { cat:'cognitive',  sev:7, emo:7, intervention:'thought_defusion',     persona:'cbt_coach' },
    'overthinking':  { cat:'cognitive',  sev:6, emo:6, intervention:'thought_defusion',     persona:'cbt_coach' },
    'intrusive':     { cat:'cognitive',  sev:7, emo:7, intervention:'thought_defusion',     persona:'cbt_coach' },
    'can\'t stop thinking': { cat:'cognitive', sev:7, emo:7, intervention:'thought_defusion', persona:'cbt_coach' },
    'mind won\'t stop': { cat:'cognitive', sev:7, emo:7, intervention:'thought_defusion',   persona:'cbt_coach' },
    'loops':         { cat:'cognitive',  sev:6, emo:6, intervention:'thought_defusion',     persona:'cbt_coach' },
    'replay':        { cat:'cognitive',  sev:5, emo:5, intervention:'thought_defusion',     persona:'cbt_coach' },

    // ── DISSOCIATION / NUMBNESS ───────────────────────────────
    'numb':          { cat:'dissociation',sev:7,emo:8, intervention:'grounding_54321',      persona:'grounding_assistant' },
    'numbness':      { cat:'dissociation',sev:7,emo:8, intervention:'grounding_54321',      persona:'grounding_assistant' },
    'dissociated':   { cat:'dissociation',sev:8,emo:8, intervention:'grounding_54321',      persona:'grounding_assistant' },
    'not real':      { cat:'dissociation',sev:8,emo:8, intervention:'grounding_54321',      persona:'grounding_assistant' },
    'unreal':        { cat:'dissociation',sev:8,emo:8, intervention:'grounding_54321',      persona:'grounding_assistant' },
    'zoned out':     { cat:'dissociation',sev:6,emo:6, intervention:'grounding_54321',      persona:'grounding_assistant' },
    'detached':      { cat:'dissociation',sev:7,emo:7, intervention:'grounding_54321',      persona:'grounding_assistant' },
    'empty':         { cat:'dissociation',sev:6,emo:7, intervention:'grounding_54321',      persona:'calm_therapist' },

    // ── SLEEP ─────────────────────────────────────────────────
    'can\'t sleep':  { cat:'sleep',      sev:5, emo:6, intervention:'sleep_hygiene',        persona:'mindfulness_guide' },
    'cant sleep':    { cat:'sleep',      sev:5, emo:6, intervention:'sleep_hygiene',        persona:'mindfulness_guide' },
    'insomnia':      { cat:'sleep',      sev:6, emo:6, intervention:'sleep_hygiene',        persona:'mindfulness_guide' },
    'awake at':      { cat:'sleep',      sev:5, emo:5, intervention:'sleep_hygiene',        persona:'mindfulness_guide' },
    'wake up':       { cat:'sleep',      sev:4, emo:5, intervention:'sleep_hygiene',        persona:'mindfulness_guide' },
    'waking up':     { cat:'sleep',      sev:4, emo:5, intervention:'sleep_hygiene',        persona:'mindfulness_guide' },
    '3am':           { cat:'sleep',      sev:5, emo:5, intervention:'sleep_hygiene',        persona:'mindfulness_guide' },
    'lying awake':   { cat:'sleep',      sev:5, emo:5, intervention:'sleep_hygiene',        persona:'mindfulness_guide' },
    'restless':      { cat:'sleep',      sev:4, emo:4, intervention:'evening_deactivation', persona:'mindfulness_guide' },

    // ── STRESS / PRESSURE ─────────────────────────────────────
    'stressed':      { cat:'stress',     sev:5, emo:5, intervention:'stress_inoculation',   persona:'cbt_coach' },
    'stress':        { cat:'stress',     sev:5, emo:5, intervention:'stress_inoculation',   persona:'cbt_coach' },
    'pressure':      { cat:'stress',     sev:5, emo:5, intervention:'stress_inoculation',   persona:'cbt_coach' },
    'deadline':      { cat:'stress',     sev:4, emo:4, intervention:'priority_triage',       persona:'accountability_coach' },
    'work':          { cat:'stress',     sev:3, emo:3, intervention:'stress_inoculation',   persona:'accountability_coach' },
    'performance':   { cat:'stress',     sev:5, emo:5, intervention:'stress_inoculation',   persona:'motivational_mentor' },
    'fail':          { cat:'stress',     sev:5, emo:6, intervention:'cbt_thought_reframe',  persona:'motivational_mentor' },
    'failing':       { cat:'stress',     sev:5, emo:6, intervention:'cbt_thought_reframe',  persona:'motivational_mentor' },

    // ── POSITIVE / PROGRESS ───────────────────────────────────
    'better':        { cat:'progress',   sev:1, emo:2, intervention:'progress_reinforce',   persona:'motivational_mentor' },
    'improving':     { cat:'progress',   sev:1, emo:2, intervention:'progress_reinforce',   persona:'motivational_mentor' },
    'calmer':        { cat:'progress',   sev:1, emo:1, intervention:'progress_reinforce',   persona:'motivational_mentor' },
    'progress':      { cat:'progress',   sev:1, emo:1, intervention:'progress_reinforce',   persona:'motivational_mentor' },
    'good day':      { cat:'progress',   sev:1, emo:1, intervention:'progress_reinforce',   persona:'motivational_mentor' },
    'feeling okay':  { cat:'progress',   sev:1, emo:2, intervention:'progress_reinforce',   persona:'motivational_mentor' },
  };

  // ============================================================
  // SECTION 2 — INTERVENTION LIBRARY
  // Each intervention has: title, steps[], cbtNote, duration
  // ============================================================
  var INTERVENTIONS = {
    grounding_54321: {
      title: '5-4-3-2-1 Grounding',
      icon: '🌿',
      duration: '3 min',
      steps: [
        'Name 5 things you can <strong>see</strong> right now. Look around slowly.',
        'Name 4 things you can <strong>touch</strong>. Feel the texture of each one.',
        'Name 3 things you can <strong>hear</strong> — background sounds count.',
        'Name 2 things you can <strong>smell</strong>. Even subtle scents.',
        'Name 1 thing you can <strong>taste</strong>. Notice your mouth.'
      ],
      cbtNote: 'Sensory grounding interrupts the prefrontal cortex\'s threat loop by redirecting attention to present-moment input.'
    },
    box_breathing: {
      title: '4-4-4-4 Box Breathing',
      icon: '🔲',
      duration: '4 min',
      steps: [
        'Breathe <strong>in</strong> slowly for 4 counts.',
        '<strong>Hold</strong> for 4 counts. Don\'t force it.',
        '<strong>Out</strong> for 4 counts. Let it go fully.',
        '<strong>Hold</strong> for 4 counts. Then repeat.',
        'Repeat for 6 cycles. Your nervous system will begin to reset.'
      ],
      cbtNote: 'Box breathing activates the parasympathetic system via vagal nerve stimulation, directly countering the fight-or-flight response.'
    },
    emergency_calm: {
      title: 'Emergency Calm Protocol',
      icon: '🛡️',
      duration: '5 min',
      steps: [
        'Place both feet flat on the floor. Press down firmly.',
        'Place one hand on your chest. Breathe SLOWLY — in for 5, out for 7.',
        'Say out loud: "I am physically safe. This is anxiety, not danger."',
        'Look at something in the room and describe it silently in detail.',
        'Continue slow breathing until the wave passes. It always passes.'
      ],
      cbtNote: 'Cognitive labelling of anxiety as "safe discomfort" reduces amygdala activation and shortens the anxiety cycle.'
    },
    crisis_protocol: {
      title: 'Immediate Support',
      icon: '💙',
      duration: 'Now',
      steps: [
        'What you\'re feeling right now is real and it matters. You\'re not alone.',
        'Please reach out to someone you trust right now.',
        'UK: Samaritans 116 123 — free, 24/7, no judgement.',
        'US: 988 Suicide & Crisis Lifeline — call or text 988.',
        'If you\'re in immediate danger, call 999 (UK) or 911 (US).'
      ],
      cbtNote: 'Professional human support is always the right choice in a crisis. This system will be here when you\'re ready to continue.'
    },
    cbt_thought_reframe: {
      title: 'CBT Thought Reframe',
      icon: '🧠',
      duration: '10 min',
      steps: [
        'Write down the exact thought making you feel this way.',
        'Ask: "What is the evidence this thought is 100% true?"',
        'Ask: "What would I tell a close friend thinking this?"',
        'Find ONE piece of counter-evidence — something that contradicts the thought.',
        'Write the reframed thought: "Even though X, Y is also true."'
      ],
      cbtNote: 'Cognitive restructuring targets automatic negative thoughts by applying Socratic questioning and evidence testing.'
    },
    cbt_worry_schedule: {
      title: 'Scheduled Worry Technique',
      icon: '📋',
      duration: '15 min/day',
      steps: [
        'Choose a fixed 15-minute "worry window" each day — not before bed.',
        'When worry thoughts arise outside that window, say: "I\'ll think about this at [time]."',
        'Write the worry down briefly so you can release it now.',
        'During your worry window, address the written worries — then close the notebook.',
        'After the window: worry time is over. Return to the present.'
      ],
      cbtNote: 'Worry postponement trains the brain that anxiety thoughts are optional, not urgent — progressively reducing their frequency.'
    },
    thought_defusion: {
      title: 'ACT Thought Defusion',
      icon: '🍃',
      duration: '5 min',
      steps: [
        'Notice the thought. Don\'t fight it. Say: "I notice I\'m having the thought that..."',
        'Imagine the thought as a leaf floating past on a stream. Watch it go.',
        'Or: say the thought in a silly voice — Daffy Duck, slow motion, cartoon style.',
        'The goal isn\'t to stop the thought. It\'s to stop the thought from controlling you.',
        'Return to what you were doing. The thought is just weather — you\'re the sky.'
      ],
      cbtNote: 'ACT defusion techniques reduce the literal believability of thoughts — creating psychological distance without suppression.'
    },
    acceptance_act: {
      title: 'Acceptance & Values Clarification',
      icon: '🌊',
      duration: '10 min',
      steps: [
        'What feeling are you trying to avoid or get rid of right now?',
        'What if that feeling wasn\'t the enemy — just an uncomfortable passenger?',
        'Ask: "What would I do right now if this feeling wasn\'t stopping me?"',
        'Choose one small action aligned with your values — despite the discomfort.',
        'Movement in the direction of your values reduces avoidance anxiety over time.'
      ],
      cbtNote: 'ACT promotes psychological flexibility — the ability to act on values even in the presence of difficult private experiences.'
    },
    priority_triage: {
      title: 'Priority Triage System',
      icon: '📊',
      duration: '10 min',
      steps: [
        'Write every stressor down — get them out of your head onto paper.',
        'Sort into two columns: "In my control" and "Not in my control."',
        'Cross out the "not in my control" list. That\'s the anxiety tax — release it.',
        'From your control list, pick ONE action you can take in the next hour.',
        'Do that one thing. Then reassess. Overwhelm is a list problem, not a you problem.'
      ],
      cbtNote: 'Cognitive offloading via written externalisation reduces working memory load and restores a sense of agency.'
    },
    recovery_protocol: {
      title: 'Burnout Recovery Protocol',
      icon: '🔋',
      duration: '24h+',
      steps: [
        'Today: permission to do less. One task only. Rest is productive.',
        'Protect sleep — no screens after 9pm. Your brain repairs during sleep.',
        'Eat something real today. Your nervous system runs on fuel.',
        'One 10-minute walk outside. Natural light resets cortisol rhythms.',
        'Tomorrow: still only two priorities. Recovery is non-linear — that\'s normal.'
      ],
      cbtNote: 'Burnout recovery requires allostatic load reduction — systematically decreasing physiological stress burden over time.'
    },
    evening_deactivation: {
      title: 'Evening Deactivation Protocol',
      icon: '🌙',
      duration: '30 min',
      steps: [
        '90 min before bed: close all work. Declare the day finished — not perfect, finished.',
        'Write tomorrow\'s top 3 priorities. This offloads the open loops from your mind.',
        'Dim lights or switch to warm lighting. Your melatonin depends on this.',
        'No new information: no news, no social media, no stimulating podcasts.',
        'Body wind-down: warm shower or bath, gentle stretching, slow breathing.'
      ],
      cbtNote: 'Pre-sleep cognitive offloading and arousal reduction directly address the hyperarousal mechanism underlying TIRED_BUT_WIRED patterns.'
    },
    sleep_hygiene: {
      title: 'Sleep Pressure Reset',
      icon: '💤',
      duration: 'Tonight',
      steps: [
        'Get up at the same time tomorrow no matter how little you slept. This builds sleep pressure.',
        'No naps today — you need that sleep pressure for tonight.',
        'Get outside within 30 minutes of waking — natural light anchors your circadian clock.',
        'If you\'re awake at 3am: stay in bed, but don\'t try to sleep. Let the pressure build.',
        'Bed is only for sleep and sex — remove screens from the bedroom entirely.'
      ],
      cbtNote: 'Sleep restriction and stimulus control are the two highest-evidence CBT-I interventions for insomnia.'
    },
    stress_inoculation: {
      title: 'Stress Inoculation Training',
      icon: '💪',
      duration: '15 min',
      steps: [
        'Name the stressor precisely. Vague dread is worse than a specific problem.',
        'Ask: "Has anything this difficult eventually passed before?" (Yes. Always.)',
        'Identify your strongest coping resource — one thing that has helped before.',
        'Plan the first 15 minutes of how you\'ll handle it. Not the whole solution — 15 minutes.',
        'Execute those 15 minutes. Momentum beats motivation.'
      ],
      cbtNote: 'Stress inoculation builds cognitive resilience by rehearsing coping responses before and during stress exposure.'
    },
    exposure_ladder: {
      title: 'Anxiety Exposure Ladder',
      icon: '🪜',
      duration: 'Ongoing',
      steps: [
        'Write down the thing you\'ve been avoiding because of anxiety.',
        'Break it into 5–7 steps from easiest to hardest (your "ladder").',
        'Start with step 1 — something that causes mild discomfort, not terror.',
        'Stay in the situation until anxiety naturally reduces. This teaches your brain: safe.',
        'Move up the ladder only when step 1 feels genuinely manageable.'
      ],
      cbtNote: 'Graduated exposure with response prevention is the gold-standard treatment for avoidance-driven anxiety.'
    },
    social_confidence: {
      title: 'Social Confidence Framework',
      icon: '🤝',
      duration: '15 min',
      steps: [
        'Identify the core social fear: rejection? Embarrassment? Judgement?',
        'Ask: "What is the realistic worst outcome? How likely is it? Could I cope?"',
        'Find one micro-exposure: sending a text, making eye contact, saying hello.',
        'Notice that discomfort ≠ danger. Discomfort is the price of connection.',
        'After: note what actually happened vs. what you feared. The gap is informative.'
      ],
      cbtNote: 'Social anxiety maintains itself through avoidance and post-event processing. Both must be targeted for lasting change.'
    },
    motivational_boost: {
      title: 'Motivational Re-engagement',
      icon: '🔥',
      duration: '10 min',
      steps: [
        'You\'re not giving up — you\'re exhausted. Those are different things.',
        'Name one thing that has changed (even 1%) since you started working on this.',
        'What is one micro-win you can claim from the last week?',
        'Recovery isn\'t linear. A hard day doesn\'t erase your progress — it\'s part of it.',
        'What\'s the smallest possible next step? Not the whole mountain. One step.'
      ],
      cbtNote: 'Motivational interviewing principles: meet ambivalence with compassion, find intrinsic reasons, create micro-momentum.'
    },
    progress_reinforce: {
      title: 'Progress Consolidation',
      icon: '⭐',
      duration: '5 min',
      steps: [
        'Notice and name what is better right now compared to before.',
        'Your nervous system changed because of deliberate work — that\'s real.',
        'What specific skill or insight made the biggest difference?',
        'How would you explain your progress to someone starting from where you were?',
        'Write it down. Progress reviewed becomes progress reinforced.'
      ],
      cbtNote: 'Progress consolidation activates reward circuits and strengthens the neural pathways associated with coping self-efficacy.'
    },
    mindfulness_body_scan: {
      title: 'Body Scan Mindfulness',
      icon: '🧘',
      duration: '10 min',
      steps: [
        'Close your eyes if comfortable. Feet flat on the floor.',
        'Start at the top of your head. Notice any tension. Don\'t fix it — just notice.',
        'Move slowly down: jaw, neck, shoulders, chest, stomach, legs.',
        'Wherever you notice tension, breathe into it. Just allow it to be there.',
        'Anxiety lives in the body. Noticing it without fighting it is the practice.'
      ],
      cbtNote: 'Mindfulness-based body scanning reduces amygdala reactivity and increases interoceptive awareness over time.'
    }
  };

  // ============================================================
  // SECTION 3 — COACHING PERSONAS
  // Each persona: name, tone descriptors, openers[], bridges[], closers[]
  // ============================================================
  var PERSONAS = {
    calm_therapist: {
      label: 'Clinical Support',
      icon: '🤍',
      openers: [
        'I hear you. What you\'re describing sounds genuinely difficult, and I want you to know that makes complete sense.',
        'Thank you for sharing that with me. That takes courage. Let\'s take this one step at a time.',
        'What you\'re feeling right now is real, and it matters. I\'m here with you.',
        'I want to understand what you\'re going through. You don\'t have to navigate this alone.',
        'That sounds really hard. I\'m glad you reached out rather than sitting with this alone.'
      ],
      bridges: [
        'Given what you\'ve shared, the most helpful thing right now would be',
        'In situations like this, what often helps is',
        'One thing that tends to reduce this kind of distress is',
        'Based on what your nervous system is telling us, I\'d suggest'
      ],
      closers: [
        'You\'re doing the right thing by addressing this directly. That matters.',
        'This is manageable — especially with the right tools. You\'re not alone in this.',
        'One step at a time. You\'ve already taken the first one by reaching out.',
        'Be gentle with yourself today. This is hard work.'
      ]
    },
    cbt_coach: {
      label: 'CBT Practitioner',
      icon: '🧠',
      openers: [
        'Let\'s look at what\'s happening here from a clinical angle.',
        'What you\'re describing has a clear cognitive pattern we can work with.',
        'I can see exactly what\'s driving this. Let\'s break it down systematically.',
        'This is a recognisable anxiety pattern — and it\'s highly addressable with the right approach.',
        'Right. Let\'s get structured about this.'
      ],
      bridges: [
        'The evidence-based approach here is',
        'CBT gives us a clear framework for this — let\'s use it:',
        'The pattern you\'re describing responds well to',
        'There\'s a specific technique designed for exactly this situation:'
      ],
      closers: [
        'This is addressable. The research is clear. Work the technique.',
        'Your brain is doing what anxious brains do. That\'s fixable.',
        'The pattern you described is common and well-understood. You have the tools now.',
        'Implement this today. Track what shifts.'
      ]
    },
    motivational_mentor: {
      label: 'Motivational Coach',
      icon: '🔥',
      openers: [
        'I see you. And I see someone who\'s still showing up even when it\'s hard.',
        'The fact that you\'re here, talking about this, tells me everything I need to know about you.',
        'You\'ve gotten through hard days before. You\'ll get through this one too.',
        'Let\'s be real with each other — and let\'s figure out how to move forward.',
        'You\'re not stuck. You\'re just between the old version and the next one.'
      ],
      bridges: [
        'Here\'s the reframe I want you to sit with:',
        'The move right now is',
        'You don\'t need to solve everything. You just need to',
        'One thing that will shift this:'
      ],
      closers: [
        'Progress > perfection. Always.',
        'You\'ve got more resources than you think. Time to use them.',
        'Small steps compound. Start today.',
        'You didn\'t come this far to stop here.'
      ]
    },
    grounding_assistant: {
      label: 'Grounding Guide',
      icon: '🌿',
      openers: [
        'Right now, in this moment — you\'re safe. Let\'s bring you back to your body.',
        'I\'m here. You\'re okay. Let\'s just focus on right now — nothing else.',
        'You\'re going through a wave. Waves peak and pass. Let\'s ride it together.',
        'Stay with me. Just this moment. Everything else can wait.',
        'One breath at a time. That\'s all we\'re doing right now.'
      ],
      bridges: [
        'The most important thing right now is to',
        'Let\'s use a technique that works fast:',
        'Your nervous system needs one thing right now:',
        'Ground yourself first. Here\'s how:'
      ],
      closers: [
        'You did it. The wave passed. That\'s what always happens.',
        'Your nervous system is calming down. That\'s you — doing that.',
        'Come back to this whenever you need it. It works every time.',
        'You stayed with it. That\'s all it takes.'
      ]
    },
    mindfulness_guide: {
      label: 'Mindfulness Coach',
      icon: '🧘',
      openers: [
        'Let\'s slow down for a moment. There\'s no rush here.',
        'Before we do anything else — can we just breathe together for a moment?',
        'What you\'re describing sounds exhausting. Let\'s create some space around it.',
        'The body knows things the mind doesn\'t always say clearly. Let\'s listen.',
        'There\'s wisdom in what you\'re feeling. Let\'s explore it gently.'
      ],
      bridges: [
        'A mindful approach to this would be',
        'What often helps in these moments is a practice of',
        'Rather than fighting it, let\'s try',
        'The present moment is the only place this can actually be worked with:'
      ],
      closers: [
        'Awareness is the beginning of change. You\'ve started.',
        'The mind that notices the storm is not the storm. That\'s yours.',
        'Gently. Persistently. That\'s the practice.',
        'Return to this as often as you need. Each time is practice.'
      ]
    },
    accountability_coach: {
      label: 'Accountability Coach',
      icon: '📋',
      openers: [
        'Let\'s get concrete about this. What\'s the actual situation?',
        'I hear the pressure. Let\'s turn it into a plan.',
        'You\'re capable. You\'re just not organized right now. Let\'s fix that.',
        'What\'s the specific thing that\'s blocking you right now?',
        'Let\'s strip this back to what actually needs to happen today.'
      ],
      bridges: [
        'The practical move here is',
        'Let\'s structure this:',
        'Here\'s the action plan:',
        'Break this down with me:'
      ],
      closers: [
        'Now execute the first step. The rest follows.',
        'Clarity beats perfection. You have a plan. Use it.',
        'Check back in after you\'ve done step one.',
        'Done is better than perfect. Start now.'
      ]
    }
  };

  // ============================================================
  // SECTION 4 — SEMANTIC ANALYZER
  // ============================================================
  var SemanticAnalyzer = {
    /**
     * Analyze raw user input.
     * Returns: { triggers[], categories[], severityScore, emotionalScore,
     *            dominantCategory, dominantTrigger, riskLevel, interventions[] }
     */
    analyze: function (text) {
      var lower = text.toLowerCase();
      var matched = [];
      var categoryScores = {};
      var totalSev = 0, totalEmo = 0, count = 0;
      var interventionSet = {};

      // Multi-word phrases first (longer matches take priority)
      var keys = Object.keys(TRIGGER_MAP).sort(function (a, b) { return b.length - a.length; });
      keys.forEach(function (kw) {
        if (lower.indexOf(kw) !== -1) {
          var entry = TRIGGER_MAP[kw];
          matched.push({ keyword: kw, entry: entry });
          totalSev += entry.sev;
          totalEmo += entry.emo;
          count++;
          categoryScores[entry.cat] = (categoryScores[entry.cat] || 0) + entry.sev;
          interventionSet[entry.intervention] = (interventionSet[entry.intervention] || 0) + entry.sev;
        }
      });

      // Normalize scores
      var avgSev = count > 0 ? Math.min(10, totalSev / count) : 2;
      var avgEmo = count > 0 ? Math.min(10, totalEmo / count) : 2;

      // Dominant category
      var dominantCat = 'general';
      var maxCatScore = 0;
      Object.keys(categoryScores).forEach(function (cat) {
        if (categoryScores[cat] > maxCatScore) { maxCatScore = categoryScores[cat]; dominantCat = cat; }
      });

      // Dominant intervention (highest weight)
      var dominantIntervention = 'cbt_thought_reframe';
      var maxIntScore = 0;
      Object.keys(interventionSet).forEach(function (iv) {
        if (interventionSet[iv] > maxIntScore) { maxIntScore = interventionSet[iv]; dominantIntervention = iv; }
      });

      // Risk level
      var riskLevel = 'low';
      if (avgSev >= 9)      riskLevel = 'crisis';
      else if (avgSev >= 7) riskLevel = 'high';
      else if (avgSev >= 5) riskLevel = 'moderate';
      else if (avgSev >= 3) riskLevel = 'mild';

      // Dominant persona
      var personaCounts = {};
      matched.forEach(function (m) {
        var p = m.entry.persona;
        personaCounts[p] = (personaCounts[p] || 0) + m.entry.sev;
      });
      var dominantPersona = 'cbt_coach';
      var maxP = 0;
      Object.keys(personaCounts).forEach(function (p) {
        if (personaCounts[p] > maxP) { maxP = personaCounts[p]; dominantPersona = p; }
      });

      return {
        triggers:            matched.map(function (m) { return m.keyword; }),
        categories:          Object.keys(categoryScores),
        severityScore:       Math.round(avgSev * 10) / 10,
        emotionalScore:      Math.round(avgEmo * 10) / 10,
        dominantCategory:    dominantCat,
        dominantTrigger:     matched.length > 0 ? matched[0].keyword : null,
        dominantIntervention:dominantIntervention,
        dominantPersona:     dominantPersona,
        riskLevel:           riskLevel,
        categoryScores:      categoryScores,
        interventionWeights: interventionSet,
        matchCount:          count
      };
    },

    // Quick severity check (returns 0–10)
    quickScore: function (text) {
      return this.analyze(text).severityScore;
    }
  };

  // ============================================================
  // SECTION 5 — EMOTION CLASSIFIER
  // ============================================================
  var EmotionClassifier = {
    LABELS: {
      crisis:      { label: 'Crisis State',        color: '#ff4444', icon: '🆘' },
      panic:       { label: 'Acute Panic',          color: '#ff6b35', icon: '⚡' },
      hopeless:    { label: 'Hopelessness',         color: '#9b59b6', icon: '🌑' },
      overwhelm:   { label: 'Overwhelm',            color: '#e67e22', icon: '🌊' },
      burnout:     { label: 'Burnout / Exhaustion', color: '#95a5a6', icon: '🔋' },
      dissociation:{ label: 'Dissociation',         color: '#8e44ad', icon: '🌫️' },
      anxiety:     { label: 'Anxiety',              color: '#f39c12', icon: '😰' },
      social:      { label: 'Social Anxiety',       color: '#3498db', icon: '👥' },
      cognitive:   { label: 'Cognitive Overload',   color: '#e74c3c', icon: '🔄' },
      stress:      { label: 'Stress',               color: '#e67e22', icon: '📈' },
      sleep:       { label: 'Sleep Disruption',     color: '#2980b9', icon: '🌙' },
      progress:    { label: 'Positive Progress',    color: '#27ae60', icon: '⭐' },
      general:     { label: 'General Check-in',     color: '#7f8c8d', icon: '💬' }
    },

    classify: function (analysisResult) {
      var cat = analysisResult.dominantCategory;
      var entry = this.LABELS[cat] || this.LABELS.general;
      return {
        emotionalLabel:    entry.label,
        emotionalColor:    entry.color,
        emotionalIcon:     entry.icon,
        category:          cat,
        severityScore:     analysisResult.severityScore,
        confidenceScore:   Math.min(1, analysisResult.matchCount * 0.25),
        riskLevel:         analysisResult.riskLevel
      };
    }
  };

  // ============================================================
  // SECTION 6 — IN-MEMORY STORE (session memory)
  // Persists to localStorage between sessions.
  // ============================================================
  var MEMORY_KEY = 'ac_ie_memory_v2';

  var MemoryEngine = {
    _cache: null,

    _load: function () {
      if (this._cache) return this._cache;
      try {
        this._cache = JSON.parse(localStorage.getItem(MEMORY_KEY) || 'null') || this._empty();
      } catch (e) {
        this._cache = this._empty();
      }
      return this._cache;
    },

    _empty: function () {
      return {
        userId:          null,
        emotionalHistory: [],   // last 50 emotional states
        triggerFrequency: {},   // keyword → count
        categoryFrequency:{},   // category → count
        successfulMethods:[],   // interventions rated effective
        conversationCount: 0,
        totalMessages:     0,
        lastSeverity:      0,
        peakSeverity:      0,
        preferredPersona:  null,
        coachingStyle:     'balanced',
        lastActive:        null,
        recentTopics:      [],  // last 10 dominant categories
        progressNotes:     [],  // positive moments
        onboardingData:    null
      };
    },

    _save: function () {
      try {
        localStorage.setItem(MEMORY_KEY, JSON.stringify(this._cache));
      } catch (e) {}
    },

    // Record an emotional state from analysis
    recordState: function (analysisResult, userText) {
      var m = this._load();
      var now = new Date().toISOString();

      m.totalMessages++;
      m.lastActive = now;

      // Emotional history (cap at 50)
      m.emotionalHistory.push({
        ts:       now,
        sev:      analysisResult.severityScore,
        emo:      analysisResult.emotionalScore,
        cat:      analysisResult.dominantCategory,
        risk:     analysisResult.riskLevel,
        triggers: analysisResult.triggers.slice(0, 5)
      });
      if (m.emotionalHistory.length > 50) m.emotionalHistory.shift();

      // Trigger frequency
      analysisResult.triggers.forEach(function (t) {
        m.triggerFrequency[t] = (m.triggerFrequency[t] || 0) + 1;
      });

      // Category frequency
      var cat = analysisResult.dominantCategory;
      m.categoryFrequency[cat] = (m.categoryFrequency[cat] || 0) + 1;

      // Recent topics (cap 10)
      m.recentTopics.unshift(cat);
      if (m.recentTopics.length > 10) m.recentTopics.pop();

      // Severity tracking
      m.lastSeverity = analysisResult.severityScore;
      if (analysisResult.severityScore > m.peakSeverity) {
        m.peakSeverity = analysisResult.severityScore;
      }

      // Progress notes
      if (cat === 'progress') {
        m.progressNotes.push({ ts: now, text: userText.substring(0, 100) });
        if (m.progressNotes.length > 20) m.progressNotes.shift();
      }

      this._save();
    },

    // Record intervention effectiveness
    recordEffectiveness: function (interventionKey, rating) {
      var m = this._load();
      if (rating >= 3) {
        if (m.successfulMethods.indexOf(interventionKey) === -1) {
          m.successfulMethods.push(interventionKey);
        }
      }
      this._save();
    },

    // Increment conversation count
    newConversation: function () {
      var m = this._load();
      m.conversationCount++;
      this._save();
    },

    // Get contextual memory for response generation
    getContext: function () {
      var m = this._load();
      var h = m.emotionalHistory;

      // Trend: last 5 vs prior 5
      var trend = 'stable';
      if (h.length >= 10) {
        var recent = h.slice(-5).reduce(function (s, e) { return s + e.sev; }, 0) / 5;
        var prior  = h.slice(-10,-5).reduce(function (s, e) { return s + e.sev; }, 0) / 5;
        if (recent > prior + 1)      trend = 'worsening';
        else if (recent < prior - 1) trend = 'improving';
      }

      // Top triggers
      var topTriggers = Object.keys(m.triggerFrequency)
        .sort(function (a, b) { return m.triggerFrequency[b] - m.triggerFrequency[a]; })
        .slice(0, 5);

      // Top categories
      var topCategories = Object.keys(m.categoryFrequency)
        .sort(function (a, b) { return m.categoryFrequency[b] - m.categoryFrequency[a]; })
        .slice(0, 3);

      return {
        totalMessages:     m.totalMessages,
        conversationCount: m.conversationCount,
        trend:             trend,
        lastSeverity:      m.lastSeverity,
        peakSeverity:      m.peakSeverity,
        topTriggers:       topTriggers,
        topCategories:     topCategories,
        successfulMethods: m.successfulMethods,
        recentTopics:      m.recentTopics.slice(0, 5),
        progressNotes:     m.progressNotes.slice(-3),
        isReturningUser:   m.totalMessages > 3,
        coachingStyle:     m.coachingStyle,
        preferredPersona:  m.preferredPersona,
        lastActive:        m.lastActive
      };
    },

    // Set coaching preferences
    setPreference: function (key, value) {
      var m = this._load();
      m[key] = value;
      this._save();
    },

    // Clear memory (on logout)
    clear: function () {
      this._cache = this._empty();
      try { localStorage.removeItem(MEMORY_KEY); } catch (e) {}
    }
  };

  // ============================================================
  // SECTION 7 — PATTERN TRACKER
  // Detects recurring behavioral/emotional patterns
  // ============================================================
  var PatternTracker = {
    detect: function (memoryContext) {
      var patterns = [];
      var cats = memoryContext.topCategories;
      var trend = memoryContext.trend;
      var msgs = memoryContext.totalMessages;

      // Recurring anxiety pattern
      if (cats[0] === 'anxiety' && (memoryContext.categoryFrequency || {}).anxiety >= 3) {
        patterns.push({
          key: 'recurring_anxiety',
          label: 'Recurring Anxiety Pattern',
          description: 'Anxiety is your most frequently discussed topic.',
          intervention: 'cbt_worry_schedule',
          severity: 'moderate'
        });
      }

      // Worsening trend
      if (trend === 'worsening') {
        patterns.push({
          key: 'worsening_trend',
          label: 'Worsening Emotional Trend',
          description: 'Your recent sessions show increasing distress scores.',
          intervention: 'priority_triage',
          severity: 'high'
        });
      }

      // Sleep-anxiety co-occurrence
      if (cats.indexOf('sleep') !== -1 && cats.indexOf('anxiety') !== -1) {
        patterns.push({
          key: 'sleep_anxiety_loop',
          label: 'Sleep-Anxiety Loop',
          description: 'Sleep and anxiety are repeatedly appearing together — a classic hyperarousal loop.',
          intervention: 'evening_deactivation',
          severity: 'moderate'
        });
      }

      // Burnout pattern
      if (cats[0] === 'burnout' || (memoryContext.categoryFrequency || {}).burnout >= 2) {
        patterns.push({
          key: 'burnout_risk',
          label: 'Burnout Risk Pattern',
          description: 'Exhaustion and depletion are recurring themes in your sessions.',
          intervention: 'recovery_protocol',
          severity: 'moderate'
        });
      }

      // Cognitive overload loop
      if ((memoryContext.categoryFrequency || {}).cognitive >= 3) {
        patterns.push({
          key: 'cognitive_overload',
          label: 'Cognitive Overload Pattern',
          description: 'Overthinking and racing thoughts appear frequently in your conversations.',
          intervention: 'thought_defusion',
          severity: 'moderate'
        });
      }

      // Progress pattern (positive)
      if (trend === 'improving' && msgs > 5) {
        patterns.push({
          key: 'positive_trajectory',
          label: 'Positive Recovery Trajectory',
          description: 'Your recent sessions show measurably reduced distress. Keep going.',
          intervention: 'progress_reinforce',
          severity: 'low'
        });
      }

      return patterns;
    }
  };

  // ============================================================
  // SECTION 8 — PERSONA SELECTOR
  // ============================================================
  var PersonaSelector = {
    select: function (analysisResult, memoryContext) {
      // Crisis override — always calm therapist
      if (analysisResult.riskLevel === 'crisis') return 'calm_therapist';

      // Returning user with known preference
      if (memoryContext.preferredPersona && memoryContext.totalMessages > 10) {
        return memoryContext.preferredPersona;
      }

      // Use dominant persona from semantic analysis
      return analysisResult.dominantPersona || 'cbt_coach';
    }
  };

  // ============================================================
  // SECTION 9 — RESPONSE GUARD (repetition prevention)
  // ============================================================
  var ResponseGuard = {
    _used: [],

    hasUsed: function (interventionKey) {
      return this._used.indexOf(interventionKey) !== -1;
    },

    markUsed: function (interventionKey) {
      if (this._used.indexOf(interventionKey) === -1) {
        this._used.push(interventionKey);
      }
      // Keep last 8 only
      if (this._used.length > 8) this._used.shift();
    },

    // Pick a non-repeated intervention from ranked list
    pickIntervention: function (primaryKey, analysisResult) {
      if (!this.hasUsed(primaryKey)) {
        this.markUsed(primaryKey);
        return primaryKey;
      }
      // Pick next-best from intervention weights
      var weights = analysisResult.interventionWeights || {};
      var ranked = Object.keys(weights).sort(function (a, b) { return weights[b] - weights[a]; });
      for (var i = 0; i < ranked.length; i++) {
        if (!this.hasUsed(ranked[i])) {
          this.markUsed(ranked[i]);
          return ranked[i];
        }
      }
      // Fallback: use primary regardless
      return primaryKey;
    },

    reset: function () { this._used = []; }
  };

  // ============================================================
  // SECTION 10 — RESPONSE SYNTHESIZER
  // The core response composer. Assembles all intelligence signals
  // into a coherent, empathetic, non-repetitive response.
  // ============================================================
  var ResponseSynthesizer = {

    _pick: function (arr) {
      return arr[Math.floor(Math.random() * arr.length)];
    },

    // Generate a memory-aware personalization note
    _memoryNote: function (ctx) {
      if (!ctx.isReturningUser) return '';
      var lines = [];

      if (ctx.trend === 'improving') {
        lines.push('<div style="padding:10px 14px;background:rgba(39,174,96,0.08);border-left:3px solid #27ae60;border-radius:6px;font-size:0.82rem;margin-bottom:12px">📈 <strong>I\'ve noticed:</strong> Your recent sessions show a positive trend — your distress scores have been lower. That\'s real progress.</div>');
      } else if (ctx.trend === 'worsening') {
        lines.push('<div style="padding:10px 14px;background:rgba(231,76,60,0.08);border-left:3px solid #e74c3c;border-radius:6px;font-size:0.82rem;margin-bottom:12px">⚠️ <strong>Pattern noticed:</strong> This is the ' + ctx.totalMessages + 'th time we\'ve worked on this together. The pattern is consistent — let\'s be more systematic today.</div>');
      }

      if (ctx.successfulMethods.length > 0) {
        var method = INTERVENTIONS[ctx.successfulMethods[0]];
        if (method) {
          lines.push('<div style="padding:10px 14px;background:rgba(212,175,55,0.06);border-left:3px solid rgba(212,175,55,0.4);border-radius:6px;font-size:0.82rem;margin-bottom:12px">💡 <strong>From your history:</strong> ' + method.title + ' has worked well for you before. Worth returning to.</div>');
        }
      }

      if (ctx.topTriggers.length > 0) {
        lines.push('<div style="padding:10px 14px;background:rgba(155,89,182,0.08);border-left:3px solid rgba(155,89,182,0.4);border-radius:6px;font-size:0.82rem;margin-bottom:12px">🔍 <strong>Your pattern:</strong> ' + ctx.topTriggers.slice(0, 3).join(', ') + ' — these are recurring themes in your sessions. We\'re building a targeted approach around them.</div>');
      }

      return lines.join('');
    },

    // Render intervention as HTML card
    _renderIntervention: function (key) {
      var iv = INTERVENTIONS[key];
      if (!iv) return '';
      return '<div style="margin-top:16px;background:rgba(255,255,255,0.03);border:1px solid rgba(212,175,55,0.15);border-radius:12px;padding:16px">'
        + '<div style="display:flex;align-items:center;gap:10px;margin-bottom:12px">'
        + '<span style="font-size:1.3rem">' + iv.icon + '</span>'
        + '<div><div style="font-weight:700;font-size:0.9rem">' + iv.title + '</div>'
        + '<div style="font-size:0.75rem;color:var(--muted,#888)">⏱ ' + iv.duration + '</div></div>'
        + '</div>'
        + '<ol style="margin:0;padding-left:18px;line-height:1.8;font-size:0.84rem">'
        + iv.steps.map(function (s) { return '<li>' + s + '</li>'; }).join('')
        + '</ol>'
        + '<div style="margin-top:12px;padding:10px;background:rgba(255,255,255,0.03);border-radius:8px;font-size:0.78rem;color:var(--muted,#888)">'
        + '<strong>Why this works:</strong> ' + iv.cbtNote + '</div></div>';
    },

    // Render persona badge
    _renderPersonaBadge: function (personaKey) {
      var p = PERSONAS[personaKey];
      if (!p) return '';
      return '<div style="display:inline-flex;align-items:center;gap:6px;padding:4px 10px;background:rgba(212,175,55,0.08);border:1px solid rgba(212,175,55,0.2);border-radius:20px;font-size:0.73rem;color:var(--muted,#888);margin-bottom:12px">'
        + p.icon + ' ' + p.label + '</div>';
    },

    // Render emotional state badge
    _renderStateBadge: function (classification) {
      return '<div style="display:inline-flex;align-items:center;gap:6px;padding:4px 10px;background:rgba(255,255,255,0.04);border-radius:20px;font-size:0.73rem;margin-bottom:8px">'
        + '<span>' + classification.emotionalIcon + '</span>'
        + '<span style="color:' + classification.emotionalColor + ';font-weight:600">' + classification.emotionalLabel + '</span>'
        + '<span style="color:var(--muted,#888)">· Severity ' + classification.severityScore + '/10</span>'
        + '</div>';
    },

    // Render progress bar
    _progressBar: function (value, color) {
      color = color || 'var(--gold,#D4AF37)';
      return '<div style="background:rgba(255,255,255,0.06);border-radius:6px;overflow:hidden;height:6px;margin:4px 0">'
        + '<div style="width:' + value + '%;background:' + color + ';height:6px;border-radius:6px;transition:width 0.8s ease"></div>'
        + '</div>';
    },

    /**
     * MAIN SYNTHESIS FUNCTION
     * Assembles the full response from all intelligence signals.
     */
    synthesize: function (userText, analysisResult, classification, memoryContext, personaKey, interventionKey) {
      var persona = PERSONAS[personaKey] || PERSONAS.cbt_coach;
      var intervention = INTERVENTIONS[interventionKey];
      var patterns = PatternTracker.detect(memoryContext);
      var self = this;

      var html = '<div style="font-size:0.85rem;line-height:1.75">';

      // ── 1. Persona badge ───────────────────────────────────
      html += self._renderPersonaBadge(personaKey);

      // ── 2. Emotional state badge ───────────────────────────
      html += self._renderStateBadge(classification);

      // ── 3. Opener (persona-matched) ────────────────────────
      html += '<div style="margin:10px 0 14px">' + self._pick(persona.openers) + '</div>';

      // ── 4. Memory-aware personalization note ───────────────
      html += self._memoryNote(memoryContext);

      // ── 5. Detected pattern note ──────────────────────────
      if (analysisResult.triggers.length > 0) {
        html += '<div style="margin-bottom:14px">'
          + self._pick(persona.bridges) + ' <strong>'
          + (intervention ? intervention.title : 'a targeted approach')
          + '</strong> — specifically designed for '
          + classification.emotionalLabel.toLowerCase() + '.'
          + '</div>';
      }

      // ── 6. Intervention card ───────────────────────────────
      if (intervention) {
        html += self._renderIntervention(interventionKey);
      }

      // ── 7. Pattern insights (if recurring) ────────────────
      if (patterns.length > 0 && memoryContext.totalMessages > 3) {
        var p = patterns[0];
        html += '<div style="margin-top:14px;padding:12px 14px;background:rgba(52,73,94,0.3);border-radius:10px;font-size:0.82rem">'
          + '<strong>🔍 Pattern Detected: ' + p.label + '</strong><br>'
          + '<span style="color:var(--muted,#888)">' + p.description + '</span></div>';
      }

      // ── 8. Recovery metrics ────────────────────────────────
      if (memoryContext.totalMessages > 1) {
        var stabilityPct = Math.max(10, 100 - (analysisResult.severityScore * 9));
        var trendColor = memoryContext.trend === 'improving' ? '#27ae60'
                       : memoryContext.trend === 'worsening' ? '#e74c3c' : '#f39c12';
        html += '<div style="margin-top:14px;padding:12px 14px;background:rgba(255,255,255,0.03);border-radius:10px">'
          + '<div style="font-size:0.73rem;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:var(--muted,#888);margin-bottom:8px">Recovery Signals</div>'
          + '<div style="display:flex;justify-content:space-between;font-size:0.78rem;margin-bottom:4px">'
          + '<span>Nervous System Stability</span><span>' + stabilityPct + '%</span></div>'
          + self._progressBar(stabilityPct)
          + '<div style="margin-top:8px;font-size:0.78rem;color:' + trendColor + '">'
          + (memoryContext.trend === 'improving' ? '↑ Improving trend across ' + memoryContext.totalMessages + ' sessions'
           : memoryContext.trend === 'worsening' ? '↓ Pattern escalating — increased support recommended'
           : '→ Stable · Session ' + memoryContext.totalMessages)
          + '</div></div>';
      }

      // ── 9. Closer (persona-matched) ────────────────────────
      html += '<div style="margin-top:14px;font-style:italic;color:var(--muted,#888);font-size:0.82rem">'
        + self._pick(persona.closers) + '</div>';

      // ── 10. Effectiveness feedback ─────────────────────────
      html += '<div style="margin-top:14px;display:flex;align-items:center;gap:8px;flex-wrap:wrap">'
        + '<span style="font-size:0.75rem;color:var(--muted,#888)">Was this helpful?</span>'
        + [1,2,3,4,5].map(function (n) {
            return '<button onclick="AC_IE.recordFeedback(\'' + interventionKey + '\',' + n + ',this)" '
              + 'style="background:none;border:1px solid rgba(255,255,255,0.12);border-radius:6px;color:var(--muted,#888);'
              + 'padding:3px 8px;font-size:0.75rem;cursor:pointer;transition:all 0.2s">'
              + n + '★</button>';
          }).join('')
        + '</div>';

      html += '</div>';
      return html;
    },

    // Crisis-only response (bypasses normal flow)
    synthesizeCrisis: function () {
      var iv = INTERVENTIONS.crisis_protocol;
      return '<div style="font-size:0.85rem;line-height:1.75">'
        + '<div style="padding:14px;background:rgba(255,68,68,0.08);border:1px solid rgba(255,68,68,0.25);border-radius:10px;margin-bottom:14px">'
        + '<strong>💙 I\'m here with you right now.</strong></div>'
        + '<div style="margin-bottom:14px">What you\'ve shared matters. Please reach out to someone immediately.</div>'
        + '<div style="background:rgba(255,255,255,0.03);border-radius:12px;padding:16px">'
        + '<div style="font-weight:700;margin-bottom:10px">' + iv.icon + ' ' + iv.title + '</div>'
        + '<ul style="margin:0;padding-left:18px;line-height:2;font-size:0.9rem">'
        + iv.steps.map(function (s) { return '<li>' + s + '</li>'; }).join('')
        + '</ul></div>'
        + '<div style="margin-top:14px;color:var(--muted,#888);font-size:0.82rem">'
        + iv.cbtNote + '</div></div>';
    }
  };

  // ============================================================
  // SECTION 11 — DECISION LOGGER
  // Logs every AI decision for transparency + analytics
  // ============================================================
  var DecisionLogger = {
    _log: [],

    record: function (entry) {
      entry.ts = new Date().toISOString();
      this._log.push(entry);
      if (this._log.length > 100) this._log.shift();
      console.log('[AC_IE] Decision:', JSON.stringify({
        emotion:      entry.emotionLabel,
        severity:     entry.severityScore,
        risk:         entry.riskLevel,
        persona:      entry.persona,
        intervention: entry.intervention,
        confidence:   entry.confidenceScore
      }));
    },

    getLast: function (n) {
      return this._log.slice(-( n || 10));
    }
  };

  // ============================================================
  // SECTION 12 — ADAPTIVE LEARNER
  // Adjusts preferences based on feedback and engagement
  // ============================================================
  var AdaptiveLearner = {
    recordFeedback: function (interventionKey, rating, personaKey) {
      MemoryEngine.recordEffectiveness(interventionKey, rating);
      if (rating >= 4 && personaKey) {
        MemoryEngine.setPreference('preferredPersona', personaKey);
      }
      console.log('[AC_IE] Feedback recorded — intervention:', interventionKey, 'rating:', rating);
    }
  };

  // ============================================================
  // SECTION 13 — MAIN INTELLIGENCE ENGINE
  // Orchestrates all modules into a single pipeline
  // ============================================================
  var IntelligenceEngine = {

    // Last decision cache (for feedback recording)
    _lastDecision: null,

    /**
     * PRIMARY ENTRY POINT
     * processInput(userText) → HTML response string
     */
    processInput: function (userText) {
      // 1. Semantic analysis
      var analysis = SemanticAnalyzer.analyze(userText);

      // 2. Emotion classification
      var classification = EmotionClassifier.classify(analysis);

      // 3. Record to memory
      MemoryEngine.recordState(analysis, userText);

      // 4. Get memory context
      var ctx = MemoryEngine.getContext();

      // 5. Crisis override — skip normal pipeline
      if (analysis.riskLevel === 'crisis') {
        DecisionLogger.record({
          emotionLabel:    classification.emotionalLabel,
          severityScore:   analysis.severityScore,
          riskLevel:       'crisis',
          persona:         'calm_therapist',
          intervention:    'crisis_protocol',
          confidenceScore: 1.0
        });
        return ResponseSynthesizer.synthesizeCrisis();
      }

      // 6. Select persona
      var persona = PersonaSelector.select(analysis, ctx);

      // 7. Select intervention (with repetition guard)
      var intervention = ResponseGuard.pickIntervention(
        analysis.dominantIntervention, analysis
      );

      // 8. Log decision
      var confidenceScore = classification.confidenceScore;
      DecisionLogger.record({
        emotionLabel:    classification.emotionalLabel,
        severityScore:   analysis.severityScore,
        riskLevel:       analysis.riskLevel,
        persona:         persona,
        intervention:    intervention,
        confidenceScore: confidenceScore
      });

      // 9. Cache last decision
      this._lastDecision = {
        persona:         persona,
        intervention:    intervention,
        analysis:        analysis,
        classification:  classification
      };

      // 10. Synthesize response
      return ResponseSynthesizer.synthesize(
        userText, analysis, classification, ctx, persona, intervention
      );
    },

    /**
     * FALLBACK — generates a response when no triggers are detected
     */
    generateGeneralResponse: function (userText, messageCount) {
      var ctx = MemoryEngine.getContext();

      var generalOpeners = [
        'I hear you. Tell me more about what\'s going on.',
        'Thanks for sharing that. What feels most pressing for you right now?',
        'I\'m here. What would be most helpful to explore together?',
        'Understood. Let\'s work through this together.',
        'What\'s the biggest thing on your mind right now?'
      ];

      var returnUserNote = ctx.isReturningUser
        ? '<div style="padding:8px 12px;background:rgba(212,175,55,0.06);border-radius:8px;font-size:0.8rem;margin-bottom:10px;color:var(--muted,#888)">Session ' + (ctx.conversationCount + 1) + ' · ' + ctx.totalMessages + ' messages in your history</div>'
        : '';

      return '<div style="font-size:0.85rem;line-height:1.75">'
        + returnUserNote
        + '<div style="margin-bottom:12px">' + generalOpeners[messageCount % generalOpeners.length] + '</div>'
        + '<div style="font-size:0.82rem;color:var(--muted,#888)">You can describe how you\'re feeling, what\'s worrying you, or what you\'d like support with. I\'ll tailor my response to you specifically.</div>'
        + '</div>';
    }
  };

  // ============================================================
  // SECTION 14 — PUBLIC API
  // window.AC_IE — accessible by the coach UI and phase scripts
  // ============================================================
  global.AC_IE = {
    // Core
    processInput:      function (text) { return IntelligenceEngine.processInput(text); },
    generalResponse:   function (text, n) { return IntelligenceEngine.generateGeneralResponse(text, n || 0); },

    // Analysis utilities
    analyze:           function (text) { return SemanticAnalyzer.analyze(text); },
    classify:          function (text) { return EmotionClassifier.classify(SemanticAnalyzer.analyze(text)); },
    quickSeverity:     function (text) { return SemanticAnalyzer.quickScore(text); },

    // Memory
    memory:            MemoryEngine,
    getContext:        function ()     { return MemoryEngine.getContext(); },
    newConversation:   function ()     { MemoryEngine.newConversation(); ResponseGuard.reset(); },

    // Feedback (called from response HTML buttons)
    recordFeedback: function (interventionKey, rating, btn) {
      var lastDecision = IntelligenceEngine._lastDecision;
      AdaptiveLearner.recordFeedback(interventionKey, rating, lastDecision && lastDecision.persona);
      // Update button UI
      if (btn) {
        var parent = btn.parentNode;
        if (parent) {
          parent.innerHTML = '<span style="font-size:0.75rem;color:var(--gold,#D4AF37)">✓ Feedback recorded — thank you</span>';
        }
      }
    },

    // Decision logs
    getDecisionLog:    function (n) { return DecisionLogger.getLast(n); },

    // Pattern detection
    detectPatterns:    function () { return PatternTracker.detect(MemoryEngine.getContext()); },

    // Intervention library access
    getIntervention:   function (key) { return INTERVENTIONS[key] || null; },
    getAllInterventions: function ()   { return INTERVENTIONS; },

    // Reset (logout)
    reset: function () {
      MemoryEngine.clear();
      ResponseGuard.reset();
      IntelligenceEngine._lastDecision = null;
      console.log('[AC_IE] Engine reset');
    },

    // Version
    version: '1.0.0'
  };

  console.log('[AC_IE] Intelligence Engine v1.0 initialized');

})(window);
