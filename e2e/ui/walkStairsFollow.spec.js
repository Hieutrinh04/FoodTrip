import { test, expect } from '@playwright/test'
import { mockBackend } from '../fixtures/backend.js'

test.use({trace:'off'})

for(const mobile of [false,true])test(`lên xuống cầu thang, chuyển đi/chạy và camera bám ${mobile?'điện thoại':'laptop'}`,async({page},testInfo)=>{
  test.setTimeout(240000)
  await page.setViewportSize(mobile?{width:375,height:900}:{width:1000,height:720})
  await mockBackend(page)
  await page.addInitScript(()=>{
    Object.defineProperty(navigator,'hardwareConcurrency',{get:()=>4})
    localStorage.setItem('ft-motion','on')
    localStorage.setItem('foodtrip.walk.environment',JSON.stringify({period:'day',weather:'clear',quality:'smooth'}))
  })
  // Keep the real stair geometry/collision model; start near its lower landing.
  await page.route('**/src/data/landmarks.js*',async route=>{
    const response=await route.fetch()
    await route.fulfill({response,body:`${await response.text()}\nSCENES['chua-mot-cot'].spawn=[0,11.5];\n`})
  })
  const errors=[];page.on('pageerror',error=>errors.push(error.message))
  await page.goto('/explore/3d/chua-mot-cot')
  const canvas=page.locator('canvas')
  await expect(canvas).toHaveAttribute('data-scene-ready','ready',{timeout:90000})
  await expect(canvas).toHaveAttribute('data-self-pose','idle',{timeout:30000})
  await page.evaluate(()=>{
    window.stairSamples=[]
    const el=document.querySelector('canvas')
    new MutationObserver(()=>{
      window.stairSamples.push({rise:Number(el.dataset.moveRise),y:Number(el.dataset.walkY)})
      if(window.stairSamples.length>300)window.stairSamples.shift()
    }).observe(el,{attributes:true,attributeFilter:['data-walk-y','data-move-rise']})
  })
  let cdp,box
  if(mobile){
    cdp=await page.context().newCDPSession(page)
    await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:5})
    box=await page.getByRole('group',{name:'Di chuyển',exact:true}).boundingBox()
  }
  const move=async(up,run)=>{
    if(mobile){
      const button=page.getByRole('button',{name:'Chạy',exact:true})
      if((await button.getAttribute('aria-pressed'))!==String(run))await button.click()
      await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:box.x+box.width/2,y:up?box.y+15:box.y+box.height-15}]})
    }else{
      if(run)await page.keyboard.down('Shift')
      await page.keyboard.down(up?'w':'s')
    }
  }
  const stop=async()=>{
    if(mobile)await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
    else{await page.keyboard.up('w');await page.keyboard.up('s');await page.keyboard.up('Shift')}
  }
  await move(true,true)
  try{
    await expect.poll(async()=>Number(await canvas.getAttribute('data-walk-y')),{timeout:60000}).toBeGreaterThan(1)
    expect(await page.evaluate(()=>window.stairSamples.some(sample=>sample.rise>.1&&sample.y>0))).toBe(true)
  }finally{await stop()}
  await expect(canvas).toHaveAttribute('data-self-pose','idle',{timeout:30000})
  const inspect=()=>canvas.evaluate(el=>({floor:Number(el.dataset.walkY),avatar:Number(el.dataset.avatarY),focus:Number(el.dataset.cameraFocusY),falling:el.dataset.airborne}))
  await expect.poll(async()=>Number(await canvas.getAttribute('data-foot-plants')),{timeout:30000}).toBeGreaterThanOrEqual(1)
  expect(Number(await canvas.getAttribute('data-foot-error'))).toBeLessThan(.015)
  let snapshot=await inspect()
  expect(snapshot.falling).toBe('false');expect(Math.abs(snapshot.avatar-snapshot.floor)).toBeLessThan(.01)
  expect(Math.abs(snapshot.focus-snapshot.avatar-1.15)).toBeLessThan(.46)
  await page.screenshot({path:testInfo.outputPath('stairs-ascent.png')})
  // Walk back down the same authored ramp; no hovering or airborne walk pose.
  await page.evaluate(()=>{window.stairSamples=[]})
  await move(false,false)
  try{
    await expect.poll(()=>page.evaluate(()=>window.stairSamples.some(sample=>sample.rise<-.1)),{timeout:30000}).toBe(true)
    await expect(canvas).toHaveAttribute('data-airborne','false')
    await expect.poll(async()=>Number(await canvas.getAttribute('data-walk-y')),{timeout:60000}).toBeLessThan(.05)
  }finally{await stop()}
  await expect(canvas).toHaveAttribute('data-self-pose','idle',{timeout:30000})
  snapshot=await inspect()
  expect(Math.abs(snapshot.avatar-snapshot.floor)).toBeLessThan(.01)
  await expect.poll(async()=>Number(await canvas.getAttribute('data-foot-plants')),{timeout:30000}).toBeGreaterThanOrEqual(1)
  expect(Number(await canvas.getAttribute('data-foot-error'))).toBeLessThan(.015)
  await page.screenshot({path:testInfo.outputPath('stairs-descent.png')})
  expect(errors).toEqual([])
})
