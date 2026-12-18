import * as T from 'three'
import { seeded } from '../bay-surfaces.js'
import { streetscape } from '../metro-kit.js'

// At the end of the pier the compass sweep covers 130 degrees. A curved,
// broken shoreline gives the two flanks different parallax and keeps the
// open middle of the course clear. Heights are compressed with distance.
export function shore(u,t) {
  const ridge=.55+.45*Math.sin(.051*u+.78*Math.cos(.03*u))
  const woods=.58+.29*Math.cos(.117*u)+.13*Math.cos(.294*u)
  const cove= Math.sin(u*.074)*7 + 12*Math.sin(.032*u+.17) + 2*Math.cos(u*.24)
  const z=-247+u*u*.00078+cove*(1.-.62*t)-t*42
  const height=1.3+4.8*ridge+1.4*woods
  const slope=Math.sin(t*2.72)
  return [u, -.61+t*.28+height*slope*(.58+Math.abs(u)*.0037), z]
}

function needles(){
  // Different broken crowns reduce aliasing along the very thin ridge.
  const c=document.createElement('canvas')
  c.width=1024;c.height=256
  const g=c.getContext('2d'),r=seeded(52811)
  g.lineCap='round'
  for(let i=0;i<8;i++){
    g.save()
    g.translate(128*i+64,0)
    g.strokeStyle='#939491'
    g.lineWidth=3
    g.beginPath();g.moveTo(0,248);g.lineTo(0,18);g.stroke()
    for(let j=0;j<39;j++){
      const h=218-5.33*j
      const spread=i<5?49*Math.pow(h/218,.89):47*Math.sin(j*.077+.09)
      for(const s of [-1,1]){
        const x=spread*s*(.69+r()*.58)
        const d=h+6+r()*22-j*.4
        const k=Math.floor(227+13*r()+(s<0?11:0))
        g.strokeStyle='rgb('+k+','+k+','+k+')'
        g.lineWidth=2.74+3*r()
        g.beginPath();g.moveTo(0,h);g.lineTo(x,d);g.stroke()
        for(let m=1;m<=8;m++){
          const t=m/9
          const a=x*t, b=h+t*(d-h)
          const reach=Math.min(1,h/56)*(1-t*.67)
          g.lineWidth=1+r()*2
          g.beginPath();g.moveTo(a,b);g.lineTo(a+reach*s*(3+r()*13),b-reach*(3+r()*17));g.stroke()
        }
      }
    }
    g.restore()
  }
  const map=new T.CanvasTexture(c)
  return new T.MeshBasicMaterial({map,vertexColors:true,side:T.DoubleSide,alphaTest:.34,fog:false})
}

function tint(r,x,t) {
  const limb=Math.cos(.11*x+t*3)*.056
  const honey=Math.exp(-(((x+65)/54)**2))
  const base=new T.Color(0x39434c)
  base.lerp(new T.Color(0x626a6d),limb+.33*r())
  base.lerp(new T.Color(0xb38d77),.374*honey)
  return base.lerp(new T.Color(0xb1a8ad),.072+t*.114).getHex()
}

function strand(f,r,low){
  const steps=low?430:882
  for(let i=0;i<steps;i++){
    const x=(i/steps-.5)*614,k=x+614/steps
    for(let j=0;j<7;j++){
      const a=j/7,b=(j+1)/7
      f.quad('land',tint(r,x,a),shore(x,a),shore(k,a),shore(k,b),shore(x,b))
    }
  }

  for(let j=0;j<(low?4100:12100);j++){
    const x=(r()-.5)*593,t=.052+.859*r()
    const [a,y,z]=shore(x,t)
    const cluster= Math.sin(x*.088+t*3.8)*.5 + Math.sin(x*.18-t*7)*.5
    const h=(1.64+1.23*r()+2.3*r()*r()+cluster*.67)*(.56+.68*t)
    const w=h*(.19+r()*.137)
    const col=tint(r,x,t)
    const u=Math.floor(8*r())/8
    const p=(d,q)=>[a+d*w,y-.57+h*q,z+d*w*.0028*x]
    f.quad('pine',col,p(-1,0),p(1,0),p(1,1),p(-1,1),[u,0,u+.125,0,u+.125,1,u,1])
  }
}

function village(f,r){
  const roof=[0x59565b,0x424651,0x775d51,0x545054]
  const wall=[0x988f84,0xdcc8aa,0x828182,0xaa9789,0x8e8382]
  for(let i=0;i<91;i++){
    const x=(r()-.5)*424
    const t=i%3===0?.157:.045
    if(Math.sin(.077*x+1.65)<-.64||Math.abs(x-47)<11)continue
    const [u,y,z]=shore(x,t)
    const w=1.48+r()*2.1
    const h=.52+r()*.94
    const ink=wall[Math.floor(wall.length*r())],slate=roof[i%4]
    f.box(u,y+h*.21,z,w,h,1.59,ink,'land')
    f.box(u,y+h*.72,z,w+.24,.131,1.87,slate,'land')
    const hi=y+h*.72
    const left=u-w*.54,right=u+w*.54
    f.quad('land',slate,[left,hi,z+.91],[right,hi,z+.91],[right-.58,hi+.48,z],[left+.38,hi+.48,z])
    f.box(u,y+h*.42,z+.81,w*.76,.33,.07,0x424550,'land')
    for(let j=0;j<3;j++){
      f.box(u+w*(.21*j-.21),y+h*.416,z+.855,.156,.232,.041,r()>.49?0xffd18b:0x728089,'land')
    }
    if(t<.1&&r()<.5){
      const len=4+8*r()
      f.box(u,-.329,z+len*.5,.41,.114,len,0x72645b,'land')
      f.box(u,-.369,z+len,3.1,.177,.6,0x9a8471,'land')
      f.box(u-.44,-.331,z+len-.67,1.81,.25,.53,0xe4d6c3,'land')
      f.box(u-.53,-.21,z+len-.67,.86,.332,.48,0x968d86,'land')
      if(r()<.44)f.box(u-.41,.416,z+len-.67,.024,1.78,.027,0xe0ded7,'land')
    }
  }
}

export function mercer(group,low){
  const kit=streetscape(low),f=kit.frame(),r=seeded(41621)
  strand(f,r,low)
  village(f,seeded(820132))
  const land=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,fog:false})
  group.add(kit.finish('UW / island coves',{pine:needles(),land}))
}
