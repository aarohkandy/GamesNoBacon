import { campusGround } from './quad/ground.js'
import { bayGround } from './bay-ground.js'
import * as THREE from 'three'
import * as cape from '../shared/cape.js'
import * as ridge from '../shared/ridge.js'
import { paintDeck } from './deck-paint.js'
import { deckFields, wetMaterial } from './deck-surface.js'
import { reflectionPass } from './deck-reflection.js'

export function buildDeck(scene, quality='medium', mapId='cape') {
  if(mapId==='quad') return campusGround(scene,quality)
  if(mapId==='bay') return bayGround(scene,quality)
  if(mapId!=='cape' && mapId!=='ridge') throw new RangeError('Unrecognized deck: '+mapId)
  const city=mapId==='ridge', arena=city?ridge:cape
  const {material,uniforms}=wetMaterial(paintDeck(arena,city,quality),deckFields(arena,city),city)
  const floor=new THREE.Mesh(new THREE.PlaneGeometry(74,74),material)
  floor.name=city?'Rain District / asphalt':'Aphelion / launch deck'
  floor.rotation.x=-Math.PI/2
  floor.receiveShadow=true
  scene.add(floor)
  const reflect=reflectionPass(scene,floor,uniforms)
  const update=(time,camera,renderer,currentQuality=quality)=>{
    uniforms.deckTime.value=time
    reflect(time,camera,renderer,currentQuality)
  }
  update.refreshOmissions=reflect.refreshOmissions
  update.dispose=()=>{
    floor.removeFromParent()
    floor.geometry.dispose()
    material.dispose()
  }
  return update
}
