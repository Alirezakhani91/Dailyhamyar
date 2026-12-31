import {INBOX,KEY} from './online-config.mjs';
import {extractFeeWorkbook} from './fee-xlsx.mjs';
import {months,monthOK} from './fee-schema.mjs';
const $=s=>document.getElementById(s),enc=new TextEncoder(),dec=new TextDecoder(),max=24*1024*1024;
const hex=b=>Array.from(new Uint8Array(b),v=>v.toString(16).padStart(2,'0')).join('');
const from64=s=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/').padEnd(Math.ceil(s.length/4)*4,'=')),x=>x.charCodeAt(0));
function to64(b){let s='';for(let i=0;i<b.length;i+=16384)s+=String.fromCharCode(...b.subarray(i,i+16384));return btoa(s);}
const publicUrl='https://api.github.com/repos/Alirezakhani91/Dailyhamyar/contents/upload-session.json?ref=hamyar-upload-session';
let identity=null,session=null,receipt=null,pending=null,busy=false,refreshing=false,sent=false,lastRefresh=0,localStage=null,receiptAt=0,lastStatusCheck=0,statusError=false;
const valid=(margin=15000)=>session&&Date.parse(session.expires)>Date.now()+margin;
let loginAttempt=0,loginTimer=null,waitingIdentity=null,loginChecking=false,renewPromise=null;
export async function makeIdentity(user,code){if(!/^[a-z0-9._-]{3,48}$/.test(user)||!(/^[a-zA-Z0-9_-]{43}$/.test(code)))throw Error('login');
 const raw=from64(code);if(raw.length!==32||to64(raw).replace(/=/g,'').replace(/\+/g,'-').replace(/\//g,'_')!==code)throw Error('login');
 const id=hex(await crypto.subtle.digest('SHA-256',enc.encode('HAMYAR-LOGIN-v1:'+user+':'+code))),key=await crypto.subtle.importKey('raw',raw,'AES-GCM',false,['decrypt']);raw.fill(0);return {id,key,user};}
export async function decodeSession(doc,i){
 if(doc.v!==1||!Array.isArray(doc.sessions))throw Error('service');
 const x=doc.sessions.find(x=>x.id===i.id);if(!x)throw Error('login');
 if(Date.parse(x.expires)<=Date.now()+15000||Date.parse(x.expires)>Date.now()+65*60000||!Number.isFinite(Date.parse(x.expires)))throw Error('expired');
 let p;try{p=JSON.parse(dec.decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:from64(x.iv),additionalData:enc.encode('HAMYAR-UPLOAD-v1:'+i.id+':'+x.expires)},i.key,from64(x.cipher))))}catch{throw Error('login')}
 if(p.inbox!==INBOX||p.expires!==x.expires||typeof p.token!=='string'||p.token.length<20||!Array.isArray(p.status?.processed))throw Error('service');return p;
}
async function loadSession(i){let r;try{r=await fetch(publicUrl,{headers:{Accept:'application/vnd.github+json'},cache:'no-store',signal:AbortSignal.timeout(20000)});}catch{throw Error('network')}
 if(!r.ok)throw Error('service');const x=await r.json();if(x.encoding!=='base64'||typeof x.content!=='string')throw Error('service');return decodeSession(JSON.parse(dec.decode(from64(x.content.replace(/\s/g,'')))),i);}
const errMessage=e=>({login:'نام کاربری یا کد ورود درست نیست، یا دسترسی غیرفعال شده است.',expired:'دسترسی موقت در حال تمدید است. سامانه خودکار دوباره بررسی می‌کند.',access:'GitHub دسترسی ارسال را رد کرد؛ اگر مشکل ادامه داشت مدیر باید وضعیت دسترسی را بررسی کند.',service:'سرویس ورود هنوز آماده نیست یا محدودیت GitHub رخ داده است.',network:'ارتباط اینترنت برقرار نشد. دوباره تلاش کنید.'}[e.message]||'عملیات انجام نشد. دوباره تلاش کنید.');
export async function encryptExcel(raw,jwk){
 if(raw.length<=0||raw.length>max||raw[0]!==80||raw[1]!==75||raw[2]!==3||raw[3]!==4)throw Error('xlsx');
 const att=enc.encode('ATTEST1\n'),plain=new Uint8Array(att.length+raw.length);plain.set(att);plain.set(raw,att.length);return encryptEnvelope(plain,jwk,'HMYX01');
}
export async function encryptFee(doc,jwk){const raw=enc.encode(JSON.stringify(doc));if(raw.length>1500000)throw Error('حجم اطلاعات مالی استخراج‌شده بیشتر از حد مجاز است.');return encryptEnvelope(raw,jwk,'HMYF01');}
async function encryptEnvelope(plain,jwk,kind){
 const magic=enc.encode(kind);
 const pub=await crypto.subtle.importKey('jwk',jwk,{name:'RSA-OAEP',hash:'SHA-256'},false,['encrypt']),secret=crypto.getRandomValues(new Uint8Array(32)),iv=crypto.getRandomValues(new Uint8Array(12));let wrapped,key;
 try{wrapped=new Uint8Array(await crypto.subtle.encrypt({name:'RSA-OAEP'},pub,secret));key=await crypto.subtle.importKey('raw',secret,'AES-GCM',false,['encrypt']);}finally{secret.fill(0)}
 const cipher=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:magic},key,plain)),n=new Uint8Array(2);new DataView(n.buffer).setUint16(0,wrapped.length);plain.fill(0);
 const blob=new Uint8Array(await new Blob([magic,n,wrapped,iv,cipher]).arrayBuffer()),id=hex(await crypto.subtle.digest('SHA-256',blob));return {blob,name:'day-'+id+'.hmy'};
}
function readReceipt(){try{const x=localStorage.getItem('hamyar-upload-receipt:'+identity.id);if(/^day-[a-f0-9]{64}\.hmy$/.test(x||''))return x;}catch{}return null;}
function saveReceipt(name){receipt=name;receiptAt=Date.now();try{localStorage.setItem('hamyar-upload-receipt:'+identity.id,name);localStorage.setItem('hamyar-upload-receipt-at:'+identity.id,String(receiptAt))}catch{}}
function readReceiptAt(){try{return Number(localStorage.getItem('hamyar-upload-receipt-at:'+identity.id))||0}catch{return 0}}
export function receiptProgress(name,status,at=0){
 if(!name)return null;
 if(status?.processed?.includes(name))return {step:2,state:'done',label:'کنترل کیفیت و ارسال گزارش انجام شد',value:100,detail:'گزارش به GitHub Pages ارسال شده است. نمایش نسخه جدید ممکن است چند دقیقه زمان ببرد.'};
 if(status?.rejected?.includes(name))return {step:2,state:'error',label:'فایل تأیید نشد',value:0,detail:'فایل مالی تأیید نشد. ساختار، تکرار دوره یا نسخه فایل را بررسی و دوباره ارسال کنید.'};
 if(status?.outcome==='blocked'&&(!at||Date.parse(status.at)>=at))return {step:2,state:'error',label:'نیاز به بررسی مدیر',value:0,detail:'آخرین پردازش سامانه متوقف شده است؛ نتیجه این فایل هنوز تأیید نشده است.'};
 return {step:2,state:'active',label:'در انتظار نتیجه پردازش ابری',value:null,detail:'فایل ثبت شده است. منتظر نتیجه کنترل کیفیت و ارسال گزارش هستیم؛ وضعیت خودکار بررسی می‌شود.'};
}
function stage(step,label,detail,value=null,state='active'){localStage={step,label,detail,value,state};renderProgress()}
function renderProgress(){
 const info=localStage||receiptProgress(receipt,session?.status,receiptAt);
 $('receipt').hidden=!info;if(!info)return;
 $('receipt').dataset.state=info.state;
 for(const [i,id] of ['step-prepare','step-send','step-cloud'].entries()){
  const e=$(id);e.dataset.state=info.state==='done'||i<info.step?'done':i===info.step?info.state:'waiting';
  if(i===info.step&&info.state==='active')e.setAttribute('aria-current','step');else e.removeAttribute('aria-current');
 }
 $('stage-label').textContent=info.label;
 const progress=$('upload-progress');
 if(info.value==null)progress.removeAttribute('value');else progress.value=info.value;
 $('stage-percent').textContent=info.value!=null&&info.state!=='error'&&info.step===1?new Intl.NumberFormat('fa-IR').format(info.value)+'٪':info.state==='done'?'۱۰۰٪':'';
 if($('receiptstatus').textContent!==info.detail)$('receiptstatus').textContent=info.detail;
 $('last-check').textContent=info.step===2&&!localStage?(statusError?'به‌روزرسانی وضعیت موفق نبود؛ دوباره بررسی می‌شود.':lastStatusCheck?'آخرین بررسی: '+new Date(lastStatusCheck).toLocaleTimeString('fa-IR',{hour:'2-digit',minute:'2-digit'}):''):'';
 $('check').hidden=!!localStage;$('check').disabled=busy||refreshing;
}
const feeMode=()=>$('kind').value==='fee';
const selectedMonth=()=>$('year').value.trim()+'/'+$('month').value;
function render(){
 const fee=feeMode(),limit=fee?64*1024*1024:max;$('fee-period').hidden=!fee;$('file-label').textContent=fee?'انتخاب فایل حق‌الزحمه (.xlsx)':'انتخاب فایل فروش (.xlsx)';$('attest-label').textContent=fee?'فایل نهایی مالی این ماه را بررسی کرده‌ام؛ نسخه جدید جایگزین صورت‌حساب همین ماه می‌شود.':'کامل بودن خروجی روز و هر دو گروه فرانچایز را در منبع اصلی بررسی کرده‌ام.';
 const file=$('file').files[0];$('send').disabled=busy||!valid()||sent||!(file&&file.size>0&&file.size<=limit&&/\.xlsx$/i.test(file.name)&&$('attest').checked&&(!fee||monthOK(selectedMonth())));
 $('fileinfo').textContent=file?file.name+' | '+(file.size/1048576).toFixed(2)+' MB':'فایلی انتخاب نشده است.';
 $('kind').disabled=busy;$('year').disabled=busy;$('month').disabled=busy;$('file').disabled=busy;$('attest').disabled=busy;$('logout').disabled=busy;
 $('sessioninfo').textContent=valid()?'اتصال فعال است. پس از ارسال، موتور ابری گزارش‌ها را در نوبت خودکار پردازش می‌کند.':'در انتظار تمدید دسترسی موقت؛ در حال حاضر امکان ارسال نیست.';
 renderProgress();
}
async function renew(show=true){
 if(!identity)return;
 if(renewPromise)return renewPromise;
 const current=identity;refreshing=true;lastRefresh=Date.now();renderProgress();
 renewPromise=(async()=>{
   try{const p=await loadSession(current);if(identity===current){session=p;lastStatusCheck=Date.now();statusError=false;if($('message').textContent===errMessage(Error('expired')))$('message').textContent='';}}
   catch(e){if(identity===current){statusError=true;if(e.message==='login')session=null;if(show)$('message').textContent=errMessage(e);}}
   finally{refreshing=false;renewPromise=null;render();}
 })();
 return renewPromise;
}
export function retryableLogin(e){return ['expired','network','service'].includes(e?.message);}
function stopLoginWait(){clearTimeout(loginTimer);loginTimer=null;waitingIdentity=null;}
async function tryLogin(i,attempt){
 if(attempt!==loginAttempt)return;
 loginChecking=true;$('loginbtn').disabled=true;$('loginmsg').textContent='در حال بررسی دسترسی…';
 try{
   const p=await loadSession(i);if(attempt!==loginAttempt)return;
   stopLoginWait();identity=i;session=p;receipt=readReceipt();receiptAt=readReceiptAt();localStage=null;lastStatusCheck=Date.now();lastRefresh=Date.now();statusError=false;
   $('code').value='';$('account').textContent=i.user;$('login').hidden=true;$('panel').hidden=false;$('message').textContent='';$('loginmsg').textContent='';render();
 }catch(e){
   if(attempt!==loginAttempt)return;
   if(retryableLogin(e)){
     waitingIdentity=i;$('loginmsg').textContent=e.message==='expired'?'دسترسی موقت در حال تمدید است؛ هر ۳۰ ثانیه خودکار بررسی می‌شود. نیازی به ورود مجدد نیست.':errMessage(e)+' بررسی خودکار ادامه دارد.';
     loginTimer=setTimeout(()=>{loginTimer=null;tryLogin(i,attempt);},30000);
   }else{stopLoginWait();$('loginmsg').textContent=errMessage(e);}
 }finally{if(attempt===loginAttempt){loginChecking=false;$('loginbtn').disabled=false;}}
}
export function uploadWithProgress(url,headers,body,onProgress){
 return new Promise((resolve,reject)=>{
  const x=new XMLHttpRequest();x.open('PUT',url,true);x.timeout=180000;
  for(const [k,v] of Object.entries(headers))x.setRequestHeader(k,v);
  x.upload.onprogress=e=>onProgress(e.lengthComputable&&e.total>0?Math.min(100,Math.floor(100*e.loaded/e.total)):null);
  x.onload=()=>resolve({status:x.status,json:async()=>JSON.parse(x.responseText)});
  x.onerror=x.ontimeout=x.onabort=()=>reject(Error('upload'));
  x.send(body);
 });
}
async function putFile(p,token){
 const url='https://api.github.com/repos/'+INBOX+'/contents/'+p.name;
 const headers={Authorization:'Bearer '+token,Accept:'application/vnd.github+json','Content-Type':'application/json','X-GitHub-Api-Version':'2022-11-28'};
 const body=JSON.stringify({message:'HAMYAR encrypted daily upload '+p.name.slice(4,16),branch:'main',content:to64(p.blob)});
 const r=await uploadWithProgress(url,headers,body,(ratio)=>{if(ratio==null)stage(1,'در حال ارسال فایل','در حال انتقال فایل رمزگذاری‌شده.');else if(ratio>=100)stage(1,'در انتظار تأیید ثبت فایل','انتقال انجام شد؛ منتظر پاسخ GitHub هستیم.',100);else stage(1,'در حال ارسال فایل','مقدار منتقل‌شده از فایل رمزگذاری‌شده و درخواست ارسال.',ratio);});
 if(r.status===201){const x=await r.json();if(x.content?.path===p.name&&x.commit?.sha)return true;}
 if(r.status===422||r.status===409){const x=await fetch(url+'?ref=main',{headers,cache:'no-store',signal:AbortSignal.timeout(20000)});if(x.ok){const y=await x.json();if(y.name===p.name&&y.size===p.blob.length)return true;}}
 if(r.status===401)throw Error('expired');if(r.status===403)throw Error('access');throw Error('upload');
}
function initialize(){
 for(let i=0;i<months.length;i++){const o=document.createElement('option');o.value=String(i+1).padStart(2,'0');o.textContent=months[i];$('month').append(o);}
 $('month').value='08';
 const reset=()=>{pending=null;sent=false;localStage=null;$('attest').checked=false;$('message').textContent='';render();};
 $('kind').onchange=()=>{$('file').value='';reset();};$('year').oninput=reset;$('month').onchange=reset;
 $('loginform').onsubmit=async e=>{
  e.preventDefault();const attempt=++loginAttempt;stopLoginWait();$('loginbtn').disabled=true;$('loginmsg').textContent='در حال بررسی دسترسی…';
  try{const i=await makeIdentity($('username').value.trim().toLowerCase(),$('code').value.trim());if(attempt===loginAttempt)await tryLogin(i,attempt);}
  catch(e){if(attempt===loginAttempt)$('loginmsg').textContent=errMessage(e);}
  finally{if(attempt===loginAttempt)$('loginbtn').disabled=false;}
 };
 $('logout').onclick=()=>{++loginAttempt;stopLoginWait();identity=session=receipt=pending=localStage=null;receiptAt=lastStatusCheck=0;statusError=false;busy=sent=false;$('file').value='';$('attest').checked=false;$('code').value='';$('panel').hidden=true;$('login').hidden=false;$('loginmsg').textContent='';};
 $('file').onchange=()=>{pending=null;sent=false;localStage=null;$('message').textContent=$('file').files[0]?.size>(feeMode()?64*1024*1024:max)?'حجم فایل بیش از حد مجاز است.':'';render();};$('attest').onchange=render;
 $('check').onclick=()=>renew(true);
 $('send').onclick=async()=>{if(busy||!valid()||!identity||sent||!$('attest').checked)return;busy=true;$('message').textContent='';stage(0,'در حال آماده‌سازی فایل','اطلاعات فایل در حال خواندن و آماده‌سازی است.');render();try{
 const file=$('file').files[0];if(!pending){const raw=new Uint8Array(await file.arrayBuffer());if(feeMode()){
 stage(0,'در حال استخراج شیت مالی','در حال بررسی ساختار و استخراج فقط ماه انتخاب‌شده.');await new Promise(resolve=>setTimeout(resolve,30));
 const doc=await extractFeeWorkbook(raw,selectedMonth());stage(0,'در حال رمزگذاری','اطلاعات مالی پیش از ارسال رمزگذاری می‌شود.');pending=await encryptFee(doc,KEY);
 }else{stage(0,'در حال رمزگذاری','اطلاعات فروش پیش از ارسال رمزگذاری می‌شود.');pending=await encryptExcel(raw,KEY);}}
 if(!valid(180000))await renew(false);if(!valid())throw Error('expired');
 stage(1,'در حال ارسال فایل','در حال انتقال فایل رمزگذاری‌شده.');
 const token=session.token;
 try{await putFile(pending,token);}catch(e){
  if(e.message!=='expired'&&e.message!=='access')throw e;
  await renew(false);
  if(!valid()||session.token===token)throw e;
  await putFile(pending,session.token);
 }
 saveReceipt(pending.name);pending=null;sent=true;localStage=null;statusError=false;const submittedIdentity=identity;setTimeout(()=>{if(identity===submittedIdentity&&!busy&&!document.hidden)renew(false)},20000);$('message').textContent='فایل با موفقیت ثبت شد. انتشار پس از کنترل کیفیت به‌صورت خودکار انجام می‌شود.';
 }catch(e){stage(localStage?.step??0,'ارسال کامل نشد','نتیجه ارسال تأیید نشد. پس از بررسی پیام خطا دوباره تلاش کنید.',0,'error');$('message').textContent=e.message==='xlsx'?'فایل Excel معتبر نیست.':['expired','access'].includes(e.message)?errMessage(e):feeMode()&&/[؀-ۿ]/.test(e.message)?e.message:'ارسال تأیید نشد. برای تلاش مجدد روی دکمه ارسال بزنید؛ همان شناسه فایل دوباره استفاده می‌شود.';}finally{busy=false;render();}};
 setInterval(()=>{const info=receiptProgress(receipt,session?.status,receiptAt);const interval=!valid(180000)?30000:info&&info.state!=='done'&&info.state!=='error'?75000:120000;if(identity&&!busy&&!refreshing&&!document.hidden&&Date.now()-lastRefresh>=interval)renew(false)},15000);
 document.addEventListener('visibilitychange',()=>{if(document.hidden)return;if(waitingIdentity&&!loginChecking){clearTimeout(loginTimer);loginTimer=null;tryLogin(waitingIdentity,loginAttempt);}if(identity&&!busy&&(!valid(180000)||Date.now()-lastRefresh>60000))renew(false)});
}
if(typeof document!=='undefined')initialize();
