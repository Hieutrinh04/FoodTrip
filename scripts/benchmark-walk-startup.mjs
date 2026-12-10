// Production-build startup/memory probe with a mocked backend. Use the isolated
// build-walk-startup.mjs builds for A/B. GPU completion is NOT measured here.
import { chromium } from '@playwright/test'
import { preview } from 'vite'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { mockBackend } from '../e2e/fixtures/backend.js'
import { LANDMARKS } from '../src/data/landmarks.js'

const output = resolve(process.argv.find((arg) => arg.startsWith('--output='))?.slice(9) ?? 'test-results/walk-startup.json')
const outDir = resolve(process.argv.find((arg) => arg.startsWith('--dir='))?.slice(6) ?? 'dist')
const direct = process.argv.includes('--direct')
const coldOnly = process.argv.includes('--cold-only')
const firstScene = process.argv.find((arg) => arg.startsWith('--scene='))?.slice(8) ?? 'chua-mot-cot'
if (!LANDMARKS.some((place) => place.id === firstScene)) throw new Error('Unknown benchmark landmark')
const buildPolicy = await readFile(resolve(outDir, 'benchmark-config.json'), 'utf8').then(JSON.parse).catch(() => null)
const server = await preview({ build: { outDir }, preview: { host: '127.0.0.1', port: 4181, strictPort: true } })
const browser = await chromium.launch({ headless: true, args: ['--enable-precise-memory-info'] })
const report = { measuredAt: new Date().toISOString(), environment: 'Local production e2e build, headless Chromium software GPU, 375px touch viewport, 2 CPU/2GB hints. No CPU/network throttling. Backend mocked; firstFrameSubmittedMs is the end of the first renderer callback, not GPU completion. Heap is collected after explicit GC. Task-duration totals include entire tasks that may extend beyond the startup window.', cases: [] }
report.buildPolicy = buildPolicy
try {
  const context = await browser.newContext({ viewport: { width: 375, height: 900 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce', serviceWorkers: 'block' })
  const page = await context.newPage(), cdp = await context.newCDPSession(page), errors = []
  await cdp.send('Performance.enable')
  page.on('pageerror', (error) => errors.push(error.message))
  await mockBackend(page)
  await page.addInitScript(({ firstScene, firstName }) => {
    Object.defineProperty(navigator, 'hardwareConcurrency', { get: () => 2 })
    Object.defineProperty(navigator, 'deviceMemory', { get: () => 2 })
    localStorage.setItem('ft-motion', 'on')
    localStorage.setItem('foodtrip.walk.environment', JSON.stringify({ period: 'day', weather: 'clear', quality: 'smooth' }))
    window.startupProbe = { started: performance.now(), firstDraw: null, firstFrame: null, longTasks: [], id: firstScene, name: firstName }
    window.walkContextCount = 0
    const seen = new WeakSet(), getContext = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function(kind, ...args) {
      const context = getContext.call(this, kind, ...args)
      if (kind === 'webgl2' && context && this.isConnected && !seen.has(this)) { seen.add(this); window.walkContextCount++ }
      return context
    }
    new PerformanceObserver((list) => { window.startupProbe.longTasks.push(...list.getEntries().map(({ startTime, duration }) => ({ startTime, duration }))) }).observe({ type: 'longtask', buffered: true })
    const bound = new WeakMap(), prototype = WebGL2RenderingContext.prototype
    const bind = prototype.bindFramebuffer
    prototype.bindFramebuffer = function(target, framebuffer) {
      if (target === this.FRAMEBUFFER || target === this.DRAW_FRAMEBUFFER) bound.set(this, framebuffer)
      return bind.call(this, target, framebuffer)
    }
    for (const method of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) {
      const draw = prototype[method]
      prototype[method] = function(...args) {
        const target = !window.startupProbe.id || (this.canvas.dataset.placeId
          ? this.canvas.dataset.placeId === window.startupProbe.id
          : this.canvas.closest('[aria-label]')?.getAttribute('aria-label') === window.startupProbe.name)
        if (target && !this.canvas.dataset.preparingDraw && window.startupProbe.firstDraw == null && this.canvas.isConnected && !bound.get(this)) {
          const probe = window.startupProbe
          probe.firstDraw = performance.now()
          // Runs after the renderer callback submits ALL draws for the scene,
          // including synchronous first-use shader/texture work after the sky.
          queueMicrotask(() => { probe.firstFrame = performance.now() })
        }
        return draw.apply(this, args)
      }
    }
  }, { firstScene, firstName: LANDMARKS.find((place) => place.id === firstScene).name.vi })
  const metrics = async () => {
    await cdp.send('HeapProfiler.collectGarbage')
    const { metrics } = await cdp.send('Performance.getMetrics')
    return Object.fromEntries(metrics.filter(({ name }) => ['JSHeapUsedSize', 'Nodes', 'ScriptDuration', 'TaskDuration'].includes(name)).map(({ name, value }) => [name, value]))
  }
  const navigate = async (path, id = null) => page.evaluate(({ path, id, name }) => {
    window.startupProbe = { started: performance.now(), firstDraw: null, firstFrame: null, longTasks: [], id, name }
    history.pushState(history.state, '', path); dispatchEvent(new PopStateEvent('popstate', { state: history.state }))
  }, { path, id, name: LANDMARKS.find((place) => place.id === id)?.name.vi })
  const scenes = coldOnly ? [firstScene] : direct ? ['chua-mot-cot', 'cho-ben-thanh', 'chua-cau', 'chua-mot-cot'] : process.argv.includes('--revisit')
    ? ['chua-mot-cot', 'chua-mot-cot', 'cho-ben-thanh', 'cho-ben-thanh', 'chua-mot-cot']
    : ['chua-mot-cot', 'cho-ben-thanh', 'chua-mot-cot']
  for (const [index, id] of scenes.entries()) {
    const errorStart = errors.length
    if (index === 0) await page.goto(`http://127.0.0.1:4181/explore/3d/${id}`, { waitUntil: 'domcontentloaded' })
    else await navigate(`/explore/3d/${id}`, id)
    await page.waitForFunction(() => window.startupProbe.firstFrame != null, null, { timeout: 90000 })
    // Let first-use shader/texture uploads finish before sampling the retained heap.
    await page.waitForTimeout(2000)
    const active = await metrics()
    if (process.argv.includes('--screenshot')) await page.screenshot({ path: output.replace(/\.json$/, `-${id}.png`) })
    const timing = await page.evaluate(() => {
      const p = window.startupProbe, tasks = p.longTasks.filter((task) => task.startTime >= p.started)
      const startup = tasks.filter((task) => task.startTime <= p.firstFrame)
      return { firstDrawMs: p.firstDraw - p.started, firstFrameSubmittedMs: p.firstFrame - p.started,
        canvasDpr: document.querySelector('canvas').width / document.querySelector('canvas').clientWidth,
        startupLongTasks: startup.length, overlappingStartupTaskDurationMs: startup.reduce((sum, task) => sum + task.duration, 0),
        longTasks: tasks.length, longestTaskMs: Math.max(0, ...tasks.map((task) => task.duration)), longTaskTotalMs: tasks.reduce((sum, task) => sum + task.duration, 0),
        jsBytes: performance.getEntriesByType('resource').filter((resource) => resource.name.endsWith('.js')).reduce((sum, resource) => sum + resource.encodedBodySize, 0) }
    })
    const contexts = await page.evaluate(() => window.walkContextCount)
    let afterExit = null
    if (!direct || index === scenes.length - 1) {
      await navigate('/')
      await page.waitForSelector('canvas', { state: 'detached', timeout: 60000 })
      await page.waitForTimeout(1500)
      afterExit = await metrics()
    }
    report.cases.push({ id, cold: index === 0, direct, contexts, immediateRevisit: index > 0 && scenes[index - 1] === id, ...timing, active, afterExit, errors: errors.slice(errorStart) })
    await mkdir(resolve('test-results'), { recursive: true })
    await writeFile(output, JSON.stringify(report, null, 2)); console.log(JSON.stringify(report.cases.at(-1)))
  }
  await context.close()
} finally { await browser.close(); await new Promise((done) => server.httpServer.close(done)) }
