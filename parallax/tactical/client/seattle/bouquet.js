import { seeded } from '../bay-surfaces.js'

const moss=0x3f662a,sage=0x709040,laurel=0x2b5238
const steel=0x89928f,tin=0x627687,paper=0xcbad81,cream=0xf6dfb2
const colors=[0xffb92e,0xda3334,0xffbc82,0xe9276a,0xee604c,0xf8e3b6]
const tau=Math.PI*2

function flower(f,x,y,z,r,tilt,color,kind,low,rand) {
  const c=Math.cos(tilt),s=Math.sin(tilt)
  const p=(a,v,h)=>f.p(x+v*r*Math.cos(a),y+r*(s*v*Math.sin(a)+h*c),z+r*(h*s-v*c*Math.sin(a)))
  const n=low?5:kind===1?9:kind===2?7:6
  const center=kind===1?0x552823:0xd3811e
  const phase=rand()*tau,open=kind!==0
  const core=f.p(x,y+.263*c*r,z+.263*s*r)
  for(let i=0;i<n;i++){
    const a=phase+i*tau/n,b=a+tau/n,t=(a+b)/2
    const h=open?.16+.24*rand():.786+.3*rand()
    const out=(open?.923:.731)+rand()*.154
    const tone=kind===2&&i%2?cream:color
    const bottom=p(t,.079,0),left=p(a,.747,.157),right=p(b,.747,.157)
    const tip=p(t,out,h),leftTip=p(t-.248*(b-a),out*.924,h-.053),rightTip=p(t+.274*(b-a),out*.96,h-.047)
    if(low)f.quad('steel',tone,bottom,left,tip,right)
    else{
      f.quad('steel',tone,bottom,left,leftTip,tip)
      f.quad('steel',color,bottom,tip,rightTip,right)
      f.quad('trim',color,right,tip,left,bottom)
    }
    f.quad('steel',center,p(a,.242,.191),p(b,.242,.191),core,core)
  }
}

function wrapper(f,u,y,z,seed,low){
  // Fluted zinc pail and the sloping rim of a kraft paper sleeve.
  const n=low?7:11
  const p=(i,r,h)=>f.p(u+Math.sin(i*tau/n)*r,y+h,z+Math.cos(i*tau/n)*r)
  for(let i=0;i<n;i++){
    const j=i+1
    f.quad('trim',i%3?tin:steel,p(i,.078,0),p(j,.078,0),p(j,.106,.206),p(i,.106,.206))
    f.quad('trim',steel,p(i,.114,.198),p(j,.114,.198),p(j,.114,.213),p(i,.114,.213))
    if(seed%3!==2) {
      const h=t=>.355-.071*Math.cos(t*tau/n)+.015*(t%3)
      f.quad('steel',i%2===1?paper:0xb59970,p(i,.074,.207),p(j,.074,.207),p(j,.151,h(j)),p(i,.151,h(i)))
      f.quad('steel',cream,p(i,.151,h(i)),p(j,.151,h(j)),p(j,.074,.207),p(i,.074,.207))
    }
  }
  if(!low) {
    f.pipe(u,y+.036,z,.087,.017,steel)
    f.pipe(u,y+.171,z,.106,.009,steel)
    f.face(u,y+.113,z+.105,.087,.057,0xe4cf94,'trim')
    for(let i=0;i<3;i++)f.face(u,y+.098+i*.014,z+.106,.051+i*.009,.006,0x5a4837,'trim')
  }
}

function bunch(f,u,y,z,n,seed,low){
  const rand=seeded(seed+329)
  wrapper(f,u,y,z,seed,low)
  const tint=colors[seed%6]
  const count=low?Math.ceil(n*.58):n
  for(let i=0;i<count;i++) {
    const t=2.4*i+seed,r=.152*Math.sqrt(i/count)
    const x=u+r*Math.sin(t)
    const top=y+.579+rand()*.091-r*1.064
    const depth=z+r*Math.cos(t)*.631
    const tone=rand()<.156?cream:tint
    const base=y+.196
    f.beam(u,base,x,top,depth,.011,.009,moss)
    const side=i%2?1:-1
    const bud=f.p((u+x)*.5,(top+base)*.5,depth)
    const tip=f.p(x+side*(.056+rand()*.112),top-.029,depth+.027)
    const leaf=(dx,dz)=>f.p(x+side*dx,top-.079,depth+dz)
    const a=leaf(.014,.028),b=leaf(.064,.017),tintLeaf=i%3?sage:moss
    f.quad('steel',tintLeaf,bud,b,tip,a)
    f.quad('steel',laurel,a,tip,b,bud)
    flower(f,x,top,depth,.047+rand()*.023,.63+rand()*.934,tone,seed%3,low,rand)
  }
}

export function marketFlowers(f,u,step,index,low) {
  const n=Math.max(2,Math.floor(step/.36))
  for(let j=0;j<n;j++) {
    const x=u+step*.8*((j+.5)/n-.5)
    bunch(f,x,.961,.201,11,index*43+j*13,low)
  }
}
