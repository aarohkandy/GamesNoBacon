import { sites as capeSites } from '../shared/cape.js'
import { boxes as ridgeBoxes } from '../shared/ridge.js'
import { rooms } from '../shared/storm.js'
import { roadEdge, streetHeight } from './rainstreet-height.js'
import { sampleGrain } from './rainstreet-maps.js'

const decks = ridgeBoxes.filter(b => b.kind === 'canopy')
const inside = (b, x, z) => Math.abs(x - b.x) <= b.w / 2 && Math.abs(z - b.z) <= b.d / 2

// Cape Solis drain centers and orientation mirror the gratings in arena-paving.
const drains = [
  [-8,26,0],[11,26,0],[-32,6,1],[-8,-28,0],[-9,-7,1],[6,-4,1],
  [26.75,6,0],[9,14,1],[12,3,0],[29,-17,1],[-19.6,-15,0],[-24,21,1],[21,20,0]
]
const lids = [[-.14,26.5],[3.9,11.1],[-4.6,-5.6],[.1,-24.7],[12,1.1],[-12,.4]]
const curbDrains = [-31,-20,-8,6.1,17.4,23.7,32.2]

// The open hydrant (city-changes.js) puts ankle water on this stretch.
export const flood = { zone: null }

function falloff(inner, outer, d) {
  const t = Math.max(0, Math.min(1, (d - inner) / (outer - inner)))
  return 1 - t * t * (3 - 2 * t)
}

// Same water mask as rainstreet-reflection. Reserve the splash for the deeper
// part of the pool so a thin reflective film still sounds like damp asphalt.
function pooled(x, z) {
  const u = x * .139 + .17, v = z * .139 + .47
  const depth = sampleGrain(x * .051, z * .051) * .64 +
    sampleGrain(u, v) * .27 + sampleGrain(u, v, 1) * .09
  const lateral = Math.abs(x)
  const tram = falloff(.08, .39, Math.abs(lateral - .72))
  const wheel = falloff(.02, .26, Math.abs(lateral - 3.38))
  const gutter = falloff(.15, .88, Math.abs(lateral - 6.32))
  return depth + gutter * .12 - (tram + wheel) * .055 > .55
}

export function surfaceAt(mapId, x, z) {
  if (!Number.isFinite(x) || !Number.isFinite(z)) return undefined
  if (mapId === 'ridge') {
    for (const deck of decks) if (inside(deck, x, z)) return 'metal'
    return 'snow'
  }
  if (mapId === 'cape') {
    for (const site of capeSites) {
      if (Math.abs(x - site.x) < 1.15 && Math.abs(z - site.z) < 1.15) return 'metal'
    }
    for (const [cx, cz, horizontal] of drains) {
      if (Math.abs(x - cx) < (horizontal ? 1.17 : .2) &&
          Math.abs(z - cz) < (horizontal ? .2 : 1.17)) return 'metal'
    }
    return 'stone'
  }
  if (mapId !== 'storm') throw new RangeError('Unknown arena: ' + mapId)
  if (flood.zone && x > flood.zone.minX && x < flood.zone.maxX && z > flood.zone.minZ && z < flood.zone.maxZ) return 'puddle'
  for (const room of rooms) {
    if (inside(room, x, z)) return room.id === 'bar' ? 'wood' : 'stone'
  }
  if (streetHeight(x, z) > 0) return 'stone'
  // Allow half a sole beyond each narrow steel rail or iron cover.
  if (Math.abs(Math.abs(x) - .72) < .17 || Math.abs(Math.abs(z - .5) - .72) < .17) return 'metal'
  for (const [cx, cz] of lids) {
    if ((x - cx) ** 2 + (z - cz) ** 2 < .54 ** 2) return 'metal'
  }
  if (Math.abs(Math.abs(x) - (roadEdge - .24)) < .28) {
    for (const cz of curbDrains) if (Math.abs(z - cz) < .46) return 'metal'
  }
  return pooled(x, z) ? 'puddle' : 'asphalt'
}
