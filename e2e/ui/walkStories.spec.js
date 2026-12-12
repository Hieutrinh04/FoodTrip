import { test, expect } from '@playwright/test'
import { mockBackend } from '../fixtures/backend.js'

test.use({ trace: 'off' })
async function setup(page, { mobile = false, unsupported = false, stub = false } = {}) {
  await page.setViewportSize(mobile ? { width: 375, height: 900 } : { width: 1280, height: 800 })
  await mockBackend(page)
  await page.addInitScript(({ unsupported }) => {
    localStorage.setItem('foodtrip.3d.low', '1'); localStorage.setItem('ft-motion', 'off')
    localStorage.setItem('foodtrip.walk.environment', JSON.stringify({ period: 'day', weather: 'clear', quality: 'smooth' }))
    if (unsupported) {
      Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: undefined })
      Object.defineProperty(window, 'SpeechSynthesisUtterance', { configurable: true, value: undefined })
    } else {
      class Speech extends EventTarget {
        utterances = []; paused = false; cancellations = 0; current = null
        getVoices() { return [{ voiceURI: 'test-vi', name: 'Tiếng Việt kiểm tra', lang: 'vi-VN' }, { voiceURI: 'test-en', name: 'English test', lang: 'en-US', default: true }] }
        speak(utterance) { this.utterances.push(utterance); this.current = utterance; utterance.onstart?.() }
        pause() { this.paused = true }
        resume() { this.paused = false }
        cancel() { this.cancellations++; this.current?.onerror?.({ error: 'canceled' }); this.current = null }
      }
      window.speechProbe = new Speech()
      Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: window.speechProbe })
      Object.defineProperty(window, 'SpeechSynthesisUtterance', { configurable: true, value: class { constructor(text) { this.text = text } } })
    }
  }, { unsupported })
  await page.route('**/src/data/landmarks.js*', async (route) => {
    const response = await route.fetch()
    await route.fulfill({ response, body: `${await response.text()}\nSCENES['chua-mot-cot'].spawn = [-4.5, 11.7];` })
  })
  if (stub) await page.route('**/src/components/explore3d/PlaceScene.jsx*', (route) => route.fulfill({ contentType: 'text/javascript', body: 'import React from "/node_modules/.vite/deps/react.js"; export default function Scene({input}){React.useEffect(()=>{window.narrationInput=input},[input]);return React.createElement("canvas", {"data-self-pose":"idle"});}' }))
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => { if (message.type() === 'error' && /THREE|WebGL|shader|props object/.test(message.text())) errors.push(message.text()) })
  await page.goto('/explore/3d/chua-mot-cot')
  await expect(page.locator('canvas')).toHaveAttribute('data-self-pose', 'idle', { timeout: 60000 })
  return errors
}

test('thuyết minh: đọc theo đoạn, tự đọc khi đến điểm mới, đổi tiếng và hủy giọng cũ', async ({ page }) => {
  const errors = await setup(page, { stub: true })
  await page.getByRole('button', { name: /^Bắt đầu tour/ }).click()
  await page.getByRole('button', { name: 'Thuyết minh tại điểm', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByRole('heading', { name: 'Góc chụp Chùa Một Cột' })).toBeVisible()
  expect(await page.evaluate(() => window.speechProbe.utterances.length)).toBe(0)
  await dialog.getByRole('button', { name: 'Nghe thuyết minh', exact: true }).click()
  expect(await page.evaluate(() => ({ lang: window.speechProbe.current.lang, voice: window.speechProbe.current.voice.voiceURI, active: window.narrationInput.current.narrationActive }))).toEqual({ lang: 'vi-VN', voice: 'test-vi', active: true })
  await page.evaluate(() => window.speechProbe.current.onend())
  await expect(dialog.getByRole('status')).toHaveText('Đang đọc · 2/4')
  await dialog.getByRole('button', { name: 'Tạm dừng thuyết minh', exact: true }).click()
  expect(await page.evaluate(() => window.narrationInput.current.narrationActive)).toBe(false)
  await dialog.getByRole('button', { name: 'Nghe tiếp', exact: true }).click()
  await dialog.getByLabel('Tốc độ đọc', { exact: true }).selectOption('1.15')
  await dialog.getByRole('button', { name: 'Nghe thuyết minh', exact: true }).click()
  expect(await page.evaluate(() => window.speechProbe.current.rate)).toBe(1.15)
  await dialog.getByLabel('Tự đọc khi tới điểm', { exact: true }).check()
  expect(await page.evaluate(() => window.speechProbe.utterances.length)).toBe(3)
  await page.evaluate(() => { window.staleSpeech = window.speechProbe.current })
  await dialog.getByRole('button', { name: 'Đóng thuyết minh', exact: true }).click()
  await page.getByRole('button', { name: 'Điểm tiếp theo', exact: true }).click()
  await expect(page.getByText('Tour · 2/3', { exact: true })).toBeVisible()
  await page.evaluate(() => { window.narrationInput.current.position = { x: 4.5, y: 0, z: 9.4 } })
  await expect.poll(() => page.evaluate(() => window.speechProbe.current?.text)).toBe('Bờ hồ sen')
  expect(await page.evaluate(() => window.speechProbe.utterances.length)).toBe(4)
  await page.evaluate(() => window.staleSpeech.onend())
  expect(await page.evaluate(() => window.speechProbe.utterances.length)).toBe(4)
  await page.getByRole('button', { name: 'Thoát tour', exact: true }).click()
  expect(await page.evaluate(() => window.narrationInput.current.narrationActive)).toBe(false)
  await page.getByRole('button', { name: 'Giới thiệu địa điểm', exact: true }).click()
  await page.getByRole('button', { name: 'Đổi ngôn ngữ', exact: true }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Listen to commentary', exact: true }).click()
  expect(await page.evaluate(() => ({ lang: window.speechProbe.current.lang, voice: window.speechProbe.current.voice.voiceURI }))).toEqual({ lang: 'en-US', voice: 'test-en' })
  await page.getByRole('button', { name: 'Close commentary', exact: true }).click()
  expect(await page.evaluate(() => window.narrationInput.current.narrationActive)).toBe(false)
  expect(errors).toEqual([])
})

test('điện thoại: bản chữ, thông tin nguồn và hướng dẫn luôn dùng được khi không có giọng đọc', async ({ page }, testInfo) => {
  test.setTimeout(180000)
  const errors = await setup(page, { mobile: true, unsupported: true })
  await page.getByRole('button', { name: 'Thuyết minh tại điểm', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByRole('button', { name: 'Nghe thuyết minh', exact: true })).toBeDisabled()
  await expect(dialog.getByText(/Trình duyệt chưa hỗ trợ giọng đọc/)).toBeVisible()
  await expect(dialog.getByText(/Hãy bắt đầu từ dáng chùa soi xuống hồ/)).toBeVisible()
  await dialog.getByRole('tab', { name: 'Địa điểm', exact: true }).click()
  await expect(dialog.getByRole('link', { name: /Cục Du lịch Quốc gia Việt Nam/ })).toHaveAttribute('href', 'https://vietnamtourism.gov.vn/en/post/18092')
  await dialog.getByRole('tab', { name: 'Cách tham quan', exact: true }).click()
  await expect(dialog.getByText(/Tới điểm chụp, kéo để chỉnh góc nhìn/)).toBeVisible()
  await dialog.getByRole('tab', { name: 'Câu chuyện', exact: true }).click()
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
  const box = await dialog.boundingBox(); expect(box.y + box.height).toBeLessThanOrEqual(900)
  await page.screenshot({ path: testInfo.outputPath('mobile-tour-commentary.png') })
  await dialog.getByRole('button', { name: 'Trở lại cảnh tham quan', exact: true }).click()
  await expect(dialog).toHaveCount(0)
  expect(errors).toEqual([])
})
