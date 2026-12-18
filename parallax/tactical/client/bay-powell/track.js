import { seeded } from '../bay-surfaces.js'

const steel=0x9b978f,shadow=0x211c19,bronze=0xa9814b
const chalk=0xfffbf5,cut=0x433a33
const sides=[-1,1]

function stamp(f,uv,x,y,z,w,d,tint=chalk,flip=false){
  const a=x-w*.5,b=x+w*.5,l=z-d*.5,r=z+d*.5
  const A=f.p(a,y,r),B=f.p(b,y,r),C=f.p(b,y,l),D=f.p(a,y,l)
  if(flip)f.quad('print',tint,C,D,A,B,uv)
  else f.quad('print',tint,A,B,C,D,uv)
}

function wheel(f,uv,low){
  const rand=seeded(8794),n=low?48:80
  const p=(a,r,y)=>f.p(r*Math.cos(a),y,45+r*Math.sin(a))
  const rim=(a,b,inner,outer,height,tint,surface='steel')=>
    f.quad(surface,tint,p(a,inner,height),p(b,inner,height),p(b,outer,height),p(a,outer,height))
  for(let j=0;j<n;j++){
    const a=j*Math.PI*2/n,b=(j+1)*Math.PI*2/n
    rim(a,b,3.46,3.82,.011,shadow)
    rim(a,b,3.57,3.76,.014,steel)
    rim(a,b,3.463,3.521,.016,bronze)
    if(j%2===0){
      const [x,,z]=p(a,3.665,0)
      f.box(x,.019,z,.057,.011,.057,bronze,'trim')
    }
    if(!low&&j%10<=2)rim(a,b,3.796,3.916,.012,0xd29136,'trim')
  }
  // Continuous timber chords between two steel rings. Long grain runs
  // across the track, including under the central cable grip.
  const radius=3.48,boards=low?21:33
  const edge=z=>Math.sqrt(Math.max(0,radius*radius-z*z))
  for(let j=0;j<boards;j++){
    const z=radius*(j*2/boards-1)+.003,t=z+radius*2/boards-.006
    const a=edge(z),b=edge(t),y=.014
    const stone=rand()>.69?0xb58253:rand()>.5?0xc58e60:0xdcad7b
    const s=j*.21
    f.quad('wood',stone,f.p(-b,y,t+45),f.p(b,y,t+45),f.p(a,y,z+45),f.p(-a,y,z+45),
      [-b*.49,s,b*.49,s,a*.49,s+.18,-a*.49,s+.18])
  }
  for(const s of sides){
    const x=1.18*s
    f.box(x,.014,45,.145,.02,6.48,cut)
    for(let j=-6;j<=6;j++)f.box(x,.026,45+j*.515,.066,.011,.065,steel,'trim')
    stamp(f,uv.wheelMark,2.35*s,.019,45,1.09,1.09,chalk,s>0)
  }
}

function strip(f,uv,x,start,end,width){
  const length=end-start,count=Math.ceil(length/2.24)
  for(let i=0;i<count;i++){
    const z=start+(i+.5)*length/count
    stamp(f,uv.shine,x,.029,z,width,length/count)
  }
}

function grip(f,uv){
  const rand=seeded(37342)
  const start=-10.04,end=41.31,count=36,step=(end-start)/count
  for(const s of sides){
    for(let i=0;i<count;i++){
      const z=start+(i+.5)*step
      const tint=rand()>.72?0xd6cbc4:0xe6e1db
      stamp(f,uv.grip,.391*s,.006,z,.639,step,tint,i%3===2)
      stamp(f,rand()>.49?uv.setts0:uv.setts1,1.156*s,.009,z,.606,step,tint,i%3===1)
    }
    for(const z of [-7.41,1.24,12.11,19.41,29.57,35.67,40.13]){
      stamp(f,uv.slotCover,s*.389,.013,z,.544,1.05,0xece8de,s<0)
    }
  }
  const rail=(x,z,length,w,tint)=>f.box(x,.014,z,w,.017,length,tint)
  // Dark recesses under the running edges. Leave an actual slot between
  // the two narrow, polished guide edges for the underground grip.
  for(const [a,b] of [[start,41.186],[41.526,48.315]]){
    const length=b-a,z=(a+b)*.5
    rail(0,z,length,.206,shadow)
    for(const s of sides){
      rail(s*.765,z,length,.182,shadow)
      strip(f,uv,s*.788,a,b,.086)
      strip(f,uv,s*.066,a,b,.052)
    }
  }
}

function channels(f,uv){
  for(const [x,z] of [[-3.61,-20.87],[3.49,-7.68],[3.71,8.4],[-3.58,20.17],[-3.62,34.92],[3.87,32.46]]){
    stamp(f,uv.waterLid,x,.011,z,.892,.892,0xeee9de,x>0)
  }
  for(const s of sides){
    for(const z of [22.44,29.82,32.17]){
      stamp(f,uv.inlet,s*6.16,.012,z,.448,.881)
    }
  }
  for(const [x,z] of [[-8.13,34.146],[7.998,35.84],[-8.32,18.279],[8.07,19.279]]){
    const fwd=f.p(x-.958,.047,z+.227),r=f.p(x+.958,.047,z+.227)
    const rear=f.p(x+.958,.047,z-.227),l=f.p(x-.958,.047,z-.227)
    f.quad('print',0xe8d7c1,r,rear,l,fwd,uv.warning)
  }
}

export function powellTrack(f,uv,low) {
  wheel(f,uv,low)
  grip(f,uv)
  channels(f,uv)
}
