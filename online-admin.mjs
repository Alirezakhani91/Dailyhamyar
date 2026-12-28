import {INBOX,KEY} from './online-config.mjs';
import {extractFeeWorkbook} from './fee-xlsx.mjs';
import {months,monthOK} from './fee-schema.mjs';
const $=s=>document.getElementById(s),enc=new TextEncoder(),dec=new TextDecoder(),max=24*1024*1024;
const hex=b=>Array.from(new Uint8Array(b),v=>v.toString(16).padStart(2,'0')).join('');
const from64=s=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/').padEnd(Math.ceil(s.length/4)*4,'=')),x=>x.charCodeAt(0));
function to64(b){let s='';for(let i=0;i<b.length;i+=16384)s+=String.fromCharCode(...b.subarray(i,i+16384));return btoa(s);}
const publicUrl='https://api.github.com/repos/Alirezakhani91/Dailyhamyar/contents/upload-session.json?ref=hamyar-upload-session';
let identity=null,session=null,receipt=null,pending=null,busy=false,refreshing=false,sent=false,lastRefresh=0;
const valid=()=>session&&Date.parse(session.expires)>Date.now()+15000;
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
const errMessage=e=>({login:'نام کاربری یا کد ورود درست نیست، یا دسترسی غیرفعال شده است.',expired:'نشست موقت منقضی شده است. چند دقیقه دیگر دوباره بررسی کنید.',service:'سرویس ورود هنوز آماده نیست یا محدودیت GitHub رخ داده است.',network:'ارتباط اینترنت برقرار نشد. دوباره تلاش کنید.'}[e.message]||'عملیات انجام نشد. دوباره تلاش کنید.');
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
function saveReceipt(name){receipt=name;try{localStorage.setItem('hamyar-upload-receipt:'+identity.id,name)}catch{}}
const feeMode=()=>$('kind').value==='fee';
const selectedMonth=()=>$('year').value.trim()+'/'+$('month').value;
function render(){
 const fee=feeMode(),limit=fee?64*1024*1024:max;$('fee-period').hidden=!fee;$('file-label').textContent=fee?'انتخاب فایل حق‌الزحمه (.xlsx)':'انتخاب فایل فروش (.xlsx)';$('attest-label').textContent=fee?'فایل نهایی مالی این ماه را بررسی کرده‌ام؛ نسخه جدید جایگزین صورت‌حساب همین ماه می‌شود.':'کامل بودن خروجی روز و هر دو گروه فرانچایز را در منبع اصلی بررسی کرده‌ام.';
 const file=$('file').files[0];$('send').disabled=busy||!valid()||sent||!(file&&file.size>0&&file.size<=limit&&/\.xlsx$/i.test(file.name)&&$('attest').checked&&(!fee||monthOK(selectedMonth())));
 $('fileinfo').textContent=file?file.name+' | '+(file.size/1048576).toFixed(2)+' MB':'فایلی انتخاب نشده است.';
 $('kind').disabled=busy;$('year').disabled=busy;$('month').disabled=busy;$('file').disabled=busy;$('attest').disabled=busy;$('logout').disabled=busy;
 $('sessioninfo').textContent=valid()?'اتصال فعال است. پس از ارسال، موتور ابری گزارش‌ها را در نوبت خودکار پردازش می‌کند.':'در انتظار تمدید دسترسی موقت؛ در حال حاضر امکان ارسال نیست.';
 $('receipt').hidden=!receipt;
 if(receipt){$('receiptstatus').textContent=session?.status?.processed?.includes(receipt)?'کنترل کیفیت و ارسال گزارش به GitHub Pages انجام شد. نمایش نسخه جدید ممکن است چند دقیقه زمان ببرد.':session?.status?.rejected?.includes(receipt)?'فایل مالی تأیید نشد. ساختار، تکرار دوره یا نسخه فایل را بررسی و دوباره ارسال کنید.':session?.status?.outcome==='blocked'?'فایل ثبت شده است. آخرین پردازش سامانه نیاز به بررسی مدیر دارد؛ نتیجه این فایل هنوز تأیید نشده است.':'فایل ثبت شده؛ در انتظار تأیید کنترل کیفیت و انتشار خودکار.';}
}
async function renew(show=true){if(refreshing||!identity)return;const current=identity;refreshing=true;lastRefresh=Date.now();
 try{const p=await loadSession(current);if(identity===current)session=p;}catch(e){if(identity===current){if(e.message==='login')session=null;if(show)$('message').textContent=errMessage(e);}}finally{refreshing=false;render();}}
async function putFile(p,token){
 const url='https://api.github.com/repos/'+INBOX+'/contents/'+p.name;
 const headers={Authorization:'Bearer '+token,Accept:'application/vnd.github+json','Content-Type':'application/json','X-GitHub-Api-Version':'2022-11-28'};
 const r=await fetch(url,{method:'PUT',headers,body:JSON.stringify({message:'HAMYAR encrypted daily upload '+p.name.slice(4,16),branch:'main',content:to64(p.blob)}),signal:AbortSignal.timeout(180000)});
 if(r.status===201){const x=await r.json();if(x.content?.path===p.name&&x.commit?.sha)return true;}
 if(r.status===422||r.status===409){const x=await fetch(url+'?ref=main',{headers,cache:'no-store',signal:AbortSignal.timeout(20000)});if(x.ok){const y=await x.json();if(y.name===p.name&&y.size===p.blob.length)return true;}}
 if(r.status===401||r.status===403)throw Error('expired');throw Error('upload');
}
function initialize(){
 for(let i=0;i<months.length;i++){const o=document.createElement('option');o.value=String(i+1).padStart(2,'0');o.textContent=months[i];$('month').append(o);}
 $('month').value='08';
 const reset=()=>{pending=null;sent=false;$('attest').checked=false;$('message').textContent='';render();};
 $('kind').onchange=()=>{$('file').value='';reset();};$('year').oninput=reset;$('month').onchange=reset;
 $('loginform').onsubmit=async e=>{e.preventDefault();$('loginbtn').disabled=true;$('loginmsg').textContent='در حال بررسی دسترسی…';try{const i=await makeIdentity($('username').value.trim().toLowerCase(),$('code').value.trim()),p=await loadSession(i);identity=i;session=p;receipt=readReceipt();$('code').value='';$('account').textContent=i.user;$('login').hidden=true;$('panel').hidden=false;$('message').textContent='';render();}catch(e){$('loginmsg').textContent=errMessage(e);}finally{$('loginbtn').disabled=false;}};
 $('logout').onclick=()=>{identity=session=receipt=pending=null;busy=sent=false;$('file').value='';$('attest').checked=false;$('code').value='';$('panel').hidden=true;$('login').hidden=false;$('loginmsg').textContent='';};
 $('file').onchange=()=>{pending=null;sent=false;$('message').textContent=$('file').files[0]?.size>(feeMode()?64*1024*1024:max)?'حجم فایل بیش از حد مجاز است.':'';render();};$('attest').onchange=render;
 $('check').onclick=()=>renew(true);
 $('send').onclick=async()=>{if(busy||!valid()||!identity||sent||!$('attest').checked)return;busy=true;render();$('message').textContent='در حال رمزگذاری و ارسال مستقیم فایل…';try{
 const file=$('file').files[0];if(!pending){const raw=new Uint8Array(await file.arrayBuffer());if(feeMode()){
 $('message').textContent='در حال استخراج فقط شیت ماه انتخاب‌شده و کنترل ساختار مالی…';
 const doc=await extractFeeWorkbook(raw,selectedMonth());pending=await encryptFee(doc,KEY);
 }else pending=await encryptExcel(raw,KEY);}
 if(!valid())await renew(false);if(!valid())throw Error('expired');
 await putFile(pending,session.token);saveReceipt(pending.name);pending=null;sent=true;$('message').textContent='فایل با موفقیت ثبت شد. انتشار پس از کنترل کیفیت به‌صورت خودکار انجام می‌شود.';
 }catch(e){$('message').textContent=e.message==='xlsx'?'فایل Excel معتبر نیست.':e.message==='expired'?errMessage(e):feeMode()&&/[؀-ۿ]/.test(e.message)?e.message:'ارسال تأیید نشد. برای تلاش مجدد روی دکمه ارسال بزنید؛ همان شناسه فایل دوباره استفاده می‌شود.';}finally{busy=false;render();}};
 setInterval(()=>{if(identity&&!busy)renew(false)},120000);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden&&identity&&!busy&&Date.now()-lastRefresh>60000)renew(false)});
}
if(typeof document!=='undefined')initialize();
