import {test,expect} from '@playwright/test'
import {mockBackend} from '../fixtures/backend.js'

test.use({trace:'off'})
for(const mobile of [false,true])test(`khởi bước, dừng và bước xoay tại chỗ ${mobile?'cảm ứng':'bàn phím'}`,async({page},testInfo)=>{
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
    await route.fulfill({response,body:`${await response.text()}\nSCENES['chua-mot-cot']={radius:8,ground:'stone',spawn:[0,0],floors:[],walls:[],rooms:[],spots:[{id:'incense',kind:'incense',at:[-1,1]}],decor:[]};\n`})
  })
  const errors=[];page.on('pageerror',error=>errors.push(error.message))
  await page.goto('/explore/3d/chua-mot-cot')
  const canvas=page.locator('canvas')
  await expect(canvas).toHaveAttribute('data-scene-ready','ready',{timeout:60000})
  let cdp,box
  if(mobile){
    cdp=await page.context().newCDPSession(page)
    await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:5})
    box=await page.getByRole('group',{name:'Di chuyển',exact:true}).boundingBox()
  }
  try{
    if(mobile)await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:box.x+box.width/2,y:box.y+box.height/2+20}]})
    else await page.keyboard.down('s')
    await expect.poll(async()=>Number(await canvas.getAttribute('data-walk-z')),{timeout:30000}).toBeGreaterThan(.3)
  }finally{
    if(mobile)await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
    else await page.keyboard.up('s')
  }
  await expect(canvas).toHaveAttribute('data-self-pose','idle',{timeout:30000})
  await expect(canvas).toHaveAttribute('data-foot-transition','grounded',{timeout:30000})
  await expect.poll(async()=>Number(await canvas.getAttribute('data-foot-plants')),{timeout:30000}).toBe(2)
  const position=await canvas.evaluate(el=>({x:Number(el.dataset.walkX),z:Number(el.dataset.walkZ),steps:Number(el.dataset.restSteps)}))
  expect(Math.hypot(position.x+1,position.z-1),`interaction remains in reach: ${JSON.stringify(position)}`).toBeLessThan(1.8)
  // Exercise the actual stationary turn towards a nearby interaction.
  await page.getByRole('button',{name:/Thắp hương/}).click({timeout:10000})
  await expect.poll(async()=>Number(await canvas.getAttribute('data-rest-steps')),{timeout:30000}).toBeGreaterThan(position.steps)
  await expect(canvas).toHaveAttribute('data-self-pose','idle',{timeout:30000})
  await expect(canvas).toHaveAttribute('data-foot-transition','grounded',{timeout:30000})
  await expect.poll(async()=>Number(await canvas.getAttribute('data-foot-plants')),{timeout:30000}).toBe(2)
  expect(Number(await canvas.getAttribute('data-walk-x'))).toBeCloseTo(position.x,3)
  expect(Number(await canvas.getAttribute('data-walk-z'))).toBeCloseTo(position.z,3)
  expect(Number(await canvas.getAttribute('data-foot-error'))).toBeLessThan(.015)
  const heading=Number(await canvas.getAttribute('data-avatar-heading'))
  expect(Math.abs(Math.atan2(Math.sin(heading),Math.cos(heading)))).toBeGreaterThan(.6)
  await page.screenshot({path:testInfo.outputPath('rest-pivot.png')})
  expect(errors).toEqual([])
})
