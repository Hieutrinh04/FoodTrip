import { test, expect } from '@playwright/test'
import { mockBackend } from '../fixtures/backend.js'

test.use({ trace:'off', isMobile:true, hasTouch:true })

test('chuẩn bị ảnh/bộ đệm trong vùng nhỏ rồi khôi phục toàn cảnh và nhận di chuyển ngay', async ({ page }, testInfo) => {
  test.setTimeout(180000)
  await mockBackend(page)
  await page.addInitScript(() => {
    Object.defineProperty(navigator,'hardwareConcurrency',{get:()=>2})
    localStorage.setItem('foodtrip.walk.environment',JSON.stringify({period:'day',weather:'clear',quality:'smooth'}))
    const p=window.prepareProbe={draws:0,unclipped:0,oversizedCanvas:0,full:0}, state=new WeakMap(), bound=new WeakMap(), proto=WebGL2RenderingContext.prototype
    const bind=proto.bindFramebuffer
    proto.bindFramebuffer=function(target,framebuffer){
      if(target===this.FRAMEBUFFER||target===this.DRAW_FRAMEBUFFER)bound.set(this,framebuffer)
      return bind.call(this,target,framebuffer)
    }
    const saved=(context)=>{if(!state.has(context))state.set(context,{viewport:[0,0,0,0],scissor:[0,0,0,0],clipped:false});return state.get(context)}
    for(const name of ['viewport','scissor']){
      const call=proto[name]
      proto[name]=function(...args){saved(this)[name]=args;return call.apply(this,args)}
    }
    for(const name of ['enable','disable']){
      const call=proto[name]
      proto[name]=function(cap){if(cap===this.SCISSOR_TEST)saved(this).clipped=name==='enable';return call.call(this,cap)}
    }
    for(const name of ['drawElements','drawArrays','drawElementsInstanced','drawArraysInstanced']){
      const call=proto[name]
      proto[name]=function(...args){
        if(this.canvas.dataset.preparingDraw){
          if(this.canvas.width>2||this.canvas.height>2)p.oversizedCanvas++
          // PMREM lighting legitimately renders its own offscreen mip levels.
          // The scene's default framebuffer must remain tiny during preparation.
          if(!bound.get(this)){
            p.draws++;const s=saved(this)
            const width=s.clipped?Math.min(s.scissor[2],s.viewport[2]):s.viewport[2]
            const height=s.clipped?Math.min(s.scissor[3],s.viewport[3]):s.viewport[3]
            if(width>2||height>2)p.unclipped++
          }
        }else if(this.canvas.dataset.sceneReady==='ready')p.full++
        return call.apply(this,args)
      }
    }
  })
  const errors=[];page.on('pageerror',error=>errors.push(error.message))
  await page.goto('/explore/3d/chua-mot-cot')
  const canvas=page.locator('canvas')
  await expect(canvas).toHaveAttribute('data-scene-ready','ready',{timeout:60000})
  await expect(canvas).toHaveAttribute('data-self-pose','idle',{timeout:30000})
  await expect(canvas).not.toHaveAttribute('data-preparing-draw', 'true')
  const prep=await page.evaluate(()=>window.prepareProbe)
  expect(prep.draws).toBeGreaterThan(0);expect(prep.unclipped).toBe(0);expect(prep.oversizedCanvas).toBe(0)
  const z=Number(await canvas.getAttribute('data-walk-z'))
  const box=await page.getByRole('group',{name:'Di chuyển',exact:true}).boundingBox()
  const cdp=await page.context().newCDPSession(page)
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:box.x+box.width/2,y:box.y+15}]})
  try{await expect.poll(async()=>Math.abs(Number(await canvas.getAttribute('data-walk-z'))-z),{timeout:30000}).toBeGreaterThan(.1)}
  finally{await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})}
  await expect.poll(()=>page.evaluate(()=>window.prepareProbe.full),{timeout:30000}).toBeGreaterThan(0)
  expect(await canvas.evaluate(el=>el.width/el.clientWidth)).toBeGreaterThanOrEqual(.69)
  await page.screenshot({path:testInfo.outputPath('prepared-mobile-scene.png')})
  expect(errors).toEqual([])
})

test('joystick chỉ đo bố cục một lần mỗi lượt kéo, đổi kích thước dừng di chuyển', async ({ page }) => {
  await mockBackend(page)
  await page.route('**/src/components/explore3d/PlaceScene.jsx*',route=>route.fulfill({contentType:'text/javascript',body:`
    import React from '/node_modules/.vite/deps/react.js';
    export default function Scene({input,landmark,onReady}){
      React.useEffect(()=>{window.walkInput=input.current;onReady?.(landmark.id)},[input,landmark,onReady]);
      return React.createElement('canvas');
    }`}))
  await page.goto('/explore/3d/chua-mot-cot')
  const box=await page.getByRole('group',{name:'Di chuyển',exact:true}).boundingBox()
  await page.evaluate(()=>{
    const pad=document.querySelector('[aria-label="Di chuyển"]'), original=pad.getBoundingClientRect.bind(pad)
    window.padReads=0;pad.getBoundingClientRect=(...args)=>{window.padReads++;return original(...args)}
  })
  await page.mouse.move(box.x+box.width/2,box.y+box.height/2);await page.mouse.down()
  try{
    await page.mouse.move(box.x+box.width/2,box.y+15,{steps:12})
    expect(await page.evaluate(()=>window.padReads)).toBe(1)
    expect(await page.evaluate(()=>window.walkInput.stick.y)).toBeLessThan(-.5)
    const panel=page.getByRole('button',{name:'Không gian',exact:true})
    expect(await panel.evaluate(el=>getComputedStyle(el).backdropFilter)).toBe('none')
    await page.setViewportSize({width:390,height:844})
    await expect.poll(()=>page.evaluate(()=>window.walkInput.stick)).toBeNull()
  }finally{await page.mouse.up()}
})
