const form=$('#requestForm'), dialog=$('#contact')
const source=(()=>{
  try{
  const channel=new URLSearchParams(location.search).get('utm_source')
  const from=channel||document.referrer
  const value=['naver','google','instagram','kakao'].find(k=>from.toLowerCase().includes(k))||sessionStorage.getItem('source')||'기타'
  sessionStorage.setItem('source',value)
  return value
  }catch{return '기타'}
})()
function track(event){
  fetch('/event',{method:'POST',headers:{'X-MJ':'1','Content-Type':'application/json'},body:JSON.stringify({event,source}),keepalive:true}).catch(()=>{})
}
track('방문')
document.addEventListener('click',e=>{
  const link=e.target.closest('a')
  if(link?.protocol==='tel:')track('전화 클릭')
})
const options=['상담 필요',...services.map(s=>s[0]),'복합 가공']
options.forEach((name,i)=>{
  const label=document.createElement('label')
  const input=document.createElement('input')
  input.type='checkbox'
  input.name='service'
  input.value=name
  input.onchange=()=>{
    const group=form.elements.service
    if(i===0 && input.checked)Array.from(group).slice(1).forEach(el=>el.checked=false)
    if(i!==0 && input.checked)group[0].checked=false
    if(!Array.from(group).some(el=>el.checked))group[0].checked=true
    updateLinks()
  }
  label.append(input,name)
  $('#choices').append(label)
})
function updateLinks(){
  const data=new FormData(form)
  const subject='[견적 문의] '+data.getAll('service').join(', ')
  const message=[subject,data.get('material'),data.get('qty')&&data.get('qty')+'개',data.get('spec'),data.get('phone')].filter(Boolean).join('\n')
  const body=encodeURIComponent(message)
  $('#email').href='mailto:cs8436@naver.com?subject='+encodeURIComponent(subject)+'&body='+body
  $('#sms').href='sms:01056508436'+(/iPhone|iPad|iPod/.test(navigator.userAgent)?'&':'?')+'body='+body
  $('#copy').textContent='문의 내용 복사'
  return message
}
form.oninput=updateLinks
form.elements.files.onchange=()=>{
  const names=Array.from(form.elements.files.files,f=>f.name)
  $('#filelabel').textContent=names.join(' · ')||'＋ 파일 선택'
}
form.onreset=()=>$('#filelabel').textContent='＋ 파일 선택'
$('#copy').onclick=async()=>{
  const text=updateLinks()
  try{
    await navigator.clipboard.writeText(text)
    $('#copy').textContent='복사했습니다'
  }catch{window.prompt('문의 내용을 복사하세요',text)}
}
let sending=false
function openQuote(i){
  if(sending)return
  form.reset()
  form.elements.service[i].checked=true
  form.hidden=false
  $('#receipt').hidden=true
  $('.alternatives details').open=false
  $('#error').textContent=''
  updateLinks()
  dialog.showModal()
  dialog.scrollTop=0
  track('견적 시작')
}
document.querySelectorAll('.quote').forEach(button=>button.onclick=()=>{
  let i=button.closest('.steps')?2:0
  if($('#detail').open){
    $('#detail').close()
    i=selected
  }
  openQuote(i)
})
dialog.oncancel=e=>{if(sending)e.preventDefault()}
form.onsubmit=async e=>{
  e.preventDefault()
  if(sending)return
  const data=new FormData(form)
  const files=[...form.elements.files.files]
  const error=$('#error')
  if(!/^0\d{8,10}$/.test(data.get('phone').replace(/[- ]/g,''))){
    error.textContent='연락받을 국내 전화번호를 확인해 주세요.'
    return form.elements.phone.focus()
  }
  if(!data.get('spec').trim()){
    error.textContent='제작할 제품이나 필요한 작업을 적어 주세요.'
    return $('#spec').focus()
  }
  if(files.length>3||files.reduce((n,f)=>n+f.size,0)>20*1024**2||files.some(f=>!f.size||!/[.](jpg|jpeg|png|pdf|dwg|dxf)$/i.test(f.name))){
    error.textContent='파일 형식과 크기를 확인해 주세요. 빈 파일은 보낼 수 없습니다.'
    return
  }
  data.append('source',source)
  sending=true
  error.textContent=''
  $('#submitQuote').disabled=true
  $('#submitQuote').textContent='접수 중…'
  dialog.querySelector('.close').disabled=true
  try{
    const res=await fetch('/quotes',{method:'POST',headers:{'X-MJ':'1'},body:data})
    const result=await res.json()
    if(!res.ok)throw new Error(result.error||'전화로 접수 여부를 확인해 주세요.')
    form.reset()
    updateLinks()
    form.hidden=true
    $('#receipt').hidden=false
    $('#receipt').textContent=(result.demo?'테스트 접수가 완료되었습니다.':'견적 요청이 접수되었습니다.')+' 접수번호 '+result.id
    dialog.scrollTop=0
  }catch(err){
    error.textContent=err instanceof TypeError||err instanceof SyntaxError?'접수 여부를 확인할 수 없습니다. 031-796-5351로 문의해 주세요.':err.message
  }finally{
    sending=false
    $('#submitQuote').disabled=false
    $('#submitQuote').textContent='견적 요청 접수하기 ↗'
    dialog.querySelector('.close').disabled=false
  }
}
const requested=new URLSearchParams(location.search).get('quote')
if(requested!==null && /^[0-5]$/.test(requested))openQuote(+requested)
