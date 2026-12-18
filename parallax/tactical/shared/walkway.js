// A cut reuses the combat wall's precise thickness and height. The renderer
// keeps removable panels separate while exploration replaces only those solids.
export function cutRail(rail,alongX,openings) {
  const length=alongX?'w':'d', coordinate=alongX?'x':'z'
  const start=rail[coordinate]-rail[length]/2,end=start+rail[length]
  const sections=[],gates=[]
  const part=(a,b)=>({...rail,[coordinate]:(a+b)*.5,[length]:b-a})
  let cursor=start
  for(const [a,b] of openings) {
    sections.push(part(cursor,a))
    gates.push(part(a,b))
    cursor=b
  }
  sections.push(part(cursor,end))
  return {rail,sections,gates}
}

export function block(role,l,t,r,b,h,y=0,tone=0){
  return {kind:'walkway',role,x:(l+r)*.5,z:(t+b)*.5,w:r-l,d:b-t,y,h,tone,step:role==='stair'}
}

// Follow all exterior faces of a union of rectangular decks. Keep continuous
// spans on the same line in one box, excluding seams and entry points.
export function perimeter(slabs,opening) {
  const posts=[]
  const xs=[...new Set(slabs.flatMap(p=>[p.l,p.r]))]
  const zs=[...new Set(slabs.flatMap(p=>[p.t,p.b]))]
  function inside(x,z) {
    return slabs.some(p=>p.l<=x&&x<p.r&&p.t<=z&&z<p.b)
  }
  function sweep(lines,breaks,horizontal) {
    breaks.sort((a,b)=>a-b)
    for(const line of lines) {
      if(opening(line,horizontal))continue
      let start=0,previous=0
      for(const end of breaks) {
        const x=horizontal?end:line,z=horizontal?line:end
        const outside=horizontal?inside(x,z-.01):inside(x-.01,z)
        const facing=Number(inside(x,z))-Number(outside)
        if(facing!==previous) {
          const mid=line+.066*previous
          if(previous) posts.push(horizontal
            ?block('rail',start,mid-.066,end,mid+.066,1.24)
            :block('rail',mid-.066,start,mid+.066,end,1.24))
          start=end
          previous=facing
        }
      }
    }
  }
  sweep(xs,zs,false)
  sweep(zs,xs,true)
  return posts
}
