const enc=new TextEncoder(),dec=new TextDecoder('utf-8',{fatal:true});
export const b64=bytes=>btoa(Array.from(new Uint8Array(bytes),b=>String.fromCharCode(b)).join(''));
export const bytes=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
export const hex=bytes=>Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');
export const digest=async data=>hex(await crypto.subtle.digest('SHA-256',data));
export async function makeDevice(){
 const keys=await crypto.subtle.generateKey({name:'RSA-OAEP',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},false,['encrypt','decrypt']);
 const spki=await crypto.subtle.exportKey('spki',keys.publicKey);
 return {id:await digest(spki),spki:b64(spki),privateKey:keys.privateKey};
}
const aad=(id,revision)=>enc.encode('HAMYAR-ZERO-1|'+id+'|'+revision);
const signed=e=>enc.encode(JSON.stringify([e.v,e.id,e.revision,e.iv,e.wrapped,e.cipher]));
export async function importPublisher(spki){return crypto.subtle.importKey('spki',bytes(spki),{name:'ECDSA',namedCurve:'P-256'},false,['verify']);}
export async function createEnvelope(report,device,revision,signKey){
 const spki=bytes(device.spki);
 if(await digest(spki)!==device.id)throw Error('device mismatch');
 const pub=await crypto.subtle.importKey('spki',spki,{name:'RSA-OAEP',hash:'SHA-256'},false,['encrypt']);
 if(pub.algorithm.modulusLength<2048)throw Error('weak key');
 const key=crypto.getRandomValues(new Uint8Array(32)),iv=crypto.getRandomValues(new Uint8Array(12));
 const aes=await crypto.subtle.importKey('raw',key,'AES-GCM',false,['encrypt']);
 const plain=enc.encode(JSON.stringify({device:device.id,revision,store:device.store,data:report}));
 const cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:aad(device.id,revision)},aes,plain);
 const wrapped=await crypto.subtle.encrypt({name:'RSA-OAEP'},pub,key);
 key.fill(0);
 const e={v:1,id:device.id,revision,iv:b64(iv),wrapped:b64(wrapped),cipher:b64(cipher)};
 e.sig=b64(await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},signKey,signed(e)));
 return e;
}
export async function openEnvelope(e,device,publisher){
 if(!e||e.v!==1||e.id!==device.id||!Number.isSafeInteger(e.revision)||e.revision<1||typeof e.cipher!=='string'||e.cipher.length>4000000)throw Error('invalid envelope');
 if(!await crypto.subtle.verify({name:'ECDSA',hash:'SHA-256'},publisher,bytes(e.sig),signed(e)))throw Error('invalid publisher signature');
 const raw=await crypto.subtle.decrypt({name:'RSA-OAEP'},device.privateKey,bytes(e.wrapped));
 const key=await crypto.subtle.importKey('raw',raw,'AES-GCM',false,['decrypt']);
 const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes(e.iv),additionalData:aad(e.id,e.revision)},key,bytes(e.cipher));
 const payload=JSON.parse(dec.decode(plain));
 if(payload.device!==device.id||payload.revision!==e.revision||payload.store!==device.store||payload.data?.report?.store_code!==device.store)throw Error('invalid report identity');
 return payload.data;
}
export async function pinHash(pin,salt){
 const key=await crypto.subtle.importKey('raw',enc.encode(pin),'PBKDF2',false,['deriveBits']);
 return hex(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:bytes(salt),iterations:200000},key,256));
}
