import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { Player,World } from '../src/world'

const run={forward:1,strafe:0,run:true,jump:false}
describe('walkable three-dimensional world',()=>{
  it('blocks thin walls, clips rays and slides along an edge',()=>{
    const w=new World(), p=new Player()
    w.floor(0,0,100,100,0)
    w.solid(0,22,99,.035,0,4)
    for(let i=0;i<12;i++) p.step(w,{...run,strafe:.4},.1)
    expect(p.z).toBeGreaterThan(22.3)
    expect(p.x).toBeGreaterThan(3)
    expect(w.obstruction({x:0,y:1,z:27},{x:0,y:0,z:-1},12)).toBeCloseTo(4.9825)
    expect(w.obstruction({x:0,y:10,z:27},{x:0,y:0,z:-1},12)).toBe(12)
  })
  it('ascends and descends ramps in either direction, keeping the water edge safe',()=>{
    const w=new World(),p=new Player()
    w.floor(0,26,10,6,0)
    w.ramp(0,23,0,11,4,0,4)
    w.floor(0,8,10,6,4)
    for(let i=0;i<90;i++)p.step(w,run,1/30)
    expect(p.y).toBeCloseTo(4)
    expect(p.z).toBeCloseTo(5,0)
    for(let i=0;i<180;i++)p.step(w,{...run,forward:-1},1/60)
    expect(p.y).toBeCloseTo(0)
    expect(p.z).toBeCloseTo(29,0)
  })
  it('allows jumping to land, then brakes immediately on tracking loss',()=>{
    const w=new World(),p=new Player()
    w.floor(0,0,100,100,0)
    p.step(w,{...run,jump:true},.05)
    expect(p.grounded).toBe(false)
    for(let i=0;i<60;i++)p.step(w,run,1/60)
    expect(p.y).toBe(0)
    p.stop()
    expect([p.speed,p.vx,p.vz]).toEqual([0,0,0])
  })
  it('packs mixed indexed, non-indexed and transformed static geometry',()=>{
    const w=new World(),mat=new THREE.MeshStandardMaterial({color:0x55ff46})
    for(const geometry of [new THREE.BoxGeometry(),new THREE.BoxGeometry().toNonIndexed()]){
      const m=new THREE.Mesh(geometry,mat)
      m.position.x=3
      w.static.add(m)
    }
    w.bake()
    const g=(w.scene.children[0] as THREE.Mesh).geometry
    expect(g.index?.count).toBe(72)
    expect(g.attributes.position.getX(0)).toBe(3.5)
    expect(g.attributes.color.getY(0)).toBeGreaterThan(.7)
  })
})
