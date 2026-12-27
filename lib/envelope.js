const {randomBytes,createCipheriv,createDecipheriv,createHash}=require('node:crypto')
const digest=s=>createHash('sha256').update(s).digest('hex')
function seal(key,id,value){
  const iv=randomBytes(12), c=createCipheriv('aes-256-gcm',key,iv)
  c.setAAD(Buffer.from(id))
  return Buffer.concat([iv,c.update(JSON.stringify(value),'utf8'),c.final(),c.getAuthTag()]).toString('base64')
}
function open(key,id,box){
  const b=Buffer.from(box,'base64')
  const c=createDecipheriv('aes-256-gcm',key,b.subarray(0,12))
  c.setAAD(Buffer.from(id))
  c.setAuthTag(b.subarray(-16))
  return JSON.parse(Buffer.concat([c.update(b.subarray(12,-16)),c.final()]).toString())
}
module.exports={seal,open,digest}
