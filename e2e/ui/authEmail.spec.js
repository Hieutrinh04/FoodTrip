import { test, expect } from '@playwright/test'
import { mockBackend } from '../fixtures/backend.js'
import { session } from '../fixtures/data.js'

const PASSWORD = 'Local-fixture-only-2026!'

for (const lang of ['vi', 'en']) for (const theme of ['light', 'dark']) test(`đăng ký yêu cầu email xác nhận, giữ email và xoá mật khẩu (${lang}/${theme})`, async ({ page }) => {
  const mock = await mockBackend(page, { lang, theme, authScenario: {} })
  await page.goto('/account', { waitUntil: 'domcontentloaded' })
  await page.getByRole('button', { name: lang === 'vi' ? 'Đăng nhập / Đăng ký' : 'Sign in / Sign up', exact: true }).click()
  const dialog = page.locator('.ft-auth-dialog')
  await dialog.getByRole('tab', { name: lang === 'vi' ? 'Đăng ký' : 'Sign up', exact: true }).click()
  await dialog.locator('#auth-email').fill('signup@example.test')
  await dialog.locator('#auth-name').fill('Khách thử')
  await dialog.locator('#auth-password').fill(PASSWORD)
  await dialog.locator('#auth-confirm').fill(PASSWORD)
  await dialog.getByRole('button', { name: lang === 'vi' ? 'Tạo tài khoản' : 'Create account', exact: true }).click()
  await expect(dialog.getByRole('status')).toContainText(lang === 'vi' ? 'Yêu cầu đăng ký' : 'Your registration request')
  await expect(dialog.locator('#auth-email')).toHaveValue('signup@example.test')
  await expect(dialog.locator('#auth-password')).toHaveValue('')
  await expect(dialog.getByRole('button', { name: /Gửi lại sau|Resend in/ })).toBeDisabled()
  const signup = mock.requests.find((r) => r.path.endsWith('/auth/v1/signup'))
  expect(signup.redirectTo).toBe('http://127.0.0.1:4181/auth/confirm')
  expect(signup.body.data).toEqual({ full_name: 'Khách thử' })
  await expect(page.getByRole('heading', { name: lang === 'vi' ? 'Đăng nhập để sử dụng chức năng này' : 'Sign in to use this feature', exact: true })).toBeAttached()
  mock.assertNoErrors()
})

test('email chưa xác nhận: gửi lại email một lần, có thời gian chờ', async ({ page }) => {
  const mock = await mockBackend(page, { authScenario: { signInError: 'email_not_confirmed' } })
  await page.goto('/account', { waitUntil: 'domcontentloaded' })
  await page.getByRole('button', { name: 'Đăng nhập / Đăng ký', exact: true }).click()
  const dialog = page.locator('.ft-auth-dialog')
  await dialog.locator('#auth-email').fill('pending@example.test')
  await dialog.locator('#auth-password').fill(PASSWORD)
  await dialog.getByRole('button', { name: 'Đăng nhập', exact: true }).click()
  await expect(dialog.getByRole('alert')).toContainText('Bạn cần xác nhận email')
  await dialog.getByRole('button', { name: 'Gửi lại email xác nhận', exact: true }).click()
  await expect(dialog.getByRole('status')).toContainText('Yêu cầu gửi lại')
  await expect(dialog.getByRole('button', { name: /Gửi lại sau/ })).toBeDisabled()
  expect(mock.requests.filter((r) => r.path.endsWith('/auth/v1/resend'))).toHaveLength(1)
  expect(mock.writes.at(-1).body).toMatchObject({ type: 'signup', email: 'pending@example.test' })
  mock.assertNoErrors()
})

test('dịch vụ email từ chối: hiển thị lỗi người dùng, không báo đã gửi', async ({ page }) => {
  const mock = await mockBackend(page, { authScenario: { resendError: 'email_address_not_authorized' } })
  await page.goto('/auth/confirm?error_code=otp_expired', { waitUntil: 'domcontentloaded' })
  await page.getByRole('button', { name: 'Đăng nhập / Gửi lại email', exact: true }).click()
  const dialog = page.locator('.ft-auth-dialog')
  await dialog.locator('#auth-email').fill('pending@example.test')
  await dialog.getByRole('button', { name: 'Gửi lại email xác nhận', exact: true }).click()
  await expect(dialog.getByRole('alert')).toContainText('Dịch vụ gửi email hiện chưa sẵn sàng')
  await expect(dialog.getByRole('status')).toHaveCount(0)
  await expect(dialog).not.toContainText('email_address_not_authorized')
  mock.assertNoErrors()
})

for (const lang of ['vi', 'en']) test(`link xác nhận tạo session và tiếp tục trang đã lưu (${lang})`, async ({ page }) => {
  const mock = await mockBackend(page, { lang, authScenario: { confirmed: true } })
  await page.context().addInitScript(() => {
    if (location.origin === 'http://127.0.0.1:4181' && location.pathname === '/auth/confirm' && !localStorage.getItem('foodtrip:auth-return:v1')) localStorage.setItem('foodtrip:auth-return:v1', JSON.stringify({ path: '/saved', at: Date.now() }))
  })
  const tokens = session()
  const hash = new URLSearchParams({ access_token: tokens.access_token, refresh_token: tokens.refresh_token, expires_in: '3600', token_type: 'bearer', type: 'signup' })
  await page.goto(`/auth/confirm#${hash}`, { waitUntil: 'domcontentloaded' })
  await expect(page.getByRole('heading', { name: lang === 'vi' ? 'Email của bạn đã được xác nhận' : 'Your email is confirmed', exact: true })).toBeVisible()
  await expect(page).toHaveURL('http://127.0.0.1:4181/auth/confirm')
  const next = page.getByRole('link', { name: lang === 'vi' ? 'Tiếp tục' : 'Continue', exact: true })
  await expect(next).toHaveAttribute('href', '/saved')
  await next.click()
  await expect(page).toHaveURL(/\/saved$/)
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  mock.assertNoErrors()
})

test('link hết hạn không lộ thông tin kỹ thuật và có lối gửi lại', async ({ page }) => {
  const mock = await mockBackend(page, { authScenario: {} })
  await page.goto('/auth/confirm?error=access_denied&error_code=otp_expired&error_description=PRIVATE-TECHNICAL-FIXTURE', { waitUntil: 'domcontentloaded' })
  await expect(page.getByRole('heading', { name: 'Chưa xác nhận được email', exact: true })).toBeVisible()
  await expect(page.locator('main')).not.toContainText('PRIVATE-TECHNICAL-FIXTURE')
  await expect(page.getByRole('button', { name: 'Đăng nhập / Gửi lại email', exact: true })).toBeVisible()
  await expect(page).toHaveURL('http://127.0.0.1:4181/auth/confirm')
  mock.assertNoErrors()
})

test('đăng nhập và đăng xuất hiện thông báo trên màn hình', async ({ page }) => {
  await mockBackend(page, { authScenario: { confirmed: true } })
  await page.goto('/account', { waitUntil: 'domcontentloaded' })
  await page.getByRole('button', { name: 'Đăng nhập / Đăng ký', exact: true }).click()
  const dialog = page.locator('.ft-auth-dialog')
  await dialog.locator('#auth-email').fill('traveler@example.test')
  await dialog.locator('#auth-password').fill(PASSWORD)
  await dialog.getByRole('button', { name: 'Đăng nhập', exact: true }).click()
  await expect(page.locator('[data-toast="success"]')).toContainText('Đăng nhập thành công')
  // Phone: sign-out is in the ☰ menu; desktop: in the account menu.
  if ((page.viewportSize()?.width ?? 1280) < 640) {
    await page.getByRole('button', { name: 'Mở menu', exact: true }).click()
    await page.getByRole('button', { name: 'Đăng xuất', exact: true }).click()
  } else {
    await page.getByRole('button', { name: 'Tài khoản', exact: true }).click()
    await page.getByRole('menuitem', { name: 'Đăng xuất' }).click()
  }
  await expect(page.locator('[data-toast="success"]').filter({ hasText: 'Đã đăng xuất' })).toBeVisible()
  await page.getByRole('button', { name: 'Đóng thông báo' }).last().click()
  await expect(page.locator('[data-toast]').filter({ hasText: 'Đã đăng xuất' })).toHaveCount(0)
})
