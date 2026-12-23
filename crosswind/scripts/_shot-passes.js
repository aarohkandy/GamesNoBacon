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
      if (id.endsWith('/client/render.js')) return code.replace(/\n  warm\(\)\n/, '\n  window.__scene = scene; window.__three = renderer\n  warm()\n')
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
  const lane = { ...me, x:-7.7, pitch:-.06 }
  const actors = [at(-.1, 5, { yaw:.4 }), at(-1.2, 8, {}), at(-.1, 25, {}), at(-1.2, 14, { team:'a' })]
  await page.evaluate(([c, a]) => window.stage(c, a, 4), [lane, actors])
  const programs = await page.evaluate(() => window.__three.info.programs.length)
  const seen = await page.evaluate(([c, a]) => {
    const tally = {}
    window.__scene.traverse(o => {
      if (o.name !== 'human/far' && o.name !== 'Tagger stand-in' && o.name !== 'human/skin') return
      const add = key => { tally[o.name + ' ' + key] = (tally[o.name + ' ' + key] ?? 0) + 1 }
      o.onBeforeShadow = () => add('shadow')
      o.onBeforeRender = (r, s, camera) => add(camera.name === 'Blackwater reflected view' ? 'mirror' : 'main')
    })
    window.stage(c, a, 12)
    return tally
  }, [lane, actors])
  console.log('PASSES', JSON.stringify(seen))
  console.log('PROGRAMS', programs, await page.evaluate(() => window.__three.info.programs.length))
  await page.evaluate(([c, a]) => window.stage(c, a, 4), [{ ...lane, pitch:-.5 }, [at(-.1, 3, {}), at(-1.2, 40, {})]])
  console.log('PROGRAMS after near and 40 m', await page.evaluate(() => window.__three.info.programs.length))
} finally {
  await browser?.close()
  await host?.close()
  await rm(outDir, { recursive:true, force:true })
}
