// Capture the real arena at native 1440p. Only the HUD and the athlete name
// sprites are hidden, in a one-off build. Movement and the match still run live.
import { launch, device } from './chrome.js'
import { mkdir, mkdtemp, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { build } from 'vite'
import assert from 'node:assert/strict'
import { startHost } from '../server/host.js'

await mkdir('artifacts', { recursive:true })
const outDir = await mkdtemp(join(process.cwd(), 'artifacts', 'title-'))
let browser, host
try {
  await build({ logLevel:'error', build:{ outDir }, plugins:[{
    name:'clean-nameplates', enforce:'pre',
    transform(source, id) {
      if (id.endsWith('/client/effects.js')) {
        assert.match(source,/sprite\.visible = true/)
        return source.replace('sprite.visible = true','sprite.visible = false')
      }
    }
  }] })
  host = await startHost({ port:0, root:outDir })
  browser = await launch()
  const viewport = { width:2560, height:1440 }
  const page = await browser.newPage({ viewport, deviceScaleFactor:1 })
  const errors = []
  page.on('pageerror', e => { errors.push(e.message); console.error(e.message) })
  page.on('console', e => {
    if (e.type() === 'error') { errors.push(e.text()); console.error(e.text()) }
  })
  let game, id
  page.on('websocket', ws => ws.on('framereceived', frame => {
    const msg = JSON.parse(frame.payload.toString())
    if (msg.type === 'welcome') id = msg.id
    if (msg.game) game = msg.game
  }))
  const me = () => game?.players.find(p => p.id === id)
  async function waitFor(fn) {
    const until = Date.now()+30000
    while (!fn()) {
      if (Date.now()>until) throw new Error('Timeout waiting for ' + fn)
      await page.waitForTimeout(12)
    }
  }
  await page.addInitScript(() => {
    localStorage.setItem('crosswind.preferences.v1', JSON.stringify({quality:'high', level:6, team:'a'}))
  })
  await page.goto('http://127.0.0.1:' + host.port + '/?arena=storm')
  await page.locator('#level-bars i').first().waitFor({ state:'attached', timeout:60000 })
  await page.locator('#loading').waitFor({ state:'hidden', timeout:90000 })
  console.log('Device', await device(page))
  await page.click('#play')
  await waitFor(() => me())
  await page.keyboard.press('q')
  await waitFor(() => me().gun === 'vector')
  await page.addStyleTag({ content: 'body > :not(#game) { display:none !important }' })
  const dimensions = await page.locator('#game').evaluate(c => [c.width,c.height])
  assert.deepEqual(dimensions,[viewport.width,viewport.height])
  async function capture(label) {
    const path = 'artifacts/cover-' + label + '.jpg'
    await page.screenshot({path,type:'jpeg',quality:96,timeout:15000})
    console.log(path,me().yaw.toFixed(2),game.phase,game.remaining.toFixed(2))
    assert.deepEqual(errors,[])
  }
  // Look across Clock Avenue, leaving unlettered negative space at the left.
  await page.keyboard.down('ArrowLeft')
  await waitFor(() => me().yaw >= .22)
  await page.keyboard.up('ArrowLeft')
  await page.waitForTimeout(450)
  await capture('avenue')
  await page.keyboard.down('ArrowLeft')
  await waitFor(() => me().yaw >= .37)
  await page.keyboard.up('ArrowLeft')
  await page.waitForTimeout(400)
  await capture('gate')
  if (me().yaw > .39) {
    await page.keyboard.down('ArrowRight')
    await waitFor(() => me().yaw <= .40)
    await page.keyboard.up('ArrowRight')
  }
  await page.waitForTimeout(680)
  await capture('lantern')
  await waitFor(() => game.phase === 'live')
  for (let i = 1; i <= 8; ++i) {
    await page.waitForTimeout(i === 1 ? 420 : 90)
    await capture(i)
  }
} finally {
  await browser?.close()
  await host?.close()
  await rm(outDir,{recursive:true,force:true})
}
