import * as THREE from 'three'
import type { World } from './world'
import { buildSkyline } from './skyline'

export function buildPort(w:World) {
  w.floor(0,-26,88,148,0)
  const cube=new THREE.BoxGeometry()
  const materials=new Map<number,THREE.Material>()
  const box=(x:number,y:number,z:number,dx:number,dy:number,dz:number,c:number,lit=true)=>{
    const key=lit?c:-c
    if(!materials.has(key)) materials.set(key,lit?new THREE.MeshStandardMaterial({color:c}):new THREE.MeshBasicMaterial({color:c}))
    const m=new THREE.Mesh(cube,materials.get(key)!)
    m.position.set(x,y,z);m.scale.set(dx,dy,dz)
    w.static.add(m)
    return m
  }
  // Inlaid brass strips and old trolley lines run the length of the promenade.
  box(0,-2.02,-26,88,4,148,0x324451)
  for(let i=0;i<37;i++){
    box(-44.015,-.61,46-i*4,.12,1.2,3.95,0x697279)
    box(-44.12,-.7,48-i*4,.36,1.48,.28,0x243944)
  }
  for(const x of [-34,0]) {
    for(const sign of [-1,1]){
      box(x+sign*3.43,.009,-26,.14,.018,147.95,0x3a5560)
      box(x+sign*3.38,.019,-26,.043,.006,147.95,0xe6b570)
      box(x+sign*3.7,.009,-26,.038,.018,147.95,0xe4d5b4)
      for(let i=0;i<37;i++){
        const z=46-i*4
        box(x+sign*3.42,.023,z,.085,.01,.42,0xa2f4df,false)
        box(x+sign*3.88,.008,z,.24,.016,.05,0xedce93)
      }
    }
    for(let i=0;i<12;i++){
      const z=43-i*12
      box(x+2.86,.014,z,.58,.025,1.35,0x43545c)
      for(let j=0;j<9;j++)box(x+2.86,.03,z-.53+j*.13,.47,.014,.04,0x263d48)
    }
  }
  for(const z of [-76,-20]) {
    for(const s of [-1,1]){
      box(20.5,.012,z+s*2.75,33,.02,.09,0x894f39)
      for(let i=0;i<17;i++) box(4.5+i*2,.015,z+s*2.6,1.35,.017,.08,0xffce85)
    }
  }
  for(const z of [6,-92]){
    for(const [r,t,c] of [[2.55,.16,0x214553],[2.8,.055,0xf3ca84],[3.02,.048,0xd9e8cb],[4.8,.11,0x405866],[4.98,.04,0xefe2c2]]){
      const ring=new THREE.Mesh(new THREE.RingGeometry(r-t,r,96),new THREE.MeshStandardMaterial({color:c}))
      ring.rotation.x=-Math.PI/2;ring.position.set(0,.029,z);w.static.add(ring)
    }
    for(let i=0;i<32;i++){
      const a=i*Math.PI/16
      box(Math.sin(a)*4.55,.013,z+Math.cos(a)*4.55,.06,.023,i%4===0?.42:.18,0xffe1a7).rotation.y=a
    }
  }
  // Raised land, seawalls and towers beyond the pedestrian zone.
  buildSkyline(w)
  box(0,-3,-164,130,5,110,0x47616b)
  box(-14,-4.06,-217,360,7,125,0x394a60)
  box(175,-4.03,-24,143,7,312,0x47616b)
  box(40,-4,110,180,7,115,0x47616b)
  // A high-speed line curves past the rear portico. Windows show the speed at a glance.
  box(12,8.4,52,139,1.35,4,0x405769)
  for(let i=0;i<8;i++) box(-47+i*18,3,52,2.6,10.5,3,0x34455a)
  const train=new THREE.Group()
  for(let i=0;i<3;i++){
    const shell=new THREE.Mesh(cube,new THREE.MeshStandardMaterial({color:0xcfd1bb}))
    shell.scale.set(10.5,2.6,3); shell.position.x=i*11;train.add(shell)
    const window=new THREE.Mesh(cube,new THREE.MeshBasicMaterial({color:0xffc384}))
    window.scale.set(9.7,.92,3.04);window.position.set(i*11,.2,0);train.add(window)
  }
  train.position.set(52,10.6,52)
  w.scene.add(train)
  w.animate(t=>{train.position.x=128-((t*11+20)%286)})
}

/** A soft contact patch for moving characters. It stays visible on low graphics. */
export function shadowMap() {
  const n=64,bytes=new Uint8Array(n*n*4)
  for(let i=0;i<n*n;i++){
    const r=Math.hypot(i%n-31.5,Math.floor(i/n)-31.5)/32
    bytes.set([255,255,255,Math.round(Math.max(0,1-r*r)**2*175)],4*i)
  }
  const tex=new THREE.DataTexture(bytes,n,n)
  tex.magFilter=THREE.LinearFilter
  tex.needsUpdate=true
  return tex
}
