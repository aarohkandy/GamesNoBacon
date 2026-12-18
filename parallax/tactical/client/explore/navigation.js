import { boxes, bounds, mapId } from '../../shared/arena.js'
import { extensions } from '../../shared/extensions.js'

// Forty-centimetre cells on each of two levels. Preserve the street underneath
// catwalks and decks. Stair nodes join the two levels only at the landing.
const tile=.4, edge=.605
const cache=new WeakMap()
function terrain(){
  const solids=boxes.concat(extensions[mapId])
  const left=bounds.minX+.6,top=bounds.minZ+.6
  const w=Math.floor((bounds.maxX-left-edge)/tile)+1
  const h=Math.floor((bounds.maxZ-top-edge)/tile)+1
  const n=w*h
  const height=new Float32Array(n*2)
  height.fill(-1,n)
  function paint(b,r,fn){
    const x0=Math.max(0,Math.ceil((b.x-b.w/2-r-left)/tile))
    const x1=Math.min(w-1,Math.floor((b.x+b.w/2+r-left)/tile))
    const z0=Math.max(0,Math.ceil((b.z-b.d/2-r-top)/tile))
    const z1=Math.min(h-1,Math.floor((b.z+b.d/2+r-top)/tile))
    for(let z=z0;z<=z1;z++)for(let x=x0;x<=x1;x++)fn(x+z*w)
  }
  for(const b of solids)if(b.step || b.role==='deck' || b.role==='pad'){
    const y=(b.y||0)+b.h
    // Enter a stair flight over the tread nose. Skirting the side of a
    // second riser can leave the feet wedged against the next corner.
    paint(b,.361,i=>{
      if(b.step){
        const side = b.w>b.d ? left+i%w*tile-b.x : top+Math.floor(i/w)*tile-b.z
        if(Math.abs(side)>Math.max(b.w,b.d)/2-.19)return
      }
      height[i+n]=Math.max(y,height[i+n])
    })
  }
  for(const b of solids){
    const lo=b.y||0,hi=lo+b.h
    const support=b.step||b.role==='deck'||b.role==='pad'
    // The narrow strip behind the shuttle is 1.12 m across.
    const tight=mapId==='cape' && (b.role==='craft'||b.role==='bridge')
    const margin=tight ? .465 : edge
    paint(b,support ? .361 : margin,i=>{
      if(lo<1.83 && hi>.001)height[i]=-1
      const floor=height[i+n]
      if(floor>=0&&lo<floor+1.83&&hi>floor+.001){
        height[i+n]=-1
      }
    })
  }

  const col=x=>Math.round((x-left)/tile),row=z=>Math.round((z-top)/tile)
  const point=i=>({x:left+i%w*tile,z:top+Math.floor((i%n)/w)*tile,y:height[i]})
  const directions=[1,-1,w,-w]
  // Pack valid cardinal links once. A step pair can span two treads.
  const links=new Int32Array(n*8).fill(-1)
  for(let i=0;i<height.length;i++){
    const y=height[i]
    if(y<0)continue
    for(let j=0;j<4;j++){
      const other=i+directions[j]
      if(other<0||other>=2*n||Math.floor(i/n)!==Math.floor(other/n))continue
      if(j<2 && Math.abs(other%w-i%w)!==1)continue
      let k=other
      if(height[k]<0 || Math.abs(height[k]-y)>.405)k=other<n?other+n:other-n
      if(height[k]>=0 && Math.abs(height[k]-y)<=.405)links[4*i+j]=k
    }
  }
  function cell(p,r=3){
    const x=col(p.x),z=row(p.z)
    let best=-1,d=Infinity
    for(let a=Math.max(0,z-r);a<=Math.min(h-1,z+r);a++)for(let b=Math.max(0,x-r);b<=Math.min(w-1,x+r);b++){
      for(let i=b+a*w;i<n*2;i+=n){
        if(height[i]<0)continue
        const dist=(left+b*tile-p.x)**2+(top+a*tile-p.z)**2+3*(height[i]-p.y)**2
        if(dist<d){best=i;d=dist}
      }
    }
    return best
  }
  function straight(a,b){
    const dx=b.x-a.x,dz=b.z-a.z
    const steps=Math.ceil(Math.hypot(dx,dz)*5)
    let y=a.y
    for(let j=1;j<=steps;j++){
      const i=col(a.x+dx*j/steps)+w*row(a.z+dz*j/steps)
      const low=height[i],high=height[i+n]
      if(high>=0&&Math.abs(high-y)<=.405)y=high
      else if(low>=0&&y<=.405)y=low
      else return false
    }
    return Math.abs(b.y-y)<.41
  }
  return {cell,point,straight,links,size:n*2}
}

export function wayfinder(){
  let land=cache.get(boxes)
  if(!land)cache.set(boxes,land=terrain())
  const {size,point,cell,links,straight}=land
  const heightShift=(a,b)=>Math.abs(point(a).y-point(b).y)>.1
  const toward=new Int32Array(size), queue=new Int32Array(size)
  const goals=new Map()
  let key,front=0,end=0
  function reset(stops,mask){
    toward.fill(-1)
    goals.clear()
    key=mask
    front=end=0
    for(const stop of stops){
      if(stop.found)continue
      const i=cell(stop)
      if(i<0)continue
      goals.set(i,stop)
      queue[end++]=i
      toward[i]=i
    }
  }
  // Lazily grow a shared field from every signal still missing. Once reached,
  // revisiting a junction requires no new search until a recording changes.
  return function path(position,stops,mask){
    if(mask!==key || key==null)reset(stops,mask)
    let i=cell(position)
    if(i<0||!end)return null
    while(toward[i]===-1 && front<end){
      const from=queue[front++]
      for(let j=4*from;j<4*from+4;j++){
        const node=links[j]
        if(node<0||toward[node]!==-1)continue
        toward[node]=from
        queue[end++]=node
      }
    }
    if(toward[i]<0)return null
    const route=[point(i)]
    let prev=i,last=i
    while(i!==toward[i]){
      i=toward[i]
      // Keep bends and grade transitions. Coalesce straight sections now so
      // smoothing a long walk does not scale with the number of path tiles.
      if(last!==prev && (last-prev!==i-last || heightShift(last,i)))route.push(point(last))
      prev=last
      last=i
    }
    const goal=goals.get(i)
    route.push(point(i))
    const path=[]
    let distance=0,k=0
    while(k<route.length-1){
      const a=route[k]
      let j=k+1
      for(let b=route.length-1;b>j;b--)if(straight(a,route[b])){j=b;break}
      const next=route[j]
      path.push(next)
      distance+=Math.hypot(a.x-next.x,a.z-next.z,a.y-next.y)
      k=j
    }
    const lastPoint=path.at(-1)
    if(!lastPoint||Math.hypot(goal.x-lastPoint.x,goal.z-lastPoint.z)>.02)path.push(goal)
    return {goal,path,distance}
  }
}
