// Render repeatable player-height shots of our maps. The inspection hook below
// exists only in this temporary Vite build; a normal build contains no test API.
import { build } from 'vite'
import { mkdir, mkdtemp, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { startHost } from '../server/host.js'
import { launch, device } from './chrome.js'
import { spawns as ridgeSpawns } from '../shared/ridge.js'
import { spawns as capeSpawns } from '../shared/cape.js'

const selection = process.argv[2] || 'storm'
const maps = selection === 'outdoors' ? ['ridge', 'cape'] : [selection]
const quality = process.argv[3] || 'medium'
const turnStudy = process.argv.includes('--turns')
const start = player => [player.x, player.z, player.yaw, 0]
const shots = {
  storm: [
    ['start',0,29,0,0], ['bar-door',-12.25,23,.21,0], ['bar',-10.7,16.2,1.85,-.04], ['bar-coats',-13.6,20.3,-1.35,-.05], ['bar-back',-12.8,14.6,.95,-.1],
    ['gallery',17.1,-10.1,-1.23,-.04], ['gallery2',23.5,-8.9,.75,-.02], ['metro',9.67,11,-1.61,.04], ['switch',-2.9,9.75,.15,-.26],
    ['b-south',-3.6,11.4,.05,-.2], ['c-square',-17,-3.6,.85,-.18], ['clock',0,-12,0,.42], ['red',-1,19,.45,-.2], ['street',-1.5,24,.18,-.22]
  ],
  ridge: [
    ['start',...start(ridgeSpawns.a[0])], ['cable',-32,9,1.23,.1], ['gallery',20.2,-.8,0,0],
    ['platform',-23,-4.5,.38,.1], ['north',...start(ridgeSpawns.b[0])], ['pass',-9.3,13.2,0,-.1], ['clock-hall',-4.8,5.7,-.82,.02]
  ],
  cape: [
    ['start',...start(capeSpawns.a[0])], ['sea',-35,-6,1.1,0], ['bridge',0,18,.12,.06],
    ['jetty',-23,-6,.4,.05], ['atrium',26,-7,.25,0], ['north',...start(capeSpawns.b[0])], ['market',31.6,11.6,0,.22]
  ]
}
if (maps.some(id => !Object.hasOwn(shots, id))) throw new RangeError('Expected storm, ridge, cape or outdoors')
await mkdir('artifacts', { recursive: true })
const outDir = await mkdtemp(join(process.cwd(), 'artifacts', 'survey-'))
const inspection = `
  import { createGame as newSurvey } from '../shared/game.js'
  let survey
  window.inspectArena = (x, z, yaw, pitch, shift = 0) => {
    if (!survey) {
      survey = newSurvey({map:mapId})
      survey.phase = 'live'
      survey.remaining = 90
      survey.time = 20
      const p = survey.players[0]
      p.name = 'Survey'
      p.gun = p.primary = 'vector'
      p.ammo = 25
      p.reserve = 75
      p.armor = 100
      p.bot = false
      welcome(survey, p.id, false)
      document.getElementById('toast').hidden = true
    }
    Object.assign(survey.players[0],{x,z,yaw,pitch})
    for (const other of survey.players.slice(1)) other.hidden = Math.hypot(other.x-x,other.z-z) < .65
    survey.device = x === -22 && z === -7.95 ? { site:'A',x:-23,z:-10,remaining:22.6 } : null
    input.orient(survey.players[0])
    if (survey.tram) { survey.tram.shift = shift; survey.tram.activatedBy = shift ? 1 : null }
    predicted = null
    snapshot(survey)
  }
  // Advance the actual player rig on fixed 30 Hz steps. Pausing only the
  // inspection build's animation loop lets Chrome capture the exact frame
  // even if the window is busy or the screenshot itself takes 100 ms.
  window.inspectTurn = (first, from, to, steps) => {
    if (first) {
      const x = mapId === 'ridge' ? -3 : 0
      const z = mapId === 'storm' ? 24 : 27.75
      window.inspectArena(x, z, 0, -.23)
      window.holdInspection = true
      for (const p of survey.players) p.hidden = true
      Object.assign(survey.players[1], {
        x:x-.48, z:z-2.6, hidden:false, yaw:from, gun:'vector', aim:true
      })
    }
    const mate = survey.players[1]
    for (let i=1; i<=steps; i++) {
      const angle = from + (to-from)*i/steps
      mate.yaw = Math.atan2(Math.sin(angle), Math.cos(angle))
      survey.time += 1/30
      renderer.draw(survey, survey.players[0], 1/30, { x:0, y:0 })
    }
    radar(survey, survey.players[0])
  }
`
let browser, host
try {
  await build({ logLevel: 'error', build: { outDir }, plugins: [{
    name: 'local-art-inspection', enforce: 'pre',
    transform(code, id) {
      if (id.endsWith('/client/main.js')) {
        const frame = 'function frame(now) {\n  requestAnimationFrame(frame)'
        if (!code.includes(frame)) throw new Error('Inspection could not locate the render loop')
        return code.replace(frame, frame + '\n  if (window.holdInspection) return') + inspection
      }
    }
  }] })
  host = await startHost({ port: 0, root: outDir })
  browser = await (await import('playwright')).chromium.launch({ executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args:['--enable-gpu','--use-angle=metal','--disable-frame-rate-limit','--disable-gpu-vsync','--disable-background-timer-throttling','--mute-audio'] })
  for (const check of maps) await inspect(check)
} finally {
  await browser?.close()
  await host?.close()
  await rm(outDir, { recursive:true, force:true })
}

// Reuse the browser process for an outdoor comparison. Close the previous
// page and its WebGL context before opening the next scene.
async function inspect(check) {
  const page = await browser.newPage({ viewport: { width:1440, height:810 } })
  const errors = []
  const origin = 'http://127.0.0.1:' + host.port
  page.on('request', req => {
    const url = new URL(req.url())
    if (/^https?:$/.test(url.protocol) && url.origin !== origin) errors.push('External asset: ' + req.url())
  })
  page.on('pageerror', e => { errors.push(e.message); console.error(e.message) })
  page.on('console', msg => {
    if (msg.type() === 'error') { errors.push(msg.text()); console.error(msg.text()) }
  })
  await page.addInitScript(value => {
    localStorage.setItem('crosswind.preferences.v1',JSON.stringify({quality:value}))
  },quality)
  await page.addInitScript(() => {
    window.calls = 0; window.tris = 0
    const p = WebGL2RenderingContext.prototype
    for (const [name, at, inst] of [['drawElements',1],['drawArrays',2],['drawElementsInstanced',1,4],['drawArraysInstanced',2,3]]) {
      const real = p[name]
      p[name] = function (...a) { window.calls++; window.tris += a[at] / 3 * (inst ? a[inst] : 1); return real.apply(this, a) }
    }
  })
  const t0 = Date.now()
  await page.goto(origin + '/?arena=' + check)
  await page.locator('#level-bars i').first().waitFor({state:'attached'})
  await page.locator('#loading').waitFor({state:'hidden', timeout: 90000})
  console.log('LOAD ms', Date.now() - t0)
  if (await page.isVisible('#menu-error')) throw new Error(await page.innerText('#menu-error'))
  console.log('Ready', check, quality, await device(page))
  async function snapshot(label) {
    await page.waitForTimeout(350)
    await page.screenshot({ path:'artifacts/dress-' + check + '-survey-' + label + '.jpg',type:'jpeg',quality:94 })
    console.log('Inspected', label)
  }
  await snapshot('lobby')
  const views = turnStudy ? shots[check].filter(([name]) => name === 'bar-door') : shots[check]
  for (const [name, ...args] of views) {
    await page.evaluate(vals => window.inspectArena(...vals), args)
    if (name === 'start') {
      const samples = await page.evaluate(() => new Promise(resolve => {
        let last = 0
        const frames = []
        function frame(time) {
          if (last) frames.push(time-last)
          last = time
          if (frames.length >= 36 || frames.reduce((a,b)=>a+b,0)>5000) resolve(frames)
          else requestAnimationFrame(frame)
        }
        requestAnimationFrame(frame)
      }))
      samples.sort((a,b) => a-b)
      console.log('Frame count / median ms / p90 ms', samples.length, samples[samples.length>>1], samples[Math.floor(samples.length*.9)])
    }
    await page.waitForTimeout(600)
    const m = await page.evaluate(() => new Promise(done => {
      const times = []; let last = 0, c = 0, t = 0
      function frame(now) {
        if (last) times.push(now - last)
        else { window.calls = 0; window.tris = 0 }
        last = now
        if (times.length < 120) return requestAnimationFrame(frame)
        times.sort((a, b) => a - b)
        done({ median: times[60].toFixed(1), p95: times[114].toFixed(1), calls: Math.round(window.calls / 120), ktris: Math.round(window.tris / 120000) })
      }
      requestAnimationFrame(frame)
    }))
    console.log('PERF', name, JSON.stringify(m))
    await snapshot(name)
    if (errors.length) throw new Error(errors[0])
  }
  if (turnStudy || selection === 'outdoors') {
    const turns = [
      ['idle', 0, 0, 5], ['plant', 0, 50, 4], ['step', 50, 94, 4],
      ['settled', 94, 94, 19], ['seam', 94, 187, 8],
      ['return', 187, 138, 4], ['finish', 138, 138, 19]
    ]
    for (const [name, start, end, n] of turnStudy ? turns : turns.slice(0, 3)) {
      await page.evaluate(args => window.inspectTurn(...args), [name === 'idle', start*Math.PI/180, end*Math.PI/180, n])
      await snapshot('turn-' + name)
      if (errors.length) throw new Error(errors[0])
    }
  }
  await page.close()
}
