import { cord } from '../bay-lines.js'

const green=0x295447,crown=0x447769,brass=0xcf9d54,red=0xab2e19
const ink=0x272724,stone=0xb4a88c
const sides=[-1,1]

function roof(f,u,y,w,d,low){
  // Three upswept roofs in jade-glazed tile. Eaves turn upward at the
  // ends and the main ridge is shorter than the supporting cornice.
  const p=(t,s,r)=>{
    const a=t*(1.0-.44*r)
    const height=.496*a*a*a*a + (r*.716+r*r*.364)*d
    return f.p(u+a*w*.5,y+height,s*(1-r)*d)
  }
  const n=low?8:16
  for(const s of sides)for(let j=0;j<n;j++){
    const l=-1+j*2/n,h=l+2/n
    const a=s>0?l:h,b=s>0?h:l
    for(let k=0;k<3;k++){
      const t=k/3,v=(k+1)/3
      f.quad('steel',j%2===0?green:0x385c49,p(a,s,t),p(b,s,t),p(b,s,v),p(a,s,v))
      if(!low)cord(f,p(a,s,t),p(a,s,v),.037,0,crown)
    }
    const left=p(a,s,0),right=p(b,s,0)
    const down=v=>[v[0],v[1]-.167,v[2]]
    f.quad('steel',green,down(left),down(right),right,left)
    cord(f,down(left),down(right),.031,0,brass)
  }
  for(const s of sides){
    const outer=(k,d)=>p(s,k,d)
    for(let j=0;j<3;j++){
      const a=j/3,b=(j+1)/3
      f.quad('leaf',green,outer(-1,a),outer(1,a),outer(1,b),outer(-1,b))
    }
    for(const k of sides){
      const tip=outer(k,0)
      cord(f,tip,[tip[0]+.112*s,tip[1]+.333,tip[2]+.094*k],.072,0,brass)
    }
  }
  f.box(u,y+1.08*d+.047,0,w*.606,.13,.17,crown)
  f.box(u,y+1.08*d+.123,0,w*.582,.064,.097,brass)
}

function lantern(f,x,y,z,r,low){
  const at=(t,a)=>f.p(x+Math.sin(a)*r*Math.sin(t*Math.PI),y+Math.cos(t*Math.PI)*r*1.34,z+Math.cos(a)*r*Math.sin(t*Math.PI))
  const n=low?5:8,m=low?3:5
  for(let k=0;k<n;k++){
    const a=k*2*Math.PI/n,b=(k+1)*2*Math.PI/n
    for(let j=0;j<m;j++){
      const u=.13+.74*(j+1)/m,t=.13+.74*j/m
      const tint=j===0||j===m-1?0xb92913:k%2===0?0xe94f16:0xd83411
      f.quad('light',tint,at(u,a),at(u,b),at(t,b),at(t,a))
    }
  }
  for(const s of sides)f.pipe(x,y+1.21*r*s,z,r*.5,.083,brass,'trim',5)
  f.box(x,y-1.72*r,z,.051,r*.76,.049,red,'trim')
}

export function grantGate(kit,uv,low){
  const f=kit.frame(57.5,40.3,-1,0)
  for(const k of [-4.9,-2.36,2.36,4.9]){
    f.box(k,.379,0,.85,.758,.88,stone,'concrete')
    f.pipe(k,2.33,0,.271,3.54,green,'steel',low?6:10)
    for(const [radius,y] of [[.428,.746],[.363,.894],[.33,3.314],[.39,3.63],[.449,3.79]]){
      f.pipe(k,y,0,radius,.128,y>.9?brass:stone,'trim',8)
    }
    for(const side of sides)f.beam(k,3.211,k+side*.721,3.96,0,.183,.28,green)
  }
  for(const s of sides){
    f.box(3.61*s,4.124,0,2.61,.594,1.28,green,'shell')
    roof(f,3.64*s,4.418,3.48,1.096,low)
    for(const t of sides){
      f.box(3.61*s,4.152,t*.68,2.62,.065,.081,brass)
      f.box(3.61*s,3.98,t*.68,2.62,.043,.08,brass)
    }
  }
  f.box(0,4.431,0,5.12,1.121,1.546,0x183d32,'shell')
  f.box(0,4.018,0,5.39,.181,1.679,brass)
  f.box(0,4.873,0,5.83,.15,2.011,green)
  for(const s of sides){
    const face=kit.frame(57.5,40.3,s,0)
    face.box(0,4.49,.883,2.217,.941,.133,brass)
    face.face(0,4.491,.957,2.1,.861,0xffdeb1,'district',uv.downtown15)
    for(const t of sides)lantern(face,t*1.681,3.925,.876,.254,low)
  }
  roof(f,0,5.09,6.61,1.419,low)
  // Three lines of festival lanterns hang between solid store walls.
  const g=kit.frame()
  for(const [x1,x2,z1,z2,hi] of [[57.8,66.9,34,46.4,6.84],[75,82,35,43,7.71],[89,96,32,45,6.86]]){
    const end=Math.min(x2,65.7)
    const a=g.p(x1,hi,z1),b=g.p(x1<66?end:x2,hi+.278,z2)
    const strung=cord(g,a,b,.016,.816,ink,12)
    const n=low?4:7
    for(let i=0;i<n;i++){
      const [x,y,z]=strung((i+.5)/n)
      cord(g,[x,y,z],[x,y-.27,z],.013,0,ink)
      lantern(g,x,y-.581,z,.239,low)
    }
  }
}
