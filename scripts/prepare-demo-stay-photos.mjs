// Restore the reviewed, licensed Demo illustrations from the committed manifest.
// Existing assets are verified before reuse; selection and attribution are fixed.
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { createHash } from 'node:crypto'
const manifest=JSON.parse(await readFile(new URL('./demo-stay-photos.json',import.meta.url),'utf8'))
const root=new URL('../public/',import.meta.url)
await mkdir(new URL('media/stays/',root),{recursive:true})
for(const [id,p] of Object.entries(manifest)){
 if(!/^ft-demo-[a-z0-9-]+$/.test(id)||p.path!==`/media/stays/${id}.jpg`)throw Error('Invalid asset path')
 const target=new URL(p.path.slice(1),root)
 let bytes=await readFile(target).catch(()=>null)
 const hash=b=>createHash('sha256').update(b).digest('hex')
 if(!bytes||hash(bytes)!==p.sha256){
  const response=await fetch(p.url,{signal:AbortSignal.timeout(30000),headers:{'User-Agent':'FoodTripDemoIllustrations/1.0'}})
  if(!response.ok)throw Error(`HTTP ${response.status}: ${id}`)
  bytes=Buffer.from(await response.arrayBuffer())
  if(hash(bytes)!==p.sha256)throw Error(`Source changed: review image and licence for ${id}`)
  await writeFile(target,bytes)
 }
}
console.log(`Verified ${Object.keys(manifest).length} curated Demo illustrations`)
