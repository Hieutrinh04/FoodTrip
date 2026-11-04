import { test, expect } from '@playwright/test'
import { mockBackend } from '../fixtures/backend.js'

// Fixture rows only: the real table starts empty and holds what partners post.
const offers = [
  { id: 'o1', city_id: 'hanoi', title: 'Giảm 15% cuối tuần (kiểm thử)', details: 'Ưu đãi dùng để kiểm thử giao diện', offer_type: 'discount', terms_note: 'Từ 2 đêm', valid_from: '2026-11-01', valid_until: '2026-12-31', kind: 'stay', partner_name: 'Khách sạn kiểm thử', hotel_place_id: 'hotel-test', tour_id: null, tour_title: null },
  { id: 'o2', city_id: 'hue', title: 'Miễn phí vé tham quan (kiểm thử)', details: 'Ưu đãi tour dùng để kiểm thử giao diện', offer_type: 'free', terms_note: null, valid_from: '2026-11-01', valid_until: '2026-11-30', kind: 'tour', partner_name: 'Đơn vị tour kiểm thử', hotel_place_id: null, tour_id: '00000000-0000-4000-8000-0000000000aa', tour_title: 'Tour kiểm thử' },
]

test('trang ưu đãi: lọc theo thành phố và loại, ghi rõ không đổi giá, dẫn tới trang đặt', async ({ page }) => {
  const mock = await mockBackend(page, { offers })
  await page.goto('/uu-dai', { waitUntil: 'domcontentloaded' })
  await expect(page.getByRole('heading', { level: 1, name: 'Ưu đãi từ khách sạn và đơn vị tour' })).toBeVisible()
  const cards = page.locator('main article')
  await expect(cards).toHaveCount(2)
  await expect(cards.first()).toContainText('Áp dụng theo xác nhận của cơ sở')
  await page.getByLabel('Mọi loại').selectOption('free')
  await expect(cards).toHaveCount(1)
  await expect(cards.first()).toContainText('Miễn phí vé tham quan (kiểm thử)')
  await expect(cards.first().getByRole('link', { name: 'Xem tour →' })).toHaveAttribute('href', '/tour/00000000-0000-4000-8000-0000000000aa')
  await page.getByLabel('Mọi loại').selectOption('')
  await page.getByLabel('Mọi thành phố').selectOption('hanoi')
  await expect(cards).toHaveCount(1)
  await expect(cards.first().getByRole('link', { name: 'Xem phòng →' })).toHaveAttribute('href', '/booking/hotel-test')
  await expect(page).toHaveURL(/city=hanoi/)
  expect(mock.writes).toEqual([])
  mock.assertNoErrors()
})

test('chưa có hàm trên server: báo chưa tải được, không giả là không có ưu đãi', async ({ page }) => {
  const mock = await mockBackend(page)
  await page.goto('/uu-dai', { waitUntil: 'domcontentloaded' })
  await expect(page.getByRole('alert')).toHaveText('Chưa tải được ưu đãi. Thử lại sau.')
  mock.assertNoErrors()
})
