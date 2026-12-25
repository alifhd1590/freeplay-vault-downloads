<script src="https://accounts.google.com/gsi/client" async defer></script>
<script>//<![CDATA[
/* FV-AUTH  Google sign-in for Freeplay Vault.
   The ID token Google returns is sent to the account service, which verifies it
   with Google and answers with a signed session token. Only that session token
   is kept in the browser. Nothing on the public site is gated by this. */
(function(){
  var CID = '508599773191-4s9lbiq0pfnq3r5jndfahcfjcqkome6u.apps.googleusercontent.com';
  var API = 'FV_API_URL';
  var KEY = 'fvSession';
  var session = null, ready = false, gsiReady = false, asked = false, busy = false;

  var PERSON = '<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path fill="#9aa0a6" d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm0 2c-4.2 0-7 2.1-7 4.6V20h14v-1.4c0-2.5-2.8-4.6-7-4.6z"/></svg>';

  function esc(s){ return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){
    return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
  function initials(n){ n = (n || '').trim(); if(!n) return '?';
    var p = n.split(/\s+/); return (p[0].charAt(0) + (p.length > 1 ? p[p.length-1].charAt(0) : '')).toUpperCase(); }
  function store(t){ try{ if(t) localStorage.setItem(KEY, t); else localStorage.removeItem(KEY); }catch(e){} }
  function load(){ try{ return localStorage.getItem(KEY) || ''; }catch(e){ return ''; } }
  /* the developers and publish pages read this older key; keep it in step */
  function mirror(email){ try{
    if(email) sessionStorage.setItem('fv-account-email', email);
    else sessionStorage.removeItem('fv-account-email');
  }catch(e){} }

  function call(action, extra){
    var body = { action: action };
    for(var k in extra){ if(Object.prototype.hasOwnProperty.call(extra, k)) body[k] = extra[k]; }
    return fetch(API, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(body),
      redirect: 'follow',
      cache: 'no-store'
    }).then(function(r){ return r.json(); });
  }

  function paint(){
    var fvu = document.getElementById('fvu'), btn = document.getElementById('fvu-btn'),
        av = document.getElementById('fvu-av'), out = document.getElementById('fvu-out'),
        inn = document.getElementById('fvu-in'), host = document.getElementById('fv-gsi-head');

    if(!fvu) return;

    if(!host){
      host = document.createElement('div');
      host.id = 'fv-gsi-head';
      host.style.cssText = 'display:none;align-items:center';
      fvu.appendChild(host);
    }

    if(session){
      if(host) host.style.display = 'none';
      if(btn) btn.style.display = '';
      if(av){ av.textContent = initials(session.name || session.email);
              av.style.background = '#01875f'; av.style.color = '#fff'; }
      if(out && inn){
        out.hidden = true; inn.hidden = false;
        inn.innerHTML = '<div class="fvu-who">' + esc(session.name || session.email)
          + '<div style="color:#5f6368;font-size:12.5px;font-weight:500;margin-top:2px">'
          + esc(session.email) + '</div></div>'
          + '<a class="fvu-item" href="/p/profile.html">Profile</a>'
          + '<a class="fvu-item" href="/p/my-games.html">My games</a>'
          + '<a class="fvu-item" href="#" id="fv-signout">Sign out</a>';
        var so = document.getElementById('fv-signout');
        if(so) so.addEventListener('click', function(e){ e.preventDefault(); e.stopPropagation(); signOut(); });
      }
    } else {
      if(host) host.style.display = 'flex';
      if(btn) btn.style.display = 'none';
      if(av){ av.textContent = ''; av.innerHTML = PERSON; av.style.background = '#fff'; }
      if(out && inn){
        inn.hidden = true; out.hidden = false;
        if(!out.querySelector('.fv-gsi')){
          out.innerHTML = '<div class="fv-gsi" style="margin:4px 0 8px"></div>'
            + '<div class="fvu-note">Sign in with Google to keep your listings and see them from any device.</div>';
        }
        renderButtons();
      }
    }
    document.dispatchEvent(new CustomEvent('fv-auth', { detail: session ? { email: session.email, name: session.name, signedIn: true } : { signedIn: false } }));
  }

  function renderButtons(){
    if(!gsiReady) return;
    var slots = document.querySelectorAll('.fv-gsi');
    for(var i = 0; i < slots.length; i++){
      if(slots[i].getAttribute('data-rendered') === '1') continue;
      try{
        google.accounts.id.renderButton(slots[i], { theme:'outline', size:'large', text:'signin_with', shape:'pill', logo_alignment:'left' });
        slots[i].setAttribute('data-rendered', '1');
      }catch(e){}
    }
  }

  function loadGis(cb){
    if(window.google && google.accounts && google.accounts.id){ cb(); return; }
    if(asked){ setTimeout(function(){ loadGis(cb); }, 250); return; }
    asked = true;
    var s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client'; s.async = true; s.defer = true;
    s.onload = cb;
    document.head.appendChild(s);
  }

  function initGis(){
    if(gsiReady || !window.google || !google.accounts || !google.accounts.id) return;
    google.accounts.id.initialize({
      client_id: CID,
      ux_mode: 'popup',
      hl: 'en',
      auto_select: false,
      callback: function(r){
        if(!r || !r.credential || busy) return;
        busy = true;
        call('signin', { id_token: r.credential }).then(function(d){
          busy = false;
          if(!d || !d.ok){ paint(); return; }
          session = { email: d.email, name: d.name || d.email, picture: d.picture || '' };
          store(d.token);
          mirror(d.email);
          paint();
        }).catch(function(){ busy = false; paint(); });
      }
    });
    try{ google.accounts.id.disableAutoSelect(); }catch(e){}
    gsiReady = true;
    renderButtons();
  }

  function restore(){
    var t = load();
    if(!t){ ready = true; paint(); return; }
    call('session', { token: t }).then(function(d){
      ready = true;
      if(d && d.ok){
        session = { email: d.email, name: d.name || d.email, picture: d.picture || '' };
        if(d.token) store(d.token);
        mirror(d.email);
      } else {
        session = null; store('');
      }
      paint();
    }).catch(function(){
      /* the service is unreachable: show signed out rather than a stale name */
      ready = true; session = null; mirror(''); paint();
    });
  }

  function signOut(){
    session = null; store(''); mirror('');
    try{ google.accounts.id.disableAutoSelect(); }catch(e){}
    paint();
  }

  window.FV = {
    get session(){ return session; },
    ready: function(cb){ if(ready) cb(session); else document.addEventListener('fv-auth', function(){ if(ready) cb(session); }); },
    api: call,
    signOut: signOut
  };

  function boot(){
    restore();
    setTimeout(function(){ loadGis(initGis); }, 300);
  }
  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
//]]></script>
