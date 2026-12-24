// Plays clips into the real hands.html as a fake webcam and records what the page did. score.py judges it.
//   node trace.mjs --app <parallax dir> --videos <dir> --out <dir> [--speed] [--jobs N] [--dilate K] CLIP...
// Default: time is slowed K times (video, page clock, animation frames), so a slow server changes nothing:
// the tracker gets every frame of a 30 fps camera. --speed: real time, real rendering (the Mac, slot.py perf).
import { createRequire } from 'node:module'
import { createServer } from 'node:http'
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs'
import { join, extname, resolve } from 'node:path'

const args = process.argv.slice(2)
const opt = (name, fallback) => {
  const i = args.indexOf(name)
  return i < 0 ? fallback : args.splice(i, 2)[1]
}
const speed = args.includes('--speed')
if (speed) args.splice(args.indexOf('--speed'), 1)
const app = resolve(opt('--app')), videos = resolve(opt('--videos')), out = resolve(opt('--out'))
const dist = resolve(opt('--dist', join(app, 'dist')))
const K = speed ? 1 : Number(opt('--dilate', 5))
// --query 'gpu=1' | 'feed=page' | 'lean=1': passed on to hands.html, to compare on a real machine
const query = opt('--query', '')
const jobs = speed ? 1 : Number(opt('--jobs', 8))
const clips = args
const { chromium } = createRequire(join(app, 'package.json'))('playwright')
mkdirSync(out, { recursive: true })

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.wasm': 'application/wasm', '.json': 'application/json',
  '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.png': 'image/png', '.glb': 'model/gltf-binary', '.gltf': 'model/gltf+json', '.css': 'text/css' }
const server = createServer((req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname)
  const file = [join(dist, path), join(app, 'public', path)].find(f => !f.includes('..') && existsSync(f) && extname(f))
  if (!file) return res.writeHead(404).end()
  res.writeHead(200, { 'content-type': TYPES[extname(file)] || 'application/octet-stream' })
  res.end(readFileSync(file))
})
await new Promise(r => server.listen(0, '127.0.0.1', r))

// Runs in the page before anything else.
function probe({ K, speed }) {
  const trace = window.__T__ = { captures: [], raw: [], draws: [], events: [], stats: [], live: false, wraps: 0 }
  const realNow = performance.now.bind(performance), zero = realNow()
  const clock = real => zero + (real - zero) / K
  performance.now = () => clock(realNow())
  const raf = window.requestAnimationFrame.bind(window)
  window.requestAnimationFrame = callback => raf(t => callback(clock(t)))
  // the video's frame number is printed in its bottom-left corner as 14 black/white blocks
  const strip = document.createElement('canvas')
  strip.width = 14 * 5
  strip.height = 5
  const pen = strip.getContext('2d', { willReadFrequently: true })
  const frameOf = video => {
    if (!video || !video.videoWidth) return null
    const block = Math.round(video.videoWidth / 64)
    // one draw of the whole strip: fourteen draws could straddle two video frames
    pen.drawImage(video, 0, video.videoHeight - block, block * 14, block, 0, 0, 70, 5)
    const d = pen.getImageData(0, 2, 70, 1).data
    const bit = i => d[(i * 5 + 2) * 4 + 1] > 127 ? 1 : 0
    if (bit(0) !== 1 || bit(13) !== 0) return null
    let n = 0
    for (let i = 1; i <= 12; i++) n = n * 2 + bit(i)
    return n
  }
  // Slowed time cannot reach into the camera worker's clock, so there the frames go through the page.
  // At real speed the page keeps whatever path it would use for a player.
  if (!speed) delete window.MediaStreamTrackProcessor
  // every new camera picture, as the page sees it arrive
  const watch = video => {
    const each = () => {
      const f = frameOf(video)
      if (f !== null) trace.captures.push({ t: performance.now(), f })
      video.requestVideoFrameCallback(each)
    }
    video.requestVideoFrameCallback(each)
  }
  const Real = window.Worker
  window.Worker = class extends Real {
    constructor(url, options) {
      // On a server without a graphics card the hand model must run on the processor.
      super(url, !speed && options?.name === 'hands-gpu' ? { ...options, name: 'hands' } : options)
      this.addEventListener('message', ({ data }) => {
        // the body model's own results carry no hands: counted as frames they would read as hands not seen
        if (data?.type !== 'frame' || options?.name === 'body') return
        const r = v => Math.round(v * 1e4) / 1e4
        trace.raw.push({ t: data.frame.time, age: performance.now() - data.frame.time, hands: data.frame.hands.map(h => h.map(p => [r(p.x), r(p.y), r(p.z ?? 0)])), world: data.frame.world?.map(h => h.map(p => [r(p.x), r(p.y), r(p.z ?? 0)])), size: [data.frame.sourceWidth, data.frame.sourceHeight], seen: data.frame.seen?.map(q => ({ x: r(q.x), y: r(q.y), size: r(q.size), p: q.p.map(r), c: q.c?.map(r) })), looks: data.frame.looks?.map(k => k.map(r)) })
      })
    }
  }
  if (!speed) {
    // nobody looks at the server's picture: skip the pixels, keep every line of game logic
    for (const proto of [window.WebGL2RenderingContext?.prototype, window.WebGLRenderingContext?.prototype]) {
      if (!proto) continue
      for (const name of ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced', 'drawRangeElements']) if (proto[name]) proto[name] = () => {}
    }
  }
  let hooked = null
  const hook = () => {
    const source = window.__HANDS__?.source
    if (source && source !== hooked && source.video) {
      hooked = source
      trace.live = true
      watch(source.video)
      const update = source.update.bind(source)
      source.update = (dt, now) => {
        const result = update(dt, now)
        const t = performance.now()
        for (const e of result.events) if (e.type !== 'give') trace.events.push({ type: e.type, hand: e.hand, tier: e.tier, on: e.on, t: e.t, seen: t })
        // What is on screen: the page's own drawn() hook if it has one, else the landmarks it poses hands from.
        const drawn = {}
        const own = window.__HANDS__.drawn?.()
        for (const side of ['left', 'right']) {
          if (own) {
            const d = own[side]
            drawn[side] = d ? [d.x, d.y] : null
            continue
          }
          const lm = result.light[side].present ? result.light[side].landmarks : null
          drawn[side] = lm ? [1 - [0, 5, 9, 13, 17].reduce((a, i) => a + lm[i].x, 0) / 5, [0, 5, 9, 13, 17].reduce((a, i) => a + lm[i].y, 0) / 5] : null
        }
        const f = frameOf(source.video)
        trace.draws.push({ t, f, left: drawn.left, right: drawn.right })
        return result
      }
    }
    raf(hook)
  }
  raf(hook)
}

const notes = new Map()
async function play(name) {
  const meta = JSON.parse(readFileSync(join(videos, name + '.json'), 'utf8'))
  const video = join(videos, name + (speed ? '.mjpeg' : '.y4m'))
  const browser = await chromium.launch({
    channel: speed ? 'chrome' : 'chromium',
    args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', `--use-file-for-fake-video-capture=${video}`, '--mute-audio',
      '--autoplay-policy=no-user-gesture-required', '--disable-background-timer-throttling', '--disable-renderer-backgrounding',
      ...(speed ? ['--use-angle=metal', '--enable-gpu'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'])],
  })
  try {
    const context = await browser.newContext({ viewport: speed ? { width: 1440, height: 810 } : { width: 480, height: 270 }, permissions: ['camera'] })
    const page = await context.newPage()
    const errors = []
    page.on('pageerror', e => errors.push(e.message))
    page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errors.push(m.text().slice(0, 300)) })
    page.on('crash', () => errors.push('page crashed'))
    notes.set(name, errors)
    page.setDefaultTimeout(speed ? 240000 : 900000)
    await page.addInitScript(probe, { K, speed })
    await page.goto(`http://127.0.0.1:${server.address().port}/hands.html?qa&quality=${speed ? 'medium' : 'low'}${query ? '&' + query : ''}`)
    await page.click('#camera', { timeout: 60000 })
    await page.waitForFunction(() => window.__T__.live && window.__T__.captures.length > 1, null, { polling: 200 })
    // one clean pass: from the start of the file to its end
    const lead = meta.lead
    let start = await page.evaluate(() => window.__T__.captures[0])
    if (start.f > lead * .8) {
      await page.waitForFunction(() => {
        const c = window.__T__.captures
        return c.some((x, i) => i && x.f < c[i - 1].f - 30)
      }, null, { polling: 100 })
    }
    const from = await page.evaluate(() => {
      const T = window.__T__, c = T.captures
      let i = c.length - 1
      while (i > 0 && !(c[i].f < c[i - 1].f - 30)) i--
      window.__HANDS__.source.reset()
      window.__HANDS__.source.detector.profile = null
      T.events.length = 0
      return c[i].t
    })
    const total = meta.lead + meta.frames.length
    await page.waitForFunction(([from, total]) => {
      const c = window.__T__.captures
      const after = c.filter(x => x.t >= from)
      return after.some((x, i) => i && x.f < after[i - 1].f - 30) || (after.length && after.at(-1).f >= total - 2)
    }, [from, total], { polling: 200, timeout: 900000 })
    const trace = await page.evaluate(() => window.__T__)
    trace.from = from
    trace.errors = errors
    trace.screen = await page.evaluate(() => [innerWidth, innerHeight])
    trace.stats = await page.evaluate(() => ({ ...window.__HANDS__.source.stats }))
    trace.own = await page.evaluate(() => !!window.__HANDS__.drawn)
    trace.speed = speed
    writeFileSync(join(out, name + '.trace.json'), JSON.stringify(trace))
    console.log('traced', name, trace.captures.length, 'captures', trace.events.length, 'events', errors.length ? 'ERRORS ' + errors[0] : '')
  } catch (error) {
    console.log('FAILED', name, error.message.split('\n')[0], (notes.get(name) || []).filter(e => !/GPU stall|GL Driver/.test(e)).slice(0, 4).join(' | '))
  } finally {
    await browser.close()
  }
}

const queue = [...clips]
await Promise.all(Array.from({ length: Math.min(jobs, queue.length) }, async () => {
  while (queue.length) await play(queue.shift())
}))
server.close()
