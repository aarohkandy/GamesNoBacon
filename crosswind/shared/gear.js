// Fictional competition equipment. Time is in seconds and prices are arena credits.
export const ARMOR_PRICE = 650
export const GEAR = {
  pulse: {
    id: 'pulse', name: 'Pulse', price: 0, mag: 14, reserve: 56, damage: 26, head: 2.6,
    interval: 0.216, reload: 1.32, spread: 0.006, auto: false, kick: 0.014,
    description: 'Light sidearm. Tap for precise single tags.'
  },
  coach: {
    id: 'coach', name: 'Coach Gun', price: 1100, mag: 2, reserve: 16, damage: 14, head: 1,
    pellets: 8, range: 14, interval: 0.28, reload: 1.9, spread: 0.055, auto: false, kick: 0.05,
    description: 'Two barrels of buckshot. Nothing past the next room.'
  },
  gust: {
    id: 'gust', name: 'Gust', price: 1350, mag: 32, reserve: 96, damage: 20, head: 2.6,
    interval: 0.075, reload: 1.62, spread: 0.012, auto: true, kick: 0.010,
    description: 'Fast automatic tagger. Best in tight spaces.'
  },
  vector: {
    id: 'vector', name: 'Vector', price: 2300, mag: 25, reserve: 75, damage: 31, head: 3.4,
    interval: 0.114, reload: 1.94, spread: 0.004, auto: true, kick: 0.017,
    description: 'Balanced automatic tagger. Accurate in short bursts.'
  },
  prism: {
    id: 'prism', name: 'Prism', price: 3050, mag: 8, reserve: 32, damage: 75, head: 2.1,
    interval: 0.72, reload: 2.18, spread: 0.0015, auto: false, kick: 0.042,
    description: 'Heavy single tags. Hold focus for a magnified view.'
  }
}

// Radii and offsets are in radians. The server samples this cone and the
// client projects the same values onto the current field of view.
export function shotSpread(p) {
  const speed = Math.hypot(p.vx, p.vz)
  return (GEAR[p.gun].spread + p.bloom * 0.15 + speed * 0.0022 + (p.grounded ? 0 : 0.025)) *
    (p.crouch ? 0.77 : 1) * (p.aim ? 0.61 : 1)
}

export const shotRise = bloom => bloom * 0.38

// Learnable recoil, in degrees. `burst` counts shots since the last pause; the
// offset belongs to the next bullet, so the camera can point where it will go.
const PATTERNS = {
  vector: { climb: .4, top: 3.2, swing: 1.5, half: 8, yaw: [0,0,-.1,-.3,-.6,-.8,-.9,-.5,.2,.9,1.4,1.5] },
  gust: { climb: .3, top: 2.4, swing: -1.2, half: 6, yaw: [0,0,.2,.5,.8,1,.8,.3,-.3,-.9,-1.3,-1.4] }
}
const RADIANS = Math.PI / 180
export function recoil(p) {
  const pattern = PATTERNS[p.gun]
  if (!pattern) return { pitch: shotRise(p.bloom), yaw: 0 }
  const n = p.burst || 0
  // Past the table the muzzle swings from side to side.
  const k = n - pattern.yaw.length + 1
  const yaw = pattern.yaw[n] ?? pattern.swing * (2 * Math.abs((k / pattern.half) % 2 - 1) - 1)
  return { pitch: Math.min(pattern.top, pattern.climb * n) * RADIANS, yaw: yaw * RADIANS }
}

export function armorCost(current) {
  return Math.ceil(ARMOR_PRICE * (100 - Math.min(100, Math.max(0, current))) / 100)
}

// Offer an affordable all-round loadout. Keep a surviving athlete's paid
// primary, and only spend credits on the missing parts of their kit.
export function recommendedKit(p, allowed = Object.keys(GEAR)) {
  const repair = armorCost(p.armor)
  const rifles = ['vector','gust'].filter(id => allowed.includes(id))
  const list = rifles.length ? rifles : ['prism'].filter(id => allowed.includes(id))
  const primary = p.primary || !list.length ? null : list.find(id => GEAR[id].price + repair <= p.money)
    ?? (GEAR[list.at(-1)].price <= p.money ? list.at(-1) : null)
  const gearPrice = primary ? GEAR[primary].price : 0
  const armor = repair > 0 && gearPrice + repair <= p.money
  if (!primary && !armor) return null
  const label = primary ? GEAR[primary].name + (armor ? ' + armor' : '') : 'Armor'
  return { label, price: gearPrice + (armor ? repair : 0), primary, armor }
}
