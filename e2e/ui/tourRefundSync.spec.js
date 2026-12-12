import {test,expect} from '@playwright/test'
import {mockBackend} from '../fixtures/backend.js'
for(const stale of [false,true])test(`admin tour refund uses reviewed amount/account (stale: ${stale})`,async({page})=>{
  const mock=await mockBackend(page,{role:'customer'}),calls=[]
  let pending=true,token='bank-v1'
  await page.route('**/rpc/is_admin',r=>r.fulfill({json:true}))
  await page.route('**/rpc/admin_tour_refunds',r=>r.fulfill({json:pending?[{id:'tour-refund-1',guest_name:'Demo refund guest',phone:'0900000000',total_price:400000,refund_amount:100000,refund_bank:'QA BANK',refund_account:'0123456789',refund_holder:'DEMO QA',refund_token:token,tour_snapshot:{title:'Tour refund sync'},created_at:'2026-12-11T00:00:00Z'}]:[]}))
  await page.route('**/rpc/admin_complete_tour_refund_checked',r=>{
    const body=r.request().postDataJSON();calls.push(body)
    if(body.p_token!==token)return r.fulfill({status:400,json:{code:'22023',message:'refund-changed'}})
    pending=false;return r.fulfill({json:null})
  })
  await page.goto('/admin?tab=settlements')
  await page.getByRole('button',{name:'Đã hoàn',exact:true}).click()
  const dialog=page.getByRole('dialog')
  await expect(dialog).toContainText('100.000')
  if(stale)token='bank-v2'
  await dialog.getByRole('textbox').fill('QA-TOUR-REFUND')
  await dialog.getByRole('button',{name:'Xác nhận đã hoàn',exact:true}).click()
  if(stale){
    await expect(page.getByText(/Khoản hoàn hoặc tài khoản nhận vừa thay đổi/)).toBeVisible()
    await page.getByRole('button',{name:'Đã hoàn',exact:true}).click()
    await dialog.getByRole('textbox').fill('QA-TOUR-REFUND')
    await dialog.getByRole('button',{name:'Xác nhận đã hoàn',exact:true}).click()
  }
  await expect(page.getByRole('button',{name:'Đã hoàn',exact:true})).toHaveCount(0)
  expect(calls.at(-1)).toEqual({p_reservation:'tour-refund-1',p_reference:'QA-TOUR-REFUND',p_token:token})
  mock.assertNoErrors()
})
