import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import {stayImages,isDemoStay} from '../src/lib/stayImages.js'
import {parseCredits} from '../src/lib/photoCredits.js'
test('stale landmark covers never become hotel photos; partner photos take priority',()=>{
 assert.deepEqual(stayImages({id:'real',photoUrl:'/media/cities/hoian.jpg',gallery:['https://hotel.example/room.jpg','https://hotel.example/room.jpg','/media/tours/test.jpg']}),['https://hotel.example/room.jpg'])
 assert.deepEqual(stayImages({id:'real',gallery:['/media/cities/hoian.jpg']}),[])
 assert.equal(isDemoStay({id:'ft-demo-hoian-1'}),true)
 assert.deepEqual(stayImages({id:'ft-demo-hoian-1',gallery:['/media/cities/hoian.jpg']}),['/media/stays/ft-demo-hoian-1.jpg'])
 assert.deepEqual(stayImages({id:'ft-demo-hoian-1',photoUrl:'https://partner.example/real.jpg'}),['https://partner.example/real.jpg'])
})
test('all 57 Demo covers are distinct, shipped and credited',async()=>{
 const manifest=JSON.parse(await readFile('scripts/demo-stay-photos.json','utf8'))
 const credits=parseCredits(await readFile('public/media/stays/CREDITS.md','utf8'),'/media/stays')
 assert.equal(Object.keys(manifest).length,57)
 const hashes=new Set(),sources=new Set()
 for(const [id,p] of Object.entries(manifest)){
  assert.equal(p.path,`/media/stays/${id}.jpg`)
  const hash=createHash('sha256').update(await readFile(`public${p.path}`)).digest('hex')
  assert.equal(hash,p.sha256);hashes.add(hash);sources.add(p.source)
  assert.ok(credits.get(p.path)?.author);assert.ok(credits.get(p.path)?.source)
  assert.match(p.licence,/CC BY|CC0|Public domain/i)
 }
 assert.equal(hashes.size,57);assert.equal(sources.size,57)
})
