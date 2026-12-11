import {test,expect} from '@playwright/test'
import {mockBackend} from '../fixtures/backend.js'
import {user} from '../fixtures/data.js'

test('tour operator reviews, pauses and saves the automatic schedule on mobile and desktop',async({page})=>{
  const mock=await mockBackend(page,{role:'customer'}),calls=[]
  const op='71000000-0000-4000-8000-000000000001',id='71000000-0000-4000-8000-000000000002'
  let rule={tour_id:id,enabled:true,departure_time:'08:30:00',weekdays:[1,2,3,4,5,6,7],duration_minutes:240,capacity:12,price:500000,window_days:60,notice_hours:24,generated_until:'2027-02-09'}
  await page.route(/\/rest\/v1\/(?:rpc\/)?(?:tour_|tours(?:\?|$))/,async route=>{
    const name=new URL(route.request().url()).pathname.split('/').at(-1),body=route.request().method()==='POST'?route.request().postDataJSON():null
    calls.push({name,body})
    let json=[]
    if(name==='tour_operators')json=[{id:op,name:'Đơn vị lịch tự động',status:'approved',description:'Mô tả đầy đủ cho đơn vị tổ chức tour.',terms_accepted_at:'2026-11-01'}]
    if(name==='tour_members')json=[{operator_id:op,user_id:user.id,role:'owner'}]
    if(name==='tours')json=[{id,operator_id:op,title:'Tour kiểm tra lịch tự động',destination:'Đà Nẵng',description:'Chương trình đầy đủ của tour kiểm tra.',meeting_point:'Trung tâm thành phố',published:true}]
    if(name==='tour_schedule_config')json={rule,template:null}
    if(name==='tour_save_schedule'){rule={...rule,enabled:body.p_enabled,departure_time:body.p_time,weekdays:body.p_weekdays};json={rule,created:0}}
    return route.fulfill({json})
  })
  await page.goto(`/partner/tours?operator=${op}&tab=tours`)
  await page.getByText('Tự động bổ sung lịch khởi hành',{exact:true}).click()
  await expect(page.getByLabel('Giờ khởi hành (giờ Việt Nam)',{exact:true}).first()).toHaveValue('08:30')
  await expect(page.getByLabel('Duy trì lịch trong (ngày)',{exact:true})).toHaveValue('60')
  await page.getByLabel('Bật tự động bổ sung lịch',{exact:true}).uncheck()
  await page.getByRole('button',{name:'Lưu quy tắc & bổ sung lịch',exact:true}).click()
  await expect.poll(()=>calls.filter(c=>c.name==='tour_save_schedule').length).toBe(1)
  expect(calls.find(c=>c.name==='tour_save_schedule').body).toMatchObject({p_tour:id,p_enabled:false,p_time:'08:30',p_price:500000,p_capacity:12,p_window:60,p_notice:24,p_minutes:240})
  await page.getByText('Tự động bổ sung lịch khởi hành',{exact:true}).click()
  await expect(page.getByLabel('Bật tự động bổ sung lịch',{exact:true})).not.toBeChecked()
  expect(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth)).toBe(false)
  mock.assertNoErrors()
})
