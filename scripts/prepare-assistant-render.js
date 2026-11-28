// Assembles the Render service for the trained assistant in ml/assistant-render/
// (git-ignored): the app (ml/assistant/space/app.py), the Python it needs, the
// Render Dockerfile, and the int8 models zipped for a GitHub release.
//
//   node scripts/prepare-assistant-render.js <quantized dir> <token file> <models release url>
//
// <quantized dir> holds model/ and retriever/ (int8 ONNX + tokenizers). Only the
// token's SHA-256 is written: the service repo is public.

import { copyFileSync, cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { resolve } from 'node:path'

const root = resolve(import.meta.dirname, '..')
const [quantized, tokenFile, modelsUrl] = process.argv.slice(2).map((v, i) => (i < 2 ? resolve(v) : v))
if (!quantized || !tokenFile || !/^https:\/\//.test(modelsUrl ?? '')) throw new Error('usage: node scripts/prepare-assistant-render.js <quantized dir> <token file> <models release url>')
for (const f of ['model/model.onnx', 'model/assistant.json', 'retriever/retriever.onnx', 'retriever/retriever.json']) {
  if (!existsSync(resolve(quantized, f))) throw new Error(`missing ${f} in ${quantized}`)
}
const token = readFileSync(tokenFile, 'utf8').trim()
if (token.length < 32) throw new Error('the service token is too short')

const out = resolve(root, 'ml/assistant-render')
const models = resolve(root, 'ml/assistant-render-models')
rmSync(out, { recursive: true, force: true })
rmSync(models, { recursive: true, force: true })
mkdirSync(out, { recursive: true })
mkdirSync(models, { recursive: true })

cpSync(resolve(root, 'ml/assistant/render'), out, { recursive: true })
for (const file of ['ml/assistant/space/app.py', 'ml/assistant/space/requirements.txt', 'ml/assistant/assistant_model.py', 'ml/assistant/assistant_infer.py', 'ml/training/ner_preprocessing.py', 'ml/assistant/data/faq_entries.jsonl']) {
  copyFileSync(resolve(root, file), resolve(out, file.split('/').pop()))
}
writeFileSync(resolve(out, 'token.sha256'), createHash('sha256').update(token).digest('hex') + '\n')
writeFileSync(resolve(out, '.gitignore'), '__pycache__/\n*.zip\n')

const zip = resolve(models, 'foodtrip-assistant-int8.zip')
execFileSync('python', ['-I', '-c', `
import sys, zipfile, pathlib
src, dst = pathlib.Path(sys.argv[1]), sys.argv[2]
with zipfile.ZipFile(dst, 'w', zipfile.ZIP_DEFLATED) as z:
    for part in ('model', 'retriever'):
        for f in sorted((src / part).rglob('*')):
            if f.is_file():
                z.write(f, f.relative_to(src).as_posix())
`, quantized, zip])
writeFileSync(resolve(out, 'models.url'), modelsUrl + '\n')
writeFileSync(resolve(out, 'models.sha256'), createHash('sha256').update(readFileSync(zip)).digest('hex') + '\n')
console.log(`Render service ready in ${out}; models zip: ${zip}`)
