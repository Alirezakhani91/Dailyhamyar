import {labels,signs,monthLabel,monthOK,statuses} from './fee-schema.mjs';
const number=new Intl.NumberFormat('fa-IR',{maximumFractionDigits:0});
const has=v=>typeof v==='number'&&Number.isFinite(v);
const money=v=>number.format(v)+' ریال';
const esc=x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const sum=values=>values.some(has)?values.reduce((a,b)=>a+(has(b)?b:0),0):null;
const monthName=m=>esc(monthLabel(m).replace(/\d/g,c=>'۰۱۲۳۴۵۶۷۸۹'[Number(c)]));
const badge=s=>'<span class="fee-badge '+(s==='پرداختی'?'fee-paid':s==='قسط پرداخت شود'?'fee-installment':'')+'">'+esc(s)+'</span>';
const line=(label,v)=>!has(v)?'':'<div class="fee-line"><span>'+esc(label)+'</span><bdi dir="ltr" class="'+(v<0?'fee-negative':'')+'">'+esc(money(v))+'</bdi></div>';
const signed=(r,j)=>has(r.values[j-9])?(signs[j-11]*r.values[j-9]||0):null;
const groups=[
 ['هزینه‌های عملیاتی','fee-amber',[11,12,13,14,15,16,17,18,19,20]],
 ['کسورات مالی','fee-rose',[21,22,23,24,25,27]],
 ['انبارگردانی و ضایعات','fee-violet',[26,29,30]],
 ['پاداش و تسهیلات','fee-green',[28,31,32]]
];
// No numeric values = no card. Zero is a valid, explicit value.
function section(title,tone,content){return content?'<div class="fee-color-card '+tone+'"><h4>'+esc(title)+'</h4><div class="fee-color-content">'+content+'</div></div>':'';}
function valuesGroup(r,title,tone,ids){return section(title,tone,ids.map(j=>line(labels[j],signed(r,j))).join(''));}
function totals(rows){
 let changes=rows.flatMap(r=>signs.map((s,i)=>has(r.values[i+2])?s*r.values[i+2]:null));
 return {sales:sum(rows.map(r=>r.values[0])),gross:sum(rows.map(r=>r.values[1])),final:sum(rows.map(r=>r.values[25])),calc:sum(rows.map(r=>r.values[24])),
  deductions:sum(changes.filter(x=>x<0).map(x=>-x))??(changes.some(has)?0:null),additions:sum(changes.filter(x=>x>0))??(changes.some(has)?0:null),
  paid:sum(rows.filter(r=>r.status==='پرداختی').map(r=>r.values[25])),installmentOnly:sum(rows.filter(r=>r.status==='قسط پرداخت شود').map(r=>r.values[25])),installment:sum(rows.map(r=>r.values[26]))};
}
function tile(label,value){return !has(value)?'':'<div class="fee-tile"><span>'+esc(label)+'</span><strong>'+esc(money(value))+'</strong></div>';}
function grid(tiles){const html=tiles.join('');return html?'<div class="fee-grid">'+html+'</div>':'';}
function rowDetails(r,i,count){
 const detail=section('فروش و حق‌الزحمه','fee-blue',line('خالص فروش',r.values[0])+line('حق‌الزحمه ناخالص',r.values[1])+
 (has(r.values[0])&&r.values[0]>0&&has(r.values[1])?'<div class="fee-line"><span>نسبت ناخالص به فروش</span><strong>'+new Intl.NumberFormat('fa-IR',{maximumFractionDigits:2}).format(100*r.values[1]/r.values[0])+'٪</strong></div>':''))+
 groups.map(([title,tone,ids])=>valuesGroup(r,title,tone,ids)).join('')+
 section('جمع‌بندی صورت‌حساب','fee-navy',line('خالص طبق فایل مالی',r.values[24])+line('مبلغ نهایی طبق فایل مالی',r.values[25])+line('مبلغ کل قسط طبق فایل',r.values[26])+line('اختلاف نهایی و محاسباتی طبق فایل',r.values[27]))+
 (r.terms?'<p class="fee-note">شرایط تسهیلات: '+esc(r.terms)+'</p>':'')+
 (r.formulaException?'<p class="fee-note">خالص ثبت‌شده با جمع اجزا اختلاف دارد؛ مبلغ منبع مالی بدون تغییر نمایش داده شده است.</p>':'');
 if(!detail)return '';
 return '<article class="fee-record"><div class="fee-record-heading"><h3>'+(count>1?'ردیف مالی '+number.format(i+1):'ریز صورت‌حساب')+'</h3>'+badge(r.status)+'</div>'+detail+'</article>';
}
export function renderFees(data){
 const fee=data?.monthlyFees;if(!fee||fee.v!==1||fee.store!==data.report?.store_code||fee.currency!=='IRR'||!Array.isArray(fee.periods)||!fee.periods.every(p=>monthOK(p.month)&&Array.isArray(p.rows)&&p.rows.every(r=>statuses.includes(r.status)&&Array.isArray(r.values)&&r.values.length===28)))return;
 const view=document.querySelector('#view');view.querySelector('#fee-panel')?.remove();
 const panel=document.createElement('details');panel.id='fee-panel';panel.className='panel fee-panel';
 panel.innerHTML='<summary><span class="vector fee-icon" aria-hidden="true">ریال</span><span class="paneltext"><b>حق‌الزحمه ماهیانه</b></span><span class="arrow">‹</span></summary><div class="inside fee-inner"></div>';
 const footnote=view.lastElementChild?.matches('small')?view.lastElementChild:null;
 if(footnote)view.insertBefore(panel,footnote);else view.append(panel);
 const inner=panel.querySelector('.fee-inner');
 if(!fee.periods.length){inner.innerHTML='<p>هنوز صورت‌حساب ماهانه ثبت نشده است.</p>';return;}
 inner.innerHTML='<div class="fee-toolbar"><label>انتخاب ماه<select id="fee-month">'+fee.periods.map(p=>'<option value="'+esc(p.month)+'">'+monthName(p.month)+'</option>').join('')+'</select></label></div><div class="fee-content"></div>';
 const select=inner.querySelector('#fee-month'),body=inner.querySelector('.fee-content');
 function show(){
  const p=fee.periods.find(p=>p.month===select.value);if(!p)return;
  if(!p.rows.length){body.innerHTML='<div class="fee-empty"><h3>'+monthName(p.month)+'</h3><p>صورت‌حساب این ماه هنوز ثبت نشده است.</p></div>';return;}
  const t=totals(p.rows),status=[...new Set(p.rows.map(r=>r.status))];
  const overview=section('فروش و حق‌الزحمه','fee-blue',grid([tile('خالص فروش ماهانه',t.sales),tile('حق‌الزحمه ناخالص',t.gross)]))+
  section('کسورات و اضافات','fee-rose',grid([tile('مجموع کسورات محاسباتی',t.deductions),tile('مجموع اضافات محاسباتی',t.additions)]))+
  section('خالص و اقساط','fee-violet',grid([tile('خالص محاسباتی طبق فایل',t.calc),tile('مبلغ کل قسط طبق فایل',t.installment)]))+
  section('وضعیت پرداخت','fee-green',line('مبلغ با وضعیت پرداختی',t.paid)+line('مبلغ با وضعیت قسط پرداخت شود',t.installmentOnly));
  const history=fee.periods.map(q=>{const z=totals(q.rows),lines=line('ناخالص',z.gross)+line('نهایی',z.final);return lines?'<div class="fee-history-month"><h5>'+monthName(q.month)+'</h5>'+lines+'</div>':'';}).join('');
  body.innerHTML='<div class="fee-hero"><span>صورت‌حساب '+monthName(p.month)+'</span>'+
  (has(t.final)?'<span>جمع مبلغ نهایی طبق فایل مالی</span><strong>'+esc(money(t.final))+'</strong>':'')+
  '<div>'+status.map(badge).join(' ')+'</div></div>'+
  overview+
  p.rows.map((r,i)=>rowDetails(r,i,p.rows.length)).join('')+
  (history?'<details class="fee-color-card fee-details fee-history fee-slate"><summary>سوابق و مقایسه ماهانه</summary><div class="fee-history-list">'+history+'</div></details>':'')+
  '<p class="fee-note">وضعیت‌ها مطابق فایل مالی هستند؛ به معنی تأیید تراکنش بانکی نیستند. قسط از مبلغ نهایی دوباره کسر نمی‌شود. مبالغ گرد شده‌اند.</p>';
 }
 select.onchange=show;show();
}
