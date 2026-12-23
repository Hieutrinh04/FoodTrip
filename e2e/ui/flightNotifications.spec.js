import {approveItinerary, withCompletedItinerary} from '../fixtures/itineraryReview.js'
import {test,expect} from '@playwright/test'
import {mockBackend} from '../fixtures/backend.js'

const id='75000000-0000-4000-8000-000000000001'
const leg={id:'flight-notice-leg',origin:'SGN',destination:'HPH',number:'FTD-0730',departs_at:new Date(Date.now()+3*86400000).toISOString(),arrives_at:new Date(Date.now()+3*86400000+7200000).toISOString(),seats:['1F','1A']}
const booking=()=>({id,status:'held',payment_status:'unpaid',state_token:'held-v1',server_now:new Date().toISOString(),hold_until:new Date(Date.now()+900000).toISOString(),passengers:['Demo notice An','Demo notice Binh'],phone:'0900000000',total_price:4000000,refund_amount:0,legs:[leg,{...leg,id:'return-leg',origin:'HPH',destination:'SGN',seats:['3A','3B']}]})
const notice=(kind,title,body,key)=>({id:key,kind,title,body,link:`/flights/ticket/${id}`,created_at:new Date().toISOString(),read_at:null})

test('flight notices refresh immediately, filter, open the exact ticket and keep its event history',async({page})=>{
  const mock=await mockBackend(page,{role:'customer'});let row=booking(),feedBroken=false
  const events=[notice('flight_demo.held','Đã giữ chỗ vé máy bay Demo','FTD-75000000 · SGN → HPH · Giữ chỗ 15 phút.','held-notice')]
  let all=[...events,{id:'tour-notice',kind:'tour.requested',title:'Thông báo tour khác',body:'Tour',created_at:new Date().toISOString(),read_at:null}]
  const add=n=>{events.push(n);all=[...all,n]}
  await page.route('**/rest/v1/notifications?*',r=>{
    if(r.request().method()==='PATCH'){
      const selected=new URL(r.request().url()).searchParams.get('id')??''
      all=all.map(n=>selected.includes(n.id)?{...n,read_at:new Date().toISOString()}:n)
      return r.fulfill({json:null})
    }
    return r.fulfill({json:all})
  })
  await page.route('**/rpc/flight_demo_ticket',r=>r.fulfill({json:row}))
  await page.route('**/rpc/flight_demo_notifications',r=>feedBroken?r.fulfill({status:503,json:{message:'offline'}}):r.fulfill({json:events}))
  await page.route('**/rpc/flight_demo_confirm',r=>{
    row={...row,status:'confirmed',payment_status:'paid',state_token:'paid-v1',hold_until:null}
    add(notice('flight_demo.paid','Đã xác nhận thanh toán vé máy bay Demo','Đã nhận 4.000.000đ Demo.','paid-notice'))
    return r.fulfill({json:row})
  })
  await page.route('**/rpc/flight_demo_cancel_checked',r=>{
    expect(r.request().postDataJSON().p_token).toBe('paid-v1')
    row={...row,status:'cancelled',payment_status:'refunded',refund_amount:4000000,state_token:'cancelled-v1'}
    add(notice('flight_demo.refunded','Đã huỷ vé và hoàn tiền máy bay Demo','Đã hoàn 4.000.000đ Demo. Ghế cả hai lượt đã được trả lại.','refund-notice'))
    return r.fulfill({json:row})
  })
  // An active ticket search keeps the itinerary available for payment review.
  await withCompletedItinerary(page)
  await page.goto('/tickets?type=flight')
  await page.getByRole('button',{name:/^Thông báo/}).click()
  const menu=page.getByRole('menu',{name:'Danh sách thông báo'})
  await menu.getByRole('button',{name:'Máy bay',exact:true}).click()
  await expect(menu.getByRole('menuitem')).toHaveCount(1)
  await menu.getByRole('menuitem').click()
  await expect(page).toHaveURL(new RegExp('/flights/ticket/'+id))
  const feed=page.getByRole('region',{name:'Thông báo của vé'})
  await expect(feed.getByRole('heading',{name:"Đã giữ chỗ vé máy bay mô phỏng",exact:true})).toBeVisible()
  await approveItinerary(page)
  await page.getByRole('button',{name:"Xác nhận thanh toán mô phỏng",exact:true}).click()
  await expect(feed.getByRole('heading',{name:"Đã xác nhận thanh toán vé máy bay mô phỏng",exact:true})).toBeVisible()
  await expect(page.getByRole('button',{name:'Thông báo (2 chưa đọc)',exact:true})).toBeVisible()
  await page.getByRole('button',{name:"Huỷ vé",exact:true}).click()
  await page.getByRole('button',{name:"Xác nhận huỷ mô phỏng",exact:true}).click()
  await expect(feed.getByRole('heading',{name:"Đã huỷ vé và hoàn tiền máy bay mô phỏng",exact:true})).toBeVisible()
  await expect(feed.locator('li')).toHaveCount(3)
  feedBroken=true;await page.evaluate(()=>window.dispatchEvent(new Event('focus')))
  await expect(feed.getByRole('alert')).toBeVisible();await expect(feed.locator('li')).toHaveCount(3)
  feedBroken=false;await feed.getByRole('button',{name:'Tải lại thông báo',exact:true}).click()
  await expect(feed.getByRole('alert')).toHaveCount(0)
  await page.getByRole('button',{name:/^Thông báo/}).click()
  await expect(menu.getByRole('menuitem')).toHaveCount(3)
  const box=await menu.boundingBox();expect(box.x).toBeGreaterThanOrEqual(0);expect(box.x+box.width).toBeLessThanOrEqual(page.viewportSize().width)
  await menu.getByRole('button',{name:'Đánh dấu đã đọc',exact:true}).click()
  await expect(page.getByRole('button',{name:'Thông báo',exact:true})).toBeVisible()
  expect(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth)).toBe(false)
  mock.assertNoErrors()
})

test('expired notification opens canonical expired ticket and menu fits a short phone viewport',async({page})=>{
  const mock=await mockBackend(page,{role:'customer'})
  const expired=notice('flight_demo.expired','Hết hạn giữ chỗ máy bay Demo','Ghế đã được trả lại. Tìm chuyến khác.','expired-notice')
  await page.route('**/rest/v1/notifications?*',r=>r.fulfill({json:r.request().method()==='PATCH'?null:[expired]}))
  await page.route('**/rpc/flight_demo_ticket',r=>r.fulfill({json:{...booking(),status:'expired',state_token:'expired-v1'}}))
  await page.route('**/rpc/flight_demo_notifications',r=>r.fulfill({json:[expired]}))
  await page.setViewportSize({width:page.viewportSize().width,height:400})
  await page.goto('/bookings')
  await page.getByRole('button',{name:/^Thông báo/}).click()
  const menu=page.getByRole('menu',{name:'Danh sách thông báo'})
  const box=await menu.boundingBox();expect(box.y+box.height).toBeLessThanOrEqual(400)
  await menu.getByRole('button',{name:'Máy bay',exact:true}).click()
  await menu.getByRole('menuitem').click()
  await expect(page.getByTestId('flight-ticket')).toContainText('Hết hạn giữ chỗ')
  await expect(page.getByRole('button',{name:"Xác nhận thanh toán mô phỏng",exact:true})).toHaveCount(0)
  await expect(page.getByRole('link',{name:"Tìm chuyến mô phỏng khác",exact:true})).toBeVisible()
  mock.assertNoErrors()
})
