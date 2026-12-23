// Temporary: the same two spots lit by the old probe and by the one that sees placeholders. Farm only.
import { build } from 'vite'
import { mkdirSync, mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'
import { startHost } from '../server/host.js'
const root = fileURLToPath(new URL('..', import.meta.url)), out = process.argv[2]
mkdirSync(out, { recursive: true })
const swap = (code, from, to) => { if (!code.includes(from)) throw Error('gone ' + from); return code.replace(from, to) }
for (const old of [true, false]) {
  const dist = mkdtempSync(join(tmpdir(), 's-'))
  await build({ root, logLevel: 'error', build: { outDir: dist, emptyOutDir: true }, plugins: [{ name: 'p', enforce: 'pre', transform(code, id) {
    if (id.endsWith('client/render.js')) return swap(code, 'await warm()\n', 'await warm()\n  window.__r = { renderer, camera, district }\n')
    if (old && id.endsWith('client/storm-scene.js')) {
      code = swap(code, '  scene.environment = overlay.environment = blank.texture\n', '')
      code = swap(code, '  pools(scene)\n  const stand', '  const stand')
      code = swap(code, 'length: 3', 'length: 0')
      return swap(code, 'length: rooms.length + 1', 'length: 0')
    }
  } }] })
  const host = await startHost({ port: 0, root: dist })
  const browser = await chromium.launch({ args: ['--mute-audio', '--enable-unsafe-swiftshader'] })
  const page = await browser.newPage({ viewport: { width: 960, height: 540 } })
  page.on('pageerror', err => console.log('page error', err.message))
  page.on('console', m => { if (/shader error|GL_INVALID/i.test(m.text())) console.log(m.text().slice(0, 200)) })
  await page.addInitScript(() => {
    const raf = window.requestAnimationFrame.bind(window)
    window.requestAnimationFrame = callback => window.__hold ? 0 : raf(callback)
  })
  await page.goto('http://127.0.0.1:' + host.port + '/?arena=storm', { timeout: 300000, waitUntil: 'commit' })
  await page.waitForFunction(() => window.__r && document.getElementById('loading').hidden, null, { timeout: 300000, polling: 500 })
  console.log(old ? 'old' : 'new', 'programs', await page.evaluate(() => window.__r.renderer.info.programs.length))
  let i = 0
  for (const [x, z, yaw] of [[0, 22, 0], [-16, -30, 3.93]]) {
    const data = await page.evaluate(([x, z, yaw]) => {
      window.__hold = true
      const { renderer, camera, district } = window.__r
      camera.position.set(x, 1.65, z)
      camera.rotation.set(0, yaw, 0, 'YXZ')
      camera.updateMatrixWorld()
      district.update(5, camera)
      renderer.shadowMap.needsUpdate = true
      district.reflect(true)
      district.draw(5)
      return renderer.domElement.toDataURL('image/png')
    }, [x, z, yaw])
    const { writeFileSync } = await import('node:fs')
    writeFileSync(join(out, (old ? 'old' : 'new') + i++ + '.png'), Buffer.from(data.split(',')[1], 'base64'))
  }
  await browser.close()
  await host.close()
}
