import { build } from 'vite'
import { rm } from 'node:fs/promises'
import { startHost } from '../server/host.js'
import { launch } from './chrome.js'

const out = process.argv[2]
const which = process.argv[3].split(',')
const face = (x, z, tx, tz, pitch) => [x, z, Math.atan2(x - tx, z - tz), pitch]
// [change bit, camera, frames to take as seconds after the change]
const views = {
  hydrant: [0, face(-1.3, 10.6, -5.6, 13.6, -.22), [.7, 6]],
  chandlery: [1, face(-11.6, 10.6, -14.2, 8, -.08), [6, 12.8]],
  crane: [2, face(23.3, 23.4, 23.2, 17.9, .17), [.95, 4]],
  fusebox: [3, face(-4.4, 4, -6.9, 5.6, -.08), [.3, 6]],
  avenue: [3, face(1.6, 14.5, 0, -12, .02), [.3, 2.5]],
  caps: [null, face(-12.3, 28.3, -12.3, 24.5, -.5), []]
}
const inspection = `
  import { createGame as newSurvey } from '../shared/game.js'
  let survey
  window.look = (x, z, yaw, pitch, mask) => {
    if (!survey) {
      survey = newSurvey({map:mapId})
      survey.phase = 'live'; survey.remaining = 90; survey.time = 20
      const p = survey.players[0]
      p.gun = p.primary = 'vector'; p.ammo = 25; p.reserve = 75; p.armor = 100; p.bot = false
      for (const q of survey.players.slice(1)) q.hidden = true
      welcome(survey, p.id, false)
      document.getElementById('toast').hidden = true
    }
    survey.city = { mask, hp: [] }
    Object.assign(survey.players[0], {x,z,yaw,pitch})
    input.orient(survey.players[0])
    predicted = null
    snapshot(survey)
  }
  window.clock = () => {
    const draw = renderer.draw
    window.sim = 0
    renderer.draw = (...a) => { window.sim += a[2]; return draw(...a) }
  }
  window.stand = () => {
    const spots = [[-1.4,4.2],[2.6,-3.6],[.4,-12]]
    spots.forEach(([x,z], i) => Object.assign(survey.players[i+5], {x,y:0,z,yaw:Math.PI,alive:true,hidden:false,vx:0,vz:0}))
    snapshot(survey)
  }
  window.die = () => {
    const spots = [[-12.9,24.6],[-11.8,25.1],[-13.3,25.7],[-11.4,24.3],[-12.4,23.9]]
    spots.forEach(([x,z], i) => Object.assign(survey.players[i+1], {x,y:0,z,alive:false,eliminatedAt:12,hidden:false}))
    snapshot(survey)
  }
`
let browser, host
try {
  await build({ logLevel: 'error', build: { outDir: out + '/build' }, plugins: [{
    name: 'inspect', enforce: 'pre',
    transform(code, id) { if (id.endsWith('/client/main.js')) return code + inspection }
  }] })
  host = await startHost({ port: 0, root: out + '/build' })
  browser = await launch()
  const page = await browser.newPage({ viewport: { width:1280, height:720 } })
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  page.on('console', m => { if (/error|warning/.test(m.type()) && !/bounce/.test(m.text())) errors.push(m.text().slice(0, 400)) })
  await page.addInitScript(() => localStorage.setItem('crosswind.preferences.v1', JSON.stringify({quality:'medium', volume:0})))
  await page.goto('http://127.0.0.1:' + host.port + '/?arena=storm')
  await page.locator('#level-bars i').first().waitFor({state:'attached'})
  await page.locator('#loading').waitFor({state:'hidden', timeout: 90000})
  // Wait in simulation seconds: a software renderer draws only a few frames a second.
  await page.evaluate(() => window.clock())
  const pass = async seconds => {
    const from = await page.evaluate(() => window.sim)
    await page.waitForFunction(to => window.sim >= to, from + seconds, { timeout: 150000 })
  }
  const shot = name => page.screenshot({ path: out + '/' + name + '.jpg', type:'jpeg', quality:92 })
  for (const name of which) {
    const [bit, cam, times] = views[name]
    await page.evaluate(a => window.look(...a), [...cam, 0])
    await pass(.9)
    if (name === 'avenue') await page.evaluate(() => window.stand())
    if (bit === null) {
      await page.evaluate(() => window.die())
      await pass(.6)
      await shot(name)
      await page.evaluate(a => window.look(...a), [-12.45, 25.55, 0, -.9, 0])
      await pass(.5)
      await shot(name + '-walk')
    } else {
      await shot(name + '-before')
      await page.evaluate(a => window.look(...a), [...cam, 1 << bit])
      let waited = 0
      for (const [i, at] of times.entries()) {
        await pass(at - waited)
        waited = at
        await shot(name + (i === times.length - 1 ? '-after' : '-mid'))
      }
    }
    console.log('shot', name)
  }
  console.log([...new Set(errors)].slice(0, 8).join('\n'))
} finally {
  await browser?.close()
  await host?.close()
  await rm(out + '/build', { recursive:true, force:true })
}
