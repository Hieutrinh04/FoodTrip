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

test('discovery pages keep headings and actions in view', async ({ page }) => {
  test.setTimeout(90000)
  const mock = await mockBackend(page, { role: 'customer', videoReviews: [oldVideo] })
  const main = page.getByRole('main')
  for (const path of ['community', 'share', 'nearby', 'explore']) {
    await page.goto('/' + path)
    await expect(main.locator('h1').first()).toBeInViewport()
    if (path === 'community') await expect(main.getByRole('link', { name: oldVideo.place_name })).toBeVisible()
    await page.evaluate(() => document.fonts.ready)
    await page.screenshot({path: `test-results/social-${path}-${page.viewportSize().width}.png`, animations: 'disabled'})
    expect.soft(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), path).toBeLessThanOrEqual(0)
    if (path === 'community') {
      await main.locator('.community-start').click()
      await expect(main.locator('textarea').first()).toBeVisible()
      expect.soft(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 'composer').toBeLessThanOrEqual(0)
    }
  }
  mock.assertNoErrors()
})

test('community post and discussion preserve drafts when switching to edit', async ({page}) => {
  const mock = await mockBackend(page, {role: 'customer'})
  const post = {
    id: '30000000-0000-4000-8000-000000000002', user_id: user.id, author_name: 'An Nguyễn',
    body: 'Buổi sáng đi bộ quanh hồ, ghé ăn phở rồi uống cà phê. Mọi người thường ăn gì ở đây?',
    place_name: 'Phở Thìn Bờ Hồ', address: 'Hoàn Kiếm, Hà Nội', lat: 21, lng: 105,
    photo_paths: [], created_at: '2026-11-02T00:00:00Z', updated_at: '2026-11-02T00:00:00Z',
    community_comments: [{count: 1}],
  }
  const comment = {
    id: '30000000-0000-4000-8000-000000000003', post_id: post.id, user_id: user.id,
    body: 'Nên đến quán lúc mấy giờ?', author_name: post.author_name,
    created_at: post.created_at, updated_at: post.created_at,
  }
  await page.route('**/rest/v1/community_posts*', route => route.fulfill({json:[post]}))
  await page.route('**/rest/v1/community_comments*', route => {
    const req = route.request()
    if (req.method() === 'GET') return route.fulfill({json:[comment]})
    if (req.method() === 'DELETE') return route.fulfill({json:{id:comment.id}})
    return route.fulfill({json:{...comment,...req.postDataJSON()}})
  })
  await page.goto('/community/'+post.id)
  const thread = page.locator('#discussion')
  await expect(thread.getByText(comment.body)).toBeVisible()
  await page.evaluate(() => document.fonts.ready)
  const capture = async name => {
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    await page.screenshot({path: `test-results/detail-${name}-${page.viewportSize().width}.png`, animations:'disabled'})
  }
  await capture('post')
  await page.locator('.community-post-actions a').click()
  await expect(thread).toBeInViewport()
  const body = page.locator('#community-comment-body')
  await thread.getByLabel('Tên hiển thị công khai').fill('An Nguyễn')
  await body.fill('Mình thích ăn sáng ở đây.')
  await capture('comments')
  const edit = thread.getByRole('button',{name:'Sửa bình luận'})
  await edit.click()
  await expect(body).toHaveValue(comment.body)
  await thread.getByRole('button',{name:'Hủy sửa'}).click()
  await expect(body).toHaveValue('Mình thích ăn sáng ở đây.')
  await edit.click()
  await body.fill('Quán có đông lúc 7 giờ không?')
  await thread.getByRole('button',{name:'Lưu bình luận'}).click()
  await expect(thread.getByText('Quán có đông lúc 7 giờ không?')).toBeVisible()
  await expect(body).toHaveValue('Mình thích ăn sáng ở đây.')
  await thread.getByRole('button',{name:'Gửi bình luận'}).click()
  await expect(thread.locator('article')).toHaveCount(2)
  page.once('dialog', dialog => dialog.accept())
  await thread.getByRole('button',{name:'Xóa bình luận'}).first().click()
  await expect(thread.locator('article')).toHaveCount(1)
  mock.assertNoErrors()
})

test('composer previews new posts, edits and restaurant videos without overflow', async ({ page }) => {
  test.setTimeout(90000)
  await mockBackend(page, { role: 'customer', videoReviews: [oldVideo], communityPosts: [{ id: '30000000-0000-4000-8000-000000000002', user_id: user.id, author_name: 'Khách fixture', body: 'Một câu chuyện khác', place_name: 'Quán bài viết', address: 'Địa chỉ fixture', lat: 21, lng: 105, photo_paths: [], created_at: '2026-11-02T00:00:00Z', updated_at: '2026-11-02T00:00:00Z', community_comments: [] }] })
  const width = page.viewportSize().width
  async function capture(name, element) {
    await element.scrollIntoViewIfNeeded()
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
    const clip = await element.boundingBox()
    await page.screenshot({ fullPage: true, clip, path: `test-results/publish-${name}-${width}.png`, animations: 'disabled' })
  }
  await page.goto('/community')
  await page.locator('.community-start').click()
  const editor = page.locator('.community-composer')
  await editor.locator('textarea').fill('Bún cá nóng hổi, nên đến sớm trước 8 giờ.')
  await editor.getByLabel('Tên địa điểm', { exact: true }).fill('Bún cá phố cổ')
  await editor.locator('summary').click()
  await expect(editor.locator('details')).toContainText('Bún cá phố cổ')
  await capture('new', editor)
  page.once('dialog', dialog => dialog.accept())
  await editor.getByRole('button', { name: 'Hủy', exact: true }).click()
  await page.getByRole('button', { name: 'Sửa bài viết', exact: true }).click()
  await expect(editor.locator('textarea')).toHaveValue('Một câu chuyện khác')
  await capture('edit', editor)
  await page.goto('/share?mine=1')
  await page.getByRole('button', { name: 'Sửa', exact: true }).first().click()
  const video = page.locator('main form').filter({ has: page.locator('input[type=url]') })
  await video.locator('summary').click()
  await expect(video.locator('details')).toContainText(oldVideo.place_name)
  await capture('video', video)
})
