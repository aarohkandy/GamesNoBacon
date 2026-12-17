import { eyeHeight, visible } from '../../crosswind/shared/physics.js'

// All probes are read-only. Store transient observations apart from game state.
const rounds = new WeakMap()
const actors = new WeakMap()
const aim = new WeakMap()
const goals = new WeakMap()

export function beginAudit(g) {
  const round = { shots: 0, staleTarget: 0, noSight: 0, old: 0, badAim: 0,
    through: 0, stuck: 0, stranded: 0, upper: 0, tramA: 0, tramB: 0, arrived: 0 }
  rounds.set(g, round)
  for (const p of g.players) actors.set(p, {})
  return round
}

export function noteGoal(g, p, b, waypoint) {
  if (!waypoint && !b.focus && !b.flank && b.goal &&
      Math.hypot(b.goal.x - p.x, b.goal.z - p.z) > 3) goals.set(p, g.ticks)
}

export function noteMovement(g, p, u) {
  const round = rounds.get(g), actor = actors.get(p)
  if (p.y > 2.4 && !actor.up) {
    actor.up = true
    round.upper++
  }
  const attempts = !u.interact && Math.abs(u.forward) + Math.abs(u.strafe) > .25
  const gap = !u.interact && goals.get(p) === g.ticks && !attempts
  const type = attempts ? 'stuck' : gap ? 'stranded' : null
  if (!type) {
    actor.type = null
    return
  }
  if (type !== actor.type || (actor.x - p.x) ** 2 + (actor.z - p.z) ** 2 > .6 ** 2) {
    actor.x = p.x
    actor.z = p.z
    actor.since = g.time
    actor.type = type
  }
  const elapsed = g.time - actor.since
  if (elapsed >= 3 && !actor[type]) {
    actor[type] = true
    round[type]++
  }
  if (elapsed >= 3 && elapsed > (round.worst?.seconds ?? 0)) {
    round.worst = { seconds: Math.round(elapsed * 10) / 10, type, seed: g.seed,
      round: g.round, bot: p.id, x: +p.x.toFixed(1), z: +p.z.toFixed(1) }
  }
}

// At decision time, sample the *actual* target, separately from its predicted
// location. Broaden beyond eye center to reduce false positives around edges.
function exposed(shooter, foe) {
  if (!foe?.alive || foe.team === shooter.team) return false
  const y = shooter.y + eyeHeight(shooter)
  const head = foe.y + eyeHeight(foe)
  const clear = (x, z, h) => visible(shooter.x, shooter.z, x, z, y, h)
  if (clear(foe.x, foe.z, head) || clear(foe.x, foe.z, head - .31)) return true
  const theta = Math.atan2(foe.z - shooter.z, foe.x - shooter.x)
  const dx = Math.sin(theta) * .25, dz = -Math.cos(theta) * .25
  for (const h of [head - .32, foe.y + .38]) {
    if (clear(foe.x + dx, foe.z + dz, h) || clear(foe.x - dx, foe.z - dz, h)) return true
  }
  const lean = foe.crouch ? .17 : .065
  return clear(foe.x - Math.sin(foe.yaw) * lean, foe.z - Math.cos(foe.yaw) * lean, head + .19)
}

export function noteAim(g, p, focus, tracked) {
  const foe = g.players.find(q => q.id === focus.id)
  const staleTarget = !exposed(p, foe)
  aim.set(p, {
    tick: g.ticks, staleTarget, age: g.time - focus.time,
    noSight: staleTarget && !g.players.some(q => exposed(p, q)),
    clear: visible(p.x, p.z, tracked.x, tracked.z, p.y + eyeHeight(p), focus.height)
  })
}

export function noteShot(g, p, result) {
  const round = rounds.get(g)
  const choice = aim.get(p)
  if (choice?.tick !== g.ticks) throw new Error('Shot lacks a same-tick decision sample')
  round.shots++
  if (!choice.clear) round.badAim++
  if (choice.staleTarget) round.staleTarget++
  if (choice.noSight) {
    round.noSight++
    if (choice.age > .3) round.old++
  }
  // A missed shot may hit a wall legitimately. Only check the impact segment
  // for events where the native game credited an actual player hit.
  if (result.hit && !visible(p.x, p.z, result.x, result.z, p.y + eyeHeight(p), result.y)) {
    round.through++
  }
}

export function finishAudit(g, stats, round) {
  if (round.shots !== stats.a.shots + stats.b.shots) throw new Error('Shot audit mismatch')
  if (g.tram?.activatedBy) {
    const p = g.players.find(p => p.id === g.tram.activatedBy)
    if (!p) throw new Error('Unknown tram operator')
    round[p.team === 'a' ? 'tramA' : 'tramB'] = 1
    if (g.tram.transition === 1 && !g.tram.moving) round.arrived = 1
  }
  return round
}

export function auditTotals(rows) {
  const total = {}
  for (const { audit } of rows) {
    if (!audit) throw new Error('Missing round audit')
    for (const [key, value] of Object.entries(audit)) {
      if (key !== 'worst') total[key] = (total[key] ?? 0) + value
      else if (value.seconds > (total.worst?.seconds ?? 0)) total.worst = value
    }
  }
  return total
}
