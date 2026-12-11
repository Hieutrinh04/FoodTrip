import {test,expect} from '@playwright/test'
import {mockBackend} from '../fixtures/backend.js'
import {guideTitle} from '../../src/data/walkGuide.js'

test.use({trace:'off'})
for(const mobile of [false,true])test(`tự đọc đúng điểm, bỏ qua điểm xem trước và không lặp ${mobile?'cảm ứng':'laptop'}`,async({page})=>{
  test.setTimeout(150000)
  await page.setViewportSize(mobile?{width:375,height:900}:{width:1280,height:800})
  await mockBackend(page)
  await page.addInitScript(()=>{
    localStorage.setItem('foodtrip-lang','vi')
    localStorage.setItem('foodtrip.walk.environment',JSON.stringify({period:'day',weather:'clear',quality:'smooth'}))
    const NativeAudio=window.Audio
    window.tourAudios=[];window.narrationStarts=[]
    window.Audio=function(...args){
      const audio=new NativeAudio(...args);window.tourAudios.push(audio)
      audio.addEventListener('playing',()=>{if(!audio.currentSrc.includes('ready-v1'))window.narrationStarts.push(audio.currentSrc)})
      return audio
    }
    window.Audio.prototype=NativeAudio.prototype
    Object.defineProperty(window,'speechSynthesis',{value:undefined,configurable:true})
    Object.defineProperty(window,'SpeechSynthesisUtterance',{value:undefined,configurable:true})
  })
  for(const name of ['Surroundings','Walkables'])await page.route(`**/src/components/explore3d/${name}.jsx*`,route=>route.fulfill({contentType:'text/javascript',body:'export default function Scenery(){return null}'}))
  await page.route('**/src/data/landmarks.js*',async route=>{
    const response=await route.fetch()
    await route.fulfill({response,body:`${await response.text()}\nSCENES['chua-mot-cot']={radius:18,ground:'stone',spawn:[0,0],floors:[],walls:[],rooms:[],decor:[],spots:[{id:'incense',kind:'incense',at:[-1,0]},{id:'photo',kind:'photo',at:[-1,-5]},{id:'lantern',kind:'lantern',at:[-1,-10],y:4}]};\n`})
  })
  let failArrival=mobile
  await page.route('**/audio/walk-vi/*-incense.*.mp3',async route=>{
    if(failArrival){failArrival=false;await route.fulfill({status:503,body:'try again'});return}
    await route.continue()
  })
  await page.goto('/explore/3d/chua-mot-cot')
  const canvas=page.locator('canvas')
  await expect(canvas).toHaveAttribute('data-scene-ready','ready',{timeout:60000})
  let cdp,box
  if(mobile){
    cdp=await page.context().newCDPSession(page)
    await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:5})
    box=await page.getByRole('group',{name:'Di chuyển',exact:true}).boundingBox()
  }
  const map=page.getByRole('button',{name:/^Bản đồ nhỏ/})
  const expand=async()=>{if(await map.getAttribute('aria-expanded')!=='true')await map.click()}
  await expand()
  const title=guideTitle('chua-mot-cot',{id:'photo',kind:'photo'},'vi')
  await page.getByRole('button',{name:`Chỉ đường đến ${title}`,exact:true}).click()
  await expand()
  const enable=page.getByRole('button',{name:'Bật thuyết minh tự động',exact:true})
  if(mobile){
    const rect=await enable.boundingBox()
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{id:2,x:rect.x+rect.width/2,y:rect.y+rect.height/2}]})
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
  }else await enable.click()
  if(mobile){
    await expect(page.getByText('Chưa tải được thuyết minh. Bấm Nghe để thử lại.',{exact:true})).toBeVisible()
    const retry=page.getByRole('button',{name:'Nghe thuyết minh',exact:true}),rect=await retry.boundingBox()
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{id:2,x:rect.x+rect.width/2,y:rect.y+rect.height/2}]})
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
  }
  await expect.poll(()=>page.evaluate(()=>window.narrationStarts.some(src=>src.includes('-incense.'))),{timeout:30000}).toBe(true)
  expect(await page.evaluate(()=>window.narrationStarts.some(src=>src.includes('-photo.')))).toBe(false)
  const move=async(back,target)=>{
    try{
      if(mobile)await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{id:1,x:box.x+box.width/2,y:box.y+box.height/2+(back?20:-20)}]})
      else await page.keyboard.down(back?'s':'w')
      await expect.poll(async()=>{
        const z=Number(await canvas.getAttribute('data-walk-z'))
        return back?z>target:z<target
      },{timeout:30000}).toBe(true)
    }finally{
      if(mobile)await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
      else{await page.keyboard.up('w');await page.keyboard.up('s')}
    }
  }
  await move(false,-4.1)
  await expect.poll(()=>page.evaluate(()=>window.narrationStarts.some(src=>src.includes('-photo.'))),{timeout:30000}).toBe(true)
  expect(await page.evaluate(()=>window.tourAudios.length)).toBe(1)
  expect(await page.evaluate(()=>window.tourAudios.filter(audio=>!audio.paused).length)).toBe(1)
  await move(true,-.3)
  await page.waitForTimeout(1100)
  expect(await page.evaluate(()=>window.narrationStarts.filter(src=>src.includes('-incense.')).length)).toBe(1)
  expect(await page.evaluate(()=>window.narrationStarts.some(src=>src.includes('-lantern.')))).toBe(false)
  await expand()
  await page.getByRole('button',{name:'Tắt thuyết minh tự động',exact:true}).click()
  expect(await page.evaluate(()=>window.tourAudios[0].getAttribute('src'))).toBeNull()
})
