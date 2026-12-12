import { test,expect } from '@playwright/test'
import { mockBackend } from '../fixtures/backend.js'

const id='70000000-0000-4000-8000-000000000001'
const tour={id,tour_id:id,title:'Tour Đà Nẵng phục hồi',destination:'Đà Nẵng',operator_name:'Đơn vị tour Đà Nẵng',summary:'Chương trình gốc được giữ nguyên.',description:'Khám phá văn hoá và ẩm thực Đà Nẵng.',meeting_point:'Trung tâm Đà Nẵng',has_departures:false,departures:[],schedule:[],gallery:[],highlights:[],includes:[],excludes:[],pricing:{}}
test('published tour remains visible after the last departure expires without fake booking inventory',async({page})=>{
  const mock=await mockBackend(page)
  await page.route('**/rest/v1/rpc/tour_*',r=>{
    const name=new URL(r.request().url()).pathname.split('/').at(-1)
    return r.fulfill({json:name==='tour_directory'?[tour]:name==='tour_detail'?tour:[]})
  })
  await page.goto('/')
  await expect(page.getByRole('heading',{name:'Tour nổi bật',exact:true})).toBeVisible()
  const card=page.locator(`a[href="/tour/${id}"]`).first()
  await expect(card).toContainText('Đang chờ lịch khởi hành mới')
  await expect(card).not.toContainText('0đ')
  await card.click()
  await expect(page.getByRole('heading',{name:tour.title,exact:true})).toBeVisible()
  await expect(page.getByText('Chưa có lịch khởi hành mở bán.',{exact:true}).first()).toBeVisible()
  await expect(page.locator('#tour-reserve')).toHaveCount(0)
  await expect(page.getByRole('button',{name:'Chưa có lịch khởi hành mở bán.',exact:true}).first()).toBeDisabled()
  expect(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth)).toBe(false)
  mock.assertNoErrors()
})
