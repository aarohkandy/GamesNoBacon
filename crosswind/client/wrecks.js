import * as T from 'three'
import { vehicles } from '../shared/storm.js'
import { attachContacts } from './wrecks-weather.js'
import { Coachwork } from './wrecks-mesh.js'
import { buildWagon, buildVan } from './wrecks-road.js'
import { buildTram, buildBogieFrame } from './wrecks-tram.js'

const models = { car: buildWagon, van: buildVan }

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
      draw(b,v)
    }
    const section=b.build(group)
    section.name=['South Avenue vehicles','North Avenue vehicles','Side street vehicles'][index]
  }
  attachContacts(group,road)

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
