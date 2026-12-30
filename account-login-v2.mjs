import {renderFees} from './fee-view.mjs';
window.renderFees=renderFees;
import {importPublisher,accessId,accessKey,openAccessEnvelope} from './account-crypto.mjs';
import {PUBLISHER} from './account-config.mjs';
const view=document.querySelector('#view'),notice=document.querySelector('#notice'),exit=document.querySelector('#exit');
let db,locked=true,busy=false,generation=0,publisher,activeFetch,savedLink,pendingLink,sessionLink,sessionKey;
function captureLink(){
 const m=location.hash.match(/^#access=(FM?[0-9]{1,12})\.([a-f0-9]{64})$/);
 if(!m)return false;
 pendingLink={store:m[1],secret:m[2]};history.replaceState(null,'',location.pathname+location.search);return true;
}
captureLink();
const msg=s=>notice.textContent=s;
const dbOpen=()=>new Promise((resolve,reject)=>{
 const req=indexedDB.open('hamyar-zero-pilot-v1',1);
 req.onupgradeneeded=()=>req.result.createObjectStore('local');
 req.onsuccess=()=>{req.result.onversionchange=()=>req.result.close();resolve(req.result)};
 req.onerror=()=>reject(req.error);req.onblocked=()=>reject(Error('storage blocked'));
});
function read(key){return new Promise((ok,no)=>{const tx=db.transaction('local'),r=tx.objectStore('local').get(key);r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)})}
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
 const selected=pendingLink||savedLink;
 authScreen('<section class="auth-card"><div class="auth-brand"><img src="./192.png" width="56" height="56" alt=""><div><h2>ورود به دستیار فرانچایز</h2><p>پنل عامل فرانچایز دیلی مارکت</p></div></div>'+
  '<form id="login-form" novalidate><label for="store-code">نام کاربری / کد فروشگاه</label><input id="store-code" name="store" dir="ltr" autocomplete="username" autocapitalize="characters" spellcheck="false" maxlength="14" placeholder="F10002" required>'+
  '<label for="store-pin">رمز عبور</label><div class="pin-field"><input id="store-pin" name="pin" inputmode="numeric" dir="ltr" autocomplete="current-password" maxlength="6" type="password" placeholder="رمز شش‌رقمی" required><button type="button" class="pin-toggle" aria-label="نمایش رمز عبور" aria-pressed="false">نمایش</button></div>'+
  '<button class="auth-submit primary" type="submit">ورود به سامانه <span aria-hidden="true">←</span></button></form>'+
  '<p class="auth-support">برای ورود به حساب دیگر، لینک خصوصی همان حساب را باز کنید.</p><details class="auth-details"><summary>وارد کردن لینک خصوصی</summary><label for="private-link">لینک دریافتی از مدیر</label><input id="private-link" type="password" dir="ltr" autocomplete="off" spellcheck="false" placeholder="لینک خصوصی فروشگاه"><button class="auth-secondary" id="use-link" type="button">استفاده از لینک</button></details></section>');
 const code=view.querySelector('#store-code'),pin=view.querySelector('#store-pin'),form=view.querySelector('#login-form'),toggle=view.querySelector('.pin-toggle');
 if(selected)code.value=selected.store;
 code.addEventListener('input',()=>{code.value=storeCode(code.value)});
 pin.addEventListener('input',()=>{pin.value=latin(pin.value).replace(/[^0-9]/g,'').slice(0,6)});
 toggle.onclick=()=>{const show=pin.type==='password';pin.type=show?'text':'password';toggle.textContent=show?'پنهان':'نمایش';toggle.setAttribute('aria-pressed',String(show));toggle.setAttribute('aria-label',show?'پنهان کردن رمز عبور':'نمایش رمز عبور')};
 view.querySelector('#use-link').onclick=()=>run(async()=>{
  const input=view.querySelector('#private-link');let url;
  try{url=new URL(input.value.trim(),location.href)}catch{throw Error('لینک خصوصی معتبر نیست.')}
  const m=url.hash.match(/^#access=(FM?[0-9]{1,12})\.([a-f0-9]{64})$/);
  if(!m||url.origin!==location.origin||url.pathname.replace(/index\.html$/,'').replace(/\/$/,'')!==location.pathname.replace(/index\.html$/,'').replace(/\/$/,''))throw Error('لینک خصوصی این سامانه معتبر نیست.');
  pendingLink={store:m[1],secret:m[2]};input.value='';credentialForm();msg('لینک آماده است؛ رمز عبور را وارد کنید.');
 });
 form.onsubmit=e=>{e.preventDefault();const store=storeCode(code.value),value=latin(pin.value);
  run(async()=>{
   if(!validCode(store)){code.focus();throw Error('کد فروشگاه معتبر نیست؛ مانند F10002 یا FM10002.')}
   if(!validPin(value)){pin.focus();throw Error('رمز عبور باید دقیقاً شش رقم باشد.')}
   // A private link is an account capability, never a browser binding.
   if(pendingLink&&pendingLink.store!==store)throw Error('لینک خصوصی همین فروشگاه را باز کنید؛ این لینک برای حساب دیگری است.');
   const g=generation;const chosen=pendingLink||await read('link:'+store)||(savedLink?.store===store?savedLink:null);
   if(g!==generation)return;
   if(!chosen)throw Error('لینک خصوصی همین فروشگاه را باز کنید یا در بخش وارد کردن لینک خصوصی قرار دهید.');
   pin.value='';await unlockLink(chosen,value);
  });
 };
}
function lock(){
 locked=true;generation++;activeFetch?.abort();sessionLink=null;sessionKey=null;exit.hidden=true;view.replaceChildren();msg('');document.querySelector('.pilot-note').textContent='دستیار فرانچایز · گزارش اختصاصی فروشگاه';
 credentialForm();
}
// Save only after successful authenticated decryption, in one transaction.
function saveLink(link,envelope){
 return new Promise((ok,no)=>{const tx=db.transaction('local','readwrite'),os=tx.objectStore('local');os.put(link,'account-link');os.put(link,'link:'+link.store);os.put(envelope,'report:'+link.id);tx.oncomplete=ok;tx.onabort=()=>no(tx.error);tx.onerror=()=>no(tx.error)});
}
async function requestLinkEnvelope(id,controller){
 const r=await fetch('./reports/'+id+'.json?t='+Date.now(),{cache:'no-store',credentials:'omit',signal:controller.signal});
 if(r.status===404)throw Error('این حساب هنوز منتشر نشده یا غیرفعال است. پس از انتشار دوباره تلاش کنید.');
 if(!r.ok)throw Error('ارتباط با سامانه برقرار نشد.');
 return r.json();
}
function renderLink(data,status){
 if(locked)return;
 if(data.accessOnly===true){
  authScreen('<section class="auth-card"><div class="auth-state-icon" aria-hidden="true">✓</div><h2>ورود موفق</h2><p class="auth-sub">حساب فعال · <b id="active-code" dir="ltr"></b></p><p id="access-info"></p><button class="primary auth-submit" id="check-report">بررسی گزارش جدید</button><button class="auth-secondary" id="back-login">خروج</button></section>');
  view.querySelector('#active-code').textContent=sessionLink.store;
  view.querySelector('#access-info').textContent=data.reason==='no_data'?'هنوز داده معتبر فروشگاه آماده نشده است.':'حساب فعال است؛ گزارش فروش پس از تأیید مرحله انتشار در دسترس خواهد بود.';
  view.querySelector('#check-report').onclick=()=>run(()=>refreshLink(generation));
  view.querySelector('#back-login').onclick=lock;
  exit.hidden=false;return;
 }
 render(data,status);
}
async function unlockLink(link,pin){
 const g=++generation,id=await accessId(link.secret),key=await accessKey(link.secret,link.store,pin);
 if(g!==generation)return;
 const candidate={store:link.store,secret:link.secret,id};
 const cached=await read('report:'+id)||await read('account-envelope');
 if(cached?.id===id){
  let data;
  try{data=await openAccessEnvelope(cached,id,link.store,key,publisher)}catch{throw Error('رمز عبور یا لینک خصوصی صحیح نیست؛ در صورت تغییر لینک، دوباره لینک جدید را باز کنید.')}
  if(g!==generation)return;
  await saveLink(candidate,cached);if(g!==generation)return;
  savedLink=candidate;pendingLink=null;sessionLink=candidate;sessionKey=key;locked=false;exit.hidden=false;renderLink(data,'گزارش ذخیره‌شده · امکان مشاهده آفلاین');msg('');
  void refreshLink(g,true);return;
 }
 activeFetch?.abort();const controller=new AbortController();activeFetch=controller;const timer=setTimeout(()=>controller.abort(),15000);
 try{
  const envelope=await requestLinkEnvelope(id,controller);
  let data;try{data=await openAccessEnvelope(envelope,id,link.store,key,publisher)}catch{throw Error('رمز عبور یا لینک خصوصی صحیح نیست.')}
  if(g!==generation||activeFetch!==controller)return;
  await saveLink(candidate,envelope);
  if(g!==generation||activeFetch!==controller)return;
  savedLink=candidate;pendingLink=null;sessionLink=candidate;sessionKey=key;locked=false;exit.hidden=false;renderLink(data,'آخرین گزارش منتشرشده · نسخه '+envelope.revision);msg('');
 }finally{clearTimeout(timer);if(activeFetch===controller)activeFetch=null}
}
async function refreshLink(g,quiet=false){
 if(locked||!sessionLink||!sessionKey)return;
 const link=sessionLink,key=sessionKey;activeFetch?.abort();const controller=new AbortController();activeFetch=controller;const timer=setTimeout(()=>controller.abort(),15000);
 try{
  const envelope=await requestLinkEnvelope(link.id,controller);
  if(locked||g!==generation||activeFetch!==controller)return;
  const cached=await read('report:'+link.id)||await read('account-envelope');
  if(cached?.id===link.id&&envelope.revision<cached.revision)throw Error('نسخه قدیمی‌تر است.');
  const data=await openAccessEnvelope(envelope,link.id,link.store,key,publisher);
  if(locked||g!==generation||activeFetch!==controller)return;
  await saveLink(link,envelope);
  if(locked||g!==generation||activeFetch!==controller)return;
  renderLink(data,'آخرین گزارش منتشرشده · نسخه '+envelope.revision);msg('');
 }catch(e){if(!locked&&g===generation&&activeFetch===controller)msg(quiet?'نسخه ذخیره‌شده نمایش داده می‌شود؛ به‌روزرسانی آنلاین تأیید نشد.':e.message||'دریافت ناموفق بود.')}
 finally{clearTimeout(timer);if(activeFetch===controller)activeFetch=null}
}
function render(data,status){
 if(locked)return;document.body.classList.remove('auth-mode');document.querySelector('.pilot-note').textContent=data.synthetic===false?'گزارش اختصاصی فروشگاه · رمزگذاری‌شده':'پایلوت آزمایشی · داده ساختگی';window.zeroStatus=status;window.renderReport(data);exit.hidden=false;
}
window.zeroRefresh=()=>run(()=>refreshLink(generation));
exit.onclick=lock;
// A tab switch or backgrounding is not a logout. Keys remain only in this page's memory.
window.addEventListener('hashchange',()=>{if(captureLink()&&db)lock()});
try{
 if(!crypto.subtle||!window.isSecureContext)throw Error('سامانه را از آدرس HTTPS یا localhost باز کنید.');
 db=await dbOpen();publisher=await importPublisher(PUBLISHER);savedLink=await read('account-link');lock();
 if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).catch(()=>{});
}catch(e){view.innerHTML='<section><h2>آماده‌سازی انجام نشد</h2><p>مرورگر به فضای ذخیره امن نیاز دارد.</p></section>';msg(e.message)}
