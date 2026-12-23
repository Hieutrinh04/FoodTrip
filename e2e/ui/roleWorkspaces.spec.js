import { test, expect } from '@playwright/test'
import { mockBackend } from '../fixtures/backend.js'
import { property, user } from '../fixtures/data.js'

const operator = { id: '30000000-0000-4000-8000-000000000001', name: 'Hành trình di sản Hội An', status: 'approved', cities: ['Hội An'] }

async function capture(page, info, name) {
  await page.evaluate(() => document.fonts.ready)
  await expect(page.locator('#portal-content')).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
  expect(await page.locator('#portal-content').evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1)
  await page.screenshot({path:info.outputPath(name + '.png'), animations:'disabled',fullPage:name.endsWith('-list')})
}

for (const [kind,role] of [['hotel','staff'],['hotel','owner'],['tour','manager'],['tour','owner'],['tour','guide']]) {
  test(kind + ' workspace ' + role, async ({page},info) => {
    const hotel = kind === 'hotel'
    const phone = page.viewportSize().width < 640
    if (phone && ['staff','manager'].includes(role)) await page.setViewportSize({width:320,height:850})
    const mock = await mockBackend(page,{role:'customer'})
    if (hotel) {
      await page.route('**/rest/v1/property_managers*', r => r.fulfill({json:[{role,property,user_id:user.id}]}))
    } else {
      await page.route('**/rest/v1/tour_operators*', r => r.fulfill({json:[operator]}))
      await page.route('**/rest/v1/tour_members*', r => r.fulfill({json:[{operator_id:operator.id,user_id:user.id,role}]}))
      await page.route('**/rpc/tour_guide_manifest', r => r.fulfill({json:[]}))
    }
    await page.goto((hotel ? '/partner' : '/partner/tours') + '?tab=' + (role === 'owner' ? 'overview' : 'team'))
    const nav = page.locator('nav:has([aria-controls="portal-content"])')
    await expect(nav).toBeVisible()
    const labels = await nav.locator('option').allTextContents()
    expect(labels.includes('Nhân sự')).toBe(role === 'owner')
    if (hotel) expect(labels.includes('Doanh thu & đối soát')).toBe(role === 'owner')
    if (role === 'guide') expect(labels).toEqual(['Đoàn của tôi'])
    await expect(page.locator('#portal-content')).toHaveAttribute('aria-label',role === 'guide' ? 'Đoàn của tôi' : 'Tổng quan')
    await capture(page, info, kind + '-' + role)
    if (role !== 'guide') {
      const label = hotel ? 'Đặt phòng' : 'Đơn giữ chỗ'
      if (phone) await nav.getByRole('combobox').selectOption(hotel ? 'bookings' : 'reservations')
      else await nav.getByRole('button',{name:label,exact:true}).click()
      await expect(page.locator('#portal-content')).toHaveAttribute('aria-label',label)
      await page.reload()
      await expect(page.locator('#portal-content')).toHaveAttribute('aria-label',label)
      await capture(page,info,kind + '-' + role + '-orders')
    }
    mock.assertNoErrors()
  })
}

test('admin navigation and long amounts',async ({page}, info) => {
  await mockBackend(page,{role:'customer'})
  await page.route('**/rest/v1/rpc/*', route => {
    const rpc = new URL(route.request().url()).pathname.split('/').at(-1)
    return route.fulfill({json:rpc === 'is_admin' ? true : rpc === 'admin_overview'
      ? {revenue_30d:1234567890,revenue_paid:1234567890,pending_amount:10500000,bookings:{paid:15,pending:4},payments_attention:2,messages_open:3}
      : rpc === 'admin_partner_overview'
        ? {properties_live:9,properties_setup:2,stays_to_confirm:4,payout_due:1234567890,commission_due:125000,settlements_pending:3,operators:8,operators_pending:2,tours_published:11,tour_requests:7}
        : []})
  })
  await page.goto('/admin?tab=overview')
  await expect(page.getByText('Toàn hệ thống',{exact:true})).toBeVisible()
  await expect(page.getByText('Cơ sở đang bán',{exact:true})).toBeVisible()
  await expect(page.locator('#portal-content')).not.toContainText('undefined')
  await capture(page,info,'admin')
  if (page.viewportSize().width >= 1024) {
    const search = page.getByRole('searchbox',{name:'Tìm mục quản trị'})
    await search.fill('doi tac')
    await expect(page.locator('nav [aria-controls="portal-content"]').first()).toBeVisible()
    await search.press('Escape')
    await expect(search).toHaveValue('')
  }
})

for (const hotel of [true, false]) {
  test((hotel ? 'Hotel' : 'Tour') + ' populated orders and filters', async ({ page }, info) => {
    if (page.viewportSize().width < 640) await page.setViewportSize({width:320,height:840})
    const mock = await mockBackend(page, {role:'customer'})
    const rows = (name, json) => page.route('**/rest/v1/' + name + '*', r => r.fulfill({json}))
    const customer = {id:'first', guest_name:'Nguyễn Thị Ánh Hồng Minh Châu', payment_code:'FT1234567890', total_price:12345678, payment_status:'pending'}
    if (hotel) {
      await rows('property_managers',[{role:'owner',property,user_id:user.id}])
      const room = {...customer, hotel_place_id:property.hotel_place_id,room_name:'Phòng gia đình hướng biển',guests:4,nights:2,
        guest_phone:'0900000000',guest_email:'long.booking.address.for.responsive.testing@example.com',payment_method:'at_property',
        fulfillment_status:'awaiting',check_in:'2030-01-03',check_out:'2030-01-05'}
      await rows('bookings',[room,{...room,id:'second',guest_name:'Trần An',fulfillment_status:'completed',payment_code:'FT999'}])
    } else {
      await rows('tour_operators',[operator])
      await rows('tour_members',[{operator_id:operator.id,user_id:user.id,role:'manager'}])
      await rows('tours',[{id:'tour1',operator_id:operator.id,title:'Khám phá Hội An và làng rau Trà Quế'}])
      await rows('tour_departures',[{id:'dep1',tour_id:'tour1',starts_at:'2030-01-03T08:00:00+07:00',ends_at:'2030-01-03T11:00:00+07:00'}])
      const booking = {...customer,departure_id:'dep1',status:'requested',seats:4,phone:'0900000000'}
      await rows('tour_reservations',[booking,{...booking,id:'second',guest_name:'Trần An',status:'completed',payment_code:'FT999'}])
      await page.route('**/rpc/tour_guide_manifest', r => r.fulfill({json:[]}))
    }
    await page.goto(hotel ? '/partner?tab=bookings' : '/partner/tours?tab=reservations')
    const panel = page.locator('#portal-content')
    const search = panel.getByRole('searchbox')
    await expect(panel.getByText(customer.guest_name)).toBeVisible()
    await expect(panel.getByText('Trần An')).toHaveCount(0)
    await capture(page,info,hotel ? 'hotel-list' : 'tour-list')
    const picker = panel.getByRole('combobox',{name:'Lọc đơn'})
    if (page.viewportSize().width < 640) await picker.selectOption('all')
    else {
      await expect(picker).toHaveCount(0)
      await panel.getByRole('button',{name:/Tất cả/}).click()
    }
    await expect(panel.getByText('Trần An')).toBeVisible()
    await search.fill('anh hong')
    await expect(panel.getByText(customer.guest_name)).toBeVisible()
    await expect(panel.getByText('Trần An')).toHaveCount(0)
    await search.fill('ft999')
    await expect(panel.getByText('Trần An')).toBeVisible()
    await expect(panel.getByText(customer.guest_name)).toHaveCount(0)
    mock.assertNoErrors()
  })
}

for (const hotel of [true,false]) {
  test((hotel ? 'Hotel' : 'Tour') + ' team and operating records', async ({page},info) => {
    if (page.viewportSize().width < 640) await page.setViewportSize({width:320,height:840})
    const mock = await mockBackend(page,{role:'customer'})
    const longName = 'partner.team.member.with.a.long.address@example.test'
    const rows = (name,json) => page.route('**/rest/v1/'+name+'*', r => r.fulfill({json}))
    if (hotel) {
      await rows('property_managers',[{role:'owner',property,user_id:user.id}])
      await rows('rpc/property_team',[{user_id:'other',role:'staff',email:longName}])
      await rows('room_inventory',[{id:'room1',name:'Phòng gia đình có ban công nhìn ra biển',capacity:4,quantity:10,nightly_price:1500000,active:true}])
      await rows('room_calendar',[{stay_date:'2030-05-10',quantity:8,nightly_price:1800000}])
      await rows('rpc/property_statement',{upcoming:{gross:0,count:0},commission_pct:10,unsettled:{net:900000,count:1,gross:1000000,commission:100000,paid_online:1000000},months:[{month:'2026-12',count:99,gross:1234567890,commission:120000000}],settlements:[]})
    } else {
      await rows('tour_operators',[operator])
      await rows('tour_members',[{user_id:user.id,role:'owner',operator_id:operator.id},{user_id:'other',role:'guide',display_name:longName,operator_id:operator.id}])
      await rows('tours',[{id:'tour-a',operator_id:operator.id,title:'Khám phá làng rau Trà Quế và các làng nghề truyền thống tại Hội An'}])
      await rows('tour_departures',[{id:'dep-a',tour_id:'tour-a',starts_at:'2030-01-01T08:00:00+07:00',ends_at:'2030-01-01T10:00:00+07:00',guide_id:'other',capacity:25,status:'open'}])
      await rows('rpc/tour_guide_manifest',[])
    }
    const base = hotel ? '/partner?tab=' : '/partner/tours?tab='
    await page.goto(base+'team')
    const panel = page.locator('#portal-content')
    const member = panel.getByText(longName,{exact:true})
    await expect(member).toBeVisible()
    expect(await member.evaluate(el=>el.scrollWidth <= el.clientWidth)).toBe(true)
    await capture(page,info,hotel?'hotel-team-list':'tour-team-list')
    if (hotel) {
      await page.goto(base+'rooms')
      await panel.locator('summary').filter({hasText:'Phòng gia đình'}).click()
      await expect(panel.getByText('2030-05-10')).toBeVisible()
      await capture(page,info,'room-list')
    }
    const missingStatement = route => route.fulfill({json:{}})
    if (hotel) await page.route('**/rpc/property_statement', missingStatement)
    await page.goto(base+(hotel?'money':'departures'))
    if (hotel) {
      const retry = panel.getByRole('button',{name:'Thử lại'})
      await expect(retry).toBeVisible()
      await page.unroute('**/rpc/property_statement', missingStatement)
      await retry.click()
    }
    const records = panel.locator('.admin-records')
    await expect(records).toBeVisible()
    await expect(records).toContainText(hotel?'1.234.567.890':'làng nghề truyền thống')
    expect(await records.evaluate(el=>el.scrollWidth <= el.clientWidth+1)).toBe(true)
    await capture(page,info,hotel?'money-list':'departure-list')
    mock.assertNoErrors()
  })
}
