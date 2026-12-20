import { Hull } from './void-hull.js'

const obsidian=0x0f181e, carbon=0x23313b, slate=0x3e5362, tin=0x6e7b81
const zinc=0x9fa9a9, bronze=0x874126, ochre=0xca6327, brass=0xeeb96b
const blue=0x73d8ff, sodium=0xff8e26, red=0xff2e14, ice=0xe3f8ff
const sides=[-1,1]

// The recovery gantry sits below the launch rail. The prow, core and
// stern share a deep, faceted pressure envelope around the two hangars.
function pressureVessel(h) {
  h.beam([0,-20,-87],[0,-17,-27],36,17,carbon,0,2.01,8)
  h.beam([0,-16,-29],[0,-16,29],80,29,slate,0,1,8)
  h.beam([0,-16,26],[0,-12,78],80,26,carbon,0,.62,8)
  h.box(0,-4.28,0,74.3,8,74.5,carbon)
  h.box(0,-3,49,28,5.83,24.45,slate)
  h.box(0,-7,41,36,2.65,45,obsidian)
  h.box(0,-9,60,33,3.65,7,slate)
  h.box(0,-3,-45,54,5.4,17,obsidian)
  h.box(0,-6,-63,39,5.1,29,carbon)
  for(const s of sides) {
    h.beam([19*s,-16,-79],[29*s,-10,67],11,13,slate,0,1.22,8)
    h.beam([21*s,-7,-76],[31*s,-5,-37],10,4.55,carbon,0,1.4,8)
    h.beam([31*s,-5,37],[23*s,-9,72],10,5,carbon,0,.8,8)
    h.beam([31*s,-9,49],[36*s,-10,69],15,12,slate,0,.71,8)
    h.beam([31*s,-8,36],[39*s,-9,64],11,9,obsidian,0,.71)
    h.beam([25*s,-12,54],[33*s,-15,106],9,11,carbon,0,.73,8)
    for(let i=0;i<7;i++) {
      const z=53+i*4.9
      h.box((31+i*.94)*s,-9+i*.18,z,11.5-i*.45,1.74,3.91,i===2?ochre:slate)
      h.box((31+i*.94)*s,-8+i*.18,z,6.11,1.46,1.56,carbon)
    }
    // Side buttresses pick up the load of both habitation spines.
    for(let i=0;i<9;i++) {
      const z=-83+i*17.6
      h.beam([18*s,-16,z*1.02],[55*s,-10,z],13,14,carbon,0,.73,8)
      h.beam([21*s,-12,z*1.02],[55*s,-6,z],7,7.3,slate,0,.81,8)
      for(const d of sides)h.tube([26*s,-7,z+d*3.1],[52*s,-7,z+d*3.1],1.12,bronze)
    }
    // Broad docking sockets tie the wider aft ring back into the deck.
    h.beam([s*53,-11,57],[s*65+12,-28,118+11*s],21,16,carbon,0,.74,8)
    h.beam([s*55,-7,77],[s*73+12,-26,118+11*s],9,11,slate,0,.77,8)
    h.beam([s*55,-7,77],[s*24,-17,77],7,7,carbon,0,1.14)
  }
}

// Long catapults keep the negative space below the planet open from the deck.
// Their thermal strips read in perspective as well as straight down.
function launchRail(h,s,low) {
  const x=s*15.9
  h.beam([x,-8,-40],[x,-9,-112],16.3,14.3,carbon,0,.64,8)
  h.box(x,-3.5,-74.25,9.24,4.81,73,slate)
  h.box(x,-1.27,-74.8,7.68,.64,72.26,obsidian)
  h.box(x,-.82,-74,1.36,.44,71.6,carbon)
  for(const d of sides) {
    h.box(x+2.1*d,-.74,-74,1.09,.53,71.6,tin)
    h.box(x+3.28*d,-.82,-74.3,.93,.52,72,slate)
    h.box(x+d*1.53,-.73,-74,.08,.09,71.6,blue,2.73)
    h.box(x+4.5*d,-1,-74.6,1.64,.73,71.3,carbon)
    for(let n=0;n<17;n++) {
      const z=-39.8-n*4.23
      h.box(x+d*4.81,-.56,z,1.02,.54,4.06,n%5===0?ochre:tin)
      if(n%2===0)h.box(x+d*4.83,-.24,z,1.06,.14,1.55,sodium,3.1)
      if(!low)h.box(x+d*1.09,-.84,z,.61,.44,2.57,slate)
    }
    if(!low)h.flare(x+4.7*d,-.12,-109,red,-5.2)
    h.box(x+d*4.79,-.18,-109,.62,.27,.52,red,9)
  }
  h.beam([x,-6,-106],[x,-4,-114],12,7,slate,0,.75,8)
  h.box(x,-2,-111,10.27,1.67,2.7,carbon)
  h.box(x,-1,-111,7.44,.54,.86,ochre)
  for(let j=0;j<16;j++) {
    const z=-41.3-j*4.22
    h.box(x,-.55,z,1.03,.18,3.65,j%5===0?zinc:slate)
    h.box(x,-.417,z+1.14,.84,.12,.45,ice,3.73)
    if(j%4===0&&!low)h.flare(x,-.27,z+1.24,blue,3.8)
    if(j%2===0)h.beam([x+s*4,-6,z],[s*51,-15,z+3],4.3,4.5,slate,0,1.29)
  }
  // Welded plates and two repeated service markings at the launch threshold.
  const c=s*5.14
  for(let j=0;j<6;j++) {
    const z=-38.9-j*2.45
    h.box(c,-.421,z,10.19,.47,2.31,j%3?slate:carbon)
    h.box(c,-.161,z,6.3,.07,.22,tin)
    h.beam([c,-.1,z-.91],[c+s*1.62,-.1,z+.38],.27,.09,brass)
  }
  for(let j=0;j<9;j++) {
    const z=-52.8-j*2.7
    h.box(c,-4.24,z,10.26,.7,2.53,j%2?obsidian:carbon)
    h.box(c,-3.77,z,7.16,.4,.32,slate)
  }
}

function conduits(h,s,low) {
  const x=40.41*s
  h.box(x,-4.5,0,6.81,2.75,98,obsidian)
  for(let j=0;j<5;j++){
    const u=x+(j-2)*1.13
    h.tube([u,-1.5,-49],[u,-1.5,49],1.12,[tin,bronze,carbon,slate,tin][j])
  }
  for(let i=0;i<18;i++) {
    const z=i*5.44-46.09
    h.box(x,-1.62,z,7.06,2.39,.82,slate)
    h.box(x,-.44,z,7.29,.18,.67,i%6===1?ochre:tin)
    if(i%3===1) {
      h.box(x,-.47,z-1,7.31,.56,2.8,carbon)
      h.box(x,-.17,z-1,4.64,.19,2.37,slate)
      h.box(x,-.025,z-1,3.12,.16,.16,blue,3.71)
      if(!low)h.flare(x,.21,z-1,blue,3)
    } else if(!low) {
      for(let j=0;j<4;j++)h.tube([x+(j-1.5)*1.13,-1.5,z+1.46],[x+(j-1.5)*1.13,-1.5,z+1.88],1.38,carbon)
    }
  }
  // Sloped exhaust shrouds taper between exposed thermal fins.
  for(let i=0;i<7;i++) {
    const u=(15+i*2.7)*s
    h.beam([u,-3,37],[u+s*3,-7,55],2.35,3.6,i===2?bronze:slate,0,.58)
    h.beam([u,-2.14,37],[u+s*3,-5.67,55],1.39,2.15,carbon,0,.58)
    h.box(u,-1.12,37.9,1.93,.38,.78,i%3===1?sodium:tin,i%3===1?2.6:0)
  }
  for(let j=0;j<5;j++) {
    const x1=s*(23+j*3.22),z1=-43-j*2.5
    h.beam([x1,-6,-37],[x1-s*1.14,-9,z1-15],2.89,7.79,carbon,0,.62)
    h.box(x1,-2.13,-40.65,2.8,3.14,7,j===1?bronze:slate)
    for(let i=0;i<8;i++)h.box(x1,-.54,-37.86-.79*i,2.27,.36,.36,tin)
  }
  // Alternating rectangular cutouts and diagonal supports around the outer hull.
  for(let j=0;j<15;j++) {
    const z=-105+j*12.24
    h.beam([s*61,-4,z],[s*71,-14,z+2],7.26,8.63,slate,0,.67,8)
    h.box(s*65,-7,z,6.43,3.31,11.84,carbon)
    h.box(s*67,-4.53,z,2.66,1.47,8.05,tin)
    h.box(s*67,-3.77,z,1.06,.27,5.31,j%3?carbon:ochre)
    if(low)continue
    for(let i=0;i<5;i++)h.box(s*69,-8,z+i*1.16-2.3,2.77,3.88,.68,slate)
  }
}

export function carrierHull(scene,paint,lights,quality) {
  const h=new Hull()
  pressureVessel(h)
  for(const s of sides) {
    launchRail(h,s,quality==='low')
    conduits(h,s,quality==='low')
  }
  h.build(scene,paint,lights,'Aphelion / catapults, keel and recovery bay')
}
