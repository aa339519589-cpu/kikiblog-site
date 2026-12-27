// The catalog only contains material selected for publication, never drafts.
const fs=require('node:fs'), path=require('node:path')
function compile(dir){
  const read=p=>fs.readFileSync(path.join(dir,p),'utf8')
  const topics=JSON.parse(read('topics.json'))
  const posts=[]
  for(const f of fs.readdirSync(path.join(dir,'posts'))){
    if(!f.endsWith('.md'))continue
    if(!/^[a-z0-9][a-z0-9-]{0,75}\.md$/.test(f))throw Error('Invalid slug')
    const [line,...rest]=read('posts/'+f).split('\n')
    const {title,date,topic,featured=false,layout='essay'}=JSON.parse(line)
    const body=rest.join('\n').trim()
    if(!body||!title?.trim()||title.length>128||!/^\d{4}-\d\d-\d\d$/.test(date)||
      new Date(date).toISOString().slice(0,10)!==date||!topic?.trim()||!['essay','poem','wide'].includes(layout))throw Error(f)
    if(!topics.includes(topic))topics.push(topic)
    posts.push({slug:f.slice(0,-3),title,date,topic,featured:featured===true,layout,body})
  }
  if(topics.some(x=>!x.trim()||x.length>32))throw Error('Invalid topic')
  const about=read('about.md').trim()
  return {topics:[...new Set(topics)],about,posts:posts.sort((a,b)=>b.date.localeCompare(a.date)||a.slug.localeCompare(b.slug))}
}
if(require.main===module)fs.writeFileSync('content/library.json',JSON.stringify(compile('content'))+'\n')
module.exports={compile}
