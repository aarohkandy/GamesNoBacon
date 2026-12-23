import { build } from 'vite'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { startHost } from '../server/host.js'
import { launch } from './chrome.js'

const out = process.argv[2]
const outDir = await mkdtemp(join(tmpdir(), 'hitfx-'))
const inspection = `
  import { createGame as newSurvey, step as stepSurvey } from '../shared/game.js'
  let survey, me
  const copy = () => structuredClone(survey)
  window.setup = () => {
    survey = newSurvey({ map: 'storm' })
    survey.phase = 'live'; survey.remaining = 90; survey.time = 20
    me = survey.players[0]
    for (const p of survey.players) { p.bot = false; p.alive = false; p.hp = 0 }
    Object.assign(me, { alive: true, hp: 100, x: 0, z: 26, yaw: 0, pitch: 0, armor: 100 })
    for (const [i, x, z] of [[5, .05, 22.8], [6, 30, -20]]) Object.assign(survey.players[i], { alive: true, hp: 20, armor: 0, x, z, yaw: Math.PI })
    survey.events = []
    welcome(copy(), me.id, false)
    input.orient(me)
    document.getElementById('toast').hidden = true
  }
  window.kill = () => {
    window.holdInspection = true
    const victim = survey.players[5]
    for (let i = 0; i < 60 && victim.alive; i++) {
      survey.events = []
      const fire = i % 8 === 0
      stepSurvey(survey, new Map([[me.id, { forward: 0, strafe: 0, yaw: 0, pitch: -.004 - (i % 3) * .004, fire, firePressed: fire, seq: i + 1 }]]), 1 / 30)
    }
    snapshot(copy())
    for (let i = 0; i < 5; i++) renderer.draw(game, player, 1 / 30, { x: 0, y: 0 })
    return survey.events.filter(e => e.type === 'shot').map(e => [e.hit, e.head, e.kill])
  }
  window.hurt = () => {
    survey.events = [{ type: 'shot', id: survey.players[6].id, team: 'b', gun: 'pulse', x: 9, y: 1.6, z: 24, tx: 0, ty: 1.3, tz: 26, hit: me.id, kill: false, head: false }]
    snapshot(copy())
    renderer.draw(game, player, .2, { x: 0, y: 0 })
  }
  window.freeze = t => { for (const a of document.getAnimations()) { a.pause(); a.currentTime = t } }
`
let browser, host
try {
  await build({ logLevel: 'error', build: { outDir }, plugins: [{ name: 'hitfx-inspection', enforce: 'pre',
    transform(code, id) {
      if (!id.endsWith('/client/main.js')) return
      const frame = 'function frame(now) {\n  requestAnimationFrame(frame)'
      if (!code.includes(frame)) throw new Error('no render loop')
      return code.replace(frame, frame + '\n  if (window.holdInspection) return') + inspection
    } }] })
  console.log('built')
  host = await startHost({ port: 0, root: outDir })
  browser = await launch()
  const page = await browser.newPage({ viewport: { width: 1440, height: 810 } })
  page.setDefaultTimeout(30000)
  page.on('pageerror', e => console.error('PAGEERROR', e.message))
  page.on('console', m => { if (m.type() === 'error') console.error('CONSOLE', m.text()) })
  await page.goto('http://127.0.0.1:' + host.port + '/?arena=storm')
  await page.locator('#level-bars i').first().waitFor({ state: 'attached' })
  await page.locator('#loading').waitFor({ state: 'hidden', timeout: 60000 })
  console.log('ready')
  await page.evaluate(() => window.setup())
  await page.waitForTimeout(1500)
  console.log('kill', JSON.stringify(await page.evaluate(() => { const r = window.kill(); window.freeze(120); return r })))
  await page.screenshot({ path: out + '/hit-mark.jpg', type: 'jpeg', quality: 90 })
  await page.evaluate(() => window.freeze(600))
  await page.screenshot({ path: out + '/hit-stub.jpg', type: 'jpeg', quality: 90 })
  await page.evaluate(() => { window.hurt(); window.freeze(200) })
  await page.screenshot({ path: out + '/hit-smear.jpg', type: 'jpeg', quality: 90 })
  console.log('done')
} finally {
  await browser?.close(); await host?.close(); await rm(outDir, { recursive: true, force: true })
}
