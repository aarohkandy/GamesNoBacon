// Run from the game root with node --test scripts/test-audio.js.
// The real mixer and the real recordings in Chrome, rendered offline. No game server required.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'
import { launch } from './chrome.js'

test('recorded guns through the real mixer in Chrome', async t => {
  const server = await createServer({ root: fileURLToPath(new URL('..', import.meta.url)), logLevel: 'error', server: { port: 0 } })
  await server.listen()
  t.after(() => server.close())
  const browser = await launch()
  t.after(() => browser.close())
  const page = await browser.newPage()
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', message => { if (/Sound not loaded|could not/i.test(message.text())) errors.push(message.text()) })
  await page.route('**/audio-test', route => route.fulfill({ contentType: 'text/html', body: '<title>Audio test</title>' }))
  await page.goto(server.resolvedUrls.local[0] + 'audio-test')

  const heard = await page.evaluate(async () => {
    let context, decodes = 0
    const decode = BaseAudioContext.prototype.decodeAudioData
    BaseAudioContext.prototype.decodeAudioData = function (...a) { decodes++; return decode.apply(this, a) }
    window.AudioContext = class extends OfflineAudioContext {
      constructor() { super(2, 48000 * 8, 48000); context = this }
      get state() { return 'running' }
      resume() { return Promise.resolve() }
    }
    const path = '/client/audio.js'
    const { createAudio } = await import(/* @vite-ignore */ path)
    const audio = createAudio('storm')
    await audio.unlock()
    await audio.loaded
    const atLoad = decodes
    // One shot a second: your own, 15 m off, 45 m off, behind a wall.
    const shots = [{ distance: 0 }, { distance: 15 }, { distance: 45 }, { distance: 15, wall: 1 }]
    shots.forEach((where, i) => context.suspend(0.5 + i * 2).then(() => {
      audio.play('fire', { gun: 'vector', pan: 0, ...where })
      OfflineAudioContext.prototype.resume.call(context)
    }))
    const buffer = await context.startRendering()
    const data = buffer.getChannelData(0)
    let peak = 0
    for (const v of data) peak = Math.max(peak, Math.abs(v))
    const rms = shots.map((_, i) => {
      const part = data.subarray((0.5 + i * 2) * 48000, (0.9 + i * 2) * 48000)
      return Math.sqrt(part.reduce((sum, v) => sum + v * v, 0) / part.length)
    })
    return { peak, rms, atLoad, after: decodes - atLoad }
  })

  t.diagnostic(JSON.stringify(heard))
  const [own, near, far, walled] = heard.rms
  assert.ok(heard.atLoad > 100, 'every recording is decoded at load')
  assert.equal(heard.after, 0, 'nothing is decoded once play begins')
  assert.ok(heard.peak > 0.05 && heard.peak < 0.71, 'the ceiling holds')
  assert.ok(own > near && near > far && near > walled, 'own, near, far and walled fall in that order')
  assert.deepEqual(errors, [])
})
