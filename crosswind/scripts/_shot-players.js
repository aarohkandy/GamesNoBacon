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
    Object.assign(me, { bot:false, gun:'vector', primary:'vector', ammo:25, team:'a', alive:true }, cam)
    for (const [i, p] of survey.players.entries()) {
      if (!i) continue
      const a = actors[i-1]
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
  const views = {
    close: [{ ...me, x:-7.7 }, [at(-.15, 2.1), at(-1.55, 2.4, { team:'a', yaw:.7 })]],
    face: [{ ...me, x:-7.7, pitch:-.02 }, [at(-.3, 1.1, { yaw:.35 }), at(-1.25, 1.2, { team:'a', yaw:-.4, id:'2' })]],
    side: [me, [at(.6, 2.5, { yaw:Math.PI/2 }), at(-.8, 2.8, { team:'a', yaw:Math.PI })]],
    mid: [me, [at(1.6, 7), at(0, 7.5, { team:'a', aim:true }), at(-1.5, 8, { crouch:true, aim:true }), at(-2.6, 7, { team:'a', vz:-4 })]],
    walk: [me, [at(1.2, 4, { yaw:Math.PI/2, vx:-1.8 }), at(-1.2, 4.5, { team:'a', vz:-1.8 })]],
    far: [{ ...me, x:-7.8, pitch:0 }, [at(.3, 30), at(-.5, 30, { team:'a' })]],
    twenty: [{ ...me, x:-7.8, pitch:-.02 }, [at(.1, 20), at(-.9, 20, { team:'a', crouch:true, aim:true })]],
    die: [{ ...me, pitch:-.3 }, [at(1, 3.5, { alive:false, yaw:Math.PI/2 }), at(-1, 3.5, { team:'a', alive:false, yaw:-Math.PI/2 })]],
  }
  views.darkclose = [{ ...views.close[0], dark:true }, views.close[1]]
  views.darkfar = [{ ...views.far[0], dark:true }, views.far[1]]
  views.darktwenty = [{ ...views.twenty[0], dark:true }, views.twenty[1]]
  views.darkmid = [{ ...views.mid[0], dark:true }, views.mid[1]]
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
