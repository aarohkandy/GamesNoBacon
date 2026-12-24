import { boxes } from '../shared/ridge.js'

const iron = 0x263945, steel = 0x5e7279, red = 0x9a3422, brass = 0xc9a25e
const warm = 0xffd69b, white = 0xffffff
const ash = 0xc7a477, oak = 0x80634a, weathered = [0xaaa49a, 0x98938a, 0x86817a]

// These details sit on the existing floor, facade or roof surfaces. All solid
// cover and every walkable floor are still supplied by the shared level plan.
/** @param {{ top: Function }} [caps] */
export function dressStation(frame, loc, low, lights = [], caps) {
  const world = frame(0,0)
  let seed = 407
  const rand = () => (seed = (Math.imul(seed,1664525)+1013904223) >>> 0) / 4294967296

  // Duckboards at the doors: grey worn slats half sunk in the trodden snow.
  function duckboard(x,z,w,d,yaw=0) {
    const f = frame(x,z,Math.sin(yaw),Math.cos(yaw))
    f.top(0,.006,0,w+.26,d+.25,white,'weather',loc.scuff)
    const slats = Math.max(3, Math.floor(d/.19))
    for (let i=0;i<slats;i++) {
      const v = (i+.5-slats*.5)*d/slats
      f.solid((rand()-.5)*.09,.014,v,w-rand()*.12,.022,d/slats-.045,weathered[i%3],'timber')
    }
    // Snow has drifted and been kicked over the ends.
    if (caps) for (const end of [-1,1]) {
      for (let i=0;i<(low?1:3);i++) {
        caps.top(f,end*(w/2-.06-rand()*.18),0,(rand()-.5)*d,.3+rand()*.4,.25+rand()*.4,.03+rand()*.03,{step:.3})
      }
    }
  }

  // Snow banked against every footing. The wind comes from the north-west, so
  // those walls carry deeper drifts; each one has its own crest, toe and lumps.
  function windrow(f,width,scale,lee) {
    const n=Math.max(3,Math.ceil(width/(low?1.1:.55)))
    const phase=rand()*9
    let previous
    for (let i=0;i<=n;i++) {
      const u=(i/n-.5)*width
      const end=i===0 || i===n
      const size=(end ? .08 : (.5+rand()*.4)*(1+.55*Math.sin(u*1.3+phase))*lee)*scale
      // Nobody collides with a drift, so it stays ankle deep where feet can go.
      const h=Math.min(.27,.25*size), r=Math.min(.6,.5*size)
      // Start inside the footing and feather into the ground at both ends.
      const row=[f.p(u,h,-.006),f.p(u,h*(.95+.1*rand()),r*.2),f.p(u,h*.62,r*(.42+.08*rand())),
        f.p(u,h*.22,r*.72),f.p(u,.002,r*(1+.25*rand()))]
      if (previous) {
        const tones=[0xf4f8ff,0xeef4ff,0xe4ecfa,0xdde8f8]
        for (let k=0;k<4;k++) f.quad('plaster',tones[k],previous[k+1],row[k+1],row[k],previous[k])
      }
      previous=row
    }
  }
  for (const b of boxes) {
    if (!['lodge','curb','spruce','bin','panel'].includes(b.kind)) continue
    if (b.kind==='panel' && b.h>3) continue
    if (b.kind==='bin' && boxes.some(o=>o.y>0 && Math.abs(b.x-o.x)<o.w*.5 && Math.abs(b.z-o.z)<o.d*.5)) continue
    for (const [nx,nz] of [[0,1],[1,0],[0,-1],[-1,0]]) {
      const x=b.x+nx*b.w*.5, z=b.z+nz*b.d*.5
      if (Math.abs(x)>36.01 || Math.abs(z)>36.01) continue
      const f=frame(x,z,nx,nz), width=nx?b.d:b.w
      windrow(f,width,b.kind==='bin' ? .43 : b.kind==='panel' ? .64 : b.kind==='curb' ? .86 : 1, nx===-1 || nz===-1 ? 1.45 : .9)
      if (b.kind==='lodge' && !low) {
        f.face(0,b.h-.8,.113,width-.21,1.41,white,'weather',loc.sleet)
        f.face(0,2.32,.12,width-.23,1.04,white,'weather',loc.sleet)
      }
    }
  }

  duckboard(-2.48,24.1,2.7,1.3)
  duckboard(4.5,-26.95,2.9,1.3,Math.PI)
  duckboard(-3.23,8.38,3.1,1.2)
  duckboard(4.46,8.38,3.1,1.2)
  duckboard(20.7,1.15,2.9,1.2)
  duckboard(25.6,-19.13,3,1.25)
  duckboard(13.15,-10.5,2.9,1.15,-Math.PI/2)
  duckboard(-22.15,22.32,2.6,1.15)

  // A swan-neck wall lamp with an enamel shade.
  function fixture(f,u,y) {
    f.solid(u,y+.16,.04,.13,.19,.05,iron,'metal')
    f.solid(u,y+.2,.24,.035,.035,.42,iron,'metal')
    f.solid(u,y+.13,.44,.035,.13,.035,iron,'metal')
    for (let k=0;k<3;k++) f.solid(u,y+.05-k*.04,.44,.14+k*.11,.042,.14+k*.11,0x2c4a3e,'metal')
    f.solid(u,y-.07,.44,.11,.09,.11,warm,'glow')
    const [x,,z]=f.p(u,0,.44), [ox,,oz]=f.p(u,0,1.44)
    lights.push({kind:'lantern',x,y:y-.07,z,nx:ox-x,nz:oz-z,power:7,range:7,color:[1,.66,.34]})
  }
  // Red fire buckets on their board, as on every station of the line.
  function buckets(f,u,y) {
    f.solid(u,y+.3,.035,1.32,.14,.05,oak,'timber')
    f.face(u,y+.3,.063,.6,.1,white,'graphics',loc.hatch)
    for (const s of [-1,0,1]) {
      const at=u+s*.42
      f.solid(at,y+.21,.1,.035,.05,.14,iron,'metal')
      for (let k=0;k<3;k++) f.solid(at,y+.11-k*.09,.175,.3-k*.035,.092,.3-k*.035,red,'metal')
      f.solid(at,y+.165,.175,.33,.024,.33,iron,'metal')
      f.top(at,y+.179,.175,.25,.25,white,'plaster')
    }
  }
  // Skis and sticks stood against the boards to drip.
  function skis(f,u) {
    for (const [o,lean,h] of [[-.34,.05,2.02],[-.16,.02,1.98],[.2,-.06,1.88],[.38,-.04,1.9]]) {
      const a=f.p(u+o,.02,.27), b=f.p(u+o+.09,.02,.27), c=f.p(u+o+.09-lean*h,h,.07), d=f.p(u+o-lean*h,h,.07)
      f.quad('timber',ash,a,b,c,d)
      f.solid(u+o+.045-lean*h*.98,h+.05,.085,.075,.12,.05,ash,'timber')
      f.solid(u+o+.045-lean*h*.5,h*.5,.18,.1,.16,.06,iron,'metal')
    }
    for (const o of [.58,.68]) {
      f.solid(u+o,.66,.12,.025,1.28,.025,oak,'timber')
      f.solid(u+o,.13,.12,.14,.02,.14,iron,'metal')
    }
  }
  // The railway telephone: a teak case, two brass gongs, the earpiece on its hook.
  function telephone(f,u,y) {
    f.solid(u,y,.085,.42,.66,.17,oak,'timber')
    f.solid(u,y+.37,.11,.5,.05,.23,oak,'timber')
    f.top(u,y+.398,.11,.48,.22,white,'plaster')
    for (const s of [-1,1]) f.solid(u+s*.09,y+.19,.19,.12,.12,.05,brass,'metal')
    f.solid(u,y-.02,.2,.13,.13,.06,iron,'metal')
    f.solid(u-.27,y,.12,.07,.26,.09,iron,'metal')
    f.solid(u+.26,y-.05,.12,.09,.025,.025,brass,'metal')
    f.solid(u,y-.66,.09,.035,.66,.035,iron,'metal')
  }
  for (const entry of [
    [-11,20.75,1,0,1.47], [8.5,21.25,-1,0,1.36], [-15.5,24,0,1,-2.9],
    [13.75,24,0,1,3.76], [-21.5,-16,0,1,-3.98], [7.075,-17.9,0,-1,-1.94],
    [-6.65,-20.5,0,-1,1.54], [14.8,-15,1,0,0], [14.8,-3,1,0,0],
    [29.2,-15,-1,0,-.64], [0.55,7.5,0,1,0], [26.25,18.5,0,1,1.47]
  ].entries()) {
    const [i,[x,z,nx,nz,u]]=entry
    const f=frame(x,z,nx,nz)
    if (i%3===2) skis(f,u)
    else buckets(f,u,.72)
    fixture(f,u,2.6)
  }
  telephone(frame(-6.41,21),0,1.2)
  telephone(frame(-1.33,-24,0,-1),0,1.35)
  telephone(frame(3.6,10.7,1,0),0,1.3)
  telephone(frame(14.8,-2.21,1,0),0,1.4)
  telephone(frame(24.59,-.5,0,-1),0,1.45)
  fixture(frame(.95,11.3),0,2.19)
  fixture(frame(1.1,-24,0,-1),0,2.32)
  const base=frame(1.1,-24,0,-1)
  for (const [u,key] of [[-.66,'BL'],[.66,'AR']]) {
    base.solid(u,2.93,0,1.21,.52,.08,iron,'metal')
    base.face(u,2.93,.043,1.15,.5,white,'graphics',loc[key])
    base.solid(u,2.6,0,.05,.3,.05,iron,'metal')
  }

  // Compact enamel route plates at the first fork read from standing height,
  // before the overhead signs in the transfer hall can enter the field of view.
  /** @type {Array<[number,number,number,number,string,number]>} */
  const plates=[
    [-5.29,21,1,.716,'AL',1.17], [3.13,19.1,1,1.27,'BR',1.54],
    [5.64,-24,-1,.673,'BL',1.22], [-10.52,-27,-1,1.18,'AR',1.45]
  ]
  for (const [x,z,side,y,key,width] of plates) {
    const f=frame(x,z,0,side)
    const h=width*.435
    f.solid(0,y,.073,width+.063,h+.062,.117,iron,'metal')
    f.face(0,y,.134,width,h,white,'graphics',loc[key])
    for (const s of [-1,1]) {
      f.solid(s*width*.384,y,.042,.072,h+.13,.094,steel,'metal')
      if (!low) for (const edge of [-1,1]) {
        const u=s*(width*.5-.049), v=y+edge*(h*.5-.04)
        f.face(u,v,.136,.031,.031,iron,'metal')
        f.face(u,v+.004,.138,.017,.017,0xaab2b0,'metal')
      }
    }
    f.solid(0,y+h*.5+.04,.081,width+.072,.021,.121,0xe2ecf3,'plaster')
  }

  // The two side doors are traversable. Leave a clear path under each header.
  for (const side of [-1,1]) {
    const f=frame(side*7.68,1.25,-side,0)
    f.solid(0,3.52,0,1.56,.71,.122,iron,'metal')
    f.face(0,3.52,.065,1.5,.65,white,'graphics',side===1?loc.B:loc.A)
    for (const u of [-.55,.55]) f.solid(u,3.99,0,.035,.3,.035,steel,'metal')
  }

  // Catenary lighting strings with insulated ties, small amber lenses and
  // separated power leads. Cables stay over the roofs or well above jump height.
  function string(x0,z0,x1,z1,y0,y1,sag) {
    const len=Math.hypot(x1-x0,z1-z0)
    const f=frame((x0+x1)*.5,(z0+z1)*.5,-(z1-z0)/len,(x1-x0)/len)
    const n=Math.max(8,Math.ceil(len/1.47))
    const point=(t,v)=>f.p((t-.5)*len, y0+(y1-y0)*t - 4*t*(1-t)*sag,v)
    for (let i=0;i<n;i++) {
      const a=point(i/n,0), b=point((i+1)/n,0)
      const c=point((i+1)/n,.032), d=point(i/n,.032)
      const plus=([x,y,z])=>[x,y+.034,z]
      f.quad('metal',iron,a,b,plus(b),plus(a))
      f.quad('metal',iron,c,d,plus(d),plus(c))
      f.quad('metal',iron,d,c,b,a)
      f.quad('metal',iron,plus(a),plus(b),plus(c),plus(d))
      if (i===0 || i%2===0) continue
      const u=(i/n-.5)*len, y=a[1]
      f.solid(u,y-.10,.008,.053,.194,.052,iron,'metal')
      f.solid(u,y-.21,.008,.11,.06,.11,0x2c4a3e,'metal')
      f.solid(u,y-.25,.008,.19,.03,.19,0x2c4a3e,'metal')
      f.solid(u,y-.305,.008,.085,.085,.085,warm,'glow')
      const [bx,by,bz]=f.p(u,y-.34,.008)
      lights.push({kind:'lantern',x:bx,y:by,z:bz,power:15,range:9,color:[1,.66,.36]})
    }
  }
  // Clip the span to the fascia rather than hanging it across the clock.
  world.solid(-10.94,4.996,22.62,.115,.53,.115,iron,'metal')
  world.solid(8.44,5.45,22.19,.115,.53,.115,iron,'metal')
  string(-10.94,22.62,8.44,22.19,5.2,5.65,.36)
  string(-11,18.95,-7.97,7.48,4.27,5.48,.72)
  string(-15.52,-17.85,-9.42,-19.8,3.43,4.74,.41)
  string(-4.05,-20.12,8.91,-17.86,4.35,4.22,.71)
  string(-27.26,-17,-31.52,-14.64,4.38,3.49,.63)
  string(28.8,8.62,33.16,6.3,4.21,3.45,.64)
  if (!low) {
    for (const [x,z,y] of [[-14.1,20.3,6.36],[11.67,21.59,6.32],[-23,-20,7.5],[8.36,-14.55,6.14],[27.12,11.75,6.71]]) {
      world.solid(x,y+.67,z,.09,3.74,.09,iron,'metal')
      for (const [v,w] of [[1.45,1.2],[1.94,1.7],[2.39,1.14]]) {
        world.solid(x,y+v,z,w,.054,.063,steel,'metal')
        world.solid(x+.025,y+v,z+.06,.179,.13,.16,iron,'metal')
      }
      world.solid(x,y+2.615,z,.11,.16,.117,oak,'timber')
    }
  }
}
