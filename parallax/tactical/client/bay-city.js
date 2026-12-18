import { westWharf } from './bay-west/index.js'
import { bayWind } from './bay-wind.js'
import { russianHill } from './bay-hill/index.js'
import { california } from './bay-quarter/index.js'
import { ferryMotions } from './bay-motions.js'
import { evidence } from './bay-evidence.js'
import { boarding, boardingGates } from './bay-boarding.js'
import { cityBatch } from './bay-batch.js'
import { bayMaterials } from './bay-materials.js'
import { cables } from './bay-lines.js'
import { buildings } from './bay-buildings.js'
import { street } from './bay-street.js'

// Build each fixed surface into one indexed mesh per finish. The camera
// can cross the whole island without allocating geometry or texture atlases.
export function bayCity(scene,quality){
  const low=quality==='low'
  const kit=cityBatch(low)
  const {uv,materials}=bayMaterials(low)
  buildings(kit,uv,low)
  street(kit,uv,low)
  boarding(kit,uv,low)
  cables(kit,uv,low)
  evidence(kit,uv,low)
  california(kit,materials,uv,low)
  russianHill(kit,materials,uv,low)
  const works=westWharf(kit,scene,materials,uv,low)
  const wind=bayWind(materials,low)
  const group=kit.finish('San Francisco / wharf',materials)
  for(const mesh of group.children){
    if(['leaf','grove','bloom','frond'].some(key=>mesh.name.endsWith('/ '+key)))mesh.userData.skipDeckReflection=true
    if(['brick','wood','leaf','bark','district','grove','bloom','frond','painted','coach'].some(key=>mesh.name.endsWith('/ '+key)))mesh.castShadow=true
  }
  scene.add(group)
  const gates=boardingGates(scene,materials,low)
  const voyage=ferryMotions(scene,low)
  return (time,camera)=>{
    gates()
    wind(time)
    works(time,camera)
    voyage(time,camera)
  }
}
