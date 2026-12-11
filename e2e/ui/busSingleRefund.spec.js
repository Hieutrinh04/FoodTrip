import { test,expect } from '@playwright/test'
import { mockBackend } from '../fixtures/backend.js'

for(const stale of [false,true])test(`single bus refund checks snapshot and reloads changes (stale: ${stale})`,async({page})=>{
  const mock=await mockBackend(page,{role:'customer'}), calls=[]
  let pending=true, token='refund-900000'
  await page.route('**/rest/v1/rpc/is_admin',r=>r.fulfill({json:true}))
  await page.route('**/rest/v1/rpc/admin_*',async route=>{
    const name=new URL(route.request().url()).pathname.split('/').at(-1),body=route.request().postDataJSON()
    calls.push({name,body})
    let json=[]
    if(name==='admin_bus_refunds')json=pending?[{id:'single-1',payment_code:'FTGROUP00001',refund_amount:900000,refund_token:token,passenger_name:'Demo single refund',bank:'QA BANK',account:'0123456789',holder:'DEMO QA',account_ready:true,trip:{route:{from_name:'Hà Nội',to_name:'Sa Pa'},departs_at:'2027-06-20T00:00:00Z'}}]:[]
    if(name==='admin_complete_bus_refund_checked'){if(body.p_refund_token!==token)return route.fulfill({status:400,json:{code:'22023',message:'refund-changed'}});pending=false;json=null}
    return route.fulfill({json})
  })
  await page.goto('/admin?tab=bus')
  await expect(page.getByText(/Demo single refund/)).toContainText('900.000')
  await page.getByRole('button',{name:'Đã hoàn',exact:true}).click()
  const dialog=page.getByRole('dialog')
  await expect(dialog).toContainText('900.000')
  if(stale)token='refund-account-changed'
  await dialog.getByRole('textbox').fill('QA-ONE-REFUND')
  await dialog.locator('button[type="submit"]').click()
  if(stale){
    await expect(page.getByText(/Khoản hoàn hoặc tài khoản nhận vừa thay đổi/)).toBeVisible()
    await page.getByRole('button',{name:'Đã hoàn',exact:true}).click()
    await dialog.getByRole('textbox').fill('QA-ONE-REFUND')
    await dialog.locator('button[type="submit"]').click()
  }
  await expect(page.getByRole('button',{name:'Đã hoàn',exact:true})).toHaveCount(0)
  expect(calls.filter(c=>c.name==='admin_complete_bus_refund_checked').at(-1)).toEqual({name:'admin_complete_bus_refund_checked',body:{p_ticket:'single-1',p_reference:'QA-ONE-REFUND',p_refund_token:token}})
  expect(calls.filter(c=>c.name==='admin_complete_bus_refund')).toHaveLength(0)
  mock.assertNoErrors()
})
