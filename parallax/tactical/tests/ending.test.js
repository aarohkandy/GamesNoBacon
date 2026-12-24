import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { createEnding, DOCK } from '../client/lamp-set.js'
import { freshSave } from '../client/campaign.js'
import { idleHand } from '../client/light-events.js'

function run(hands, { seconds = 240, osei = null } = {}) {
  const stage = new THREE.Scene(), said = []
  stage.fog = new THREE.FogExp2(0, .01)
  const ending = createEnding(stage, { save: { ...freshSave(), osei }, say: line => said.push(line.text) })
  const dt = 1 / 20, seen = []
  let s, t = 0
  for (; t < seconds && !s?.done; t += dt) {
    const { events = [], ...light } = hands(t, s?.phase)
    s = ending.update(dt, { events, light: { left: idleHand(), right: idleHand(), lean: 0, lostMs: 0, ...light } })
    if (seen.at(-1) !== s.phase) seen.push(s.phase)
  }
  ending.dispose()
  return { done: !!s.done, seen, said, t, stage, last: s }
}

const PHASES = ['arrive', 'behind', 'join', 'open', 'come', 'deck']
const up = { ...idleHand(), present: true }
const fist = { ...up, open: 0, charge: 1, joined: true }
const burst = t => ({ type: 'burst', hand: 'right', tier: 'small', aim: { yaw: 0, pitch: 0 }, charge: 1, t })
// Both fists for `hold` seconds at the lamp, then let go one way or the other.
function player(how, hold = 1.5) {
  let from = 0, at = 0
  return (t, phase) => {
    if (phase !== 'join' && phase !== 'open') return { left: up, right: up }
    from ||= t
    if (t < from + hold) return { left: fist, right: fist }
    at ||= t
    if (how === 'quick') return { left: up, right: up, events: t === at ? [burst(t)] : [] }
    const open = Math.min(1, (t - at) / 1.2)
    return { left: up, right: up, events: [{ type: 'give', hand: 'right', open, aim: up.aim, t }] }
  }
}

test('nobody touching anything: the lamp never lights itself, shows what it lacks, and only dims after minutes', () => {
  for (const hands of [() => ({ left: up, right: up }), () => ({ lostMs: 5000 })]) {
    const early = run(hands, { seconds: 60 }), late = run(hands, { seconds: 400 })
    assert.deepEqual(late.seen, ['arrive', 'behind', 'join'])
    assert.ok(!late.done)
    assert.equal(early.last.ghost, 'join')
    assert.equal(early.last.dim, 0)
    assert.ok(late.last.dim > .4 && late.last.dim < .7, late.last.dim)
  }
})

test('one fist, however long, is not two', () => {
  const result = run(() => ({ left: fist, right: up }), { seconds: 200 })
  assert.equal(result.seen.at(-1), 'join')
})

test('any letting go opens the lamp: quick is wide, slow is narrow, and both reach her deck', () => {
  for (const [how, choice] of [['quick', 'wide'], ['slow', 'narrow']]) for (const hold of [1.5, 8]) {
    const result = run(player(how, hold))
    assert.ok(result.done, how + ' stalled in ' + result.seen.at(-1))
    // (A quick letting go before the lamp is full goes straight from the hold to her coming.)
    assert.deepEqual(result.seen.filter(p => p !== 'open'), PHASES.filter(p => p !== 'open'))
    assert.equal(result.last.choice, choice, how + ' after ' + hold)
    // Everything the ending hid or changed is handed back.
    assert.equal(result.stage.children.length, 0)
    assert.equal(result.stage.background, null)
  }
})

test('a throw at the harbour is answered and never scolded', () => {
  let thrown = false
  const result = run((t, phase) => {
    if (phase !== 'join') return { left: up, right: up }
    const event = !thrown && t > 20 ? [burst(t)] : []
    thrown ||= t > 20
    return { left: up, right: up, events: event }
  }, { seconds: 30 })
  assert.ok(thrown)
  assert.equal(result.seen.at(-1), 'join')
  assert.ok(!result.said.some(line => /throw|fast/i.test(line)))
})

test('the helped stand in front, the rest of the town behind them, and the lights are the same whoever came', () => {
  const pier = (names, windows = 0) => {
    const stage = new THREE.Scene()
    stage.fog = new THREE.FogExp2(0, .01)
    const save = freshSave()
    for (const name of names) save.kept[name] = true
    if (windows) save.windows = save.windows.map(() => windows)
    const ending = createEnding(stage, { save, say: () => {} })
    let lights = 0, lit = 0, behind = 0
    stage.traverse(node => {
      const any = /** @type {any} */ (node)
      if (any.isPointLight && any.visible) { lights++; if (any.intensity > 0) lit++ }
      if (node.name === 'the great lamp / behind') behind = node.children.length
    })
    const who = ending.who, more = stage.getObjectByName('the great lamp / behind').children[0]?.geometry.attributes.position.count || 0
    ending.dispose()
    return { who, lights, lit, behind, more }
  }
  const all8 = Object.keys(freshSave().kept)
  const nobody = pier([]), two = pier(['marek', 'pia']), all = pier(all8), bright = pier(all8, 7)
  assert.deepEqual(nobody.who, [])
  assert.deepEqual(two.who, ['Pia', 'Marek'])
  assert.equal(all.who.length, 8)
  assert.deepEqual([two.lights, all.lights], [nobody.lights, nobody.lights])
  // Nobody there: one lamp still burns on the stones, and no crowd behind it.
  assert.deepEqual([two.lit - nobody.lit, all.lit - nobody.lit], [1, 4])
  assert.equal(nobody.behind, 0)
  assert.ok(bright.more > all.more * 2, `${bright.more} against ${all.more}`)
})

test('she comes home where you can see her: broadside off the pier head, all of her in the picture, met by both sides', () => {
  const stage = new THREE.Scene()
  stage.fog = new THREE.FogExp2(0, .01)
  const save = freshSave()
  for (const name of Object.keys(save.kept)) save.kept[name] = true
  const ending = createEnding(stage, { save, say: () => {} })
  const set = stage.getObjectByName('the great lamp'), ship = stage.getObjectByName('Morrow'), play = player('slow')
  const dt = 1 / 20, way = []
  let s, t = 0, since = 0
  const lit = () => { let n = 0; set.traverse(o => { if (/** @type {any} */ (o).isPointLight) n++ }); return n }
  let lamps = 0
  for (; since < 22.5; t += dt) {
    const { events = [], ...hands } = play(t, s?.phase)
    s = ending.update(dt, { events, light: { left: idleHand(), right: idleHand(), lean: 0, lostMs: 0, ...hands } })
    lamps ||= lit()
    if (s.phase === 'come') {
      since += dt
      if (Math.abs(since % 4) < dt) way.push(ship.position.z)
    }
    assert.ok(t < 200, 'never came: ' + s.phase)
  }
  // She moves, and only ever nearer.
  for (let i = 1; i < way.length; i++) assert.ok(way[i] >= way[i - 1] - 1e-6, way.join())
  assert.ok(way.at(-1) - way[0] > 40, way.join())
  // Broadside, at rest, clear of the pier.
  assert.ok(Math.abs(ship.position.x - DOCK.x) < .1 && Math.abs(ship.position.z - DOCK.z) < .1)
  assert.ok(Math.abs(Math.cos(ship.rotation.y)) < .01)
  // Stem and stern inside a 16:9 picture (72 degrees high), with room to spare.
  const half = Math.atan(Math.tan(36 * Math.PI / 180) * 16 / 9)
  ship.updateWorldMatrix(true, false)
  for (const end of [-11, 11]) {
    const at = ship.localToWorld(new THREE.Vector3(0, 0, end)).sub(new THREE.Vector3(s.pose.x, s.pose.y, s.pose.z))
    const off = Math.atan2(-at.x, -at.z) - s.pose.yaw
    assert.ok(Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) < half * .9, `${end}: ${off}`)
  }
  // Three of hers have come ashore (beyond the pier head, seen from her deck), the others stay at the rail.
  const aboard = ship.children.filter(o => o.name.startsWith('crew '))
  assert.equal(aboard.length, 8)
  assert.equal(aboard.filter(o => o.position.x > -7.2 - DOCK.z).length, 3) // the pier head is at z -7.2
  // No lamp came or went.
  assert.equal(lit(), lamps)
  ending.dispose()
})
