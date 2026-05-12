/**
 * AnxietyCore — phase8.js
 * Enterprise Expansion + Clinician Portal + B2B Platform
 *
 * Non-destructive. All existing systems preserved.
 * Adds:
 *   1. Role-aware boot: detects clinician / org_admin / coach on auth hydration
 *   2. Clinician Portal screen (#clinician) — assigned users, mood trends,
 *      lesson progress, AI engagement summary, encouragement prompts, notes
 *   3. Organization Dashboard screen (#orgdash) — team wellness overview,
 *      participation health, burnout radar, program assignments
 *   4. Enterprise Onboarding screen (#enterpriseob) — org creation + clinician
 *      application flow
 *   5. Settings: Consent & Privacy section — user controls what org/clinician sees
 *   6. Dashboard: Encouragement Prompts inbox — surfaces clinician messages
 *   7. Dashboard: Assigned Programs panel — shows active wellness programs
 *   8. Admin: Enterprise Management tab — org list, clinician approvals,
 *      invite management, enterprise analytics summary
 *   9. Reporting: CSV export trigger for org admins
 *  10. Notification integration: prompt unread count on dashboard
 */
(function (global) {
  'use strict';

  var _bootAttempts = 0;
  function _depsReady() {
    return typeof global.AnxietyCoreData !== 'undefined'
      && typeof global.AnxietyCoreData.getOrganization === 'function';
  }
  var D;

  // ─────────────────────────────────────────────────────────────────────────
  // HELPERS
  // ─────────────────────────────────────────────────────────────────────────
  function _uid()   { return global.currentSupabaseUser && global.currentSupabaseUser.id; }
  function _role()  { return (global.currentSupabaseUser && global.currentSupabaseUser.role) || 'user'; }
  function _uName() {
    var u = global.currentSupabaseUser;
    return (u && (u.displayName || u.email || '')).split('@')[0] || 'there';
  }

  var _ENTERPRISE_ROLES = ['clinician','coach','organization_admin','admin'];

  function _isEnterpriseUser()  { return _ENTERPRISE_ROLES.includes(_role()); }
  function _isClinician()       { return ['clinician','coach'].includes(_role()); }
  function _isOrgAdmin()        { return ['organization_admin','admin'].includes(_role()); }
  function _isGlobalAdmin()     { return _role() === 'admin'; }

  function _showToast(msg, color) {
    if (typeof global.showToast === 'function') { global.showToast(msg); return; }
    var el = document.getElementById('p6Toast') || document.getElementById('p7Toast');
    if (!el) return;
    if (color) el.style.borderColor = color;
    el.textContent = msg;
    el.style.opacity = '1'; el.style.transform = 'translateX(-50%) translateY(0)';
    setTimeout(function () { el.style.opacity = '0'; el.style.transform = 'translateX(-50%) translateY(20px)'; }, 3500);
  }

  function _spinner() {
    return '<div style="display:flex;align-items:center;gap:10px;padding:24px 0;color:rgba(255,255,255,0.3);font-size:0.82rem">'
      + '<div style="width:14px;height:14px;border:2px solid rgba(212,175,55,0.15);border-top-color:#D4AF37;'
      + 'border-radius:50%;animation:p6spin 0.7s linear infinite"></div>Loading…</div>';
  }

  function _goldHdr(t) {
    return '<div style="font-size:0.65rem;font-weight:800;letter-spacing:2.5px;text-transform:uppercase;'
      + 'color:rgba(212,175,55,0.6);margin:18px 0 10px;padding-bottom:6px;border-bottom:1px solid rgba(212,175,55,0.08)">'
      + t + '</div>';
  }

  function _card(html, extra) {
    return '<div style="background:rgba(255,255,255,0.025);border:1px solid rgba(255,255,255,0.06);'
      + 'border-radius:14px;padding:18px;margin-bottom:14px;' + (extra||'') + '">' + html + '</div>';
  }

  function _kpi(val, label, sub, color) {
    return '<div style="background:rgba(255,255,255,0.02);border:1px solid rgba(255,255,255,0.05);'
      + 'border-radius:12px;padding:14px;text-align:center">'
      + '<div style="font-size:1.4rem;font-weight:800;color:' + (color||'#D4AF37') + '">' + val + '</div>'
      + '<div style="font-size:0.72rem;font-weight:700;color:rgba(255,255,255,0.5);margin-top:4px">' + label + '</div>'
      + (sub ? '<div style="font-size:0.65rem;color:rgba(255,255,255,0.25);margin-top:2px">' + sub + '</div>' : '')
      + '</div>';
  }

  function _pbar(pct, color) {
    return '<div style="background:rgba(255,255,255,0.05);border-radius:99px;height:5px;overflow:hidden;margin-top:6px">'
      + '<div style="width:' + Math.min(100, pct) + '%;height:100%;background:' + (color||'#D4AF37') + ';border-radius:99px;transition:width 0.6s ease"></div></div>';
  }

  function _escHtml(s) {
    return String(s||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  }

  function _timeAgo(ts) {
    if (!ts) return 'Never';
    var d = (Date.now() - new Date(ts).getTime()) / 1000;
    if (d < 60)     return 'just now';
    if (d < 3600)   return Math.floor(d/60) + 'm ago';
    if (d < 86400)  return Math.floor(d/3600) + 'h ago';
    if (d < 604800) return Math.floor(d/86400) + 'd ago';
    return new Date(ts).toLocaleDateString('en-GB', { day:'numeric', month:'short' });
  }

  // ─────────────────────────────────────────────────────────────────────────
  // 1. ROLE-AWARE BOOT — inject enterprise nav after auth resolves
  // ─────────────────────────────────────────────────────────────────────────
  function _installRoleAwareHook() {
    // Poll for auth resolution
    var attempts = 0;
    var poll = setInterval(function () {
      attempts++;
      if (attempts > 40) { clearInterval(poll); return; }
      if (!global.currentSupabaseUser) return;
      clearInterval(poll);
      _onAuthResolved();
    }, 300);
  }

  function _onAuthResolved() {
    if (_isEnterpriseUser()) {
      _injectEnterpriseNav();
      _injectEnterpriseScreens();
      // Check for encouragement prompts
      setTimeout(_checkEncouragementPrompts, 2000);
    }
    // Always inject consent settings
    if (_uid()) {
      setTimeout(_injectConsentSettings, 1500);
    }
  }

  // ─────────────────────────────────────────────────────────────────────────
  // 2. ENTERPRISE NAV INJECTION
  // ─────────────────────────────────────────────────────────────────────────
  function _injectEnterpriseNav() {
    var navLinks = document.querySelector('.nav-links');
    if (!navLinks) return;

    var navItems = [];
    if (_isClinician()) {
      navItems.push({ id: 'clinician', label: '🩺 Clinician Portal', role: 'clinician' });
    }
    if (_isOrgAdmin()) {
      navItems.push({ id: 'orgdash', label: '🏢 Org Dashboard', role: 'org' });
    }

    navItems.forEach(function(item) {
      var linkId = 'p8NavLink_' + item.id;
      if (document.getElementById(linkId)) return;
      var link = document.createElement('a');
      link.id = linkId; link.href = '#';
      link.textContent = item.label;
      link.onclick = function(e) { e.preventDefault(); global.showScreen(item.id); };
      navLinks.appendChild(link);

      // Mobile nav
      var mob = document.getElementById('mobileMenu');
      if (mob) {
        var mLink = link.cloneNode(true);
        mLink.id = linkId + '_mobile';
        mLink.onclick = function(e) { e.preventDefault(); global.showScreen(item.id); if(mob) mob.style.display='none'; };
        mob.appendChild(mLink);
      }
    });
  }

  // ─────────────────────────────────────────────────────────────────────────
  // 3. ENTERPRISE SCREENS INJECTION
  // ─────────────────────────────────────────────────────────────────────────
  function _injectEnterpriseScreens() {
    if (_isClinician())  _injectClinicianScreen();
    if (_isOrgAdmin())   _injectOrgDashScreen();
    _injectEnterpriseObScreen();
  }

  // ─────────────────────────────────────────────────────────────────────────
  // 4. CLINICIAN PORTAL SCREEN
  // ─────────────────────────────────────────────────────────────────────────
  var _clinicianClients      = [];
  var _selectedClientId      = null;
  var _clinicianTabRendered  = {};

  function _injectClinicianScreen() {
    if (document.getElementById('clinician')) return;
    var screen = document.createElement('div');
    screen.id = 'clinician';
    screen.className = 'screen';
    screen.innerHTML = '<div style="max-width:1100px;margin:0 auto;padding:36px 24px 80px">'
      + '<div style="margin-bottom:28px">'
      + '<div style="font-size:0.72rem;font-weight:700;letter-spacing:2px;text-transform:uppercase;color:rgba(212,175,55,0.7);margin-bottom:6px">Clinician Portal</div>'
      + '<h1 style="font-size:1.8rem;font-weight:900;letter-spacing:-0.5px;margin:0 0 6px">Client Recovery Overview</h1>'
      + '<p style="color:rgba(255,255,255,0.4);font-size:0.85rem;margin:0">Aggregate wellness insights for your assigned clients. Personal conversations remain private unless shared by consent.</p>'
      + '</div>'
      + '<div id="p8ClinicianWrap" style="display:grid;grid-template-columns:280px 1fr;gap:24px;align-items:start">'
      + '<div id="p8ClientList">' + _spinner() + '</div>'
      + '<div id="p8ClientDetail"><div style="color:rgba(255,255,255,0.3);font-size:0.85rem;padding:40px 0;text-align:center">Select a client to view their recovery overview</div></div>'
      + '</div>'
      + '<style>'
      + '#p8ClinicianWrap { } @media(max-width:720px){#p8ClinicianWrap{grid-template-columns:1fr!important}}'
      + '.p8-client-card{padding:12px 14px;border-radius:10px;border:1px solid rgba(255,255,255,0.06);cursor:pointer;margin-bottom:8px;transition:all 0.15s}'
      + '.p8-client-card:hover{background:rgba(255,255,255,0.04)}'
      + '.p8-client-card.active{background:rgba(212,175,55,0.06);border-color:rgba(212,175,55,0.25)}'
      + '.p8-tab-bar{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:16px}'
      + '.p8-tab{padding:7px 14px;border-radius:8px;font-size:0.78rem;font-weight:600;cursor:pointer;font-family:inherit;background:rgba(255,255,255,0.03);border:1px solid rgba(255,255,255,0.08);color:rgba(255,255,255,0.5);transition:all 0.15s}'
      + '.p8-tab.active{background:rgba(212,175,55,0.1);border-color:rgba(212,175,55,0.3);color:#D4AF37}'
      + '</style>'
      + '</div>';
    document.body.appendChild(screen);
  }

  async function _loadClinicianPortal() {
    var uid = _uid();
    if (!uid) return;
    var listEl = document.getElementById('p8ClientList');
    if (!listEl) return;
    listEl.innerHTML = _spinner();

    // Get org + members
    var org = await D.getUserOrganization(uid);
    if (!org) {
      listEl.innerHTML = '<div style="color:rgba(255,255,255,0.3);font-size:0.82rem">No organisation assigned. Contact your administrator.</div>';
      return;
    }
    var members = await D.getOrgMembersWithProfiles(org.id);
    _clinicianClients = members.filter(function(m){ return m.org_role === 'member'; });

    if (!_clinicianClients.length) {
      listEl.innerHTML = '<div style="color:rgba(255,255,255,0.3);font-size:0.82rem">No clients assigned yet.</div>';
      return;
    }

    var html = '<div style="font-size:0.65rem;font-weight:800;letter-spacing:2px;text-transform:uppercase;color:rgba(255,255,255,0.25);margin-bottom:10px">Clients (' + _clinicianClients.length + ')</div>';
    _clinicianClients.forEach(function(m, i) {
      var s = m.stats || {};
      var p = m.profile || {};
      var lastActiveText = s.last_active ? _timeAgo(s.last_active) : 'Never';
      var hasConsent = ['clinician_view','full'].includes(p.consent_level);
      var riskColor = !s.last_active || (Date.now()-new Date(s.last_active).getTime())/86400000 > 7 ? '#f97316' : '#22d3a0';
      html += '<div class="p8-client-card" id="p8CC_' + i + '" onclick="p8SelectClient(' + i + ')">'
        + '<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:4px">'
        + '<div style="font-size:0.85rem;font-weight:700">Client ' + (i+1) + '</div>'
        + '<div style="width:7px;height:7px;border-radius:50%;background:' + riskColor + ';flex-shrink:0"></div>'
        + '</div>'
        + '<div style="font-size:0.72rem;color:rgba(255,255,255,0.3)">'
        + (s.current_streak||0) + 'd streak · ' + (s.lessons_completed||0) + ' lessons · ' + lastActiveText
        + '</div>'
        + (!hasConsent ? '<div style="font-size:0.65rem;color:rgba(249,115,22,0.6);margin-top:3px">⚠ Limited view (no consent)</div>' : '')
        + '</div>';
    });
    listEl.innerHTML = html;

    // Auto-select first
    if (_clinicianClients.length > 0) p8SelectClient(0);
  }

  global.p8SelectClient = async function (idx) {
    _selectedClientId = idx;
    // Update active state
    document.querySelectorAll('.p8-client-card').forEach(function(c){ c.classList.remove('active'); });
    var card = document.getElementById('p8CC_' + idx);
    if (card) card.classList.add('active');

    var detailEl = document.getElementById('p8ClientDetail');
    if (!detailEl) return;
    detailEl.innerHTML = _spinner();

    var member = _clinicianClients[idx];
    if (!member) return;

    var s = member.stats || {};
    var p = member.profile || {};
    var hasConsent = ['clinician_view','full'].includes(p.consent_level);
    var uid = _uid();
    var clientId = member.user_id;

    // Fetch mood trend if consented
    var moodLogs = hasConsent ? await D.getMoodLogs(clientId, 14) : [];
    var notes    = await D.getClinicianNotes(uid, clientId);
    var programs = await D.getUserProgramAssignments(clientId);

    var html = '';

    // Header
    html += '<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:20px;flex-wrap:wrap;gap:10px">'
      + '<div>'
      + '<div style="font-size:1.1rem;font-weight:800">Client ' + (idx+1) + ' Overview</div>'
      + '<div style="font-size:0.75rem;color:rgba(255,255,255,0.3);margin-top:2px">'
      + (hasConsent ? 'Full view — client has granted consent' : '⚠ Aggregate view only — no consent granted')
      + '</div></div>'
      + '<button onclick="p8ShowEncourageModal(\'' + clientId + '\')" style="background:rgba(212,175,55,0.1);border:1px solid rgba(212,175,55,0.25);border-radius:8px;color:#D4AF37;padding:8px 14px;font-size:0.78rem;font-weight:700;cursor:pointer;font-family:inherit">💛 Send Encouragement</button>'
      + '</div>';

    // Key metrics
    html += _goldHdr('Recovery Metrics');
    html += '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(110px,1fr));gap:10px;margin-bottom:16px">'
      + _kpi(s.current_streak||0,    'Streak',      's current', '#D4AF37')
      + _kpi(s.lessons_completed||0, 'Lessons',     'completed',  '#9d5cff')
      + _kpi(s.mood_log_count||0,    'Check-Ins',   'total',      '#22d3a0')
      + _kpi(s.ai_message_count||0,  'AI Sessions', 'total',      '#f97316')
      + _kpi(s.active_days||0,       'Active Days', 'total',      '#D4AF37')
      + '</div>';

    // Mood trend (consent-gated)
    if (hasConsent && moodLogs.length) {
      html += _goldHdr('Mood Trend (14 days)');
      html += _card(
        '<div style="display:flex;align-items:flex-end;gap:4px;height:48px">'
        + moodLogs.slice(0,14).reverse().map(function(log) {
            var score = parseFloat(log.anxiety_score) || 5;
            var h     = Math.round(score/10*48);
            var color = score <= 3 ? '#22d3a0' : score <= 6 ? '#D4AF37' : '#f97316';
            return '<div style="flex:1;height:' + h + 'px;background:' + color + ';border-radius:3px 3px 0 0;opacity:0.8" title="' + score + '/10 · ' + log.log_date + '"></div>';
          }).join('')
        + '</div>'
        + '<div style="display:flex;justify-content:space-between;font-size:0.65rem;color:rgba(255,255,255,0.25);margin-top:4px"><span>14d ago</span><span>today</span></div>',
        'padding:14px 16px'
      );
    } else if (!hasConsent) {
      html += _card('<div style="font-size:0.82rem;color:rgba(255,255,255,0.35);text-align:center;padding:8px 0">Detailed mood data requires client consent</div>');
    }

    // Programs
    if (programs.length) {
      html += _goldHdr('Assigned Programmes');
      html += programs.map(function(a) {
        var prog = a.program || {};
        return _card(
          '<div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:8px">'
          + '<div><div style="font-size:0.88rem;font-weight:700">' + _escHtml(prog.name||'Programme') + '</div>'
          + '<div style="font-size:0.72rem;color:rgba(255,255,255,0.3);margin-top:2px">' + (prog.program_type||'') + ' · ' + (prog.duration_weeks||4) + ' weeks</div></div>'
          + '<div style="font-size:0.85rem;font-weight:800;color:#D4AF37">' + (a.progress_pct||0) + '%</div>'
          + '</div>'
          + _pbar(a.progress_pct||0, '#D4AF37')
        );
      }).join('');
    }

    // Clinician notes
    html += _goldHdr('Your Notes');
    html += '<div id="p8NotesPanel">';
    if (notes.length) {
      html += notes.slice(0,5).map(function(n) {
        return '<div style="padding:10px 0;border-bottom:1px solid rgba(255,255,255,0.04)">'
          + '<div style="font-size:0.72rem;color:rgba(212,175,55,0.6);margin-bottom:3px">' + (n.note_type||'observation').toUpperCase() + ' · ' + _timeAgo(n.created_at) + '</div>'
          + '<div style="font-size:0.82rem;color:rgba(255,255,255,0.8);line-height:1.5">' + _escHtml(n.content) + '</div>'
          + '</div>';
      }).join('');
    } else {
      html += '<div style="font-size:0.82rem;color:rgba(255,255,255,0.25);padding:8px 0">No notes yet.</div>';
    }
    html += '</div>';
    html += '<div style="display:flex;gap:8px;margin-top:12px;flex-wrap:wrap">'
      + '<button onclick="p8ShowNoteModal(\'' + clientId + '\')" style="background:rgba(124,58,237,0.1);border:1px solid rgba(124,58,237,0.2);border-radius:8px;color:#9d5cff;padding:7px 14px;font-size:0.78rem;font-weight:600;cursor:pointer;font-family:inherit">+ Add Note</button>'
      + '<button onclick="p8ShowProgramAssignModal(\'' + clientId + '\')" style="background:rgba(34,211,160,0.06);border:1px solid rgba(34,211,160,0.15);border-radius:8px;color:#22d3a0;padding:7px 14px;font-size:0.78rem;font-weight:600;cursor:pointer;font-family:inherit">📋 Assign Programme</button>'
      + '</div>';

    detailEl.innerHTML = html;
  };

  // ─────────────────────────────────────────────────────────────────────────
  // 5. ORGANISATION DASHBOARD SCREEN
  // ─────────────────────────────────────────────────────────────────────────
  var _orgDashRendered = false;
  var _currentOrg     = null;

  function _injectOrgDashScreen() {
    if (document.getElementById('orgdash')) return;
    var screen = document.createElement('div');
    screen.id = 'orgdash';
    screen.className = 'screen';
    screen.innerHTML = '<div style="max-width:1100px;margin:0 auto;padding:36px 24px 80px">'
      + '<div style="display:flex;align-items:flex-start;justify-content:space-between;margin-bottom:28px;flex-wrap:wrap;gap:12px">'
      + '<div>'
      + '<div style="font-size:0.72rem;font-weight:700;letter-spacing:2px;text-transform:uppercase;color:rgba(212,175,55,0.7);margin-bottom:6px">Organisation Dashboard</div>'
      + '<h1 style="font-size:1.8rem;font-weight:900;letter-spacing:-0.5px;margin:0 0 6px" id="p8OrgName">Team Wellness</h1>'
      + '<p style="color:rgba(255,255,255,0.4);font-size:0.85rem;margin:0">Privacy-safe aggregate wellness insights. Individual data anonymised.</p>'
      + '</div>'
      + '<div style="display:flex;gap:8px;flex-wrap:wrap">'
      + '<button onclick="p8ExportOrgCSV()" style="background:rgba(34,211,160,0.08);border:1px solid rgba(34,211,160,0.2);border-radius:8px;color:#22d3a0;padding:8px 14px;font-size:0.78rem;font-weight:700;cursor:pointer;font-family:inherit">↓ Export Report</button>'
      + '<button onclick="p8ShowInviteModal()" style="background:rgba(212,175,55,0.1);border:1px solid rgba(212,175,55,0.25);border-radius:8px;color:#D4AF37;padding:8px 14px;font-size:0.78rem;font-weight:700;cursor:pointer;font-family:inherit">+ Invite Team</button>'
      + '</div>'
      + '</div>'
      + '<div id="p8OrgDashContent">' + _spinner() + '</div>'
      + '</div>';
    document.body.appendChild(screen);
  }

  async function _loadOrgDashboard() {
    if (_orgDashRendered) return;
    var uid = _uid();
    if (!uid) return;
    var el = document.getElementById('p8OrgDashContent');
    if (!el) return;
    el.innerHTML = _spinner();

    _currentOrg = await D.getUserOrganization(uid);
    if (!_currentOrg) {
      el.innerHTML = _card('<div style="text-align:center;padding:20px 0">'
        + '<div style="font-size:2rem;margin-bottom:12px">🏢</div>'
        + '<div style="font-weight:700;margin-bottom:8px">Create Your Organisation</div>'
        + '<div style="color:rgba(255,255,255,0.4);font-size:0.85rem;margin-bottom:20px">Set up your team wellness programme to get started.</div>'
        + '<button onclick="global.showScreen(\'enterpriseob\')" style="background:rgba(212,175,55,0.12);border:1px solid rgba(212,175,55,0.3);border-radius:10px;color:#D4AF37;padding:12px 24px;font-size:0.88rem;font-weight:700;cursor:pointer;font-family:inherit">Set Up Organisation</button>'
        + '</div>');
      return;
    }

    var nameEl = document.getElementById('p8OrgName');
    if (nameEl) nameEl.textContent = _escHtml(_currentOrg.name);

    var [analytics, moodTrend, members, programs] = await Promise.all([
      D.getOrgWellnessAnalytics(_currentOrg.id),
      D.getOrgMoodTrend(_currentOrg.id),
      D.getOrgMembersWithProfiles(_currentOrg.id),
      D.getWellnessPrograms(_currentOrg.id)
    ]);

    var html = '';

    // Overview KPIs
    html += _goldHdr('Wellness Overview');
    var healthColor = analytics.engagementHealth === 'good' ? '#22d3a0' : analytics.engagementHealth === 'moderate' ? '#D4AF37' : '#f97316';
    html += '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:12px;margin-bottom:16px">'
      + _kpi(analytics.total || 0,                  'Team Members', _currentOrg.plan + ' plan', '#D4AF37')
      + _kpi(analytics.activeLast7 || 0,            'Active (7d)',  'engaged this week', '#22d3a0')
      + _kpi((analytics.participationRate||0) + '%', 'Participation', '30-day rate', healthColor)
      + _kpi(analytics.avgStreak || 0,              'Avg Streak',   'days per member', '#9d5cff')
      + _kpi(analytics.avgLessons || 0,             'Avg Lessons',  'per member', '#D4AF37')
      + _kpi((analytics.burnoutPct||0) + '%',       'Burnout Risk', analytics.burnoutRisk + ' at risk', analytics.burnoutPct > 20 ? '#f97316' : '#22d3a0')
      + '</div>';

    // Engagement health bar
    html += _card(
      '<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:10px">'
      + '<div style="font-size:0.85rem;font-weight:700">Team Engagement Health</div>'
      + '<div style="font-size:0.78rem;font-weight:700;color:' + healthColor + '">' + (analytics.engagementHealth||'').toUpperCase() + '</div></div>'
      + _pbar(analytics.participationRate||0, healthColor)
      + '<div style="display:flex;justify-content:space-between;font-size:0.68rem;color:rgba(255,255,255,0.25);margin-top:5px">'
      + '<span>0%</span><span>' + (analytics.participationRate||0) + '% participation</span><span>100%</span></div>'
      + (analytics.burnoutPct > 20 ? '<div style="margin-top:10px;font-size:0.78rem;color:#f97316">⚠ ' + analytics.burnoutRisk + ' team members may be at risk of burnout. Consider a team check-in.</div>' : '')
    );

    // Mood trend
    if (moodTrend && moodTrend.avg !== null) {
      var trendColor = moodTrend.trend === 'improving' ? '#22d3a0' : moodTrend.trend === 'worsening' ? '#f97316' : '#D4AF37';
      var trendIcon  = moodTrend.trend === 'improving' ? '↓' : moodTrend.trend === 'worsening' ? '↑' : '→';
      html += _goldHdr('Team Mood Trend');
      html += _card(
        '<div style="display:flex;align-items:center;gap:20px;flex-wrap:wrap">'
        + '<div style="text-align:center"><div style="font-size:2rem;font-weight:800;color:' + trendColor + '">' + moodTrend.avg + '</div>'
        + '<div style="font-size:0.7rem;color:rgba(255,255,255,0.3)">avg anxiety /10</div></div>'
        + '<div><div style="font-size:1.1rem;font-weight:700;color:' + trendColor + '">' + trendIcon + ' ' + (moodTrend.trend||'stable').charAt(0).toUpperCase() + (moodTrend.trend||'stable').slice(1) + '</div>'
        + '<div style="font-size:0.75rem;color:rgba(255,255,255,0.35);margin-top:3px">Based on ' + (moodTrend.consentingCount||0) + ' consenting members · 30 days</div>'
        + (moodTrend.trend === 'worsening' ? '<div style="font-size:0.75rem;color:#f97316;margin-top:6px">Team anxiety increasing. Consider additional support.</div>' : '')
        + '</div></div>'
      );
    } else {
      html += _card('<div style="font-size:0.82rem;color:rgba(255,255,255,0.3)">Mood trend data requires team members to consent to wellness sharing and complete daily check-ins.</div>');
    }

    // Active programmes
    if (programs.length) {
      html += _goldHdr('Active Wellness Programmes (' + programs.length + ')');
      html += '<div style="display:grid;gap:10px">';
      programs.slice(0,4).forEach(function(prog) {
        html += '<div style="background:rgba(255,255,255,0.02);border:1px solid rgba(255,255,255,0.06);border-radius:12px;padding:14px 16px;display:flex;align-items:center;justify-content:space-between;gap:10px">'
          + '<div><div style="font-size:0.88rem;font-weight:700">' + _escHtml(prog.name) + '</div>'
          + '<div style="font-size:0.72rem;color:rgba(255,255,255,0.3);margin-top:2px">' + (prog.program_type||'') + ' · ' + (prog.duration_weeks||4) + ' weeks</div></div>'
          + '<button onclick="p8AssignProgramToTeam(\'' + prog.id + '\',\'' + _currentOrg.id + '\')" style="background:rgba(212,175,55,0.08);border:1px solid rgba(212,175,55,0.2);border-radius:7px;color:#D4AF37;padding:6px 12px;font-size:0.72rem;font-weight:600;cursor:pointer;font-family:inherit">Assign to Team</button>'
          + '</div>';
      });
      html += '</div>';
    }

    // Members table (anonymised)
    html += _goldHdr('Team Members (' + members.length + ')');
    if (members.length) {
      html += '<div style="overflow-x:auto">'
        + '<table style="width:100%;border-collapse:collapse;font-size:0.78rem">'
        + '<thead><tr style="border-bottom:1px solid rgba(255,255,255,0.07)">'
        + '<th style="text-align:left;padding:8px 10px;color:rgba(255,255,255,0.3);font-weight:700">Member</th>'
        + '<th style="text-align:center;padding:8px 10px;color:rgba(255,255,255,0.3);font-weight:700">Role</th>'
        + '<th style="text-align:center;padding:8px 10px;color:rgba(255,255,255,0.3);font-weight:700">Streak</th>'
        + '<th style="text-align:center;padding:8px 10px;color:rgba(255,255,255,0.3);font-weight:700">Lessons</th>'
        + '<th style="text-align:center;padding:8px 10px;color:rgba(255,255,255,0.3);font-weight:700">Last Active</th>'
        + '<th style="text-align:center;padding:8px 10px;color:rgba(255,255,255,0.3);font-weight:700">Actions</th>'
        + '</tr></thead><tbody>';
      members.forEach(function(m, i) {
        var s = m.stats || {};
        var daysInactive = s.last_active ? Math.floor((Date.now()-new Date(s.last_active).getTime())/86400000) : 99;
        var statusColor = daysInactive <= 3 ? '#22d3a0' : daysInactive <= 7 ? '#D4AF37' : '#f97316';
        html += '<tr style="border-bottom:1px solid rgba(255,255,255,0.04)">'
          + '<td style="padding:10px;font-weight:600">Member ' + (i+1) + '</td>'
          + '<td style="padding:10px;text-align:center;color:rgba(255,255,255,0.5)">' + (m.org_role||'member') + '</td>'
          + '<td style="padding:10px;text-align:center;color:#D4AF37;font-weight:700">' + (s.current_streak||0) + 'd</td>'
          + '<td style="padding:10px;text-align:center">' + (s.lessons_completed||0) + '</td>'
          + '<td style="padding:10px;text-align:center;color:' + statusColor + '">' + _timeAgo(s.last_active) + '</td>'
          + '<td style="padding:10px;text-align:center">'
          + '<button onclick="p8QuickEncourage(\'' + m.user_id + '\')" style="background:transparent;border:1px solid rgba(255,255,255,0.1);border-radius:6px;color:rgba(255,255,255,0.4);padding:4px 10px;font-size:0.7rem;cursor:pointer;font-family:inherit">💛</button>'
          + '</td>'
          + '</tr>';
      });
      html += '</tbody></table></div>';
    }

    // Invites
    html += _goldHdr('Pending Invitations');
    var invites = await D.getOrgInvites(_currentOrg.id);
    var pending = invites.filter(function(i){ return i.status === 'pending'; });
    if (pending.length) {
      html += _card(pending.slice(0,5).map(function(inv) {
        return '<div style="display:flex;justify-content:space-between;padding:7px 0;border-bottom:1px solid rgba(255,255,255,0.04);font-size:0.78rem">'
          + '<span>' + _escHtml(inv.invited_email) + '</span>'
          + '<span style="color:rgba(255,255,255,0.3)">' + (inv.invited_role||'member') + ' · expires ' + new Date(inv.expires_at).toLocaleDateString('en-GB') + '</span>'
          + '</div>';
      }).join(''));
    } else {
      html += '<div style="color:rgba(255,255,255,0.25);font-size:0.82rem;padding:6px 0">No pending invitations.</div>';
    }

    el.innerHTML = html;
    _orgDashRendered = true;
  }

  // ─────────────────────────────────────────────────────────────────────────
  // 6. ENTERPRISE ONBOARDING SCREEN
  // ─────────────────────────────────────────────────────────────────────────
  function _injectEnterpriseObScreen() {
    if (document.getElementById('enterpriseob')) return;
    var screen = document.createElement('div');
    screen.id = 'enterpriseob';
    screen.className = 'screen';
    screen.innerHTML = '<div style="max-width:600px;margin:0 auto;padding:40px 24px 80px">'
      + '<div style="margin-bottom:32px;text-align:center">'
      + '<div style="font-size:2rem;margin-bottom:12px">🏢</div>'
      + '<div style="font-size:0.72rem;font-weight:700;letter-spacing:2px;text-transform:uppercase;color:rgba(212,175,55,0.7);margin-bottom:6px">Enterprise Setup</div>'
      + '<h1 style="font-size:1.8rem;font-weight:900;letter-spacing:-0.5px;margin:0 0 8px">Set Up Your Organisation</h1>'
      + '<p style="color:rgba(255,255,255,0.4);font-size:0.85rem;margin:0">Deploy AnxietyCore across your team or organisation. All team data remains private and GDPR-safe.</p>'
      + '</div>'
      // Tab toggle: Create org | Apply as clinician
      + '<div style="display:flex;gap:10px;margin-bottom:24px">'
      + '<button onclick="p8EOBTab(\'org\',this)" id="p8EOBTabOrg" style="flex:1;padding:10px;border-radius:10px;font-weight:700;font-size:0.85rem;cursor:pointer;font-family:inherit;background:rgba(212,175,55,0.12);border:1px solid rgba(212,175,55,0.3);color:#D4AF37">Create Organisation</button>'
      + '<button onclick="p8EOBTab(\'clin\',this)" id="p8EOBTabClin" style="flex:1;padding:10px;border-radius:10px;font-weight:700;font-size:0.85rem;cursor:pointer;font-family:inherit;background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.08);color:rgba(255,255,255,0.5)">Apply as Clinician</button>'
      + '</div>'
      // Org creation form
      + '<div id="p8EOB_org">'
      + _obField('p8OrgNameInput', 'Organisation Name', 'text', 'e.g. Acme Corp Wellness')
      + _obField('p8OrgTypeInput', 'Organisation Type', 'select',
          ['business:Business / Corporate','nhs:NHS / Healthcare','education:Education','charity:Charity / Non-profit'])
      + _obField('p8OrgSizeInput', 'Team Size', 'select',
          ['1-10:1–10 people','11-50:11–50 people','51-200:51–200 people','201-500:201–500','500+:500+ people'])
      + _obField('p8OrgEmailInput', 'Billing Email', 'email', 'invoicing@yourcompany.com')
      + '<div style="margin-bottom:14px"><div style="font-size:0.78rem;font-weight:600;margin-bottom:6px">Primary Wellness Goal</div>'
      + '<div style="display:flex;flex-wrap:wrap;gap:7px">'
      + ['Stress Reduction','Burnout Prevention','Anxiety Management','Sleep Improvement','Resilience Building'].map(function(g) {
          return '<label style="display:flex;align-items:center;gap:6px;padding:6px 12px;border-radius:20px;border:1px solid rgba(255,255,255,0.1);font-size:0.78rem;cursor:pointer">'
            + '<input type="checkbox" value="' + g.toLowerCase().replace(/ /g,'_') + '" style="accent-color:#D4AF37"/>' + g + '</label>';
        }).join('')
      + '</div></div>'
      + '<div style="margin-bottom:14px"><div style="font-size:0.78rem;font-weight:600;margin-bottom:6px">Organisation Logo <span style=\'font-weight:400;color:rgba(255,255,255,0.3)\'>optional</span></div>'
      + '<div id="p8LogoPreviewWrap" style="margin-bottom:10px;display:none">'
      + '<img id="p8LogoPreview" src="" alt="Logo preview" style="width:64px;height:64px;object-fit:contain;border-radius:12px;border:1px solid rgba(212,175,55,0.2);background:rgba(255,255,255,0.04);padding:4px"/>'
      + '</div>'
      + '<label style="display:flex;align-items:center;gap:10px;padding:10px 14px;background:rgba(255,255,255,0.04);border:1px dashed rgba(212,175,55,0.25);border-radius:8px;cursor:pointer">'
      + '<span style="font-size:1.1rem">🖼️</span>'
      + '<span id="p8LogoLabel" style="font-size:0.82rem;color:rgba(255,255,255,0.5)">Click to upload logo (PNG, JPG — max 2MB)</span>'
      + '<input type="file" id="p8LogoInput" accept="image/png,image/jpeg,image/webp,image/svg+xml" style="display:none" onchange="p8PreviewLogo(this)"/>'
      + '</label></div>'
      + '<button onclick="p8CreateOrg()" id="p8CreateOrgBtn" style="width:100%;padding:14px;background:rgba(212,175,55,0.12);border:1px solid rgba(212,175,55,0.3);border-radius:12px;color:#D4AF37;font-size:0.9rem;font-weight:700;cursor:pointer;font-family:inherit">Create Organisation →</button>'
      + '<div style="text-align:center;margin-top:14px">'
      + '<a href="#" onclick="p8SkipOrgSetup();return false;" style="font-size:0.82rem;color:rgba(255,255,255,0.3);text-decoration:none;border-bottom:1px dashed rgba(255,255,255,0.15);padding-bottom:1px">Skip for now — set up later</a>'
      + '</div>'
      + '</div>'
      // Clinician application form
      + '<div id="p8EOB_clin" style="display:none">'
      + _obField('p8ClinTypeInput', 'Professional Type', 'select',
          ['coach:Wellness Coach','therapist:Therapist / Psychologist','counsellor:Counsellor','consultant:Wellness Consultant'])
      + _obField('p8ClinCredsInput', 'Credentials / Qualifications', 'text', 'e.g. CBT Practitioner, ICF Coach')
      + '<div style="margin-bottom:14px"><div style="font-size:0.78rem;font-weight:600;margin-bottom:6px">Professional Bio</div>'
      + '<textarea id="p8ClinBioInput" placeholder="Brief description of your practice and approach…" '
      + 'style="width:100%;min-height:80px;background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.08);border-radius:8px;color:var(--text,#f7f2ea);padding:10px;font-family:inherit;font-size:0.82rem;resize:vertical;box-sizing:border-box"></textarea></div>'
      + '<button onclick="p8ApplyAsClinician()" style="width:100%;padding:14px;background:rgba(124,58,237,0.1);border:1px solid rgba(124,58,237,0.25);border-radius:12px;color:#9d5cff;font-size:0.9rem;font-weight:700;cursor:pointer;font-family:inherit">Submit Application →</button>'
      + '<div style="font-size:0.75rem;color:rgba(255,255,255,0.25);text-align:center;margin-top:10px">Applications are reviewed within 1–2 working days.</div>'
      + '</div>'
      + '</div>';
    document.body.appendChild(screen);
  }

  function _obField(id, label, type, optionsOrPlaceholder) {
    var input;
    if (type === 'select') {
      var opts = Array.isArray(optionsOrPlaceholder) ? optionsOrPlaceholder : [];
      input = '<select id="' + id + '" style="width:100%;background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.08);border-radius:8px;color:var(--text,#f7f2ea);padding:10px 12px;font-family:inherit;font-size:0.82rem;box-sizing:border-box">'
        + opts.map(function(o){ var p=o.split(':'); return '<option value="' + p[0] + '">' + (p[1]||p[0]) + '</option>'; }).join('')
        + '</select>';
    } else {
      input = '<input id="' + id + '" type="' + type + '" placeholder="' + (optionsOrPlaceholder||'') + '" '
        + 'style="width:100%;background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.08);border-radius:8px;color:var(--text,#f7f2ea);padding:10px 12px;font-family:inherit;font-size:0.82rem;box-sizing:border-box"/>';
    }
    return '<div style="margin-bottom:14px"><div style="font-size:0.78rem;font-weight:600;margin-bottom:6px">' + label + '</div>' + input + '</div>';
  }

  global.p8EOBTab = function (tab, btn) {
    document.getElementById('p8EOB_org').style.display  = tab === 'org'  ? 'block' : 'none';
    document.getElementById('p8EOB_clin').style.display = tab === 'clin' ? 'block' : 'none';
    ['p8EOBTabOrg','p8EOBTabClin'].forEach(function(id) {
      var b = document.getElementById(id);
      if (!b) return;
      var active = (id === 'p8EOBTabOrg' && tab === 'org') || (id === 'p8EOBTabClin' && tab === 'clin');
      b.style.background   = active ? 'rgba(212,175,55,0.12)' : 'rgba(255,255,255,0.04)';
      b.style.borderColor  = active ? 'rgba(212,175,55,0.3)'   : 'rgba(255,255,255,0.08)';
      b.style.color        = active ? '#D4AF37'                  : 'rgba(255,255,255,0.5)';
    });
  };

  // ── Logo preview handler ────────────────────────────────────────────────
  global.p8PreviewLogo = function (input) {
    var file = input.files && input.files[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) { _showToast('Logo must be under 2MB', ''); input.value = ''; return; }
    var reader = new FileReader();
    reader.onload = function (e) {
      var preview = document.getElementById('p8LogoPreview');
      var wrap    = document.getElementById('p8LogoPreviewWrap');
      var label   = document.getElementById('p8LogoLabel');
      if (preview) { preview.src = e.target.result; }
      if (wrap)    { wrap.style.display = 'block'; }
      if (label)   { label.textContent = file.name; }
      // Cache as data URL for upload
      global._p8PendingLogoDataURL = e.target.result;
      global._p8PendingLogoFile    = file;
    };
    reader.readAsDataURL(file);
  };

  // ── Skip org setup — go straight to orgdash ──────────────────────────────
  global.p8SkipOrgSetup = function () {
    _showToast('Setup skipped — you can configure your org later in Settings', '');
    _injectEnterpriseNav();
    _injectOrgDashScreen();
    global.showScreen('orgdash');
    _loadOrgDashboard();
  };

  // ── Upload logo to Supabase Storage ─────────────────────────────────────
  async function _uploadOrgLogo(orgId, file) {
    var sb = window.AnxietyCoreData && window.AnxietyCoreData.supabase;
    if (!sb || !file) return null;
    try {
      var ext  = file.name.split('.').pop().toLowerCase() || 'png';
      var path = 'org-logos/' + orgId + '/' + Date.now() + '.' + ext;
      var res  = await sb.storage.from('org-assets').upload(path, file, { upsert: true, contentType: file.type });
      if (res.error) throw res.error;
      var pub = sb.storage.from('org-assets').getPublicUrl(path);
      return pub.data && pub.data.publicUrl ? pub.data.publicUrl : null;
    } catch (e) {
      console.warn('[p8] Logo upload failed:', e);
      return null;
    }
  }

  global.p8CreateOrg = async function () {
    var uid   = _uid();
    if (!uid) { _showToast('Please log in first', ''); return; }
    var name  = document.getElementById('p8OrgNameInput')  && document.getElementById('p8OrgNameInput').value.trim();
    var type  = document.getElementById('p8OrgTypeInput')  && document.getElementById('p8OrgTypeInput').value;
    var size  = document.getElementById('p8OrgSizeInput')  && document.getElementById('p8OrgSizeInput').value;
    var email = document.getElementById('p8OrgEmailInput') && document.getElementById('p8OrgEmailInput').value.trim();
    if (!name || name.length < 3) { _showToast('Please enter an organisation name', ''); return; }
    var goals = [];
    document.querySelectorAll('#p8EOB_org input[type="checkbox"]:checked').forEach(function(cb){ goals.push(cb.value); });

    // Disable button during creation
    var btnEl = document.getElementById('p8CreateOrgBtn');
    if (btnEl) { btnEl.disabled = true; btnEl.textContent = 'Creating…'; }

    var result = await D.createOrganization(name, type, size, goals, uid, email || null);
    if (result.error) {
      _showToast('Error: ' + result.error, '');
      if (btnEl) { btnEl.disabled = false; btnEl.textContent = 'Create Organisation →'; }
      return;
    }

    var orgId = result.data && result.data.id;

    // Upload logo if one was selected
    var logoUrl = null;
    if (orgId && global._p8PendingLogoFile) {
      logoUrl = await _uploadOrgLogo(orgId, global._p8PendingLogoFile);
      if (logoUrl) {
        await D.updateOrganization(orgId, { logo_url: logoUrl });
        global._p8PendingLogoFile = null;
        global._p8PendingLogoDataURL = null;
      }
    }

    _showToast('✓ Organisation created — loading your dashboard…', 'rgba(34,211,160,0.4)');
    if (global.currentSupabaseUser) global.currentSupabaseUser.role = 'organization_admin';

    setTimeout(function() {
      _injectEnterpriseNav();
      _injectOrgDashScreen();
      global.showScreen('orgdash');
      _loadOrgDashboard();
    }, 800);
  };

  global.p8ApplyAsClinician = async function () {
    var uid  = _uid();
    if (!uid) { _showToast('Please log in first', ''); return; }
    var type  = document.getElementById('p8ClinTypeInput')  && document.getElementById('p8ClinTypeInput').value;
    var creds = document.getElementById('p8ClinCredsInput') && document.getElementById('p8ClinCredsInput').value.trim();
    var bio   = document.getElementById('p8ClinBioInput')   && document.getElementById('p8ClinBioInput').value.trim();
    var ok = await D.createClinicianProfile(uid, type, creds || null, bio || null, null);
    if (ok) {
      _showToast('✓ Application submitted — you\'ll be notified once approved', 'rgba(34,211,160,0.4)');
      if (typeof global.showScreen === 'function') global.showScreen('dashboard');
    } else {
      _showToast('Submission failed — please try again', '');
    }
  };

  // ─────────────────────────────────────────────────────────────────────────
  // 7. MODALS — encourage, note, invite, assign program
  // ─────────────────────────────────────────────────────────────────────────
  function _modal(id, content) {
    var existing = document.getElementById(id);
    if (existing) existing.remove();
    var m = document.createElement('div');
    m.id = id;
    m.style.cssText = 'position:fixed;inset:0;z-index:10001;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,0.82);backdrop-filter:blur(8px);animation:p6screenIn 0.2s ease;padding:20px';
    m.onclick = function(e){ if(e.target===m) m.remove(); };
    m.innerHTML = '<div style="background:rgba(12,12,12,0.99);border:1px solid rgba(255,255,255,0.08);border-radius:20px;padding:28px;max-width:420px;width:100%;max-height:85vh;overflow-y:auto">'
      + content
      + '</div>';
    document.body.appendChild(m);
  }

  global.p8ShowEncourageModal = function (toId) {
    _modal('p8EncModal',
      '<div style="font-size:1.05rem;font-weight:800;margin-bottom:6px">Send Encouragement</div>'
      + '<div style="font-size:0.78rem;color:rgba(255,255,255,0.4);margin-bottom:16px">A short, supportive message delivered to the client\'s dashboard.</div>'
      + '<select id="p8EncType" style="width:100%;background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.08);border-radius:8px;color:var(--text,#f7f2ea);padding:10px;font-family:inherit;font-size:0.82rem;margin-bottom:10px">'
      + '<option value="encouragement">💛 Encouragement</option>'
      + '<option value="check_in">✅ Check-In Prompt</option>'
      + '<option value="milestone">🏆 Milestone Recognition</option>'
      + '<option value="pathway_note">📋 Pathway Note</option>'
      + '</select>'
      + '<textarea id="p8EncMsg" placeholder="Write a brief, supportive message…" '
      + 'style="width:100%;min-height:80px;background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.08);border-radius:8px;color:var(--text,#f7f2ea);padding:10px;font-family:inherit;font-size:0.85rem;resize:vertical;box-sizing:border-box;margin-bottom:14px"></textarea>'
      + '<div style="display:flex;gap:8px">'
      + '<button onclick="p8SendEncouragement(\'' + toId + '\')" style="flex:1;background:rgba(212,175,55,0.12);border:1px solid rgba(212,175,55,0.3);border-radius:10px;color:#D4AF37;padding:11px;font-size:0.85rem;font-weight:700;cursor:pointer;font-family:inherit">Send</button>'
      + '<button onclick="document.getElementById(\'p8EncModal\').remove()" style="background:transparent;border:1px solid rgba(255,255,255,0.08);border-radius:10px;color:rgba(255,255,255,0.4);padding:11px 16px;cursor:pointer;font-family:inherit;font-size:0.82rem">Cancel</button>'
      + '</div>'
    );
  };

  global.p8SendEncouragement = async function (toId) {
    var uid  = _uid();
    var msg  = document.getElementById('p8EncMsg')  && document.getElementById('p8EncMsg').value.trim();
    var type = document.getElementById('p8EncType') && document.getElementById('p8EncType').value;
    if (!msg || msg.length < 5) { _showToast('Please write a message', ''); return; }
    var org  = await D.getUserOrganization(uid);
    var r    = await D.sendEncouragementPrompt(uid, toId, org && org.id, msg, type || 'encouragement');
    document.getElementById('p8EncModal') && document.getElementById('p8EncModal').remove();
    _showToast(r.error ? 'Error: ' + r.error : '✓ Encouragement sent', r.error ? '' : 'rgba(34,211,160,0.4)');
  };

  global.p8QuickEncourage = function (userId) { global.p8ShowEncourageModal(userId); };

  global.p8ShowNoteModal = function (userId) {
    _modal('p8NoteModal',
      '<div style="font-size:1.05rem;font-weight:800;margin-bottom:6px">Add Clinical Note</div>'
      + '<div style="font-size:0.78rem;color:rgba(255,255,255,0.4);margin-bottom:16px">Private note — never visible to client.</div>'
      + '<select id="p8NoteType" style="width:100%;background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.08);border-radius:8px;color:var(--text,#f7f2ea);padding:10px;font-family:inherit;font-size:0.82rem;margin-bottom:10px">'
      + '<option value="observation">Observation</option>'
      + '<option value="goal">Goal</option>'
      + '<option value="intervention">Intervention</option>'
      + '<option value="progress">Progress Note</option>'
      + '</select>'
      + '<textarea id="p8NoteContent" placeholder="Clinical observation or note…" '
      + 'style="width:100%;min-height:100px;background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.08);border-radius:8px;color:var(--text,#f7f2ea);padding:10px;font-family:inherit;font-size:0.85rem;resize:vertical;box-sizing:border-box;margin-bottom:14px"></textarea>'
      + '<div style="display:flex;gap:8px">'
      + '<button onclick="p8SaveNote(\'' + userId + '\')" style="flex:1;background:rgba(124,58,237,0.1);border:1px solid rgba(124,58,237,0.25);border-radius:10px;color:#9d5cff;padding:11px;font-size:0.85rem;font-weight:700;cursor:pointer;font-family:inherit">Save Note</button>'
      + '<button onclick="document.getElementById(\'p8NoteModal\').remove()" style="background:transparent;border:1px solid rgba(255,255,255,0.08);border-radius:10px;color:rgba(255,255,255,0.4);padding:11px 16px;cursor:pointer;font-family:inherit;font-size:0.82rem">Cancel</button>'
      + '</div>'
    );
  };

  global.p8SaveNote = async function (userId) {
    var uid     = _uid();
    var content = document.getElementById('p8NoteContent') && document.getElementById('p8NoteContent').value.trim();
    var type    = document.getElementById('p8NoteType')    && document.getElementById('p8NoteType').value;
    if (!content || content.length < 5) { _showToast('Please write a note', ''); return; }
    var org = await D.getUserOrganization(uid);
    var r   = await D.createClinicianNote(uid, userId, org && org.id, type || 'observation', content);
    document.getElementById('p8NoteModal') && document.getElementById('p8NoteModal').remove();
    _showToast(r ? '✓ Note saved' : 'Failed to save note', r ? 'rgba(124,58,237,0.4)' : '');
    if (r) {
      // Refresh notes section
      setTimeout(function(){ if (_selectedClientId !== null) p8SelectClient(_selectedClientId); }, 400);
    }
  };

  global.p8ShowInviteModal = function () {
    var orgId = _currentOrg && _currentOrg.id;
    if (!orgId) { _showToast('Create your organisation first', ''); return; }
    _modal('p8InviteModal',
      '<div style="font-size:1.05rem;font-weight:800;margin-bottom:6px">Invite Team Members</div>'
      + '<div style="font-size:0.78rem;color:rgba(255,255,255,0.4);margin-bottom:16px">Enter email addresses separated by commas or new lines.</div>'
      + '<textarea id="p8InviteEmails" placeholder="alice@company.com&#10;bob@company.com" '
      + 'style="width:100%;min-height:80px;background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.08);border-radius:8px;color:var(--text,#f7f2ea);padding:10px;font-family:inherit;font-size:0.85rem;resize:vertical;box-sizing:border-box;margin-bottom:10px"></textarea>'
      + '<select id="p8InviteRole" style="width:100%;background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.08);border-radius:8px;color:var(--text,#f7f2ea);padding:10px;font-family:inherit;font-size:0.82rem;margin-bottom:14px">'
      + '<option value="member">Team Member</option>'
      + '<option value="manager">Manager</option>'
      + '<option value="clinician">Clinician / Coach</option>'
      + '</select>'
      + '<div style="display:flex;gap:8px">'
      + '<button onclick="p8SendInvites(\'' + orgId + '\')" style="flex:1;background:rgba(212,175,55,0.12);border:1px solid rgba(212,175,55,0.3);border-radius:10px;color:#D4AF37;padding:11px;font-size:0.85rem;font-weight:700;cursor:pointer;font-family:inherit">Send Invites</button>'
      + '<button onclick="document.getElementById(\'p8InviteModal\').remove()" style="background:transparent;border:1px solid rgba(255,255,255,0.08);border-radius:10px;color:rgba(255,255,255,0.4);padding:11px 16px;cursor:pointer;font-family:inherit;font-size:0.82rem">Cancel</button>'
      + '</div>'
    );
  };

  global.p8SendInvites = async function (orgId) {
    var raw   = document.getElementById('p8InviteEmails') && document.getElementById('p8InviteEmails').value;
    var role  = document.getElementById('p8InviteRole')   && document.getElementById('p8InviteRole').value;
    var uid   = _uid();
    if (!raw) { _showToast('Enter at least one email', ''); return; }
    var emails = raw.split(/[\n,]+/).map(function(e){ return e.trim(); }).filter(function(e){ return e.includes('@'); });
    if (!emails.length) { _showToast('No valid emails found', ''); return; }
    var results = await D.bulkCreateInvites(orgId, emails, role || 'member', null, uid);
    document.getElementById('p8InviteModal') && document.getElementById('p8InviteModal').remove();
    _showToast('✓ ' + results.length + ' invite' + (results.length > 1 ? 's' : '') + ' sent', 'rgba(34,211,160,0.4)');
    _orgDashRendered = false; // Force refresh
  };

  global.p8ShowProgramAssignModal = async function (userId) {
    var uid    = _uid();
    var org    = await D.getUserOrganization(uid);
    var progs  = await D.getWellnessPrograms(org && org.id);
    _modal('p8ProgModal',
      '<div style="font-size:1.05rem;font-weight:800;margin-bottom:16px">Assign Wellness Programme</div>'
      + '<div style="display:grid;gap:8px">'
      + progs.map(function(p) {
          return '<button onclick="p8AssignProgramToClient(\'' + userId + '\',\'' + p.id + '\',\'' + (org&&org.id||'') + '\')" '
            + 'style="text-align:left;padding:12px 14px;background:rgba(255,255,255,0.03);border:1px solid rgba(255,255,255,0.07);border-radius:10px;cursor:pointer;font-family:inherit;color:var(--text,#f7f2ea);transition:background 0.15s" '
            + 'onmouseover="this.style.background=\'rgba(255,255,255,0.06)\'" onmouseout="this.style.background=\'rgba(255,255,255,0.03)\'">'
            + '<div style="font-size:0.85rem;font-weight:700">' + _escHtml(p.name) + '</div>'
            + '<div style="font-size:0.72rem;color:rgba(255,255,255,0.35);margin-top:2px">' + (p.program_type||'') + ' · ' + (p.duration_weeks||4) + ' weeks</div>'
            + '</button>';
        }).join('')
      + '</div>'
      + '<button onclick="document.getElementById(\'p8ProgModal\').remove()" style="width:100%;margin-top:12px;background:transparent;border:1px solid rgba(255,255,255,0.08);border-radius:10px;color:rgba(255,255,255,0.4);padding:10px;cursor:pointer;font-family:inherit;font-size:0.82rem">Cancel</button>'
    );
  };

  global.p8AssignProgramToClient = async function (userId, programId, orgId) {
    var uid = _uid();
    document.getElementById('p8ProgModal') && document.getElementById('p8ProgModal').remove();
    await D.assignProgram(userId, programId, orgId || null, uid);
    _showToast('✓ Programme assigned', 'rgba(34,211,160,0.4)');
    if (_selectedClientId !== null) setTimeout(function(){ p8SelectClient(_selectedClientId); }, 400);
  };

  global.p8AssignProgramToTeam = async function (programId, orgId) {
    var uid     = _uid();
    var members = await D.getOrgMembers(orgId, true);
    var results = await Promise.all(members.filter(function(m){ return m.org_role === 'member'; })
      .map(function(m){ return D.assignProgram(m.user_id, programId, orgId, uid); }));
    _showToast('✓ Programme assigned to ' + results.length + ' members', 'rgba(34,211,160,0.4)');
    _orgDashRendered = false;
  };

  // ─────────────────────────────────────────────────────────────────────────
  // 8. CONSENT & PRIVACY SETTINGS SECTION
  // ─────────────────────────────────────────────────────────────────────────
  async function _injectConsentSettings() {
    var settingsEl = document.getElementById('settings');
    if (!settingsEl || document.getElementById('p8ConsentSection')) return;
    var uid = _uid();
    if (!uid) return;

    var consents = await D.getUserConsents(uid);
    var orgAggregate = consents['org_aggregate']  && consents['org_aggregate'].granted;
    var clinView     = consents['clinician_view'] && consents['clinician_view'].granted;
    var wellSharing  = consents['wellness_sharing'] && consents['wellness_sharing'].granted;

    var section = document.createElement('div');
    section.id = 'p8ConsentSection';
    section.style.cssText = 'background:var(--bg2,#0e0e1a);border:1px solid rgba(255,255,255,0.07);border-radius:16px;padding:24px;margin-bottom:20px';

    section.innerHTML = '<div style="font-size:0.65rem;font-weight:800;letter-spacing:2px;text-transform:uppercase;color:rgba(212,175,55,0.7);margin-bottom:4px">Privacy & Consent</div>'
      + '<div style="font-size:1rem;font-weight:800;margin-bottom:4px">Wellness Data Sharing</div>'
      + '<div style="font-size:0.78rem;color:rgba(255,255,255,0.4);margin-bottom:18px">Control what your organisation and wellness professionals can see. All sharing is opt-in and revocable at any time.</div>'

      + _consentToggle('p8CT_aggregate', orgAggregate, 'Organisation Wellness Analytics',
          'Share anonymised engagement data with your organisation\'s wellness dashboard. No personal details shared.')
      + _consentToggle('p8CT_clinician', clinView, 'Clinician / Coach View',
          'Allow your assigned clinician to view your mood trends, lesson progress, and engagement summary.')
      + _consentToggle('p8CT_wellsharing', wellSharing, 'Wellness Programme Participation',
          'Allow participation data to be included in team wellness reporting.')

      + '<button onclick="p8SaveConsents()" style="margin-top:16px;width:100%;background:rgba(212,175,55,0.1);border:1px solid rgba(212,175,55,0.25);border-radius:10px;color:#D4AF37;padding:11px;font-size:0.85rem;font-weight:700;cursor:pointer;font-family:inherit">Save Privacy Settings</button>'
      + '<div style="font-size:0.7rem;color:rgba(255,255,255,0.2);margin-top:10px;text-align:center">Changes take effect immediately. You can revoke consent at any time.</div>';

    // Insert before notification section or at top
    var wrap = settingsEl.querySelector('div');
    if (wrap) {
      var notifSection = document.getElementById('p7NotifSection');
      if (notifSection) {
        notifSection.parentNode.insertBefore(section, notifSection);
      } else {
        wrap.insertBefore(section, wrap.firstChild);
      }
    }
  }

  function _consentToggle(id, checked, label, desc) {
    return '<label style="display:flex;align-items:flex-start;gap:12px;padding:12px 14px;background:rgba(255,255,255,0.02);border:1px solid rgba(255,255,255,0.05);border-radius:10px;cursor:pointer;margin-bottom:10px">'
      + '<input type="checkbox" id="' + id + '" ' + (checked ? 'checked' : '') + ' style="width:16px;height:16px;accent-color:#D4AF37;cursor:pointer;flex-shrink:0;margin-top:3px"/>'
      + '<div><div style="font-size:0.85rem;font-weight:600;margin-bottom:3px">' + label + '</div>'
      + '<div style="font-size:0.74rem;color:rgba(255,255,255,0.35);line-height:1.5">' + desc + '</div></div>'
      + '</label>';
  }

  global.p8SaveConsents = async function () {
    var uid = _uid();
    if (!uid) return;
    var agg  = document.getElementById('p8CT_aggregate')  && document.getElementById('p8CT_aggregate').checked;
    var clin = document.getElementById('p8CT_clinician')  && document.getElementById('p8CT_clinician').checked;
    var well = document.getElementById('p8CT_wellsharing') && document.getElementById('p8CT_wellsharing').checked;
    await Promise.all([
      D.updateConsent(uid, 'org_aggregate',    !!agg,  null, null),
      D.updateConsent(uid, 'clinician_view',   !!clin, null, null),
      D.updateConsent(uid, 'wellness_sharing', !!well, null, null)
    ]);
    _showToast('✓ Privacy settings saved', 'rgba(34,211,160,0.4)');
  };

  // ─────────────────────────────────────────────────────────────────────────
  // 9. DASHBOARD — encouragement prompts inbox
  // ─────────────────────────────────────────────────────────────────────────
  async function _checkEncouragementPrompts() {
    var uid = _uid();
    if (!uid) return;
    var prompts = await D.getMyEncouragementPrompts(uid);
    if (!prompts.length) return;

    var dashWrap = document.querySelector('#dashboard .dash-wrap');
    if (!dashWrap || document.getElementById('p8PromptsPanel')) return;

    var panel = document.createElement('div');
    panel.id = 'p8PromptsPanel';
    var TYPE_ICON = { encouragement: '💛', check_in: '✅', milestone: '🏆', pathway_note: '📋' };

    panel.innerHTML = '<div style="background:rgba(212,175,55,0.04);border:1px solid rgba(212,175,55,0.15);border-radius:14px;padding:16px 18px;margin-bottom:14px">'
      + '<div style="font-size:0.65rem;font-weight:800;letter-spacing:2px;text-transform:uppercase;color:rgba(212,175,55,0.6);margin-bottom:12px">Messages from your Wellness Coach</div>'
      + prompts.slice(0,3).map(function(p) {
          return '<div style="padding:10px 0;border-bottom:1px solid rgba(255,255,255,0.04)">'
            + '<div style="display:flex;gap:10px;align-items:flex-start">'
            + '<span style="font-size:1.1rem">' + (TYPE_ICON[p.prompt_type]||'💛') + '</span>'
            + '<div><div style="font-size:0.85rem;color:var(--text,#f7f2ea);line-height:1.5">' + _escHtml(p.message) + '</div>'
            + '<div style="font-size:0.68rem;color:rgba(255,255,255,0.25);margin-top:4px">' + _timeAgo(p.created_at) + '</div>'
            + '</div></div></div>';
        }).join('')
      + '<button onclick="p8DismissPrompts(this)" style="margin-top:10px;background:transparent;border:none;color:rgba(255,255,255,0.3);font-size:0.75rem;cursor:pointer;font-family:inherit">Dismiss all</button>'
      + '</div>';

    // Insert at top of dash
    var firstChild = dashWrap.firstChild;
    dashWrap.insertBefore(panel, firstChild && firstChild.nextSibling || firstChild);

    // Mark as read
    D.markPromptsRead(uid);
  }

  global.p8DismissPrompts = function (btn) {
    var panel = document.getElementById('p8PromptsPanel');
    if (panel) panel.remove();
  };

  // ─────────────────────────────────────────────────────────────────────────
  // 10. DASHBOARD — assigned programs panel
  // ─────────────────────────────────────────────────────────────────────────
  async function _injectAssignedProgramsPanel() {
    var uid = _uid();
    if (!uid) return;
    var dashWrap = document.querySelector('#dashboard .dash-wrap');
    if (!dashWrap || document.getElementById('p8ProgramsPanel')) return;

    var assignments = await D.getUserProgramAssignments(uid);
    if (!assignments.length) return;

    var panel = document.createElement('div');
    panel.id = 'p8ProgramsPanel';
    panel.innerHTML = '<div style="background:rgba(124,58,237,0.04);border:1px solid rgba(124,58,237,0.12);border-radius:14px;padding:16px 18px;margin-bottom:14px">'
      + '<div style="font-size:0.65rem;font-weight:800;letter-spacing:2px;text-transform:uppercase;color:rgba(124,58,237,0.7);margin-bottom:12px">Your Wellness Programmes</div>'
      + assignments.slice(0,2).map(function(a) {
          var prog = a.program || {};
          return '<div style="margin-bottom:10px">'
            + '<div style="display:flex;justify-content:space-between;margin-bottom:5px">'
            + '<div style="font-size:0.85rem;font-weight:700">' + _escHtml(prog.name||'Programme') + '</div>'
            + '<div style="font-size:0.78rem;font-weight:700;color:#9d5cff">' + (a.progress_pct||0) + '%</div>'
            + '</div>'
            + _pbar(a.progress_pct||0, '#9d5cff')
            + '</div>';
        }).join('')
      + '</div>';

    var p7StreakPanel = document.getElementById('p7StreakPanel');
    if (p7StreakPanel && p7StreakPanel.nextSibling) {
      dashWrap.insertBefore(panel, p7StreakPanel.nextSibling);
    } else {
      dashWrap.appendChild(panel);
    }
  }

  // ─────────────────────────────────────────────────────────────────────────
  // 11. ADMIN — ENTERPRISE MANAGEMENT TAB
  // ─────────────────────────────────────────────────────────────────────────
  var _enterpriseTabRendered = false;

  function _injectAdminEnterpriseTab() {
    var ref = document.getElementById('p7Tab_retention');
    if (!ref || document.getElementById('p8Tab_enterprise')) return;
    var parent = ref.parentElement;
    var ctrl   = document.getElementById('p2AdminControls');
    if (!parent || !ctrl) return;

    var btn = document.createElement('button');
    btn.id = 'p8Tab_enterprise'; btn.className = 'p2-tab';
    btn.textContent = '🏢 Enterprise';
    btn.onclick = function(){ p8SwitchAdminTab('enterprise'); };
    parent.appendChild(btn);

    var sec = document.createElement('div');
    sec.id = 'p8Section_enterprise'; sec.className = 'p2-section';
    sec.innerHTML = '<div style="color:var(--muted);padding:16px 0;font-size:0.82rem">Click tab to load…</div>';
    ctrl.appendChild(sec);

    if (!document.getElementById('p8AdminCSS')) {
      var style = document.createElement('style');
      style.id = 'p8AdminCSS';
      style.textContent = `
        .p8-admin-card{background:rgba(255,255,255,0.02);border:1px solid rgba(255,255,255,0.06);border-radius:12px;padding:16px 18px;margin-bottom:12px}
        .p8-org-row{display:flex;align-items:center;justify-content:space-between;padding:10px 0;border-bottom:1px solid rgba(255,255,255,0.04);gap:8px;flex-wrap:wrap}
        .p8-clin-row{display:flex;align-items:center;justify-content:space-between;padding:10px 0;border-bottom:1px solid rgba(255,255,255,0.04)}
      `;
      document.head.appendChild(style);
    }
  }

  async function _renderEnterpriseManagement() {
    var el = document.getElementById('p8Section_enterprise');
    if (!el || _enterpriseTabRendered) return;
    el.innerHTML = _spinner();

    var [orgs, clinicians] = await Promise.all([
      D.adminGetAllOrganizations(),
      D.adminGetAllClinicians()
    ]);

    var html = '';

    // Platform stats
    var activeOrgs     = orgs.filter(function(o){ return o.active; }).length;
    var pendingClinics = clinicians.filter(function(c){ return !c.approved; }).length;
    var totalSeats     = orgs.reduce(function(a,o){ return a+(o.seats_used||0); }, 0);

    html += '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:12px;margin-bottom:20px">'
      + _kpi(activeOrgs,       'Organisations', 'active', '#D4AF37')
      + _kpi(totalSeats,       'Total Seats',   'in use', '#9d5cff')
      + _kpi(pendingClinics,   'Pending Clinicians', 'awaiting approval', pendingClinics > 0 ? '#f97316' : '#22d3a0')
      + _kpi(clinicians.length,'Total Clinicians', 'all time', '#22d3a0')
      + '</div>';

    // Organisations list
    html += _goldHdr('Organisations (' + orgs.length + ')');
    if (orgs.length) {
      html += '<div class="p8-admin-card">';
      orgs.forEach(function(org) {
        html += '<div class="p8-org-row">'
          + '<div><div style="font-size:0.88rem;font-weight:700">' + _escHtml(org.name) + '</div>'
          + '<div style="font-size:0.72rem;color:rgba(255,255,255,0.3)">' + (org.type||'business') + ' · ' + (org.plan||'starter') + ' plan · ' + (org.seats_used||0) + '/' + (org.seat_limit||10) + ' seats</div></div>'
          + '<div style="display:flex;gap:6px;align-items:center">'
          + '<div style="width:8px;height:8px;border-radius:50%;background:' + (org.active ? '#22d3a0' : '#888') + '"></div>'
          + '<span style="font-size:0.7rem;color:rgba(255,255,255,0.25)">' + new Date(org.created_at).toLocaleDateString('en-GB') + '</span>'
          + '<button onclick="p8AdminUpgradeOrg(\'' + org.id + '\')" style="background:rgba(212,175,55,0.08);border:1px solid rgba(212,175,55,0.18);border-radius:6px;color:#D4AF37;padding:4px 10px;font-size:0.68rem;font-weight:600;cursor:pointer;font-family:inherit">Upgrade</button>'
          + '</div></div>';
      });
      html += '</div>';
    } else {
      html += '<div style="color:rgba(255,255,255,0.3);font-size:0.82rem;padding:8px 0">No organisations yet.</div>';
    }

    // Pending clinician approvals
    if (pendingClinics > 0) {
      html += _goldHdr('Pending Clinician Approvals (' + pendingClinics + ')');
      var pending = clinicians.filter(function(c){ return !c.approved; });
      html += '<div class="p8-admin-card">';
      pending.forEach(function(c) {
        var p = c.profile || {};
        html += '<div class="p8-clin-row">'
          + '<div><div style="font-size:0.85rem;font-weight:700">' + _escHtml(p.display_name || p.email || 'Clinician') + '</div>'
          + '<div style="font-size:0.72rem;color:rgba(255,255,255,0.3)">' + (c.professional_type||'coach') + ' · ' + (c.credentials ? _escHtml(c.credentials.slice(0,40)) : 'No credentials') + '</div></div>'
          + '<div style="display:flex;gap:6px">'
          + '<button onclick="p8ApproveClinician(\'' + c.user_id + '\',this)" style="background:rgba(34,211,160,0.08);border:1px solid rgba(34,211,160,0.2);border-radius:6px;color:#22d3a0;padding:5px 12px;font-size:0.72rem;font-weight:700;cursor:pointer;font-family:inherit">Approve</button>'
          + '<button onclick="p8RejectClinician(\'' + c.user_id + '\',this)" style="background:rgba(255,107,107,0.06);border:1px solid rgba(255,107,107,0.18);border-radius:6px;color:#ff6b6b;padding:5px 10px;font-size:0.72rem;cursor:pointer;font-family:inherit">Reject</button>'
          + '</div></div>';
      });
      html += '</div>';
    }

    // All clinicians
    html += _goldHdr('All Clinicians / Coaches (' + clinicians.length + ')');
    if (clinicians.length) {
      html += '<div class="p8-admin-card">';
      clinicians.forEach(function(c) {
        var p = c.profile || {};
        html += '<div class="p8-clin-row">'
          + '<div><div style="font-size:0.85rem;font-weight:700">' + _escHtml(p.display_name || p.email || 'Clinician') + '</div>'
          + '<div style="font-size:0.72rem;color:rgba(255,255,255,0.3)">' + (c.professional_type||'coach') + ' · ' + (c.active_clients||0) + ' clients</div></div>'
          + '<div><span style="font-size:0.72rem;font-weight:700;color:' + (c.approved ? '#22d3a0' : '#f97316') + '">' + (c.approved ? 'Approved' : 'Pending') + '</span></div>'
          + '</div>';
      });
      html += '</div>';
    }

    el.innerHTML = html;
    _enterpriseTabRendered = true;
  }

  function _goldHdr_local(t) { return _goldHdr(t); }

  global.p8ApproveClinician = async function (userId, btn) {
    var uid = _uid();
    if (btn) { btn.disabled = true; btn.textContent = '…'; }
    await D.approveClinicianProfile(userId, uid);
    var row = btn && btn.closest('.p8-clin-row');
    if (row) { row.style.opacity = '0.3'; setTimeout(function(){ if(row.parentNode) row.parentNode.removeChild(row); }, 400); }
    _showToast('✓ Clinician approved', 'rgba(34,211,160,0.4)');
    _enterpriseTabRendered = false;
  };

  global.p8RejectClinician = async function (userId, btn) {
    if (!confirm('Remove this clinician application?')) return;
    await D.supabase && D.supabase.from('clinician_profiles').delete().eq('user_id', userId);
    var row = btn && btn.closest('.p8-clin-row');
    if (row) { row.style.opacity = '0.3'; setTimeout(function(){ if(row.parentNode) row.parentNode.removeChild(row); }, 400); }
    _showToast('Clinician removed', '');
    _enterpriseTabRendered = false;
  };

  global.p8AdminUpgradeOrg = async function (orgId) {
    var plan = prompt('Set plan (starter / growth / enterprise):');
    if (!plan || !['starter','growth','enterprise'].includes(plan)) return;
    var seats = { starter:10, growth:50, enterprise:500 }[plan];
    await D.updateOrganization(orgId, { plan: plan, seat_limit: seats });
    _showToast('✓ Organisation upgraded to ' + plan, 'rgba(212,175,55,0.4)');
    _enterpriseTabRendered = false;
    setTimeout(function(){ _renderEnterpriseManagement(); }, 300);
  };

  // ─────────────────────────────────────────────────────────────────────────
  // 12. CSV EXPORT
  // ─────────────────────────────────────────────────────────────────────────
  global.p8ExportOrgCSV = async function () {
    if (!_currentOrg) { _showToast('No organisation loaded', ''); return; }
    _showToast('Generating report…', '');
    var csv = await D.generateOrgWellnessCSV(_currentOrg.id);
    if (!csv) { _showToast('No data to export', ''); return; }
    var blob = new Blob([csv], { type: 'text/csv' });
    var url  = URL.createObjectURL(blob);
    var a    = document.createElement('a');
    a.href = url; a.download = 'anxietycore-wellness-report-' + new Date().toISOString().slice(0,10) + '.csv';
    document.body.appendChild(a); a.click();
    document.body.removeChild(a); URL.revokeObjectURL(url);
    _showToast('✓ Report downloaded', 'rgba(34,211,160,0.4)');
  };

  // ─────────────────────────────────────────────────────────────────────────
  // ADMIN TAB SWITCHER
  // ─────────────────────────────────────────────────────────────────────────
  global.p8SwitchAdminTab = function (tab) {
    var ALL = ['controls','users','reviews','logs','referrals','suspicious','ai','ri','investor','cohort','lifecycle','conversion','export','health','launch','community','retention','enterprise'];
    var PFX = { controls:'p2',users:'p2',reviews:'p2',logs:'p2',referrals:'p3',suspicious:'p3',ai:'p4',ri:'p4',investor:'p5',cohort:'p5',lifecycle:'p5',conversion:'p5','export':'p5',health:'p6',launch:'p6',community:'p7',retention:'p7' };
    ALL.forEach(function(t) {
      var p = PFX[t]||'p8';
      var b = document.getElementById(p+'Tab_'+t), s = document.getElementById(p+'Section_'+t);
      if(b) b.classList.remove('p2-tab-active');
      if(s) s.classList.remove('p2-section-active');
    });
    var b = document.getElementById('p8Tab_enterprise'), s = document.getElementById('p8Section_enterprise');
    if(b) b.classList.add('p2-tab-active');
    if(s) s.classList.add('p2-section-active');
    if (tab === 'enterprise') _renderEnterpriseManagement();
  };

  function _patchAllP8TabSwitchers() {
    ['p2SwitchTab','p3SwitchAdminTab','p4SwitchAdminTab','p5SwitchAdminTab','p6SwitchAdminTab','p7SwitchAdminTab'].forEach(function(fn) {
      var _orig = global[fn];
      if (typeof _orig !== 'function') return;
      global[fn] = function () {
        var b = document.getElementById('p8Tab_enterprise'), s = document.getElementById('p8Section_enterprise');
        if(b) b.classList.remove('p2-tab-active');
        if(s) s.classList.remove('p2-section-active');
        return _orig.apply(this, arguments);
      };
    });
  }

  // ─────────────────────────────────────────────────────────────────────────
  // PATCH showScreen
  // ─────────────────────────────────────────────────────────────────────────
  function _patchShowScreen() {
    var _orig = global.showScreen;
    if (typeof _orig !== 'function') return;
  // v26: showScreen re-assignment removed — AC_ROUTER handles routing
  // Original logic converted to use screenActivated event or onEnter callback.
  }

  function _patchRenderAdminDashboardP8() {
    var _orig = global.renderAdminDashboard;
    if (typeof _orig !== 'function') return;
    global.renderAdminDashboard = function () {
      _orig.apply(this, arguments);
      setTimeout(function () {
        _injectAdminEnterpriseTab();
        _patchAllP8TabSwitchers();
      }, 1000);
    };
  }

  // ─────────────────────────────────────────────────────────────────────────
  // CSS
  // ─────────────────────────────────────────────────────────────────────────
  function _injectP8CSS() {
    if (document.getElementById('p8CSS')) return;
    var style = document.createElement('style');
    style.id = 'p8CSS';
    style.textContent = `
      #clinician, #orgdash, #enterpriseob { }
      @media (max-width:720px) {
        #p8ClinicianWrap { grid-template-columns: 1fr !important; }
        #p8ClientList { border-radius:12px; border:1px solid rgba(255,255,255,0.06); padding:12px; margin-bottom:16px; }
      }
      .p8-client-card:hover { border-color: rgba(212,175,55,0.2) !important; }
      #p8PromptsPanel { animation: p6screenIn 0.3s ease; }
    `;
    document.head.appendChild(style);
  }

  // ─────────────────────────────────────────────────────────────────────────
  // BOOT
  // ─────────────────────────────────────────────────────────────────────────
  function _boot() {
    _bootAttempts++;
    if (!_depsReady()) {
      if (_bootAttempts < 25) { setTimeout(_boot, 700); return; }
      console.error('[phase8.js] Deps not ready after 17.5s'); return;
    }
    D = global.AnxietyCoreData;

    _injectP8CSS();
    _patchShowScreen();
    _patchRenderAdminDashboardP8();
    _patchAllP8TabSwitchers();

    // Enterprise onboarding screen (always available)
    setTimeout(_injectEnterpriseObScreen, 100);

    // Auth-aware features
    _installRoleAwareHook();

    // If admin already visible
    if (document.getElementById('p2AdminControls')) {
      setTimeout(function () { _injectAdminEnterpriseTab(); _patchAllP8TabSwitchers(); }, 400);
    }

    // If dashboard already active
    var active = document.querySelector('.screen.active');
    var activeId = active ? active.id : null;
    if (activeId === 'dashboard') {
      setTimeout(_checkEncouragementPrompts, 1000);
      setTimeout(_injectAssignedProgramsPanel, 1200);
    }

    global.AnxietyCorePhase8 = {
      loadClinicianPortal:  _loadClinicianPortal,
      loadOrgDashboard:     _loadOrgDashboard,
      checkPrompts:         _checkEncouragementPrompts,
      injectAdminTab:       _injectAdminEnterpriseTab,
      injectConsentSection: _injectConsentSettings
    };

    console.log('[phase8.js] Phase 8 enterprise expansion booted.');
  }

  if (document.readyState === 'complete' || document.readyState === 'interactive') {
    _boot();
  } else {
    document.addEventListener('DOMContentLoaded', _boot, { once: true });
  }

}(window));
