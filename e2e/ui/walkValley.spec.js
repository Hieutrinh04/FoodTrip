import { test,expect } from '@playwright/test'
import { mockBackend } from '../fixtures/backend.js'

test.use({trace:'off'})
test('Tràng An renders moving water, reeds and fog from the pier and above',async({page},info)=>{
  test.setTimeout(150000)
  const mock=await mockBackend(page)
  const errors=[]
  page.on('console',m=>{
    if(m.type()==='error' && /shader|webgl|three|buffergeometry/i.test(m.text())) errors.push(m.text())
  })
  await page.addInitScript(()=>{
    localStorage.setItem('foodtrip.3d.low','1')
    localStorage.setItem('ft-motion','on')
    localStorage.setItem('foodtrip.walk.environment',JSON.stringify({period:'sunset',weather:'rain',quality:'smooth'}))
  })
  await page.goto('/explore/3d/trang-an')
  const canvas=page.locator('canvas')
  await expect(canvas).toHaveAttribute('data-scene-ready','ready',{timeout:85000})
  await expect(canvas).toHaveAttribute('data-precipitation','on')
  const report=[]
  for(const mode of ['pier','aerial']) {
    if(mode==='aerial'){
      await page.getByRole('button',{name:'Toàn cảnh',exact:true}).click()
      await expect.poll(()=>canvas.evaluate(el=>+el.dataset.cameraY),{timeout:25000}).toBeGreaterThan(30)
    }
    const start=await canvas.evaluate(el=>+el.dataset.frames)
    await expect.poll(()=>canvas.evaluate(el=>+el.dataset.frames),{timeout:25000}).toBeGreaterThan(start+5)
    await page.screenshot({path:info.outputPath(mode+'.png')})
    report.push(await canvas.evaluate(({dataset:d})=>({calls:d.calls,tris:d.tris,fps:d.fps,textures:d.textures})))
  }
  console.log('valley stats',JSON.stringify(report))
  expect(errors).toEqual([])
  mock.assertNoErrors()
})
