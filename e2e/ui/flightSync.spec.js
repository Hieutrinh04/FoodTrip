import {approveItinerary,withCompletedItinerary} from '../fixtures/itineraryReview.js'
import {test,expect} from '@playwright/test'
import {mockBackend} from '../fixtures/backend.js'

const id='74000000-0000-4000-8000-000000000001'
const leg={id:'flight-sync-out',origin:'SGN',destination:'HPH',number:'FTD-0730',departs_at:new Date(Date.now()+3*86400000).toISOString(),arrives_at:new Date(Date.now()+3*86400000+7200000).toISOString(),seats:['1F','1A']}
const initial=()=>({id,status:'held',payment_status:'unpaid',state_token:'held-v1',server_now:new Date(Date.now()-300000).toISOString(),hold_until:new Date(Date.now()-120000).toISOString(),passengers:['Demo sync An','Demo sync Binh'],phone:'0900000000',total_price:4000000,refund_amount:0,legs:[leg,{...leg,id:'flight-sync-back',origin:'HPH',destination:'SGN',seats:['3A','3B']}]})

test('ticket uses server time, preserves data on errors and rechecks changed cancellation',async({page})=>{
  const mock=await mockBackend(page,{role:'customer'});let row=initial(),broken=false;const cancellations=[]
  await page.route('**/rpc/flight_demo_ticket',r=>broken?r.fulfill({status:503,json:{message:'offline'}}):r.fulfill({json:row}))
  await page.route('**/rpc/flight_demo_cancel_checked',r=>{
    const body=r.request().postDataJSON();cancellations.push(body)
    if(body.p_token!==row.state_token)return r.fulfill({status:400,json:{code:'22023',message:'flight-booking-changed'}})
    row={...row,status:'cancelled',payment_status:'refunded',refund_amount:row.total_price,state_token:'cancelled-v1'}
    return r.fulfill({json:row})
  })
  await withCompletedItinerary(page)
  await page.goto(`/flights/ticket/${id}`)
  await approveItinerary(page)
  const pay=page.getByRole('button',{name:"Xác nhận thanh toán mô phỏng",exact:true})
  await expect(pay).toBeEnabled()
  await expect(page.getByTestId('flight-ticket')).toContainText('1F')
  broken=true;await page.evaluate(()=>window.dispatchEvent(new Event('focus')))
  await expect(page.getByRole('alert')).toBeVisible()
  await expect(page.getByTestId('flight-ticket')).toContainText('3B')
  await expect(pay).toBeDisabled()
  await expect(page.getByRole('button',{name:"Huỷ vé",exact:true})).toBeDisabled()
  broken=false;await page.evaluate(()=>window.dispatchEvent(new Event('focus')))
  await expect(pay).toBeEnabled()
  await page.getByRole('button',{name:"Huỷ vé",exact:true}).click()
  row={...row,status:'confirmed',payment_status:'paid',state_token:'paid-v1',hold_until:null}
  await page.getByRole('button',{name:"Xác nhận huỷ mô phỏng",exact:true}).click()
  await expect(page.getByRole('alert')).toContainText('Vé vừa được cập nhật')
  await expect(page.getByRole('button',{name:"Xác nhận huỷ mô phỏng",exact:true})).toHaveCount(0)
  await expect(page.getByTestId('flight-ticket')).toContainText("Đã xác nhận mô phỏng")
  await page.getByRole('button',{name:"Huỷ vé",exact:true}).click()
  await page.getByRole('button',{name:"Xác nhận huỷ mô phỏng",exact:true}).click()
  await expect(page.getByTestId('flight-ticket')).toContainText("Đã hoàn 4.000.000₫ mô phỏng")
  expect(cancellations.map(c=>c.p_token)).toEqual(['held-v1','paid-v1'])
  expect(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth)).toBe(false)
  mock.assertNoErrors()
})

test('confirmed ticket stops offering cancellation after departure without reloading',async({page})=>{
  const mock=await mockBackend(page,{role:'customer'})
  const row={...initial(),status:'confirmed',payment_status:'paid',hold_until:null,server_now:new Date().toISOString(),legs:[{...leg,departs_at:new Date(Date.now()+3000).toISOString()}]}
  await page.route('**/rpc/flight_demo_ticket',r=>r.fulfill({json:row}))
  await page.goto(`/flights/ticket/${id}`)
  await expect(page.getByRole('button',{name:"Huỷ vé",exact:true})).toBeVisible()
  await expect(page.getByRole('button',{name:"Huỷ vé",exact:true})).toHaveCount(0,{timeout:8000})
  mock.assertNoErrors()
})

test('flight history keeps both seat sets and follows refunds after network recovery',async({page})=>{
  const mock=await mockBackend(page,{role:'customer'});let row=initial(),broken=false
  await page.route('**/rpc/flight_demo_my_tickets',r=>broken?r.fulfill({status:503,json:{message:'offline'}}):r.fulfill({json:[row]}))
  await page.goto('/bookings#flights')
  const section=page.locator('#flights'),card=section.getByRole('link',{name:/SGN/})
  await expect(card).toContainText('1F, 1A');await expect(card).toContainText('3A, 3B')
  broken=true;await page.evaluate(()=>window.dispatchEvent(new Event('focus')))
  await expect(section.getByRole('alert')).toBeVisible();await expect(card).toBeVisible()
  broken=false;row={...row,status:'cancelled',payment_status:'refunded',refund_amount:4000000}
  await page.evaluate(()=>window.dispatchEvent(new Event('focus')))
  await expect(card).toContainText("Đã hoàn tiền mô phỏng: 4.000.000₫")
  await expect(card).toContainText('Đã huỷ')
  mock.assertNoErrors()
})
