import { test,expect } from '@playwright/test'
import { mockBackend } from '../fixtures/backend.js'

test('admin completes one round-trip refund with one bank reference',async({page})=>{
  const mock=await mockBackend(page,{role:'customer'}), calls=[]
  let pending=true
  await page.route('**/rest/v1/rpc/is_admin',r=>r.fulfill({json:true}))
  await page.route('**/rest/v1/rpc/admin_*',async route=>{
    const name=new URL(route.request().url()).pathname.split('/').at(-1),body=route.request().postDataJSON()
    calls.push({name,body})
    let json=[]
    if(name==='admin_bus_roundtrip_refunds')json=pending?[{id:'group-1',payment_code:'FTGROUP00001',refund_amount:900000,passenger_name:'Demo combined refund',bank:'QA BANK',account:'0123456789',holder:'DEMO QA',account_ready:true}]:[]
    if(name==='admin_complete_bus_roundtrip_refund'){pending=false;json=null}
    return route.fulfill({json})
  })
  await page.goto('/admin?tab=bus')
  await expect(page.getByText(/Demo combined refund/)).toContainText('900.000')
  await page.getByRole('button',{name:'Đã hoàn cả đơn',exact:true}).click()
  const dialog=page.getByRole('dialog')
  await expect(dialog).toContainText('900.000')
  await dialog.getByRole('textbox').fill('QA-ONE-REFUND')
  await dialog.locator('button[type="submit"]').click()
  await expect(page.getByRole('button',{name:'Đã hoàn cả đơn',exact:true})).toHaveCount(0)
  expect(calls.filter(c=>c.name==='admin_complete_bus_roundtrip_refund')).toEqual([{name:'admin_complete_bus_roundtrip_refund',body:{p_order:'group-1',p_reference:'QA-ONE-REFUND'}}])
  expect(calls.filter(c=>c.name==='admin_complete_bus_refund')).toHaveLength(0)
  mock.assertNoErrors()
})
