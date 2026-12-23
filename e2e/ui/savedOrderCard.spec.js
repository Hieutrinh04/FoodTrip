import {test, expect} from '@playwright/test'
import {mockBackend} from '../fixtures/backend.js'

for (const lang of ['vi', 'en']) test('saved order summary ' + lang, async ({page},info) => {
  const vi = lang === 'vi'
  if (!vi && page.viewportSize().width < 640) await page.setViewportSize({width:320,height:840})
  const mock = await mockBackend(page,{role:'customer',lang,theme:vi?'light':'dark'})
  const id = crypto.randomUUID(), order = crypto.randomUUID()
  await page.route('**/rest/v1/itineraries*', r => r.fulfill({json:[{
    id,city_id:'danang',duration:2,days:[[],[]],people:2,budget:3000000,transport:'walk',prefs:[],
    start_date:'2030-01-02',is_public:false,
  }]}))
  const bus = {kind:'bus', title:'Nhà xe mô phỏng 04 – Đông Bắc',status:'confirmed',transfer_total:940}
  await page.route('**/rpc/my_trip_links',r=>r.fulfill({json:r.request().postDataJSON().p_plan===id?[{
    id:order,payment_code:'FT1234ABCD56',state:'paid',transfer_total:4090,summary:{services:4},items:[
      {kind:'tour',title:'Đạp xe làng rau Trà Quế và thúng chai Bảy Mẫu',status:'confirmed',transfer_total:1560,summary:'Hội An Lantern Trails · 08:00 02/01/2030 → 13:00 02/01/2030'},
      {kind:'hotel',title:'Biển Xanh Homestay Mỹ Khê',status:'confirmed',transfer_total:650,summary:'Phòng đôi · 2030-01-02 → 2030-01-03 · 2 khách'},
      {...bus,summary:'Lượt đi · Huế → Đà Nẵng · 05:00 02/01/2030 · Ghế A1, A2'},
      {...bus,summary:'Lượt về · Đà Nẵng → Huế · 16:00 03/01/2030 · Ghế B3, B4'},
    ],
  }]:[]}))
  await page.goto('/trips?open='+id)
  const card = page.getByRole('region',{name:/FT1234ABCD56/})
  await expect(card.getByRole('listitem')).toHaveCount(4)
  await expect(card).toContainText('4.090đ')
  await expect(card).toContainText('02/01/2030 → 03/01/2030')
  await expect(card.getByText(vi?'Lượt đi':'Outbound',{exact:true})).toBeVisible()
  await expect(card.getByText(vi?'Lượt về':'Return',{exact:true})).toBeVisible()
  await expect(card.getByRole('link')).toHaveAttribute('href','/checkout/order/'+order)
  await page.evaluate(()=>document.fonts.ready)
  expect(await card.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true)
  await page.setViewportSize({...page.viewportSize(),height:Math.ceil((await card.boundingBox()).height)+280})
  await card.evaluate(el => el.scrollIntoView({block:'center',behavior:'instant'}))
  await card.screenshot({path:info.outputPath('order.png'),animations:'disabled'})
  mock.assertNoErrors()
})
