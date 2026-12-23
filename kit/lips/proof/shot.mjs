// python3 kit/slot.py shot node kit/lips/proof/shot.mjs HEAD.glb [outdir]   (paths from the gamebacon folder)
import { createRequire } from 'node:module'
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { dirname, extname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url)), root = resolve(here, '../../..')
const { chromium } = createRequire(join(root, 'GamesNoBacon/afterlight/package.json'))('playwright')
const url = '/' + (process.argv[2] ?? 'kit/humans/out/mara.glb'), out = process.argv[3] ?? join(here, 'out')
await mkdir(out, { recursive: true })

// five takes in five different moods
const LINES = [
  ['0e9ffc878ae63cdb', 'hush', 'quiet, to herself'],
  ['11b4afcf3b930d20', 'warm', 'wry, warm'],
  ['f397457067a95f28', 'grief', 'flat disbelief'],
  ['125e95890f07eb3f', 'tension', 'stunned, low'],
  ['2e6400e828eebd98', 'storm', 'shouted across water'],
]
const specs = []
for (const [id, mood, note] of LINES) {
  const d = JSON.parse(await readFile(join(root, `kit/lips/data/${id}.json`)))
  const ch = name => d.ch[name] ? Buffer.from(d.ch[name], 'base64') : Buffer.alloc(1)
  const peak = name => { const a = ch(name); return a.indexOf(Math.max(...a)) / d.fps }
  const mbp = d.mbp.filter((_, i, all) => i % Math.max(1, Math.floor(all.length / 3)) === 0).slice(0, 3)
  const times = [[Math.max(0, d.onset - .2), 'before'],
    ...mbp.map(([s, e, p, w]) => [(s + e) / 2, `${p} "${w}"`]),
    [peak('jawOpen'), 'widest'], [peak('mouthPucker'), 'round'], [peak('mouthStretchLeft'), 'spread']]
  specs.push({ id, mood, url, times, title: `${note} (${mood})` })
}

const types = { '.html': 'text/html', '.js': 'text/javascript', '.glb': 'model/gltf-binary', '.json': 'application/json', '.jpg': 'image/jpeg', '.png': 'image/png' }
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--mute-audio'] })
try {
  const page = await browser.newPage({ viewport: { width: 800, height: 600 } })
  page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') console.log(m.type(), m.text().slice(0, 600)) })
  page.on('pageerror', e => console.log('pageerror', e.message))
  await page.route('http://lips.test/**', async route => {
    const path = join(root, decodeURIComponent(new URL(route.request().url()).pathname))
    try { await route.fulfill({ body: await readFile(path), contentType: types[extname(path)] ?? 'application/octet-stream' }) }
    catch { if (!path.endsWith('favicon.ico')) console.log('404', path); await route.fulfill({ status: 404, body: '' }) }
  })
  await page.goto('http://lips.test/kit/lips/proof/index.html')
  await page.waitForFunction(() => window.ready, null, { timeout: 90000 })
  for (const [i, spec] of specs.entries()) {
    const data = await page.evaluate(s => window.strip(s), spec)
    await writeFile(join(out, `strip${i + 1}.jpg`), Buffer.from(data.split(',')[1], 'base64'))
    console.log('strip', i + 1, spec.title)
  }
} finally { await browser.close() }
