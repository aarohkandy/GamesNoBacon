import * as T from 'three'
import { streetscape } from './metro-kit.js'
import { lifeRing } from './bay-market.js'
import { cabinTile } from './bay-boatyard.js'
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
    f.quad('boat',0xe1c9aa,point(-1,i,5),point(1,i,5),point(1,i-1,5),point(-1,i-1,5),cabinTile(6))
  }
  for(const s of sides){
    const k=s>0?port.length-1:0
    for(let j=0;j<5;j++)f.quad('stone',rails[j][3],point(-s,k,j),point(s,k,j),point(s,k,j+1),point(-s,k,j+1))
  }
}

function cabin(f,length,beam,y,tint,tug,low,index) {
  const d=length*(tug?.34:.263+.026*(index%3))
  const h=beam*(tug?.67:.607)
  const l=d/2, v=length*(tug?.04:.062)
  const edge=tint===ivory?(index%2?0x315760:0x6d3025):tint
  const white=0xffffff
  // Taper each side of the wheelhouse toward a chamfered bow. Narrow
  // mullions and the wiper belong to a single panel of laminated glass.
  const cuts=[[-h,-l],[-h,l*.71],[-h*.62,l],[h*.62,l],[h,l*.71],[h,-l]]
  const segments=[4,1,3,1,4,3]
  for(let k=0;k<cuts.length;k++){
    const [x,z]=cuts[k],[x1,z1]=cuts[(k+1)%cuts.length]
    const count=segments[k]
    function point(t,dy,r=1) {
      return f.p((x+(x1-x)*t)*r,y+dy,v+(z+(z1-z)*t)*r)
    }
    function board(t,u,a,b,start,end,color,surface='stone',cell=null) {
      f.quad(surface,color,point(t,a,start),point(u,a,start),point(u,b,end),point(t,b,end),cell)
    }
    board(0,1,.87,1.88,1.076,1,ivory)
    board(0,1,1.8,1.96,1.042,1.036,edge)
    board(0,1,1.952,2.684,1,.967,ivory)
    board(0,1,2.591,2.73,.982,1.08,0x4b3929)
    board(0,1,2.72,2.857,1.08,1.08,edge)
    board(0,1,2.854,2.911,1.084,1.047,ivory)
    const a=point(1,2.905,1.049),b=point(0,2.905,1.049)
    const crown=f.p(0,y+3.084,v)
    f.quad('stone',index%2?0xcabda5:0xe5d9c4,b,a,crown,crown)
    for(let i=0;i<count;i++) {
      board((i+.039)/count,(i+.961)/count,1.968,2.622,1.012,.979,white,'boat',cabinTile((i+k+index)%4))
    }
    if(k===0||k===4){
      const begin=k===0?.26:.15
      board(begin,begin+.59,1.227,1.717,1.067,1.029,white,'boat',cabinTile(index+7))
      const u=k===0?.126:.74
      board(u-.066,u+.066,1.24,1.72,1.067,1.03,white,'boat',cabinTile(4))
      const door=k===0?.173:.825
      cord(f,point(door,1.101,1.08),point(door,2.705,1.017),.028,0,brass)
    }
    if(k===2)for(const u of [.24,.76]){
      board(u-.133,u+.133,1.237,1.72,1.067,1.03,white,'boat',cabinTile(4))
    }
  }
  lifeRing(f,0,y+1.538,v-l*1.126,.383,true,'stone')
  for(const s of sides){
    if(!low)for(let j=-2;j<=1;j++) {
      // Rubber fenders hang from the rail and kiss the waterline.
      const z=length*j*.127
      f.pipe(s*beam*.994,y+.641,z,.14,.49,coal,'stone',6)
      cord(f,f.p(s*beam*.994,y+.87,z),f.p(s*beam*.968,y+1.497,z),.018,0,0x9a8561)
    }
    f.box(s*h,y+2.981,v,.2,.13,.149,s===1?0x6becb5:0xf04d29,'light')
    cord(f,f.p(s*h*.91,y+2.91,v-.076),f.p(s*h*.96,y+2.95,v+.46),.056,0,coal)
    if(tug)cord(f,f.p(s*h*1.07,y+2.15,v-l),f.p(s*h*1.07,y+2.15,v+.61*l),.028,0,brass)
  }
  const radius=tug?.498:.155
  f.pipe(0,y+3.262,v-d*.36,radius,.8,coal,'stone')
  f.pipe(0,y+3.389,v-d*.36,radius+.016,.198,red,'stone')
  f.pipe(0,y+3.691,v-d*.36,radius+.034,.081,coal,'stone')
  f.box(0,y+3.041,v+l*.409,h*.83,.174,l*.497,0x604a31,'stone')
  f.box(0,y+3.126,v+l*.409,h*.78,.041,l*.46,0x3e5966,'glass')
  return h*2
}

function crabPots(f,length,beam,low,index){
  const pots=index%2 ?[-.49,.49]:[0]
  const r=Math.min(beam*.38,.65),steps=low?6:9
  for(const x of pots){
    const z=-length*.309,u=x*beam
    const high=index%2===0?2:1
    const at=(i,y)=>f.p(u+Math.sin(i*Math.PI*2/steps)*r,y,z+Math.cos(i*Math.PI*2/steps)*r)
    for(let j=0;j<high;j++){
      const a=sea+1.093+j*.55,b=a+.55
      for(let k=0;k<steps;k++){
        const panel=(p,q,c,d)=>f.quad('boat',0xe9d1ab,p,q,c,d,cabinTile(5))
        panel(at(k,a),at(k+1,a),at(k+1,b),at(k,b))
        if(j===high-1)panel(at(k,b),at(k+1,b),f.p(u,b,z),f.p(u,b,z))
        cord(f,at(k,b),at(k+1,b),.032,0,coal)
      }
      f.pipe(u,a+.29,z,.182,.483,j%2?red:brass,'stone',5)
    }
  }
  const fore=length*.299
  f.box(0,sea+1.162,fore,1.02,.19,length*.118,ivory,'stone')
  f.box(0,sea+1.271,fore,.914,.077,length*.107,0x465052,'glass')
  for(const x of [-.291,0,.291])f.box(x,sea+1.317,fore,.051,.057,length*.108,brass,'stone')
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
    const w=cabin(f,length,beam,sea,tint,false,low,index)
    mast(f,w,sea,index%3?6.481:7.683,false,low)
    for(const s of sides){
      const anchorX=[-31,-8,8,31,-38,35,-52,52][index]
      const side=Math.sign(anchorX-x)
      const edge=kit.frame().p(anchorX,.48,z+s*length*.454)
      cord(f,f.p(side*sign*beam*.792,sea+1.078,s*length*.29),edge,.039,.343,0x977452)
    }
    crabPots(f,length,beam,low,index)
  }
}

export function harborTug(scene,low,boat){
  const kit=streetscape(low)
  const f=kit.frame()
  hull(f,18.37,3.148,0,teal,low)
  const w=cabin(f,18.37,3.148,0,red,true,low,8)
  mast(f,w,0,5.597,true,low)
  for(const s of sides) {
    f.pipe(s*1.091,1.322,-6.07,.51,.692,brass,'stone')
    f.pipe(s*1.091,1.643,-6.07,.556,.112,coal,'stone')
  }
  const stone=new T.MeshStandardMaterial({vertexColors:true,roughness:.71})
  const tug=kit.finish('Bay Lines / tender',{
    boat, stone, glass:stone, leaf:stone, light:new T.MeshBasicMaterial({vertexColors:true})
  })
  const pose=new T.Vector4()
  scene.add(tug)
  return time=>{
    const p=tugPose(time,pose)
    tug.position.set(p.x,sea+.066*Math.sin(time*1.15),p.y)
    tug.rotation.set(.021*Math.sin(1.1*time),Math.atan2(p.z,p.w),.037*Math.sin(time*1.53),'YXZ')
  }
}
