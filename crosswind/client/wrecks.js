import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { alsoWait } from './materials.js'
import { dressMaterial } from './dress-kit.js'
import { streetModel } from './wrecks-models.js'
import { streetHeight } from './rainstreet-height.js'
import { vehicles } from '../shared/storm.js'
import { attachContacts } from './wrecks-weather.js'
import { Coachwork } from './wrecks-mesh.js'
import { buildWagon, buildVan } from './wrecks-road.js'
import { buildTram, buildBogieFrame } from './wrecks-tram.js'
import { saloon } from './wrecks-car.js'

const models = { car: buildWagon, van: buildVan }
// In a browser the saloons, lorries and tram are modelled vehicles (public/dress/car/car.glb and
// public/dress/street/street.glb, credited in ATTRIBUTION.md). Headless geometry tests keep the authored coachwork.
const live = typeof window !== 'undefined' && typeof Image !== 'undefined'
// Height and length of each model as exported: the tram's pole stands above its roof.
const shapes = { lorry: [0.759, 0.868, 1.95], tram: [0.447, 0.636, 2] }

// The canopy came as deeply ribbed sheet, which raking lamplight turns into black and white bars. Pressed
// flat and given the cab roof's canvas and a woven face, it is a waxed tarpaulin.
function canvasCanopy(lorry) {
  let cloth, cover
  lorry.traverse(o => {
    if (!(o instanceof T.Mesh)) return
    if (o.material.name === 'Material_40') cloth = o
    if (o.material.name === 'Material_45') cover = o
  })
  if (!cloth || !cover) return
  const geometry = cover.geometry.clone(), at = geometry.getAttribute('position')
  for (let i = 0; i < at.count; i++) {
    const x = at.getX(i)
    if (Math.abs(x) > .25) at.setX(i, Math.sign(x) * .35)
    if (at.getZ(i) < -.92) at.setZ(i, -.96)
  }
  geometry.computeVertexNormals()
  // Pressing it flat leaves faces of no area. A normal of no length is not-a-number on the glass, and one
  // such pixel in the puddle mirror spreads down its mips into a patch of black dots on the road.
  const normal = geometry.getAttribute('normal')
  for (let i = 0; i < normal.count; i++) if (Math.hypot(normal.getX(i), normal.getY(i), normal.getZ(i)) < .5) normal.setXYZ(i, 0, 1, 0)
  // Waxed canvas, not sheet plastic: softer folds, the hessian already loaded as its weave, tinted olive.
  // The load's own top sheet and the sides pressed out of the ribbed one are the same cloth.
  const material = cloth.material.clone()
  material.name = 'Lorry canopy'
  material.normalScale.multiplyScalar(.6)
  ;(material.map = dressMaterial('hessian_230').map.clone()).repeat.set(16, 16)
  material.color.setRGB(.55, .66, .8)
  // Its roughness sheet reads .74; this carries it to matt, rain and all.
  material.roughness = 1.3
  cloth.material = material
  const sides = material.clone()
  // The canvas fills the lower left of its sheet; stay inside it.
  if (sides.normalMap) (sides.normalMap = sides.normalMap.clone()).repeat.set(.76, .8)
  cover.geometry = geometry
  cover.material = sides
}

function stand(parent, source, v) {
  const [width, height, length] = shapes[source.name]
  const sideways = Math.abs(Math.sin(v.yaw)) > .55
  const holder = new T.Group()
  holder.name = 'Modelled ' + source.name
  holder.position.set(v.x, streetHeight(v.x, v.z), v.z)
  holder.rotation.y = v.yaw + Math.PI
  holder.scale.set((sideways ? v.d : v.w) / width, v.h / height, (sideways ? v.w : v.d) / length)
  const copy = source.clone()
  copy.position.set(0, 0, 0)
  copy.traverse(o => {
    if (!(o instanceof T.Mesh)) return
    o.castShadow = o.receiveShadow = true
    // Rain on old paint. Cloth takes no shine from it.
    if (o.material.name !== 'Lorry canopy') o.material.roughness = Math.min(o.material.roughness, .7)
    o.material.envMapIntensity = 1.3
  })
  holder.add(copy)
  parent.add(holder)
  scar(holder)
}

// What the strike has done to it: bullet holes with bright torn edges and soot, laid on the
// model's own surface by casting at it from both sides and both ends.
function scarMap() {
  const size=64, data=new Uint8Array(size*size*4)
  for(let y=0;y<size;y++) for(let x=0;x<size;x++) {
    const u=(x+.5)*2/size-1, w=(y+.5)*2/size-1
    const a=Math.atan2(w,u), d=Math.hypot(u,w)*(1+.22*Math.sin(a*7)+.13*Math.sin(a*13+2))
    const i=(y*size+x)*4
    const hole=d<.22, torn=!hole && d<.42
    data.set(hole?[6,5,5,255]:torn?[150,140,126,235]:[22,18,15,Math.max(0,150*(1-d))],i)
  }
  const map=new T.DataTexture(data,size,size)
  map.colorSpace=T.SRGBColorSpace
  map.magFilter=T.LinearFilter
  map.minFilter=T.LinearMipmapLinearFilter
  map.generateMipmaps=true
  map.needsUpdate=true
  return map
}
let scarMaterial
function scar(holder) {
  scarMaterial ??= new T.MeshStandardMaterial({ map: scarMap(), transparent: true, depthWrite: false, roughness: .55, metalness: .3,
    polygonOffset: true, polygonOffsetFactor: -4, side: T.DoubleSide })
  holder.updateMatrixWorld(true)
  const box=new T.Box3().setFromObject(holder), size=box.getSize(new T.Vector3()), middle=box.getCenter(new T.Vector3())
  let seed=(holder.position.x*977+holder.position.z*613)|0
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  const ray=new T.Raycaster(), origin=new T.Vector3(), dir=new T.Vector3(), normal=new T.Vector3()
  const front=new T.Vector3(0,0,1), turn=new T.Quaternion(), at=new T.Matrix4(), scale=new T.Vector3()
  const marks=new T.InstancedMesh(new T.PlaneGeometry(1,1), scarMaterial, 48)
  const inverse=holder.matrixWorld.clone().invert()
  const targets=[...holder.children]
  let n=0, cluster=new T.Vector3()
  for(let i=0;i<120 && n<48;i++) {
    const alongX=size.x>size.z
    const side=rand()<.5?-1:1
    // Bursts: each few shots land close together.
    if(i%6===0) cluster.set(middle.x+(rand()-.5)*size.x*.8, box.min.y+size.y*(.25+rand()*.55), middle.z+(rand()-.5)*size.z*.8)
    origin.copy(cluster)
    origin.y+=(rand()-.5)*.35
    if(alongX) { origin.x+=(rand()-.5)*.8; origin.z=middle.z+side*(size.z/2+1); dir.set(0,0,-side) }
    else { origin.z+=(rand()-.5)*.8; origin.x=middle.x+side*(size.x/2+1); dir.set(-side,0,0) }
    ray.set(origin,dir)
    const [hit]=ray.intersectObjects(targets,true)
    if(!hit?.face) continue
    normal.copy(hit.face.normal).transformDirection(hit.object.matrixWorld)
    if(normal.dot(dir)>0) normal.negate()
    turn.setFromUnitVectors(front,normal)
    const s=i%11===0 ? .38+rand()*.2 : .075+rand()*.06
    at.compose(hit.point.addScaledVector(normal,.006),turn,scale.set(s,s,1)).premultiply(inverse)
    marks.setMatrixAt(n++,at)
  }
  marks.count=n
  marks.name='Strike damage'
  marks.computeBoundingSphere()
  holder.add(marks)
}

function tractionLight(frame) {
  // A short, asymmetric wash of light under the motors. The flickering amber
  // field is above the reflecting street, and moves with the real wheelbase.
  const geometry = new T.PlaneGeometry(2.65, 2.75)
  const size=64, data=new Uint8Array(size*size*4)
  for(let x=0;x<size;x++)for(let y=0;y<size;y++) {
    const t=Math.hypot(x-size*.5,y-size*.5)/size
    const intensity=Math.max(0,1-t*2)**2.8
    data.set([255,102,16,Math.floor(255*intensity)],(y*size+x)*4)
  }
  const map=new T.DataTexture(data,size,size)
  map.magFilter=T.LinearFilter
  map.needsUpdate=true
  const material=new T.MeshBasicMaterial({map,depthWrite:false,transparent:true,blending:T.AdditiveBlending})
  const lights=new T.InstancedMesh(geometry,material,4)
  const matrix=new T.Matrix4().makeRotationX(-Math.PI/2)
  let i=0
  for (const x of [-3.23,3.43]) for (const z of [-.53,1.53]) lights.setMatrixAt(i++,matrix.setPosition(x,.018,z))
  lights.name='Traction reflections'
  frame.add(lights)
  return lights
}

export function buildWrecks(scene, quality = 'medium') {
  const b = new Coachwork(quality)
  const group=new T.Group()
  group.name='Blackwater / stranded transit'
  scene.add(group)
  const road=vehicles.filter(v=>v.kind!=='tram')
  const clusters = [
    road.filter(v=>v.z>0 && Math.abs(v.x)<12),
    road.filter(v=>v.z<=0 && Math.abs(v.x)<12),
    road.filter(v=>Math.abs(v.x)>=12)
  ]
  for (const [index,cluster] of clusters.entries()) {
    for(const v of cluster) {
      const draw=models[v.kind]
      if (!draw) throw new RangeError('Unmodeled street vehicle: '+v.kind)
      if (!live) draw(b,v)
    }
    const section=b.build(group)
    section.name=['South Avenue vehicles','North Avenue vehicles','Side street vehicles'][index]
  }
  // The saloon model sits a little longer between its axles than the drawn wagon.
  attachContacts(group,road,live ? [-1.445,1.823] : undefined)

  // The server publishes absolute travel, including on late join and round
  // reset. Geometry always starts at the original track coordinate.
  const tram={...vehicles.find(v=>v.kind==='tram'),x:.1}
  const carriage=new T.Group()
  carriage.name='Blackwater tram'
  group.add(carriage)
  buildTram(b,tram,false)
  const body=b.build(carriage)
  body.name='Sprung transit body'
  buildBogieFrame(b,tram)
  const frame=b.build(carriage)
  frame.name='Rigid track frame'
  attachContacts(carriage,[tram])
  if (live) alsoWait(streetModel().then(gltf => {
    canvasCanopy(gltf.scene.getObjectByName('lorry'))
    for (const v of road) if (v.kind === 'van') stand(group, gltf.scene.getObjectByName('lorry'), v)
    for (const part of [body, frame]) {
      for (const mesh of [...part.children]) {
        if (mesh.name === 'Weathered transit / traction') continue
        mesh.visible = false
      }
    }
    stand(body, gltf.scene.getObjectByName('tram'), tram)
  }))
  if (live) alsoWait(new GLTFLoader().loadAsync('/dress/car/car.glb').then(gltf => {
    for (const v of road) {
      if (v.kind !== 'car') continue
      const car = saloon(gltf.scene, v, v.burning ? 'burnt' : 'wet', quality === 'low')
      group.add(car)
      // The strike's bullets; a burnt shell shows none.
      if (!v.burning) scar(car)
    }
  }))
  const lamps=frame.getObjectByName('Weathered transit / traction')
  const wash=tractionLight(frame)
  group.userData.tick=body.userData.tick
  group.userData.setTram=(shift,moving,time)=>{
    carriage.position.x=shift
    const strength=moving ? Math.min(1,Math.max(0,Math.min(shift,12-shift)*2.4)) : 0
    const wave=Math.sin(time*19.65)+.3*Math.sin(time*12.4)
    body.rotation.x=.003*strength*Math.sin(time*6.55)
    body.position.y=.009*strength*wave
    const energy=strength*(.89+.091*wave+.19*Math.cos(time*36.9))
    if (lamps instanceof T.Mesh) lamps.material.color.setScalar(.025+energy)
    wash.visible=strength>0
    wash.material.opacity=.82*energy
  }
  group.userData.setTram(0,false,0)
  return group
}
