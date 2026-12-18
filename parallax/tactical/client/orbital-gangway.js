import { shuttle } from '../shared/tern-ramp.js'

const shadow=0x131c24,black=0x212c35,slate=0x405460,zinc=0x849ca5,sand=0xd8c199
const cream=0xe5ddcd,red=0xc34c21,orange=0xf68a28,amber=0xff9e44,steel=0x687784

function flightGlove(f){
  const x=-1.292,z=11.692,y=shuttle.y+.052
  // The rolled safety cuff slips under the last tread. A long thumb seam
  // and four separately bent fingertips give the glove a relaxed curl.
  const p=(u,h,v)=>[x+u-v*.486,y+h,z+v+u*.486]
  const band=(a,b,r,c)=>f.beam(p(0,0,a),p(0,0,b),r,c,'trim',10,true)
  band(-.192,-.1,.069,shadow)
  band(-.137,-.059,.071,red)
  band(-.126,-.111,.073,cream)
  band(-.089,-.064,.074,black)
  band(-.06,.016,.065,red)
  for(let i=0;i<4;i++){
    const u=(i-1.5)*.0347
    const s=[.076,.089,.081,.062][i]
    const a=p(u,.013,.001),b=p(u*1.132,0,s*.51),c=p(u*1.243,-.028,s+.03)
    f.beam(a,b,.0193,i===1?cream:red,'hull',7,true)
    f.beam(b,c,.0178,red,'hull',7,true)
    f.beam(c,p(u*1.279,-.032,s+.042),.0168,shadow,'trim',6,true)
    f.beam(p(u,.057,-.035),p(u,.051,-.009),.012,cream,'hull',6)
  }
  f.beam(p(-.051,0,-.05),p(-.093,-.008,.002),.024,red,'hull',7)
  f.beam(p(-.093,-.008,.002),p(-.108,-.028,.048),.018,black,'trim',7,true)
}

export function rescueRamp(dock) {
  const {x,y,z,nx,nz,near,far,width,rise}=shuttle
  const f=dock.frame(x,z,nx,nz)
  const top=v=>y+.012+rise*(far-v)/(far-near)
  function strip(left,right,start,end,h,tint,key='hull') {
    const a=top(start)+h,b=top(end)+h
    f.surface([[left,b,end],[right,b,end],[right,a,start],[left,a,start]],tint,key)
  }
  const half=width*.5
  f.box(0,y+.032,far-.12,width+.073,.061,.279,black,'trim',true)
  strip(-half,half,near,far,0,shadow)
  const n=15
  for(let i=0;i<n;i++){
    const a=near+i*(far-near)/n,b=near+(i+1)*(far-near)/n
    strip(-half+.01,half-.01,a+.007,b-.007,.009,i%2?slate:steel)
    strip(-half+.09,half-.09,a+.029,a+.062,.013,black,'trim')
    strip(-half+.161,half-.161,b-.054,b-.021,.016,i%3?zinc:sand,'trim')
    for(const s of [-1,1]) {
      const u=s*(half-.238)
      strip(u-.057,u+.057,a+.001,b-.001,.019,i%4===0?amber:orange,i%4===0?'light':'trim')
      if(!dock.low)for(const shift of [.107,.167,.218])strip(u-.726*s-.201,u-.726*s+.201,a+shift,a+shift+.018,.018,black,'trim')
    }
  }
  for(const s of [-1,1]){
    const u=s*(half-.06)
    f.beam([u,top(near)-.026,near],[u,top(far)-.026,far],.136,black,'trim',6,true)
    f.beam([u,top(near)+.061,near],[u,top(far)+.061,far],.051,zinc,'trim',5,true)
    for(const v of [near+.48,far-.63]){
      f.box(u,top(v)+.066,v,.189,.137,.218,orange,'trim',true)
      f.box(u,top(v)+.128,v,.124,.031,.17,amber,'light',true)
    }
    f.beam([u,top(near)-.17,near],[u,top(far-1.41)-.16,far-1.41],.091,steel,'trim',6)
    const rise=top(near+.921)-y-.058
    f.box(u,y+rise/2,near+.921,.203,rise,.292,slate,'hull',true)
    f.box(u,y+rise-.209,near+.921,.229,.134,.322,zinc,'trim',true)
    f.box(u,y+.073,near+.921,.367,.152,.611,shadow,'trim',true)
  }
  f.plate(0,y+2.653,near-.011,1.951,.59,.038,.087,black,'trim')
  f.decal('berth',0,y+2.655,near+.032,1.836,.459)
  f.glow(0,y+2.932,near+.032,1.691,.018,cream)
  f.plate(0,y+3.34,near-.03,1.779,.539,.042,.104,black,'trim')
  f.decal('glass3',0,y+3.34,near+.017,1.635,.429)
  f.box(0,y+3.34,near+.047,.041,.439,.063,slate,'trim')
  for(const s of [-1,1]){
    f.decal('warning',s*1.212,y+2.643,near+.021,.441,.143)
    f.box(s*1.227,y+3.097,near+.041,.104,.567,.081,zinc,'trim',true)
    f.glow(s*1.227,y+3.211,near+.084,.053,.113,amber)
  }
  flightGlove(f)
}
