import {makeDevice,pinHash,b64,bytes,openEnvelope,importPublisher} from './crypto.mjs';
import {PUBLISHER,ENROLLMENT} from './config.mjs';
const view=document.querySelector('#view'),notice=document.querySelector('#notice'),exit=document.querySelector('#exit');
let db,device,locked=true,busy=false,generation=0,publisher,activeFetch;
const msg=s=>notice.textContent=s;
const dbOpen=()=>new Promise((resolve,reject)=>{
 const req=indexedDB.open('hamyar-zero-pilot-v1',1);
 req.onupgradeneeded=()=>req.result.createObjectStore('local');
 req.onsuccess=()=>{req.result.onversionchange=()=>req.result.close();resolve(req.result)};
 req.onerror=()=>reject(req.error);req.onblocked=()=>reject(Error('storage blocked'));
});
function read(key){return new Promise((ok,no)=>{const tx=db.transaction('local'),r=tx.objectStore('local').get(key);r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)})}
function write(key,value){return new Promise((ok,no)=>{const tx=db.transaction('local','readwrite');tx.objectStore('local').put(value,key);tx.oncomplete=ok;tx.onabort=()=>no(tx.error)})}
function clearDevice(){return new Promise((ok,no)=>{const tx=db.transaction('local','readwrite');tx.objectStore('local').delete('device');tx.objectStore('local').delete('envelope');tx.oncomplete=ok;tx.onabort=()=>no(tx.error)})}
function enrollment(){return JSON.stringify({v:device.proof?2:1,store:device.store,id:device.id,spki:device.spki,...(device.proof?{proof:device.proof}:{})})}
async function run(fn){
 if(busy)return;busy=true;msg('در حال بررسی…');
 const controls=[...view.querySelectorAll('button')];controls.forEach(b=>b.disabled=true);view.setAttribute('aria-busy','true');
 try{await fn()}catch(e){msg(e.message||'عملیات انجام نشد.')}finally{busy=false;controls.forEach(b=>b.disabled=false);view.setAttribute('aria-busy','false')}
}
const latin=s=>String(s??'').replace(/[۰-۹]/g,c=>String('۰۱۲۳۴۵۶۷۸۹'.indexOf(c))).replace(/[٠-٩]/g,c=>String('٠١٢٣٤٥٦٧٨٩'.indexOf(c)));
const storeCode=s=>latin(s).trim().toUpperCase();
const validCode=s=>/^FM?[0-9]{1,12}$/.test(s);
const validPin=s=>/^[0-9]{6}$/.test(s);
function authScreen(html){
 document.body.classList.add('auth-mode');
 view.innerHTML=html;
}
function credentialForm(){
 const existing=Boolean(device);
 authScreen('<section class="auth-card"><div class="auth-brand"><img src="./192.png" width="56" height="56" alt=""><div><h2>ورود به همیار</h2><p>پنل عامل فرانچایز دیلی مارکت</p></div></div>'+
  '<form id="login-form" novalidate><label for="store-code">کد فروشگاه</label><input id="store-code" name="store" dir="ltr" autocomplete="username" autocapitalize="characters" spellcheck="false" maxlength="14" placeholder="F10002" required>'+
  '<label for="store-pin">رمز عبور</label><div class="pin-field"><input id="store-pin" name="pin" inputmode="numeric" dir="ltr" autocomplete="current-password" maxlength="6" type="password" placeholder="رمز شش‌رقمی" required><button type="button" class="pin-toggle" aria-label="نمایش رمز عبور" aria-pressed="false">نمایش</button></div>'+
  '<button class="auth-submit primary" type="submit">ورود به سامانه <span aria-hidden="true">←</span></button></form>'+
  '<div class="auth-hint"><span class="auth-dot" aria-hidden="true"></span><span>'+ (existing?'این مرورگر قبلاً برای یک فروشگاه ثبت شده است.':'برای ورود اول، کد و رمز دریافتی از مدیر همیار را وارد کنید.')+'</span></div>'+
  (existing?'<div class="auth-links"><button type="button" id="registration">درخواست تأیید دستگاه</button><button type="button" id="reset-device">ثبت مجدد دستگاه</button></div>':'')+
  '<p class="auth-support">رمز عبور را از مدیر همیار دریافت کنید.</p></section>');
 const code=view.querySelector('#store-code'),pin=view.querySelector('#store-pin'),form=view.querySelector('#login-form'),toggle=view.querySelector('.pin-toggle');
 if(existing)code.value=device.store;
 code.addEventListener('input',()=>{code.value=storeCode(code.value)});
 pin.addEventListener('input',()=>{pin.value=latin(pin.value).replace(/[^0-9]/g,'').slice(0,6)});
 toggle.onclick=()=>{const show=pin.type==='password';pin.type=show?'text':'password';toggle.textContent=show?'پنهان':'نمایش';toggle.setAttribute('aria-pressed',String(show));toggle.setAttribute('aria-label',show?'پنهان کردن رمز عبور':'نمایش رمز عبور')};
 if(existing){
  view.querySelector('#registration').onclick=()=>run(async()=>{
   if(!validPin(pin.value)||await pinHash(pin.value,device.salt)!==device.localPin)throw Error('برای مشاهده درخواست، رمز فعلی را وارد کنید.');
   displayEnrollment();
  });
  view.querySelector('#reset-device').onclick=()=>run(async()=>{
   const value=latin(pin.value);
   if(!validPin(value)||await pinHash(value,device.salt)!==device.localPin)throw Error('ابتدا رمز فعلی دستگاه را وارد کنید.');
   if(!confirm('ثبت و گزارش ذخیره‌شده این مرورگر حذف می‌شود و تأیید مجدد مدیر لازم است. ادامه می‌دهید؟')){msg('');return}
   await clearDevice();device=null;lock();
  });
 }
 form.onsubmit=e=>{e.preventDefault();const store=storeCode(code.value),value=latin(pin.value);
  run(async()=>{
   if(!validCode(store)){code.focus();throw Error('کد فروشگاه معتبر نیست؛ مانند F10002 یا FM10002.')}
   if(!validPin(value)){pin.focus();throw Error('رمز عبور باید دقیقاً شش رقم باشد.')}
   if(device){
    if(store!==device.store)throw Error('این مرورگر برای فروشگاه دیگری ثبت شده است. برای تغییر، از گزینه ثبت مجدد دستگاه استفاده کنید.');
    if(await pinHash(value,device.salt)!==device.localPin){pin.value='';pin.focus();throw Error('کد فروشگاه یا رمز عبور صحیح نیست.')}
    pin.value='';await unlockReport();
   }else{
    if(!['F9901','FM9902'].includes(store)&&!ENROLLMENT)throw Error('نسخه جدید ثبت حساب هنوز منتشر نشده است.');
    const d=await makeDevice(),salt=b64(crypto.getRandomValues(new Uint8Array(16)));
    let proof=null;
    if(!['F9901','FM9902'].includes(store)){
     const k=await crypto.subtle.importKey('spki',bytes(ENROLLMENT),{name:'RSA-OAEP',hash:'SHA-256'},false,['encrypt']);
     proof=b64(await crypto.subtle.encrypt({name:'RSA-OAEP'},k,new TextEncoder().encode(JSON.stringify({store,id:d.id,pin:value}))));
    }
    const candidate={...d,store,salt,localPin:await pinHash(value,salt),proof};
    await write('device',candidate);device=candidate;pin.value='';displayEnrollment();
   }
  });
 };
}
function displayEnrollment(){
 authScreen('<section class="auth-card"><div class="auth-state-icon" aria-hidden="true">✓</div><h2>در انتظار تأیید دستگاه</h2><p class="auth-sub">کد فروشگاه: <b id="pending-code" dir="ltr"></b></p><p>درخواست ثبت را برای مدیر همیار ارسال کنید. پس از تأیید و انتشار گزارش، می‌توانید وارد سامانه شوید.</p><button class="primary auth-submit" id="copy">کپی درخواست ثبت</button><button class="auth-secondary" id="save-request">ذخیره فایل درخواست</button><details class="auth-details"><summary>مشاهده متن درخواست</summary><textarea class="zero-enroll" readonly aria-label="درخواست ثبت دستگاه"></textarea></details><button class="auth-secondary" id="ready">بازگشت به صفحه ورود</button><p class="zero-help">رمز را به صورت متن ارسال نکنید. این درخواست شامل کلید عمومی دستگاه و اثبات رمزگذاری‌شده رمز اولیه است.</p></section>');
 view.querySelector('#pending-code').textContent=device.store;
 view.querySelector('textarea').value=enrollment();
 view.querySelector('#copy').onclick=async()=>{try{await navigator.clipboard.writeText(enrollment());msg('درخواست کپی شد.')}catch{view.querySelector('details').open=true;view.querySelector('textarea').select();msg('متن انتخاب‌شده را کپی کنید.')}};
 view.querySelector('#save-request').onclick=()=>{const url=URL.createObjectURL(new Blob([enrollment()],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='HAMYAR-request-'+device.store+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);msg('فایل درخواست آماده شد.')};
 view.querySelector('#ready').onclick=lock;
 msg('');
}
function lock(){
 locked=true;generation++;activeFetch?.abort();exit.hidden=true;view.replaceChildren();msg('');document.querySelector('.pilot-note').textContent='همیار · گزارش اختصاصی دستگاه';
 credentialForm();
}
async function unlockReport(){
 locked=false;exit.hidden=false;const g=++generation;
 const cached=await read('envelope');
 if(cached){
  try{const data=await openEnvelope(cached,device,publisher);if(!locked&&g===generation){render(data,'گزارش ذخیره‌شده · امکان مشاهده آفلاین');msg('');void fetchReport(g,true).catch(()=>{})};return}
  catch{ /* invalid cache is never rendered */ }
 }
 await fetchReport(g,false);
}
function render(data,status){
 if(locked)return;document.body.classList.remove('auth-mode');document.querySelector('.pilot-note').textContent=data.synthetic===false?'گزارش اختصاصی فروشگاه · رمزگذاری‌شده':'پایلوت آزمایشی · داده ساختگی';window.zeroStatus=status;window.renderReport(data);exit.hidden=false;
}
async function fetchReport(g,quiet){
 activeFetch?.abort();
 const controller=new AbortController();activeFetch=controller;const timer=setTimeout(()=>controller.abort(),15000);
 try{
  const path='./reports/'+device.id+'.json?t='+Date.now();
  const response=await fetch(path,{cache:'no-store',credentials:'omit',signal:controller.signal});
  if(response.status===404)throw Error('گزارش برای این دستگاه هنوز منتشر نشده است.');
  if(!response.ok)throw Error('دریافت گزارش ناموفق بود. اتصال را بررسی کنید.');
  const envelope=await response.json();
  if(locked||g!==generation||activeFetch!==controller)return;
  const cached=await read('envelope');
  if(cached&&envelope.revision<cached.revision)throw Error('نسخه قدیمی‌تر گزارش دریافت شد؛ گزارش فعلی حفظ می‌شود.');
  const data=await openEnvelope(envelope,device,publisher);
  if(locked||g!==generation||activeFetch!==controller)return;
  await write('envelope',envelope);
  if(locked||g!==generation||activeFetch!==controller)return;
  render(data,'آخرین گزارش منتشرشده · نسخه '+envelope.revision);msg('');
 }catch(e){
  if(locked||g!==generation||activeFetch!==controller)return;
  if(quiet){msg('گزارش ذخیره‌شده نمایش داده می‌شود؛ به‌روزرسانی آنلاین تأیید نشد.');return}
  msg(e.name==='AbortError'?'دریافت گزارش بیش از حد طول کشید. دوباره تلاش کنید.':e.message);
  if(!view.querySelector('#retry')){
   authScreen('<section class="auth-card"><h2>گزارش هنوز در دسترس نیست</h2><p>اگر دستگاه تازه ثبت شده، پس از تأیید مدیر و انتشار گزارش دوباره بررسی کنید.</p><button class="primary auth-submit" id="retry">بررسی مجدد</button><button class="auth-secondary" id="request">درخواست تأیید دستگاه</button><button class="auth-secondary" id="back-login">بازگشت به ورود</button></section>');
   view.querySelector('#back-login').onclick=lock;
   view.querySelector('#retry').onclick=()=>run(()=>fetchReport(g,false));
   view.querySelector('#request').onclick=()=>{locked=true;generation++;activeFetch?.abort();exit.hidden=true;displayEnrollment()};
  }
 }finally{clearTimeout(timer);if(activeFetch===controller)activeFetch=null}
}
window.zeroRefresh=()=>run(()=>fetchReport(generation,true));
exit.onclick=lock;
document.addEventListener('visibilitychange',()=>{if(document.hidden&&!locked)lock()});
window.addEventListener('pagehide',()=>{if(!locked)lock()});
try{
 if(!crypto.subtle||!window.isSecureContext)throw Error('سامانه را از آدرس HTTPS یا localhost باز کنید.');
 db=await dbOpen();publisher=await importPublisher(PUBLISHER);device=await read('device');lock();
 if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).catch(()=>{});
}catch(e){view.innerHTML='<section><h2>آماده‌سازی انجام نشد</h2><p>مرورگر به فضای ذخیره امن نیاز دارد.</p></section>';msg(e.message)}
