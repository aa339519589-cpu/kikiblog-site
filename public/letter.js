'use strict'
const $=id=>document.getElementById(id)
const form=$('compose'),text=$('body'),send=form.querySelector('button'),nick=form.elements.nick
const fmt=new Intl.DateTimeFormat('zh-CN',{year:'numeric',month:'2-digit',day:'2-digit'})
const when=t=>fmt.format(t).replaceAll('/','.')+'　'+new Date(t).toTimeString().slice(0,5)
$('today').textContent=fmt.format(Date.now()).replaceAll('/','.')
let version,seq=new Map(),first,opened=false,pending,busy=false,loading=false
const tell=msg=>$('notice').textContent=msg
async function call(action,fields={}){
  const res=await fetch('/api/letters',{method:'POST',cache:'no-store',headers:{'Content-Type':'application/json','X-Letter':'1'},
    body:JSON.stringify({action,...fields}),signal:AbortSignal.timeout(20500)})
  if(!res.ok)throw Error(({400:'请检查署名和正文。',401:'请允许本站保存 Cookie，再刷新信箱。',403:'这封信暂时无法寄出。',409:'信箱刚刚有变化，请查收后再试。',413:'信件太长了。',422:'重复字符或链接过多。',429:'请稍后再寄。'})[res.status]||'信箱暂时无法连接。')
  return res.json()
}
function paint(batch,older=false){
  if(batch.unchanged)return
  const box=$('thread'),area=$('history')
  const atEnd=box.scrollHeight-box.clientHeight-box.scrollTop<50, oldHeight=box.scrollHeight
  if(!older){
    version=batch.version
    if(!batch.items.length){seq.clear();first=1;nick.readOnly=false}
    if(first===undefined||!seq.size)first=batch.page
  }else first=batch.page
  for(const m of batch.items)seq.set(m.seq,m)
  const letters=[...seq.values()].sort((a,b)=>a.seq-b.seq)
  const visitor=letters.findLast(m=>m.from==='visitor')
  if(visitor){nick.value=visitor.nick;nick.readOnly=true}
  const fragment=document.createDocumentFragment()
  for(const m of letters){
    const a=document.createElement('article'),h=document.createElement('h2'),p=document.createElement('p'),f=document.createElement('small')
    a.dataset.from=m.from
    h.textContent=m.from==='visitor'?m.nick:'Kiki'
    p.textContent=m.body
    f.textContent=when(m.at)
    if(m.from==='visitor'){
      const state=document.createElement('b')
      state.textContent=m.seq<=batch.answered?'已回复':m.seq<=batch.read?'已读':'已送达'
      f.append(state)
    }
    a.append(h,p,f)
    fragment.append(a)
  }
  area.replaceChildren(fragment)
  box.hidden=$('erase').hidden=!letters.length
  $('older').hidden=!(first>1)
  if(older)box.scrollTop+=box.scrollHeight-oldHeight
  else if(atEnd)box.scrollTop=box.scrollHeight
}
async function receive(manual=false,older=false){
  if(busy||loading)return
  loading=true
  try{
    const r=await call('get',older?{page:first-1}:{version})
    if(!busy)paint(r,older)
    if(!older&&!r.unchanged)tell('')
    if(manual)tell(r.unchanged||!r.items.length?'暂无新信。':'已查收。')
    opened=true
  }catch(err){if(manual||!opened)tell(err.message)}
  finally{loading=false;send.disabled=busy||!opened}
}
text.oninput=()=>{$('count').textContent=text.value.length+' / 12000'}
form.onsubmit=async event=>{
  event.preventDefault()
  if(!opened||busy||!text.value.trim()||!nick.value.trim())return
  if(loading){tell('正在查收，请稍候。');return}
  const fields=Object.fromEntries(new FormData(form))
  if(!pending||pending.body!==fields.body||pending.nick!==fields.nick)pending={...fields,ref:crypto.randomUUID()}
  busy=send.disabled=text.disabled=true
  nick.readOnly=true
  tell('投递中…')
  try{
    const receipt=await call('send',pending)
    if(!receipt.seq)throw Error('尚未确认送达，请查收。')
    text.value='';text.oninput();pending=undefined
    tell('')
    try{paint(await call('get'))}catch{tell('已送达。')}
    $('thread').scrollTop=$('thread').scrollHeight
  }catch(err){tell(err.message);nick.readOnly=!!seq.size}
  finally{busy=send.disabled=text.disabled=false}
}
$('refresh').onclick=()=>receive(true)
$('older').onclick=()=>receive(false,true)
$('erase').onclick=async()=>{
  if(busy||loading||!confirm('删除本信箱的所有来信与回信？删除后无法恢复。'))return
  busy=send.disabled=true
  try{await call('erase');location.replace('/letters')}
  catch(err){tell(err.message);busy=send.disabled=false}
}
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&seq.size)receive()})
setInterval(()=>{if(!document.hidden&&seq.size)receive()},45000)
receive()
