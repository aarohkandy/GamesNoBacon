// node --test tactical/scripts/test-sound.js   (needs Chrome; renders sound.js offline, plays nothing)
// SOUND_MIX=/path/mix.wav also writes a ten second fight through the same code, with the quiet street of kit/space.js.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { chromium } from 'playwright'
import { fileURLToPath } from 'node:url'

const at = path => fileURLToPath(new URL(path, import.meta.url))

test('campaign sound renders offline: recordings, levels, echoes, duck, direction and no clipping', async t => {
  const chrome = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
  const browser = await chromium.launch({ executablePath: existsSync(chrome) ? chrome : undefined, args: ['--mute-audio'] })
  t.after(() => browser.close())
  const page = await browser.newPage()
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', m => { if (m.type() === 'error' || /outside nominal|sound missing|could not load/.test(m.text())) errors.push(m.text()) })
  let transcoded = false
  await page.route('**/*', route => {
    const path = new URL(route.request().url()).pathname
    if (path === '/') return route.fulfill({ contentType: 'text/html', body: '<title>Sound test</title>' })
    if (/^\/(client|shared)\/[\w/-]+\.js$/.test(path)) return route.fulfill({ path: at('..' + path) })
    if (/^\/audio\/(fx|space)\/[\w-]+\.m4a$/.test(path)) {
      // A Chromium built without AAC gets the same samples as WAV.
      const file = at('../../public' + path)
      if (!existsSync(file)) return route.abort()
      if (!transcoded) return route.fulfill({ contentType: 'audio/mp4', body: readFileSync(file) })
      return route.fulfill({ contentType: 'audio/wav', body: execFileSync('ffmpeg', ['-v', 'error', '-i', file, '-f', 'wav', '-'], { maxBuffer: 1 << 26 }) })
    }
    return route.abort()
  })
  await page.goto('http://parallax.test/')
  transcoded = !await page.evaluate(async () => {
    const data = await (await fetch('/audio/fx/tick.m4a')).arrayBuffer()
    return new OfflineAudioContext(1, 1, 48000).decodeAudioData(data).then(() => true, () => false)
  })
  const r = await page.evaluate(async () => {
    const { createSound } = await import('/client/sound.js')
    const { activateMap } = await import('/shared/arena.js')
    activateMap('ridge')
    const rate = 48000
    // Render `seconds`, calling each [time, fn(sound)] step on the way.
    async function render(seconds, steps, scene = 'off', listen = { x: -6, z: 13 }) {
      const ctx = new OfflineAudioContext(2, rate * seconds, rate)
      const sound = createSound({ context: ctx })
      sound.scene(scene)
      sound.setVolume(1)
      await sound.unlock()
      await sound.ready
      sound.listen(listen, 0)
      for (const [when, fn] of steps) {
        if (when === 0) fn(sound)
        else ctx.suspend(when).then(() => { fn(sound); ctx.resume() })
      }
      const buffer = await ctx.startRendering()
      const ch = [buffer.getChannelData(0), buffer.getChannelData(1)]
      const cut = (c, a, b) => ch[c].subarray(a * rate | 0, b * rate | 0)
      const rms = (a, b, c = 0) => Math.sqrt(cut(c, a, b).reduce((s, v) => s + v * v, 0) / cut(c, a, b).length)
      const peak = ch.reduce((p, d) => d.reduce((m, v) => Math.max(m, Math.abs(v)), p), 0)
      return {
        peak, rms,
        // The loudest tenth of a second, both ears.
        loud: () => {
          let most = 0
          for (let s = 0; s + .1 <= seconds; s += .02) most = Math.max(most, Math.hypot(rms(s, s + .1, 0), rms(s, s + .1, 1)) / Math.SQRT2)
          return most
        },
        // Seconds from the first sound to within 3 dB of the peak.
        attack: () => {
          const d = ch[0], on = d.findIndex(v => Math.abs(v) > peak * .03)
          return (d.findIndex(v => Math.abs(v) > peak * .5) - on) / rate
        },
        zc: (a, b) => cut(0, a, b).reduce((n, v, i, d) => n + (i && v < 0 !== d[i - 1] < 0), 0) / (b - a)
      }
    }
    const out = { burst: {}, rooms: {}, windup: {}, others: {} }
    for (const tier of ['spark', 'lance', 'full', 'big']) {
      const a = await render(2.5, [[.1, s => s.burst(tier)]])
      out.burst[tier] = { peak: a.peak, loud: a.loud(), body: a.rms(.1, .6), attack: a.attack(), tail: a.rms(2.3, 2.5) }
    }
    // Where the walls differ, the answer does.
    for (const [name, x, z, map] of [['lane', 0, 0, 'ridge'], ['square', 0, 0, 'ridge'], ['street', 0, 0, 'ridge'], ['alley', 0, 0, 'ridge'], ['deck', 0, 0, 'cape']]) {
      activateMap(map)
      const probe = createSound({ context: new OfflineAudioContext(2, 128, rate) })
      let spot = { x, z }
      find: for (let px = -38; px <= 38; px += 2) for (let pz = -34; pz <= 30; pz += 2) {
        probe.listen({ x: px, z: pz }, 0)
        if (probe.room() === name) { spot = { x: px, z: pz }; break find }
      }
      let heard
      const a = await render(1.6, [[0, s => { heard = s.room(); s.burst('full') }]], 'off', spot)
      out.rooms[name] = { heard, early: a.rms(.02, .09), slap: a.rms(.22, .36), late: a.rms(.45, 1) }
    }
    activateMap('ridge')
    const near = { x: -6, z: 10 }
    for (const [name, fn] of Object.entries({
      arrival: s => s.thump(near), dropped: s => s.crew([{ type: 'stopped', ...near }]), bell: s => s.bell(), catch: s => s.catch(0),
      wake: s => s.wake(), struck: s => s.crew([{ type: 'hit' }]), glint: s => s.glint(near), step: s => s.step('prybar', near)
    })) {
      const a = await render(2, [[0, fn]])
      out.others[name] = { peak: a.peak, loud: a.loud() }
    }
    const hands = charge => ({ left: { charge, aim: { yaw: 0 } }, right: {} })
    const frames = []
    for (let i = 1; i <= 108; i++) frames.push([i / 30, s => s.frame(hands(i / 30), 1 / 30)])
    const g = await render(4, frames)
    out.gather = { early: g.rms(.2, .5), late: g.rms(1.9, 2.3) }
    const held = await render(2, [[.1, s => s.shield(true)], [.6, s => s.cut(.5)]])
    out.cut = { during: held.rms(.7, 1.05), after: held.rms(1.3, 1.8) }
    const step = async (x, z) => {
      const a = await render(.6, [[0, s => { s.listen({ x: 0, z: 0 }, 0); s.step('prybar', { x, z }) }]])
      return { left: a.rms(0, .4, 0), right: a.rms(0, .4, 1) }
    }
    out.step = { left: await step(-3, 0), right: await step(3, 0), ahead: await step(0, -3), far: await step(0, -15) }
    for (const type of ['prybar', 'visor', 'thrower', 'stripped', 'frightened', 'snuffer', 'line', 'torch']) {
      const a = await render(2.4, [[0, s => s.windup(type, { x: 0, z: -4 })]])
      out.windup[type] = { rms: a.rms(0, 1.4), peak: a.peak, zc: a.zc(0, 1.4), early: a.rms(0, .5), late: a.rms(.7, 1.2) }
    }
    let seconds = 0
    const talk = await render(5, [[.1, s => { seconds = s.radio('Close one hand. Tight.', 'Iri') }]])
    out.radio = { seconds, key: talk.rms(.1, .25), between: talk.rms(.4, seconds), after: talk.rms(4, 5) }
    const extra = await render(3, [[.1, s => { s.shield(true) }], [1, s => s.shield(false)], [1.6, s => s.fizzle()]])
    out.extra = { shield: extra.rms(.5, .9), released: extra.rms(1.4, 1.55) }
    const storm = await render(3, [[.5, s => {
      for (let i = 0; i < 3; i++) s.burst('big')
      s.catch(); s.shield(true); s.bell(); s.wake()
      for (const type of ['prybar', 'visor', 'thrower', 'line']) { s.windup(type, { x: 0, z: -1 }); s.step(type, { x: 0, z: -1 }) }
      s.crew([{ type: 'hit' }, { type: 'stopped', x: 1, z: -1 }, { type: 'sound', name: 'break', x: 0, z: 0 }])
      for (let i = 0; i < 6; i++) s.thump({ x: 0, z: -1 })
    }]], 'rain')
    out.storm = storm.peak
    const quiet = await render(3, [], 'rain')
    out.quiet = quiet.peak
    return out
  })
  t.diagnostic(JSON.stringify(r, (_key, n) => typeof n === 'number' ? +n.toFixed(4) : n))
  assert.deepEqual(errors, [])
  const tiers = Object.values(r.burst)
  for (const b of tiers) assert.ok(b.peak > .6 && b.peak <= .96 && b.attack < .012 && b.tail < .005, 'the throw is sharp, loud and short')
  for (let i = 1; i < tiers.length; i++) assert.ok(tiers[i].body > tiers[i - 1].body * 1.08, 'each tier is heavier')
  for (const [name, o] of Object.entries(r.others)) {
    assert.ok(o.peak > .02 && o.peak <= .96, name + ' is heard')
    assert.ok(o.loud < r.burst.full.loud * .75, name + ' stays under the throw')
  }
  for (const [name, room] of Object.entries(r.rooms)) assert.equal(room.heard, name)
  assert.ok(r.rooms.square.slap > r.rooms.deck.slap * 1.5, 'far fronts answer later than a deck')
  assert.ok(r.gather.late > r.gather.early * 1.8, 'the flame grows')
  assert.ok(r.cut.during < .002 && r.cut.after > .003, 'the half beat is silent')
  const s = r.step
  assert.ok(s.left.left > s.left.right * 3 && s.right.right > s.right.left * 3, 'pan')
  assert.ok(s.far.left < s.ahead.left * .5 && s.far.left > 0, 'distance')
  const marks = Object.values(r.windup)
  for (const w of marks) assert.ok(w.rms > .003 && w.peak <= .96)
  for (let i = 0; i < marks.length; i++) for (let j = i + 1; j < marks.length; j++) {
    const apart = (a, b) => Math.abs(a - b) / Math.max(a, b)
    assert.ok(apart(marks[i].zc, marks[j].zc) > .08 || apart(marks[i].rms, marks[j].rms) > .15 ||
      apart(marks[i].early / marks[i].late, marks[j].early / marks[j].late) > .25, `windups ${i} and ${j} too alike`)
  }
  assert.ok(r.radio.seconds > .8 && r.radio.seconds < 3 && r.radio.key > .003 && r.radio.between < .001 && r.radio.after < .001)
  assert.ok(r.extra.shield > .002 && r.extra.released < r.extra.shield / 3)
  assert.ok(r.storm <= .96, 'everything at once stays under the ceiling')
  assert.equal(r.quiet, 0, 'no noise bed')

  if (!process.env.SOUND_MIX) return
  const wav = await page.evaluate(async () => {
    const { createSound } = await import('/client/sound.js')
    const { createSpace } = await import('/client/kit/space.js')
    const rate = 48000, seconds = 11
    const ctx = new OfflineAudioContext(2, rate * seconds, rate)
    const sound = createSound({ context: ctx })
    await sound.unlock()
    await sound.ready
    sound.scene('off')
    const space = createSpace(ctx, ctx.destination, { base: '/audio/space/' })
    await space.load('blackout')
    space.scene('blackout', .1)
    space.bed('rain_open', .045, .1)
    space.bed('gutter', .022, .1)
    const listener = { x: -6, z: 13 }
    sound.listen(listener, 0)
    const people = [space.person({ surface: 'stone', wet: .4 }), space.person({ surface: 'boot', wet: .4 })]
    const spots = [{ x: -7.5, z: 4 }, { x: -4, z: 2.5 }], fallen = [false, false]
    const hands = charge => ({ left: { charge, aim: { yaw: 0 } }, right: {} })
    let both = 0
    const beat = async t => {
      for (const [i, p] of people.entries()) {
        if (!fallen[i] && spots[i].z < 10) spots[i].z += 1.3 / 30
        p.update([spots[i].x, 0, spots[i].z], 1 / 30)
      }
      space.tick()
      // one hand from 2.0 s, thrown at 3.6 s; both from 6.9 s, the half beat at 8.2 s, thrown at 8.5 s
      const charge = t >= 2 && t < 3.6 ? t - 2 : 0
      both = t >= 6.9 && t < 8.2 ? t - 6.9 : 0
      sound.frame(hands(charge || both), 1 / 30)
    }
    const stop = i => { fallen[i] = true; sound.thump(spots[i]); sound.crew([{ type: 'stopped', ...spots[i] }]) }
    const cues = [
      [1.0, () => sound.windup('prybar', spots[0])], [1.7, () => sound.glint(spots[0])],
      [3.6, () => { sound.burst('full'); space.duck(-18, .4, .6) }], [3.72, () => stop(0)],
      [4.9, () => sound.windup('thrower', spots[1])], [5.2, () => sound.shield(true)], [6.15, () => { sound.bell(); sound.crew([{ type: 'sound', name: 'break', x: -5, z: 11 }]) }],
      [6.5, () => sound.shield(false)], [6.6, () => sound.catch(.2)],
      [8.2, () => { sound.cut(.3); space.duck(-60, .3, .1) }], [8.5, () => { sound.burst('big'); space.duck(-18, .4, .6) }], [8.62, () => stop(1)],
      [9.7, () => sound.wake()]
    ]
    const events = new Map()
    const add = (t, fn) => {
      const q = Math.round(t * rate / 128) * 128 / rate
      events.set(q, [...events.get(q) || [], fn])
    }
    for (let i = 1; i < seconds * 30; i++) add(i / 30, () => beat(i / 30))
    for (const [t, fn] of cues) add(t, fn)
    for (const [when, list] of events) ctx.suspend(when).then(async () => { for (const fn of list) await fn(); ctx.resume() })
    const buffer = await ctx.startRendering()
    const pcm = new Int16Array(buffer.length * 2)
    for (let c = 0; c < 2; c++) {
      const d = buffer.getChannelData(c)
      for (let i = 0; i < d.length; i++) pcm[i * 2 + c] = Math.max(-1, Math.min(1, d[i])) * 32767
    }
    const head = new DataView(new ArrayBuffer(44))
    const text = (o, s) => [...s].forEach((ch, i) => head.setUint8(o + i, ch.charCodeAt(0)))
    text(0, 'RIFF'); head.setUint32(4, 36 + pcm.byteLength, true); text(8, 'WAVEfmt '); head.setUint32(16, 16, true)
    head.setUint16(20, 1, true); head.setUint16(22, 2, true); head.setUint32(24, rate, true); head.setUint32(28, rate * 4, true)
    head.setUint16(32, 4, true); head.setUint16(34, 16, true); text(36, 'data'); head.setUint32(40, pcm.byteLength, true)
    const bytes = new Uint8Array(await new Blob([head.buffer, pcm.buffer]).arrayBuffer())
    let s = ''
    for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode(...bytes.subarray(i, i + 32768))
    return btoa(s)
  })
  writeFileSync(process.env.SOUND_MIX, Buffer.from(wav, 'base64'))
  t.diagnostic('mix written')
})
