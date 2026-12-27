const Markdown = require('markdown-it')
const footnote = require('markdown-it-footnote')
const katex = require('katex')
const md = Markdown({ html: false, linkify: false, breaks: false }).use(footnote)
const escape = md.utils.escapeHtml
md.validateLink = url => /^(?:https?:\/\/|mailto:|#|\/(?!\/))/.test(url)
const normalImage = md.renderer.rules.image
md.renderer.rules.image = (tokens,i,...args) => {
  const t = tokens[i]
  if (!/^\/art\/[a-z0-9][a-z0-9_-]{0,79}\.(jpe?g|webp|png|avif|gif)$/i.test(t.attrGet('src'))) return escape(t.content)
  t.attrSet('loading','lazy')
  return normalImage(tokens,i,...args)
}
function formula(s, displayMode) {
  return katex.renderToString(s.trim(),{displayMode,strict:'ignore',trust:false,maxSize:12,maxExpand:600,throwOnError:false})
}
md.inline.ruler.before('escape','formula',(s,silent)=>{
  const pos=s.pos
  if(s.src[pos]!=='$' || /\s/.test(s.src[pos+1]))return false
  let j=pos+1
  while(j<s.posMax && s.src[j]!=='\n' && (s.src[j]!=='$'||s.src[j-1]==='\\'))j++
  if(s.src[j]!=='$'||j<=pos+1)return false
  if(!silent)s.push('formula','',0).content=s.src.slice(pos+1,j)
  s.pos=j+1
  return true
})
md.block.ruler.before('fence','display',(s,start,end,silent)=>{
  const from=s.bMarks[start]+s.tShift[start]
  if(s.src.slice(from,from+2)!=='$$')return false
  let line=start
  while(line<end && !s.src.slice(from+2,s.eMarks[line]).trimEnd().endsWith('$$'))line++
  if(line===end)return false
  if(!silent){
    s.push('display','',0).content=s.src.slice(from+2,s.eMarks[line]).trimEnd().slice(0,-2)
    s.line=line+1
  }
  return true
})
md.renderer.rules.display=(ts,i)=>formula(ts[i].content,true)
md.renderer.rules.formula=(ts,i)=>formula(ts[i].content,false)
function render(src) {
  const env={}, toc=[], tokens=md.parse(src,env)
  for(const [i,t] of tokens.entries()){
    if(t.type!=='heading_open')continue
    const id='section-'+(i+1)
    t.attrSet('id',id)
    if(['h1','h2','h3'].includes(t.tag))toc.push(`<a class="${t.tag}" href="#${id}">${escape(tokens[i+1].content)}</a>`)
  }
  return {toc:toc.join(''),body:md.renderer.render(tokens,md.options,env)}
}
module.exports={render,escape}
