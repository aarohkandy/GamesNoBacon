import { upperMirror } from './aphelion/floor.js'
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
  if(city){
    // Continue the same reflected plane under King Street. The central
    // district keeps its world-space UV and identical painted coordinates.
    const {position,uv}=floor.geometry.attributes
    for(let i=0;i<position.count;i++)if(position.getX(i)>0){
      position.setX(i,79)
      uv.setX(i,116/74)
    }
  }
  floor.name=city?'Rain District / asphalt':'Aphelion / launch deck'
  floor.rotation.x=-Math.PI/2
  floor.receiveShadow=true
  scene.add(floor)
  const boards=city?scene.getObjectByName('Seattle / Pier 57 promenade / boards'):null
  if(boards instanceof THREE.Mesh)Object.assign(boards.material.userData.pierUniforms,uniforms)
  const visibleDeck=boards?new THREE.Box3(new THREE.Vector3(-87,-37,0),new THREE.Vector3(79,37,0)):null
  const reflect=reflectionPass(scene,floor,uniforms,0,visibleDeck)
  const upper=city?null:upperMirror(scene)
  const update=(time,camera,renderer,currentQuality=quality)=>{
    uniforms.deckTime.value=time
    if(upper?.(time,camera,renderer,currentQuality))uniforms.deckBlend.value=0
    else reflect(time,camera,renderer,currentQuality)
  }
  update.refreshOmissions=()=>{reflect.refreshOmissions();upper?.refreshOmissions()}
  update.dispose=()=>{
    floor.removeFromParent()
    floor.geometry.dispose()
    material.dispose()
  }
  return update
}
