// Isolated production A/B builds. --legacy reconstructs the allocation/cache
// paths from before this optimization through build-only source transforms.
// Repository source files are never rewritten by this script.
import { build } from 'vite'
import { resolve } from 'node:path'
import { writeFile } from 'node:fs/promises'

const legacy = process.argv.includes('--legacy')
const coldCache = process.argv.includes('--cold-cache')
const switchBaseline = process.argv.includes('--switch-baseline')
const fixedDpr = process.argv.includes('--fixed-dpr')
const settlingProbe = process.argv.includes('--settling-probe')
const rawEntry = process.argv.includes('--raw-entry')
if (legacy && coldCache) throw new Error('Choose either --legacy or --cold-cache')
const outDir = resolve(process.argv.find((arg) => arg.startsWith('--out='))?.slice(6) ?? resolve('test-results', switchBaseline ? 'switch-before-build' : fixedDpr ? 'switch-after-build' : legacy ? 'startup-before-build' : coldCache ? 'startup-cache-disabled-build' : 'startup-after-build'))
const replace = (code, pattern, replacement, label) => {
  const next = code.replace(pattern, replacement)
  if (next === code) throw new Error(`Startup baseline fixture did not match: ${label}`)
  return next
}
await build({ mode: 'e2e', build: { outDir, emptyOutDir: true }, plugins: legacy || coldCache || switchBaseline || fixedDpr || settlingProbe || rawEntry ? [{
  name: 'walk-startup-baseline', enforce: 'pre',
  transform(code, id) {
    if (settlingProbe && id.endsWith('/src/components/explore3d/PlaceScene.jsx')) {
      code = replace(code, /  useSceneAssets\(\)\r?\n/, '$&  globalThis.__walkProbeInput = input;\n', 'settling input probe')
      code = replace(code, 'input.current.position = p', 'input.current.position = p; globalThis.__walkOnPosition?.(p)', 'settling movement probe')
    }
    if (settlingProbe && id.endsWith('/src/components/explore3d/WalkFirstFrame.jsx')) {
      code = replace(code, 'gl.render(scene, camera)', 'const renderStarted = performance.now(); gl.render(scene, camera); (globalThis.__walkRenderTimes ??= []).push({ at: renderStarted, duration: performance.now()-renderStarted }); globalThis.__walkOnRender?.(renderStarted, performance.now())', 'settling render duration')
    }
    if (rawEntry && id.endsWith('/src/components/explore3d/WalkFirstFrame.jsx')) code = replace(code, 'const PREPARE_ENTRY = true', 'const PREPARE_ENTRY = false', 'unprepared entry')
    if (rawEntry && id.endsWith('/src/pages/ExplorePlace.jsx')) code = replace(code, 'className="walk-scene relative', 'className="relative', 'previous mobile HUD')
    if (rawEntry && id.endsWith('/src/components/explore3d/WalkJoystick.jsx')) {
      code = replace(code, 'const rect = bounds.current', 'const rect = root.current.getBoundingClientRect()', 'previous joystick layout reads')
      code = replace(code, 'bounds.current = root.current.getBoundingClientRect()', 'bounds.current = null', 'previous joystick start')
    }
    if (settlingProbe && id.endsWith('/src/components/explore3d/parts.jsx')) {
      code = replace(code, 'if (!models[wanted])', 'if (!models[wanted]) globalThis.__walkModelRequests = (globalThis.__walkModelRequests ?? 0)+1; if (!models[wanted])', 'settling model requests')
    }
    if ((fixedDpr || switchBaseline) && id.endsWith('/src/components/explore3d/PlaceScene.jsx')) {
      if (fixedDpr) {
        code = replace(code, /const nextScale = sampleRenderScale\([^\n;]+\)/, 'const nextScale = null', 'fixed framebuffer resolution')
        code = replace(code, 'clock.start()', "Object.defineProperty(clock, 'elapsedTime', { configurable: true, get: () => 12, set: () => {} }); clock.start()", 'matched ambient time')
      }
      if (switchBaseline) {
        // Match the old per-Canvas lifecycle: lease in the DOM wrapper, and
        // normal Fiber disposal, rather than staged world disposal on one GL.
        code = replace(code, /  useSceneAssets\(\)\r?\n/, '', 'old asset lease')
        code = replace(code, 'function PlaceScene(props) {', 'function PlaceScene(props) { useSceneAssets();', 'per-Canvas lease')
        code = replace(code, 'disposeWalkScene(root, [rendered.environment, rendered.background], retireMaterials)', '', 'automatic outgoing disposal')
        code = replace(code, '<group ref={world} dispose={null}>', '<group ref={world}>', 'automatic world disposal')
      }
      return { code, map: null }
    }
    if ((switchBaseline || legacy) && id.endsWith('/src/components/layout/Layout.jsx')) {
      return { code: replace(code, "key={isWalk ? 'walk-session' : location.pathname}", 'key={location.pathname}', 'recreated walk Canvas'), map: null }
    }
    if (coldCache) return id.endsWith('/src/lib/warmSceneImages.js') || id.endsWith('/src/lib/warmSceneBuffers.js')
      ? { code: replace(code, 'maxBytes = 4 * 1024 * 1024', 'maxBytes = 0', 'disabled warm cache'), map: null }
      : null
    if (!legacy) return settlingProbe || rawEntry ? { code, map: null } : null
    if (id.endsWith('/src/lib/warmSceneImages.js') || id.endsWith('/src/lib/warmSceneBuffers.js')) {
      return { code: replace(code, 'maxBytes = 4 * 1024 * 1024', 'maxBytes = 0', 'historical cache policy'), map: null }
    }
    if (id.endsWith('/src/lib/sceneAssets.js')) {
      code = replace(code, 'register(cleanup) { cleanups.add(cleanup); return () => cleanups.delete(cleanup) }', 'register() { return () => {} }', 'persistent caches')
    } else if (id.endsWith('/src/components/explore3d/kit.jsx')) {
      code = replace(code, /function paint\(w, h, seed, draw, relief = true, colorImage = null\) \{/, '$& relief = true; colorImage = null;', 'eager relief')
      code = replace(code, /let bump = null\r?\n\s*REPEATS.set/, 'let bump = repeat(t.bump)\n    REPEATS.set', 'eager repeat copies')
    } else if (id.endsWith('/src/components/explore3d/Walkables.jsx')) {
      code = replace(code, '<StaticBatch detail={detail}>', '<StaticBatch detail>', 'roof detail')
    } else if (id.endsWith('/src/components/explore3d/parts.jsx')) {
      code = replace(code, /const \[models, setModels\] = useState\(\(\) => \{[\s\S]*?return \{ detailed: near, simple: !near \}\s*\}\)/,
        'const [models, setModels] = useState(() => ({ detailed: true, simple: true }))', 'eager NPC rigs')
    } else if (id.endsWith('/src/lib/staticGeometry.js')) {
      code = replace(code, 'export function mergeStaticGeometry(', 'export function optimizedMergeStaticGeometry(', 'temporary geometry buffers')
      code = `import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';\n${code}\n
        export function mergeStaticGeometry(parts, toBatch) {
          const baked = parts.map((part) => bakeStaticGeometry(part, toBatch));
          const merged = mergeGeometries(baked, false);
          baked.forEach((geometry) => geometry.dispose());
          return merged;
        }`
    }
    return { code, map: null }
  },
}] : [] })
await writeFile(resolve(outDir, 'benchmark-config.json'), JSON.stringify({ legacy, coldCache, switchBaseline, fixedDpr, settlingProbe, rawEntry, ambientTime: fixedDpr ? 12 : null }))
