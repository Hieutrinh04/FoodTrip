import {test,expect} from '@playwright/test'
import {mockBackend} from '../fixtures/backend.js'

test('mobile list defers map code until opened and keeps the map when toggling back',async({page},info)=>{
  test.setTimeout(120000)
  await mockBackend(page)
  const isPhone=info.project.use.viewport.width<1024
  const cdp=await page.context().newCDPSession(page)
  await cdp.send('Emulation.setCPUThrottlingRate',{rate:isPhone?4:1})
  const mapRequests=[]
  page.on('request',request=>{if(request.url().includes('/components/map/ExploreMap.jsx'))mapRequests.push(request.url())})
  await page.goto('/explore?city=hanoi')
  if(isPhone){
    await expect(page.getByRole('button',{name:'Bản đồ',exact:true})).toBeVisible()
    expect(mapRequests).toHaveLength(0)
    await page.getByRole('button',{name:'Bản đồ',exact:true}).click()
  }
  await expect.poll(()=>mapRequests.length,{timeout:60000}).toBe(1)
  await expect(page.getByText('Bản đồ khám phá tạm thời chưa khả dụng. Bạn vẫn có thể xem danh sách địa điểm.',{exact:true})).toBeVisible({timeout:60000})
  if(isPhone){
    await page.getByRole('button',{name:'Danh sách',exact:true}).click()
    await page.getByRole('button',{name:'Bản đồ',exact:true}).click()
    expect(mapRequests).toHaveLength(1)
  }
  const metrics=await page.evaluate(()=>({
    elapsedMs:performance.now(),
    mapModules:performance.getEntriesByType('resource').filter(e=>/ExploreMap\.jsx|maplibre-gl/.test(e.name)).map(e=>({name:new URL(e.name).pathname,decodedBytes:e.decodedBodySize,durationMs:e.duration})),
  }))
  await info.attach('deferred-map-profile',{body:JSON.stringify({viewport:info.project.use.viewport,cpuRate:isPhone?4:1,scope:'Development modules and deferred loading; no real map tile/GPU benchmark',...metrics},null,2),contentType:'application/json'})
  expect(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth)).toBe(false)
})
