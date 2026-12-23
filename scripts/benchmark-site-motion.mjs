// Build with VITE_SUPABASE_URL=http://127.0.0.1:54329 and a dummy key, then
// node scripts/benchmark-site-motion.mjs test-results/fps-before 3
import process from 'node:process'
import { writeFile } from 'node:fs/promises'
import { preview } from 'vite'
import { chromium } from '@playwright/test'
import { mockBackend } from '../e2e/fixtures/backend.js'

const dir = process.argv[2] || 'test-results/fps-before'
const repeats = Number(process.argv[3] ?? 3)
const routes = process.argv.includes('--routes') ? [
  '/community', '/share', '/nearby', '/tickets', '/flights', '/hop-tac',
  '/account', '/saved', '/trips', '/bookings', '/checkout', '/help', '/explore',
] : []
const server = await preview({build:{outDir:dir},preview:{host:'127.0.0.1',port:4181,strictPort:true}})
const browser = await chromium.launch()
const results = []
try {
  for (const [profile,width,height,rate] of [['laptop',1366,768,2],['phone',375,812,4]]) {
    const phone = profile === 'phone'
    const page = await browser.newPage({baseURL:'http://127.0.0.1:4181',viewport:{width,height},deviceScaleFactor:phone?2:1,hasTouch:phone,isMobile:phone,reducedMotion:'no-preference'})
    const client = await page.context().newCDPSession(page)
    await client.send('Emulation.setCPUThrottlingRate',{rate})
    await client.send('Emulation.setHardwareConcurrencyOverride',{hardwareConcurrency:4})
    const mock = await mockBackend(page,{role:'staff'})
    await page.addInitScript(() => {
      // Measure frame delivery intervals, including missed vsyncs, without polling from Node.
      window.sampleMotion = (mode,ms) => new Promise((resolve, reject) => {
        const times = []
        let start,previous,action=-1,readyMs=null
        const previousMain = document.querySelector('main')
        const route = mode.startsWith('/')
        const max = Math.min(1800,document.documentElement.scrollHeight-innerHeight)
        if (mode === 'scroll' && max <= 0) return reject(new Error('Page has no scroll range'))
        function tick(t) {
          if (start === undefined) start=t
          else times.push(t-previous)
          previous=t
          const fraction=(t-start)/ms
          if (action === 0 && readyMs === null && (route || mode === 'navigate')) {
            const node = document.querySelector(mode === 'navigate'
              ? '#planner-step-content button[aria-pressed]:enabled' : 'main')
            if (node && node !== previousMain && node.getClientRects().length) readyMs=Math.round(t-start)
          }
          if (fraction>=1) {resolve({times,readyMs});return}
          if (route && action < 0) {
            action=0
            history.pushState({idx:history.state.idx+1,key:mode},'',mode)
            window.dispatchEvent(new PopStateEvent('popstate',{state:history.state}))
          }
          if (mode==='scroll') window.scrollTo({top:max*(1-Math.cos(2*Math.PI*fraction))/2,behavior:'instant'})
          if (mode==='pick' && Math.floor(fraction*6)!==action) {
            action=Math.floor(fraction*6)
            document.querySelectorAll('#planner-step-content button[aria-pressed]')[action%3].click()
          }
          if (mode==='navigate' && action<0) {
            action=0
            document.querySelector('main a[href="/plan"]').click()
          }
          requestAnimationFrame(safeTick)
        }
        function safeTick(t) {
          try { tick(t) } catch (error) { reject(error) }
        }
        requestAnimationFrame(safeTick)
      })
    })
    const measure = async (name,mode,ms,round) => {
      const {times:frames,readyMs}=await page.evaluate(([m,d])=>window.sampleMotion(m,d),[mode,ms])
      const elapsed=frames.reduce((a,b)=>a+b,0)
      const p95=frames.sort((a,b)=>a-b)[Math.ceil(frames.length*.95)-1]
      const row={profile,rate,round,name,readyMs,worst:Math.round(frames.at(-1)),fps:+(1000*frames.length/elapsed).toFixed(1),p95:+p95.toFixed(1),over50:frames.filter(t=>t>50.5).length}
      results.push(row)
      console.log(JSON.stringify(row))
    }
    for (let round=1;round<=repeats;round++) {
      await page.goto('/')
      await page.locator('#destination-list').waitFor()
      await page.evaluate(()=>document.fonts.ready)
      if (!routes.length) await measure('home','scroll',2300,round)
      await measure('navigate','navigate',1300,round)
      await page.locator('#planner-step-content button[aria-pressed]').first().waitFor()
      if (routes.length) {
        for (const path of routes) {
          await measure(path,path,1100,round)
          await page.locator('main').first().waitFor({timeout:4000})
        }
        continue
      }
      await measure('select','pick',1750,round)
      await measure('planner','scroll',2000,round)
    }
    mock.assertNoErrors()
    await page.close()
  }
  await writeFile(dir+(routes.length?'-routes':'')+'-report.json',JSON.stringify(results,null,2))
} finally {
  await browser.close()
  server.httpServer.close()
}
