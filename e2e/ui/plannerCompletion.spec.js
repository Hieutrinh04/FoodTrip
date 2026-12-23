import {test,expect} from '@playwright/test'
import {mockBackend} from '../fixtures/backend.js'
import {tripId} from '../fixtures/data.js'
async function start(page){
 await page.goto('/plan')
 await page.getByRole('button',{name:'Hà Nội Hà Nội',exact:true}).click()
 await page.getByRole('button',{name:'Tiếp tục',exact:true}).click()
}
async function generate(page){
 await start(page)
 await page.getByLabel('Ngày khởi hành',{exact:true}).fill('2027-02-09')
 await page.getByLabel('Bạn đi từ đâu?',{exact:true}).selectOption('hcmc')
 await page.getByRole('button',{name:'Tiếp tục',exact:true}).click()
 await page.getByRole('button',{name:'Tiếp tục',exact:true}).click()
 await page.getByRole('button',{name:'Bỏ qua, chọn sau',exact:true}).click()
 await page.getByRole('button',{name:'Tạo lịch trình',exact:true}).click()
 await expect(page.getByRole('button',{name:'Lưu lịch trình',exact:true})).toBeVisible({timeout:45000})
}
test('invalid and missing departure dates cannot advance; step focus and budget are accessible',async({page})=>{
 const mock=await mockBackend(page,{role:'customer'})
 await start(page)
 const date=page.getByLabel('Ngày khởi hành',{exact:true}),next=page.getByRole('button',{name:'Tiếp tục',exact:true})
 await date.fill('2020-01-01');await expect(next).toBeDisabled()
 await expect(page.getByRole('alert')).toContainText('Chọn ngày khởi hành hợp lệ')
 await date.fill('');await expect(next).toBeDisabled()
 await date.fill('2027-02-09');await expect(next).toBeEnabled()
 await expect(page.getByRole('slider')).toHaveAccessibleName(/Ngân sách/)
 await next.click();await expect(page.locator('#planner-step-content')).toBeFocused()
 mock.assertNoErrors()
})
test('editing and sharing update one itinerary; overlapping save actions are blocked',async({page})=>{
 test.setTimeout(120000)
 const mock=await mockBackend(page,{role:'customer'})
 await generate(page)
 await page.getByRole('button',{name:'Lưu lịch trình',exact:true}).click()
 await expect(page.getByRole('button',{name:'Đã lưu',exact:true})).toBeDisabled()
 const original=structuredClone(mock.writes.find(w=>w.path.endsWith('/itineraries')).body.days)
 let chosen=false
 const stops=page.locator('#itinerary-ticket-print button[aria-expanded]')
 for(let i=0;i<await stops.count();i++){
  await stops.nth(i).click()
  await page.getByRole('button',{name:'Đổi địa điểm khác',exact:true}).click()
  const options=page.getByTestId('itinerary-replacement').getByRole('button',{name:/★/})
  if(await options.count()){await options.first().click();chosen=true;break}
 }
 expect(chosen).toBe(true)
 await expect(page.getByRole('button',{name:'Lưu lịch trình',exact:true})).toBeEnabled()
 let release,started
 const gate=new Promise(resolve=>{release=resolve}),began=new Promise(resolve=>{started=resolve})
 await page.route('**/rest/v1/itineraries*',async route=>{
  if(route.request().method()==='PATCH'&&route.request().postDataJSON()?.days){started();await gate}
  return route.fallback()
 })
 await page.getByRole('button',{name:'Lưu lịch trình',exact:true}).click()
 await began
 await expect(page.getByRole('button',{name:'Chia sẻ cho bạn bè',exact:true})).toBeDisabled()
 await expect(page.getByRole('button',{name:'Bắt đầu hành trình chung',exact:true})).toBeDisabled()
 release()
 await expect(page.getByRole('button',{name:'Đã lưu',exact:true})).toBeDisabled()
 const writes=mock.writes.filter(w=>w.path.endsWith('/itineraries'))
 expect(writes).toHaveLength(2)
 expect(writes[1].body.days).not.toEqual(original)
 const mutations=mock.requests.filter(r=>r.path.endsWith('/itineraries')&&['POST','PATCH'].includes(r.method))
 expect(mutations.map(r=>r.method)).toEqual(['POST','PATCH'])
 const download=page.waitForEvent('download')
 await page.getByRole('button',{name:'Xuất Excel',exact:true}).click()
 expect((await download).suggestedFilename()).toMatch(/\.xlsx$/)
 await page.getByRole('button',{name:'Chia sẻ cho bạn bè',exact:true}).click()
 await expect.poll(()=>mock.writes.filter(w=>w.body?.is_public===true).length).toBe(1)
 await page.goto('/trip/'+tripId)
 await expect(page.getByText('Lịch trình được chia sẻ',{exact:true})).toBeVisible()
 expect(mock.writes.filter(w=>w.path.endsWith('/itineraries'))).toHaveLength(3)
 mock.assertNoErrors()
})
test('late partner hotel results cannot overwrite a newly selected destination',async({page})=>{
 const mock=await mockBackend(page,{role:'customer'})
 let release,started,finished,calls=0
 const gate=new Promise(resolve=>{release=resolve}),began=new Promise(resolve=>{started=resolve}),done=new Promise(resolve=>{finished=resolve})
 await page.route('**/rpc/partner_hotels_near',async route=>{
  const old=++calls===1
  if(old){started();await gate}
  await route.fulfill({json:[{id:old?'ft-demo-hoian-1':'ft-demo-hoian-2',name:old?'Khách sạn kết quả cũ':'Khách sạn điểm đến mới',lat:old?21.03:16.05,lng:old?105.85:108.2,price_from:400000}]})
  if(old)finished()
 })
 await start(page)
 await page.getByRole('button',{name:'Tiếp tục',exact:true}).click()
 await page.getByRole('button',{name:'Tiếp tục',exact:true}).click()
 await began
 for(let i=0;i<3;i++)await page.getByRole('button',{name:'Quay lại',exact:true}).click()
 await page.getByRole('button',{name:'Đà Nẵng Đà Nẵng',exact:true}).click()
 for(let i=0;i<3;i++)await page.getByRole('button',{name:'Tiếp tục',exact:true}).click()
 await expect(page.getByText('Khách sạn điểm đến mới',{exact:true})).toBeVisible()
 release();await done
 await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))))
 await expect(page.getByText('Khách sạn kết quả cũ',{exact:true})).toHaveCount(0)
 await expect(page.getByText('Khách sạn điểm đến mới',{exact:true})).toBeVisible()
 await page.getByRole('button',{name:'Bỏ qua, chọn sau',exact:true}).click()
 await page.getByRole('button',{name:'Tạo lịch trình',exact:true}).click()
 await expect(page.getByRole('button',{name:'Lưu lịch trình',exact:true})).toBeVisible()
 await expect(page.getByText('Khách sạn gần lịch trình của bạn',{exact:true})).toHaveCount(0)
 await expect(page.getByText('Khách sạn điểm đến mới',{exact:true})).toHaveCount(0)
 mock.assertNoErrors()
})

test('tour selections recheck current prices and capacity after returning to dates',async({page})=>{
 const mock=await mockBackend(page,{role:'customer'})
 let price=200000,available=5
 await page.route('**/rpc/tour_catalog_for_dates',route=>route.fulfill({json:[{id:'departure-a',tour_id:'tour-a',title:'Tour cập nhật',destination:'Hà Nội',operator_name:'Nhà tour đối tác',starts_at:'2027-02-09T08:00:00+07:00',ends_at:'2027-02-09T12:00:00+07:00',price,available,pricing:{},payment:{online:true,direct:true}}]}))
 await start(page)
 await page.getByLabel('Ngày khởi hành',{exact:true}).fill('2027-02-09')
 await page.getByRole('button',{name:'Tiếp tục',exact:true}).click()
 await page.getByRole('radio',{name:/Có tour dẫn đường/}).click()
 await page.getByRole('button',{name:'Chọn tour',exact:true}).click()
 await expect(page.getByRole('button',{name:'Bỏ chọn',exact:true})).toBeVisible()
 price=700000
 await page.getByRole('button',{name:'Quay lại',exact:true}).click()
 await page.getByRole('button',{name:'Tiếp tục',exact:true}).click()
 await expect(page.getByText(/Sau tiền tour, ngân sách còn 800.000/)).toBeVisible()
 await expect(page.getByRole('button',{name:'Bỏ chọn',exact:true})).toBeVisible()
 available=1
 await page.getByRole('button',{name:'Quay lại',exact:true}).click()
 await page.getByRole('button',{name:'Tiếp tục',exact:true}).click()
 await expect(page.getByText('Chỉ còn 1 chỗ — không đủ cho nhóm bạn',{exact:true})).toBeVisible()
 await expect(page.getByRole('button',{name:'Bỏ chọn',exact:true})).toHaveCount(0)
 mock.assertNoErrors()
})

test('finished plan drops the resume prompt and starts fresh on a new visit',async({page})=>{
 const mock=await mockBackend(page,{role:'customer'})
 await generate(page)
 const resume=page.getByRole('complementary',{name:'Tiếp tục thao tác gần đây'})
 await expect(resume).toHaveCount(0)
 await expect(page.locator('#itinerary-ticket-print')).toBeVisible()
 await expect(page.getByRole('heading',{name:'Lịch trình từng ngày'})).toBeVisible()
 await page.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}))
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true)
 await page.screenshot({path:`test-results/generated-${page.viewportSize().width}.png`,animations:'disabled'})
 await page.getByRole('link',{name:'FoodTrip',exact:true}).click()
 await expect(page).toHaveURL(/\/$/)
 await expect(resume).toHaveCount(0)
 await page.goto('/plan')
 await expect(page.getByRole('button',{name:'Hà Nội Hà Nội',exact:true})).toBeVisible()
 await expect(page.locator('#itinerary-ticket-print')).toHaveCount(0)
 mock.assertNoErrors()
})
