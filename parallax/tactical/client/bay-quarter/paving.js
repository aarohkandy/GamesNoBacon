import { district } from '../../shared/bay-district.js'
import { seeded } from '../bay-surfaces.js'

export const islands=[
  [52,42.95,67,52],[70.82,42.95,130,52],[53.5,23.48,67.4,35.38],
  [70.88,21,103.58,35.38],[106,20.9,130,35.38],
  [54.1,-9.47,67.47,10.88],[70.83,-13.3,91.65,10.88],
  [93.15,-11.37,130,10.88],[54,-37.73,102.89,-14.25],
  [104.98,-37.73,130,-14.25]
]
export function avenuePaint(c,rect,line){
  const r=seeded(116732), offwhite='#f2efdfbe', amber='#e8ac38bd'
  for(const [x,z,end,bottom] of islands) {
    rect(x,z,end-x,.143,'#3a322acf')
    rect(x,bottom-.14,end-x,.143,'#65291eb4')
    for(let u=x+1.4;u<end;u+=1.71)rect(u,z,.043,bottom-z,'#29180594')
    for(let v=z+1.4;v<bottom;v+=1.74)rect(x,v,end-x,.042,'#291805a1')
    if(z>20)rect(x,z,end-x,.115,'#c23926d1')
  }
  for(const s of [-1,1]){
    const z=16+s*2.14
    rect(52,z,78,.124,amber)
    for(let i=52;i<129;i+=5)rect(i,39+s*2.94,2.51,.109,offwhite)
    for(let j=0;j<6;j++){
      for(const x of [64.8,71.56,101.84,106.07]){
        rect(x,16+s*(.481+j*.712),2.11,.328,offwhite)
        rect(x+.89,39+s*(.485+j*.522),1.8,.301,offwhite)
      }
    }
    for(let x=55;x<129;x+=1.61)rect(x,-39.34,.91,.091,amber)
    rect(52,39+s*.18,78,.1,amber)
    for(let n=0;n<17;n++){
      const dz=16+s*(2.91+r()*1.2)
      line(52,dz,130,dz+r()*.54,.114,'#2719072b')
    }
  }
  for(const b of district){
    if(b.y>.5||b.step)continue
    const x=b.x-b.w*.5,z=b.z-b.d*.5
    for(const edge of [.647,.34,.18,.084,.024])rect(x-edge,z-edge,b.w+2*edge,b.d+2*edge,'#190f0a18')
    if(b.role==='van'||b.role==='tram')rect(x,z,b.w,b.d,'#191019c4')
  }
  c.textAlign='center'
  c.font='900 1.24px Arial'
  c.fillStyle='#f2deb5af'
  c.fillText('LOOKOUT',97.5,7.41)
  c.font='900 1.71px Arial'
  c.fillText('B A T T E R Y',84,-40.86)
  for(let i=0;i<163;i++){
    let x=52+r()*78,z=r()*103-51.5
    rect(x,z,r()*4,.5+r()*2.5,'#36332815')
    for(let j=0;j<5;j++){
      const a=x+r()*.36,b=z+r()*.64-.32
      line(x,z,a,b,.045,'#24161785')
      x=a; z=b
    }
  }
}
