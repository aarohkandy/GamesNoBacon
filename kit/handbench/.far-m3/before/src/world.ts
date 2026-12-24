import * as THREE from 'three'
import { batchGeometry } from './batch'

export type Pos = { x:number; y:number; z:number }
export type Rect = { x:number; z:number; width:number; depth:number }
type Solid = Rect & {bottom:number;top:number}
type Floor = Rect & {y:number}
type Ramp = Rect & {x1:number;z1:number;y1:number;dx:number;dz:number;rise:number}
export interface Motion {
  forward:number; strafe:number; run:boolean; jump:boolean
}
const inside = (x:number,z:number,b:Rect,pad=0) =>
  Math.abs(x-b.x)<=b.width*.5+pad && Math.abs(z-b.z)<=b.depth*.5+pad

/** Lightweight terrain queries and fixed-size substeps keep ramps and small rails stable at any FPS. */
export class World {
  readonly scene = new THREE.Scene()
  readonly static = new THREE.Group()
  readonly floors:Floor[] = []
  readonly solids:Solid[] = []
  readonly ramps:Ramp[] = []
  private animations:((t:number,dt:number)=>void)[]=[]
  floor(x:number,z:number,width:number,depth:number,y:number) {
    this.floors.push({x,z,width,depth,y})
  }
  solid(x:number,z:number,width:number,depth:number,bottom=0,top=50) {
    this.solids.push({x,z,width,depth,bottom,top})
  }
  ramp(x1:number,z1:number,x2:number,z2:number,width:number,y1:number,y2:number) {
    const dx=x2-x1,dz=z2-z1
    if (!!dx===!!dz) throw Error('Ramp must follow exactly one axis')
    this.ramps.push({x:(x1+x2)/2,z:(z1+z2)/2,width:Math.abs(dx)||width,depth:Math.abs(dz)||width,
      x1,z1,y1,dx,dz,rise:y2-y1})
  }
  animate(callback:(t:number,dt:number)=>void) {this.animations.push(callback)}
  tick(t:number,dt:number) {for(const update of this.animations) update(t,dt)}
  bake() {batchGeometry(this.static,this.scene)}
  /** Select only the highest floor the player's feet can reach, including overlapping bridges. */
  ground(x:number,z:number,ceiling=Infinity) {
    let y = -Infinity
    for (const b of this.floors) {
      if (b.y<=ceiling && b.y>y && inside(x,z,b,.015)) y=b.y
    }
    for (const b of this.ramps) {
      if (!inside(x,z,b,.025)) continue
      const height=b.y1+b.rise*THREE.MathUtils.clamp(b.dx?(x-b.x1)/b.dx:(z-b.z1)/b.dz,0,1)
      if (height<=ceiling && height>y) y=height
    }
    return y
  }
  blocked(x:number,y:number,z:number,radius=.32) {
    for(const b of this.solids) {
      if(b.bottom>y+1.78 || b.top<y+.21 || !inside(x,z,b,radius)) continue
      const dx = Math.max(0,Math.abs(x-b.x)-b.width/2)
      const dz = Math.max(0,Math.abs(z-b.z)-b.depth/2)
      if(dx*dx+dz*dz < radius*radius) return true
    }
    return false
  }
  /** Distance to the first occupied slab along a normalized aim ray. */
  obstruction(origin:Pos,dir:Pos,max:number) {
    const ix=1/(dir.x||1e-9),iy=1/(dir.y||1e-9),iz=1/(dir.z||1e-9)
    for(const s of this.solids) {
      const ax=(s.x-s.width/2-origin.x)*ix,bx=(s.x+s.width/2-origin.x)*ix
      const az=(s.z-s.depth/2-origin.z)*iz,bz=(s.z+s.depth/2-origin.z)*iz
      const ay=(s.bottom-origin.y)*iy,by=(s.top-origin.y)*iy
      const near=Math.max(0,Math.min(ax,bx),Math.min(az,bz),Math.min(ay,by))
      const far=Math.min(max,Math.max(ax,bx),Math.max(az,bz),Math.max(ay,by))
      if(near<=far) max=near
    }
    return max
  }
}
export class Player {
  x=0; y=0; z=27; yaw=0; pitch=0
  grounded=true; speed=0; stride=0
  vx=0; vz=0; vy=0
  reset(pos:Pos={x:0,y:0,z:27},yaw=0) {
    this.x=pos.x;this.y=pos.y;this.z=pos.z;this.yaw=yaw;this.pitch=0
    this.grounded=true;this.vy=this.stride=0;this.stop()
  }
  stop() {this.vx=this.vz=this.speed=0}
  step(world:World,controls:Motion,dt:number) {
    const {forward,strafe,run,jump}=controls
    const k=(run?9.5:5.2)/Math.max(1,Math.hypot(forward,strafe))
    const c=Math.cos(this.yaw),s=Math.sin(this.yaw)
    const gain=1-Math.exp(-dt*20)
    this.vx+=((strafe*c-forward*s)*k-this.vx)*gain
    this.vz+=((-forward*c-strafe*s)*k-this.vz)*gain
    if(jump && this.grounded){this.vy=6.4;this.grounded=false}
    const steps=Math.max(1,Math.ceil(dt/.014)), h=dt/steps
    const startX=this.x,startZ=this.z
    for(let i=0;i<steps;i++){
      const advance=(x:number,z:number) => {
        const floor=world.ground(x,z,this.y+.33)
        if(!Number.isFinite(floor) || world.blocked(x,Math.max(floor,this.y),z)) return false
        this.x=x;this.z=z
        if(this.grounded && Math.abs(floor-this.y)<.42) this.y=floor
        return true
      }
      if(!advance(this.x+this.vx*h,this.z)) this.vx=0
      if(!advance(this.x,this.z+this.vz*h)) this.vz=0
      const floor=world.ground(this.x,this.z,this.y+.33)
      this.vy-=18*h
      this.y+=this.vy*h
      this.grounded=this.y<=floor
      if(this.grounded){this.y=floor;this.vy=0}
    }
    const distance=Math.hypot(this.x-startX,this.z-startZ)
    this.speed=distance/Math.max(.0001,dt)
    this.stride+=this.grounded?distance*1.95:0
  }
}
