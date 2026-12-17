import { TRAM_DISTANCE } from './tram.js'
import * as storm from './storm.js'
import * as cape from './cape.js'
import * as ridge from './ridge.js'

// Each browser renders one arena. The server updates the current bindings
// synchronously at the start of each room's independent simulation tick.
const maps = { storm, cape, ridge }
export let mapId = 'cape'
export let tramShift = 0
export let { boxes, bounds, sites, spawns, nav, callouts } = cape
export function activateMap(id, shift = 0) {
  tramShift = id === 'storm' ? Math.max(0, Math.min(TRAM_DISTANCE, shift)) : 0
  if (id === mapId) return
  if (!Object.hasOwn(maps, id)) throw new RangeError('Unknown arena: ' + id)
  mapId = id
  const map = maps[id]
  boxes = map.boxes
  bounds = map.bounds
  sites = map.sites
  spawns = map.spawns
  nav = map.nav
  callouts = map.callouts
}

if (typeof window !== 'undefined') {
  const requested = new URLSearchParams(window.location.search).get('arena')
  activateMap(requested && Object.hasOwn(maps, requested) ? requested : 'storm')
}
