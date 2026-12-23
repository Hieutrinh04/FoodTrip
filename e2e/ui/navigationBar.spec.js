import { test, expect } from '@playwright/test'
import { mockBackend } from '../fixtures/backend.js'

for (const role of ['customer', 'guest']) test('header controls and menu fit for ' + role, async ({page}, info) => {
  const mock = await mockBackend(page, {role})
  const phone = page.viewportSize().width < 640
  await page.goto('/nearby')
  const header = page.getByRole('banner').first()
  await expect(header.getByRole('link', {name:'FoodTrip',exact:true})).toBeVisible()
  if (role === 'customer') await expect(header.getByRole('button',{name:/Thông báo/})).toBeVisible()
  await page.evaluate(() => document.fonts.ready)
  await expect(header).toHaveCSS('font-family', /Inter Variable/)
  expect(await page.evaluate(async () => {
    const faces = await document.fonts.load('600 16px "Inter Variable"', 'Lịch trình Đà Nẵng')
    return faces.length > 0 && faces.every(face => face.status === 'loaded')
  })).toBe(true)
  const check = async width => {
    await page.setViewportSize({width, height:900})
    const menu = header.getByRole('button',{name:'Mở menu'})
    await expect(menu).toBeVisible({visible:width<1280})
    await expect(header.locator('a[href="/plan"]').first()).toBeVisible({visible:width>=768 || (width>=368 && width<640)})
    expect.soft(await header.evaluate(el => el.scrollWidth - el.clientWidth), 'overflow at '+width).toBeLessThanOrEqual(0)
  }
  for (const width of phone ? [320,368,370,390,640,768,1024,375] : [1280,1366,1440,1456,1536,1600,1920,1280]) {
    await check(width)
    if (role==='customer' && [375,1280,1920].includes(width)) await header.screenshot({path:info.outputPath('nav-'+width+'.png')})
  }
  if (phone) {
    const menu = header.getByRole('button',{name:'Mở menu'})
    await menu.click()
    await expect(header.getByRole('navigation',{name:'Điều hướng di động'})).toBeVisible()
    await header.screenshot({path:info.outputPath('mobile.png'),animations:'disabled'})
    await page.keyboard.press('Escape')
    await expect(menu).toBeFocused()
    await menu.click()
  }
  await expect(header.locator('a[href="/nearby"]:visible')).toHaveAttribute('aria-current','page')
  await header.getByRole('button',{name:'Đổi giao diện sáng / tối'}).click()
  await header.getByRole('button',{name:'Đổi ngôn ngữ'}).click()
  await expect(header.getByRole('link',{name:'Eat nearby'})).toBeVisible()
  if (!phone) {
    await check(1280)
    await header.screenshot({path:info.outputPath('dark.png')})
  }
  await header.getByRole('link',{name:'Saved',exact:true}).click()
  await expect(page).toHaveURL(/\/saved/)
  if (phone) await expect(header.getByRole('button',{name:'Open menu'})).toBeVisible()
  mock.assertNoErrors()
})

test('account shortcuts and notification categories stay accessible', async ({page}, info) => {
  const mock = await mockBackend(page, {role:'customer'})
  const phone = page.viewportSize().width < 640
  const data = [
    ['booking.confirmed','Khách sạn đã xác nhận đặt phòng','Sơn Trà Sea View Hotel · 2 đêm'],
    ['tour.refund_pending','Đang xử lý khoản hoàn tour','Đạp xe làng rau Trà Quế · 780.000đ'],
    ['flight_demo.held','Đã giữ ghế chuyến bay','SGN → DAD · Ghế 1A, 1B'],
    ['bus.paid','Đã nhận thanh toán vé xe','Hội An → TP. Hồ Chí Minh'],
  ].map(([kind,title,body],i)=>({id:String(i),kind,title,body,read_at:i>1?new Date().toISOString():null,
    link:'/bookings',created_at:new Date(Date.now()-i*1200000).toISOString()}))
  await page.route('**/rest/v1/notifications?*',route=>route.fulfill({json:data}))
  await page.goto('/bookings')
  const header = page.getByRole('banner').first()
  const trigger = header.getByRole('button',{name:phone?'Mở menu':'Tài khoản',exact:true})
  await trigger.click()
  const account = header.getByRole(phone?'navigation':'menu',{name:phone?'Điều hướng di động':'Tài khoản'})
  await expect(account.locator('a[href="/trips"]')).toBeVisible()
  await expect(account.locator('a[href="/bookings"]')).toBeVisible()
  await account.screenshot({path:info.outputPath('account.png'),animations:'disabled'})
  await page.keyboard.press('Escape')
  await expect(trigger).toBeFocused()
  const bell = header.getByRole('button',{name:'Thông báo (2 chưa đọc)'})
  await bell.click()
  const panel = header.getByRole('menu',{name:'Danh sách thông báo'})
  await expect(panel.getByRole('menuitem')).toHaveCount(4)
  await panel.screenshot({path:info.outputPath('inbox.png')})
  for (const [name,count] of [['Khách sạn',1],['Chưa đọc',2],['Vé xe',1],['Máy bay',1],['Tour',1]]) {
    await panel.getByRole('button',{name,exact:true}).click()
    await expect(panel.getByRole('menuitem')).toHaveCount(count)
  }
  await page.keyboard.press('ArrowDown')
  await expect(panel.getByRole('menuitem')).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(bell).toBeFocused()
  await page.setViewportSize({width:phone?320:768,height:400})
  await bell.click()
  const bounds = await panel.boundingBox()
  expect(bounds.x).toBeGreaterThanOrEqual(0)
  expect(bounds.x+bounds.width).toBeLessThanOrEqual(page.viewportSize().width)
  expect(bounds.y+bounds.height).toBeLessThanOrEqual(400)
  expect(await panel.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true)
  await panel.getByRole('button',{name:'Đóng thông báo'}).click()
  await expect(panel).toBeHidden()
  mock.assertNoErrors()
})
