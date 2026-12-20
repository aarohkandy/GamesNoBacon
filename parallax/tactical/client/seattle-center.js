import * as T from 'three'
import { streetscape } from './metro-kit.js'

// Angular size is set from the south quay. Keep the top house clear of the
// transit line and the north-facing skyline gap even at the edge of the map.
export const needle = { x:-132, y:-4, z:-262 }
const tau = 2 * Math.PI
const trim = 0xffedd6, steel = 0x61778a, shadow = 0x374d6e
const bright = 0xffcf83, ivory = 0xffead1, red = 0xff3528

// The tower is far outside the playable light field. Bake the architectural
// lighting per strip, including the dark returns between the white flanges.
export function buildNeedle(scene, low) {
  const kit = streetscape(low)
  const world = kit.frame()
  const white = new T.Color(0xffffff).multiplyScalar(2)
  const lamp = new T.Color(bright).multiplyScalar(3.1)
  const at = (angle,r,y) => [Math.sin(angle)*r, y, Math.cos(angle)*r]
  const bar = (a, b, width, color) => {
    const p = new T.Vector3(...a), q = new T.Vector3(...b)
    const axis = q.clone().sub(p).normalize()
    const cross = new T.Vector3(-a[2],0,a[0]).normalize()
    const along = new T.Vector3().crossVectors(axis,cross).normalize()
    const side = new T.Vector3().crossVectors(along,axis)
    const corner = (v,k) => v.clone().addScaledVector(side,k<2?width:-width)
      .addScaledVector(along,k===1||k===2?width:-width).toArray()
    for(let k=0;k<4;k++) {
      const i=(k+1)%4
      world.quad('light', k===1?steel:color, corner(p,k),corner(p,i),corner(q,i),corner(q,k))
    }
  }
  const belt = (y, r, h, top, paint, count=low?36:72) => {
    for (let i=0; i<count; i++) {
      const a=i*tau/count,b=(i+1)*tau/count
      const tint=typeof paint==='function'?paint(i,a):paint
      world.quad('light',tint, at(a,r,y),at(b,r,y),at(b,top,y+h),at(a,top,y+h))
    }
  }
  // Six flanges sweep in from the three feet and fork out toward the halo.
  const profile=[[0,25.4,2],[20,19.5,2.3],[43,14.1,2.6],[68,11.2,3.1],
    [91,10.4,3.9],[110,11.3,5.3],[128,13.7,7.3],[140,16.7,9.2],[147,18.6,10]]
  for(let i=0;i<3;i++){
    const a=i*tau/3+.34
    for(const s of [-1,1]){
      const edge=(j,pad=0)=>{
        const [y,r,w]=profile[j]
        return at(a+s*Math.atan2(w,r),Math.hypot(w,r)+pad,y)
      }
      for(let j=1;j<profile.length;j++){
        bar(edge(j-1),edge(j),1.08,0x9aafbf)
        bar(edge(j-1,.93),edge(j,.93),.58,trim)
        if(!low)bar(edge(j-1,1.47),edge(j,1.47),.21,white)
      }
    }
    for(const y of [28,52,75,99,122,134]) {
      const [,r,w]=profile.find(([py])=>py>=y)
      const d=Math.atan2(w,r)*.97
      bar(at(a-d,r,y),at(a+d,r,y),.49,0xb8ccdb)
      bar(at(a,4.2,y-1),at(a,r,y),.38,steel)
    }
    bar(at(a,4.8,0),at(a,4.8,147),.86,trim)
    for(const y of [36,111]) {
      bar(at(a,5.8,y),at(a,5.8,y+4.7),1.1,i%2?lamp:0xfc974a)
    }
  }
  belt(-3,5.2,152,5.2,i=>i%4===1?0x7389a4:shadow,18)
  belt(27,18,2,19,steel)
  belt(29,19,3,19.5,i=>i%6===0?steel:0xcea879)
  belt(32,20,.6,20,trim)
  // Exterior ribs, underside of the rotating glass floor, lamp skirt,
  // warm dining rooms and white canopy are independently revolved profiles.
  belt(139,8,5,16,steel)
  belt(144,16,2.6,22,0xffbe73)
  belt(146.6,22,.8,22,shadow)
  belt(147.4,22,4.4,23.5,i=>i%3===1?0x8e674b:i%7===0?0xf0b36e:lamp)
  belt(151.8,23.5,.8,23.6,white)
  belt(152.6,23.6,2,23,shadow)
  belt(154.6,23,1.1,23.2,ivory)
  belt(155.7,23.2,4.1,22.7,i=>i%5===1?0x5e7d94:0x9cbcd1)
  belt(159.8,22.7,.41,23.2,white)
  belt(160.2,23.2,.95,17.2,trim)
  belt(161.1,17.2,2,7,0xebaf72)
  belt(163,7,1.1,6,shadow)
  belt(164,6,1,2.3,steel)
  belt(165,2.3,8.4,.83,trim,12)
  belt(173.4,.83,10.9,.35,steel,10)
  belt(183.55,.74,1,.68,new T.Color(red).multiplyScalar(4),12)
  for(let j=0;j<24;j++){
    const a=j*tau/24
    bar(at(a,9,139),at(a,22.3,146.85),.34,ivory)
    bar(at(a,22.3,146.85),at(a,23.85,151.8),.29,shadow)
    bar(at(a,23.85,152),at(a,24.37,160),.22,trim)
    bar(at(a,24.37,160),at(a,14,161.8),.32,white)
    if(j%3===0)bar(at(a,23.55,158),at(a,25.9,165),.14,steel)
  }
  const material=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,fog:false})
  const tower=kit.finish('Seattle / Space Needle',{light:material})
  tower.position.set(needle.x,needle.y,needle.z)
  scene.add(tower)
}
