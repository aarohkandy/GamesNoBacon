import { seeded } from '../bay-surfaces.js'

const mahogany=0x8f4c25, oak=0xe39a59, iron=0x382424, brass=0xb27939, leaf=0x3e8267
const glow=0xffe8b0
const titles=[0x855242,0x75533f,0x275655,0x743d33,0x655270,0x99663f,0xb1954e,0x314462,0x624436]

// Cast soft pools of amber and green light across the desks. The coloured
// transoms and the organ loft frame the two ends of the reading room.
export function readingRoom(kit,low){
  const rand=seeded(819)
  const f=kit.frame(0,-15)
  const wall=kit.frame(0,-20.3)
  // Amber lancets facing the front lawn and a carved gallery at either end.
  for(const side of [-1,1]){
    const flank=kit.frame(side*18.91,-15,-side,0)
    for(let i=-2;i<=2;i++){
      const u=i*1.91
      flank.face(u,6.4,.13,1.65,9.8,iron,'oak')
      flank.face(u,6.42,.15,1.39,9.48,0xa7b8b8,'glow')
      for(let k=-2;k<=2;k++)flank.box(u+k*.312,6.51,.178,.051,9.52,.11,brass,'metal')
      for(let k=0;k<18;k++)flank.face(u,2.03+k*.514,.239,1.47,.046,iron,'metal')
      for(const sign of [-1,1])flank.beam(u+sign*.729,11.53,u,12.82,.191,.19,.18,oak,'oak')
      flank.box(u,1.51,.25,1.74,.27,.44,oak,'oak')
    }
    const front=kit.frame(0,-9.68,0,-1)
    for(let i=1;i<=5;i++){
      const u=i*3.44*side
      front.box(u,2.23,.17,2.65,3.56,.224,oak,'oak')
      front.box(u,2.23,.298,2.49,3.38,.064,iron,'oak')
      for(let j=0;j<6;j++){
        const y=.59+j*.524
        front.box(u,y,.41,2.45,.072,.24,mahogany,'oak')
        for(let k=-7;k<=7;k++){
          const h=.24+rand()*.208
          const c=titles[Math.floor(rand()*titles.length)]
          front.face(u+.155*k,y+.037+h*.5,.46,.146,h,c,'cloth')
        }
      }
      for(let k=-1;k<=1;k++){
        const a=u+.745*k
        front.face(a,7.99,.072,.678,6.78-Math.abs(k)*.92,k?0xbcd4da:0xffdeac,'glow')
        front.face(a,7.99,.092,.053,6.82,iron,'metal')
        for(let j=-4;j<=4;j++)front.face(a,7.99+.637*j,.094,.68,.037,iron,'metal')
      }
      front.box(u,4.227,.344,3.44,.295,.641,oak,'oak')
    }
  }
  f.box(0,.015,0,38,.03,11,0x964f29,'oak')
  for(const x of [0,-18,18])f.box(x,.037,0,1.84,.014,10.64,0x98483a,'cloth')
  for(const s of [-1,1]){
    f.box(s*.94,.04,0,.048,.016,10.64,0xfacd7b,'cloth')
    f.box(s*19.22,7.35,0,.57,14.75,11.66,mahogany,'oak')
    f.box(s*10.42,7.36,5.65,18.03,14.76,.56,mahogany,'oak')
    f.box(s*1.45,1.52,5.67,.24,3.04,1.1,oak,'oak')
  }
  f.box(0,8.92,5.65,2.84,11.8,.56,mahogany,'oak')
  f.box(0,7.37,-5.67,39,14.78,.68,0xaf7f55,'oak')
  for(let i=-5;i<=5;i++){
    const x=i*3.423
    wall.box(x,2.04,.08,3.4,4.08,.16,iron,'oak')
    for(let j=0;j<8;j++){
      const y=.53+.431*j
      wall.box(x,y,.214,3.38,.066,.338,oak,'oak')
      let u=x-1.51
      while(u<x+1.48){
        const w=.074+rand()*.128,height=.21+rand()*.171
        const tint=titles[Math.floor(rand()*titles.length)]
        const z=.38+rand()*.047
        wall.face(u+w*.5,y+.032+height/2,z,w*.957,height,tint,'cloth')
        if(!low&&rand()>.26)wall.face(u+w*.5,y+.037+height*.8,z+.005,w*.86,.015,oak,'cloth')
        u+=w
      }
    }
    for(const s of [-1,1])wall.box(x+s*1.65,2.11,.23,.124,4.27,.466,mahogany,'oak')
    wall.box(x,4.17,.37,3.49,.221,.74,oak,'oak')
    for(let k=-2;k<=2;k++){
      const u=x+.523*k,h=7.2-Math.abs(k)*.784
      wall.face(u,4.48+h/2,.09,.483,h,k%2?0xf9d6a4:0xb0d4dc,'glow')
      for(let j=0;j<8;j++)wall.face(u,4.92+j*.649,.112,.49,.046,iron,'metal')
      for(const sign of [-1,1])wall.beam(u,4.54+h,u+sign*.292,4.52+h-.36,.13,.064,.16,oak,'oak')
    }
  }
  f.box(0,14.63,0,39,.31,11.7,mahogany,'oak')
  for(let i=-5;i<=5;i++){
    const x=i*3.44, frame=kit.frame(x,-15,1,0)
    for(const s of [-1,1]) {
      if(s>0||i!==0)frame.box(s*5,6.6,0,.34,13.23,.36,mahogany,'oak')
      for(let j=0;j<8;j++){
        const a=j*.132,b=(j+1)*.132
        frame.beam(s*(5-4.6*a*a),7+6.87*a,s*(5-4.6*b*b),7+6.87*b,0,.28,.25,oak,'oak')
      }
    }
    if(i%2)continue
    f.pipe(x,11.64,0,.024,5.73,brass,'metal')
    f.pipe(x,8.86,0,1.08,.14,brass,'metal',16)
    for(let k=0;k<10;k++){
      const a=k*Math.PI/5
      const u=x+Math.cos(a)*.976,z=Math.sin(a)*.976
      f.pipe(u,9.08,z,.085,.56,glow,'glow',8)
      f.pipe(u,8.39,z,.029,.84,brass,'metal',5)
      f.pipe(u,8.034,z,.049,.135,0xffcd70,'glow',6)
    }
  }
  for(const x of [-13.45,-6.5,6.5,13.45]){
    f.box(x,.92,0,4.89,.16,1.77,oak,'oak')
    for(const s of [-1,1]){
      f.box(x+s*2.14,.45,0,.417,.9,1.55,mahogany,'oak')
      for(let i=-1;i<=1;i++){
        const u=x+1.54*i
        f.box(u,1.018,s*.438,.46,.025,.378,0xfbe3af,'cloth')
        for(let j=0;j<6;j++)f.box(u,1.034,s*.438-.11+j*.035,.374-j*.029,.007,.006,0x674335,'cloth')
        f.pipe(u,1.24,s*.101,.027,.48,brass,'metal')
        f.box(u,1.476,s*.151,.49,.118,.21,leaf,'glass')
        f.box(u,1.392,s*.151,.463,.053,.184,glow,'glow')
        f.box(u,.52,s*.802,.68,.109,.63,mahogany,'oak')
        for(const edge of [-1,1]){
          f.box(u+edge*.28,.26,s*.608,.069,.52,.067,iron,'oak')
          f.box(u+edge*.28,.566,s*1.062,.069,1.13,.067,mahogany,'oak')
        }
        f.box(u,1.095,s*1.062,.65,.136,.082,oak,'oak')
        for(let k=-2;k<=2;k++)f.box(u+k*.098,.81,s*1.062,.049,.54,.038,mahogany,'oak')
      }
    }
  }
}
