'use strict'
const {escape:e,render}=require('./text.cjs')
const ink=`<svg class="sprig" viewBox="0 0 62 38" fill="currentColor" aria-hidden="true"><path d="M1 33Q30 29 52 6M13 31Q24 17 25 6M28 24Q41 21 55 23" stroke="currentColor" stroke-width="1.4" fill="none"/><path d="M50 9Q50 2 61 1Q58 10 50 9M39 19Q46 10 60 14Q49 22 39 19M34 22Q34 6 43 3Q43 14 34 22M34 23Q51 21 58 29Q47 31 34 23M29 26Q38 27 43 36Q32 35 29 26M22 18Q19 7 28 1Q29 10 22 18M17 26Q12 17 14 10Q22 17 17 26M13 31Q25 28 32 36Q22 38 13 31M8 32Q1 25 2 19Q10 21 8 32"/></svg>`
const pen=`<svg class="envelope" width="21" height="16" viewBox="0 0 24 18" fill="none" stroke="currentColor" stroke-width="1.55" aria-hidden="true"><path d="M1 1h22v16H1zM1.5 2L12 10 22.5 2M1 16l8-8m14 8-8-8"/></svg>`
const stamp=`<div class="stamp" aria-hidden="true"><img src="/swallow.webp" width="80" height="100" alt=""><svg viewBox="0 0 160 94" fill="none" stroke="currentColor"><g transform="rotate(-13 117 47)"><circle cx="117" cy="47" r="40" stroke-width="2"/><circle cx="117" cy="47" r="36"/><path d="M81 36h72M81 58h72M88 31h58M88 63h58"/><text x="117" y="52" text-anchor="middle" fill="currentColor" stroke="none" style="font: bold 14px Georgia">K I K I</text><path d="M110 23h14m-14 47h14"/></g><path d="M0 31q20-11 40 0t40 0M0 40q20-11 40 0t40 0M0 49q20-11 40 0t40 0M0 58q20-11 40 0t40 0" stroke-width="1.7"/></svg></div>`
const next=`<span class="arrow" aria-hidden="true">⟶</span>`
const year=new Date().getFullYear()
const logo=`<a class="brand" href="/">Kiki Blog</a>`
function frame(section,title,body,number='01',isPost=false){
  const nav=(id,href,label)=>`<a href="${href}"${section===id?' aria-current="page"':''}>${label}</a>`
  return `<!doctype html><html lang="zh-CN"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${title?e(title)+' · ':''}Kiki Blog</title>
<meta name="theme-color" content="#f5f0e3"><link rel="icon" href="/mark.svg">
<link rel="preload" href="/type/eb-garamond-latin-700-normal.woff2" as="font" crossorigin>
<link rel="stylesheet" href="/book.css?v=5">
${isPost||section==='about'?'<link rel="stylesheet" href="/math/katex.min.css">':''}
<script defer src="/book.js?v=4"></script>${section==='letter'||isPost?'<script defer src="/public.js?v=4"></script>':''}
</head><body id="top" class="${section}"><div class="book">
<header>${logo}<nav aria-label="主导航">${nav('archive','/archive','目录')}${nav('about','/about','关于')}${nav('letter','/letters',pen+'写信')}</nav></header>
<main>${body}</main>
<footer><span>© ${year}　Kiki Blog</span><b>—　${number}　—</b><a href="#top" id="back">回到页首 ↑</a></footer>
</div></body></html>`
}
const plate=`<figure class="plate"><img loading="lazy" width="2172" height="724" src="/lake.webp" alt="松枝下，落日映着湖面上的小舟。"></figure>`
function metadata(p,night=false){
  return `<div class="imprint"><em>Kiki</em><time datetime="${p.date}">${p.date.replaceAll('-','.')}</time><span>${e(p.topic)}</span>${night?'<button id="night">夜读</button>':''}</div>`
}
function blank(text){return `<div class="blank" aria-label="${text}">${ink}</div>`}
function paginate(items,q,size,path){
  const pages=Math.ceil(items.length/size)||1
  const n=Math.min(pages,Math.max(1,Math.floor(Number(q.get('page'))||1)))
  const link=(i,t)=>{const params=new URLSearchParams(q)
    if(i===1)params.delete('page');else params.set('page',i)
    return `<a href="${path}${params.size?'?'+e(params.toString()):''}">${t}</a>`}
  const pager=pages===1?'':`<div class="pager">${n>1?link(n-1,'← 上一页'):'<span></span>'}<span>${n} / ${pages}</span>${n<pages?link(n+1,'下一页 →'):'<span></span>'}</div>`
  return {rows:items.slice((n-1)*size,n*size),pager,n}
}
function home(lib,q){
  if(!lib.posts.length)return frame('home','',plate)
  if(lib.posts.length===1)return post(lib,lib.posts[0].slug,true)
  const {rows,pager,n}=paginate(lib.posts,q,5,'/')
  const list=rows.map((p,i)=>{
    const tag=i?'h2':'h1'
    const parts=p.body.split(/\n\s*\n/).map(t=>t.trim()).filter(t=>t&&!/^(?:[#>!|`$]|\[\^)/.test(t)).slice(0,3)
    const opening=parts.map(t=>{
      const v=t.replace(/\[([^\]]+)\]\([^)]+\)/g,'$1').replace(/[*_`]/g,'')
      return `<p>${e(v.length>200?v.slice(0,196)+'…':v)}</p>`
    }).join('')
    return `<article class="entry"><a href="/p/${p.slug}"><${tag}>${e(p.title)}</${tag}><time>${p.date.replaceAll('-','.')}</time>${opening}<span class="more">阅读全文 ${next}</span></a></article>`
  }).join('')
  const picks=n===1?lib.posts.slice(5).filter(p=>p.featured).slice(0,4):[]
  return frame('home','',`<div class="inside">${list}${pager}${picks.length?`<section class="picks"><h2>精选</h2>${picks.map(p=>`<a href="/p/${p.slug}">${e(p.title)}</a>`).join('')}</section>`:''}</div>`,String(n).padStart(2,'0'))
}

function archive(lib,q){
  const topic=q.get('topic'),date=q.get('date')
  const topics=Array.from(new Set(lib.posts.map(p=>p.topic)))
  const periods=Array.from(new Set(lib.posts.flatMap(p=>[p.date.slice(0,4),p.date.slice(0,7)])))
  const entries=lib.posts.filter(p=>(!topic||p.topic===topic)&&(!date||p.date.startsWith(date)))
  const options=(values,current)=>values.map(v=>`<option value="${e(v)}"${v===current?' selected':''}>${e(v)}</option>`).join('')
  const refine=lib.posts.length>1&&(topics.length>1||periods.length>2)?`<details class="refine"><summary>筛选</summary><form action="/archive">
    ${topics.length>1?`<select name="topic" aria-label="主题"><option value="">所有主题</option>${options(topics,topic)}</select>`:''}
    ${periods.length>2?`<select name="date" aria-label="年月"><option value="">全部时间</option>${options(periods,date)}</select>`:''}<button>查看</button>
  </form></details>`:''
  const {rows,pager,n}=paginate(entries,q,50,'/archive')
  let last=''
  const list=rows.map(p=>{
    const y=p.date.slice(0,4)
    const heading=(lib.posts.length>=50||lib.posts[0].date.slice(0,4)!==lib.posts.at(-1).date.slice(0,4))&&y!==last?`<h2>${y}</h2>`:''
    last=y
    return heading+`<a class="bookline" href="/p/${p.slug}"><strong>${e(p.title)}</strong><time datetime="${p.date}">${p.date.replaceAll('-','.')}</time></a>`
  }).join('')
  return frame('archive','目录',`<div class="inside">${topic||date?'<a class="clear" href="/archive">全部文章</a>':''}${list||blank('暂无篇目')}${pager}${refine}</div>`,String(n).padStart(2,'0'))
}
function about(lib){
  return frame('about','关于 Kiki',`<div class="inside"><h1>关于 Kiki</h1>
  ${lib.about?`<article class="prose">${render(lib.about).body}</article>`:plate}
  <a class="textlink" href="/letters">${pen} 给 Kiki 写信</a></div>`,'03')
}
function post(lib,slug,front=false){
  const i=lib.posts.findIndex(p=>p.slug===slug)
  if(i<0)return
  const p=lib.posts[i],article=render(p.body)
  const near=(v,t)=>v?`<a href="/p/${v.slug}"><small>${t}</small>${e(v.title)}</a>`:'<span></span>'
  const picks=front?lib.posts.filter(a=>a.featured&&a.slug!==slug).slice(0,4):[]
  const title=front?`<a href="/p/${p.slug}">${e(p.title)}</a>`:e(p.title)
  return frame('reading',front?'':p.title,`<div class="inside ${p.layout}">
    <h1>${title}</h1>${metadata(p,true)}
    ${article.toc?`<details class="toc"><summary>本篇目录</summary>${article.toc}</details>`:''}
    <article class="prose">${article.body}</article>
    ${front?plate:''}
    ${lib.posts.length>1?`<div class="near">${near(lib.posts[i+1],'← 上一篇')}${near(lib.posts[i-1],'下一篇 →')}</div>`:''}
    ${picks.length?`<section class="picks"><h2>精选</h2>${picks.map(a=>`<a href="/p/${a.slug}">${e(a.title)}</a>`).join('')}</section>`:''}
    ${forum(p.slug)}</div>`,String(lib.posts.length-i).padStart(2,'0'),true)
}
function forum(scope,archive=false){
  const letter=scope==='@letters'
  return `<section class="conversation" data-scope="${scope}">
  ${letter?`<div class="address">${stamp}<h1>公开信</h1></div>`:'<h2>评论</h2>'}
  <form id="compose">
  <label class="trap" aria-hidden="true">网址<input name="website" tabindex="-1" autocomplete="off"></label>
  <textarea name="body" id="body" required maxlength="12000" rows="${letter?5:3}" aria-label="${letter?'公开信正文':'评论正文'}"></textarea>
  <div class="dispatch"><label>署名 <input name="nick" maxlength="24" required autocomplete="nickname"></label>
  <button class="send" disabled>${letter?'公开寄出':'公开评论'}</button></div>
  </form><p id="notice" role="status"></p>
  <div id="history"></div><button id="older" hidden>更早${letter?'的信':'的评论'}</button>
  ${archive?'<details id="old" hidden><summary>旧信 · 仅自己可见</summary><div></div><button type="button">删除旧信</button></details>':''}
  </section>`
}
function letters(archive){
  return frame('letter','公开信',`<div class="inside">${forum('@letters',archive)}</div>`,'04')
}
function page(url,lib,legacy){
  const path=url.pathname
  if(path==='/')return home(lib,url.searchParams)
  if(path==='/archive')return archive(lib,url.searchParams)
  if(path==='/about')return about(lib)
  if(path==='/letters')return letters(legacy)
  if(path.startsWith('/p/'))return post(lib,path.slice(3))
}
module.exports={page,missing:()=>frame('missing','未找到',`<div class="inside center"><h1>此页缺佚</h1><a href="/">回到首页 ${next}</a></div>`,'404')}
