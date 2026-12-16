const $ = selector => document.querySelector(selector)
const header = $('header')
function toggleMenu(open){
  header.classList.toggle('open',open)
  if(open) $('#navigation a').focus({preventScroll:true})
  $('#menu').setAttribute('aria-expanded',open)
  $('#menu').setAttribute('aria-label',open?'메뉴 닫기':'메뉴 열기')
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
  ['hero-plant','45년의 금속 가공,','명진금속','경기 광주 공장 직영　<span>절단 · 절곡 · 레이저 · V컷팅</span>'],
  ['gate','경기 광주에서','직접 가공합니다','담안길 54-4, <span>530평 공장</span>에서 재단부터 절곡까지'],
  ['hero-tooling','치수에 맞춘','금속 주문 제작','건축부터 인테리어까지, <span>도면 한 장</span>으로 상담합니다.']
]
let index=0
function move(step){
  index=(index+step+slides.length)%slides.length
  const [image,line1,line2,summary]=slides[index]
  $('.hero').classList.toggle('alt',index!==0)
  $('.scene').style.backgroundImage='url('+new URL('assets/'+image+'.webp',document.baseURI)+')'
  $('h1').innerHTML=line1+'<br>'+line2+'<span>.</span>'
  $('#intro').innerHTML=summary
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
  for(const [file,title,caption,service=0] of photos){
    const button=document.createElement('button')
    const photo='<img loading="lazy" src="'+new URL('assets/'+file+'.webp',document.baseURI)+'" alt="'+title+'">'
    button.innerHTML=photo.replace(title,'')+title+'<span aria-hidden="true">＋</span>'
    button.onclick=()=>detail(title,photo+'<p>'+caption+'</p>',service)
    $(section+' .gallery').append(button)
  }
}
gallery('#factory',[
 ['shop-floor','공장 전경','530평 가공동입니다. 자재 적재 구역과 절곡·V컷팅 설비가 한자리에 있습니다. 방문 상담은 전화로 일정을 확인해 주세요.'],
 ['shop-press','프레스 브레이크','판재를 금형으로 눌러 ㄱ자·ㄷ자 단면을 만드는 절곡기입니다. 길이와 두께에 따라 사용하는 설비가 달라집니다.',2],
 ['shop-vcut','V컷팅기','접을 선에 V자 홈을 내 모서리의 굽힘 반경을 줄이는 설비입니다. 보이는 면과 접는 방향을 함께 확인합니다.',4],
 ['shop-bed','판재 작업 베드','넓은 판재를 펼쳐 놓고 가공과 치수를 확인하는 자리입니다. 재단 전에 도면의 단위와 기준 치수를 맞춥니다.',1],
 ['shop-stock','자재 보관 구역','재질과 두께별로 판재를 나눠 보관합니다. 자재를 직접 가져오시는 경우 먼저 상담해 주세요.'],
 ['shop-bend','절곡 작업','작업자가 판재를 절곡기에 물리고 각도를 맞춥니다. 접은 뒤 맞닿는 면을 기준으로 치수를 확인합니다.',2]
])
gallery('#works',[
 ['case-rack','규격별 판재 적재','규격대로 재단한 아연도금 판재를 랙에 세워 적재한 모습입니다. 출고 전에 수량과 규격을 다시 확인합니다.',1],
 ['case-profile','프로파일 묶음 포장','절곡한 긴 프로파일을 밴딩해 묶어 둔 상태입니다. 포장 단위와 길이를 함께 알려 주세요.',2],
 ['case-crane','크레인 상차','완성한 자재를 크레인으로 상차하는 모습입니다. 무게와 길이에 따라 상차 방법이 달라집니다.'],
 ['case-cut','규격 재단 판재','같은 규격으로 재단한 판재를 팔레트에 정렬했습니다. 재질과 두께, 수량을 함께 적어 주세요.',1],
 ['case-pallet','출고 대기 자재','팔레트에 적재해 출고를 기다리는 자재입니다. 방문 수령인지 배송인지 미리 알려 주세요.'],
 ['case-out','출고 마당','공장 앞 출고 마당입니다. 방문 수령은 출발 전에 전화로 일정을 확인해 주세요.']
])
document.querySelectorAll('dialog').forEach(dialog=>{
  dialog.querySelector('.close').onclick=()=>dialog.close()
  dialog.onclick=e=>{
    if(dialog.querySelector(".close").disabled)return
    const r=dialog.getBoundingClientRect()
    if(e.target===dialog && (e.clientX<r.left || e.clientX>r.right || e.clientY<r.top || e.clientY>r.bottom)) dialog.close()
  }
})
