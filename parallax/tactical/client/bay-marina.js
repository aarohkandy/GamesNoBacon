import * as T from 'three'
import { streetscape } from './metro-kit.js'
import { cord } from './bay-lines.js'

const ivory=0xe6d5ae, teal=0x254843, red=0xab4029, brass=0xc88f43, coal=0x22292a
const sea=-1.1, sides=[-1,1]
export const slips=[
  [-26.8,-69.5,11.3,2.12,red],[-11.67,-61.1,10.71,1.69,teal],
  [11.73,-68,12,1.96,ivory],[27.13,-62,11.91,1.82,teal],
  [-33.8,-104,14.07,2.34,ivory],[31.27,-111,12.3,2.14,red],
  [-57.83,-67.8,14.32,2.46,teal],[56.11,-119.8,11.63,1.98,ivory]
]

// Coordinates for both the rigid tug and the analytic wake. The long
// elliptical course keeps the vessel between the light and the bridge.
export function tugPose(time,out) {
  const t=time*.036-.47
  const s=Math.sin(t),c=Math.cos(t)
  const x=148*s-5,z=-156+6.2*c
  const vx=148*c,vz=-6.2*s,len=Math.hypot(vx,vz)
  return out.set(x,z,vx/len,vz/len)
}

// Displacement hull with a narrow bow, raked transom and pinstripes.
// Sweeping several waterlines also rounds the chime below the freeboard.
function hull(f,length,beam,bottom,tint,low){
  const port=[[-.5,.63],[-.43,.91],[-.24,1],[.09,.988],[.24,.883],[.362,.641],[.451,.312],[.5,.03]]
  const rails=[[-.52,.609,.91,coal],[.072,.81,.97,red],[.193,.881,.987,tint],
    [.89,1,1,ivory],[.978,1.011,1.006,coal],[1.074,1.004,1.003,ivory]]
  const point=(s,i,j)=>{
    const [t,b]=port[i],[y,w,z]=rails[j]
    const rise=.49*Math.max(0,Math.abs(t+.082)*2-.632)
    return f.p(s*beam*b*w,bottom+y+rise*y,t*length*z)
  }
  for(let i=1;i<port.length;i++) {
    for(const s of sides){
      const a=s>0?i:i-1,b=s>0?i-1:i
      for(let j=0;j<rails.length-1;j++){
        f.quad('stone',rails[j][3],point(s,a,j),point(s,b,j),point(s,b,j+1),point(s,a,j+1))
      }
      const l=point(s,a,5),r=point(s,b,5)
      cord(f,l,r,.034,0,ivory)
      if(!low&&i%2===0) {
        cord(f,l,[l[0],l[1]+.424,l[2]],.025,0,coal)
      }
      cord(f,[l[0],l[1]+.424,l[2]],[r[0],r[1]+.424,r[2]],.024,0,coal)
    }
    f.quad('stone',0xa4825d,point(-1,i,5),point(1,i,5),point(1,i-1,5),point(-1,i-1,5))
  }
  for(const s of sides){
    const k=s>0?port.length-1:0
    for(let j=0;j<5;j++)f.quad('stone',rails[j][3],point(-s,k,j),point(s,k,j),point(s,k,j+1),point(-s,k,j+1))
  }
}

function cabin(f,length,beam,y,tint,tug,low){
  const d=length*.341,w=beam*1.49,v=length*.031
  f.box(0,y+1.271,v,w,1.47,d,ivory,'stone')
  f.box(0,y+2.369,v,w*.966,.78,d*.98,0x304151,'glass')
  for(const s of sides){
    for(let j=-2;j<=2;j++)f.box(s*w*.49,y+2.384,v+j*d*.237,.084,.753,.085,ivory,'stone')
    for(let j=-2;j<=2;j++)f.box(j*w*.231,y+2.384,v+s*d*.489,.082,.747,.073,ivory,'stone')
    f.box(s*w*.48,y+2.007,v,.17,.106,d+.088,teal,'stone')
    f.box(0,y+1.613,v+s*d*.5,w-.48,.317,.034,0x495759,'glass')
    if(!low)for(let j=-2;j<=1;j++) {
      // Rubber fenders hang from the rail and kiss the waterline.
      const z=length*j*.127
      f.pipe(s*beam*.994,y+.641,z,.14,.49,coal,'stone',6)
    }
  }
  f.box(0,y+2.799,v,w+.39,.143,d+.26,tint===ivory?teal:tint,'stone')
  f.box(0,y+2.904,v,w+.24,.067,d+.15,ivory,'stone')
  const radius=tug?.548:.196
  f.pipe(0,y+2.84,v-d*.43,radius,1.68,coal,'stone')
  f.pipe(0,y+3.389,v-d*.43,radius+.016,.245,red,'stone')
  f.pipe(0,y+3.691,v-d*.43,radius+.034,.081,coal,'stone')
  for(const s of sides){
    f.box(s*(w+.14)*.5,y+2.989,v,.133,.13,.149,s===1?0x65dba3:0xf04d29,'light')
    if(tug)f.box(s*(w+.16)*.5,y+2.361,v,.069,.226,d*.95,0xffcb87,'light')
  }
  return w
}

function mast(f,w,y,h,tug,low){
  const v=tug?.8:-.521
  f.pipe(0,y+(h+2.89)*.5,v,.058,h-2.89,0x6a695e,'stone',6)
  const top=f.p(0,y+h,v)
  f.box(0,y+h+.048,v,.17,.106,.161,brass,'stone')
  f.box(0,y+h+.133,v,.091,.088,.084,0xffca6e,'light')
  f.box(0,y+h-.98,v,w*.72,.065,.077,ivory,'stone')
  for(const s of sides){
    const edge=f.p(s*w*.359,y+h-.98,v)
    cord(f,top,edge,.012,0,coal)
    cord(f,edge,f.p(s*w*.473,y+2.88,v-.7),.014,0,coal)
    if(!low&&!tug)cord(f,top,f.p(s*w*.367,y+1.253,4.417),.011,.181,coal)
  }
  const c=f.p(.49,y+h-.67,v+.119)
  f.quad('leaf',tug?red:0x993822,f.p(0,y+h-.26,v),f.p(.62,y+h-.34,v+.141),c,f.p(0,y+h-.58,v))
}

export function marina(kit,low){
  for(const [index,[x,z,length,beam,tint]] of slips.entries()){
    if(low&&index===4)continue
    const sign=index%2?1:-1
    const f=kit.frame(x,z,0,sign)
    hull(f,length,beam,sea,tint,low)
    const w=cabin(f,length,beam,sea,tint,false,low)
    mast(f,w,sea,index%3?6.481:7.683,false,low)
    for(const s of sides){
      const anchorX=[-31,-8,8,31,-38,35,-52,52][index]
      const side=Math.sign(anchorX-x)
      const edge=kit.frame().p(anchorX,.48,z+s*length*.454)
      cord(f,f.p(side*sign*beam*.792,sea+1.078,s*length*.29),edge,.039,.343,0x977452)
    }
    for(const s of sides)f.box(s*.627,sea+1.389,-length*.301,.996,.75,1.03,index%2?red:teal,'stone')
  }
}

export function harborTug(scene,low){
  const kit=streetscape(low)
  const f=kit.frame()
  hull(f,18.37,3.148,0,teal,low)
  const w=cabin(f,18.37,3.148,0,red,true,low)
  mast(f,w,0,5.597,true,low)
  for(const s of sides) {
    f.pipe(s*1.091,1.322,-6.07,.51,.692,brass,'stone')
    f.pipe(s*1.091,1.643,-6.07,.556,.112,coal,'stone')
  }
  const stone=new T.MeshStandardMaterial({vertexColors:true,roughness:.71})
  const tug=kit.finish('Bay Lines / tender',{
    stone, glass:stone, leaf:stone, light:new T.MeshBasicMaterial({vertexColors:true})
  })
  const pose=new T.Vector4()
  scene.add(tug)
  return time=>{
    const p=tugPose(time,pose)
    tug.position.set(p.x,sea+.066*Math.sin(time*1.15),p.y)
    tug.rotation.set(.021*Math.sin(1.1*time),Math.atan2(p.z,p.w),.037*Math.sin(time*1.53),'YXZ')
  }
}
