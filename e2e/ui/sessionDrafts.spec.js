import { test, expect } from '@playwright/test'
import { mockBackend } from '../fixtures/backend.js'

async function leaveAndResume(page) {
  await page.getByRole('link', { name: 'FoodTrip', exact: true }).click()
  const resume = page.getByRole('complementary', { name: 'Tiếp tục thao tác gần đây' })
  await expect(resume).toBeVisible()
  await resume.getByRole('link', { name: 'Tiếp tục', exact: true }).click()
}

test('planner resumes its current step and preferences after navigation and reload', async ({ page }) => {
  const mock = await mockBackend(page, { role: 'customer' })
  await page.goto('/plan')
  await page.getByRole('button', { name: 'Hà Nội Hà Nội', exact: true }).click()
  await page.getByRole('button', { name: 'Tiếp tục', exact: true }).click()
  await page.getByLabel('Ngày khởi hành', { exact: true }).fill('2027-02-09')
  await page.getByLabel('Bạn đi từ đâu?', { exact: true }).selectOption('hcmc')
  await page.getByRole('button', { name: 'Tăng số người', exact: true }).click()
  await page.getByRole('button', { name: 'Tiếp tục', exact: true }).click()
  await leaveAndResume(page)
  await expect(page.getByRole('heading', { name: 'Bạn muốn đi tự túc hay có tour dẫn đường?', exact: true })).toBeVisible()
  await page.reload()
  await expect(page.getByRole('button', { name: 'Quay lại', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Quay lại', exact: true }).click()
  await expect(page.getByLabel('Ngày khởi hành', { exact: true })).toHaveValue('2027-02-09')
  await expect(page.getByLabel('Bạn đi từ đâu?', { exact: true })).toHaveValue('hcmc')
  expect(await page.evaluate(() => JSON.parse(sessionStorage.getItem('foodtrip.drafts.v1')).entries.some(([key, entry]) => key.endsWith('planner:people') && entry.value === 3))).toBe(true)
  mock.assertNoErrors()
})

test('unsubmitted ticket search edits survive leaving, reload, and a normal search entry link', async ({ page }) => {
  const mock = await mockBackend(page, { role: 'customer' })
  await page.route('**/rpc/bus_*', route => route.fulfill({ json: [] }))
  await page.goto('/tickets?type=bus&from=hanoi&to=sapa&date=2027-02-09&people=2')
  await page.getByLabel('Ngày đi', { exact: true }).fill('2027-02-12')
  await page.getByLabel('Số khách', { exact: true }).fill('4')
  await leaveAndResume(page)
  await expect(page.getByLabel('Ngày đi', { exact: true })).toHaveValue('2027-02-12')
  await expect(page.getByLabel('Số khách', { exact: true })).toHaveValue('4')
  await page.reload()
  await expect(page.getByLabel('Ngày đi', { exact: true })).toHaveValue('2027-02-12')
  await page.goto('/tickets?type=bus')
  await expect(page.getByRole('combobox', { name: 'Điểm đi', exact: true })).toHaveValue('hanoi')
  await expect(page.getByLabel('Số khách', { exact: true })).toHaveValue('4')
  mock.assertNoErrors()
})

test('flight selections, seats and contacts survive navigation, but live occupancy still blocks booking', async ({ page }) => {
  const mock = await mockBackend(page, { role: 'customer' })
  const out = { id: '70000000-0000-4000-8000-000000000002', origin: 'SGN', destination: 'DAD', departs_at: '2027-02-09T07:30:00+07:00', arrives_at: '2027-02-09T09:10:00+07:00', price: 1000000, seats_left: 72, is_demo: true, airline: 'FoodTrip Air Demo', number: 'FTD-0730' }
  let taken = []
  await page.route('**/rpc/flight_demo_*', async route => {
    const name = new URL(route.request().url()).pathname.split('/').at(-1)
    return route.fulfill({ json: name === 'flight_demo_search' ? [out] : { ...out, taken } })
  })
  await page.goto('/tickets?type=flight&from=SGN&to=DAD&date=2027-02-09&people=1')
  await page.getByRole('button', { name: 'Chọn chuyến', exact: true }).click()
  await page.getByRole('button', { name: 'Ghế 1A', exact: true }).click()
  await page.getByLabel('Họ tên hành khách 1', { exact: true }).fill('Khách thử phiên')
  await page.getByLabel('Số điện thoại liên hệ', { exact: true }).fill('0912345678')
  await leaveAndResume(page)
  await expect(page.getByRole('button', { name: 'Ghế 1A', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByLabel('Họ tên hành khách 1', { exact: true })).toHaveValue('Khách thử phiên')
  await expect(page.getByLabel('Số điện thoại liên hệ', { exact: true })).toHaveValue('0912345678')
  taken = [1]
  await page.reload()
  await expect(page.getByRole('button', { name: 'Ghế 1A, đã có người, bỏ chọn', exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: "Giữ chỗ", exact: true })).toBeDisabled()
  await page.evaluate(async () => { const { supabase } = await import('/src/lib/supabaseClient.js'); await supabase.auth.signOut({ scope: 'local' }) })
  await expect(page.getByLabel('Họ tên hành khách 1', { exact: true })).toHaveValue('')
  expect(await page.evaluate(() => sessionStorage.getItem('foodtrip.drafts.v1') ?? '')).not.toMatch(/Khách thử phiên|0912345678/)
  expect(mock.writes).toHaveLength(0)
  mock.assertNoErrors()
})
