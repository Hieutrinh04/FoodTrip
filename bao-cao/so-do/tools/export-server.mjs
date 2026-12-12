// Serves a page that loads each .drawio file of the report into draw.io itself
// (app.diagrams.net in embed mode) and saves the PNG that draw.io exports.
//   node bao-cao/so-do/tools/export-server.mjs   →  http://localhost:5199
import { createServer } from 'node:http'
import { Buffer } from 'node:buffer'
import { readdirSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { join, dirname, basename } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const diagrams = join(here, '..')
const out = join(diagrams, 'png')
mkdirSync(out, { recursive: true })
const page = readFileSync(join(here, 'export.html'), 'utf8')

createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost')
  if (url.pathname === '/') { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); return res.end(page) }
  if (url.pathname === '/list') {
    const files = readdirSync(diagrams).filter((f) => f.endsWith('.drawio')).sort()
    res.writeHead(200, { 'content-type': 'application/json' }); return res.end(JSON.stringify(files))
  }
  if (url.pathname === '/file') {
    const name = basename(url.searchParams.get('name') ?? '')
    res.writeHead(200, { 'content-type': 'text/xml; charset=utf-8' }); return res.end(readFileSync(join(diagrams, name), 'utf8'))
  }
  if (url.pathname === '/save' && req.method === 'POST') {
    const name = basename(url.searchParams.get('name') ?? '').replace(/\.drawio$/, '.png')
    const chunks = []
    req.on('data', (c) => chunks.push(c))
    req.on('end', () => {
      const data = Buffer.concat(chunks).toString().replace(/^data:image\/png;base64,/, '')
      writeFileSync(join(out, name), Buffer.from(data, 'base64'))
      res.writeHead(200); res.end('ok')
    })
    return
  }
  res.writeHead(404); res.end()
}).listen(5199, () => console.log('drawio export on http://localhost:5199'))
