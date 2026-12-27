'use strict'
const {escape:e,render}=require('./text.cjs')
const ink=`<svg class="sprig" viewBox="0 0 62 38" fill="currentColor" aria-hidden="true"><path d="M1 33Q30 29 52 6M13 31Q24 17 25 6M28 24Q41 21 55 23" stroke="currentColor" stroke-width="1.4" fill="none"/><path d="M50 9Q50 2 61 1Q58 10 50 9M39 19Q46 10 60 14Q49 22 39 19M34 22Q34 6 43 3Q43 14 34 22M34 23Q51 21 58 29Q47 31 34 23M29 26Q38 27 43 36Q32 35 29 26M22 18Q19 7 28 1Q29 10 22 18M17 26Q12 17 14 10Q22 17 17 26M13 31Q25 28 32 36Q22 38 13 31M8 32Q1 25 2 19Q10 21 8 32"/></svg>`
const pen=`<svg class="envelope" width="21" height="16" viewBox="0 0 24 18" fill="none" stroke="currentColor" stroke-width="1.55" aria-hidden="true"><path d="M1 1h22v16H1zM1.5 2L12 10 22.5 2M1 16l8-8m14 8-8-8"/></svg>`
const stamp=`<div class="stamp" aria-hidden="true"><img src="/swallow.webp" width="80" height="100" alt=""><svg viewBox="0 0 160 94" fill="none" stroke="currentColor"><g transform="rotate(-13 117 47)"><circle cx="117" cy="47" r="40" stroke-width="2"/><circle cx="117" cy="47" r="36"/><path d="M81 36h72M81 58h72M88 31h58M88 63h58"/><text x="117" y="52" text-anchor="middle" fill="currentColor" stroke="none" style="font: bold 14px Georgia">K I K I</text><path d="M110 23h14m-14 47h14"/></g><path d="M0 31q20-11 40 0t40 0M0 40q20-11 40 0t40 0M0 49q20-11 40 0t40 0M0 58q20-11 40 0t40 0" stroke-width="1.7"/></svg></div>`
const next=`<span class="arrow" aria-hidden="true">⟶</span>`
const year=new Date().getFullYear()
const dateStr=s=>s.replaceAll('-',' · ')
const logo=`<a class="brand" href="/">Kiki Blog</a>`
function frame(section,title,body,number='01',isPost=false){
  const nav=(id,href,label)=>`<a href="${href}"${section===id?' aria-current="page"':''}>${label}</a>`
  return `<!doctype html><html lang="zh-CN"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${title?e(title)+' · ':''}Kiki Blog</title>
<meta name="theme-color" content="#f5f0e3"><link rel="icon" href="/mark.svg">
<link rel="preload" href="/type/eb-garamond-latin-700-normal.woff2" as="font" crossorigin>
<link rel="stylesheet" href="/book.css?v=3">
${isPost||section==='about'?'<link rel="stylesheet" href="/math/katex.min.css">':''}
<script defer src="/book.js"></script>${section==='letter'||isPost?'<script defer src="/public.js"></script>':''}
</head><body id="top" class="${section}"><div class="book">
<header>${logo}<nav aria-label="主导航">${nav('archive','/archive','目录')}${nav('about','/about','关于')}${nav('letter','/letters',pen+'写信')}</nav></header>
<main>${body}</main>
<footer><span>© ${year}　Kiki Blog</span><b>—　${number}　—</b><a href="#top" id="back">回到页首 ↑</a></footer>
</div></body></html>`
}
function row(p){
  return `<a class="row" href="/p/${p.slug}"><time datetime="${p.date}">${p.date.replaceAll('-','.')}</time><strong>${e(p.title)}</strong><span>${e(p.topic)}</span>${next}</a>`
}
function blank(text){return `<div class="blank" aria-label="${text}">${ink}</div>`}
function home(lib){
  const [first,...rest]=lib.posts
  const snippet=first?.body.split(/\n\s*\n/).map(x=>x.trim()).find(x=>x.length>32&&!/^(?:[#>!|`$]|\[\^)/.test(x))?.replace(/\[([^\]]+)\]\([^)]+\)/g,'$1').replace(/[*_`]/g,'')||''
  return frame('home','',`<figure class="plate"><img fetchpriority="high" width="2172" height="724" src="/lake.webp" alt="松树下，独舟行过落日中的湖面。"></figure>
  <div class="contents">${first?`<a class="lead" href="/p/${first.slug}">
    <div><time>${first.date.replaceAll('-','.')}</time>　/　${e(first.topic)}</div>
    <h1>${e(first.title)} ${next}</h1>${snippet?`<p>${e(snippet.slice(0,112))}${snippet.length>112?'…':''}</p>`:''}</a>`:blank('近作')}
    ${rest.slice(0,4).map(row).join('')}
    ${lib.posts.some(p=>p.featured)?`<section class="picks"><h2>精选</h2>${lib.posts.filter(p=>p.featured).slice(0,4).map(row).join('')}</section>`:''}
  </div>`)
}
function archive(lib,q){
  const topic=q.get('topic'), date=q.get('date')
  const link=(v,d,label,active)=>{const s=new URLSearchParams(); if(v)s.set('topic',v);if(d)s.set('date',d)
    return `<a ${active?'aria-current="true"':''} href="/archive${s.size?'?'+e(s.toString()):''}">${e(label)}</a>`}
  const periods=[...new Set(lib.posts.flatMap(p=>[p.date.slice(0,4),p.date.slice(0,7)]))]
  const entries=lib.posts.filter(p=>(!topic||p.topic===topic)&&(!date||p.date.startsWith(date)))
  let last=''
  return frame('archive','文章档案',`<div class="inside"><div class="heading"><h1>文章档案</h1><span>共 ${entries.length} 篇</span></div>
  <div class="shelves"><aside><h2>主题</h2><div>${link('',date,'全部',!topic)}${lib.topics.map(x=>link(x,date,x,x===topic)).join('')}</div>
  ${periods.length?`<h2>年月</h2><div>${link(topic,'','全部',!date)}${periods.map(x=>link(topic,x,x.replace('-',' · '),x===date)).join('')}</div>`:''}</aside>
  <section>${entries.map(p=>{let m=p.date.slice(0,7),head=m===last?'':`<h2>${m.replace('-',' 年 ')} 月</h2>`;last=m;return head+row(p)}).join('')||blank('暂无篇目')}</section></div></div>`,'02')
}
function about(lib){
  return frame('about','关于 Kiki',`<div class="inside"><div class="heading"><h1>关于 Kiki</h1>${ink}</div>
  <article class="prose">${lib.about?render(lib.about).body:`<div class="flyleaf"><em>Kiki</em></div>`}</article>
  <div class="center"><a class="textlink" href="/letters">${pen} 给 Kiki 写信 ${next}</a></div></div>`,'03')
}
function post(lib,slug){
  const i=lib.posts.findIndex(p=>p.slug===slug)
  if(i===-1)return
  const p=lib.posts[i], article=render(p.body)
  const near=(v,t)=>v?`<a href="/p/${v.slug}"><small>${t}</small>${e(v.title)}</a>`:'<span></span>'
  return frame('reading',p.title,`<div class="inside ${p.layout}"><div class="reader"><a href="/archive">← 目录</a><button id="night">夜读</button></div>
  <div class="title"><span>${e(p.topic)}　/　<time>${dateStr(p.date)}</time></span><h1>${e(p.title)}</h1><em>Kiki</em></div>
  ${article.toc?`<details class="toc"><summary>本篇目录</summary>${article.toc}</details>`:''}
  <article class="prose">${article.body}</article>
  ${lib.posts.length>1?`<div class="near">${near(lib.posts[i+1],'← 上一篇')}${near(lib.posts[i-1],'下一篇 →')}</div>`:''}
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
