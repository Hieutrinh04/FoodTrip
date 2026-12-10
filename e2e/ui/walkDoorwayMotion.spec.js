import {test,expect} from '@playwright/test'
import {mockBackend} from '../fixtures/backend.js'

test.use({trace:'off'})
for(const mobile of [false,true])test(`đổi hướng và qua cửa hai chiều bằng ${mobile?'cảm ứng':'bàn phím'}`,async({page},testInfo)=>{
  test.setTimeout(150000)
  await page.setViewportSize(mobile?{width:375,height:900}:{width:1000,height:720})
  await mockBackend(page)
  await page.addInitScript(()=>{
    localStorage.setItem('ft-motion','on')
    localStorage.setItem('foodtrip.walk.environment',JSON.stringify({period:'day',weather:'clear',quality:'smooth'}))
  })
  await page.route('**/src/components/explore3d/Surroundings.jsx*',route=>route.fulfill({contentType:'text/javascript',body:'export default function Scenery(){return null}'}))
  await page.route('**/src/components/explore3d/Walkables.jsx*',route=>route.fulfill({contentType:'text/javascript',body:`import React from '/node_modules/.vite/deps/react.js';const h=React.createElement;export default function Door(){return h('group',null,...[-2.75,2.75].map(x=>h('mesh',{key:x,position:[x,1.2,.06]},h('boxGeometry',{args:[4.5,2.4,.12]}),h('meshStandardMaterial',{color:'#a56c45'}))),h('mesh',{position:[0,2.25,.06]},h('boxGeometry',{args:[1,.3,.12]}),h('meshStandardMaterial',{color:'#a56c45'})))}`}))
  await page.route('**/src/data/landmarks.js*',async route=>{
    const response=await route.fetch()
    await route.fulfill({response,body:`${await response.text()}\nSCENES['chua-mot-cot']={radius:8,ground:'stone',spawn:[0,1.5],floors:[],walls:[[-5,0,-.5,.12],[.5,0,5,.12]],rooms:[],spots:[],decor:[]};\n`})
  })
  const errors=[];page.on('pageerror',error=>errors.push(error.message))
  await page.goto('/explore/3d/chua-mot-cot')
  const canvas=page.locator('canvas')
  await expect(canvas).toHaveAttribute('data-scene-ready','ready',{timeout:60000})
  await page.evaluate(()=>{
    window.turnSamples=[]
    const canvas=document.querySelector('canvas')
    new MutationObserver(()=>window.turnSamples.push(Number(canvas.dataset.turnRate))).observe(canvas,{attributes:true,attributeFilter:['data-turn-rate']})
  })
  let cdp,box
  if(mobile){
    cdp=await page.context().newCDPSession(page)
    await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:5})
    box=await page.getByRole('group',{name:'Di chuyển',exact:true}).boundingBox()
  }
  try{
    if(mobile)await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:box.x+box.width/2,y:box.y+15}]})
    else await page.keyboard.down('w')
    await expect.poll(async()=>Number(await canvas.getAttribute('data-walk-z')),{timeout:30000}).toBeLessThan(-.8)
    if(mobile)await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:box.x+box.width/2,y:box.y+box.height-15}]})
    else {await page.keyboard.up('w');await page.keyboard.down('s')}
    await expect.poll(async()=>Number(await canvas.getAttribute('data-walk-z')),{timeout:30000}).toBeGreaterThan(.7)
  }finally{
    if(mobile)await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
    else{await page.keyboard.up('w');await page.keyboard.up('s')}
  }
  await expect(canvas).toHaveAttribute('data-self-pose','idle',{timeout:30000})
  await expect.poll(async()=>{
    const yaw=Number(await canvas.getAttribute('data-avatar-heading'))
    return Math.abs(Math.atan2(Math.sin(yaw),Math.cos(yaw)))
  },{timeout:30000}).toBeLessThan(.03)
  expect(Math.abs(Number(await canvas.getAttribute('data-walk-x')))).toBeLessThan(.15)
  expect(Number(await canvas.getAttribute('data-foot-error'))).toBeLessThan(.015)
  const turns=await page.evaluate(()=>window.turnSamples)
  expect(turns.some(rate=>Math.abs(rate)>.1)).toBe(true)
  expect(turns.every(rate=>Number.isFinite(rate)&&Math.abs(rate)<=8.001)).toBe(true)
  await page.screenshot({path:testInfo.outputPath('doorway-motion.png')})
  expect(errors).toEqual([])
})
