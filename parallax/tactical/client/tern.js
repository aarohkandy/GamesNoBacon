import { shuttle } from '../shared/tern-ramp.js'
import { hullFinish } from './orbital-materials.js'
import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { dockyard } from './orbital-geometry.js'

const slate=0x435769, steel=0x8494a0, rubber=0x15222e, iron=0x283b4a
const ember=0xf5732d, ice=0x90deff, white=0xe9f3ff, yellow=0xffb04d
const sides=[-1,1]
const yaw=shuttle.yaw

// Baked in the shuttle's local frame. Four small skid shadows at the exact
// strut locations stay sharp even on the smallest directional shadow map.
function contact(low) {
  const width=14.1, depth=18.4
  const size=low?96:224, pixels=new Uint8Array(size*size*4)
  for(let i=0;i<size*size;i++){
    const x=Math.abs(((i%size+.5)/size-.5)*width), z=(.5-(Math.floor(i/size)+.5)/size)*depth
    const aft=z<0, dx=Math.max(0,Math.abs(x-(aft?3.68:2.25))-.397)
    const dz=Math.max(0,Math.abs(z-(aft?-4.14:4.735))-.895)
    const skid=.94/(1+23*(dx*dx+dz*dz))
    const fuselage=Math.max(0,1-(x/5.1)**2-(z/10.4)**2)
    const nacelle=Math.max(0,1-((x-4.5)/3.8)**2-((z+3.44)/6.3)**2)
    pixels[4*i+3]=255*Math.max(skid,.76*fuselage,.64*nacelle)
  }
  const texture=new THREE.DataTexture(pixels,size,size)
  texture.magFilter=THREE.LinearFilter
  texture.minFilter=THREE.LinearMipmapLinearFilter
  texture.generateMipmaps=texture.needsUpdate=true
  const mesh=new THREE.Mesh(new THREE.PlaneGeometry(width,depth),
    new THREE.MeshBasicMaterial({map:texture,transparent:true,depthWrite:false}))
  mesh.rotation.x=-Math.PI*.5
  mesh.position.y=.021
  mesh.name='Tern / contact'
  return mesh
}

function serviceTower(f,side,low) {
  const x=10.87*side, z=-4.1+side*2.2, top=side>0?6.1:8.35
  f.box(x,.68,z,1.56,1.36,1.38,iron,'hull',true)
  f.box(x,.76,z-.69,1.35,.94,.08,ember,'hull',true)
  for(const s of sides) {
    const a=x+.35*s
    f.box(a,top*.51,z,.18,top,.27,steel,'hull',true)
    f.beam([a,1,z],[a+s*.29,.2,z-.71],.115,slate,'hull',5)
    f.box(a,top-1,z,.23,.53,.32,ember,'hull',true)
  }
  const n=low?5:8
  for(let j=0;j<n;j++){
    const d=(top-1.42)/n, s=j%2?1:-1
    f.beam([x-s*.35,1.36+d*j,z],[x+s*.35,1.36+d*(j+1),z],.065,iron,'hull',4)
  }
  f.box(x,top,z,1.85,.61,.67,rubber,'hull',true)
  for(const dx of [-.57,0,.57]){
    f.box(x+dx,top,z-.337,.50,.36,.06,white,'light',true)
    const u=x+dx, v=z-.373
    f.surface([[u+.225,top-.155,v],[u-.225,top-.155,v],[u-.225,top+.155,v],[u+.225,top+.155,v]],
      side>0?ice:yellow,'light',4)
  }
  f.halo(x,top,z-.412,3.3,side>0?ice:yellow,.72)
  f.box(x+.463,top+.452,z,.12,.34,.12,steel,'hull',true)
  f.box(x+.463,top+.714,z,.205,.22,.205,0xff371a,'beacon',true)
  // Equipment cabinet, hose reel and service ladder under the light rack.
  if(!low){
    f.box(x,1.18,z+1.85,1.64,2.36,1.87,slate,'hull',true)
    f.box(x,2.312,z+1.85,1.71,.084,1.98,steel,'hull',true)
    for(let i=0;i<9;i++)f.box(x,1.6+.061*i,z+.886,1.28,.034,.11,rubber,'hull',true)
    f.beam([x,.78,z+1.15],[x,.78,z+.71],.56,ember,'hull',16,true)
    f.beam([x,.78,z+.73],[x,.78,z+.663],.43,iron,'hull',16,true)
    for(let j=0;j<9;j++)f.box(x+.862*side,.18+.25*j,z+1.85,.105,.052,.77,steel,'hull',true)
  }
}

// The pressure rail secures this apron during matches. Explore replaces
// its centre span with six metal treads and the Tern's service gangway.
export function dockTern(scene,quality='medium',manager=undefined) {
  const low=quality==='low'
  const root=new THREE.Group()
  root.name='Tern / south recovery apron'
  root.position.set(shuttle.x,shuttle.y,shuttle.z)
  root.userData.skipDeckReflection=quality!=='high'
  scene.add(root)
  const hull=new THREE.MeshStandardMaterial({
    ...hullFinish(low?256:512,true),vertexColors:true,metalness:.44,roughness:.78,
    normalScale:new THREE.Vector2(.58,.58),envMapIntensity:.83
  })
  const light=new THREE.MeshBasicMaterial({vertexColors:true})
  const beacon=light.clone()
  const dock=dockyard(quality,{hull,light,beacon})
  // Pad coordinates match world axes. The crew faces the -Z aperture.
  const f=dock.frame(0,0)
  f.box(0,-1.51,0,24.78,2.82,22.68,rubber,'hull',true)
  for(let i=0;i<10;i++)for(let j=0;j<9;j++){
    const x=(i-4.5)*2.48,z=(j-4)*2.52
    f.box(x,-.068,z,2.456,.136,2.498,(i+3*j)%7===0?iron:slate,'hull',true)
  }
  for(const s of sides){
    serviceTower(f,s,low)
    for(let i=-5;i<=5;i++){
      const z=i*2.05
      f.box(s*11.93,.474,z,.092,.95,.092,steel,'hull',true)
      f.box(s*11.93,.935,z,.125,.122,.122,i%3===0?yellow:iron,i%3===0?'light':'hull',true)
      f.box(s*9.37,.01,z,.119,.02,1.08,ember,'hull',true)
    }
    for(const y of [.38,.92])f.beam([s*11.93,y,-10.27],[s*11.93,y,10.27],.047,steel,'hull',5)
    f.box(s*8.92,.005,0,.053,.01,21.52,white,'hull',true)
    for(const z of [-10.62,10.62]){
      f.box(s*10.1,-.14,z,4.54,.34,.72,iron,'hull',true)
      f.box(s*10.1,.045,z,3.6,.052,.13,yellow,'light',true)
    }
  }
  for(let i=-8;i<=8;i++){
    const x=1.45*i
    f.box(x,-.424,-11.37,1.41,.84,.24,iron,'hull',true)
    f.box(x,-.239,-11.51,.97,.116,.054,i%3===0?yellow:ice,'light',true)
    if(i%2===0)f.box(x,.071,-10.92,.234,.142,.238,ice,'light',true)
    if(!low)f.beam([x-.24,.023,9.78],[x+.24,.023,10.33],.061,ember,'hull',4)
  }
  const structure=dock.finish(root)
  structure.name='Tern / service gantry'
  structure.traverse(o=>{o.castShadow=false})
  const fixture=new THREE.Group()
  fixture.rotation.y=yaw
  fixture.name='Tern / berth 04'
  root.add(fixture)
  new GLTFLoader(manager).load('/models/tern.glb',model=>{
    model.scene.traverse(m=>{
      if(!(m instanceof THREE.Mesh))return
      m.material.envMapIntensity=1.11
      m.receiveShadow=true
    })
    fixture.add(contact(low),model.scene)
  },undefined,error=>console.error('Unable to load the Tern rescue shuttle.',error))
  return time=>{
    const phase=time%2.4
    beacon.color.setScalar(.27+5.4*Math.exp(-Math.min((phase-.31)**2,(phase-.57)**2)*190))
  }
}
