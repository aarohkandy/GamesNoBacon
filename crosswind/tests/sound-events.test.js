import test from 'node:test'
import assert from 'node:assert/strict'
import { createGame } from '../shared/game.js'
import { snapshot } from '../server/host.js'
import { createAudio, eventCue } from '../client/audio.js'

function scene() {
  const g = createGame({ mode: 'lan', map: 'storm' })
  g.phase = 'live'
  const [owner, first, second, , , opponent] = g.players
  for (const p of g.players) p.alive = p === owner || p === opponent
  Object.assign(owner, { x: -11.8, z: 15.7, yaw: 0 })
  Object.assign(opponent, { x: -3.25, z: 8.12, vx: 4.5, vz: 0 })
  g.events = []
  const shot = {
    n: 2, time: 0, type: 'shot', id: opponent.id, gun: 'gust', team: 'b',
    x: opponent.x, y: 1.55, z: opponent.z, tx: opponent.x, ty: 1.55, tz: 11.4,
    hit: null, head: false, kill: false
  }
  return { g, owner, first, second, opponent, shot }
}

test('occluded LAN sounds never identify a shooter or operator', () => {
  const { g, owner, opponent, shot } = scene()
  g.tram = { moving: true, activatedBy: opponent.id, shift: 0.02, transition: 0.022 }
  g.events = [shot, ...['tram', 'link', 'unlink', 'reload', 'swap'].map((type, i) => ({
    n: 3 + i, time: 0, type, site: 'A', id: opponent.id
  }))]
  const result = snapshot(g, 0, owner)
  assert.ok(result.players.find(p => p.id === opponent.id).hidden)
  assert.equal(result.tram.activatedBy, 0, 'Preserve a used switch without an operator ID')
  assert.equal(g.tram.activatedBy, opponent.id, 'Do not mutate simulation state')
  assert.deepEqual(result.events.map(e => e.type), ['distantShot', 'tram', 'link', 'unlink'])
  for (const event of result.events) {
    for (const key of ['id', 'team', 'x', 'y', 'z', 'tx', 'ty', 'tz', 'hit', 'kill', 'head']) {
      assert.ok(!(key in event), 'Unexpected ' + key + ' in ' + event.type)
    }
  }
  assert.equal(result.events[0].gun, 'gust')
  assert.equal(result.events[0].distance, 8)
  assert.equal(snapshot(g, 0, opponent).tram.activatedBy, opponent.id)
  g.events = [{ ...shot, hit: owner.id, kill: true, head: true }]
  const hurt = snapshot(g, 0, owner).events[0]
  assert.equal(hurt.hit, owner.id)
  assert.equal(hurt.kill, true)
  assert.ok(!('id' in hurt) && !('head' in hurt))
})

function listen(g, owner, watched = undefined) {
  const heard = []
  for (let i = 0; i <= 30; ++i) {
    g.time += 1 / 30
    heard.push(...snapshot(g, 0, owner, watched).events)
  }
  return heard
}

test('only nearby occluded runners emit anonymous footfalls at a running cadence', () => {
  const { g, owner } = scene()
  const steps = listen(g, owner)
  assert.equal(steps.length, 2)
  for (const footfall of steps) {
    assert.deepEqual(footfall, { type: 'distantStep', distance: 8, bearing: -Math.PI / 4 })
  }
  assert.deepEqual(g.events, [], 'Footfalls should not enter global event history')
  for (const override of [{ crouch: true }, { walk: true }, { grounded: false }, { alive: false },
    { vx: 0 }, { x: 34 }, { x: owner.x + 1.2, z: owner.z }]) {
    const { g, owner: viewer, opponent: source } = scene()
    Object.assign(source, override)
    assert.deepEqual(listen(g, viewer), [], 'Unexpected sound with ' + JSON.stringify(override))
  }
  g.mode = 'solo'
  assert.deepEqual(listen(g, owner), [])
})

test('coarse footsteps and shots originate relative to the chosen living teammate only', () => {
  const { g, owner, first, second, opponent, shot } = scene()
  owner.alive = false
  Object.assign(first, { alive: true, x: 7.05, z: 20.45, yaw: 0 })
  Object.assign(second, { alive: true, x: -22.85, z: 14.4, yaw: 0 })
  g.events = [shot]
  const heard = id => snapshot(g, 0, owner, id).events[0]
  assert.equal(heard(first.id).bearing, Math.PI / 4)
  assert.equal(heard(second.id).bearing, -Math.PI / 2)
  assert.equal(heard(second.id).distance, 24)
  assert.deepEqual(heard(opponent.id), heard(first.id))
  assert.deepEqual(heard(9999), heard(first.id))
  g.events = []
  const steps = listen(g, owner, second.id)
  assert.equal(steps.length, 2)
  assert.ok(steps.every(e => e.bearing === -Math.PI / 2 && e.distance === 24))
  second.alive = false
  g.events = [shot]
  assert.deepEqual(heard(second.id), heard(first.id))
})

test('simultaneous listeners hear the same cadence without new global events', () => {
  const { g, owner, first, shot } = scene()
  Object.assign(first, { alive: true, x: 7.05, z: 20.45, yaw: 0 })
  g.events = [shot]
  g.awaitPartner = true
  const opening = snapshot(g, 2, owner)
  assert.equal(opening.awaitPartner, true)
  g.awaitPartner = false
  let count = 0
  for (let i = 0; i < 30; ++i) {
    g.time += 1 / 30
    const a = snapshot(g, 2, owner, first.id)
    const b = snapshot(g, 2, first)
    assert.equal(a.awaitPartner, false)
    assert.equal(a.events.length, b.events.length)
    if (a.events.length) {
      ++count
      assert.equal(a.events[0].bearing, -Math.PI / 4, 'A living owner cannot listen from another player')
      assert.equal(b.events[0].bearing, Math.PI / 4)
    }
  }
  assert.equal(count, 2)
  assert.deepEqual(g.events, [shot])
})

// The mixer itself, driven without a sound card: every source it starts is recorded with its file's name.
function stubPage(t, { missing = () => false } = {}) {
  const starts = []
  const param = (value = 0) => ({
    value,
    setTargetAtTime(v) { this.value = v }, setValueAtTime(v) { this.value = v },
    linearRampToValueAtTime(v) { this.value = v }, cancelScheduledValues() {}, setValueCurveAtTime() {}
  })
  class Node {
    constructor() {
      Object.assign(this, { gain: param(1), frequency: param(), Q: param(), pan: param(), playbackRate: param(1), delayTime: param(), positionX: param(), positionY: param(), positionZ: param() })
      this.outputs = []
    }
    connect(node) { this.outputs.push(node); return node }
    disconnect() {}
  }
  class Context {
    currentTime = 0
    state = 'running'
    sampleRate = 8000
    destination = new Node()
    listener = {}
    constructor() { starts.context = this; this.listener = Object.fromEntries(['positionX', 'positionY', 'positionZ', 'forwardX', 'forwardY', 'forwardZ', 'upX', 'upY', 'upZ'].map(k => [k, param()])) }
    createGain() { return new Node() }
    createBiquadFilter() { return new Node() }
    createStereoPanner() { return new Node() }
    createPanner() { return new Node() }
    createConvolver() { return new Node() }
    createDelay() { return new Node() }
    createWaveShaper() { return new Node() }
    createBuffer(channels, length, rate) {
      const data = Array.from({ length: channels }, () => new Float32Array(length))
      return { duration: length / rate, getChannelData: c => data[c] }
    }
    createBufferSource() {
      const node = new Node()
      node.start = (at = 0, offset = 0) => starts.push({ name: node.buffer?.name, at, offset, node })
      node.stop = () => { node.stopped = true }
      node.addEventListener = () => {}
      return node
    }
    async decodeAudioData(name) { return { duration: 20, name } }
    async resume() {}
    async close() { this.state = 'closed' }
  }
  const before = { AudioContext: globalThis.AudioContext, location: globalThis.location, fetch: globalThis.fetch, warn: console.warn }
  Object.assign(globalThis, {
    AudioContext: Context,
    location: { href: 'http://game.test/' },
    fetch: async url => {
      const file = String(url).split('/').pop()
      const name = file.replace(/\.m4a$/, '')
      return {
        ok: !missing(name), status: 404,
        arrayBuffer: async () => name,
        json: async () => ({ bpm: 120, stems: {} })
      }
    }
  })
  console.warn = () => {}
  t.after(() => {
    console.warn = before.warn
    for (const key of ['AudioContext', 'location', 'fetch']) {
      if (before[key]) globalThis[key] = before[key]
      else delete globalThis[key]
    }
  })
  return starts
}

async function mixer(t, options, arena = 'storm') {
  const starts = stubPage(t, options)
  const audio = createAudio(arena)
  t.after(() => audio.dispose())
  await audio.unlock()
  await audio.loaded
  starts.length = 0
  return { audio, starts, names: () => starts.map(s => s.name), advance: seconds => { starts.context.currentTime += seconds } }
}

test('your own shot is close take, action, tail and case, and no take comes twice in a row', async t => {
  const { audio, names } = await mixer(t)
  for (let i = 0; i < 20; i++) audio.play('fire', { gun: 'gust', distance: 0, pan: 0 })
  const takes = names().filter(n => n.startsWith('gun_thompson_close'))
  // Outdoors each shot also has its echo off the wall opposite: the same take, so count shots in pairs.
  const shots = takes.filter((_, i) => i % 2 === 0)
  assert.equal(shots.length, 20)
  for (let i = 1; i < shots.length; i++) assert.notEqual(shots[i], shots[i - 1])
  assert.equal(new Set(shots).size, 3)
  for (const part of ['gun_thompson_dry', 'gun_thompson_tail']) assert.equal(names().filter(n => n === part).length, 20, part)
  assert.equal(names().filter(n => n.startsWith('casing_')).length, 20)
})

test('a far gun is the distant recording and a wall muffles a near one', async t => {
  const { audio, starts, names } = await mixer(t)
  audio.play('fire', { gun: 'vector', distance: 6, pan: 0.4 })
  assert.ok(names().some(n => n.startsWith('gun_carbine_close')))
  assert.ok(!names().includes('gun_carbine_distant'))
  const open = starts.find(s => s.name.startsWith('gun_carbine_close')).node.outputs[0]
  starts.length = 0
  audio.play('fire', { gun: 'vector', distance: 45, pan: 0.4 })
  assert.deepEqual(names(), ['gun_carbine_distant'])
  starts.length = 0
  audio.play('fire', { gun: 'vector', distance: 6, pan: 0.4, wall: 1 })
  const behind = starts.find(s => s.name.startsWith('gun_carbine_close')).node.outputs[0]
  assert.ok(behind.frequency.value < 1000 && behind.frequency.value < open.frequency.value)
})

test('another man, hit, killed and fallen, is heard; the near miss and your own death too', async t => {
  const { audio, names } = await mixer(t)
  const cases = [['hit', {}, /impact_(wool|flesh)/], ['hit', { head: true }, /hit_badge/], ['kill', {}, /city_tram_bell/],
    ['hurt', { strength: 0.5 }, /voice_man_hurt/], ['eliminated', {}, /voice_man_death/], ['struck', { kill: true, distance: 8 }, /voice_man_death/],
    ['pass', { pan: 1 }, /nearmiss_crack/], ['bodyFall', { surface: 'puddle', distance: 4 }, /body_wet/], ['fall', { surface: 'wood' }, /body_wood/],
    ['reload', { gun: 'prism' }, /gun_mosin_boltback/], ['planting', {}, /gun_mosin_round/], ['wireKey', { distance: 5 }, /gun_pistol_dry/],
    ['change', { id: 'shutter', distance: 5 }, /impact_metal/]]
  for (const [cue, opts, file] of cases) {
    const n = names().length
    audio.play(cue, opts)
    assert.ok(names().slice(n).some(name => file.test(name)), cue + ' should play ' + file)
  }
})

test('each surface has its own recorded footfall, and site radio clicks tell site and intent apart', async t => {
  const { audio, starts } = await mixer(t)
  const heard = []
  for (const surface of ['stone', 'puddle', 'wood', 'metal', 'snow']) {
    starts.length = 0
    audio.play('step', { surface, at: [0, 0, 4], wall: 0 })
    await new Promise(resolve => setImmediate(resolve))
    heard.push(starts.at(-1).name)
  }
  assert.equal(new Set(heard).size, 5, heard.join())
  const calls = []
  for (const name of ['siteCall', 'siteAck']) {
    for (const site of ['A', 'B']) {
      starts.length = 0
      audio.play(name, { site })
      calls.push([starts[0].name, starts[0].node.playbackRate.value])
    }
  }
  assert.equal(new Set(calls.map(String)).size, 4)
})

test('a match is playable when files fail: nothing throws, the guns that loaded still speak', async t => {
  const { audio, names } = await mixer(t, { missing: name => /^gun_thompson|^city_|^step_|^record_/.test(name) })
  for (const cue of ['fire', 'step', 'kill', 'horn', 'change', 'start', 'win']) {
    assert.doesNotThrow(() => audio.play(cue, { gun: 'gust', id: 'crane' }), cue)
  }
  audio.update({ phase: 'live', alive: true, grounded: true, speed: 5, ear: { x: 0, y: 0, z: 0, yaw: 0 } }, 0.1)
  assert.ok(names().some(n => n.startsWith('gun_pistol_close')), 'Another gun stands in for the one that failed')
  assert.doesNotThrow(() => audio.play('nothing of the kind'))
})

test('the banner slaps once as a quick Blackwater round starts, and not again after a pause', async t => {
  const { audio, names } = await mixer(t)
  const slaps = () => names().filter(n => n?.startsWith('city_hall_doors')).length
  const state = phase => audio.update({ phase, ear: { x: 0, y: 0, z: 10, yaw: 0 } }, 0.02)
  // The loop of the same file, if any, has started already: count from here.
  state('menu')
  const before = slaps()
  state('buy')
  state('menu')
  state('buy')
  assert.equal(slaps() - before, 1)
  state('live')
  state('end')
  state('buy')
  assert.equal(slaps() - before, 2)
})

test('a badly hurt player hears his own breath every 2.4 s, and it stops once he is well', async t => {
  const { audio, starts, names, advance } = await mixer(t)
  const breaths = () => names().filter(n => n === 'breath').length
  const state = hp => audio.update({ phase: 'live', hp, alive: true, ear: { x: 0, y: 0, z: 10, yaw: 0 } }, 0.1)
  const before = breaths()
  state(80)
  assert.equal(breaths(), before)
  state(30)
  state(30)
  assert.equal(breaths() - before, 1)
  advance(2.5)
  state(30)
  assert.equal(breaths() - before, 2)
  state(100)
  assert.ok(starts.filter(s => s.name === 'breath').at(-1).node.stopped, 'stops at once')
  advance(5)
  state(100)
  assert.equal(breaths() - before, 2)
})

test('the story cues: a tram with its bell when the week was won, a chain when lost, and a skip stops it all', async t => {
  const { audio, starts, names } = await mixer(t)
  audio.play('morning', { won: true, seconds: 29.5 })
  assert.equal(names().filter(n => n === 'city_tram_pass').length, 1)
  assert.equal(names().filter(n => n === 'city_tram_bell').length, 4)
  audio.play('morningEnd', {})
  assert.ok(starts.filter(s => /city_tram/.test(s.name)).every(s => s.node.stopped))
  starts.length = 0
  audio.play('morning', { won: false, seconds: 29.5 })
  assert.equal(names().filter(n => /city_tram/.test(n)).length, 0)
  assert.equal(names().filter(n => n.startsWith('impact_metal')).length, 4)
  audio.play('morningEnd', {})
  audio.play('opening', { night: 'Saturday', seconds: 4 })
})

test('the round event is heard from the side it is on', async t => {
  const { audio, starts } = await mixer(t)
  audio.update({ phase: 'menu', ear: { x: 0, y: 0, z: 0, yaw: 0 }, speed: 0 }, 0)
  // The panner, if the source has one, is a step or two down its chain.
  const pan = node => node.pan.value || (node.outputs[0] ? pan(node.outputs[0]) : 0)
  for (const id of ['tram', 'flare', 'crate', 'dressings', 'post']) {
    for (const x of [-20, 20]) {
      starts.length = 0
      eventCue.play({ id, at: [x, 1, 0] })
      assert.ok(starts.length, id)
      for (const s of starts) assert.equal(Math.sign(pan(s.node)), Math.sign(x), id + ' ' + s.name)
    }
  }
})
