import process from 'node:process'
import {test,expect} from '@playwright/test'
import {mockBackend} from '../fixtures/backend.js'
import {SCENES} from '../../src/data/landmarks.js'

const both = process.env.ORBIT_WALK === '1'
const hardware = process.env.ORBIT_GPU === '1'
test.use({trace:'off',reducedMotion:'no-preference',...(hardware ? {
  channel:'chromium', launchOptions:{args:['--enable-gpu','--use-angle=d3d11']},
} : {})})
test(both ? 'measure orbit, walking and turning' : 'measure continuous aerial orbit and zoom',async({page},info)=>{
  test.skip(!process.env.ORBIT_PERF,'Opt-in WebGL benchmark')
  test.setTimeout(720000)
  await mockBackend(page)
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(/shader error|VALIDATE_STATUS|WebGL.*INVALID_|context lost/i.test(m.text()))errors.push(m.text())})
  await page.addInitScript(period=>{
    localStorage.setItem('foodtrip.3d.low','1')
    localStorage.setItem('ft-motion','on')
    localStorage.setItem('foodtrip.walk.environment',JSON.stringify({period,weather:'clear',quality:'smooth'}))
  },process.env.ORBIT_NIGHT ? 'night' : 'day')
  const rates=(process.env.ORBIT_CPU || '1').split(',').map(Number)
  const cpu=rates.some(rate=>rate>1) ? await page.context().newCDPSession(page) : null
  const canvas=page.locator('canvas')
  const ids=Object.keys(SCENES).filter(id=>!process.env.ORBIT_ONLY || process.env.ORBIT_ONLY.split(',').includes(id))
  await page.goto('/explore/3d/'+ids[0])
  for(const id of ids){
    if(id!==ids[0])await page.getByLabel('Địa điểm tham quan',{exact:true}).selectOption(id)
    await expect(canvas).toHaveAttribute('data-place-id',id,{timeout:60000})
    await expect(canvas).toHaveAttribute('data-scene-ready','ready',{timeout:60000})
    if(both || id===ids[0]) await page.getByRole('button',{name:'Toàn cảnh',exact:true}).click()
    await expect(page.getByRole('button',{name:'Đi bộ',exact:true})).toBeVisible()
    await expect.poll(async()=>Number(await canvas.getAttribute('data-camera-y')),{timeout:30000}).toBeGreaterThan(SCENES[id].radius)
    if(id===ids[0]){
      const renderer=await canvas.evaluate(el=>{
        const gl=el.getContext('webgl2')
        const ext=gl.getExtension('WEBGL_debug_renderer_info')
        return ext && gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)
      })
      console.log('GPU',renderer)
      if(hardware){
        expect(renderer).toBeTruthy()
        expect(renderer).not.toMatch(/swiftshader|llvmpipe|basic render|software|warp/i)
      }
    }
    for(const walking of (both ? [false,true] : [false])){
      if(walking) {
        await page.getByRole('button',{name:'Đi bộ',exact:true}).click()
        await expect.poll(async()=>Number(await canvas.getAttribute('data-camera-y'))).toBeLessThan(15)
      }
      for(const multiplier of rates){
        // Restrict CPU only during the measured interaction, leaving GPU and scene loads unchanged.
        if(cpu)await cpu.send('Emulation.setCPUThrottlingRate',{rate:multiplier})
        if(walking) {
          await canvas.evaluate(el=>el.ownerDocument.activeElement?.blur())
          await page.keyboard.down('w')
        }
        const result=await canvas.evaluate((el,walk)=>new Promise(resolve=>{
          const x=+el.dataset.walkX,z=+el.dataset.walkZ
          let distance=0
          const frames=[]
          const fire=(name,x,y)=>el.dispatchEvent(new PointerEvent(name,{pointerId:1,button:0,buttons:1,clientX:x,clientY:y}))
          const step=({detail:f})=>{
            frames.push(f)
            if(walk)distance=Math.max(distance,Math.hypot(+el.dataset.walkX-x,+el.dataset.walkZ-z))
            const i=frames.length
            const t=(f.at-frames[0].at)/1000
            if(i===1)fire('pointerdown',100,360)
            fire('pointermove',100+145*t,360+40*Math.sin(t*1.3))
            const prev=i>1?(frames[i-2].at-frames[0].at)/1000:0
            if(!walk)for(const at of [2,4,5,6]){
              if(prev<at && t>=at)el.dispatchEvent(new WheelEvent('wheel',{deltaY:at===2||at===5?-110:110,cancelable:true}))
            }
            if(i<14||t<7.5)return
            el.removeEventListener('orbitframe',step)
            el.removeAttribute('data-measure-orbit')
            fire('pointerup',100+145*t,360)
            const start=frames.findIndex(v=>v.at-frames[0].at>=1500)
            const samples=frames.slice(start+1)
            const times=samples.map((v,j)=>v.at-frames[j+start].at).sort((a,b)=>a-b)
            const mean=key=>Math.round(samples.reduce((s,v)=>s+v[key],0)/samples.length)
            // Worst rolling second, including short freezes hidden by average FPS.
            let end=start, minFps=Infinity
            for(let j=start;j<frames.length && frames[j].at+1000<=f.at;j++){
              while(end<frames.length && frames[end].at<frames[j].at+1000)end++
              minFps=Math.min(minFps,end-j)
            }
            resolve({distance,minFps,late:times.filter(ms=>ms>1000/30).length,stutters:times.filter(ms=>ms>50).length,slow:times.filter(ms=>ms>34).length,frames:samples.length,fps:+(1000*samples.length/(f.at-frames[start].at)).toFixed(2),p95:Math.round(times[Math.ceil(times.length*0.95)-1]),calls:mean('calls'),tris:mean('tris'),width:mean('width'),yaw:Math.abs(f.yaw-frames[0].yaw)})
          }
          el.setAttribute('data-measure-orbit','')
          el.addEventListener('orbitframe',step)
        }),walking)
        if(walking) {
          await page.keyboard.up('w')
          expect(result.distance).toBeGreaterThan(.1)
        }
        if(cpu)await cpu.send('Emulation.setCPUThrottlingRate',{rate:1})
        if(process.env.ORBIT_SHOT)await page.screenshot({path:'test-results/'+process.env.ORBIT_SHOT+'-'+id+'-'+(walking?'walk':'wide')+'.png'})
        console.log((walking?'WALK ':'ORBIT ')+JSON.stringify({id,project:info.project.name,multiplier,...result}))
        expect(result.yaw).toBeGreaterThan(0.25)
        expect(result.calls).toBeGreaterThan(0)
        expect(errors).toEqual([])
      }
    }
    if(!both && process.env.ORBIT_PREVIEW){
      await page.screenshot({path:'test-results/orbit-'+info.project.name+'-'+id+'.png'})
      for(let n=0;n<4;n++)await page.getByRole('button',{name:'Phóng to',exact:true}).click()
      await expect.poll(async()=>Number(await canvas.getAttribute('data-camera-y'))).toBeLessThan(SCENES[id].radius*1.4)
      await page.screenshot({path:'test-results/close-'+info.project.name+'-'+id+'.png'})
    }
  }
  if(both)return
  if(process.env.ORBIT_METER){
    await page.getByRole('button',{name:'Không gian',exact:true}).click()
    await page.getByLabel('Hiện FPS khi xem toàn cảnh',{exact:true}).check()
    await page.locator('#walk-environment').getByRole('button',{name:'×',exact:true}).click()
    await expect(page.locator('.walk-fps')).toHaveText(/^\d+ FPS/)
    await page.screenshot({path:'test-results/meter-'+info.project.name+'.png'})
  }
  await page.getByRole('button',{name:'Đi bộ',exact:true}).click()
  await expect(page.locator('.walk-fps')).toHaveCount(0)
  await expect.poll(async()=>Number(await canvas.getAttribute('data-camera-y'))).toBeLessThan(15)
})
