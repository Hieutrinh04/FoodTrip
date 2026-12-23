import { test, expect } from '@playwright/test'
import { mockBackend } from '../fixtures/backend.js'

test('journey follows the motion preference and fits the hero', async ({page},info) => {
  const mock = await mockBackend(page)
  await page.emulateMedia({reducedMotion:'no-preference'})
  await page.goto('/')
  const trail = page.locator('.ft-journey')
  await expect(trail).toHaveCount(1)
  await expect(page.locator('.ft-underline path')).toHaveCSS('animation-name','ft-draw')
  if (page.viewportSize().width >= 768) {
    await expect(trail).toBeVisible()
    await expect(page.locator('.ft-journey-plane')).toHaveCSS('animation-name','ft-fly')
    await trail.evaluate(el => {
      for (const anim of el.getAnimations({subtree:true})) {
        anim.pause()
        anim.currentTime=1470
      }
    })
  } else await expect(trail).toBeHidden()
  await page.evaluate(()=>document.fonts.ready)
  await page.screenshot({path:info.outputPath('home.png')})
  expect(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(0)
  await page.emulateMedia({reducedMotion:'reduce'})
  await expect(page.locator('html')).toHaveAttribute('data-motion','off')
  await expect(page.locator('.ft-underline path')).toHaveCSS('animation-name','none')
  await expect(page.locator('.ft-journey-plane')).toHaveCSS('animation-name','none')
  await page.goto('/plan')
  await expect(page.locator('.ft-progress [aria-current="step"]')).toHaveCount(1)
  mock.assertNoErrors()
})

test('navigation, scroll and reduced motion across routes', async ({page}) => {
  const mock = await mockBackend(page)
  await page.emulateMedia({reducedMotion:'no-preference'})
  await page.goto('/')
  const header = page.locator('.ft-header')
  await expect(page.locator('#destination-list')).toBeVisible()
  if (page.viewportSize().width < 768) {
    await header.locator('button[aria-expanded]').filter({has:page.locator('svg')}).last().click()
    await expect(page.locator('.ft-mobile-menu')).toHaveCSS('animation-name','ft-menu-in')
    await header.getByRole('button',{name:'Đóng menu'}).click()
  }
  await page.evaluate(()=>window.scrollTo({top:document.body.scrollHeight,behavior:'instant'}))
  await expect.poll(()=>header.evaluate(el=>getComputedStyle(el,'::after').animationName)).toBe('ft-reading')
  await expect.poll(()=>header.evaluate(el=>new DOMMatrix(getComputedStyle(el,'::after').transform).a)).toBeGreaterThan(.5)
  await page.locator('main a[href="/plan"]').last().click()
  await expect(page.locator('.ft-progress')).toBeVisible()
  await expect.poll(()=>page.evaluate(()=>window.scrollY)).toBe(0)
  await expect(page.locator('.ft-route-accent')).toHaveCSS('pointer-events','none')
  await expect(page.locator('.scene-wipe')).toHaveCount(0)
  await page.emulateMedia({reducedMotion:'reduce'})
  await expect(header).toBeVisible()
  await expect.poll(()=>header.evaluate(el=>getComputedStyle(el,'::after').animationName)).toBe('none')
  await page.goto('/#thanh-pho')
  await expect(page.locator('#thanh-pho')).toBeInViewport()
  await expect(page.locator('#destination-list li').first()).toHaveCSS('animation-name','none')
  mock.assertNoErrors()
})

for (const cores of [4, 8]) {
  test('hero media and scroll effects on ' + cores + ' logical cores', async ({ page }) => {
    const mock = await mockBackend(page)
    await page.addInitScript(count => {
      Object.defineProperty(navigator, 'hardwareConcurrency', { value: count })
      Object.defineProperty(navigator, 'deviceMemory', { value: 8 })
    }, cores)
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await page.goto('/')
    const hero = page.locator('.ft-hero-media')
    await expect(hero).toBeVisible()
    await expect(page.locator('html')).toHaveAttribute('data-effects', cores === 4 ? 'light' : 'full')
    const video = cores > 4 && page.viewportSize().width >= 768
    await expect(hero.locator('video')).toHaveCount(video ? 1 : 0)
    await expect(hero).toHaveCSS('animation-name', video ? 'ft-hero-zoom' : 'none')
    if (cores === 4) {
      await expect(page.locator('.ft-header')).toHaveCSS('backdrop-filter', 'none')
      await expect.poll(() => page.evaluate(() => getComputedStyle(document.body, '::before').content)).toBe('none')
    }
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await expect(hero.locator('img')).toBeVisible()
    await expect(hero).toHaveCSS('animation-name', 'none')
    mock.assertNoErrors()
  })
}

test('light devices load city photos near the viewport and after scrolling', async ({ page }) => {
  const mock = await mockBackend(page)
  await page.addInitScript(() => Object.defineProperty(navigator, 'hardwareConcurrency', { value: 4 }))
  await page.goto('/')
  const photo = page.locator('#destination-list img').first()
  await photo.scrollIntoViewIfNeeded()
  await expect.poll(() => photo.evaluate(img => img.naturalWidth)).toBeGreaterThan(0)
  await page.locator('main a[href="/plan"]').first().click()
  const photos = page.locator('#planner-step-content button[aria-pressed] img')
  await expect(photos.first()).toBeVisible()
  if (page.viewportSize().width < 768) await expect(photos.last()).not.toHaveAttribute('src', /.+/)
  await photos.last().scrollIntoViewIfNeeded()
  await expect.poll(() => photos.last().evaluate(img => img.naturalWidth)).toBeGreaterThan(0)
  await photos.last().click()
  await expect(page.locator('#planner-step-content button[aria-pressed]').last()).toHaveAttribute('aria-pressed', 'true')
  mock.assertNoErrors()
})
