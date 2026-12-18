import { ARMOR_PRICE, GEAR } from '../shared/gear.js'

const holdTime = 1.2
const primaries = Object.values(GEAR).filter(item => item.id !== 'pulse').sort((a, b) => b.price - a.price)
const credits = new Intl.NumberFormat('en-US')

function chooseKit(player) {
  let budget = player.money
  const items = []
  // A damaged suit is still owned. Preserve it and any surviving primary,
  // even when the player has switched to Pulse.
  if (player.armor === 0 && budget >= ARMOR_PRICE) {
    items.push('armor')
    budget -= ARMOR_PRICE
  }
  if (!player.primary) {
    const item = primaries.find(gear => gear.price <= budget)
    if (item) {
      items.push(item.id)
      budget -= item.price
    }
  }
  if (!items.length) return null
  const names = items.map(id => id === 'armor' ? 'Armor' : GEAR[id].name)
  return { items, label: names.join(' + ') + ' · ' + credits.format(player.money - budget) }
}

// Call on every frame, including inactive frames. No position, image or pose
// history is needed. The host is still responsible for accepting each purchase.
export function createQuickKit(buy) {
  let round, lastTime, inventory, kit
  let sent = false, neutral = 0, held = 0

  function disarm() {
    neutral = held = 0
    return null
  }

  return function update(dt, game, player, holding, active) {
    if (!game) return disarm()
    if (game.phase !== 'buy') {
      round = undefined
      return disarm()
    }
    if (!player) return disarm()
    const key = [game.mode, game.map, game.round, player.id].join('/')
    // A fresh session can reuse the previous first round and player number.
    if (key !== round || game.time < lastTime) {
      round = key
      sent = false
      inventory = undefined
      disarm()
    }
    lastTime = game.time
    if (!active || sent || !player.alive || player.waiting || !(game.remaining > 0) ||
        !Number.isFinite(player.money) || !Number.isFinite(player.armor) || !(dt > 0 && dt <= .285)) {
      return disarm()
    }

    const equipment = [player.money, player.primary, player.armor].join('/')
    if (equipment !== inventory) {
      inventory = equipment
      kit = chooseKit(player)
      disarm()
    }
    if (!kit) return null
    if (!holding) {
      neutral = held ? dt : neutral + dt
      held = 0
      return { label: kit.label, progress: 0 }
    }
    if (neutral < .15) {
      neutral = 0
      return { label: 'Lower your free hand first', progress: 0 }
    }
    held += dt
    if (held + 1e-9 < holdTime) return { label: kit.label, progress: held / holdTime }

    // Latch before sending. The next snapshot may still have the old balance.
    sent = true
    for (const id of kit.items) buy(id)
    return { label: kit.label, progress: 1 }
  }
}
