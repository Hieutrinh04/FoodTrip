// Fresh production scene: measure the first six seconds after the first frame,
// including trusted touch -> input handler -> simulation -> submitted movement.
// RAF gaps measure main-thread availability, NOT displayed frames or GPU FPS.
import { chromium } from '@playwright/test'
import { preview } from 'vite'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { mockBackend } from '../e2e/fixtures/backend.js'

const arg = (name, fallback) => process.argv.find((value) => value.startsWith(`--${name}=`))?.slice(name.length + 3) ?? fallback
const outDir = resolve(arg('dir', 'test-results/settling-after-build'))
const output = resolve(arg('output', 'test-results/walk-settling.json'))
const config = JSON.parse(await readFile(resolve(outDir, 'benchmark-config.json'), 'utf8'))
if (!config.settlingProbe) throw new Error('Build with --settling-probe before measuring')
const server = await preview({ build: { outDir }, preview: { host: '127.0.0.1', port: 4181, strictPort: true } })
const browser = await chromium.launch({ headless: true, args: ['--enable-precise-memory-info'] })
try {
  const context = await browser.newContext({ viewport: { width: 375, height: 900 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce', serviceWorkers: 'block' })
  const page = await context.newPage(), cdp = await context.newCDPSession(page), errors = []
  await cdp.send('Performance.enable'); await mockBackend(page)
  page.on('pageerror', (error) => errors.push(error.message))
  let shown
  const firstFrame = new Promise((resolve) => { shown = resolve })
  await page.exposeBinding('walkShown', () => shown())
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'hardwareConcurrency', { get: () => 2 })
    Object.defineProperty(navigator, 'deviceMemory', { get: () => 2 })
    localStorage.setItem('ft-motion', 'on')
    localStorage.setItem('foodtrip.walk.environment', JSON.stringify({ period: 'day', weather: 'clear', quality: 'smooth' }))
    const p = window.settling = { start: null, firstPose: null, pointer: null, simulated: null, submitted: null, raf: [], frames: [], tasks: [] }
    const moved = (position) => p.firstPose && position && Math.hypot(position.x - p.firstPose.x, position.z - p.firstPose.z) > 0.005
    window.__walkOnPosition = (position) => { if (p.pointer && !p.simulated && moved(position)) p.simulated = Date.now() }
    window.addEventListener('pointerdown', (event) => { if (event.target.closest?.('[aria-label="Di chuyển"]')) p.pointer ??= Date.now() }, true)
    new PerformanceObserver((entries) => { p.tasks.push(...entries.getEntries().map(({ startTime, duration }) => ({ startTime, duration }))) }).observe({ type: 'longtask', buffered: true })
    let lastRaf = null
    function heartbeat() {
      const at = performance.now()
      if (p.start != null) {
        const until = p.start + 6000
        if (lastRaf != null && lastRaf < until) p.raf.push(Math.min(at, until) - lastRaf)
        lastRaf = Math.max(p.start, at)
        if (at > until) return
      }
      requestAnimationFrame(heartbeat)
    }
    requestAnimationFrame(heartbeat)
    window.__walkOnRender = (_, at) => {
      const position = window.__walkProbeInput?.current.position
      if (p.start == null) {
        p.start = at; p.startDate = Date.now(); lastRaf = at; p.firstPose = { ...position }; window.walkShown()
      }
      if (at <= p.start + 6000) p.frames.push(at)
      if (p.pointer && !p.submitted && moved(position)) p.submitted = Date.now()
    }
  })
  await page.goto('http://127.0.0.1:4181/explore/3d/chua-mot-cot', { waitUntil: 'domcontentloaded' })
  const stick = await page.getByRole('group', { name: 'Di chuyển', exact: true }).boundingBox()
  await Promise.race([firstFrame, new Promise((_, reject) => { const timer = setTimeout(() => reject(new Error('No first frame')), 90000); timer.unref() })])
  const inputSentAt = Date.now()
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: stick.x + stick.width / 2, y: stick.y + 15 }] })
  await page.waitForTimeout(6500)
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  const result = await page.evaluate((inputSentAt) => {
    const p = window.settling, until = p.start + 6000
    const quantile = (values, q) => values.length ? [...values].sort((a,b) => a-b)[Math.min(values.length-1, Math.floor(values.length*q))] : null
    const gaps = p.frames.slice(1).map((at,i) => at-p.frames[i])
    const blocking = p.tasks.reduce((sum, task) => sum + Math.max(0, Math.min(until, task.startTime+task.duration)-Math.max(p.start,task.startTime)), 0)
    return { windowMs:6000, firstFrameAtMs:p.start,
      rafTicks:p.raf.length, rafGapP95Ms:quantile(p.raf,.95), longestRafGapMs:Math.max(0,...p.raf),
      submittedFrames:p.frames.length, submittedGapP95Ms:quantile(gaps,.95), longTaskOverlapMs:blocking,
      inputHandlerLatencyMs:p.pointer == null ? null : p.pointer-inputSentAt,
      inputSentOffsetMs:inputSentAt-p.startDate,
      inputSimulationLatencyMs:p.simulated == null ? null : p.simulated-inputSentAt,
      inputSubmittedLatencyMs:p.submitted == null ? null : p.submitted-inputSentAt,
      gpu:window.__walkProbeInput?.current.renderFrame?.gpu ?? null,
      modelRequests:window.__walkModelRequests ?? 0,
      renderTimes:(window.__walkRenderTimes ?? []).filter((frame) => frame.at >= p.start && frame.at <= until),
      canvasDpr:document.querySelector('canvas').width/document.querySelector('canvas').clientWidth }
  }, inputSentAt)
  await cdp.send('HeapProfiler.collectGarbage')
  const heap = (await cdp.send('Performance.getMetrics')).metrics.find((metric) => metric.name === 'JSHeapUsedSize').value
  const report = { measuredAt:new Date().toISOString(), environment:'Fresh headless Chromium software GPU; 375x900 touch viewport, 2 CPU/2GB hints, no CPU/network throttling, mocked backend. Fixed DPR and ambient time. Single run. RAF gaps describe main-thread availability, not actual FPS. Submitted movement is not displayed/GPU-complete movement. CDP touch timings include protocol latency.', config, ...result, activeJSHeapBytes:heap, errors }
  await mkdir(dirname(output), { recursive:true }); await writeFile(output, JSON.stringify(report,null,2)); console.log(JSON.stringify(report))
  await context.close()
} finally { await browser.close(); await new Promise((resolve) => server.httpServer.close(resolve)) }
