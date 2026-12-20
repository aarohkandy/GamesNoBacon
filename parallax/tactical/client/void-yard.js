import { habitat, derrick } from './void-foundry.js'
import { carrierHull } from './void-keel.js'
import { Hull } from './void-hull.js'

const slate = 0x344653, alloy = 0x667484, steel = 0x4b5b6c
const graphite = 0x1e2d3c, shadow = 0x0c1620, orange = 0xac5426, rust = 0x653020
const iris = 0x87e3ff, white = 0xccecff, sodium = 0xffa24b, red = 0xff3926
const palette = [slate,steel,alloy,graphite,slate,steel,alloy,orange]

function random(seed) {
  return () => ((seed = Math.imul(seed,1664525)+1013904223 >>> 0)/4294967296)
}

function leg(h,x,y,z,w,height,c) {
  h.beam([x,y,z],[x,y+height,z],w,w,c,0,.74,8)
  for(const k of [.15,.42,.86]) h.tube([x,y+k*height,z],[x,y+k*height+.26,z],w*(1.12-k*.27),graphite)
}

// Stacked edge habitats. Each cutout between them keeps open sight to space.
function breakwater(s,quality) {
  const h = new Hull()
  const rand = random(s<0?715:312)
  const x = s*56
  h.box(x,-8,-19,21,11,194,graphite)
  h.box(x-s*7,-3,-19,8,2,193,steel)
  for(let j=0;j<4;j++) {
    const y = -10+j*2.2
    h.tube([x-12*s,y,-113],[x-12*s,y,78],1.6,j===2?orange:alloy)
  }
  for(let i=0;i<17;i++) {
    const z = i*11.15-106
    h.box(x-12.1*s,-7,z,2.6,10.2,1.4,steel)
    h.box(x-13.45*s,-4.12,z,.3,.56,1.07,i%3?sodium:red,3)
    if(i%3===1) {
      h.beam([x-14*s,-9,z],[x-17*s,-4,z+5],.8,.8,slate)
      h.box(x-15*s,-3,z,6,1.3,8.7,alloy)
    }
    const tall = i%4===1 || i%5===0
    const height = tall?9+rand()*10:1.1+2.1*rand()
    const width = 9.6+rand()*3.4
    const hull = x+s*(s>0?4:0)
    const skin = hull-s*(width/2+.06)
    h.box(hull,height*.5-1,z,width,height+2,10.9,palette[i%palette.length])
    h.box(hull,height-.5,z,width+.27,1.3,10.96,graphite)
    h.box(hull,height+.24,z,width+.39,.42,10.55,alloy)
    h.box(skin,height-.24,z,.31,.19,9.7,i%3?iris:sodium,2.3)
    for(let j=0;j<7;j++) {
      const zz = z-4+j*1.345
      h.box(skin-.08*s,height-1.4,zz,.34,.55,1.04,rand()<.28?sodium:white,rand()<.31?.08:1.8)
    }
    if(tall) {
      for(const side of [-1,1]){
        const z2 = z+side*4.9
        h.box(skin-.33*s,height*.46,z2,1.4,height+1.3,1,slate)
        h.beam([skin-.5*s,height-2,z2],[skin-4.6*s,1,z2],1,1,steel)
        h.box(skin-1.11*s,height-3.1,z2,.24,1.5,.27,orange)
        h.box(skin-1.23*s,height-2.38,z2,.22,.22,.38,white,5.7)
        h.flare(skin-1.46*s,height-2.38,z2,iris,4.3)
      }
      h.box(skin-.31*s,height*.41,z,1.2,height*.49,7.2,graphite)
      for(let j=0;j<6;j++) h.box(skin-.99*s,height*.24+.71*j,z,.24,.27,6.9,alloy)
      h.box(skin-.92*s,height*.26,z-2.6,.47,height*.42,.61,orange)
      h.box(hull,height+1.35,z,8,2.3,7.3,slate)
      h.box(hull,height+2.43,z,8.8,.57,7.7,steel)
      if(i%3===1) {
        const mastH=6+4.4*rand()
        leg(h,hull,height+2.65,z,.46,mastH,alloy)
        h.box(hull,height+mastH+2.7,z,.28,.3,.28,red,10)
        h.flare(hull,height+mastH+2.7,z,red,-5.2)
      }
    }
    habitat(h,hull,skin,height,z,i,quality,tall)
    if(quality!=='low'&&!tall&&i%3){
      for(let j=0;j<5;j++) {
        const a=rand()*6-3, b=rand()*7-3.5
        h.box(hull+a,height+.7,z+b,.7+rand()*2,.62+rand(),.7+rand()*1.9,palette[Math.floor(rand()*7)])
      }
    }
  }
  return h
}

// Two rail cranes and their support spines define a deep vanishing point.
// The high launch corridor at z=-75, y>50 stays free for passing craft.
function dock(x,z,height,s,seed,quality) {
  const h=new Hull()
  const rand=random(seed)
  const edge = x-s*6.5
  h.beam([x,-20,z],[x,height,z],21,15,steel,0,.63,8)
  h.box(x,height*.5-2,z-4,13,height+12,6,graphite)
  for(let y=-9;y<height-5;y+=6) {
    const width=19-5*(y/height)
    h.box(x,y,z,13.6,4.7,width,slate)
    h.box(x,y+2.36,z,14,.41,width+.54,alloy)
    h.box(edge-s*.6,y+1.69,z,.21,.38,width*.9,shadow)
    for(let j=0;j<12;j++) {
      const q = z+width*((j+.5)/14-.43)
      h.box(edge-s*.74,y+1.69,q,.17,.24,width*.051,rand()>.18?iris:sodium,rand()>.4?2.8:.07)
    }
    for (let j=0;j<4;j++) h.box(edge-s*.85,y-1,z-5.3+j*3.4,1.36,3.6,2.77,palette[Math.floor(rand()*6)])
  }
  for(const sign of [-1,1]){
    const nose = z+sign*7.5
    h.beam([x-s*4,-9,nose+sign*6],[x-s*5,height-6,nose],2.2,3.2,alloy)
    h.beam([x-s*4,1,nose+sign*6],[x-s*5,height-9,nose],2.55,3.5,orange)
    for(let i=0;i<3;i++){
      const xx=x+s*(2.9+i*1.3)
      h.tube([xx,-9,nose],[xx,height+2,nose],1.18,i===1?rust:slate)
    }
  }
  const link=height+4.42
  h.box(x,height,z,14,6.9,13.5,slate)
  h.box(x,height+.35,z,14.4,2.4,13.6,shadow)
  for(let i=0;i<=12;i++) {
    const offset=-6+i
    h.box(x+offset,height+.25,z+6.86,.79,1.08,.22,rand()>.55?white:sodium,rand()>.26?2:.06)
    h.box(edge-.88*s,height+.25,z+offset,.18,1.12,.8,rand()>.68?sodium:white,rand()>.2?2.7:.05)
  }
  h.box(x,height+3.45,z,15,1,14.4,steel)
  h.box(x,height+3.68,z,15.15,.14,14.64,iris,3.8)
  for(let j=0;j<5;j++) {
    const mx=x+(j-2)*2.45, mz=z+.7*rand()
    const mh=1+rand()*6
    leg(h,mx,link-.5,mz,.52,mh,steel)
    if(j%2===0) {
      h.flare(mx,link+mh-.46,mz,red,-6.9)
      h.box(mx,link+mh-.46,mz,.42,.3,.24,red,12)
    }
  }
  const run=29, endX=x-s*run
  for(const y of [height-3.65,height-7.3]){
    h.box(x-s*run*.5,y,z,run,.67,3.8,steel)
    h.box(x-s*run*.5,y-.12,z+1.93,run-.5,.14,.11,sodium,2.9)
  }
  for(let i=0;i<8;i++) {
    const xa = x-s*i*run/8, xb=xa-s*run/8
    for(const side of [-1,1]){
      const zz=z+side*1.49
      h.beam([xa,height-3.7,zz],[xb,height-7.2,zz],.44,.52,i%2?alloy:steel)
      h.beam([xa,height-7.2,zz],[xb,height-3.7,zz],.35,.34,slate)
    }
  }
  h.box(endX,height-5.6,z,2.4,4.4,4.34,orange)
  h.flare(endX-s*1.35,height-4,z+1.87,sodium,8)
  h.tube([endX,height-7.5,z],[endX,height-15.3,z],.18,steel)
  h.box(endX,height-15.7,z,1.3,.94,1.35,orange)
  derrick(h,x,height,z,s,quality)
  return h
}

// A split, canted dry-dock loop seen from the aft spawn. Paired concentric
// rails and cross braces give it real width and silhouettes at grazing angles.
function cradle(quality) {
  const h=new Hull(),rand=random(822)
  const point = (a,r,depth) => [12+Math.sin(a)*r, -20+Math.cos(a)*r, 118+Math.sin(a)*11+depth]
  const count=quality==='low'?42:62
  for(let i=0;i<count;i++) {
    const a = i*2*Math.PI/count, b = (i+1)*2*Math.PI/count
    const mid = (a+b)*.5
    if (Math.cos(mid)<-.47 || Math.abs(mid-.82)<.083) continue
    h.beam(point(a,75,0),point(b,75,0),10,4.2,slate)
    for(let k=0;k<2;k++) {
      const r=k?79.5:68.5
      h.beam(point(a,r,-4),point(b,r,-4),1.45,1.45,k?alloy:steel)
      h.beam(point(a,r,-5),point(b,r,-5),.4,.4,k?iris:sodium,k?2.9:4.5)
      h.beam(point(a,r,3),point(b,r,3),2,1.9,steel)
    }
    h.beam(point(a,68.5,-4),point(b,79.5,-4),.97,.98,steel)
    h.beam(point(a,79.5,-4),point(b,68.5,-4),.6,.68,alloy)
    h.beam(point(a,68.5,-4),point(a,79.5,-4),1.48,1.35,alloy)
    h.beam(point(a,73.5,-4),point(b-.008,73.5,-4),3.38,2.96,rand()>.7?steel:graphite)
    for(let j=0;j<4;j++) {
      const aa=a+(b-a)*(j+.12)/4
      h.beam(point(aa,74,-5.91),point(aa+.013,74,-5.91),.43,.41,rand()>.4?white:sodium,3)
    }
    if(i%5===0){
      const p=point(mid,79,-4)
      h.box(...xyz(p),8,6,11,slate)
      h.box(p[0],p[1],p[2]-5.62,7,.66,.3,iris,3.4)
      h.flare(p[0],p[1],p[2]-6,iris,14.3)
      h.tube(point(mid,68,0),point(mid,85,0),2.5,steel)
      h.flare(...xyz(point(mid,85,-1)),red,-9)
    }
  }
  for(const x of [-30,37]) {
    h.beam([x,-12,60],[x,3,105],10,12,graphite,0,.55,8)
    for(let i=0;i<6;i++)h.box(x,-9+i*1.87,68+i*5.9,8,.26,2.3,white,2.5)
  }
  return h
}

/** @returns {[number,number,number]} */
function xyz(point) {return [point[0],point[1],point[2]]}

export function buildYard(scene,paint,lights,quality) {
  carrierHull(scene,paint,lights,quality)
  for(const s of [-1,1]) {
    breakwater(s,quality).build(scene,paint,lights,s<0?'Port habitation spine':'Starboard habitation spine')
  }
  dock(-61,-53,29,-1,6675,quality).build(scene,paint,lights,'Fore magnetic recovery frame')
  dock(65,-26,33,1,3362,quality).build(scene,paint,lights,'Starboard launch crane')
  dock(-71,32,39,-1,4888,quality).build(scene,paint,lights,'Outer approach tower')
  cradle(quality).build(scene,paint,lights,'Aft orbital dry dock')
  if(quality!=='low')distantPier().build(scene,paint,lights,'Tidal recovery arm')
}

// An outboard docking arm projects across the sunlit terminator. Its lower
// edge is above passing tenders and its Z range is beyond the rescue launch.
function distantPier() {
  const h=new Hull(), rand=random(1773)
  const pier=-173
  h.beam([-123,-9,pier],[-110,92,pier],36,29,graphite,0,.64,8)
  h.beam([-110,92,pier],[-109,117,pier],23,18,steel,0,.73,8)
  h.box(-110,99,pier,25,14,22,graphite)
  for(const dx of [-8,-1.25,4.1]){
    const top=dx<0?139+dx:127
    h.beam([-109+dx,104,pier],[-108+dx,top,pier],1.94,1.43,slate,0,.27)
    h.flare(-108+dx,top,pier,dx<0?red:iris,-10)
    h.box(-108+dx,top,pier,.63,.72,.63,red,5.2)
  }
  for(let j=0;j<9;j++){
    const y=15+j*9.7, x=-120+1.25*j
    h.box(x,y,pier,32-j,2.8,33-j,slate)
    h.box(x,y+.4,pier+16.7-j*.5,22-j,.41,.38,j%3?iris:sodium,3.2)
    for(const s of [-1,1]) {
      const x1=x+s*(15.5-j*.52)
      h.beam([x1,y,pier+13],[x1+1,y+9,pier+12],1.86,2.5,alloy)
    }
  }
  const node=(n,k)=>[-106+n*5,111-n*.68+k*(7.3-n*.26),pier+n*.22]
  for(let i=0;i<13;i++){
    const a=node(i,0), b=node(i+1,0), c=node(i,1), d=node(i+1,1)
    h.beam(a,b,3.8,1.24,graphite)
    h.beam(c,d,1.8,.98,steel)
    h.beam(i%2===0?a:c,i%2===0?d:b,.86,.93,steel)
    h.beam(a,c,.51,.51,steel)
    if(i<3||i===7||i===12) {
      h.box(a[0]+2,a[1]+2.1,a[2],4.6,5.4,5.8,i===12?orange:slate)
      h.box(a[0]+2,a[1]+3.5,a[2]+3,3.55,.59,.52,rand()<.5?white:sodium,4.6)
      h.flare(a[0]+2,a[1]+3.5,a[2]+3.5,sodium,7.1)
    }
    if(i%3===0)h.box(a[0]+.6,a[1]+.32,a[2]+1.93,2.2,.33,.26,white,4.4)
  }
  for(let i=0;i<3;i++) {
    h.beam([-110,129-i*5,pier],node(7+i*3,1),.25,.25,alloy)
  }
  const tip = node(13,0)
  h.box(tip[0],tip[1]+1,tip[2],2.1,4.83,3.7,steel)
  h.flare(tip[0]+1.3,tip[1]+3,tip[2]+1.94,red,-10.9)
  h.box(tip[0]+1.13,tip[1]+3,tip[2]+1.94,.66,.72,.61,red,10.5)
  // The outboard crane grows out of the port keel, far to one side of the
  // cupola's viewing axis. A taper and a pair of service tunnels anchor it.
  h.beam([-123,-9,pier],[-113,-47,pier+11],34,28,slate,0,.63,8)
  h.beam([-113,-47,pier+11],[-21,-46,-97],23,18,graphite,0,.92,8)
  h.beam([-21,-46,-97],[66,-28,-46],21,16,steel,0,.57,8)
  for(let j=0;j<8;j++){
    const x=-113+j*11.5,z=-162+j*8.125
    h.box(x,-37,z,8,2.2,7.5,slate)
    h.box(x,-35.8,z,6.51,.43,1.8,j%2?white:sodium,2.5)
  }
  for(let i=0;i<h.position.length;i+=3)h.position[i]-=136
  for(let i=0;i<h.beacons.length;i+=3)h.beacons[i]-=136
  return h
}
