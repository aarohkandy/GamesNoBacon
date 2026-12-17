// Run after npm run build. The production HTTP host binds a temporary loopback port.
import assert from 'node:assert/strict'
import { access, mkdir } from 'node:fs/promises'
import { chromium } from 'playwright'
import { queueInput, snapshot, startHost, stepRoom } from '../tactical/server/host.js'
import { createGame, joinGame } from '../tactical/shared/game.js'
import { GEAR } from '../tactical/shared/gear.js'
import { POWER_DURATION, POWER_HOLD, powerSites } from '../tactical/shared/power.js'

// Only replace the socket transport, spawn and opponents. The same authoritative
// simulation, input queue and per-player snapshots as a hosted match drive the UI.
async function arrangeMatch(page, map) {
  const game = createGame({ map, seed: 47 })
  const player = joinGame(game, { team: 'a', name: 'Field test' })
  for (const p of game.players) p.bot = false
  const { x, z } = powerSites[map]
  Object.assign(player, { x, z, yaw: -Math.PI / 2, pitch: -.31 })
  if (map === 'ridge') {
    player.ammo = 4
    player.reserve = player.inventory.pulse.reserve = 0
  }
  const room = { game, inputs: new Map() }
  game.remaining = .001
  stepRoom(room)
  assert.equal(player.action, 'power', map + ' spawn must have line of sight to its switch')
  const stats = { holdTicks: 0, peak: 0, reloadTicks: 0 }
  let timer, lastInput = -Infinity, paused = false
  const stop = () => clearInterval(timer)
  function tick() {
    const charging = player.reload > 0
    stepRoom(room)
    if (charging) stats.reloadTicks++
    if (player.interact > 0 || (game.power.active && game.power.remaining === POWER_DURATION)) stats.holdTicks++
    else if (!game.power.used) stats.holdTicks = 0
    stats.peak = Math.max(stats.peak, player.y)
  }
  await page.routeWebSocket('**/match', ws => {
    let since = game.eventId
    function send(type) {
      ws.send(JSON.stringify({ type, id: player.id, game: snapshot(game, since, player) }))
      since = game.eventId
    }
    ws.onClose(stop)
    ws.onMessage(raw => {
      const msg = JSON.parse(raw)
      if (msg.type === 'join') {
        stats.requestedMap = msg.map
        send('welcome')
        timer = setInterval(() => {
          if (paused) return
          if (performance.now() - lastInput > 450) room.inputs.clear()
          tick()
          tick()
          send('state')
        }, 1000 / 30)
      } else if (msg.type === 'input') {
        lastInput = performance.now()
        queueInput(room.inputs, player, msg, lastInput)
      } else if (msg.type === 'pause') paused = msg.value
      else if (msg.type === 'leave') stop()
    })
  })
  function expire() {
    // Skip the idle wait, still passing each 60 Hz tick through the host.
    for (let i = 0; game.power.active && i <= POWER_DURATION * 60; i++) tick()
  }
  return { game, player, stats, stop, expire }
}

async function checkPanel(browser, origin, map) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 810 }, deviceScaleFactor: 1 })
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text().slice(0, 300)) })
  const match = await arrangeMatch(page, map)
  const { game, player, stats } = match
  try {
    await page.goto(origin + '/?qa=1&arena=' + map)
    await page.waitForFunction(() => window.__PARALLAX_TEST__?.game().screen === 'title')
    await page.locator('#play').click()
    await page.locator('#interaction').waitFor({ state: 'visible' })
    assert.equal(stats.requestedMap, map)
    const prompt = await page.locator('#prompt').innerText()
    assert.match(prompt, /hold\s+e\b/i)
    assert.ok(prompt.toLowerCase().includes(powerSites[map].name.toLowerCase()), prompt)
    if (map === 'ridge') assert.equal(await page.locator('#reserve').textContent(), '/ 0')

    const field = page.locator('#field-status.inside')
    await page.keyboard.down('e')
    try {
      await page.waitForFunction(() => {
        const scale = document.querySelector('#progress').style.transform
        return /^scaleX\(0\.\d+\)$/.test(scale)
      }, null, { timeout: 6000 })
      await field.waitFor({ state: 'visible', timeout: 6000 })
    } finally { await page.keyboard.up('e') }
    assert.equal(stats.holdTicks, Math.round(POWER_HOLD * 60))
    assert.equal(game.power.owner, player.team)
    assert.equal(game.events.filter(e => e.type === 'power').length, 1)
    const label = await field.textContent()
    assert.ok(label.startsWith(map === 'cape' ? 'Jump boost' : '2× recharge'), label)
    const seconds = Number(label.match(/(\d+)s$/)?.[1])
    assert.ok(seconds > 0 && seconds <= POWER_DURATION, label)
    await page.waitForFunction(first => {
      const hud = document.querySelector('#field-status')
      const remaining = Number(hud.textContent.match(/(\d+)s$/)?.[1])
      return !hud.hidden && remaining > 0 && remaining < first
    }, seconds, { timeout: 5000 })
    await page.screenshot({ path: '.cache/' + map + '-power-live.jpg', quality: 96 })

    if (map === 'cape') {
      await page.keyboard.press('Space')
      await page.waitForFunction(() => window.__PARALLAX_TEST__.game().y > 3.04, null, { timeout: 5000 })
      assert.ok(stats.peak > 3.04, 'Lift must clear the upper deck')
    } else {
      assert.equal(await page.locator('#reserve').textContent(), '/ ' + GEAR.pulse.reserve)
      await page.keyboard.press('r')
      await page.waitForFunction(mag => window.__PARALLAX_TEST__.game().energy === mag, GEAR.pulse.mag, { timeout: 5000 })
      assert.equal(stats.reloadTicks, Math.ceil(GEAR.pulse.reload * 60 / 2))
      assert.equal(player.reserve, GEAR.pulse.reserve - (GEAR.pulse.mag - 4))
    }
    match.expire()
    await page.locator('#field-status').waitFor({ state: 'hidden', timeout: 5000 })
    assert.equal(game.power.remaining, 0)
    assert.ok(game.power.used && !game.power.active)
    assert.equal(player.action, '')
    if(map==='ridge'){
      // Walk the passage after the short reload boost expires. Starting at the
      // east wall, strafe south to align, then back west through the whole gate.
      await page.keyboard.down('Shift')
      await page.keyboard.down('d')
      await page.waitForFunction(()=>window.__PARALLAX_TEST__.game().z>10.85,null,{timeout:6000})
      await page.keyboard.up('d')
      await page.waitForTimeout(230)
      await page.keyboard.down('s')
      await page.waitForFunction(()=>window.__PARALLAX_TEST__.game().x<26.7,null,{timeout:6000})
      await page.screenshot({path:'.cache/ridge-passage-inside.jpg',quality:96})
      await page.waitForFunction(()=>window.__PARALLAX_TEST__.game().x<21.5,null,{timeout:6000})
      await page.keyboard.up('s')
      await page.keyboard.up('Shift')
      assert.ok(player.x<23.5 && player.z>9.6 && player.z<12.8)
      await page.screenshot({path:'.cache/ridge-passage-open.jpg',quality:96})
    }
    assert.deepEqual(errors, [])
    console.log(map, 'verified hold, live countdown, buff and expiry', stats)
  } finally {
    match.stop()
    await page.close()
  }
}

await access('dist/index.html')
await mkdir('.cache', { recursive: true })
const host = await startHost({ port: 0 })
try {
  const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-unsafe-swiftshader', '--mute-audio'] })
  try {
    for (const map of ['cape', 'ridge']) await checkPanel(browser, 'http://127.0.0.1:' + host.port, map)
  } finally { await browser.close() }
} finally { await host.close() }
