// Small turned profiles share the architectural batches. Vertical surfaces
// are swept around the y-axis; the clock is a separate radial texture fan.
const brass=0xc6a572, black=0x302f2d, ivory=0xe0d6bf

export function turned(f,u,y,v,rings,tint,mat,sides=10) {
  const q=(angle,ring)=>f.pt(u+ring[1]*Math.cos(angle),y+ring[0],v-ring[1]*Math.sin(angle))
  for (let j=1;j<rings.length;j++) {
    const low=rings[j-1], high=rings[j]
    for (let i=0;i<sides;i++) {
      const a=i*Math.PI*2/sides, b=(i+1)*Math.PI*2/sides
      f.quad(mat,tint,q(a,low),q(b,low),q(b,high),q(a,high))
    }
  }
}

// A swan-necked enamel lamp reaching out over a sign board. A dead one keeps
// its shade and a dull bulb.
export function gooseneck(f,u,y,v,reach,on) {
  // Low quality keeps only the painted pools on the board.
  f.detail(() => {
  const neck=[[0,.02],[.07,reach*.45],[.085,reach*.75],[.03,reach]]
  for (let i=1;i<neck.length;i++) {
    f.beam([u,y+neck[i-1][0],v+neck[i-1][1]],[u,y+neck[i][0],v+neck[i][1]],.017,black,'iron',5)
  }
  turned(f,u,y-.1,v+reach,[[0,.135],[.02,.14],[.078,.078],[.12,.036],[.132,.001]],0x2e4a40,'iron',12)
  turned(f,u,y-.1,v+reach,[[-.04,.001],[-.022,.042],[.012,.05]],on?0xffc477:0x4a4a46,on?'fixture':'glass',8)
  })
}

export function clockFace(f,art,height,radius,metal) {
  const uv=art.signs.tiles[32]
  const pt=(a,r,z)=>f.pt(Math.cos(a)*r,height+Math.sin(a)*r,z)
  const ink=(a,r)=>[(uv[0]+uv[2]+Math.cos(a)*r*(uv[2]-uv[0]))*.5,
    (uv[1]+uv[5]+Math.sin(a)*r*(uv[5]-uv[1]))*.5]
  const rim=metal?0x455a5e:brass
  const segments=36
  for (let i=0;i<segments;i++) {
    const a=i*Math.PI*2/segments,b=(i+1)*Math.PI*2/segments
    const band=(r1,r2,z1,z2,colour)=>f.quad('iron',colour,pt(a,r1,z1),pt(a,r2,z2),pt(b,r2,z2),pt(b,r1,z1))
    band(radius,radius,.165,0,rim)
    band(radius*.949,radius,.189,.165,rim)
    band(radius*.9,radius*.949,.189,.189,black)
    band(radius*.87,radius*.9,.153,.189,rim)
    const r=radius*.87
    f.quad('print',ivory,pt(a,.001,.154),pt(a,r,.154),pt(b,r,.154),pt(b,.001,.154),
      [...ink(a,0),...ink(a,1),...ink(b,1),...ink(b,0)])
  }
  // The stalled clock and the next departure belong to the same hour.
  for (const [a,l,r] of [[8.16/12,.46,.022],[9/60,.71,.013],[44/60,.70,.006]]) {
    const angle=a*Math.PI*2
    f.beam([-Math.sin(angle)*.078,height-Math.cos(angle)*.078,.171],
      [Math.sin(angle)*l*radius,height+Math.cos(angle)*l*radius,.171],r,r<.01?0x993724:black,'iron',6)
  }
  f.beam([0,height,.157],[0,height,.195],.042,rim,'iron',10)
  f.plane(0,height,.195,.052,.052,black,'iron')
}

export function pendant(f,u,v,colour,gallery) {
  const body=gallery?0x485851:0x47605b
  turned(f,u,3.08,v,[[.097,.316],[.146,.316],[.19,.231],[.276,.135],[.283,.068],[.345,.052]],body,'iron',16)
  turned(f,u,3.08,v,[[.085,.315],[.103,.333],[.127,.317]],brass,'iron',16)
  turned(f,u,3.08,v,[[-.036,.001],[-.006,.09],[.082,.151],[.104,.307]],colour,'fixture',14)
  turned(f,u,3.08,v,[[.331,.064],[.383,.064],[.389,.001]],brass,'iron',10)
}

export function cup(f,u,y,v,angle) {
  const g=f.child(u,v,angle)
  turned(g,0,y,0,[[.001,.065],[.014,.104],[.019,.106],[.012,.001]],ivory,'tile',12)
  turned(g,0,y,0,[[.014,.035],[.051,.055],[.096,.059],[.097,.053],[.076,.049]],ivory,'tile',12)
  turned(g,0,y,0,[[.084,.053],[.084,.001]],0x39231a,'glass',12)
  for (let i=0;i<5;i++) {
    const p=n=>[.046+.038*Math.sin(n*Math.PI/5),y+.062+.026*Math.cos(n*Math.PI/5),0]
    g.beam(p(i),p(i+1),.009,ivory,'tile',5)
  }
}

export function ticketReader(f,u,y,v) {
  const p=f.child(u,v,Math.PI/2)
  p.relief(0,y+.012,.133,.24,.024,.26,black,'iron',true)
  p.relief(0,y+.093,.07,.12,.166,.139,0x686e68,'iron',true)
  p.relief(0,y+.202,.14,.238,.161,.227,0xcc8841,'iron',true)
  p.relief(0,y+.173,.152,.195,.049,.045,black,'iron',true)
  p.plane(0,y+.233,.142,.09,.026,0x64d8a8,'fixture')
  p.horizontal(0,y+.284,.029,.175,.132,black,'glass')
}

export function coatRail(f,w) {
  const span=Math.min(w-.61,3.48)
  f.relief(0,1.8,.071,span,.134,.095,0x956948,'timber')
  for (let j=0;j<6;++j) {
    const u=(j-2.5)*span/6
    f.beam([u,1.779,.065],[u,1.802,.154],.016,brass,'iron')
    f.beam([u,1.802,.154],[u,1.866,.166],.017,brass,'iron')
    f.beam([u,1.824,.068],[u,1.914,.117],.019,brass,'iron')
  }
  f.relief(0,2.11,.211,span+.037,.049,.24,0x886849,'timber')
  const hat=f.child(.57,.112,.1)
  turned(hat,0,2.14,0,[[0,.128],[.016,.156],[.019,.102],[.091,.094],[.101,.002]],0x403d37,'timber',14)
  turned(hat,0,2.14,0,[[.026,.102],[.05,.101]],0x6c4733,'iron',14)
}
