import {labels,signs,monthLabel,monthOK,statuses} from './fee-schema.mjs';
const number=new Intl.NumberFormat('fa-IR',{maximumFractionDigits:0});
const money=v=>v==null?'ثبت نشده':number.format(v)+' ریال';
const esc=x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const sum=(values)=>values.some(x=>x!=null)?values.reduce((a,b)=>a+(b??0),0):null;
const monthName=m=>esc(monthLabel(m).replace(/\d/g,c=>'۰۱۲۳۴۵۶۷۸۹'[Number(c)]));
const badge=s=>'<span class="fee-badge '+(s==='پرداختی'?'fee-paid':s==='قسط پرداخت شود'?'fee-installment':'')+'">'+esc(s)+'</span>';
const line=(label,v)=>'<div class="fee-line"><span>'+esc(label)+'</span><bdi dir="ltr" class="'+(v<0?'fee-negative':'')+'">'+esc(money(v))+'</bdi></div>';
const signed=(r,j)=>r.values[j-9]==null?null:signs[j-11]*r.values[j-9];
const groups=[
 ['هزینه‌های عملیاتی',[11,12,13,14,15,16,17,18,19,20]],
 ['کسورات مالی',[21,22,23,24,25,27]],
 ['انبارگردانی و ضایعات',[26,29,30]],
 ['پاداش و تسهیلات',[28,31,32]]
];
function valuesGroup(r,title,ids){return '<details class="fee-details"><summary>'+title+'</summary>'+ids.map(j=>line(labels[j],signed(r,j))).join('')+'</details>';}
function totals(rows){
 let changes=rows.flatMap(r=>signs.map((s,i)=>r.values[i+2]==null?null:s*r.values[i+2]));
 return {sales:sum(rows.map(r=>r.values[0])),gross:sum(rows.map(r=>r.values[1])),final:sum(rows.map(r=>r.values[25])),calc:sum(rows.map(r=>r.values[24])),
  deductions:sum(changes.filter(x=>x<0).map(x=>-x))??(changes.some(x=>x!=null)?0:null),additions:sum(changes.filter(x=>x>0))??(changes.some(x=>x!=null)?0:null),
  paid:sum(rows.filter(r=>r.status==='پرداختی').map(r=>r.values[25])),installmentOnly:sum(rows.filter(r=>r.status==='قسط پرداخت شود').map(r=>r.values[25])),installment:sum(rows.map(r=>r.values[26]))};
}
function tile(label,value){return '<div class="fee-tile"><small>'+esc(label)+'</small><strong>'+esc(money(value))+'</strong></div>';}
function rowDetails(r,i,count){
 return '<article class="fee-record"><h4>'+(count>1?'ردیف مالی '+number.format(i+1):'ریز صورت‌حساب')+' '+badge(r.status)+'</h4>'+
 line('خالص فروش',r.values[0])+line('حق‌الزحمه ناخالص',r.values[1])+
 (r.values[0]>0&&r.values[1]!=null?'<div class="fee-line"><span>نسبت ناخالص به فروش</span><strong>'+new Intl.NumberFormat('fa-IR',{maximumFractionDigits:2}).format(100*r.values[1]/r.values[0])+'٪</strong></div>':'')+
 groups.map(([title,ids])=>valuesGroup(r,title,ids)).join('')+
 line('خالص طبق فایل مالی',r.values[24])+line('مبلغ نهایی طبق فایل مالی',r.values[25])+line('مبلغ کل قسط طبق فایل',r.values[26])+line('اختلاف نهایی و محاسباتی طبق فایل',r.values[27])+
 (r.terms?'<p class="fee-note">شرایط تسهیلات: '+esc(r.terms)+'</p>':'')+
 (r.formulaException?'<p class="fee-note">خالص ثبت‌شده با جمع اجزا اختلاف دارد؛ مبلغ منبع مالی بدون تغییر نمایش داده شده است.</p>':'')+'</article>';
}
export function renderFees(data){
 const fee=data?.monthlyFees;if(!fee||fee.v!==1||fee.store!==data.report?.store_code||fee.currency!=='IRR'||!Array.isArray(fee.periods)||!fee.periods.every(p=>monthOK(p.month)&&Array.isArray(p.rows)&&p.rows.every(r=>statuses.includes(r.status)&&Array.isArray(r.values)&&r.values.length===28)))return;
 const view=document.querySelector('#view');view.querySelector('#fee-panel')?.remove();
 const panel=document.createElement('details');panel.id='fee-panel';panel.className='panel fee-panel';
 panel.innerHTML='<summary><span class="vector fee-icon" aria-hidden="true">ریال</span><span class="paneltext"><b>حق‌الزحمه ماهیانه</b></span><span class="arrow">‹</span></summary><div class="inside fee-inner"></div>';
 // Last dashboard option, before the existing explanatory footnote when present.
 const footnote=view.lastElementChild?.matches('small')?view.lastElementChild:null;
 if(footnote)view.insertBefore(panel,footnote);else view.append(panel);
 const inner=panel.querySelector('.fee-inner');
 if(!fee.periods.length){inner.innerHTML='<p>هنوز صورت‌حساب ماهانه ثبت نشده است.</p>';return;}
 inner.innerHTML='<div class="fee-toolbar"><label>انتخاب ماه<select id="fee-month">'+fee.periods.map(p=>'<option value="'+esc(p.month)+'">'+monthName(p.month)+'</option>').join('')+'</select></label><button id="fee-print" type="button">چاپ / PDF</button></div><div class="fee-content"></div>';
 const select=inner.querySelector('#fee-month'),body=inner.querySelector('.fee-content'),print=inner.querySelector('#fee-print');
 function show(){
  const p=fee.periods.find(p=>p.month===select.value);if(!p)return;
  print.disabled=!p.rows.length;
  if(!p.rows.length){body.innerHTML='<div class="fee-empty"><h3>'+monthName(p.month)+'</h3><p>صورت‌حساب این ماه هنوز ثبت نشده است.</p></div>';return;}
  const t=totals(p.rows),status=[...new Set(p.rows.map(r=>r.status))];
  body.innerHTML='<div class="fee-hero"><small>صورت‌حساب '+monthName(p.month)+' · '+esc(fee.store)+'</small><span>جمع مبلغ نهایی طبق فایل مالی</span><strong>'+esc(money(t.final))+'</strong><div>'+status.map(badge).join(' ')+'</div></div>'+
  '<div class="fee-grid">'+tile('خالص فروش ماهانه',t.sales)+tile('حق‌الزحمه ناخالص',t.gross)+tile('مجموع کسورات محاسباتی',t.deductions)+tile('مجموع اضافات محاسباتی',t.additions)+tile('خالص محاسباتی طبق فایل',t.calc)+tile('مبلغ کل قسط طبق فایل',t.installment)+'</div>'+
  '<div class="fee-summary">'+line('مبلغ با وضعیت پرداختی',t.paid)+line('مبلغ با وضعیت قسط پرداخت شود',t.installmentOnly)+'<p class="fee-note">وضعیت‌ها مطابق فایل مالی هستند؛ به معنی تأیید تراکنش بانکی نیستند. قسط از مبلغ نهایی دوباره کسر نمی‌شود. مبالغ گرد شده‌اند و سلول‌های خالی «ثبت نشده» هستند.</p></div>'+
  p.rows.map((r,i)=>rowDetails(r,i,p.rows.length)).join('')+
  '<details class="fee-details fee-history"><summary>سوابق و مقایسه ماهانه</summary><div class="fee-scroll"><table><thead><tr><th>ماه</th><th>ناخالص (ریال)</th><th>نهایی (ریال)</th></tr></thead><tbody>'+fee.periods.map(q=>{const z=totals(q.rows);return '<tr><td>'+monthName(q.month)+'</td><td>'+esc(z.gross==null?'—':number.format(z.gross))+'</td><td>'+esc(z.final==null?'—':number.format(z.final))+'</td></tr>'}).join('')+'</tbody></table></div></details>';
 }
 select.onchange=show;show();
 print.onclick=()=>{const closed=[...panel.querySelectorAll('details:not([open])')];closed.forEach(d=>d.open=true);document.body.classList.add('fee-print-mode');try{window.print()}finally{document.body.classList.remove('fee-print-mode');closed.forEach(d=>d.open=false)}};
}
