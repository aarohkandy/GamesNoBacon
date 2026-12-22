import { build } from 'vite'
import { rm } from 'node:fs/promises'
import { startHost } from '../server/host.js'
import { launch } from './chrome.js'

const out = process.argv[2]
const which = process.argv[3].split(',')
const quality = process.argv[4] || 'medium'
const face = (x, z, tx, tz, pitch) => [x, z, Math.atan2(x - tx, z - tz), pitch]
// [change bit, camera, frames to take as seconds after the change]
const views = {
  hydrant: [0, face(-1.2, 19.3, -5.2, 13.4, -.24), [.7, 6]],
  chandlery: [1, face(-12.1, 10.7, -14.2, 7.8, -.08), [5, 13]],
  crane: [2, face(23.3, 23.4, 23.2, 17.9, .17), [1, 4]],
  fusebox: [3, face(-3.6, 3.2, -6.9, 5.6, -.06), [.35, 6]],
  avenue: [3, face(0, 24, 0, 0, .04), [6]],
  inside: [1, face(-13.9, 9.9, -13.9, 4, -.05), [13]],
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
  page.on('console', m => { if (/error|warning/.test(m.type()) && !/bounce/.test(m.text())) errors.push(m.text()) })
  await page.addInitScript(q => localStorage.setItem('crosswind.preferences.v1', JSON.stringify({quality:q, volume:0})), quality)
  await page.goto('http://127.0.0.1:' + host.port + '/?arena=storm')
  await page.locator('#level-bars i').first().waitFor({state:'attached'})
  await page.locator('#loading').waitFor({state:'hidden', timeout: 90000})
  const shot = name => page.screenshot({ path: out + '/' + name + '.jpg', type:'jpeg', quality:92 })
  for (const name of which) {
    const [bit, cam, times] = views[name]
    await page.evaluate(a => window.look(...a), [...cam, 0])
    await page.waitForTimeout(900)
    if (bit === null) {
      await page.evaluate(() => window.die())
      await page.waitForTimeout(600)
      await shot(name)
      await page.evaluate(a => window.look(...a), [-12.45, 25.55, 0, -.9, 0])
      await page.waitForTimeout(500)
      await shot(name + '-walk')
      continue
    }
    await shot(name + '-before')
    await page.evaluate(a => window.look(...a), [...cam, 1 << bit])
    let waited = 0
    for (const [i, at] of times.entries()) {
      await page.waitForTimeout((at - waited) * 1000)
      waited = at
      await shot(name + (i === times.length - 1 ? '-after' : '-mid'))
    }
    console.log('shot', name)
  }
  console.log([...new Set(errors)].slice(0, 8).join('\n'))
} finally {
  await browser?.close()
  await host?.close()
  await rm(out + '/build', { recursive:true, force:true })
}
