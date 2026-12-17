// Fictional competition equipment. Time is in seconds and prices are arena credits.
export const ARMOR_PRICE = 650
export const GEAR = {
  pulse: {
    id: 'pulse', name: 'Pulse', price: 0, mag: 14, reserve: 56, damage: 26,
    interval: 0.216, reload: 1.32, spread: 0.006, auto: false, kick: 0.014,
    description: 'Light sidearm. Tap for precise single tags.'
  },
  gust: {
    id: 'gust', name: 'Gust', price: 1350, mag: 32, reserve: 96, damage: 20,
    interval: 0.075, reload: 1.62, spread: 0.012, auto: true, kick: 0.010,
    description: 'Fast automatic tagger. Best in tight spaces.'
  },
  vector: {
    id: 'vector', name: 'Vector', price: 2300, mag: 25, reserve: 75, damage: 31,
    interval: 0.114, reload: 1.94, spread: 0.004, auto: true, kick: 0.017,
    description: 'Balanced automatic tagger. Accurate in short bursts.'
  },
  prism: {
    id: 'prism', name: 'Prism', price: 3050, mag: 8, reserve: 32, damage: 75,
    interval: 0.72, reload: 2.18, spread: 0.0015, auto: false, kick: 0.042,
    description: 'Heavy single tags. Hold focus for a magnified view.'
  }
}

// Radii and offsets are in radians. The server samples this cone and the
// client projects the same values onto the current field of view.
export function shotSpread(p) {
  const speed = Math.hypot(p.vx, p.vz)
  return (GEAR[p.gun].spread + p.bloom + speed * 0.0022 + (p.grounded ? 0 : 0.025)) *
    (p.crouch ? 0.77 : 1) * (p.aim ? 0.61 : 1)
}

export const shotRise = bloom => bloom * 0.38

export function armorCost(current) {
  return Math.ceil(ARMOR_PRICE * (100 - Math.min(100, Math.max(0, current))) / 100)
}

// Offer an affordable all-round loadout. Keep a surviving athlete's paid
// primary, and only spend credits on the missing parts of their kit.
export function recommendedKit(p) {
  const repair = armorCost(p.armor)
  const primary = p.primary ? null : ['vector','gust'].find(id => GEAR[id].price + repair <= p.money)
    ?? (GEAR.gust.price <= p.money ? 'gust' : null)
  const gearPrice = primary ? GEAR[primary].price : 0
  const armor = repair > 0 && gearPrice + repair <= p.money
  if (!primary && !armor) return null
  const label = primary ? GEAR[primary].name + (armor ? ' + armor' : '') : 'Armor'
  return { label, price: gearPrice + (armor ? repair : 0), primary, armor }
}
