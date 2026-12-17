import assert from 'node:assert/strict'
import test from 'node:test'
import { Scene, Vector3 } from 'three'
import { createEffects } from '../client/effects.js'
import { impactSurface } from '../client/impact.js'
import { activateMap, mapId } from '../shared/arena.js'
import { createGame, step } from '../shared/game.js'
import { traceShot } from '../shared/physics.js'

// Use the actual tagger, spread, collision and effect batch. Only the relay's
// 2D canvas is stubbed. All coordinates start at the standing player's feet.
function fixture(t) {
  const previous = mapId, doc = globalThis.document
  globalThis.document = {
    createElement: () => ({ getContext: () => ({
      createRadialGradient: () => ({ addColorStop() {} }), fillRect() {}
    }) })
  }
  const scene = new Scene()
  const effects = createEffects(scene)
  const mesh = scene.getObjectByName('Match effects').children.find(m => m.geometry?.isInstancedBufferGeometry)
  t.after(() => {
    effects.dispose()
    activateMap(previous)
    if (doc === undefined) delete globalThis.document
    else globalThis.document = doc
  })
  let round = 0
  return function fire(x, z, yaw, pitch, targetZ = null) {
    const game = createGame({ map: 'ridge', seed: 101 })
    const me = game.players[0], opponent = game.players[5]
    Object.assign(game, { phase: 'live', round: ++round, remaining: 90, time: 20, events: [] })
    for (const p of game.players) { p.bot = false; p.hidden = p !== me }
    Object.assign(me, { x, z, yaw, pitch })
    if (targetZ != null) Object.assign(opponent, { x, z: targetZ, yaw: Math.PI, hidden: false })
    effects.update(game, me, 1/60)
    step(game, new Map([[me.id, { seq: 1, fire: true, yaw, pitch }]]))
    const event = game.events.find(e => e.type === 'shot')
    assert.equal(event.y, 1.55)
    assert.equal(me.ammo, 13)
    effects.shot(event, true)
    function advance(n) {
      for (let i = 0; i < n; i++) effects.update(game, me, 1/60)
      const { originWidth, endKind, tint } = mesh.geometry.attributes
      return Array.from({ length: mesh.geometry.instanceCount }, (_, i) => ({
        kind: endKind.getW(i), size: originWidth.getW(i),
        x: originWidth.getX(i), y: originWidth.getY(i), z: originWidth.getZ(i),
        r: tint.getX(i), g: tint.getY(i), b: tint.getZ(i)
      }))
    }
    return { event, opponent, effects, advance }
  }
}

test('standing shots lift white powder from snow and leave the covered gallery deck clear of it', t => {
  const fire = fixture(t)
  const snow = fire(-2.85, 26.8, .16, -.445)
  assert.ok(Math.abs(snow.event.ty) < 1e-6)
  const burst = snow.advance(7)
  assert.equal(burst.length, 7)
  const puffs = burst.filter(p => p.kind === 2)
  assert.equal(puffs.length, 4)
  assert.ok(puffs.every(p => p.b >= p.g && p.g >= p.r && p.y > .03))
  assert.equal(burst.filter(p => p.kind === 3).length, 1)
  const deck = fire(20.8, -10.42, .075, -.81)
  assert.ok(Math.abs(deck.event.ty) < 1e-6)
  assert.equal(deck.advance(7).filter(p => p.kind === 2 && p.b > .6).length, 0)
})

test('timber ejects short tan splinters and a covered enamel case throws a single brief glint', t => {
  const fire = fixture(t)
  const timber = fire(20.8, -10.42, .075, -.208)
  assert.ok(Math.abs(timber.event.tz + 13.45) < 1e-6)
  const wood = timber.advance(7)
  assert.equal(wood.length, 7)
  const slivers = wood.filter(p => p.kind === 4)
  assert.equal(slivers.length, 5)
  assert.ok(slivers.every(p => p.r > p.g && p.g > p.b && p.z > timber.event.tz && p.size < .015))
  const painted = fire(25.96, -2.9, .593, -.094)
  assert.ok(Math.abs(painted.event.tz + 5.45) < 1e-6)
  const chips = painted.advance(6)
  assert.equal(chips.length, 7)
  assert.equal(chips.filter(p => p.kind === 5).length, 5)
  assert.equal(chips.filter(p => p.kind === 1).length, 1)
  assert.equal(painted.advance(4).filter(p => p.kind === 1).length, 0)
  assert.deepEqual(painted.advance(30).map(p => p.kind), [3])
})

test('cover blocks the opponent, while a nearer player keeps the original hit and head feedback', t => {
  const fire = fixture(t)
  const behind = fire(24.4, -2.1, 0, 0, -9.75)
  assert.equal(behind.event.hit, null)
  assert.equal(behind.opponent.hp, 100)
  assert.equal(behind.advance(7).filter(p => p.kind === 5).length, 5)
  for (const [pitch, head, count] of [[-.17, false, 12], [0, true, 18]]) {
    const hit = fire(24.4, -2.1, 0, pitch, -4.3)
    assert.equal(hit.event.hit, hit.opponent.id)
    assert.equal(hit.event.head, head)
    const burst = hit.advance(7)
    assert.equal(burst.length, count)
    assert.ok(burst.every(p => p.kind === 0 || p.kind === 2))
    assert.ok(burst.every(p => p.r > p.g && p.g > p.b))
  }
  assert.equal(fire(-3, 29, 0, 1.31).advance(12).length, 0)
})

test('Frostline distinguishes outdoor powder caps, indoor lids, wall height and glass at the endpoint', t => {
  const before = mapId
  t.after(() => activateMap(before))
  activateMap('ridge')
  function trace(x, z, yaw, pitch) {
    const end = traceShot({ x, z, yaw, pitch }, [])
    return impactSurface(end, new Vector3(end.x - x, end.y - 1.55, end.z - z).normalize())
  }
  const lid = trace(14, 27, 0, -.065)
  assert.equal(lid.material, 'snow')
  assert.ok(lid.offset > .034)
  assert.equal(trace(14, 27.6, 0, -.2).material, 'timber')
  assert.equal(trace(22.6, -4.1, 0, -.28).material, 'enamel')
  assert.equal(trace(22.6, -4.1, 0, -.96).material, null)
  const toe = trace(24.4, -2.1, 0, -Math.atan(1.54 / 3.35))
  assert.equal(toe.material, 'enamel')
  assert.deepEqual(toe.normal.toArray(), [0, 0, 1])
  const lodge = (z, pitch) => trace(-8.7, z, Math.PI / 2, pitch).material
  assert.equal(lodge(22.37, .49), 'timber')
  assert.equal(lodge(22.37, 0), null, 'metal hatch')
  assert.equal(lodge(22.37, -.3), null, 'stone base')
  assert.equal(lodge(19.14, 0), null, 'glazed bay')
  assert.equal(lodge(20.74, 0), 'timber', 'upright between bays')
  for (const map of ['storm', 'cape']) {
    activateMap(map)
    assert.equal(trace(0, 28, 0, -1).material, null)
  }
})

test('repeated impacts stay inside the original particle, mark and quad budgets', t => {
  const { effects, event, advance } = fixture(t)(20.8, -10.42, .075, -.208)
  for (let i = 1; i < 80; i++) effects.shot(event, false)
  advance(2)
  for (let i = 0; i < 80; i++) effects.shot(event, false)
  const peak = advance(2)
  assert.equal(peak.filter(p => p.kind === 2 || p.kind === 4).length, 720)
  assert.ok(peak.length <= 1024)
  assert.equal(advance(1).filter(p => p.kind === 3).length, 100)
})
