import {test,expect} from '@playwright/test'
import {mockBackend} from '../fixtures/backend.js'
import {user} from '../fixtures/data.js'

const id='73000000-0000-4000-8000-000000000001',op='73000000-0000-4000-8000-000000000002',dep='73000000-0000-4000-8000-000000000003'
const starts=new Date(Date.now()+6*86400000).toISOString()
const booking={id,departure_id:dep,title:'Tour thông báo',operator_name:'Nhà tour thông báo',guest_name:'Demo khách tour',seats:2,total_price:400000,status:'cancelled',payment_status:'unpaid',refund_status:'pending',refund_amount:100000,starts_at:starts,ends_at:starts,tour_snapshot:{}}

test('tour notification refresh, read errors and exact customer booking link',async({page})=>{
  const mock=await mockBackend(page,{role:'customer'})
  let broken=false,writeFails=true
  let items=[{id:'notice-1',kind:'tour.refund_pending',title:'Khoản hoàn tour đang chờ xử lý',body:'Tour thông báo · 100.000đ. Mở đơn để nhập tài khoản.',link:`/bookings?tourReservation=${id}#tours`,read_at:null,created_at:new Date().toISOString()},
    {id:'notice-2',kind:'booking.paid',title:'Thông báo phòng',body:'Thông tin phòng',read_at:null,created_at:new Date().toISOString()}]
  await page.route('**/rest/v1/notifications?*',r=>{
    if(r.request().method()==='PATCH'){
      if(writeFails)return r.fulfill({status:503,json:{message:'write offline'}})
      items=items.map(n=>({...n,read_at:new Date().toISOString()}));return r.fulfill({json:null})
    }
    return broken?r.fulfill({status:503,json:{message:'read offline'}}):r.fulfill({json:items})
  })
  await page.route('**/rpc/tour_my_reservations',r=>r.fulfill({json:[booking]}))
  await page.goto('/bookings')
  await page.getByRole('button',{name:/^Thông báo/}).click()
  const menu=page.getByRole('menu',{name:'Danh sách thông báo'})
  await expect(menu.getByRole('menuitem')).toHaveCount(2)
  await menu.getByRole('button',{name:'Tour',exact:true}).click()
  await expect(menu.getByRole('menuitem')).toHaveCount(1)
  const bounds=await menu.boundingBox()
  expect(bounds.x).toBeGreaterThanOrEqual(0)
  expect(bounds.x+bounds.width).toBeLessThanOrEqual(page.viewportSize().width)
  broken=true;await page.evaluate(()=>window.dispatchEvent(new Event('focus')))
  await expect(menu.getByRole('alert')).toContainText('Chưa cập nhật được thông báo')
  await expect(menu.getByRole('menuitem')).toHaveCount(1)
  broken=false;await menu.getByRole('button',{name:'Thử lại'}).click()
  await expect(menu.getByRole('alert')).toHaveCount(0)
  await menu.getByRole('button',{name:'Đánh dấu đã đọc'}).click()
  await expect(menu.getByRole('alert')).toContainText('Chưa lưu được trạng thái đã đọc')
  await expect(page.getByRole('button',{name:'Thông báo (2 chưa đọc)',exact:true})).toBeVisible()
  writeFails=false;await menu.getByRole('button',{name:'Đánh dấu đã đọc'}).click()
  await expect(page.getByRole('button',{name:'Thông báo',exact:true})).toBeVisible()
  await menu.getByRole('menuitem').click()
  await expect(page).toHaveURL(new RegExp('tourReservation='+id+'#tours'))
  const card=page.locator('#customer-tour-'+id)
  await expect(card).toContainText('Đơn tour từ thông báo')
  await expect(card).toContainText('Tiền hoàn: 100.000đ')
  await expect(card).toBeInViewport()
  mock.assertNoErrors()
})

test('operator notification link reveals a cancelled reservation and follows refund completion',async({page})=>{
  const mock=await mockBackend(page,{role:'customer'})
  let row=booking
  await page.route(/\/rest\/v1\/(?:rpc\/)?(?:tour_|tours(?:\?|$))/,r=>{
    const name=new URL(r.request().url()).pathname.split('/').at(-1)
    let json=[]
    if(name==='tour_operators')json=[{id:op,name:'Nhà tour thông báo',status:'approved'}]
    if(name==='tour_members')json=[{operator_id:op,user_id:user.id,role:'owner'}]
    if(name==='tours')json=[{id,operator_id:op,title:'Tour thông báo',published:true}]
    if(name==='tour_departures')json=[{id:dep,tour_id:id,starts_at:starts,ends_at:starts,capacity:10,price:200000}]
    if(name==='tour_reservations')json=[row]
    return r.fulfill({json})
  })
  await page.goto(`/partner/tours?operator=${op}&tab=reservations&reservation=${id}`)
  const card=page.locator('#partner-tour-'+id)
  await expect(card).toContainText('Đơn tour từ thông báo')
  await expect(card).toContainText('Tiền hoàn: 100.000đ')
  await expect(card).toBeInViewport()
  row={...row,payment_status:'refunded',refund_status:'completed'}
  await page.evaluate(()=>window.dispatchEvent(new Event('focus')))
  await expect(card).toContainText('Đã hoàn tiền')
  expect(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth)).toBe(false)
  mock.assertNoErrors()
})
