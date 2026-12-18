import { activateMap } from './arena.js'
import { GEAR } from './gear.js'
import { eyeHeight, visible } from './physics.js'

export const POWER_HOLD = 1.2
export const POWER_DURATION = 20

// x,z mark the painted floor target. The switches sit on the west-facing
// walls, with their front panels just outside the architectural details.
export const powerSites = {
  quad: {
    name: 'Pavilion generator', effect:'charge', x:37.6, z:-3, radius:6,
    console: { x:39.209, y:1.38, z:-3, yaw:-Math.PI/2 }
  },
  cape: {
    name: 'Hull Rail lift', effect: 'lift', x: -32.2, z: 10.9, radius: 1.52,
    console: { x: -30.795, y: 1.38, z: 10.9, yaw: -Math.PI / 2 }
  },
  bay: {
    name: 'Shore power', effect: 'charge', x: 13, z: 8, radius: 6,
    console: { x: 14.79, y: 1.38, z: 8, yaw: -Math.PI / 2 }
  },
  ridge: {
    name: 'Relay capacitor', effect: 'charge', x: 31, z: 5.6, radius: 6,
    console: { x: 32.78, y: 1.38, z: 5.6, yaw: -Math.PI / 2 }
  }
}

export function freshPower() {
  return { active: false, used: false, remaining: 0, owner: null }
}

export function canActivatePower(g, p) {
  if (g.phase !== 'live' || !g.power || g.power.used || !p.alive || !p.grounded || p.y > .02) return false
  const panel = powerSites[g.map].console
  return p.x < panel.x && Math.hypot(p.x - panel.x, p.z - panel.z) <= 2.35 &&
    visible(p.x, p.z, panel.x, panel.z, p.y + eyeHeight(p), panel.y)
}

export function activatePower(g, p) {
  if (!canActivatePower(g, p)) return false
  Object.assign(g.power, { active: true, used: true, remaining: POWER_DURATION, owner: p.team })
  if (powerSites[g.map].effect === 'charge') {
    // The charge expires, but the mechanical latch stays open all round.
    activateMap(g.map, g.power)
    for (const gun of Object.keys(p.inventory)) p.inventory[gun].reserve = GEAR[gun].reserve
    p.reserve = p.inventory[p.gun].reserve
  }
  return true
}

export function tickPower(power, dt) {
  if (!power.active) return
  power.remaining -= dt
  if (power.remaining < 1e-8) {
    power.active = false
    power.remaining = 0
  }
}

export function inPowerField(power, mapId, p) {
  if (!power?.active) return false
  const site = powerSites[mapId]
  return (p.x - site.x) ** 2 + (p.z - site.z) ** 2 + p.y ** 2 <= site.radius ** 2
}

export function jumpBoost(power, mapId, p) {
  return mapId === 'cape' && p.grounded && p.y <= .02 && inPowerField(power, mapId, p) ? 2.08 : 1
}
