// 정적 사이트용 견적 문의: 서버 없이 문자·메일·복사로 보낸다.
const form=$('#requestForm'), dialog=$('#contact')
const TEL='031-796-5351', MOBILE='01056508436', MAIL='cs8436@naver.com'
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
    resetNote()
  }
  label.append(input,name)
  $('#choices').append(label)
})
function values(){
  const data=new FormData(form)
  return {
    services:data.getAll('service'),
    phone:(data.get('phone')||'').trim(),
    material:(data.get('material')||'').trim(),
    qty:(data.get('qty')||'').trim(),
    spec:(data.get('spec')||'').trim(),
    agree:data.get('agree')==='on'
  }
}
function message(){
  const f=values()
  const lines=['[명진금속 견적 문의]','· 가공 분야: '+(f.services.join(', ')||'상담 필요')]
  if(f.material)lines.push('· 재질: '+f.material)
  if(f.qty)lines.push('· 수량: '+f.qty+'개')
  if(f.phone)lines.push('· 연락처: '+f.phone)
  lines.push('','제작 내용:',f.spec)
  return lines.join('\n').trim()
}
function note(text){$('#note').textContent=text}
function resetNote(){if($('#note').textContent)note('')}
function validate(){
  const f=values(), error=$('#error')
  if(!/^0\d{8,10}$/.test(f.phone.replace(/[- ]/g,''))){
    error.textContent='연락받을 전화번호를 확인해 주세요.'
    form.elements.phone.focus()
    return false
  }
  if(!f.spec){
    error.textContent='제작할 제품이나 필요한 작업을 적어 주세요.'
    $('#spec').focus()
    return false
  }
  if(!f.agree){
    error.textContent='개인정보 수집·이용에 동의해 주세요.'
    form.elements.agree.focus()
    return false
  }
  error.textContent=''
  return true
}
function smsHref(){
  const ios=/iPhone|iPad|iPod/.test(navigator.userAgent)
  return 'sms:'+MOBILE+(ios?'&':'?')+'body='+encodeURIComponent(message())
}
function mailHref(){
  const f=values()
  const subject='[명진금속 견적 문의] '+(f.services.join(', ')||'상담 필요')
  return 'mailto:'+MAIL+'?subject='+encodeURIComponent(subject)+'&body='+encodeURIComponent(message())
}
$('#sendSms').onclick=()=>{
  if(!validate())return
  note('문자 앱이 열리면 도면 파일을 직접 첨부해 보내 주세요. 앱이 열리지 않으면 아래 「문의 내용 복사」로 내용을 복사해 010-5650-8436으로 보내시면 됩니다.')
  location.href=smsHref()
}
$('#sendMail').onclick=()=>{
  if(!validate())return
  note('메일 앱이 열리면 도면 파일을 첨부해 보내 주세요. 앱이 열리지 않으면 「문의 내용 복사」로 내용을 복사해 '+MAIL+'로 보내시면 됩니다.')
  location.href=mailHref()
}
$('#copy').onclick=async()=>{
  const text=message()
  try{
    await navigator.clipboard.writeText(text)
    $('#copy').textContent='복사했습니다'
    note('복사한 내용을 문자(' + '010-5650-8436' + ')나 메일(' + MAIL + ')로 붙여넣어 보내 주세요.')
  }catch{
    $('#copy').textContent='복사했습니다'
    window.prompt('아래 내용을 복사해 보내 주세요',text)
  }
}
form.oninput=resetNote
form.onsubmit=e=>{e.preventDefault();$('#sendSms').click()}
let opening=false
function openQuote(i){
  if(opening)return
  opening=true
  form.reset()
  form.elements.service[i].checked=true
  $('#error').textContent=''
  note('')
  $('#copy').textContent='문의 내용 복사'
  dialog.showModal()
  dialog.scrollTop=0
  opening=false
}
document.querySelectorAll('.quote').forEach(button=>button.onclick=()=>{
  let i=button.closest('.steps')?2:0
  if($('#detail').open){
    $('#detail').close()
    i=selected
  }
  openQuote(i)
})
const requested=new URLSearchParams(location.search).get('quote')
if(requested!==null && /^[0-5]$/.test(requested))openQuote(+requested)
