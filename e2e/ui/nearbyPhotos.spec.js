import {test,expect} from '@playwright/test'
import {mockBackend} from '../fixtures/backend.js'

for (const mode of ['original','review','details','mismatch']) {
 test('nearby venue photo fallback: '+mode, async ({page})=>{
  const mock=await mockBackend(page)
  const image='https://lh3.googleusercontent.com/test-photo'
  const place={name:'Nhà hàng Vườn Rau',address:'Thủ Dầu Một',location:{lat:10.98,lng:106.65},
   mapsUrl:'https://www.google.com/maps?cid=123',placeId:'venue',thumbnailUrl:mode==='details'?null:image}
  const requests=[]
  await page.route('https://lh3.googleusercontent.com/**',r=>{
   const url=r.request().url()
   requests.push(url)
   if(url===image+'-'+mode || (mode==='original'&&url===image))
    return r.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="100" height="80"><rect width="100" height="80"/></svg>'})
   return r.abort()
  })
  const respond=json=>r=>r.fulfill({json,headers:{'access-control-allow-origin':'*'}})
  await page.route('**/map-place-search?*',respond({status:'ok',places:[place]}))
  await page.route('**/place-reviews?*',respond({status:'ok',reviews:mode==='review'?[{id:'1',photos:[image+'-review']}]:[]}))
  await page.route('**/place-details?*',respond({status:'ok',place:{...place,thumbnailUrl:image+'-'+mode,
    mapsUrl:mode==='mismatch'?'https://www.google.com/maps?cid=999':place.mapsUrl}}))
  await page.goto('/nearby')
  const input=page.getByPlaceholder(/địa điểm ăn sáng/)
  await input.fill(place.name)
  await input.press('Enter')
  const photo=page.getByRole('img',{name:place.name,exact:true})
  if(mode==='mismatch'){
   await expect(page.getByText('Chưa có ảnh quán')).toBeVisible()
   await expect(photo).toHaveCount(0)
   expect(requests.some(url=>url.includes('mismatch'))).toBe(false)
  }else{
   await expect.poll(()=>photo.evaluateAll(imgs=>imgs[0]?.naturalWidth)).toBe(100)
   await expect(photo).toHaveAttribute('src',mode==='original'?image:new RegExp('-'+mode))
  }
  mock.assertNoErrors()
 })
}
