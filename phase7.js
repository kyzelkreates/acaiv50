/**
 * AnxietyCore — phase7.js
 * PWA + Retention Engine + Community Ecosystem
 *
 * Non-destructive. All existing systems preserved.
 * Adds:
 *   1. PWA: Service Worker registration + install prompt + shortcut handling
 *   2. Offline banner: gentle reconnect notification
 *   3. Milestone Engine: auto-detects + celebrates new milestones
 *   4. Dashboard: Milestones panel + streak display injected
 *   5. Dashboard: Accountability / Recovery Goals panel
 *   6. Dashboard: Smart Re-engagement prompt (personalised, emotional)
 *   7. Community Feed: standalone screen injected
 *   8. Settings: Notification preferences section
 *   9. Admin: Community Moderation tab
 *  10. Admin: Retention Intelligence tab
 *  11. Offline journal: draft queue with Background Sync
 *  12. AI companion: proactive wellness prompts on coach open
 */
(function (global) {
  'use strict';

  var _bootAttempts = 0;
  function _depsReady() {
    return typeof global.AnxietyCoreData !== 'undefined'
      && typeof global.AnxietyCoreData.checkAndUnlockMilestones === 'function';
  }
  var D;

  // ─────────────────────────────────────────────────────────────────────────
  // HELPERS
  // ─────────────────────────────────────────────────────────────────────────
  function _uid() { return global.currentSupabaseUser && global.currentSupabaseUser.id; }
  function _uName() {
    var u = global.currentSupabaseUser;
    return (u && (u.displayName || u.email)) || 'there';
  }

  function _daysAgo(n) {
    var d = new Date(); d.setDate(d.getDate() - n); return d.toISOString();
  }

  function _goldSection(title) {
    return '<div style="font-size:0.65rem;font-weight:800;letter-spacing:2.5px;text-transform:uppercase;'
      + 'color:rgba(212,175,55,0.6);margin:18px 0 10px;padding-bottom:6px;border-bottom:1px solid rgba(212,175,55,0.1)">'
      + title + '</div>';
  }

  function _card(content, extra) {
    return '<div style="background:rgba(255,255,255,0.025);border:1px solid rgba(255,255,255,0.06);'
      + 'border-radius:14px;padding:18px 18px;margin-bottom:14px;' + (extra||'') + '">'
      + content + '</div>';
  }

  function _p7spinner() {
    return '<div style="display:flex;align-items:center;gap:10px;padding:20px 0;color:var(--muted,#888);font-size:0.82rem">'
      + '<div style="width:14px;height:14px;border:2px solid rgba(212,175,55,0.2);border-top-color:#D4AF37;'
      + 'border-radius:50%;animation:p6spin 0.7s linear infinite"></div>Loading…</div>';
  }

  function _showToast(msg, color) {
    if (typeof global.showToast === 'function') { global.showToast(msg); return; }
    var el = document.getElementById('p6Toast') || document.getElementById('p7Toast');
    if (!el) {
      el = document.createElement('div'); el.id = 'p7Toast';
      el.style.cssText = 'position:fixed;bottom:70px;left:50%;transform:translateX(-50%) translateY(20px);'
        + 'background:rgba(13,13,13,0.97);border:1px solid rgba(212,175,55,0.3);border-radius:12px;'
        + 'padding:10px 20px;font-size:0.82rem;font-weight:600;opacity:0;pointer-events:none;'
        + 'transition:all 0.3s ease;z-index:9998;backdrop-filter:blur(12px);max-width:90vw;text-align:center';
      document.body.appendChild(el);
    }
    if (color) el.style.borderColor = color;
    el.textContent = msg;
    el.style.opacity = '1'; el.style.transform = 'translateX(-50%) translateY(0)';
    setTimeout(function () { el.style.opacity = '0'; el.style.transform = 'translateX(-50%) translateY(20px)'; }, 3500);
  }

  // ─────────────────────────────────────────────────────────────────────────
  // 1. PWA — SERVICE WORKER REGISTRATION
  // ─────────────────────────────────────────────────────────────────────────
  var _deferredInstallPrompt = null;

  function _registerServiceWorker() {
    if (!('serviceWorker' in navigator)) return;
    navigator.serviceWorker.register('/sw.js', { scope: '/' }).then(function (reg) {
      console.log('[phase7] SW registered — scope:', reg.scope);

      // Handle SW messages (notification click, sync)
      navigator.serviceWorker.addEventListener('message', function (event) {
        var msg = event.data;
        if (!msg) return;
        if (msg.type === 'NOTIFICATION_CLICK') { _handleNotificationNavigation(msg.url); }
        if (msg.type === 'SYNC_OFFLINE_DATA')  { _flushOfflineQueue(); }
      });

      // Check for waiting SW (update available)
      reg.addEventListener('updatefound', function () {
        var newWorker = reg.installing;
        newWorker && newWorker.addEventListener('statechange', function () {
          if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
            _showToast('✨ App updated — refresh for the latest version', 'rgba(34,211,160,0.4)');
          }
        });
      });

    }).catch(function (err) {
      console.warn('[phase7] SW registration failed:', err);
    });
  }

  function _handleNotificationNavigation(url) {
    // Parse ?screen=xxx from notification URL
    var match = url && url.match(/[?&]screen=(\w+)/);
    if (match && typeof global.showScreen === 'function') {
      global.showScreen(match[1]);
    }
  }

  // ─────────────────────────────────────────────────────────────────────────
  // 2. PWA INSTALL PROMPT (non-intrusive, shows once)
  // ─────────────────────────────────────────────────────────────────────────
  function _installInstallPromptListener() {
    window.addEventListener('beforeinstallprompt', function (event) {
      event.preventDefault();
      _deferredInstallPrompt = event;
      // Only show after 2 sessions (don\'t nag on first visit)
      var visitCount = parseInt(localStorage.getItem('ac_visit_count') || '0') + 1;
      localStorage.setItem('ac_visit_count', visitCount);
      if (visitCount >= 2 && !localStorage.getItem('ac_install_dismissed')) {
        setTimeout(_showInstallBanner, 3000);
      }
    });

    window.addEventListener('appinstalled', function () {
      _dismissInstallBanner();
      localStorage.setItem('ac_installed', '1');
      _showToast('AnxietyCore installed ✓', 'rgba(34,211,160,0.4)');
    });
  }

  function _showInstallBanner() {
    if (document.getElementById('p7InstallBanner')) return;
    if (window.matchMedia('(display-mode: standalone)').matches) return;

    var banner = document.createElement('div');
    banner.id = 'p7InstallBanner';
    banner.style.cssText = 'position:fixed;bottom:0;left:0;right:0;z-index:9990;'
      + 'background:rgba(10,10,10,0.98);border-top:1px solid rgba(212,175,55,0.2);'
      + 'padding:14px 20px;display:flex;align-items:center;justify-content:space-between;'
      + 'gap:12px;backdrop-filter:blur(20px);animation:p6screenIn 0.3s ease';

    banner.innerHTML = '<div style="display:flex;align-items:center;gap:12px;flex:1;min-width:0">'
      + '<div style="font-size:1.4rem">🧠</div>'
      + '<div><div style="font-weight:700;font-size:0.88rem;color:var(--text,#f7f2ea)">Add to Home Screen</div>'
      + '<div style="font-size:0.72rem;color:var(--muted,#888);margin-top:2px">Access your coach instantly, offline-ready</div></div></div>'
      + '<div style="display:flex;gap:8px;flex-shrink:0">'
      + '<button onclick="p7InstallApp()" style="background:rgba(212,175,55,0.15);border:1px solid rgba(212,175,55,0.35);'
      + 'border-radius:8px;color:#D4AF37;padding:8px 14px;font-size:0.8rem;font-weight:700;cursor:pointer;font-family:inherit">Install</button>'
      + '<button onclick="p7DismissInstall()" style="background:transparent;border:1px solid rgba(255,255,255,0.1);'
      + 'border-radius:8px;color:var(--muted,#888);padding:8px 12px;font-size:0.8rem;cursor:pointer;font-family:inherit">✕</button>'
      + '</div>';

    document.body.appendChild(banner);
  }

  global.p7InstallApp = function () {
    if (_deferredInstallPrompt) {
      _deferredInstallPrompt.prompt();
      _deferredInstallPrompt.userChoice.then(function (result) {
        if (result.outcome === 'accepted') localStorage.setItem('ac_installed', '1');
        _deferredInstallPrompt = null;
        _dismissInstallBanner();
      });
    } else {
      // iOS — show instructions
      _showToast('Tap Share then "Add to Home Screen" in your browser', '');
    }
  };

  global.p7DismissInstall = function () {
    localStorage.setItem('ac_install_dismissed', '1');
    _dismissInstallBanner();
  };

  function _dismissInstallBanner() {
    var el = document.getElementById('p7InstallBanner');
    if (el) el.parentNode.removeChild(el);
  }

  // ─────────────────────────────────────────────────────────────────────────
  // 3. OFFLINE DETECTION + BANNER
  // ─────────────────────────────────────────────────────────────────────────
  var _offlineBanner = null;

  function _installOfflineDetection() {
    window.addEventListener('offline', _showOfflineBanner);
    window.addEventListener('online',  _hideOfflineBanner);
    if (!navigator.onLine) _showOfflineBanner();
  }

  function _showOfflineBanner() {
    if (document.getElementById('p7OfflineBanner')) return;
    var el = document.createElement('div');
    el.id = 'p7OfflineBanner';
    el.style.cssText = 'position:fixed;top:0;left:0;right:0;z-index:9995;'
      + 'background:rgba(249,115,22,0.9);padding:8px 20px;text-align:center;'
      + 'font-size:0.78rem;font-weight:700;color:#fff;letter-spacing:0.5px;'
      + 'backdrop-filter:blur(8px);animation:p6screenIn 0.2s ease';
    el.textContent = '⚡ You\'re offline — AnxietyCore will sync when you reconnect';
    document.body.appendChild(el);
    _offlineBanner = el;
  }

  function _hideOfflineBanner() {
    var el = document.getElementById('p7OfflineBanner');
    if (el) { el.parentNode.removeChild(el); _offlineBanner = null; }
    _showToast('Back online — syncing your data ✓', 'rgba(34,211,160,0.4)');
    _flushOfflineQueue();
  }

  // ─────────────────────────────────────────────────────────────────────────
  // 4. OFFLINE QUEUE — lightweight check-in draft storage
  // ─────────────────────────────────────────────────────────────────────────
  var OFFLINE_QUEUE_KEY = 'ac_offline_queue_v1';

  function _getOfflineQueue() {
    try { return JSON.parse(localStorage.getItem(OFFLINE_QUEUE_KEY) || '[]'); } catch(e) { return []; }
  }
  function _setOfflineQueue(q) {
    localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(q));
  }

  global.p7QueueOfflineCheckIn = function (data) {
    var q = _getOfflineQueue();
    q.push({ type: 'checkin', data: data, queued_at: new Date().toISOString() });
    _setOfflineQueue(q);
    _showToast('Check-in saved locally — will sync when back online', '');
    // Register background sync if supported
    if ('serviceWorker' in navigator && 'SyncManager' in window) {
      navigator.serviceWorker.ready.then(function (reg) {
        reg.sync.register('anxietycore-sync-checkin').catch(function(){});
      });
    }
  };

  async function _flushOfflineQueue() {
    var q = _getOfflineQueue();
    if (!q.length) return;
    var uid = _uid();
    if (!uid) return;

    var remaining = [];
    for (var i = 0; i < q.length; i++) {
      var item = q[i];
      try {
        if (item.type === 'checkin' && D.saveMoodLog) {
          await D.saveMoodLog(uid, item.data);
        }
      } catch(e) {
        remaining.push(item); // keep failed items
      }
    }
    _setOfflineQueue(remaining);
    if (remaining.length < q.length) {
      _showToast('Offline data synced ✓', 'rgba(34,211,160,0.4)');
    }
  }

  // ─────────────────────────────────────────────────────────────────────────
  // 5. MILESTONE ENGINE — runs on dashboard open + after key actions
  // ─────────────────────────────────────────────────────────────────────────
  var _milestoneCheckRunning = false;

  async function _runMilestoneCheck(stats) {
    if (_milestoneCheckRunning) return;
    var uid = _uid();
    if (!uid || !stats) return;
    _milestoneCheckRunning = true;

    try {
      var newly = await D.checkAndUnlockMilestones(uid, stats);
      if (newly.length > 0) {
        // Show celebrations sequentially
        for (var i = 0; i < newly.length; i++) {
          await _celebrateMilestone(newly[i]);
          await D.markMilestoneCelebrated(uid, newly[i].key);
          await new Promise(function(r){ setTimeout(r, 1200); });
        }
      }
      // Also check for previously unseen milestones
      var unseen = await D.getUnseenMilestones(uid);
      for (var j = 0; j < Math.min(unseen.length, 2); j++) {
        var ms = unseen[j];
        if (!newly.find(function(n){ return n.key === ms.milestone_key; })) {
          await _celebrateMilestone({ key: ms.milestone_key, label: ms.label, icon: ms.icon });
          await D.markMilestoneCelebrated(uid, ms.milestone_key);
          await new Promise(function(r){ setTimeout(r, 1200); });
        }
      }
    } finally {
      _milestoneCheckRunning = false;
    }
  }

  function _celebrateMilestone(ms) {
    return new Promise(function (resolve) {
      if (document.getElementById('p7MilestoneCelebration')) {
        resolve(); return;
      }
      var el = document.createElement('div');
      el.id = 'p7MilestoneCelebration';
      el.style.cssText = 'position:fixed;inset:0;z-index:10000;display:flex;align-items:center;'
        + 'justify-content:center;background:rgba(0,0,0,0.75);backdrop-filter:blur(8px);'
        + 'animation:p6screenIn 0.3s ease;cursor:pointer';
      el.onclick = function () { _dismissCelebration(el); resolve(); };

      el.innerHTML = '<div style="text-align:center;padding:40px 32px;max-width:320px;'
        + 'background:linear-gradient(145deg,rgba(13,13,13,0.98),rgba(15,10,5,0.98));'
        + 'border:1px solid rgba(212,175,55,0.3);border-radius:20px;'
        + 'box-shadow:0 0 60px rgba(212,175,55,0.12);animation:p7milestoneIn 0.4s cubic-bezier(0.34,1.56,0.64,1)">'
        + '<div style="font-size:3.5rem;margin-bottom:12px;animation:p7bounce 0.6s ease 0.2s both">' + (ms.icon || '🏆') + '</div>'
        + '<div style="font-size:0.65rem;font-weight:800;letter-spacing:3px;text-transform:uppercase;'
        + 'color:rgba(212,175,55,0.7);margin-bottom:8px">Milestone Unlocked</div>'
        + '<div style="font-size:1.4rem;font-weight:800;color:#f7f2ea;margin-bottom:12px">' + (ms.label || '') + '</div>'
        + '<div style="font-size:0.82rem;color:rgba(255,255,255,0.45);margin-bottom:24px;line-height:1.6">'
        + 'Keep going. Every step forward is rewiring your nervous system.</div>'
        + '<button onclick="event.stopPropagation();this.closest(\'#p7MilestoneCelebration\').click()" '
        + 'style="background:rgba(212,175,55,0.12);border:1px solid rgba(212,175,55,0.3);'
        + 'border-radius:10px;color:#D4AF37;padding:10px 28px;font-size:0.85rem;font-weight:700;'
        + 'cursor:pointer;font-family:inherit">Continue</button></div>';

      document.body.appendChild(el);

      // Auto-dismiss after 6s
      setTimeout(function () { _dismissCelebration(el); resolve(); }, 6000);
    });
  }

  function _dismissCelebration(el) {
    if (el && el.parentNode) { el.style.opacity = '0'; setTimeout(function(){ if (el.parentNode) el.parentNode.removeChild(el); }, 300); }
  }

  // ─────────────────────────────────────────────────────────────────────────
  // 6. DASHBOARD INJECTIONS
  // ─────────────────────────────────────────────────────────────────────────
  var _dashP7Injected = false;

  async function _injectP7Dashboard() {
    if (_dashP7Injected) return;
    var uid = _uid();
    if (!uid) return;
    var dashWrap = document.querySelector('#dashboard .dash-wrap');
    if (!dashWrap) return;

    _dashP7Injected = true;

    var stats = await D.getUserStats(uid);
    if (!stats) return;

    // Run milestone check
    _runMilestoneCheck(stats);

    // Inject streak + milestone panel
    if (!document.getElementById('p7StreakPanel')) {
      _injectStreakPanel(dashWrap, stats);
    }

    // Inject smart re-engagement prompt if needed
    _injectReEngagementPrompt(dashWrap, stats);

    // Inject accountability / goals panel
    if (!document.getElementById('p7GoalsPanel')) {
      _injectGoalsPanel(dashWrap, stats, uid);
    }
  }

  function _injectStreakPanel(dashWrap, stats) {
    var streak     = stats.current_streak    || 0;
    var longest    = stats.longest_streak    || 0;
    var lessons    = stats.lessons_completed || 0;
    var aiMsgs     = stats.ai_message_count  || 0;
    var moodLogs   = stats.mood_log_count    || 0;
    var activeDays = stats.active_days       || 0;
    var milestones = stats.milestones_unlocked || 0;

    var streakColor = streak >= 7 ? '#D4AF37' : streak >= 3 ? '#22d3a0' : '#9d5cff';
    var streakMsg   = streak === 0 ? 'Start your streak today' : streak === 1 ? '1 day — keep going!' : streak + '-day streak 🔥';

    var panel = document.createElement('div');
    panel.id = 'p7StreakPanel';
    panel.style.cssText = 'margin-bottom:0';
    panel.innerHTML = '<div style="background:rgba(255,255,255,0.02);border:1px solid rgba(255,255,255,0.06);'
      + 'border-radius:14px;padding:16px 18px;margin-bottom:14px">'
      + '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px">'
      + '<div style="font-size:0.65rem;font-weight:800;letter-spacing:2px;text-transform:uppercase;color:rgba(255,255,255,0.3)">Recovery Momentum</div>'
      + '<div style="font-size:0.78rem;font-weight:700;color:' + streakColor + '">' + streakMsg + '</div></div>'
      + '<div style="display:grid;grid-template-columns:repeat(5,1fr);gap:10px;text-align:center">'
      + _p7mini(streak,    'Streak',     '🔥', streakColor)
      + _p7mini(longest,   'Best',       '🏆', '#D4AF37')
      + _p7mini(lessons,   'Lessons',    '📚', '#9d5cff')
      + _p7mini(moodLogs,  'Check-Ins',  '🌙', '#22d3a0')
      + _p7mini(milestones,'Milestones', '🎯', '#f97316')
      + '</div>'
      + (streak >= 3 ? '<div style="margin-top:12px">'
          + '<div style="background:rgba(212,175,55,0.06);border-radius:99px;height:4px;overflow:hidden">'
          + '<div style="width:' + Math.min(100, Math.round(streak/30*100)) + '%;height:100%;'
          + 'background:linear-gradient(90deg,#D4AF37,#E8C84A);border-radius:99px;transition:width 0.6s ease"></div></div>'
          + '<div style="font-size:0.68rem;color:rgba(255,255,255,0.25);margin-top:4px;text-align:right">' + streak + ' / 30 day goal</div>'
          + '</div>' : '')
      + '</div>';

    // Insert after dash-stats
    var dashStats = dashWrap.querySelector('.dash-stats');
    var insertAfter = dashStats || dashWrap.querySelector('.trial-banner');
    if (insertAfter && insertAfter.nextSibling) {
      dashWrap.insertBefore(panel, insertAfter.nextSibling);
    } else {
      dashWrap.appendChild(panel);
    }
  }

  function _p7mini(val, label, icon, color) {
    return '<div><div style="font-size:1.1rem;margin-bottom:3px">' + icon + '</div>'
      + '<div style="font-size:1rem;font-weight:800;color:' + color + '">' + val + '</div>'
      + '<div style="font-size:0.62rem;color:rgba(255,255,255,0.3);margin-top:2px">' + label + '</div></div>';
  }

  function _injectReEngagementPrompt(dashWrap, stats) {
    if (document.getElementById('p7ReEngagePanel')) return;
    var lastActive = stats.last_active;
    if (!lastActive) return;
    var daysInactive = Math.floor((Date.now() - new Date(lastActive).getTime()) / 86400000);
    // Only show if 2-10 days inactive and has prior engagement
    if (daysInactive < 2 || daysInactive > 10) return;
    if ((stats.lessons_completed||0) < 1 && (stats.ai_message_count||0) < 1) return;

    var msgs = [
      'You were making real progress. Your nervous system remembers the work you\'ve put in.',
      'Your recovery momentum was building. It only takes one session to reignite it.',
      'The hardest part is returning. You\'ve already done the hard work — just check in today.',
      'Your anxiety patterns were shifting. A brief check-in today keeps that momentum alive.'
    ];
    var msg = msgs[Math.floor(Math.random() * msgs.length)];
    var streakLost = daysInactive > 1 ? 'Your ' + (stats.current_streak||0) + '-day streak paused — rebuild it today.' : '';

    var panel = document.createElement('div');
    panel.id = 'p7ReEngagePanel';
    panel.innerHTML = '<div style="background:rgba(212,175,55,0.04);border:1px solid rgba(212,175,55,0.15);'
      + 'border-radius:14px;padding:16px 18px;margin-bottom:14px;display:flex;gap:14px;align-items:flex-start">'
      + '<div style="font-size:1.3rem;flex-shrink:0;margin-top:2px">💛</div>'
      + '<div><div style="font-size:0.88rem;font-weight:600;color:var(--text,#f7f2ea);line-height:1.5;margin-bottom:6px">' + msg + '</div>'
      + (streakLost ? '<div style="font-size:0.78rem;color:rgba(212,175,55,0.7)">' + streakLost + '</div>' : '')
      + '<div style="margin-top:10px;display:flex;gap:8px;flex-wrap:wrap">'
      + '<button onclick="showScreen(\'checkin\')" style="background:rgba(212,175,55,0.12);border:1px solid rgba(212,175,55,0.25);'
      + 'border-radius:8px;color:#D4AF37;padding:7px 14px;font-size:0.78rem;font-weight:700;cursor:pointer;font-family:inherit">✅ Check In</button>'
      + '<button onclick="showScreen(\'coach\')" style="background:rgba(124,58,237,0.1);border:1px solid rgba(124,58,237,0.2);'
      + 'border-radius:8px;color:#9d5cff;padding:7px 14px;font-size:0.78rem;font-weight:600;cursor:pointer;font-family:inherit">🧠 Talk to Coach</button>'
      + '<button onclick="this.parentElement.parentElement.parentElement.parentElement.remove()" '
      + 'style="background:transparent;border:none;color:rgba(255,255,255,0.2);padding:7px 8px;font-size:0.78rem;cursor:pointer;font-family:inherit">✕</button>'
      + '</div></div></div>';

    var streakPanel = document.getElementById('p7StreakPanel');
    if (streakPanel && streakPanel.nextSibling) {
      dashWrap.insertBefore(panel, streakPanel.nextSibling);
    } else {
      var p3panel = document.getElementById('p3EngagementPanel');
      if (p3panel) { dashWrap.insertBefore(panel, p3panel); }
      else { dashWrap.appendChild(panel); }
    }
  }

  async function _injectGoalsPanel(dashWrap, stats, uid) {
    var goals = await D.getRecoveryGoals(uid);
    if (!goals.length) return; // Don't show empty panel on first load

    var panel = document.createElement('div');
    panel.id = 'p7GoalsPanel';

    var goalsHtml = goals.slice(0, 3).map(function(g) {
      var progress = g.target_value > 0 ? Math.min(100, Math.round((g.current_value||0) / g.target_value * 100)) : 0;
      var dueText  = g.target_date ? 'Due ' + new Date(g.target_date).toLocaleDateString('en-GB', { day:'numeric', month:'short' }) : '';
      return '<div style="margin-bottom:12px">'
        + '<div style="display:flex;justify-content:space-between;font-size:0.82rem;margin-bottom:5px">'
        + '<span style="font-weight:600">' + g.title + '</span>'
        + '<span style="color:rgba(255,255,255,0.3);font-size:0.72rem">' + (dueText || (progress + '%')) + '</span></div>'
        + (g.target_value ? '<div style="background:rgba(255,255,255,0.05);border-radius:99px;height:5px;overflow:hidden">'
          + '<div style="width:' + progress + '%;height:100%;background:linear-gradient(90deg,#9d5cff,#D4AF37);border-radius:99px;transition:width 0.6s ease"></div></div>' : '')
        + '</div>';
    }).join('');

    panel.innerHTML = '<div style="background:rgba(124,58,237,0.04);border:1px solid rgba(124,58,237,0.12);'
      + 'border-radius:14px;padding:16px 18px;margin-bottom:14px">'
      + '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px">'
      + '<div style="font-size:0.65rem;font-weight:800;letter-spacing:2px;text-transform:uppercase;color:rgba(124,58,237,0.7)">Recovery Goals</div>'
      + '<button onclick="p7ShowGoalsModal()" style="background:transparent;border:1px solid rgba(124,58,237,0.2);border-radius:6px;'
      + 'color:#9d5cff;padding:4px 10px;font-size:0.72rem;cursor:pointer;font-family:inherit">+ Add Goal</button></div>'
      + goalsHtml
      + '</div>';

    var reEngagePanel = document.getElementById('p7ReEngagePanel');
    var streakPanel   = document.getElementById('p7StreakPanel');
    var anchor = reEngagePanel || (streakPanel && streakPanel.nextSibling) || null;
    if (anchor && anchor.nextSibling) {
      dashWrap.insertBefore(panel, anchor.nextSibling);
    } else {
      var p3panel = document.getElementById('p3EngagementPanel');
      if (p3panel) dashWrap.insertBefore(panel, p3panel);
      else dashWrap.appendChild(panel);
    }
  }

  // ─────────────────────────────────────────────────────────────────────────
  // 7. GOALS MODAL
  // ─────────────────────────────────────────────────────────────────────────
  global.p7ShowGoalsModal = function () {
    if (document.getElementById('p7GoalsModal')) return;
    var modal = document.createElement('div');
    modal.id = 'p7GoalsModal';
    modal.style.cssText = 'position:fixed;inset:0;z-index:10001;display:flex;align-items:center;justify-content:center;'
      + 'background:rgba(0,0,0,0.8);backdrop-filter:blur(8px);animation:p6screenIn 0.2s ease';
    modal.onclick = function(e){ if (e.target===modal) modal.remove(); };

    var GOAL_TEMPLATES = [
      { type: 'streak',  title: '7-day check-in streak',     target: 7  },
      { type: 'lesson',  title: 'Complete 5 lessons',         target: 5  },
      { type: 'mood',    title: 'Log mood for 14 days',       target: 14 },
      { type: 'ai',      title: 'Have 10 coach sessions',     target: 10 },
      { type: 'streak',  title: '30-day streak',              target: 30 },
      { type: 'custom',  title: 'My personal recovery goal',  target: null }
    ];

    modal.innerHTML = '<div style="background:rgba(12,12,12,0.99);border:1px solid rgba(255,255,255,0.08);'
      + 'border-radius:20px;padding:28px;max-width:400px;width:92%;max-height:80vh;overflow-y:auto">'
      + '<div style="font-size:1.1rem;font-weight:800;margin-bottom:6px">Set a Recovery Goal</div>'
      + '<div style="font-size:0.8rem;color:var(--muted,#888);margin-bottom:20px">Track what matters to you. We\'ll gently remind you.</div>'
      + '<div id="p7GoalsList" style="display:grid;gap:8px">'
      + GOAL_TEMPLATES.map(function(t, i) {
          return '<button onclick="p7CreateGoal(' + JSON.stringify(t.type) + ',' + JSON.stringify(t.title) + ',' + (t.target||'null') + ')" '
            + 'style="background:rgba(255,255,255,0.03);border:1px solid rgba(255,255,255,0.08);border-radius:10px;'
            + 'padding:12px 16px;text-align:left;cursor:pointer;font-family:inherit;color:var(--text,#f7f2ea);'
            + 'font-size:0.85rem;font-weight:600;transition:background 0.15s" '
            + 'onmouseover="this.style.background=\'rgba(255,255,255,0.06)\'" onmouseout="this.style.background=\'rgba(255,255,255,0.03)\'">'
            + t.title + (t.target ? ' <span style="color:rgba(255,255,255,0.3);font-weight:400;font-size:0.75rem">(target: ' + t.target + ')</span>' : '') + '</button>';
        }).join('')
      + '</div>'
      + '<button onclick="document.getElementById(\'p7GoalsModal\').remove()" '
      + 'style="width:100%;margin-top:16px;background:transparent;border:1px solid rgba(255,255,255,0.08);'
      + 'border-radius:10px;color:var(--muted,#888);padding:10px;cursor:pointer;font-family:inherit;font-size:0.82rem">Cancel</button>'
      + '</div>';

    document.body.appendChild(modal);
  };

  global.p7CreateGoal = async function (type, title, target) {
    var uid = _uid();
    if (!uid) return;
    document.getElementById('p7GoalsModal') && document.getElementById('p7GoalsModal').remove();
    await D.createRecoveryGoal(uid, type, title, target, null);
    _showToast('Goal set: ' + title + ' ✓', 'rgba(124,58,237,0.4)');
    // Refresh goals panel
    _dashP7Injected = false;
    var dashWrap = document.querySelector('#dashboard .dash-wrap');
    var old = document.getElementById('p7GoalsPanel');
    if (old) old.remove();
    var stats = await D.getUserStats(uid);
    if (stats && dashWrap) _injectGoalsPanel(dashWrap, stats, uid);
  };

  // ─────────────────────────────────────────────────────────────────────────
  // 8. COMMUNITY SCREEN — injected dynamically
  // ─────────────────────────────────────────────────────────────────────────
  function _injectCommunityScreen() {
    if (document.getElementById('community')) return;
    var screen = document.createElement('div');
    screen.id = 'community';
    screen.className = 'screen';
    screen.innerHTML = '<div style="max-width:680px;margin:0 auto;padding:36px 24px 80px">'
      + '<div style="margin-bottom:24px">'
      + '<div style="font-size:0.72rem;font-weight:700;letter-spacing:2px;text-transform:uppercase;color:rgba(212,175,55,0.7);margin-bottom:6px">Community</div>'
      + '<h1 style="font-size:1.8rem;font-weight:900;letter-spacing:-0.5px;margin:0 0 6px">Recovery Wins</h1>'
      + '<p style="color:var(--muted,#888);font-size:0.88rem;margin:0">Real people. Real progress. Anonymous by default.</p>'
      + '</div>'
      + '<button onclick="p7ShowShareModal()" style="width:100%;margin-bottom:24px;'
      + 'background:rgba(212,175,55,0.08);border:1px solid rgba(212,175,55,0.2);border-radius:12px;'
      + 'color:#D4AF37;padding:14px;font-size:0.88rem;font-weight:700;cursor:pointer;font-family:inherit;'
      + 'display:flex;align-items:center;justify-content:center;gap:8px">✨ Share a Recovery Win</button>'
      + '<div id="p7CommunityFeed">' + _p7spinner() + '</div>'
      + '</div>';
    document.body.appendChild(screen);

    // Load feed
    setTimeout(_loadCommunityFeed, 100);
  }

  async function _loadCommunityFeed() {
    var el = document.getElementById('p7CommunityFeed');
    if (!el) return;
    var posts = await D.getCommunityFeed(15);
    if (!posts.length) {
      el.innerHTML = '<div style="text-align:center;padding:40px 0;color:var(--muted,#888)">'
        + '<div style="font-size:2rem;margin-bottom:12px">🌱</div>'
        + '<div style="font-size:0.88rem">Be the first to share a recovery win.</div>'
        + '<div style="font-size:0.78rem;margin-top:6px">Your story might inspire someone else\'s breakthrough.</div></div>';
      return;
    }

    var TYPE_ICONS = { win: '🌟', milestone: '🏆', story: '📖', encouragement: '💛' };
    el.innerHTML = posts.map(function(p) {
      var timeAgo = _timeAgo(p.created_at);
      var icon = TYPE_ICONS[p.post_type] || '🌟';
      var isFeatured = p.featured;
      return '<div style="background:' + (isFeatured ? 'rgba(212,175,55,0.04)' : 'rgba(255,255,255,0.02)') + ';'
        + 'border:1px solid ' + (isFeatured ? 'rgba(212,175,55,0.18)' : 'rgba(255,255,255,0.06)') + ';'
        + 'border-radius:14px;padding:18px;margin-bottom:12px">'
        + '<div style="display:flex;align-items:flex-start;gap:12px">'
        + '<div style="font-size:1.2rem;margin-top:2px">' + icon + '</div>'
        + '<div style="flex:1;min-width:0">'
        + (isFeatured ? '<div style="font-size:0.65rem;font-weight:800;letter-spacing:1.5px;text-transform:uppercase;color:rgba(212,175,55,0.7);margin-bottom:6px">Featured Story</div>' : '')
        + '<div style="font-size:0.9rem;line-height:1.6;color:var(--text,#f7f2ea);margin-bottom:10px">' + _escHtml(p.body) + '</div>'
        + '<div style="display:flex;justify-content:space-between;align-items:center">'
        + '<div style="font-size:0.72rem;color:rgba(255,255,255,0.25)">' + _escHtml(p.display_name) + ' · ' + timeAgo + '</div>'
        + '<button onclick="p7ReactToPost(\'' + p.id + '\',this)" '
        + 'style="background:transparent;border:1px solid rgba(255,255,255,0.08);border-radius:20px;'
        + 'color:rgba(255,255,255,0.4);padding:4px 12px;font-size:0.75rem;cursor:pointer;font-family:inherit;'
        + 'display:flex;align-items:center;gap:4px">💛 <span>' + (p.reactions||0) + '</span></button>'
        + '</div></div></div></div>';
    }).join('');
  }

  global.p7ReactToPost = async function (postId, btn) {
    await D.reactToCommunityPost(postId);
    var span = btn && btn.querySelector('span');
    if (span) span.textContent = parseInt(span.textContent||'0') + 1;
    btn && (btn.style.borderColor = 'rgba(212,175,55,0.3)') && (btn.style.color = '#D4AF37');
  };

  global.p7ShowShareModal = function () {
    if (document.getElementById('p7ShareModal')) return;
    var uid = _uid();
    if (!uid) { _showToast('Log in to share a recovery win', ''); return; }

    var modal = document.createElement('div');
    modal.id = 'p7ShareModal';
    modal.style.cssText = 'position:fixed;inset:0;z-index:10001;display:flex;align-items:center;justify-content:center;'
      + 'background:rgba(0,0,0,0.8);backdrop-filter:blur(8px);animation:p6screenIn 0.2s ease;padding:20px';
    modal.onclick = function(e){ if(e.target===modal) modal.remove(); };

    modal.innerHTML = '<div style="background:rgba(12,12,12,0.99);border:1px solid rgba(255,255,255,0.08);'
      + 'border-radius:20px;padding:28px;max-width:440px;width:100%">'
      + '<div style="font-size:1.05rem;font-weight:800;margin-bottom:6px">Share a Recovery Win</div>'
      + '<div style="font-size:0.78rem;color:var(--muted,#888);margin-bottom:16px">Anonymous by default. Moderated before publishing.</div>'
      + '<select id="p7PostType" style="width:100%;background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.08);'
      + 'border-radius:8px;color:var(--text,#f7f2ea);padding:10px 12px;font-family:inherit;font-size:0.82rem;margin-bottom:12px">'
      + '<option value="win">🌟 Recovery Win</option>'
      + '<option value="milestone">🏆 Milestone Reached</option>'
      + '<option value="story">📖 My Story</option>'
      + '<option value="encouragement">💛 Encouragement</option>'
      + '</select>'
      + '<textarea id="p7PostBody" placeholder="Share your win, insight, or encouragement…" '
      + 'style="width:100%;min-height:100px;background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.08);'
      + 'border-radius:8px;color:var(--text,#f7f2ea);padding:12px;font-family:inherit;font-size:0.85rem;'
      + 'resize:vertical;box-sizing:border-box;line-height:1.6;margin-bottom:12px"></textarea>'
      + '<input id="p7PostName" placeholder="Display name (or leave blank for Anonymous)" '
      + 'style="width:100%;background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.08);'
      + 'border-radius:8px;color:var(--text,#f7f2ea);padding:10px 12px;font-family:inherit;font-size:0.82rem;'
      + 'margin-bottom:16px;box-sizing:border-box"/>'
      + '<div style="display:flex;gap:10px">'
      + '<button onclick="p7SubmitPost()" style="flex:1;background:rgba(212,175,55,0.12);border:1px solid rgba(212,175,55,0.3);'
      + 'border-radius:10px;color:#D4AF37;padding:12px;font-size:0.85rem;font-weight:700;cursor:pointer;font-family:inherit">Share Win</button>'
      + '<button onclick="document.getElementById(\'p7ShareModal\').remove()" '
      + 'style="background:transparent;border:1px solid rgba(255,255,255,0.08);border-radius:10px;'
      + 'color:var(--muted,#888);padding:12px 16px;cursor:pointer;font-family:inherit;font-size:0.82rem">Cancel</button>'
      + '</div></div>';

    document.body.appendChild(modal);
  };

  global.p7SubmitPost = async function () {
    var uid    = _uid();
    var body   = document.getElementById('p7PostBody') && document.getElementById('p7PostBody').value.trim();
    var name   = document.getElementById('p7PostName') && document.getElementById('p7PostName').value.trim();
    var type   = document.getElementById('p7PostType') && document.getElementById('p7PostType').value;
    if (!body || body.length < 10) { _showToast('Please write at least 10 characters', ''); return; }
    var r = await D.submitCommunityPost(uid, name || 'Anonymous', body, type || 'win');
    if (r.error) { _showToast('Error: ' + r.error, ''); return; }
    document.getElementById('p7ShareModal') && document.getElementById('p7ShareModal').remove();
    _showToast('✓ Shared! Your post will appear after moderation.', 'rgba(34,211,160,0.4)');
  };

  // ─────────────────────────────────────────────────────────────────────────
  // 9. SETTINGS — NOTIFICATION PREFS SECTION
  // ─────────────────────────────────────────────────────────────────────────
  async function _injectNotificationSettings() {
    var settingsScreen = document.getElementById('settings');
    if (!settingsScreen) return;
    if (document.getElementById('p7NotifSection')) return;

    var uid = _uid();
    if (!uid) return;

    var prefs = await D.getNotificationPrefs(uid);

    var section = document.createElement('div');
    section.id = 'p7NotifSection';
    section.style.cssText = 'background:var(--bg2,#0e0e1a);border:1px solid rgba(255,255,255,0.07);'
      + 'border-radius:16px;padding:24px;margin-bottom:20px';

    section.innerHTML = '<div style="font-size:0.65rem;font-weight:800;letter-spacing:2px;text-transform:uppercase;'
      + 'color:rgba(212,175,55,0.7);margin-bottom:4px">Notification Preferences</div>'
      + '<div style="font-size:1rem;font-weight:800;margin-bottom:16px">Reminders & Alerts</div>'

      // Frequency
      + '<div style="margin-bottom:18px">'
      + '<div style="font-size:0.82rem;font-weight:600;margin-bottom:8px">Reminder Frequency</div>'
      + '<div style="display:flex;gap:8px;flex-wrap:wrap">'
      + ['minimal','moderate','full'].map(function(f) {
          var active = prefs.frequency === f;
          return '<button onclick="p7SetFrequency(this,\'' + f + '\')" data-freq="' + f + '" '
            + 'style="padding:7px 16px;border-radius:8px;font-size:0.8rem;font-weight:600;cursor:pointer;font-family:inherit;'
            + 'background:' + (active ? 'rgba(212,175,55,0.12)' : 'rgba(255,255,255,0.04)') + ';'
            + 'border:1px solid ' + (active ? 'rgba(212,175,55,0.3)' : 'rgba(255,255,255,0.08)') + ';'
            + 'color:' + (active ? '#D4AF37' : 'var(--muted,#888)') + '">'
            + f.charAt(0).toUpperCase() + f.slice(1) + '</button>';
        }).join('')
      + '</div></div>'

      // Toggles
      + '<div style="display:grid;gap:10px">'
      + _p7toggle('checkin_reminders',   prefs.checkin_reminders,   'Daily Check-In Reminders', '✅')
      + _p7toggle('lesson_reminders',    prefs.lesson_reminders,    'Lesson Reminders',          '📚')
      + _p7toggle('streak_reminders',    prefs.streak_reminders,    'Streak Reminders',          '🔥')
      + _p7toggle('ai_encouragement',    prefs.ai_encouragement,    'AI Encouragement',          '🧠')
      + _p7toggle('milestone_alerts',    prefs.milestone_alerts,    'Milestone Celebrations',    '🏆')
      + _p7toggle('community_activity',  prefs.community_activity,  'Community Activity',        '🌟')
      + '</div>'

      // Quiet hours
      + '<div style="margin-top:18px;display:grid;grid-template-columns:1fr 1fr;gap:12px">'
      + '<div><div style="font-size:0.78rem;font-weight:600;margin-bottom:6px">Quiet Hours Start</div>'
      + '<input type="time" id="p7QuietStart" value="' + (prefs.quiet_hours_start||'22:00') + '" '
      + 'style="width:100%;background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.08);'
      + 'border-radius:8px;color:var(--text,#f7f2ea);padding:8px 10px;font-family:inherit;font-size:0.82rem;box-sizing:border-box"/></div>'
      + '<div><div style="font-size:0.78rem;font-weight:600;margin-bottom:6px">Quiet Hours End</div>'
      + '<input type="time" id="p7QuietEnd" value="' + (prefs.quiet_hours_end||'08:00') + '" '
      + 'style="width:100%;background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.08);'
      + 'border-radius:8px;color:var(--text,#f7f2ea);padding:8px 10px;font-family:inherit;font-size:0.82rem;box-sizing:border-box"/></div>'
      + '</div>'

      // Save
      + '<button onclick="p7SaveNotifPrefs()" style="margin-top:16px;width:100%;background:rgba(212,175,55,0.1);'
      + 'border:1px solid rgba(212,175,55,0.25);border-radius:10px;color:#D4AF37;padding:11px;'
      + 'font-size:0.85rem;font-weight:700;cursor:pointer;font-family:inherit">Save Preferences</button>';

    // Insert before the last child of settings wrap
    var wrap = settingsScreen.querySelector('div');
    if (wrap) {
      var firstChild = wrap.firstChild;
      wrap.insertBefore(section, firstChild);
    }
  }

  function _p7toggle(key, checked, label, icon) {
    return '<label style="display:flex;align-items:center;justify-content:space-between;cursor:pointer;'
      + 'padding:10px 14px;background:rgba(255,255,255,0.02);border:1px solid rgba(255,255,255,0.05);border-radius:10px">'
      + '<div style="display:flex;align-items:center;gap:10px"><span>' + icon + '</span>'
      + '<span style="font-size:0.82rem;font-weight:600">' + label + '</span></div>'
      + '<input type="checkbox" id="p7Toggle_' + key + '" ' + (checked ? 'checked' : '') + ' '
      + 'style="width:16px;height:16px;accent-color:#D4AF37;cursor:pointer" onchange="p7UpdateToggle()"/>'
      + '</label>';
  }

  global.p7SetFrequency = function (btn, freq) {
    document.querySelectorAll('[data-freq]').forEach(function(b) {
      var active = b.dataset.freq === freq;
      b.style.background = active ? 'rgba(212,175,55,0.12)' : 'rgba(255,255,255,0.04)';
      b.style.borderColor = active ? 'rgba(212,175,55,0.3)' : 'rgba(255,255,255,0.08)';
      b.style.color = active ? '#D4AF37' : 'var(--muted,#888)';
    });
    btn._p7Freq = freq;
    document.querySelectorAll('[data-freq]').forEach(function(b){ b._p7SelectedFreq = freq; });
  };
  global.p7UpdateToggle = function () {};

  global.p7SaveNotifPrefs = async function () {
    var uid = _uid();
    if (!uid) return;
    var freq = document.querySelector('[data-freq]') && document.querySelector('[data-freq]')._p7SelectedFreq;
    var prefs = {
      checkin_reminders:  document.getElementById('p7Toggle_checkin_reminders')  ? document.getElementById('p7Toggle_checkin_reminders').checked  : true,
      lesson_reminders:   document.getElementById('p7Toggle_lesson_reminders')   ? document.getElementById('p7Toggle_lesson_reminders').checked   : true,
      streak_reminders:   document.getElementById('p7Toggle_streak_reminders')   ? document.getElementById('p7Toggle_streak_reminders').checked   : true,
      ai_encouragement:   document.getElementById('p7Toggle_ai_encouragement')   ? document.getElementById('p7Toggle_ai_encouragement').checked   : true,
      milestone_alerts:   document.getElementById('p7Toggle_milestone_alerts')   ? document.getElementById('p7Toggle_milestone_alerts').checked   : true,
      community_activity: document.getElementById('p7Toggle_community_activity') ? document.getElementById('p7Toggle_community_activity').checked : false,
      quiet_hours_start:  document.getElementById('p7QuietStart') ? document.getElementById('p7QuietStart').value : '22:00',
      quiet_hours_end:    document.getElementById('p7QuietEnd')   ? document.getElementById('p7QuietEnd').value   : '08:00',
      frequency: freq || 'moderate'
    };
    var ok = await D.saveNotificationPrefs(uid, prefs);
    _showToast(ok ? '✓ Notification preferences saved' : 'Failed to save — try again', ok ? 'rgba(34,211,160,0.4)' : '');
  };

  // ─────────────────────────────────────────────────────────────────────────
  // 10. ADMIN — COMMUNITY MODERATION TAB
  // ─────────────────────────────────────────────────────────────────────────
  var _communityModRendered = false;
  var _retentionRendered    = false;

  function _injectAdminP7Tabs() {
    var ref = document.getElementById('p6Tab_launch');
    if (!ref || document.getElementById('p7Tab_community')) return;
    var parent = ref.parentElement;
    var ctrl   = document.getElementById('p2AdminControls');
    if (!parent || !ctrl) return;

    var TABS = [
      { id: 'community', label: '🌱 Community' },
      { id: 'retention', label: '♻ Retention' }
    ];
    TABS.forEach(function(t) {
      var btn = document.createElement('button');
      btn.id = 'p7Tab_' + t.id; btn.className = 'p2-tab'; btn.textContent = t.label;
      btn.onclick = function(){ p7SwitchAdminTab(t.id); };
      parent.appendChild(btn);
      var sec = document.createElement('div');
      sec.id = 'p7Section_' + t.id; sec.className = 'p2-section';
      sec.innerHTML = '<div style="color:var(--muted);padding:16px 0;font-size:0.82rem">Click tab to load…</div>';
      ctrl.appendChild(sec);
    });

    if (!document.getElementById('p7AdminCSS')) {
      var style = document.createElement('style');
      style.id = 'p7AdminCSS';
      style.textContent = `
        .p7-post-card{background:rgba(255,255,255,0.02);border:1px solid rgba(255,255,255,0.06);border-radius:10px;padding:14px 16px;margin-bottom:10px}
        .p7-post-actions{display:flex;gap:6px;flex-wrap:wrap;margin-top:10px}
        .p7-act-btn{padding:5px 12px;border-radius:6px;font-size:0.72rem;font-weight:700;cursor:pointer;font-family:inherit;border-width:1px;border-style:solid}
        .p7-ret-bucket{display:flex;align-items:center;gap:10px;padding:9px 0;border-bottom:1px solid rgba(255,255,255,0.04)}
      `;
      document.head.appendChild(style);
    }
  }

  global.p7SwitchAdminTab = function (tab) {
    var all = ['controls','users','reviews','logs','referrals','suspicious','ai','ri','investor','cohort','lifecycle','conversion','export','health','launch','community','retention'];
    var pfx = { controls:'p2',users:'p2',reviews:'p2',logs:'p2',referrals:'p3',suspicious:'p3',ai:'p4',ri:'p4',investor:'p5',cohort:'p5',lifecycle:'p5',conversion:'p5','export':'p5',health:'p6',launch:'p6' };
    all.forEach(function(t) {
      var p = pfx[t]||'p7';
      var b=document.getElementById(p+'Tab_'+t), s=document.getElementById(p+'Section_'+t);
      if(b)b.classList.remove('p2-tab-active'); if(s)s.classList.remove('p2-section-active');
    });
    ['community','retention'].forEach(function(t){
      var b=document.getElementById('p7Tab_'+t), s=document.getElementById('p7Section_'+t);
      if(b)b.classList.remove('p2-tab-active'); if(s)s.classList.remove('p2-section-active');
    });
    var b=document.getElementById('p7Tab_'+tab), s=document.getElementById('p7Section_'+tab);
    if(b)b.classList.add('p2-tab-active'); if(s)s.classList.add('p2-section-active');
    if(tab==='community') _renderCommunityModeration();
    if(tab==='retention')  _renderRetentionIntelligence();
  };

  async function _renderCommunityModeration() {
    var el = document.getElementById('p7Section_community');
    if (!el || _communityModRendered) return;
    el.innerHTML = _p7spinner();
    var posts = await D.adminGetAllCommunityPosts(true);

    var pending  = posts.filter(function(p){ return !p.approved && !p.hidden; });
    var approved = posts.filter(function(p){ return p.approved && !p.hidden; });
    var hidden   = posts.filter(function(p){ return p.hidden; });

    var html = '';
    html += '<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:12px;margin-bottom:20px">'
      + _p7adminStat(pending.length, 'Pending', '#f97316')
      + _p7adminStat(approved.length, 'Approved', '#22d3a0')
      + _p7adminStat(hidden.length, 'Hidden', '#888')
      + '</div>';

    if (pending.length) {
      html += _goldSection('Pending Approval (' + pending.length + ')');
      html += pending.map(function(p){ return _p7PostCard(p, 'pending'); }).join('');
    }
    if (approved.length) {
      html += _goldSection('Approved Posts');
      html += approved.slice(0,10).map(function(p){ return _p7PostCard(p, 'approved'); }).join('');
    }
    if (!posts.length) {
      html += '<div style="color:var(--muted);font-size:0.85rem;padding:20px 0">No community posts yet.</div>';
    }

    el.innerHTML = html;
    _communityModRendered = true;
  }

  function _p7PostCard(p, state) {
    var ts = new Date(p.created_at).toLocaleDateString('en-GB',{day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit'});
    var html = '<div class="p7-post-card">'
      + '<div style="display:flex;justify-content:space-between;margin-bottom:6px">'
      + '<span style="font-size:0.72rem;font-weight:700;color:#9d5cff">' + (p.post_type||'win') + '</span>'
      + '<span style="font-size:0.68rem;color:rgba(255,255,255,0.25)">' + ts + '</span></div>'
      + '<div style="font-size:0.85rem;color:var(--text,#f7f2ea);margin-bottom:6px">' + _escHtml(p.body||'').slice(0,200) + '</div>'
      + '<div style="font-size:0.72rem;color:rgba(255,255,255,0.3)">By: ' + _escHtml(p.display_name||'Anonymous') + ' · 💛 ' + (p.reactions||0) + '</div>'
      + '<div class="p7-post-actions">';

    if (state === 'pending') {
      html += _p7actBtn('Approve', '#22d3a0', 'rgba(34,211,160,0.1)', 'p7ModPost(\'' + p.id + '\',\'approve\',this)');
      html += _p7actBtn('Hide', '#f97316', 'rgba(249,115,22,0.08)', 'p7ModPost(\'' + p.id + '\',\'hide\',this)');
    }
    if (state === 'approved') {
      if (!p.featured) html += _p7actBtn('Feature', '#D4AF37', 'rgba(212,175,55,0.08)', 'p7ModPost(\'' + p.id + '\',\'feature\',this)');
      else             html += _p7actBtn('Unfeature', '#888', 'rgba(255,255,255,0.04)', 'p7ModPost(\'' + p.id + '\',\'unfeature\',this)');
      html += _p7actBtn('Hide', '#f97316', 'rgba(249,115,22,0.08)', 'p7ModPost(\'' + p.id + '\',\'hide\',this)');
    }
    html += _p7actBtn('Delete', '#ff6b6b', 'rgba(255,107,107,0.08)', 'p7ModPost(\'' + p.id + '\',\'delete\',this)');
    html += '</div></div>';
    return html;
  }

  function _p7actBtn(label, color, bg, onclick) {
    return '<button class="p7-act-btn" onclick="' + onclick + '" '
      + 'style="color:' + color + ';background:' + bg + ';border-color:' + color.replace(')', ',0.25)').replace('rgb','rgba') + '">'
      + label + '</button>';
  }

  global.p7ModPost = async function (postId, action, btn) {
    if (btn) { btn.disabled = true; btn.textContent = '…'; }
    await D.adminModerateCommunityPost(postId, action);
    var card = btn && btn.closest('.p7-post-card');
    if (card) {
      card.style.opacity = '0.3';
      setTimeout(function(){ if(card.parentNode) card.parentNode.removeChild(card); }, 400);
    }
    _showToast('Post ' + action + 'd ✓', 'rgba(34,211,160,0.4)');
    _communityModRendered = false;
  };

  // ─────────────────────────────────────────────────────────────────────────
  // 11. ADMIN — RETENTION INTELLIGENCE TAB
  // ─────────────────────────────────────────────────────────────────────────
  async function _renderRetentionIntelligence() {
    var el = document.getElementById('p7Section_retention');
    if (!el || _retentionRendered) return;
    el.innerHTML = _p7spinner();
    var data = await D.getRetentionAnalytics();
    if (!data) { el.innerHTML = '<div style="color:var(--muted);padding:16px 0;font-size:0.82rem">No retention data yet.</div>'; return; }

    var buckets = data.inactivityBuckets;
    var max = Math.max(buckets.active, buckets.inactive3, buckets.inactive7, buckets.inactive14, buckets.inactive30, 1);

    var html = '';
    html += _goldSection('User Activity Status');
    html += '<div style="background:rgba(255,255,255,0.02);border:1px solid rgba(255,255,255,0.06);border-radius:12px;padding:16px 18px;margin-bottom:16px">';
    [
      { k:'active',     label:'Active (≤3d)',    color:'#22d3a0' },
      { k:'inactive3',  label:'Cold (3–7d)',     color:'#D4AF37' },
      { k:'inactive7',  label:'Drifting (7–14d)',color:'#f97316' },
      { k:'inactive14', label:'At Risk (14–30d)',color:'#ff6b6b' },
      { k:'inactive30', label:'Churned (30d+)',  color:'#888' }
    ].forEach(function(b) {
      var cnt = buckets[b.k] || 0;
      var pct = Math.max(2, Math.round(cnt / max * 100));
      html += '<div class="p7-ret-bucket">'
        + '<div style="width:90px;font-size:0.75rem;color:var(--muted,#888)">' + b.label + '</div>'
        + '<div style="flex:1;background:rgba(255,255,255,0.04);border-radius:99px;height:6px;overflow:hidden">'
        + '<div style="width:' + pct + '%;height:100%;background:' + b.color + ';border-radius:99px;transition:width 0.6s ease"></div></div>'
        + '<div style="width:36px;text-align:right;font-size:0.78rem;font-weight:700;color:' + b.color + '">' + cnt + '</div>'
        + '</div>';
    });
    html += '</div>';

    // Streak metrics
    html += _goldSection('Streak Health');
    html += '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:12px;margin-bottom:16px">'
      + _p7adminStat(data.streakAvg + 'd', 'Avg Streak', '#D4AF37')
      + _p7adminStat(data.streakMed + 'd', 'Median Streak', '#9d5cff')
      + _p7adminStat(data.reEngaged, 'Re-Engaged', '#22d3a0')
      + '</div>';

    // Milestone velocity
    if (data.milestonesThisMonth > 0) {
      html += _goldSection('Milestone Velocity (30 days)');
      html += '<div style="background:rgba(255,255,255,0.02);border:1px solid rgba(255,255,255,0.06);border-radius:12px;padding:14px 18px;margin-bottom:16px">';
      html += '<div style="font-size:1.3rem;font-weight:800;color:#D4AF37;margin-bottom:6px">' + data.milestonesThisMonth + '</div>';
      html += '<div style="font-size:0.72rem;color:var(--muted,#888);margin-bottom:12px">milestones unlocked</div>';
      Object.keys(data.milestoneTypes).forEach(function(type) {
        var cnt = data.milestoneTypes[type];
        html += '<div style="display:flex;justify-content:space-between;font-size:0.78rem;padding:4px 0;border-bottom:1px solid rgba(255,255,255,0.03)">'
          + '<span>' + type + '</span><span style="color:#D4AF37;font-weight:700">' + cnt + '</span></div>';
      });
      html += '</div>';
    }

    // Community health
    html += _goldSection('Community Health');
    html += '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:12px;margin-bottom:0">'
      + _p7adminStat(data.communityPosts,     'Posts',        '#9d5cff')
      + _p7adminStat(data.communityReactions, 'Total Reacts', '#D4AF37')
      + _p7adminStat(data.avgReactions,       'Avg Reacts',   '#22d3a0')
      + _p7adminStat(data.goalsCompleted,     'Goals Done',   '#D4AF37')
      + _p7adminStat(data.goalsActive,        'Goals Active', '#9d5cff')
      + '</div>';

    el.innerHTML = html;
    _retentionRendered = true;
  }

  function _p7adminStat(val, label, color) {
    return '<div style="background:rgba(255,255,255,0.02);border:1px solid rgba(255,255,255,0.06);border-radius:10px;padding:14px;text-align:center">'
      + '<div style="font-size:1.3rem;font-weight:800;color:' + color + '">' + val + '</div>'
      + '<div style="font-size:0.65rem;font-weight:700;letter-spacing:1.2px;text-transform:uppercase;color:rgba(255,255,255,0.3);margin-top:5px">' + label + '</div>'
      + '</div>';
  }

  // ─────────────────────────────────────────────────────────────────────────
  // 12. AI COMPANION PROACTIVE PROMPT
  // ─────────────────────────────────────────────────────────────────────────
  var _coachPromptsInjected = false;

  async function _injectCoachProactivePrompt() {
    if (_coachPromptsInjected) return;
    var uid = _uid();
    if (!uid) return;
    var chatWindow = document.getElementById('chatWindow');
    if (!chatWindow) return;

    _coachPromptsInjected = true;

    var [stats, persona] = await Promise.all([
      D.getUserStats(uid),
      D.getPersona ? D.getPersona(uid) : Promise.resolve(null)
    ]);

    if (!stats && !persona) return;

    var streak     = (stats && stats.current_streak) || 0;
    var lastCoach  = stats && stats.last_coach_at;
    var moodTrend  = persona && persona.mood_trend;
    var name       = _uName();

    var proactiveMsg = null;

    // Choose most relevant prompt
    if (lastCoach) {
      var daysSinceCoach = Math.floor((Date.now() - new Date(lastCoach).getTime()) / 86400000);
      if (daysSinceCoach >= 3) {
        proactiveMsg = "It\'s been " + daysSinceCoach + " days. I\'ve been thinking about your recovery — how's your nervous system settling since we last spoke?";
      }
    }
    if (!proactiveMsg && streak >= 7) {
      proactiveMsg = 'A ' + streak + '-day streak — that kind of consistency rewires neural pathways. What feels different in your body this week?';
    }
    if (!proactiveMsg && moodTrend === 'improving') {
      proactiveMsg = "Your anxiety scores have been trending downward. Your nervous system is responding. What's contributing to that shift?";
    }
    if (!proactiveMsg && moodTrend === 'declining') {
      proactiveMsg = 'I\'ve noticed your anxiety scores have been higher recently. That\'s worth exploring — what\'s weighing on you right now?';
    }

    if (proactiveMsg) {
      // Find the existing greeting message and update it
      var existingGreeting = chatWindow.querySelector('.msg.ai');
      if (existingGreeting && existingGreeting.textContent.includes('How\'s your nervous system')) {
        existingGreeting.textContent = proactiveMsg;
      }
    }

    // Add quick-reply buttons for return users
    var qr = document.getElementById('quickReplies');
    if (qr && streak >= 3) {
      var extraBtn = document.createElement('button');
      extraBtn.className = 'quick-reply';
      extraBtn.textContent = 'Review my progress 📊';
      extraBtn.onclick = function () {
        var inp = document.getElementById('chatInput');
        if (inp) { inp.value = 'Can you review my recovery progress and tell me what you\'ve noticed?'; }
        if (typeof global.sendMessage === 'function') global.sendMessage();
      };
      if (!qr.querySelector('[data-p7]')) {
        extraBtn.setAttribute('data-p7', '1');
        qr.appendChild(extraBtn);
      }
    }
  }

  // ─────────────────────────────────────────────────────────────────────────
  // SHORTCUT ROUTING — handle ?screen= from PWA shortcuts
  // ─────────────────────────────────────────────────────────────────────────
  function _handlePWAShortcuts() {
    var params = new URLSearchParams(window.location.search);
    var screen = params.get('screen');
    if (screen && typeof global.showScreen === 'function') {
      setTimeout(function () { global.showScreen(screen); }, 800);
    }
  }

  // ─────────────────────────────────────────────────────────────────────────
  // PATCH showScreen — hook dashboard + coach + settings + community
  // ─────────────────────────────────────────────────────────────────────────
  function _patchShowScreen() {
    var _orig = global.showScreen;
    if (typeof _orig !== 'function') return;
  // v26: showScreen re-assignment removed — AC_ROUTER handles routing
  // Original logic converted to use screenActivated event or onEnter callback.
  }

  // ─────────────────────────────────────────────────────────────────────────
  // PATCH renderAdminDashboard
  // ─────────────────────────────────────────────────────────────────────────
  function _patchRenderAdminDashboardP7() {
    var _orig = global.renderAdminDashboard;
    if (typeof _orig !== 'function') return;
    global.renderAdminDashboard = function () {
      _orig.apply(this, arguments);
      setTimeout(function () {
        _injectAdminP7Tabs();
        _patchAllP7TabSwitchers();
      }, 900);
    };
  }

  function _patchAllP7TabSwitchers() {
    ['p2SwitchTab','p3SwitchAdminTab','p4SwitchAdminTab','p5SwitchAdminTab','p6SwitchAdminTab'].forEach(function(fn) {
      var _orig = global[fn];
      if (typeof _orig !== 'function') return;
      global[fn] = function () {
        ['community','retention'].forEach(function(t) {
          var b=document.getElementById('p7Tab_'+t), s=document.getElementById('p7Section_'+t);
          if(b)b.classList.remove('p2-tab-active'); if(s)s.classList.remove('p2-section-active');
        });
        return _orig.apply(this, arguments);
      };
    });
  }

  // ─────────────────────────────────────────────────────────────────────────
  // INJECT COMMUNITY LINK TO NAV
  // ─────────────────────────────────────────────────────────────────────────
  function _injectCommunityNavLink() {
    if (document.getElementById('p7CommunityNavLink')) return;
    var navLinks = document.querySelector('.nav-links');
    if (!navLinks) return;
    var link = document.createElement('a');
    link.id = 'p7CommunityNavLink';
    link.href = '#';
    link.textContent = '🌱 Community';
    link.onclick = function (e) { e.preventDefault(); global.showScreen('community'); };
    navLinks.appendChild(link);

    // Mobile menu
    var mobileMenu = document.getElementById('mobileMenu');
    if (mobileMenu) {
      var mLink = link.cloneNode(true);
      mLink.id = 'p7CommunityNavLinkMobile';
      mLink.onclick = function(e){ e.preventDefault(); global.showScreen('community'); if(mobileMenu) mobileMenu.style.display='none'; };
      mobileMenu.appendChild(mLink);
    }
  }

  // ─────────────────────────────────────────────────────────────────────────
  // CSS
  // ─────────────────────────────────────────────────────────────────────────
  function _injectP7CSS() {
    if (document.getElementById('p7CSS')) return;
    var style = document.createElement('style');
    style.id = 'p7CSS';
    style.textContent = `
      @keyframes p7milestoneIn {
        from { transform: scale(0.7) translateY(20px); opacity: 0; }
        to   { transform: scale(1) translateY(0);      opacity: 1; }
      }
      @keyframes p7bounce {
        0%   { transform: scale(0.5) rotate(-10deg); }
        60%  { transform: scale(1.2) rotate(5deg); }
        100% { transform: scale(1) rotate(0); }
      }
      @keyframes p7pulse {
        0%, 100% { opacity: 1; } 50% { opacity: 0.6; }
      }
      #p7MilestoneCelebration { animation: none; }
      #p7MilestoneCelebration > div { animation: p7milestoneIn 0.4s cubic-bezier(0.34,1.56,0.64,1) both; }
      .p7-quick-reply-extra { background: rgba(212,175,55,0.08); border: 1px solid rgba(212,175,55,0.2) !important; }
      /* Community screen responsive */
      @media (max-width: 480px) {
        #community { padding-top: 20px !important; }
        #community > div { padding: 20px 16px 80px !important; }
      }
      /* Streak progress bar */
      #p7StreakPanel { transition: opacity 0.3s ease; }
    `;
    document.head.appendChild(style);
  }

  // ─────────────────────────────────────────────────────────────────────────
  // UTILS
  // ─────────────────────────────────────────────────────────────────────────
  function _timeAgo(ts) {
    var d = (Date.now() - new Date(ts).getTime()) / 1000;
    if (d < 60)     return 'just now';
    if (d < 3600)   return Math.floor(d/60) + 'm ago';
    if (d < 86400)  return Math.floor(d/3600) + 'h ago';
    if (d < 604800) return Math.floor(d/86400) + 'd ago';
    return new Date(ts).toLocaleDateString('en-GB', { day:'numeric', month:'short' });
  }

  function _escHtml(s) {
    return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  }

  // ─────────────────────────────────────────────────────────────────────────
  // BOOT
  // ─────────────────────────────────────────────────────────────────────────
  function _boot() {
    _bootAttempts++;
    if (!_depsReady()) {
      if (_bootAttempts < 25) { setTimeout(_boot, 700); return; }
      console.error('[phase7.js] Deps not ready after 17.5s'); return;
    }
    D = global.AnxietyCoreData;

    _injectP7CSS();
    _installOfflineDetection();
    _registerServiceWorker();
    _installInstallPromptListener();
    _handlePWAShortcuts();

    setTimeout(function () {
      _patchShowScreen();
      _patchRenderAdminDashboardP7();
      _patchAllP7TabSwitchers();
      _injectCommunityScreen();
      _injectCommunityNavLink();

      // If admin already visible
      if (document.getElementById('p2AdminControls')) {
        setTimeout(function () { _injectAdminP7Tabs(); _patchAllP7TabSwitchers(); }, 300);
      }

      // If dashboard already active
      if (_currentScreen() === 'dashboard') {
        setTimeout(_injectP7Dashboard, 500);
      }

      console.log('[phase7.js] Phase 7 PWA + Retention Engine booted.');
    }, 200);
  }

  function _currentScreen() {
    var active = document.querySelector('.screen.active');
    return active ? active.id : null;
  }

  // ─────────────────────────────────────────────────────────────────────────
  // EXPOSE
  // ─────────────────────────────────────────────────────────────────────────
  global.AnxietyCorePhase7 = {
    runMilestoneCheck:     _runMilestoneCheck,
    injectDashboard:       _injectP7Dashboard,
    loadCommunityFeed:     _loadCommunityFeed,
    flushOfflineQueue:     _flushOfflineQueue,
    injectAdminTabs:       _injectAdminP7Tabs,
    showInstallBanner:     _showInstallBanner,
    celebrateMilestone:    _celebrateMilestone
  };

  if (document.readyState === 'complete' || document.readyState === 'interactive') {
    _boot();
  } else {
    document.addEventListener('DOMContentLoaded', _boot, { once: true });
  }

}(window));
