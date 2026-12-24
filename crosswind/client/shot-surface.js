// What a round meets: which way the face looks and what it is made of. The picture (chips, dust)
// and the sound both ask here, so they never disagree.
import { boxes, mapId } from '../shared/arena.js'
import { surfaceAt } from './footing.js'
import { streetHeight } from './rainstreet-height.js'

export const floorHeight = (x, z) => mapId === 'storm' ? streetHeight(x, z) : 0

const MADE_OF = {
  building: 'brick', upper: 'brick', wall: 'brick', house: 'brick', rubble: 'brick',
  arch: 'stone', planter: 'stone', edge: 'stone', curb: 'stone',
  plug: 'wood', crate: 'wood', counter: 'wood', cargo: 'wood', barrier: 'wood', lodge: 'wood',
  panel: 'wood', spruce: 'wood', trunk: 'wood', wheel: 'wood',
  lamp: 'metal', car: 'metal', van: 'metal', tram: 'metal', lorry: 'metal', bin: 'metal',
  stove: 'metal', canopy: 'metal', column: 'metal'
}
const GROUND = { puddle: 'water', wood: 'wood', metal: 'metal', snow: 'snow' }

export function groundMaterial(x, z) {
  return GROUND[surfaceAt(mapId === 'storm' || mapId === 'ridge' ? mapId : 'cape', x, z)] ?? 'stone'
}

// p: where the round ended. dir: the way it was going. A round that ends in the open sky meets
// nothing. At a seam the face turned most toward the round wins.
export function hitSurface(p, dir) {
  if (Math.abs(p.y) < .025 && dir.y < 0) return { normal: { x: 0, y: 1, z: 0 }, material: groundMaterial(p.x, p.z) }
  let found, best = -.001
  for (const b of boxes) {
    const x = p.x - b.x, y = p.y - (b.y || 0), z = p.z - b.z
    if (Math.abs(x) > b.w / 2 + .025 || Math.abs(z) > b.d / 2 + .025 || y < -.025 || y > b.h + .025) continue
    const sx = Math.sign(x), sz = Math.sign(z), sy = y < b.h / 2 ? -1 : 1
    const faces = [
      [Math.abs(Math.abs(x) - b.w / 2), sx * dir.x, sx, 0, 0],
      [Math.abs(Math.abs(z) - b.d / 2), sz * dir.z, 0, 0, sz],
      [Math.min(Math.abs(y), Math.abs(y - b.h)), sy * dir.y, 0, sy, 0]
    ]
    for (const [off, toward, nx, ny, nz] of faces) {
      if (off >= .025 || toward >= best) continue
      best = toward
      found = { normal: { x: nx, y: ny, z: nz }, material: MADE_OF[b.kind] ?? 'brick' }
    }
  }
  return found
}
