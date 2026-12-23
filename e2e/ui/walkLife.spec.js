import { test, expect } from '@playwright/test'
import { mockBackend } from '../fixtures/backend.js'

test.use({trace:'off'})
test('approach An, ask about the site, sit down and return from rowing', async ({page})=>{
  test.setTimeout(220000)
  const mock=await mockBackend(page)
  await page.addInitScript(()=>{
    localStorage.setItem('foodtrip.3d.low','1')
    localStorage.setItem('ft-motion','on')
  })
  await page.goto('/explore/3d/trang-an')
  const canvas=page.locator('canvas')
  await expect(canvas).toHaveAttribute('data-scene-ready','ready',{timeout:90000})
  const click=name=>page.locator('.life-panel').getByRole('button',{name,exact:true}).click()
  for(const [label,pose,exit] of [['Trò chuyện với An','talk','Đóng'],['Ngồi ghế 2','sit','Đứng lên'],['Lên thuyền','boat','Về bến']]){
    await click('Tương tác')
    await click(label)
    await expect(canvas).toHaveAttribute('data-self-pose',pose,{timeout:55000})
    if(pose==='talk'){
      await click('Lịch sử')
      await expect(page.locator('.life-panel p')).not.toContainText('Chào bạn')
    }
    if(pose==='boat'){
      await click('Chèo một nhịp')
      await expect.poll(async()=>Number(await canvas.getAttribute('data-walk-z'))).toBeLessThan(15)
    }
    await page.screenshot({path:test.info().outputPath(pose+'.png')})
    await click(exit)
    await expect(canvas).toHaveAttribute('data-self-pose','idle')
  }
  mock.assertNoErrors()
})

test('open the temple door by hand after climbing the stairs',async({page})=>{
  test.setTimeout(150000)
  const mock=await mockBackend(page)
  await page.addInitScript(()=>localStorage.setItem('foodtrip.3d.low','1'))
  await page.goto('/explore/3d/chua-mot-cot')
  const canvas=page.locator('canvas')
  await expect(canvas).toHaveAttribute('data-scene-ready','ready',{timeout:90000})
  await page.getByRole('button',{name:'Tương tác',exact:true}).click()
  await page.getByRole('button',{name:'Mở cửa',exact:true}).click()
  await expect(canvas).toHaveAttribute('data-self-pose','door',{timeout:65000})
  await page.screenshot({path:test.info().outputPath('door.png')})
  await expect(canvas).toHaveAttribute('data-self-pose','idle')
  mock.assertNoErrors()
})
