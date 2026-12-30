const icons=["<path d=\"M4 19V5m0 14h16M8 15v-4m4 4V7m4 8v-6m4 6V3\"/>", "<rect x=\"3\" y=\"3\" width=\"7\" height=\"7\" rx=\"1\"/><rect x=\"14\" y=\"3\" width=\"7\" height=\"7\" rx=\"1\"/><rect x=\"3\" y=\"14\" width=\"7\" height=\"7\" rx=\"1\"/><rect x=\"14\" y=\"14\" width=\"7\" height=\"7\" rx=\"1\"/>", "<path d=\"M12 3 2 20h20L12 3Zm0 6v4m0 3v1\"/>", "<path d=\"m3 7 9-4 9 4v10l-9 4-9-4V7Zm0 0 9 5 9-5m-9 5v9\"/><path d=\"m8 5 9 5\"/>", "<path d=\"m12 2 3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1Z\"/>", "<circle cx=\"12\" cy=\"12\" r=\"9\"/><circle cx=\"12\" cy=\"12\" r=\"5\"/><path d=\"m12 12 9-9m-4 0h4v4\"/>"];const names=["فروش تعدادی","وضعیت گروه‌های کالایی","کالاهای بحرانی","کالاهای فراموش‌شده","کالاهای طلایی","مأموریت این هفته"];
const hero=`<svg class="heroart" viewBox="0 0 120 100" fill="none" aria-hidden="true"><circle cx="58" cy="50" r="44" fill="white" opacity=".07"/><path d="M18 78h88M25 74V53h16v21m9 0V39h16v35m9 0V23h16v51" stroke="white" stroke-width="2.5" opacity=".65" stroke-linejoin="round"/><path d="m22 43 25-16 19 5 29-20m-12 0h12v12" stroke="#f5b8c2" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>`
const opp=`<svg class="oppart" viewBox="0 0 90 90" fill="none" aria-hidden="true"><circle cx="45" cy="45" r="38" fill="#f6e8eb"/><circle cx="45" cy="45" r="25" stroke="#78101e" stroke-width="2"/><circle cx="45" cy="45" r="16" stroke="#78101e" stroke-width="2"/><circle cx="45" cy="45" r="6" fill="#78101e"/><path d="m45 45 29-29m-12 0h12v12" stroke="#78101e" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>`
const view=document.querySelector('#view'), notice=document.querySelector('#notice'), exit=document.querySelector('#exit')
const esc=x=>String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const digits=new Intl.NumberFormat('fa-IR',{maximumFractionDigits:2})
const num=x=>digits.format(Number(x))
const money=x=>num(x/10)+' تومان'
function panel(i,desc,body){
  return `<details class="panel" id="p${i}"><summary><span class="vector v${i}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true">${icons[i]}</svg></span>
  <span class="paneltext"><b>${names[i]}</b><small>${desc}</small></span><span class="arrow">‹</span></summary>
  <div class="inside">${body||'موردی در فهرست منتخب نیست.'}</div></details>`
}
function nearbyPanel(){
  return `<details class="panel" id="nearby"><summary><span class="paneltext">
    <b>عملکرد نزدیک‌ترین شعبه‌ها</b><small>در دست توسعه</small>
    </span><span class="arrow">‹</span></summary><div class="inside">در دست توسعه</div></details>`
}
const exactDigits=new Intl.NumberFormat('fa-IR',{maximumFractionDigits:20})
function dailyValue(value,unit,large=false,signed=false,exact=false){
  if(value==null)return 'نامشخص'
  const toman=unit==='irr', amount=Math.abs(value)/(toman?10:1)
  const scale=exact||!toman?1:amount>=1e9?1e9:amount>=1e6?1e6:1
  const label=!toman?'واحد':scale===1e9?'میلیارد تومان':scale===1e6?'میلیون تومان':'تومان'
  const sign=value<0?'−':signed&&value>0?'+':''
  const digits=exact||amount<0.01?exactDigits.format(amount):num(amount/scale)
  return `<bdi dir="ltr">${sign}${digits}</bdi> ${large?`<span>${label}</span>`:label}`
}
function signal(d){
  const a=d.irr[2],q=d.qty[2]
  if(a==null||q==null)return ''
  if(a>0&&q>0)return 'مبلغ و تعداد فروش هر دو بیشتر شده‌اند.'
  if(a>0&&q<0)return 'مبلغ بیشتر و تعداد کمتر شده است. تغییر قیمت یا ترکیب کالاها می‌تواند اثر داشته باشد.'
  if(a<0&&q>0)return 'تعداد بیشتر و مبلغ کمتر شده است. شاید مبلغ دریافتی به ازای هر واحد پایین‌تر آمده باشد.'
  if(a<0&&q<0)return 'مبلغ و تعداد فروش هر دو کمتر شده‌اند.'
  return 'مبلغ یا تعداد فروش بدون تغییر مانده است.'
}
function dailyBars(now,base,delta){
  if(now==null||base==null||delta==null)return ''
  const low=Math.min(0,now,base),high=Math.max(0,now,base)
  const size=high-low||1
  const zero=100*high/size
  function bar(v,cls){
    const width=100*Math.abs(v)/size
    const x=v<0?zero:zero-width
    return `<svg viewBox="0 0 100 4" preserveAspectRatio="none" aria-hidden="true">
      <rect x="${x}" width="${width}" height="4" class="${cls}"/>
      ${low<0&&high>0?`<path d="M${zero} 0v4" stroke="#26262b" stroke-width=".6"/>`:''}</svg>`
  }
  return [bar(now,'current'),bar(base,'base')]
}
function periodMetric(d,days,row){
  const out={...d};
  for(const u of ['irr','qty']){
    const [a,b,c,p]=d[u],now=row?.['actual_'+u]??(a==null?null:a*days),base=row?.['expected_'+u]??(b==null?null:b*days);
    out[u]=[now,base,c==null?null:(now-base),p];
  }return out
}
// Two measures share the same compact comparison table. No change to source calculations.
function compactValue(value,unit){
  if(value==null||!Number.isFinite(value))return '<span class="cc-unknown" aria-label="نامشخص">—</span>'
  const amount=Math.abs(unit==='irr'?value/10:value)
  let scale=1,label=unit==='irr'?'تومان':''
  if(unit==='irr'){
    if(amount>=1e9){scale=1e9;label='میلیارد تومان'}
    else if(amount>=1e6){scale=1e6;label='میلیون تومان'}
    else if(amount>=1e3){scale=1e3;label='هزار تومان'}
  }
  const v=amount/scale
  const digits=v>0&&v<.005?'کمتر از ۰٫۰۱':num(v)
  return `<bdi dir="ltr">${value<0?'−':''}${digits}</bdi>${label?`<span class="cc-unit">${label}</span>`:''}`
}
function compactChange(base,delta,pct){
  if(!(base>0)||delta==null||pct==null||!Number.isFinite(pct))return '<span class="cc-unknown" aria-label="نامشخص">—</span>'
  const cls=delta>0?'cc-up':delta<0?'cc-down':'cc-flat'
  return `<span class="cc-change ${cls}"><bdi dir="ltr">${pct>0?'+':''}${num(pct)}٪</bdi></span>`
}
// Paired miniature bars use the same scale within each row, never rounded display values.
function compactBarPair(now,base,delta){
  if(![now,base,delta].every(Number.isFinite)||now<0||base<0||Math.max(now,base)===0)return ['','']
  const max=Math.max(now,base),trend=delta>0?'gain':delta<0?'decline':'flat'
  const bar=(value,kind)=>`<span class="cc-mini-track" aria-hidden="true"><span class="cc-mini-fill cc-mini-${kind}" style="width:${value/max*100}%"></span></span>`
  return [bar(now,trend),bar(base,'reference')]
}
// Whole-card color follows the same monetary difference shown in the card footer.
function compactTone(d,mtd,row){
  const values=(mtd?periodMetric(d,d.days,row):d).irr
  const [now,base,gap]=values
  if(![now,base,gap].every(Number.isFinite))return 'cc-tone-neutral'
  return gap>0?'cc-tone-gain':gap<0?'cc-tone-decline':'cc-tone-neutral'
}
function dailyBlock(d,critical=false,mtd=false,row=null){
  if(mtd)d=periodMetric(d,d.days,row);
  const gap=d.irr[2],previous=d.regular+d.voucher
  const incomplete=d.days!==previous||d.days===0
  const content=['irr','qty'].map(unit=>{
    const [now,base,delta,pct]=d[unit]
    const [currentBar,referenceBar]=compactBarPair(now,base,delta)
    return `<tr><th scope="row">${unit==='irr'?'مبلغ':'تعداد'}</th><td class="cc-current">${compactValue(now,unit)}${currentBar}</td><td>${compactValue(base,unit)}${referenceBar}</td><td>${compactChange(base,delta,pct)}</td></tr>`
  }).join('')
  const diff=gap==null?'اختلاف مبلغ نامشخص':gap<0?(mtd?'کسری فروش':'کسری روزانه'):gap>0?(mtd?'افزایش فروش':'افزایش روزانه'):'بدون اختلاف مبلغ'
  return `<div class="dailyBlock compact-card-metrics">
    <table class="cc-table" aria-label="${mtd?'مقایسه فروش تجمعی با مدت مشابه ماه قبل':'مقایسه میانگین فروش روزانه'}">
      <thead><tr><th scope="col">فروش</th><th scope="col">${mtd?'ماه جاری':'روزانه جاری'}</th><th scope="col">${mtd?'مدت مشابه قبل':'مبنای روزانه'}</th><th scope="col">تغییر</th></tr></thead>
      <tbody>${content}</tbody>
    </table>
    ${incomplete?`<p class="cc-warning">پوشش روزها: ${num(d.days)} / ${num(previous)} · مقایسه نامشخص در صورت نبود داده</p>`:''}
    <details class="cc-details">
      <summary><span class="cc-difference ${gap<0?'cc-down':gap>0?'cc-up':'cc-flat'}"><span>${diff}</span>${gap!=null&&gap!==0?`<strong>${compactValue(Math.abs(gap),'irr')}</strong>`:''}</span><span class="cc-more">جزئیات ‹</span></summary>
      <div class="cc-exact"><p>${mtd?'فروش تجمعی؛ مقایسه مدت مشابه ماه قبل':'میانگین روزانه؛ مقایسه با مبنای تاریخی'} · ${num(d.days)} روز / ${num(previous)} روز${d.voucher>0?` · ${num(d.voucher)} روز کالابرگی`:''}</p>
      ${['irr','qty'].map(unit=>`<div><b>${unit==='irr'?'مبلغ دقیق':'تعداد دقیق'}</b>${(mtd?['جاری','مدت مشابه قبل','اختلاف']:['جاری','مبنا','اختلاف']).map((label,i)=>`<span>${label}<strong>${dailyValue(d[unit][i],unit,false,i===2,true)}</strong></span>`).join('')}</div>`).join('')}
      </div>
    </details>
  </div>`
}
function dailyArt(kind){
  const paths={
    sales:'<path d="M10 28h42v27H10z" fill="#ffead0"/><path d="M16 33h12v22H16zm18 0h12v11H34z" fill="#ae163c"/><path d="M6 22 13 9h36l7 13v3q-5 10-12 0-7 10-13 0-7 10-13 0-7 10-12 0z" fill="#ff7c78"/><path d="m22 10-4 12m13-12v12m9-12 4 12M6 55h50"/><path fill="#ffe38b" d="m51 3 2 6 6 2-6 2-2 6-2-6-6-2 6-2z"/>',
    p1:'<path d="M7 27 32 14l25 13-25 13z" fill="#d2baff"/><path d="m7 36 25 13 25-13M7 45l25 13 25-13"/><path d="M32 6v15m-7-8h14"/>',
    p2:'<path d="M27 12q5-8 10 0l22 38q3 6-5 6H10q-8 0-5-6z" fill="#ffb5af"/><path d="M32 25v12m0 8v1" stroke-width="6"/>',
    p3:'<circle cx="32" cy="35" r="22" fill="#ffd794"/><path d="M32 20v16l10 5M6 16 17 7m30 0 11 9M18 53l-4 5m32-5 4 5"/>',
    p4:'<path d="M16 16H5q0 20 17 20m26-20h11q0 20-17 20M32 43v11m-12 2h24"/><path d="M15 8h34q0 35-17 35T15 8z" fill="#ffca37"/><path d="m32 14 3 6 7 1-5 5 1 7-6-4-6 4 1-7-5-5 7-1z" fill="#fff9ce" stroke-width="1.5"/>',
    p5:'<path d="m20 36-8 23 14-6 6 5 6-5 14 6-8-23" fill="#77e2ae"/><circle cx="32" cy="26" r="20" fill="#c0f8d7"/><path d="m22 26 7 7 14-15" stroke-width="5"/>',
    nearby:'<path d="M17 37h-6L4 56l18-4 19 5 19-4-7-18h-6" fill="#b9ddff"/><path d="M32 49Q0 17 22 8a18 18 0 0 1 20 0Q64 17 32 49z" fill="#69b7ff"/><circle cx="32" cy="22" r="7" fill="white"/>'
  }
  return `<svg viewBox="0 0 64 64" aria-hidden="true" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-linecap="round" stroke-width="3">${paths[kind]}</svg>`
}
function styleDailyPanels(){
  for(const panel of view.querySelectorAll('.panel')){
    panel.classList.add('dailyPanel')
    const summary=panel.querySelector('summary')
    if(!summary.querySelector('.vector'))summary.insertAdjacentHTML('afterbegin','<span class="vector"></span>')
    summary.querySelector('.vector').innerHTML=dailyArt(panel.id)
  }
  view.querySelectorAll('#p4 article:not(.compact-product)').forEach((card,i)=>{
    card.insertAdjacentHTML('afterbegin',`<span class="goldRank">${dailyArt('p4')}رتبه ${num(i+1)}</span>`)
  })
  view.querySelectorAll('#nearby article').forEach(card=>{
    card.insertAdjacentHTML('afterbegin',`<span class="mapPin">${dailyArt('nearby')}</span>`)
  })
}
// One mounted metric card; both modes reuse the same verified report values.
function overviewGeometry(now,base,delta){
  if(![now,base,delta].every(Number.isFinite))return null
  let low=Math.min(0,now,base),high=Math.max(0,now,base)
  const span=high-low
  if(!span){high=1}else {if(high>0)high+=span*.10;if(low<0)low-=span*.10}
  // Map actual zero to the edge for non-negative sales; preserve a signed axis for returns.
  const x=v=>100*(v-low)/(high-low)
  return {zero:x(0),start:Math.min(x(0),x(now)),width:Math.abs(x(now)-x(0)),reference:x(base),signed:low<0}
}
function overviewPair(d,unit,mtd,reference){
  const [now,base,delta,pct]=d[unit]
  const valid=[now,base,delta].every(Number.isFinite)
  const color=valid?(delta>0?'gain':delta<0?'decline':'neutral'):'neutral'
  const percent=valid&&base>0&&Number.isFinite(pct)?'<bdi dir="ltr">'+(pct>0?'+':'')+num(pct)+'٪</bdi>':'نامشخص'
  const label=mtd?'فروش مدت مشابه ماه قبل':'میانگین فروش گذشته'
  const g=overviewGeometry(now,base,delta)
  const title=mtd?'فروش از ابتدای ماه':'میانگین فروش روزانه'
  const trend=valid?(delta>0?'▲ رشد':delta<0?'▼ افت':'بدون تغییر'):'مقایسه نامشخص'
  return `<div class="switch-metric-body">
    <div class="switch-kpi-heading"><h2>${title}</h2><span class="switch-trend">${trend}</span></div>
    <div class="switch-kpi">${dailyValue(now,unit,true)}</div>
    <div class="switch-benchmark"><span class="switch-benchmark-label"><i aria-hidden="true"></i>${label}</span><strong>${dailyValue(base,unit)}</strong></div>
    ${g?`<div class="switch-chart" role="img" aria-label="${esc(label)}: ${esc(unit==='irr'?num(base/10)+' تومان':num(base)+' واحد')}؛ فروش جاری: ${esc(unit==='irr'?num(now/10)+' تومان':num(now)+' واحد')}" style="--reference:${g.reference}%;--zero:${g.zero}%;--bar-start:${g.start}%;--bar-width:${g.width}%">
      <div class="switch-chart-track"><span class="switch-chart-fill"></span></div>
      ${g.signed?'<span class="switch-chart-zero" aria-hidden="true"></span>':''}<span class="switch-chart-reference" aria-hidden="true"></span>
    </div>`:'<div class="switch-unavailable">داده کافی برای رسم مقایسه وجود ندارد.</div>'}
    <div class="switch-stats"><div><span>درصد تغییر</span><strong>${percent}</strong></div><div><span>${mtd?'اختلاف تجمعی':'اختلاف روزانه'}</span><strong>${dailyValue(valid?delta:null,unit,false,true)}</strong></div></div>
    <details class="switch-exact"><summary>مقادیر دقیق</summary>
      ${mtd&&Array.isArray(reference)&&reference.length===2?`<p>بازه مقایسه: <bdi dir="ltr">${esc(reference[0])}</bdi> تا <bdi dir="ltr">${esc(reference[1])}</bdi></p>`:''}
      ${[mtd?'ماه جاری':'روزانه جاری',label,'اختلاف'].map((l,i)=>`<div class="switch-exact-row"><span>${l}</span><strong>${dailyValue(d[unit][i],unit,false,i===2,true)}</strong></div>`).join('')}
    </details>
  </div>`
}
function overviewTone(d,unit){
  const [a,b,c]=d[unit]
  return [a,b,c].every(Number.isFinite)?c>0?'gain':c<0?'decline':'neutral':'neutral'
}
function salesModeLabel(d,unit){
  const tone=overviewTone(d,unit),valid=d[unit].slice(0,3).every(Number.isFinite)
  const status=tone==='gain'?'رشد':tone==='decline'?'افت':valid?'بدون تغییر':'مقایسه نامشخص'
  return (unit==='qty'?'فروش تعدادی':'فروش ریالی')+'، '+status
}
function mountOverview(r,mode){
  const card=view.querySelector('#sales-switch-card');if(!card)return
  const mtd=r.comparison==='mtd',d=mtd?periodMetric(r.store.daily,r.period_days,r.store):r.store.daily
  const measure=card.querySelector('.switch-metric')
  const buttons=[...card.querySelectorAll('[data-sales-mode]')]
  function change(unit,animate=false){
    if(unit!=='irr'&&unit!=='qty')return
    const exact=measure.querySelector('.switch-exact')?.open
    card.dataset.mode=unit;card.dataset.tone=overviewTone(d,unit)
    for(const b of buttons)b.setAttribute('aria-pressed',String(b.dataset.salesMode===unit))
    measure.innerHTML=overviewPair(d,unit,mtd,r.reference)
    if(exact)measure.querySelector('.switch-exact').open=true
    if(animate&&typeof measure.animate==='function'&&!window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches)
      measure.animate([{opacity:.55,transform:'translateY(3px)'},{opacity:1,transform:'translateY(0)'}],{duration:210,easing:'ease-out'})
  }
  // Each half keeps its own trend color, including the inactive half.
  for(const b of buttons){
    b.dataset.salesTone=overviewTone(d,b.dataset.salesMode)
    b.setAttribute('aria-label',salesModeLabel(d,b.dataset.salesMode))
    b.onclick=()=>{if(card.dataset.mode!==b.dataset.salesMode)change(b.dataset.salesMode,true)}
  }
  change(mode)
}
function dailyHeader(r,mode='irr'){
  const s=r.store,d=s.daily,mtd=r.comparison==="mtd",main=mtd?periodMetric(d,r.period_days,s):d
  return `<div class="dailySummary compact-summary">
    <div id="sales-switch-card" class="sales-switch-card" data-mode="${mode}" data-tone="${overviewTone(main,mode)}">
      <div class="sales-mode-switch" role="group" aria-label="نوع نمایش فروش"><span class="sales-switch-thumb" aria-hidden="true"></span>
        ${['qty','irr'].map(unit=>`<button type="button" data-sales-mode="${unit}" data-sales-tone="${overviewTone(main,unit)}" aria-pressed="${mode===unit}" aria-label="${salesModeLabel(main,unit)}">${unit==='qty'?'فروش تعدادی':'فروش ریالی'}</button>`).join('')}
      </div>
      <div class="switch-metric" aria-live="polite">${overviewPair(main,mode,mtd,r.reference)}</div>
    </div>
    ${mtd&&r.source_latest>r.week_end?`<p class="overview-warning">آخرین داده: ${esc(r.source_latest)}؛ گزارش مقایسه تا ${esc(r.week_end)}.</p>`:""}
  </div>
    ${panel(1,num(r.categories.length)+' گروه · '+(mtd?'مدت مشابه ماه قبل':'میانگین روزانه'),r.categories.map((c,i)=>
      `<div class="group compact-group cc-tone ${compactTone(c.daily,mtd,c)}"><div class="cc-group-head"><b>${esc(c.category_name)}</b><button type="button" data-group="${i}">بررسی گروه ‹</button></div>${dailyBlock(c.daily,false,mtd,c)}</div>`).join(''))}`
}
function dashboard(data,group=-1,reset=false){
  const {report:r,progress,reasons,version}=data,s=r.store,mtd=r.comparison==="mtd"
  if(r.limited){
    view.innerHTML=`<section class="hero">${esc(r.week_start)} تا ${esc(r.week_end)}
      <p>${num(r.week_days)} روز ثبت شده ${mtd?`از ${num(r.period_days)} روز · دوره قبل ${num(r.history_days)} روز`:""}</p>
      ${mtd?`<p>مدت مشابه ماه قبل: ${esc(r.reference[0])} تا ${esc(r.reference[1])}</p>`:""}
      ${r.observed?`خالص روزهای ثبت‌شده ${money(r.observed.net)} · ${num(r.observed.qty)} واحد`:'فروش این دوره در دسترس نیست'}</section>
      <p>داده کافی برای مقایسه یا پیشنهاد اقدام نداریم. روزهای ثبت‌نشده صفر محسوب نمی‌شوند.</p>`+nearbyPanel(data.nearby)
    window.renderFees?.(data);addRefresh(r,data);return
  }
  const mode=!reset&&view.querySelector('#sales-switch-card')?.dataset.mode==='qty'?'qty':'irr'
  const opened=reset?[]:[...view.querySelectorAll('details[open]')].map(d=>d.id)
  const state=(p,k)=>progress.find(([code,kind])=>code===p&&kind===k)?.[2]
  const pct=x=>x==null?'درصد نامشخص':`<bdi>${num(x)}٪</bdi>`
  const critical=group<0?r.critical:new Map(Object.entries(r.critical_by_category)).get(r.categories[group].category_code)||[]
  const daily=r.schema_version===2||r.schema_version===3
  function products(items,golden=false,forgotten=false){
    return items.map((p,i)=>`<article class="product${daily?' compact-product cc-tone '+compactTone(p.daily,mtd,p):''}">${daily?`<div class="cc-product-head"><h3>${esc(p.product_name)}</h3><span class="cc-code">${golden?'رتبه '+num(i+1)+' · ':''}<bdi dir="ltr">${esc(p.product_code)}</bdi></span></div>`:`<small>${num(i+1)} · ${esc(p.product_code)}</small><h3>${esc(p.product_name)}</h3>`}
    ${daily?dailyBlock(p.daily,!golden&&!forgotten,mtd,p)+(forgotten?'<p class="cc-action">موجودی قفسه، قیمت و چیدمان را بررسی کنید.</p>':''):`
    فروش ${money(p.actual_irr)} · مبنا ${money(p.expected_irr)}
    <p>تعداد ${num(p.actual_qty)} · مبنا ${num(p.expected_qty)}</p>
    ${golden?'':`<p class="loss">فاصله ${money(p.gap_irr)}</p>`}`}
</article>`).join('')
  }
  view.innerHTML=`${daily?dailyHeader(r,mode):`  <h2>عملکرد هفته اخیر</h2><section class="hero">${hero}<small>فروش خالص بدون مالیات</small>
  <div class="amount">${money(s.actual_irr)}</div><p>مبنای تاریخی ${money(s.expected_irr)} · ${pct(s.change_irr_pct)}</p></section>
  <section class="opportunity">${opp}<h3>فاصله تا مبنای تاریخی</h3><b>${money(r.opportunity_irr)}</b><p>${esc(r.warning)}</p></section>
  ${panel(0,num(s.actual_qty)+' واحد','مبنای تاریخی '+num(s.expected_qty)+' · '+pct(s.change_qty_pct))}
  ${panel(1,num(r.categories.length)+' گروه',r.categories.map((c,i)=>`<div class="group"><b>${esc(c.category_name)}</b>
  <p>${money(c.actual_irr)} · مبنا ${money(c.expected_irr)}</p>
  <div class="line"><span class="pill ${c.gap_irr<=0?'good':''}">${pct(c.change_irr_pct)}</span><button data-group="${i}">بررسی گروه</button></div></div>`).join(''))}
`}
  ${panel(2,group<0?'تا ۵ کالا در کل فروشگاه':esc(r.categories[group].category_name),(group<0?'':'<button data-group="-1">همه گروه‌ها</button>')+products(critical))}
  ${panel(3,num(r.forgotten_candidate_count)+' مورد · فروش صفر لزوماً اتمام موجودی نیست',products(r.forgotten,false,true)||(daily?'کالایی با فروش ثبت‌شده صفر در دوره مقایسه پیدا نشد.':''))}
  ${panel(4,'تا ۲۰ کالا با بیشترین فروش منتخب',products(r.golden,true))}
  ${nearbyPanel(data.nearby)}
  <small>${daily?(mtd?'اولویت اقدام با بیشترین افت تجمعی مبلغ فروش است. روزهای بدون داده صفر نیستند.':'اولویت اقدام با بیشترین افت مبلغ روزانه است. روزهای بدون داده صفر نیستند.'):'پوشش فهرست کالاها و کامل بودن روزها در منبع تأیید نشده است.'}</small>`
  if(daily){styleDailyPanels();mountOverview(r,mode)}
  view.querySelectorAll('[data-group]').forEach(b=>b.onclick=()=>{
    dashboard(data,Number(b.dataset.group))
    const el=document.querySelector('#p2');el.open=true;el.scrollIntoView()
  })
  window.renderFees?.(data);
  opened.forEach(id=>{const panel=document.getElementById(id);if(panel)panel.open=true})
  addRefresh(r,data);
}
function addRefresh(r,data){
  const bar=document.createElement('div')
  bar.className='overview-store'
  const text=document.createElement('div');text.className='overview-store-text'
  let name=String(r.store_name??r.store?.store_name??'فروشگاه').trim()
  const code=String(r.store_code??r.store?.store_code??'')
  // Only strip the redundant standard prefix; preserve arbitrary branch names.
  if(code&&name.startsWith('فروشگاه '+code))name=name.slice(('فروشگاه '+code).length).replace(/^\s*[-–·:،]\s*/,'').trim()||'فروشگاه'
  const title=document.createElement('strong');title.textContent=name
  const meta=document.createElement('div');meta.className='overview-store-meta'
  const badge=document.createElement('bdi');badge.className='overview-code';badge.textContent=code
  const range=document.createElement('span');range.textContent=r.week_start+' تا '+r.week_end
  meta.append(badge,range);text.append(title,meta)
  const refresh=document.createElement('button');refresh.className='overview-refresh';refresh.type='button';refresh.textContent='↻';refresh.setAttribute('aria-label','بررسی گزارش جدید');refresh.title='بررسی گزارش جدید';refresh.onclick=()=>window.zeroRefresh()
  const status=String(window.zeroStatus||'')
  if(status.includes('آفلاین')||status.includes('ذخیره‌شده')||data.synthetic!==false){
    const note=document.createElement('div');note.className='overview-status'
    note.textContent=data.synthetic!==false?'داده آزمایشی':'نسخه آفلاین';text.append(note)
  }
  bar.append(text,refresh);view.prepend(bar)
  // Mount inside the authenticated dashboard so it disappears automatically on logout.
  const home=document.createElement('button')
  home.id='dashboard-home';home.className='dashboard-home';home.type='button'
  home.setAttribute('aria-label','بازگشت به صفحه اصلی و پاک کردن فیلترها')
  home.title='بازگشت به صفحه اصلی'
  home.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M3 10.5 12 3l9 7.5"/><path d="M5.5 9.5V20h4.2v-6h4.6v6h4.2V9.5"/></svg>'
  home.onclick=()=>{
    // Rebuild from the already decrypted report, not a network request.
    dashboard(data,-1,true)
    view.querySelector('#dashboard-home')?.focus({preventScroll:true})
    const reduced=window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches
    window.scrollTo({top:0,left:0,behavior:reduced?'auto':'smooth'})
  }
  view.append(home)
}

window.renderReport=dashboard;
