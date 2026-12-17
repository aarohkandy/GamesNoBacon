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
const shots = {
  storm: [
    ['start',0,29,0,0], ['west',-2,22,.93,.21], ['hotel',1.5,26,-1,.36],
    ['van',1.75,19.2,-1.3,-.08], ['wagon',-.3,18.7,1.58,-.1],
    ['switch',-2.9,9.75,.15,-.26],
    ['bar',-10.7,16.2,1.85,-.04], ['bar-door',-12.25,23,.21,0],
    ['metro',9.67,11,-1.61,.04], ['gallery',17.1,-10.1,-1.23,-.04], ['station',0,7.5,0,.09],
    ['relay',-22,-7.95,.47,-.37], ['side-a',-21.95,-4.2,.16,.08], ['side-b',24.4,-4.22,.15,.06],
    ['north',0,-29,Math.PI,.04], ['tide-lane',-1,-9.1,Math.PI,.06],
    ['restored',0,6.35,0,.04,12]
  ],
  ridge: [
    ['start',...start(ridgeSpawns.a[0])], ['cable',-32,9,1.23,.1], ['gallery',20.2,-.8,0,0],
    ['platform',-23,-4.5,.38,.1], ['north',...start(ridgeSpawns.b[0])], ['pass',-9.3,13.2,0,-.1], ['clock-hall',-4.8,5.7,-.82,.02]
  ],
  cape: [
    ['start',...start(capeSpawns.a[0])], ['sea',-35,-6,1.1,0], ['beacon',-35,-10,.74,.27],
    ['moorings',-35.4,9,1.4,-.19], ['bridge',0,18,.12,.06],
    ['jetty',-23,-6,.4,.05], ['atrium',26,-7,.25,0], ['north',...start(capeSpawns.b[0])], ['market',31.6,11.6,0,.22]
  ]
}
if (maps.some(id => !Object.hasOwn(shots, id))) throw new RangeError('Expected storm, ridge, cape or outdoors')
await mkdir('artifacts', { recursive: true })
const outDir = await mkdtemp(join(process.cwd(), 'artifacts', 'survey-'))
const inspection = `
  import { createGame as newSurvey } from '../shared/game.js'
  import { movePlayer as walkSurvey } from '../shared/physics.js'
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
  // Run the shared movement and actual player rig across the threshold in
  // both directions. The camera keeps its heading as the player backs out.
  window.walkGallery = async (start, goal, direction) => {
    if (start) {
      window.inspectArena(20.7,2.72,0,-.035)
      window.holdInspection = true
    }
    const p = survey.players[0], intervals = []
    let last
    for (let i=0; (p.z-goal)*direction > 0; i++) {
      if (i>200) throw new Error('Blocked crossing at '+p.z)
      const now = await new Promise(resolve => requestAnimationFrame(resolve))
      if (last) intervals.push(now-last)
      last = now
      walkSurvey(p,{forward:direction},1/60)
      survey.time += 1/60
      renderer.draw(survey,p,1/60,{x:0,y:0})
      radar(survey,p)
    }
    ui.update(survey,p,p)
    return {z:p.z, intervals}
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
  await page.goto(origin + '/?arena=' + check)
  await page.locator('#level-bars i').first().waitFor({state:'attached'})
  await page.locator('#loading').waitFor({state:'hidden', timeout: 90000})
  if (await page.isVisible('#menu-error')) throw new Error(await page.innerText('#menu-error'))
  console.log('Ready', check, quality, await device(page))
  async function snapshot(label) {
    await page.waitForTimeout(350)
    await page.screenshot({ path:'artifacts/' + check + '-survey-' + label + '.jpg',type:'jpeg',quality:94 })
    console.log('Inspected', label)
  }
  if (check==='ridge' && process.argv.includes('--walk')) {
    const frames=[]
    for (const [name,z,direction] of [['outside',2.5,1],['door',.18,1],['aisle',-4,1],
      ['deep',-10,1],['return',.16,-1],['outside-again',2.5,-1]]) {
      const result = await page.evaluate(args => window.walkGallery(...args), [!frames.length,z,direction])
      if (Math.abs(result.z-z)>.1) throw new Error('Missed gallery checkpoint '+name)
      frames.push(...result.intervals)
      await snapshot('walk-'+name)
      if (errors.length) throw new Error(errors[0])
    }
    frames.sort((a,b)=>a-b)
    console.log('Walk frame intervals / median ms / p90 ms', frames.length, frames[frames.length>>1], frames[Math.floor(frames.length*.9)])
    await page.close()
    return
  }
  await snapshot('lobby')
  const views = turnStudy && check === 'storm' ? shots[check].filter(([name]) => name === 'bar-door') : shots[check]
  for (const [name, ...args] of views) {
    await page.evaluate(vals => window.inspectArena(...vals), args)
    if (name === 'start') {
      const samples = await page.evaluate(() => new Promise(resolve => {
        let last = 0
        const frames = []
        function frame(time) {
          if (last) frames.push(time-last)
          last = time
          if (frames.length >= 36 || frames.reduce((a,b)=>a+b,0)>5000) resolve(frames)
          else requestAnimationFrame(frame)
        }
        requestAnimationFrame(frame)
      }))
      samples.sort((a,b) => a-b)
      console.log('Frame count / median ms / p90 ms', samples.length, samples[samples.length>>1], samples[Math.floor(samples.length*.9)])
    }
    await snapshot(name)
    if (errors.length) throw new Error(errors[0])
  }
  if (turnStudy || selection === 'outdoors') {
    const turns = [
      ['idle', 0, 0, 5], ['plant', 0, 50, 4], ['step', 50, 94, 4],
      ['settled', 94, 94, 19], ['seam', 94, 187, 8],
      ['return', 187, 138, 4], ['finish', 138, 138, 19]
    ]
    for (const [name, start, end, n] of turnStudy ? turns : turns.slice(0, 3)) {
      await page.evaluate(args => window.inspectTurn(...args), [name === 'idle', start*Math.PI/180, end*Math.PI/180, n])
      await snapshot('turn-' + name)
      if (errors.length) throw new Error(errors[0])
    }
  }
  await page.close()
}
