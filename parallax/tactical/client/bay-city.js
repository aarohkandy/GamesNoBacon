import { boarding, boardingGates } from './bay-boarding.js'
import { streetscape } from './metro-kit.js'
import { bayMaterials } from './bay-materials.js'
import { cables } from './bay-lines.js'
import { buildings } from './bay-buildings.js'
import { street } from './bay-street.js'

// Build each fixed surface into one indexed mesh per finish. The camera
// can cross the whole island without allocating geometry or texture atlases.
export function bayCity(scene,quality){
  const low=quality==='low'
  const kit=streetscape(low)
  const {uv,materials}=bayMaterials(low)
  buildings(kit,uv,low)
  street(kit,uv,low)
  boarding(kit,uv,low)
  cables(kit,uv,low)
  const group=kit.finish('San Francisco / wharf',materials)
  for(const mesh of group.children){
    if(['brick','wood','leaf','bark'].some(key=>mesh.name.endsWith('/ '+key)))mesh.castShadow=true
  }
  scene.add(group)
  return boardingGates(scene,materials,low)
}
