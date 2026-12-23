// python3 kit/slot.py shot node kit/lips/proof/live.mjs : the game's actor speaking, with sound, to proof/live.mp4
import { createRequire } from 'node:module'
import { readFile, writeFile, mkdir, rm } from 'node:fs/promises'
import { execFileSync } from 'node:child_process'
import { dirname, extname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { tmpdir } from 'node:os'

const here = dirname(fileURLToPath(import.meta.url)), root = resolve(here, '../../..')
const { chromium } = createRequire(join(root, 'GamesNoBacon/afterlight/package.json'))('playwright')
const who = process.argv[2] ?? 'sil', mood = process.argv[3] ?? 'neutral'
const takes = (process.argv[4] ?? '11b4afcf3b930d20,125e95890f07eb3f').split(',')
const out = process.argv[5] ?? join(here, 'live.mp4')
const tmp = join(tmpdir(), 'lips-live-' + process.pid)
await mkdir(tmp, { recursive: true })
const types = { '.html': 'text/html', '.js': 'text/javascript', '.glb': 'model/gltf-binary', '.json': 'application/json', '.jpg': 'image/jpeg', '.png': 'image/png' }
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--mute-audio'] })
try {
  const page = await browser.newPage({ viewport: { width: 900, height: 822 } })
  page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') console.log(m.type(), m.text().slice(0, 400)) })
  page.on('pageerror', e => console.log('pageerror', e.message))
  await page.route('http://lips.test/**', async route => {
    const path = join(root, decodeURIComponent(new URL(route.request().url()).pathname))
    try { await route.fulfill({ body: await readFile(path), contentType: types[extname(path)] ?? 'application/octet-stream' }) }
    catch { if (!path.endsWith('favicon.ico')) console.log('404', path); await route.fulfill({ status: 404, body: '' }) }
  })
  await page.goto('http://lips.test/kit/lips/proof/live.html')
  await page.waitForFunction(() => window.ready, null, { timeout: 60000 })
  await page.evaluate(([w, m]) => window.open_(w, m), [who, mood])
  const jpg = url => Buffer.from(url.split(',')[1], 'base64')
  const parts = [], whites = [], holed = []
  if (takes[0] === 'stills') {   // lid variants: blink, squint
    for (const [i, [b, s]] of [[0, 0], [1, 0], [1.15, 0]].entries())
      await writeFile(out.replace(/\.mp4$/, `-lid${i}.jpg`), jpg(await page.evaluate(([x, y]) => window.lids(x, y), [b, s])))
    takes.length = 0
  }
  for (const [n, id] of takes.entries()) {
    const count = await page.evaluate(i => window.take(i), id)
    for (let i = 0; i < count; i++) {
      const shot = await page.evaluate(m => window.frame(m), mood)
      if (shot.hole) holed.push(shot.hole)
      if (shot.open > .2) whites.push([shot.white, `take ${n} frame ${i} open ${shot.open.toFixed(2)}`])
      await writeFile(join(tmp, `${n}-${String(i).padStart(4, '0')}.jpg`), jpg(shot.jpg))
    }
    const part = join(tmp, `part${n}.mp4`)
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-framerate', '30', '-i', join(tmp, `${n}-%04d.jpg`), '-i', join(root, `GamesNoBacon/afterlight/assets/voices/${id}.m4a`),
      '-filter_complex', '[1:a]apad[a]', '-map', '0:v', '-map', '[a]', '-t', String(count / 30), '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '20', '-c:a', 'aac', '-ar', '48000', '-ac', '1', part])
    parts.push(`file '${part}'`)
    console.log('take', id, count, 'frames')
  }
  if (parts.length) {
    whites.sort((a, b) => a[0] - b[0])
    const usual = whites[whites.length >> 1][0], black = whites.filter(w => w[0] < usual * .45)
    console.log('eye white with the lid open: darkest', whites.slice(0, 3).map(w => w[0].toFixed(0) + ' (' + w[1] + ')').join(', '), 'median', usual.toFixed(0))
    if (black.length) { console.log('FAIL black eyes:', black.length, 'frames'); process.exitCode = 1 }
    console.log('frames with green showing inside the mouth:', holed.length, holed.length ? 'worst ' + Math.max(...holed) + ' px' : '')
    if (holed.length) {
      process.exitCode = 1
      await writeFile(out.replace(/\.mp4$/, '-hole.jpg'), jpg(await page.evaluate(() => window.worstHole())))
    }
    await writeFile(join(tmp, 'parts.txt'), parts.join('\n'))
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', join(tmp, 'parts.txt'), '-c', 'copy', out])
    console.log('wrote', out)
  }
} finally { await browser.close(); await rm(tmp, { recursive: true, force: true }) }
