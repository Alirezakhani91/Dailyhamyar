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
function nearbyPanel(nearby){
  if(!nearby)return ''
  const {status,items}=nearby
  const label={unmatched:'کد فروشگاه در اطلس پیدا نشد',ambiguous:'چند رکورد با این کد در اطلس وجود دارد',invalid:'مشخصات مکانی نامعتبر است',unavailable:'اطلس در دسترس نیست'}[status]
  const sales=x=>{
    if(x.actual!=null)return 'فروش روزانه ثبت‌شده در اطلس · '+num(x.actual)+' (واحد اعلام نشده)'
    const band=x.estimate||x.range
    if(band){
      const amount=band.startsWith('+')?num(band.slice(1))+' و بیشتر':band.split('-').map(num).join(' تا ')
      return (x.estimate?'فروش روزانه تخمینی':'بازه فروش روزانه در اطلس')+' · '+esc(amount)+' میلیون تومان'
    }
    return 'اطلاعات فروش موجود نیست'
  }
  return `<details class="panel" id="nearby"><summary><span class="paneltext">
    <b>عملکرد نزدیک‌ترین فروشگاه‌ها</b><small>${label||num(items.length)+' فروشگاه در شعاع هزار متر'}</small>
    </span><span class="arrow">‹</span></summary><div class="inside">
    ${items.map(x=>`<article class="product"><small>${esc(x.brand)} · ${num(x.meters)} متر</small>
    <h3>${esc(x.name)}</h3>${x.grade?`<small>گرید <bdi dir="ltr">${esc(x.grade)}</bdi></small>`:''}<p>${sales(x)}</p></article>`).join('')||label||'فروشگاهی در این محدوده ثبت نشده است.'}
    </div></details>`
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
    <table class="cc-table" aria-label="${mtd?'مقایسه فروش تجمعی با دوره هم‌شمار ماه قبل':'مقایسه میانگین فروش روزانه'}">
      <thead><tr><th scope="col">فروش</th><th scope="col">${mtd?'ماه جاری':'روزانه جاری'}</th><th scope="col">${mtd?'هم‌شمار قبل':'مبنای روزانه'}</th><th scope="col">تغییر</th></tr></thead>
      <tbody>${content}</tbody>
    </table>
    ${incomplete?`<p class="cc-warning">پوشش روزها: ${num(d.days)} / ${num(previous)} · مقایسه نامشخص در صورت نبود داده</p>`:''}
    <details class="cc-details">
      <summary><span class="cc-difference ${gap<0?'cc-down':gap>0?'cc-up':'cc-flat'}"><span>${diff}</span>${gap!=null&&gap!==0?`<strong>${compactValue(Math.abs(gap),'irr')}</strong>`:''}</span><span class="cc-more">جزئیات ‹</span></summary>
      <div class="cc-exact"><p>${mtd?'فروش تجمعی؛ مقایسه دوره هم‌شمار ماه قبل':'میانگین روزانه؛ مقایسه با مبنای تاریخی'} · ${num(d.days)} روز / ${num(previous)} روز${d.voucher>0?` · ${num(d.voucher)} روز کالابرگی`:''}</p>
      ${['irr','qty'].map(unit=>`<div><b>${unit==='irr'?'مبلغ دقیق':'تعداد دقیق'}</b>${['جاری','مبنا','اختلاف'].map((label,i)=>`<span>${label}<strong>${dailyValue(d[unit][i],unit,false,i===2,true)}</strong></span>`).join('')}</div>`).join('')}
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
  view.querySelectorAll('#p5 article').forEach((card,i)=>{
    card.insertAdjacentHTML('afterbegin',`<span class="missionStep">${num(i+1)}</span>`)
  })
  view.querySelectorAll('#nearby article').forEach(card=>{
    card.insertAdjacentHTML('afterbegin',`<span class="mapPin">${dailyArt('nearby')}</span>`)
  })
}
// Compact overview; the existing calculations and detailed category/product views stay intact.
function overviewPair(d,unit,mtd){
  const [now,base,delta,pct]=d[unit]
  const color=[now,base,delta].every(Number.isFinite)?(delta>0?'gain':delta<0?'decline':'neutral'):'neutral'
  const percent=base>0&&delta!=null&&pct!=null?'<bdi dir="ltr">'+(pct>0?'+':'')+num(pct)+'٪</bdi>':'نامشخص'
  const bars=dailyBars(now,base,delta)
  const title=unit==='irr'?(mtd?'فروش از ابتدای ماه':'میانگین فروش روزانه'):(mtd?'فروش تعدادی تجمعی':'فروش تعدادی روزانه')
  return `<div class="dailyMetric overviewMetric ${color}">
    <div class="overview-title"><h2>${title}</h2>${color!=='neutral'?'<span class="overview-trend">'+(delta>0?'رشد':'افت')+'</span>':''}</div>
    <strong class="dailyKpi">${dailyValue(now,unit,true)}</strong>
    <div class="overview-bars">${bars[0]||''}
      <div class="dailyRow"><span>${mtd?'دوره هم‌شمار ماه قبل':'میانگین گذشته'}</span><b>${dailyValue(base,unit)}</b></div>${bars[1]||''}
    </div>
    <div class="overview-change">
      <div><span>تغییر</span><strong>${percent}</strong></div>
      <div><span>${mtd?'اختلاف تجمعی':'اختلاف روزانه'}</span><strong>${dailyValue(delta,unit,false,true)}</strong></div>
    </div>
    <details class="dailyExact overview-exact"><summary>مقادیر دقیق</summary>
      ${(mtd?['ماه جاری','ماه قبل','اختلاف']:['این هفته','گذشته','اختلاف']).map((label,i)=>`<div>${label} · ${dailyValue(d[unit][i],unit,false,i===2,true)}</div>`).join('')}
    </details>
  </div>`
}
function dailyHeader(r){
  const s=r.store,d=s.daily,mtd=r.comparison==="mtd",main=mtd?periodMetric(d,r.period_days,s):d
  return `<div class="dailySummary compact-summary">
    <div class="salesSpot">${overviewPair(main,'irr',mtd)}</div>
    ${overviewPair(main,'qty',mtd)}
    ${mtd&&r.source_latest>r.week_end?`<p class="overview-warning">آخرین داده: ${esc(r.source_latest)}؛ مقایسه هم‌شمار تا ${esc(r.week_end)}.</p>`:""}
    <details class="overview-basis"><summary>جزئیات مقایسه</summary>
      ${mtd?`<p>دوره معادل ماه قبل: ${esc(r.reference[0])} تا ${esc(r.reference[1])} · ${num(r.period_days)} روز هم‌شمار</p>`:""}
      <p>جمع فروش خالص بدون مالیات · ${dailyValue(s.actual_irr,'irr',false,false,true)}</p>
      <p>${signal(d)}</p>
      ${mtd?`<p>میانگین روزانه جاری: ${dailyValue(d.irr[0],'irr')} · ماه قبل: ${dailyValue(d.irr[1],'irr')}</p><p>میانگین تعداد روزانه جاری: ${dailyValue(d.qty[0],'qty')} · ماه قبل: ${dailyValue(d.qty[1],'qty')}</p>`:`<p>سابقه ${num(r.history_days)} روز · ${num(d.regular)} عادی و ${num(d.voucher)} کالابرگی فرضی</p><p>این هفته · ${num(7-r.voucher_days)} روز عادی و ${num(r.voucher_days)} کالابرگی فرضی</p>`}
      <p>فقط روزهای ثبت‌شده محاسبه شده‌اند. تغییرها علت قطعی را نشان نمی‌دهند.</p>
    </details>
  </div>
    ${panel(1,num(r.categories.length)+' گروه · '+(mtd?'دوره هم‌شمار':'میانگین روزانه'),r.categories.map((c,i)=>
      `<div class="group compact-group cc-tone ${compactTone(c.daily,mtd,c)}"><div class="cc-group-head"><b>${esc(c.category_name)}</b><button type="button" data-group="${i}">بررسی گروه ‹</button></div>${dailyBlock(c.daily,false,mtd,c)}</div>`).join(''))}`
}
function dashboard(data,group=-1){
  const {report:r,progress,reasons,version}=data,s=r.store,mtd=r.comparison==="mtd"
  names[5]=mtd?"مأموریت‌های بهبود ماه":"مأموریت این هفته"
  if(r.limited){
    view.innerHTML=`<section class="hero">${esc(r.week_start)} تا ${esc(r.week_end)}
      <p>${num(r.week_days)} روز ثبت شده ${mtd?`از ${num(r.period_days)} روز · دوره قبل ${num(r.history_days)} روز`:""}</p>
      ${mtd?`<p>ماه قبل: ${esc(r.reference[0])} تا ${esc(r.reference[1])}</p>`:""}
      ${r.observed?`خالص روزهای ثبت‌شده ${money(r.observed.net)} · ${num(r.observed.qty)} واحد`:'فروش این دوره در دسترس نیست'}</section>
      <p>داده کافی برای مقایسه یا پیشنهاد اقدام نداریم. روزهای ثبت‌نشده صفر محسوب نمی‌شوند.</p>`+nearbyPanel(data.nearby)
    window.renderFees?.(data);addRefresh(r,data);return
  }
  const opened=[...view.querySelectorAll('details[open]')].map(d=>d.id)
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
  view.innerHTML=`${daily?dailyHeader(r):`  <h2>عملکرد هفته اخیر</h2><section class="hero">${hero}<small>فروش خالص بدون مالیات</small>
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
  ${panel(5,daily&&!r.missions.length?'افت قابل تأیید برای اقدام نداریم':num(r.missions.length)+' پیشنهاد برای بررسی',r.missions.map(m=>`<article class="product"><b>${esc(m.product_name)}</b><p>${esc(m.suggestion)}</p>
</article>`).join(''))}
  ${nearbyPanel(data.nearby)}
  <small>${daily?(mtd?'اولویت اقدام با بیشترین افت تجمعی مبلغ فروش است. روزهای بدون داده صفر نیستند.':'اولویت اقدام با بیشترین افت مبلغ روزانه است. روزهای بدون داده صفر نیستند.'):'پوشش فهرست کالاها و کامل بودن روزها در منبع تأیید نشده است.'}</small>`
  if(daily)styleDailyPanels()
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
}

window.renderReport=dashboard;
