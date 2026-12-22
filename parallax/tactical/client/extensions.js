import * as T from 'three'
import { extensions } from '../shared/extensions.js'
import { directory, kiosk } from './xroute-chart.js'
import { streetscape } from './metro-kit.js'
import { placard, routeMaterials, spill } from './xroute-surfaces.js'
import { lampLit } from './blackout-light.js'
import { textured } from './blackout-textures.js'

const rubber=0x10181e, black=0x202c36, iron=0x465966, silver=0x94a8ad
const copper=0xb77542, ice=0x8ceafd, amber=0xff9f3d, rose=0xff466c, jade=0x47f3de

// Stairs expose one end and one full stringer, with an unobstructed inside
// edge so a player can peel off at any height. The rail is at the map limit.
function staircase(kit, flight, city, low) {
  const world = kit.frame()
  const first=flight[0], last=flight.at(-1), dir=Math.sign(last.z-first.z)
  const start=first.z-dir*first.d/2, end=last.z+dir*last.d/2
  const side=city?-1:1
  const outer=first.x-first.w/2*side, inner=first.x+first.w/2*side
  const f=kit.frame(inner,0,side,0)
  const u=z=>-side*z
  const signal=city?rose:amber, cold=city?jade:ice
  const paint=city?0x78334d:0xca733a
  for (const [i,b] of flight.entries()) {
    const x=b.x,z=b.z,lip=z-dir*b.d*.5, y=b.h
    world.box(x,y*.5-.018,z,b.w-.018,y-.036,b.d,rubber)
    world.box(x,y-.032,z,b.w,.064,b.d-.006,iron,'trim')
    world.box(x,y-.102,lip+dir*.008,b.w-.08,.074,.025,black,'shell')
    world.box(x,y-.023,lip+dir*.021,b.w-.036,.047,.042,i%4===0?paint:silver,'trim')
    world.box(x,y-.083,lip-dir*.009,.92,.021,.012,i%4===0?cold:signal,i%4===0?'pulse':'led')
    for(const k of [-1,1]) {
      world.box(x+k*(b.w*.5-.089),y+.002,z,.135,.008,b.d-.015,paint,'shell')
      if(!low)world.box(x+k*.69,y-.075,lip-dir*.01,.24,.022,.009,cold,'led')
    }
    if(!low) {
      for(const off of [-.105,-.067,.067,.105])world.box(x,y+.003,z+off,b.w-.43,.006,.013,rubber,'trim')
      for(const k of [-1,1])world.pipe(x+k*(b.w*.5-.082),y+.008,z,.021,.01,silver,'trim',6)
    }
    if(i>1) {
      f.box(u(z),y*.5-.101,.009,b.d-.018,y-.209,.036,i%4===0?iron:black,'shell')
      f.box(u(z),y-.113,.024,b.d-.012,.168,.063,paint,'trim')
      if(i%2===0)f.box(u(z),y-.125,.062,.19,.022,.019,signal,'led')
    }
  }
  // Tubular upper rail, luminous tow line and secondary horizontal bracing.
  const rail = kit.frame(outer,0,side,0)
  const u0=u(start),u1=u(end),run=u1-u0,rise=last.h
  for(const [height,width,depth,col,mat] of [[1.04,.083,.095,silver,'trim'],[.94,.031,.04,signal,'led'],[.46,.048,.046,iron,'trim']]) {
    rail.beam(u0,height,u1,height+rise,.013,width,depth,col,mat)
  }
  for(let i=0;i<=5;i++) {
    const z=start+(end-start)*i/5, y=rise*i/5
    world.pipe(outer,y+.51,z,.042,1.03,iron)
    world.pipe(outer,y+.18,z,.063,.3,black)
    world.pipe(outer,y+.85,z,.056,.08,paint)
  }
  for(const off of [-.31,-.66]) {
    const t=-off/rise
    f.beam(u0+run*t,0,u1,rise+off,.049,.103,.075,iron,'trim')
  }
  const step=run/5
  for(let i=2;i<5;i++) {
    const below=rise*i/5-.59
    f.beam(u0+i*step,.11,u0+(i+1)*step,below+rise/5,.058,.084,.072,iron,'trim')
    if(!low)f.beam(u0+i*step,below,u0+(i+1)*step,.11,.062,.046,.05,black,'trim')
  }
  // Flush entrance markers are visible while approaching either flank.
  placard(f,u(end)-run*.21,.99,.124,1.94,0)
  spill(world,first.x,.036,start-dir*.18,2.62,1.5,signal)
  spill(world,inner,.034,(start+end)*.5,1.36,Math.abs(end-start)*1.4)
}

function panelDeck(f,b,city,low) {
  const top=b.y+b.h, x0=b.x-b.w/2,z0=b.z-b.d/2
  const cols=Math.ceil(b.w/1.38),rows=Math.ceil(b.d/1.24)
  const w=b.w/cols,d=b.d/rows
  f.box(b.x,b.y+b.h*.5-.019,b.z,b.w,b.h-.038,b.d,rubber)
  for(let i=0;i<cols;i++)for(let j=0;j<rows;j++){
    const x=x0+(i+.5)*w,z=z0+(j+.5)*d
    const tone=(i+j)%3===0?0x42525e:0x374751
    f.box(x,top-.022,z,w-.012,.044,d-.012,tone,'shell')
    if(!low) {
      for(const k of [-1,1]) {
        f.box(x+k*(w/2-.055),top+.002,z,.012,.006,d-.13,iron,'trim')
        f.box(x+k*(w/2-.089),top+.002,z-d*.34,.04,.006,.084,black,'trim')
      }
      if(i===0||i===cols-1)for(let slot=0;slot<6;slot++) {
        f.box(x,top+.003,z+(slot-2.5)*.052,w*.44,.006,.021,black,'trim')
      }
    }
  }
  for(const s of [-1,1]){
    f.box(b.x+s*(b.w/2-.027),top-.096,b.z,.082,.108,b.d,silver,'trim')
    f.box(b.x+s*(b.w/2-.052),top+.006,b.z,.041,.012,b.d-.026,city?rose:amber,'led')
    f.box(b.x,top-.082,b.z+s*(b.d/2-.036),b.w,.118,.074,iron)
    f.box(b.x,top-.089,b.z+s*(b.d/2+.002),b.w-.12,.021,.013,city?jade:ice,'led')
  }
  for(let i=0;i<cols;i++) {
    const x=x0+w*(i+.5)
    f.box(x,b.y-.02,b.z,.102,.078,b.d,iron)
    f.box(x,b.y-.067,b.z,.046,.022,b.d-.27,city?jade:ice,'led')
    spill(f,x,.037,b.z,w*1.89,b.d*1.32)
  }
}

function guard(kit,b,city) {
  const alongZ=b.d>b.w, w=Math.max(b.w,b.d), depth=Math.min(b.w,b.d)
  const f=kit.frame(b.x,b.z,alongZ?1:0,alongZ?0:1)
  const top=b.y+b.h,mid=top-b.h/2, n=Math.ceil(w/1.55)
  f.box(0,mid,0,w,b.h,depth,black)
  f.box(0,top-.036,0,w+.012,.072,depth+.034,silver,'trim')
  for (let i=0;i<n;i++){
    const u=(i+.5)*w/n-w/2
    for (const side of [-1,1]) {
      const v=depth*.5*side
      f.box(u,mid,v,w/n-.065,b.h-.17,.042,city?0x3c394c:iron,'shell')
      f.box(u,top-.134,v+side*.026,w/n-.12,.042,.016,city?rose:amber,'led')
      f.box(u,mid-.12,v+side*.026,w/n*.71,.095,.014,black)
      for(let slot=0;slot<5;slot++){
        const t=u+(slot-2)*.082
        f.beam(t-.032,mid-.158,t+.032,mid-.08,v+side*.04,.038,.014,city?jade:copper,'trim')
      }
    }
  }
}

function support(f,b,city) {
  const top=b.y+b.h, accent=city?jade:amber
  f.box(b.x,b.y+b.h/2,b.z,b.w,b.h,b.d,iron)
  for(const y of [b.y+.148,top-.148]) {
    f.box(b.x,y,b.z,b.w+.065,.296,b.d+.065,black)
    f.box(b.x,y+.028,b.z,b.w+.076,.038,b.d+.076,accent,'led')
  }
  f.pipe(b.x,b.y+b.h/2,b.z+b.d*.43,b.w*.2,b.h-.58,copper)
  if(b.y===0)spill(f,b.x,.042,b.z,1.5,1.5)
}

// End faces remain visible all the way from the opposite gallery. Vent
// shrouds, impellers, conduit, catches and a recessed service panel give
// each bank a second reading when approached across the aisle.
function cooling(f,w,low) {
  f.box(0,4.056,.017,w-.026,2.52,.04,0x394857,'shell')
  f.box(0,4.046,.044,w-.092,2.32,.03,0x14222c)
  for(const side of [-1,1]) {
    f.box(side*(w/2-.051),4.058,.064,.032,2.45,.055,iron,'trim')
    f.box(side*(w/2-.055),4.051,.097,.016,1.95,.016,side>0?rose:jade,'led')
  }
  for(const y of [2.912,5.207])f.box(0,y,.063,w-.02,.112,.109,0x465568,'trim')
  for(const y of [3.314,4.78]) {
    const n=low?10:18
    const point=(t,r,v)=>f.p(Math.cos(t)*r,y+Math.sin(t)*r,v)
    const radius=w*.324
    for(let i=0;i<n;i++) {
      const a=i*2*Math.PI/n,b=(i+1)*2*Math.PI/n
      const ring=(r0,r1,z0,z1,col,mat)=>f.quad(mat,col,point(a,r1,z1),point(b,r1,z1),point(b,r0,z0),point(a,r0,z0))
      ring(radius-.035,radius,.094,.064,i%3===0?iron:silver,'trim')
      ring(radius-.048,radius-.035,.083,.094,i%5===0?jade:iron,i%5===0?'pulse':'trim')
      if(i%2===0) {
        f.quad('steel',iron,point(a+.38,radius-.052,.078),point(b+.38,radius-.052,.078),point(b,.044,.081),point(a,.044,.081))
      }
    }
    f.box(0,y,.087,.065,.065,.041,silver,'trim')
    if(!low)for(let i=-2;i<=2;i++)f.face(0,y+i*.055,.111,w*.55,.012,iron,'trim')
  }
  f.box(0,4.011,.073,w-.215,.68,.041,iron)
  f.box(0,4.011,.098,w-.245,.646,.032,black)
  for(let j=0;j<6;j++)f.face(0,3.78+j*.048,.118,w*.45,.023,rubber)
  f.face(0,4.182,.121,w*.425,.078,0x5e9aab,'led')
  f.face(0,4.177,.123,w*.288,.036,0x0c3344)
}

function rack(kit,b,low) {
  const world=kit.frame()
  const count=Math.round(b.d/.79)
  world.box(b.x,b.y+b.h/2,b.z,b.w,b.h,b.d,rubber)
  for(const side of [-1,1]) {
    cooling(kit.frame(b.x,b.z+side*b.d/2,0,side),b.w,low)
    if(side===1 && b.x>35)continue
    const f=kit.frame(b.x+side*b.w/2,b.z,side,0)
    for(let i=0;i<count;i++) {
      const u=(i+.5)*b.d/count-b.d/2, w=b.d/count
      f.box(u,4.04,.016,w-.038,2.49,.04,0x354253,'shell')
      f.box(u,4.05,.043,w-.118,2.31,.038,0x0a121c)
      f.box(u,5.121,.065,w-.147,.045,.025,i%3===0?rose:jade,'led')
      f.box(u-w/2+.036,4.07,.071,.032,2.4,.045,iron,'trim')
      f.box(u,4.93,.076,w*.66,.18,.022,black,'trim')
      for(let k=0;k<7;k++) {
        const y=3.105+k*.253
        f.box(u,y,.078,w-.139,.232,.053,iron,'shell')
        f.box(u,y,.108,w-.187,.173,.02,black)
        f.face(u-w*.21,y,.119,.062,.06,(i+k)%4===1?amber:jade,k%3===0?'pulse':'led')
        if(!low) {
          for(let j=0;j<4;j++)f.face(u+.064,y+(j-1.5)*.03,.121,w*.38,.015,rubber)
          f.face(u+w*.29,y,.12,.019,.094,(k+i)%3===0?rose:ice,'pulse')
        }
      }
      for(let k=0;k<6;k++) {
        const h=.04+.087*(.5+.5*Math.cos(i*3.1+k*1.7))
        f.face(u+(k-2.5)*.061,4.87+h/2,.097,.045,h,k%2?jade:rose,'pulse')
      }
    }
    spill(f,0,2.748,.25,b.d*1.52,1.25,side>0?rose:jade)
  }
}

function clubInterior(kit,b) {
  const f=kit.frame()
  f.box(b.x,b.y+b.h/2,b.z,b.w,b.h,b.d,black)
  for(let i=0;i<9;i++){
    const z=b.z+(i-4)*.88
    f.box(b.x,5.354,z,b.w-.04,.075,.805,0x333849,'shell')
    f.box(b.x,5.31,z-.422,b.w-.08,.084,.071,iron,'trim')
    if(i%2===0) {
      f.box(b.x+.26,5.26,z-.422,b.w-.95,.032,.034,i%4?jade:rose,'led')
      spill(f,b.x,2.752,z,5.89,2.8,i%4?0x164359:0x551633)
    }
  }
  for (const s of [-1,1]) {
    const frame=kit.frame(32.94,b.z+s*b.d/2,0,s)
    frame.box(0,5.37,.062,5.72,.48,.14,iron)
    frame.box(0,5.074,.076,5.69,.062,.061,rose,'led')
    placard(frame,0,5.375,.17,3.03,0)
    frame.box(0,5.739,.017,5.75,.077,.17,jade,'led')
  }
  const entry=kit.frame(33.01,-7.115,1,0)
  placard(entry,0,4.57,.185,1.45,2)
  const inside=kit.frame(32.655,-6.323)
  placard(inside,0,4.38,.157,.69,1)
  const marquee=kit.frame(30.23,-8.17,-1,0)
  placard(marquee,0,4.36,.18,2.62,1)
  const lower=kit.frame(30.28,-8.04,-1,0)
  placard(lower,0,2.276,.068,1.95,3)
}

function hullTrim(kit,low) {
  const f=kit.frame(), side=kit.frame(-35.84,0,1,0)
  const span=11.02
  for (let i=0;i<=6;i++) {
    const z=.12+i*span/6
    f.pipe(-35.84,3.62,z,.041,1.16,iron)
    f.pipe(-35.84,4.11,z,.078,.17,black)
    f.pipe(-35.84,4.142,z,.081,.049,amber,'led')
    if(i<6) {
      side.beam(-z,4.05,-z-span/6,4.05,.019,.064,.079,silver,'trim')
      side.beam(-z,3.93,-z-span/6,3.93,.013,.031,.038,ice,'led')
    }
  }
  // Restrained service trunk and insulated copper feeds under the track.
  const rim=kit.frame(-33.842,0,1,0)
  for(let k=0;k<3;k++){
    rim.beam(-4.53,2.42+k*.12,-11.1,2.42+k*.12,0,.093,.118,k===1?copper:iron,'trim')
    if(!low)for(let i=0;i<7;i++)rim.box(-4.75-i,2.42+k*.12,.02,.074,.131,.16,silver,'trim')
  }
  for(let i=0;i<4;i++){
    const z=4.69+2.08*i
    rim.beam(-z,2.745,-z-.7,2.365,-.074,.112,.11,black)
    rim.beam(-z-.7,2.365,-z-1.42,2.745,-.074,.094,.09,iron)
  }
  placard(rim,-7.56,3.406,.052,2.43,0)
  placard(kit.frame(-30.56,2.47,1,0),0,3.45,.063,1.86,1)
  placard(kit.frame(-35.765,5.31,1,0),0,3.39,.073,1.95,2)
  for(const z of [1.84,4.13]){
    f.box(-32.28,3.05,z,2.76,.015,.04,amber,'led')
    for(const x of [-33.39,-32.62,-31.84,-31.06])f.box(x,3.058,z,.22,.019,.073,black)
  }
  spill(f,-31,3.056,2.61,1.52,2.85,0xb45512)
}

// The Rain District routes are plain weathered steel and concrete with the power
// out: no lit strips, pools or signage. Geometry still matches the collision solids.
function blackout(materials) {
  const scan=(name,tint,metalness)=>{
    const {map,normalMap,roughnessMap}=textured(name)
    return lampLit(new T.MeshStandardMaterial({vertexColors:true,color:tint,map,normalMap,roughnessMap,roughness:.9,metalness}))
  }
  const skins={shell:scan('concrete',0xc4c0b8,0),steel:scan('iron',0xe4e0d8,.25),trim:scan('concrete',0x8a867e,.1),grille:scan('iron',0x77746e,.3)}
  for(const [key,material] of Object.entries(materials)) {
    if(skins[key]){material.dispose();materials[key]=skins[key]}
    else if(key!=='directory'){material.visible=!material.transparent;material.vertexColors=false;material.color?.setScalar(material.transparent?0:.025)}
    else material.color?.setScalar(.1)
  }
  for(const key of Object.keys(skins)){
    materials[key]??=skins[key]
    // The painted tones were chosen for lit neon rooms; lift them for lamp light.
    materials[key].color.multiplyScalar(2.4)
  }
}

export function buildExtensions(scene,quality,mapId) {
  const low = quality==='low', city=mapId==='ridge'
  const kit=streetscape(low), f=kit.frame(), solids=extensions[mapId]
  if(!solids) throw new RangeError('Missing elevated routes for '+mapId)
  const stairs=solids.filter(b=>b.step)
  for(const flight of [stairs.slice(0,stairs.length/2),stairs.slice(stairs.length/2)])staircase(kit,flight,city,low)
  for(const b of solids) {
    if(b.role==='deck')panelDeck(f,b,city,low)
    if(b.role==='guard'||b.role==='back')guard(kit,b,city)
    if(b.role==='strut')support(f,b,city)
    if(b.role==='roof')clubInterior(kit,b)
    if(b.role==='rack')rack(kit,b,low)
  }
  if(!city)hullTrim(kit,low)
  const terminal=solids.find(b=>b.role==='directory')
  kiosk(kit,city,terminal)
  const materials={...routeMaterials(city,low),directory:directory(city,low,terminal)}
  if(city)blackout(materials)
  const group=kit.finish(city?'Rain / Relay Club':'Aphelion / Hull Rail',materials)
  for(const mesh of group.children) {
    if(mesh instanceof T.Mesh && mesh.material.transparent)mesh.userData.skipDeckReflection=true
  }
  scene.add(group)
  return time=>{
    if(!group.visible)return
    const intensity=city?1.76+.61*Math.sin(time*3.71)+.26*Math.cos(time*7.42):1.57+.68*Math.sin(time*1.86)
    materials.pulse.color.setScalar(city?intensity*.02:intensity)
  }
}
