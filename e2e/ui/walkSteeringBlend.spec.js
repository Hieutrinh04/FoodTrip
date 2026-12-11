import {test,expect} from '@playwright/test'
import {mockBackend} from '../fixtures/backend.js'

test.use({trace:'off'})
for(const mobile of [false,true])test(`đi–chạy và rẽ liên tục ${mobile?'cảm ứng hai ngón':'bàn phím'}`,async({page},testInfo)=>{
  test.setTimeout(180000)
  await page.setViewportSize(mobile?{width:375,height:900}:{width:1000,height:720})
  await mockBackend(page)
  await page.addInitScript(()=>{
    localStorage.setItem('ft-motion','on')
    localStorage.setItem('foodtrip.walk.environment',JSON.stringify({period:'day',weather:'clear',quality:'smooth'}))
  })
  for(const name of ['Surroundings','Walkables'])await page.route(`**/src/components/explore3d/${name}.jsx*`,route=>route.fulfill({contentType:'text/javascript',body:'export default function Scenery(){return null}'}))
  await page.route('**/src/data/landmarks.js*',async route=>{
    const response=await route.fetch()
    await route.fulfill({response,body:`${await response.text()}\nSCENES['chua-mot-cot']={radius:100,ground:'stone',spawn:[0,0],floors:[],walls:[],rooms:[],spots:[],decor:[]};\n`})
  })
  const errors=[];page.on('pageerror',error=>errors.push(error.message))
  await page.goto('/explore/3d/chua-mot-cot')
  const canvas=page.locator('canvas')
  await expect(canvas).toHaveAttribute('data-scene-ready','ready',{timeout:60000})
  await page.evaluate(()=>{
    window.steeringSamples=[]
    const canvas=document.querySelector('canvas')
    new MutationObserver(()=>window.steeringSamples.push({bank:Number(canvas.dataset.bodyRoll),run:Number(canvas.dataset.runBlend),yaw:Number(canvas.dataset.cameraOrbitYaw),yawRate:Number(canvas.dataset.cameraYawRate),pitchRate:Number(canvas.dataset.cameraPitchRate),roll:Number(canvas.dataset.cameraRoll),lag:Number(canvas.dataset.cameraLag),fov:Number(canvas.dataset.cameraFov)})).observe(canvas,{attributes:true,attributeFilter:['data-body-roll','data-camera-yaw-rate']})
  })
  let cdp,box,finger
  const runButton=page.getByRole('button',{name:'Chạy',exact:true})
  const toggle=async()=>{
    if(!mobile)return
    const run=await runButton.boundingBox()
    const tap={id:2,x:run.x+run.width/2,y:run.y+run.height/2}
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[finger,tap]})
    // Chromium ends the listed contact, not the remaining one. Keep id 1
    // pressed and release only the button's secondary contact.
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[tap]})
  }
  if(mobile){
    cdp=await page.context().newCDPSession(page)
    await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:5})
    box=await page.getByRole('group',{name:'Di chuyển',exact:true}).boundingBox()
    finger={id:1,x:box.x+box.width/2,y:box.y+box.height/2-40}
  }
  try{
    if(mobile)await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[finger]})
    else await page.keyboard.down('w')
    await expect.poll(async()=>Number(await canvas.getAttribute('data-move-speed')),{timeout:30000}).toBeGreaterThan(2)
    if(mobile){await toggle();await expect(runButton).toHaveAttribute('aria-pressed','true',{timeout:10000})}
    else await page.keyboard.down('Shift')
    await expect.poll(async()=>Number(await canvas.getAttribute('data-run-blend')),{timeout:30000}).toBeGreaterThan(.6)
    for(const right of [true,false,true]){
      await page.evaluate(()=>{window.steeringSamples=[]})
      if(mobile){
        finger={id:1,x:box.x+box.width/2+(right?28:-28),y:box.y+box.height/2-28}
        await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[finger]})
      }else{
        await page.keyboard.up(right?'a':'d');await page.keyboard.down(right?'d':'a')
      }
      await expect.poll(()=>page.evaluate(right=>window.steeringSamples.some(sample=>right?sample.bank>.01:sample.bank<-.01),right),{timeout:30000}).toBe(true)
    }
    if(mobile){await toggle();await expect(runButton).toHaveAttribute('aria-pressed','false',{timeout:10000})}
    else await page.keyboard.up('Shift')
    await expect.poll(async()=>Number(await canvas.getAttribute('data-run-blend')),{timeout:30000}).toBeLessThan(.2)
    expect(Number(await canvas.getAttribute('data-move-speed'))).toBeGreaterThan(1)
    expect(await page.evaluate(()=>window.steeringSamples.every(sample=>Math.abs(sample.bank)<=.101&&sample.run>=0&&sample.run<=1))).toBe(true)
  }finally{
    if(mobile)await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
    else for(const key of ['w','a','d','Shift'])await page.keyboard.up(key)
  }
  await expect(canvas).toHaveAttribute('data-self-pose','idle',{timeout:30000})
  await expect.poll(async()=>Number(await canvas.getAttribute('data-foot-plants')),{timeout:30000}).toBe(2)
  expect(Number(await canvas.getAttribute('data-foot-error'))).toBeLessThan(.015)
  if(mobile){
    await runButton.focus()
    await page.keyboard.press('Enter');await expect(runButton).toHaveAttribute('aria-pressed','true')
    await page.keyboard.press('Enter');await expect(runButton).toHaveAttribute('aria-pressed','false')
  }
  const tracking=await page.evaluate(()=>window.steeringSamples)
  expect(tracking.every(sample=>Math.abs(sample.yaw)<.001&&Math.abs(sample.roll)<.001&&sample.lag<=.801&&Math.abs(sample.fov-50)<.02)).toBe(true)
  const beforeLook=await canvas.evaluate(el=>({x:Number(el.dataset.walkX),z:Number(el.dataset.walkZ)}))
  // A fast manual orbit stays bounded and never becomes a walk-to tap.
  await page.evaluate(()=>{window.steeringSamples=[]})
  if(mobile){
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{id:3,x:210,y:430}]})
    await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{id:3,x:50,y:410}]})
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
  }else{
    await page.mouse.move(650,350);await page.mouse.down()
    await page.mouse.move(350,330,{steps:4});await page.mouse.up()
  }
  await expect.poll(()=>page.evaluate(()=>window.steeringSamples.some(sample=>Math.abs(sample.yawRate)>.05)),{timeout:30000}).toBe(true)
  expect(await page.evaluate(()=>window.steeringSamples.every(sample=>Math.abs(sample.yawRate)<=3.001&&Math.abs(sample.pitchRate)<=1.251&&Math.abs(sample.roll)<.001))).toBe(true)
  expect(Number(await canvas.getAttribute('data-walk-x'))).toBeCloseTo(beforeLook.x,3)
  expect(Number(await canvas.getAttribute('data-walk-z'))).toBeCloseTo(beforeLook.z,3)
  await page.screenshot({path:testInfo.outputPath('steering-blend.png')})
  expect(errors).toEqual([])
})
