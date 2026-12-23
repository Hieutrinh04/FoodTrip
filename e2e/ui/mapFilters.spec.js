import { test, expect } from '@playwright/test'
import { mockBackend } from '../fixtures/backend.js'

test('place filters preserve city and search when reset', async ({ page }) => {
  await mockBackend(page, { role: 'customer', lang: 'vi' })
  await page.goto('/explore')
  const filters = page.locator('.explore-filters')
  const city = filters.getByLabel('Thành phố', { exact: true })
  await city.selectOption('hanoi')
  await expect(city).toHaveValue('hanoi')
  const search = filters.getByRole('textbox')
  await search.fill('phở')
  await filters.locator('[aria-expanded]').click()
  await filters.getByLabel('Điểm tối thiểu').selectOption('7')
  await filters.getByLabel('Mức giá').selectOption('2')
  await filters.locator('[aria-pressed]').click()
  await page.evaluate(() => document.fonts.ready)
  await page.screenshot({ path: `test-results/search-${page.viewportSize().width}.png`, animations: 'disabled' })
  expect(await filters.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1)
  expect(await filters.locator('button').evaluateAll(nodes => nodes.every(el => el.offsetHeight >= 44))).toBe(true)
  await filters.getByText('Xóa bộ lọc').click()
  await expect(city).toHaveValue('hanoi')
  await expect(search).toHaveValue('phở')
  await expect(filters.getByLabel('Điểm tối thiểu')).toHaveValue('0')
  await expect(filters.locator('[aria-pressed]')).toHaveAttribute('aria-pressed', 'false')
  await filters.getByText('Xem kết quả').click()
  await expect(filters.locator('[aria-expanded]')).toHaveAttribute('aria-expanded', 'false')
  await search.press('Escape')
  await expect(search).toHaveValue('')
  await page.context().grantPermissions(['geolocation'])
  await page.context().setGeolocation({ latitude: 21.027, longitude: 105.85 })
  await filters.getByRole('button', { name: 'Gần tôi', exact: true }).click()
  await filters.getByRole('button', { name: /Bỏ giới hạn khu vực/ }).click()
  await expect(filters.getByRole('button', { name: 'Gần tôi', exact: true })).toBeVisible()
  await expect(city).toHaveValue('hanoi')
})

test('results load in batches and map selections reach unmounted places', async ({ page }) => {
  const mock = await mockBackend(page)
  // Expose the real list-to-map props without requiring external tiles or WebGL.
  await page.route('**/components/map/ExploreMap.jsx*', route => route.fulfill({
    contentType: 'application/javascript',
    body: 'export default function Map(props) { window.mapFixture = props; return null }',
  }))
  await page.goto('/explore')
  const cards = page.locator('.explore-result')
  await expect(cards.first()).toBeVisible()
  const initial = await cards.count()
  expect(initial).toBe(8)
  await page.locator('.explore-result-list > button').scrollIntoViewIfNeeded()
  await expect.poll(() => cards.count()).toBeGreaterThan(initial)
  const mobile = page.viewportSize().width < 1024
  if (mobile) await page.getByRole('button', { name: 'Bản đồ', exact: true }).click()
  await page.waitForFunction(() => window.mapFixture?.places.length > 16)
  const id = await page.evaluate(() => {
    const { places, onSelect } = window.mapFixture
    const target = places[16].id
    onSelect(target)
    return target
  })
  if (mobile) await page.getByRole('button', { name: 'Danh sách', exact: true }).click()
  await expect(page.locator('.explore-result.is-selected')).toHaveAttribute('id', 'explore-place-' + id)
  if (!mobile) await expect(page.locator('.explore-result.is-selected')).toBeInViewport()
  mock.assertNoErrors()
})
