// Render repeatable player-height shots of our maps. The inspection hook below
// exists only in this temporary Vite build; a normal build contains no test API.
import { build } from 'vite'
import { mkdir, mkdtemp, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { startHost } from '../server/host.js'
import { launch, device } from './chrome.js'
import { spawns as ridgeSpawns } from '../shared/ridge.js'
import { spawns as capeSpawns } from '../shared/cape.js'

const selection = 'storm'
const quality = 'medium'
const maps = (process.env.MAPS || 'storm').split(',')
const turnStudy = false
const only = process.argv[2]
const out = '/private/tmp/claude-501/s/579647489205/scratchpad/wpn'
const spots = { street:[0,29,0,0], gallery:[17.1,-10.1,-1.23,-.04], bar:[-10.7,16.2,1.85,-.04], switch:[-2.9,9.75,.15,0] }
const openSpots = { cape: [0, 24, 0, 0], ridge: [0, 24, 0, 0] }
const list = []
for (const gun of ['vector','pulse','gust','prism']) list.push([gun+'-hip','street',{gun}], [gun+'-aim','street',{gun,aim:true}])
list.push(
  ['vector-bar','bar',{gun:'vector'}], ['prism-gallery','gallery',{gun:'prism'}],
  ['vector-fire','switch',{gun:'vector',age:.012}], ['vector-eject','switch',{gun:'vector',age:.012,after:6}],
  ['pulse-fire','gallery',{gun:'pulse',age:.012}], ['gust-fire','street',{gun:'gust',age:.012,after:2}],
  ['prism-bolt','street',{gun:'prism',age:.012,after:25}], ['vector-reload1','street',{gun:'vector',reload:.3}],
  ['vector-reload2','street',{gun:'vector',reload:.6}], ['gust-reload','gallery',{gun:'gust',reload:.24}],
  ['pulse-reload','street',{gun:'pulse',reload:.62}], ['link','street',{gun:'vector',interact:.6}],
  ['vector-b','gallery',{gun:'vector',team:'b'}],
  ['coach-hip','street',{gun:'coach'}], ['coach-aim','street',{gun:'coach',aim:true}], ['coach-fire','switch',{gun:'coach',age:.012}],
  ['coach-reload1','street',{gun:'coach',reload:.3}], ['coach-reload2','gallery',{gun:'coach',reload:.6}], ['mate-coach','street',{gun:'pulse',mate:'coach'}],
  ['vector-burst','street',{gun:'vector',burst:85}], ['mate-vector','street',{gun:'pulse',mate:'vector'}], ['mate-prism','gallery',{gun:'pulse',mate:'prism',team:'a'}]
)
await mkdir('artifacts', { recursive: true })
await mkdir(out, { recursive: true })
const outDir = await mkdtemp(join(process.cwd(), 'artifacts', 'survey-'))
const inspection = `
  import { createGame as newSurvey } from '../shared/game.js'
  let survey
  window.pose = ([x,z,yaw,pitch], o) => {
    if (!survey) {
      survey = newSurvey({map:mapId})
      survey.phase = 'live'
      survey.remaining = 90
      survey.time = 20
      const p = survey.players[0]
      p.name = 'Survey'
      p.gun = p.primary = 'vector'
      p.armor = 100
      p.bot = false
      welcome(survey, p.id, false)
      document.getElementById('toast').hidden = true
    }
    window.holdInspection = true
    GEAR.coach ??= { id:'coach', name:'Coach Gun', price:1100, mag:2, reserve:16, damage:14, head:1, reload:1.9, delay:.28 }
    const me = survey.players[0]
    for (const other of survey.players.slice(1)) other.hidden = true
    if (o.mate) {
      const m = survey.players[1], sx = -Math.sin(yaw), sz = -Math.cos(yaw)
      Object.assign(m,{hidden:false,alive:true,team:o.team||'b',gun:o.mate,x:x+sx*2.4-sz*.3,z:z+sz*2.4+sx*.3,y:me.y,yaw:yaw+Math.PI*.62,vx:0,vz:0,grounded:true,aim:false,reload:0,waiting:false})
    }
    Object.assign(me,{x,z,yaw,pitch,gun:o.gun,team:o.team||'a',aim:!!o.aim,ammo:5,reserve:60,reload:0,interact:0,lastShot:-100,vx:0,vz:0,grounded:true})
    input.orient(me)
    const step = () => { survey.time += 1/60; renderer.draw(survey, me, 1/60, { x:0, y:0 }) }
    for (let i=0;i<70;i++) step()
    if (o.reload) me.reload = GEAR[o.gun].reload*(1-o.reload)
    if (o.interact) me.interact = o.interact
    if (o.reload || o.interact) for (let i=0;i<30;i++) step()
    if (o.age !== undefined) {
      survey.time += 1
      me.lastShot = survey.time + 1/60 - o.age
      const sx = -Math.sin(yaw), sz = -Math.cos(yaw)
      renderer.shot({id:me.id,team:me.team,gun:o.gun,x,y:me.y+1.55,z,tx:x+sx*14,ty:me.y+1.3,tz:z+sz*14,hit:null}, true)
      step()
      for (let i=0;i<(o.after||0);i++) step()
    }
    if (o.burst) {
      const sx = -Math.sin(yaw), sz = -Math.cos(yaw), frames = []
      for (let i=0;i<o.burst;i++) {
        if (i%7===0) {
          survey.time += 1/60; me.lastShot = survey.time
          for (const [id,local] of [[me.id,true],['r',false]]) renderer.shot({id,team:local?'a':'b',gun:o.gun,x,y:me.y+1.55,z,tx:x+sx*9+(local?0:2),ty:me.y+.02+(i%14)*.1,tz:z+sz*9,hit:null}, local)
        }
        const t = performance.now(); step(); frames.push(performance.now()-t)
      }
      frames.sort((a,b)=>a-b)
      console.warn('burst cpu ms median', frames[frames.length>>1].toFixed(2), 'max', frames.at(-1).toFixed(2))
    }
    ui.update(survey, me, me)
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
    if (msg.type() === 'warning' && msg.text().startsWith('burst')) console.log(msg.text())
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
  for (const [name, spot, state] of list) {
    if (only && !only.split(',').some(k => name.includes(k))) continue
    await page.evaluate(([v,o]) => window.pose(v,o), [check === 'storm' ? spots[spot] : openSpots[check], state])
    await page.screenshot({ path: out + '/' + name + (check === 'storm' ? '' : '-' + check) + '.jpg', type:'jpeg', quality:92 })
    console.log('Inspected', name)
    if (errors.length) throw new Error(errors[0])
  }
  await page.close()
}
