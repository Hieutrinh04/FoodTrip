import { test, expect } from '@playwright/test'
import { mockBackend } from '../fixtures/backend.js'

for (const lang of ['vi', 'en']) test('saved views ' + lang, async ({ page }, info) => {
  const vi = lang === 'vi'
  if (!vi && page.viewportSize().width < 640) await page.setViewportSize({width:320,height:850})
  const mock = await mockBackend(page,{role:'customer',lang,theme:vi?'light':'dark'})
  const ids = ['pho-thin-bo-ho','banh-mi-phuong','chua-cau','ca-phe-giang','chua-tran-quoc','bun-cha-huong-lien']
  await page.route('**/rest/v1/saved_places*', r => r.fulfill({json:r.request().method()==='DELETE' ? [] : ids.map(place_id => ({place_id}))}))
  const stop = (i,time) => ({placeId:ids[i],time,note:{vi:'Gợi ý',en:'Suggestion'},distance:{vi:'1 km',en:'1 km'}})
  const trip = {id:'trip1',city_id:'hanoi',duration:2,days:[[stop(0,'07:30'),stop(3,'09:00')],[stop(4,'08:00'),stop(5,'12:00')]],people:2,budget:1800000,
    transport:'walk',prefs:[],start_date:'2030-01-02',is_public:false,created_at:'2029-10-03T18:00:00Z'}
  await page.route('**/rest/v1/itineraries*', r => r.fulfill({json:[trip]}))
  const main = page.getByRole('main')
  const capture = async name => {
    await page.evaluate(()=>document.fonts.ready)
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true)
    await page.screenshot({path:info.outputPath(name+'.png'),animations:'disabled'})
  }
  await page.goto('/saved')
  await expect(main.locator('article')).toHaveCount(6)
  await main.locator('article img').first().evaluate(img=>img.decode())
  await capture('places')
  await main.getByRole('searchbox').fill('pho thin')
  await expect(main.locator('article')).toHaveCount(1)
  await main.getByRole('combobox').first().selectOption('hoian')
  await expect(main.locator('article')).toHaveCount(0)
  await main.getByRole('button',{name:vi?'Xoá bộ lọc':'Clear filters'}).click()
  await main.getByRole('combobox').last().selectOption('food')
  await main.locator('article button').first().click()
  await expect(main.locator('a[href="/place/pho-thin-bo-ho"]')).toHaveCount(0)
  await page.goto('/trips?open=trip1')
  const ticket = main.locator('#itinerary-ticket-print')
  const first = ticket.getByRole('button',{name:/07:30/})
  await expect(first).toBeVisible()
  await expect(ticket).toContainText('02/01/2030')
  await capture('detail')
  await first.click()
  await expect(first).toHaveAttribute('aria-expanded','true')
  await ticket.getByRole('button',{name:/^(Ngày|Day) 2$/i}).click()
  await expect(first).toBeHidden()
  await expect(ticket.getByRole('button',{name:/08:00/})).toBeVisible()
  await page.emulateMedia({media:'print'})
  await expect(first).toBeVisible()
  await page.emulateMedia({media:'screen'})
  const id = '11111111-1234-4123-8123-123456789012'
  await page.route('**/rpc/shared_itinerary', r => r.fulfill({json:{...trip,id}}))
  await page.goto('/trip/' + id)
  await expect(first).toBeVisible()
  await ticket.getByRole('button',{name:/^(Ngày|Day) 2$/i}).click()
  await expect(first).toBeHidden()
  await expect(ticket.getByRole('button',{name:/08:00/})).toBeVisible()
  await capture('shared')
  mock.assertNoErrors()
})
