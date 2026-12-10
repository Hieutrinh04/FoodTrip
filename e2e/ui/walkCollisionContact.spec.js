import { test, expect } from '@playwright/test'
import { mockBackend } from '../fixtures/backend.js'

test.use({trace:'off'})
for(const mobile of [false,true])test(`giữ chân và chặn tường mỏng bằng ${mobile?'cảm ứng':'bàn phím'}`,async({page},testInfo)=>{
  test.setTimeout(150000)
  await page.setViewportSize(mobile?{width:375,height:900}:{width:1000,height:720})
  await mockBackend(page)
  await page.addInitScript(()=>{
    localStorage.setItem('ft-motion','on')
    localStorage.setItem('foodtrip.walk.environment',JSON.stringify({period:'day',weather:'clear',quality:'smooth'}))
  })
  await page.route('**/src/components/explore3d/Surroundings.jsx*',route=>route.fulfill({contentType:'text/javascript',body:'export default function Scenery(){return null}'}))
  await page.route('**/src/components/explore3d/Walkables.jsx*',route=>route.fulfill({contentType:'text/javascript',body:`import React from '/node_modules/.vite/deps/react.js';export default function Model(){return React.createElement('mesh',{position:[1.215,.75,0]},React.createElement('boxGeometry',{args:[.03,1.5,8]}),React.createElement('meshStandardMaterial',{color:'#b8372a'}))}`}))
  await page.route('**/src/data/landmarks.js*',async route=>{
    const response=await route.fetch()
    await route.fulfill({response,body:`${await response.text()}\nSCENES['chua-mot-cot']={radius:8,ground:'stone',spawn:[0,0],floors:[],walls:[[1.2,-4,1.23,4,-1,2],[-4,-2,1.23,-1.97,-1,2]],rooms:[],spots:[],decor:[]};\n`})
  })
  const errors=[];page.on('pageerror',error=>errors.push(error.message))
  await page.goto('/explore/3d/chua-mot-cot')
  const canvas=page.locator('canvas')
  await expect(canvas).toHaveAttribute('data-scene-ready','ready',{timeout:60000})
  await expect.poll(async()=>Number(await canvas.getAttribute('data-foot-plants')),{timeout:30000}).toBe(2)
  expect(Number(await canvas.getAttribute('data-foot-error'))).toBeLessThan(.015)
  let cdp, box
  if(mobile){
    cdp=await page.context().newCDPSession(page)
    await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:5})
    box=await page.getByRole('group',{name:'Di chuyển',exact:true}).boundingBox()
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:box.x+box.width-15,y:box.y+box.height/2}]})
  }else{await page.keyboard.down('Shift');await page.keyboard.down('d')}
  try{
    await expect.poll(async()=>Number(await canvas.getAttribute('data-walk-x')),{timeout:30000}).toBeGreaterThan(.7)
    await expect(canvas).toHaveAttribute('data-self-pose','idle',{timeout:30000})
    const x=Number(await canvas.getAttribute('data-walk-x')), phase=Number(await canvas.getAttribute('data-gait-phase'))
    expect(x).toBeLessThanOrEqual(.851)
    expect(x).toBeGreaterThan(.849)
    const frames=Number(await canvas.getAttribute('data-render-frames'))
    await expect.poll(async()=>Number(await canvas.getAttribute('data-render-frames')),{timeout:30000}).toBeGreaterThan(frames+2)
    expect(Number(await canvas.getAttribute('data-walk-x'))).toBeCloseTo(x,3)
    expect(Number(await canvas.getAttribute('data-gait-phase'))).toBeCloseTo(phase,5)
    await expect.poll(async()=>Number(await canvas.getAttribute('data-foot-plants')),{timeout:30000}).toBeGreaterThanOrEqual(1)
    expect(Number(await canvas.getAttribute('data-foot-error'))).toBeLessThan(.015)
    // Continue diagonally into a second wall, then back out without releasing
    // the joystick. Neither the gait nor controls may get stuck at the corner.
    if(mobile)await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:box.x+box.width-15,y:box.y+15}]})
    else await page.keyboard.down('w')
    await expect.poll(async()=>Number(await canvas.getAttribute('data-walk-z')),{timeout:30000}).toBeLessThan(-1.619)
    await expect(canvas).toHaveAttribute('data-self-pose','idle',{timeout:30000})
    expect(Number(await canvas.getAttribute('data-walk-z'))).toBeGreaterThanOrEqual(-1.621)
    expect(Number(await canvas.getAttribute('data-walk-x'))).toBeGreaterThan(.849)
    if(mobile)await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:box.x+15,y:box.y+box.height/2}]})
    else {await page.keyboard.up('d');await page.keyboard.up('w');await page.keyboard.down('a')}
    await expect.poll(async()=>Number(await canvas.getAttribute('data-walk-x')),{timeout:30000}).toBeLessThan(.2)
    await page.screenshot({path:testInfo.outputPath('wall-foot-contact.png')})
  }finally{
    if(mobile)await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
    else{await page.keyboard.up('d');await page.keyboard.up('w');await page.keyboard.up('a');await page.keyboard.up('Shift')}
  }
  expect(errors).toEqual([])
})
