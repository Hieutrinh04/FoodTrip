import { Buffer } from 'node:buffer'
import {wav} from '../../supabase/functions/walk-guide/voice.js'
import { test, expect } from '@playwright/test'
import { mockBackend } from '../fixtures/backend.js'

test.use({trace:'off'})
test('An remembers the current place, plays a recording and recovers from an outage',async({page})=>{
  test.setTimeout(140000)
  const mock=await mockBackend(page)
  const calls=[],voices=[],recordings=[]
  await page.route('**/functions/v1/walk-guide',route=>{
    const headers={'access-control-allow-origin':'*','access-control-allow-headers':'*'}
    if(route.request().method()==='OPTIONS')return route.fulfill({headers})
    if(route.request().headers()['content-type']==='audio/wav') {
      recordings.push(route.request().postDataBuffer())
      return route.fulfill({headers,json:{text:'Chỗ nào đẹp ở đây?'}})
    }
    const body=route.request().postDataJSON()
    if(body.voice){
      voices.push(body.voice)
      return route.fulfill({headers,contentType:'audio/wav',body:Buffer.from(wav(new Uint8Array(48000*15)))})
    }
    calls.push(body)
    return route.fulfill({headers,status:calls.length===2?503:200,json:{ticket:{mac:'fixture',expires:Date.now()+60000},reply:'Mình cùng ra bến thuyền nhé!'}})
  })
  await page.addInitScript(()=>{
    localStorage.setItem('foodtrip.3d.low','1')
    // A short tone and silence through the actual worklet, never a physical mic.
    navigator.mediaDevices.getUserMedia=async()=>{
      const context=new AudioContext()
      const source=context.createOscillator(), output=context.createMediaStreamDestination()
      source.connect(output)
      // Wait for the recorder to be ready before simulating the user's speech.
      const ready=new MutationObserver(()=>{
        if (!document.querySelector('.an-listening')?.textContent.includes('An đang nghe')) return
        ready.disconnect()
        source.start()
        source.stop(context.currentTime+1.3)
      })
      ready.observe(document.body,{childList:true,subtree:true,characterData:true})
      window.testMic=output.stream
      return output.stream
    }
  })
  await page.goto('/explore/3d/trang-an')
  await expect(page.locator('canvas')).toHaveAttribute('data-scene-ready','ready',{timeout:85000})
  const panel=page.locator('.life-panel')
  const click=name=>panel.getByRole('button',{name,exact:true}).click()
  await click('Tương tác')
  await click('Trò chuyện với An')
  const field=panel.getByRole('textbox')
  await click('Nói với An')
  await expect(panel).toContainText('Bạn vừa hỏi',{timeout:25000})
  expect(recordings).toHaveLength(1)
  expect(recordings[0].readUInt32LE(24)).toBe(16000)
  expect(calls[0].message).toBe('Chỗ nào đẹp ở đây?')
  expect(await page.evaluate(()=>window.testMic.active)).toBe(false)
  await expect(panel).toContainText('Mình cùng ra bến thuyền nhé!')
  await expect(panel.getByText('Dừng nghe')).toBeVisible()
  await click('Dừng nghe')
  await click('Nghe lại')
  await expect(panel.getByText('Dừng nghe')).toBeVisible()
  expect(voices).toHaveLength(1)
  expect(voices[0].text).toBe('Mình cùng ra bến thuyền nhé!')
  await click('Tự đọc AI bật')
  await expect(panel.getByText('Dừng nghe')).toHaveCount(0)
  await page.evaluate(()=>{navigator.mediaDevices.getUserMedia=async()=>{throw new DOMException('Denied','NotAllowedError')}})
  await click('Nói với An')
  await expect(panel).toContainText('Hãy cho phép dùng micro')
  expect(recordings).toHaveLength(1)
  await field.fill('Rồi sao nữa?')
  await click('Gửi')
  await expect(panel).toContainText('AI tạm thời')
  expect(calls[1].placeId).toBe('trang-an')
  expect(calls[1].history[1].text).toContain('bến thuyền')
  await panel.locator('select').selectOption('lantern')
  await click('Thuyết minh')
  await expect(panel).toContainText('Bến thả đèn Tràng An')
  await expect(panel.getByText('Dừng nghe')).toBeVisible()
  await page.screenshot({path:test.info().outputPath('an.png')})
  await click('Dừng nghe')
  await click('Đóng')
  await expect(panel.getByText('Tương tác')).toBeVisible()
  mock.assertNoErrors()
})
