import { test, expect } from '@playwright/test'
import { mockBackend } from '../fixtures/backend.js'

test.use({trace:'off',viewport:{width:1280,height:800},isMobile:false,hasTouch:false})

test('laptop: chuẩn bị cảnh, góc nhìn trong nhà rộng, WASD có bước chân và trả góc nhìn ngoài trời', async ({ page }, testInfo) => {
  test.setTimeout(300000)
  await mockBackend(page)
  await page.addInitScript(()=>{
    Object.defineProperty(navigator,'hardwareConcurrency',{get:()=>4})
    localStorage.setItem('ft-motion','on')
    localStorage.setItem('foodtrip.walk.environment',JSON.stringify({period:'day',weather:'clear',quality:'smooth'}))
    const original=WebGL2RenderingContext.prototype.drawElements
    window.preparedDraws=0
    WebGL2RenderingContext.prototype.drawElements=function(...args){
      if(this.canvas.dataset.preparingDraw)window.preparedDraws++
      return original.apply(this,args)
    }
  })
  await page.route('**/src/data/landmarks.js*',async route=>{
    const response=await route.fetch()
    await route.fulfill({response,body:`${await response.text()}\nSCENES['cho-ben-thanh'].spawn=[3.5,-4];\n`})
  })
  const errors=[]
  page.on('pageerror',error=>errors.push(error.message))
  page.on('console',message=>{if(message.type()==='error'&&/THREE|WebGL|shader/.test(message.text()))errors.push(message.text())})
  await page.goto('/explore/3d/cho-ben-thanh')
  const canvas=page.locator('canvas')
  await expect(canvas).toHaveAttribute('data-scene-ready','ready',{timeout:90000})
  await expect(canvas).toHaveAttribute('data-room','market',{timeout:45000})
  await expect.poll(async()=>Number(await canvas.getAttribute('data-camera-fov')),{timeout:45000}).toBeGreaterThan(60)
  expect(await page.evaluate(()=>window.preparedDraws)).toBeGreaterThan(0)
  expect(await page.getByRole('button',{name:'Không gian',exact:true}).evaluate(el=>getComputedStyle(el).backdropFilter)).toBe('none')
  await page.screenshot({path:testInfo.outputPath('laptop-wide-interior.png')})
  const z=Number(await canvas.getAttribute('data-walk-z'))
  await page.keyboard.down('w')
  try{
    await expect.poll(async()=>Math.abs(Number(await canvas.getAttribute('data-walk-z'))-z),{timeout:30000}).toBeGreaterThan(.15)
    await expect.poll(async()=>Number(await canvas.getAttribute('data-stride-weight')),{timeout:30000}).toBeGreaterThan(.2)
    const phase=Number(await canvas.getAttribute('data-gait-phase'))
    await expect.poll(async()=>Math.abs(Number(await canvas.getAttribute('data-gait-phase'))-phase),{timeout:30000}).toBeGreaterThan(.02)
    await page.screenshot({path:testInfo.outputPath('laptop-footstep.png')})
  }finally{await page.keyboard.up('w')}
  await expect(canvas).toHaveAttribute('data-self-pose','idle',{timeout:30000})
  await expect.poll(async()=>Number(await canvas.getAttribute('data-stride-weight')),{timeout:30000}).toBeLessThan(.02)
  await page.getByLabel('Địa điểm tham quan',{exact:true}).selectOption('chua-mot-cot')
  await expect(canvas).toHaveAttribute('data-place-id','chua-mot-cot',{timeout:90000})
  await expect(canvas).toHaveAttribute('data-scene-ready','ready',{timeout:45000})
  await expect.poll(async()=>Number(await canvas.getAttribute('data-camera-fov')),{timeout:45000}).toBeLessThan(51)
  expect(errors).toEqual([])
})
