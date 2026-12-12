// Finds freely licensed photos of each sight in scripts/tour-photo-sights.json on
// Wikimedia Commons and downloads a 1280px copy of the best few into a staging
// folder, with their credits, for a person to check before any is used.
//
//   node scripts/fetch-tour-photos.mjs <staging dir> [per sight = 3]
//
// Kept: JPEG photos at least 1000px wide, licensed CC0 / public domain / CC BY / CC BY-SA
// (never NC or ND). Commons asks API clients to identify themselves: a generic client
// name is sent, nothing about the user.

import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs'
import { resolve } from 'node:path'

const [stagingArg, perArg] = process.argv.slice(2)
if (!stagingArg) throw new Error('usage: node scripts/fetch-tour-photos.mjs <staging dir> [per sight]')
const staging = resolve(stagingArg)
const perSight = Number(perArg ?? 3)
mkdirSync(staging, { recursive: true })
const { sights } = JSON.parse(readFileSync(new URL('./tour-photo-sights.json', import.meta.url), 'utf8'))
const UA = { 'user-agent': 'FoodTripTourPhotos/1.0 (student travel-app project; one-off photo selection)' }
const FREE = /^(cc0|public domain|pd\b|cc[ -]by(?:[ -]sa)?(?:[ -][\d.]+)?(?: [a-z-]+)?)$/i
const strip = (html) => String(html ?? '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim()
const wait = (ms) => new Promise((r) => setTimeout(r, ms))

const manifestPath = resolve(staging, 'candidates.json')
const manifest = existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, 'utf8')) : {}

for (const sight of sights) {
  if (manifest[sight.key]?.length) continue
  const params = new URLSearchParams({ action: 'query', format: 'json', generator: 'search', gsrnamespace: '6', gsrlimit: '20',
    gsrsearch: `${sight.query} filetype:bitmap`, prop: 'imageinfo', iiprop: 'url|size|mime|extmetadata', iiurlwidth: '1280' })
  // Commons rate-limits bursts with a plain-text answer: wait and ask again.
  let data = null
  for (let attempt = 0; attempt < 5 && !data; attempt++) {
    const res = await fetch(`https://commons.wikimedia.org/w/api.php?${params}`, { headers: UA })
    try { data = await res.json() } catch { await wait(15000 * (attempt + 1)) }
  }
  const pages = Object.values(data?.query?.pages ?? {}).sort((a, b) => a.index - b.index)
  const picked = []
  for (const page of pages) {
    const info = page.imageinfo?.[0]
    const meta = info?.extmetadata ?? {}
    const license = strip(meta.LicenseShortName?.value)
    if (info?.mime !== 'image/jpeg' || info.width < 1000 || info.width < info.height * 0.9) continue
    if (!FREE.test(license) || /\b(nc|nd)\b/i.test(license)) continue
    const file = `${sight.key}-${picked.length + 1}.jpg`
    const img = await fetch(info.thumburl, { headers: UA })
    if (!img.ok) continue
    writeFileSync(resolve(staging, file), Buffer.from(await img.arrayBuffer()))
    picked.push({ file, title: page.title, author: strip(meta.Artist?.value).slice(0, 120) || 'unknown', license,
      licenseUrl: meta.LicenseUrl?.value ?? null, source: info.descriptionurl, description: strip(meta.ImageDescription?.value).slice(0, 200) })
    if (picked.length === perSight) break
    await wait(1500)
  }
  manifest[sight.key] = picked
  writeFileSync(manifestPath, JSON.stringify(manifest, null, 1))
  console.log(`${sight.key.padEnd(22)} ${picked.length} ${picked.map((p) => p.title.slice(5, 60)).join(' | ')}`)
  await wait(3000)
}
