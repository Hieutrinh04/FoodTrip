import {test,expect} from '@playwright/test'
import {mockBackend} from '../fixtures/backend.js'
for(const stale of [false,true])test(`admin acknowledges only the reviewed actual flight refund (stale: ${stale})`,async({page})=>{
  const mock=await mockBackend(page,{role:'customer'}),calls=[]
  let pending=true,token='flight-bank-v1'
  await page.route('**/rpc/is_admin',r=>r.fulfill({json:true}))
  await page.route('**/rpc/admin_flight_demo_refunds',r=>r.fulfill({json:pending?[{id:'flight-bank-refund',guest_name:'Demo bank refund guest',phone:'0900000000',total_price:1920000,refund_amount:1920,refund_bank:'QA BANK',refund_account:'0123456789',refund_holder:'DEMO QA',payment_code:'FT123456789A',created_at:new Date().toISOString(),refund_token:token}]:[]}))
  await page.route('**/rpc/admin_complete_flight_demo_refund',r=>{
    const body=r.request().postDataJSON();calls.push(body)
    if(body.p_token!==token)return r.fulfill({status:400,json:{message:'refund-changed',code:'22023'}})
    pending=false;return r.fulfill({json:null})
  })
  await page.goto('/admin?tab=settlements')
  await page.getByRole('button',{name:'Đã hoàn',exact:true}).click()
  const dialog=page.getByRole('dialog')
  await expect(dialog).toContainText('1.920')
  if(stale)token='flight-bank-v2'
  await dialog.getByRole('textbox').fill('QA-BANK-REFUND')
  await dialog.getByRole('button',{name:'Xác nhận đã hoàn',exact:true}).click()
  if(stale){
    await expect(page.getByText(/Khoản hoàn hoặc tài khoản nhận vừa thay đổi/)).toBeVisible()
    await page.getByRole('button',{name:'Đã hoàn',exact:true}).click()
    await dialog.getByRole('textbox').fill('QA-BANK-REFUND')
    await dialog.getByRole('button',{name:'Xác nhận đã hoàn',exact:true}).click()
  }
  await expect(page.getByRole('button',{name:'Đã hoàn',exact:true})).toHaveCount(0)
  expect(calls.at(-1)).toEqual({p_ticket:'flight-bank-refund',p_reference:'QA-BANK-REFUND',p_token:token})
  mock.assertNoErrors()
})
