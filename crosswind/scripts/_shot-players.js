import { build } from 'vite'
import { mkdtemp, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { startHost } from '../server/host.js'
import { launch } from './chrome.js'

const out = '/private/tmp/claude-501/s/579647489205/scratchpad/'
const map = process.argv[2] || 'storm'
const only = process.argv[3]?.split(',')
const outDir = await mkdtemp(join(out, 'pl-build-'))
const inspection = `
  import { createGame as newSurvey } from '../shared/game.js'
  let survey
  window.stage = (cam, actors, frames = 30) => {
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
    Object.assign(me, { bot:false, gun:'vector', primary:'vector', ammo:25, team:'a', alive:true }, cam)
    for (const [i, p] of survey.players.entries()) {
      if (!i) continue
      const a = actors[i-1]
      p.hidden = !a
      if (a) Object.assign(p, { alive:true, hp:100, crouch:false, aim:false, vx:0, vz:0, pitch:0, gun:'vector', reload:0, lastShot:-99, grounded:true, y:0 }, a)
    }
    input.orient(me)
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
  await page.locator('#level-bars i').first().waitFor({state:'attached', timeout: 60000})
  await page.locator('#loading').waitFor({state:'hidden', timeout: 90000})
  const me = { x:0, z:27, yaw:0, pitch:-0.08 }
  const at = (x, z, extra = {}) => ({ team:'b', x, z, yaw:Math.PI, ...extra })
  const views = {
    close: [me, [at(-.45, 24.9), at(.75, 24.7, { team:'a', yaw:Math.PI+.7 })]],
    side: [me, [at(-.5, 24.6, { yaw:Math.PI/2 }), at(.9, 24.8, { team:'a', yaw:0 })]],
    mid: [me, [at(-1.6, 20), at(0, 19.5, { team:'a', aim:true }), at(1.6, 19, { crouch:true, aim:true }), at(2.8, 20, { team:'a', vz:4 })]],
    walk: [me, [at(-1.2, 23, { yaw:Math.PI/2, vx:-5 }), at(1.2, 22.5, { team:'a', vz:5 })]],
    far: [{ x:0, z:-31, yaw:Math.PI, pitch:0 }, [at(-1.2, -3, { yaw:0 }), at(1.2, -3, { team:'a', yaw:0 })]],
    die: [{ ...me, pitch:-.2 }, [at(-.9, 23.5, { alive:false, yaw:Math.PI/2 }), at(1, 23.5, { team:'a', alive:false, yaw:-Math.PI/2 })]],
  }
  for (const [name, [cam, actors]] of Object.entries(views)) {
    if (only && !only.includes(name)) continue
    if (name === 'die') {
      await page.evaluate(([c, a]) => window.stage(c, a.map(p => ({ ...p, alive:true }))), [cam, actors])
      await page.evaluate(([c, a]) => window.stage(c, a, 9), [cam, actors])
      await page.screenshot({ path: out + 'pl-' + map + '-falling.jpg', type:'jpeg', quality:92 })
      await page.evaluate(([c, a]) => window.stage(c, a, 40), [cam, actors])
    } else await page.evaluate(([c, a]) => window.stage(c, a), [cam, actors])
    await page.waitForTimeout(150)
    await page.screenshot({ path: out + 'pl-' + map + '-' + name + '.jpg', type:'jpeg', quality:92 })
    console.log('shot', name)
  }
} finally {
  await browser?.close()
  await host?.close()
  await rm(outDir, { recursive:true, force:true })
}
