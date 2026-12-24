import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { createCrew, FIRST_FOE } from '../client/crew.js'
import { flightTime } from '../client/flash.js'
import { clearPath } from '../shared/physics.js'

// Down the ridge spawn street: the player at z=30, the crew up the road.
const player = { x: -3, y: 1.55, z: 30 }
const origin = new THREE.Vector3(player.x, player.y, player.z)
const at = (x, z, y = 1.2) => new THREE.Vector3(x, y, z).sub(origin).normalize()
const lights = { spark: { cone: 18, range: 10 }, lance: { cone: 8, range: 28 }, big: { cone: 45, range: 18 } }
const shoot = (crew, tier, x, z) => crew.burst({ origin, dir: at(x, z), tier, ...lights[tier] })

function run(crew, seconds, options = {}) {
  const events = []
  for (let t = 0; t < seconds; t += 1 / 30) events.push(...crew.update(1 / 30, { player, ...options }))
  return events
}
function one(type, z = 22) {
  const crew = createCrew(new THREE.Scene())
  crew.update(0, { player })
  crew.spawn(type, -3, z)
  return crew
}
const count = (events, type) => events.filter(e => e.type === type).length

test('the street used here is open', () => assert.ok(clearPath(-3, 31, -3, 16, .3)))

test('prybar: walks up, winds up 1.2 s with a sound, strikes; any spark stops him, light beside him does not', () => {
  const crew = one('prybar')
  const events = run(crew, 9)
  const windup = events.findIndex(e => e.name === 'windup'), hit = events.findIndex(e => e.type === 'hit')
  assert.ok(windup >= 0 && hit > windup, 'windup comes before the blow')
  crew.burst({ origin, dir: new THREE.Vector3(1, 0, 0), tier: 'spark', ...lights.spark })
  assert.equal(crew.alive(), 1)
  assert.equal(shoot(crew, 'spark', -3, crew.members()[0].z), 1)
  assert.equal(crew.alive(), 0)
  assert.equal(count(run(crew, 3), 'hit'), 0)
  run(crew, 3)
  assert.equal(crew.members().length, 1, 'stays, sitting with their light')
})

test('the windup is readable: at least 1.2 s from its sound to the blow, longer for camera play', () => {
  for (const [slow, least] of [[false, 1.2], [true, 1.5]]) {
    const crew = one('prybar', 28.7)
    let start, t = 0
    for (; t < 5; t += 1 / 60) {
      const events = crew.update(1 / 60, { player, slow })
      if (events.some(e => e.name === 'windup')) start = t
      if (events.some(e => e.type === 'hit')) break
    }
    assert.ok(t - start >= least - .03, `${t - start}`)
  }
})

test('only those on the way to you hurry: not at the windup, not once stopped', () => {
  const crew = one('prybar')
  const [m] = crew.members()
  for (let i = 0; i < 300 && !m.speed; i++) run(crew, 1 / 30)
  assert.ok(m.speed > 0 && m.pose.hurry)
  shoot(crew, 'spark', m.x, m.z)
  run(crew, .5)
  assert.equal(m.pose.hurry, false)
})

test('visor: a spark rings off the mask, a lance stops him', () => {
  const crew = one('visor')
  assert.equal(shoot(crew, 'spark', -3, 22), 0)
  assert.ok(run(crew, flightTime(8) + .1).some(e => e.name === 'ring'), 'it rings when the light gets there')
  assert.equal(shoot(crew, 'lance', -3, crew.members()[0].z), 1)
})

test('thrower: stands off and lobs; spark is too short, a lance stops her', () => {
  const crew = one('thrower', 18)
  assert.equal(shoot(crew, 'spark', -3, 18), 0)
  const events = run(crew, 8)
  assert.ok(count(events, 'lamp-hit') >= 1)
  assert.equal(count(events, 'hit'), 0)
  assert.equal(crew.members()[0].z, 18)
  assert.equal(shoot(crew, 'lance', -3, 18), 1)
})

// Run until a lamp is `left` seconds from the player and hand back the direction to it.
function lampAt(left) {
  const crew = one('thrower', 18)
  for (let t = 0; t < 8; t += 1 / 120) {
    crew.update(1 / 120, { player })
    const lamp = crew.lamps.flying()[0]
    if (lamp && lamp.seconds - lamp.t <= left) return { crew, dir: lamp.group.position.clone().sub(origin).normalize() }
  }
  assert.fail('nothing thrown')
}

test('catch: early misses, inside the window takes it, a wrong aim or a late hand does not', () => {
  let { crew, dir } = lampAt(.7)
  assert.equal(crew.tryCatch(dir), false)
  ;({ crew, dir } = lampAt(.2))
  assert.equal(crew.tryCatch(new THREE.Vector3(1, 0, 0)), false)
  assert.equal(crew.tryCatch(dir), true)
  const events = run(crew, .5)
  assert.equal(count(events, 'catch'), 1)
  assert.equal(count(events, 'lamp-hit'), 0)
  ;({ crew, dir } = lampAt(.01))
  run(crew, .05)
  assert.equal(crew.tryCatch(dir), false)
  ;({ crew, dir } = lampAt(.38))
  assert.equal(crew.tryCatch(dir), false, 'mouse window is .3 s')
  assert.equal(crew.tryCatch(dir, .4), true, 'camera window is .4 s')
})

test('shield facing the thrower blocks the lamp, facing away does not', () => {
  for (const [dir, blocked] of [[at(-3, 18), 1], [new THREE.Vector3(0, 0, 1), 0]]) {
    const { crew } = lampAt(.3)
    crew.shield(true, dir)
    const events = run(crew, .5)
    assert.equal(count(events, 'blocked'), blocked)
    assert.equal(count(events, 'lamp-hit'), 1 - blocked)
  }
})

test('stripped: quick, heard, and stopped by any light that reaches him', () => {
  const crew = one('stripped', 16)
  const events = run(crew, 4.5)
  assert.ok(events.filter(e => e.name === 'step').length > 4)
  assert.ok(crew.members()[0].z > 20)
  assert.equal(shoot(crew, 'spark', 3, 24), 0, 'aimed beside him')
  assert.equal(shoot(crew, 'spark', -3, crew.members()[0].z), 1)
})

test('frightened: a burst scares and costs, a slow gift leaves them lit', () => {
  let crew = one('frightened')
  assert.equal(crew.alive(), 0, 'not an enemy')
  shoot(crew, 'spark', -3, 22)
  assert.equal(count(crew.update(0, { player }), 'scared'), 1)
  crew = one('frightened')
  const aim = { origin, dir: at(-3, 22) }
  assert.equal(crew.receiver(aim.origin, aim.dir), true)
  assert.equal(crew.give(aim, .5), true)
  assert.equal(crew.give(aim, 1), true)
  assert.equal(count(crew.update(0, { player }), 'lit'), 1)
  assert.equal(shoot(crew, 'spark', -3, 22), 0)
})

test('never more than four up, two winding up, and windups .8 s apart', () => {
  const crew = createCrew(new THREE.Scene())
  crew.update(0, { player })
  for (let i = 0; i < 6; i++) crew.spawn('prybar', -5 + i, 26)
  assert.equal(crew.members().length, 4)
  assert.equal(crew.alive(), 6)
  const starts = []
  for (let t = 0; t < 12; t += 1 / 30) {
    for (const e of crew.update(1 / 30, { player })) if (e.name === 'windup') starts.push(t)
    assert.ok(crew.members().filter(m => m.state === 'windup').length <= 2)
  }
  assert.ok(starts.length > 3)
  for (let i = 1; i < starts.length; i++) assert.ok(starts[i] - starts[i - 1] >= .79)
  crew.reset()
  assert.equal(crew.alive(), 0)
})

test('a stopped neighbour staggers back, shuts their eyes, then looks up at you before fading', () => {
  const crew = one('prybar', 22)
  shoot(crew, 'spark', -3, 22)
  const m = crew.members()[0]
  run(crew, .8)
  assert.ok(m.z < 21.8, 'stepped back from the light: ' + m.z)
  assert.equal(m.body.expression.blink, 1)
  run(crew, 2.6)
  assert.equal(m.body.expression.blink, 0)
})

test('three under one tarpaulin: the big burst at once, reaching across the whole sheet, or three good shots', () => {
  const sheet = one('line', 22)
  assert.equal(shoot(sheet, 'spark', -3, 22), 0)
  assert.equal(shoot(sheet, 'lance', -3, 22), 0)
  assert.equal(shoot(sheet, 'lance', -3, 22), 0)
  assert.equal(shoot(sheet, 'lance', -3, 22), 1)
  const crew = one('line', 22)
  assert.equal(shoot(crew, 'spark', -3, 22), 0)
  assert.equal(shoot(crew, 'lance', -3, 22), 0)
  assert.equal(crew.burst({ origin, dir: at(-1.9, 22), cone: 2, range: 28, tier: 'big' }), 1)
})

test('a burst throws them back off their heels, and never into the one behind', () => {
  const crew = one('prybar', 24)
  shoot(crew, 'spark', -3, 24)
  run(crew, 1)
  assert.ok(crew.members()[0].z < 23.5, 'thrown back: ' + crew.members()[0].z)
  const two = one('prybar', 24)
  two.spawn('frightened', -3, 23.3)
  two.burst({ origin, dir: at(-3, 24), cone: 1, range: 28, tier: 'lance' })
  run(two, 1)
  const [a, b] = two.members()
  assert.ok(Math.abs(a.z - b.z) > .5, `${a.z} ${b.z}`)
})

// What a situation may ask of the crew (plays/*.js).
test('a chosen look, and a throw that goes where it is told', () => {
  const crew = createCrew(new THREE.Scene())
  crew.update(0, { player })
  crew.spawn('frightened', 3, 22, { look: 'child' })
  const id = crew.spawn('thrower', -3, 10)
  assert.equal(crew.members()[0].look, 'child')
  assert.equal(crew.tune(id, { aim: [-6, 2.2, 10], tag: 'glass', untouchable: true }), true)
  assert.equal(shoot(crew, 'lance', -3, 10), 0, 'light passes them')
  let lamp
  for (let t = 0; t < 8 && !lamp; t += 1 / 60) { crew.update(1 / 60, { player }); lamp = crew.lamps.flying()[0] }
  assert.equal(lamp.tag, 'glass')
  assert.deepEqual(lamp.to.toArray(), [-6, 2.2, 10])
  assert.equal(crew.members()[1].z, 10, 'keeps their ground though out of reach of you')
})

test('glass: only a palm within 14 degrees of the thrower stops the lamp', () => {
  // The thrower stands dead ahead (-z); the palm is turned by `deg` from that bearing.
  for (const [deg, type] of [[0, 'blocked'], [10, 'blocked'], [20, 'glass'], [null, 'glass']]) {
    const crew = createCrew(new THREE.Scene())
    crew.update(0, { player })
    crew.tune(crew.spawn('thrower', -3, 18), { aim: [-6, 2.2, 20], tag: 'glass' })
    if (deg !== null) {
      const a = deg * Math.PI / 180
      crew.shield(true, new THREE.Vector3(Math.sin(a), .3, -Math.cos(a)))
    }
    const events = run(crew, 6).filter(e => e.type === 'blocked' || e.type === 'glass' || e.type === 'lamp-hit')
    assert.ok(events.length, 'one arrived')
    assert.equal(events[0].type, type, String(deg))
  }
})

test('lure: walks only while called, at the speed asked; ember kneels them with a coal', () => {
  const crew = one('frightened')
  const [m] = crew.members()
  for (let i = 0; i < 60; i++) { crew.lure(m.id, player.x, player.z, .8); crew.update(1 / 30, { player }) }
  assert.equal(m.state, 'lured')
  assert.ok(Math.abs(m.z - 23.6) < .15, String(m.z))
  assert.ok(m.speed > .7)
  const z = m.z
  run(crew, 1)
  assert.equal(m.z, z)
  assert.equal(m.state, 'walk')
  assert.equal(crew.ember(m.id), true)
  assert.equal(count(crew.update(0, { player }), 'lit'), 1)
  assert.equal(m.state, 'lit')
  run(crew, 2)
  assert.ok(m.coal && m.coal.visible)
  assert.ok(m.pose.drop > .6, 'sat down')
  assert.equal(crew.ember(m.id), false)
})

test('a lured one who is scared gets up again after four seconds', () => {
  const crew = one('frightened')
  const [m] = crew.members()
  crew.lure(m.id, player.x, player.z, .8)
  crew.update(1 / 30, { player })
  shoot(crew, 'spark', -3, m.z)
  assert.equal(m.state, 'hidden')
  run(crew, 3.5)
  assert.equal(m.state, 'hidden')
  run(crew, 2)
  assert.equal(crew.members().length, 1, 'not tidied away')
  assert.equal(m.state, 'walk')
})

test('they are busy when they arrive, notice one after another, and only then come', () => {
  const crew = createCrew(new THREE.Scene())
  crew.update(0, { player })
  for (const x of [-5, -3, -1]) crew.spawn('prybar', x, 18)
  const from = crew.members().map(m => m.z), seen = []
  for (let t = 0; t < 7; t += 1 / 30) {
    crew.update(1 / 30, { player })
    crew.members().forEach((m, i) => { if (!m.act && seen[i] === undefined) seen[i] = t })
    crew.members().forEach((m, i) => { if (m.act) assert.equal(m.z, from[i], 'busy people stay put') })
  }
  assert.equal(seen.filter(t => t !== undefined).length, 3)
  assert.equal(new Set(seen.map(t => t.toFixed(1))).size, 3, seen.join(' '))
})

test('nobody stands nearer than a metre and a half to the eye', () => {
  const crew = one('frightened')
  const [m] = crew.members()
  for (let i = 0; i < 400; i++) { crew.lure(m.id, player.x, player.z, 2); crew.update(1 / 30, { player }) }
  assert.ok(Math.hypot(m.x - player.x, m.z - player.z) >= 1.49)
})

test('the blow lands when the thrown light does, and the crew says where it has to fly', () => {
  const flights = [], crew = createCrew(new THREE.Scene(), { flight: (...at) => flights.push(at) })
  crew.update(0, { player })
  crew.spawn('prybar', -3, 21)
  assert.equal(shoot(crew, 'spark', -3, 21), 1)
  assert.deepEqual(flights, [[-3, 1.2, 21]])
  assert.equal(count(run(crew, flightTime(9) - .05), 'struck'), 0)
  assert.equal(count(run(crew, .15), 'struck'), 1)
})

test('whoever comes against you carries a cold lamp that dies under your light; a friend never has one', () => {
  const crew = createCrew(new THREE.Scene())
  crew.update(0, { player })
  crew.spawn('prybar', -3, 21)
  crew.spawn('frightened', -2, 20)
  const [foe, friend] = crew.members()
  assert.ok(foe.cold && !friend.cold)
  const glows = () => foe.cold.children.some(part => part.material.emissiveIntensity > 1)
  run(crew, .2)
  assert.ok(glows())
  shoot(crew, 'spark', -3, 21)
  assert.ok(glows(), 'still lit while the light is on its way')
  run(crew, 1)
  assert.ok(!glows())
})

test('the first foe of each place is somebody else, and the same one after a restart', () => {
  const crew = createCrew(new THREE.Scene())
  const who = Object.entries(FIRST_FOE).map(([place, name]) => {
    crew.open(place)
    crew.reset()
    crew.spawn('frightened', 3, -3)
    crew.spawn('prybar', 0, -6)
    crew.spawn('prybar', 1, -6)
    const [, first, second] = crew.members()
    assert.equal(first.body.who, name, place)
    assert.notEqual(second.body.who, name, place)
    crew.reset()
    return name
  })
  assert.equal(new Set(who).size, who.length)
})
