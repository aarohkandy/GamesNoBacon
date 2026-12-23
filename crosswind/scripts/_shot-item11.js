// Before/after frames of the Cape Solis and Frostline changes, from player height.
// node scripts/_shot-item11.js cape|ridge [id,...]
import { build } from 'vite'
import { mkdir, mkdtemp, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { startHost } from '../server/host.js'
import { launch } from './chrome.js'
import { CHANGES } from '../shared/changes.js'

// [x, z, lookX, lookY, lookZ]
const views = {
  net: [1.6, 28, 0, 2.2, 19.2],
  sluice: [18.6, 16.4, 10, .6, 12],
  bond: [-22.2, 10.6, -22.2, 1.9, 4.75],
  shutter: [18.7, 4, 17.9, 1.75, 0],
  column: [.3, -5.3, -4.3, 1.4, -8.1],
  drift: [-32.2, -.6, -31.8, 1.6, -9]
}
const map = process.argv[2] || 'cape'
const only = process.argv[3]?.split(',')
await mkdir('artifacts/item11', { recursive: true })
const outDir = await mkdtemp(join(process.cwd(), 'artifacts', 'item11-build-'))
const inspection = `
  import { createGame as newSurvey } from '../shared/game.js'
  let survey
  window.look = (x, z, yaw, pitch, mask, pending, frames, fresh) => {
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
      p.bot = false
      welcome(survey, p.id, false)
      document.getElementById('toast').hidden = true
    }
    window.holdInspection = true
    const me = survey.players[0]
    Object.assign(me,{x,z,yaw,pitch})
    for (const other of survey.players.slice(1)) other.hidden = true
    // A man standing in the flood, for the rings round his legs.
    if (mapId === 'cape' && x > 15) Object.assign(survey.players[1], { x: 11.6, z: 12.7, yaw: -1, alive: true })
    if (fresh) renderer.draw(null, null, 0, {x:0,y:0})
    survey.city = { mask, hp: [], pending, due: [] }
    input.orient(me)
    predicted = null
    snapshot(survey)
    for (let i = 0; i < frames; i++) { survey.time += .3; renderer.draw(survey, me, .3, {x:0,y:0}) }
    radar(survey, me)
  }
`
let browser, host
const errors = []
try {
  await build({ logLevel: 'error', build: { outDir }, plugins: [{
    name: 'local-art-inspection', enforce: 'pre',
    transform(code, id) {
      if (!id.endsWith('/client/main.js')) return
      const frame = 'function frame(now) {\n  requestAnimationFrame(frame)'
      if (!code.includes(frame)) throw new Error('Inspection could not locate the render loop')
      return code.replace(frame, frame + '\n  if (window.holdInspection) return') + inspection
    }
  }] })
  host = await startHost({ port: 0, root: outDir })
  browser = await launch()
  const page = await browser.newPage({ viewport: { width: 1440, height: 810 } })
  page.on('pageerror', e => { errors.push(e.message); console.error(e.message) })
  page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') console.error(m.text().slice(0, 600)) })
  await page.addInitScript(() => localStorage.setItem('crosswind.preferences.v1', JSON.stringify({ quality: 'medium' })))
  await page.goto('http://127.0.0.1:' + host.port + '/?arena=' + map, { timeout: 120000 })
  await page.locator('#level-bars i').first().waitFor({ state: 'attached', timeout: 120000 })
  await page.locator('#loading').waitFor({ state: 'hidden', timeout: 180000 })
  for (const [i, c] of CHANGES[map].entries()) {
    if (only && !only.includes(c.id)) continue
    const [x, z, lx, ly, lz] = views[c.id]
    const yaw = Math.atan2(x - lx, z - lz), pitch = Math.atan2(ly - 1.55, Math.hypot(x - lx, z - lz))
    const shot = async (label, args) => {
      await page.evaluate(a => window.look(...a), [x, z, yaw, pitch, ...args])
      await page.waitForTimeout(600)
      await page.screenshot({ path: `artifacts/item11/${map}-${c.id}-${label}.jpg`, type: 'jpeg', quality: 92, timeout: 120000 })
      console.log('shot', c.id, label)
    }
    await shot('before', [0, 0, 2, true])
    // In the act: the event has just happened and time runs on.
    const slow = c.kind === 'open' || c.boxes
    await shot('during', [1 << i, slow ? 1 << i : 0, c.kind === 'open' ? 10 : c.boxes ? 3 : 4, false])
    await shot('after', [1 << i, 0, 3, true])
  }
} finally {
  await browser?.close()
  await host?.close()
  await rm(outDir, { recursive: true, force: true })
}
if (errors.length) process.exitCode = 1
