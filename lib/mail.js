'use strict'
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto')
const {digest,open}=require('./envelope')
const db=require('./store')
const pub=name=>crypto.createPublicKey(fs.readFileSync(path.join(__dirname,'..','keys',name+'.pub')))
const signer=pub('mail')
const nonce=new Map(),rates=new Map()
const local=!process.env.K_SERVICE&&!!process.env.BLOG_LOCAL
const cookie=local?'kiki_local':'__Host-kikiletter'
const site=local?'http://127.0.0.1:'+(process.env.PORT||8080):'https://kikiblog.cloud.run'
const fail=(status,field)=>{throw Object.assign(Error('Request rejected'),{status,field})}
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
function pageOf(n,d){
  if(n===undefined)return d.page
  if(!Number.isSafeInteger(n)||n<=0||n>d.page)fail(400)
  return n
}
async function items(id,d,n){
  return n===d.page?d.items:(await db.get(id,n))?.data?.items||[]
}
async function erase(id,row){
  if(row)await db.save(id,row.rev,row.data.blocked?{blocked:true,pending:false}:null,null,row.data.page-1)
  return {deleted:true}
}
async function visit(req,res,b,ip){
  if(b.action==='send')fail(410)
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
  limit('read'+id,36)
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
  fail(400)
}
module.exports=async(req,res,isAuthor,library)=>{
  const forwarded=String(req.headers['x-forwarded-for']||'').split(',').map(x=>x.trim()).filter(Boolean)
  const ip=digest(forwarded.at(-1)||req.socket.remoteAddress)
  limit('all'+ip,125)
  limit('global',480)
  const {raw,obj}=await parse(req)
  if(isAuthor){
    signCheck(req,raw,obj)
    return require('./wall').author(obj,fail)
  }
  if(library){
    if(req.headers.origin!==site||req.headers['x-letter']!=='1')fail(403)
    return require('./wall').visitor(req,res,obj,ip,{library,limit,fail,local})
  }
  return visit(req,res,obj,ip)
}
