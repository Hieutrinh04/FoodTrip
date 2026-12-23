import process from 'node:process'
import {test,expect} from '@playwright/test'
import {mockBackend} from '../fixtures/backend.js'
import {SCENES} from '../../src/data/landmarks.js'

test.use({trace:'off'})
test('aerial landmark details survive switching between all eight destinations',async({page},info)=>{
  test.setTimeout(480000)
  await mockBackend(page)
  const errors=[]
  page.on('pageerror',error=>errors.push(error.message))
  page.on('console',msg=>{
    if(/shader error|VALIDATE_STATUS|WebGL.*INVALID_|context lost/i.test(msg.text()))errors.push(msg.text())
  })
  await page.addInitScript(()=>{
    localStorage.setItem('foodtrip.3d.low','1')
    localStorage.setItem('ft-motion','off')
    localStorage.setItem('foodtrip.walk.environment',JSON.stringify({period:'day',weather:'clear',quality:'smooth'}))
  })
  const ids=Object.keys(SCENES)
  const canvas=page.locator('canvas')
  await page.goto('/explore/3d/'+ids[0])
  for(const id of ids){
    if(id!==ids[0])await page.getByLabel('Địa điểm tham quan',{exact:true}).selectOption(id)
    await expect(canvas).toHaveAttribute('data-place-id',id,{timeout:60000})
    await expect(canvas).toHaveAttribute('data-scene-ready','ready',{timeout:60000})
    if(id===ids[0]) await page.getByRole('button',{name:'Toàn cảnh',exact:true}).click()
    await expect(page.getByRole('button',{name:'Đi bộ',exact:true})).toBeVisible()
    await expect.poll(async()=>Number(await canvas.getAttribute('data-camera-y')),{timeout:30000}).toBeGreaterThan(SCENES[id].radius)
    if(process.env.WALK_PREVIEW){
      console.log(id,await canvas.evaluate(el=>[el.dataset.calls,el.dataset.tris,el.dataset.fps,el.dataset.geos]))
      await page.screenshot({path:'test-results/view-'+info.project.name+'-'+id+'.png'})
    }
    await expect(canvas).toHaveCount(1)
    expect(errors).toEqual([])
  }
  await page.getByRole('button',{name:'Đi bộ',exact:true}).click()
  await expect.poll(async()=>Number(await canvas.getAttribute('data-camera-y'))).toBeLessThan(15)
})

test('aerial water and lighting respond to weather changes and resume walking',async({page},info)=>{
  test.setTimeout(240000)
  await mockBackend(page)
  const errors=[]
  page.on('console',m=>{if(/shader error|VALIDATE_STATUS|WebGL.*INVALID_|context lost/i.test(m.text()))errors.push(m.text())})
  page.on('pageerror',e=>errors.push(e.message))
  await page.addInitScript(()=>{
    localStorage.setItem('ft-motion','on')
    localStorage.setItem('foodtrip.walk.environment',JSON.stringify({period:'day',weather:'clear',quality:'smooth'}))
  })
  await page.goto('/explore/3d/cau-rong')
  const canvas=page.locator('canvas')
  await expect(canvas).toHaveAttribute('data-scene-ready','ready',{timeout:60000})
  await page.getByRole('button',{name:'Toàn cảnh',exact:true}).click()
  for(const [period,weather] of [['sunset','clear'],['night','rain'],['day','mist']]){
    await page.getByRole('button',{name:'Không gian',exact:true}).click()
    await page.getByLabel('Ánh sáng',{exact:true}).selectOption(period)
    await page.getByLabel('Thời tiết',{exact:true}).selectOption(weather)
    await page.locator('#walk-environment').getByRole('button',{name:'×',exact:true}).click()
    await expect(canvas).toHaveAttribute('data-period',period)
    await expect(canvas).toHaveAttribute('data-weather',weather)
    const start=Number(await canvas.getAttribute('data-render-frames'))
    await expect.poll(async()=>Number(await canvas.getAttribute('data-render-frames')),{timeout:40000}).toBeGreaterThan(start+12)
    await expect.poll(async()=>Number(await canvas.getAttribute('data-camera-y'))).toBeGreaterThan(SCENES['cau-rong'].radius)
    if(process.env.WALK_PREVIEW)await page.screenshot({path:'test-results/light-'+info.project.name+'-'+period+'.png'})
  }
  await page.getByRole('button',{name:'Đi bộ',exact:true}).click()
  await expect.poll(async()=>Number(await canvas.getAttribute('data-camera-y'))).toBeLessThan(15)
  expect(errors).toEqual([])
})
