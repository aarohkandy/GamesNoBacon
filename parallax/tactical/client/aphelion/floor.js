import * as T from 'three'
import { center,height,landing } from '../../shared/cupola.js'
import { reflectionPass } from '../deck-reflection.js'
import { deep,slate,tar,gilt,cyan,teal,ice,zinc,amber,sides } from './palette.js'

// The glazed spine and the lounge share one horizontal reflecting plane.
// Both are above the older catapults. The original mirror remains active
// only below the upper stair or outside the habitat's sight lines.
export function upperMirror(scene){
  const cabin=scene.getObjectByName('Aphelion / port habitat')
  if(!cabin)return null
  const floor=cabin.getObjectByName('Aphelion / polished gallery')
  const coverage=new T.Box3(new T.Vector3(-15.5,-19.5,0),new T.Vector3(43.5,19.5,0))
  const uniforms=cabin.userData.reflection
  const draw=reflectionPass(scene,floor,uniforms,height,coverage)
  function mirror(time,camera,renderer,quality){
    const {x,y,z}=camera.position
    const active=cabin.visible&&x< -40&&y>height+.04&&y<15.63&&z> -22&&z<27
    if(active)draw(time,camera,renderer,quality)
    else uniforms.deckBlend.value=0
    return active
  }
  mirror.refreshOmissions=draw.refreshOmissions
  return mirror
}

export function polishedDeck(group,m){
  function floor(x,z,w,d,name,tint){
    const geometry=new T.PlaneGeometry(w,d)
    const {position,uv}=geometry.attributes
    const c=new T.Color(tint)
    const colors=new Float32Array(position.count*3)
    for(let i=0;i<position.count;i++){
      uv.setXY(i,(position.getX(i)+x)*.227,(position.getY(i)-z)*.226)
      c.toArray(colors,i*3)
    }
    geometry.setAttribute('color',new T.BufferAttribute(colors,3))
    geometry.computeBoundingSphere()
    const mesh=new T.Mesh(geometry,m)
    mesh.name=name
    mesh.rotation.x=-Math.PI*.5
    mesh.position.set(x,height,z)
    mesh.userData.skipDeckReflection=true
    group.add(mesh)
  }
  floor(center,.5,31,39,'Aphelion / polished gallery',0x657177)
  floor(-54,(landing+11.64)/2,28,landing-11.64,'Aphelion / bridge floor',0x72818a)
}

export function floorSeams(dock){
  dock.locate(-83,0)
  const f=dock.frame(center,0)
  const metal=(x,z,w,d,tone)=>f.surface([[x-w/2,height+.002,z+d/2],[x+w/2,height+.002,z+d/2],
    [x+w/2,height+.002,z-d/2],[x-w/2,height+.002,z-d/2]],tone,'trim')
  for(let i=-5;i<=5;i++)metal(i*2.61,0,.013,37.3,deep)
  for(let i=-9;i<=9;i++)metal(0,i*1.98,29.95,.015,tar)
  for(const side of sides) {
    metal(side*2.34,.47,.14,37.99,teal)
    metal(side*2.56,.47,.048,37.99,gilt)
    for(let j=-8;j<=9;j++){
      const z=j*1.98-.82
      f.box(side*2.342,height+.004,z,.149,.004,.56,tar,'trim')
      f.box(side*2.342,height+.009,z,.071,.008,.456,j< -2?cyan:amber,'light')
      if(!dock.low)for(const x of [1,2,3,4,5]){
        f.box(side*(x*2.61+.113),height+.007,z,.133,.006,.082,slate,'trim')
        f.box(side*(x*2.61+.113),height+.011,z,.085,.004,.039,zinc,'trim')
      }
    }
    for(let j=0;j<4;j++) {
      const z=-6.7-j*2.669
      f.box(side*3.87,height+.026,z,.17,.043,2.421,tar,'trim',true)
      f.box(side*3.87,height+.06,z,.082,.041,2.217,ice,'light',true)
    }
  }
  const bridge=dock.frame(0,0)
  dock.locate(-57,12)
  for(const side of sides) {
    const z=13.35+side*1.31
    bridge.box(-56.74,height+.009,z,22.595,.012,.129,deep,'trim',true)
    for(let i=0;i<11;i++){
      const x=-67+i*2
      bridge.box(x,height+.015,z,1.707,.009,.044,ice,'light',true)
      bridge.box(x-.98,height+.007,13.35,.042,.012,3.256,tar,'trim',true)
    }
  }
}
