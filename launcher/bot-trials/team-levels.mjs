import { botInput as decide } from '../../crosswind/shared/bots.js'
export * from '../../crosswind/shared/bots.js'

// In production, level is shared by everyone. Only paired experiments opt
// into this override, scoped to one decision with the original state object.
const opponents = new WeakMap()

export function assignSides(game, trial) {
  const visits = { a: 0, b: 0 }
  opponents.set(game, { trial, visits })
  return visits
}

export function botInput(game, p, dt) {
  const override = opponents.get(game)
  if (!override) return decide(game, p, dt)
  const level = game.level
  try {
    override.visits[p.team]++
    game.level = override.trial[p.team]
    return decide(game, p, dt)
  } finally {
    game.level = level
  }
}
