import { Color } from 'three'

const black=0x141f2a, rail=0x6b756f, zinc=0xa9aaa0, tar=0x2f414f
const rust=0x8d3825, amber=new Color(0xffb25a).multiplyScalar(1.7)
const frame=0x435968, pile=0x634e3d, green=0x1a5144
const windows=[0x9c7559,0x546374,0x304461,0xffd399,0x756052,0x4b5665,0x654f42,0xe7b784]

function glazed(f,u,y,w,h,i){
  f.face(u,y,.041,w,h,windows[(i+21)%8],'lit')
  f.face(u,y-.33*h,.046,w,.3*h,black)
  f.face(u,y+.37*h,.046,w*.73,.035,i%5===2?amber:zinc,'lit')
  f.box(u-w*.5,y,.078,.081,h+.08,.126,black)
  f.face(u,y+.16,.058,w,.041,tar)
  if(i%3===0)f.face(u-w*.23,y,.057,.102,h,tar)
}

// Weathered riveted spans on timber piles, with a glass waiting room visible
// through the entrance and a dark, unobstructed opening at the end of the line.
export function station(kit,low) {
  const f=kit.frame()
  for(const z of [-45.5,47.1]){
    f.box(-80,4,z,12,16,11,tar)
    f.box(-80,12,z,13,.47,11.7,black)
    f.box(-80,12.36,z,13,.11,11.7,zinc)
    f.box(-80,2,z,12.4,2,11.4,0x775748)
    f.box(-80,13.7,z,6.27,3.26,5.8,black)
    f.box(-80,15.4,z,7,.375,6.44,frame)
    const sign=Math.sign(z)
    const side=kit.frame(-80,z-sign*5.51,0,-sign)
    for(let i=0;i<7;i++){
      const x=(i-3)*1.57
      for(let j=0;j<3;j++)glazed(side,x,4.7+j*2.43,1.54,1.81,i+j)
      side.box(x-.79,6.6,.19,.15,10.35,.31,black)
    }
    side.box(0,10.86,.26,12,.18,.91,rust)
    side.box(0,10.74,.72,11.74,.081,.091,amber,'lit')
    f.pipe(-80,17.2,z,.073,5.8,zinc,'steel',6)
    f.box(-80,20.1,z,.26,.24,.26,0xff3421,'lit')
  }
  f.box(-56,3.71,-4,13,8.21,14,0x544741)
  f.box(-55,8.02,-4,16,.71,14.45,tar)
  f.box(-55,12.09,-4,16,.53,14.91,black)
  f.box(-55,12.41,-4,16,.14,14.97,zinc)
  f.box(-56,12.94,-4,11,.97,9,green)
  f.box(-56,13.55,-4,11.83,.48,9.4,tar)
  for(let i=0;i<4;i++)f.box(-56,.96+2.17*i,-4,13.29,.16,14.26,black)
  const west=kit.frame(-62.503,-4,-1,0)
  west.box(0,3.173,.15,14.39,.39,.572,green)
  west.box(0,7.581,.17,14.42,.172,.594,green)
  west.face(0,7.478,.383,13.95,.049,amber,'lit')
  for(let i=-4;i<=4;i++){
    const u=1.507*i
    for(let j=0;j<3;j++)glazed(west,u,2.019+j*2.181,1.44,1.68,8+i+3*j)
    west.box(u-.755,4.243,.116,.088,6.953,.182,black)
    if(i%3===1)west.box(u,2.916,.423,1.31,.064,.142,amber,'lit')
  }
  for(const i of [-1,1]){
    west.box(i*3.111,11.771,.308,.215,.18,.561,frame)
    west.beam(i*3.16,10.659,i*4.367,11.739,.258,.196,.185,frame)
    west.box(i*4.447,9.948,.09,.143,3.71,.216,rust)
  }
  for(let i=-3;i<=3;i++){
    const u=1.88*i
    west.box(u,.253,2.534,.218,1.36,.18,frame)
    if(i<3)west.box(u+.94,.877,2.534,1.88,.077,.114,zinc)
  }
  const east=kit.frame(-49.5,-4,1,0)
  for(let i=-4;i<=4;i++){
    const x=i*1.48
    glazed(east,x,2.02,1.46,1.63,i)
    glazed(east,x,4.15,1.46,1.67,i+3)
    glazed(east,x,6.28,1.46,1.51,i+5)
    east.box(x-.74,3.86,.17,.106,7.05,.29,tar)
  }
  for(const s of [-1,1]) {
    const flank=kit.frame(-56,-4+7*s,0,s)
    flank.box(0,7.39,.13,13.68,.39,.92,green)
    for(let i=-3;i<=3;i++){
      const x=i*1.78
      glazed(flank,x,2.23,1.62,1.77,i)
      glazed(flank,x,5.54,1.62,2.68,i+3)
      flank.box(x-.88,3.19,.18,.13,8.57,.31,tar)
      flank.box(x,3.57,.16,1.83,.5,.39,rust)
    }
    const z=-4+s*5.94
    f.box(-55,10,z,15,3.88,1.88,black)
    f.box(-54.99,11.48,z,15.1,.12,2.08,amber,'lit')
    f.box(-54.85,8.16,z,15.7,.41,3.59,rail)
    for(let i=-4;i<=4;i++){
      const x=-55+i*1.68
      for(const dir of [-1,1]){
        const module=kit.frame(x,z+dir*.94,0,dir)
        glazed(module,0,10.18,1.61,2.04,i+dir)
      }
      f.box(x,9.86,-4+4.18*s,.107,3.42,.152,rail)
      f.box(x,11.59,-4+3.81*s,1.25,.026,.126,amber,'lit')
    }
    const portal=kit.frame(-46.82,-4,1,0)
    portal.box(s*5.76,9.77,-.61,2.6,4.48,1.19,tar)
    portal.box(s*5.8,8.1,.02,2.89,.45,.18,rust)
    for(let i=0;i<13;i++)portal.face(s*5.79,8.64+i*.205,.05,1.84,.09,black)
    portal.box(s*4.57,10.03,.031,.116,3.43,.088,amber,'lit')
    portal.beam(s*4.55,10.45,s*3.02,11.92,-.11,.168,.3,zinc)
    f.box(-55,8.32,-4+s*3.38,16,.27,.17,rust)
    f.box(-55,8.5,-4+s*3.38,16,.081,.091,amber,'lit')
    f.box(-54.93,11.67,-4+s*2.33,15.97,.081,.14,amber,'lit')
    f.box(-56,7.43,-4+s*7.67,13.43,.059,.065,amber,'lit')
    if(s>0)for(let i=0;i<10;i++){
      f.box(-61.8+1.52*i,11.68,-4,.14,.31,13.76,frame)
      f.box(-61.8+1.52*i,11.46,-4,.14,.07,13.76,zinc)
    }
    f.pipe(-52+s*3,14.17,-4,.096,3.84,zinc)
    f.box(-52+s*3,16.24,-4,.25,.21,.25,0xff4a32,'lit')
  }
  f.box(-56,7.83,-4,15,.28,5.74,black)
  for(let i=-1;i<=1;i++)f.box(-55,8.24,-4+i*1.53,16,.213,.26,zinc)
  f.box(-56,-.63,-4,19.45,.53,18.22,pile)
  f.box(-42,-.67,-4,13.8,.69,7.07,black)
  for(const s of [-1,1]){
    const z=-4+s*8.54
    const facade=kit.frame(-56,z,0,s)
    facade.box(0,.53,0,19,.082,.076,zinc)
    facade.box(0,.18,0,19,.052,.076,zinc)
    for(let i=0;i<11;i++){
      const x=-65+i*1.9
      f.pipe(x,-2.01,z,.24,4.83,pile,'steel',6)
      f.box(x,.37,z,.44,.11,.44,black)
      f.box(x,.48,z,.29,.12,.29,i%3===0?amber:zinc,'lit')
      if(i<10&&!low)facade.beam(x+56,.064,x+57.9,-2.26,0,.15,.131,pile)
    }
  }
  if(!low) {
    for(let i=0;i<39;i++){
      f.box(-56,-.34,-12.73+i*.46,19.44,.061,.44,i%3===0?pile:0x584334)
      f.box(-46.28,-.31,-12.73+i*.46,.11,.12,.441,black)
    }
  }
  // Timber trestle and a row of lamps lead to the wheel.
  f.box(-68,.11,40,68,.64,9.45,black)
  for(const s of [-1,1]){
    f.box(-68,1.47,40+s*4.32,62,.08,.07,zinc)
    for(let i=0;i<16;i++){
      const x=-39-i*4,z=40+s*4.32
      f.pipe(x,-1.32,z,.35,5.57,pile,'steel',6)
      f.box(x,1.39,z,.51,.28,.51,i%2===0?amber:rail,'lit')
      if(i%3===0){
        f.box(x,2.71,z,.11,3.42,.11,black)
        f.box(x,4.28,z,.31,.44,.31,amber,'lit')
        f.box(x,4.57,z,.5,.14,.5,green)
      }
    }
  }
}
