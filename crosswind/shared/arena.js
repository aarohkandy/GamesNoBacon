import { TRAM_DISTANCE } from './tram.js'
import * as storm from './storm.js'
import * as cape from './cape.js'
import * as ridge from './ridge.js'
import { CHANGES } from './changes.js'
import { leftBoxes } from './remembered.js'
import { spawnsFor } from './starts.js'

// Each browser renders one arena. The server updates the current bindings
// synchronously at the start of each room's independent simulation tick.
const maps = { storm, cape, ridge }
export let mapId = 'cape'
export let tramShift = 0
export let { boxes, bounds, sites, spawns, nav, callouts } = cape

// One boxes array per set of changes, built once: physics and the bots cache by it.
const variants = new Map()
// `left`: what last night left standing by the start (remembered.js).
const withLeft = new Map()
function nightBoxes(id, mask, left) {
  const city = cityBoxes(id, mask), extra = left ? leftBoxes(left) : []
  if (!extra.length) return city
  if (!withLeft.has(city)) withLeft.set(city, new Map())
  if (!withLeft.get(city).has(left)) withLeft.get(city).set(left, city.concat(extra))
  return withLeft.get(city).get(left)
}

function cityBoxes(id, mask) {
  const base = maps[id].boxes
  if (!mask) return base
  const done = CHANGES[id].filter((c, i) => mask & (1 << i) && (c.kind === 'open' || c.boxes))
  if (!done.length) return base
  const key = id + ':' + done.map(c => c.id)
  if (!variants.has(key)) {
    variants.set(key, base.filter(b => b.kind !== 'plug' || !done.some(c => c.id === b.change))
      .concat(...done.map(c => c.boxes || [])))
  }
  return variants.get(key)
}

// Where the ground is iced over right now (physics slides on it).
export let ice = []
const icings = new Map()

// `turn`: which of the side's starts this round opens on (starts.js).
export function activateMap(id, shift = 0, mask = 0, left = null, turn = 0) {
  if (!Object.hasOwn(maps, id)) throw new RangeError('Unknown arena: ' + id)
  tramShift = id === 'storm' ? Math.max(0, Math.min(TRAM_DISTANCE, shift)) : 0
  boxes = nightBoxes(id, mask, left)
  const key = id + ':' + mask
  if (!icings.has(key)) icings.set(key, CHANGES[id].filter((c, i) => mask & (1 << i) && c.kind === 'ice').map(c => c.zone))
  ice = icings.get(key)
  spawns = spawnsFor(id, turn)
  if (id === mapId) return
  mapId = id
  const map = maps[id]
  bounds = map.bounds
  sites = map.sites
  nav = map.nav
  callouts = map.callouts
}

if (typeof window !== 'undefined') {
  const requested = new URLSearchParams(window.location.search).get('arena')
  activateMap(requested && Object.hasOwn(maps, requested) ? requested : 'storm')
}
