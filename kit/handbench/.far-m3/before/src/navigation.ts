import type { Pos, Rect, World } from './world'

const step = .75
const clearance = .405 // Covers even a thin wall lying exactly halfway between samples.
const approach = 1.5
const hits = (b:World['solids'][number], x:number,y:number,z:number,r:number) => {
  if (b.bottom>y+1.78 || b.top<y+.21) return false
  const dx=Math.max(0,Math.abs(x-b.x)-b.width/2)
  const dz=Math.max(0,Math.abs(z-b.z)-b.depth/2)
  return dx*dx+dz*dz<r*r
}
const distance = (a:Pos,b:Pos) => Math.hypot(a.x-b.x, a.y-b.y, a.z-b.z)
type Cell = Pos & {
  index:number; layer?:Cell; surface:Rect; blocked:boolean
  cost:number; key:number; heap:number; next?:Cell
}

/**
 * A reverse A* search leaves a reusable shortest-path tree rooted at the objective.
 * Re-routing after a detour simply continues the same search. Build after all
 * static walk surfaces and collisions have been registered.
 */
export class Navigator {
  private grid:(Cell|undefined)[]=[]
  private walls:World['solids'][]=[]
  private width=0
  private x0=0
  private z0=0
  private goal?:Pos
  private origin!:Pos
  private queue:Cell[]=[]
  private touched:Cell[]=[]
  private endsAtGoal=false

  constructor(private world:World) {}

  route(start:Pos,goal:Pos):Pos[] {
    const floor=this.world.ground(start.x,start.z,start.y+.33)
    if(!Number.isFinite(floor)) return []
    const from={x:start.x,y:floor,z:start.z}
    const exact=Math.abs(this.world.ground(goal.x,goal.z,goal.y+.33)-goal.y)<.08 &&
      !this.world.blocked(goal.x,goal.y,goal.z)
    if(exact && this.clear(from,goal)) return distance(from,goal)<.001?[]:[{...goal}]
    if(!this.width) this.build()
    if(!this.width) return []
    if(!this.goal || distance(this.goal,goal)>.01){
      this.goal={...goal}
      this.origin=from
      this.endsAtGoal=exact
      this.queue.length=0
      for(const cell of this.touched) {
        cell.cost=Infinity
        cell.next=undefined
        cell.heap=0
      }
      this.touched.length=0
      for(const cell of this.near(goal)) {
        if(!exact || this.clear(cell,goal)) this.push(cell,distance(goal,cell))
      }
    }
    const entry=this.near(from).find(cell=>this.clear(from,cell))
    if(!entry) return []
    while(this.queue.length && entry.heap!==-1) this.expand()
    if(entry.heap!==-1) return []
    const path:Pos[]=[from]
    for(let cell:Cell|undefined=entry;cell;cell=cell.next) path.push({x:cell.x,y:cell.y,z:cell.z})
    if(this.endsAtGoal) path.push({...goal})
    return this.smooth(path)
  }

  private build() {
    const {floors,ramps,solids}=this.world
    const surfaces=[...floors,...ramps]
    if(!surfaces.length) return
    this.x0=Math.floor(Math.min(...surfaces.map(b=>b.x-b.width/2))/step)-3
    this.z0=Math.floor(Math.min(...surfaces.map(b=>b.z-b.depth/2))/step)-3
    this.width=Math.ceil(Math.max(...surfaces.map(b=>b.x+b.width/2))/step)-this.x0+4
    const rows=Math.ceil(Math.max(...surfaces.map(b=>b.z+b.depth/2))/step)-this.z0+4
    this.grid=new Array(this.width*rows)
    const raster=(r:Rect,pad:number,visit:(index:number,x:number,z:number)=>void)=>{
      const left=Math.max(this.x0,Math.ceil((r.x-r.width/2-pad)/step))
      const right=Math.min(this.x0+this.width-1,Math.floor((r.x+r.width/2+pad)/step))
      const top=Math.max(this.z0,Math.ceil((r.z-r.depth/2-pad)/step))
      const bottom=Math.min(this.z0+rows-1,Math.floor((r.z+r.depth/2+pad)/step))
      for(let j=top;j<=bottom;j++) for(let i=left;i<=right;i++) {
        visit((j-this.z0)*this.width+i-this.x0,i*step,j*step)
      }
    }
    // Keep separate layers for bridges and their underpasses.
    for(const surface of surfaces) raster(surface,.015,(index,x,z)=>{
      const y='y' in surface?surface.y:surface.y1+surface.rise*Math.min(1,Math.max(0,
        surface.dx?(x-surface.x1)/surface.dx:(z-surface.z1)/surface.dz))
      for(let c=this.grid[index];c;c=c.layer) {
        if(Math.abs(c.y-y)<.01) return
      }
      this.grid[index]={x,y,z,index,layer:this.grid[index],surface,blocked:false,cost:Infinity,key:0,heap:0}
    })
    // Broad-phase wall lists also accelerate the continuous smoothing pass.
    for(const b of solids) raster(b,clearance+step/2,(index,x,z)=>{
      const walls=this.walls[index]??=[]
      walls.push(b)
      for(let c=this.grid[index];c;c=c.layer) {
        if(hits(b,x,c.y,z,clearance)) c.blocked=true
      }
    })
  }

  private near(p:Pos) {
    const nearby:Cell[]=[]
    const cx=Math.round(p.x/step)-this.x0,cz=Math.round(p.z/step)-this.z0
    for(let j=cz-2;j<=cz+2;j++) for(let i=cx-2;i<=cx+2;i++){
      for(let c=this.grid[j*this.width+i];c;c=c.layer){
        if(!c.blocked && distance(p,c)<=approach) nearby.push(c)
      }
    }
    return nearby.sort((a,b)=>distance(a,p)-distance(b,p))
  }

  /** Always test the continuous route on the real physics surfaces before showing it. */
  private clear(a:Pos,b:Pos) {
    const n=Math.max(1,Math.ceil(Math.hypot(b.x-a.x,b.z-a.z)/.16))
    let y=a.y
    for(let i=1;i<=n;i++) {
      const x=a.x+(b.x-a.x)*i/n,z=a.z+(b.z-a.z)*i/n
      const next=this.world.ground(x,z,y+.33)
      if(Math.abs(next-y)>.34) return false
      const radius=i===n ? .32 : .355
      const index=(Math.round(z/step)-this.z0)*this.width+Math.round(x/step)-this.x0
      const nearby=this.width ? this.walls[index] : this.world.solids
      if(nearby) for(const wall of nearby){
        if(hits(wall,x,Math.max(y,next),z,radius)) return false
      }
      y=next
    }
    return Math.abs(y-b.y)<.08
  }

  private smooth(path:Pos[]) {
    const result:Pos[]=[]
    let at=0
    while(at<path.length-1) {
      // Exponential probes keep a long open avenue cheap without testing every endpoint.
      let hit=at,limit=path.length
      for(let skip=1;hit<path.length-1;skip*=2){
        const test=Math.min(at+skip,path.length-1)
        if(!this.clear(path[at],path[test])) {limit=test;break}
        hit=test
      }
      while(limit-hit>1) {
        const mid=(hit+limit)>>1
        if(this.clear(path[at],path[mid])) hit=mid
        else limit=mid
      }
      if(hit===at) return []
      if(distance(path[at],path[hit])>.001) result.push(path[hit])
      at=hit
    }
    return result
  }

  // Binary heap positions are one-based. Zero means unseen, -1 means settled.
  private push(c:Cell,cost:number,next?:Cell) {
    if(!c.heap) this.touched.push(c)
    c.cost=cost
    c.next=next
    const dx=Math.abs(c.x-this.origin.x),dz=Math.abs(c.z-this.origin.z)
    c.key=cost+Math.max(dx,dz)+(Math.SQRT2-1)*Math.min(dx,dz)
    const q=this.queue
    let i=c.heap?c.heap-1:q.length
    while(i>0){
      const parent=(i-1)>>1
      if(q[parent].key<=c.key) break
      q[i]=q[parent]
      q[i].heap=i+1
      i=parent
    }
    q[i]=c
    c.heap=i+1
  }

  private expand() {
    const q=this.queue,c=q[0],last=q.pop()!
    c.heap=-1
    if(q.length) {
      let i=0
      while(2*i+1<q.length) {
        let child=2*i+1
        if(child+1<q.length && q[child+1].key<q[child].key) child++
        if(q[child].key>=last.key) break
        q[i]=q[child]
        q[i].heap=i+1
        i=child
      }
      q[i]=last
      last.heap=i+1
    }
    const directions=[1,-1,this.width,-this.width]
    // A diagonal requires both perpendicular neighbours to be passable.
    let open=0
    for(let d=0;d<8;d++) {
      const dx=d&1, dz=2+((d>>1)&1)
      if(d>=4 && (!(open&(1<<dx)) || !(open&(1<<dz)))) continue
      const offset=d<4?directions[d]:directions[dx]+directions[dz]
      for(let candidate=this.grid[c.index+offset];candidate;candidate=candidate.layer) {
        if(candidate.blocked || Math.abs(candidate.y-c.y)>.55) continue
        if(candidate.surface!==c.surface && !this.clear(candidate,c)) continue
        if(d<4) open|=1<<d
        const cost=c.cost+(d<4?step:step*Math.SQRT2)
        if(candidate.heap!==-1 && cost<candidate.cost) this.push(candidate,cost,c)
      }
    }
  }
}
