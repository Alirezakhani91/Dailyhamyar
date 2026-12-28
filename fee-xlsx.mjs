import {normalize,headers,validateFee,validateHeaders,sheetMatches,safeTerms} from './fee-schema.mjs';
const NS='http://schemas.openxmlformats.org/spreadsheetml/2006/main',REL='http://schemas.openxmlformats.org/officeDocument/2006/relationships',MAX=64*1024*1024,decoder=new TextDecoder('utf-8',{fatal:true});
const check=(x,m)=>{if(!x)throw Error(m)};
const children=(root,tag)=>Array.from(root.getElementsByTagNameNS(NS,tag));
function xml(s){check(!/<!DOCTYPE|<!ENTITY/i.test(s),'فایل XML نامعتبر است.');const d=new DOMParser().parseFromString(s,'application/xml');check(!d.getElementsByTagName('parsererror').length,'ساختار Excel معتبر نیست.');return d;}
function zipIndex(bytes){
 const d=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),u16=n=>d.getUint16(n,true),u32=n=>d.getUint32(n,true);let e=-1;
 for(let i=bytes.length-22;i>=Math.max(0,bytes.length-65557);i--)if(u32(i)===0x06054b50&&i+22+u16(i+20)===bytes.length){e=i;break;}
 check(e>=0&&u16(e+4)===0&&u16(e+6)===0&&u16(e+8)===u16(e+10)&&u16(e+10)<1000,'فایل ZIP اکسل معتبر نیست.');
 let p=u32(e+16),end=p+u32(e+12);check(end===e,'ساختار ZIP پشتیبانی نمی‌شود.');const entries=new Map();
 for(let i=0;i<u16(e+10);i++){
  check(p+46<=end&&u32(p)===0x02014b50,'فهرست ZIP نامعتبر');const flags=u16(p+8),method=u16(p+10),size=u32(p+20),plain=u32(p+24),nl=u16(p+28),xl=u16(p+30),cl=u16(p+32),offset=u32(p+42);
  check(p+46+nl+xl+cl<=end&&!(flags&1)&&[0,8].includes(method),'فایل اکسل رمزدار یا نامعتبر است.');
  const name=decoder.decode(bytes.subarray(p+46,p+46+nl));check(!entries.has(name),'مسیر تکراری اکسل');entries.set(name,{size,plain,method,offset});p+=46+nl+xl+cl;
 }
 check(p===end,'فهرست ZIP ناقص');check(![...entries.keys()].some(n=>/vbaProject/i.test(n)),'فایل دارای ماکرو پذیرفته نمی‌شود.');
 return async(name,max)=>{
  const x=entries.get(name);check(x&&x.plain<=max&&x.offset+30<=end&&u32(x.offset)===0x04034b50,'بخش موردنیاز اکسل موجود نیست یا بیش از حد بزرگ است.');
  const o=x.offset+30+u16(x.offset+26)+u16(x.offset+28);check(o+x.size<=u32(e+16),'داده ZIP ناقص');
  let blob=bytes.subarray(o,o+x.size);if(x.method===0){check(blob.length===x.plain,'اندازه ZIP نامعتبر');return decoder.decode(blob)}
  const reader=new Blob([blob]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();let total=0;const chunks=[];
  try{while(true){const {done,value}=await reader.read();if(done)break;total+=value.length;check(total<=max&&total<=x.plain,'اندازه شیت نامعتبر');chunks.push(value);}}finally{await reader.cancel().catch(()=>{});}
  check(total===x.plain,'شیت ناقص');return decoder.decode(await new Blob(chunks).arrayBuffer());
 };
}
function value(cell,shared){
 const type=cell.getAttribute('t')||'n',v=children(cell,'v')[0]?.textContent,formula=children(cell,'f').length>0;
 if(v==null&&type!=='inlineStr'){check(!formula,'فرمول بدون مقدار ذخیره‌شده؛ فایل را در Excel محاسبه و ذخیره کنید.');return null;}
 if(type==='s'){check(/^\d+$/.test(v)&&Number(v)<shared.length,'رشته Excel نامعتبر');return shared[Number(v)]}
 if(type==='inlineStr')return children(cell,'t').map(x=>x.textContent).join('');
 if(type==='str')return v;
 check(type==='n'&&v!==''&&Number.isFinite(Number(v)),'سلول دارای خطا یا عدد نامعتبر است.');return Number(v);
}
export async function extractFeeWorkbook(bytes,month){
 check(bytes instanceof Uint8Array&&bytes.length<=MAX&&bytes.length>0,'حداکثر حجم فایل مالی ۶۴ مگابایت است.');
 const get=zipIndex(bytes),wb=xml(await get('xl/workbook.xml',1024*1024)),rel=xml(await get('xl/_rels/workbook.xml.rels',1024*1024));
 const sheets=children(wb,'sheet').filter(x=>sheetMatches(x.getAttribute('name'),month));check(sheets.length===1,'شیت حق‌الزحمه ماه انتخاب‌شده یافت نشد یا تکراری است.');
 const sheet=sheets[0],id=sheet.getAttributeNS(REL,'id'),rels=Array.from(rel.getElementsByTagNameNS('*','Relationship'));
 const target=rels.find(x=>x.getAttribute('Id')===id&&x.getAttribute('Type')===REL+'/worksheet'&&!x.hasAttribute('TargetMode'))?.getAttribute('Target');
 check(target&&/^(?:\/xl\/|xl\/)?worksheets\/sheet\d+\.xml$/.test(target),'مسیر شیت مالی نامعتبر');
 const sharedRel=rels.find(x=>x.getAttribute('Type')===REL+'/sharedStrings');
 const shared=sharedRel?children(xml(await get('xl/sharedStrings.xml',8*1024*1024)),'si').map(x=>children(x,'t').map(t=>t.textContent).join('')):[];
 const src=await get(target.startsWith('/')?target.slice(1):target.startsWith('xl/')?target:'xl/'+target,64*1024*1024);
 // The actual workbook has very wide styled blank columns. Parse only the selected worksheet,
 // and retain only columns required by the approved schema.
 const doc=xml(src.replace(/<c\b[^<>]*\/>/g,'')),sheetRows=children(doc,'row');check(sheetRows.length<=10000,'تعداد سطرهای شیت مالی بیش از حد مجاز');
 const head={},rows=[],columns=new Set(Object.keys(headers).map(Number));let foundHeader=false;
 for(const row of sheetRows){
  const rn=Number(row.getAttribute('r'));check(Number.isInteger(rn)&&rn>0,'شماره ردیف نامعتبر');const cells={};
  for(const c of row.children){
   if(c.localName!=='c')continue;const m=/^([A-Z]+)\d+$/.exec(c.getAttribute('r')||'');if(!m)throw Error('شناسه سلول نامعتبر');
   let col=0;for(const letter of m[1])col=col*26+letter.charCodeAt(0)-64;
   if(!columns.has(col))continue;check(!Object.hasOwn(cells,col),'سلول تکراری');cells[col]=value(c,shared);
  }
  if(rn===1){for(const k of columns)head[k]=cells[k]??null;validateHeaders(head);foundHeader=true;continue;}
  const code=normalize(cells[4]).toUpperCase();
  if(!code){check(![2,3,9,10,33,34,35,36,37].some(k=>cells[k]!==null&&cells[k]!==undefined&&cells[k]!==''),'ردیف مالی بدون کد فروشگاه');continue;}
  let values=Array.from({length:28},(_,i)=>cells[i+9]??null);
  rows.push({code,agent:normalize(cells[2]),sap:normalize(cells[3]),values,status:normalize(cells[37]),terms:safeTerms(cells[39])});
 }
 check(foundHeader,'سرفصل فایل پیدا نشد.');
 const result={v:1,month,sheet:sheet.getAttribute('name'),currency:'IRR',attested:true,headers:head,rows};validateFee(result);return result;
}
