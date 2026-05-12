/**
 * AnxietyCore — phase3.js
 * Phase 3: Referral Engine + AI Memory + Advanced User Intelligence
 *
 * Non-destructive injection. Adds to existing dashboard + admin dashboard.
 *
 * Features:
 *  - Referral code generator + shareable link UI (injected into dashboard)
 *  - Referral progress tracker (gamified qualification progress)
 *  - User referral dashboard (stats, pending, rewarded)
 *  - Top Referrers Leaderboard (public-facing)
 *  - Engagement intelligence (streak, mood trend, lesson summary)
 *  - Admin: Referral Analytics tab
 *  - Admin: Suspicious Activity tab
 *  - AI memory context display in coach header
 */

(function (global) {
  'use strict';

  // ─────────────────────────────────────────────────────────────────────────
  // BOOT GUARD
  // ─────────────────────────────────────────────────────────────────────────
  function _depsReady() {
    return typeof global.AnxietyCoreData !== 'undefined';
  }

  var APP_URL = (typeof global.APP_URL !== 'undefined' ? global.APP_URL : global.location.origin) || '';

  // ─────────────────────────────────────────────────────────────────────────
  // SHARED UTILITIES
  // ─────────────────────────────────────────────────────────────────────────
  function _toast(msg, type) {
    if (typeof showToast === 'function') showToast(msg, type || 'success');
  }

  function _sUser() {
    return global.currentSupabaseUser || null;
  }

  function _pct(val, max) {
    return Math.min(100, Math.round((val / max) * 100));
  }

  function _progressBar(pct, color) {
    color = color || 'var(--gold,#D4AF37)';
    return '<div style="background:rgba(255,255,255,0.06);border-radius:99px;height:6px;overflow:hidden;margin-top:6px">'
      + '<div style="width:' + pct + '%;height:100%;background:' + color + ';border-radius:99px;transition:width 0.4s ease"></div></div>';
  }

  function _milestoneIcon(done) {
    return done ? '<span style="color:#22d3a0;font-size:0.85rem">✔</span>' : '<span style="color:rgba(255,255,255,0.2);font-size:0.85rem">○</span>';
  }

  // ─────────────────────────────────────────────────────────────────────────
  // 1. REFERRAL SECTION — injected into dashboard
  // ─────────────────────────────────────────────────────────────────────────
  var _referralData = null;   // cached referral rows for current user
  var _referralCode = null;   // cached code

  async function _injectReferralDashboard() {
    var dashWrap = document.querySelector('#dashboard .dash-wrap');
    if (!dashWrap) return;
    if (document.getElementById('p3ReferralSection')) return;

    var section = document.createElement('div');
    section.id = 'p3ReferralSection';
    section.style.cssText = 'margin-top:28px';
    section.innerHTML = _buildReferralSectionHTML();
    dashWrap.appendChild(section);

    await _renderReferralDashboard();
  }

  function _buildReferralSectionHTML() {
    return `
      <style>
        .p3-divider { border:none; border-top:1px solid rgba(255,255,255,0.06); margin:24px 0; }
        .p3-section-label { font-size:0.72rem;font-weight:700;letter-spacing:2px;text-transform:uppercase;color:var(--gold,#D4AF37);margin-bottom:16px }
        .p3-ref-card { background:var(--bg2,#0e0e1a);border:1px solid rgba(212,175,55,0.15);border-radius:16px;padding:22px;margin-bottom:14px }
        .p3-stat-row { display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:12px;margin-bottom:16px }
        .p3-stat { background:rgba(255,255,255,0.03);border:1px solid rgba(255,255,255,0.06);border-radius:10px;padding:14px;text-align:center }
        .p3-stat-val { font-size:1.5rem;font-weight:800;color:var(--gold,#D4AF37) }
        .p3-stat-lbl { font-size:0.7rem;color:var(--muted,#888);font-weight:600;letter-spacing:1px;text-transform:uppercase;margin-top:4px }
        .p3-link-box { display:flex;align-items:center;gap:8px;background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.08);border-radius:10px;padding:10px 14px;margin-bottom:14px;flex-wrap:wrap }
        .p3-link-text { font-size:0.82rem;color:var(--muted,#aaa);word-break:break-all;flex:1;font-family:monospace }
        .p3-copy-btn { background:rgba(212,175,55,0.12);border:1px solid rgba(212,175,55,0.3);border-radius:8px;color:#D4AF37;padding:6px 14px;font-size:0.78rem;font-weight:700;cursor:pointer;white-space:nowrap;font-family:inherit }
        .p3-copy-btn:hover { background:rgba(212,175,55,0.2) }
        .p3-share-row { display:flex;gap:8px;flex-wrap:wrap;margin-bottom:8px }
        .p3-share-btn { border:1px solid rgba(255,255,255,0.1);border-radius:8px;color:var(--text);padding:7px 14px;font-size:0.78rem;font-weight:600;cursor:pointer;background:rgba(255,255,255,0.04);transition:all 0.15s;font-family:inherit }
        .p3-share-btn:hover { background:rgba(255,255,255,0.08) }
        .p3-qual-row { display:flex;align-items:center;justify-content:space-between;padding:9px 0;border-bottom:1px solid rgba(255,255,255,0.04) }
        .p3-qual-row:last-child { border-bottom:none }
        .p3-qual-label { font-size:0.85rem;display:flex;align-items:center;gap:8px }
        .p3-qual-count { font-size:0.78rem;color:var(--muted,#888) }
        .p3-pending-card { background:rgba(255,255,255,0.02);border:1px solid rgba(255,255,255,0.05);border-radius:10px;padding:14px;margin-bottom:10px }
      </style>

      <hr class="p3-divider"/>
      <div class="p3-section-label">🔗 Referral Programme</div>

      <!-- Stats row -->
      <div class="p3-stat-row" id="p3RefStats">
        <div class="p3-stat"><div class="p3-stat-val">—</div><div class="p3-stat-lbl">Total Referred</div></div>
        <div class="p3-stat"><div class="p3-stat-val">—</div><div class="p3-stat-lbl">Qualified</div></div>
        <div class="p3-stat"><div class="p3-stat-val">—</div><div class="p3-stat-lbl">Bonus Days</div></div>
        <div class="p3-stat"><div class="p3-stat-val">—</div><div class="p3-stat-lbl">Conversion</div></div>
      </div>

      <!-- Referral link -->
      <div class="p3-ref-card">
        <div style="font-size:0.78rem;font-weight:700;color:var(--muted,#888);margin-bottom:10px">YOUR REFERRAL LINK</div>
        <div class="p3-link-box">
          <span class="p3-link-text" id="p3RefLink">Loading…</span>
          <button class="p3-copy-btn" onclick="p3CopyRefLink()">Copy</button>
        </div>
        <div class="p3-share-row">
          <button class="p3-share-btn" onclick="p3ShareWhatsApp()">💬 WhatsApp</button>
          <button class="p3-share-btn" onclick="p3ShareTwitter()">𝕏 Share</button>
          <button class="p3-share-btn" onclick="p3ShareNative()">📤 Share</button>
        </div>
        <div style="font-size:0.75rem;color:var(--muted,#888)">
          When someone signs up via your link and completes engagement milestones, you earn +7 days of premium beta access.
        </div>
      </div>

      <!-- Pending referrals progress -->
      <div id="p3PendingReferrals"></div>

      <!-- Leaderboard teaser -->
      <div id="p3LeaderboardTeaser"></div>
    `;
  }

  async function _renderReferralDashboard() {
    var user = _sUser();
    if (!user || !user.id) return;

    // Get referral code
    _referralCode = await AnxietyCoreData.getOrCreateReferralCode(user.id);
    var refLink = APP_URL + '?ref=' + (_referralCode || '');
    var linkEl = document.getElementById('p3RefLink');
    if (linkEl) linkEl.textContent = refLink;

    // Get referrals
    _referralData = await AnxietyCoreData.getReferrals(user.id);
    var total    = _referralData.length;
    var rewarded = _referralData.filter(function (r) { return r.reward_given; }).length;
    var convPct  = total > 0 ? Math.round((rewarded / total) * 100) : 0;

    // Get beta bonus days
    var betaRow  = await AnxietyCoreData.supabase.from('beta_access')
      .select('bonus_days_total,beta_expires_at').eq('user_id', user.id).maybeSingle();
    var bonusDays = (betaRow.data && betaRow.data.bonus_days_total) || 0;

    // Update stats
    var statsEl = document.getElementById('p3RefStats');
    if (statsEl) {
      statsEl.innerHTML = [
        { val: total,         lbl: 'Total Referred' },
        { val: rewarded,      lbl: 'Qualified' },
        { val: bonusDays + 'd', lbl: 'Bonus Days' },
        { val: convPct + '%', lbl: 'Conversion' }
      ].map(function (s) {
        return '<div class="p3-stat"><div class="p3-stat-val">' + s.val + '</div><div class="p3-stat-lbl">' + s.lbl + '</div></div>';
      }).join('');
    }

    // Render pending referral progress cards
    await _renderPendingReferrals(user.id, _referralData);

    // Render leaderboard teaser
    await _renderLeaderboardTeaser();
  }

  async function _renderPendingReferrals(userId, referrals) {
    var el = document.getElementById('p3PendingReferrals');
    if (!el) return;
    var pending = referrals.filter(function (r) { return !r.reward_given; });
    if (!pending.length) {
      el.innerHTML = '<div style="font-size:0.82rem;color:var(--muted,#888);padding:8px 0 16px">No pending referrals yet. Share your link to get started.</div>';
      return;
    }

    var html = '<div class="p3-section-label" style="margin-top:8px;margin-bottom:12px">⏳ Pending Referral Progress</div>';
    for (var i = 0; i < Math.min(pending.length, 5); i++) {
      var r = pending[i];
      // Try to get qualification data for referred user
      var qual = null;
      if (r.referred_id) {
        qual = await AnxietyCoreData.checkReferralQualification(r.referred_id);
      }
      html += _buildQualCard(r, qual);
    }
    if (pending.length > 5) {
      html += '<div style="font-size:0.78rem;color:var(--muted,#888);padding:6px 0">+ ' + (pending.length - 5) + ' more pending referrals</div>';
    }
    el.innerHTML = html;
  }

  function _buildQualCard(referral, qual) {
    var steps = [
      { label: 'Onboarding completed',   done: qual ? qual.onboarding : false,   val: qual ? (qual.onboarding ? 1 : 0) : 0,       max: 1,  color: '#22d3a0' },
      { label: '3 active days',          done: qual ? qual.activeDays >= 3 : false, val: qual ? qual.activeDays : 0,                max: 3,  color: '#D4AF37' },
      { label: '6 lessons completed',    done: qual ? qual.lessons >= 6 : false,   val: qual ? qual.lessons : 0,                   max: 6,  color: '#9d5cff' },
      { label: '3 mood check-ins',       done: qual ? qual.moodLogs >= 3 : false,  val: qual ? qual.moodLogs : 0,                  max: 3,  color: '#22d3a0' },
      { label: '10 AI coach messages',   done: qual ? qual.aiMessages >= 10 : false, val: qual ? qual.aiMessages : 0,              max: 10, color: '#D4AF37' },
      { label: '72h account age',        done: qual ? qual.ageHours >= 72 : false, val: qual ? Math.min(72, qual.ageHours) : 0,    max: 72, color: '#9d5cff' },
    ];

    var doneCnt = steps.filter(function (s) { return s.done; }).length;
    var overallPct = _pct(doneCnt, steps.length);

    return '<div class="p3-pending-card">'
      + '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px">'
      + '<div style="font-size:0.82rem;font-weight:600">' + (referral.code || 'Referral') + '</div>'
      + '<div style="font-size:0.75rem;color:var(--muted,#888)">' + doneCnt + '/6 milestones</div>'
      + '</div>'
      + _progressBar(overallPct, 'linear-gradient(90deg,var(--gold,#D4AF37),#9d5cff)')
      + '<div style="margin-top:14px">'
      + steps.map(function (s) {
          return '<div class="p3-qual-row">'
            + '<div class="p3-qual-label">' + _milestoneIcon(s.done) + ' <span style="' + (s.done ? 'color:var(--text)' : 'color:var(--muted,#888)') + '">' + s.label + '</span></div>'
            + '<div class="p3-qual-count">' + s.val + '/' + s.max + _progressBar(_pct(s.val, s.max), s.done ? s.color : 'rgba(255,255,255,0.1)') + '</div>'
            + '</div>';
        }).join('')
      + '</div>'
      + '</div>';
  }

  async function _renderLeaderboardTeaser() {
    var el = document.getElementById('p3LeaderboardTeaser');
    if (!el) return;
    var leaders = await AnxietyCoreData.getLeaderboard(5);
    if (!leaders.length) return;
    var html = '<div class="p3-section-label" style="margin-top:20px;margin-bottom:12px">🏆 Top Referrers</div>'
      + '<div class="p3-ref-card" style="padding:0;overflow:hidden">';
    leaders.forEach(function (row, i) {
      var medal = i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : '#' + (i + 1);
      var name  = row.display_name || (row.email ? row.email.split('@')[0] : 'Member');
      var isMe  = global.currentSupabaseUser && row.user_id === global.currentSupabaseUser.id;
      html += '<div style="display:flex;align-items:center;justify-content:space-between;padding:14px 20px;border-bottom:1px solid rgba(255,255,255,0.04);' + (isMe ? 'background:rgba(212,175,55,0.05)' : '') + '">'
        + '<div style="display:flex;align-items:center;gap:12px">'
        + '<span style="font-size:1.1rem;min-width:28px">' + medal + '</span>'
        + '<div><div style="font-size:0.88rem;font-weight:600">' + name + (isMe ? ' <span style="font-size:0.7rem;color:#D4AF37">(you)</span>' : '') + '</div>'
        + '<div style="font-size:0.72rem;color:var(--muted,#888)">' + (row.referral_count || 0) + ' qualified referrals</div></div>'
        + '</div>'
        + '<div style="text-align:right"><div style="font-size:0.85rem;font-weight:700;color:var(--gold,#D4AF37)">+' + (row.bonus_days_total || 0) + ' days</div>'
        + '<div style="font-size:0.7rem;color:var(--muted,#888)">bonus earned</div></div>'
        + '</div>';
    });
    html += '</div>';
    el.innerHTML = html;
  }

  // ── Share actions ──────────────────────────────────────────────────────
  global.p3CopyRefLink = function () {
    var el = document.getElementById('p3RefLink');
    var link = el ? el.textContent : APP_URL + '?ref=' + (_referralCode || '');
    if (navigator.clipboard) {
      navigator.clipboard.writeText(link).then(function () { _toast('Referral link copied!', 'success'); });
    } else {
      var ta = document.createElement('textarea');
      ta.value = link; document.body.appendChild(ta); ta.select();
      document.execCommand('copy'); document.body.removeChild(ta);
      _toast('Referral link copied!', 'success');
    }
  };

  global.p3ShareWhatsApp = function () {
    var el = document.getElementById('p3RefLink');
    var link = el ? el.textContent : APP_URL + '?ref=' + (_referralCode || '');
    var text = encodeURIComponent('I\'ve been using AnxietyCore — a premium AI-powered anxiety recovery programme. Join me: ' + link);
    global.open('https://wa.me/?text=' + text, '_blank');
  };

  global.p3ShareTwitter = function () {
    var el = document.getElementById('p3RefLink');
    var link = el ? el.textContent : APP_URL + '?ref=' + (_referralCode || '');
    var text = encodeURIComponent('Tackling anxiety with AnxietyCore — AI-powered, evidence-based recovery. Join me: ' + link);
    global.open('https://twitter.com/intent/tweet?text=' + text, '_blank');
  };

  global.p3ShareNative = function () {
    var el = document.getElementById('p3RefLink');
    var link = el ? el.textContent : APP_URL + '?ref=' + (_referralCode || '');
    if (navigator.share) {
      navigator.share({ title: 'AnxietyCore', text: 'Join me on AnxietyCore', url: link });
    } else {
      global.p3CopyRefLink();
    }
  };

  // ─────────────────────────────────────────────────────────────────────────
  // 2. ENGAGEMENT INTELLIGENCE — injected into dashboard
  // ─────────────────────────────────────────────────────────────────────────
  async function _injectEngagementPanel() {
    var dashWrap = document.querySelector('#dashboard .dash-wrap');
    if (!dashWrap || document.getElementById('p3EngagementPanel')) return;
    var panel = document.createElement('div');
    panel.id = 'p3EngagementPanel';
    dashWrap.insertBefore(panel, document.getElementById('p3ReferralSection'));
    await _renderEngagementPanel();
  }

  async function _renderEngagementPanel() {
    var el = document.getElementById('p3EngagementPanel');
    if (!el) return;
    var user = _sUser();
    if (!user || !user.id) return;

    var [stats, moodLogs] = await Promise.all([
      AnxietyCoreData.getUserStats(user.id),
      AnxietyCoreData.getMoodLogs(user.id, 7)
    ]);

    var streak       = (stats && stats.current_streak)    || 0;
    var lessons      = (stats && stats.lessons_completed)  || 0;
    var aiMsgs       = (stats && stats.ai_message_count)   || 0;
    var activeDays   = (stats && stats.active_days)        || 0;
    var moodLogCount = (stats && stats.mood_log_count)     || 0;

    // Mood trend
    var avgAnxiety = moodLogs.length
      ? (moodLogs.reduce(function (s, l) { return s + (parseFloat(l.anxiety_score) || 5); }, 0) / moodLogs.length).toFixed(1)
      : null;
    var trendMsg = '';
    if (moodLogs.length >= 3) {
      var recent = moodLogs.slice(0, 3).map(function (l) { return parseFloat(l.anxiety_score) || 5; });
      var older  = moodLogs.slice(-3).map(function (l) { return parseFloat(l.anxiety_score) || 5; });
      var recentAvg = recent.reduce(function (a, b) { return a + b; }, 0) / 3;
      var olderAvg  = older.reduce(function (a, b) { return a + b; }, 0) / 3;
      if (recentAvg < olderAvg - 0.5) trendMsg = '📉 Anxiety trending down — great progress.';
      else if (recentAvg > olderAvg + 0.5) trendMsg = '⚠️ Anxiety trending up — check in with your coach today.';
      else trendMsg = '📊 Anxiety stable across your recent check-ins.';
    }

    el.innerHTML = `
      <hr class="p3-divider"/>
      <div class="p3-section-label">📊 Your Recovery Intelligence</div>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:12px;margin-bottom:16px">
        ${_engagStat(streak + ' days', 'Current Streak', streak > 0 ? '#22d3a0' : 'var(--muted)')}
        ${_engagStat(activeDays, 'Active Days', '#D4AF37')}
        ${_engagStat(aiMsgs, 'AI Coach Msgs', '#9d5cff')}
        ${_engagStat(moodLogCount, 'Check-Ins', '#22d3a0')}
        ${avgAnxiety !== null ? _engagStat(avgAnxiety + '/10', '7-Day Avg Anxiety', avgAnxiety < 5 ? '#22d3a0' : avgAnxiety < 7 ? '#D4AF37' : '#ff6b6b') : ''}
      </div>
      ${trendMsg ? '<div style="background:rgba(255,255,255,0.03);border:1px solid rgba(255,255,255,0.07);border-radius:10px;padding:12px 16px;font-size:0.85rem;margin-bottom:16px">' + trendMsg + '</div>' : ''}
      ${streak >= 3 ? '<div style="background:rgba(34,211,160,0.06);border:1px solid rgba(34,211,160,0.2);border-radius:10px;padding:12px 16px;font-size:0.85rem;margin-bottom:8px">🔥 <strong>' + streak + '-day streak!</strong> Consistency is your recovery superpower.</div>' : ''}
    `;
  }

  function _engagStat(val, lbl, color) {
    return '<div style="background:rgba(255,255,255,0.03);border:1px solid rgba(255,255,255,0.06);border-radius:10px;padding:14px;text-align:center">'
      + '<div style="font-size:1.4rem;font-weight:800;color:' + color + '">' + val + '</div>'
      + '<div style="font-size:0.7rem;color:var(--muted,#888);font-weight:600;letter-spacing:1px;text-transform:uppercase;margin-top:4px">' + lbl + '</div>'
      + '</div>';
  }

  // ─────────────────────────────────────────────────────────────────────────
  // 3. ADMIN EXTENSIONS — Referral Analytics + Suspicious Activity tabs
  // ─────────────────────────────────────────────────────────────────────────
  function _injectAdminPhase3Tabs() {
    var tabsBar = document.querySelector('#p2AdminControls .p2-tab[onclick*="controls"]');
    if (!tabsBar) return;
    var parent = tabsBar.parentElement;
    if (!parent || document.getElementById('p3Tab_referrals')) return;

    // Add tabs
    var refTab  = document.createElement('button');
    refTab.id = 'p3Tab_referrals';
    refTab.className = 'p2-tab';
    refTab.textContent = '🔗 Referrals';
    refTab.onclick = function () { p3SwitchAdminTab('referrals'); };

    var suspTab = document.createElement('button');
    suspTab.id = 'p3Tab_suspicious';
    suspTab.className = 'p2-tab';
    suspTab.textContent = '🚨 Suspicious';
    suspTab.onclick = function () { p3SwitchAdminTab('suspicious'); };

    parent.appendChild(refTab);
    parent.appendChild(suspTab);

    // Add sections
    var ctrl = document.getElementById('p2AdminControls');
    if (!ctrl) return;

    var refSection = document.createElement('div');
    refSection.id = 'p3Section_referrals';
    refSection.className = 'p2-section';
    refSection.innerHTML = _buildRefAnalyticsHTML();
    ctrl.appendChild(refSection);

    var suspSection = document.createElement('div');
    suspSection.id = 'p3Section_suspicious';
    suspSection.className = 'p2-section';
    suspSection.innerHTML = _buildSuspiciousHTML();
    ctrl.appendChild(suspSection);
  }

  global.p3SwitchAdminTab = function (tab) {
    // Deactivate all tabs/sections
    ['controls','users','reviews','logs','referrals','suspicious'].forEach(function (t) {
      var btn = document.getElementById('p2Tab_' + t) || document.getElementById('p3Tab_' + t);
      var sec = document.getElementById('p2Section_' + t) || document.getElementById('p3Section_' + t);
      if (btn) btn.classList.remove('p2-tab-active');
      if (sec) sec.classList.remove('p2-section-active');
    });
    var btn = document.getElementById('p3Tab_' + tab);
    var sec = document.getElementById('p3Section_' + tab);
    if (btn) btn.classList.add('p2-tab-active');
    if (sec) sec.classList.add('p2-section-active');
    if (tab === 'referrals')  _renderAdminReferrals();
    if (tab === 'suspicious') _renderAdminSuspicious();
  };

  function _buildRefAnalyticsHTML() {
    return `
      <div class="p2-card">
        <div style="font-size:0.72rem;font-weight:700;letter-spacing:2px;text-transform:uppercase;color:#D4AF37;margin-bottom:16px">🔗 Referral Analytics</div>
        <div id="p3RefSummary" style="margin-bottom:20px"></div>
        <div style="font-size:0.72rem;font-weight:700;letter-spacing:1.5px;text-transform:uppercase;color:var(--muted,#888);margin-bottom:12px">Top Referrers Leaderboard</div>
        <div id="p3AdminLeaderboard" style="margin-bottom:20px"></div>
        <div style="font-size:0.72rem;font-weight:700;letter-spacing:1.5px;text-transform:uppercase;color:var(--muted,#888);margin-bottom:12px">All Referrals</div>
        <input id="p3RefSearch" type="text" class="p2-input" placeholder="Search by code or user…" oninput="p3FilterReferrals()" style="margin-bottom:12px;width:220px"/>
        <div id="p3AdminReferrals"></div>
      </div>
    `;
  }

  function _buildSuspiciousHTML() {
    return `
      <div class="p2-card">
        <div style="font-size:0.72rem;font-weight:700;letter-spacing:2px;text-transform:uppercase;color:#ff6b6b;margin-bottom:8px">🚨 Suspicious Activity</div>
        <div style="font-size:0.82rem;color:var(--muted,#888);margin-bottom:16px">Referrals flagged for abuse patterns. Review and invalidate if needed.</div>
        <div id="p3SuspiciousPanel"><div style="color:var(--muted);font-size:0.85rem;padding:20px 0">Loading…</div></div>
      </div>
    `;
  }

  var _allReferrals = [];

  async function _renderAdminReferrals() {
    var summaryEl = document.getElementById('p3RefSummary');
    var lbEl      = document.getElementById('p3AdminLeaderboard');
    var tableEl   = document.getElementById('p3AdminReferrals');
    if (!summaryEl) return;

    summaryEl.innerHTML = '<div style="color:var(--muted);font-size:0.85rem">Loading…</div>';

    var [referrals, leaderboard] = await Promise.all([
      AnxietyCoreData.getReferralAnalytics(),
      AnxietyCoreData.getLeaderboard(10)
    ]);

    _allReferrals = referrals;

    var total     = referrals.length;
    var rewarded  = referrals.filter(function (r) { return r.reward_given; }).length;
    var pending   = referrals.filter(function (r) { return !r.reward_given && !r.abuse_flag; }).length;
    var flagged   = referrals.filter(function (r) { return r.abuse_flag; }).length;
    var convPct   = total > 0 ? Math.round((rewarded / total) * 100) : 0;
    var totalDays = referrals.reduce(function (s, r) { return s + (r.reward_days || 0); }, 0);

    // Summary stats
    summaryEl.innerHTML = '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:12px;margin-bottom:16px">'
      + [
          { val: total,         lbl: 'Total Referrals',  c: '#D4AF37' },
          { val: pending,       lbl: 'Pending',          c: 'var(--muted)' },
          { val: rewarded,      lbl: 'Qualified',        c: '#22d3a0' },
          { val: flagged,       lbl: 'Flagged',          c: '#ff6b6b' },
          { val: convPct + '%', lbl: 'Conversion Rate',  c: '#9d5cff' },
          { val: totalDays + 'd', lbl: 'Beta Days Granted', c: '#D4AF37' },
        ].map(function (s) {
          return '<div style="background:rgba(255,255,255,0.03);border:1px solid rgba(255,255,255,0.07);border-radius:10px;padding:14px">'
            + '<div style="font-size:1.4rem;font-weight:800;color:' + s.c + '">' + s.val + '</div>'
            + '<div style="font-size:0.7rem;color:var(--muted,#888);font-weight:600;text-transform:uppercase;letter-spacing:1px;margin-top:4px">' + s.lbl + '</div>'
            + '</div>';
        }).join('')
      + '</div>'
      // Funnel
      + '<div style="margin-bottom:16px">'
      + '<div style="font-size:0.72rem;font-weight:700;letter-spacing:1.5px;text-transform:uppercase;color:var(--muted,#888);margin-bottom:10px">Conversion Funnel</div>'
      + _funnelBar('Referral Created', total, total, '#D4AF37')
      + _funnelBar('Signed Up', referrals.filter(function (r) { return r.converted; }).length, total, '#9d5cff')
      + _funnelBar('Onboarding Done', referrals.filter(function (r) { return r.qual_onboarding; }).length, total, '#22d3a0')
      + _funnelBar('Qualified + Rewarded', rewarded, total, '#22d3a0')
      + '</div>';

    // Leaderboard
    if (lbEl) {
      lbEl.innerHTML = leaderboard.length ? leaderboard.map(function (row, i) {
        var medal = i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : '#' + (i + 1);
        return '<div style="display:flex;justify-content:space-between;align-items:center;padding:10px 14px;background:rgba(255,255,255,0.02);border:1px solid rgba(255,255,255,0.05);border-radius:8px;margin-bottom:6px">'
          + '<div style="display:flex;align-items:center;gap:10px">'
          + '<span>' + medal + '</span>'
          + '<div><div style="font-size:0.85rem;font-weight:600">' + (row.display_name || row.email.split('@')[0]) + '</div>'
          + '<div style="font-size:0.72rem;color:var(--muted,#888)">' + row.email + '</div></div>'
          + '</div>'
          + '<div style="text-align:right"><div style="font-weight:700;color:#D4AF37">' + (row.referral_count || 0) + ' referrals</div>'
          + '<div style="font-size:0.72rem;color:var(--muted,#888)">+' + (row.bonus_days_total || 0) + ' days earned</div></div>'
          + '</div>';
      }).join('') : '<div style="color:var(--muted);font-size:0.85rem;padding:12px 0">No referrers yet.</div>';
    }

    // Referral table
    _renderReferralTable(_allReferrals, tableEl);
  }

  function _funnelBar(label, val, total, color) {
    var pct = total > 0 ? _pct(val, total) : 0;
    return '<div style="margin-bottom:8px">'
      + '<div style="display:flex;justify-content:space-between;font-size:0.78rem;margin-bottom:3px">'
      + '<span style="color:var(--text)">' + label + '</span>'
      + '<span style="color:var(--muted,#888)">' + val + ' (' + pct + '%)</span>'
      + '</div>'
      + _progressBar(pct, color)
      + '</div>';
  }

  function _renderReferralTable(refs, el) {
    if (!el) return;
    if (!refs.length) {
      el.innerHTML = '<div style="color:var(--muted);font-size:0.85rem;padding:12px 0">No referrals found.</div>';
      return;
    }
    var header = '<div style="display:grid;grid-template-columns:1fr 1fr 100px 80px 80px;gap:10px;padding:8px 12px;font-size:0.7rem;font-weight:700;letter-spacing:1.5px;text-transform:uppercase;color:var(--muted,#888);border-bottom:1px solid rgba(255,255,255,0.06)">'
      + '<div>Code</div><div>Status</div><div>Reward</div><div>Days</div><div>Actions</div></div>';
    var rows = refs.slice(0, 50).map(function (r) {
      var status = r.reward_given ? '<span style="color:#22d3a0;font-size:0.75rem">✔ Rewarded</span>'
        : r.abuse_flag ? '<span style="color:#ff6b6b;font-size:0.75rem">🚨 Flagged</span>'
        : '<span style="color:#D4AF37;font-size:0.75rem">⏳ Pending</span>';
      var rid = JSON.stringify(r.id);
      return '<div style="display:grid;grid-template-columns:1fr 1fr 100px 80px 80px;gap:10px;padding:10px 12px;border-bottom:1px solid rgba(255,255,255,0.03);font-size:0.8rem;align-items:center">'
        + '<div style="font-family:monospace;font-size:0.78rem">' + (r.code || '—') + '</div>'
        + '<div>' + status + '</div>'
        + '<div style="font-size:0.75rem;color:var(--muted,#888)">' + (r.rewarded_at ? new Date(r.rewarded_at).toLocaleDateString('en-GB') : '—') + '</div>'
        + '<div style="color:#D4AF37;font-weight:700">' + (r.reward_days || '—') + '</div>'
        + '<div>' + (!r.reward_given && !r.abuse_flag ? '<button class="p2-mini-btn" style="color:#ff6b6b" onclick="p3InvalidateReferral(' + rid + ')">Flag</button>' : '') + '</div>'
        + '</div>';
    });
    el.innerHTML = '<div style="overflow-x:auto">' + header + rows.join('') + '</div>';
  }

  global.p3FilterReferrals = function () {
    var q = (document.getElementById('p3RefSearch') || {}).value || '';
    q = q.toLowerCase();
    var filtered = q
      ? _allReferrals.filter(function (r) { return (r.code || '').toLowerCase().includes(q); })
      : _allReferrals;
    _renderReferralTable(filtered, document.getElementById('p3AdminReferrals'));
  };

  global.p3InvalidateReferral = async function (id) {
    if (!confirm('Flag this referral as abusive and revoke reward?')) return;
    var admin = global.currentSupabaseUser;
    await AnxietyCoreData.invalidateReferral(id, admin ? admin.id : null, admin ? admin.email : 'admin');
    _toast('Referral flagged', 'success');
    _renderAdminReferrals();
  };

  async function _renderAdminSuspicious() {
    var el = document.getElementById('p3SuspiciousPanel');
    if (!el) return;
    var flagged = await AnxietyCoreData.getSuspiciousReferrals();
    if (!flagged.length) {
      el.innerHTML = '<div style="color:var(--muted);font-size:0.85rem;padding:12px 0">No suspicious activity detected.</div>';
      return;
    }
    el.innerHTML = flagged.map(function (r) {
      var rid = JSON.stringify(r.id);
      return '<div style="background:rgba(255,107,107,0.04);border:1px solid rgba(255,107,107,0.2);border-radius:10px;padding:14px;margin-bottom:10px">'
        + '<div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap">'
        + '<div>'
        + '<div style="font-size:0.85rem;font-weight:600;color:#ff6b6b">🚨 ' + (r.abuse_reason || 'Flagged') + '</div>'
        + '<div style="font-size:0.78rem;color:var(--muted,#888);margin-top:4px">Code: ' + (r.code || '—') + '</div>'
        + '<div style="font-size:0.72rem;color:var(--muted,#888)">Flagged at: ' + (r.created_at ? new Date(r.created_at).toLocaleDateString('en-GB') : '—') + '</div>'
        + (r.reward_given ? '<div style="font-size:0.72rem;color:#ff6b6b;margin-top:4px">⚠️ Reward was given — consider revoking beta access manually.</div>' : '')
        + '</div>'
        + '<button class="p2-mini-btn" onclick="p3InvalidateReferral(' + rid + ')">Invalidate</button>'
        + '</div>'
        + '</div>';
    }).join('');
  }

  // ─────────────────────────────────────────────────────────────────────────
  // 4. PATCH showScreen to inject panels on dashboard open
  // ─────────────────────────────────────────────────────────────────────────
  function _patchShowScreenP3() {
    var _orig = global.showScreen;
    if (typeof _orig !== 'function') return;
  // v26: showScreen re-assignment removed — AC_ROUTER handles routing
  // Original logic converted to use screenActivated event or onEnter callback.
  }

  // ─────────────────────────────────────────────────────────────────────────
  // 5. PATCH renderAdminDashboard to add Phase 3 tabs
  // ─────────────────────────────────────────────────────────────────────────
  function _patchRenderAdminDashboardP3() {
    var _orig = global.renderAdminDashboard;
    if (typeof _orig !== 'function') return;
    global.renderAdminDashboard = function () {
      _orig.apply(this, arguments);
      setTimeout(function () {
        _injectAdminPhase3Tabs();
      }, 200); // after phase2.js injects p2AdminControls
    };
  }

  // ─────────────────────────────────────────────────────────────────────────
  // 6. STREAK UPDATER — called daily on check-in
  // ─────────────────────────────────────────────────────────────────────────
  async function _updateStreak(userId) {
    if (!userId) return;
    var logs = await AnxietyCoreData.getMoodLogs(userId, 60);
    if (!logs.length) return;
    var dates = logs.map(function (l) { return l.log_date; }).sort().reverse();
    var streak = 0;
    var today = new Date().toISOString().split('T')[0];
    var expected = today;
    for (var i = 0; i < dates.length; i++) {
      if (dates[i] === expected) {
        streak++;
        var d = new Date(expected);
        d.setDate(d.getDate() - 1);
        expected = d.toISOString().split('T')[0];
      } else if (dates[i] < expected) {
        break;
      }
    }
    await AnxietyCoreData.updateUserStats(userId, { current_streak: streak });
    return streak;
  }

  // ─────────────────────────────────────────────────────────────────────────
  // BOOT
  // ─────────────────────────────────────────────────────────────────────────
  function _boot() {
    if (!_depsReady()) { setTimeout(_boot, 1200); return; }

    setTimeout(function () {
      _patchShowScreenP3();
      _patchRenderAdminDashboardP3();

      // If dashboard is currently shown, inject immediately
      var dashEl = document.getElementById('dashboard');
      if (dashEl && dashEl.classList.contains('active')) {
        _injectEngagementPanel().then(function () { _injectReferralDashboard(); });
      }

      console.log('[phase3.js] Phase 3 booted.');
    }, 50);
  }

  if (document.readyState === 'complete' || document.readyState === 'interactive') {
    _boot();
  } else {
    document.addEventListener('DOMContentLoaded', _boot, { once: true });
  }

  global.AnxietyCorePhase3 = {
    refreshDashboard:     _renderReferralDashboard,
    refreshEngagement:    _renderEngagementPanel,
    renderAdminReferrals: _renderAdminReferrals,
    updateStreak:         _updateStreak
  };

}(window));
