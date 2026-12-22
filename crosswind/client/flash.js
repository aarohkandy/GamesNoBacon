// Photosensitivity gate for muzzle and spark light: never more than `limit`
// full-strength flashes per `span` seconds. Usage: const gate = createFlashGate()
// then `if (gate(nowSeconds)) lightUp()`.
export function createFlashGate(limit = 3, span = 1) {
  const times = []
  return now => {
    while (times.length && now - times[0] >= span) times.shift()
    if (times.length >= limit) return false
    times.push(now)
    return true
  }
}
