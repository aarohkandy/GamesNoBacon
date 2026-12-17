// Run after npm run build. Two isolated players, one browser, loopback only.
import assert from 'node:assert/strict'
import { Server } from 'node:http'
import { fileURLToPath } from 'node:url'
import { mock } from 'node:test'
import { setTimeout as delay } from 'node:timers/promises'
import { chromium } from 'playwright'
import { startHost } from '../tactical/server/host.js'
import { GEAR } from '../tactical/shared/gear.js'

// Keep the real LAN matchmaking and WebSocket paths, while ensuring that even
// a machine on the same Wi-Fi cannot join this temporary test room.
async function privateRoom() {
  const listen = Server.prototype.listen
  const bind = mock.method(Server.prototype, 'listen', function (port, address, ready) {
    assert.equal(address, '0.0.0.0')
    return listen.call(this, port, '127.0.0.1', ready)
  })
  try {
    return await startHost({ lan: true, port: 0, root: fileURLToPath(new URL('../dist/', import.meta.url)) })
  } finally {
    bind.mock.restore()
  }
}

const host = await privateRoom()
const origin = 'http://127.0.0.1:' + host.port
const errors = []
const sockets = []
host.server.on('upgrade', (req, socket) => {
  if (req.url === '/match') sockets.push(socket)
})
const state = page => page.evaluate(() => window.__PARALLAX_TEST__.game())
const waitFor = (page, fields, timeout = 12000) => page.waitForFunction(expected => {
  const game = window.__PARALLAX_TEST__?.game()
  return game && Object.entries(expected).every(([key, value]) => game[key] === value)
}, fields, { timeout })
async function serverPlayers(expected) {
  const info = await (await fetch(origin + '/api/info')).json()
  assert.equal(info.lan, true)
  assert.equal(info.players, expected)
  assert.equal(info.map, 'cape')
}

async function prepare(browser, name, team) {
  const page = await browser.newPage({ viewport: { width: 1080, height: 720 }, permissions: [] })
  const welcomes = []
  page.on('websocket', socket => {
    socket.on('framereceived', ({ payload }) => {
      const msg = JSON.parse(payload)
      if (msg.type === 'welcome') welcomes.push(msg.id)
      if (msg.type === 'error') errors.push(msg.message)
    })
  })
  page.on('pageerror', error => errors.push(error.message))
  page.on('request', req => {
    if (/^https?:/.test(req.url()) && new URL(req.url()).origin !== origin) errors.push(req.url())
  })
  await page.addInitScript(() => {
    localStorage.setItem('parallax.tactical.preferences.v1', JSON.stringify({ quality: 'low' }))
    window.cameraAttempts = 0
    navigator.mediaDevices.getUserMedia = async () => {
      window.cameraAttempts++
      throw new DOMException('No camera in the LAN test', 'NotAllowedError')
    }
  })
  await page.goto(origin + '/?qa=1&arena=cape')
  await waitFor(page, { screen: 'title' })
  await page.locator('#mode-lan').click()
  await page.locator('#name').fill(name)
  await page.locator('[data-team="' + team + '"]').click()
  return { page, name, team, welcomes }
}

async function joinAndBuy({ page, team }, item) {
  await page.bringToFront()
  await page.locator('#play').click()
  await waitFor(page, { screen: 'play', team, roster: 10, phase: 'buy', mode: 'lan', alive: true })
  const before = await state(page)
  await page.keyboard.press('b')
  await waitFor(page, { screen: 'buy' })
  await page.locator('[data-buy="' + item + '"]').click()
  await waitFor(page, { item, credits: before.credits - GEAR[item].price })
  await page.keyboard.press('b')
  await waitFor(page, { screen: 'play' })
}

async function inspectRoster({ page, name }, other) {
  await page.bringToFront()
  if ((await state(page)).screen === 'pause') await page.locator('#resume').click()
  await page.keyboard.down('Tab')
  try {
    await page.locator('#scores').waitFor({ state: 'visible' })
    const scores = page.locator('#team-scores')
    await scores.getByText(other.name, { exact: true }).waitFor()
    assert.equal(await scores.locator('tr.local td:first-child').textContent(), name + 'YOU')
    assert.equal(await scores.locator('td:first-child').count(), 10)
    assert.equal(await scores.getByText('BOT', { exact: true }).count(), 8)
  } finally {
    await page.keyboard.up('Tab')
  }
}

let browser
try {
  assert.equal(host.server.address().address, '127.0.0.1')
  browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio', '--enable-unsafe-swiftshader'] })
  const [ember, tide] = await Promise.all([prepare(browser, 'Solaris', 'a'), prepare(browser, 'Aster', 'b')])
  await joinAndBuy(ember, 'vector')
  await joinAndBuy(tide, 'gust')
  await serverPlayers(2)
  assert.equal(ember.welcomes.length, 1)
  assert.equal(tide.welcomes.length, 1)
  assert.ok(Number.isInteger(ember.welcomes[0]) && Number.isInteger(tide.welcomes[0]))
  assert.notEqual(ember.welcomes[0], tide.welcomes[0])
  await inspectRoster(ember, tide)
  await inspectRoster(tide, ember)

  // Drop the guest transport without pressing Leave. The real retry handler
  // must reclaim the original seat while the host keeps playing.
  assert.equal(sockets.length, 2)
  const original = await state(tide.page)
  sockets[1].destroy()
  await tide.page.locator('#reconnecting').waitFor({state:'visible',timeout:5000})
  assert.equal((await state(tide.page)).reconnecting,true)
  await tide.page.keyboard.press('f')
  const deadline = Date.now() + 10000
  while (tide.welcomes.length < 2 && Date.now() < deadline) await delay(100)
  assert.deepEqual(tide.welcomes, [tide.welcomes[0], tide.welcomes[0]], 'guest should reclaim their original player ID')
  assert.equal(ember.welcomes.length, 1)
  await tide.page.locator('#reconnecting').waitFor({state:'hidden'})
  await waitFor(tide.page, { reconnecting:false, team: 'b', item: original.item, credits: original.credits, screen: 'play' })
  await serverPlayers(2)
  await inspectRoster(tide, ember)

  await Promise.all([ember, tide].map(({ page }) => waitFor(page, { phase: 'live', round: 1, roster: 10 }, 35000)))
  const [left, right] = await Promise.all([state(ember.page), state(tide.page)])
  assert.deepEqual(left.score, right.score)
  assert.equal(left.level, right.level)
  assert.notEqual(left.z, right.z)
  await tide.page.keyboard.down('w')
  try {
    await tide.page.waitForFunction(z => Math.abs(window.__PARALLAX_TEST__.game().z - z) > 1, right.z, { timeout: 6000 })
  } finally {
    await tide.page.keyboard.up('w')
  }
  for (const { page } of [ember, tide]) {
    assert.equal(await page.evaluate(() => window.cameraAttempts), 0)
    assert.equal(await page.evaluate(() => window.__PARALLAX_TEST__.snapshot().camera), 'inactive')
  }
  assert.deepEqual(errors, [])
  console.log('LAN passed: two humans, eight bots, distinct purchases, same-seat recovery and live movement. No camera requests.')
} finally {
  try { await browser?.close() }
  finally { await host.close() }
}
