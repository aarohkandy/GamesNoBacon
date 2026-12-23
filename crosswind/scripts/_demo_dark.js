import { build } from 'vite'
import { mkdirSync } from 'node:fs'
import { startHost } from '../server/host.js'
import { launch } from './chrome.js'
const out = '/private/tmp/claude-501/s/579647489205/scratchpad/dark'
const inspection = `
  import { createGame as demoGame, step as demoStep } from '../shared/game.js'
  import { visible as demoSees } from '../shared/physics.js'
  let demo, last, seen = 0
  const feed = () => { const fresh = demo.events.filter(e => e.n > seen); seen = demo.eventId; snapshot({ ...demo, events: fresh }) }
  const near = () => {
    const me = demo.players[0]
    return Math.min(99, ...demo.players.filter(p => p.alive && p.team !== me.team && demoSees(me.x, me.z, p.x, p.z, me.y + 1.5, p.y + 1.4))
      .map(p => Math.hypot(p.x - me.x, p.z - me.z)))
  }
  // Skip the walk: run the real simulation until player 0 meets an enemy.
  let seq = 0, t = 0
  const lerpAngle = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k
  const box = { x: -6.9, y: 1.4, z: 5.6 }
  window.demoStart = () => {
    demo = demoGame({ map: mapId, seed: 3, level: 3, money: 6000, botWait: 30 })
    const me = demo.players[0]
    me.bot = false
    for (let i = 0; i < 900 && demo.phase !== 'live'; i++) demoStep(demo, new Map(), 1/30)
    Object.assign(me, { x: -1.2, z: 17, yaw: 0, pitch: 0, gun: 'vector', primary: 'vector', ammo: 25, reserve: 75 })
    welcome(demo, me.id, false)
    window.holdInspection = true
    seen = demo.eventId
    return me.gun
  }
  // Player 0 is scripted: look up the avenue, turn to the fusebox, shoot it, walk on in the dark.
  window.demoFrame = () => {
    const me = demo.players[0]
    for (let k = 0; k < 2; k++) {
      t++
      const eye = me.y + 1.6, dx = box.x - me.x, dz = box.z - me.z
      const aimYaw = Math.atan2(-dx, -dz), aimPitch = Math.atan2(box.y - eye, Math.hypot(dx, dz))
      const aiming = t > 45 && t < 120, firing = t > 70 && t < 110 && !(demo.city.mask & 8) && t % 12 === 0
      const yaw = lerpAngle(me.yaw, aiming ? aimYaw : 0, .14), pitch = me.pitch + ((aiming ? aimPitch : 0) - me.pitch) * .14
      demoStep(demo, new Map([[me.id, { seq: ++seq, yaw, pitch, fire: firing, firePressed: firing, aim: false, forward: t > 165 ? .6 : 0, strafe: 0, slot: 0 }]]), 1/30)
      feed()
    }
    renderer.draw(demo, me, 1/15, { x: 0, y: 0 })
    hitfx.update(me.yaw); radar(demo, me)
    return { near: near(), alive: me.alive, phase: demo.phase, mask: demo.city.mask, hp: demo.city.hp[3] }
  }
  window.demoNextRound = () => {
    for (const p of demo.players) if (p.team === 'b') { p.alive = false; p.hp = 0; p.eliminatedAt = demo.time }
    for (let i = 0; i < 900 && !(demo.phase === 'buy' && demo.round > 1); i++) demoStep(demo, new Map(), 1/30)
    seen = demo.eventId
    Object.assign(demo.players[0], { x: -1.2, z: 17, yaw: 0, pitch: 0 })
    return { round: demo.round, mask: demo.city.mask }
  }
`
let browser, host
try {
  await build({ logLevel: 'error', build: { outDir: out + '/dist', emptyOutDir: true }, plugins: [{
    name: 'demo', enforce: 'pre',
    transform(code, id) {
      if (!id.endsWith('/client/main.js')) return
      const frame = 'function frame(now) {\n  requestAnimationFrame(frame)'
      if (!code.includes(frame)) throw new Error('no render loop')
      return code.replace(frame, frame + '\n  if (window.holdInspection) return') + inspection
    }
  }] })
  host = await startHost({ port: 0, root: out + '/dist' })
  browser = await launch()
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  await page.addInitScript(() => localStorage.setItem('crosswind.preferences.v1', JSON.stringify({ quality: 'medium' })))
  const t0 = Date.now()
  page.on('pageerror', e => console.error('pageerror', e.message))
  page.on('console', m => { if (m.type() === 'error') console.error(m.text()) })
  await page.goto('http://127.0.0.1:' + host.port + '/?arena=storm', { timeout: 120000 })
  await page.locator('#loading').waitFor({ state: 'hidden', timeout: 600000 })
  console.log('load ms', Date.now() - t0)
  await page.screenshot({ path: out + '/menu.jpg', type: 'jpeg', quality: 93 })
  await page.addStyleTag({ content: '#toast{display:none!important}' })
  console.log(await page.evaluate(() => window.demoStart()))
  mkdirSync(out + '/frames', { recursive: true })
  let n = 0
  const grab = async count => {
    for (let i = 0; i < count; i++, n++) {
      const s = await page.evaluate(() => window.demoFrame())
      await page.screenshot({ path: out + '/frames/' + String(n).padStart(4, '0') + '.jpg', type: 'jpeg', quality: 90, timeout: 120000 })
      if (n % 10 === 0) console.log(n, JSON.stringify(s))
    }
  }
  await grab(120)
  console.log('next', JSON.stringify(await page.evaluate(() => window.demoNextRound())))
  await grab(30)
} finally {
  await browser?.close()
  await host?.close()
}
