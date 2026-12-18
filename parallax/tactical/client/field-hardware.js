// Wear points shared by the four field receivers. Every recess, insert
// and screw is batched with the existing polymer shell or its machined trim.
const recess = 0x202828, zinc = 0x91958b, brass = 0xa98e62, rail = 0x515551

function pulse(p) {
  // Lower return lip with the thumb ridges cut across the rear face.
  p.fairing(0x494d4c, [[.165,.085,.019,-.029,.004],[.181,.079,.018,-.028,.003],
    [.185,.072,.013,-.027,.003]],'alloy')
  for (let i=-4;i<=4;i++) {
    p.box(recess,.0026,.0074,.0017,i*.0066,-.027,.185,0,null,'alloy')
  }
  p.box(rail,.042,.005,.043,0,.064,.035,.0013,null,'alloy')
  for (let i=0;i<3;i++) p.box(recess,.038,.002,.005,0,.066,.022+.012*i,0,null,'alloy')
  // Ridged slide release and its paint-filled witness mark.
  p.box(0x67695f,.007,.01,.029,-.061,-.017,.069,.002,null,'alloy')
  for (let i=0;i<4;i++) {
    p.box(0xb3afa1,.001,.008,.0012,-.0646,-.017,.06+.006*i,0,[.29,0,0],'alloy')
  }
  p.box(brass,.0012,.003,.035,-.056,.01,.082,0,null,'alloy')
  p.box(zinc,.0013,.003,.005,-.0575,.01,.101,0,null,'alloy')
}

function gust(p, insetPin) {
  p.box(rail,.087,.009,.174,0,.069,-.057,.003,null,'alloy')
  for (let i=0;i<7;i++) {
    p.box(recess,.071,.005,.009,0,.073,-.13+.02*i,.001,null,'alloy')
  }
  p.box(0x535449,.069,.006,.07,0,.07,.103,.002,null,'alloy')
  for (let i=0;i<5;i++) {
    p.box(0x292e2c,.05,.003,.006,0,.073,.084+.01*i,0,null,'alloy')
  }
  p.box(0x47493f,.006,.03,.088,-.069,-.004,-.04,.003)
  for (const z of [-.071,-.01]) insetPin(p,-.072,-.004,z,.0068)
  p.box(brass,.002,.005,.027,-.072,-.004,-.041,.001,null,'alloy')
  p.box(0x757660,.006,.004,.047,-.072,.026,-.044,.001,null,'alloy')
  insetPin(p,-.073,.01,.127,.0052)
}

function scope(p, high, lens, insetPin) {
  const x = high ? -.084 : -.059
  const z = high ? .074 : .037
  // Deep scallops break the silhouette of the side control drum.
  if (!high) p.rod(0x424642,.018,.023,-.05,lens,z,'x',20)
  p.rod(0x313632,.016,.006,x,lens,z,'x',20)
  for (let i=0;i<20;i++) {
    const a = i * .1 * Math.PI
    const y = lens + .0157*Math.cos(a), depth = z + .0157*Math.sin(a)
    p.box(i ? rail : brass,.007,.003,.002,x,y,depth,0,[a,0,0],'alloy')
  }
  insetPin(p,x-.0033,lens,z,.0094)
  const stop = high ? .265 : .252
  p.box(brass,.008,.002,.014,-.018,high ? .066 : .055,stop,0,[.087,0,0],'alloy')
  if (high) {
    for (const side of [-1,1]) {
      for (let i=0;i<6;i++) {
        p.box(0x6e716f,.01,.003,.003,.018*side,.067-.0006*i,.218+.009*i,0,[.065,0,0],'alloy')
      }
    }
  }
}

export function fieldHardware(p, gun, lens, insetPin) {
  if (gun === 'pulse') pulse(p)
  else if (gun === 'gust') gust(p,insetPin)
  else scope(p,gun==='prism',lens,insetPin)
}
