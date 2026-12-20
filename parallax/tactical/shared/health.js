import { RULES } from './rules.js'

export function takeHit(target, base, head, now) {
  const damage = Math.min(RULES.maxHit, Math.round(base * (head ? 1.4 : 1)))
  if (target.hp === RULES.maxHealth) target.woundedAt = now

  // Five opponents can connect on one server tick. Give a human player a
  // single reaction window from full health, shared across all attackers.
  const elapsed = now - target.woundedAt
  const remaining = target.bot ? 0 : Math.max(0, 1 - elapsed / RULES.reactionSeconds)
  const floor = Math.ceil((RULES.maxHealth - RULES.maxHit) * remaining - 1e-8)
  const shield = Math.min(target.armor, Math.ceil(damage * 28 / 100))
  const impact = Math.min(damage - shield, Math.max(0, target.hp - floor))
  if (impact > 0) target.armor -= shield
  target.hp -= impact
  target.hitsTaken++
  target.lastHurt = now
  target.healing = 0
}

// Only human players recover. Preserve whole hit points in network snapshots
// and carry the fractional part between ticks, even at different host rates.
export function recoverHealth(player, now, dt) {
  if (player.hp >= RULES.maxHealth || !player.hitsTaken) return
  const active = now - player.lastHurt - RULES.recoveryDelay
  if (active <= 0) return
  player.healing += RULES.recoveryRate * Math.min(active, dt)
  const amount = Math.floor(player.healing + 1e-8)
  player.healing -= amount
  player.hp = Math.min(RULES.maxHealth, player.hp + amount)
  if (player.hp === RULES.maxHealth) {
    player.hitsTaken = 0
    player.healing = 0
    player.attackers = {}
  }
}
