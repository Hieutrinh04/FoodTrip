import {test,expect} from '@playwright/test'
import {mockBackend} from '../fixtures/backend.js'

for (const lang of ['vi','en']) test('trip forecast ' + lang, async ({page},info) => {
  const vi = lang === 'vi'
  if (!vi && page.viewportSize().width < 640) await page.setViewportSize({width:320,height:960})
  const mock = await mockBackend(page,{role:'customer',lang,theme:vi?'light':'dark'})
  const id = crypto.randomUUID()
  const dates = Array.from({length:7}, (_, i) => new Date(Date.UTC(2026,11,14+i)).toISOString().slice(0,10))
  await page.clock.setFixedTime(new Date('2026-12-13T06:00:00Z'))
  const duration = vi ? 2 : 9
  await page.route('**/rest/v1/itineraries*', r => r.fulfill({json:[{
    id,city_id:'hoian',duration,days:Array.from({length:duration},()=>[]),people:2,budget:3000000,transport:'walk',prefs:[],start_date:dates[0],
  }]}))
  await page.route('**/rpc/my_trip_links', r => r.fulfill({json:[]}))
  await page.route('**/api.open-meteo.com/v1/forecast*',r=>r.fulfill({json:{daily:{
    time:dates,weather_code:[61,63,0,2,3,95,null],temperature_2m_max:[29,28,30,29,28,27,null],
    temperature_2m_min:[24,24,23,25,24,22,null],precipitation_probability_max:[73,76,0,20,30,95,null],
    wind_gusts_10m_max:[20,40,10,25,28,57,null],
  }}}))
  await page.goto('/trips?open='+id)
  const card = page.getByRole('region',{name:vi?'Thời tiết trong chuyến đi':'Weather during your trip'})
  const days = card.getByRole('article')
  await expect(days).toHaveCount(vi ? 2 : 4)
  await expect(card).toContainText('24–29°C')
  await expect(card).toContainText('40 km/h')
  if (!vi) {
    await expect(card).toContainText('7/9')
    await card.getByRole('button',{name:'Show 3 more days'}).click()
    await expect(days).toHaveCount(7)
    await expect(days.last()).not.toContainText('0°C')
    await card.getByRole('button',{name:'Show less'}).click()
    await expect(days).toHaveCount(4)
  }
  await page.evaluate(()=>document.fonts.ready)
  expect(await card.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true)
  expect((await card.boundingBox()).width).toEqual((await page.locator('#itinerary-ticket-print').boundingBox()).width)
  await card.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}))
  await card.screenshot({path:info.outputPath('weather.png'),animations:'disabled'})
  mock.assertNoErrors()
})
