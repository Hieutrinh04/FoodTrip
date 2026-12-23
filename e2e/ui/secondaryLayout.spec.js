import { test, expect } from '@playwright/test'
import { mockBackend } from '../fixtures/backend.js'

for (const lang of ['vi','en']) test('secondary pages and comparison fit ' + lang, async ({page}, info) => {
  test.setTimeout(100000)
  if (lang === 'en' && page.viewportSize().width < 640) await page.setViewportSize({width:320,height:850})
  await mockBackend(page, {role:'guest', lang, theme:lang === 'vi' ? 'light' : 'dark'})
  const main = page.getByRole('main')
  for (const path of ['permissions','ghi-cong-anh','forgot-password','reset-password','missing-foodtrip-page']) {
    await page.goto('/' + path)
    await expect(main.locator('h1').first()).toBeVisible()
    await page.evaluate(() => document.fonts.ready)
    if (path === 'ghi-cong-anh') await expect(main.locator('tbody tr').first()).toBeVisible()
    expect.soft(await main.evaluate(el => el.scrollWidth - el.clientWidth), path).toBeLessThanOrEqual(0)
    if (lang === 'vi') await page.screenshot({path:info.outputPath(path+'.png'),animations:'disabled'})
    if (path === 'permissions') {
      const table = main.getByRole('region').filter({has:page.locator('table')})
      expect(await table.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0)
      await main.getByRole('checkbox').check()
      await expect(main.locator('tbody th').first()).toHaveCSS('position', 'sticky')
      expect(await main.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0)
    }
    if (path === 'ghi-cong-anh') {
      await main.getByRole('searchbox').fill('missing-image-not-here-123')
      await expect(main.locator('tbody tr')).toHaveCount(0)
      await main.getByRole('searchbox').clear()
      await expect(main.locator('tbody tr').first()).toBeVisible()
    }
  }
})
