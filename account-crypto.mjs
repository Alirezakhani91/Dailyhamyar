const enc=new TextEncoder(),dec=new TextDecoder('utf-8',{fatal:true});
export const b64=bytes=>btoa(Array.from(new Uint8Array(bytes),b=>String.fromCharCode(b)).join(''));
export const bytes=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
export const hex=bytes=>Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');
export const digest=async data=>hex(await crypto.subtle.digest('SHA-256',data));
export async function importPublisher(spki){return crypto.subtle.importKey('spki',bytes(spki),{name:'ECDSA',namedCurve:'P-256'},false,['verify']);}
// Account-link envelopes: a 256-bit private capability and six-digit PIN are both required.
// No PIN verifier, secret, store name or plaintext is present in public artifacts.
const linkSecret=/^[a-f0-9]{64}$/,linkCode=/^FM?[0-9]{1,12}$/;
export async function accessId(secret){
 if(!linkSecret.test(secret))throw Error('invalid private link');
 return digest(enc.encode('HAMYAR account locator v1|'+secret));
}
export async function accessKey(secret,code,pin){
 if(!linkSecret.test(secret)||!linkCode.test(code)||!/^\d{6}$/.test(pin))throw Error('invalid account credentials');
 const id=await accessId(secret);
 const material=await crypto.subtle.importKey('raw',enc.encode(secret+'|'+pin),'PBKDF2',false,['deriveKey']);
 return crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',iterations:600000,salt:enc.encode('HAMYAR account v1|'+code+'|'+id)},material,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
}
const accountAAD=(id,rev)=>enc.encode('HAMYAR account envelope v2|'+id+'|'+rev);
const accountSigned=e=>enc.encode(JSON.stringify([e.v,e.id,e.revision,e.iv,e.cipher]));
export async function makeAccessEnvelope(data,code,secret,pin,revision,signKey){
 const id=await accessId(secret),key=await accessKey(secret,code,pin),iv=crypto.getRandomValues(new Uint8Array(12));
 const cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:accountAAD(id,revision)},key,enc.encode(JSON.stringify({id,revision,store:code,data})));
 const e={v:2,id,revision,iv:b64(iv),cipher:b64(cipher)};
 e.sig=b64(await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},signKey,accountSigned(e)));return e;
}
export async function openAccessEnvelope(e,id,code,key,publisher){
 if(!e||e.v!==2||e.id!==id||!Number.isSafeInteger(e.revision)||e.revision<1||typeof e.cipher!=='string'||e.cipher.length>4000000||typeof e.iv!=='string'||typeof e.sig!=='string')throw Error('invalid account envelope');
 if(!await crypto.subtle.verify({name:'ECDSA',hash:'SHA-256'},publisher,bytes(e.sig),accountSigned(e)))throw Error('invalid publisher signature');
 const raw=await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes(e.iv),additionalData:accountAAD(id,e.revision)},key,bytes(e.cipher));
 const p=JSON.parse(dec.decode(raw));
 if(p.id!==id||p.revision!==e.revision||p.store!==code||!p.data||!(p.data.accessOnly===true||p.data.report?.store_code===code))throw Error('invalid account report identity');
 return p.data;
}
export async function verifyAccessSignature(e,publisher){
 return crypto.subtle.verify({name:'ECDSA',hash:'SHA-256'},publisher,bytes(e.sig),accountSigned(e));
}
