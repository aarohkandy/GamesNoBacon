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
const all = [
  ['start',0,29,0,0], ['avenue',1.2,19,0.05,.02], ['west',-2,22,.93,.21], ['bar',-10.7,16.2,1.85,-.04],
  ['gallery',17.1,-10.1,-1.23,-.04], ['metro',9.67,11,-1.61,.04], ['north',0,-29,Math.PI,.04], ['side-b',24.4,-4.22,.15,.06]
]
const only = (process.env.VIEWS || '').split(',').filter(Boolean)
const shots = { storm: only.length ? all.filter(v => only.includes(v[0])) : all }
if (maps.some(id => !Object.hasOwn(shots, id))) throw new RangeError('Expected storm, ridge, cape or outdoors')
await mkdir('artifacts', { recursive: true })
const outDir = await mkdtemp(join(process.cwd(), 'artifacts', 'survey-'))
const SHOTS = process.env.OUT
const inspection = `
  import { setAvenueLamps as cut } from './lamps.js'
  window.darkAvenue = () => cut(false)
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
  browser = await launch()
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
  page.on('console', msg => { if (/bounce|Warning|WARN/i.test(msg.text())) msg.args().length ? Promise.all(msg.args().map(a => a.jsonValue())).then(v => console.log(JSON.stringify(v))) : console.log(msg.text()) })
  const t0 = Date.now()
  await page.goto(origin + '/?arena=' + check)
  await page.locator('#level-bars i').first().waitFor({state:'attached'})
  await page.locator('#loading').waitFor({state:'hidden', timeout: 90000})
  console.log('load ms', Date.now() - t0)
  if (await page.isVisible('#menu-error')) throw new Error(await page.innerText('#menu-error'))
  console.log('Ready', check, quality, await device(page))
  async function snapshot(label) {
    await page.waitForTimeout(350)
    await page.screenshot({ path:SHOTS + '/light-' + label + '.jpg',type:'jpeg',quality:94 })
    console.log('Inspected', label)
  }
  const views = turnStudy ? shots[check].filter(([name]) => name === 'bar-door') : shots[check]
  for (const [name, ...args] of views) {
    await page.evaluate(vals => window.inspectArena(...vals), args)
    await snapshot(name)
    if (errors.length) throw new Error(errors[0])
  }
  if (process.env.DARK) {
    await page.evaluate(() => window.darkAvenue())
    await page.evaluate(vals => window.inspectArena(...vals), [1.2,19,0.05,.02])
    await snapshot('avenue-dark')
  }
  const frames = await page.evaluate(() => new Promise(resolve => {
    window.inspectArena(0,29,0,0)
    let last = 0
    const list = []
    requestAnimationFrame(function frame(time) {
      if (last) list.push(time-last)
      last = time
      if (list.length >= 180) resolve(list)
      else requestAnimationFrame(frame)
    })
  }))
  frames.sort((a,b) => a-b)
  console.log('frame median / p95 ms', frames[90].toFixed(1), frames[171].toFixed(1))
  await page.close()
}
