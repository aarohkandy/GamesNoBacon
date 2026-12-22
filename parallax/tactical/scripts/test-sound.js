// node --test tactical/scripts/test-sound.js   (needs Chrome; renders sound.js offline, plays nothing)
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { chromium } from 'playwright'
import { fileURLToPath } from 'node:url'

test('campaign sound renders offline: levels, duck, ticks, direction and no clipping', async t => {
  const chrome = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
  const browser = await chromium.launch({ executablePath: existsSync(chrome) ? chrome : undefined, args: ['--mute-audio'] })
  t.after(() => browser.close())
  const page = await browser.newPage()
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', m => { if (m.type() === 'error' || /outside nominal/.test(m.text())) errors.push(m.text()) })
  await page.route('**/*', route => {
    const path = new URL(route.request().url()).pathname
    if (path === '/') return route.fulfill({ contentType: 'text/html', body: '<title>Sound test</title>' })
    if (!['/client/sound.js', '/client/ambience.js', '/client/flypast-audio.js'].includes(path)) return route.abort()
    return route.fulfill({ path: fileURLToPath(new URL('..' + path, import.meta.url)) })
  })
  await page.goto('http://parallax.test/')
  const r = await page.evaluate(async () => {
    const { createSound } = await import('/client/sound.js')
    const rate = 48000
    // Render `seconds`, calling each [time, fn(sound)] step on the way.
    async function render(seconds, steps, scene = 'off') {
      const ctx = new OfflineAudioContext(2, rate * seconds, rate)
      const sound = createSound({ context: ctx })
      sound.scene(scene)
      sound.setVolume(1)
      await sound.unlock()
      for (const [at, fn] of steps) {
        if (at === 0) fn(sound)
        else ctx.suspend(at).then(() => { fn(sound); ctx.resume() })
      }
      const buffer = await ctx.startRendering()
      const ch = [buffer.getChannelData(0), buffer.getChannelData(1)]
      const cut = (c, a, b) => ch[c].subarray(a * rate | 0, b * rate | 0)
      return {
        peak: ch.reduce((p, d) => d.reduce((m, v) => Math.max(m, Math.abs(v)), p), 0),
        rms: (a, b, c = 0) => Math.sqrt(cut(c, a, b).reduce((s, v) => s + v * v, 0) / cut(c, a, b).length),
        // Zero crossings per second: a cheap brightness fingerprint.
        zc: (a, b) => cut(0, a, b).reduce((n, v, i, d) => n + (i && v < 0 !== d[i - 1] < 0), 0) / (b - a)
      }
    }
    const out = { burst: {}, windup: {} }
    for (const tier of ['spark', 'lance', 'full', 'big']) {
      const a = await render(1.5, [[.1, s => s.burst(tier)]])
      out.burst[tier] = { peak: a.peak, rms: a.rms(.1, .6), tail: a.rms(1.3, 1.5) }
    }
    const duck = await render(6, [[3, s => s.burst('spark')]], 'rain')
    out.duck = { before: duck.rms(2.6, 2.98), during: duck.rms(3.22, 3.4), after: duck.rms(4.3, 4.7) }
    const hands = charge => ({ left: { charge, aim: { yaw: 0 } }, right: {} })
    const frames = []
    for (let i = 1; i <= 108; i++) frames.push([i / 30, s => s.frame(hands(i / 30), 1 / 30)])
    const g = await render(4, frames)
    out.gather = { early: g.rms(.3, .5), late: g.rms(1.9, 2.3), tickZc: g.zc(.8, .83), beforeTickZc: g.zc(.7, .78) }
    const step = async (x, z) => {
      const a = await render(.5, [[0, s => { s.listen({ x: 0, z: 0 }, 0); s.step('stripped', { x, z }) }]])
      return { left: a.rms(0, .2, 0), right: a.rms(0, .2, 1), peak: a.peak }
    }
    out.step = { left: await step(-3, 0), right: await step(3, 0), ahead: await step(0, -3), behind: await step(0, 3), far: await step(0, -15) }
    for (const type of ['prybar', 'visor', 'thrower', 'stripped', 'frightened', 'snuffer', 'line', 'torch']) {
      const a = await render(1.8, [[0, s => s.windup(type, { x: 0, z: -4 })]])
      out.windup[type] = { rms: a.rms(0, 1.4), zc: Math.round(a.zc(0, 1.4)), early: a.rms(0, .5), late: a.rms(.7, 1.2), peak: a.peak }
    }
    let seconds = 0
    const talk = await render(5, [[.1, s => { seconds = s.radio('Close one hand. Tight.', 'Iri') }]])
    out.radio = { seconds, during: talk.rms(.2, 1), after: talk.rms(4, 5), peak: talk.peak }
    const extra = await render(3, [[.1, s => { s.catch(.3); s.shield(true) }], [1, s => s.shield(false)],
      [1.6, s => s.fizzle()]])
    out.extra = { peak: extra.peak, shield: extra.rms(.5, .9), released: extra.rms(1.4, 1.55) }
    const storm = await render(3, [[.5, s => {
      for (let i = 0; i < 3; i++) s.burst('big')
      s.catch(); s.shield(true); s.radio('Down, now. Down!')
      for (const type of ['prybar', 'visor', 'thrower', 'line']) { s.windup(type, { x: 0, z: -1 }); s.step(type, { x: 0, z: -1 }) }
      s.crew([{ type: 'hit' }, { type: 'lamp-hit', x: 0, z: -1 }, { type: 'stopped', x: 1, z: -1 }, { type: 'scared', x: -1, z: -1 },
        { type: 'sound', name: 'windup', kind: 'torch', x: 0, z: -2 }, { type: 'sound', name: 'break', x: 0, z: 0 },
        { type: 'sound', name: 'ring', x: 0, z: -2 }, { type: 'sound', name: 'glance', x: 0, z: -2 }, { type: 'sound', name: 'throw', x: 0, z: -2 },
        { type: 'blocked', x: 0, z: 0 }, { type: 'lit', x: 0, z: -2 }])
    }]], 'rain')
    out.storm = storm.peak
    const ship = await render(5, Array.from({ length: 40 }, (_, i) => [.1 + i / 10, s => s.frame(hands(0), .1)]), 'ship')
    out.ship = { rms: ship.rms(2, 5), peak: ship.peak }
    return out
  })
  t.diagnostic(JSON.stringify(r, (_key, n) => typeof n === 'number' ? +n.toFixed(4) : n))
  assert.deepEqual(errors, [])
  const tiers = Object.values(r.burst)
  for (const b of tiers) assert.ok(b.peak > .4 && b.peak <= .91 && b.tail < .002, 'burst is loud, short and under the ceiling')
  for (let i = 1; i < tiers.length; i++) assert.ok(tiers[i].rms > tiers[i - 1].rms * 1.1, 'each tier is heavier')
  const down = 20 * Math.log10(r.duck.during / r.duck.before)
  assert.ok(down < -14 && down > -22, `rain duck ${down} dB`)
  assert.ok(Math.abs(20 * Math.log10(r.duck.after / r.duck.before)) < 3, 'rain returns')
  assert.ok(r.gather.late > r.gather.early * 1.8 && r.gather.tickZc > r.gather.beforeTickZc * 2)
  const s = r.step
  assert.ok(s.left.left > s.left.right * 3 && s.right.right > s.right.left * 3, 'pan')
  assert.ok(s.far.left < s.ahead.left * .5 && s.far.left > .002, 'distance')
  assert.ok(s.behind.left < s.ahead.left * .92, 'behind is quieter and duller')
  const marks = Object.values(r.windup)
  for (const w of marks) assert.ok(w.rms > .004 && w.peak <= .91)
  for (let i = 0; i < marks.length; i++) for (let j = i + 1; j < marks.length; j++) {
    const apart = (a, b) => Math.abs(a - b) / Math.max(a, b)
    assert.ok(apart(marks[i].zc, marks[j].zc) > .08 || apart(marks[i].rms, marks[j].rms) > .15 ||
      apart(marks[i].early / marks[i].late, marks[j].early / marks[j].late) > .25, `windups ${i} and ${j} too alike`)
  }
  assert.ok(r.radio.seconds > .8 && r.radio.seconds < 3 && r.radio.during > .01 && r.radio.after < .001 && r.radio.peak <= .91)
  assert.ok(r.extra.peak <= .91 && r.extra.shield > .005 && r.extra.released < r.extra.shield / 4)
  assert.ok(r.storm <= .91, 'everything at once stays under the ceiling')
  assert.ok(r.ship.rms > .001 && r.ship.peak < .5)
})
