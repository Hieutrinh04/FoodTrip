import {test,expect} from '@playwright/test'
import {mockBackend} from '../fixtures/backend.js'

test.use({trace:'off'})

test('Chùa Cầu retains lantern detail in smooth/sharp and night, then releases shared assets',async({page},info)=>{
  test.setTimeout(300000)
  await mockBackend(page)
  await page.addInitScript(()=>{
    Object.defineProperty(navigator,'hardwareConcurrency',{get:()=>2})
    localStorage.setItem('ft-motion','off')
    localStorage.setItem('foodtrip.walk.environment',JSON.stringify({period:'day',weather:'clear',quality:'smooth'}))
    sessionStorage.setItem('foodtrip.walk.render-budget.v1',JSON.stringify([['chua-cau/day/clear',{scale:.55,at:Date.now()}]]))
    window.__shortNormalBindings=0
    const pointer=WebGL2RenderingContext.prototype.vertexAttribPointer
    WebGL2RenderingContext.prototype.vertexAttribPointer=function(index,size,type,normalized,stride,offset){
      if(size===3&&type===this.SHORT&&normalized)window.__shortNormalBindings++
      return pointer.call(this,index,size,type,normalized,stride,offset)
    }
  })
  await page.route('**/src/lib/facadeImages.js*', async route => {
    const response = await route.fetch(), body = await response.text()
    await route.fulfill({ response, body: body.replace('  const W = 64 * cols', `
      const probe = window.__facadePaints ??= { colour: 0, glow: 0 };
      if (colour) probe.colour++; if (glow) probe.glow++;
      const W = 64 * cols`) })
  })
  await page.route('**/src/lib/lanternAssets.js*',async route=>{
    const response=await route.fetch()
    await route.fulfill({response,body:await response.text()+`
      window.__lanternStats=()=>lanternAssets.stats();
      window.__lanternDisposed=0;
      const seenGeometry=new WeakSet(),originalGeometry=lanternAssets.geometry;
      lanternAssets.geometry=(...args)=>{
        const shapes=originalGeometry(...args);
        for(const geometry of Object.values(shapes))if(!seenGeometry.has(geometry)){
          seenGeometry.add(geometry);
          geometry.addEventListener('dispose',()=>window.__lanternDisposed++);
        }
        return shapes;
      };
    `})
  })
  await page.route('**/src/components/explore3d/WalkFirstFrame.jsx*',async route=>{
    const response=await route.fetch(),body=await response.text()
    expect(body).toContain('frame.serial++')
    await route.fulfill({response,body:body.replace('frame.serial++','(frame.serial++, gl.domElement.dataset.testFrames = String(frame.serial))')})
  })
  const errors=[]
  page.on('pageerror',error=>errors.push(error.message))
  page.on('console',message=>{if(message.type()==='error'&&/THREE|WebGL|shader/.test(message.text()))errors.push(message.text())})
  await page.goto('/explore/3d/chua-cau')
  const canvas=page.locator('canvas')
  await expect(canvas).toHaveAttribute('data-scene-ready','ready',{timeout:60000})
  await expect(canvas).toHaveAttribute('data-place-id','chua-cau')
  expect((await page.evaluate(()=>window.__lanternStats())).geometries).toBeGreaterThan(0)
  expect(await page.evaluate(()=>window.__shortNormalBindings)).toBeGreaterThan(0)
  expect((await page.evaluate(()=>window.__facadePaints)).glow).toBe(0)
  for(const [quality,period] of [['smooth','day'],['sharp','day'],['smooth','night']]){
    const frames=Number(await canvas.getAttribute('data-test-frames'))
    await page.getByRole('button',{name:'Không gian',exact:true}).click()
    await page.getByLabel('Chất lượng hình ảnh',{exact:true}).selectOption(quality)
    await page.getByLabel('Ánh sáng',{exact:true}).selectOption(period)
    await page.getByRole('button',{name:'Không gian',exact:true}).click()
    await expect(canvas).toHaveAttribute('data-quality',quality,{timeout:60000})
    await expect.poll(()=>page.evaluate(()=>JSON.parse(localStorage.getItem('foodtrip.walk.environment')).period)).toBe(period)
    await expect.poll(async()=>Number(await canvas.getAttribute('data-test-frames')),{timeout:60000}).toBeGreaterThan(frames+2)
    if(quality==='sharp')expect(await canvas.evaluate(element=>element.width/element.clientWidth)).toBeGreaterThanOrEqual(.99)
    await page.screenshot({path:info.outputPath(`chua-cau-${quality}-${period}.png`)})
    expect(await page.evaluate(()=>window.__lanternDisposed)).toBe(0)
  }
  const painted = await page.evaluate(()=>window.__facadePaints)
  expect(painted.glow).toBeGreaterThan(0)
  await page.getByRole('link',{name:'FoodTrip',exact:true}).click()
  await expect(canvas).toHaveCount(0,{timeout:60000})
  await expect.poll(()=>page.evaluate(()=>window.__lanternStats())).toEqual({geometries:0,materials:0})
  expect(await page.evaluate(()=>window.__facadePaints)).toEqual(painted)
  expect(errors).toEqual([])
})
