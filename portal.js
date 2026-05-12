/**
 * AnxietyCore — portal.js  v26
 * ═══════════════════════════════════════════════════════════════════
 *
 * UNIFIED AUTH PORTAL — 5-Role System
 *
 * Roles: user | therapist | organisation | admin | super_admin
 *
 * Screens handled:
 *  portal_signin       → user sign in / sign up
 *  portal_admin        → admin sign in
 *  admin_bootstrap     → first-time admin creation (disappears after)
 *  portal_enterprise   → organisation sign in / create / join
 *
 * STORAGE KEYS (encoded):
 *  ac_saved_users      → saved user slots (unlimited)
 *  ac_saved_admin      → saved admin slot (1)
 *  ac_saved_ent        → saved enterprise slots (max 3)
 *
 * ═══════════════════════════════════════════════════════════════════
 */

;(function (W) {
  'use strict';

  /* ─── CONSTANTS ─────────────────────────────────────── */
  var KEY_USERS = 'ac_saved_users';
  var KEY_ADMIN = 'ac_saved_admin';
  var KEY_ENT   = 'ac_saved_ent';
  var ENT_MAX   = 3;

  /* ─── SUPABASE CLIENT ───────────────────────────────── */
  function sb() {
    return W._ac_supabase_client ||
           (W.AnxietyCoreData && W.AnxietyCoreData.supabase) ||
           null;
  }

  /* ─── ENCODE / DECODE ────────────────────────────────── */
  function enc(s) { try { return btoa(unescape(encodeURIComponent(s))); } catch(e){return '';} }
  function dec(s) { try { return decodeURIComponent(escape(atob(s))); } catch(e){return '';} }

  /* ─── STORAGE ────────────────────────────────────────── */
  function lsGet(k) { try { return JSON.parse(dec(localStorage.getItem(k)||'')); } catch(e){return null;} }
  function lsSet(k,v){ try { localStorage.setItem(k, enc(JSON.stringify(v))); } catch(e){} }

  function usersGet()     { return lsGet(KEY_USERS)||[]; }
  function userAdd(e,p,n) {
    var list=usersGet().filter(function(s){return s.e!==e;});
    list.unshift({e:e,p:enc(p),n:n||e.split('@')[0],t:Date.now()});
    lsSet(KEY_USERS,list);
  }
  function userDel(e)     { lsSet(KEY_USERS,usersGet().filter(function(s){return s.e!==e;})); }

  function adminGet()     { return lsGet(KEY_ADMIN); }
  function adminSet(e,p)  { lsSet(KEY_ADMIN,{e:e,p:enc(p),t:Date.now()}); }
  function adminClear()   { localStorage.removeItem(KEY_ADMIN); }

  function entGet()       { return lsGet(KEY_ENT)||[]; }
  function entAdd(e,p,org){
    var list=entGet().filter(function(s){return s.e!==e;});
    if(list.length>=ENT_MAX) return false;
    list.unshift({e:e,p:enc(p),org:org||'Enterprise',t:Date.now()});
    lsSet(KEY_ENT,list);
    return true;
  }
  function entDel(e)      { lsSet(KEY_ENT,entGet().filter(function(s){return s.e!==e;})); }

  /* ─── DOM HELPERS ────────────────────────────────────── */
  function $$(id)       { return document.getElementById(id); }
  function val(id)      { var el=$$( id); return el?el.value.trim():''; }
  function setVal(id,v) { var el=$$(id); if(el) el.value=v; }
  function checked(id)  { var el=$$(id); return el?el.checked:false; }
  function err(id,msg)  { var el=$$(id); if(el){el.textContent=msg;el.style.display=msg?'block':'none';} }
  function busy(id,on,txt){
    var el=$$(id);
    if(!el) return;
    el.disabled=on;
    if(txt) el.textContent=on?'Please wait…':txt;
  }

  /* ─── TOAST ──────────────────────────────────────────── */
  function toast(msg, type) {
    if (W.showToast) W.showToast(msg, type||'info');
  }

  /* ─── TABS ───────────────────────────────────────────── */
  W.portalTab = function(group, tab) {
    document.querySelectorAll('[data-tab-group="'+group+'"]').forEach(function(el){
      el.classList.toggle('active', el.getAttribute('data-tab')===tab);
    });
    document.querySelectorAll('[data-tab-content="'+group+'"]').forEach(function(el){
      el.style.display = el.getAttribute('data-tab-id')===tab ? '' : 'none';
    });
  };

  /* ─── RENDER SAVED SLOTS ─────────────────────────────── */
  function renderUsers() {
    var el=$$('savedUsersList'); if(!el) return;
    var users=usersGet();
    if(!users.length){el.innerHTML='<p class="portal-empty">No saved accounts</p>';return;}
    el.innerHTML=users.map(function(s){
      return '<div class="saved-slot" onclick="portalLoadUser(\''+s.e+'\')">' +
             '<div class="slot-avatar">'+s.n.charAt(0).toUpperCase()+'</div>' +
             '<div class="slot-info"><strong>'+s.n+'</strong><span>'+s.e+'</span></div>' +
             '<button class="slot-del" onclick="event.stopPropagation();portalDelUser(\''+s.e+'\')">✕</button>' +
             '</div>';
    }).join('');
  }

  function renderAdmin() {
    var el=$$('savedAdminSlot'); if(!el) return;
    var s=adminGet();
    if(!s){el.innerHTML='<p class="portal-empty">No saved admin account</p>';return;}
    el.innerHTML='<div class="saved-slot" onclick="portalLoadAdmin()">' +
      '<div class="slot-avatar" style="background:linear-gradient(135deg,#D4AF37,#b8860b)">A</div>' +
      '<div class="slot-info"><strong>Admin Account</strong><span>'+s.e+'</span></div>' +
      '<button class="slot-del" onclick="event.stopPropagation();portalClearAdmin()">✕</button>' +
      '</div>';
  }

  function renderEnt() {
    var el=$$('savedEntList'); if(!el) return;
    var list=entGet();
    if(!list.length){el.innerHTML='<p class="portal-empty">No saved organisations</p>';return;}
    el.innerHTML=list.map(function(s){
      return '<div class="saved-slot" onclick="portalLoadEnt(\''+s.e+'\')">' +
             '<div class="slot-avatar" style="background:linear-gradient(135deg,#6c63ff,#3d35b5)">🏢</div>' +
             '<div class="slot-info"><strong>'+s.org+'</strong><span>'+s.e+'</span></div>' +
             '<button class="slot-del" onclick="event.stopPropagation();portalDelEnt(\''+s.e+'\')">✕</button>' +
             '</div>';
    }).join('');
  }

  /* ─── LOAD SAVED ─────────────────────────────────────── */
  W.portalLoadUser = function(email) {
    var s=usersGet().find(function(x){return x.e===email;});
    if(!s) return;
    setVal('puEmail',s.e); setVal('puPass',dec(s.p));
    W.portalUserSignIn();
  };
  W.portalDelUser  = function(email) { userDel(email); renderUsers(); };

  W.portalLoadAdmin = function() {
    var s=adminGet(); if(!s) return;
    setVal('padEmail',s.e); setVal('padPass',dec(s.p));
    W.portalAdminSignIn();
  };
  W.portalClearAdmin = function() { adminClear(); renderAdmin(); };

  W.portalLoadEnt = function(email) {
    var s=entGet().find(function(x){return x.e===email;}); if(!s) return;
    setVal('pelEmail',s.e); setVal('pelPass',dec(s.p));
    W.portalEntSignIn();
  };
  W.portalDelEnt  = function(email) { entDel(email); renderEnt(); };

  /* ─── SHARED AUTH RESULT HANDLER ─────────────────────── */
  function _handleAuthSuccess(session, profile, saveEmail, savePass, saveSlot) {
    var role = (profile && profile.role) || 'user';

    // Save slot
    if (saveSlot === 'user' && saveEmail) userAdd(saveEmail, savePass, profile && profile.full_name);
    if (saveSlot === 'admin' && saveEmail) adminSet(saveEmail, savePass);
    if (saveSlot === 'ent' && saveEmail)   entAdd(saveEmail, savePass, profile && profile.organisation_name);

    // Update global auth guard
    if (W.AC_AUTH_GUARD) {
      W.AC_AUTH_GUARD.redirectByRole(role);
    } else {
      // Fallback
      var target = role === 'admin' || role === 'super_admin' ? 'admin' :
                   role === 'organisation' ? 'organisation' :
                   role === 'therapist' ? 'therapy' : 'dashboard';
      if (W.showScreen) W.showScreen(target);
    }

    toast('Welcome back!', 'success');
  }

  function _authError(msg) {
    if (!msg) return 'Sign in failed';
    if (msg.includes('Invalid login') || msg.includes('invalid_credentials')) return 'Incorrect email or password';
    if (msg.includes('Email not confirmed')) return 'Please verify your email first';
    if (msg.includes('suspended')) return 'Your account has been suspended';
    if (msg.includes('rate limit')) return 'Too many attempts — please wait a moment';
    return msg;
  }

  /* ─── USER SIGN IN ───────────────────────────────────── */
  W.portalUserSignIn = async function() {
    var email=val('puEmail'), pass=val('puPass'), save=checked('puSave');
    err('portalUserError','');
    if(!email||!pass){err('portalUserError','Email and password required');return;}
    busy('puBtn',true,'Sign In →');
    var client=sb();
    if(!client){err('portalUserError','System not ready');busy('puBtn',false,'Sign In →');return;}
    try {
      var r=await client.auth.signInWithPassword({email:email,password:pass});
      if(r.error) throw r.error;
      var uid=r.data.user.id;
      var pr=await client.from('profiles').select('*').eq('id',uid).single();
      var profile=pr.data||{};
      if(profile.suspended) throw new Error('suspended');
      _handleAuthSuccess(r.data.session, profile, save?email:null, pass, 'user');
    } catch(e) {
      err('portalUserError','✕ '+_authError(e.message||''));
    } finally { busy('puBtn',false,'Sign In →'); }
  };

  /* ─── USER SIGN UP ───────────────────────────────────── */
  W.portalUserSignUp = async function() {
    var name=val('puRegName'), email=val('puRegEmail'), pass=val('puRegPass'), pass2=val('puRegPass2');
    err('portalSignupError','');
    if(!name||!email||!pass){err('portalSignupError','All fields required');return;}
    if(pass.length<8){err('portalSignupError','Password must be at least 8 characters');return;}
    if(pass!==pass2){err('portalSignupError','Passwords do not match');return;}
    busy('puRegBtn',true,'Create Account →');
    var client=sb();
    if(!client){err('portalSignupError','System not ready');busy('puRegBtn',false,'Create Account →');return;}
    try {
      var r=await client.auth.signUp({email:email,password:pass,options:{data:{full_name:name}}});
      if(r.error) throw r.error;
      // Sign in immediately (trigger auto-confirms)
      var si=await client.auth.signInWithPassword({email:email,password:pass});
      if(si.error) throw si.error;
      var pr=await client.from('profiles').select('*').eq('id',si.data.user.id).single();
      _handleAuthSuccess(si.data.session, pr.data||{email:email,full_name:name}, email, pass, 'user');
      toast('Account created! Welcome to AnxietyCore.','success');
    } catch(e) {
      var msg=e.message||'';
      if(msg.includes('already registered')) msg='Email already in use — try signing in';
      err('portalSignupError','✕ '+_authError(msg));
    } finally { busy('puRegBtn',false,'Create Account →'); }
  };

  /* ─── FORGOT PASSWORD ────────────────────────────────── */
  W.portalForgotPassword = async function() {
    var email=val('puEmail')||val('padEmail')||val('forgotEmail');
    if(!email){toast('Enter your email first','error');return;}
    var client=sb();
    if(!client){toast('System not ready','error');return;}
    try {
      await client.auth.resetPasswordForEmail(email);
      toast('Password reset email sent — check your inbox','success');
    } catch(e) {
      toast('Could not send reset email: '+e.message,'error');
    }
  };

  /* ─── ADMIN SIGN IN ──────────────────────────────────── */
  W.portalAdminSignIn = async function() {
    var email=val('padEmail'), pass=val('padPass'), save=checked('padSave');
    err('portalAdminError','');
    if(!email||!pass){err('portalAdminError','Email and password required');return;}
    busy('padBtn',true,'Access Admin Dashboard →');
    var client=sb();
    if(!client){err('portalAdminError','System not ready');busy('padBtn',false,'Access Admin Dashboard →');return;}
    try {
      var r=await client.auth.signInWithPassword({email:email,password:pass});
      if(r.error) throw r.error;
      var uid=r.data.user.id;
      var pr=await client.from('profiles').select('role,suspended,full_name,email').eq('id',uid).single();
      var profile=pr.data||{};
      var role=profile.role||'';
      if(role!=='admin'&&role!=='super_admin'){
        await client.auth.signOut();
        throw new Error('This account does not have admin access.');
      }
      if(profile.suspended) throw new Error('suspended');
      if(save||!adminGet()) adminSet(email,pass);
      _handleAuthSuccess(r.data.session, profile, null, null, null);
    } catch(e) {
      err('portalAdminError','✕ '+_authError(e.message||''));
    } finally { busy('padBtn',false,'Access Admin Dashboard →'); }
  };

  /* ─── ADMIN BOOTSTRAP (first admin creation) ─────────── */
  W.portalBootstrapAdmin = async function() {
    var name=val('pbName'), email=val('pbEmail'), pass=val('pbPass'), pass2=val('pbPass2');
    var secretKey=val('pbSecretKey');
    err('portalBootstrapError','');

    if(!name||!email||!pass||!secretKey){err('portalBootstrapError','All fields required');return;}
    if(pass.length<10){err('portalBootstrapError','Admin password must be at least 10 characters');return;}
    if(pass!==pass2){err('portalBootstrapError','Passwords do not match');return;}

    // Simple bootstrap key check (prevents random public creation)
    // In production — set this via environment variable in config.js
    var validKey = (W.AC_CONFIG && W.AC_CONFIG.BOOTSTRAP_KEY) || 'ANXIETYCORE-BOOTSTRAP-2026';
    if(secretKey!==validKey){err('portalBootstrapError','Invalid bootstrap key');return;}

    busy('pbBtn',true,'Creating Admin Account →');
    var client=sb();
    if(!client){err('portalBootstrapError','System not ready');busy('pbBtn',false,'Creating Admin Account →');return;}

    try {
      // Double-check no admin exists (server-side safety)
      var check=await client.from('profiles').select('id',{count:'exact',head:true}).in('role',['admin','super_admin']);
      if((check.count||0)>0){
        err('portalBootstrapError','An admin account already exists. Contact your system administrator.');
        busy('pbBtn',false,'Creating Admin Account →');
        return;
      }

      // Sign up
      var r=await client.auth.signUp({email:email,password:pass,options:{data:{full_name:name}}});
      if(r.error&&!r.error.message.includes('already registered')) throw r.error;

      // Sign in
      var si=await client.auth.signInWithPassword({email:email,password:pass});
      if(si.error) throw si.error;
      var uid=si.data.user.id;

      // Promote to super_admin
      var upd=await client.from('profiles').update({
        role:'super_admin',
        full_name:name,
        onboarding_completed:true
      }).eq('id',uid);
      if(upd.error) throw upd.error;

      adminSet(email,pass);
      toast('Super Admin account created successfully! Welcome.','success');

      // Redirect to admin dashboard
      if(W.showScreen) W.showScreen('admin');

    } catch(e) {
      err('portalBootstrapError','✕ '+(e.message||'Setup failed'));
    } finally { busy('pbBtn',false,'Creating Admin Account →'); }
  };

  /* ─── ENTERPRISE SIGN IN ─────────────────────────────── */
  W.portalEntSignIn = async function() {
    var email=val('pelEmail'), pass=val('pelPass'), save=checked('pelSave');
    err('portalEntLoginError','');
    if(!email||!pass){err('portalEntLoginError','Email and password required');return;}
    busy('pelBtn',true,'Sign In to Enterprise →');
    var client=sb();
    if(!client){err('portalEntLoginError','System not ready');busy('pelBtn',false,'Sign In to Enterprise →');return;}
    try {
      var r=await client.auth.signInWithPassword({email:email,password:pass});
      if(r.error) throw r.error;
      var uid=r.data.user.id;
      var pr=await client.from('profiles').select('*,organizations(name)').eq('id',uid).single();
      var profile=pr.data||{};
      if(profile.role!=='organisation'&&profile.role!=='admin'&&profile.role!=='super_admin'){
        await client.auth.signOut();
        throw new Error('This account does not have Enterprise access.');
      }
      if(save){
        var orgName=(pr.data&&pr.data.organizations&&pr.data.organizations.name)||'Enterprise Account';
        var ok=entAdd(email,pass,orgName);
        if(!ok) err('portalEntLoginError','⚠ All 3 Enterprise slots are full — remove one to save');
      }
      _handleAuthSuccess(r.data.session, profile, null, null, null);
    } catch(e) {
      err('portalEntLoginError','✕ '+_authError(e.message||''));
    } finally { busy('pelBtn',false,'Sign In to Enterprise →'); }
  };

  /* ─── ENTERPRISE CREATE ORG ──────────────────────────── */
  W.portalEntCreate = async function() {
    var name=val('pecName'),email=val('pecEmail'),pass=val('pecPass'),orgName=val('pecOrgName'),orgType=val('pecOrgType')||'corporate';
    err('portalEntCreateError','');
    if(!email||!pass||!orgName){err('portalEntCreateError','Email, password and organisation name required');return;}
    if(pass.length<8){err('portalEntCreateError','Password must be at least 8 characters');return;}
    busy('pecBtn',true,'Create Organisation →');
    var client=sb();
    if(!client){err('portalEntCreateError','System not ready');busy('pecBtn',false,'Create Organisation →');return;}
    try {
      var signRes=await client.auth.signUp({email:email,password:pass,options:{data:{full_name:name}}});
      if(signRes.error&&!signRes.error.message.includes('already registered')) throw signRes.error;
      var siRes=await client.auth.signInWithPassword({email:email,password:pass});
      if(siRes.error) throw siRes.error;
      var uid=siRes.data.user.id;
      var code='AC-'+Math.random().toString(36).slice(2,6).toUpperCase()+'-'+Math.random().toString(36).slice(2,6).toUpperCase();
      var orgRes=await client.from('organizations').insert({name:orgName,org_type:orgType,org_code:code,contact_email:email,contact_name:name,max_seats:50}).select().single();
      if(orgRes.error) throw orgRes.error;
      await client.from('profiles').update({role:'organisation',organisation_id:orgRes.data.id,full_name:name}).eq('id',uid);
      entAdd(email,pass,orgName);
      renderEnt();
      toast('Organisation created! Join code: '+code,'success');
      if(W.showScreen) W.showScreen('organisation');
    } catch(e) {
      var msg=e.message||'Failed';
      if(msg.includes('already registered')) msg='Email already registered — use Sign In tab';
      err('portalEntCreateError','✕ '+msg);
    } finally { busy('pecBtn',false,'Create Organisation →'); }
  };

  /* ─── ENTERPRISE JOIN ────────────────────────────────── */
  W.portalEntJoin = async function() {
    var email=val('pejEmail'),pass=val('pejPass'),code=val('pejCode').toUpperCase();
    err('portalEntJoinError','');
    if(!email||!pass||!code){err('portalEntJoinError','All fields required');return;}
    busy('pejBtn',true,'Join Organisation →');
    var client=sb();
    if(!client){err('portalEntJoinError','System not ready');busy('pejBtn',false,'Join Organisation →');return;}
    try {
      var orgRes=await client.from('organizations').select('*').eq('org_code',code).single();
      if(orgRes.error||!orgRes.data) throw new Error('Organisation code not found');
      var org=orgRes.data;
      if(!org.is_active) throw new Error('Organisation is inactive — contact your admin');
      if(org.used_seats>=org.max_seats) throw new Error('Organisation seat limit reached');
      var uid;
      var signRes=await client.auth.signUp({email:email,password:pass});
      if(signRes.error&&signRes.error.message.includes('already registered')){
        var si2=await client.auth.signInWithPassword({email:email,password:pass});
        if(si2.error) throw si2.error;
        uid=si2.data.user.id;
      } else if(signRes.error){
        throw signRes.error;
      } else {
        var si3=await client.auth.signInWithPassword({email:email,password:pass});
        uid=si3.error?signRes.data.user.id:si3.data.user.id;
      }
      await client.from('profiles').update({organisation_id:org.id,role:'organisation'}).eq('id',uid);
      entAdd(email,pass,org.name); renderEnt();
      toast('Joined '+org.name+' successfully','success');
      if(W.showScreen) W.showScreen('organisation');
    } catch(e) {
      err('portalEntJoinError','✕ '+(e.message||'Failed to join'));
    } finally { busy('pejBtn',false,'Join Organisation →'); }
  };

  /* ─── SIGN OUT ───────────────────────────────────────── */
  W.portalSignOut = function() {
    if(W.AC_AUTH_GUARD) { W.AC_AUTH_GUARD.signOut(); return; }
    var client=sb();
    if(client) client.auth.signOut();
    if(W.showScreen) W.showScreen('portal_signin');
  };

  /* ─── BOOT ───────────────────────────────────────────── */
  function boot() {
    renderUsers(); renderAdmin(); renderEnt();
    var client=sb();
    if(!client){if(W.showScreen) W.showScreen('portal_signin');return;}
    client.auth.getSession().then(function(r){
      var session=r.data&&r.data.session;
      if(session&&session.user){
        client.from('profiles').select('*').eq('id',session.user.id).single().then(function(pr){
          var profile=Object.assign({id:session.user.id,role:'user'},pr.data||{});
          if(W.AC_AUTH_GUARD) W.AC_AUTH_GUARD.redirectByRole(profile.role);
          else if(W.showScreen) W.showScreen('dashboard');
        });
      } else {
        if(W.showScreen) W.showScreen('portal_signin');
      }
    }).catch(function(){ if(W.showScreen) W.showScreen('portal_signin'); });
  }

  document.addEventListener('keydown',function(e){
    if(e.key!=='Escape') return;
    var a=document.querySelector('.screen.active');
    if(a&&['portal_admin','portal_enterprise','admin_bootstrap'].includes(a.id)){
      if(W.showScreen) W.showScreen('portal_signin');
    }
  });

  if(document.readyState==='loading'){
    document.addEventListener('DOMContentLoaded',function(){setTimeout(boot,200);},{once:true});
  } else {
    setTimeout(boot,200);
  }

  console.log('[portal.js v26] Loaded ✓');

}(window));
