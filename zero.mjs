import {makeDevice,pinHash,b64,openEnvelope,importPublisher} from './crypto.mjs';
import {PUBLISHER} from './config.mjs';
const view=document.querySelector('#view'),notice=document.querySelector('#notice'),exit=document.querySelector('#exit');
let db,device,locked=true,busy=false,generation=0,publisher;
const msg=s=>notice.textContent=s;
const dbOpen=()=>new Promise((resolve,reject)=>{
 const req=indexedDB.open('hamyar-zero-pilot-v1',1);
 req.onupgradeneeded=()=>req.result.createObjectStore('local');
 req.onsuccess=()=>{req.result.onversionchange=()=>req.result.close();resolve(req.result)};
 req.onerror=()=>reject(req.error);req.onblocked=()=>reject(Error('storage blocked'));
});
function read(key){return new Promise((ok,no)=>{const tx=db.transaction('local'),r=tx.objectStore('local').get(key);r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)})}
function write(key,value){return new Promise((ok,no)=>{const tx=db.transaction('local','readwrite');tx.objectStore('local').put(value,key);tx.oncomplete=ok;tx.onabort=()=>no(tx.error)})}
function enrollment(){return JSON.stringify({v:1,store:device.store,id:device.id,spki:device.spki})}
async function run(fn){
 if(busy)return;busy=true;msg('در حال بررسی…');
 try{await fn()}catch(e){msg(e.message||'عملیات انجام نشد.')}finally{busy=false}
}
function displayEnrollment(){
 view.innerHTML='<section><h2>تأیید دستگاه</h2><p>درخواست ثبت را فقط برای مدیر همیار ارسال کنید. این اطلاعات صرفاً کلید عمومی دستگاه است.</p><textarea class="zero-enroll" readonly></textarea><button class="primary" id="copy">کپی درخواست ثبت</button><button id="ready">تأیید شدم / دریافت گزارش</button><p class="zero-help">پس از تأیید مدیر و انتشار گزارش، دکمه دریافت را بزنید.</p></section>';
 view.querySelector('textarea').value=enrollment();
 view.querySelector('#copy').onclick=async()=>{try{await navigator.clipboard.writeText(enrollment());msg('درخواست کپی شد.')}catch{view.querySelector('textarea').select();msg('متن انتخاب‌شده را کپی کنید.')}};
 view.querySelector('#ready').onclick=()=>lock();
 msg('');
}
function setup(){
 view.innerHTML='<section><h2>ثبت دستگاه</h2><form><label>کد فروشگاه (آزمایشی)<select name="store"><option value="F9901">F9901</option><option value="FM9902">FM9902</option></select></label><label>رمز محلی شش‌رقمی<input name="pin" inputmode="numeric" type="password" maxlength="6" required pattern="[0-9]{6}" autocomplete="new-password" dir="ltr"></label><label>تکرار رمز<input name="confirm" inputmode="numeric" type="password" maxlength="6" required pattern="[0-9]{6}" autocomplete="new-password" dir="ltr"></label><p class="zero-help">رمز برای قفل محلی است؛ تأیید دستگاه و کلید رمزنگاری از داده محافظت می‌کند.</p><button class="primary">ساخت درخواست ثبت دستگاه</button></form></section>';
 view.querySelector('form').onsubmit=e=>{e.preventDefault();const f=new FormData(e.target);run(async()=>{
  const pin=String(f.get('pin'));if(!/^[0-9]{6}$/.test(pin)||pin!==f.get('confirm'))throw Error('رمز و تکرار آن باید یکسان و ۶ رقمی باشد.');
  const d=await makeDevice(),salt=b64(crypto.getRandomValues(new Uint8Array(16)));
  device={...d,store:String(f.get('store')),salt,localPin:await pinHash(pin,salt)};
  await write('device',device);displayEnrollment();
 })};
}
function lock(){
 locked=true;generation++;exit.hidden=true;view.replaceChildren();msg('');
 if(!device){setup();return}
 view.innerHTML='<section><h2>ورود به همیار</h2><p id="store"></p><form><label>رمز شش‌رقمی محلی<input name="pin" type="password" inputmode="numeric" required pattern="[0-9]{6}" maxlength="6" autocomplete="current-password" dir="ltr"></label><button class="primary">مشاهده گزارش</button></form><button id="registration">مشاهده درخواست ثبت دستگاه</button></section>';
 view.querySelector('#store').textContent='کد فروشگاه: '+device.store;
 view.querySelector('#registration').onclick=displayEnrollment;
 view.querySelector('form').onsubmit=e=>{e.preventDefault();const pin=String(new FormData(e.target).get('pin'));run(async()=>{
   if(!/^[0-9]{6}$/.test(pin)||await pinHash(pin,device.salt)!==device.localPin)throw Error('رمز محلی درست نیست.');
   locked=false;exit.hidden=false;const g=++generation;
   const cached=await read('envelope');
   if(cached){
     try{const data=await openEnvelope(cached,device,publisher);if(!locked&&g===generation){render(data,'گزارش ذخیره‌شده · امکان مشاهده آفلاین');msg('');void fetchReport(g,true).catch(()=>{})};return}
     catch{ /* invalid cache is never rendered */ }
   }
   await fetchReport(g,false);
 })};
}
function render(data,status){
 if(locked)return;window.zeroStatus=status;window.renderReport(data);exit.hidden=false;
}
async function fetchReport(g,quiet){
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),15000);
 try{
  const path='./reports/'+device.id+'.json?t='+Date.now();
  const response=await fetch(path,{cache:'no-store',credentials:'omit',signal:controller.signal});
  if(response.status===404)throw Error('گزارش برای این دستگاه هنوز منتشر نشده است.');
  if(!response.ok)throw Error('دریافت گزارش ناموفق بود. اتصال را بررسی کنید.');
  const envelope=await response.json();
  if(locked||g!==generation)return;
  const cached=await read('envelope');
  if(cached&&envelope.revision<cached.revision)throw Error('نسخه قدیمی‌تر گزارش دریافت شد؛ گزارش فعلی حفظ می‌شود.');
  const data=await openEnvelope(envelope,device,publisher);
  if(locked||g!==generation)return;
  await write('envelope',envelope);
  if(locked||g!==generation)return;
  render(data,'آخرین گزارش منتشرشده · نسخه '+envelope.revision);msg('');
 }catch(e){
  if(locked||g!==generation)return;
  if(quiet){msg('گزارش ذخیره‌شده نمایش داده می‌شود؛ به‌روزرسانی آنلاین تأیید نشد.');return}
  msg(e.name==='AbortError'?'دریافت گزارش بیش از حد طول کشید. دوباره تلاش کنید.':e.message);
  if(!view.querySelector('#retry')){
   view.innerHTML='<section><h2>آماده‌سازی گزارش</h2><p>اگر دستگاه تازه ثبت شده، پس از انتشار توسط مدیر دوباره بررسی کنید.</p><button class="primary" id="retry">تلاش مجدد</button><button id="request">درخواست ثبت</button></section>';
   view.querySelector('#retry').onclick=()=>run(()=>fetchReport(g,false));
   view.querySelector('#request').onclick=()=>{locked=true;generation++;exit.hidden=true;displayEnrollment()};
  }
 }finally{clearTimeout(timer)}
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
