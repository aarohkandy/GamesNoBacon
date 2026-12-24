// Works out, once, which wall places of the quick-match maps are flat and frontal, and stores them.
//   measure on a server: python3 ../../round2/leads/crosswind/gate.py run crosswind --box render-2 --timeout 900 --out DIR -- node scripts/quick-bake-flat-walls.js bake DIR
//   then, here:          node scripts/quick-bake-flat-walls.js write DIR/GamesNoBacon/crosswind/DIR/flat-walls.json
// Run it again whenever a house front of the cape or the ridge changes (the test names stale places).
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

const [mode, target = ''] = process.argv.slice(2)
const game = process.cwd()

if (mode === 'write') {
  const baked = JSON.parse(await readFile(target, 'utf8'))
  const lines = Object.entries(baked).map(([key, places]) => `  ${key}: [\n${places.map(p => '    [' + p.join(', ') + ']').join(',\n')}\n  ]`)
  await writeFile(join(game, 'client/nights/flat-walls.js'), `// Wall places for the quick-match decals, checked against the real geometry by
// scripts/quick-bake-flat-walls.js and stored here as [x, y, z, nx, nz]. A key that is missing means
// "not baked": quick-street.js then works that map out at load. Run the script again when a house front changes.
/** @type {Record<string, number[][]>} */
export const FLAT_WALLS = {
${lines.join(',\n')}
}
`)
  console.log('wrote', Object.keys(baked).join(', '))
} else if (mode === 'bake') {
  const { build } = await import(join(game, 'node_modules/vite/dist/node/index.js'))
  const { startHost } = await import(join(game, 'server/host.js'))
  const { launch } = await import(join(game, 'scripts/chrome.js'))
  await mkdir(join(game, 'artifacts'), { recursive: true })
  const dist = await mkdtemp(join(game, 'artifacts', 'bake-'))
  let browser, host
  try {
    await build({ root: game, configFile: join(game, 'vite.config.js'), logLevel: 'error', build: { outDir: dist, emptyOutDir: true } })
    host = await startHost({ port: 0, root: dist })
    browser = await launch()
    const baked = {}, times = {}
    for (const [map, key] of [['cape', 'cape'], ['ridge', 'ridge']]) {
      const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
      page.on('pageerror', e => console.log('PAGEERROR', e.message))
      await page.addInitScript(() => { globalThis.quickBake = {}; localStorage.setItem('crosswind.preferences.v1', JSON.stringify({ quality: 'medium' })) })
      await page.goto('http://127.0.0.1:' + host.port + '/?arena=' + map + '&night=quick')
      await page.locator('#loading').waitFor({ state: 'hidden', timeout: 400000 })
      const got = await page.evaluate(() => globalThis.quickBake)
      if (!got[key]) throw new Error('flatWalls never ran for ' + map)
      baked[key] = got[key].places
      times[key] = Math.round(got[key].ms)
      console.log('BAKED', map, got[key].places.length, 'places;', Math.round(got[key].ms), 'ms (this is the cost it had at every load)')
      await page.close()
    }
    await mkdir(target, { recursive: true })
    await writeFile(join(target, 'flat-walls.json'), JSON.stringify(baked))
    await writeFile(join(target, 'times.json'), JSON.stringify(times))
  } finally {
    await browser?.close()
    await host?.close?.()
    await rm(dist, { recursive: true, force: true })
  }
} else {
  console.log('usage: bake DIR | write flat-walls.json')
  process.exit(2)
}
