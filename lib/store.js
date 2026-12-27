'use strict'
const fs=require('node:fs')
const path=require('node:path')
const root='projects/red-vent-0f6vf/databases/'+(process.env.BLOG_DATABASE||'kikiblog')+'/documents'
const collection='kikiLetters'
let adc
async function access(){
  if(adc && Date.now()<adc.until)return adc.token
  const res=await fetch('http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token',{
    headers:{'Metadata-Flavor':'Google'},signal:AbortSignal.timeout(3500),redirect:'error'})
  if(!res.ok)throw Error('ADC '+res.status)
  const data=await res.json()
  adc={token:data.access_token,until:Date.now()+(data.expires_in-90)*1000}
  return adc.token
}
async function firestore(route,data){
  const res=await fetch('https://firestore.googleapis.com/v1/'+root+route,{
    headers:{authorization:'Bearer '+await access(),'content-type':'application/json'},
    method:data?'POST':'GET',body:data?JSON.stringify(data):undefined,signal:AbortSignal.timeout(12000),redirect:'error'})
  if(res.status===404&&!data){
    const why=(await res.json()).error?.message||''
    if(/document .*not found|no document|document .*does not exist/i.test(why))return null
  }
  if(!res.ok){
    const code=(await res.json().catch(()=>({}))).error?.status
    if(['ABORTED','ALREADY_EXISTS','FAILED_PRECONDITION'].includes(code))throw Object.assign(Error('conflict'),{status:409})
    throw Error('Firestore '+res.status+' '+code)
  }
  return res.json()
}
const name=(id,n=0)=>collection+'/'+id+(n?'/pages/'+n:'')
function unpack(doc){
  if(!doc)return null
  return {data:JSON.parse(doc.fields.blob.stringValue),rev:doc.updateTime,id:doc.name.split('/').at(-1)}
}
const cloud={
  async get(id,n=0){return unpack(await firestore('/'+name(id,n)))},
  async list(unread){
    const query={from:[{collectionId:collection}],limit:50}
    if(unread)query.where={fieldFilter:{field:{fieldPath:'pending'},op:'EQUAL',value:{booleanValue:true}}}
    return (await firestore(':runQuery',{structuredQuery:query})).filter(x=>x.document).map(x=>unpack(x.document))
  },
  async save(id,rev,data,archive,drop=0){
    const base=root+'/'+name(id)
    const pack=(n,obj)=>({name:n,fields:{blob:{stringValue:JSON.stringify(obj)},pending:{booleanValue:!!obj.pending}}})
    const writes=[{...data?{update:pack(base,data)}:{delete:base},currentDocument:rev?{updateTime:rev}:{exists:false}}]
    if(archive)writes.push({update:pack(root+'/'+name(id,data.page-1),archive),currentDocument:{exists:false}})
    for(let n=1;n<=drop;n++)writes.push({delete:root+'/'+name(id,n)})
    await firestore(':commit',{writes})
  }
}
// This storage path is only available in an explicitly selected loopback workspace.
function local(dir){
  fs.mkdirSync(dir,{recursive:true,mode:0o700})
  const file=id=>path.join(dir,id+'.json')
  const load=id=>fs.existsSync(file(id))?JSON.parse(fs.readFileSync(file(id))):null
  return {
    async get(id,n=0){
      const x=load(id)
      if(!x)return null
      return {id,rev:x.rev,data:n?x.pages[n]:x.data}
    },
    async list(unread){
      return fs.readdirSync(dir).filter(f=>/^[a-f0-9]{64}\.json$/.test(f)).map(f=>f.slice(0,-5))
        .map(id=>({id,data:load(id).data})).filter(x=>!unread||x.data.pending).slice(0,50)
    },
    async save(id,rev,data,archive,drop=0){
      const x=load(id)
      if(rev!==x?.rev)throw Object.assign(Error('conflict'),{status:409})
      if(!data){fs.unlinkSync(file(id));return}
      const pages=drop?{}:x?.pages||{}
      if(archive)pages[data.page-1]=archive
      fs.writeFileSync(file(id)+'.tmp',JSON.stringify({data,pages,rev:(rev||0)+1}),{mode:0o600})
      fs.renameSync(file(id)+'.tmp',file(id))
    }
  }
}
const dev=!process.env.K_SERVICE&&process.env.BLOG_LOCAL
module.exports=dev?local(dev):cloud
// Public entries have their own collection. The archive of former private letters is never queried by the feed.
const wall='kikiPublic'
const pubLocal=dev?local(path.join(dev,'public')):null
const field=(key,op,value)=>({fieldFilter:{field:{fieldPath:key},op,value}})
module.exports.wall=pubLocal||{
  async get(id){return unpack(await firestore('/'+wall+'/'+id))},
  async save(id,rev,data){
    const name=root+'/'+wall+'/'+id
    const fields=data&&{blob:{stringValue:JSON.stringify(data)},pending:{booleanValue:!!data.pending},
      author:{stringValue:data.author||''},sort:{stringValue:data.sort||''}}
    await firestore(':commit',{writes:[{...data?{update:{name,fields}}:{delete:name},currentDocument:rev?{updateTime:rev}:{exists:false}}]})
  },
  async find({scope,before,author,unread}){
    const query={from:[{collectionId:wall}],limit:20}
    if(unread)query.where=field('pending','EQUAL',{booleanValue:true})
    else if(author)query.where=field('author','EQUAL',{stringValue:author})
    else{
      if(scope)query.where={compositeFilter:{op:'AND',filters:[
        field('sort','GREATER_THAN_OR_EQUAL',{stringValue:scope+'/'}),
        field('sort','LESS_THAN',{stringValue:scope+'/'+(before||'~')})]}}
      query.orderBy=[{field:{fieldPath:'sort'},direction:'DESCENDING'}]
    }
    return (await firestore(':runQuery',{structuredQuery:query})).filter(x=>x.document).map(x=>unpack(x.document)).filter(x=>x.data.sort)
  }
}
if(pubLocal)pubLocal.find=async({scope,before,author,unread})=>(await pubLocal.list(unread)).filter(({data:d})=>
  d.sort&&(!scope||(d.scope===scope&&d.sort<scope+'/'+(before||'~')))&&(!author||d.author===author)
).sort((a,b)=>b.data.sort.localeCompare(a.data.sort)).slice(0,20)
