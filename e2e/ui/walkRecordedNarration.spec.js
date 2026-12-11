import {test,expect} from '@playwright/test'
import {mockBackend} from '../fixtures/backend.js'
import recordings from '../../src/data/walkNarrationVi.js'

test.use({trace:'off'})
for(const mobile of [false,true])test(`audio tiếng Việt có sẵn, không có giọng hệ thống ${mobile?'cảm ứng và thử lại khi lỗi mạng':'laptop'}`,async({page})=>{
  test.setTimeout(120000)
  await page.setViewportSize(mobile?{width:375,height:900}:{width:1280,height:800})
  await mockBackend(page)
  await page.addInitScript(()=>{
    localStorage.setItem('foodtrip-lang','en')
    localStorage.setItem('foodtrip.walk.narration',JSON.stringify({voiceURI:'en',rate:1}))
    localStorage.setItem('foodtrip.walk.environment',JSON.stringify({period:'day',weather:'clear',quality:'smooth'}))
    Object.defineProperty(window,'speechSynthesis',{configurable:true,value:undefined})
    Object.defineProperty(window,'SpeechSynthesisUtterance',{configurable:true,value:undefined})
    const NativeAudio=window.Audio
    window.Audio=function(...args){const audio=new NativeAudio(...args);window.tourAudio=audio;return audio}
    window.Audio.prototype=NativeAudio.prototype
  })
  for(const name of ['Surroundings','Walkables'])await page.route(`**/src/components/explore3d/${name}.jsx*`,route=>route.fulfill({contentType:'text/javascript',body:'export default function Scenery(){return null}'}))
  await page.route('**/src/data/landmarks.js*',async route=>{
    const response=await route.fetch()
    await route.fulfill({response,body:`${await response.text()}\nSCENES['chua-mot-cot']={radius:8,ground:'stone',spawn:[0,0],floors:[],walls:[],rooms:[],spots:[],decor:[]};\n`})
  })
  const audioRequests=[]
  page.on('request',request=>{if(request.url().includes('/audio/walk-vi/'))audioRequests.push(request.url())})
  let failNext=mobile
  await page.route('**/audio/walk-vi/*.mp3',async route=>{
    if(failNext){failNext=false;await route.fulfill({status:503,body:'temporarily unavailable'});return}
    await route.continue()
  })
  await page.goto('/explore/3d/chua-mot-cot')
  if(mobile)await page.getByRole('button',{name:/^Mini map/}).click()
  await page.getByRole('button',{name:'Destination introduction',exact:true}).click()
  const dialog=page.getByRole('dialog'),listen=dialog.getByRole('button',{name:'Nghe thuyết minh',exact:true})
  await expect(dialog).toHaveAttribute('lang','vi')
  await expect(dialog.getByRole('heading',{name:'Chùa Một Cột',exact:true})).toBeVisible()
  await expect(listen).toBeEnabled()
  expect(audioRequests).toHaveLength(0)
  let cdp
  const start=async()=>{
    if(!mobile){await listen.click();return}
    cdp??=await page.context().newCDPSession(page)
    await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:5})
    const rect=await listen.boundingBox(),point={id:1,x:rect.x+rect.width/2,y:rect.y+rect.height/2}
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]})
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
  }
  await start()
  if(mobile){
    await expect(dialog.getByText(/Chưa tải được âm thanh/)).toBeVisible()
    await expect(listen).toBeEnabled();await start()
  }
  await expect.poll(()=>page.evaluate(()=>window.tourAudio?.currentTime??0),{timeout:30000}).toBeGreaterThan(.15)
  expect(await page.evaluate(()=>window.tourAudio.currentSrc)).toContain('/audio/walk-vi/chua-mot-cot-intro.')
  await dialog.getByLabel('Tốc độ đọc',{exact:true}).selectOption('0.85')
  expect(await page.evaluate(()=>window.tourAudio.playbackRate)).toBe(.85)
  await dialog.getByRole('button',{name:'Tạm dừng thuyết minh',exact:true}).click()
  const paused=await page.evaluate(()=>window.tourAudio.currentTime)
  await page.waitForTimeout(250)
  expect(await page.evaluate(()=>window.tourAudio.currentTime)).toBeCloseTo(paused,2)
  await dialog.getByRole('button',{name:'Nghe tiếp',exact:true}).click()
  await expect.poll(()=>page.evaluate(()=>window.tourAudio.currentTime)).toBeGreaterThan(paused+.1)
  await page.evaluate(cue=>{window.tourAudio.currentTime=cue+.15},recordings.tracks['chua-mot-cot:intro:vi'].cues[1])
  await expect(dialog.locator('#walk-story-body > p').first()).toHaveClass(/ring-lantern/)
  await dialog.getByRole('button',{name:'Dừng thuyết minh',exact:true}).click()
  expect(await page.evaluate(()=>window.tourAudio.getAttribute('src'))).toBeNull()
  expect(await page.evaluate(()=>window.tourAudio.paused)).toBe(true)
  await expect(listen).toBeEnabled()
})
