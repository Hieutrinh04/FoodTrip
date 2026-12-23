// Fresh production scene: measure the first six seconds after the first frame,
// including trusted touch -> input handler -> simulation -> submitted movement.
// RAF gaps measure main-thread availability, NOT displayed frames or GPU FPS.
import { chromium } from '@playwright/test'
import { preview } from 'vite'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { mockBackend } from '../e2e/fixtures/backend.js'
import { LANDMARKS } from '../src/data/landmarks.js'

const arg = (name, fallback) => process.argv.find((value) => value.startsWith(`--${name}=`))?.slice(name.length + 3) ?? fallback
const outDir = resolve(arg('dir', 'test-results/settling-after-build'))
const output = resolve(arg('output', 'test-results/walk-settling.json'))
const width=Number(arg('width','375')),cpuRate=Number(arg('cpu','1'))
const sceneId=arg('scene','chua-mot-cot'),revisit=process.argv.includes('--revisit')
const viaHome=process.argv.includes('--via-home'),warmMs=Number(arg('warm-ms','0'))
if(viaHome&&!revisit||!Number.isFinite(warmMs)||warmMs<0||warmMs>30000)throw new Error('Invalid revisit warm-up')
if(!LANDMARKS.some(place=>place.id===sceneId))throw new Error('Unknown scene')
if(![375,1280].includes(width)||!Number.isFinite(cpuRate)||cpuRate<1||cpuRate>6)throw new Error('Invalid viewport or CPU rate')
const config = JSON.parse(await readFile(resolve(outDir, 'benchmark-config.json'), 'utf8'))
if (!config.settlingProbe) throw new Error('Build with --settling-probe before measuring')
const server = await preview({ build: { outDir }, preview: { host: '127.0.0.1', port: 4181, strictPort: true } })
const browser = await chromium.launch({ headless: true, args: ['--enable-precise-memory-info'] })
try {
  const context = await browser.newContext({ viewport: { width, height: 900 }, isMobile: width<768, hasTouch: width<768, reducedMotion: 'reduce', serviceWorkers: 'block' })
  const page = await context.newPage(), cdp = await context.newCDPSession(page), errors = []
  await cdp.send('Performance.enable'); await mockBackend(page)
  await cdp.send('Emulation.setCPUThrottlingRate',{rate:cpuRate})
  page.on('pageerror', (error) => errors.push(error.message))
  let shown
  let firstFrame = new Promise((resolve) => { shown = resolve })
  await page.exposeBinding('walkShown', () => shown())
  await page.addInitScript(({sceneId}) => {
    Object.defineProperty(navigator, 'hardwareConcurrency', { get: () => 2 })
    Object.defineProperty(navigator, 'deviceMemory', { get: () => 2 })
    localStorage.setItem('ft-motion', 'on')
    localStorage.setItem('foodtrip.walk.environment', JSON.stringify({ period: 'day', weather: 'clear', quality: 'smooth' }))
    const p = window.settling = { openedAt:performance.now(),expectedScene:sceneId,start: null, firstPose: null, pointer: null, simulated: null, submitted: null, raf: [], frames: [], tasks: [], allFrames:[] }
    const moved = (position) => p.firstPose && position && Math.hypot(position.x - p.firstPose.x, position.z - p.firstPose.z) > 0.005
    window.__walkOnPosition = (position) => { if (p.pointer && !p.simulated && moved(position)) p.simulated = Date.now() }
    window.addEventListener('pointerdown', (event) => { if (event.target.closest?.('[aria-label="Di chuyển"]')) p.pointer ??= Date.now() }, true)
    window.addEventListener('keydown',event=>{if(event.code==='KeyW')p.pointer??=Date.now()},true)
    new PerformanceObserver((entries) => { p.tasks.push(...entries.getEntries().map(({ startTime, duration }) => ({ startTime, duration }))) }).observe({ type: 'longtask', buffered: true })
    let lastRaf = null, generation = 0
    function heartbeat(token) {
      if(token!==generation)return
      const at = performance.now()
      if (p.start != null) {
        const until = p.start + 6000
        if (lastRaf != null && lastRaf < until) p.raf.push(Math.min(at, until) - lastRaf)
        lastRaf = Math.max(p.start, at)
        if (at > until) return
      }
      requestAnimationFrame(()=>heartbeat(token))
    }
    requestAnimationFrame(()=>heartbeat(0))
    window.resetSettling=()=>{
      Object.assign(p,{openedAt:performance.now(),start:null,firstPose:null,pointer:null,simulated:null,submitted:null,raf:[],frames:[],tasks:[],allFrames:[]})
      p.imageCacheAtReturn = window.__walkImageStats?.() ?? null
      window.__walkRenderTimes=[];window.__walkModelRequests=0
      if(window.__facadeProbe)window.__facadeProbe={colourPaints:0,glowPaints:0}
      lastRaf=null;const token=++generation;requestAnimationFrame(()=>heartbeat(token))
    }
    window.__walkOnRender = (_, at) => {
      if(document.querySelector('canvas')?.dataset.placeId!==p.expectedScene)return
      p.allFrames.push(at)
      const position = window.__walkProbeInput?.current.position
      if (p.start == null) {
        p.start = at; p.startDate = Date.now(); lastRaf = at; p.firstPose = { ...position }; window.walkShown()
      }
      if (at <= p.start + 6000) p.frames.push(at)
      if (p.pointer && !p.submitted && moved(position)) p.submitted = Date.now()
    }
  },{sceneId})
  await page.goto(`http://127.0.0.1:4181/explore/3d/${sceneId}`, { waitUntil: 'domcontentloaded' })
  if(revisit){
    await page.waitForFunction(id=>document.querySelector('canvas')?.dataset.placeId===id&&document.querySelector('canvas')?.dataset.sceneReady==='ready',sceneId,{timeout:90000})
    if(warmMs)await page.waitForTimeout(warmMs)
    const between=sceneId==='chua-mot-cot'?'chua-cau':'chua-mot-cot'
    await page.evaluate(path=>{history.pushState(history.state,'',path);dispatchEvent(new PopStateEvent('popstate',{state:history.state}))},viaHome?'/':`/explore/3d/${between}`)
    if(viaHome){await page.waitForSelector('canvas',{state:'detached',timeout:60000});await page.waitForTimeout(750)}
    else await page.waitForFunction(id=>document.querySelector('canvas')?.dataset.placeId===id&&document.querySelector('canvas')?.dataset.sceneReady==='ready',between,{timeout:90000})
    firstFrame=new Promise(resolve=>{shown=resolve})
    await page.evaluate(id=>{window.resetSettling();history.pushState(history.state,'',`/explore/3d/${id}`);dispatchEvent(new PopStateEvent('popstate',{state:history.state}))},sceneId)
  }
  const stick = width<768?await page.getByRole('group', { name: 'Di chuyển', exact: true }).boundingBox():null
  await Promise.race([firstFrame, new Promise((_, reject) => { const timer = setTimeout(() => reject(new Error('No first frame')), 90000); timer.unref() })])
  const inputSentAt = Date.now()
  if(stick)await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: stick.x + stick.width / 2, y: stick.y + 15 }] })
  else await cdp.send('Input.dispatchKeyEvent',{type:'keyDown',key:'w',code:'KeyW',windowsVirtualKeyCode:87})
  await page.waitForTimeout(6500)
  if(stick)await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  else await cdp.send('Input.dispatchKeyEvent',{type:'keyUp',key:'w',code:'KeyW',windowsVirtualKeyCode:87})
  const result = await page.evaluate((inputSentAt) => {
    const p = window.settling, until = p.start + 6000
    const quantile = (values, q) => values.length ? [...values].sort((a,b) => a-b)[Math.min(values.length-1, Math.floor(values.length*q))] : null
    const gaps = p.frames.slice(1).map((at,i) => at-p.frames[i])
    const blocking = p.tasks.reduce((sum, task) => sum + Math.max(0, Math.min(until, task.startTime+task.duration)-Math.max(p.start,task.startTime)), 0)
    return { windowMs:6000, firstFrameAtMs:p.start,entryToFirstFrameMs:p.start-p.openedAt,
      rafTicks:p.raf.length, rafGapP95Ms:quantile(p.raf,.95), longestRafGapMs:Math.max(0,...p.raf),
      submittedFrames:p.frames.length, submittedGapP95Ms:quantile(gaps,.95), longTaskOverlapMs:blocking,
      inputHandlerLatencyMs:p.pointer == null ? null : p.pointer-inputSentAt,
      inputSentOffsetMs:inputSentAt-p.startDate,
      inputSimulationLatencyMs:p.simulated == null ? null : p.simulated-inputSentAt,
      inputSubmittedLatencyMs:p.submitted == null ? null : p.submitted-inputSentAt,
      gpu:window.__walkProbeInput?.current.renderFrame?.gpu ?? null,
      modelRequests:window.__walkModelRequests ?? 0,
      renderTimes:(window.__walkRenderTimes ?? []).filter((frame) => frame.at >= p.start && frame.at <= until),
      facadePaints: window.__facadeProbe ?? null,
      imageCacheAtReturn: p.imageCacheAtReturn ?? null,
      entryDpr:Number(document.querySelector('canvas').dataset.entryDpr),
      canvasDpr:document.querySelector('canvas').width/document.querySelector('canvas').clientWidth }
  }, inputSentAt)
  // Separately sample the settled scene after optional rig upgrades drain.
  await page.waitForTimeout(8000)
  const steadyStart=await page.evaluate(()=>performance.now())
  await page.waitForTimeout(6000)
  const steady=await page.evaluate(start=>{
    const end=performance.now(),frames=window.settling.allFrames.filter(t=>t>=start&&t<=end)
    return {windowMs:end-start,submittedFrames:frames.length,submittedFps:frames.length*1000/(end-start)}
  },steadyStart)
  if(process.argv.includes('--screenshot'))await page.screenshot({path:output.replace(/\.json$/,'.png')})
  await cdp.send('HeapProfiler.collectGarbage')
  const heap = (await cdp.send('Performance.getMetrics')).metrics.find((metric) => metric.name === 'JSHeapUsedSize').value
  const report = { measuredAt:new Date().toISOString(),width,cpuRate,sceneId,revisit,viaHome,warmMs,environment:'Headless Chromium software GPU; 2 CPU/2GB hints, mocked backend, no network throttle. DPR/ambient policy recorded in config. Single run; submitted FPS is renderer callback throughput, not displayed/GPU-complete FPS. Input timings include CDP protocol latency.', config, ...result,steady, activeJSHeapBytes:heap, errors }
  await mkdir(dirname(output), { recursive:true }); await writeFile(output, JSON.stringify(report,null,2)); console.log(JSON.stringify(report))
  await context.close()
} finally { await browser.close(); await new Promise((resolve) => server.httpServer.close(resolve)) }
