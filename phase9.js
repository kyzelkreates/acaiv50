/**
 * AnxietyCore — phase9.js
 * AI Orchestration + Automation + Ecosystem Expansion (restored)
 *
 * Adds:
 *   1. AI orchestration layer — wraps sendMessage with topic detection,
 *      personalization signals, contextual quick replies
 *   2. Smart intervention engine — rules-based re-engagement cards on dashboard
 *   3. Recovery Intelligence Panel on dashboard
 *   4. Wellness Journeys screen (#journeys)
 *   5. Recovery Timeline screen (#timeline)
 *   6. Content Discovery screen (#discover) — search + topic chips + integrations
 *   7. Admin: Automation Center tab + AI Observability tab
 *   8. Consent settings injection (settings screen)
 *   9. Nav: Journeys + Discover links
 */
(function (global) {
  'use strict';

  var _bootAttempts = 0;
  function _depsReady() {
    return typeof global.AnxietyCoreData !== 'undefined'
      && typeof global.AnxietyCoreData.buildOrchestrationContext === 'function';
  }
  var D;

  // ─────────────────────────────────────────────────────────────────────────
  // HELPERS
  // ─────────────────────────────────────────────────────────────────────────
  function _uid()  { return global.currentSupabaseUser && global.currentSupabaseUser.id; }
  function _role() { return (global.currentSupabaseUser && global.currentSupabaseUser.role) || 'user'; }

  function _toast(msg, color) {
    var el = document.getElementById('p6Toast') || document.getElementById('p7Toast');
    if (!el) return;
    if (color) el.style.borderColor = color;
    el.textContent = msg;
    el.style.opacity = '1'; el.style.transform = 'translateX(-50%) translateY(0)';
    setTimeout(function(){ el.style.opacity='0'; el.style.transform='translateX(-50%) translateY(20px)'; }, 3500);
  }

  function _spin() {
    return '<div style="display:flex;align-items:center;gap:10px;padding:24px 0;color:rgba(255,255,255,0.3);font-size:0.82rem">'
      + '<div style="width:14px;height:14px;border:2px solid rgba(212,175,55,0.15);border-top-color:#D4AF37;border-radius:50%;animation:p6spin 0.7s linear infinite"></div>Loading…</div>';
  }

  function _gHdr(t) {
    return '<div style="font-size:0.65rem;font-weight:800;letter-spacing:2.5px;text-transform:uppercase;color:rgba(212,175,55,0.55);margin:18px 0 10px;padding-bottom:6px;border-bottom:1px solid rgba(212,175,55,0.08)">' + t + '</div>';
  }

  function _card(html, extra) {
    return '<div style="background:rgba(255,255,255,0.022);border:1px solid rgba(255,255,255,0.06);border-radius:14px;padding:18px;margin-bottom:14px;' + (extra||'') + '">' + html + '</div>';
  }

  function _kpi(val, label, sub, color) {
    return '<div style="background:rgba(255,255,255,0.02);border:1px solid rgba(255,255,255,0.05);border-radius:12px;padding:14px;text-align:center">'
      + '<div style="font-size:1.35rem;font-weight:800;color:' + (color||'#D4AF37') + '">' + val + '</div>'
      + '<div style="font-size:0.7rem;font-weight:700;color:rgba(255,255,255,0.45);margin-top:4px">' + label + '</div>'
      + (sub ? '<div style="font-size:0.63rem;color:rgba(255,255,255,0.22);margin-top:2px">' + sub + '</div>' : '')
      + '</div>';
  }

  function _pbar(pct, color) {
    return '<div style="background:rgba(255,255,255,0.05);border-radius:99px;height:5px;overflow:hidden;margin-top:5px">'
      + '<div style="width:' + Math.min(100,pct) + '%;height:100%;background:' + (color||'#D4AF37') + ';border-radius:99px;transition:width 0.6s ease"></div></div>';
  }

  function _esc(s) {
    return String(s||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  }

  function _timeAgo(ts) {
    if (!ts) return 'Never';
    var d=(Date.now()-new Date(ts).getTime())/1000;
    if(d<60)return'just now';if(d<3600)return Math.floor(d/60)+'m ago';
    if(d<86400)return Math.floor(d/3600)+'h ago';if(d<604800)return Math.floor(d/86400)+'d ago';
    return new Date(ts).toLocaleDateString('en-GB',{day:'numeric',month:'short'});
  }

  // ─────────────────────────────────────────────────────────────────────────
  // 1. AI ORCHESTRATION LAYER
  // ─────────────────────────────────────────────────────────────────────────
  var _sessionMsgCount  = 0, _sessionStart = Date.now();
  var _sessionTopics    = [], _sessionRespMs = [];
  var _lastCtx = null, _lastCtxTime = 0, _lastCtxUid = null;

  var TOPIC_MAP = {
    anxiety:    ['anxious','anxiety','worry','nervous','fear','dread'],
    panic:      ['panic','attack','heart racing','dizzy','cant breathe','chest tight'],
    sleep:      ['sleep','insomnia','wake','3am','night','tired','exhausted'],
    burnout:    ['burnout','drained','overwhelm','cant cope'],
    breathing:  ['breath','breathe','box breath','inhale','exhale'],
    social:     ['social','people','crowd','embarrass','judged','shame'],
    cbt:        ['thought','cognitive','reframe','belief','thinking pattern'],
    resilience: ['resilient','strength','cope','recovery','bounce back'],
    confidence: ['confident','self trust','worth','doubt','self esteem'],
    nervous_sys:['nervous system','regulate','fight or flight','trigger']
  };

  function _detectTopics(msg) {
    var lower = msg.toLowerCase(), found = [];
    Object.keys(TOPIC_MAP).forEach(function(t) {
      if (TOPIC_MAP[t].some(function(kw){ return lower.includes(kw); })) found.push(t);
    });
    return found;
  }

  async function _getCtx(uid) {
    var now = Date.now();
    if (_lastCtx && _lastCtxUid===uid && (now-_lastCtxTime)<300000) return _lastCtx;
    try {
      var ctx = await D.buildOrchestrationContext(uid);
      if (ctx) { _lastCtx=ctx; _lastCtxTime=now; _lastCtxUid=uid; }
      return ctx;
    } catch(e) { return null; }
  }

  function _patchSendMessageP9() {
    var _orig = global.sendMessage;
    if (typeof _orig !== 'function' || global._p9Patched) return;
    global._p9Patched = true;
    global.sendMessage = function () {
      var inputEl = document.getElementById('chatInput');
      var userMsg = inputEl ? inputEl.value.trim() : '';
      var t0      = Date.now();
      _orig.apply(this, arguments);
      var uid = _uid();
      if (!uid || !userMsg) return;
      _sessionMsgCount++;
      var topics = _detectTopics(userMsg);
      topics.forEach(function(t) {
        D.recordSignal(uid, 'topic_affinity', t, 0.2);
        if (!_sessionTopics.includes(t)) _sessionTopics.push(t);
      });
      var hour = new Date().getHours();
      D.recordSignal(uid, 'time_of_day', hour<12?'morning':hour<17?'afternoon':'evening', 0.1);
      setTimeout(async function () {
        _sessionRespMs.push(Date.now()-t0);
        if (_sessionMsgCount%3===0) await _enrichCoachResp(uid, topics);
        if (_sessionMsgCount%5===0) {
          var avgMs = Math.round(_sessionRespMs.reduce(function(a,b){return a+b;},0)/_sessionRespMs.length);
          D.logAISession(uid, String(_sessionStart), _sessionMsgCount, avgMs, false, _sessionTopics.length, _sessionTopics.slice(0,5), _calcEngagement());
        }
      }, 1900);
    };
  }

  function _calcEngagement() {
    return Math.min(100, Math.min(60,_sessionMsgCount*8)+Math.min(25,_sessionTopics.length*5)+Math.min(15,Math.floor((Date.now()-_sessionStart)/60000)));
  }

  async function _enrichCoachResp(uid, topics) {
    var ctx = await _getCtx(uid);
    if (!ctx) return;
    _injectContextualReplies(ctx, topics);
    if (ctx.moodTrend==='declining' && ctx.recentAvg>=6.5 && !document.getElementById('p9BreathCard')) {
      var chat = document.getElementById('chatWindow');
      if (chat) {
        var div = document.createElement('div');
        div.id='p9BreathCard'; div.className='msg ai';
        div.innerHTML='💙 <strong>Quick reset:</strong> Try box breathing — inhale 4 counts, hold 4, exhale 4, hold 4. Your nervous system responds in 90 seconds. <span style="color:rgba(212,175,55,0.7);cursor:pointer" onclick="this.parentElement.remove()">✕</span>';
        chat.appendChild(div); chat.scrollTop=chat.scrollHeight;
        setTimeout(function(){ if(div.parentNode) div.remove(); }, 30000);
      }
    }
  }

  function _injectContextualReplies(ctx, topics) {
    var qr = document.getElementById('quickReplies');
    if (!qr) return;
    var replies = [];
    if (topics.includes('breathing')||topics.includes('anxiety')||ctx.recentAvg>=7)
      replies.push({text:'Show me a breathing technique',action:"p9CoachTopic('breathing')"});
    if (topics.includes('sleep'))
      replies.push({text:'Help me with sleep anxiety',action:"p9CoachTopic('sleep')"});
    if (ctx.moodTrend==='declining')
      replies.push({text:'Why am I feeling worse?',action:"p9CoachTopic('cbt')"});
    if (ctx.journeys&&ctx.journeys.length)
      replies.push({text:'Check my journey progress',action:"showScreen('journeys')"});
    if (!replies.length) replies.push({text:'Suggest my next lesson',action:"p9CoachTopic('recommend')"});
    qr.querySelectorAll('[data-p9]').forEach(function(b){b.remove();});
    replies.slice(0,2).forEach(function(r){
      var btn=document.createElement('button');
      btn.className='quick-reply'; btn.setAttribute('data-p9','1'); btn.textContent=r.text;
      btn.onclick=function(){var i=document.getElementById('chatInput');if(i){i.value=r.text;global.sendMessage&&global.sendMessage();}};
      qr.appendChild(btn);
    });
    qr.style.display='flex';
  }

  global.p9CoachTopic = function (topicId) {
    var PROMPTS = {
      breathing:  'Can you teach me a breathing technique I can use right now?',
      anxiety:    'Can you explain what happens in my body during anxiety?',
      sleep:      'My anxiety is affecting my sleep. What should I do?',
      burnout:    'I think I might be burnt out. How do I recover?',
      social:     'I struggle with social anxiety. Can you help?',
      panic:      'I keep having panic attacks. What can I do to stop them?',
      cbt:        'Can you walk me through a CBT technique for my anxious thoughts?',
      resilience: 'How do I build more resilience against anxiety?',
      confidence: 'My anxiety is destroying my confidence. What can I do?',
      recommend:  'Based on my progress, what lesson should I do next?',
      nervous_sys:'Help me understand my nervous system and how to regulate it.'
    };
    var prompt = PROMPTS[topicId] || ('Tell me about ' + topicId);
    if (typeof global.showScreen === 'function') global.showScreen('coach');
    setTimeout(function(){ var i=document.getElementById('chatInput'); if(i){i.value=prompt; global.sendMessage&&global.sendMessage();} }, 400);
  };

  // ─────────────────────────────────────────────────────────────────────────
  // 2. SMART INTERVENTION ENGINE
  // ─────────────────────────────────────────────────────────────────────────
  var _interventionChecked = false;

  async function _runInterventions() {
    if (_interventionChecked) return;
    var uid = _uid();
    if (!uid) return;
    _interventionChecked = true;
    var ctx = await _getCtx(uid);
    if (!ctx) return;
    var rules = await D.getAutomationRules(true);
    if (!rules.length) return;
    var globalKey = 'ac_li_' + uid;
    if ((Date.now()-parseInt(localStorage.getItem(globalKey)||'0'))<6*3600000) return;
    var fired = null;
    for (var i=0;i<rules.length;i++) {
      if (!rules[i].active) continue;
      if (_evalRule(rules[i],ctx)) { fired=rules[i]; break; }
    }
    if (!fired) return;
    var ruleKey = 'ac_lr_' + fired.id;
    if ((Date.now()-parseInt(localStorage.getItem(ruleKey)||'0'))<(fired.cooldown_hours||24)*3600000) return;
    var msg = (fired.action_payload&&fired.action_payload.message)||'How are you doing today?';
    _showInterventionCard(msg, fired.rule_type);
    localStorage.setItem(globalKey, String(Date.now()));
    localStorage.setItem(ruleKey, String(Date.now()));
    D.logIntervention(uid, fired.id, fired.trigger_event, fired.action_type, { message:msg });
  }

  function _evalRule(rule, ctx) {
    var c = rule.condition_json||{};
    switch (rule.trigger_event) {
      case 'mood_decline':       return ctx.moodTrend==='declining' && ctx.recentAvg>=(c.threshold||7);
      case 'inactivity_3d':      return ctx.daysInactive>=(c.days_inactive||3) && !!(ctx.stats&&ctx.stats.lessons_completed>=1);
      case 'streak_lost':        return !!(ctx.stats&&ctx.stats.current_streak===0&&ctx.stats.longest_streak>=(c.streak_was_gte||3));
      case 'burnout_risk':       return ctx.riskScore>=(c.risk_score_gte||70);
      case 'ai_inactive_2d':     return ctx.daysInactive>=(c.days_no_ai||2)&&!!(ctx.stats&&ctx.stats.ai_message_count>=(c.min_ai_messages||3));
      case 'onboarding_stalled': return !!(ctx.stats&&ctx.stats.lessons_completed===0&&ctx.daysInactive>=1);
      default: return false;
    }
  }

  function _showInterventionCard(message, ruleType) {
    var wrap = document.querySelector('#dashboard .dash-wrap');
    if (!wrap||document.getElementById('p9IntCard')) return;
    var S={intervention:{c:'#22d3a0',i:'💚',bg:'rgba(34,211,160,0.04)',b:'rgba(34,211,160,0.15)'},engagement:{c:'#D4AF37',i:'💛',bg:'rgba(212,175,55,0.04)',b:'rgba(212,175,55,0.15)'},streak:{c:'#9d5cff',i:'🔥',bg:'rgba(124,58,237,0.04)',b:'rgba(124,58,237,0.12)'},onboarding:{c:'#D4AF37',i:'🌱',bg:'rgba(212,175,55,0.04)',b:'rgba(212,175,55,0.15)'}};
    var s=S[ruleType]||S.engagement;
    var card=document.createElement('div'); card.id='p9IntCard';
    card.innerHTML='<div style="background:'+s.bg+';border:1px solid '+s.b+';border-radius:14px;padding:16px 18px;margin-bottom:14px;display:flex;gap:12px;animation:p6screenIn 0.3s ease">'
      +'<div style="font-size:1.2rem;flex-shrink:0;margin-top:2px">'+s.i+'</div>'
      +'<div style="flex:1"><div style="font-size:0.88rem;line-height:1.6;margin-bottom:10px">'+_esc(message)+'</div>'
      +'<div style="display:flex;gap:8px;flex-wrap:wrap">'
      +'<button onclick="showScreen(\'coach\')" style="background:rgba(255,255,255,0.06);border:1px solid rgba(255,255,255,0.1);border-radius:8px;padding:6px 14px;font-size:0.78rem;font-weight:600;cursor:pointer;font-family:inherit">🧠 Talk to Coach</button>'
      +'<button onclick="showScreen(\'checkin\')" style="background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.08);border-radius:8px;color:rgba(255,255,255,0.6);padding:6px 12px;font-size:0.78rem;cursor:pointer;font-family:inherit">✅ Check In</button>'
      +'<button onclick="document.getElementById(\'p9IntCard\').remove()" style="background:transparent;border:none;color:rgba(255,255,255,0.2);padding:6px 8px;font-size:0.75rem;cursor:pointer;font-family:inherit">✕</button>'
      +'</div></div></div>';
    wrap.insertBefore(card, wrap.firstChild);
  }

  // ─────────────────────────────────────────────────────────────────────────
  // 3. RECOVERY INTELLIGENCE PANEL (dashboard)
  // ─────────────────────────────────────────────────────────────────────────
  async function _injectRIPanel() {
    var uid = _uid();
    if (!uid) return;
    var wrap = document.querySelector('#dashboard .dash-wrap');
    if (!wrap||document.getElementById('p9RIPanel')) return;
    var ctx = await _getCtx(uid);
    if (!ctx) return;
    var ec=ctx.engagementScore, rc=ctx.riskScore, tr=ctx.moodTrend;
    var ec_c=ec>=70?'#22d3a0':ec>=40?'#D4AF37':'#f97316';
    var tr_c=tr==='improving'?'#22d3a0':tr==='declining'?'#f97316':'#D4AF37';
    var tr_l=tr==='improving'?'↓ Improving':tr==='declining'?'↑ Elevated':'→ Stable';
    var insight=_insight(ctx), ns=_nextStep(ctx);
    var panel=document.createElement('div'); panel.id='p9RIPanel';
    panel.innerHTML='<div style="background:rgba(124,58,237,0.03);border:1px solid rgba(124,58,237,0.1);border-radius:14px;padding:16px 18px;margin-bottom:14px">'
      +'<div style="font-size:0.65rem;font-weight:800;letter-spacing:2px;text-transform:uppercase;color:rgba(124,58,237,0.6);margin-bottom:12px">Recovery Intelligence</div>'
      +'<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-bottom:14px">'
      +_kpi(ec,'Engagement','score /100',ec_c)+_kpi(tr_l,'Mood Trend',ctx.recentAvg?ctx.recentAvg+'/10 avg':'check in',tr_c)+_kpi(Math.max(0,100-rc),'Momentum','score /100',rc<=20?'#22d3a0':rc<=50?'#D4AF37':'#f97316')
      +'</div><div style="font-size:0.85rem;line-height:1.6;color:rgba(255,255,255,0.7);margin-bottom:10px">'+insight+'</div>'
      +(ns?'<div style="display:flex;align-items:center;gap:10px;padding:10px 12px;background:rgba(255,255,255,0.03);border-radius:10px;margin-bottom:8px">'
        +'<span style="font-size:1rem">'+ns.icon+'</span>'
        +'<div><div style="font-size:0.78rem;font-weight:700">'+ns.title+'</div><div style="font-size:0.7rem;color:rgba(255,255,255,0.35)">'+ns.sub+'</div></div>'
        +'<button onclick="'+ns.action+'" style="margin-left:auto;background:rgba(212,175,55,0.1);border:1px solid rgba(212,175,55,0.2);border-radius:7px;color:#D4AF37;padding:5px 12px;font-size:0.72rem;font-weight:700;cursor:pointer;font-family:inherit">Go</button>'
        +'</div>':'')
      +'<div style="text-align:right"><button onclick="showScreen(\'timeline\')" style="background:transparent;border:none;color:rgba(124,58,237,0.6);font-size:0.72rem;cursor:pointer;font-family:inherit">View full recovery timeline →</button></div>'
      +'</div>';
    var anchor=document.getElementById('p8ProgramsPanel')||document.getElementById('p7StreakPanel');
    if (anchor&&anchor.nextSibling) wrap.insertBefore(panel,anchor.nextSibling);
    else { var p3=document.getElementById('p3EngagementPanel'); if(p3) wrap.insertBefore(panel,p3); else wrap.appendChild(panel); }
  }

  function _insight(ctx) {
    var s=ctx.stats, tr=ctx.moodTrend, d=ctx.daysInactive;
    if (tr==='improving'&&s&&s.current_streak>=3) return 'Your nervous system is actively rewiring. The consistency you\'ve built is creating measurable change.';
    if (tr==='improving') return 'Your anxiety scores are trending downward. Your coping strategies are taking effect.';
    if (tr==='declining'&&d>=3) return 'A gap in practice allows old patterns to resurface. One session today reactivates your recovery momentum.';
    if (tr==='declining') return 'Higher stress signals detected recently. This is temporary — your toolkit is ready.';
    if (s&&s.current_streak>=7) return 'Seven consecutive days of practice is where neural pathway changes become measurable.';
    if (s&&s.lessons_completed>=10) return 'You\'ve completed over half the programme. Your understanding of your anxiety response is growing.';
    return 'Your recovery journey is in progress. Consistency over time drives lasting change.';
  }

  function _nextStep(ctx) {
    var s=ctx.stats, j=ctx.journeys||[], d=ctx.daysInactive;
    if (d>=3) return {icon:'✅',title:'Daily Check-In',sub:'Reconnect with your recovery',action:"showScreen('checkin')"};
    if (!j.length&&s&&s.lessons_completed>=2) return {icon:'🗺️',title:'Start a Wellness Journey',sub:'Structured 4–8 week recovery path',action:"showScreen('journeys')"};
    if (!s||!s.current_streak) return {icon:'🔥',title:'Restart Your Streak',sub:'Check in to rebuild momentum',action:"showScreen('checkin')"};
    if (!s||s.lessons_completed<5) return {icon:'📚',title:'Continue Your Lessons',sub:'Build your recovery foundation',action:"showScreen('lessons')"};
    return {icon:'🧠',title:'Talk to Your Coach',sub:'Explore what\'s on your mind',action:"showScreen('coach')"};
  }

  // ─────────────────────────────────────────────────────────────────────────
  // 4. WELLNESS JOURNEYS SCREEN
  // ─────────────────────────────────────────────────────────────────────────
  function _injectJourneysScreen() {
    if (document.getElementById('journeys')) return;
    var s=document.createElement('div'); s.id='journeys'; s.className='screen';
    s.innerHTML='<div style="max-width:720px;margin:0 auto;padding:36px 24px 80px">'
      +'<div style="margin-bottom:28px"><div style="font-size:0.72rem;font-weight:700;letter-spacing:2px;text-transform:uppercase;color:rgba(212,175,55,0.7);margin-bottom:6px">Wellness Journeys</div>'
      +'<h1 style="font-size:1.8rem;font-weight:900;letter-spacing:-0.5px;margin:0 0 6px">Your Recovery Pathways</h1>'
      +'<p style="color:rgba(255,255,255,0.4);font-size:0.85rem;margin:0">Structured multi-week journeys that adapt to your progress.</p></div>'
      +'<div id="p9JourneysContent">'+_spin()+'</div></div>';
    document.body.appendChild(s);
  }

  async function _loadJourneys() {
    var uid=_uid(), el=document.getElementById('p9JourneysContent');
    if (!el) return;
    el.innerHTML=_spin();
    var active=uid?await D.getActiveJourneys(uid):[], all=uid?await D.getAllJourneys(uid):[];
    var html='';
    if (active.length) {
      html+=_gHdr('Active Journeys ('+active.length+')');
      active.forEach(function(j){
        var tmpl=D.JOURNEY_TEMPLATES[j.journey_type]||{}, tDays=(tmpl.weeks||4)*7;
        var done=(j.week-1)*7+j.day_in_week, pct=Math.round(done/tDays*100);
        html+='<div style="background:rgba(124,58,237,0.04);border:1px solid rgba(124,58,237,0.15);border-radius:14px;padding:18px;margin-bottom:14px">'
          +'<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px">'
          +'<div style="display:flex;align-items:center;gap:10px"><span style="font-size:1.4rem">'+(tmpl.icon||'🗺️')+'</span>'
          +'<div><div style="font-size:0.95rem;font-weight:800">'+(tmpl.name||j.journey_type)+'</div>'
          +'<div style="font-size:0.72rem;color:rgba(255,255,255,0.35);margin-top:2px">Week '+j.week+' · Day '+j.day_in_week+' · '+(j.consistency_pct||0)+'% consistency</div></div></div>'
          +'<div style="font-size:1rem;font-weight:800;color:#9d5cff">'+pct+'%</div></div>'
          +_pbar(pct,'#9d5cff')
          +'<div style="margin-top:12px;display:flex;gap:8px">'
          +'<button onclick="p9AdvanceJourney(\''+j.id+'\')" style="background:rgba(124,58,237,0.1);border:1px solid rgba(124,58,237,0.25);border-radius:8px;color:#9d5cff;padding:7px 14px;font-size:0.78rem;font-weight:700;cursor:pointer;font-family:inherit">✓ Complete Today\'s Step</button>'
          +'<button onclick="showScreen(\'timeline\')" style="background:transparent;border:1px solid rgba(255,255,255,0.08);border-radius:8px;color:rgba(255,255,255,0.4);padding:7px 12px;font-size:0.75rem;cursor:pointer;font-family:inherit">View Timeline</button>'
          +'</div></div>';
      });
    }
    html+=_gHdr('Available Journeys')+'<div style="display:grid;gap:12px">';
    var activeTypes=active.map(function(j){return j.journey_type;});
    Object.keys(D.JOURNEY_TEMPLATES).forEach(function(type){
      var t=D.JOURNEY_TEMPLATES[type], isA=activeTypes.includes(type);
      html+='<div style="background:rgba(255,255,255,0.02);border:1px solid rgba(255,255,255,0.07);border-radius:14px;padding:16px 18px;display:flex;gap:14px;align-items:flex-start">'
        +'<span style="font-size:1.5rem;flex-shrink:0">'+t.icon+'</span><div style="flex:1;min-width:0">'
        +'<div style="font-size:0.92rem;font-weight:800;margin-bottom:3px">'+t.name+'</div>'
        +'<div style="font-size:0.75rem;color:rgba(255,255,255,0.4);margin-bottom:8px;line-height:1.5">'+t.description+'</div>'
        +'<div style="font-size:0.7rem;color:rgba(255,255,255,0.3)">📅 '+t.weeks+' weeks · Daily checkpoints</div></div>'
        +'<button onclick="p9StartJourney(\''+type+'\')" '+(isA?'disabled ':'')+' style="flex-shrink:0;background:'+(isA?'rgba(255,255,255,0.04)':'rgba(212,175,55,0.1)')+';border:1px solid '+(isA?'rgba(255,255,255,0.08)':'rgba(212,175,55,0.25)')+';border-radius:8px;color:'+(isA?'rgba(255,255,255,0.25)':'#D4AF37')+';padding:8px 14px;font-size:0.78rem;font-weight:700;cursor:'+(isA?'default':'pointer')+';font-family:inherit">'+(isA?'Active':'Start')+'</button></div>';
    });
    html+='</div>';
    el.innerHTML=html;
  }

  global.p9StartJourney = async function(type){
    var uid=_uid(); if(!uid){_toast('Please log in first','');return;}
    var r=await D.startWellnessJourney(uid,type,null);
    if(r.error){_toast('Error: '+r.error,'');return;}
    _toast('✓ '+D.JOURNEY_TEMPLATES[type].name+' started!','rgba(124,58,237,0.4)');
    _loadJourneys();
  };
  global.p9AdvanceJourney = async function(journeyId){
    var uid=_uid(); if(!uid) return;
    var res=await D.advanceJourneyDay(journeyId,uid,null);
    if(!res){_toast('Error advancing','');return;}
    _toast(res.status==='completed'?'🎉 Journey completed!':'✓ Day complete — Week '+res.week+', Day '+res.day, 'rgba(124,58,237,0.4)');
    _loadJourneys();
  };

  // ─────────────────────────────────────────────────────────────────────────
  // 5. RECOVERY TIMELINE SCREEN
  // ─────────────────────────────────────────────────────────────────────────
  function _injectTimelineScreen() {
    if (document.getElementById('timeline')) return;
    var s=document.createElement('div'); s.id='timeline'; s.className='screen';
    s.innerHTML='<div style="max-width:680px;margin:0 auto;padding:36px 24px 80px">'
      +'<div style="margin-bottom:28px"><div style="font-size:0.72rem;font-weight:700;letter-spacing:2px;text-transform:uppercase;color:rgba(212,175,55,0.7);margin-bottom:6px">Recovery Timeline</div>'
      +'<h1 style="font-size:1.8rem;font-weight:900;letter-spacing:-0.5px;margin:0 0 6px">Your Emotional Arc</h1>'
      +'<p style="color:rgba(255,255,255,0.4);font-size:0.85rem;margin:0">Milestones, mood evolution, and journey progress over time.</p></div>'
      +'<div id="p9TimelineContent">'+_spin()+'</div></div>';
    document.body.appendChild(s);
  }

  async function _loadTimeline() {
    var uid=_uid(), el=document.getElementById('p9TimelineContent');
    if (!el) return;
    el.innerHTML=_spin();
    if (!uid){el.innerHTML='<div style="color:rgba(255,255,255,0.3)">Sign in to view your timeline.</div>';return;}
    var tl=await D.buildRecoveryTimeline(uid);
    if (!tl||!tl.events.length){el.innerHTML='<div style="text-align:center;padding:40px 0;color:rgba(255,255,255,0.3)"><div style="font-size:2rem;margin-bottom:12px">📊</div><div>Your timeline builds as you complete check-ins, lessons, and milestones.</div></div>';return;}
    var tc=tl.trajectory==='improving'?'#22d3a0':tl.trajectory==='declining'?'#f97316':'#D4AF37';
    var tm=tl.trajectory==='improving'?'Your anxiety has reduced by '+Math.abs(tl.reduction).toFixed(1)+' points on average. Real, measurable progress.':tl.trajectory==='declining'?'Stress levels have been higher recently. This is information, not failure.':'Your anxiety levels have been consistent. Stability is a form of recovery progress.';
    var html='<div style="background:rgba(255,255,255,0.02);border:1px solid rgba(255,255,255,0.06);border-radius:14px;padding:18px;margin-bottom:20px">'
      +'<div style="display:flex;align-items:center;gap:12px;margin-bottom:10px">'
      +'<div style="font-size:1.5rem">'+(tl.trajectory==='improving'?'📉':tl.trajectory==='declining'?'📈':'📊')+'</div>'
      +'<div><div style="font-size:0.88rem;font-weight:700;color:'+tc+'">'+(tl.trajectory.charAt(0).toUpperCase()+tl.trajectory.slice(1))+' Trajectory</div>'
      +'<div style="font-size:0.72rem;color:rgba(255,255,255,0.35)">Current avg: '+(tl.recentMean||'—')+'/10</div></div></div>'
      +'<div style="font-size:0.82rem;color:rgba(255,255,255,0.6);line-height:1.6">'+tm+'</div>'
      +'<div style="display:flex;gap:16px;margin-top:12px;flex-wrap:wrap">'
      +[{v:tl.totalMoodLogs,l:'Check-Ins',c:'#22d3a0'},{v:tl.totalMilestones,l:'Milestones',c:'#D4AF37'},{v:tl.totalJourneys,l:'Journeys',c:'#9d5cff'}].map(function(s){return'<div style="text-align:center"><div style="font-size:1.1rem;font-weight:800;color:'+s.c+'">'+(s.v||0)+'</div><div style="font-size:0.65rem;color:rgba(255,255,255,0.3)">'+s.l+'</div></div>';}).join('')
      +'</div></div>';
    html+=_gHdr('Event History')+'<div style="position:relative;padding-left:28px">'
      +'<div style="position:absolute;left:10px;top:0;bottom:0;width:2px;background:rgba(255,255,255,0.06);border-radius:99px"></div>';
    tl.events.forEach(function(ev){
      var ds=ev.date?new Date(ev.date).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'2-digit'}):'';
      html+='<div style="position:relative;margin-bottom:16px">'
        +'<div style="position:absolute;left:-22px;top:4px;width:12px;height:12px;border-radius:50%;background:'+(ev.color||'#D4AF37')+';box-shadow:0 0 8px '+(ev.color||'#D4AF37')+'60"></div>'
        +'<div style="background:rgba(255,255,255,0.02);border:1px solid rgba(255,255,255,0.06);border-radius:12px;padding:12px 14px">'
        +'<div style="display:flex;justify-content:space-between;margin-bottom:4px">'
        +'<div style="display:flex;align-items:center;gap:8px"><span>'+(ev.icon||'📌')+'</span><span style="font-size:0.85rem;font-weight:700">'+_esc(ev.label)+'</span></div>'
        +'<span style="font-size:0.67rem;color:rgba(255,255,255,0.25)">'+ds+'</span></div>'
        +(ev.type==='mood'?'<div style="font-size:0.75rem;color:rgba(255,255,255,0.35)">Avg anxiety: <span style="color:'+(ev.color||'#D4AF37')+';font-weight:700">'+ev.value+'/10</span></div>':'')
        +(ev.type==='journey'?'<div style="font-size:0.75rem;color:rgba(255,255,255,0.35)">'+(ev.status||'active').charAt(0).toUpperCase()+(ev.status||'active').slice(1)+' · '+(ev.consistency||0)+'% consistency</div>':'')
        +'</div></div>';
    });
    html+='</div>';
    el.innerHTML=html;
  }

  // ─────────────────────────────────────────────────────────────────────────
  // 6. CONTENT DISCOVERY SCREEN
  // ─────────────────────────────────────────────────────────────────────────
  function _injectDiscoverScreen() {
    if (document.getElementById('discover')) return;
    var s=document.createElement('div'); s.id='discover'; s.className='screen';
    s.innerHTML='<div style="max-width:720px;margin:0 auto;padding:36px 24px 80px">'
      +'<div style="margin-bottom:24px"><div style="font-size:0.72rem;font-weight:700;letter-spacing:2px;text-transform:uppercase;color:rgba(212,175,55,0.7);margin-bottom:6px">Discover</div>'
      +'<h1 style="font-size:1.8rem;font-weight:900;letter-spacing:-0.5px;margin:0 0 6px">Search & Explore</h1>'
      +'<p style="color:rgba(255,255,255,0.4);font-size:0.85rem;margin:0">Find lessons, coaching topics, and wellness content.</p></div>'
      +'<div style="position:relative;margin-bottom:20px">'
      +'<input id="p9SrchIn" type="text" placeholder="Search lessons, topics, or feelings…" '
      +'style="width:100%;background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.1);border-radius:12px;color:var(--text,#f7f2ea);padding:14px 16px 14px 42px;font-family:inherit;font-size:0.88rem;box-sizing:border-box;outline:none" '
      +'oninput="p9Search(this.value)" onkeydown="if(event.key===\'Enter\')p9Search(this.value)"/>'
      +'<div style="position:absolute;left:14px;top:50%;transform:translateY(-50%);font-size:1rem;pointer-events:none">🔍</div></div>'
      +'<div id="p9SrchOut"></div><div id="p9DiscContent">'+_spin()+'</div>'
      +'<style>.p9chip{display:inline-flex;align-items:center;gap:6px;padding:8px 14px;border-radius:20px;background:rgba(255,255,255,0.03);border:1px solid rgba(255,255,255,0.08);cursor:pointer;font-size:0.78rem;font-weight:600;margin:0 6px 8px 0;transition:all 0.15s;font-family:inherit;color:var(--text,#f7f2ea)}.p9chip:hover{background:rgba(212,175,55,0.08);border-color:rgba(212,175,55,0.2)}.p9ri{padding:12px 14px;background:rgba(255,255,255,0.02);border:1px solid rgba(255,255,255,0.06);border-radius:12px;margin-bottom:8px;cursor:pointer;transition:all 0.15s}.p9ri:hover{background:rgba(255,255,255,0.05)}</style>'
      +'</div>';
    document.body.appendChild(s);
  }

  async function _loadDiscover() {
    var el=document.getElementById('p9DiscContent'); if(!el) return;
    el.innerHTML=_spin();
    var uid=_uid();
    var topics=[{id:'anxiety',l:'Anxiety',i:'😰'},{id:'breathing',l:'Breathing',i:'💨'},{id:'sleep',l:'Sleep',i:'🌙'},{id:'burnout',l:'Burnout',i:'🔥'},{id:'panic',l:'Panic',i:'⚡'},{id:'social',l:'Social',i:'👥'},{id:'cbt',l:'CBT',i:'🧩'},{id:'confidence',l:'Confidence',i:'✨'},{id:'resilience',l:'Resilience',i:'💪'},{id:'nervous_sys',l:'Nervous System',i:'🧠'}];
    var tHtml=_gHdr('Browse by Topic')+'<div>'+topics.map(function(t){return'<button class="p9chip" onclick="p9CoachTopic(\''+t.id+'\')">'+t.i+' '+t.l+'</button>';}).join('')+'</div>';
    var pHtml='';
    if (uid) {
      var sigs=await D.getTopSignals(uid,'topic_affinity',3);
      if (sigs.length) {
        pHtml=_gHdr('Based on Your Sessions')+'<div style="display:grid;gap:8px">'+sigs.map(function(sig){var t=topics.find(function(x){return x.id===sig.signal_key;})||{l:sig.signal_key,i:'🔍'};return'<button class="p9ri" onclick="p9CoachTopic(\''+sig.signal_key+'\')" style="text-align:left"><div style="font-size:0.85rem;font-weight:700">'+t.i+' '+t.l+'</div><div style="font-size:0.72rem;color:rgba(255,255,255,0.35);margin-top:2px">Explored '+sig.count+' times · Talk to coach →</div></button>';}).join('')+'</div>';
      }
    }
    var intgs=await D.getIntegrationProviders();
    var grouped={};intgs.forEach(function(p){if(!grouped[p.category])grouped[p.category]=[];grouped[p.category].push(p);});
    var iHtml=_gHdr('Integration Marketplace')+'<div style="font-size:0.78rem;color:rgba(255,255,255,0.3);margin-bottom:12px">Sync wellness data from your devices and apps — coming soon.</div>';
    Object.keys(grouped).forEach(function(cat){
      iHtml+='<div style="font-size:0.7rem;font-weight:700;color:rgba(255,255,255,0.4);margin:12px 0 7px;text-transform:uppercase;letter-spacing:1px">'+cat+'</div>';
      iHtml+='<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(140px,1fr));gap:8px">';
      grouped[cat].forEach(function(p){iHtml+='<div style="background:rgba(255,255,255,0.02);border:1px solid rgba(255,255,255,0.06);border-radius:10px;padding:12px;text-align:center"><div style="font-size:1.2rem;margin-bottom:5px">'+p.icon+'</div><div style="font-size:0.78rem;font-weight:700">'+_esc(p.display_name)+'</div><div style="font-size:0.65rem;color:rgba(255,255,255,0.25);margin-top:3px;text-transform:uppercase;letter-spacing:1px">Coming Soon</div></div>';});
      iHtml+='</div>';
    });
    el.innerHTML=pHtml+tHtml+iHtml;
  }

  var _srchT=null;
  global.p9Search = async function(q){
    var out=document.getElementById('p9SrchOut'), dc=document.getElementById('p9DiscContent'); if(!out) return;
    if (!q||q.length<2){out.innerHTML=''; if(dc)dc.style.display='block'; return;}
    if(dc) dc.style.display='none';
    clearTimeout(_srchT);
    _srchT=setTimeout(async function(){
      var uid=_uid(), res=await D.searchContent(q,uid);
      if(!res.length){out.innerHTML='<div style="text-align:center;padding:24px 0;color:rgba(255,255,255,0.3)">No results for &quot;'+_esc(q)+'&quot;</div>';return;}
      out.innerHTML=_gHdr('Results ('+res.length+')')+'<div>'+res.map(function(r){return'<div class="p9ri" onclick="'+r.action+'">'+'<div style="display:flex;gap:10px"><span style="font-size:1rem;flex-shrink:0">'+r.icon+'</span><div><div style="font-size:0.85rem;font-weight:700;margin-bottom:2px">'+_esc(r.title)+'</div>'+(r.phase?'<div style="font-size:0.7rem;color:#9d5cff;margin-bottom:3px">'+r.phase+'</div>':'')+(r.excerpt?'<div style="font-size:0.75rem;color:rgba(255,255,255,0.35)">'+_esc(r.excerpt).slice(0,100)+'…</div>':'')+'</div></div></div>';}).join('')+'</div>';
    }, 300);
  };

  // ─────────────────────────────────────────────────────────────────────────
  // 7. ADMIN: AUTOMATION CENTER + AI OBSERVABILITY TABS
  // ─────────────────────────────────────────────────────────────────────────
  var _autoRend=false, _obsRend=false;

  function _injectP9AdminTabs() {
    var ref=document.getElementById('p8Tab_enterprise');
    if (!ref||document.getElementById('p9Tab_automation')) return;
    var parent=ref.parentElement, ctrl=document.getElementById('p2AdminControls');
    if (!parent||!ctrl) return;
    [['automation','⚙️ Automation'],['observability','🔬 AI Observability']].forEach(function(pair){
      var btn=document.createElement('button'); btn.id='p9Tab_'+pair[0]; btn.className='p2-tab'; btn.textContent=pair[1];
      btn.onclick=function(){p9AdminTab(pair[0]);}; parent.appendChild(btn);
      var sec=document.createElement('div'); sec.id='p9Sec_'+pair[0]; sec.className='p2-section';
      sec.innerHTML='<div style="color:var(--muted);padding:16px 0;font-size:0.82rem">Click to load…</div>';
      ctrl.appendChild(sec);
    });
    if (!document.getElementById('p9AdmCSS')){var s=document.createElement('style');s.id='p9AdmCSS';s.textContent='.p9rr{display:flex;align-items:center;justify-content:space-between;padding:10px 0;border-bottom:1px solid rgba(255,255,255,0.04);gap:8px;flex-wrap:wrap}.p9tbtn{padding:4px 12px;border-radius:6px;font-size:0.72rem;font-weight:700;cursor:pointer;font-family:inherit;border-width:1px;border-style:solid}.p9ttag{display:inline-block;padding:2px 8px;border-radius:20px;font-size:0.68rem;background:rgba(124,58,237,0.15);border:1px solid rgba(124,58,237,0.2);color:#9d5cff;margin:2px}';document.head.appendChild(s);}
  }

  global.p9AdminTab = function(tab){
    var ALL=['controls','users','reviews','logs','referrals','suspicious','ai','ri','investor','cohort','lifecycle','conversion','export','health','launch','community','retention','enterprise','automation','observability'];
    var PFX={controls:'p2',users:'p2',reviews:'p2',logs:'p2',referrals:'p3',suspicious:'p3',ai:'p4',ri:'p4',investor:'p5',cohort:'p5',lifecycle:'p5',conversion:'p5','export':'p5',health:'p6',launch:'p6',community:'p7',retention:'p7',enterprise:'p8'};
    ALL.forEach(function(t){var p=PFX[t]||'p9';var tb=document.getElementById(p+'Tab_'+t)||document.getElementById(p+'Tab_'+t),sc=document.getElementById(p+'Section_'+t)||document.getElementById(p+'Sec_'+t);if(tb)tb.classList.remove('p2-tab-active');if(sc)sc.classList.remove('p2-section-active');});
    var b=document.getElementById('p9Tab_'+tab),s=document.getElementById('p9Sec_'+tab);
    if(b)b.classList.add('p2-tab-active');if(s)s.classList.add('p2-section-active');
    if(tab==='automation')_renderAutomation();
    if(tab==='observability')_renderObservability();
  };

  async function _renderAutomation(){
    var el=document.getElementById('p9Sec_automation'); if(!el||_autoRend) return;
    el.innerHTML=_spin();
    var [rules,stats]=await Promise.all([D.getAutomationRules(false),D.getInterventionStats()]);
    var html='<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(110px,1fr));gap:12px;margin-bottom:20px">'
      +_kpi(stats.total||0,'Fired (30d)','','#D4AF37')+_kpi(stats.responded||0,'Responded','','#22d3a0')
      +_kpi((stats.responseRate||0)+'%','Response Rate','',(stats.responseRate||0)>=30?'#22d3a0':'#f97316')
      +_kpi(rules.filter(function(r){return r.active;}).length,'Active Rules','','#9d5cff')+'</div>';
    if (Object.keys(stats.byType||{}).length) {
      html+=_gHdr('By Trigger Type')+'<div style="background:rgba(255,255,255,0.02);border:1px solid rgba(255,255,255,0.06);border-radius:12px;padding:14px 18px;margin-bottom:16px">';
      Object.keys(stats.byType).forEach(function(t){html+='<div style="display:flex;justify-content:space-between;padding:5px 0;border-bottom:1px solid rgba(255,255,255,0.03);font-size:0.78rem"><span style="color:rgba(255,255,255,0.5)">'+t+'</span><span style="color:#D4AF37;font-weight:700">'+stats.byType[t]+'</span></div>';});
      html+='</div>';
    }
    html+=_gHdr('Rules ('+rules.length+')')+'<div style="background:rgba(255,255,255,0.02);border:1px solid rgba(255,255,255,0.06);border-radius:12px;padding:14px 18px">';
    rules.forEach(function(r){
      var tc={intervention:'#f97316',engagement:'#D4AF37',streak:'#9d5cff',onboarding:'#22d3a0'}[r.rule_type]||'#888';
      html+='<div class="p9rr"><div><div style="font-size:0.85rem;font-weight:700;margin-bottom:3px">'+_esc(r.name)+'</div>'
        +'<div style="font-size:0.7rem;color:rgba(255,255,255,0.3)"><span style="background:rgba(0,0,0,0.3);border:1px solid '+tc+';color:'+tc+';padding:1px 7px;border-radius:20px;font-size:0.68rem;font-weight:700;margin-right:6px">'+r.rule_type+'</span>'+r.trigger_event+' · P'+r.priority+' · '+r.cooldown_hours+'h cooldown</div></div>'
        +'<div style="font-size:0.75rem;color:rgba(255,255,255,0.3)">Fired: '+(r.fired_count||0)+'</div>'
        +'<button onclick="p9ToggleRule(\''+r.id+'\','+!r.active+',this)" class="p9tbtn" style="color:'+(r.active?'#22d3a0':'#888')+';background:'+(r.active?'rgba(34,211,160,0.08)':'rgba(255,255,255,0.04)')+';border-color:'+(r.active?'rgba(34,211,160,0.25)':'rgba(255,255,255,0.1)')+'">'+( r.active?'Active':'Paused')+'</button></div>';
    });
    html+='</div>'; el.innerHTML=html; _autoRend=true;
  }

  global.p9ToggleRule=async function(id,newActive,btn){if(btn){btn.disabled=true;btn.textContent='…';}await D.toggleAutomationRule(id,newActive);_autoRend=false;setTimeout(_renderAutomation,300);_toast(newActive?'Rule activated':'Rule paused',newActive?'rgba(34,211,160,0.4)':'');};

  async function _renderObservability(){
    var el=document.getElementById('p9Sec_observability'); if(!el||_obsRend) return;
    el.innerHTML=_spin();
    var stats=await D.getAIObservabilityStats();
    if (!stats||!stats.total){el.innerHTML='<div style="color:rgba(255,255,255,0.3);font-size:0.85rem;padding:20px 0">No AI observability data yet. Accumulates as users interact with the coach.</div>';return;}
    var html='<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(110px,1fr));gap:12px;margin-bottom:20px">'
      +_kpi(stats.total,'AI Sessions','30 days','#D4AF37')+_kpi(stats.avgEngage+'%','Avg Engagement','score',stats.avgEngage>=60?'#22d3a0':stats.avgEngage>=35?'#D4AF37':'#f97316')
      +_kpi(stats.avgResponse+'ms','Avg Response','time','#9d5cff')+_kpi(stats.avgMemory+'','Avg Memory','items','#22d3a0')+_kpi(stats.personaRate+'%','Persona Rebuild','rate','#D4AF37')+'</div>';
    html+=_gHdr('Engagement Distribution')+'<div style="background:rgba(255,255,255,0.02);border:1px solid rgba(255,255,255,0.06);border-radius:12px;padding:14px 18px;margin-bottom:16px">';
    var mx=Math.max(stats.highEngage||0,stats.midEngage||0,stats.lowEngage||0,1);
    [{l:'High (70–100)',n:stats.highEngage||0,c:'#22d3a0'},{l:'Medium (40–69)',n:stats.midEngage||0,c:'#D4AF37'},{l:'Low (0–39)',n:stats.lowEngage||0,c:'#f97316'}].forEach(function(b){
      html+='<div style="margin-bottom:10px"><div style="display:flex;justify-content:space-between;font-size:0.75rem;margin-bottom:4px"><span style="color:rgba(255,255,255,0.5)">'+b.l+'</span><span style="color:'+b.c+';font-weight:700">'+b.n+' sessions</span></div>'
        +'<div style="background:rgba(255,255,255,0.04);border-radius:99px;height:6px;overflow:hidden"><div style="width:'+Math.max(3,Math.round(b.n/mx*100))+'%;height:100%;background:'+b.c+';border-radius:99px;transition:width 0.6s ease"></div></div></div>';
    });
    html+='</div>';
    if (stats.topTopics&&stats.topTopics.length){html+=_gHdr('Top Emotional Topics')+'<div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:16px">'+stats.topTopics.map(function(t){return'<div class="p9ttag">'+_esc(t.tag)+' <span style="color:rgba(255,255,255,0.4);margin-left:4px">'+t.count+'</span></div>';}).join('')+'</div>';}
    el.innerHTML=html; _obsRend=true;
  }

  // ─────────────────────────────────────────────────────────────────────────
  // NAV + SCREEN PATCHES
  // ─────────────────────────────────────────────────────────────────────────
  function _injectP9Nav(){
    var nav=document.querySelector('.nav-links'); if(!nav) return;
    [{id:'journeys',l:'🗺️ Journeys'},{id:'discover',l:'🔍 Discover'}].forEach(function(item){
      if (document.getElementById('p9nl_'+item.id)) return;
      var a=document.createElement('a'); a.id='p9nl_'+item.id; a.href='#'; a.textContent=item.l;
      a.onclick=function(e){e.preventDefault();global.showScreen(item.id);}; nav.appendChild(a);
      var mob=document.getElementById('mobileMenu');
      if (mob){var m=a.cloneNode(true);m.id='p9nl_'+item.id+'_m';m.onclick=function(e){e.preventDefault();global.showScreen(item.id);if(mob)mob.style.display='none';};mob.appendChild(m);}
    });
  }

  function _patchShowScreenP9(){
    var _orig=global.showScreen; if(typeof _orig!=='function') return;
  // v26: showScreen re-assignment removed — AC_ROUTER handles routing
  // Original logic converted to use screenActivated event or onEnter callback.
  }

  function _patchAdminRenderP9(){
    var _orig=global.renderAdminDashboard; if(typeof _orig!=='function') return;
    global.renderAdminDashboard=function(){_orig.apply(this,arguments);setTimeout(function(){_injectP9AdminTabs();_patchAllTabsP9();},1100);};
  }

  function _patchAllTabsP9(){
    ['p2SwitchTab','p3SwitchAdminTab','p4SwitchAdminTab','p5SwitchAdminTab','p6SwitchAdminTab','p7SwitchAdminTab','p8SwitchAdminTab'].forEach(function(fn){
      var _orig=global[fn]; if(typeof _orig!=='function') return;
      global[fn]=function(){['automation','observability'].forEach(function(t){var b=document.getElementById('p9Tab_'+t),s=document.getElementById('p9Sec_'+t);if(b)b.classList.remove('p2-tab-active');if(s)s.classList.remove('p2-section-active');});return _orig.apply(this,arguments);};
    });
  }

  // ─────────────────────────────────────────────────────────────────────────
  // CSS + BOOT
  // ─────────────────────────────────────────────────────────────────────────
  function _css(){
    if (document.getElementById('p9CSS')) return;
    var s=document.createElement('style'); s.id='p9CSS';
    s.textContent='#journeys,#timeline,#discover{}#p9SrchIn:focus{border-color:rgba(212,175,55,0.3)!important}#p9IntCard{animation:p6screenIn 0.35s ease}@keyframes p9fi{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}.p9ri{animation:p9fi 0.2s ease}@media(max-width:480px){#journeys>div,#timeline>div,#discover>div{padding:20px 16px 80px!important}}';
    document.head.appendChild(s);
  }

  function _boot(){
    _bootAttempts++;
    if (!_depsReady()){if(_bootAttempts<25){setTimeout(_boot,700);return;}console.error('[phase9.js] Deps not ready');return;}
    D=global.AnxietyCoreData;
    _css();
    _patchShowScreenP9();
    _patchAdminRenderP9();
    _patchAllTabsP9();
    setTimeout(function(){_injectJourneysScreen();_injectTimelineScreen();_injectDiscoverScreen();_injectP9Nav();},100);
    setTimeout(_patchSendMessageP9,500);
    if (document.getElementById('p2AdminControls')) setTimeout(function(){_injectP9AdminTabs();_patchAllTabsP9();},500);
    var active=document.querySelector('.screen.active');
    if (active&&active.id==='dashboard') setTimeout(function(){_injectRIPanel();_runInterventions();},800);
    global.AnxietyCorePhase9={loadJourneys:_loadJourneys,loadTimeline:_loadTimeline,loadDiscover:_loadDiscover,runInterventions:_runInterventions};
    console.log('[phase9.js] Phase 9 AI Orchestration booted.');
  }

  if (document.readyState==='complete'||document.readyState==='interactive') _boot();
  else document.addEventListener('DOMContentLoaded',_boot,{once:true});

}(window));
