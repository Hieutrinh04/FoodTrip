// Writes the security headers (scripts/securityHeaders.mjs) into the two host
// configs: vercel.json and public/_headers. Run with `npm run headers`.
import { readFile, writeFile } from 'node:fs/promises'
import { SECURITY_HEADERS, headersFileBlock } from './securityHeaders.mjs'

const root = new URL('../', import.meta.url)

// vercel.json: one rule for every path, ahead of the cache rules.
const vercelPath = new URL('vercel.json', root)
const vercel = JSON.parse(await readFile(vercelPath, 'utf8'))
const others = (vercel.headers ?? []).filter((rule) => rule.source !== '/(.*)')
vercel.headers = [{ source: '/(.*)', headers: Object.entries(SECURITY_HEADERS).map(([key, value]) => ({ key, value })) }, ...others]
await writeFile(vercelPath, `${JSON.stringify(vercel, null, 2)}\n`)

// public/_headers: replace the marked block, or add it at the top.
const headersPath = new URL('public/_headers', root)
const START = '# --- security headers (npm run headers) ---'
const END = '# --- end security headers ---'
const current = await readFile(headersPath, 'utf8')
const block = `${START}\n${headersFileBlock()}\n${END}`
const start = current.indexOf(START)
const end = current.indexOf(END, start + START.length)
if (start >= 0 && end < 0) throw new Error('Missing end marker in public/_headers')
const next = start >= 0
  ? current.slice(0, start) + block + current.slice(end + END.length)
  : `${block}\n\n${current}`
await writeFile(headersPath, next)
console.log('Security headers written to vercel.json and public/_headers')
