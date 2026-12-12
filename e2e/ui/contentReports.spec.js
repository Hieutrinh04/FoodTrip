import { test, expect } from '@playwright/test'
import { mockBackend } from '../fixtures/backend.js'
import { user } from '../fixtures/data.js'

const someoneElse = '10000000-0000-4000-8000-0000000000ff'
const post = (id, owner, place) => ({ id, user_id: owner, author_name: 'Người khác', body: `Bài viết ${place}`, place_name: place, address: 'Địa chỉ fixture', lat: 21, lng: 105, photo_paths: [], created_at: '2026-11-02T00:00:00Z', updated_at: '2026-11-02T00:00:00Z', community_comments: [] })

test('báo cáo bài của người khác: chọn lý do, gửi một lần, không có nút trên bài của mình', async ({ page }) => {
  const mock = await mockBackend(page, { role: 'customer', communityPosts: [post('30000000-0000-4000-8000-0000000000a1', someoneElse, 'Quán bị báo cáo'), post('30000000-0000-4000-8000-0000000000a2', user.id, 'Quán của tôi')] })
  await page.goto('/community', { waitUntil: 'domcontentloaded' })
  const other = page.locator('article').filter({ hasText: 'Quán bị báo cáo' })
  const mine = page.locator('article').filter({ hasText: 'Quán của tôi' })
  await expect(other).toBeVisible()
  await expect(mine.getByRole('button', { name: 'Báo cáo', exact: true })).toHaveCount(0)

  await other.getByRole('button', { name: 'Báo cáo', exact: true }).click()
  await other.getByRole('button', { name: 'Gửi báo cáo', exact: true }).click()
  await expect(other.getByRole('alert')).toHaveText('Hãy chọn một lý do.')
  expect(mock.writes).toEqual([])

  await other.getByRole('radio', { name: 'Lý do khác' }).check()
  await other.getByRole('button', { name: 'Gửi báo cáo', exact: true }).click()
  await expect(other.getByRole('alert')).toContainText('Hãy ghi rõ lý do')
  await other.getByRole('textbox').last().fill('Quảng cáo trá hình')
  await other.getByRole('button', { name: 'Gửi báo cáo', exact: true }).click()
  await expect(other.getByRole('status')).toContainText('Quản trị viên sẽ xem xét')
  await expect(other.getByRole('button', { name: 'Đã báo cáo', exact: true })).toBeVisible()
  expect(mock.writes).toHaveLength(1)
  expect(mock.writes[0].body).toEqual({ p_kind: 'community_post', p_id: '30000000-0000-4000-8000-0000000000a1', p_reason: 'other', p_note: 'Quảng cáo trá hình' })
  expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false)
  mock.assertNoErrors()
})

test('khách chưa đăng nhập bấm Báo cáo thì được mời đăng nhập, không gửi gì', async ({ page }) => {
  const mock = await mockBackend(page, { communityPosts: [post('30000000-0000-4000-8000-0000000000a3', someoneElse, 'Quán công khai')] })
  await page.goto('/community', { waitUntil: 'domcontentloaded' })
  await page.locator('article').filter({ hasText: 'Quán công khai' }).getByRole('button', { name: 'Báo cáo', exact: true }).click()
  await expect(page.locator('.ft-auth-dialog')).toBeVisible()
  expect(mock.writes).toEqual([])
  mock.assertNoErrors()
})
