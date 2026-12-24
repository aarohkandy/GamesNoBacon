// Start any of the three games at any natural piece of it, so many testers can play different pieces at once.
//   node segments.mjs <game>                       list the segments
//   node segments.mjs <game> <id> <out.jpg>        start there in a real browser and photograph it (run through farm.py shot)
//   import { segments, open } from segments.mjs    open(game, id, { size, qa }) -> { page, segment, stop } on the game's title,
//                                                  with the save in place: the tester presses Continue like a player would
// Saves are made by the game's own rules, never typed by hand, so they stay right when the story or campaign changes.
import { createRequire } from 'node:module'
import { once } from 'node:events'
import { dirname, join, resolve } from 'node:path'
import { existsSync } from 'node:fs'
import { fileURLToPath, pathToFileURL } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const REPO = [join(HERE, '../GamesNoBacon'), join(HERE, '..')].find(d => existsSync(join(d, 'afterlight/src')))
const load = path => import(pathToFileURL(join(REPO, path)))

const make = {
  async afterlight() {
    const { nodes, chapters } = await load('afterlight/src/story/index.js')
    const { Game } = await load('afterlight/src/engine.js')
    const route = id => ['pump', 'spire', 'ferry'].find(r => id.startsWith(r + '-')) ?? 'opening'
    // Breadth first over real choices: the shortest honest way into each chapter of each route.
    const found = new Map(), seen = new Set(['returns']), queue = [new Game(nodes)]
    for (let g; (g = queue.shift());) {
      const key = route(g.node.id) + '-' + g.node.chapter
      if (!found.has(key)) found.set(key, { id: key, title: chapters[g.node.chapter] + ', from ' + g.node.id,
        storage: { 'afterlight.game.v1': JSON.stringify({ ...g.serialize(), edition: 2 }) } })
      if (g.node.ending) continue
      const save = g.serialize()
      for (const choice of new Game(nodes, { ...save, line: g.node.lines.length }).choices) {
        if (seen.has(choice.to)) continue
        seen.add(choice.to)
        const next = new Game(nodes, { ...save, line: g.node.lines.length })
        next.choose(choice.id)
        queue.push(next)
      }
    }
    return [...found.values()].map(s => s.id === 'opening-1' ? { ...s, storage: {} } : s)
  },
  async crosswind() {
    const c = await load('crosswind/shared/campaign.js')
    let save = c.newSave()
    const list = [{ id: 'first-start', title: 'Title, tutorial, first night as a new player', storage: {} }]
    c.MATCHES.forEach((m, i) => {
      if (i) list.push({ id: m.day.toLowerCase(), title: m.title + ' on ' + m.map, storage: { [c.SAVE_KEY]: JSON.stringify({ ...save, tutorial: 99 }) } })
      const start = c.matchOptions(save)
      // Won, with the night's own damage left behind.
      save = { ...save, match: i + 1, won: [...save.won, true], maskByMap: { ...save.maskByMap, [m.map]: start.mask } }
    })
    for (const map of ['storm', 'cape', 'ridge']) list.push({ id: 'match-' + map, title: 'Quick match on ' + map, storage: {}, query: '?arena=' + map })
    return list
  },
  async parallax() {
    const { PLACES } = await load('parallax/tactical/client/places.js')
    const at = place => JSON.stringify({ v: 1, place, windows: PLACES.map((_, i) => i < place ? 7 : 0), seenIntro: place > 0, F: null, O: null, osei: null, ending: null })
    return [{ id: 'first-start', title: 'Title and intro as a new player, then ' + PLACES[0].name, storage: {} },
      ...PLACES.map((p, i) => ({ id: p.id, title: p.name, storage: { 'parallax.blackout.v1': at(i) }, query: '?arena=' + p.map })).slice(1),
      { id: 'great-lamp', title: 'The great lamp and the ending', storage: { 'parallax.blackout.v1': at(PLACES.length) }, query: '?arena=' + PLACES.at(-1).map }]
  },
}
export const segments = game => make[game]()

export async function open(game, id, { size = { width: 1280, height: 720 }, args = [] } = {}) {
  const segment = (await segments(game)).find(s => s.id === id)
  if (!segment) throw new Error(`No segment ${id} in ${game}`)
  const root = join(REPO, game), dist = join(root, 'dist')
  let url, close
  if (game === 'afterlight') {
    const { createGameServer } = await load('afterlight/scripts/server.mjs')
    const server = createGameServer(dist)
    server.listen(0, '127.0.0.1')
    await once(server, 'listening')
    url = `http://127.0.0.1:${server.address().port}/`
    close = () => server.close()
  } else {
    const { startHost } = await load(game === 'crosswind' ? 'crosswind/server/host.js' : 'parallax/tactical/server/host.js')
    const host = await startHost({ port: 0, root: dist })
    url = host.url ?? `http://127.0.0.1:${host.port}/`
    close = () => host.close?.()
  }
  const { chromium } = createRequire(join(root, 'package.json'))('playwright')
  const browser = await chromium.launch({ args: ['--mute-audio', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', ...args] })
  const page = await browser.newPage({ viewport: size })
  page.setDefaultTimeout(240000)
  page.on('pageerror', e => console.log('PAGEERROR', e.message))
  // Only once: later reloads keep whatever the player did.
  await page.addInitScript(storage => {
    if (sessionStorage.getItem('segment')) return
    sessionStorage.setItem('segment', '1')
    for (const [k, v] of Object.entries(storage)) localStorage.setItem(k, v)
  }, segment.storage)
  await page.goto(new URL(segment.query ?? '', url).href)
  return { page, segment, stop: async () => { await browser.close(); await close() } }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [game, id, out] = process.argv.slice(2)
  if (!id) for (const s of await segments(game)) console.log(s.id.padEnd(16), s.title)
  else {
    const { page, segment, stop } = await open(game, id)
    await page.waitForTimeout(45000)
    await page.screenshot({ path: out, type: 'jpeg', quality: 88 })
    console.log(segment.title, '|', (await page.evaluate(() => document.body.innerText)).replace(/\s+/g, ' ').slice(0, 300))
    await stop()
  }
  process.exit(0)
}
