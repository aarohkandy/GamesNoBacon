import { boxes } from '../shared/ridge.js'

const iron = 0x263945, steel = 0x5e7279, orange = 0xe65d2e
const gold = 0xffc75b, warm = 0xffd69b, white = 0xffffff, slate = 0x384b52

// These details sit on the existing floor, facade or roof surfaces. All solid
// cover and every walkable floor are still supplied by the shared level plan.
export function dressStation(frame, loc, low, lights) {
  const world = frame(0,0)
  let seed = 407
  const rand = () => (seed = (Math.imul(seed,1664525)+1013904223) >>> 0) / 4294967296

  function traction(x,z,w,d,yaw=0) {
    const f = frame(x,z,Math.sin(yaw),Math.cos(yaw))
    f.top(0,.009,0,w+.26,d+.25,white,'weather',loc.scuff)
    f.solid(0,.016,0,w,.032,d,iron,'metal')
    const steps = Math.floor(d/.127)
    for (let i=0;i<steps;i++) {
      const offset = (i+.5-steps*.5)*d/steps
      f.top(0,.033,offset,w-.08,.061,0x596b72,'metal')
      if (!low) f.top(0,.035,offset-.024,w-.1,.014,0x93a5ae)
    }
    for (const s of [-1,1]) {
      const u = (w*.5-.13)*s
      f.top(u,.036,0,.083,d-.06,gold,'metal')
      f.top(s*w*.185,.036,0,.044,d-.055,iron)
      for (const end of [-1,1]) {
        f.top(u,.037,(d*.5-.16)*end,.178,.2,0xabb5b0,'metal')
        f.top(u,.038,(d*.5-.16)*end,.074,.076,slate)
      }
    }
    // Built-up slush irregularly obscures the metal perimeter.
    for (let i=0;i<(low?14:36);i++) {
      const u = (rand()-.5)*w, v=(d/2-.03)*(i%2?1:-1)
      f.top(u,.039,v,.02+rand()*.25,.025+rand()**2*.23,0xbfcdd3,'plaster')
    }
  }

  // Vary each bank's depth, top height and lip independently. The edge runs
  // down to an almost-flat plane well inside the player's collision radius.
  function windrow(f,width,scale) {
    const n=Math.max(4,Math.ceil(width/(low?1.18:.7)))
    const phase=rand()*Math.PI*2
    let previous
    for (let i=0;i<=n;i++) {
      const u=(i/n-.5)*width
      const taper=Math.min(1,.28+Math.min(i,n-i)*.45)
      const size=(.91+.21*Math.sin(u*2.7+phase)+.23*rand())*scale*taper
      const h=Math.min(.334,(.23+.051*rand())*size)
      const r=size*(.57+.19*rand())
      // The snow curls against the wall before settling into the packed lane.
      const row=[f.p(u,h*.86,-.014),f.p(u,h,r*.15),
        f.p(u,h*.57,r*.46),f.p(u,h*.116,r*.77),f.p(u,-.012,r)]
      if (previous) {
        for (let k=1;k<row.length;k++) {
          f.quad('plaster',0xf0f6fd,previous[k],row[k],row[k-1],previous[k-1])
        }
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
      windrow(f,width,b.kind==='bin' ? .43 : b.kind==='panel' ? .64 : b.kind==='curb' ? .86 : 1)
      if (b.kind==='lodge' && !low) {
        f.face(0,b.h-.8,.113,width-.21,1.41,white,'weather',loc.sleet)
        f.face(0,2.32,.12,width-.23,1.04,white,'weather',loc.sleet)
      }
    }
  }

  // Rubber anti-slip mats at exposed waiting points and just outside the
  // gallery doors keep route breaks legible in the otherwise continuous snow.
  traction(-3.23,8.38,3.43,1.42)
  traction(4.46,8.38,3.42,1.42)
  traction(20.7,1.15,3.19,1.36)
  traction(25.6,-19.13,3.37,1.48)
  traction(13.15,-10.5,3.25,1.31,-Math.PI/2)
  traction(-22.15,22.32,2.91,1.31)

  function fixture(f,u,y,width) {
    f.solid(u,y,.131,width,.17,.257,iron,'metal')
    f.solid(u,y-.048,.244,width-.14,.107,.119,warm,'glow')
    const [x,h,z] = f.p(u,y-.097,.324)
    if (boxes.some(b=>b.y>h && Math.abs(x-b.x)<b.w/2 && Math.abs(z-b.z)<b.d/2)) {
      const alongX = Math.abs(f.p(u+1,y,.324)[0]-x)>.5
      lights.push({x,y:h,z,w:alongX?width-.14:.12,d:alongX?.12:width-.14,radius:2.18})
      return
    }
    f.face(u,y-.224,.278,width*1.5,.93,white,'lightPool',loc.lamp)
    f.top(u,.026,.83,width*2.22,2.12,0x936345,'lightPool',loc.lamp)
  }
  function service(f,u,y) {
    f.solid(u,y,.112,1.26,.78,.221,steel,'metal')
    f.face(u,y,.225,1.11,.65,white,'graphics',loc.vents)
    f.solid(u,y+.438,.113,1.34,.097,.257,0xdaebf5,'plaster')
    for (const s of [-1,1]) {
      f.solid(u+s*.49,y-.69,.135,.07,.611,.089,iron,'metal')
      f.face(u+s*.49,y-.57,.184,.09,.095,orange)
    }
    f.face(u,y-.74,.181,.98,.84,white,'weather',loc.sleet)
  }
  function radio(f,u,y) {
    f.solid(u,y,.138,.55,1.11,.272,slate,'metal')
    f.face(u,y+.071,.279,.467,.82,steel,'metal')
    f.face(u,y+.154,.281,.365,.213,white,'graphics',loc.hazard)
    f.solid(u,y-.431,.216,.51,.121,.124,iron,'metal')
    for (let j=-1;j<=1;j++) {
      f.face(u+j*.112,y-.208,.286,.062,.045,j===1?0x84e6ab:gold)
      f.solid(u+j*.112,y-.82,.127,.041,.59,.042,iron,'metal')
    }
  }
  for (const [x,z,nx,nz,u] of [
    [-11,20.75,1,0,1.47], [8.5,21.25,-1,0,-1.56], [-15.5,24,0,1,-2.9],
    [13.75,24,0,1,3.76], [-21.5,-16,0,1,-3.98], [7.075,-17.9,0,-1,-1.94],
    [-6.65,-20.5,0,-1,1.54], [14.8,-15,1,0,0], [14.8,-3,1,0,0],
    [29.2,-15,-1,0,-.64], [0.55,7.5,0,1,0], [26.25,18.5,0,1,1.47]
  ]) {
    const f=frame(x,z,nx,nz)
    service(f,u,.716)
    fixture(f,u,2.746,1.54)
  }
  radio(frame(-6.41,21),0,.88)
  radio(frame(-1.33,-24,0,-1),0,1.11)
  radio(frame(3.6,10.7,1,0),0,1.17)
  radio(frame(14.8,-2.21,1,0),0,1.27)
  radio(frame(24.59,-.5,0,-1),0,1.42)
  fixture(frame(.95,11.3),0,2.19,2.72)
  fixture(frame(1.1,-24,0,-1),0,2.32,3.34)
  const base=frame(1.1,-24,0,-1)
  base.solid(0,2.991,0,2.18,.66,.117,iron,'metal')
  base.face(0,2.991,.062,2.08,.562,white,'graphics',loc.summit)
  for (const s of [-1,1]) base.solid(s*.744,2.61,0,.06,.34,.065,iron,'metal')

  // The transfer hall headers are visible from Base Camp. Only the north
  // approach needs local directions, where the lodge hides the hall.
  /** @type {Array<[number,number,number,string,number]>} */
  const plates=[
    [5.64,-24,.673,'BL',1.22], [-10.52,-27,1.18,'AR',1.45]
  ]
  for (const [x,z,y,key,width] of plates) {
    const f=frame(x,z,0,-1)
    const h=width*.435
    f.solid(0,y,.073,width+.063,h+.062,.117,iron,'metal')
    f.face(0,y,.134,width,h,0xe3dfcc,'graphics',loc[key])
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
    f.solid(0,3.52,0,2.19,.91,.122,iron,'metal')
    f.face(0,3.52,.065,2.12,.845,white,'graphics',side===1?loc.B:loc.A)
    for (const u of [-.89,.89]) f.solid(u,4,0,.071,.29,.071,steel,'metal')
    for (let j=0;j<6;j++) {
      const v=.43+j*.42
      for (const s of [-1,1]) f.top(s*1.37,.019,v,.089,.26,side===1?0x2492aa:orange,'metal')
    }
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
      f.solid(u,y-.21,.008,.16,.08,.16,steel,'metal')
      f.solid(u,y-.30,.008,.124,.125,.124,warm,'glow')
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
      world.solid(x,y+2.615,z,.11,.16,.117,orange,'glow')
    }
  }
}
