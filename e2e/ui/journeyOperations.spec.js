import {test,expect} from '@playwright/test'
import {mockBackend} from '../fixtures/backend.js'

test('shared journey shows overlaps, separate return legs and keeps data on read failure',async({page})=>{
  await mockBackend(page,{role:'customer'})
  let failed=false
  const events=[
    {id:'h',kind:'hotel',title:'Khách sạn lịch chung',starts_at:'2027-01-01T00:00:00+07:00',ends_at:'2027-01-04T00:00:00+07:00',href:'/bookings#hotels',state:'confirmed'},
    {id:'t',kind:'tour',title:'Tour sáng Đà Nẵng',starts_at:'2027-01-01T09:00:00+07:00',ends_at:'2027-01-01T12:00:00+07:00',href:'/bookings?tourReservation=qa#tours',state:'tentative'},
    {id:'b1',kind:'bus',title:'Xe lượt đi',starts_at:'2027-01-01T10:00:00+07:00',ends_at:'2027-01-01T13:00:00+07:00',href:'/bus/roundtrip/ticket/qa',state:'confirmed'},
    {id:'b2',kind:'bus',title:'Xe lượt về',starts_at:'2027-01-03T10:00:00+07:00',ends_at:'2027-01-03T13:00:00+07:00',href:'/bus/roundtrip/ticket/qa',state:'confirmed'},
  ]
  await page.route('**/rpc/my_journey_timeline',r=>r.fulfill({status:failed?503:200,json:failed?{message:'offline'}:{events,truncated:false}}))
  await page.goto('/bookings#journey')
  const journey=page.locator('#journey')
  await expect(journey.getByRole('heading',{name:'Lịch chuyến đi chung'})).toBeVisible()
  await expect(journey.locator('article')).toHaveCount(4)
  await expect(journey.locator('article').filter({hasText:'Khách sạn lịch chung'}).getByRole('note')).toHaveCount(0)
  await expect(journey.getByRole('note')).toHaveCount(2)
  await expect(journey.getByRole('link',{name:'Xe lượt về'})).toHaveAttribute('href','/bus/roundtrip/ticket/qa')
  failed=true
  await page.evaluate(()=>window.dispatchEvent(new Event('focus')))
  await expect(journey.getByRole('alert')).toBeVisible()
  await expect(journey.locator('article')).toHaveCount(4)
  expect(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth)).toBe(false)
})

test('admin operations distinguish receipts, refund liabilities and partner commission on both layouts',async({page})=>{
  await mockBackend(page,{role:'customer'})
  await page.route('**/rpc/is_admin',r=>r.fulfill({json:true}))
  await page.route('**/rpc/admin_ecosystem_operations',r=>r.fulfill({json:{checked_at:new Date().toISOString(),totals:{total:1,confirmations:0,refunds:1,transfers:0,aged_refunds:1},finance:{received:1920,refunded:0,refund_pending:1920,payout_pending:900,receivable_pending:10,eligible_payable:100,eligible_receivable:20,payout_recorded:500,commission_recorded:90,eligible_commission:10,exception_receipts:0},tasks:[{id:'refund-flight:qa',kind:'refund',service:'flight',title:'Máy bay Demo',code:'FT123456789A',since:'2026-12-01T00:00:00Z',amount:1920,needs_account:true,href:'/admin?tab=settlements'}]}}))
  await page.goto('/admin?tab=operations')
  await expect(page.getByRole('heading',{name:'Vận hành & tài chính chung'})).toBeVisible()
  await expect(page.getByText('Tiền vào SePay đã ghi nhận',{exact:true}).locator('..')).toContainText('1.920đ')
  await expect(page.getByText('Phải thu đối tác · đã lập kỳ',{exact:true}).locator('..')).toContainText('10đ')
  await expect(page.getByText(/Thiếu tài khoản nhận hoàn/)).toBeVisible()
  await expect(page.getByRole('link',{name:'Mở xử lý'})).toHaveAttribute('href','/admin?tab=settlements')
  expect(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth)).toBe(false)
  const width = page.viewportSize().width
  await page.screenshot({ path: `test-results/admin-operations-${width}.png`, animations: 'disabled' })
  const menu = page.getByRole('combobox', { name: 'Chọn mục quản trị' })
  if (width < 1024) {
    await expect(menu.locator('option')).toHaveCount(21)
    await menu.selectOption('tour-partners')
  } else {
    const filter = page.getByRole('searchbox', { name: 'Tìm mục quản trị' })
    await filter.fill('doi tac tour')
    await expect(page.getByRole('navigation').getByRole('button')).toHaveCount(1)
    await page.getByRole('navigation').getByRole('button', { name: 'Tour & đối tác tour' }).click()
    await expect(filter).toHaveValue('')
  }
  await expect(page).toHaveURL(/tab=tour-partners/)
  await expect(page.getByRole('heading', { name: 'Đơn vị tour & nhân sự' })).toBeVisible()
  await page.goBack()
  await expect(page.getByRole('heading', { name: 'Vận hành & tài chính chung' })).toBeVisible()

})

test('daily agenda groups conflicts and reveals service links on demand', async ({page}) => {
  await mockBackend(page, {role:'customer'})
  const events = [
    ['bus','TP. Hồ Chí Minh → Hội An','14T06:00','14T22:00'],
    ['flight','SGN → DAD','14T07:30','14T09:10'],
    ['tour','Đạp xe làng rau Trà Quế và thúng chai Bảy Mẫu','14T08:00','14T13:00'],
    ['tour','Thuyền Tràng An và cố đô Hoa Lư','14T08:00','14T14:00'],
    ['bus','Hội An → TP. Hồ Chí Minh','14T23:00','15T11:00'],
  ].map(([kind,title,start,end],id) => ({
    kind,title,id,href:'/bookings?item='+id,demo:kind==='flight',state:id===4?'tentative':'confirmed',
    starts_at:'2026-12-'+start+':00+07:00',ends_at:'2026-12-'+end+':00+07:00',
  }))
  await page.route('**/rpc/my_journey_timeline', r=>r.fulfill({json:{events}}))
  await page.goto('/bookings#journey')
  const agenda = page.locator('#journey')
  await expect(agenda.locator('h3')).toHaveCount(1)
  const flight = agenda.locator('article').nth(1)
  await expect(flight.getByText('Mô phỏng')).toBeVisible()
  await expect(agenda.locator('article').last()).toContainText('15/12/2026')
  await expect(agenda.locator('article').first()).toContainText('Chuyển tiếp dưới 90 phút (1)')
  const toggle = flight.getByRole('button',{name:'Có thể trùng lịch (3)'})
  await expect(toggle).toHaveAttribute('aria-expanded','false')
  await agenda.screenshot({path:test.info().outputPath('agenda.png')})
  await toggle.click()
  await expect(flight.getByRole('note').getByRole('link')).toHaveCount(3)
  expect(await agenda.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true)
  await toggle.press('Enter')
  await expect(toggle).toHaveAttribute('aria-expanded','false')
})
