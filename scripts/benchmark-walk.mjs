// Reproducible local profiling. Backend is mocked and third-party requests blocked.
// --baseline restores the previous batching/LOD/resolution through request fixtures,
// without changing repository files. Both modes fix ambient time for matched views.
import { chromium } from '@playwright/test'
import { createServer } from 'vite'
import { mkdir, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { mockBackend } from '../e2e/fixtures/backend.js'

const output = resolve(process.argv.find((arg) => arg.startsWith('--output='))?.slice(9) ?? 'test-results/walk-benchmark.json')
const baseline = process.argv.includes('--baseline')
const cpuRate = Number(process.argv.find(arg=>arg.startsWith('--cpu='))?.slice(6)??1)
if(!Number.isFinite(cpuRate)||cpuRate<1||cpuRate>6)throw new Error('--cpu must be between 1 and 6')
const server = await createServer({ envDir: false, mode: 'benchmark', server: { host: '127.0.0.1', port: 4181, strictPort: true, hmr: false }, define: {
  'import.meta.env.VITE_SUPABASE_URL': JSON.stringify('http://127.0.0.1:54329'),
  'import.meta.env.VITE_SUPABASE_ANON_KEY': JSON.stringify('sb_publishable_e2e_mock_only'),
  'import.meta.env.VITE_TRACK_ASIA_API_KEY': JSON.stringify(''),
  'import.meta.env.VITE_TRACK_ASIA_API_KEY_BACKUP': JSON.stringify(''),
  'import.meta.env.VITE_TRACK_ASIA_API_KEY_BACKUP_2': JSON.stringify(''),
  'import.meta.env.VITE_GOOGLE_MAPS_EMBED_KEY': JSON.stringify(''),
} })
await server.listen()
console.log('Benchmark server ready')
const browser = await chromium.launch({ headless: true })
console.log('Benchmark browser ready')
const report = { measuredAt: new Date().toISOString(), baseline, cpuRate, environment: 'Headless Chromium, development build, smooth profile; CPU throttling and viewport emulation are not physical-device or GPU testing. Ambient scene time is fixed at 12 seconds for matched views.', cases: [] }
try {
  const cases=process.argv.includes('--laptop')?[['chua-mot-cot',1280,800]]:[['chua-mot-cot',375,900],['cho-ben-thanh',375,900],['chua-mot-cot',1280,800]]
  for (const [id, width, height] of cases.slice(0,process.argv.includes('--quick')?1:3)) {
    console.log(`Profiling ${id} ${width}px, CPU ${cpuRate}x`)
    const context = await browser.newContext({ viewport: { width, height }, reducedMotion: 'reduce', serviceWorkers: 'block' })
    const page = await context.newPage(), errors = []
    const cdp=await context.newCDPSession(page)
    await cdp.send('Emulation.setCPUThrottlingRate',{rate:cpuRate})
    await page.addInitScript(()=>{
      window.__profileLongTasks=[]
      new PerformanceObserver(list=>{for(const entry of list.getEntries())window.__profileLongTasks.push({start:entry.startTime,duration:entry.duration})}).observe({type:'longtask',buffered:true})
    })
    page.on('pageerror', (error) => errors.push(error.message))
    await mockBackend(page)
    await page.route('**/src/components/explore3d/PlaceScene.jsx*', async (route) => {
      const response = await route.fetch(), source = await response.text()
      let body = source.replace(/const \{ gl, camera \} = useThree\(\);?/, `$&
        const benchmarkClock = useThree((state) => state.clock);
        useEffect(() => {Object.defineProperty(benchmarkClock, 'elapsedTime', {configurable:true, get:()=>12, set:()=>{}})}, [benchmarkClock]);`)
      if (body === source) throw new Error('Benchmark clock fixture did not match')
      if (baseline) {
        const restored = body.replace(/const nextScale = sampleRenderScale\([^;\n]+\);?/, 'const nextScale = null;')
        if (restored === body) throw new Error('Baseline resolution fixture did not match')
        body = restored
      }
      await route.fulfill({ response, body })
    })
    if (baseline) {
      await page.route('**/src/components/explore3d/parts.jsx*', async (route) => {
        const response = await route.fetch(), source = await response.text()
        const body = source.replace(/const near = characterDetail\([^;\n]+\);?/, 'const near = o.position.distanceToSquared(camera.position) < 24 * 24;')
        if (body === source) throw new Error('Baseline LOD fixture did not match')
        await route.fulfill({ response, body })
      })
      await page.route('**/src/lib/staticGeometry.js*', async (route) => {
        const response = await route.fetch(), source = await response.text()
        let body = source.replace('const geometry = mesh.geometry.clone()', 'const geometry = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone()')
        body = body.replace(/if \(!geometry.index\) \{[\s\S]*?geometry.setIndex\(new THREE.BufferAttribute\(indices, 1\)\);?\s*\}/, '')
        // The renderer now writes a final buffer directly. Restore the historical
        // unindexed bake/merge as well, so --baseline still measures that path.
        const replaced = body.replace('function mergeStaticGeometry(', 'function optimizedMergeStaticGeometry(')
        if (replaced === body) throw new Error('Baseline direct-merge fixture did not match')
        body = replaced + `
          function mergeStaticGeometry(parts, toBatch) {
            const baked = parts.map((part) => bakeStaticGeometry(part, toBatch));
            const result = new THREE.BufferGeometry();
            for (const name of ['position', 'normal', 'uv', 'color']) {
              const size = baked[0].attributes[name].itemSize;
              const data = new Float32Array(baked.reduce((sum, geometry) => sum + geometry.attributes[name].array.length, 0));
              let offset = 0;
              for (const geometry of baked) { data.set(geometry.attributes[name].array, offset); offset += geometry.attributes[name].array.length; }
              result.setAttribute(name, new THREE.BufferAttribute(data, size));
            }
            baked.forEach((geometry) => geometry.dispose());
            return result;
          }
        `
        if (body === source || body.includes('geometry.setIndex(new THREE.BufferAttribute(indices, 1))')) throw new Error('Baseline geometry fixture did not match')
        await route.fulfill({ response, body })
      })
    }
    await page.addInitScript(() => {
      localStorage.setItem('foodtrip.3d.low', '1'); localStorage.setItem('ft-motion', 'on')
      localStorage.setItem('foodtrip.walk.environment', JSON.stringify({ period: 'day', weather: 'clear', quality: 'smooth' }))
    })
    await page.goto(`http://127.0.0.1:4181/explore/3d/${id}`, { waitUntil: 'domcontentloaded', timeout: 90000 })
    await page.waitForFunction(() => document.querySelector('canvas')?.dataset.selfPose === 'idle', null, { timeout: 90000 })
    const readyMs = await page.evaluate(() => performance.now())
    await page.waitForFunction(() => Number(document.querySelector('canvas')?.dataset.renderFrames) >= 25 && Number(document.querySelector('canvas')?.dataset.calls) > 0, null, { timeout: 90000 })
    const measurement = await page.evaluate(async () => {
      const canvas = document.querySelector('canvas'), start = performance.now(), first = Number(canvas.dataset.renderFrames), samples = []
      const heapBefore = performance.memory?.usedJSHeapSize ?? null
      for (let i = 0; i < 24; i++) {
        await new Promise((resolve) => setTimeout(resolve, 250))
        samples.push({ calls: Number(canvas.dataset.calls), triangles: Number(canvas.dataset.tris), fps: Number(canvas.dataset.fps) })
      }
      const elapsedMs = performance.now() - start, context = canvas.getContext('webgl2'), extension = context?.getExtension('WEBGL_debug_renderer_info')
      const median = (key) => samples.map((sample) => sample[key]).sort((a, b) => a - b)[Math.floor(samples.length / 2)]
      return { elapsedMs, frames: Number(canvas.dataset.renderFrames) - first, fps: (Number(canvas.dataset.renderFrames) - first) * 1000 / elapsedMs,
        drawCalls: median('calls'), triangles: median('triangles'), geometries: Number(canvas.dataset.geos), programs: Number(canvas.dataset.progs),
        jsHeapBefore: heapBefore, jsHeapAfter: performance.memory?.usedJSHeapSize ?? null,
        renderer: extension ? context.getParameter(extension.UNMASKED_RENDERER_WEBGL) : 'unavailable', dpr: canvas.width / canvas.clientWidth, pixelWidth: canvas.width, pixelHeight: canvas.height }
    })
    const startup=await page.evaluate(()=>{
      const tasks=window.__profileLongTasks??[]
      return {longTasks:tasks.length,maxLongTaskMs:Math.max(0,...tasks.map(t=>t.duration)),blockingTimeMs:tasks.reduce((sum,t)=>sum+Math.max(0,t.duration-50),0)}
    })
    report.cases.push({ id, width, height, readyMs, ...measurement, ...startup, errors })
    await mkdir(dirname(output), { recursive: true }); await writeFile(output, JSON.stringify(report, null, 2))
    console.log(JSON.stringify(report.cases.at(-1)))
    await context.close()
  }
} finally { await browser.close(); await server.close() }
