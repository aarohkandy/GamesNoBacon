import * as THREE from 'three'
import { boxes } from '../shared/storm.js'
import { masonryBatch } from './city-mesh.js'
import { installGlass } from './city-glass.js'

// Use closed, recessed hulls for shadow and mirror passes. They sit behind
// every pane, preserving illuminated shops in the wet road, and never bridge
// an entrance. One extra opaque draw replaces all the tiny balustrade details.
function shadowHull() {
  const batch=masonryBatch({})
  const f=batch.frame(0,0)
  const stone=[0x726c66,0x696668,0x736d66,0x66594e,0x5c4f49,0x626464]
  for (const b of boxes) {
    const building = b.kind==='building' || b.kind==='upper'
    if (!building && b.kind!=='wall' && b.kind!=='counter') continue
    const inset = building ? .248 : .019
    const w=b.w-2*inset, d=b.d-2*inset
    f.relief(b.x,b.y+b.h/2,b.z+d/2,w,b.h-.034,d,stone[b.tone],'hull',true)
    if (building) {
      const e=Math.min(1.05,Math.min(b.w,b.d)*.21)
      const h=Math.min(1.93,Math.min(b.w,b.d)*.47)
      f.relief(b.x,b.y+b.h+h/2-.01,b.z+b.d/2-e-.03,b.w-2*e-.06,h,b.d-2*e-.06,0x3c4043,'hull',true)
    }
  }
  const material=new THREE.MeshLambertMaterial({vertexColors:true})
  const group=batch.finish({ hull:material })
  const shell=/** @type {THREE.Mesh} */ (group.children[0])
  shell.name='Blackwater / simplified silhouette'
  shell.castShadow=true
  shell.receiveShadow=false
  shell.renderOrder=2
  return shell
}

export function scalableDetail(group) {
  const compact=shadowHull()
  const appearance=[]
  const shared=new Set(['sign','light','pane','fixture'])
  const clock=installGlass(group.getObjectByName('Blackwater / pane').material)
  for (const mesh of group.children) {
    const name=mesh.name.slice('Blackwater / '.length)
    const high=mesh.material
    let low=high
    if (name==='pane' || high.normalMap) {
      low=high.clone()
      low.normalMap=null
      low.roughnessMap=null
      low.aoMap=null
      low.metalnessMap=null
    }
    appearance.push({mesh,name,casts:mesh.castShadow,high,low})
  }
  group.add(compact)
  let active
  group.userData.setQuality=quality => {
    if (active===quality) return
    active=quality
    const low=quality==='low', full=quality==='high'
    compact.visible=!full
    for (const {mesh,name,casts,high,low:simple} of appearance) {
      mesh.layers.set(full || shared.has(name) ? 0 : 1)
      mesh.castShadow=full && casts
      mesh.material=low ? simple : high
      const geo=mesh.geometry
      geo.setDrawRange(0,low ? geo.userData.essential : geo.index.count)
    }
  }
  return clock
}
