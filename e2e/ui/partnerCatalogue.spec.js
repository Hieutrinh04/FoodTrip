import {test,expect} from '@playwright/test'
import {mockBackend} from '../fixtures/backend.js'

test('planner offers partner properties with distinct Demo covers and no external booking links',async({page})=>{
 const mock=await mockBackend(page,{role:'customer'})
 const partners=[['ft-demo-hoian-1','Nhà Gỗ Riverside Homestay'],['ft-demo-hoian-2','Faifo Lantern Hotel'],['ft-demo-hoian-3','Ruộng Lúa Cẩm Thanh Villa']].map(([id,name])=>({id,name,address:'Hội An',lat:15.88,lng:108.33,price_from:500000,gallery:['/media/cities/hoi-an.jpg'],property_type:'hotel',is_demo:true}))
 let available=partners
 await page.route('**/rpc/partner_hotels_near',route=>route.fulfill({json:available}))
 await page.goto('/plan')
 await page.getByRole('button',{name:'Hà Nội Hà Nội',exact:true}).click()
 for(let i=0;i<3;i++)await page.getByRole('button',{name:'Tiếp tục',exact:true}).click()
 await expect(page.getByText('Faifo Lantern Hotel',{exact:true})).toBeVisible()
 await expect(page.getByText("Ảnh minh họa mô phỏng",{exact:true})).toHaveCount(3)
 const covers=await page.locator('img').evaluateAll(imgs=>imgs.map(i=>i.getAttribute('src')).filter(src=>src?.startsWith('/media/stays/')))
 expect(new Set(covers).size).toBe(3)
 await expect(page.getByRole('link',{name:/Agoda|Traveloka/})).toHaveCount(0)
 await expect(page.getByRole('link',{name:/Xem phòng & đặt/})).toHaveCount(3)
 await page.getByRole('button',{name:/^Nhà Gỗ Riverside Homestay/}).click()
 await page.reload()
 await expect(page.getByText('Faifo Lantern Hotel',{exact:true})).toBeVisible()
 available=partners.slice(1)
 await page.reload()
 await expect(page.getByText('Nhà Gỗ Riverside Homestay',{exact:true})).toHaveCount(0)
 await expect(page.getByText('Faifo Lantern Hotel',{exact:true})).toBeVisible()
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true)
 await page.screenshot({path:`test-results/partner-hotels-${test.info().project.name}.png`,fullPage:true})
 mock.assertNoErrors()
})
