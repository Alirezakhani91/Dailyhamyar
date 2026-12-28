// Fixed financial schema. No bank account, personal names, or free-form notes leave the parser.
export const months=['فروردین','اردیبهشت','خرداد','تیر','مرداد','شهریور','مهر','آبان','آذر','دی','بهمن','اسفند'];
export const normalize=x=>String(x??'').replace(/[يى]/g,'ی').replace(/ك/g,'ک').replace(/[۰-۹]/g,c=>String('۰۱۲۳۴۵۶۷۸۹'.indexOf(c))).replace(/[٠-٩]/g,c=>String('٠١٢٣٤٥٦٧٨٩'.indexOf(c))).replace(/[\s\u200c]+/g,' ').trim();
export const monthOK=m=>typeof m==='string'&&/^14\d{2}\/(0[1-9]|1[0-2])$/.test(m);
export const monthLabel=m=>months[Number(m.slice(5))-1]+' '+m.slice(0,4);
export const sheetMatches=(name,m)=>monthOK(m)&&normalize(name)===normalize('حق الزحمه '+monthLabel(m).replace(' ',' ماه '));
export const headers={
 2:'کد عامل',3:'کد sap',4:'کد فروشگاه',9:'خالص ریالی فروش',10:'مبلغ پرداختی ناخالص',
 11:'فاکتور آیتی',12:'ملزومات مصرفی(پوستر ،تراکت و ...)',13:'کیسه و پاکت',14:'البسه کارکنان',15:'هزینه اینترنت',16:'هزینه جریمه',17:'تخفیف مشارکتی کالایی',18:'هزینه حمل و نقل بار فرانچایز',19:'هزینه آگهی و پیامک',20:'هزینه تعمیرات و نگهداری',21:'کسورات تجهیزات',22:'کسورات صندوق',23:'کارمزد19%',24:'مبالغ منفی ماه گذشته که باید کسر گردد',25:'سایر کسورات-بیمه',26:'واکاوئ انبارگردانی (عودت به عامل )',27:'هزینه های روش پرداخت (کیف پول مجازی)',28:'سایر اضافات(پاداش هدف )',29:'انبارگردانی',30:'ضایعات',31:'تسهیلات پرداختی به عاملین توسط شرکت',32:'هزینه بهره تسهیلات که به حساب عامل اضافه شده است',33:'مبلغ پرداختی خالص پس از کسورات طبق فرمول',34:'مبلغ پرداختی خالص پس از کسورات نهایی',35:'مبلغ کل قسط عاملین فرانچایز',36:'مانده منفی و مثبت شهریور ماه مبلغی پرداخت نشود',37:'وضیعت',39:'شرایط تسهیلات'
};
export const labels={...headers,36:'اختلاف مبلغ نهایی و خالص محاسباتی'};
export const signs=[-1,-1,-1,-1,-1,-1,1,-1,-1,-1,-1,-1,-1,-1,-1,1,-1,1,1,1,-1,1];
export const statuses=['پرداختی','صفر','قسط پرداخت شود','مسدود'];
const terms=['تسهیلات توسط شرکت پرداخت گردد','تسهیلات توسط عامل پرداخت گردد','تسهیلات توسط شرکت به عامل داده شده است','فاقد تسهیلات','تسویه شد','طبق اعلام واحد فرانچایز تسهیلات تا اطلاع ثانوی با شرکت می باشد','تسهیلات بانک پرداخت نشده است'];
export function safeTerms(v){v=normalize(v);return !v||v==='-'?null:terms.includes(v)?v:'نیازمند پیگیری با واحد مالی';}
const check=(x,msg)=>{if(!x)throw Error(msg)};
export function validateHeaders(h){
 for(const [k,v] of Object.entries(headers)){
  const a=normalize(h[k]),b=normalize(v);
  check(a===b||k==='37'&&a==='وضعیت'||k==='36'&&/^مانده منفی و مثبت [^ ]+ ماه مبلغی پرداخت نشود$/.test(a),'عنوان ستون مالی '+k+' با ساختار مصوب مطابقت ندارد.');
 }
}
const validID=x=>typeof x==='string'&&/^[0-9]{1,14}$/.test(x);
export function validateFee(doc){
 check(doc?.v===1&&monthOK(doc.month)&&sheetMatches(doc.sheet,doc.month)&&doc.currency==='IRR'&&doc.attested===true&&Array.isArray(doc.rows)&&doc.rows.length>0&&doc.rows.length<=5000,'ساختار یا دوره فایل مالی معتبر نیست.');
 validateHeaders(doc.headers||{});
 const byCode=Object.create(null);let n=0;
 for(const r of doc.rows){
  check(r&&/^FM?[0-9]{1,12}$/.test(r.code)&&validID(r.agent)&&validID(r.sap)&&statuses.includes(r.status)&&Array.isArray(r.values)&&r.values.length===28&&r.values.every(x=>x===null||typeof x==='number'&&Number.isFinite(x)&&Math.abs(x)<=1e15),'ردیف مالی معتبر نیست.');
  check(r.terms===null||terms.includes(r.terms)||r.terms==='نیازمند پیگیری با واحد مالی','شرایط تسهیلات نامعتبر');
  const a=r.values;
  check(a[24]!==null,'خالص محاسباتی ثبت نشده است.');
  const calc=(a[1]??0)+signs.reduce((sum,s,i)=>sum+s*(a[i+2]??0),0);
  // Formula source values are authoritative; explicit exceptions are shown rather than silently corrected.
  const formulaDiff=a[24]-calc;
  const entry=byCode[r.code]??(byCode[r.code]={agent:r.agent,sap:r.sap,rows:[]});
  check(entry.agent===r.agent&&entry.sap===r.sap,'هویت چند ردیف یک فروشگاه با هم متفاوت است.');
  check(entry.rows.length<20,'تعداد ردیف تکراری بیش از حد مجاز است.');
  entry.rows.push({status:r.status,values:a.slice(),terms:r.terms,formulaException:Math.abs(formulaDiff)>1});n++;
 }
 return {month:doc.month,byCode,rows:n};
}
export function attachFees(plan,monthsData){
 const period=Object.keys(monthsData).sort().reverse();
 let eligible=0,matched=0;
 for(const e of plan.entries){
  const r=e.data.report;
  // A registered but inactive/access-only account, or an account with no observed sales, receives no financial data.
  if(e.data.accessOnly||!r||r.store_code!==e.account.store||(r.limited===true?!(r.week_days>0&&typeof r.observed?.net==='number'):typeof r.store?.actual_irr!=='number'))continue;
  const code=e.account.store;
  const periods=period.map(month=>({month,rows:monthsData[month].byCode[code]?.rows??[]}));
  e.data.monthlyFees={v:1,store:code,currency:'IRR',periods};eligible++;
  if(periods.some(p=>p.rows.length))matched++;
 }
 return {eligible,matched};
}
