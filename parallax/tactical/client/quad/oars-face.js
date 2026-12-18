import { Color } from 'three'
import { glass,hair,skin } from './oars-paint.js'

const black=0x171a24,canvas=0xf8f3df
const warm=new Color(0xea8060),lip=new Color(0x873e36)
const locks=[0x3d281d,0x1a1715,0x825234,0x392319,0x261918,0x1e1919,0x563d2b,0x705035]

// The bridge, cheek planes and chin sit at distinct depths. The jaw rises
// towards the ear, leaving a natural gap under the mouth at the catch.
function face(m,bone,tone,i){
  const broad=i===2||i===3||i===5
  const w=broad?1.04:.97
  const contour=[
    [-99,30,28,-50,.62],[-93,42,44,-42,.82],
    [-78,61,63,-24,.94],[-68,67,75,-17],[-62,70,77,-16],[-56,72,78,-15],
    [-43,75,82,-11],[-36,77,84,-9],[-25,81,88,-6],[-10,84,93,-2],
    [7,85,97,2],[48,84,96,5,.78],[77,68,76,9,.65],
  ]
  const nose=[0,0,0,3,5,3,1,6,19,15,8,0,0]
  const angles=m.low?12:24
  const reduced=m.low?[0,2,4,6,8,9,11,12]:contour.map((_,k)=>k)
  m.loft(bone,tone,reduced.map(n=>contour[n]),{
    tile:skin,n:angles,caps:1,
    shape(p,c,s,f,j){
      const k=reduced[j]
      p.x*=w
      p.y+=(broad?0:4)*Math.max(0,1-k/8)
      p.y+=Math.max(0,7-k)*3.9*(1-Math.max(0,f))
      if(f<0)return
      const bridge=k<6?Math.max(0,1-1.8*Math.abs(s)):Math.pow(f,56)
      p.z-=nose[k]*bridge
      if(k===9||k===8)p.z-=3*Math.sin(Math.PI*s)**2
      if(k>=7&&k<=9)c.lerp(warm,.18*Math.sin(Math.PI*s)**2)
      if(k===4&&f>.92)c.lerp(lip,.95)
      if(k===7&&f>.97)c.multiplyScalar(.5)
      if(k===3&&broad&&f>.86)c.multiplyScalar(.89)
    },
  })
  for(const s of [-1,1]){
    m.loft(bone,tone,[[-40,6,8,7,.71,s*80*w],[-23,11,18,6,.92,s*83*w],
      [9,9,16,9,.92,s*84*w],[18,6,9,11,.78,s*82*w]],{n:5,tile:skin})
  }
}

function shades(m,bone,i){
  const n=m.low?8:16
  const frame=i%4===2?0xd3d7cf:black
  for(const lens of [false,true]){
    const rows=[]
    for(let j=0;j<=n;j++){
      const t=2*j/n-1, a=t*(lens?1.25:1.33),f=Math.cos(a)
      const x=(lens?94:95)*Math.sin(a), z=-6-(lens?104:101)*f
      const brow=28-10*t*t-(lens?4:0)
      const nose=Math.max(0,1-4.6*Math.abs(t))
      const base=-19+20*t*t+13*nose+(lens?4:0)
      rows.push([[x,base,z+3],[x,brow,z]])
    }
    m.strip(bone,lens?0xffffff:frame,rows,lens?glass:undefined)
  }
  for(const side of [-1,1]){
    const x=side*92
    const rows=[[[x,4,-38],[x,17,-38]],[[x,10,8],[x,20,8]],
      [[x*.91,5,42],[x*.92,15,42]]]
    m.strip(bone,frame,side<0?rows.reverse():rows)
  }
}

function visor(m,bone,color,trim){
  const top=[], bottom=[],edge=[]
  const n=m.low?6:12
  for(let i=0;i<=n;i++){
    const t=2*i/n-1,x=t*94
    const z=-168+80*t**4
    const root=-91+61*t*t
    const y=53-22*t*t
    top.push([[x,y-9,z],[x,y,root]])
    bottom.push([[x,y-5,root],[x,y-14,z]])
    edge.push([[x,y-14,z],[x,y-9,z]])
  }
  m.strip(bone,color,top)
  m.strip(bone,black,bottom)
  m.strip(bone,trim,edge)
}

export function portrait(m,bone,palette,tone,i) {
  const color=i%3===0?palette.top:canvas
  const hairColor=locks[i]
  const exposed=i===3||i===7||i===4
  const bundle=i===1||i===4||i===6
  const n=m.low?9:16
  face(m,bone,tone,i)
  shades(m,bone,i)
  const rows=[[1,85,90,12,.61],[31,90,100,10,.89],[67,83,94,12]]
  if(exposed)rows.push([99,69,78,15],[119,45,54,14],[128,15,24,12])
  m.loft(bone,hairColor,rows,{
    n,tile:hair,caps:exposed?3:1,
    shape(p,c,s,f,j){
      if(j<=2)p.y+=(j===0?53:j===1?31:7)*f
      if(exposed&&j>1)p.y+=4*Math.sin(15*s+1.1*f+4*j)
    },
  })
  if(bundle){
    m.loft(bone,hairColor,[[9,13,17,92,.42],[23,38,29,104,.77],[58,42,46,116],
      [87,34,31,116],[94,15,19,118]],{n:m.low?6:10,tile:hair})
  }
  if(!exposed){
    m.loft(bone,color,[[34,95,110,4,.55],[46,97,111,4,.93],[81,94,105,7],
      [108,77,89,10],[123,46,56,10],[129,12,19,9]],
    {n,shape(p,c,s,f,j){ p.y+=Math.max(0,16-5*j)*f }})
  }
  if(i!==4){
    m.loft(bone,color,[[26,96,109,4,.68],[49,98,112,4]],
      {n,caps:0,shape(p,c,s,f){ p.y+=16*f }})
    visor(m,bone,color,palette.trim)
  }
}
