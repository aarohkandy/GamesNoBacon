// Fails when a street is black. Three places on each map, mean brightness of the lower half of the
// picture with the HUD hidden. Any pixel-wide fault in the lit shaders (a weight that is not a number,
// a missing bake) blacks the walls while the sky and the signs still show, which no unit test sees.
//   python3 round2/leads/crosswind/gate.py run crosswind --box render-1 --timeout 900 -- node scripts/check-light.js
import { build } from 'vite'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { startHost } from '../server/host.js'
import { launch } from './chrome.js'

// [x, z, yaw, pitch], yaw 0 looking north.
const places = {
  storm: [[0, 29, 0, -.08], [0, 15, .06, -.1], [-1.2, -18, Math.PI, -.1]],
  cape: [[0, 29, 0, -.08], [1, 3, 0, -.08], [-6, 29.5, 1.35, -.08]]
}
const hook = `
  import { createGame as litGame } from '../shared/game.js'
  let lit
  window.pose = (x, z, yaw, pitch) => {
    window.holdInspection = true
    if (!lit) {
      lit = litGame({ map: mapId })
      Object.assign(lit, { phase: 'live', remaining: 90, time: 20 })
      Object.assign(lit.players[0], { name: 'Light', bot: false })
      welcome(lit, lit.players[0].id, false)
    }
    Object.assign(lit.players[0], { x, z, yaw, pitch })
    for (const other of lit.players.slice(1)) other.hidden = true
    input.orient(lit.players[0])
    predicted = null
    snapshot(lit)
    for (let i = 0; i < 6; i++) { lit.time += 1 / 30; renderer.draw(lit, lit.players[0], 1 / 30, { x: 0, y: 0 }) }
  }
`

const outDir = await mkdtemp(join(tmpdir(), 'check-light-'))
let browser, host, dark = 0
try {
  await build({ logLevel: 'error', build: { outDir }, plugins: [{
    name: 'pose', enforce: 'pre',
    transform(code, id) {
      if (!id.endsWith('/client/main.js')) return
      const frame = 'function frame(now) {\n  requestAnimationFrame(frame)'
      if (!code.includes(frame)) throw new Error('no render loop in main.js')
      return code.replace(frame, frame + '\n  if (window.holdInspection) return') + hook
    }
  }] })
  host = await startHost({ port: 0, root: outDir })
  browser = await launch()
  for (const map of Object.keys(places)) {
    const page = await browser.newPage({ viewport: { width: 640, height: 360 } })
    page.setDefaultTimeout(600000)
    page.on('pageerror', e => console.error(e.message))
    await page.addInitScript(() => localStorage.setItem('crosswind.preferences.v1', JSON.stringify({ quality: 'low' })))
    await page.goto('http://127.0.0.1:' + host.port + '/?arena=' + map)
    await page.locator('#loading').waitFor({ state: 'hidden' })
    await page.addStyleTag({ content: 'body *{visibility:hidden!important} canvas#game{visibility:visible!important}' })
    for (const at of places[map]) {
      await page.evaluate(a => /** @type {any} */ (window).pose(...a), at)
      const shot = (await page.screenshot({ type: 'jpeg', quality: 90 })).toString('base64')
      const seen = await page.evaluate(async data => {
        const image = new Image()
        image.src = 'data:image/jpeg;base64,' + data
        await image.decode()
        const canvas = document.createElement('canvas')
        canvas.width = image.width
        canvas.height = image.height >> 1
        const brush = canvas.getContext('2d')
        brush.drawImage(image, 0, -(image.height >> 1))
        const pixels = brush.getImageData(0, 0, canvas.width, canvas.height).data
        let sum = 0, black = 0
        for (let i = 0; i < pixels.length; i += 4) {
          const value = .2126 * pixels[i] + .7152 * pixels[i + 1] + .0722 * pixels[i + 2]
          sum += value
          if (value < 4) black++
        }
        return { mean: sum / (pixels.length / 4), black: black / (pixels.length / 4) }
      }, shot)
      const ok = seen.mean > 8 && seen.black < .5
      if (!ok) dark++
      console.log(ok ? 'lit ' : 'DARK', map, at.slice(0, 2).join(','), 'mean', seen.mean.toFixed(1), 'black', (seen.black * 100).toFixed(0) + '%')
    }
    await page.close()
  }
} finally {
  await browser?.close()
  await host?.close()
  await rm(outDir, { recursive: true, force: true })
}
if (dark) {
  console.error(dark + ' places are black')
  process.exit(1)
}
