import { build } from 'vite'
import { mkdir, mkdtemp, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { startHost } from '../server/host.js'
import { launch } from './chrome.js'

const out = '/private/tmp/claude-501/s/579647489205/scratchpad/'
const map = process.argv[2] || 'storm'
const only = process.argv[3]?.split(',')
await mkdir(out, { recursive:true })
const outDir = await mkdtemp(join(out, 'pl-build-'))
const inspection = `
  import { createGame as newSurvey } from '../shared/game.js'
  let survey
  window.stage = (cam, actors, frames = 16) => {
    if (!survey) {
      survey = newSurvey({map:mapId})
      survey.phase = 'live'
      survey.remaining = 90
      survey.time = 20
      welcome(survey, survey.players[0].id, false)
      document.getElementById('toast').hidden = true
      window.holdInspection = true
    }
    const me = survey.players[0]
    survey.coats ??= survey.players.filter((p, i) => i && p.team === 'b')
    survey.mates ??= survey.players.filter((p, i) => i && p.team === 'a')
    Object.assign(me, { bot:false, gun:'vector', primary:'vector', ammo:25, team:'a', alive:true }, cam)
    for (const p of survey.players.slice(1)) {
      const coats = actors.filter(x => x.team === 'b'), mates = actors.filter(x => x.team === 'a')
      const a = survey.coats.includes(p) ? coats[survey.coats.indexOf(p)] : mates[survey.mates.indexOf(p)]
      p.hidden = !a
      if (a) Object.assign(p, { alive:true, hp:100, crouch:false, aim:false, vx:0, vz:0, pitch:0, gun:'vector', reload:0, lastShot:-99, grounded:true, y:0 }, a)
    }
    input.orient(me)
    survey.city.mask = cam.dark ? 1 << 3 : 0
    for (let i = 0; i < frames; i++) {
      survey.time += 1/30
      for (const p of survey.players) if (!p.alive) p.eliminatedAt ??= survey.time
      renderer.draw(survey, me, 1/30, { x:0, y:0 })
    }
    for (const p of survey.players) delete p.eliminatedAt
  }
`
let browser, host
try {
  await build({ logLevel: 'error', build: { outDir }, plugins: [{
    name: 'inspect', enforce: 'pre',
    transform(code, id) {
      if (!id.endsWith('/client/main.js')) return
      const frame = /function frame\(now\) \{\n\s*requestAnimationFrame\(frame\)/
      if (!frame.test(code)) throw new Error('no render loop')
      return code.replace(frame, m => m + '\n  if (window.holdInspection) return') + inspection
    }
  }] })
  host = await startHost({ port: 0, root: outDir })
  browser = await launch()
  const page = await browser.newPage({ viewport: { width:1440, height:810 } })
  page.on('pageerror', e => console.log('PAGE', e.message))
  page.on('console', m => { if (m.type() === 'error') console.log(m.type(), m.text().slice(0, 300)) })
  await page.goto('http://127.0.0.1:' + host.port + '/?arena=' + map)
  await page.locator('#level-bars i').first().waitFor({state:'attached', timeout: 300000})
  await page.locator('#loading').waitFor({state:'hidden', timeout: 300000})
  // A clear 30 m lane on the north side (the south street is barricaded).
  const me = { x:-7, z:-27, yaw:Math.PI, pitch:-0.08 }
  const at = (dx, d, extra = {}) => ({ team:'b', x:-7+dx, z:-27+d, yaw:0, ...extra })
  const lane = { ...me, x:-7.7 }
  const ours = { team:'a' }
  const views = {
    mate: [{ ...lane, pitch:-.02 }, [at(-.25, 1.2, { ...ours, yaw:.5 }), at(-.95, 1.3, { ...ours, yaw:-1.2 }), at(-1.7, 1.6, { ...ours, yaw:2.4 })]],
    legs: [{ ...lane, pitch:-.16 }, [at(.1, 4.5, { yaw:.4 }), at(-1.0, 4.5, { yaw:-.3 }), at(-1.9, 4.8, { ...ours })]],
  }
  for (const [name, [cam, actors]] of Object.entries(views)) {
    if (only && !only.includes(name)) continue
    if (name === 'die') {
      await page.evaluate(([c, a]) => window.stage(c, a.map(p => ({ ...p, alive:true }))), [cam, actors])
      await page.evaluate(([c, a]) => window.stage(c, a, 9), [cam, actors])
      await page.screenshot({ path: out + 'pl-' + map + '-falling.jpg', type:'jpeg', quality:92 })
      await page.evaluate(([c, a]) => window.stage(c, a, 40), [cam, actors])
    } else await page.evaluate(([c, a]) => window.stage(c, a, c.dark ? 60 : 16), [cam, actors])
    await page.waitForTimeout(150)
    await page.screenshot({ path: out + 'pl-' + map + '-' + name + '.jpg', type:'jpeg', quality:92 })
    console.log('shot', name)
  }
} finally {
  await browser?.close()
  await host?.close()
  await rm(outDir, { recursive:true, force:true })
}
