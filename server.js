'use strict'
const http=require('node:http'),fs=require('node:fs'),path=require('node:path')
const {gzipSync}=require('node:zlib')
const {digest}=require('./lib/envelope')
const pages=require('./lib/pages')
const mail=require('./lib/mail')
const root=path.join(__dirname,'public')
const github='https://raw.githubusercontent.com/aa339519589-cpu/kikiblog-site/main/'
const local=!process.env.K_SERVICE&&!!process.env.BLOG_LOCAL
const mime={'.css':'text/css','.js':'text/javascript','.woff2':'font/woff2','.svg':'image/svg+xml','.webp':'image/webp','.gif':'image/gif','.avif':'image/avif','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg'}
const bundled=JSON.parse(fs.readFileSync(path.join(__dirname,'content/library.json'),'utf8'))
let lib=bundled, refreshAt=0, fetching
async function library(){
  if(local&&process.env.BLOG_PREVIEW)return require('./tools/catalog').compile(process.env.BLOG_PREVIEW)
  if(!process.env.K_SERVICE||Date.now()<refreshAt)return lib
  if(!fetching)fetching=(async()=>{
    try{
      const res=await fetch(github+'content/library.json?edition=volume1',{signal:AbortSignal.timeout(2800),redirect:'error'})
      if(res.ok){
        const next=await res.json()
        if(Array.isArray(next.posts)&&next.posts.every(p=>/^[a-z0-9-]{1,76}$/.test(p.slug)&&['essay','poem','wide'].includes(p.layout)&&/^\d{4}-\d\d-\d\d$/.test(p.date))&&Array.isArray(next.topics)&&typeof next.about==='string')lib=next
      }
    }catch{}finally{refreshAt=Date.now()+90000;fetching=null}
  })()
  await fetching
  return lib
}
function resolveStaticFile(base,url){
  if(!/^\/[a-zA-Z0-9_./-]+$/.test(url)||url.includes('/.')||!mime[path.extname(url).toLowerCase()])return null
  const p=path.resolve(base,'.'+url)
  return p.startsWith(base+path.sep)?p:null
}
function createAppServer(){
  return http.createServer(async(req,res)=>{
    res.setHeader('X-Content-Type-Options','nosniff')
    res.setHeader('Referrer-Policy','no-referrer')
    res.setHeader('X-Frame-Options','DENY')
    res.setHeader('Permissions-Policy','camera=(), microphone=(), geolocation=()')
    res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self'; connect-src 'self'; frame-ancestors 'none'; form-action 'self'; base-uri 'none'; object-src 'none'")
    res.setHeader('Cache-Control','no-store')
    function send(status,body,type='text/html; charset=utf-8'){
      res.statusCode=status
      res.setHeader('Content-Type',type)
      if(req.method==='HEAD')return res.end()
      if(body.length>1200&&/^(text\/|application\/json)/.test(type)&&/\bgzip\b/.test(req.headers['accept-encoding']||'')){
        res.setHeader('Content-Encoding','gzip');res.setHeader('Vary','Accept-Encoding')
        body=gzipSync(body)
      }
      res.end(body)
    }
    const json=obj=>send(200,JSON.stringify(obj),'application/json; charset=utf-8')
    try{
      const u=new URL(req.url,'https://kikiblog.cloud.run'),p=u.pathname
      if(p==='/api/public')return json(await mail(req,res,false,library))
      if(p==='/api/letters'||p==='/api/mail')return json(await mail(req,res,p==='/api/mail'))
      if(!['GET','HEAD'].includes(req.method))return send(405,'')
      if(p==='/healthz')return json({ok:true})
      if(p==='/edition.json'){
        const book=await library()
        return json({edition:'volume-1',revision:process.env.K_REVISION||'local',library:digest(JSON.stringify(book)),count:book.posts.length})
      }
      const file=resolveStaticFile(root,p)
      if(file){
        let data
        if(/^\/art\/[a-zA-Z0-9_-]{1,80}\.(png|jpe?g|webp|gif|avif)$/i.test(p)&&process.env.K_SERVICE){
          const r=await fetch(github+'public'+p,{redirect:'error',signal:AbortSignal.timeout(7000)})
          if(r.ok)data=Buffer.from(await r.arrayBuffer())
        }
        if(!data&&fs.existsSync(file)&&fs.statSync(file).isFile())data=fs.readFileSync(file)
        if(data){
          res.setHeader('Cache-Control',p.startsWith('/art/')?'public, max-age=300':'public, max-age=21600')
          return send(200,data,mime[path.extname(p).toLowerCase()])
        }
      }
      if(p==='/index.html'){res.writeHead(301,{Location:'/'});return res.end()}
      const book=p==='/letters'?null:await library()
      const page=pages.page(u,book, /(?:^|; *)__Host-kikiletter=/.test(req.headers.cookie||''))
      return page?send(200,page):send(404,pages.missing())
    }catch(err){
      if(!err.status)console.error(/^(?:Firestore |ADC )/.test(err.message)?err.message:'Service unavailable')
      send(err.status||503,JSON.stringify({field:err.field}),'application/json')
    }
  })
}
if(require.main===module)createAppServer().listen(Number(process.env.PORT||8080),local?'127.0.0.1':'0.0.0.0')
module.exports={createAppServer,resolveStaticFile}
