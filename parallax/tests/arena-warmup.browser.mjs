// From parallax/ with npm start running, use
// python3 ../launcher/one-browser.py node tests/arena-warmup.browser.mjs
// TITLE=1 pauses the automatic click for a title capture. Leave it off for cold timing.
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright'

const origin = new URL(process.env.PARALLAX_URL || 'http://localhost:4783')
assert.ok(origin.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(origin.hostname))
const title = process.env.TITLE === '1'
const quality = process.env.QUALITY || 'medium'

function observeLaunch({ title, quality }) {
  localStorage.setItem('parallax.tactical.preferences.v1', JSON.stringify({ volume: 0, quality }))
  Object.defineProperty(Element.prototype, 'requestPointerLock', { value: undefined })
  const counters = () => ({ draws: 0, created: 0, linked: {}, checked: {} })
  const stats = window.warmup = {
    startup: counters(), transfer: counters(), frames: [],
    sockets: 0, joins: 0, welcomes: 0, snapshots: 0, failure: '', camera: 0, audio: 0,
  }
  navigator.mediaDevices.getUserMedia = async () => { stats.camera++; throw Error('Unexpected camera access') }
  window.AudioContext = class { constructor() { stats.audio++; throw Error('Unexpected audio activation') } }

  // Observe existing GL calls only. Extra status queries can force shader synchronization.
  let current = stats.startup
  const names = new WeakMap()
  const methods = WebGL2RenderingContext.prototype
  function observe(key, record) {
    const run = methods[key]
    methods[key] = function (...args) {
      if (current && this.canvas.id === 'game') record(...args)
      return run.apply(this, args)
    }
  }
  observe('shaderSource', (shader, source) => {
    const define = key => source.match(new RegExp('^#define ' + key + '[ \\t]+(.*)$', 'm'))?.[1].trim()
    const name = define('SHADER_NAME') || define('SHADER_TYPE') || 'unnamed'
    const output = source.match(/return (sRGBTransferOETF|LinearTransferOETF)\(/)?.[1]
    names.set(shader, name + (output ? '/' + output.replace('TransferOETF', '') : ''))
  })
  observe('attachShader', (program, shader) => {
    const label = names.get(shader)
    if (label && (!names.has(program) || label.includes('/'))) names.set(program, label)
  })
  function count(table, program) {
    const label = names.get(program) || 'unnamed'
    table[label] = (table[label] || 0) + 1
  }
  observe('createProgram', () => current.created++)
  observe('linkProgram', program => count(current.linked, program))
  observe('getProgramInfoLog', program => count(current.checked, program))
  for (const key of ['drawArrays', 'drawElements', 'drawElementsInstanced', 'drawArraysInstanced']) {
    observe(key, () => current.draws++)
  }

  // Skip idle callbacks and throttled ticks. Only count frames that submitted game draws.
  const request = window.requestAnimationFrame.bind(window)
  window.requestAnimationFrame = callback => request(now => {
    if (!stats.welcomes || stats.frames.length === 3) return callback(now)
    const frame = current = counters()
    const start = performance.now()
    try {
      return callback(now)
    } finally {
      if (frame.draws) stats.frames.push({ ms: Math.round(performance.now() - start), ...frame })
      current = stats.frames.length === 3 ? null : stats.transfer
    }
  })
  window.WebSocket = class extends WebSocket {
    constructor(...args) {
      super(...args)
      stats.sockets++
      stats.atSocket = stats.startup.draws + stats.transfer.draws
      this.addEventListener('close', event => { stats.failure = 'Socket closed ' + event.code })
      this.addEventListener('message', event => {
        const { type } = JSON.parse(event.data)
        if (type === 'welcome') stats.welcomes++
        if (type === 'state') stats.snapshots++
        if (type === 'error') stats.failure = 'Host rejected launch'
      })
    }
    send(data) {
      if (JSON.parse(data).type === 'join') stats.joins++
      return super.send(data)
    }
  }
  const observer = new MutationObserver(() => {
    const play = document.getElementById('play')
    if (!play || play.disabled || document.getElementById('match-form')?.inert) return
    observer.disconnect()
    const launch = () => {
      stats.atClick = stats.startup.draws
      stats.ready = document.getElementById('arena-load').hidden
      current = stats.transfer
      play.click()
    }
    if (title) window.launch = launch
    else launch()
  })
  observer.observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ['disabled', 'inert'] })
}

await mkdir('.cache', { recursive: true })
const browser = await chromium.launch({
  channel: process.env.PARALLAX_BROWSER_CHANNEL || 'chrome', headless: true, args: ['--mute-audio'],
})
try {
  for (const arena of process.env.ARENA ? [process.env.ARENA] : ['cape', 'ridge']) {
    assert.ok(['cape', 'ridge'].includes(arena))
    const page = await browser.newPage({ viewport: { width: 1440, height: 810 }, permissions: [] })
    page.setDefaultTimeout(60000)
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text().slice(0, 300)) })
    const capture = view => page.screenshot({ path: '.cache/' + arena + '-warmup-' + view + '.jpg', quality: 95 })
    await page.addInitScript(observeLaunch, { title, quality })
    await page.goto(origin.origin + '/?qa=1&arena=' + arena)
    if (title) {
      await page.waitForFunction(() => !!window.launch)
      await capture('title')
      await page.evaluate(() => window.launch())
    }
    try {
      await page.waitForFunction(() => window.warmup.failure ||
        (window.warmup.frames.length === 3 && window.warmup.snapshots > 0))
      await capture('play')
    } finally {
      // A late GLB can legitimately link a new program. Report its frame and material.
      const stats = await page.evaluate(() => window.warmup)
      console.log(JSON.stringify({ arena, quality, title, ...stats, errors }))
    }
    const { stats, game } = await page.evaluate(() => ({ stats: window.warmup, game: window.__PARALLAX_TEST__.game() }))
    assert.deepEqual(errors, [])
    assert.equal(stats.failure, '')
    assert.ok(stats.ready && stats.atClick > 0, 'Play enabled before a real arena draw')
    assert.equal(stats.atSocket, stats.atClick)
    assert.deepEqual([stats.sockets, stats.joins, stats.welcomes], [1, 1, 1])
    assert.ok(stats.snapshots > 0)
    for (const frame of stats.frames) {
      const late = Object.keys(frame.checked).filter(name => name.startsWith('Operator /'))
      assert.deepEqual(late, [], 'Operator or contact shadow compiled after the match started')
    }
    assert.deepEqual([stats.camera, stats.audio, stats.frames.length], [0, 0, 3])
    assert.deepEqual([game.arena, game.screen, game.roster, game.reconnecting], [arena, 'play', 10, false])
    await page.close()
  }
} finally {
  await browser.close()
}
