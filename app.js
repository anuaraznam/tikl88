'use strict';
const $=id=>document.getElementById(id);
function read(key){try{const value=JSON.parse(localStorage.getItem(key)||'[]');return Array.isArray(value)?value:[]}catch{return []}}
function save(key,value){try{localStorage.setItem(key,JSON.stringify(value));return true}catch{return false}}
const marks=read('alumni-marks-v1').filter(x=>typeof x==='string').slice(-50);
function render(){const board=$('wall-board');board.querySelectorAll('.visitor').forEach(n=>n.remove());marks.forEach(name=>{const el=document.createElement('span');el.className='visitor mark';el.textContent=name+' was here';board.append(el)})}
render();$('wall-form').addEventListener('submit',e=>{e.preventDefault();const name=$('nickname').value.trim();if(!name){alert('Please enter a nickname first.');return}if(name.length>30){alert('Nickname must be 30 characters or fewer.');return}marks.push(name);if(marks.length>50)marks.shift();if(!save('alumni-marks-v1',marks))alert('Browser storage unavailable; mark is temporary.');render();e.target.reset()});
$('order-form').addEventListener('submit',e=>{e.preventDefault();const size=$('size').value,quantity=Number($('qty').value);if(!size){alert('Please choose a size first.');return}if(!Number.isInteger(quantity)||quantity<1||quantity>10){alert('Quantity must be a whole number between 1 and 10.');return}const orders=read('alumni-test-orders-v1');orders.push({size,quantity,createdAt:new Date().toISOString()});$('order-status').textContent=save('alumni-test-orders-v1',orders.slice(-100))?'Test preorder saved on this device. No real order placed.':'Unable to save test preorder in this browser.'});

const unitPrice=()=>['XXL','3XL','4XL'].includes($('size').value)?8869:6988;
const money=cents=>'RM'+(cents/100).toFixed(2);
function updatePrice(){const q=Number($('qty').value);$('price').textContent=money(unitPrice());$('total').textContent=Number.isInteger(q)&&q>=1&&q<=10?money(unitPrice()*q):'—';}
$('size').addEventListener('change',updatePrice);$('qty').addEventListener('input',updatePrice);updatePrice();
document.querySelectorAll('[data-view]').forEach(button=>button.addEventListener('click',()=>{const image=$('gallery');image.src=button.dataset.view;image.alt=button.dataset.alt;$('zoom').href=button.dataset.view;document.querySelectorAll('[data-view]').forEach(b=>b.setAttribute('aria-pressed',String(b===button)));}));
document.querySelector('[data-view]').setAttribute('aria-pressed','true');document.querySelector('[data-view="back.webp"]').setAttribute('aria-pressed','false');

// TiKL88 authentication: Supabase Auth only. Existing wall/order demo storage remains unchanged.
(function initTiKL88Auth(){
  const SUPABASE_URL='https://iqvtwzbfacgsibjmticm.supabase.co';
  const SUPABASE_PUBLISHABLE_KEY='sb_publishable__N0EAif21vEujP2MAf2aDw_XJhW1l9l';
  const header=document.querySelector('header');
  const panel=document.createElement('section');
  panel.id='account';
  panel.className='account-section';
  panel.innerHTML=`
    <div class="account-card">
      <div class="account-heading"><div><p class="tag">MEMBER ACCESS</p><h2>Your TiKL88 account</h2><p class="account-copy">Create an account or sign in to continue.</p></div><p id="auth-session" class="auth-session" aria-live="polite">Checking session…</p></div>
      <div id="auth-forms" class="auth-forms">
        <form id="signup-form" class="auth-form">
          <h3>Create account</h3>
          <label for="signup-nickname">Nickname</label><input id="signup-nickname" name="nickname" maxlength="30" autocomplete="nickname" required placeholder="Your alumni nickname">
          <label for="signup-email">Email</label><input id="signup-email" name="email" type="email" autocomplete="email" required placeholder="you@example.com">
          <label for="signup-password">Password</label><input id="signup-password" name="password" type="password" minlength="8" autocomplete="new-password" required placeholder="At least 8 characters">
          <button type="submit">Create account</button>
        </form>
        <form id="signin-form" class="auth-form">
          <h3>Welcome back</h3>
          <label for="signin-email">Email</label><input id="signin-email" name="email" type="email" autocomplete="email" required placeholder="you@example.com">
          <label for="signin-password">Password</label><input id="signin-password" name="password" type="password" autocomplete="current-password" required placeholder="Your password">
          <button type="submit">Sign in</button>
        </form>
      </div>
      <div id="auth-account" class="auth-account" hidden><p id="auth-user"></p><button id="signout-button" type="button">Sign out</button></div>
      <p id="auth-message" class="auth-message" role="status" aria-live="polite"></p>
    </div>`;
  header.insertAdjacentElement('afterend',panel);

  const message=$('auth-message');
  const status=$('auth-session');
  const forms=$('auth-forms');
  const account=$('auth-account');
  const say=(text,isError=false)=>{message.textContent=text;message.dataset.state=isError?'error':'success';};
  const renderSession=session=>{
    const user=session&&session.user;
    status.textContent=user?'Signed in':'Not signed in';
    forms.hidden=!!user;
    account.hidden=!user;
    if(user){
      const nickname=user.user_metadata&&user.user_metadata.nickname;
      $('auth-user').textContent='Signed in as '+(nickname?nickname+' · ':'')+user.email;
    }
  };

  if(!window.supabase||typeof window.supabase.createClient!=='function'){
    status.textContent='Authentication library unavailable';
    say('Supabase client library did not load. Check your internet connection and refresh.',true);
    return;
  }
  const client=window.supabase.createClient(SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY,{
    auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}
  });
  window.tikl88Supabase=client;

  $('signup-form').addEventListener('submit',async event=>{
    event.preventDefault();
    const form=event.currentTarget;
    const nickname=$('signup-nickname').value.trim();
    const email=$('signup-email').value.trim();
    const password=$('signup-password').value;
    if(nickname.length<2||nickname.length>30){say('Nickname must be between 2 and 30 characters.',true);return;}
    const button=form.querySelector('button');
    button.disabled=true;say('Creating your account…');
    try{
      const {data,error}=await client.auth.signUp({email,password,options:{data:{nickname}}});
      if(error)throw error;
      if(data.session){
        renderSession(data.session);
        say('Account created and signed in.');
        form.reset();
      }else{
        say('Account created. Check your email for the confirmation link, then sign in.');
      }
    }catch(error){say(error.message||'Unable to create account.',true);}
    finally{button.disabled=false;}
  });

  $('signin-form').addEventListener('submit',async event=>{
    event.preventDefault();
    const form=event.currentTarget;
    const email=$('signin-email').value.trim();
    const password=$('signin-password').value;
    const button=form.querySelector('button');
    button.disabled=true;say('Signing in…');
    try{
      const {data,error}=await client.auth.signInWithPassword({email,password});
      if(error)throw error;
      renderSession(data.session);
      say('You are signed in.');
      form.reset();
    }catch(error){say(error.message||'Unable to sign in.',true);}
    finally{button.disabled=false;}
  });

  $('signout-button').addEventListener('click',async()=>{
    const button=$('signout-button');button.disabled=true;say('Signing out…');
    try{
      const {error}=await client.auth.signOut();
      if(error)throw error;
      renderSession(null);say('You have signed out.');
    }catch(error){say(error.message||'Unable to sign out.',true);}
    finally{button.disabled=false;}
  });

  client.auth.onAuthStateChange((_event,session)=>renderSession(session));
  client.auth.getSession().then(({data,error})=>{
    if(error)throw error;
    renderSession(data.session);
  }).catch(error=>say(error.message||'Could not restore your session.',true));
})();
