import {test,expect} from '@playwright/test'
import {mockBackend} from '../fixtures/backend.js'

test('checkout records payment method atomically and recovers a lost reservation response',async({page})=>{
  const mock=await mockBackend(page,{role:'customer'}),calls=[]
  const id='73000000-0000-4000-8000-000000000001',dep='73000000-0000-4000-8000-000000000002',booking='73000000-0000-4000-8000-000000000003'
  let lost=true
  await page.route('**/rpc/tour_*',async r=>{
    const name=new URL(r.request().url()).pathname.split('/').at(-1),body=r.request().postDataJSON();calls.push({name,body})
    let json=[]
    if(name==='tour_detail')json={id,title:'Tour thanh toán đồng bộ',destination:'Đà Nẵng',operator_name:'Nhà tour Demo',summary:'Chương trình mẫu.',schedule:[],gallery:[],highlights:[],includes:[],excludes:[],pricing:{},departures:[{id:dep,starts_at:'2027-02-01T08:00:00+07:00',ends_at:'2027-02-01T12:00:00+07:00',price:200000,capacity:10,available:10,payment:{online:true,direct:true}}],payment:{online:true,direct:true}}
    if(name==='tour_reserve_party_with_payment'){if(lost){lost=false;return r.abort('failed')}json=booking}
    if(name==='tour_request_for_key')json=booking
    return r.fulfill({json})
  })
  await page.goto(`/tour/${id}`)
  await page.getByRole('button',{name:'Chọn chuyến này',exact:true}).and(page.locator(':visible')).first().click()
  await page.getByLabel('Họ tên người đặt',{exact:true}).fill('Demo atomic booking')
  await page.getByLabel('Số điện thoại',{exact:true}).fill('0900000000')
  await page.getByRole('button',{name:'Kiểm tra thông tin đặt tour',exact:true}).click()
  await expect(page.getByRole('region',{name:'Kiểm tra và xác nhận',exact:true})).toBeVisible()
  expect(calls.filter(c=>c.name==='tour_reserve_party_with_payment')).toHaveLength(0)
  await page.getByRole('button',{name:'Xác nhận đặt tour',exact:true}).click()
  await expect(page.getByText('Đã gửi yêu cầu — chờ đơn vị xác nhận.',{exact:true})).toBeVisible()
  const writes=calls.filter(c=>c.name==='tour_reserve_party_with_payment')
  expect(writes).toHaveLength(1)
  expect(writes[0].body).toMatchObject({p_departure:dep,p_adults:2,p_expected_price:400000,p_method:'online'})
  expect(calls.find(c=>c.name==='tour_request_for_key').body.p_key).toBe(writes[0].body.p_key)
  expect(calls.filter(c=>c.name==='tour_choose_payment')).toHaveLength(0)
  mock.assertNoErrors()
})
