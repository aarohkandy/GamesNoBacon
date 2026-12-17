import { test } from 'node:test'
import assert from 'node:assert/strict'
import { beginAudit, noteAim, noteGoal, noteMovement, noteShot, finishAudit, auditTotals } from '../audit.mjs'
import { parseOptions, schedule } from '../tournament.mjs'
import { activateMap, spawns, nav } from '../../../crosswind/shared/arena.js'
import { visible } from '../../../crosswind/shared/physics.js'

function match() {
  const p = {id:1, team:'a', x:0, y:0, z:0, alive:true, yaw:0}
  const foe = {...p,id:2, team:'b'}
  const g = {players:[p,foe], seed:123, round:2, ticks:1, time:0}
  const r = beginAudit(g)
  return { p, foe, g, r }
}

test('Blackwater schedule keeps distinct map identity', () => {
  const games = schedule(parseOptions(['--map','storm']))
  assert.ok(games.every(g => g.map === 'storm'))
})

test('movement probe ignores holding, interaction, and steady movement', () => {
  const { g, p, r } = match()
  for (let i = 0; i < 20; i++) {
    g.time = i
    g.ticks++
    if (i > 12) p.x++
    noteMovement(g, p, { forward:i > 6 ? 1 : 0, strafe:0, interact:i <= 12 })
  }
  assert.equal(r.stuck, 0)
  assert.equal(r.stranded, 0)
})

test('repeat stalls count once per player and distinguish goal failures', () => {
  const { g, p, r } = match()
  for (let i = 0; i < 16; i++) {
    g.time = i
    g.ticks++
    if (i === 5) p.x += 1
    if (i > 9) noteGoal(g,p,{goal:{x:5,z:5}},null)
    noteMovement(g,p,{forward:i <= 9 ? 1 : 0,strafe:0})
  }
  assert.equal(r.stuck, 1)
  assert.equal(r.stranded, 1)
  assert.equal(r.worst.seconds, 5)
  assert.equal(r.worst.seed, 123)
})

test('visibility checks distinguish a stale miss from a hit through solid cover', () => {
  const { g, p, foe, r } = match()
  activateMap('cape')
  Object.assign(p,spawns.a[0])
  Object.assign(foe,nav.find(n => !visible(p.x,p.z,n.x,n.z)))
  const focus = {id:foe.id,height:1.55,time:0}
  const impact = {x:foe.x,z:foe.z,y:1.55}
  g.time = .35
  noteAim(g,p,focus,foe)
  noteShot(g,p,{...impact,hit:null})
  assert.equal(r.through,0)
  assert.equal(r.old,1)
  assert.equal(r.noSight,1)
  assert.equal(r.badAim,1)
  noteShot(g,p,{...impact,hit:foe})
  assert.equal(r.through,1)
  g.ticks++
  assert.throws(() => noteShot(g,p,impact), /same-tick/)
})

test('tram activation, arrivals and audit totals agree with event counts', () => {
  const {g,r} = match()
  g.tram = {activatedBy:2,transition:1,moving:false}
  assert.throws(() => finishAudit(g,{a:{shots:1},b:{shots:0}},r),/mismatch/)
  const audit = finishAudit(g,{a:{shots:0},b:{shots:0}},r)
  assert.equal(audit.tramA,0)
  assert.equal(audit.tramB,1)
  assert.equal(audit.arrived,1)
  const all = auditTotals([{audit},{audit}])
  assert.equal(all.arrived,2)
})
