/**
 * AnxietyCore — phase5.js
 * Advanced Analytics + Investor Metrics + Growth Intelligence
 *
 * Non-destructive. All existing systems preserved.
 * Adds 5 new admin tabs:
 *   📊 Investor Metrics  — MAU/DAU/WAU, revenue, retention, SaaS KPIs
 *   🔄 Cohort Analytics  — signup cohorts, retention curves, conversion rates
 *   🌊 Lifecycle         — user lifecycle stage distribution + funnel
 *   🔬 Conversion        — funnel drop-off, premium tier analytics
 *   📤 Export            — CSV export by dataset
 *
 * Architecture:
 *   - All data via D.* functions in data.js Phase 5 extension
 *   - 15-min Supabase cache (analytics_cache table) prevents repeated reads
 *   - Tab rendering is lazy — only queries on first view
 *   - All charts are pure CSS/HTML — no external charting library
 *   - p5SwitchAdminTab deactivates all p2/p3/p4 tabs correctly
 */
(function (global) {
  'use strict';

  // ─────────────────────────────────────────────────────────────────────────
  // DEPS GUARD
  // ─────────────────────────────────────────────────────────────────────────
  function _depsReady() {
    return typeof global.AnxietyCoreData !== 'undefined'
      && typeof global.AnxietyCoreData.getInvestorMetrics === 'function';
  }

  var D;

  // ─────────────────────────────────────────────────────────────────────────
  // SHARED UTILS
  // ─────────────────────────────────────────────────────────────────────────
  var ALL_TABS = ['controls','users','reviews','logs','referrals','suspicious','ai','ri','investor','cohort','lifecycle','conversion','export'];
  var TAB_PREFIXES = { controls: 'p2', users: 'p2', reviews: 'p2', logs: 'p2', referrals: 'p3', suspicious: 'p3', ai: 'p4', ri: 'p4' };

  function _fmt(n, prefix, suffix) {
    prefix = prefix || '';
    suffix = suffix || '';
    if (n == null) return '—';
    if (typeof n === 'number' && n >= 1000) return prefix + n.toLocaleString('en-GB') + suffix;
    return prefix + n + suffix;
  }

  function _pbar(pct, color, height) {
    color  = color  || 'var(--gold,#D4AF37)';
    height = height || '6px';
    return '<div style="background:rgba(255,255,255,0.06);border-radius:99px;height:' + height + ';overflow:hidden;margin-top:4px">'
      + '<div style="width:' + Math.min(100, Math.max(0, pct)) + '%;height:100%;background:' + color
      + ';border-radius:99px;transition:width 0.6s ease"></div></div>';
  }

  // KPI card
  function _kpi(val, label, sub, color) {
    color = color || '#D4AF37';
    sub = sub ? '<div style="font-size:0.68rem;color:rgba(255,255,255,0.35);margin-top:2px">' + sub + '</div>' : '';
    return '<div style="background:rgba(255,255,255,0.025);border:1px solid rgba(255,255,255,0.06);border-radius:12px;padding:16px 14px;min-width:0">'
      + '<div style="font-size:1.45rem;font-weight:800;color:' + color + ';line-height:1">' + val + '</div>'
      + '<div style="font-size:0.68rem;font-weight:700;letter-spacing:1.2px;text-transform:uppercase;color:rgba(255,255,255,0.35);margin-top:5px">' + label + '</div>'
      + sub + '</div>';
  }

  // Horizontal bar chart row
  function _barRow(label, count, maxCount, color, pct) {
    color = color || '#9d5cff';
    var w = maxCount > 0 ? Math.max(2, Math.round(count / maxCount * 100)) : 0;
    pct = pct !== undefined ? pct : (maxCount > 0 ? Math.round(count / maxCount * 100) : 0);
    return '<div style="margin-bottom:10px">'
      + '<div style="display:flex;justify-content:space-between;font-size:0.78rem;margin-bottom:3px">'
      + '<span>' + label + '</span>'
      + '<span style="color:' + color + ';font-weight:700">' + count + '</span></div>'
      + _pbar(w, color, '5px') + '</div>';
  }

  // Section header
  function _sectionHeader(text) {
    return '<div style="font-size:0.65rem;font-weight:800;letter-spacing:2.5px;text-transform:uppercase;'
      + 'color:rgba(212,175,55,0.6);margin:18px 0 10px 0;padding-bottom:6px;border-bottom:1px solid rgba(212,175,55,0.1)">'
      + text + '</div>';
  }

  function _spinner() {
    return '<div style="display:flex;align-items:center;gap:10px;padding:24px 0;color:var(--muted,#888);font-size:0.85rem">'
      + '<div style="width:16px;height:16px;border:2px solid rgba(212,175,55,0.2);border-top-color:#D4AF37;border-radius:50%;animation:p5spin 0.7s linear infinite"></div>'
      + 'Loading analytics…</div>';
  }

  // ─────────────────────────────────────────────────────────────────────────
  // GLOBAL TAB SWITCHER — p5SwitchAdminTab
  // Correctly deactivates ALL phases' tabs before activating chosen p5 tab
  // ─────────────────────────────────────────────────────────────────────────
  global.p5SwitchAdminTab = function (tab) {
    ALL_TABS.forEach(function (t) {
      var prefix = TAB_PREFIXES[t] || 'p5';
      var btn = document.getElementById(prefix + 'Tab_' + t);
      var sec = document.getElementById(prefix + 'Section_' + t);
      if (btn) btn.classList.remove('p2-tab-active');
      if (sec) sec.classList.remove('p2-section-active');
    });
    // p5 tabs
    ['investor','cohort','lifecycle','conversion','export'].forEach(function (t) {
      var btn = document.getElementById('p5Tab_' + t);
      var sec = document.getElementById('p5Section_' + t);
      if (btn) btn.classList.remove('p2-tab-active');
      if (sec) sec.classList.remove('p2-section-active');
    });

    var btn = document.getElementById('p5Tab_' + tab);
    var sec = document.getElementById('p5Section_' + tab);
    if (btn) btn.classList.add('p2-tab-active');
    if (sec) sec.classList.add('p2-section-active');

    // Lazy render
    if (tab === 'investor')   _renderInvestorMetrics();
    if (tab === 'cohort')     _renderCohortAnalytics();
    if (tab === 'lifecycle')  _renderLifecycleAnalytics();
    if (tab === 'conversion') _renderConversionFunnel();
    if (tab === 'export')     _renderExportPanel();
  };

  // Also patch existing tab switchers to deactivate p5 tabs when switching away
  function _patchExistingTabSwitchers() {
    var _origP2 = global.p2SwitchTab;
    if (typeof _origP2 === 'function') {
      global.p2SwitchTab = function (tab) {
        _deactivateP5Tabs();
        _origP2.apply(this, arguments);
      };
    }
    var _origP3 = global.p3SwitchAdminTab;
    if (typeof _origP3 === 'function') {
      global.p3SwitchAdminTab = function (tab) {
        _deactivateP5Tabs();
        _origP3.apply(this, arguments);
      };
    }
    var _origP4 = global.p4SwitchAdminTab;
    if (typeof _origP4 === 'function') {
      global.p4SwitchAdminTab = function (tab) {
        _deactivateP5Tabs();
        _origP4.apply(this, arguments);
      };
    }
  }

  function _deactivateP5Tabs() {
    ['investor','cohort','lifecycle','conversion','export'].forEach(function (t) {
      var btn = document.getElementById('p5Tab_' + t);
      var sec = document.getElementById('p5Section_' + t);
      if (btn) btn.classList.remove('p2-tab-active');
      if (sec) sec.classList.remove('p2-section-active');
    });
  }

  // ─────────────────────────────────────────────────────────────────────────
  // TAB + SECTION INJECTION
  // ─────────────────────────────────────────────────────────────────────────
  function _injectAdminPhase5Tabs() {
    // Find the Phase 4 tab bar anchor (suspTab parent = tab row)
    var existingRef = document.getElementById('p4Tab_ri') || document.getElementById('p3Tab_suspicious') || document.querySelector('#p2AdminControls .p2-tab');
    if (!existingRef) return;
    if (document.getElementById('p5Tab_investor')) return;

    var parent = existingRef.parentElement;
    var ctrl   = document.getElementById('p2AdminControls');
    if (!parent || !ctrl) return;

    var TABS = [
      { id: 'investor',   label: '📊 Investor Metrics' },
      { id: 'cohort',     label: '🔄 Cohort Analytics' },
      { id: 'lifecycle',  label: '🌊 Lifecycle' },
      { id: 'conversion', label: '🔬 Conversion Funnel' },
      { id: 'export',     label: '📤 Export' }
    ];

    TABS.forEach(function (t) {
      var btn = document.createElement('button');
      btn.id = 'p5Tab_' + t.id;
      btn.className = 'p2-tab';
      btn.textContent = t.label;
      btn.onclick = function () { p5SwitchAdminTab(t.id); };
      parent.appendChild(btn);

      var sec = document.createElement('div');
      sec.id = 'p5Section_' + t.id;
      sec.className = 'p2-section';
      sec.innerHTML = _spinner();
      ctrl.appendChild(sec);
    });

    // Inject CSS
    if (!document.getElementById('p5CSS')) {
      var style = document.createElement('style');
      style.id = 'p5CSS';
      style.textContent = `
        @keyframes p5spin { to { transform: rotate(360deg); } }
        @keyframes p5fadeIn { from { opacity:0; transform:translateY(6px); } to { opacity:1; transform:translateY(0); } }
        .p5-grid { display:grid; grid-template-columns:repeat(auto-fit,minmax(130px,1fr)); gap:12px; margin-bottom:18px; }
        .p5-grid-wide { display:grid; grid-template-columns:repeat(auto-fit,minmax(200px,1fr)); gap:16px; margin-bottom:18px; }
        .p5-two-col { display:grid; grid-template-columns:1fr 1fr; gap:16px; }
        @media(max-width:600px) { .p5-two-col { grid-template-columns:1fr; } }
        .p5-card { background:rgba(255,255,255,0.02); border:1px solid rgba(255,255,255,0.06); border-radius:12px; padding:16px 18px; animation:p5fadeIn 0.3s ease; }
        .p5-card-gold { background:rgba(212,175,55,0.04); border:1px solid rgba(212,175,55,0.12); border-radius:12px; padding:16px 18px; }
        .p5-funnel-row { display:flex; align-items:center; gap:10px; padding:10px 0; border-bottom:1px solid rgba(255,255,255,0.04); }
        .p5-funnel-bar { flex:1; background:rgba(255,255,255,0.04); border-radius:99px; height:8px; overflow:hidden; }
        .p5-funnel-fill { height:100%; border-radius:99px; background:linear-gradient(90deg,#7c3aed,#D4AF37); transition:width 0.7s ease; }
        .p5-cohort-table { width:100%; border-collapse:collapse; font-size:0.78rem; }
        .p5-cohort-table th { text-align:left; padding:8px 10px; font-size:0.65rem; font-weight:700; letter-spacing:1.5px; text-transform:uppercase; color:rgba(255,255,255,0.3); border-bottom:1px solid rgba(255,255,255,0.06); }
        .p5-cohort-table td { padding:9px 10px; border-bottom:1px solid rgba(255,255,255,0.04); }
        .p5-cohort-table tr:hover td { background:rgba(255,255,255,0.02); }
        .p5-badge { display:inline-block; padding:3px 10px; border-radius:20px; font-size:0.72rem; font-weight:700; }
        .p5-export-btn { display:inline-flex; align-items:center; gap:8px; padding:10px 18px; background:rgba(124,58,237,0.1); border:1px solid rgba(124,58,237,0.25); border-radius:10px; color:var(--purple3,#9d5cff); font-size:0.82rem; font-weight:600; cursor:pointer; font-family:inherit; transition:background 0.15s; margin:6px; }
        .p5-export-btn:hover { background:rgba(124,58,237,0.2); }
        .p5-alert { padding:10px 14px; background:rgba(249,115,22,0.07); border:1px solid rgba(249,115,22,0.2); border-radius:8px; font-size:0.78rem; margin-bottom:8px; }
      `;
      document.head.appendChild(style);
    }
  }

  // ─────────────────────────────────────────────────────────────────────────
  // 1. INVESTOR METRICS RENDERER
  // ─────────────────────────────────────────────────────────────────────────
  var _investorRendered = false;

  async function _renderInvestorMetrics() {
    var el = document.getElementById('p5Section_investor');
    if (!el) return;
    if (_investorRendered) return;

    el.innerHTML = _spinner();
    var m = await D.getInvestorMetrics();
    if (!m) { el.innerHTML = '<div style="color:var(--muted);padding:20px 0;font-size:0.85rem">Unable to load investor metrics.</div>'; return; }

    var stickColor   = m.stickiness >= 20 ? '#22d3a0' : m.stickiness >= 10 ? '#D4AF37' : '#f97316';
    var churnColor   = m.churnRisk  >= 10 ? '#f97316' : '#22d3a0';
    var betaConvColor = m.betaToPaid >= 20 ? '#22d3a0' : m.betaToPaid >= 10 ? '#D4AF37' : '#f97316';

    var html = '';

    // ── Core SaaS Metrics ───────────────────────────────────────────────
    html += _sectionHeader('Core SaaS Metrics');
    html += '<div class="p5-grid">'
      + _kpi(_fmt(m.totalUsers), 'Total Users', 'All time', '#D4AF37')
      + _kpi(_fmt(m.mau), 'MAU', '30-day active', '#9d5cff')
      + _kpi(_fmt(m.wau), 'WAU', '7-day active', '#9d5cff')
      + _kpi(_fmt(m.dau), 'DAU', '1-day active', '#9d5cff')
      + _kpi(m.stickiness + '%', 'DAU/MAU', 'Stickiness', stickColor)
      + _kpi(_fmt(m.new30), 'New (30d)', 'Signups', '#22d3a0')
      + _kpi(_fmt(m.new7), 'New (7d)', 'Signups', '#22d3a0')
      + _kpi(_fmt(m.newToday), 'New Today', 'Signups', '#22d3a0')
      + '</div>';

    // ── Revenue ─────────────────────────────────────────────────────────
    html += _sectionHeader('Revenue Intelligence');
    html += '<div class="p5-grid">'
      + _kpi('£' + _fmt(m.revenueTotal), 'Total Revenue', 'All paid subs', '#D4AF37')
      + _kpi('£' + _fmt(m.revenue30), 'Revenue (30d)', 'Last 30 days', '#D4AF37')
      + _kpi(_fmt(m.paidUsers), 'Paid Users', 'Active subs', '#22d3a0')
      + _kpi(_fmt(m.trialUsers), 'Trial Users', 'Active trials', '#9d5cff')
      + _kpi(_fmt(m.betaUsers), 'Beta Users', 'Total granted', '#f97316')
      + _kpi(m.betaToPaid + '%', 'Beta→Paid', 'Conversion', betaConvColor)
      + (m.avgConvDays ? _kpi(m.avgConvDays + 'd', 'Avg Conv. Time', 'Days to paid') : '')
      + '</div>';

    // Tier breakdown
    html += '<div class="p5-card-gold" style="margin-bottom:16px">'
      + '<div style="font-size:0.65rem;font-weight:800;letter-spacing:2px;text-transform:uppercase;color:rgba(212,175,55,0.6);margin-bottom:12px">Tier Distribution</div>'
      + '<div style="display:flex;gap:20px;flex-wrap:wrap">';
    var tierColors = { Core: '#9d5cff', Executive: '#D4AF37', Elite: '#22d3a0' };
    var maxTier = Math.max(m.tierCounts.Core, m.tierCounts.Executive, m.tierCounts.Elite, 1);
    ['Core','Executive','Elite'].forEach(function(t) {
      var cnt = m.tierCounts[t] || 0;
      var pct = m.paidUsers > 0 ? Math.round(cnt / m.paidUsers * 100) : 0;
      html += '<div style="flex:1;min-width:80px;text-align:center">'
        + '<div style="font-size:1.5rem;font-weight:800;color:' + tierColors[t] + '">' + cnt + '</div>'
        + '<div style="font-size:0.72rem;color:var(--muted,#888);margin-bottom:4px">' + t + '</div>'
        + _pbar(pct, tierColors[t], '4px')
        + '<div style="font-size:0.68rem;color:var(--muted,#888);margin-top:4px">' + pct + '%</div>'
        + '</div>';
    });
    html += '</div></div>';

    // ── Engagement ───────────────────────────────────────────────────────
    html += _sectionHeader('Engagement Rates');
    html += '<div class="p5-grid">'
      + _kpi(m.obRate + '%', 'Onboarding Rate', m.obComplete + ' completed')
      + _kpi(m.lessonEngRate + '%', 'Lesson Engagement', m.lessonActive + ' active (30d)')
      + _kpi(m.aiEngRate + '%', 'AI Engagement', m.aiActive30 + ' sessions (30d)')
      + _kpi(m.moodEngRate + '%', 'Mood Logging', m.moodActive30 + ' active (30d)')
      + _kpi(m.avgLessons, 'Avg Lessons', 'Per user')
      + _kpi(m.avgAiMsgs, 'Avg AI Msgs', 'Per user')
      + _kpi(m.avgStreak + 'd', 'Avg Streak', 'Per user')
      + _kpi(m.avgMoodLogs, 'Avg Check-Ins', 'Per user')
      + '</div>';

    // ── Referrals ────────────────────────────────────────────────────────
    html += _sectionHeader('Referral Growth');
    html += '<div class="p5-grid">'
      + _kpi(_fmt(m.refTotal), 'Total Referrals', 'All time', '#9d5cff')
      + _kpi(_fmt(m.refConverted), 'Converted', 'Successful refs', '#22d3a0')
      + _kpi(m.refConvRate + '%', 'Conversion Rate', 'Referral→signup', m.refConvRate >= 20 ? '#22d3a0' : '#D4AF37')
      + _kpi(_fmt(m.refVelocity), 'New Refs (30d)', 'Growth velocity', '#D4AF37')
      + '</div>';

    // ── Quality & Health ─────────────────────────────────────────────────
    html += _sectionHeader('Quality & Health');
    html += '<div class="p5-grid">'
      + _kpi(m.avgRating + '★', 'Avg Rating', m.reviewCount + ' approved reviews', '#D4AF37')
      + _kpi(_fmt(m.churnRisk), 'Churn Risk', 'Users >14d inactive', churnColor)
      + '</div>';

    // Churn risk users list
    if (m.churnRisk > 0) {
      html += '<div class="p5-card" style="margin-bottom:0">'
        + '<div style="font-size:0.65rem;font-weight:800;letter-spacing:2px;text-transform:uppercase;color:rgba(249,115,22,0.7);margin-bottom:10px">⚠ At-Risk Users</div>'
        + '<div id="p5ChurnUsersList" style="font-size:0.78rem;color:var(--muted,#888)">Loading…</div>'
        + '</div>';
      // Load churn users async
      setTimeout(async function () {
        var churnEl = document.getElementById('p5ChurnUsersList');
        if (!churnEl) return;
        var users = await D.getChurnRiskUsers();
        if (!users.length) { churnEl.textContent = 'No at-risk users found.'; return; }
        churnEl.innerHTML = users.slice(0, 8).map(function(u) {
          var daysInactive = u.last_active ? Math.floor((Date.now() - new Date(u.last_active).getTime()) / 86400000) : '?';
          return '<div class="p5-alert">Last active <strong>' + daysInactive + 'd ago</strong>'
            + ' · ' + (u.lessons_completed || 0) + ' lessons'
            + ' · ' + (u.ai_message_count || 0) + ' AI msgs'
            + ' · streak: ' + (u.current_streak || 0) + 'd</div>';
        }).join('');
      }, 300);
    }

    // Cache-bust button
    html += '<div style="margin-top:20px;text-align:right">'
      + '<button onclick="(function(){window._p5InvCacheCleared=true;' + '_investorRendered=false;' + 'document.getElementById(\'p5Section_investor\').innerHTML=\'' + _spinner().replace(/'/g, "\\'").replace(/\n/g,'') + '\';_renderInvestorMetrics();})()" '
      + 'style="background:none;border:1px solid rgba(255,255,255,0.1);border-radius:8px;color:var(--muted,#888);padding:6px 14px;font-size:0.72rem;cursor:pointer;font-family:inherit">↺ Refresh</button></div>';

    el.innerHTML = html;
    _investorRendered = true;
  }

  // ─────────────────────────────────────────────────────────────────────────
  // 2. COHORT ANALYTICS RENDERER
  // ─────────────────────────────────────────────────────────────────────────
  var _cohortRendered = false;

  async function _renderCohortAnalytics() {
    var el = document.getElementById('p5Section_cohort');
    if (!el || _cohortRendered) return;
    el.innerHTML = _spinner();
    var data = await D.getCohortAnalytics();
    if (!data || !data.cohorts.length) {
      el.innerHTML = '<div style="color:var(--muted);padding:20px 0;font-size:0.85rem">No cohort data yet. Data accumulates as users sign up over multiple months.</div>';
      return;
    }
    var cohorts = data.cohorts;

    var html = '';
    html += _sectionHeader('Signup Cohort Retention Table');
    html += '<div style="overflow-x:auto">'
      + '<table class="p5-cohort-table">'
      + '<thead><tr>'
      + '<th>Cohort</th><th>Signups</th><th>Onboarded</th><th>Activated</th><th>Paid</th><th>Avg Lessons</th><th>Avg Streak</th>'
      + '</tr></thead><tbody>';

    cohorts.forEach(function (c) {
      var paidColor   = c.paidRate   >= 10 ? '#22d3a0' : c.paidRate  >= 5 ? '#D4AF37' : '#f97316';
      var activColor  = c.activRate  >= 50 ? '#22d3a0' : c.activRate >= 25 ? '#D4AF37' : '#f97316';
      var obColor     = c.onboardRate >= 60 ? '#22d3a0' : c.onboardRate >= 30 ? '#D4AF37' : '#f97316';
      html += '<tr>'
        + '<td><strong>' + c.cohort + '</strong></td>'
        + '<td>' + c.signups + '</td>'
        + '<td><span style="color:' + obColor + '">' + c.onboarded + '</span> <span style="color:rgba(255,255,255,0.3);font-size:0.72rem">(' + c.onboardRate + '%)</span></td>'
        + '<td><span style="color:' + activColor + '">' + c.activated + '</span> <span style="color:rgba(255,255,255,0.3);font-size:0.72rem">(' + c.activRate + '%)</span></td>'
        + '<td><span style="color:' + paidColor + '">' + c.paid + '</span> <span style="color:rgba(255,255,255,0.3);font-size:0.72rem">(' + c.paidRate + '%)</span></td>'
        + '<td>' + c.avgLessons + '</td>'
        + '<td>' + c.avgStreak + 'd</td>'
        + '</tr>';
    });

    html += '</tbody></table></div>';

    // Cohort bar chart — paid conversion rate by cohort
    html += _sectionHeader('Paid Conversion Rate by Cohort');
    var maxPaid = Math.max.apply(null, cohorts.map(function(c){ return c.paidRate; })) || 1;
    html += '<div class="p5-card">';
    cohorts.forEach(function(c) {
      html += _barRow(c.cohort, c.paidRate + '%', maxPaid, '#D4AF37', c.paidRate);
    });
    html += '</div>';

    // Onboarding rate by cohort
    html += _sectionHeader('Onboarding Completion by Cohort');
    var maxOb = Math.max.apply(null, cohorts.map(function(c){ return c.onboardRate; })) || 1;
    html += '<div class="p5-card">';
    cohorts.forEach(function(c) {
      html += _barRow(c.cohort, c.onboardRate + '%', maxOb, '#9d5cff', c.onboardRate);
    });
    html += '</div>';

    el.innerHTML = html;
    _cohortRendered = true;
  }

  // ─────────────────────────────────────────────────────────────────────────
  // 3. LIFECYCLE ANALYTICS RENDERER
  // ─────────────────────────────────────────────────────────────────────────
  var _lifecycleRendered = false;

  async function _renderLifecycleAnalytics() {
    var el = document.getElementById('p5Section_lifecycle');
    if (!el || _lifecycleRendered) return;
    el.innerHTML = _spinner();

    var [lc, wellness, aiEng] = await Promise.all([
      D.getLifecycleAnalytics(),
      D.getWellnessEngagement(),
      D.getAIEngagementAnalytics()
    ]);

    if (!lc) { el.innerHTML = '<div style="color:var(--muted)">Failed to load lifecycle data.</div>'; return; }

    var stages = lc.stages;
    var rates  = lc.stageRates;
    var total  = lc.total;

    var STAGE_META = [
      { key: 'signup',     label: 'Signup',         color: '#888',    icon: '👤', desc: 'Registered, not yet started' },
      { key: 'onboarding', label: 'Onboarding',      color: '#9d5cff', icon: '📋', desc: 'In onboarding flow' },
      { key: 'activated',  label: 'Activated',       color: '#D4AF37', icon: '⚡', desc: 'Trial started or onboarding done' },
      { key: 'engaged',    label: 'Engaged',         color: '#f97316', icon: '🔥', desc: '3+ lessons or AI messages' },
      { key: 'retained',   label: 'Retained',        color: '#22d3a0', icon: '💎', desc: '7+ day streak or deep engagement' },
      { key: 'premium',    label: 'Premium',         color: '#D4AF37', icon: '👑', desc: 'Active paid subscription' },
      { key: 'churn_risk', label: 'Churn Risk',      color: '#ff6b6b', icon: '⚠',  desc: '21d+ inactive, previously engaged' }
    ];

    var html = '';
    html += _sectionHeader('User Lifecycle Distribution');
    html += '<div class="p5-grid">';
    STAGE_META.forEach(function(s) {
      html += _kpi(stages[s.key] || 0, s.label, rates[s.key] + '% of users', s.color);
    });
    html += '</div>';

    // Visual funnel (top 6 progressive stages)
    html += _sectionHeader('Lifecycle Funnel');
    html += '<div class="p5-card">';
    STAGE_META.slice(0, 6).forEach(function(s, i) {
      var cnt = stages[s.key] || 0;
      var w   = total > 0 ? cnt / total * 100 : 0;
      html += '<div class="p5-funnel-row">'
        + '<div style="width:20px;font-size:0.9rem">' + s.icon + '</div>'
        + '<div style="width:90px;font-size:0.75rem;color:var(--muted)">' + s.label + '</div>'
        + '<div class="p5-funnel-bar"><div class="p5-funnel-fill" style="width:' + w.toFixed(1) + '%"></div></div>'
        + '<div style="width:50px;text-align:right;font-size:0.75rem;color:' + s.color + ';font-weight:700">' + cnt + '</div>'
        + '<div style="width:40px;text-align:right;font-size:0.68rem;color:rgba(255,255,255,0.3)">' + rates[s.key] + '%</div>'
        + '</div>';
    });
    html += '</div>';

    // Wellness engagement
    if (wellness) {
      html += _sectionHeader('Wellness Engagement Intelligence');
      html += '<div class="p5-two-col">';

      // Streak distribution
      html += '<div class="p5-card"><div style="font-size:0.68rem;font-weight:700;letter-spacing:1.5px;text-transform:uppercase;color:rgba(255,255,255,0.3);margin-bottom:10px">Streak Distribution</div>';
      var strBuckets = wellness.streakBuckets;
      var maxStr = Math.max.apply(null, Object.values(strBuckets)) || 1;
      Object.keys(strBuckets).forEach(function(k) {
        html += _barRow(k + ' days', strBuckets[k], maxStr, '#22d3a0');
      });
      html += '</div>';

      // Mood anxiety distribution
      html += '<div class="p5-card"><div style="font-size:0.68rem;font-weight:700;letter-spacing:1.5px;text-transform:uppercase;color:rgba(255,255,255,0.3);margin-bottom:10px">Anxiety Level Distribution</div>';
      var mb = wellness.moodBuckets;
      var maxMood = Math.max(mb.low, mb.moderate, mb.high, 1);
      html += _barRow('Low (1-3)', mb.low, maxMood, '#22d3a0');
      html += _barRow('Moderate (4-6)', mb.moderate, maxMood, '#D4AF37');
      html += _barRow('High (7-10)', mb.high, maxMood, '#ff6b6b');
      html += '<div style="margin-top:10px;padding-top:10px;border-top:1px solid rgba(255,255,255,0.06);font-size:0.78rem">Platform avg anxiety: <strong style="color:#D4AF37">' + wellness.avgAnxiety + '/10</strong></div>';
      html += '</div>';

      html += '</div>';

      html += '<div class="p5-grid" style="margin-top:12px">'
        + _kpi(wellness.avgEngScore, 'Avg Engagement Score', '/100 composite')
        + _kpi(wellness.highEngUsers, 'High Engagement', 'Score ≥60')
        + _kpi(wellness.lessonUsers, 'Lesson Users', 'Completed ≥1')
        + _kpi(wellness.completedLessons, 'Total Completions', 'All lessons')
        + '</div>';
    }

    // AI engagement
    if (aiEng) {
      html += _sectionHeader('AI Engagement Analytics');
      html += '<div class="p5-grid">'
        + _kpi(aiEng.totalUniqueAIUsers, 'Unique AI Users', 'Total', '#9d5cff')
        + _kpi(aiEng.avgSessions, 'Avg Sessions/User', 'Per user', '#9d5cff')
        + _kpi(aiEng.avgDepth, 'Avg Conv. Depth', 'Msgs per session', '#D4AF37')
        + _kpi(aiEng.aiRetentionRate + '%', 'AI Retention Rate', '3+ sessions', aiEng.aiRetentionRate >= 30 ? '#22d3a0' : '#D4AF37')
        + _kpi(aiEng.highRecall, 'High-Recall Memories', 'Referenced 3+ times', '#22d3a0')
        + '</div>';

      // Memory categories
      if (Object.keys(aiEng.memCats).length) {
        html += '<div class="p5-card" style="margin-bottom:0">'
          + '<div style="font-size:0.68rem;font-weight:700;letter-spacing:1.5px;text-transform:uppercase;color:rgba(255,255,255,0.3);margin-bottom:10px">AI Memory Categories</div>'
          + '<div style="display:flex;flex-wrap:wrap;gap:8px">';
        var maxCat = Math.max.apply(null, Object.values(aiEng.memCats)) || 1;
        Object.keys(aiEng.memCats).sort(function(a,b){ return aiEng.memCats[b] - aiEng.memCats[a]; }).forEach(function(cat) {
          var cnt = aiEng.memCats[cat];
          html += '<div style="background:rgba(34,211,160,0.06);border:1px solid rgba(34,211,160,0.15);border-radius:20px;padding:5px 14px;font-size:0.78rem">'
            + cat + ' <span style="color:#22d3a0;font-weight:700">(' + cnt + ')</span></div>';
        });
        html += '</div></div>';
      }
    }

    el.innerHTML = html;
    _lifecycleRendered = true;
  }

  // ─────────────────────────────────────────────────────────────────────────
  // 4. CONVERSION FUNNEL RENDERER
  // ─────────────────────────────────────────────────────────────────────────
  var _conversionRendered = false;

  async function _renderConversionFunnel() {
    var el = document.getElementById('p5Section_conversion');
    if (!el || _conversionRendered) return;
    el.innerHTML = _spinner();
    var data = await D.getConversionFunnel();
    if (!data) { el.innerHTML = '<div style="color:var(--muted)">Failed to load funnel data.</div>'; return; }

    var funnel      = data.funnel;
    var tierFunnel  = data.tierFunnel;
    var tierRevenue = data.tierRevenue;
    var total       = data.total;

    var html = '';
    html += _sectionHeader('Conversion Funnel');
    html += '<div class="p5-card">';

    funnel.forEach(function (step, i) {
      var dropOff = i > 0 ? parseFloat((funnel[i-1].pct - step.pct).toFixed(1)) : 0;
      var fillColor = step.pct >= 50 ? '#22d3a0' : step.pct >= 20 ? '#D4AF37' : '#9d5cff';
      html += '<div class="p5-funnel-row">'
        + '<div style="width:16px;height:16px;border-radius:50%;background:' + fillColor + ';flex-shrink:0"></div>'
        + '<div style="flex:1;min-width:0">'
        + '<div style="display:flex;justify-content:space-between;font-size:0.78rem;margin-bottom:4px">'
        + '<span>' + step.stage + '</span>'
        + '<span style="color:' + fillColor + ';font-weight:700">' + step.count + '</span></div>'
        + '<div class="p5-funnel-bar"><div class="p5-funnel-fill" style="width:' + step.pct + '%"></div></div>'
        + '<div style="display:flex;justify-content:space-between;font-size:0.68rem;color:rgba(255,255,255,0.3);margin-top:3px">'
        + '<span>' + step.pct + '% of total</span>'
        + (dropOff > 0 ? '<span style="color:#f97316">▼ ' + dropOff + '% drop-off</span>' : '')
        + '</div></div></div>';
    });

    html += '</div>';

    // Drop-off analysis
    html += _sectionHeader('Drop-Off Analysis');
    var maxDropOff = 0;
    var dropOffs = funnel.slice(1).map(function(step, i) {
      var drop = parseFloat((funnel[i].pct - step.pct).toFixed(1));
      if (drop > maxDropOff) maxDropOff = drop;
      return { from: funnel[i].stage, to: step.stage, drop };
    }).sort(function(a, b){ return b.drop - a.drop; });

    html += '<div class="p5-card">';
    dropOffs.forEach(function (d) {
      var severity = d.drop >= 30 ? '#ff6b6b' : d.drop >= 15 ? '#f97316' : '#D4AF37';
      html += '<div style="display:flex;justify-content:space-between;align-items:center;padding:8px 0;border-bottom:1px solid rgba(255,255,255,0.04)">'
        + '<div style="font-size:0.78rem">' + d.from + ' → ' + d.to + '</div>'
        + '<div style="font-size:0.82rem;font-weight:700;color:' + severity + '">-' + d.drop + '%</div>'
        + '</div>';
    });
    html += '</div>';

    // Tier premium analytics
    html += _sectionHeader('Premium Tier Analytics');
    html += '<div class="p5-grid-wide">';
    var tierColors = { Core: '#9d5cff', Executive: '#D4AF37', Elite: '#22d3a0' };
    var tierPrices = { Core: 297.97, Executive: 497.97, Elite: 997.97 };
    ['Core','Executive','Elite'].forEach(function(t) {
      var cnt = tierFunnel[t] || 0;
      var rev = parseFloat((tierRevenue[t] || 0).toFixed(2));
      var pct = data.total > 0 ? parseFloat((cnt / data.total * 100).toFixed(1)) : 0;
      html += '<div class="p5-card-gold">'
        + '<div style="font-size:0.65rem;font-weight:800;letter-spacing:2px;text-transform:uppercase;color:' + tierColors[t] + ';margin-bottom:10px">' + t + ' Plan</div>'
        + '<div style="font-size:1.6rem;font-weight:800;color:' + tierColors[t] + '">' + cnt + '</div>'
        + '<div style="font-size:0.72rem;color:var(--muted,#888);margin-bottom:8px">subscribers</div>'
        + _pbar(pct, tierColors[t], '4px')
        + '<div style="font-size:0.68rem;color:rgba(255,255,255,0.3);margin-top:4px;margin-bottom:12px">' + pct + '% conversion rate</div>'
        + '<div style="font-size:1.1rem;font-weight:700;color:#D4AF37">£' + _fmt(rev) + '</div>'
        + '<div style="font-size:0.68rem;color:var(--muted,#888)">Total revenue</div>'
        + '</div>';
    });
    html += '</div>';

    el.innerHTML = html;
    _conversionRendered = true;
  }

  // ─────────────────────────────────────────────────────────────────────────
  // 5. EXPORT PANEL
  // ─────────────────────────────────────────────────────────────────────────
  function _renderExportPanel() {
    var el = document.getElementById('p5Section_export');
    if (!el) return;

    var EXPORTS = [
      { type: 'users',         label: 'User Data',          desc: 'All profiles with lifecycle stage and tier', icon: '👤' },
      { type: 'subscriptions', label: 'Subscriptions',      desc: 'All paid subscriptions with conversion data', icon: '💳' },
      { type: 'engagement',    label: 'Engagement Stats',   desc: 'Lessons, streaks, AI usage, check-ins per user', icon: '📊' },
      { type: 'referrals',     label: 'Referral Data',      desc: 'All referrals with conversion status', icon: '🔗' },
      { type: 'onboarding',    label: 'Onboarding Profiles', desc: 'Anxiety types, severity, tier choices', icon: '📋' }
    ];

    var html = _sectionHeader('CSV Data Export');
    html += '<div style="font-size:0.82rem;color:var(--muted,#888);margin-bottom:20px;line-height:1.6">'
      + 'Export live data from Supabase as CSV. Exports reflect the current state of your database. '
      + 'Each download triggers a fresh Supabase query (not cached).</div>';

    html += '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:14px">';
    EXPORTS.forEach(function(exp) {
      html += '<div class="p5-card" style="display:flex;flex-direction:column;gap:8px">'
        + '<div style="display:flex;align-items:center;gap:10px">'
        + '<span style="font-size:1.3rem">' + exp.icon + '</span>'
        + '<div><div style="font-weight:700;font-size:0.88rem">' + exp.label + '</div>'
        + '<div style="font-size:0.73rem;color:var(--muted,#888)">' + exp.desc + '</div></div></div>'
        + '<button class="p5-export-btn" onclick="p5ExportCSV(\'' + exp.type + '\',this)">'
        + '⬇ Download ' + exp.label + ' CSV</button>'
        + '</div>';
    });
    html += '</div>';

    // Daily snapshot section
    html += _sectionHeader('Daily Snapshot History');
    html += '<div id="p5SnapshotTable">' + _spinner() + '</div>';
    html += '<div style="margin-top:12px">'
      + '<button class="p5-export-btn" onclick="p5WriteSnapshot(this)">📸 Record Today\'s Snapshot</button>'
      + '</div>';

    el.innerHTML = html;

    // Load snapshots
    setTimeout(async function() {
      var snapEl = document.getElementById('p5SnapshotTable');
      if (!snapEl) return;
      var snaps = await D.getDailySnapshots(14);
      if (!snaps.length) { snapEl.innerHTML = '<div style="color:var(--muted);font-size:0.82rem;padding:12px 0">No snapshots recorded yet. Click "Record Today\'s Snapshot" to start.</div>'; return; }
      snapEl.innerHTML = '<div style="overflow-x:auto"><table class="p5-cohort-table">'
        + '<thead><tr><th>Date</th><th>Total Users</th><th>New Today</th><th>Paid</th><th>AI Sessions</th><th>Mood Logs</th><th>Lessons</th><th>Revenue</th></tr></thead>'
        + '<tbody>'
        + snaps.map(function(s) {
            return '<tr>'
              + '<td><strong>' + s.snapshot_date + '</strong></td>'
              + '<td>' + (s.total_signups || 0) + '</td>'
              + '<td style="color:#22d3a0">' + (s.new_signups_today || 0) + '</td>'
              + '<td style="color:#D4AF37">' + (s.paid_users || 0) + '</td>'
              + '<td>' + (s.ai_sessions || 0) + '</td>'
              + '<td>' + (s.mood_logs || 0) + '</td>'
              + '<td>' + (s.lessons_completed || 0) + '</td>'
              + '<td style="color:#D4AF37">£' + parseFloat(s.revenue_gbp || 0).toFixed(2) + '</td>'
              + '</tr>';
          }).join('')
        + '</tbody></table></div>';
    }, 100);
  }

  // Global: triggered by export buttons
  global.p5ExportCSV = async function (type, btn) {
    if (btn) { btn.textContent = '⏳ Exporting…'; btn.disabled = true; }
    try {
      var csv = await D.buildCSVExport(type);
      if (!csv) throw new Error('No data');
      var blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      var url  = URL.createObjectURL(blob);
      var a    = document.createElement('a');
      a.href   = url;
      a.download = 'anxietycore_' + type + '_' + new Date().toISOString().slice(0,10) + '.csv';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      if (btn) { btn.textContent = '✅ Downloaded'; setTimeout(function(){ btn.textContent = '⬇ Download ' + type.charAt(0).toUpperCase() + type.slice(1) + ' CSV'; btn.disabled = false; }, 2500); }
    } catch(e) {
      console.error('[p5] CSV export failed:', e);
      if (btn) { btn.textContent = '❌ Failed'; btn.disabled = false; }
    }
  };

  global.p5WriteSnapshot = async function (btn) {
    if (btn) { btn.textContent = '⏳ Recording…'; btn.disabled = true; }
    try {
      await D.writeDailySnapshot();
      if (btn) { btn.textContent = '✅ Snapshot Recorded'; btn.disabled = false; }
      // Reload snapshot table
      var snapEl = document.getElementById('p5SnapshotTable');
      if (snapEl) { snapEl.innerHTML = _spinner(); }
      var snaps = await D.getDailySnapshots(14);
      if (snapEl && snaps.length) {
        snapEl.innerHTML = '<div style="overflow-x:auto"><table class="p5-cohort-table"><thead><tr><th>Date</th><th>Total</th><th>New</th><th>Paid</th><th>AI</th><th>Moods</th><th>Lessons</th><th>Revenue</th></tr></thead><tbody>'
          + snaps.map(function(s){ return '<tr><td>' + s.snapshot_date + '</td><td>' + (s.total_signups||0) + '</td><td style="color:#22d3a0">' + (s.new_signups_today||0) + '</td><td style="color:#D4AF37">' + (s.paid_users||0) + '</td><td>' + (s.ai_sessions||0) + '</td><td>' + (s.mood_logs||0) + '</td><td>' + (s.lessons_completed||0) + '</td><td style="color:#D4AF37">£' + parseFloat(s.revenue_gbp||0).toFixed(2) + '</td></tr>'; }).join('')
          + '</tbody></table></div>';
      }
    } catch(e) {
      console.error('[p5] snapshot write failed:', e);
      if (btn) { btn.textContent = '❌ Failed'; btn.disabled = false; }
    }
  };

  // ─────────────────────────────────────────────────────────────────────────
  // 6. PATCH renderAdminDashboard + showScreen
  // ─────────────────────────────────────────────────────────────────────────
  function _patchRenderAdminDashboardP5() {
    var _orig = global.renderAdminDashboard;
    if (typeof _orig !== 'function') return;
    global.renderAdminDashboard = function () {
      _orig.apply(this, arguments);
      setTimeout(function () { _injectAdminPhase5Tabs(); _patchExistingTabSwitchers(); }, 600);
    };
  }

  // Refresh investor tab render flag when navigating away and back
  function _patchShowScreenP5() {
    var _orig = global.showScreen;
    if (typeof _orig !== 'function') return;
  // v26: showScreen re-assignment removed — AC_ROUTER handles routing
  // Original logic converted to use screenActivated event or onEnter callback.
  }

  // ─────────────────────────────────────────────────────────────────────────
  // BOOT
  // ─────────────────────────────────────────────────────────────────────────
  var _bootAttempts = 0;

  function _boot() {
    _bootAttempts++;
    if (!_depsReady()) {
      if (_bootAttempts < 20) setTimeout(_boot, 800);
      else console.error('[phase5.js] AnxietyCoreData p5 functions not available after 16s');
      return;
    }
    D = global.AnxietyCoreData;

    setTimeout(function () {
      _patchRenderAdminDashboardP5();
      _patchShowScreenP5();
      _patchExistingTabSwitchers();

      // If admin is already visible
      if (document.getElementById('p2AdminControls')) {
        setTimeout(function () {
          _injectAdminPhase5Tabs();
        }, 200);
      }

      console.log('[phase5.js] Phase 5 analytics engine booted.');
    }, 150);
  }

  if (document.readyState === 'complete' || document.readyState === 'interactive') {
    _boot();
  } else {
    document.addEventListener('DOMContentLoaded', _boot, { once: true });
  }

  // Expose for console debugging / manual triggers
  global.AnxietyCorePhase5 = {
    renderInvestor:   _renderInvestorMetrics,
    renderCohort:     _renderCohortAnalytics,
    renderLifecycle:  _renderLifecycleAnalytics,
    renderConversion: _renderConversionFunnel,
    renderExport:     _renderExportPanel,
    injectTabs:       _injectAdminPhase5Tabs
  };

}(window));
