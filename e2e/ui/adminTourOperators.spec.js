import { test, expect } from '@playwright/test'
import { mockBackend } from '../fixtures/backend.js'

const OPERATOR = {
  id: 'op-1', name: 'Mekong Food Tours', contact: '0900000001', status: 'approved', created_at: '2026-11-01T00:00:00Z',
  suspended_at: null, suspension_note: null, tours: 3, published: 2, requests: 1,
  members: [
    { user_id: 'u-1', email: 'tour-cantho@demo.example.test', role: 'owner' },
    { user_id: 'u-2', email: 'guide-cantho-1@demo.example.test', role: 'guide' },
  ],
}

// The admin's view of tour operators: team, adding a member with a role,
// removing one, suspending with a reason, and the last owner protected.
test('quản trị quản lý đơn vị tour: thành viên, vai trò, khoá và mở lại', async ({ page }) => {
  await mockBackend(page, { role: 'owner' })
  await page.route('**/rest/v1/tour_operators*', route => route.fulfill({ json: [
    { id: 'pending-2', name: 'Hội An Travel', status: 'pending', cities: ['Hội An'] },
  ] }))
  let operator = structuredClone(OPERATOR)
  const calls = []
  const reply = (route, data) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(data), headers: { 'access-control-allow-origin': '*' } })
  await page.route('**/rest/v1/rpc/is_admin', (route) => reply(route, true))
  await page.route('**/rest/v1/rpc/admin_list_tour_operators', (route) => reply(route, [operator]))
  await page.route('**/rest/v1/rpc/admin_set_tour_member', (route) => {
    const body = route.request().postDataJSON()
    calls.push(['member', body])
    if (body.p_role === 'none') operator.members = operator.members.filter((m) => m.email !== body.p_email)
    else operator.members.push({ user_id: 'u-3', email: body.p_email, role: body.p_role })
    return reply(route, 'u-3')
  })
  await page.route('**/rest/v1/rpc/admin_set_tour_operator_active', (route) => {
    const body = route.request().postDataJSON()
    calls.push(['active', body])
    operator = { ...operator, suspended_at: body.p_active ? null : '2026-11-29T02:00:00Z', suspension_note: body.p_active ? null : body.p_note, published: body.p_active ? 2 : 0 }
    return reply(route, null)
  })

  await page.goto('/admin?tab=tour-partners', { waitUntil: 'domcontentloaded' })
  await expect(page.getByRole('heading', { name: 'Đơn vị tour & nhân sự' })).toBeVisible()
  const row = page.locator('li').filter({ hasText: 'Mekong Food Tours' })
  await expect(row).toContainText('tour-cantho@demo.example.test')
  await expect(row.getByText('chủ', { exact: true })).toBeVisible()
  await expect(row).toContainText('Đang hoạt động')
  // The only owner has no remove button; the guide has one.
  await expect(row.getByRole('button', { name: "Gỡ tour-cantho@demo.example.test" })).toHaveCount(0)
  await expect(row.getByRole('button', { name: "Gỡ guide-cantho-1@demo.example.test" })).toBeVisible()

  await row.scrollIntoViewIfNeeded()
  await page.screenshot({ path: `test-results/admin-team-${page.viewportSize().width}.png`, animations: 'disabled' })
  await page.getByRole('button', { name: 'Từ chối…' }).click()
  await page.getByRole('textbox', { name: 'Lý do từ chối' }).fill('Chưa đủ thông tin')
  await expect(page.getByRole('button', { name: 'Xác nhận từ chối' })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)

  // Add a manager.
  await row.getByRole('button', { name: '+ Thành viên' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('textbox').fill('quanly@example.test')
  await dialog.getByText('quản lý', { exact: true }).click()
  await dialog.getByRole('button', { name: 'Thêm', exact: true }).click()
  await expect(row).toContainText('quanly@example.test')
  expect(calls.at(-1)).toEqual(['member', { p_operator: 'op-1', p_email: 'quanly@example.test', p_role: 'manager' }])

  // Remove the guide.
  page.once('dialog', (d) => d.accept())
  await row.getByRole('button', { name: "Gỡ guide-cantho-1@demo.example.test" }).click()
  await expect(row).not.toContainText('guide-cantho-1@demo.example.test')
  expect(calls.at(-1)).toEqual(['member', { p_operator: 'op-1', p_email: 'guide-cantho-1@demo.example.test', p_role: 'none' }])

  // Suspend with a reason, then restore.
  await row.getByRole('button', { name: 'Khoá', exact: true }).click()
  await page.getByRole('dialog').getByRole('textbox').fill('Khách phản ánh sai lịch trình')
  await page.getByRole('dialog').getByRole('button', { name: 'Khoá đơn vị' }).click()
  await expect(row).toContainText('Bị khoá')
  await expect(row).toContainText('Lý do khoá: Khách phản ánh sai lịch trình')
  expect(calls.at(-1)).toEqual(['active', { p_operator: 'op-1', p_active: false, p_note: 'Khách phản ánh sai lịch trình' }])
  page.once('dialog', (d) => d.accept())
  await row.getByRole('button', { name: 'Mở lại' }).click()
  await expect(row).toContainText('Đang hoạt động')
  expect(calls.at(-1)).toEqual(['active', { p_operator: 'op-1', p_active: true, p_note: '' }])
})

test('admin user search keeps long addresses and controls in view', async ({ page }) => {
  await mockBackend(page, { role: 'owner' })
  await page.route('**/rpc/is_admin', route => route.fulfill({ json: true }))
  const email = 'travel-partner-with-a-very-long-address@example.test'
  await page.route('**/rpc/admin_list_users', route => {
    const query = route.request().postDataJSON().p_search
    return route.fulfill({ json: query && !email.includes(query) ? [] : [{
      id: 'user-42', email, bookings: 8, posts: 12, created_at: '2026-10-02T02:30:00Z',
      last_sign_in_at: '2026-12-12T02:30:00Z', is_admin: false,
    }] })
  })
  await page.goto('/admin?tab=users')
  const input = page.getByRole('searchbox', { name: 'Tìm theo email' })
  await expect(page.getByText(email)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Cấp quyền admin' })).toBeVisible()
  expect(await page.locator('.admin-records').evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1)
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
  await page.screenshot({ path: `test-results/admin-users-${page.viewportSize().width}.png`, animations: 'disabled' })
  await input.fill('no-match')
  await page.getByRole('button', { name: 'Tìm', exact: true }).click()
  await expect(page.getByText('Không tìm thấy người dùng.')).toBeVisible()
  await input.fill('travel')
  await input.press('Enter')
  await expect(page.getByText(email)).toBeVisible()
})
