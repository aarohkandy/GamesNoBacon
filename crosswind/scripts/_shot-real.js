import { build } from 'vite'
import { mkdirSync } from 'node:fs'
import { startHost } from '../server/host.js'
import { launch } from './chrome.js'
const out = '/private/tmp/claude-501/s/579647489205/scratchpad/real'
await build({ logLevel: 'error', build: { outDir: out + '/dist', emptyOutDir: true, minify: false } })
const host = await startHost({ port: 0, root: out + '/dist' }), browser = await launch()
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  page.on('pageerror', e => console.log('pageerror', e.message))
  page.on('console', async m => { if (m.type() === 'error' || m.type() === 'warning') console.log(m.text(), await Promise.all(m.args().map(a => a.evaluate(e => e?.stack && String(e.stack).slice(0, 900))))) })
  await page.goto('http://127.0.0.1:' + host.port + '/', { timeout: 120000 })
  await page.locator('#loading').waitFor({ state: 'hidden', timeout: 600000 })
  mkdirSync(out + '/frames', { recursive: true })
  await page.getByRole('button', { name: /^play/i }).first().click()
  for (const [name, wait] of [['a', 4000], ['b', 20000]]) {
    await page.waitForTimeout(wait)
    await page.screenshot({ path: out + '/frames/' + name + '.jpg', timeout: 120000 })
    console.log(name, await page.evaluate(() => document.querySelector('#hud')?.innerText.replace(/\n+/g, ' | ').slice(0, 200)))
  }
} finally { await browser.close(); await host.close() }
