import { test, expect } from '@playwright/test'
import { mockBackend } from '../fixtures/backend.js'
import { user } from '../fixtures/data.js'

for (const role of ['guest', 'customer']) test(`member posts precede partner tours and the photo filter excludes tours (${role})`, async ({page}, info) => {
  await mockBackend(page, {role})
  const post = {
    id: '30000000-0000-4000-8000-000000000001', user_id: user.id, author_name: 'Ngọc Anh',
    place_name: 'Hội An', address: 'Quảng Nam', lat: 15.88, lng: 108.33,
    created_at: '2026-11-02T00:00:00Z', updated_at: '2026-11-02T00:00:00Z',
    body: 'Một chiều đạp xe ở Hội An', photo_paths: ['photo.jpg'], community_comments: [],
  }
  await page.route('**/rest/v1/rpc/community_tour_feed*', route => route.fulfill({json: [
    {id: 'tour1', title: 'Tour đối tác mới hơn', created_at: '2027-01-01T00:00:00Z'},
  ]}))
  await page.route('**/rest/v1/community_posts*', route => {
    const photos = new URL(route.request().url()).searchParams.get('photo_paths')
    return route.fulfill({json: photos === 'neq.{}' ? [post] : [post, {...post, id: user.id, body: 'Đi bộ', photo_paths: []}]})
  })
  await page.route('**/storage/v1/object/public/community-photos/photo.jpg', route => route.fulfill({path: 'public/media/cities/hoian.jpg', contentType: 'image/jpeg'}))
  await page.goto('/community')
  const cards = page.locator('article.community-post')
  await expect(cards).toHaveCount(2)
  const tours = page.getByRole('region', {name: 'Tour từ đối tác'})
  await expect(tours).toBeVisible()
  await expect(page.locator('article.community-post ~ .community-partner-tours')).toHaveCount(1)
  await page.locator('.community-tabs').getByRole('button', {name: 'Ảnh', exact: true}).click()
  await expect(cards).toHaveCount(1)
  await expect(tours).toHaveCount(0)
  await expect.poll(() => cards.locator('.community-gallery img').evaluate(image => image.naturalWidth)).toBeGreaterThan(0)
  await expect(cards).toContainText(post.body)
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
  await page.screenshot({path: info.outputPath('photos.png')})
  await page.getByRole('button', {name: 'Mới nhất', exact: true}).click()
  await expect(cards).toHaveCount(2)
  await expect(tours).toBeVisible()
})

test('load all member pages before paginating partner tours', async ({page}) => {
  await mockBackend(page, {role: 'customer'})
  const stories = Array.from({length:11}, (_, i) => ({
    id: '30000000-0000-4000-8000-' + String(i+1).padStart(12,'0'),
    created_at: new Date(Date.UTC(2026, 0, 20-i)).toISOString(),
    user_id: user.id, author_name: 'An', place_name: 'Hội An', body: 'Chuyến đi ' + i,
    address: 'Phố cổ', photo_paths: [], lat: 15.88, lng: 108.33, community_comments: [],
  }))
  const requests = []
  await page.route('**/rest/v1/community_posts*', route => route.fulfill({
    json: new URL(route.request().url()).searchParams.has('or') ? stories.slice(10) : stories.slice(0,10),
  }))
  await page.route('**/rest/v1/rpc/community_tour_feed*', route => {
    const params = route.request().postDataJSON()
    requests.push(params.p_before_id)
    const tours = [1,2,3].map(i => ({id: 'tour'+i, title:'Tour '+i, created_at: stories[i].created_at}))
    return route.fulfill({json: params.p_before_id ? tours.slice(2) : tours})
  })
  await page.goto('/community')
  const cards = page.locator('article.community-post')
  await expect(cards).toHaveCount(10)
  expect(requests).toEqual([])
  await page.getByRole('button', {name:'Xem thêm câu chuyện'}).click()
  await expect(cards).toHaveCount(11)
  const tours = page.locator('.community-partner-tours a')
  await expect(tours).toHaveCount(2)
  await page.getByRole('button', {name:'Xem thêm tour'}).click()
  await expect(tours).toHaveCount(3)
  expect(requests).toEqual([null, 'tour2'])
  await page.getByRole('button', {name:'Bài của tôi'}).click()
  await expect(tours).toHaveCount(0)
})
