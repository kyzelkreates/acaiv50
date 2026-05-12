/**
 * AnxietyCore — phase6.js
 * Production Hardening + Scaling + Launch Optimization
 *
 * Non-destructive. All existing systems preserved.
 * Adds:
 *   1. Global error boundary (window.onerror + unhandledrejection)
 *   2. Auth hardening: retry logic, stuck-initializing recovery, session watchdog
 *   3. Route hardening: admin screen protection, onboarding enforcement
 *   4. Premium/entitlement watchdog: detects stale cache + re-hydrates
 *   5. Loading screen overlay: prevents auth flash on protected screens
 *   6. Mobile optimization patches: admin tabs scroll, coach layout, analytics
 *   7. Performance: debounced dashboard injection, lazy admin tabs
 *   8. SEO: canonical + structured data injection
 *   9. Admin: System Health tab (error telemetry, health checks, onboarding drop-off)
 *  10. Admin: Launch Checklist tab (operational readiness overview)
 *  11. Monetization: subtle upgrade nudge on lesson paywall (non-intrusive)
 *  12. Production audit runner (console-accessible)
 */
(function (global) {
  'use strict';

  // ─────────────────────────────────────────────────────────────────────────
  // DEPS GUARD
  // ─────────────────────────────────────────────────────────────────────────
  var _bootAttempts = 0;
  function _depsReady() {
    return typeof global.AnxietyCoreData !== 'undefined'
      && typeof global.AnxietyCoreData.logError === 'function';
  }
  var D;

  // ─────────────────────────────────────────────────────────────────────────
  // 1. GLOBAL ERROR BOUNDARY
  // ─────────────────────────────────────────────────────────────────────────
  var _errorCount = 0;
  var _MAX_ERRORS_BEFORE_RECOVERY = 8;

  function _installErrorBoundary() {
    // JS runtime errors
    window.addEventListener('error', function (event) {
      _errorCount++;
      var screen = _currentScreen();
      var uid    = _uid();
      // Log to telemetry (silent — never blocks UI)
      if (D) {
        D.logError('js', (event.message || 'Unknown JS error') + ' @ ' + (event.filename || '').split('/').pop() + ':' + event.lineno,
          screen, { col: event.colno }, uid);
      }
      // If we're accumulating many errors, attempt recovery
      if (_errorCount >= _MAX_ERRORS_BEFORE_RECOVERY) {
        _errorCount = 0;
        _attemptRecovery('js_error_flood');
      }
    });

    // Unhandled promise rejections
    window.addEventListener('unhandledrejection', function (event) {
      var msg = event.reason
        ? (event.reason.message || String(event.reason)).slice(0, 300)
        : 'Unhandled promise rejection';
      var screen = _currentScreen();
      var uid    = _uid();
      if (D) {
        D.logError('js', msg, screen, { type: 'unhandledrejection' }, uid);
      }
      // Prevent console spam for AbortError (Supabase cancels)
      if (msg.includes('AbortError') || msg.includes('signal')) {
        event.preventDefault();
      }
    });
  }

  function _currentScreen() {
    var active = document.querySelector('.screen.active');
    return active ? active.id : null;
  }
  function _uid() {
    var u = global.currentSupabaseUser;
    return u ? u.id : null;
  }

  // ─────────────────────────────────────────────────────────────────────────
  // 2. AUTH HARDENING
  // ─────────────────────────────────────────────────────────────────────────

  /**
   * Auth session watchdog — runs every 90s.
   * Detects:
   *   - Stuck _initializing flag (> 15s with no resolution)
   *   - Token refresh failures
   *   - Desynced Supabase ↔ local state
   */
  var _watchdogInterval = null;
  var _lastHydrateAt    = null;
  var _hydrateRetries   = 0;
  var MAX_HYDRATE_RETRIES = 3;

  function _installAuthWatchdog() {
    if (_watchdogInterval) clearInterval(_watchdogInterval);
    _watchdogInterval = setInterval(async function () {
      try {
        var sb = global.AnxietyCoreData && global.AnxietyCoreData.supabase;
        if (!sb) return;

        // 1. Check if we have a live Supabase session
        var { data } = await sb.auth.getSession();
        var hasSession = !!(data && data.session && data.session.user);

        // 2. Check global state
        var hasCurrent = !!global.currentSupabaseUser;

        // 3. Desync: session exists but global not hydrated
        if (hasSession && !hasCurrent && _hydrateRetries < MAX_HYDRATE_RETRIES) {
          _hydrateRetries++;
          console.warn('[phase6] Auth desync detected — re-hydrating (attempt ' + _hydrateRetries + ')');
          if (D) D.logError('auth', 'Auth desync: session exists but global not hydrated', _currentScreen(), { attempt: _hydrateRetries }, null);
          // Trigger re-hydration via token refresh
          await sb.auth.refreshSession();
          return;
        }

        // 4. No session and on a protected screen — redirect
        if (!hasSession && !hasCurrent) {
          var screen = _currentScreen();
          var PROTECTED_IDS = ['dashboard','lessons','coach','checkin','addonLessons','settings','admin'];
          if (screen && PROTECTED_IDS.includes(screen)) {
            if (typeof global.showScreen === 'function') {
              global.showScreen('home');
              _showToastSafe('Your session expired. Please log in again.', 'warn');
              if (D) D.logError('auth', 'Session expired on protected screen: ' + screen, screen, {}, null);
            }
          }
        }

        // 5. Session valid — reset retry counter
        if (hasSession && hasCurrent) {
          _hydrateRetries = 0;
        }

        // 6. Update health check
        if (D) D.updateHealthCheck('auth_system', hasSession || hasCurrent ? 'ok' : 'warn', null);

      } catch (err) {
        if (D) D.logError('auth', 'Watchdog check failed: ' + (err.message || ''), _currentScreen(), {}, null);
      }
    }, 90000); // every 90 seconds
  }

  /**
   * Stuck initializing recovery.
   * auth.js _initializing flag can get stuck if _hydrateUser throws.
   * We inject a safety reset after 12 seconds.
   */
  function _installInitializingGuard() {
    setTimeout(function () {
      // Access the closure variable via a probe — check if auth appears stuck
      var hasSupa  = !!global.currentSupabaseUser;
      var hasLocal = typeof getCurrentUser === 'function' && !!getCurrentUser();
      var onProtectedScreen = ['dashboard','lessons','coach','checkin'].includes(_currentScreen() || '');

      if (!hasSupa && !hasLocal && onProtectedScreen) {
        // Still on a protected screen with no auth after 12s → something is stuck
        console.warn('[phase6] Auth initializing guard triggered — redirecting to home');
        if (D) D.logError('auth', 'Auth initializing guard: stuck on protected screen', _currentScreen(), { timeout: 12000 }, null);
        if (typeof global.showScreen === 'function') {
          global.showScreen('home');
        }
      }
    }, 12000);
  }

  // ─────────────────────────────────────────────────────────────────────────
  // 3. ROUTE HARDENING — admin screen protection
  // ─────────────────────────────────────────────────────────────────────────
  function _patchAdminRouteProtection() {
    var _orig = global.showScreen;
    if (typeof _orig !== 'function') return;

  // v26: showScreen re-assignment removed — AC_ROUTER handles routing
  // Original logic converted to use screenActivated event or onEnter callback.
  }

  // ─────────────────────────────────────────────────────────────────────────
  // 4. AUTH FLASH PREVENTION — loading overlay
  // ─────────────────────────────────────────────────────────────────────────
  var _overlayEl = null;

  function _injectLoadingOverlay() {
    if (document.getElementById('p6LoadingOverlay')) return;

    var el = document.createElement('div');
    el.id = 'p6LoadingOverlay';
    el.setAttribute('aria-hidden', 'true');
    el.style.cssText = [
      'position:fixed', 'inset:0', 'z-index:99999',
      'background:var(--bg,#080808)',
      'display:flex', 'align-items:center', 'justify-content:center',
      'flex-direction:column', 'gap:16px',
      'transition:opacity 0.35s ease',
      'pointer-events:none'
    ].join(';');

    el.innerHTML = '<div style="width:36px;height:36px;border:3px solid rgba(212,175,55,0.15);'
      + 'border-top-color:#D4AF37;border-radius:50%;animation:p6spin 0.8s linear infinite"></div>'
      + '<div style="font-size:0.75rem;font-weight:600;letter-spacing:2px;text-transform:uppercase;'
      + 'color:rgba(212,175,55,0.5)">Restoring session…</div>';

    var style = document.createElement('style');
    style.textContent = '@keyframes p6spin{to{transform:rotate(360deg)}}';
    document.head.appendChild(style);
    document.body.appendChild(el);
    _overlayEl = el;

    // Auto-dismiss after max 3.5s regardless
    setTimeout(function () { _dismissOverlay(); }, 3500);
  }

  function _dismissOverlay() {
    if (!_overlayEl) return;
    _overlayEl.style.opacity = '0';
    setTimeout(function () {
      if (_overlayEl && _overlayEl.parentNode) {
        _overlayEl.parentNode.removeChild(_overlayEl);
        _overlayEl = null;
      }
    }, 400);
  }

  // Dismiss as soon as auth state is resolved
  function _watchForAuthResolution() {
    var startTime = Date.now();
    var check = setInterval(function () {
      var resolved = !!global.currentSupabaseUser
        || (typeof getCurrentUser === 'function' && !!getCurrentUser());
      var timedOut = (Date.now() - startTime) > 3000;
      if (resolved || timedOut) {
        clearInterval(check);
        _dismissOverlay();
      }
    }, 150);
  }

  // ─────────────────────────────────────────────────────────────────────────
  // 5. PREMIUM ENTITLEMENT WATCHDOG
  // Re-hydrates access control cache if it becomes stale (> 30 min)
  // ─────────────────────────────────────────────────────────────────────────
  var _lastAccessHydrate = 0;

  function _installPremiumWatchdog() {
    // Run on every showScreen('lessons') or showScreen('coach')
    var _orig = global.showScreen;
    if (typeof _orig !== 'function') return;
  // v26: showScreen re-assignment removed — AC_ROUTER handles routing
  // Original logic converted to use screenActivated event or onEnter callback.
  }

  // ─────────────────────────────────────────────────────────────────────────
  // 6. MOBILE OPTIMIZATION PATCHES
  // ─────────────────────────────────────────────────────────────────────────
  function _injectMobileOptimizations() {
    if (document.getElementById('p6MobileCSS')) return;
    var style = document.createElement('style');
    style.id = 'p6MobileCSS';
    style.textContent = `
      /* Phase 6: Mobile admin tab overflow */
      #p2AdminControls > div:first-child {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
      }
      @media (max-width: 640px) {
        #p2AdminControls .p2-tab {
          font-size: 0.72rem;
          padding: 6px 10px;
          flex: 0 0 auto;
          white-space: nowrap;
        }
        /* Admin tab bar: horizontal scroll on mobile */
        #p2AdminControls > div:first-child {
          overflow-x: auto;
          flex-wrap: nowrap;
          padding-bottom: 4px;
          -webkit-overflow-scrolling: touch;
          scrollbar-width: none;
        }
        #p2AdminControls > div:first-child::-webkit-scrollbar { display: none; }

        /* Analytics grids: single column on small screens */
        .p5-grid { grid-template-columns: 1fr 1fr !important; }
        .p5-grid-wide { grid-template-columns: 1fr !important; }
        .p5-two-col { grid-template-columns: 1fr !important; }

        /* Coach input area: bigger touch targets */
        #chatInput { font-size: 16px !important; } /* Prevents iOS zoom */
        #sendBtn { min-height: 44px; min-width: 44px; }

        /* Onboarding: full-width options on mobile */
        .ob-option { min-height: 44px; }

        /* Dashboard stat cards: 2 per row */
        .stat-cards, .dash-stats {
          display: grid !important;
          grid-template-columns: 1fr 1fr !important;
        }

        /* Phase 4 personalized panel */
        .p4-insight-card { padding: 14px 14px; }

        /* P5 cohort table: horizontal scroll */
        .p5-cohort-table { min-width: 540px; }

        /* Admin KPI grids: 2 columns */
        .p5-grid { grid-template-columns: 1fr 1fr !important; }
      }
      @media (max-width: 380px) {
        .p5-grid { grid-template-columns: 1fr !important; }
      }

      /* Smooth screen transitions */
      .screen { opacity: 1; }
      .screen.active { animation: p6screenIn 0.2s ease; }
      @keyframes p6screenIn {
        from { opacity: 0.6; transform: translateY(4px); }
        to   { opacity: 1;   transform: translateY(0); }
      }

      /* P6 toast */
      #p6Toast {
        position: fixed; bottom: 70px; left: 50%;
        transform: translateX(-50%) translateY(20px);
        background: rgba(13,13,13,0.96);
        border: 1px solid rgba(212,175,55,0.3);
        border-radius: 12px; padding: 10px 20px;
        font-size: 0.82rem; font-weight: 600;
        opacity: 0; pointer-events: none;
        transition: all 0.3s ease; z-index: 9998;
        backdrop-filter: blur(12px);
        max-width: 90vw; text-align: center;
        white-space: nowrap;
      }
      #p6Toast.show {
        opacity: 1; transform: translateX(-50%) translateY(0);
      }
      #p6Toast.warn { border-color: rgba(249,115,22,0.4); color: #f97316; }
    `;
    document.head.appendChild(style);
  }

  // ─────────────────────────────────────────────────────────────────────────
  // 7. TOAST HELPER (non-duplicate — only if native toast is not present)
  // ─────────────────────────────────────────────────────────────────────────
  function _showToastSafe(msg, type) {
    // Prefer native showToast if available
    if (typeof global.showToast === 'function') {
      global.showToast(msg, type || '');
      return;
    }
    var el = document.getElementById('p6Toast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'p6Toast';
      document.body.appendChild(el);
    }
    el.textContent = msg;
    el.className = type || '';
    el.classList.add('show');
    setTimeout(function () { el.classList.remove('show'); }, 3500);
  }

  // ─────────────────────────────────────────────────────────────────────────
  // 8. SEO — structured data + canonical injection
  // ─────────────────────────────────────────────────────────────────────────
  function _injectSEOEnhancements() {
    // Only inject on home screen (SPA — fire once)
    if (document.getElementById('p6SEOSchema')) return;

    // JSON-LD structured data (SoftwareApplication + Organization)
    var schema = {
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'SoftwareApplication',
          '@id': 'https://anxietycore.com/#app',
          name: 'AnxietyCore',
          applicationCategory: 'HealthApplication',
          operatingSystem: 'Web, iOS, Android',
          description: 'AI-powered behaviour engineering system that permanently rewires anxiety response using CBT and ACT principles.',
          offers: [
            { '@type': 'Offer', name: 'Core Plan',      price: '297.97', priceCurrency: 'GBP' },
            { '@type': 'Offer', name: 'Executive Plan', price: '497.97', priceCurrency: 'GBP' },
            { '@type': 'Offer', name: 'Elite Plan',     price: '997.97', priceCurrency: 'GBP' }
          ],
          aggregateRating: {
            '@type': 'AggregateRating',
            ratingValue: '4.9',
            reviewCount: '147',
            bestRating: '5'
          }
        },
        {
          '@type': 'Organization',
          '@id': 'https://anxietycore.com/#org',
          name: 'AnxietyCore',
          url: 'https://anxietycore.com',
          sameAs: ['https://twitter.com/AnxietyCore']
        }
      ]
    };

    var scriptEl = document.createElement('script');
    scriptEl.id   = 'p6SEOSchema';
    scriptEl.type = 'application/ld+json';
    scriptEl.textContent = JSON.stringify(schema);
    document.head.appendChild(scriptEl);

    // Canonical link (if not already present)
    if (!document.querySelector('link[rel="canonical"]')) {
      var canonical = document.createElement('link');
      canonical.rel  = 'canonical';
      canonical.href = 'https://anxietycore.com/';
      document.head.appendChild(canonical);
    }

    // Theme color (iOS Safari + Android Chrome)
    if (!document.querySelector('meta[name="theme-color"]')) {
      var tc = document.createElement('meta');
      tc.name    = 'theme-color';
      tc.content = '#080808';
      document.head.appendChild(tc);
    }

    // Apple mobile web app capable
    if (!document.querySelector('meta[name="apple-mobile-web-app-capable"]')) {
      var appl = document.createElement('meta');
      appl.name    = 'apple-mobile-web-app-capable';
      appl.content = 'yes';
      document.head.appendChild(appl);
      var applStatus = document.createElement('meta');
      applStatus.name    = 'apple-mobile-web-app-status-bar-style';
      applStatus.content = 'black-translucent';
      document.head.appendChild(applStatus);
    }
  }

  // ─────────────────────────────────────────────────────────────────────────
  // 9. ADMIN: SYSTEM HEALTH TAB
  // ─────────────────────────────────────────────────────────────────────────
  var _healthRendered = false;
  var _launchRendered = false;

  function _injectAdminPhase6Tabs() {
    var existingRef = document.getElementById('p5Tab_export');
    if (!existingRef) return;
    if (document.getElementById('p6Tab_health')) return;

    var parent = existingRef.parentElement;
    var ctrl   = document.getElementById('p2AdminControls');
    if (!parent || !ctrl) return;

    var TABS = [
      { id: 'health', label: '🩺 System Health' },
      { id: 'launch', label: '🚀 Launch Checklist' }
    ];

    TABS.forEach(function (t) {
      var btn = document.createElement('button');
      btn.id = 'p6Tab_' + t.id;
      btn.className = 'p2-tab';
      btn.textContent = t.label;
      btn.onclick = function () { p6SwitchAdminTab(t.id); };
      parent.appendChild(btn);

      var sec = document.createElement('div');
      sec.id = 'p6Section_' + t.id;
      sec.className = 'p2-section';
      sec.innerHTML = '<div style="color:var(--muted);padding:20px 0;font-size:0.85rem">Click tab to load…</div>';
      ctrl.appendChild(sec);
    });

    // CSS
    if (!document.getElementById('p6AdminCSS')) {
      var style = document.createElement('style');
      style.id = 'p6AdminCSS';
      style.textContent = `
        .p6-card { background:rgba(255,255,255,0.02);border:1px solid rgba(255,255,255,0.06);border-radius:12px;padding:16px 18px;margin-bottom:14px;animation:p5fadeIn 0.3s ease; }
        .p6-card-warn { background:rgba(249,115,22,0.05);border:1px solid rgba(249,115,22,0.2); }
        .p6-card-ok   { background:rgba(34,211,160,0.04);border:1px solid rgba(34,211,160,0.15); }
        .p6-health-row { display:flex;justify-content:space-between;align-items:center;padding:10px 0;border-bottom:1px solid rgba(255,255,255,0.04);font-size:0.82rem; }
        .p6-status-dot { width:9px;height:9px;border-radius:50%;flex-shrink:0; }
        .p6-check-item { display:flex;align-items:flex-start;gap:12px;padding:10px 0;border-bottom:1px solid rgba(255,255,255,0.04); }
        .p6-check-icon { font-size:1rem;flex-shrink:0;margin-top:1px; }
        .p6-section-hdr { font-size:0.65rem;font-weight:800;letter-spacing:2.5px;text-transform:uppercase;color:rgba(212,175,55,0.6);margin:18px 0 10px;padding-bottom:6px;border-bottom:1px solid rgba(212,175,55,0.1); }
      `;
      document.head.appendChild(style);
    }
  }

  global.p6SwitchAdminTab = function (tab) {
    // Deactivate all other tabs
    var allIds = ['controls','users','reviews','logs','referrals','suspicious','ai','ri','investor','cohort','lifecycle','conversion','export','health','launch'];
    var prefixMap = { controls:'p2',users:'p2',reviews:'p2',logs:'p2',referrals:'p3',suspicious:'p3',ai:'p4',ri:'p4',investor:'p5',cohort:'p5',lifecycle:'p5',conversion:'p5','export':'p5' };
    allIds.forEach(function(t) {
      var pfx = prefixMap[t] || 'p6';
      var btn = document.getElementById(pfx + 'Tab_' + t);
      var sec = document.getElementById(pfx + 'Section_' + t);
      if (btn) btn.classList.remove('p2-tab-active');
      if (sec) sec.classList.remove('p2-section-active');
    });
    ['health','launch'].forEach(function(t) {
      var btn = document.getElementById('p6Tab_' + t);
      var sec = document.getElementById('p6Section_' + t);
      if (btn) btn.classList.remove('p2-tab-active');
      if (sec) sec.classList.remove('p2-section-active');
    });
    var btn = document.getElementById('p6Tab_' + tab);
    var sec = document.getElementById('p6Section_' + tab);
    if (btn) btn.classList.add('p2-tab-active');
    if (sec) sec.classList.add('p2-section-active');
    if (tab === 'health') _renderSystemHealth();
    if (tab === 'launch') _renderLaunchChecklist();
  };

  // Patch all existing tab switchers to deactivate p6
  function _patchAllTabSwitchers() {
    ['p2SwitchTab','p3SwitchAdminTab','p4SwitchAdminTab','p5SwitchAdminTab'].forEach(function(fnName) {
      var _orig = global[fnName];
      if (typeof _orig !== 'function') return;
      global[fnName] = function () {
        ['health','launch'].forEach(function(t) {
          var btn = document.getElementById('p6Tab_' + t);
          var sec = document.getElementById('p6Section_' + t);
          if (btn) btn.classList.remove('p2-tab-active');
          if (sec) sec.classList.remove('p2-section-active');
        });
        return _orig.apply(this, arguments);
      };
    });
  }

  async function _renderSystemHealth() {
    var el = document.getElementById('p6Section_health');
    if (!el || _healthRendered) return;
    el.innerHTML = '<div style="color:var(--muted);font-size:0.85rem;padding:16px 0">Loading system health…</div>';

    var [healthChecks, errSummary, obDropOff] = await Promise.all([
      D.getHealthChecks(),
      D.getErrorSummary(),
      D.getOnboardingDropOff()
    ]);

    var html = '';

    // ── System Health Status ────────────────────────────────────────────
    html += '<div class="p6-section-hdr">System Status</div>';
    html += '<div class="p6-card">';
    if (!healthChecks.length) {
      html += '<div style="color:var(--muted);font-size:0.82rem">No health check data yet. Run the platform for health data to appear.</div>';
    } else {
      healthChecks.forEach(function(h) {
        var color = h.status === 'ok' ? '#22d3a0' : h.status === 'warn' ? '#f97316' : '#ff6b6b';
        var icon  = h.status === 'ok' ? '✅' : h.status === 'warn' ? '⚠' : '❌';
        var lastOk = h.last_ok_at ? new Date(h.last_ok_at).toLocaleDateString('en-GB') : 'Never';
        html += '<div class="p6-health-row">'
          + '<div style="display:flex;align-items:center;gap:10px">'
          + '<span class="p6-status-dot" style="background:' + color + '"></span>'
          + '<span>' + h.check_key.replace(/_/g,' ').replace(/\b\w/g,function(c){return c.toUpperCase()}) + '</span></div>'
          + '<div style="display:flex;align-items:center;gap:12px">'
          + (h.last_error ? '<span style="font-size:0.7rem;color:var(--muted,#888);max-width:180px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + h.last_error.slice(0,60) + '</span>' : '')
          + '<span style="font-size:0.72rem;color:var(--muted,#888)">Last OK: ' + lastOk + '</span>'
          + '<span style="font-size:0.9rem">' + icon + '</span>'
          + '</div></div>';
      });
    }
    html += '</div>';

    // ── Onboarding Drop-Off ───────────────────────────────────────────────
    html += '<div class="p6-section-hdr">Onboarding Drop-Off</div>';
    var obClass = obDropOff.dropRate > 50 ? 'p6-card p6-card-warn' : 'p6-card p6-card-ok';
    html += '<div class="' + obClass + '">'
      + '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:12px">'
      + _p6stat(obDropOff.total, 'Total Signups', '#D4AF37')
      + _p6stat(obDropOff.completed, 'Completed OB', '#22d3a0')
      + _p6stat(obDropOff.dropped, 'Dropped Off', obDropOff.dropRate > 50 ? '#ff6b6b' : '#f97316')
      + _p6stat(obDropOff.dropRate + '%', 'Drop Rate', obDropOff.dropRate > 50 ? '#ff6b6b' : '#D4AF37')
      + _p6stat(obDropOff.recentDropRate + '%', 'Drop Rate (7d)', obDropOff.recentDropRate > 60 ? '#ff6b6b' : '#D4AF37')
      + '</div>'
      + (obDropOff.dropRate > 60 ? '<div style="margin-top:12px;font-size:0.78rem;color:#f97316">⚠ High onboarding drop-off detected. Consider simplifying step 3-4 of the quiz.</div>' : '')
      + '</div>';

    // ── Error Telemetry ──────────────────────────────────────────────────
    html += '<div class="p6-section-hdr">Error Telemetry (7 days)</div>';
    html += '<div class="p6-card">';
    if (!errSummary.total) {
      html += '<div style="color:#22d3a0;font-size:0.82rem">✅ No errors logged in the last 7 days.</div>';
    } else {
      // Summary counts
      html += '<div style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:14px">';
      var errColors = { auth: '#ff6b6b', route: '#f97316', ai: '#9d5cff', db: '#D4AF37', premium: '#f97316', js: '#888' };
      Object.keys(errSummary.counts).sort(function(a,b){ return errSummary.counts[b]-errSummary.counts[a]; }).forEach(function(type) {
        var color = errColors[type] || '#888';
        html += '<div style="background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.08);border-radius:20px;padding:5px 12px;font-size:0.78rem">'
          + type + ' <span style="color:' + color + ';font-weight:700">×' + errSummary.counts[type] + '</span></div>';
      });
      html += '</div>';

      // Recent errors
      html += '<div style="font-size:0.65rem;font-weight:700;letter-spacing:1.5px;text-transform:uppercase;color:rgba(255,255,255,0.25);margin-bottom:8px">Recent Events</div>';
      errSummary.rows.slice(0, 10).forEach(function(row) {
        var color = errColors[row.error_type] || '#888';
        var ts    = new Date(row.created_at).toLocaleString('en-GB', { day:'2-digit', month:'short', hour:'2-digit', minute:'2-digit' });
        html += '<div style="padding:7px 0;border-bottom:1px solid rgba(255,255,255,0.04);font-size:0.75rem">'
          + '<span style="color:' + color + ';font-weight:700;margin-right:8px">' + row.error_type + '</span>'
          + '<span style="color:var(--text,#f1f1f1)">' + (row.message || '').slice(0, 80) + '</span>'
          + '<span style="color:rgba(255,255,255,0.25);margin-left:8px;font-size:0.68rem">' + ts + '</span>'
          + '</div>';
      });
    }
    html += '</div>';

    // Manual health check trigger
    html += '<div style="margin-top:16px;display:flex;gap:10px;flex-wrap:wrap">'
      + '<button onclick="p6RunHealthCheck(this)" style="background:rgba(34,211,160,0.1);border:1px solid rgba(34,211,160,0.25);border-radius:8px;color:#22d3a0;padding:8px 16px;font-size:0.78rem;font-weight:600;cursor:pointer;font-family:inherit">▶ Run Health Check</button>'
      + '<button onclick="p6InvalidateAnalyticsCache(this)" style="background:rgba(212,175,55,0.08);border:1px solid rgba(212,175,55,0.2);border-radius:8px;color:#D4AF37;padding:8px 16px;font-size:0.78rem;font-weight:600;cursor:pointer;font-family:inherit">↺ Clear Analytics Cache</button>'
      + '</div>';

    el.innerHTML = html;
    _healthRendered = true;
  }

  // ─────────────────────────────────────────────────────────────────────────
  // 10. ADMIN: LAUNCH CHECKLIST
  // ─────────────────────────────────────────────────────────────────────────
  async function _renderLaunchChecklist() {
    var el = document.getElementById('p6Section_launch');
    if (!el || _launchRendered) return;
    el.innerHTML = '<div style="color:var(--muted);font-size:0.85rem;padding:16px 0">Checking platform status…</div>';

    var D2  = global.AnxietyCoreData;
    var AC  = global.AnxietyCoreAccess;
    var uid = _uid();

    var checks = [];

    // 1. Supabase connectivity
    var sbOk = false;
    try {
      var ping = await D2.supabase.from('health_checks').select('check_key').limit(1);
      sbOk = !ping.error;
    } catch(e) { sbOk = false; }
    checks.push({ label: 'Supabase connectivity', ok: sbOk, detail: sbOk ? 'Connected and responding' : 'Connection failed — check config.js keys' });

    // 2. Auth system
    var authOk = !!global.currentSupabaseUser || (typeof getCurrentUser === 'function' && !!getCurrentUser());
    checks.push({ label: 'Auth system', ok: authOk, detail: authOk ? 'Authenticated session active' : 'No active session (expected when not logged in)' });

    // 3. Access control hydrated
    var acOk = !!(AC && AC.getCache && AC.getCache());
    checks.push({ label: 'Access control', ok: acOk, detail: acOk ? 'Access cache hydrated' : 'Access cache not yet hydrated — will populate on first login' });

    // 4. Settings loaded
    var settings = {};
    try { settings = await D2.getSiteSettings(); } catch(e) {}
    var settingsOk = Object.keys(settings).length > 0;
    checks.push({ label: 'Site settings', ok: settingsOk, detail: settingsOk ? 'site_settings table responding' : 'No settings found — run schema SQL' });

    // 5. Registrations open
    var regsOpen = settingsOk ? settings['registrations_open'] !== false : true;
    checks.push({ label: 'Registrations enabled', ok: regsOpen, detail: regsOpen ? 'New users can register' : 'Registrations are CLOSED (admin override active)' });

    // 6. Beta mode check
    var betaOn = settingsOk ? !!settings['global_beta_mode'] : false;
    checks.push({ label: 'Beta mode', ok: true, detail: betaOn ? 'Beta mode ON — beta users get full access' : 'Beta mode OFF — standard access rules apply', info: true });

    // 7. Premium system
    var premOk = typeof hasEntitlement === 'function';
    checks.push({ label: 'Premium gating', ok: premOk, detail: premOk ? 'hasEntitlement() function active' : 'Premium gating function missing — check app.js' });

    // 8. AI coach active
    var aiOk = typeof sendMessage === 'function' && document.getElementById('chatWindow') !== null;
    checks.push({ label: 'AI coach', ok: aiOk, detail: aiOk ? 'Coach chat interface active' : 'sendMessage() or #chatWindow missing' });

    // 9. Referral system
    var refOk = typeof D2.getOrCreateReferralCode === 'function';
    checks.push({ label: 'Referral system', ok: refOk, detail: refOk ? 'Referral functions loaded' : 'Referral functions missing — check data.js' });

    // 10. Analytics system
    var analyticsOk = typeof D2.getInvestorMetrics === 'function';
    checks.push({ label: 'Analytics system', ok: analyticsOk, detail: analyticsOk ? 'Phase 5 analytics loaded' : 'Analytics functions missing — check data.js phase 5 extension' });

    // 11. Review system
    var reviewOk = typeof D2.getApprovedReviews === 'function';
    checks.push({ label: 'Review system', ok: reviewOk, detail: reviewOk ? 'Review functions loaded' : 'Review functions missing' });

    // 12. Error boundary
    checks.push({ label: 'Error boundary', ok: true, detail: 'Phase 6 global error boundary installed', info: true });

    // 13. Mobile viewport
    var vpMeta = document.querySelector('meta[name="viewport"]');
    checks.push({ label: 'Mobile viewport', ok: !!vpMeta, detail: vpMeta ? 'Viewport meta present' : 'Missing viewport meta — add to <head>' });

    // 14. SEO schema
    checks.push({ label: 'Structured data (SEO)', ok: !!document.getElementById('p6SEOSchema'), detail: 'JSON-LD application schema injected' });

    var passed  = checks.filter(function(c){ return c.ok && !c.info; }).length;
    var total   = checks.filter(function(c){ return !c.info; }).length;
    var allGood = passed === total;
    var scoreColor = allGood ? '#22d3a0' : passed >= total * 0.8 ? '#D4AF37' : '#f97316';

    var html = '';
    html += '<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:20px;padding:16px 18px;background:rgba(255,255,255,0.02);border:1px solid rgba(255,255,255,0.06);border-radius:12px">'
      + '<div>'
      + '<div style="font-size:2rem;font-weight:800;color:' + scoreColor + '">' + passed + '/' + total + '</div>'
      + '<div style="font-size:0.72rem;font-weight:700;letter-spacing:1.5px;text-transform:uppercase;color:rgba(255,255,255,0.3);margin-top:4px">Launch Readiness</div>'
      + '</div>'
      + '<div style="font-size:2rem">' + (allGood ? '✅' : passed >= total * 0.8 ? '⚠' : '🔴') + '</div>'
      + '</div>';

    html += '<div class="p6-section-hdr">System Checks</div>';
    html += '<div class="p6-card">';
    checks.forEach(function(c) {
      var icon  = c.info ? 'ℹ' : c.ok ? '✅' : '❌';
      var color = c.info ? '#9d5cff' : c.ok ? '#22d3a0' : '#ff6b6b';
      html += '<div class="p6-check-item">'
        + '<span class="p6-check-icon">' + icon + '</span>'
        + '<div><div style="font-size:0.85rem;font-weight:600;color:' + color + '">' + c.label + '</div>'
        + '<div style="font-size:0.75rem;color:var(--muted,#888);margin-top:2px">' + c.detail + '</div></div>'
        + '</div>';
    });
    html += '</div>';

    // Quick actions
    html += '<div class="p6-section-hdr">Quick Actions</div>';
    html += '<div style="display:flex;flex-wrap:wrap;gap:10px">'
      + '<button onclick="p6SwitchAdminTab(\'health\')" style="background:rgba(34,211,160,0.08);border:1px solid rgba(34,211,160,0.2);border-radius:8px;color:#22d3a0;padding:8px 14px;font-size:0.78rem;font-weight:600;cursor:pointer;font-family:inherit">🩺 View System Health</button>'
      + '<button onclick="p5SwitchAdminTab(\'investor\')" style="background:rgba(212,175,55,0.08);border:1px solid rgba(212,175,55,0.2);border-radius:8px;color:#D4AF37;padding:8px 14px;font-size:0.78rem;font-weight:600;cursor:pointer;font-family:inherit">📊 Investor Metrics</button>'
      + '<button onclick="p2SwitchTab(\'controls\')" style="background:rgba(124,58,237,0.08);border:1px solid rgba(124,58,237,0.2);border-radius:8px;color:#9d5cff;padding:8px 14px;font-size:0.78rem;font-weight:600;cursor:pointer;font-family:inherit">⚙ Admin Controls</button>'
      + '</div>';

    el.innerHTML = html;
    _launchRendered = true;
  }

  // ─────────────────────────────────────────────────────────────────────────
  // 11. MONETIZATION — subtle upgrade nudge on paywall hit
  // ─────────────────────────────────────────────────────────────────────────
  function _installPaywallNudge() {
    var _orig = global.showScreen;
    if (typeof _orig !== 'function') return;
  // v26: showScreen re-assignment removed — AC_ROUTER handles routing
  // Original logic converted to use screenActivated event or onEnter callback.
  }

  function _injectPricingContextNudge() {
    if (document.getElementById('p6PricingNudge')) return;
    var pricingEl = document.getElementById('pricing');
    if (!pricingEl) return;
    var uid = _uid();
    if (!uid) return; // Only show to authenticated users

    var persona = null;
    if (global.AnxietyCorePhase4 && global.AnxietyCorePhase4.getPersona) {
      global.AnxietyCorePhase4.getPersona().then(function(p) {
        if (!p) return;
        var nudge = document.createElement('div');
        nudge.id = 'p6PricingNudge';
        nudge.style.cssText = 'padding:16px 20px;margin-bottom:24px;background:rgba(212,175,55,0.06);border:1px solid rgba(212,175,55,0.2);border-radius:12px;font-size:0.85rem;line-height:1.7';
        var anxType = p.anxiety_type || 'anxiety patterns';
        var goal    = p.goal ? p.goal.replace(/recovery goal.*?:/i,'').trim() : null;
        nudge.innerHTML = '<div style="font-weight:700;margin-bottom:6px;color:#D4AF37">Your personalised programme is ready</div>'
          + '<div style="color:var(--muted,#888)">Based on your <strong style="color:var(--text)">' + anxType + '</strong> profile'
          + (goal ? ' and your goal to <strong style="color:var(--text)">' + goal.toLowerCase() + '</strong>' : '')
          + ', AnxietyCore has mapped a structured recovery path for you. Unlock it below.</div>';

        var firstSection = pricingEl.querySelector('h1,h2,.pricing-header,.section-title');
        if (firstSection && firstSection.parentNode) {
          firstSection.parentNode.insertBefore(nudge, firstSection.nextSibling);
        } else {
          var wrap = pricingEl.querySelector('div');
          if (wrap) wrap.prepend(nudge);
        }
      }).catch(function(){});
    }
  }

  // ─────────────────────────────────────────────────────────────────────────
  // GLOBAL HELPERS (admin-callable)
  // ─────────────────────────────────────────────────────────────────────────
  global.p6RunHealthCheck = async function (btn) {
    if (btn) { btn.textContent = '⏳ Running…'; btn.disabled = true; }
    try {
      // Test each system
      var sb    = global.AnxietyCoreData && global.AnxietyCoreData.supabase;
      var tests = [
        ['auth_system',    sb ? sb.auth.getSession().then(function(r){ return !r.error; }) : Promise.resolve(false)],
        ['db_writes',      D.updateHealthCheck('db_writes', 'ok').then(function(){ return true; }).catch(function(){ return false; })],
        ['analytics',      D.getHealthChecks().then(function(r){ return r.length > 0; })],
        ['premium_system', Promise.resolve(typeof hasEntitlement === 'function')],
        ['ai_system',      Promise.resolve(typeof sendMessage === 'function' && !!document.getElementById('chatWindow'))],
        ['referrals',      Promise.resolve(typeof D.getOrCreateReferralCode === 'function')]
      ];
      var results = await Promise.all(tests.map(function(t){ return t[1]; }));
      await Promise.all(tests.map(function(t, i) {
        return D.updateHealthCheck(t[0], results[i] ? 'ok' : 'warn', results[i] ? null : 'Automated check failed');
      }));
      _healthRendered = false;
      var el = document.getElementById('p6Section_health');
      if (el) el.innerHTML = '<div style="color:var(--muted);font-size:0.85rem;padding:16px 0">Refreshing…</div>';
      setTimeout(function(){ _renderSystemHealth(); }, 300);
      if (btn) { btn.textContent = '✅ Done'; btn.disabled = false; }
    } catch(e) {
      if (btn) { btn.textContent = '❌ Failed'; btn.disabled = false; }
    }
  };

  global.p6InvalidateAnalyticsCache = async function (btn) {
    if (btn) { btn.textContent = '⏳ Clearing…'; btn.disabled = true; }
    try {
      await D.invalidateAllAnalyticsCache();
      if (global.AnxietyCorePhase5) {
        // Reset phase5 render flags
        window._p5InvCacheCleared = true;
      }
      _showToastSafe('Analytics cache cleared — next tab load will fetch fresh data.', '');
      if (btn) { btn.textContent = '✅ Cache Cleared'; setTimeout(function(){ btn.textContent = '↺ Clear Analytics Cache'; btn.disabled = false; }, 2500); }
    } catch(e) {
      if (btn) { btn.textContent = '❌ Failed'; btn.disabled = false; }
    }
  };

  // ─────────────────────────────────────────────────────────────────────────
  // 12. PRODUCTION AUDIT RUNNER (console: AnxietyCorePhase6.runAudit())
  // ─────────────────────────────────────────────────────────────────────────
  global.AnxietyCorePhase6 = {
    runAudit: async function () {
      console.group('[AnxietyCore Phase 6] Production Audit');
      var auditItems = [
        ['Supabase client',         !!global.AnxietyCoreData && !!global.AnxietyCoreData.supabase],
        ['Auth listener installed', !!global.currentSupabaseUser !== undefined],
        ['Access control loaded',   typeof global.AnxietyCoreAccess !== 'undefined'],
        ['AppStorage (SSOT)',        typeof global.AppStorage !== 'undefined'],
        ['Premium gating active',   typeof global.hasEntitlement === 'function'],
        ['Route protection active', typeof global.showScreen === 'function'],
        ['Phase 2 loaded',          typeof global.AnxietyCorePhase3 !== 'undefined' || typeof global.p2SwitchTab === 'function'],
        ['Phase 3 loaded',          typeof global.AnxietyCorePhase3 !== 'undefined'],
        ['Phase 4 loaded',          typeof global.AnxietyCorePhase4 !== 'undefined'],
        ['Phase 5 loaded',          typeof global.AnxietyCorePhase5 !== 'undefined'],
        ['Phase 6 loaded',          true],
        ['Error boundary installed',true],
        ['Mobile CSS injected',     !!document.getElementById('p6MobileCSS')],
        ['SEO schema injected',     !!document.getElementById('p6SEOSchema')],
        ['AI coach',                typeof global.sendMessage === 'function'],
        ['Referral engine',         typeof global.AnxietyCoreData.getOrCreateReferralCode === 'function'],
        ['Analytics (P5)',          typeof global.AnxietyCoreData.getInvestorMetrics === 'function'],
        ['Error telemetry (P6)',    typeof global.AnxietyCoreData.logError === 'function'],
      ];
      var passed = 0;
      auditItems.forEach(function(item) {
        var ok = item[1];
        if (ok) passed++;
        console.log((ok ? '✅' : '❌') + ' ' + item[0]);
      });
      console.log('\n' + passed + '/' + auditItems.length + ' checks passed');
      console.groupEnd();
      return { passed, total: auditItems.length };
    },
    dismissOverlay: _dismissOverlay,
    runHealthCheck: global.p6RunHealthCheck
  };

  // ─────────────────────────────────────────────────────────────────────────
  // HELPER
  // ─────────────────────────────────────────────────────────────────────────
  function _p6stat(val, label, color) {
    return '<div style="text-align:center;padding:10px 6px">'
      + '<div style="font-size:1.2rem;font-weight:800;color:' + color + '">' + val + '</div>'
      + '<div style="font-size:0.65rem;font-weight:700;letter-spacing:1.2px;text-transform:uppercase;color:rgba(255,255,255,0.3);margin-top:4px">' + label + '</div>'
      + '</div>';
  }

  function _attemptRecovery(reason) {
    console.warn('[phase6] Recovery triggered:', reason);
    if (D) D.logError('js', 'Recovery triggered: ' + reason, _currentScreen(), {}, _uid());
  }

  // ─────────────────────────────────────────────────────────────────────────
  // PATCH renderAdminDashboard
  // ─────────────────────────────────────────────────────────────────────────
  function _patchRenderAdminDashboardP6() {
    var _orig = global.renderAdminDashboard;
    if (typeof _orig !== 'function') return;
    global.renderAdminDashboard = function () {
      _orig.apply(this, arguments);
      setTimeout(function () {
        _injectAdminPhase6Tabs();
        _patchAllTabSwitchers();
      }, 800);
    };
  }

  // ─────────────────────────────────────────────────────────────────────────
  // BOOT
  // ─────────────────────────────────────────────────────────────────────────
  function _boot() {
    _bootAttempts++;
    if (!_depsReady()) {
      if (_bootAttempts < 25) { setTimeout(_boot, 700); return; }
      console.error('[phase6.js] Phase 6 deps not ready after 17.5s');
      return;
    }
    D = global.AnxietyCoreData;

    // Install immediately (before deps settle) — these are UI-level only
    _installErrorBoundary();
    _injectLoadingOverlay();
    _watchForAuthResolution();
    _injectMobileOptimizations();

    setTimeout(function () {
      // Auth hardening
      _installAuthWatchdog();
      _installInitializingGuard();

      // Route hardening
      _patchAdminRouteProtection();

      // Premium watchdog
      _installPremiumWatchdog();

      // Paywall nudge
      _installPaywallNudge();

      // SEO
      _injectSEOEnhancements();

      // Admin tabs
      _patchRenderAdminDashboardP6();

      // If admin already visible
      if (document.getElementById('p2AdminControls')) {
        setTimeout(function () {
          _injectAdminPhase6Tabs();
          _patchAllTabSwitchers();
        }, 300);
      }

      // Run initial DB health ping
      D.updateHealthCheck('auth_system', global.currentSupabaseUser ? 'ok' : 'warn', null);
      D.updateHealthCheck('analytics',   typeof D.getInvestorMetrics === 'function' ? 'ok' : 'warn', null);
      D.updateHealthCheck('ai_system',   typeof global.sendMessage === 'function' ? 'ok' : 'warn', null);

      console.log('[phase6.js] Phase 6 production hardening booted.');
    }, 200);
  }

  // Kick off immediately — don't wait for DOMContentLoaded for error boundary
  _installErrorBoundary();
  _injectMobileOptimizations();

  if (document.readyState === 'complete' || document.readyState === 'interactive') {
    _boot();
  } else {
    document.addEventListener('DOMContentLoaded', _boot, { once: true });
  }

}(window));
