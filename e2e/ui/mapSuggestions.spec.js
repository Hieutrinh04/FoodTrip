import { test, expect } from '@playwright/test'
import { mockBackend } from '../fixtures/backend.js'

test('map suggestions keep all ten thumbnails and titles inside their cards', async ({page}) => {
  test.setTimeout(90000)
  const place = { name:'Bún Chả Hương Liên', address:'24 Lê Văn Hưu, Hà Nội', location:{lat:21.018,lng:105.853}, placeId:'venue' }
  const videoReviews = Array.from({length:5}, (_,i) => ({
    id: 'ig-' + i, platform:'instagram', video_url:'https://www.instagram.com/reel/fixture' + i + '/',
    place_name:place.name, created_at:'2026-11-01T00:00:00Z',
  }))
  await mockBackend(page, {videoReviews})
  const respond = json => r => r.fulfill({json, headers:{'access-control-allow-origin':'*'}})
  await page.route('**/map-place-search?*',respond({status:'ok',places:[place]}))
  const photos = ['hero', 'dish', 'room'].map(id => 'https://i.ytimg.com/vi/' + id + '/default.jpg')
  await page.route('**/place-details?*',respond({status:'ok',place:{ ...place, thumbnailUrl:photos[0],
    phone:'0900 000 000', rating:4.4, ratingCount:215, category:'Quán ăn', mapsUrl:'https://www.google.com/maps?cid=123' }}))
  await page.route('**/place-reviews?*',respond({status:'ok',reviews:[{
    id:'r1', author:'Minh Anh', date:'2 ngày trước', text:'Bún chả thơm, nem giòn, nước chấm vừa miệng. '.repeat(6)+'Hẹn lần sau!',
    rating:5, photos:photos.slice(1), ownerReply:'Cảm ơn bạn đã ghé quán.',
  }]}))
  await page.route('**/youtube-shorts?*',respond({status:'ok',videos:Array.from({length:5},(_,i)=>({
    videoId:'dQw4w9WgXc'+i, thumbnailUrl:'https://i.ytimg.com/vi/fixture'+i+'/default.jpg',
    title: 'Review ' + (i+1) + ' · Bún chả Hương Liên ở Hà Nội, thử món bún chả và nem hải sản tại quán',
  }))}))
  await page.route('https://i.ytimg.com/**',r=>r.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="120" height="90"><rect width="120" height="90" fill="#41756a"/></svg>'}))
  await page.goto('/nearby')
  const input = page.getByPlaceholder(/địa điểm ăn sáng/)
  await input.fill(place.name)
  await input.press('Enter')
  await page.getByRole('button',{name:'Xem trên bản đồ',exact:true}).first().click()
  const panel = page.locator('aside').filter({hasText:place.name}).first()
  const group = panel.getByRole('group',{name:/review liên quan/i})
  const cards = group.locator(':scope > *')
  await expect(cards).toHaveCount(10)
  const go = name => panel.getByRole('button',{name,exact:true}).click()
  const capture = name => panel.screenshot({path:`test-results/map-${name}-${page.viewportSize().width}.png`, animations:'disabled'})
  await go('Thông tin')
  await expect(panel.getByRole('link',{name:'0900 000 000'})).toHaveAttribute('href','tel:0900000000')
  await panel.getByRole('button',{name:/Xem ảnh 1 · Bún/}).click()
  await expect(page.getByRole('dialog',{name:place.name})).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(panel.locator('dialog')).toHaveCount(0)
  await capture('info')
  await go('Đánh giá')
  await panel.getByRole('combobox').selectOption('newest')
  await expect(panel.getByText('Minh Anh')).toBeVisible()
  await go('Đánh giá')
  await expect(panel.getByRole('button',{name:'Đánh giá',exact:true})).toHaveAttribute('aria-current','location')
  await capture('reviews')
  await go('Xem thêm')
  await expect(panel.getByText(/Hẹn lần sau/)).toBeVisible()
  await go('Phản hồi của chủ quán')
  await expect(panel.getByText('Cảm ơn bạn đã ghé quán.')).toBeVisible()
  await go('Xem ảnh 1 · Minh Anh')
  await go('Ảnh tiếp theo')
  await expect(panel.getByText('2 / 2')).toBeVisible()
  await go('Đóng ảnh')
  const directions = panel.getByRole('region', { name: 'Đường đi' })
  const walking = directions.getByRole('button', { name: 'Đi bộ' })
  await walking.click()
  await expect(walking).toHaveAttribute('aria-pressed', 'true')
  await expect(directions.getByRole('button', { name: 'Xe máy' })).toHaveAttribute('aria-pressed', 'false')
  await capture('directions')
  await go('Video')
  expect(await panel.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1)
  expect(await cards.evaluateAll(nodes => nodes.every((node,i) => {
    const rect = node.getBoundingClientRect()
    return rect.height >= 75 && node.scrollHeight <= node.clientHeight + 1 &&
      node.scrollWidth <= node.clientWidth + 1 && (!i || nodes[i-1].getBoundingClientRect().bottom < rect.top)
  }))).toBe(true)
  await cards.last().scrollIntoViewIfNeeded()
  await panel.getByRole('button',{name:/^YouTube/i}).filter({hasNotText:'Review'}).first().click()
  await expect(cards).toHaveCount(5)
  await expect(group).toHaveJSProperty('scrollTop',0)
  await expect(group.locator('img').first()).toBeVisible()
  await go('Video')
  await expect(panel.getByRole('button',{name:'Video',exact:true})).toHaveAttribute('aria-current','location')
  await panel.screenshot({path:`test-results/map-videos-${page.viewportSize().width}.png`,animations:'disabled'})
  await panel.getByRole('button',{name:/^Facebook · IG/i}).click()
  await expect(cards).toHaveCount(5)
})
