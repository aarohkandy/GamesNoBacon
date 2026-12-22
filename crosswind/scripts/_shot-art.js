import { chromium } from 'playwright'
// Render repeatable player-height shots of our maps. The inspection hook below
// exists only in this temporary Vite build; a normal build contains no test API.
import { build } from 'vite'
import { mkdir, mkdtemp, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { startHost } from '../server/host.js'

// ART seat temporary shot harness. usage: node scripts/_shot-art.js <spec.json>
import { readFileSync } from 'node:fs'
const spec = JSON.parse(readFileSync(process.argv[2], 'utf8'))
const quality = spec.quality || 'medium'
const outDir = await mkdtemp(join(process.cwd(), 'artifacts', 'survey-art-'))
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
  browser = await chromium.launch({
    executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    args: ['--mute-audio','--disable-background-timer-throttling','--enable-gpu','--use-angle=metal',
      ...(spec.perf ? ['--disable-frame-rate-limit','--disable-gpu-vsync'] : [])]
  })
  for (const [map, views] of Object.entries(spec.maps)) await inspect(map, views)
} finally {
  await browser?.close()
  await host?.close()
  await rm(outDir, { recursive:true, force:true })
}

async function inspect(map, views) {
  const page = await browser.newPage({ viewport: { width:1440, height:810 } })
  const errors = []
  const origin = 'http://127.0.0.1:' + host.port
  page.on('pageerror', e => { errors.push(e.message); console.error(e.message) })
  page.on('console', msg => { if (msg.type() === 'error') { errors.push(msg.text()); console.error(msg.text()) } })
  await page.addInitScript(value => { localStorage.setItem('crosswind.preferences.v1',JSON.stringify({quality:value})) }, quality)
  const t0 = Date.now()
  await page.goto(origin + '/?arena=' + map)
  await page.locator('#level-bars i').first().waitFor({state:'attached'})
  await page.locator('#loading').waitFor({state:'hidden', timeout: 90000})
  console.log('Ready', map, ((Date.now()-t0)/1000).toFixed(1)+'s')
  for (const [name, ...args] of views) {
    await page.evaluate(vals => window.inspectArena(...vals), args)
    await page.waitForTimeout(spec.wait || 500)
    if (spec.perf) {
      const s = await page.evaluate(() => new Promise(resolve => {
        let last = 0; const f = []
        const t = setTimeout(() => resolve(f), 6000)
        function frame(time) { if (last) f.push(time-last); last = time
          if (f.length >= 240) { clearTimeout(t); resolve(f) } else requestAnimationFrame(frame) }
        requestAnimationFrame(frame)
      }))
      s.sort((a,b) => a-b)
      console.log(map, name, 'n', s.length, 'median', s[s.length>>1]?.toFixed(2), 'p95', s[Math.floor(s.length*.95)]?.toFixed(2))
    }
    if (!spec.noimg) await page.screenshot({ path: spec.out + '/' + map + '-' + name + '.jpg', type:'jpeg', quality:92 })
    if (errors.length) break
  }
  await page.close()
}
