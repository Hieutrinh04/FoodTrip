import { test, expect } from '@playwright/test'
import { mockBackend } from '../fixtures/backend.js'

for (const lang of ['vi', 'en']) test('account shortcuts and saved trip filters ' + lang, async ({page}, info) => {
  const vi = lang === 'vi'
  const mobile = page.viewportSize().width < 640
  if (mobile && !vi) await page.setViewportSize({width:320,height:800})
  const mock = await mockBackend(page,{role:'customer',lang,theme:vi?'light':'dark'})
  const trip = {id:'trip1',city_id:'hanoi',duration:2,days:[[],[]],people:2,budget:1800000,
    transport:'walk',prefs:[],start_date:'2030-01-02',is_public:false,created_at:'2029-10-03T18:00:00Z'}
  await page.route('**/rest/v1/itineraries*', r => r.fulfill({json:[
    trip,{...trip,id:'trip2',city_id:null,custom_city_name:'Đà Nẵng',duration:3,days:[[],[],[]],people:4,budget:3500000,is_public:true,start_date:'2030-02-14'},
    {...trip,id:'trip3',city_id:null,custom_city_name:'Thành phố Hồ Chí Minh',start_date:null},
  ]}))
  await page.goto('/account')
  const main = page.getByRole('main')
  const fits = async () => expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true)
  await expect(main.locator('#profile-title')).toBeVisible()
  await page.evaluate(()=>document.fonts.ready)
  await fits()
  await page.screenshot({path:info.outputPath('account.png'),animations:'disabled'})
  for (const id of ['security-title','support-title','workspaces-title','profile-title']) {
    await main.locator('a[href$="#'+id+'"]').click()
    await expect(main.locator('#'+id)).toBeInViewport()
  }
  await main.locator('a[href="/trips"]').click()
  await expect(main.locator('article')).toHaveCount(3)
  await fits()
  await page.screenshot({path:info.outputPath('trips.png'),animations:'disabled'})
  await main.getByRole('searchbox').fill('da nang')
  await expect(main.locator('article')).toHaveCount(1)
  await expect(main.locator('article')).toContainText('Đà Nẵng')
  await main.getByRole('button',{name:vi?'Chỉ mình tôi':'Only me',exact:true}).click()
  await main.getByRole('button',{name:vi?'Xoá bộ lọc':'Clear filters'}).click()
  await expect(main.locator('article')).toHaveCount(3)
  await main.getByRole('button',{name:vi?'Đã chia sẻ':'Shared',exact:true}).click()
  await expect(main.locator('article')).toHaveCount(1)
  await fits()
  const open = main.getByRole('button',{name:vi?'Xem':'View',exact:true})
  await open.click()
  const back = main.getByRole('button',{name:vi?'Quay lại danh sách':'Back to list'})
  await expect(back).toBeFocused()
  await back.click()
  await expect(open).toBeFocused()
  await expect(main.locator('article')).toHaveCount(1)
  mock.assertNoErrors()
})
