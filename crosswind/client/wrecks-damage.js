// Irregular, tapering fragments laid directly over a windscreen or side pane.
// Coordinates below are local to the two-dimensional pane; the supplied
// projection follows its rake, avoiding z-fighting at oblique viewing angles.
export function fracture(b, project, size, spokes = 8) {
  const angles=[]
  const point=(angle,d)=>[Math.cos(angle)*d*size,Math.sin(angle)*d*size]
  function segment(a,c,w0,w1,color) {
    const x=c[0]-a[0],y=c[1]-a[1], length=Math.hypot(x,y) || 1
    const dx=-y/length,dy=x/length
    b.face([
      project(a[0]-w0*dx,a[1]-w0*dy),
      project(a[0]+w0*dx,a[1]+w0*dy),
      project(c[0]+w1*dx,c[1]+w1*dy),
      project(c[0]-w1*dx,c[1]-w1*dy)
    ],color,'glass')
  }
  for(let i=0;i<spokes;i++){
    const t=(i+.7*b.rand())*Math.PI*2/spokes
    angles.push(t)
    const start=point(t,.018)
    const elbow=point(t-.11,.21+.15*b.rand())
    const branch=point(t+.2*b.rand(),.45+b.rand()*.17)
    const tip=point(t-.079+b.rand()*.18,.59+b.rand()*.41)
    const color=i%2 ? 0x838f94 : 0x596c78
    segment(start,elbow,.004,.0026,color)
    segment(elbow,branch,.0026,.0017,color)
    if(!b.low) {
      segment(branch,tip,.0017,.00045,color)
      if (i%2) segment(elbow,point(t+.39,.48),.002,.0007,color)
    }
  }
  for(let i=0;i<spokes;i++) {
    const t=angles[i], next=angles[(i+1)%spokes]
    segment(point(t,.18),point(next,.178),.0018,.0022,i%3?0x809391:0x504b48)
    if(i%3) b.face([project(0,0),project(...point(t,.074)),project(...point(next,.085))],
      i%2?0x171d1b:0x8a928d,'glass')
  }
}

export function warningTape(b,s,offset,y0,z0,y1,z1,width) {
  const a=y1-y0,c=z1-z0,r=Math.hypot(a,c)
  const n=Math.ceil(r/.168)
  const p=(t,d)=>[s*offset,y0 + a*t - d*c/r,z0 + c*t + d*a/r]
  const edge=width*.5
  b.face([p(0,-edge),p(1,-edge),p(1,edge),p(0,edge)],0xe9b753,'paint')
  for(let i=0;i<n;i++) {
    const t=i/n, tilt=.34/n, span=.46/n
    const strip=[p(t,-edge),p(t+span,-edge),p(t+span+tilt,edge),p(t+tilt,edge)]
    for (const point of strip) point[0]+=s*.0018
    b.face(strip,0x201d1b,'rubber')
  }
}

// Chipped seat-height window rim, splintered wood and a partly detached
// warning strip make the damaged bay distinct from its intact neighbors.
export function damagedBay(b,s,z) {
  for (const [i,a] of [.078,-.124,.369].entries()) {
    const y=1.747+i*.182
    const low=y-a/2, high=y+a/2, x=s*(1.355+i*.021)
    const L=z-.54,R=z+.523
    const coords=[[x,low,L],[x,high,R],[x,high+.091,R+.021],[x,high+.114,R-.028],
      [x,high+.126,R+.034],[x,high+.133,R-.146],[x,high+.148,R-.074],[x,high+.154,R-.072],[x,low+.154,L]]
    b.face(coords,i===1 ? 0x997759 : 0x90785e,'paint')
    b.face([[x,low,L],[x,high,R],[x-s*.027,high-.024,R],[x-s*.031,low-.024,L]],0x5c4736,'trim')
    for (const u of [L+.027,R-.05]) {
      b.cyl(x+s*.006,low+(u-L)/(R-L)*a+.075,u,.009,.013,'x',0xb4ad9b,'trim',6)
    }
    if (!b.low) {
      for(let j=0; j<5; j++) {
        const dz=b.rand()*.54,dy=b.rand()*.128
        const v=L+dz, h=low+dy+dz*a/(R-L)
        b.face([[x+s*.002,h,v],[x+s*.002,h+a*.39,v+.409],[x+s*.002,h+.005,v]],0x5e4739,'rubber')
      }
    }
  }
  warningTape(b,s,1.414,1.634,z-.61,2.313,z+.58,.076)
  warningTape(b,s,1.419,2.276,z-.56,1.552,z+.57,.061)
}
