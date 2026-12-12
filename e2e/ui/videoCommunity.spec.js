import { test, expect } from '@playwright/test'
import { mockBackend } from '../fixtures/backend.js'
import { user } from '../fixtures/data.js'

const oldVideo = { id: '30000000-0000-4000-8000-000000000001', user_id: user.id, video_url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ', platform: 'youtube', place_name: 'Quán video cũ', address: 'Địa chỉ fixture', note: 'Bài đã đăng từ trước', created_at: '2026-11-01T00:00:00Z' }

for (const lang of ['vi', 'en']) for (const theme of ['light', 'dark']) test(`đăng video chuyển sang Cộng đồng, mở lại bài qua link (${lang}/${theme})`, async ({ page }) => {
  const mock = await mockBackend(page, { role: 'customer', lang, theme })
  await page.goto('/share', { waitUntil: 'domcontentloaded' })
  await page.locator('main input[type=url]').fill(oldVideo.video_url)
  await page.getByLabel(lang === 'vi' ? 'Tên quán' : 'Place name', { exact: true }).fill('Quán video mới')
  await page.locator('main textarea').fill('Chia sẻ fixture, không ghi backend thật')
  await page.getByRole('button', { name: lang === 'vi' ? 'Đăng bài chia sẻ' : 'Publish post', exact: true }).click()
  await expect(page).toHaveURL(/\/community$/)
  await expect(page.locator('.community-notice[role=status]')).toContainText(lang === 'vi' ? 'Đã đăng bài video' : 'Your video post is published')
  const title = page.getByRole('link', { name: 'Quán video mới', exact: true })
  await expect(title).toBeVisible()
  await expect(page.getByText('Chia sẻ fixture, không ghi backend thật')).toBeVisible()
  expect(mock.writes).toHaveLength(1)
  expect(mock.writes[0].path).toMatch(/video_reviews$/)
  await title.click()
  await expect(page).toHaveURL(/\/community\/video\//)
  await page.reload({ waitUntil: 'domcontentloaded' })
  await expect(page.getByRole('heading', { name: 'Quán video mới', exact: true })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false)
  mock.assertNoErrors()
})

test('Cộng đồng hiển thị cả video đã đăng cũ và bài ảnh/văn bản', async ({ page }) => {
  const mock = await mockBackend(page, { videoReviews: [oldVideo], communityPosts: [{ id: '30000000-0000-4000-8000-000000000002', user_id: user.id, author_name: 'Khách fixture', body: 'Một câu chuyện khác', place_name: 'Quán bài viết', address: 'Địa chỉ fixture', lat: 21, lng: 105, photo_paths: [], created_at: '2026-11-02T00:00:00Z', updated_at: '2026-11-02T00:00:00Z', community_comments: [] }] })
  await page.goto('/community', { waitUntil: 'domcontentloaded' })
  await expect(page.getByRole('link', { name: 'Quán video cũ', exact: true })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Quán bài viết', exact: true })).toBeVisible()
  await expect(page.getByText('Bài đã đăng từ trước')).toBeVisible()
  expect(mock.writes).toEqual([])
  mock.assertNoErrors()
})

test('đăng lỗi giữ nguyên trang và bản nháp, không báo đã đăng', async ({ page }) => {
  const mock = await mockBackend(page, { role: 'customer', videoSaveError: true })
  await page.goto('/share', { waitUntil: 'domcontentloaded' })
  await page.locator('main input[type=url]').fill(oldVideo.video_url)
  await page.getByLabel('Tên quán', { exact: true }).fill('Bản nháp cần giữ')
  await page.getByRole('button', { name: 'Đăng bài chia sẻ', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('Không thể hoàn tất')
  await expect(page).toHaveURL(/\/share$/)
  await expect(page.getByLabel('Tên quán', { exact: true })).toHaveValue('Bản nháp cần giữ')
  expect(mock.writes).toEqual([])
  mock.assertNoErrors()
})
