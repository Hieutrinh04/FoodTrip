import { test, expect } from '@playwright/test'
import { mockBackend } from '../fixtures/backend.js'

for (const lang of ['vi', 'en']) test('public pages fit and section shortcuts work ' + lang, async ({ page }, info) => {
  test.setTimeout(120000)
  const phone = page.viewportSize().width < 640
  if (phone && lang === 'en') await page.setViewportSize({width: 320, height: 850})
  await mockBackend(page, {role: 'guest', lang, theme: lang === 'vi' ? 'light' : 'dark'})
  const main = page.getByRole('main')
  for (const path of ['help', 'privacy', 'terms', 'about', 'blog', 'careers', 'contact', 'hop-tac', 'su-kien', 'uu-dai']) {
    await page.goto('/' + path)
    await expect(main.locator('h1').first()).toBeVisible()
    await page.evaluate(() => document.fonts.ready)
    await expect(main.locator('h1').first()).toHaveCSS('opacity', '1')
    expect.soft(await main.evaluate(el => el.scrollWidth - el.clientWidth), path).toBeLessThanOrEqual(0)
    if (lang === 'vi') await page.screenshot({path:info.outputPath(path + '.png'), animations:'disabled'})
    if (['help', 'privacy', 'terms'].includes(path)) {
      const nav = main.getByRole('navigation', {name: lang === 'vi' ? 'Mục lục' : 'Contents'})
      if (phone) await nav.getByRole('combobox').selectOption('1')
      else {
        await nav.getByRole('button').nth(1).focus()
        await page.keyboard.press('Enter')
      }
      await expect(main.locator('#info-1')).toBeFocused()
      await expect(main.locator('#info-1 h2')).toBeInViewport()
    }
    if (path === 'contact') {
      await expect(main.getByRole('textbox')).toHaveCount(3)
      await expect(main.getByRole('textbox').first()).toHaveCSS('font-size', '16px')
    }
  }
})
