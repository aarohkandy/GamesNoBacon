// Offline render of the loudest moment the game can make: full volume, ten guns, hits, stings, score and rain.
import { chromium } from 'playwright'
import { fileURLToPath } from 'node:url'
const root = f => fileURLToPath(new URL('../' + f, import.meta.url))
const browser = await chromium.launch({ args: ['--mute-audio'] })
const page = await browser.newPage()
await page.route('**/*', route => {
  const path = new URL(route.request().url()).pathname
  if (path === '/') return route.fulfill({ contentType: 'text/html', body: '<title>peak</title>' })
  return route.fulfill({ path: root((/^\/(sound|score)\//.test(path) ? 'public' : '.') + path) })
})
await page.goto('http://peak.test/')
for (const map of ['storm', 'cape', 'ridge']) {
  for (const ceilinged of [false, true]) {
    const db = await page.evaluate(async ({ map, ceilinged }) => {
      const { createAudio } = await import('/client/audio.js')
      let clock = 0, context
      globalThis.AudioContext = class extends OfflineAudioContext {
        constructor() {
          super(2, 48000 * 8, 48000); context = this
          if (!ceilinged) this.createWaveShaper = () => this.createGain()
        }
        get currentTime() { return clock }
        get state() { return 'running' }
        resume() { return Promise.resolve() }
      }
      const game = createAudio(map)
      game.setVolume(1)
      await game.unlock()
      const load = () => new Promise(r => setTimeout(r, 2500))
      await load()
      const tick = () => game.update({ phase: 'live', alive: true, grounded: true, speed: 0, ear: { x: 0, y: 1.6, z: 0, yaw: 0, pitch: 0 } }, 1 / 60)
      clock = 0.1; game.play('fire', { gun: 'pulse' }); tick(); await load()
      for (let i = 0; i < 30; i++) {
        clock = 2 + i * 0.09
        for (const gun of ['pulse', 'gust', 'vector', 'prism', 'coach']) { game.play('fire', { gun }); game.play('fire', { gun }) }
        game.play('kill', { head: true }); game.play('hurt', { head: true }); game.play('step', { surface: 'stone' }); tick()
      }
      game.play('win', { match: true }); await load()
      const out = await context.startRendering()
      let peak = 0
      for (let c = 0; c < 2; c++) for (const v of out.getChannelData(c)) peak = Math.max(peak, Math.abs(v))
      return +(20 * Math.log10(peak)).toFixed(2)
    }, { map, ceilinged })
    console.log('PEAK', map, ceilinged ? 'with ceiling' : 'without', db, 'dBFS')
  }
}
await browser.close()
