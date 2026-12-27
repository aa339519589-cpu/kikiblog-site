'use strict'
;(()=>{
const $=id=>document.getElementById(id)
const form=$('compose'),scope=form.closest('.conversation').dataset.scope,send=form.querySelector('.send')
const text=$('body'),nick=form.elements.nick,notice=$('notice'),board=$('history')
let cursor,ref,working=false,loading=0,expanded=false
const fresh=()=>{ref=crypto.randomUUID()}
fresh()
try{nick.value=localStorage.getItem('blog-name')||''}catch{}
form.oninput=()=>{fresh();if(!working)notice.textContent=''}
const elem=(tag,body='')=>{const el=document.createElement(tag);el.textContent=body;return el}
const date=t=>new Intl.DateTimeFormat('zh-CN',{year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false}).format(t).replaceAll('/','.')
async function ask(action,data={},endpoint='/api/public'){
  const r=await fetch(endpoint,{method:'POST',cache:'no-store',headers:{'Content-Type':'application/json','X-Letter':'1'},
    body:JSON.stringify({scope,action,...data}),signal:AbortSignal.timeout(20000)})
  if(!r.ok){
    const {field}=await r.json().catch(()=>({}))
    const message={name:'请换一个署名。',reserved:'这个署名已保留，请换一个。',body:'请填写正文。',sensitive:'请移除正文中的敏感信息。'}[field]
    throw Error(message||({400:'未能提交，请刷新页面后再试。',401:'请允许本站保存 Cookie。',403:'无法发表。',409:'请稍后再试。',413:'正文太长。',422:'重复字符或链接过多。',429:'请稍后再发。'})[r.status]||'暂时无法连接。')
  }
  return r.json()
}
function item(x){
  const a=elem('article'),top=elem('div'),name=elem('b',x.nick)
  a.id='note-'+x.id
  top.className='byline'
  top.append(name,elem('time',date(x.when)))
  if(x.mine){
    const rm=elem('button','删除')
    rm.onclick=async()=>{
      if(!confirm('删除这条留言和它的回复？'))return
      try{await ask('remove',{id:x.id});a.remove()}catch(e){notice.textContent=e.message}
    }
    top.append(elem('small',x.replies.length?'已回复':x.read?'已读':'已送达'),rm)
  }
  a.append(top,elem('p',x.body))
  for(const reply of x.replies){
    const box=elem('div'),tag=elem('div')
    box.className='answer'
    tag.className='byline'
    tag.append(elem('b','Kiki'),elem('time',date(reply.when)))
    box.append(tag,elem('p',reply.body))
    a.append(box)
  }
  return a
}
async function show(older=false){
  const n=++loading
  const r=await ask('list',older?{before:cursor}:{})
  if(loading!==n)return
  const rows=r.items.map(item)
  if(older){board.append(...rows);expanded=true}
  else{board.replaceChildren(...rows);expanded=false}
  cursor=r.next
  $('older').hidden=!cursor
  send.disabled=working
}
form.onsubmit=async ev=>{
  ev.preventDefault()
  if(working)return
  if(!text.value.trim()||!nick.value.trim()){
    const missing=!text.value.trim()?text:nick
    notice.textContent=missing===text?'请填写正文。':'请填写署名。'
    missing.focus()
    return
  }
  const draft={...Object.fromEntries(new FormData(form)),public:true,ref}
  send.disabled=working=true
  notice.textContent='投递中…'
  try{
    await ask('publish',draft)
    try{localStorage.setItem('blog-name',draft.nick)}catch{}
    if(text.value===draft.body)text.value=''
    fresh()
    notice.textContent=''
    try{await show()}catch{notice.textContent='已发表。'}
  }catch(e){notice.textContent=e.message}
  finally{send.disabled=working=false}
}
$('older').onclick=()=>show(true).catch(e=>{notice.textContent=e.message})
const refresh=()=>{if(!working&&!document.hidden&&!expanded)show().catch(()=>{})}
setInterval(refresh,12000)
document.addEventListener('visibilitychange',refresh)
show().catch(e=>{notice.textContent=e.message})
// Former letters never enter the public board.
const old=$('old')
if(old){
  const call=async(action,page)=>ask(action,{page},'/api/letters')
  async function archive(){
    let page,box=old.querySelector('div')
    do{
      const r=await call('get',page)
      if(!r.items.length)return
      old.hidden=false
      box.prepend(...r.items.map(m=>{
        const el=elem('article')
        el.append(elem('b',m.from==='kiki'?'Kiki':m.nick),elem('time',date(m.at)),elem('p',m.body))
        return el
      }))
      page=r.page-1
    }while(page>0)
  }
  old.querySelector('button').onclick=async()=>{
    if(!confirm('永久删除旧信箱及其中的回信？'))return
    await call('erase')
    old.remove()
  }
  archive().catch(()=>{})
}
})()
