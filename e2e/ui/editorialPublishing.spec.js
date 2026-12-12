import { randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { expect, test } from '@playwright/test'
import { mockBackend } from '../fixtures/backend.js'
import { backend } from '../playwright.ui.config.js'

test('tài khoản thử đăng nhập và đăng bốn bài FoodTrip', async ({ page }) => {
  const mock = await mockBackend(page, { authScenario: { confirmed: true } })
  const published = []
  await page.context().route(`${backend}/rest/v1/community_posts?**`, async (route) => {
    const request = route.request()
    if (request.method() === 'POST') {
      const row = { ...request.postDataJSON(), created_at: new Date().toISOString(), community_comments: [] }
      published.unshift(row)
      return route.fulfill({ json: row })
    }
    const id = new URL(request.url()).searchParams.get('id')
    return route.fulfill({ json: id ? published.filter((row) => `eq.${row.id}` === id) : published })
  })

  await page.goto('/community')
  const start = page.getByRole('button', { name: /Bạn vừa khám phá nơi nào/ })
  await start.click()
  const dialog = page.locator('.ft-auth-dialog')
  const email = `foodtrip-${randomUUID()}@example.test`
  const password = randomUUID()
  await dialog.getByRole('tab', { name: 'Đăng ký' }).click()
  await dialog.locator('#auth-email').fill(email)
  await dialog.locator('#auth-name').fill('FoodTrip')
  await dialog.locator('#auth-password').fill(password)
  await dialog.locator('#auth-confirm').fill(password)
  await dialog.getByRole('button', { name: 'Tạo tài khoản', exact: true }).click()
  await expect(dialog.getByRole('status')).toContainText('Yêu cầu đăng ký')
  await dialog.getByRole('tab', { name: 'Đăng nhập' }).click()
  await dialog.locator('#auth-email').fill(email)
  await dialog.locator('#auth-password').fill(password)
  await dialog.getByRole('button', { name: 'Đăng nhập', exact: true }).click()
  await expect(dialog).toBeHidden()
  for (const action of ['signup', 'token']) {
    const request = mock.requests.find(({ path }) => path.endsWith(`/auth/v1/${action}`))
    expect(request?.body.email === email && request?.body.password === password).toBe(true)
  }

  const draft = await readFile(new URL('../../docs/community-posts-dalat-danang.md', import.meta.url), 'utf8')
  const locations = [['Đà Lạt', '11.94', '108.44'], ['Đà Lạt', '11.90', '108.44'], ['Đà Nẵng', '16.03', '108.25'], ['Đà Nẵng', '16.10', '108.27']]
  // Coordinates are fixture inputs for this local test only.
  const articles = [...draft.matchAll(/^## (.+)\r?\n([\s\S]*?)(?=^## |(?![\s\S]))/gm)]
  expect(articles).toHaveLength(4)
  for (const [index, [, title, body]] of articles.entries()) {
    const [city, lat, lng] = locations[index]
    await start.click()
    const composer = page.getByRole('region', { name: 'Soạn bài chia sẻ' })
    await composer.getByLabel('Tên hiển thị công khai').fill('FoodTrip')
    await composer.getByLabel('Câu chuyện của bạn').fill(body.trim())
    await composer.getByLabel('Tên địa điểm').fill(title)
    await composer.getByLabel('Địa chỉ / khu vực').fill(city)
    await composer.getByLabel('Vĩ độ').fill(lat)
    await composer.getByLabel('Kinh độ').fill(lng)
    await composer.getByRole('checkbox', { name: /Tôi đồng ý công khai/ }).check()
    await composer.getByRole('button', { name: 'Đăng chia sẻ' }).click()
    await expect(page.getByRole('heading', { name: title, exact: true })).toBeVisible()
    await page.goto('/community')
  }
  expect(published).toHaveLength(4)
  expect(published.every((post) => post.author_name === 'FoodTrip')).toBe(true)
  for (const [, title] of articles) {
    await expect(page.getByRole('link', { name: title, exact: true })).toBeVisible()
  }
  mock.assertNoErrors()
})
