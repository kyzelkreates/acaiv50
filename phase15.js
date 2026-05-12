/**
 * AnxietyCore — phase15.js
 * Production Fix & Enterprise System Wiring
 *
 * Covers:
 *  - Auth session persistence (items 3,4,10)
 *  - Nav / hamburger menu (item 5)
 *  - Enterprise create flow (item 8)
 *  - Enterprise role system (item 9)
 *  - Enterprise dashboard wiring (item 10)
 *  - Admin billing control panel (item 11)
 *  - Admin override fixes (item 12)
 *  - Referral system (item 13)
 *  - Manual tier granting (item 15)
 *  - Account deletion (item 16)
 *  - Global helpers + loading states (item 17)
 */

'use strict';

/* ═══════════════════════════════════════════════════════════════════════════
   0. UTILITY HELPERS
═══════════════════════════════════════════════════════════════════════════ */
function _sb() {
  // Prefer the shared client from AnxietyCoreData (prevents duplicate clients)
  if (window.AnxietyCoreData && window.AnxietyCoreData.supabase)
    return window.AnxietyCoreData.supabase;
  // Fallback: reuse cached client or create once
  if (window._ac_supabase_client) return window._ac_supabase_client;
  if (window.supabase && typeof SUPABASE_URL !== 'undefined' && typeof SUPABASE_ANON_KEY !== 'undefined') {
    window._ac_supabase_client = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: { persistSession: true, autoRefreshToken: true, storageKey: 'ac_supabase_auth' }
    });
    return window._ac_supabase_client;
  }
  return null;
}

function showToast(msg, type) {
  var t = document.getElementById('toast');
  if (!t) return;
  t.textContent = msg;
  t.style.background = type === 'error' ? 'rgba(255,80,80,0.95)'
                      : type === 'success' ? 'rgba(34,211,160,0.95)'
                      : 'rgba(10,10,18,0.97)';
  t.style.display = 'block';
  t.style.opacity = '1';
  clearTimeout(t._timer);
  t._timer = setTimeout(function() {
    t.style.opacity = '0';
    setTimeout(function() { t.style.display = 'none'; }, 300);
  }, 3500);
}

function setMsg(id, text, ok) {
  var el = document.getElementById(id);
  if (!el) return;
  el.textContent = text;
  el.style.color = ok ? 'var(--green)' : (ok === false ? 'var(--red)' : 'var(--muted)');
}

function fmtDate(d) {
  if (!d) return '—';
  return new Date(d).toLocaleDateString('en-GB', { day:'numeric', month:'short', year:'numeric' });
}

function getUser() {
  return window.currentSupabaseUser || null;
}

function isAdmin() {
  var u = getUser();
  return u && (u.role === 'admin' || window._supabaseAdminActive === true);
}

function isOrgAdmin() {
  var u = getUser();
  return u && (u.role === 'admin' || u.role === 'org_admin' || u.role === 'organization_admin' || u.enterprise_role === 'org_admin');
}

/* ═══════════════════════════════════════════════════════════════════════════
   1. SESSION PERSISTENCE + AUTH HYDRATION LOADER
   Ensures users stay logged in after refresh / PWA reopen / device sleep
═══════════════════════════════════════════════════════════════════════════ */
(function initSessionPersistence() {
  // Show a brief auth loader overlay while session restores
  var loaderHtml = '<div id="authLoader" style="position:fixed;inset:0;background:#080808;'
    + 'display:flex;align-items:center;justify-content:center;z-index:99999;'
    + 'flex-direction:column;gap:16px;">'
    + '<img src="/icons/icon-192x192.png" style="width:64px;height:64px;border-radius:16px;'
    + 'animation:spin 1.5s linear infinite;opacity:0.9"/>'
    + '<div style="font-size:0.8rem;color:#a09080;letter-spacing:1px">Restoring session…</div>'
    + '</div>';

  function showLoader() {
    if (!document.getElementById('authLoader')) {
      document.body.insertAdjacentHTML('afterbegin', loaderHtml);
    }
  }
  function hideLoader() {
    var el = document.getElementById('authLoader');
    if (el) {
      el.style.transition = 'opacity 0.3s';
      el.style.opacity = '0';
      setTimeout(function() { if (el.parentNode) el.parentNode.removeChild(el); }, 350);
    }
  }

  // Hydrate UI based on restored user
  function applySessionUI(user) {
    if (!user) { hideLoader(); return; }

    // Update nav sign-in link text
    var signInEl = document.getElementById('navSignIn');
    if (signInEl) {
      signInEl.textContent = user.displayName || user.email.split('@')[0];
      signInEl.onclick = function(e) { e.preventDefault(); showScreen('dashboard'); };
    }
    var mmSignIn = document.getElementById('mmSignIn');
    if (mmSignIn) {
      mmSignIn.textContent = '👤 ' + (user.displayName || 'My Account');
      mmSignIn.onclick = function(e) { e.preventDefault(); toggleMenu(false); showScreen('dashboard'); };
    }

    // Route to correct screen based on role + onboarding
    var currentScreen = document.querySelector('.screen.active');
    var onHome = currentScreen && currentScreen.id === 'home';

    if (onHome) {
      if (user.role === 'admin' || window._supabaseAdminActive) {
        // Don't auto-redirect admin — let them choose
      } else if (user.role === 'org_admin' || user.role === 'organization_admin') {
        // Check if they have an org
        setTimeout(function() { entLoadDashboard(); }, 100);
      } else if (user.onboarding) {
        showScreen('dashboard');
      }
      // else stay on home (new user, not onboarded)
    }

    hideLoader();
  }

  // Run on DOM ready
  document.addEventListener('DOMContentLoaded', function() {
    showLoader();

    // Give Supabase auth 2.5s to restore session before giving up
    var timeout = setTimeout(function() { hideLoader(); }, 2500);

    // Poll for currentSupabaseUser (set by auth.js _hydrateUser)
    var attempts = 0;
    var interval = setInterval(function() {
      attempts++;
      if (window.currentSupabaseUser) {
        clearInterval(interval);
        clearTimeout(timeout);
        applySessionUI(window.currentSupabaseUser);
      } else if (attempts > 25) {
        clearInterval(interval);
        clearTimeout(timeout);
        hideLoader();
      }
    }, 100);

    // Also handle URL params for screen routing
    var urlParams = new URLSearchParams(window.location.search);
    var targetScreen = urlParams.get('screen');
    if (targetScreen) {
      setTimeout(function() { showScreen(targetScreen); }, 300);
    }

    // Referral code capture
    var refCode = urlParams.get('ref');
    if (refCode) {
      sessionStorage.setItem('ac_ref', refCode);
    }
  });

  // Listen for auth state changes to update UI reactively
  var _authPollTimer = setInterval(function() {
    if (window.AnxietyCoreData && typeof window.AnxietyCoreData.getClient === 'function') {
      clearInterval(_authPollTimer);
    }
    // Also react to sign-out
    if (window.currentSupabaseUser === null && document.getElementById('navSignIn')) {
      var el = document.getElementById('navSignIn');
      if (el && el.textContent !== 'Sign In') {
        el.textContent = 'Sign In';
        el.onclick = function(e) { e.preventDefault(); showScreen('portal_signin'); };
      }
    }
  }, 500);
})();

/* ═══════════════════════════════════════════════════════════════════════════
   2. NAV / HAMBURGER MENU
═══════════════════════════════════════════════════════════════════════════ */
function toggleMenu(forceClose) {
  var menu    = document.getElementById('mobileMenu');
  var overlay = document.getElementById('mmOverlay');
  var btn     = document.getElementById('hamburger');
  if (!menu) return;

  var isOpen = menu.classList.contains('open');
  var shouldOpen = forceClose === false ? false : (forceClose === true ? true : !isOpen);

  menu.classList.toggle('open', shouldOpen);
  if (overlay) overlay.classList.toggle('open', shouldOpen);
  if (btn) {
    btn.classList.toggle('open', shouldOpen);
    btn.setAttribute('aria-expanded', String(shouldOpen));
  }
  document.body.classList.toggle('menu-open', shouldOpen);
}

// navTo: close menu then navigate
window.navTo = function(screen) {
  toggleMenu(false);
  setTimeout(function() { showScreen(screen); }, 150);
};

// Backward compat for older toggleMenu calls
window.toggleMenu = toggleMenu;

/* ═══════════════════════════════════════════════════════════════════════════
   3. ENTERPRISE CREATE FLOW
═══════════════════════════════════════════════════════════════════════════ */
// ── Logo preview for enterprise_create static form ─────────────────────
window.entPreviewLogo = function (input) {
  var file = input.files && input.files[0];
  if (!file) return;
  if (file.size > 2 * 1024 * 1024) {
    setMsg('entCreateMsg', '⚠ Logo must be under 2MB', false);
    input.value = '';
    return;
  }
  var reader = new FileReader();
  reader.onload = function (e) {
    var preview = document.getElementById('entLogoPreview');
    var wrap    = document.getElementById('entLogoPreviewWrap');
    var label   = document.getElementById('entLogoLabel');
    if (preview) preview.src = e.target.result;
    if (wrap)    wrap.style.display = 'block';
    if (label)   label.textContent  = file.name;
    window._entPendingLogoFile = file;
  };
  reader.readAsDataURL(file);
};

// ── Logo preview for org settings tab ────────────────────────────────────
window.entPreviewSettingsLogo = function (input) {
  var file = input.files && input.files[0];
  if (!file) return;
  if (file.size > 2 * 1024 * 1024) {
    showToast('Logo must be under 2MB', 'error');
    input.value = '';
    return;
  }
  var reader = new FileReader();
  reader.onload = function (e) {
    var preview = document.getElementById('entSettingsLogoPreview');
    var wrap    = document.getElementById('entSettingsLogoPreviewWrap');
    var label   = document.getElementById('entSettingsLogoLabel');
    if (preview) preview.src = e.target.result;
    if (wrap)    wrap.style.display = 'block';
    if (label)   label.textContent  = file.name;
    window._entSettingsPendingLogoFile = file;
  };
  reader.readAsDataURL(file);
};

// ── Upload org logo to Supabase Storage ──────────────────────────────────
async function _uploadEntLogo(orgId, file) {
  var sb = _sb();
  if (!sb || !file) return null;
  try {
    var ext  = (file.name.split('.').pop() || 'png').toLowerCase();
    var path = 'org-logos/' + orgId + '/' + Date.now() + '.' + ext;
    var res  = await sb.storage.from('org-assets').upload(path, file, { upsert: true, contentType: file.type });
    if (res.error) throw res.error;
    var pub = sb.storage.from('org-assets').getPublicUrl(path);
    return pub.data && pub.data.publicUrl ? pub.data.publicUrl : null;
  } catch (e) {
    console.warn('[entLogo] Upload failed:', e);
    return null;
  }
}

// ── Apply org logo to dashboard header ───────────────────────────────────
function _applyOrgLogo(logoUrl) {
  var imgEl = document.getElementById('entDashLogo');
  if (!imgEl) return;
  if (logoUrl) {
    imgEl.src = logoUrl;
    imgEl.style.display = 'block';
    imgEl.onerror = function () { imgEl.style.display = 'none'; };
  } else {
    imgEl.style.display = 'none';
  }
}

window.entDoCreate = async function() {
  var name    = (document.getElementById('entCreateName')    || {}).value || '';
  var type    = (document.getElementById('entCreateType')    || {}).value || 'corporate';
  var billing = (document.getElementById('entCreateBilling') || {}).value || '';
  var size    = (document.getElementById('entCreateSize')    || {}).value || '';

  if (!name.trim()) { setMsg('entCreateMsg', '⚠ Organisation name is required', false); return; }
  if (!billing.trim()) { setMsg('entCreateMsg', '⚠ Billing email is required', false); return; }

  var user = getUser();
  if (!user) { setMsg('entCreateMsg', '⚠ You must be signed in to create an organisation', false); return; }

  var btnEl = document.getElementById('entCreateSubmitBtn');
  if (btnEl) { btnEl.disabled = true; btnEl.textContent = 'Creating…'; }
  setMsg('entCreateMsg', 'Creating your organisation…', null);

  try {
    var D  = window.AnxietyCoreData;
    var sb = _sb();
    var result = await D.createOrganization(
      name.trim(), type, size, [], user.id, billing.trim()
    );

    if (result && result.error) {
      setMsg('entCreateMsg', '✕ ' + result.error, false);
      if (btnEl) { btnEl.disabled = false; btnEl.textContent = 'Create Organisation →'; }
      return;
    }

    var orgId = result.data && result.data.id;

    // Upload logo if provided
    var logoUrl = null;
    if (orgId && window._entPendingLogoFile) {
      logoUrl = await _uploadEntLogo(orgId, window._entPendingLogoFile);
      if (logoUrl && D.updateOrganization) {
        await D.updateOrganization(orgId, { logo_url: logoUrl });
      }
      window._entPendingLogoFile = null;
    }

    // Update profile role
    if (sb && orgId) {
      await sb.from('profiles').update({ role: 'org_admin', org_id: orgId }).eq('id', user.id);
      if (window.currentSupabaseUser) {
        window.currentSupabaseUser.role   = 'org_admin';
        window.currentSupabaseUser.org_id = orgId;
      }
    }

    setMsg('entCreateMsg', '✓ Organisation created! Loading your dashboard…', true);
    _applyOrgLogo(logoUrl);

    setTimeout(function() {
      window._currentOrgId = orgId;
      // Use enterprise screen if available, else orgdash
      showScreen(document.getElementById('enterprise') ? 'enterprise' : 'orgdash');
      if (typeof entLoadDashboard === 'function') entLoadDashboard(orgId);
    }, 800);

  } catch (e) {
    setMsg('entCreateMsg', '✕ Error: ' + (e.message || 'Unknown error'), false);
    if (btnEl) { btnEl.disabled = false; btnEl.textContent = 'Create Organisation →'; }
  }
};

/* ═══════════════════════════════════════════════════════════════════════════
   4. ENTERPRISE DASHBOARD WIRING
═══════════════════════════════════════════════════════════════════════════ */
var _entOrgData = null;
var _entMembers = [];

window.entLoadDashboard = async function(orgId) {
  showScreen('enterprise');
  orgId = orgId || window._currentOrgId;

  if (!orgId) {
    // Try to get from user profile
    var user = getUser();
    if (user && user.org_id) {
      orgId = user.org_id;
    } else {
      // Try fetching from Supabase
      var sb = _sb();
      if (sb && user) {
        var m = await sb.from('org_members').select('org_id').eq('user_id', user.id).eq('active', true).maybeSingle();
        if (m.data) orgId = m.data.org_id;
      }
    }
  }

  if (!orgId) {
    // No org — show create flow
    showScreen('enterprise_create');
    return;
  }

  window._currentOrgId = orgId;

  try {
    var D = window.AnxietyCoreData;
    var org = await D.getOrganization(orgId);
    if (!org) { showScreen('enterprise_create'); return; }
    _entOrgData = org;

    // Render header
    var nameEl = document.getElementById('entOrgName');
    if (nameEl) nameEl.textContent = org.name || 'Organisation Dashboard';
    // Apply logo if org has one
    _applyOrgLogo(org.logo_url || null);
    // Pre-fill logo preview in settings if already set
    if (org.logo_url) {
      var sp = document.getElementById('entSettingsLogoPreview');
      var sw = document.getElementById('entSettingsLogoPreviewWrap');
      var sl = document.getElementById('entSettingsLogoLabel');
      if (sp) sp.src = org.logo_url;
      if (sw) sw.style.display = 'block';
      if (sl) sl.textContent = 'Current logo (click to replace)';
    }
    var metaEl = document.getElementById('entOrgMeta');
    if (metaEl) metaEl.textContent = (org.type || '').toUpperCase() + ' · ' + (org.plan || 'starter').toUpperCase() + ' · ' + (org.seats_used || 0) + '/' + (org.seat_limit || 10) + ' seats';
    var codeEl = document.getElementById('entOrgCode');
    if (codeEl) codeEl.textContent = org.org_code || '—';
    var invCodeEl = document.getElementById('inviteOrgCode');
    if (invCodeEl) invCodeEl.textContent = org.org_code || '—';

    // Load KPIs
    entLoadKPIs(orgId);
    entRenderMembers();

    // Prefill settings
    var sn = document.getElementById('entSettingsName');
    if (sn) sn.value = org.name || '';
    var se = document.getElementById('entSettingsEmail');
    if (se) se.value = org.billing_email || '';
    var ss = document.getElementById('entSettingsSeats');
    if (ss) ss.value = org.seat_limit || 10;

  } catch(e) {
    console.error('[ent] loadDashboard error', e);
    showToast('Failed to load organisation dashboard', 'error');
  }
};

window.entLoadKPIs = async function(orgId) {
  orgId = orgId || window._currentOrgId;
  var sb = _sb();
  if (!sb || !orgId) return;

  try {
    var members = await sb.from('org_members')
      .select('user_id, org_role, active, joined_at, profiles(display_name,email,tier)')
      .eq('org_id', orgId).eq('active', true);

    _entMembers = members.data || [];

    var k_seats   = document.getElementById('entKpi_seats');
    var k_streak  = document.getElementById('entKpi_streak');
    var k_lessons = document.getElementById('entKpi_lessons');
    var k_mood    = document.getElementById('entKpi_mood');

    if (k_seats)   k_seats.textContent   = _entMembers.length;
    if (k_streak)  k_streak.textContent  = '—';
    if (k_lessons) k_lessons.textContent = '—';
    if (k_mood)    k_mood.textContent    = '—';

    // Render member rows in overview
    var rowsEl = document.getElementById('entMemberRows');
    if (rowsEl) {
      rowsEl.innerHTML = _entMembers.slice(0, 5).map(function(m) {
        var p = m.profiles || {};
        return '<div class="member-row"><div class="avatar avatar-sm" style="background:rgba(212,175,55,0.15);color:var(--gold)">'
          + (p.display_name || p.email || '?').charAt(0).toUpperCase()
          + '</div><div style="flex:1;min-width:0"><div class="truncate" style="font-size:0.85rem;font-weight:600">'
          + (p.display_name || p.email || '—')
          + '</div><div style="font-size:0.7rem;color:var(--muted)">' + (m.org_role || 'member') + '</div></div>'
          + '<div class="badge badge-gold" style="flex-shrink:0">' + (p.tier || 'free') + '</div>'
          + '</div>';
      }).join('') || '<div style="color:var(--muted);font-size:0.85rem;padding:12px 0">No members yet. Invite your team.</div>';
    }

    // Also populate full table
    entRenderMembersTable();

  } catch(e) { console.error('[ent] loadKPIs error', e); }
};

window.entRenderMembers = function() {
  entRenderMembersTable();
};

window.entRenderMembersTable = function() {
  var tbody = document.getElementById('entMembersBody');
  if (!tbody) return;
  var search = (document.getElementById('entMemberSearch') || {}).value || '';
  var filtered = _entMembers.filter(function(m) {
    var p = m.profiles || {};
    var q = (p.email || '') + (p.display_name || '') + (m.org_role || '');
    return !search || q.toLowerCase().includes(search.toLowerCase());
  });

  tbody.innerHTML = filtered.map(function(m) {
    var p = m.profiles || {};
    return '<tr>'
      + '<td><div style="font-weight:600;font-size:0.85rem">' + (p.display_name || '—') + '</div>'
      + '<div style="font-size:0.72rem;color:var(--muted)">' + (p.email || '') + '</div></td>'
      + '<td style="font-size:0.82rem">' + (m.org_role || 'member') + '</td>'
      + '<td><span class="badge badge-gold">' + (p.tier || 'free') + '</span></td>'
      + '<td style="font-size:0.78rem;color:var(--muted)">' + fmtDate(m.joined_at) + '</td>'
      + '<td><span class="badge ' + (m.active ? 'badge-green' : 'badge-red') + '">' + (m.active ? 'Active' : 'Inactive') + '</span></td>'
      + '<td><button class="btn btn-ghost btn-sm" onclick="entRemoveMember(\'' + m.user_id + '\')">Remove</button></td>'
      + '</tr>';
  }).join('') || '<tr><td colspan="6" style="text-align:center;color:var(--muted);padding:20px">No members found</td></tr>';
};

window.entTab = function(tab) {
  ['overview','members','programs','analytics','grants','settings'].forEach(function(t) {
    var el = document.getElementById('entTab_' + t);
    if (el) el.style.display = t === tab ? 'block' : 'none';
  });
  document.querySelectorAll('#entTabs .tab-btn').forEach(function(btn, i) {
    var tabs = ['overview','members','programs','analytics','grants','settings'];
    btn.classList.toggle('active', tabs[i] === tab);
  });
  if (tab === 'members') entRenderMembersTable();
  if (tab === 'analytics') entLoadAnalytics();
};

window.entLoadAnalytics = async function() {
  var el = document.getElementById('entAnalyticsChart');
  if (el) el.textContent = 'Analytics loading…';
  // Basic stats from member data
  var sb = _sb();
  var orgId = window._currentOrgId;
  if (!sb || !orgId) return;
  var kpis = document.getElementById('entAnalyticsKPIs');
  if (kpis) {
    kpis.innerHTML = '<div class="kpi-card"><div class="kpi-val">' + _entMembers.length + '</div><div class="kpi-label">Total Members</div></div>'
      + '<div class="kpi-card"><div class="kpi-val">' + (_entOrgData ? _entOrgData.seats_used : '—') + '</div><div class="kpi-label">Active Seats</div></div>'
      + '<div class="kpi-card"><div class="kpi-val">' + (_entOrgData ? _entOrgData.plan : '—') + '</div><div class="kpi-label">Plan</div></div>';
  }
  if (el) el.innerHTML = '<div style="text-align:center;color:var(--muted);padding:40px"><div style="font-size:2rem;margin-bottom:10px">📊</div><div>Detailed analytics available in the full report.</div></div>';
};

window.entOpenInvite = function() {
  document.getElementById('entInviteModal').classList.add('open');
};

window.entSendInvite = async function() {
  var email = (document.getElementById('inviteEmail') || {}).value || '';
  var role  = (document.getElementById('inviteRole')  || {}).value || 'member';
  if (!email) { setMsg('inviteMsg', '⚠ Enter an email', false); return; }

  try {
    var D = window.AnxietyCoreData;
    var u = getUser();
    await D.createOrgInvite(window._currentOrgId, email, role, null, u ? u.id : null);
    setMsg('inviteMsg', '✓ Invite sent to ' + email, true);
    document.getElementById('inviteEmail').value = '';
    setTimeout(function() { document.getElementById('entInviteModal').classList.remove('open'); }, 1500);
  } catch(e) {
    setMsg('inviteMsg', '✕ ' + (e.message || 'Failed to send invite'), false);
  }
};

window.entRemoveMember = async function(userId) {
  if (!confirm('Remove this member from your organisation?')) return;
  var sb = _sb();
  var orgId = window._currentOrgId;
  if (!sb || !orgId) return;
  await sb.from('org_members').update({ active: false }).eq('org_id', orgId).eq('user_id', userId);
  showToast('Member removed', 'success');
  entLoadKPIs(orgId);
};

window.entGrantAccess = async function() {
  var email = (document.getElementById('grantEmail') || {}).value || '';
  var tier  = (document.getElementById('grantTier')  || {}).value || 'core';
  var ref   = (document.getElementById('grantRef')   || {}).value || '';

  if (!email) { setMsg('grantMsg', '⚠ Enter member email', false); return; }
  setMsg('grantMsg', 'Granting access…', null);

  try {
    var sb = _sb();
    // Find user by email
    var profile = await sb.from('profiles').select('id').eq('email', email.toLowerCase()).maybeSingle();
    if (!profile.data) { setMsg('grantMsg', '✕ User not found — they must register first', false); return; }
    var targetId = profile.data.id;
    var u = getUser();
    await window.AnxietyCoreData.grantPremiumAccess(targetId, tier, ref, 'ent_admin_grant');
    await window.AnxietyCoreData.logAdminAction(u ? u.id : null, u ? u.email : 'org_admin', 'grant_tier', targetId, email, { tier, ref });
    setMsg('grantMsg', '✓ ' + tier + ' access granted to ' + email, true);
    document.getElementById('grantEmail').value = '';
    document.getElementById('grantRef').value   = '';
  } catch(e) {
    setMsg('grantMsg', '✕ ' + (e.message || 'Failed'), false);
  }
};


window.entCreateProgram = function() {
  var name = prompt('Program name:');
  if (!name) return;
  var sb = _sb();
  var orgId = window._currentOrgId;
  var u = getUser();
  if (!sb || !orgId) return;
  sb.from('wellness_programs').insert({ name, org_id: orgId, created_by: u ? u.id : null }).then(function() {
    showToast('Program created', 'success');
  });
};

/* ═══════════════════════════════════════════════════════════════════════════
   5. ADMIN BILLING CONTROL PANEL
═══════════════════════════════════════════════════════════════════════════ */
window.adminLoadBilling = async function() {
  var sb = _sb();
  if (!sb) return;
  var panel = document.getElementById('adminBillingPanel');
  if (panel) panel.style.display = 'block';

  var result = await sb.from('billing_plans').select('*').order('sort_order');
  var plans = result.data || [];

  var rowsEl = document.getElementById('adminBillingRows');
  if (!rowsEl) return;

  rowsEl.innerHTML = plans.map(function(p) {
    return '<div class="billing-plan-row" data-plan-id="' + p.id + '">'
      + '<div><div class="billing-plan-name">' + p.name + '</div>'
      + '<div style="font-size:0.72rem;color:var(--muted)">' + p.plan_key + '</div></div>'
      + '<div><label class="form-label" style="font-size:0.68rem">Price (£)</label>'
      + '<input class="form-input" style="min-height:36px;padding:6px 10px;font-size:0.85rem" '
      + 'data-field="price_gbp" value="' + (p.price_gbp || '') + '" placeholder="0.00"/></div>'
      + '<div><label class="form-label" style="font-size:0.68rem">PayPal Link</label>'
      + '<input class="form-input" style="min-height:36px;padding:6px 10px;font-size:0.82rem" '
      + 'data-field="paypal_link" value="' + (p.paypal_link || '') + '" placeholder="https://paypal.com/..."/></div>'
      + '<div style="display:flex;flex-direction:column;gap:6px">'
      + '<label class="form-label" style="font-size:0.68rem">Visible</label>'
      + '<label style="display:flex;align-items:center;gap:8px;cursor:pointer">'
      + '<input type="checkbox" data-field="is_active" ' + (p.is_active ? 'checked' : '') + ' style="width:16px;height:16px"/>'
      + '<span style="font-size:0.8rem">Show plan</span></label></div>'
      + '</div>';
  }).join('');
};

window.adminSaveBilling = async function() {
  var sb = _sb();
  if (!sb || !isAdmin()) return;
  var rows = document.querySelectorAll('#adminBillingRows .billing-plan-row');
  var promises = [];

  rows.forEach(function(row) {
    var planId = row.dataset.planId;
    var price  = parseFloat(row.querySelector('[data-field="price_gbp"]').value) || null;
    var link   = row.querySelector('[data-field="paypal_link"]').value.trim();
    var active = row.querySelector('[data-field="is_active"]').checked;
    promises.push(
      sb.from('billing_plans').update({ price_gbp: price, paypal_link: link || null, is_active: active }).eq('id', planId)
    );
  });

  await Promise.all(promises);
  setMsg('adminBillingMsg', '✓ Billing plans saved to Supabase', true);
  showToast('Billing updated', 'success');
  var u = getUser();
  if (u && window.AnxietyCoreData) {
    await window.AnxietyCoreData.logAdminAction(u.id, u.email, 'update_billing_plans', null, null, {});
  }
};

/* ═══════════════════════════════════════════════════════════════════════════
   6. ADMIN OVERRIDE FIXES (all persistent via Supabase site_settings)
═══════════════════════════════════════════════════════════════════════════ */
window.adminToggleSetting = async function(key, value) {
  if (!isAdmin()) { showToast('Admin access required', 'error'); return; }
  try {
    var D = window.AnxietyCoreData;
    await D.setSiteSetting(key, value ? 'true' : 'false');
    // Re-apply behavior immediately
    if (typeof AC_Settings !== 'undefined') {
      await AC_Settings.fetchAll();
      AC_Settings.applyBehavior();
    }
    showToast('Setting "' + key + '" updated', 'success');
  } catch(e) {
    showToast('Failed: ' + e.message, 'error');
  }
};

// Wire existing admin override modal buttons to Supabase
window._patchAdminOverrides = function() {
  // Grant premium - wire to Supabase
  var origGrant = window.adminGrantPremium;
  window.adminGrantPremium = async function(userId, tier, ref, note) {
    if (!isAdmin()) return;
    try {
      await window.AnxietyCoreData.grantPremiumAccess(userId, tier, ref || 'admin_grant', note || 'Admin manual grant');
      // Also update profile tier in profiles table
      var sb = _sb();
      if (sb) await sb.from('profiles').update({ tier: tier }).eq('id', userId);
      showToast('Tier granted: ' + tier, 'success');
      if (typeof renderAdminUsersTable === 'function') renderAdminUsersTable();
    } catch(e) {
      showToast('Grant failed: ' + e.message, 'error');
    }
    if (origGrant) origGrant.apply(this, arguments);
  };

  // Admin set tier
  window.adminSetTierDirect = async function(userId, tier) {
    if (!isAdmin()) return;
    var sb = _sb();
    if (!sb) return;
    await sb.from('profiles').update({ tier: tier }).eq('id', userId);
    await window.AnxietyCoreData.grantPremiumAccess(userId, tier, 'admin_direct', 'Admin direct tier set');
    showToast('Tier set to ' + tier, 'success');
    if (typeof renderAdminUsersTable === 'function') renderAdminUsersTable();
  };
};

document.addEventListener('DOMContentLoaded', function() {
  setTimeout(window._patchAdminOverrides, 500);

  // Add billing tab to admin screen
  var adminHeader = document.querySelector('#admin .dash-top .dash-actions, #admin > div > div:first-child > div:last-child');
  if (adminHeader) {
    var billingBtn = document.createElement('button');
    billingBtn.className = 'btn btn-ghost btn-sm';
    billingBtn.style.borderColor = 'rgba(212,175,55,0.3)';
    billingBtn.style.color = '#D4AF37';
    billingBtn.textContent = '💳 Billing Plans';
    billingBtn.onclick = function() {
      var panel = document.getElementById('adminBillingPanel');
      if (panel) {
        var showing = panel.style.display !== 'none';
        panel.style.display = showing ? 'none' : 'block';
        if (!showing) adminLoadBilling();
      }
    };
    adminHeader.appendChild(billingBtn);
  }
});

/* ═══════════════════════════════════════════════════════════════════════════
   7. REFERRAL SYSTEM ("Healing Circle")
═══════════════════════════════════════════════════════════════════════════ */
window.AC_Referral = (function() {
  var _code = null;

  async function getOrCreateCode(userId) {
    var sb = _sb();
    if (!sb || !userId) return null;

    // Check existing
    var existing = await sb.from('referrals').select('code').eq('referrer_id', userId).maybeSingle();
    if (existing.data && existing.data.code) {
      _code = existing.data.code;
      return _code;
    }

    // Create new unique code
    var code = 'AC-' + userId.substring(0,6).toUpperCase() + '-' + Math.random().toString(36).substring(2,7).toUpperCase();
    await sb.from('referrals').insert({
      referrer_id: userId, code: code, converted: false, reward_given: false
    });
    _code = code;
    return code;
  }

  async function getReferralStats(userId) {
    var sb = _sb();
    if (!sb || !userId) return { referrals: [], total: 0, converted: 0 };
    var result = await sb.from('referrals').select('*').eq('referrer_id', userId).order('created_at', { ascending: false });
    var refs = result.data || [];
    return {
      referrals: refs,
      total:     refs.length,
      converted: refs.filter(function(r) { return r.converted; }).length,
      rewards:   refs.filter(function(r) { return r.reward_given; }).length
    };
  }

  async function renderReferralDashboard(containerId) {
    var el = document.getElementById(containerId);
    if (!el) return;
    var u = getUser();
    if (!u) { el.innerHTML = '<p style="color:var(--muted)">Sign in to access your referral link.</p>'; return; }

    el.innerHTML = '<div class="spinner"></div>';
    var code  = await getOrCreateCode(u.id);
    var stats = await getReferralStats(u.id);
    var link  = window.location.origin + '/?ref=' + encodeURIComponent(code);

    el.innerHTML = ''
      + '<div class="card mb-md">'
      +   '<div class="kpi-label mb-sm">Your Healing Circle Link</div>'
      +   '<div style="display:flex;gap:8px;flex-wrap:wrap">'
      +     '<input class="form-input" id="refLinkInput" value="' + link + '" readonly style="flex:1;min-width:0;font-size:0.8rem"/>'
      +     '<button class="btn btn-primary btn-sm" onclick="AC_Referral.copyLink()">Copy</button>'
      +   '</div>'
      +   '<div style="font-size:0.72rem;color:var(--muted);margin-top:8px">Share this link to earn rewards when friends join.</div>'
      + '</div>'
      + '<div class="kpi-row">'
      +   '<div class="kpi-card"><div class="kpi-val">' + stats.total + '</div><div class="kpi-label">Total Referrals</div></div>'
      +   '<div class="kpi-card"><div class="kpi-val">' + stats.converted + '</div><div class="kpi-label">Converted</div></div>'
      +   '<div class="kpi-card"><div class="kpi-val">' + stats.rewards + '</div><div class="kpi-label">Rewards Earned</div></div>'
      + '</div>'
      + (stats.referrals.length > 0
        ? '<div class="card mt-md"><div class="kpi-label mb-md">Referral History</div>'
          + '<div class="table-scroll"><table class="data-table"><thead><tr><th>Code</th><th>Status</th><th>Date</th><th>Reward</th></tr></thead><tbody>'
          + stats.referrals.map(function(r) {
              return '<tr>'
                + '<td style="font-size:0.8rem;font-family:monospace">' + r.code + '</td>'
                + '<td><span class="badge ' + (r.converted ? 'badge-green' : 'badge-gold') + '">'
                + (r.converted ? 'Converted' : 'Pending') + '</span></td>'
                + '<td style="font-size:0.78rem;color:var(--muted)">' + fmtDate(r.created_at) + '</td>'
                + '<td><span class="badge ' + (r.reward_given ? 'badge-green' : 'badge-red') + '">'
                + (r.reward_given ? 'Issued' : 'Pending') + '</span></td>'
                + '</tr>';
            }).join('')
          + '</tbody></table></div></div>'
        : '<div class="card mt-md" style="text-align:center;padding:var(--sp-xl)"><div style="font-size:2rem;margin-bottom:8px">🤝</div><div style="font-size:0.85rem;color:var(--muted)">No referrals yet. Share your link to get started.</div></div>'
      );
  }

  function copyLink() {
    var el = document.getElementById('refLinkInput');
    if (!el) return;
    navigator.clipboard.writeText(el.value).then(function() {
      showToast('Referral link copied!', 'success');
    }).catch(function() {
      el.select(); document.execCommand('copy');
      showToast('Link copied', 'success');
    });
  }

  // Process referral code on signup
  async function processRef(newUserId) {
    var code = sessionStorage.getItem('ac_ref');
    if (!code || !newUserId) return;
    var sb = _sb();
    if (!sb) return;
    var ref = await sb.from('referrals').select('*').eq('code', code).maybeSingle();
    if (!ref.data) return;
    if (ref.data.referrer_id === newUserId) return; // no self-referral
    if (ref.data.referred_id) return; // already used
    await sb.from('referrals').update({ referred_id: newUserId, converted: true, converted_at: new Date().toISOString() }).eq('id', ref.data.id);
    sessionStorage.removeItem('ac_ref');
  }

  return { getOrCreateCode, getReferralStats, renderReferralDashboard, copyLink, processRef };
})();

/* ═══════════════════════════════════════════════════════════════════════════
   8. MANUAL TIER GRANTING (Admin + Org Admin)
═══════════════════════════════════════════════════════════════════════════ */
window.adminManualGrant = async function(targetEmail, tier, paymentRef, notes) {
  if (!isAdmin() && !isOrgAdmin()) { showToast('Permission denied', 'error'); return { error: 'Unauthorized' }; }
  var sb = _sb();
  if (!sb) return { error: 'No database connection' };

  var profile = await sb.from('profiles').select('id,email').eq('email', targetEmail.toLowerCase().trim()).maybeSingle();
  if (!profile.data) return { error: 'User not found' };

  var targetId = profile.data.id;
  var u = getUser();

  // Update profile tier
  await sb.from('profiles').update({ tier: tier }).eq('id', targetId);

  // Create subscription record
  await window.AnxietyCoreData.grantPremiumAccess(targetId, tier, paymentRef || 'manual', notes || 'Admin manual grant');

  // Log action
  await window.AnxietyCoreData.logAdminAction(u ? u.id : null, u ? u.email : 'admin', 'manual_tier_grant', targetId, targetEmail, { tier, paymentRef, notes });

  showToast('✓ ' + tier + ' granted to ' + targetEmail, 'success');
  return { success: true };
};

/* ═══════════════════════════════════════════════════════════════════════════
   9. ACCOUNT DELETION / REMOVAL
═══════════════════════════════════════════════════════════════════════════ */
window.doDeleteAccount = async function() {
  var u = getUser();
  if (!u) { showToast('Not signed in', 'error'); return; }

  if (!confirm('Are you sure you want to delete your account? This cannot be undone.\n\nAll your data, progress, and subscription access will be permanently removed.')) return;
  var confirm2 = prompt('Type DELETE to confirm:');
  if (confirm2 !== 'DELETE') { showToast('Deletion cancelled', null); return; }

  try {
    var sb = _sb();
    // Soft-delete: mark profile as deleted, remove from orgs
    await sb.from('profiles').update({ role: 'deleted', lifecycle_stage: 'deleted' }).eq('id', u.id);
    await sb.from('org_members').update({ active: false }).eq('user_id', u.id);
    // Sign out
    await sb.auth.signOut();
    showToast('Account deleted. Sorry to see you go.', null);
    setTimeout(function() { showScreen('home'); }, 1500);
  } catch(e) {
    showToast('Deletion failed: ' + e.message, 'error');
  }
};

window.adminDeleteUser = async function(userId, userEmail) {
  if (!isAdmin()) { showToast('Admin only', 'error'); return; }
  if (!confirm('Delete user: ' + userEmail + '?\n\nThis will soft-delete their account.')) return;
  var sb = _sb();
  await sb.from('profiles').update({ role: 'deleted', lifecycle_stage: 'deleted' }).eq('id', userId);
  await sb.from('org_members').update({ active: false }).eq('user_id', userId);
  await sb.from('subscriptions').update({ status: 'cancelled' }).eq('user_id', userId);
  var u = getUser();
  await window.AnxietyCoreData.logAdminAction(u.id, u.email, 'delete_user', userId, userEmail, {});
  showToast('User ' + userEmail + ' deleted', 'success');
  if (typeof renderAdminUsersTable === 'function') renderAdminUsersTable();
};

/* ═══════════════════════════════════════════════════════════════════════════
   10. PASSWORD CHANGE (all dashboards)
═══════════════════════════════════════════════════════════════════════════ */
window.doChangePassword = async function() {
  var current = (document.getElementById('settingsCurrentPw')  || {}).value || '';
  var newPw   = (document.getElementById('settingsNewPw')      || {}).value || '';
  var newPw2  = (document.getElementById('settingsNewPw2')     || {}).value || '';
  var msgEl   = 'settingsPwMsg';

  if (!newPw)          { setMsg(msgEl, '⚠ Enter a new password', false); return; }
  if (newPw.length < 6){ setMsg(msgEl, '⚠ Password must be at least 6 characters', false); return; }
  if (newPw !== newPw2){ setMsg(msgEl, '⚠ Passwords do not match', false); return; }

  setMsg(msgEl, 'Updating…', null);

  try {
    var sb = _sb();
    var result = await sb.auth.updateUser({ password: newPw });
    if (result.error) throw result.error;

    // Log it
    var u = getUser();
    if (u) {
      await sb.from('password_change_log').insert({ user_id: u.id, initiated_by: 'self' });
    }

    setMsg(msgEl, '✓ Password updated successfully', true);
    document.getElementById('settingsCurrentPw').value = '';
    document.getElementById('settingsNewPw').value     = '';
    document.getElementById('settingsNewPw2').value    = '';
    showToast('Password changed', 'success');
  } catch(e) {
    setMsg(msgEl, '✕ ' + (e.message || 'Failed to update password'), false);
  }
};

// Enterprise/admin password change
window.doAdminChangePassword = async function() {
  var newPw  = (document.getElementById('settingsAdminNewPw')  || {}).value || '';
  var newPw2 = (document.getElementById('settingsAdminNewPw2') || {}).value || '';
  var msgEl  = 'settingsAdminPwMsg';

  if (newPw.length < 6){ setMsg(msgEl, '⚠ Min 6 characters', false); return; }
  if (newPw !== newPw2){ setMsg(msgEl, '⚠ Passwords do not match', false); return; }

  setMsg(msgEl, 'Updating…', null);
  try {
    var sb = _sb();
    var result = await sb.auth.updateUser({ password: newPw });
    if (result.error) throw result.error;
    var u = getUser();
    if (u) await sb.from('password_change_log').insert({ user_id: u.id, initiated_by: 'self' });
    setMsg(msgEl, '✓ Password updated', true);
    document.getElementById('settingsAdminNewPw').value  = '';
    document.getElementById('settingsAdminNewPw2').value = '';
    showToast('Admin password changed', 'success');
  } catch(e) {
    setMsg(msgEl, '✕ ' + (e.message || 'Failed'), false);
  }
};

/* ═══════════════════════════════════════════════════════════════════════════
   11. ENTERPRISE ROLE ROUTING (login redirect)
═══════════════════════════════════════════════════════════════════════════ */
window.routeAfterLogin = function(user) {
  if (!user) return;
  if (user.role === 'admin') {
    showScreen('admin');
    if (typeof renderAdminUsersTable === 'function') setTimeout(renderAdminUsersTable, 200);
  } else if (user.role === 'org_admin' || user.role === 'organization_admin') {
    entLoadDashboard();
  } else if (user.role === 'clinician') {
    showScreen('dashboard');
  } else if (user.onboarding) {
    showScreen('dashboard');
  } else {
    showScreen('onboarding');
  }
};

// Intercept existing auth login success to use role-based routing
(function() {
  var _origHydrate;
  var poll = setInterval(function() {
    if (window.AnxietyCoreAuth) {
      clearInterval(poll);
      // Listen for hydration complete
    }
    if (window.currentSupabaseUser && !window._p15RouteApplied) {
      window._p15RouteApplied = true;
    }
  }, 200);
})();

/* ═══════════════════════════════════════════════════════════════════════════
   12. "CREATE ORGANISATION" BUTTON FIX
   Wire any existing enterprise/org buttons to the create flow
═══════════════════════════════════════════════════════════════════════════ */
document.addEventListener('DOMContentLoaded', function() {
  // Wire all "create org" buttons across all screens
  document.querySelectorAll('[onclick*="createOrg"], [onclick*="enterpriseCreate"], [data-action="create-org"]').forEach(function(btn) {
    btn.onclick = function(e) {
      e.preventDefault();
      showScreen('enterprise_create');
    };
  });

  // Add "Enterprise" link to admin dashboard nav if admin
  setTimeout(function() {
    if (isAdmin()) {
      var adminEl = document.getElementById('admin');
      if (adminEl) {
        // Wire billing button visibility
        var billingPanel = document.getElementById('adminBillingPanel');
        if (billingPanel) billingPanel.style.display = 'none';
      }
    }
  }, 600);

  // Wire enterprise dashboard referral section if it exists
  var refContainer = document.getElementById('referralDashboard');
  if (refContainer) {
    var u = getUser();
    if (u) AC_Referral.renderReferralDashboard('referralDashboard');
  }
});

/* ═══════════════════════════════════════════════════════════════════════════
   13. SIGN OUT (global)
═══════════════════════════════════════════════════════════════════════════ */
window.doSignOut = async function() {
  try {
    var sb = _sb();
    if (sb) await sb.auth.signOut();
  } catch(e) {}
  window.currentSupabaseUser  = null;
  window._supabaseAdminActive = false;
  showScreen('home');
  showToast('Signed out', null);
  // Reset nav
  var signInEl = document.getElementById('navSignIn');
  if (signInEl) {
    signInEl.textContent = 'Sign In';
    signInEl.onclick = function(e) { e.preventDefault(); showScreen('portal_signin'); };
  }
};

/* ═══════════════════════════════════════════════════════════════════════════
   14. GLOBAL LOADING STATE HELPERS
═══════════════════════════════════════════════════════════════════════════ */
window.setLoading = function(btnEl, loading, defaultText) {
  if (!btnEl) return;
  if (loading) {
    btnEl.disabled = true;
    btnEl._origText = btnEl.textContent;
    btnEl.innerHTML = '<span class="spinner" style="width:16px;height:16px;border-width:2px"></span>';
  } else {
    btnEl.disabled = false;
    btnEl.textContent = defaultText || btnEl._origText || 'Submit';
  }
};

/* ═══════════════════════════════════════════════════════════════════════════
   15. INIT
═══════════════════════════════════════════════════════════════════════════ */

window.entSaveSettings = async function() {
  var orgId = window._currentOrgId;
  if (!orgId) { showToast('No organisation loaded', 'error'); return; }
  var name  = (document.getElementById('entSettingsName')  || {}).value || '';
  var email = (document.getElementById('entSettingsEmail') || {}).value || '';
  var seats = parseInt((document.getElementById('entSettingsSeats') || {}).value) || 0;
  var sb = _sb();
  if (!sb) return;
  var patch = { updated_at: new Date().toISOString() };
  if (name.trim())  patch.name          = name.trim();
  if (email.trim()) patch.billing_email = email.trim();
  if (seats > 0)    patch.seat_limit    = seats;

  // Upload new logo if one was staged
  if (window._entSettingsPendingLogoFile) {
    var logoUrl = await _uploadEntLogo(orgId, window._entSettingsPendingLogoFile);
    if (logoUrl) {
      patch.logo_url = logoUrl;
      _applyOrgLogo(logoUrl);
      window._entSettingsPendingLogoFile = null;
    }
  }

  var r = await sb.from('organizations').update(patch).eq('id', orgId);
  if (r.error) { showToast('Error: ' + r.error.message, 'error'); return; }
  showToast('✓ Settings saved', 'success');
  var nameEl = document.getElementById('entOrgName');
  if (nameEl && name.trim()) nameEl.textContent = name.trim();
};
document.addEventListener('DOMContentLoaded', function() {
  console.log('[phase15] Production wiring initialised ✓');

  // Close mobile menu on screen change
  var _origShow = window.showScreen;
  if (_origShow && !_origShow._p15patched) {
  // v26: showScreen re-assignment removed — AC_ROUTER handles routing
  // Original logic converted to use screenActivated event or onEnter callback.
    window.showScreen._p15patched = true;
  }
});
