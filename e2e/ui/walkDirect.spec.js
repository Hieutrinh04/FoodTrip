import { test, expect } from '@playwright/test'
import { PerspectiveCamera, Vector3 } from 'three'
import { mockBackend } from '../fixtures/backend.js'

test.use({ trace: 'off' })
test('tap the lantern platform, follow the path, face it and release one lantern', async ({page}) => {
  test.setTimeout(155000)
  const mock = await mockBackend(page)
  const mobile = page.viewportSize().width < 768
  await page.addInitScript(touch => {
    localStorage.setItem('foodtrip.3d.low', '1')
    localStorage.setItem('ft-motion', touch ? 'off' : 'on')
  }, mobile)
  await page.goto('/explore/3d/chua-mot-cot')
  const canvas = page.locator('canvas')
  await expect(canvas).toHaveAttribute('data-scene-ready','ready',{timeout:90000})
  await expect(canvas).toHaveAttribute('data-self-pose','idle',{timeout:30000})
  const rect = await canvas.boundingBox()
  if (mobile) {
    await page.mouse.move(100,rect.y+rect.height*.5)
    await page.mouse.down()
    await page.mouse.move(245,rect.y+rect.height*.5)
    await page.mouse.up()
    await expect.poll(async () => Number(await canvas.getAttribute('data-camera-x'))).toBeLessThan(-1)
  }
  const data = await canvas.evaluate(el=>({...el.dataset}))
  const camera = new PerspectiveCamera(+data.cameraFov,rect.width/rect.height,.1,300)
  camera.position.set(+data.cameraX,+data.cameraY,+data.cameraZ)
  camera.lookAt(+data.walkX,+data.walkY+1.15,+data.walkZ)
  camera.updateMatrixWorld()
  const p = new Vector3(4.5,.12,8.2).project(camera)
  const x = rect.x+(1+p.x)*rect.width/2, y = rect.y+(1-p.y)*rect.height/2
  expect(await page.evaluate(([x,y])=>document.elementFromPoint(x,y)?.tagName,[x,y])).toBe('CANVAS')
  if (mobile) {
    const client = await page.context().newCDPSession(page)
    await client.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]})
    await client.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
  } else await page.mouse.click(x,y)
  await expect(canvas).toHaveAttribute('data-travel-status',/walking|arrived/,{timeout:30000})
  await expect(canvas).toHaveAttribute('data-effects','1',{timeout:55000})
  const arrived = await canvas.evaluate(el=>({...el.dataset}))
  const dx = 4.5-arrived.walkX, dz = 8.2-arrived.walkZ
  expect(Math.hypot(dx,dz)).toBeLessThanOrEqual(1.8)
  expect(Math.cos(Math.atan2(dx,dz)-arrived.avatarHeading)).toBeGreaterThan(.98)
  await expect(canvas).toHaveAttribute('data-travel-status','arrived')
  if (!mobile) {
    await page.waitForTimeout(1700)
    await expect(canvas).toHaveAttribute('data-effects','1')
    await page.screenshot({path:test.info().outputPath('lantern.png')})
  }
  mock.assertNoErrors()
})
