import { test, expect } from '@playwright/test'
import { mockBackend } from '../fixtures/backend.js'

// The assistant keeps a signed-in person's conversations in their account:
// saved after each turn, listed under "Lịch sử trò chuyện", reopened, deleted.
const json = (route, data, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(data), headers: { 'access-control-allow-origin': '*' } })
const OLD = '60000000-0000-4000-8000-000000000001'

async function historyBackend(page) {
  const mock = await mockBackend(page, { role: 'customer' })
  const store = new Map([[OLD, { id: OLD, title: 'Đà Lạt 3 ngày cho 2 người', updated_at: '2026-11-27T08:00:00Z', state: { messages: [{ from: 'user', text: 'Đà Lạt 3 ngày cho 2 người' }, { from: 'bot', reply: { text: 'Câu trả lời đã lưu từ hôm qua', links: [] } }], trip: null, pending: null } }]])
  const saves = []
  await page.route('**/rest/v1/assistant_conversations*', (route) => {
    const req = route.request(), url = new URL(req.url())
    const id = url.searchParams.get('id')?.replace(/^eq\./, '')
    if (req.method() === 'POST') {
      for (const row of [].concat(req.postDataJSON())) {
        saves.push(row)
        store.set(row.id, { ...row, updated_at: new Date().toISOString() })
      }
      return json(route, null, 201)
    }
    if (req.method() === 'DELETE') { store.delete(id); return json(route, null, 204) }
    if (id) return json(route, store.get(id) ?? null)
    return json(route, [...store.values()].sort((a, b) => b.updated_at.localeCompare(a.updated_at)).map(({ id, title, updated_at }) => ({ id, title, updated_at })))
  })
  return { mock, store, saves }
}

test('trợ lý nhớ lịch sử: lưu sau mỗi lượt, mở lại cuộc cũ, xoá', async ({ page }) => {
  const { mock, store, saves } = await historyBackend(page)
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await page.getByRole('button', { name: 'Trợ lý FoodTrip', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Trợ lý FoodTrip' })
  await dialog.getByRole('textbox', { name: 'Nhập câu hỏi hoặc yêu cầu lên lịch…' }).fill('giữ phòng bao lâu')
  await dialog.getByRole('button', { name: 'Gửi', exact: true }).click()
  await expect.poll(() => saves.length).toBeGreaterThan(0)
  const saved = saves.at(-1)
  expect(saved.title).toBe('giữ phòng bao lâu')
  expect(saved.state.messages.map((m) => m.from)).toEqual(['user', 'bot'])
  expect(saved.state.messages[1].reply.text).toMatch(/30 phút/)
  expect(saved.state.messages[1].account).toBeUndefined()
  expect(saved.user_id).toBeUndefined()

  await dialog.getByRole('button', { name: 'Lịch sử trò chuyện', exact: true }).click()
  await expect(dialog.getByRole('button', { name: /^giữ phòng bao lâu/ })).toBeVisible()
  await dialog.getByRole('button', { name: /^Đà Lạt 3 ngày cho 2 người/ }).click()
  await expect(dialog.getByText('Câu trả lời đã lưu từ hôm qua')).toBeVisible()

  // Reloading keeps the reopened conversation (this tab), and it stays in the account.
  await page.reload({ waitUntil: 'domcontentloaded' })
  await page.getByRole('button', { name: 'Trợ lý FoodTrip', exact: true }).click()
  await expect(dialog.getByText('Câu trả lời đã lưu từ hôm qua')).toBeVisible()

  await dialog.getByRole('button', { name: 'Lịch sử trò chuyện', exact: true }).click()
  page.once('dialog', (d) => d.accept())
  await dialog.getByRole('button', { name: 'Xoá cuộc trò chuyện: Đà Lạt 3 ngày cho 2 người' }).click()
  await expect(dialog.getByRole('button', { name: /^Đà Lạt 3 ngày cho 2 người/ })).toHaveCount(0)
  expect(store.has(OLD)).toBe(false)
  mock.assertNoErrors()
})

test('khách chưa đăng nhập: lịch sử chỉ trong tab, có lời mời đăng nhập', async ({ page }) => {
  const mock = await mockBackend(page)
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await page.getByRole('button', { name: 'Trợ lý FoodTrip', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Trợ lý FoodTrip' })
  await dialog.getByRole('button', { name: 'Lịch sử trò chuyện', exact: true }).click()
  await expect(dialog.getByText(/Đăng nhập để lưu lịch sử trò chuyện/)).toBeVisible()
  expect(mock.requests.some((r) => r.path.includes('assistant_conversations'))).toBe(false)
  mock.assertNoErrors()
})

test('chat keeps the draft across support and history and fits a short viewport', async ({ page }) => {
  const { mock } = await historyBackend(page)
  await page.goto('/')
  await page.getByRole('button', { name: 'Trợ lý FoodTrip', exact: true }).click()
  const panel = page.getByRole('dialog', { name: 'Trợ lý FoodTrip' })
  const input = panel.getByRole('textbox')
  await expect(input).toBeVisible()
  await page.evaluate(() => document.fonts.ready)
  await panel.screenshot({ path: `test-results/assistant-${page.viewportSize().width}.png` })
  await input.fill('Giữ phòng')
  await input.press('Shift+Enter')
  await input.pressSequentially('bao lau')
  await panel.getByRole('button', { name: 'Gặp nhân viên hỗ trợ' }).click()
  await panel.getByRole('button', { name: 'Thôi' }).click()
  await panel.getByRole('button', { name: 'Lịch sử trò chuyện' }).click()
  await panel.getByRole('button', { name: 'Quay lại cuộc trò chuyện' }).click()
  await expect(input).toHaveValue('Giữ phòng\nbao lau')
  await page.setViewportSize({ width: page.viewportSize().width, height: 390 })
  await expect(input).toBeInViewport({ ratio: 1 })
  await expect(panel).toBeInViewport({ ratio: 1 })
  expect(await panel.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
  await input.fill('giữ phòng bao lâu')
  await input.press('Enter')
  await expect(panel.getByText(/30 phút/).first()).toBeVisible()
  mock.assertNoErrors()
})
