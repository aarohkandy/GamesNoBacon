// Needle Lane's wet sheets (plays/sheets.js): one palm (or button) blows a sheet aside, two are quicker, it stays when
// you let go, a hand lost for under a second still pushes, nobody pushing is helped and then the wind takes it.
import test from 'node:test'
import assert from 'node:assert/strict'
import { words } from '../client/hand-help.js'
import { WET, SHEETS } from '../client/places-art/needle-lane.js'
import { at, create } from '../client/plays/sheets.js'
import { drive } from './plays/sheets.js'
import { PLACES } from '../client/places.js'
import { playFor, keepsDeed } from '../client/plays/index.js'
import { idleHand } from '../client/light-events.js'
import { createMouseSource } from '../client/mouse-light.js'

const DT = 1 / 30
// (the off switch, SHEETS = false, leaves these out)
const on = SHEETS ? test : test.skip
function scene(sheet = 0, camera = false) {
  const said = [], joins = [], earned = [], met = [], carried = []
  const ctx = {
    camera, place: PLACES.find(p => p.id === 'needle-lane'), flash: {}, sound: {}, stage: null,
    join: on => joins.push(on), say: line => said.push(line.text), earn: text => earned.push(text), photo() {}, carried: () => carried.push(1),
    meet(name) { met.push(name); return { pose: {}, body: {}, move() {} } },
  }
  return { play: create(ctx, at[sheet]), said, joins, earned, met, carried }
}
// seconds of the same hands; returns how long until the situation ended, or null
function run(play, seconds, light) {
  for (let i = 1; i <= Math.round(seconds / DT); i++) if (play.update(DT, { light: light() })) return i * DT
  return null
}
const camera = (left, right) => () => ({
  left: { ...idleHand(), present: left !== null, open: left ?? 1 },
  right: { ...idleHand(), present: right !== null, open: right ?? 1 },
})
function buttons() {
  const target = new EventTarget()
  let now = 0
  const mouse = createMouseSource({ target, size: () => ({ w: 1600, h: 900 }), now: () => now })
  const press = (type, button) => target.dispatchEvent(Object.assign(new Event(type, { cancelable: true }), { button, clientX: 800, clientY: 450 }))
  return { press, light: () => mouse.update(DT, now += DT * 1000).light }
}

on('three stops of Needle Lane are sheets, and the foundry lamp stays at the end', () => {
  assert.equal(at.length, 3)
  for (const stop of [0, 1, 2]) assert.equal(playFor('needle-lane', stop)?.kind, 'sheets')
  assert.ok(keepsDeed('needle-lane'))
})

on('mouse: one button held blows it aside in under 5 s, and it stays where it was left', () => {
  const { play, joins } = scene(), { press, light } = buttons()
  assert.deepEqual(joins, [false])
  run(play, 2, light)
  assert.equal(play.p, 0, 'idle mouse hands push nothing')
  press('mousedown', 0)
  run(play, 1, light)
  press('mouseup', 0)
  run(play, 1.5, light)
  const left = play.p
  assert.ok(left > .2 && left < .9, 'part way: ' + left)
  run(play, 3, light)
  assert.equal(play.p, left, 'it stays')
  press('mousedown', 0)
  run(play, 4, light)
  assert.ok(play.landed, 'aside: ' + play.p)
})

on('camera: the cloth moves on the first frame of a palm; one palm is enough, two are quicker', () => {
  const fists = scene(0, true)
  run(fists.play, 4, camera(0, 0))
  assert.equal(fists.play.p, 0)
  const early = scene(0, true)
  run(early.play, 1, camera(null, null))
  early.play.update(DT, { light: camera(1, null)() })
  assert.ok(early.play.p > .02, 'at once: ' + early.play.p)
  const took = light => { const { play } = scene(0, true); run(play, 1, camera(null, null)); let t = 0; while (!play.landed && t < 9) { play.update(DT, { light: light() }); t += DT } return t }
  const one = took(camera(1, null)), two = took(camera(.9, .9))
  assert.ok(one < 4 && two < one, `one ${one}, two ${two}`)
})

on('every sheet: somebody behind, one line, and it is over within 12 s of a held palm', () => {
  for (const [sheet, who] of [[0, 1], [1, 3], [2, 1]]) {
    const { play, said, joins, met, earned } = scene(sheet, true)
    assert.equal(play.goal(), words('sheet', true))
    assert.ok(play.filter({ type: 'shield' }) && play.filter({ type: 'burst' }))
    assert.equal(met.length, who)
    assert.ok(run(play, 12, camera(.9, null)))
    assert.equal(said.length, sheet === 1 ? 0 : 1)
    assert.equal(earned.length, sheet === 2 ? 1 : 0)
    assert.equal(joins.at(-1), true)
  }
})

on('camera: a hand lost for half a second goes on pushing', () => {
  const { play } = scene(0, true)
  run(play, 1.6, camera(1, null))
  const before = play.p
  run(play, .5, camera(null, null))
  assert.ok(play.p > before + .08, `${before} -> ${play.p}`)
})

on('nobody pushing: it asks at 12 s, goes by itself from 25 s, and is over within 36 s', () => {
  const { play, carried } = scene(0, true), none = camera(null, null)
  run(play, 12.5, none)
  assert.equal(play.goal(), words('sheetHelp', true))
  run(play, 12, none)
  assert.ok(play.p < .3, 'not yet: ' + play.p)
  run(play, 5, none)
  assert.ok(play.landed && carried.length, 'by itself')
  assert.ok(run(play, 30, none) !== null)
})

on('the headless player holds toward each sheet', () => {
  for (const [stop, { middle }] of WET.entries()) {
    const { at: aim, shield } = drive({ stop })
    assert.ok(shield && Math.hypot(aim.x - middle.x, aim.z - middle.z) < .1, `sheet ${stop + 1}`)
  }
})
