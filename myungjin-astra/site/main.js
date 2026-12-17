const $ = selector => document.querySelector(selector)
const header = $('header')
function toggleMenu(open){
  header.classList.toggle('open',open)
  if(open) $('#navigation a').focus({preventScroll:true})
  $('#menu').setAttribute('aria-expanded',open)
}
header.addEventListener('focusout',e=>{
  if(e.relatedTarget && !header.contains(e.relatedTarget)) toggleMenu(false)
})
$('#menu').onclick=()=>toggleMenu(!header.classList.contains('open'))
document.addEventListener('click',event=>{
  if (!event.target.closest('#menu')) toggleMenu(false)
})
document.addEventListener('keydown',event=>{
  if(event.key==='Escape' && header.classList.contains('open')){
    toggleMenu(false)
    $('#menu').focus()
  }
})
function scrollHeader(){header.classList.toggle('solid',scrollY>30)}
window.addEventListener('scroll',scrollHeader)
scrollHeader()

const slides=[
  ['laser','45년의 금속 가공,','명진금속','경기 광주 공장 직영　절단 · 절곡 · 레이저 · V컷팅'],
  ['07','경기 광주에서','직접 가공합니다','담안길 54-4에 위치한 명진금속의 530평 공장입니다.'],
  ['13','치수에 맞춘','금속 주문 제작','건축부터 인테리어까지, 용도에 맞춰 가공합니다.']
]
let index=0
function move(step){
  index=(index+step+slides.length)%slides.length
  const [image,line1,line2,summary]=slides[index]
  $('.hero').classList.toggle('alt',index!==0)
  $('.scene').style.backgroundImage='url(assets/'+image+'.webp)'
  $('h1').innerHTML=line1+'<br>'+line2+'<span>.</span>'
  $('#intro').textContent=summary
  if(!index) $('#intro').innerHTML=summary.replace('절단','<span>절단')+'</span>'
  $('#counter').textContent='0'+(index+1)
  $('.controls i').style.setProperty('--progress',(index+1)/slides.length*100+'%')
}
$('#prev').onclick=()=>move(-1)
$('#next').onclick=()=>move(1)
let start
$('.hero').addEventListener('touchstart',e=>start=e.touches[0],{passive:true})
$('.hero').addEventListener('touchend',e=>{
  const dx=e.changedTouches[0].clientX-start.clientX
  if(Math.abs(dx)>55 && Math.abs(dx)>Math.abs(e.changedTouches[0].clientY-start.clientY))move(dx<0?1:-1)
})
const services=[
  ['절단','Cutting','금속 판재를 필요한 가로·세로 치수에 맞춰 직선으로 자릅니다. 재질과 두께, 완성 치수, 수량을 알려 주세요.',
  'M5 33 31 20 58 33 32 46Z M5 33v8l27 13 26-13v-8M32 46v8 M16 28V9l28 13v6','M16 28l28 13M31 9v9m-5-5 5 5 5-5'],
  ['절곡','Bending','판재에 각도를 주어 ㄱ자, ㄷ자 등으로 구부립니다. 각 면의 길이와 구부릴 방향, 각도를 표시한 도면이나 스케치를 보내 주세요.',
  'M6 15 31 4l7 3v23l19 9v8L31 59 6 47Z M6 15l7 3 25-11M13 18v24l18 9 26-12M31 51v8M13 42l25-12','M21 25q10 0 10 10m-5-4 5 4 5-5'],
  ['레이저 가공','Laser Cutting','레이저로 금속판의 곡선이나 구멍, 복잡한 외곽선을 따라 자릅니다. 도면에 외곽 치수와 구멍 지름, 위치를 표시해 주세요.',
  'M21 4h22v13H21ZM18 17h28v6H18ZM22 23l7 10h6l7-10M5 47h54v8H5Z','M32 33v12M23 45l-7-8m24 8 7-8M21 42l-9-2m31 2 9-2M32 50v3'],
  ['V컷팅','V-Grooving','절곡할 위치에 V자 홈을 내어 모서리의 곡률을 줄입니다. 반듯한 모서리가 필요한 인테리어 마감재에 적합합니다. 보이는 면과 접을 방향을 알려 주세요.',
  'M4 30 27 16l10 4 6 10 6-6 11 4v12L36 55 4 42Z M4 30l11 4 6 10 6-6 9 4 24-14M36 42v13 M15 34l22-14M27 38l22-14','M21 44l22-14M24 6v17m-6-6 6 6 6-6']
]
let selected=0
function detail(title,html,service=0){
  selected=service
  $('#title').textContent=title
  $('#content').innerHTML=html
  $('#detail').showModal()
}
services.forEach(([ko,en,summary,shape,accent],i)=>{
  const button=document.createElement('button')
  button.className='unit'
  button.innerHTML='<svg viewBox="0 0 64 64" aria-hidden="true"><path d="'+shape+'"/><path stroke="#f55513" d="'+accent+'"/></svg><span>'+ko+'<small>'+en+'</small></span>'
  button.onclick=()=>{
    detail(ko,'<div class="demo"></div><p>'+summary+'</p>',i+1)
    const dispose=makeViewer($('.demo'),i)
    $('#detail').addEventListener('close',dispose,{once:true})
  }
  $('#services').append(button)

})
function gallery(section,photos){
  for(const [file,title,caption] of photos){
    const button=document.createElement('button')
    const photo='<img loading="lazy" src="assets/'+file+'.webp" alt="'+title+'">'
    button.innerHTML=photo.replace(title,'')+title+'<span aria-hidden="true">＋</span>'
    button.onclick=()=>detail(title,photo+'<p>'+caption+'</p>',file==='18'||file==='09'||file==='13'?2:0)
    $(section+' .gallery').append(button)
  }
}
gallery('#factory',[
 ['07','공장 내부 전경','경기 광주 담안길 공장 내부입니다. 방문 상담은 전화로 일정을 확인해 주세요.'],
 ['09','절곡 설비','판재를 금형으로 눌러 접습니다. 긴 판재는 전체 길이와 접힌 단면을 함께 확인해야 합니다.'],
 ['06','판재 가공 라인','평판 크기와 완성 치수를 비교해 재단 방법을 정합니다. 자재를 직접 가져오실 경우 먼저 상담해 주세요.']
])
gallery('#works',[
 ['18','판재 절곡 작업','긴 판재에 여러 줄의 굽힘을 만드는 작업입니다. 반복되는 절곡은 간격과 접는 방향이 표시된 단면도를 보내 주세요.'],
 ['12','금속 망 패널','금속 망을 겹쳐 적재한 모습입니다. 유사한 패널은 망의 간격과 외곽 크기, 테두리 마감 조건이 필요합니다.'],
 ['13','금속 채널','단면이 일정한 긴 채널입니다. 외경과 내경 중 어느 쪽이 기준인지 표시하고 길이와 수량을 알려 주세요.']
])
document.querySelectorAll('dialog').forEach(dialog=>{
  dialog.querySelector('.close').onclick=()=>dialog.close()
  dialog.onclick=e=>{
    if(dialog.querySelector(".close").disabled)return
    const r=dialog.getBoundingClientRect()
    if(e.target===dialog && (e.clientX<r.left || e.clientX>r.right || e.clientY<r.top || e.clientY>r.bottom)) dialog.close()
  }
})
