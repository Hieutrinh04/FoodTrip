import { test, expect } from '@playwright/test'
import { mockBackend } from '../fixtures/backend.js'

test.use({ trace: 'off' })

test('chỉ vẽ kênh ảnh cần dùng mà vẫn giữ đúng màu và ảnh độ nổi của mọi vật liệu', async ({ page }) => {
  await mockBackend(page)
  await page.goto('/')
  const result = await page.evaluate(async () => {
    const { texture } = await import('/src/components/explore3d/kit.jsx')
    const { sceneAssets } = await import('/src/lib/sceneAssets.js')
    const { warmSceneImages } = await import('/src/lib/warmSceneImages.js')
    const kinds = ['tiles', 'goldTiles', 'greenTiles', 'brick', 'stone', 'wood', 'plaster', 'weathered', 'water', 'rice', 'grass', 'woven', 'ceramic', 'paving', 'caveRock']
    const reference = kinds.map((kind) => {
      const t = texture(kind, true)
      return { color: t.map.image.toDataURL(), bump: t.bump.image.toDataURL() }
    })
    sceneAssets.flushUnused(); warmSceneImages.clear()
    const canvases = [], create = document.createElement.bind(document)
    document.createElement = (...args) => { const node = create(...args); if (args[0] === 'canvas') canvases.push(node); return node }
    try {
      const colors = kinds.map((kind, i) => texture(kind, false).map.image.toDataURL() === reference[i].color)
      const colorCanvases = canvases.length
      const bumps = kinds.map((kind, i) => texture(kind, false).bump.image.toDataURL() === reference[i].bump)
      return { colors, bumps, colorCanvases, allCanvases: canvases.length, kinds: kinds.length }
    } finally {
      document.createElement = create
      sceneAssets.flushUnused(); warmSceneImages.clear()
    }
  })
  expect(result.colors.every(Boolean)).toBe(true)
  expect(result.bumps.every(Boolean)).toBe(true)
  expect(result.colorCanvases).toBe(result.kinds)
  expect(result.allCanvases).toBe(result.kinds * 2)
})

test('ảnh độ nổi chỉ tạo khi cần, ảnh màu giữ nguyên và bộ nhớ đệm được giải phóng', async ({ page }) => {
  await mockBackend(page)
  await page.goto('/')
  const result = await page.evaluate(async () => {
    const { texture } = await import('/src/components/explore3d/kit.jsx')
    const { sceneAssets } = await import('/src/lib/sceneAssets.js')
    const { warmSceneImages } = await import('/src/lib/warmSceneImages.js')
    const release = sceneAssets.retain(), canvases = [], original = document.createElement.bind(document)
    document.createElement = (...args) => { const node = original(...args); if (args[0] === 'canvas') canvases.push(node); return node }
    const first = texture('tiles', false), color = first.map.image.toDataURL()
    const before = canvases.filter((canvas) => canvas.width > 1).length
    const bump = first.bump, after = canvases.filter((canvas) => canvas.width > 1).length
    const stable = first.bump === bump
    let disposed = 0
    first.map.addEventListener('dispose', () => disposed++)
    bump.addEventListener('dispose', () => disposed++)
    release()
    await new Promise((done) => setTimeout(done, 150))
    const releaseAgain = sceneAssets.retain(), fresh = texture('tiles', true)
    const sameColor = color === fresh.map.image.toDataURL()
    const freshAsset = fresh !== first
    const warmImageReused = fresh.map.image === first.map.image, freshBump = fresh.bump !== bump
    releaseAgain(); document.createElement = original
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true })
    document.dispatchEvent(new Event('visibilitychange'))
    await new Promise((done) => setTimeout(done, 150))
    const hiddenBytes = warmSceneImages.stats().bytes
    return { before, after, stable, disposed, sameColor, freshAsset, warmImageReused, freshBump, hiddenBytes }
  })
  expect(result).toEqual({ before: 1, after: 2, stable: true, disposed: 2, sameColor: true, freshAsset: true, warmImageReused: true, freshBump: true, hiddenBytes: 0 })
})

test('rời cảnh dọn ảnh mặt tiền và vật liệu; trở lại vẫn dựng đủ cảnh', async ({ page }, testInfo) => {
  test.setTimeout(180000)
  await mockBackend(page)
  await page.addInitScript(() => {
    localStorage.setItem('foodtrip.3d.low', '1')
    localStorage.setItem('ft-motion', 'off')
    localStorage.setItem('foodtrip.walk.environment', JSON.stringify({ period: 'day', weather: 'clear', quality: 'smooth' }))
  })
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => { if (message.type() === 'error' && /THREE|WebGL|shader/.test(message.text())) errors.push(message.text()) })
  await page.goto('/explore/3d/chua-mot-cot')
  const canvas = page.locator('canvas')
  await expect(canvas).toHaveAttribute('data-self-pose', 'idle', { timeout: 60000 })
  const count = () => page.evaluate(async () => {
    const { FACADES, FACADE_MATS, MATS } = await import('/src/components/explore3d/parts.jsx')
    const { sceneAssets } = await import('/src/lib/sceneAssets.js')
    return { facades: FACADES.size, materials: FACADE_MATS.size + MATS.size, owners: sceneAssets.status().owners }
  })
  expect((await count()).facades).toBeGreaterThan(0)
  await page.evaluate(async () => {
    const { FACADES } = await import('/src/components/explore3d/parts.jsx')
    window.lastFacadeKey = [...FACADES.keys()].at(-1)
    window.lastFacadeImage = FACADES.get(window.lastFacadeKey).map.image
  })
  await page.getByRole('link', { name: 'FoodTrip', exact: true }).click()
  await expect(canvas).toHaveCount(0, { timeout: 60000 })
  await expect.poll(count).toEqual({ facades: 0, materials: 0, owners: 0 })
  const cached = await page.evaluate(async () => (await import('/src/lib/warmSceneImages.js')).warmSceneImages.stats())
  expect(cached.bytes).toBeGreaterThan(0)
  expect(cached.bytes).toBeLessThanOrEqual(4 * 1024 * 1024)
  expect(cached.surfaceBytes).toBeLessThanOrEqual(2 * 1024 * 1024)
  expect(cached.facadeBytes).toBeLessThanOrEqual(2 * 1024 * 1024)
  const buffers = await page.evaluate(async () => (await import('/src/lib/warmSceneBuffers.js')).warmSceneBuffers.stats())
  expect(buffers.bytes).toBeGreaterThan(0)
  expect(buffers.bytes).toBeLessThanOrEqual(4 * 1024 * 1024)
  await page.evaluate(() => { history.pushState(history.state, '', '/explore/3d/chua-mot-cot'); dispatchEvent(new PopStateEvent('popstate', { state: history.state })) })
  await expect(canvas).toHaveAttribute('data-self-pose', 'idle', { timeout: 60000 })
  expect((await count()).facades).toBeGreaterThan(0)
  await expect.poll(async () => Number(await canvas.getAttribute('data-warm-batches')), { timeout: 45000 }).toBeGreaterThan(0)
  expect(await page.evaluate(async () => {
    const { FACADES } = await import('/src/components/explore3d/parts.jsx')
    return FACADES.get(window.lastFacadeKey).map.image === window.lastFacadeImage
  })).toBe(true)
  await page.screenshot({ path: testInfo.outputPath('reentered-scene.png') })
  expect(errors).toEqual([])
})
