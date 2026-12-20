// Run against the built game in a muted, isolated browser. Count Web Audio
// contexts so a quiet mixer cannot hide an automatic activation regression.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'

const browser = await chromium.launch({
  channel: process.env.PARALLAX_BROWSER_CHANNEL || 'chrome',
  headless: true, args: ['--mute-audio'],
})
try {
  for (const roam of [false, true]) {
    const page = await browser.newPage({ permissions: [], viewport: { width: 1280, height: 720 } })
    const errors = []
    page.on('pageerror', err => errors.push(err.message))
    await page.addInitScript(() => {
      localStorage.setItem('parallax.tactical.preferences.v1', JSON.stringify({ volume: 1, quality: 'low' }))
      window.starts = 0
      window.AudioContext = class extends AudioContext {
        constructor(options) {
          super(options)
          window.starts++
        }
      }
      navigator.mediaDevices.getUserMedia = async () => { throw Error('Unexpected camera access') }
      // The embedded Mac host can lack both pointer lock and relative deltas.
      Object.defineProperty(Element.prototype, 'requestPointerLock', { value: undefined })
      Object.defineProperty(MouseEvent.prototype, 'movementX', { get: () => 0 })
      Object.defineProperty(MouseEvent.prototype, 'movementY', { get: () => 0 })
    })
    const starts = () => page.evaluate(() => window.starts)
    const click = action => page.locator(roam ? '[data-do="' + action + '"]:visible' : '#' + action).first().click()
    const open = () => click(roam ? 'settings' : 'settings-button')
    const off = async () => {
      if (roam) assert.equal(await page.locator('#px-sound').getAttribute('aria-pressed'), 'false')
      else assert.equal(await page.locator('#volume').inputValue(), '0')
      assert.equal(await starts(), 0)
    }
    await page.goto('http://localhost:4783/' + (roam ? 'roam.html?qa=1' : '?qa=1&arena=ridge'))
    await open()
    await off()
    await page.keyboard.press('Escape')
    for (let round = 0; round < 2; round++) {
      await click(roam ? 'keyboard' : 'play')
      await page.waitForFunction(() => window.__PARALLAX_TEST__?.game().screen === 'play')
      const yaw = () => page.evaluate(() => window.__PARALLAX_TEST__.game().yaw)
      const before = await yaw()
      const button = roam ? 'left' : 'right'
      await page.mouse.move(600, 400)
      await page.mouse.down({ button })
      await page.mouse.move(712, 390, { steps: 3 })
      await page.mouse.up({ button })
      await page.waitForFunction(y => Math.abs(window.__PARALLAX_TEST__.game().yaw - y) > .07, before, { timeout: 3500 })
      await page.mouse.click(680, 365)
      await page.keyboard.press('f')
      await page.keyboard.press('Escape')
      await click('resume')
      await page.keyboard.press('Escape')
      await click(roam ? 'title' : 'leave')
      assert.equal(await starts(), 0)
    }
    await open()
    await off()
    if (roam) await click('sound')
    else await page.locator('#volume').press('ArrowRight')
    assert.equal(await starts(), 1)
    if (roam) await click('sound')
    else await page.locator('#volume').press('Home')
    await page.reload()
    await open()
    await off()
    assert.deepEqual(errors, [])
    console.log((roam ? 'Free roam' : '5v5') + ' silent across two starts, input, pause, resume and reload. One context after explicit opt-in.')
    await page.close()
  }
} finally {
  await browser.close()
}
