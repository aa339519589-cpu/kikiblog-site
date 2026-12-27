'use strict'
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto')
const {digest,seal,open}=require('./envelope')
const db=require('./store')
const pub=name=>crypto.createPublicKey(fs.readFileSync(path.join(__dirname,'..','keys',name+'.pub')))
const signer=pub('mail'), envelope=pub('envelope')
const nonce=new Map(),rates=new Map()
const local=!process.env.K_SERVICE&&!!process.env.BLOG_LOCAL
const cookie=local?'kiki_local':'__Host-kikiletter'
const site=local?'http://127.0.0.1:'+(process.env.PORT||8080):'https://kikiblog.cloud.run'
const fail=status=>{throw Object.assign(Error('Request rejected'),{status})}
function limit(id,max,ms=60000){
  const now=Date.now()
  const b=rates.get(id)
  if(!b||now>b.until)rates.set(id,{count:1,until:now+ms})
  else if(++b.count>max)fail(429)
}
setInterval(()=>{
  for(const [k,b] of rates)if(b.until<Date.now())rates.delete(k)
  for(const [k,t] of nonce)if(t<Date.now())nonce.delete(k)
},60000).unref()
const uuid=/^[a-f0-9-]{36}$/
const thread=/^[a-f0-9]{64}$/
function signCheck(req,raw,obj){
  const signature=String(req.headers['x-kiki-signature']||'')
  if(!/^[\w-]{86}$/.test(signature)||!crypto.verify(null,Buffer.from('kikiblog/mail/v1\n'+raw),signer,Buffer.from(signature,'base64url'))||
    !Number.isSafeInteger(obj.at)||Math.abs(Date.now()-obj.at)>90000||!uuid.test(obj.nonce)||nonce.has(obj.nonce))fail(403)
  nonce.set(obj.nonce,Date.now()+190000)
}
async function parse(req){
  if(req.method!=='POST'||req.headers['content-type']?.split(';')[0]!=='application/json')fail(405)
  let chunks=[],size=0
  for await(const buf of req){size+=buf.length;if(size>90000)fail(413);chunks.push(buf)}
  const raw=Buffer.concat(chunks).toString('utf8')
  let obj
  try{obj=JSON.parse(raw)}catch{fail(400)}
  if(!obj||typeof obj!=='object'||Array.isArray(obj))fail(400)
  return {raw,obj}
}
function summary({id,data:d}){
  return {id,seq:d.seq,read:d.read,answered:d.answered,blocked:!!d.blocked,updated:d.updated,page:d.page,waiting:d.waiting,version:d.version}
}
function pageOf(n,d){
  if(n===undefined)return d.page
  if(!Number.isSafeInteger(n)||n<=0||n>d.page)fail(400)
  return n
}
async function items(id,d,n){
  return n===d.page?d.items:(await db.get(id,n))?.data?.items||[]
}
async function append(id,row,d,m){
  let archive
  if(JSON.stringify(d.items).length+m.box.length>520000){
    if(d.page>=400)fail(413)
    archive={items:d.items}
    d.page++
    d.items=[]
  }
  d.items.push(m)
  d.seq=m.seq
  d.updated=m.at
  d.version=crypto.randomUUID()
  d.receipts=[{ref:m.ref,seq:m.seq,at:m.at},...d.receipts.slice(0,59)]
  await db.save(id,row?.rev,d,archive)
  return {ref:m.ref,seq:m.seq,at:m.at}
}
async function erase(id,row){
  if(row)await db.save(id,row.rev,row.data.blocked?{blocked:true,pending:false}:null,null,row.data.page-1)
  return {deleted:true}
}
async function author(b){
  if(b.action==='unread'||b.action==='list')return {threads:(await db.list(b.action==='unread')).filter(x=>x.data.key).map(summary)}
  if(!thread.test(b.id)||typeof b.id!=='string')fail(400)
  const id=b.id,row=await db.get(id)
  if(!row?.data.key)fail(404)
  const d=row.data
  if(b.action==='history'){
    const n=pageOf(b.page,d)
    return {...summary(row),key:d.key,items:await items(id,d,n),showing:n}
  }
  if(b.action==='status')return {...summary(row),receipt:d.receipts.find(m=>m.ref===b.ref)}
  // A receipt can only cover the batch actually seen in this turn.
  function acknowledge(){
    const end=b.through??d.lastIn
    if(!Number.isSafeInteger(end)||end<d.read||end>d.lastIn)fail(409)
    d.read=end
    d.pending=end<d.lastIn
    d.waiting=d.pending?b.showing:undefined
  }
  if(b.action==='reply'){
    if(!uuid.test(b.ref)||typeof b.box!=='string'||!/^[-A-Za-z0-9+/=]{40,72000}$/.test(b.box))fail(400)
    const sent=d.receipts.find(m=>m.ref===b.ref)
    if(sent)return sent
    if(d.blocked||b.version!==d.version)fail(409)
    acknowledge()
    d.answered=d.read
    return append(id,row,d,{seq:d.seq+1,at:Date.now(),from:'kiki',ref:b.ref,box:b.box})
  }
  if(b.version!==d.version)fail(409)
  if(b.action==='erase')return erase(id,row)
  if(b.action==='read')acknowledge()
  else if(b.action==='block'||b.action==='unblock'){
    d.blocked=b.action==='block'
    d.pending=!d.blocked&&d.lastIn>d.read
  }else fail(400)
  d.version=crypto.randomUUID()
  await db.save(id,row.rev,d)
  return summary(row)
}
async function visit(req,res,b,ip){
  if(req.headers.origin!==site||req.headers['x-letter']!=='1'||('id' in b))fail(403)
  const token=(req.headers.cookie||'').split(/;\s*/).find(s=>s.startsWith(cookie+'='))?.slice(cookie.length+1)
  const set=(t,age)=>res.setHeader('Set-Cookie',cookie+'='+t+'; Path=/; HttpOnly; SameSite=Strict; Max-Age='+age+(local?'':'; Secure'))
  if(!token||!/^[\w-]{43}$/.test(token)){
    if(b.action!=='get')fail(401)
    limit('new'+ip,24)
    set(crypto.randomBytes(32).toString('base64url'),31536000)
    return {items:[],page:1}
  }
  const id=digest('visitor:'+token)
  const key=crypto.hkdfSync('sha256',Buffer.from(token,'base64url'),Buffer.from(id),Buffer.from('kikiblog private letters v1'),32)
  if(b.action==='send'){limit('send'+ip,16);limit('send'+id,8);limit('hour'+ip,80,3600000)}
  else limit('read'+id,36)
  const row=await db.get(id)
  if(b.action==='erase'){
    await erase(id,row)
    set('',0)
    return {deleted:true}
  }
  if(b.action==='get'){
    const d=row?.data
    if(!d?.key)return {items:[],page:1,blocked:d?.blocked||false}
    if(b.version===d.version&&b.page===undefined)return {unchanged:true}
    const n=pageOf(b.page,d)
    const batch=await items(id,d,n)
    return {page:n,version:d.version,read:d.read,answered:d.answered,items:batch.map(m=>({
      seq:m.seq,at:m.at,from:m.from,...open(key,id+':'+m.from+':'+m.ref,m.box)
    }))}
  }
  if(b.action!=='send'||typeof b.ref!=='string'||!uuid.test(b.ref)||b.website)fail(400)
  const nick=typeof b.nick==='string'?b.nick.normalize('NFC').trim():''
  const body=typeof b.body==='string'?b.body.trim():''
  if(!nick||nick.length>28||!body||body.length>12000||/[\p{C}\r\n]/u.test(nick)||
    /[\0-\x08\x0B\x0C\x0E-\x1F\u202a-\u202e\u2066-\u2069]/.test(body))fail(400)
  if((body.match(/https?:\/\//ig)||[]).length>8||/(.)\1{150}/u.test(body))fail(422)
  const d=row?.data||{
    key:crypto.publicEncrypt({key:envelope,oaepHash:'sha256'},Buffer.from(key)).toString('base64'),
    seq:0,read:0,answered:0,items:[],page:1,receipts:[],pending:false
  }
  if(d.blocked)fail(403)
  const dup=d.receipts.find(x=>x.ref===b.ref)
  if(dup)return dup
  const now=Date.now()
  const sig=crypto.createHmac('sha256',key).update(body).digest('hex')
  if(d.sig===sig&&now-d.inTime<120000)return d.receipts.find(r=>r.seq===d.lastIn)||{seq:d.lastIn,at:d.inTime}
  if(now-d.inTime<1800)fail(429)
  if(!row)limit('box'+ip,5,3600000)
  d.inTime=now
  d.sig=sig
  if(!d.pending)d.waiting=d.page
  d.pending=true
  d.lastIn=d.seq+1
  return append(id,row,d,{seq:d.lastIn,ref:b.ref,from:'visitor',at:now,box:seal(key,id+':visitor:'+b.ref,{nick,body})})
}
module.exports=async(req,res,isAuthor)=>{
  const forwarded=String(req.headers['x-forwarded-for']||'').split(',').map(x=>x.trim()).filter(Boolean)
  const ip=digest(forwarded.at(-1)||req.socket.remoteAddress)
  limit('all'+ip,125)
  limit('global',480)
  const {raw,obj}=await parse(req)
  if(isAuthor){signCheck(req,raw,obj);return author(obj)}
  return visit(req,res,obj,ip)
}
