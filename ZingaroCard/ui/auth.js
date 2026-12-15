function normaliseSession(d){return {...d,expires_at:d.expires_at||Math.floor(Date.now()/1000)+(d.expires_in||3600)};}
function authError(d,fallback){
 if(d.error_code==='invalid_credentials'||d.code==='invalid_credentials'||/invalid login credentials/i.test(d.msg||d.error_description||''))return 'The email or password was not accepted. Check the email and use Forgot password to reset this account’s password.';
 return d.msg||d.error_description||d.message||fallback;
}
async function authCall(path,body,method='POST',token){
 const r=await fetch(config.url+'/auth/v1/'+path,{method,headers:{apikey:config.key,'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},...(body?{body:JSON.stringify(body)}:{})});
 const d=await r.json().catch(()=>({}));if(!r.ok)throw Error(authError(d,'Authentication failed.'));return d;
}
function recoveryRequest(email=''){
 $('#content').innerHTML=`<div class="panel section" style="max-width:560px;margin:auto"><h1>Reset your password</h1><p>Enter your account email to receive a reset link.</p><form id="recover-form">${field('Email','email',email.trim(),'email',true)}<p id="recover-message" role="status"></p><button class="btn primary" id="send-reset">Send reset link</button><button class="btn ghost" type="button" id="back-login">Back to sign in</button></form></div>`;
 $('#back-login').onclick=()=>login();
 $('#recover-form').onsubmit=async e=>{e.preventDefault();$('#send-reset').disabled=true;try{await authCall('recover?redirect_to='+encodeURIComponent(location.origin+'/?recovery=1'),{email:new FormData(e.target).get('email').trim()});$('#recover-message').textContent='If this email has an account, a password reset link will arrive shortly. Check your spam folder too.';}catch(err){$('#recover-message').textContent=err.message;}finally{$('#send-reset').disabled=false;}};
}
async function handleRecovery(){
 const hash=new URLSearchParams(location.hash.slice(1)),query=new URLSearchParams(location.search);
 if(hash.get('error')||hash.get('error_description')){history.replaceState(null,'',location.pathname);sessionStorage.removeItem('zingaro-recovery');login(hash.get('error_description')||'The reset link has expired. Request another link.');return true;}
 const recovery=hash.get('type')==='recovery'||query.get('recovery')==='1';
 if(recovery&&hash.get('access_token')){
  const recovered=normaliseSession({access_token:hash.get('access_token'),refresh_token:hash.get('refresh_token'),expires_in:Number(hash.get('expires_in')||3600)});
  history.replaceState(null,'',location.pathname);session=null;sessionStorage.removeItem('fieldnote-session');
  sessionStorage.setItem('zingaro-recovery',JSON.stringify(recovered));
 }
 let saved;try{saved=JSON.parse(sessionStorage.getItem('zingaro-recovery')||'null');}catch{sessionStorage.removeItem('zingaro-recovery');}
 if(!saved){if(recovery){history.replaceState(null,'',location.pathname);login('Open the complete reset link from your email, or request a new link.');return true;}return false;}
 try{
  if(saved.expires_at<Date.now()/1000+60){if(!saved.refresh_token)throw Error('Reset link expired.');saved=normaliseSession(await authCall('token?grant_type=refresh_token',{refresh_token:saved.refresh_token}));sessionStorage.setItem('zingaro-recovery',JSON.stringify(saved));}
  await authCall('user',null,'GET',saved.access_token);
 }catch{sessionStorage.removeItem('zingaro-recovery');login('The reset link has expired. Use Forgot password to request another.');return true;}
 renderPasswordReset(saved);return true;
}
function renderPasswordReset(recovered){
 $('#content').innerHTML=`<div class="panel section" style="max-width:560px;margin:auto"><h1>Choose a new password</h1><form id="reset-form"><label class="field">New password<input id="new-password" type="password" autocomplete="new-password" minlength="8" required></label><label class="field">Confirm new password<input id="confirm-password" type="password" autocomplete="new-password" minlength="8" required></label><p id="reset-message" role="status"></p><button class="btn primary" id="save-password">Save password</button><button type="button" class="btn ghost" id="cancel-reset">Cancel</button></form></div>`;
 $('#cancel-reset').onclick=()=>{sessionStorage.removeItem('zingaro-recovery');login();};
 $('#reset-form').onsubmit=async e=>{e.preventDefault();if($('#new-password').value!==$('#confirm-password').value){$('#reset-message').textContent='The passwords do not match.';return;}$('#save-password').disabled=true;
 try{await authCall('user',{password:$('#new-password').value},'PUT',recovered.access_token);sessionStorage.removeItem('zingaro-recovery');sessionStorage.removeItem('fieldnote-session');session=null;login('Password updated. Sign in with your new password.');}
 catch(err){$('#reset-message').textContent=err.message;$('#save-password').disabled=false;}};
}
