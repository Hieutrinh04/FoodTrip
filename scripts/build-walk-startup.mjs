// Isolated production A/B builds. --legacy reconstructs the allocation/cache
// paths from before this optimization through build-only source transforms.
// Repository source files are never rewritten by this script.
import { build } from 'vite'
import { resolve } from 'node:path'
import { readFile, writeFile } from 'node:fs/promises'

const facadeBaseline = process.argv.includes('--facade-baseline')
const legacy = process.argv.includes('--legacy')
const coldCache = process.argv.includes('--cold-cache')
const switchBaseline = process.argv.includes('--switch-baseline')
const fixedDpr = process.argv.includes('--fixed-dpr')
const settlingProbe = process.argv.includes('--settling-probe')
const rawEntry = process.argv.includes('--raw-entry')
const lanternBaseline=process.argv.includes('--lantern-baseline')
const roofBaseline=process.argv.includes('--roof-baseline')
const normalBaseline=process.argv.includes('--normal-baseline')
const cacheProbe=process.argv.includes('--cache-probe')
const priorityBaseline=process.argv.includes('--priority-baseline')
const staticRenderBaseline=process.argv.includes('--static-render-baseline')
const cpuProfile=process.argv.includes('--cpu-profile')
const entrySourceBaseline=process.argv.includes('--entry-source-baseline')
const waterBaseline=process.argv.includes('--water-baseline')
const renderHistoryBaseline=process.argv.includes('--render-history-baseline')
const roofReactFixture=entrySourceBaseline?await readFile(new URL('./fixtures/curvedRoofReact.jsx.txt',import.meta.url),'utf8'):null
if (legacy && coldCache) throw new Error('Choose either --legacy or --cold-cache')
const outDir = resolve(process.argv.find((arg) => arg.startsWith('--out='))?.slice(6) ?? resolve('test-results', switchBaseline ? 'switch-before-build' : fixedDpr ? 'switch-after-build' : legacy ? 'startup-before-build' : coldCache ? 'startup-cache-disabled-build' : 'startup-after-build'))
const replace = (code, pattern, replacement, label) => {
  const next = code.replace(pattern, replacement)
  if (next === code) throw new Error(`Startup baseline fixture did not match: ${label}`)
  return next
}
await build({ mode: 'e2e', build: { outDir, emptyOutDir: true, sourcemap: cpuProfile }, plugins: facadeBaseline || legacy || coldCache || switchBaseline || fixedDpr || settlingProbe || rawEntry || lanternBaseline || roofBaseline || normalBaseline || cacheProbe || priorityBaseline || staticRenderBaseline || entrySourceBaseline || waterBaseline || renderHistoryBaseline ? [{
  name: 'walk-startup-baseline', enforce: 'pre',
  transform(code, id) {
    if (cacheProbe && id.endsWith('/src/lib/warmSceneImages.js')) code += '\nglobalThis.__walkImageStats = () => warmSceneImages.stats()\n'
    if (cacheProbe && id.endsWith('/src/lib/facadeImages.js')) {
      code = replace(code, '  const W = 64 * cols', `  const probe = globalThis.__facadeProbe ??= { colourPaints: 0, glowPaints: 0 }; if (colour) probe.colourPaints++; if (glow) probe.glowPaints++;
  const W = 64 * cols`, 'facade paint counters')
    }
    if (facadeBaseline && id.endsWith('/src/lib/facadeImages.js')) {
      const start = code.indexOf('export function createFacadeImages(')
      if (start < 0) throw new Error('Facade fixture did not match')
      code = code.slice(0, start) + `export function createFacadeImages(args, cached, createCanvas = () => document.createElement('canvas')) {
        let images = cached
        if (!images) {
          images = [createCanvas(), createCanvas()]
          for (const canvas of images) { canvas.width = 64 * args[3]; canvas.height = 64 * args[2] }
          paintFacade(...args, ...images.map(canvas => canvas.getContext('2d')))
        }
        return { prepare() {}, colour: () => images[0], glow: () => images[1], snapshot: () => images.slice() }
      }`
    }
    if(renderHistoryBaseline&&id.endsWith('/src/components/explore3d/PlaceScene.jsx')){
      code=replace(code,'renderHistory.read(sceneKey, constrained ? 0.85 : 1)','(constrained ? 0.85 : 1)','unlearned initial DPR')
      code=replace(code,'history.read(sceneKey, resolution.current.scale)','resolution.current.scale','unlearned scene DPR')
    }
    if(entrySourceBaseline&&id.endsWith('/src/components/explore3d/kit.jsx')){
      const roofStart=code.indexOf('export function CurvedRoof('),roofEnd=code.indexOf('export function Column(',roofStart)
      if(roofStart<0||roofEnd<0)throw new Error('Roof fixture did not match')
      code="import { useRef } from 'react';\n"+code.slice(0,roofStart)+roofReactFixture.replace(', WALK_ROOF_CURL, WALK_ROOF_FINIAL','')+code.slice(roofEnd)
      code=replace(code,/  const object = useMemo\(\(\) => createLanternGroup[^\n]+\r?\n  return <primitive[^\n]+/,`  return <group position={at} dispose={null}>
      <mesh geometry={shapes.body} material={body} />
      {[-1,1].map(s=><mesh key={s} geometry={shapes.cap} material={gold} position={[0,s*size*.95,0]}/>)}
      <mesh geometry={shapes.tassel} material={gold} position={[0,-size*1.45,0]}/>
    </group>`,'React lantern placement')
      code=replace(code,'geometry={WALK_ROOF_CURL} scale={height} ','','roof curl source')
      code=replace(code,'rotation={[0, 0, s * -0.6]} castShadow>','rotation={[0, 0, s * -0.6]} castShadow><torusGeometry args={[height*.13,height*.035,6,12,Math.PI*1.2]}/>','roof curl geometry')
      code=replace(code,'geometry={WALK_ROOF_FINIAL} scale={height} ','','roof finial source')
      code=replace(code,'position={[0, height * 1.06, 0]} castShadow>','position={[0, height * 1.06, 0]} castShadow><sphereGeometry args={[height*.1,12,10]}/>','roof finial geometry')
    }
    if(waterBaseline&&id.endsWith('/src/components/explore3d/kit.jsx'))code=replace(code,'PAINTERS.water = paintWaterTexture',`PAINTERS.water = (g,b,w,h)=>{
      g.fillStyle='#e1e8e1';g.fillRect(0,0,w,h);
      for(let y=0;y<h;y+=2)for(let x=0;x<w;x+=2){
        const wave=Math.sin(x/w*Math.PI*12+Math.sin(y/h*Math.PI*4))*.55+Math.cos(y/h*Math.PI*16+x/w*Math.PI*4)*.45;
        const shade=Math.round(128+wave*48);b.fillStyle=\`rgb(\${shade},\${shade},\${shade})\`;b.fillRect(x,y,2,2);
        g.fillStyle=\`rgba(255,255,245,\${Math.max(0,wave)*.14})\`;g.fillRect(x,y,2,2);
      }
    }`,'canvas water reference')
    if(cacheProbe&&id.endsWith('/src/components/explore3d/WalkFirstFrame.jsx')){
      code=replace(code,'    pending.current = state','    state.phases = { mountedAt: performance.now(), frames: [] }; globalThis.__walkEntryPhases = state.phases;\n    pending.current = state','entry phase state')
      code=replace(code,'      const warmup = warmWalkShaders(gl, world.current, camera, scene)','      const warmStarted = performance.now();\n      const warmup = warmWalkShaders(gl, world.current, camera, scene); state.phases.warmCallMs = performance.now()-warmStarted','shader timing')
      code=replace(code,'warmup.then(() => {','warmup.then(() => { state.phases.warmWaitMs = performance.now()-warmStarted;','shader wait timing')
      code=replace(code,'prepareWalkDraw(gl, scene, camera);','const prepStarted=performance.now(); prepareWalkDraw(gl, scene, camera); state.phases.prepareMs=performance.now()-prepStarted;','upload timing')
      code=replace(code,'    gl.render(scene, camera)','    const entryRenderStarted=performance.now(); gl.render(scene, camera);\n    if(!state.announced) { state.phases.firstRenderMs=performance.now()-entryRenderStarted;state.phases.readyAt=performance.now() }\n    else if(performance.now()-state.phases.readyAt<6000)state.phases.frames.push({at:performance.now(),ms:performance.now()-entryRenderStarted})','first/settling render timing')
    }
    if(staticRenderBaseline&&id.endsWith('/src/components/explore3d/PlaceScene.jsx')){
      code=replace(code,/memo\((SceneContents|SceneSwitch|Surroundings|Grounds|Walkable|WalkGarden)\)/g,'$1','static render boundaries')
      code=replace(code,'const gl = useThree(state => state.gl), camera = useThree(state => state.camera)','const { gl, camera } = useThree()','whole renderer subscription')
      code=replace(code,'const gl = useThree(state => state.gl), rendered = useThree(state => state.scene), clock = useThree(state => state.clock)','const { gl, scene: rendered, clock } = useThree()','whole scene subscription')
    }
    if(priorityBaseline&&id.endsWith('/src/components/explore3d/StaticBatch.jsx'))code=replace(code, "'geometry', out.userData.warmPriority)", "'geometry', 0)", 'FIFO buffer cache')
    if(cacheProbe&&id.endsWith('/src/components/explore3d/StaticBatch.jsx')){
      code=replace(code,'    const merged = cached ?', '    const probeStarted = performance.now();\n    const merged = cached ?', 'cache timing start')
      code=replace(code,'    if (!merged.boundingSphere)', `    ;(globalThis.__walkCacheProbe ??= []).push({ key: warmKey, hit: Boolean(cached), scenery, ms: performance.now()-probeStarted, bytes: Object.values(merged.attributes).reduce((n,a)=>n+a.array.byteLength,merged.index?.array.byteLength??0) });
    if (!merged.boundingSphere)`, 'cache timing result')
      code=replace(code,'    out.matrixAutoUpdate = false','    globalThis.__walkCacheProbe.at(-1).priority = out.userData.warmPriority;\n    out.matrixAutoUpdate = false','cache priority probe')
    }
    if(cacheProbe&&id.endsWith('/src/components/explore3d/parts.jsx'))code=replace(code,'  const sceneryBudget =','  globalThis.__walkHouseRenders=(globalThis.__walkHouseRenders??0)+1;\n  const sceneryBudget =','house render probe')
    if(normalBaseline&&id.endsWith('/src/components/explore3d/StaticBatch.jsx'))code=replace(code,'{ compactNormals: scenery }','{ compactNormals: false }','float32 scenery normals')
    if(roofBaseline&&id.endsWith('/src/components/explore3d/parts.jsx'))code=replace(code,'sceneryBudget={sceneryBudget}','sceneryBudget={false}','original background roofs')
    if(lanternBaseline&&id.endsWith('/src/components/explore3d/kit.jsx')) {
      const start=code.indexOf('export function Lantern('),end=code.indexOf('/** A tree:',start)
      if(start<0||end<0)throw new Error('Lantern baseline fixture did not match')
      return {code:code.slice(0,start)+`export function Lantern({ at, size = 0.05, color = PAL.lantern, glow = 0.6 }) {
  const detail = useContext(SceneryDetailContext)
  return <group position={at}>
    <mesh><sphereGeometry args={[size, detail ? 14 : 8, detail ? 12 : 6]} /><meshStandardMaterial color={color} emissive={color} emissiveIntensity={glow} roughness={0.6} /></mesh>
    {[-1, 1].map((s) => <mesh key={s} position={[0, s * size * 0.95, 0]}><cylinderGeometry args={[size * 0.45, size * 0.45, size * 0.18, 10]} /><meshStandardMaterial color={PAL.gold} /></mesh>)}
    <mesh position={[0, -size * 1.45, 0]}><cylinderGeometry args={[size * 0.08, size * 0.02, size * 0.6, 6]} /><meshStandardMaterial color={PAL.gold} /></mesh>
  </group>
}

`+code.slice(end),map:null}
    }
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
        code = replace(code, /disposeWalkScene\(root, \[rendered.environment, rendered.background\], (?:retireMaterials|materials=>retireMaterials\(materials,gl\))\)/, '', 'automatic outgoing disposal')
        code = replace(code, '<group ref={world} dispose={null}>', '<group ref={world}>', 'automatic world disposal')
      }
      return { code, map: null }
    }
    if ((switchBaseline || legacy) && id.endsWith('/src/components/layout/Layout.jsx')) {
      return { code: replace(code, "key={isWalk ? 'walk-session' : location.pathname}", 'key={location.pathname}', 'recreated walk Canvas'), map: null }
    }
    if (coldCache) return id.endsWith('/src/lib/warmSceneImages.js') || id.endsWith('/src/lib/warmSceneBuffers.js')
      ? { code: replace(code, 'maxBytes = 4 * 1024 * 1024', 'maxBytes = 0', 'disabled warm cache').replace(/maxBytes:budget\.(buffers|images)/g,'maxBytes:0'), map: null }
      : null
    if (!legacy) return facadeBaseline || settlingProbe || rawEntry || roofBaseline || normalBaseline || cacheProbe || priorityBaseline || staticRenderBaseline || entrySourceBaseline || waterBaseline || renderHistoryBaseline ? { code, map: null } : null
    if (id.endsWith('/src/lib/warmSceneImages.js') || id.endsWith('/src/lib/warmSceneBuffers.js')) {
      return { code: replace(code, 'maxBytes = 4 * 1024 * 1024', 'maxBytes = 0', 'historical cache policy').replace(/maxBytes:budget\.(buffers|images)/g,'maxBytes:0'), map: null }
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
await writeFile(resolve(outDir, 'benchmark-config.json'), JSON.stringify({ facadeBaseline, legacy, coldCache, switchBaseline, fixedDpr, settlingProbe, rawEntry,lanternBaseline,roofBaseline,normalBaseline,cacheProbe,priorityBaseline,staticRenderBaseline,cpuProfile,entrySourceBaseline,waterBaseline,renderHistoryBaseline, ambientTime: fixedDpr ? 12 : null }))
