import { district } from '../../shared/bay-district.js'
import { seeded } from '../bay-surfaces.js'
import { panelWall } from './blocks.js'

const cream=0xe3ded2,stone=0xc9bfa9,ash=0x6d6a62,glass=0x89a6ae

function podium(kit,b,uv,open){
  const {x,z,w,d}=b
  const height=open?6.33:5.57
  const root=kit.frame(x,z)
  root.box(0,height/2,0,w-.36,height,d-.36,0x27313a,'steel')
  root.box(0,height,0,w+.294,.458,d+.294,stone,'concrete')
  for(const [nx,nz] of [[0,-1],[0,1],[1,0],[-1,0]]) {
    const width=nx?d:w, depth=nx?w:d
    const f=kit.frame(x+nx*depth/2,z+nz*depth/2,nx,nz)
    const pitch=(width-.4)/6
    for(let i=0;i<6;i++){
      const u=(i-2.5)*pitch
      f.face(u,height*.452,-.171,pitch-.13,height*.863,glass,'glass',uv['room'+(2+i)%8])
      f.box(u+.5*pitch,height*.479,-.13,.109,height*.931,.124,ash,'trim')
      f.face(u,2.9,-.09,pitch-.061,.107,ash,'trim')
      if(i===2||i===3)f.box(u,1.43,-.02,.09,.917,.197,0xb8986b,'trim')
      if(open) {
        const a=u-pitch*.5, c=u+pitch*.5
        f.beam(a,.23,c,height-.06,.047,.386,.403,cream,'concrete')
        f.beam(c,.23,a,height-.06,.066,.386,.411,cream,'concrete')
      }else f.box(u+.5*pitch,height*.5,.03,.266,height,.345,0x8e8f88,'steel')
    }
    f.box(0,height-.5,.004,width,.56,.47,ash)
    f.box(0,height-.212,.162,width+.17,.121,.461,cream,'concrete')
    if(!open)f.box(0,3.46,.511,width-.411,.269,1.731,0x494c4e,'steel')
  }
}

// An exposed perimeter truss carries the tapering shaft. Ribbed precast
// panels rise past the last occupied floor to a bright, hollow spire.
function pyramid(kit,b,uv) {
  const {x,z,w,h}=b
  const f=kit.frame(x,z)
  podium(kit,b,uv,true)
  const n=27
  const pos=(g,y,u,r=0)=>g.p((.5*w-.063)*(h-y)/(h-6.44)*u,y,(.5*w-.063)*(h-y)/(h-6.44)+r)
  for(const [nx,nz] of [[0,-1],[0,1],[1,0],[-1,0]]){
    const g=kit.frame(x,z,nx,nz)
    g.quad('concrete',cream,pos(g,6.39,-1),pos(g,6.39,1),pos(g,h,1),pos(g,h,-1))
    for(let j=0;j<n;j++){
      const y=6.72+j*1.79
      const width=.892-Math.floor(j/8)*.047
      const a=(u,t)=>pos(g,y+t,-width+u*width*2,.033)
      const cells=5-Math.floor(j/7)
      for(let i=0;i<cells;i++){
        const u=i/cells+.009,v=(i+1)/cells-.009
        g.quad('glass',j%7===i?0x989587:0x78949f,a(u,.01),a(v,.01),a(v,.89),a(u,.89),uv['room'+j%8])
      }
      const p=(u,t)=>pos(g,y+t,u,.061)
      g.quad('trim',stone,p(-1,.92),p(1,.92),p(1,1.044),p(-1,1.044))
    }
    for(let j=-4;j<=4;j++){
      const u=j*.23
      g.quad('steel',0xd9d4ca,pos(g,54.63,u,.033),pos(g,54.63,u+.048,.033),
        pos(g,71.9,u+.048,.033),pos(g,71.9,u,.033))
    }
  }
  for(const s of [-1,1]){
    f.box(0,31,s*4.12,2.83,34.79,2.37,stone,'concrete')
    for(const side of [-1,1])f.box(side*1.332,31,s*4.17,.22,35.4,2.47,cream,'concrete')
  }
  f.box(0,h+.06,0,.186,.174,.186,0xff763d,'light')
}

function glassTower(kit,b,uv,low){
  podium(kit,b,uv,false)
  const f=kit.frame(b.x,b.z)
  const ring=low?12:20,height=72
  function at(i,y,offset=0){
    const a=i*Math.PI*2/ring
    const t=y/height
    const r=6.69-.829*t*t+offset-Math.max(0,y-67)*.119
    return f.p(Math.sin(a)*r,y,Math.cos(a)*r*1.071)
  }
  for(let i=0;i<ring;i++){
    for(let j=0;j<7;j++){
      const y=5.72+j*9.49,t=y+9.49
      const u=(i%3)*2
      const tile=uv.panel9
      const l=tile[0]+u*.041,r=l+.082
      f.quad('district',0xa4c5cb,at(i,y),at(i+1,y),at(i+1,t),at(i,t),
        [l,tile[1],r,tile[1],r,tile[5],l,tile[5]])
      f.quad('steel',0xa7a9a7,at(i,y,.068),at(i+.065,y,.068),at(i+.065,t,.068),at(i,t,.068))
    }
    for(let step=0;step<7;step++){
      const y=72+step*.854
      f.quad('steel',step%2?0x70878e:0xb0b8b7,at(i,y),at(i+1,y),at(i+1,y+.861),at(i,y+.861))
    }
  }
  f.pipe(0,77.97,0,4.1,.152,0x728789,'steel',ring)
}

function skyline(kit,uv,low){
  const r=seeded(87162),f=kit.frame()
  for(let k=0;k<(low?2:4);k++){
    for(let j=-4;j<=5;j++){
      const z=j*17.1+5.7*r(),x=143+k*22+6.1*r()
      const w=13+r()*8,d=11+r()*6,h=12+r()*(17+k*19)
      const color=[0x767e86,0xb0aa99,0x657684,0x8e8278][(k+j+4)%4]
      f.box(x,h*.5,z,w,h,d,color,'steel')
      f.box(x,h+1,z,w*.61,2.21,d*.61,ash,'shell')
      const id=[4,8,9,11][(k+j+4)%4]
      panelWall(kit.frame(x-w/2,z,-1,0),d,1,h-.18,id,uv)
      if(!low||k===0)for(const sign of [-1,1]){
        panelWall(kit.frame(x,z+sign*d/2,0,sign),w,1,h-.18,id,uv)
      }
    }
  }
  // The row across the end of Grant Avenue closes the view from the
  // lantern street while leaving room for Telegraph Hill on the west.
  for(let k=0;k<4;k++){
    const x=99+12*k,h=12+r()*17
    f.box(x,h*.5,63,12,h,16,0x85755d,'shell')
    panelWall(kit.frame(x,55,0,-1),11.92,.25,h-.06,[6,7,1,0][k],uv)
  }
}

export function landmarks(kit,uv,low){
  for(const b of district){
    if(b.role==='pyramid')pyramid(kit,b,uv)
    if(b.role==='tower')glassTower(kit,b,uv,low)
  }
  skyline(kit,uv,low)
}
