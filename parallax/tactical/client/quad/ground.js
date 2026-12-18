import { lawns as botany } from '../../shared/garden.js'
import * as T from 'three'
import { scan } from '../bay-surfaces.js'
import { meadow,shadeSoil } from './turf.js'
import { water } from './water.js'

export function material(asset,scale,low,options={},relief=.74) {
  const loader=new T.TextureLoader()
  function channel(id) {
    const map=loader.load('/quad/'+asset+'_'+id+'_1k.jpg')
    if(id==='diff')map.colorSpace=T.SRGBColorSpace
    map.anisotropy=low?2:8
    map.wrapS=map.wrapT=T.RepeatWrapping
    map.repeat.setScalar(scale)
    return map
  }
  const arm=asset==='sakura_bark'?null:channel('arm')
  return new T.MeshStandardMaterial({
    map:channel('diff'),normalMap:channel('nor_gl'),normalScale:new T.Vector2(relief,relief),
    roughnessMap:arm,aoMap:arm,...options
  })
}

export function campusGround(scene,quality) {
  const low=quality==='low'
  const group=new T.Group()
  group.name='UW / plaza'
  function surfaces(material,rects,y) {
    const pos=[],uv=[],index=[]
    for(const [x,z,w,d] of rects) {
      const n=pos.length/3
      for(const [a,b] of [[x,z],[x+w,z],[x+w,z+d],[x,z+d]]){
        pos.push(a,y,b)
        uv.push(a,-b)
      }
      index.push(n,n+2,n+1,n,n+3,n+2)
    }
    const geometry=new T.BufferGeometry()
    geometry.setAttribute('position',new T.Float32BufferAttribute(pos,3))
    geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    geometry.setIndex(index)
    geometry.computeVertexNormals()
    const plane=new T.Mesh(geometry,material)
    plane.receiveShadow=true
    group.add(plane)
  }
  surfaces(material('red_brick_floor',.46,low,{color:0xf1d8c9,roughness:.81},1.23),[[-56,-82,194,138]],0)
  surfaces(material('patterned_brick_floor_02',.453,low,{color:0xffc0a5,roughness:.68},1.09),
    [[-2.73,5,5.46,48],[-56,-53,112,30]],.006)
  surfaces(material('patterned_brick_floor_02',.39,low,{color:0xd5dcc8,roughness:.53},1.09),
    [[82,-38,36,60]],.01)
  const lawns=[]
  for(const x of [-16.9,3.08])for(const z of [6,16,26,36])lawns.push([x,z,13.82,7.9])
  for(const x of [-52,31])for(const z of [10,33])lawns.push([x,z,21,10])
  for(const x of [-54,26])lawns.push([x,-53,28,14])
  lawns.push([-55,-81,48,14],[8,-81,46,14],[-48,-65,41,6],[7,-65,42,6])
  lawns.push(...botany)
  surfaces(material('grass_ground',.28,low,{color:0x9cd768,roughness:1}),lawns,.024)
  const kerbs=[]
  for(const [x,z,w,h] of lawns) {
    kerbs.push([x-.14,z-.137,w+.28,.14],[x-.14,z+h,w+.28,.14],
      [x-.14,z,.14,h],[x+w,z,.14,h])
  }
  for (const z of [5,15,25,35,45])kerbs.push([-2.93,z,5.86,.14])
  const bands=[]
  for(const [x,z,w,d] of kerbs){
    const n=Math.ceil(Math.max(w,d)/1.07)
    for(let i=0;i<n;i++)bands.push(w>d?[x+i*w/n,z,w/n-.013,d]:[x,z+i*d/n,w,d/n-.013])
  }
  surfaces(new T.MeshStandardMaterial({...scan('concrete',.99,low,.73),color:0xe8dbca,roughness:.85}),bands,.029)
  shadeSoil(group,low)
  const turf=low?null:meadow(group,lawns)
  scene.add(group)
  const reflect=water(scene,group)
  const update=(time,camera,renderer,currentQuality=quality)=>{
    turf?.(camera,currentQuality)
    reflect(time,camera,renderer,currentQuality)
  }
  update.refreshOmissions=reflect.refreshOmissions
  update.dispose=()=>{
    group.removeFromParent()
    for(const mesh of group.children){
      if(!(mesh instanceof T.Mesh))continue
      mesh.geometry.dispose()
      for(const t of new Set(Object.values(mesh.material)))if(t?.isTexture)t.dispose()
      mesh.material.dispose()
    }
  }
  return update
}
