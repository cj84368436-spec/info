const reduce = matchMedia('(prefers-reduced-motion: reduce)')
const ease = t => t*t*(3-2*t)
function tween(duration,draw,done=()=>{}){
  let id, start
  function tick(now){
    start ??= now
    const t=reduce.matches?1:clamp((now-start)/duration)
    draw(t)
    if(t<1) id=requestAnimationFrame(tick)
    else done()
  }
  tick(performance.now())
  return ()=>cancelAnimationFrame(id)
}
function onView(element,ratio,run){
  const observer=new IntersectionObserver(entries=>{
    if(entries.some(e=>e.isIntersecting && e.intersectionRatio>=ratio)){
      observer.disconnect()
      run()
    }
  },{threshold:ratio})
  observer.observe(element)
}

function engrave(){
  const word=$('.engrave')
  if(!word || reduce.matches || location.hash || scrollY>60)return
  try{
    if(sessionStorage.getItem('metalIntro'))return
    sessionStorage.setItem('metalIntro','1')
  }catch{}
  // Match the font's glyph origins, including the headline's negative tracking.
  const size=parseFloat(getComputedStyle(word).fontSize)
  const baseline=document.createElement('i')
  baseline.style.display='inline-block'
  word.append(baseline)
  const box=word.getBoundingClientRect()
  const y=baseline.getBoundingClientRect().top-box.top
  baseline.remove()
  const ns='http://www.w3.org/2000/svg'
  const trace=document.createElementNS(ns,'svg')
  trace.setAttribute('aria-hidden','true')
  trace.classList.add('trace')
  const lines=contours.map((d,i)=>{
    const r=new Range()
    r.setStart(word.firstChild,i)
    r.setEnd(word.firstChild,i+1)
    const x=r.getBoundingClientRect().left-box.left
    const path=document.createElementNS(ns,'path')
    path.setAttribute('transform','translate('+x+' '+y+') scale('+size/em+' '+(-size/em)+')')
    path.setAttribute('d',d)
    path.setAttribute('pathLength',1)
    path.setAttribute('stroke-dasharray','0.32 1')
    path.style.strokeWidth=String(em*2.5/size)
    trace.append(path)
    return path
  })
  word.append(trace)
  tween(1250,t=>{
    lines.forEach((path,i)=>{
      const progress=(t-i*.18)/.46
      path.style.opacity=progress<0||progress>=1?0:1
      path.setAttribute('stroke-dashoffset',.32-1.32*progress)
    })
  },()=>trace.remove())
}
document.fonts.ready.then(engrave)
onView($('.stats'),.6,()=>{
  const stats=Array.from(document.querySelectorAll('.stats b'),el=>[el,Number(el.textContent)])
  tween(1000,t=>stats.forEach(([el,n])=>el.textContent=Math.round(n*(1-(1-t)**3))))
})

// Draw a cross section or a pair of moving plates in the icon's 64-unit space.
const running=new WeakMap()
function animateTool(svg,i){
  running.get(svg)?.()
  const [metal,accent]=svg.querySelectorAll('path')
  const original=[metal,accent].map(p=>p.getAttribute('d'))
  const restore=()=>{
    metal.setAttribute('d',original[0])
    accent.setAttribute('d',original[1])
    running.delete(svg)
  }
  if(reduce.matches)return
  const stop=tween(1450,t=>drawTool(metal,accent,i,t),restore)
  running.set(svg,()=>{stop();restore()})
}
function drawTool(metal,accent,i,t){
    const u=ease(Math.min(1,t*1.6))
    const a=u*Math.PI/2
    let shape,tool
    if(i===0){
      const d=Math.max(0,u-.6)*12
      shape='M4 25h'+(28-d)+'v14H4ZM60 25h-'+(28-d)+'v14H60Z'
      const y=8+Math.min(1,u/.6)*34
      tool='M32 '+y+'v-18m-5 13 5 5 5-5'
    }else if(i===1){
      const y=46-30*Math.sin(a)
      shape='M59 46H32L'+(32-27*Math.cos(a))+' '+y+'m0 0l'+(-4*Math.sin(a))+' '+(4*Math.cos(a))+' L28 50H59Z'
      tool='M13 39Q10 25 24 20m-7-3 7 3-3 7'
    }else if(i===2){
      const x=15+34*u
      shape='M'+(x-9)+' 5h18v12l-7 9h-4l-7-9ZM5 44H59V52H5Z'
      tool='M'+x+' 26V44H15M'+(x-7)+' 36l4 5m6 0 5-6'
    }else{
      const d=u*13
      shape='M5 29H'+(32-d)+'L32 '+(29+d)+'L'+(32+d)+' 29H59V50H5Z'
      tool='M21 '+(18+d)+'l11 11 11-11M32 '+(29+d)+'V5'
    }
    metal.setAttribute('d',shape)
    accent.setAttribute('d',tool)
}

// Each preview loads only its own rendered frames. Load WebGL on demand for rotation.
function makeViewer(host,i,channel=false){
  const title=channel?'ㄷ자형 채널':services[i][0]
  host.innerHTML=`
    <div class="viewbox">
      <canvas width="880" height="500" role="img" aria-label="${title} 가공 예시 모형"></canvas>
      <div class="wipe" hidden>
        <span>가공 전</span><span>가공 후</span>
        <i aria-hidden="true"></i>
        <input type="range" min="0" max="100" value="50" aria-label="가공 전후 경계 위치">
      </div>
      <button class="playback" type="button" aria-label="일시정지">일시정지</button>
      <span class="viewer-status" role="status">모형 불러오는 중…</span>
      <div class="spin" hidden><button type="button" aria-label="왼쪽으로 회전">↶</button><button type="button" aria-label="오른쪽으로 회전">↷</button></div>
    </div>
    <div class="view-tabs" role="group" aria-label="가공 예시 보기">
      ${channel?'':'<button type="button" data-mode="play">공정 재생</button>'}
      <button type="button" data-mode="compare">전후 비교</button>
      <button type="button" data-mode="rotate">360° 보기</button>
    </div>
    <small class="view-caption"></small>`
  const get=s=>host.querySelector(s)
  const canvas=get('canvas'),ctx=canvas.getContext('2d')
  const toggle=get('.playback'),wipe=get('.wipe'),slider=get('input'),spin=get('.spin')
  const status=get('.viewer-status'),caption=get('.view-caption')
  const controls=host.querySelectorAll('[data-mode]')
  let mode,frame,previous,elapsed=0,paused=reduce.matches,disposed=false,version=0
  let atlas,paint,before,after,angle=0,last=-1
  function imageAsset(file){
    const img=new Image()
    img.src=new URL('assets/'+file+'.webp',document.baseURI).href
    return img.decode().then(()=>img)
  }
  function drawLoop(){
    const n=Math.min(39,Math.floor(elapsed/60))
    if(last===n)return
    last=n
    ctx.clearRect(0,0,880,500)
    ctx.drawImage(atlas,n%5*550,Math.floor(n/5)*312,550,312,0,0,880,500)
  }
  function tick(now){
    if(disposed || mode!=='play'||paused||!host.isConnected)return
    if(previous!==undefined)elapsed=(elapsed+Math.min(100,now-previous))%2850
    previous=now
    drawLoop()
    frame=requestAnimationFrame(tick)
  }
  function sync(){
    cancelAnimationFrame(frame)
    previous=undefined
    toggle.textContent=paused?'재생':'일시정지'
    toggle.setAttribute('aria-label',toggle.textContent)
    if(mode==='play'&&atlas&&!paused&&!document.hidden&&!disposed)frame=requestAnimationFrame(tick)
  }
  function compare(){
    const split=Number(slider.value)
    wipe.style.setProperty('--split',split+'%')
    slider.setAttribute('aria-valuetext','가공 전 '+split+'%, 가공 후 '+(100-split)+'%')
    if(!before||!after||mode!=='compare')return
    ctx.clearRect(0,0,880,500)
    const x=Math.round(8.8*split)
    if(x)ctx.drawImage(before,0,0,x,500,0,0,x,500)
    if(x<880)ctx.drawImage(after,x,0,880-x,500,x,0,880-x,500)
  }
  function turn(delta){
    if(disposed||mode!=='rotate'||!paint)return
    angle+=delta
    ctx.clearRect(0,0,880,500)
    ctx.drawImage(paint(i,1,false,angle),0,0)
  }
  async function select(next){
    const id=++version
    mode=next
    sync()
    controls.forEach(button=>button.setAttribute('aria-pressed',button.dataset.mode===mode))
    wipe.hidden=spin.hidden=toggle.hidden=true
    status.hidden=false
    status.textContent='모형 불러오는 중…'
    caption.textContent='가공 예시 모형 · '+({play:'실제 치수와 다를 수 있습니다.',compare:'경계선을 좌우로 움직여 보세요.',rotate:'좌우로 드래그해 완성 모형을 돌려 보세요.'})[mode]
    try{
      if(next==='play'){
        atlas??=await imageAsset('process'+i)
        if(disposed||id!==version)return
        last=-1
        toggle.hidden=false
        drawLoop()
        sync()
      }else if(next==='compare'){
        if(!before)[before,after]=await Promise.all([imageAsset('work'+i+'-0'),imageAsset('work'+i+'-1')])
        if(disposed||id!==version)return
        wipe.hidden=false
        compare()
      }else{
        paint??=(await import(new URL('assets/metal.js',document.baseURI).href)).paint
        if(disposed||id!==version)return
        spin.hidden=false
        turn(0)
      }
      status.hidden=true
    }catch{
      if(id!==version||disposed)return
      if(mode==='rotate'){
        spin.hidden=true
        const still=await imageAsset('work'+i+'-1')
        if(disposed||id!==version)return
        ctx.clearRect(0,0,880,500)
        ctx.drawImage(still,0,0)
        status.hidden=true
        caption.textContent='이 환경에서는 회전이 지원되지 않아 완성 모형을 표시합니다.'
      }else status.textContent='모형을 다시 불러오려면 아래 버튼을 누르세요.'
    }
  }
  slider.oninput=compare
  let pointerX
  canvas.onpointerdown=e=>{
    if(mode!=='rotate')return
    pointerX=e.clientX
    canvas.setPointerCapture(e.pointerId)
  }
  canvas.onpointermove=e=>{
    if(mode!=='rotate'||!canvas.hasPointerCapture(e.pointerId))return
    turn((e.clientX-pointerX)/canvas.clientWidth*Math.PI*2)
    pointerX=e.clientX
  }
  spin.children[0].onclick=()=>turn(-Math.PI/8)
  spin.children[1].onclick=()=>turn(Math.PI/8)
  toggle.onclick=()=>{paused=!paused;sync()}
  controls.forEach(button=>button.onclick=()=>select(button.dataset.mode))
  function preference(){paused=reduce.matches;sync()}
  document.addEventListener('visibilitychange',sync)
  reduce.addEventListener('change',preference)
  select(channel?'compare':'play')
  return ()=>{
    disposed=true
    cancelAnimationFrame(frame)
    document.removeEventListener('visibilitychange',sync)
    reduce.removeEventListener('change',preference)
    host.replaceChildren()
  }
}
document.querySelectorAll('.unit').forEach((button,i)=>{
  const play=()=>animateTool(button.querySelector('svg'),i)
  button.addEventListener('pointerenter',play)
  button.addEventListener('focus',play)
  onView(button,.85,()=>setTimeout(play,i*170))
})

// Project a flat blank with two rotating flanges onto an oblique camera.
const faces=document.querySelectorAll('#sheet path')
const steps=[...document.querySelectorAll('.steps [role=group] button')]
const clamp=t=>Math.min(1,Math.max(0,t))
let stage=0, cancel
function render(value){
  stage=value
  const camera=ease(clamp(value*1.6))
  const fold=ease(clamp((value-.25)/.75))*Math.PI/2
  const tilt=camera*.96, yaw=camera*.38
  function point(x,y,z){
    const h=x*Math.cos(yaw)+y*Math.sin(yaw)
    const v=y*Math.cos(yaw)-x*Math.sin(yaw)
    return [280+h,170+v*Math.cos(tilt)-z*Math.sin(tilt)+camera*20]
  }
  const lip=44+50*Math.cos(fold), high=50*Math.sin(fold)
  const profile=[[-lip,high],[-44,0],[44,0],[lip,high]]
  faces.forEach((face,i)=>{
    const p=profile[i],q=profile[i+1]
    const corners=[point(-194,...p),point(194,...p),point(194,...q),point(-194,...q)]
    face.setAttribute('d','M'+corners.join('L')+'Z')
    face.style.stroke='#d6e9f8'
    face.style.fill=['#74899e','url(#steel)','#425a73'][i]
    face.style.fillOpacity=.08+.92*camera
  })
  $('#guides').style.opacity=$('#notes').style.opacity=clamp(1-camera*3)
  const reveal=ease(clamp(value-1))
  $('.model img').style.clipPath='inset(0 '+100*(1-reveal)+'% 0 0)'
  $('.model img').style.opacity=1
  $('.model').style.setProperty('--edge',reveal*100+'%')
  $('.model').classList.toggle('reveal',reveal>0 && reveal<1)
  steps.forEach((button,i)=>button.setAttribute('aria-pressed',i===Math.round(value)))
}
render(0)
let manual=false, disposeChannel
const compareButton=$('#compare-channel')
function channelView(open){
  manual=true
  cancel?.()
  disposeChannel?.()
  disposeChannel=null
  compareButton.setAttribute('aria-pressed',open)
  compareButton.textContent=open?'제작 단계 보기':'가공 전후 비교'
  $('.model').hidden=open
  $('#channel-view').hidden=!open
  if(open){
    steps.forEach(b=>b.setAttribute('aria-pressed','false'))
    disposeChannel=makeViewer($('#channel-view'),4,true)
  }else render(Math.round(stage))
}
compareButton.onclick=()=>{
  channelView($('#channel-view').hidden)
  $('.showcase').scrollIntoView({behavior:reduce.matches?'instant':'smooth',block:'nearest'})
}
steps.forEach((button,i)=>button.onclick=()=>{
  channelView(false)
  $('.showcase').scrollIntoView({behavior:reduce.matches?'instant':'smooth',block:'nearest'})
  const from=stage
  cancel=tween(550*Math.abs(i-from)+1,t=>render(from+(i-from)*ease(t)))
})
onView($('.model'),.55,()=>{
  if(manual||reduce.matches)return
  cancel=tween(4200,t=>render(clamp((t-.18)/.32)+clamp((t-.73)/.23)))
})
