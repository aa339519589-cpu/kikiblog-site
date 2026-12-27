'use strict'
const {wall:db}=require('./store')
const {randomBytes,randomUUID}=require('node:crypto')
const {digest}=require('./envelope')
const validId=id=>typeof id==='string'&&/^[a-f\d]{64}$/.test(id)
const safe=s=>typeof s==='string'&&!/[\x00-\x08\x0b\x0c\x0e-\x1f\u202a-\u202e\u2066-\u2069]|\/Users\/|\.openfish|BEGIN [\w ]*PRIVATE KEY|(?:gh[pousr]_|sk-)[a-zA-Z0-9_-]{15,}/i.test(s)
const blockKey=id=>digest('blocked:'+id)
const board=new Map()
let quietUntil=0
const forget=scope=>{for(const key of board.keys())if(key.startsWith(scope+'/'))board.delete(key)}
async function feed(scope,before){
  const key=scope+'/'+before
  const hit=board.get(key)
  if(hit&&hit.until>Date.now())return hit.rows
  const rows=await db.find({scope,before})
  if(board.size>60)board.clear()
  board.set(key,{rows,until:Date.now()+6500})
  return rows
}
function publicEntry({id,data:d},who){
  return {id,nick:d.nick,body:d.body,when:d.when,mine:d.author===who,read:d.read,
    replies:d.replies.map(r=>({when:r.when,body:r.body}))}
}
async function visitor(req,res,b,ip,{library,limit,fail,local}){
  const name=local?'blog_dev':'__Host-kikireader'
  let token=(req.headers.cookie||'').split(/;\s*/).find(x=>x.startsWith(name+'='))?.slice(name.length+1)
  if(!/^[\w-]{43}$/.test(token||'')){
    if(b.action!=='list')fail(401)
    limit('newreader'+ip,25)
    token=randomBytes(32).toString('base64url')
    res.setHeader('Set-Cookie',name+'='+token+'; Path=/; HttpOnly; SameSite=Strict; Max-Age=31536000'+(local?'':'; Secure'))
  }
  const author=digest('public-only:'+token)
  const scope=b.scope
  if(typeof scope!=='string'||(scope!=='@letters'&&!/^[a-z0-9][a-z0-9-]{0,75}$/.test(scope)))fail(400)
  if(scope!=='@letters'&&!(await library()).posts.some(p=>p.slug===scope))fail(404)
  if(b.action==='list'){
    const before=b.before||''
    if(before&&(typeof before!=='string'||!/^\d{13}-[a-f0-9]{12}$/.test(before)))fail(400)
    const rows=await feed(scope,before)
    return {items:rows.map(x=>publicEntry(x,author)),next:rows.length===20?rows.at(-1).data.sort.split('/')[1]:null}
  }
  if(b.action==='remove'&&validId(b.id)){
    const row=await db.get(b.id)
    if(!row||row.data.author!==author||row.data.scope!==scope)fail(403)
    await db.save(row.id,row.rev,null)
    forget(scope)
    return {removed:true}
  }
  if(b.action!=='publish'||b.public!==true||b.website||typeof b.ref!=='string'||!/^[a-f0-9-]{36}$/.test(b.ref))fail(400)
  const nick=typeof b.nick==='string'?b.nick.normalize('NFKC').trim():''
  const body=typeof b.body==='string'?b.body.trim():''
  if(!nick||nick.length>24||!safe(nick)||/[\p{Cc}\p{Zl}\p{Zp}<>]/u.test(nick)||!/[^\p{C}\p{Z}\p{M}]/u.test(nick))fail(400,'name')
  const normalized=nick.replace(/[\p{Z}\p{C}\p{M}._·-]/gu,'')
  if(/^(?:ki(?:ki)?|kikiblog|管理员|站长|系统|博主|admin|system|author)$/i.test(normalized))fail(400,'reserved')
  if(!body||body.length>12000)fail(400,'body')
  if(!safe(body))fail(400,'sensitive')
  if((body.match(/https?:\/\//ig)||[]).length>4||/(.)\1{150}/u.test(body))fail(422)
  limit('post'+ip,12);limit('visitor'+author,6);limit('hour'+ip,55,3600000)
  const id=digest(author+':'+scope+':'+b.ref)
  if(await db.get(blockKey(author)))fail(403)
  const dup=(await db.find({author})).find(x=>x.id===id||x.data.scope===scope&&x.data.body===body&&Date.now()-x.data.when<120000)
  if(dup)return {id:dup.id}
  const when=Date.now()
  const data={scope,when,sort:scope+'/'+when+'-'+id.slice(0,12),nick,body,author,pending:true,read:false,replies:[],version:randomUUID()}
  await db.save(id,undefined,data)
  quietUntil=0
  forget(scope)
  return {id}
}
async function author(b,fail){
  const {id,action}=b
  if(action==='wall.unread'||action==='wall.list'){
    if(action==='wall.unread'&&quietUntil>Date.now())return {threads:[]}
    const started=Date.now()
    const rows=await db.find({unread:action==='wall.unread'})
    if(action==='wall.unread'&&!rows.length)quietUntil=started+30000
    return {threads:rows.map(({id,data:d})=>({id,when:d.when,pending:d.pending,answered:d.replies.length,kind:d.scope==='@letters'?'letter':'comment'}))}
  }
  if(!validId(id))fail(400)
  const row=await db.get(id)
  if(!row?.data.sort)fail(404)
  const d=row.data
  if(action==='wall.status')return {id,read:d.read,pending:d.pending,answered:d.replies.length,ref:d.replies.at(-1)?.ref}
  if(action==='wall.history'){
    const previous=(await db.find({author:d.author})).filter(r=>r.data.scope===d.scope&&r.data.when<d.when&&!r.data.pending)
      .sort((a,b)=>a.data.when-b.data.when).slice(-5).map(x=>publicEntry(x,null))
    return {entry:publicEntry(row,null),scope:d.scope,version:d.version,previous}
  }
  if(action==='wall.block'||action==='wall.unblock'){
    const ban=blockKey(d.author),old=await db.get(ban)
    if(action==='wall.block'&&!old)await db.save(ban,undefined,{blocked:true})
    if(action==='wall.unblock'&&old)await db.save(ban,old.rev,null)
    if(action==='wall.block'){d.pending=false;d.version=randomUUID();await db.save(id,row.rev,d)}
    return {blocked:action==='wall.block'}
  }
  if(action==='wall.remove'){
    await db.save(id,row.rev,null)
    forget(d.scope)
    return {removed:true}
  }
  if(action!=='wall.read'&&action!=='wall.reply')fail(400)
  if(d.version!==b.version)fail(409)
  if(action==='wall.reply'){
    if(!safe(b.body)||!b.body.trim()||b.body.length>12000||d.replies.length>=16)fail(400)
    if(await db.get(blockKey(d.author)))fail(403)
    d.replies.push({when:Date.now(),ref:randomUUID(),body:b.body})
  }
  d.read=true;d.pending=false;d.version=randomUUID()
  await db.save(id,row.rev,d)
  forget(d.scope)
  return {id,ref:d.replies.at(-1)?.ref,answered:d.replies.length,read:true}
}
module.exports={visitor,author}
