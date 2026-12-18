import * as T from 'three'
import { seeded } from '../bay-surfaces.js'
import { bends,borders,driveWidth,grade,hillBase,hillTop,offset,stairEdge } from '../../shared/bay-hill.js'

const greens=['#18231b','#2c3b21','#354b26','#425626','#53692b','#5c753a','#85a052','#9aac5d']
const colors=[
  ['#914351','#ad4e71','#d2708f','#f195b1','#ffc4d8'],
  ['#47467a','#54539f','#7469c8','#928fd9','#c3b9f2'],
  ['#9f9f70','#bcc497','#d2d5b7','#f1eacb','#fff4d9'],
  ['#324c68','#4566a3','#567fd1','#8fa7dd','#b9d4ff']
]
const tau=Math.PI*2
export function flowerPatch(low){
  const rand=seeded(72891)
  const sheet=document.createElement('canvas')
  sheet.width=sheet.height=low?512:1024
  const c=sheet.getContext('2d')
  if(low)c.scale(.5,.5)
  function ink(x,y,r,aspect,angle,tint){
    c.beginPath()
    c.ellipse(x,y,r,r*aspect,angle,0,tau)
    c.fillStyle=tint
    c.fill()
  }
  function umbel(x,y,a,palette) {
    ink(x,y,a*.85,.81,0,palette[0])
    for(let k=0;k<77;k++){
      const angle=k*2.3999
      const dist=a*Math.sqrt(rand())
      const v=dist*Math.sin(angle)
      const size=1.26+rand()*3.37
      const tint=Math.max(0,Math.min(4,Math.floor(1.61+1.77*rand()-v/a*2.13)))
      ink(x+dist*Math.cos(angle),y+v*.91,size,.92,angle,palette[tint])
    }
    for(let j=0;j<44;j++){
      const u=x+(rand()-.5)*a*1.49,v=y+(rand()-.5)*a*1.23
      ink(u,v,1.12,.71,rand(),j%2?palette[4]:palette[1])
    }
  }
  for(let k=0;k<16;k++){
    c.save()
    c.translate((k%4)*256,Math.floor(k/4)*256)
    c.beginPath();c.rect(1,1,254,254);c.clip()
    const tall=k%2===1
    for(let i=0;i<26;i++){
      const x=128+(rand()-.5)*213,y=44+rand()*119
      c.lineWidth=1.5+rand()*6
      c.strokeStyle=i%2?'#57482d':'#3d3628'
      c.beginPath()
      c.moveTo(116+24*rand(),261)
      c.quadraticCurveTo(x,211+rand()*53,x,y)
      c.stroke()
    }
    const spots=[]
    for(let i=0;i<466;i++){
      const a=tau*rand(),r=Math.sqrt(rand())
      const x=124+r*Math.cos(a)*(104+rand()*12)
      const y=140+r*Math.sin(a)*(tall?106:87)
      spots.push([x,y])
    }
    for(const [x,y] of spots.sort((a,b)=>b[1]-a[1])){
      const tilt=(x-128)*.011+(rand()-.5)*1.57
      const len=5+rand()*12
      const shade=Math.min(7,Math.max(0,Math.floor(4.31-y*.021+rand()*3.67)))
      ink(x,y,len,.462,tilt,greens[shade])
      ink(x,y-1,len*.907,.083,tilt,greens[Math.min(7,shade+1)])
    }
    const count=k<12?5+Math.floor(rand()*7):0
    for(let j=0;j<count;j++){
      const x=31+rand()*192
      const y=39+Math.abs(x-127)*.459+rand()*72
      umbel(x,y,12+rand()*14.6,colors[k%4])
    }
    c.restore()
  }
  const map=new T.CanvasTexture(sheet)
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=low?1:3
  return new T.MeshStandardMaterial({map,alphaTest:.49,side:T.DoubleSide,vertexColors:true,roughness:.97})
}

export function bush(f,x,y,z,r,h,index,rand,low){
  if(z>155&&z<161){
    const t=(161-z)/6
    h*=.384+.616*t
    r*=.425+.575*t
  }
  const u=index%4*.25+.002,v=.752-Math.floor(index/4)*.25
  const uv=[u,v,u+.246,v,u+.246,v+.246,u,v+.246]
  const rotation=rand()*Math.PI,tint=[0xffffff,0xe4e4c6,0xd7dccb,0xf7edda][(rand()*4)|0]
  for(let i=0;i<(low?2:3);i++){
    const a=rotation+i*1.571+(i===2?.723:0)
    const bend=i===2?.594+rand()*.496:.092+rand()*.21
    const c=Math.cos(a),s=Math.sin(a)
    const at=(k,t)=>{
      const slope=Math.sin(bend)*t*r*.71
      const height=y+(i===2?.483:.43)*h+t*h*.61*Math.cos(bend)
      return f.p(x+k*r*c-s*slope,height,z+k*r*s+c*slope)
    }
    f.quad('bloom',tint,at(-1,-1),at(1,-1),at(1,1),at(-1,1),uv)
  }
}

export function parterres(kit,materials,low){
  const f=kit.frame(),rand=seeded(733),entry=driveWidth*.5
  materials.bloom=flowerPatch(low)
  for(const s of [-1,1]){
    let last=[]
    const palette=s>0?[3,1,0,2,0]:[0,2,3,1,2]
    for(const z of bends){
      const [cx,cz]=offset(z,s*(entry+.963))
      if(Math.abs(cx)>15.53||cz<hillBase+.24||cz>hillTop-.32)continue
      if(last.length&&Math.hypot(cx-last[0],cz-last[1])<(low?1.54:1.019))continue
      last=[cx,cz]
      const band=Math.floor((cz-hillBase)/10.67)%5
      const variant=palette[band]+4*Math.floor(rand()*3)
      const h=.73+rand()*.627
      bush(f,cx,grade(cz),cz,.874+rand()*.416,h,variant,rand,low)
    }
    // Desaturate the undergrowth inside each turn. Open the outside edge
    // of the bed where the flight of steps meets the brick.
    for(let z=hillBase+.8;z<hillTop-.75;z+=low?2.43:1.77){
      const edges=[borders(z-1.18),borders(z),borders(z+1.18)]
      const l=Math.min(...edges.map(b=>b[0])),r=Math.max(...edges.map(b=>b[1]))
      for(let x=s<0?l-1.49:r+1.49;Math.abs(x)<stairEdge-.55;x+=s*(low?2.51:1.86)){
        const v=z+rand()*.62-.31
        if(v<64.74&&Math.abs(x)<2.06)continue
        const index=rand()<.72?12+Math.floor(rand()*4):Math.floor(rand()*12)
        bush(f,x,grade(v),v,1.126+rand()*.516,.77+rand()*.737,index,rand,low)
        if(x>17||x<-17)break
      }
    }
  }
}
