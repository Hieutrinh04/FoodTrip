import { test, expect } from '@playwright/test'
import { mockBackend } from '../fixtures/backend.js'

async function preferences(page, origin = '') {
  const mock = await mockBackend(page, { role: 'customer' })
  await page.route('**/rest/v1/rpc/bus_search', route => route.fulfill({ json: [] }))
  await page.goto('/plan')
  await page.getByRole('button', { name: 'Hà Nội Hà Nội', exact: true }).click()
  await page.getByRole('button', { name: 'Tiếp tục', exact: true }).click()
  await page.getByLabel('Ngày khởi hành', { exact: true }).fill('2027-02-09')
  await page.getByLabel('Bạn đi từ đâu?', { exact: true }).selectOption(origin)
  await page.getByRole('button', { name: 'Tăng số ngày', exact: true }).click()
  await page.getByRole('button', { name: 'Tăng số người', exact: true }).click()
  await page.getByRole('button', { name: 'Tiếp tục', exact: true }).click()
  await page.getByRole('button', { name: 'Tiếp tục', exact: true }).click()
  await page.getByRole('button', { name: 'Bỏ qua, chọn sau', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Bạn thích điều gì?', exact: true })).toBeVisible()
  return mock
}

test('tickets are visible before generation and selecting an origin reveals both booking paths', async ({ page }) => {
  const mock = await preferences(page)
  const card = page.getByTestId('getting-there')
  await expect(page.getByRole('heading', { name: 'Vé xe & vé máy bay đến điểm du lịch', exact: true })).toBeVisible()
  await expect(card.getByRole('link', { name: 'Tìm vé xe trên FoodTrip', exact: true })).toHaveAttribute('href', '/tickets?type=bus')
  await card.getByRole('combobox', { name: 'Đi từ', exact: true }).selectOption('hcmc')
  const bus = card.getByRole('link', { name: 'Tìm vé xe trên FoodTrip', exact: true })
  await expect(bus).toHaveAttribute('href', '/tickets?type=bus&from=ho-chi-minh-city&to=hanoi&date=2027-02-09&back=2027-02-11&people=3')
  await expect(bus).not.toHaveAttribute('target', '_blank')
  const flight = card.getByRole('link', { name: 'Tìm chuyến bay Demo', exact: true })
  await expect(flight).toHaveAttribute('href', '/tickets?type=flight&from=SGN&to=HAN&date=2027-02-09&back=2027-02-11&people=3')
  await expect(flight).not.toHaveAttribute('target', '_blank')
  await expect(card.locator('a[href*="12go"],a[href*="aviasales"]')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Tạo lịch trình', exact: true })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false)
  await page.screenshot({ path: `test-results/planner-tickets-${page.viewportSize().width}.png`, fullPage: true })
  // Travelling tickets must not change the local transport selection.
  await page.getByRole('button', { name: 'Đi bộ', exact: true }).click()
  await expect(bus).toHaveAttribute('href', /people=3$/)
  await page.getByRole('button', { name: 'Quay lại', exact: true }).click()
  await page.getByRole('button', { name: 'Bỏ qua, chọn sau', exact: true }).click()
  await expect(page.getByTestId('getting-there').getByRole('combobox', { name: 'Đi từ', exact: true })).toHaveValue('hcmc')
  mock.assertNoErrors()
})

test('same-city travel explains why no flight is offered and still exposes bus search', async ({ page }) => {
  const mock = await preferences(page, 'hanoi')
  const card = page.getByTestId('getting-there')
  await expect(card).toContainText('Nơi xuất phát ở gần điểm đến hoặc chưa có tuyến phù hợp.')
  await expect(card.getByRole('link', { name: 'Tìm chuyến bay Demo', exact: true })).toHaveAttribute('href', '/tickets?type=flight')
  await expect(card.getByRole('link', { name: 'Tìm vé xe trên FoodTrip', exact: true })).toBeVisible()
  mock.assertNoErrors()
})
