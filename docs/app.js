'use strict';
(() => {
  const $ = selector => document.querySelector(selector)
  const $$ = selector => [...document.querySelectorAll(selector)]
  const { samples, hero, score, oil, scale, depth } = window.NUTRISCAN
  const names = ['热量', '重量', '蛋白质', '碳水', '脂肪']
  const labels = { cafe1:'第一食堂', cafe2:'第二食堂', dfood:'中餐', dfood_clean:'中餐去重' }
  const methods = {
    released:'ResNet-50 · 作者权重', resnet_dfood:'ResNet-50 · 中餐微调',
    zero:'Qwen · 零样本', n5k:'Qwen · 第一食堂 LoRA',
    joint:'Qwen · 联合 LoRA', seg:'Qwen · 分割估重查表'
  }
  const units = index => index === 0 ? 'kcal' : 'g'
  const fmt = (n, precision = 2) => Number(n).toFixed(precision)
  const select = (buttons, item) => buttons.forEach(btn => btn.setAttribute('aria-pressed', btn === item))
  function controls(key, update) {
    const buttons = $$('[data-' + key + ']')
    const activate = item => { select(buttons, item); update(item.dataset[key]) }
    buttons.forEach(btn => btn.addEventListener('click', () => activate(btn)))
    activate(buttons.find(btn => btn.getAttribute('aria-pressed') === 'true') || buttons[0])
  }
  // Header and dialogs
  const menu = $('.nav-toggle')
  function toggleNav(open) {
    $('#site-nav').classList.toggle('open',open)
    menu.setAttribute('aria-expanded',open)
    menu.setAttribute('aria-label',open ? '收起导航' : '打开导航')
    menu.querySelector('use').setAttribute('href',open ? '#x' : '#menu')
  }
  menu.addEventListener('click',() => toggleNav(menu.getAttribute('aria-expanded') !== 'true'))
  document.addEventListener('click',event => {if(!menu.contains(event.target)) toggleNav(false)})
  document.addEventListener('keydown',event => {
    if(event.key==='Escape' && menu.getAttribute('aria-expanded')==='true'){toggleNav(false);menu.focus()}
  })
  $$('dialog').forEach(dialog => {
    dialog.querySelector('[data-close]').addEventListener('click', () => dialog.close())
    dialog.addEventListener('click', e => {
      if(e.target!==dialog) return
      const r=dialog.getBoundingClientRect()
      if(e.clientX<r.left || e.clientX>r.right || e.clientY<r.top || e.clientY>r.bottom) dialog.close()
    })
  })
  const film = $('#film'), filmState=$('#film-state')
  const filmTitle=filmState.textContent, filmURL=film.querySelector('source').src
  let useBlob=false, localMovie
  // Native range streaming on supporting hosts and direct playback on file://.
  // A simple static server may ignore Range. In this case a Blob restores seeking.
  if(/^https?:/.test(filmURL)){
    fetch(filmURL,{method:'HEAD'}).then(res=>{
      useBlob=res.ok && !/bytes/i.test(res.headers.get('accept-ranges')||'')
    }).catch(()=>{})
  }
  async function fetchMovie(){
    const r=await fetch(filmURL,{headers:{Range:'bytes=0-1'}})
    if(r.status===206) {useBlob=false;return null}
    if(!r.ok) throw Error('video unavailable')
    return URL.createObjectURL(await r.blob())
  }
  $$('[data-play]').forEach(btn => btn.addEventListener('click', async () => {
    $('#cinema').showModal()
    if(useBlob && !film.hasAttribute('src')){
      filmState.textContent='正在加载短片…'
      try {
        localMovie ||= fetchMovie()
        const file=await localMovie
        if(file && !film.hasAttribute('src'))film.src=file
      } catch {
        useBlob=false
      }
    }
    if(!$('#cinema').open)return
    filmState.textContent=filmTitle
    if(film.ended) film.currentTime=0
    film.play().catch(() => {film.controls=true})
  }))
  film.addEventListener('error',()=>{filmState.textContent='播放失败，可下载 MP4 观看。'})
  $('#cinema').addEventListener('close', () => film.pause())
  $('#hero-fields').innerHTML=hero.map((n,i)=>'<div><span>'+names[i]+'</span><strong>'+fmt(n,1)+' '+units(i)+'</strong></div>').join('')
  $('#show-hero').addEventListener('click',()=>$('#hero-dialog').showModal())
  // The saved 112 × 112 label grid is letterboxed, just like the input to the model.
  const picture=$('#sample-picture'), overlay=$('#overlay'), model=$('#model')
  const dots=['#67a278','#ef8b56','#d4af45','#7a9cc5']
  const colors=['#c5fb63','#ff9b6b','#78dafa','#e2a2ff','#f8e970','#80edce']
  let current=0, previous='joint', selection=-1
  function fitMask(){
    const frame=$('#main-photo'), sample=samples[current]
    const dim=Math.min(frame.clientWidth/sample.w,frame.clientHeight/sample.h)*Math.max(sample.w,sample.h)
    Object.assign(overlay.style,{width:dim+'px', height:dim+'px',top:'50%',left:'50%',transform:'translate(-50%, -50%)'})
  }
  new ResizeObserver(fitMask).observe($('#main-photo'))
  function highlightPart(index) {
    selection=selection===index ? -1:index
    $$('#food-parts button').forEach((btn,i)=>btn.setAttribute('aria-pressed',selection===i))
    $$('#overlay path').forEach((path,i)=>path.style.opacity=selection===i ? .78 : selection<0 ? .53 : .06)
  }
  function renderSegments(sample) {
    const show=model.value==='seg'
    $('#parts').hidden=!show
    overlay.toggleAttribute('hidden',!show)
    $('#seg-shortcut span').textContent=show?'返回整餐预测':'查看食物分割和估重'
    if(!show) return
    fitMask()
    overlay.innerHTML=sample.parts.map((item,i)=>{
      const d=item.runs.map(([x,y,w])=>'M'+x+' '+y+'h'+w+'v1h-'+w+'Z').join('')
      return '<path fill="'+colors[i]+'" d="'+d+'" shape-rendering="crispEdges"/>'
    }).join('')
    $('#food-parts').innerHTML=sample.parts.map((item,i)=>
      '<button type="button"><b style="background:'+colors[i]+'"></b>'+item.name+'<span>'+fmt(item.mass,1)+' g · '+fmt(item.calories,1)+' kcal</span></button>'
    ).join('')
    $$('#food-parts button').forEach((btn,i)=>btn.addEventListener('click',()=>highlightPart(i)))
    highlightPart(-1)
  }
  function renderMeal(){
    const s=samples[current], y=s.pred[model.value], t=s.truth
    const diff=y[0]-t[0]
    if(model.value!=='seg') previous=model.value
    if(picture.getAttribute('src')!==s.photo) picture.setAttribute('src',s.photo)
    picture.alt=s.title+'，来自'+labels[s.domain]+'的测试图'
    $('#sample-name').textContent=s.title
    $('#source-tag').textContent=s.domain==='dfood'?'DFood-TJ · 中餐':'Nutrition5k · '+labels[s.domain]
    $('#main-photo').title=s.id
    $('#energy').innerHTML=
      '<div><small>预测热量</small><strong>'+fmt(y[0],1)+' <em>kcal</em></strong></div>'+
      '<div class="labelled"><small>数据标注</small><strong>'+fmt(t[0],1)+' <em>kcal</em></strong></div>'+
      '<span data-sign="'+(diff>0?'high':'low')+'">'+(diff>0?'高估 ':'低估 ')+fmt(Math.abs(diff),1)+'</span>'
    $('#nutrients').innerHTML=y.map((v,i)=>i===0?'':'<tr><th scope="row"><i style="background:'+dots[i-1]+'"></i>'+
      names[i]+'</th><td>'+fmt(v,1)+'</td><td>'+fmt(t[i],1)+'</td><td>'+fmt(Math.abs(v-t[i]),1)+'</td></tr>').join('')
    renderSegments(s)
  }
  $('#picks').innerHTML=samples.map((s,i)=>'<button aria-label="'+s.title+'，'+labels[s.domain]+'" title="'+s.title+'" data-pick="'+i+
    '"><img alt="" width="150" height="110" src="'+s.photo+'"></button>').join('')
  controls('pick',value=>{current=Number(value);renderMeal()})
  model.addEventListener('change',renderMeal)
  $('#seg-shortcut').addEventListener('click',()=>{
    model.value=model.value==='seg'?previous:'seg'
    renderMeal()
    if(model.value==='seg' && matchMedia('(max-width:760px)').matches) $('#main-photo').scrollIntoView({block:'start'})
  })
  // Six methods use precisely the same set of scorable photos in each cohort.
  let domain='dfood', metric=0
  const descriptions={
    cafe1:'Nutrition5k 第一食堂。按作者代码重建的测试划分。',
    cafe2:'Nutrition5k 第二食堂。与第一食堂训练数据的餐号互斥。',
    dfood:'DFood-TJ 原始评估区。10 名测试参与者均未出现在训练集中。',
    dfood_clean:'DFood-TJ 去重子集。477 张均来自中餐原始评估区。'
  }
  function takeaway(d,i,rows){
    if(i===0) return {
      cafe1:'在原训练场景中，作者发布的专用模型误差最低。只用第一食堂微调后，Qwen 的误差从 99.22 降到 60.35 kcal。',
      cafe2:'换到第二食堂，两种 LoRA 只相差 0.13 kcal。联合微调与作者基线的差异区间跨零，热量排名仍有不确定性。',
      dfood:'在相同的 651 张中餐图上，Qwen 加入中餐样本联合训练后，热量误差从 112.81 降至 49.33 kcal。',
      dfood_clean:'保留去重样本后，联合训练仍然领先。单菜图和多菜图的热量误差分别为 31.89 和 103.52 kcal。'
    }[d]
    if(i===1 && d.startsWith('dfood')) return '部分照片拍到了电子秤。下方的同图遮挡实验显示，模型会利用秤上的数字。无秤场景的估重误差需要单独评估。'
    if(i===1 && d==='cafe2') return '换到第二食堂，作者基线的重量误差为 70.89 g，联合微调降至 37.15 g。两种 LoRA 的估重表现接近。'
    const v=score[d].scores
    const diff=v.zero[i]-v.joint[i]
    return '在这组照片上，联合微调的 Qwen 比零样本的'+names[i]+'误差'+(diff>=0?'低 ':'高 ')+fmt(Math.abs(diff))+' g。前两名相差 '+fmt(rows[1][1]-rows[0][1])+' g。'
  }
  function chart(){
    const c=score[domain], unit=units(metric)
    const rows=Object.entries(c.scores).map(([model,vals])=>[model,vals[metric]]).sort((a,b)=>a[1]-b[1])
    const max=rows[rows.length-1][1], [winner,low]=rows[0]
    $('#chart-title').textContent=names[metric]+'平均绝对误差（'+unit+'）'
    const chart=$('#bars'), previousBars=[...chart.children]
    chart.replaceChildren(...rows.map(([key,value],i)=>{
      const row=previousBars[i]||document.createElement('div')
      row.className='bar-row'+(i===0?' best':'')
      row.setAttribute('role','listitem')
      if(!row.children.length) row.innerHTML='<span></span><span class="bar-track"><span class="bar"></span></span><strong></strong>'
      row.firstElementChild.textContent=methods[key]
      row.querySelector('.bar').style.width=(value/max*100)+'%'
      row.lastElementChild.textContent=fmt(value)
      return row
    }))
    $('#takeaway').innerHTML='<span class="winner">本组误差最低</span><strong>'+fmt(low)+' <em>'+unit+'</em></strong><b>'+methods[winner]+'</b><p>'+takeaway(domain,metric,rows)+'</p>'
    $('#cohort').textContent=descriptions[domain]+'输入 '+c.n+' 张，其中 '+c.errors.zero+' 张零样本输出无效，六种方法共同评分 '+c.count+' 张。'
  }
  $('#metric-tabs').innerHTML=names.map((name,i)=>'<button data-metric="'+i+'">'+name+'</button>').join('')
  controls('domain',d=>{domain=d;chart()})
  controls('metric',m=>{metric=Number(m);chart()})
  // Counterfactual examples
  controls('case',key=>$$('.case').forEach(el=>el.hidden=el.id!=='case-'+key))
  const readout=(label,number,unit)=>'<div><small>'+label+'</small><strong>'+number+' <em>'+unit+'</em></strong></div>'
  controls('mask',key=>{
    const state=scale[key], mask=$('#mask')
    mask.hidden=!state.box
    if(state.box) {
      const [x,y,x2,y2]=state.box
      Object.assign(mask.style,{left:x/10.8+'%',top:y/19.2+'%',width:(x2-x)/10.8+'%',height:(y2-y)/19.2+'%'})
    }
    $('#scale-output').innerHTML=state.mass+' <em>g</em>'
    $('#scale-stats').innerHTML=readout('重量精确命中',state.exact,'/ 21 张')+readout('重量平均绝对误差',fmt(state.mae),'g')
    $('#scale-info').textContent={
      original:'21 张都命中。试试遮住桌面，再遮住电子秤上的数字，比较两种同样大小的遮挡。',
      background:'遮住相邻桌面后，21 张仍全部命中。灰色方块与遮住数字时面积相同，均未盖住食物。',
      screen:'仅 1 张命中，说明这批图的估重利用了秤面。热量误差从 14.19 变为 11.76 kcal，没有同步增大。'
    }[key]
  })
  function oilBreakdown(){
    const corrected=oil.est+($('#add-oil').checked?oil.kcal:0)+($('#fix-mass').checked?oil.true-oil.est-oil.kcal:0)
    $('#oil-stats').innerHTML=readout('当前合计',fmt(corrected),'kcal')+readout('与标注相差',fmt(Math.abs(oil.true-corrected)),'kcal')
  }
  $$('.checks input').forEach(el=>el.addEventListener('change',oilBreakdown))
  oilBreakdown()
  $('#depth-rows').innerHTML=['cafe1','cafe2','dfood'].map(k=>'<tr><th scope="row">'+labels[k]+'</th><td>'+fmt(depth[k].blank)+'</td><td>'+fmt(depth[k].depth)+'</td></tr>').join('')
  $('#reveal').addEventListener('input',e=>$('.depth-view').style.setProperty('--pct',e.target.value+'%'))

  // A five-round human vs. joint-Qwen guessing game. All guesses stay in memory.
  const quiz=$('#challenge'), reveal=$('#reveal-guess'), slider=$('#guess-value')
  let order, round, stage, scores
  const answer=$('#guess-result'), caption=$('#challenge-title'), image=$('#quiz-photo')
  function syncSlider(){ $('#guess-output').value=slider.value+' kcal' }
  slider.addEventListener('input',syncSlider)
  function question(){
    const s=samples[order[round]]
    stage='guess'
    $('#round').textContent='猜热量 · '+(round+1)+' / '+samples.length
    caption.textContent='这份食物有多少千卡？'
    image.src=s.photo
    image.alt=s.title
    slider.value=400
    syncSlider()
    $('#slider-box').hidden=false
    answer.textContent=''
    reveal.textContent='揭晓结果'
  }
  function start(){
    const pool=samples.map((_,idx)=>idx).filter(i=>i!==current)
    order=[]
    while(pool.length) order.push(pool.splice(Math.floor(Math.random()*pool.length),1)[0])
    order.push(current)
    round=0
    scores=[0,0]
    question()
  }
  $('#guess').addEventListener('click',()=>{start(); quiz.showModal()})
  reveal.addEventListener('click',()=>{
    if(stage==='summary'){ start();return }
    if(stage==='answer'){ round++;question();return }
    const s=samples[order[round]]
    const guess=+slider.value, t=s.truth[0], m=s.pred.joint[0]
    const a=Math.abs(guess-t), b=Math.abs(m-t)
    scores[0]+=a
    scores[1]+=b
    $('#slider-box').hidden=true
    caption.textContent=s.title+' · '+fmt(t,1)+' kcal'
    const closer=Math.abs(a-b)<.05?'这一轮打平了':a<b?'这一次，你估得更准':'这一次，模型更接近'
    answer.innerHTML='<strong>'+closer+'</strong><p>你猜了 '+guess+' kcal，相差 '+fmt(a,1)+' kcal。<br>联合 Qwen 估了 '+fmt(m,1)+' kcal，相差 '+fmt(b,1)+' kcal。</p>'
    stage='answer'
    reveal.textContent='下一张'
    if(round===order.length-1){
      stage='summary'
      const avg=scores.map(n=>fmt(n/order.length,1))
      answer.innerHTML+='<p>这 5 张图上，你的平均绝对误差为 '+avg[0]+' kcal，联合 Qwen 为 '+avg[1]+' kcal。</p>'
      reveal.textContent='再玩一次'
    }
  })
})()
