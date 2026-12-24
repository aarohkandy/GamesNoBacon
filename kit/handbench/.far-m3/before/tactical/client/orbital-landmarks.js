import { lampState } from './blackout-light.js'

const tau=Math.PI*2
const titanium=0xa4b2ba, midnight=0x0d1924, iron=0x465865, graphite=0x243746
const blue=0x38d8ff, orange=0xff7a17, ochre=0xb9561e, cyan=0x83faff
const sides=[-1,1]
const radial=(r,a,z)=>[r*Math.cos(a),r*Math.sin(a),z]

function pressureFan(dock,scene) {
  const low=dock.low
  const x=-22.35,z=-21.37,y=10.78
  dock.locate(x,z)
  const f=dock.frame(x,z)
  const at=(r,a,d)=>[r*Math.cos(a),y+r*Math.sin(a),d]
  // Forked shock mounts sit fore and aft of the cooling plant.
  for(const s of sides){
    for(const t of sides) {
      f.box(2.9*s,6.69,t*1.33,1.07,.839,.83,iron,'hull',true)
      f.beam([2.9*s,6.51,t*1.33],[1.98*s,y-1.35,t*.72],.275,titanium,'hull',6)
      f.beam([3.27*s,6.51,t*1.33],[2.68*s,y-.48,t*.65],.158,graphite,'hull',6)
      f.beam([3.44*s,6.58,t*1.47],[2.78*s,y-.95,t*.96],.076,ochre,'trim',6)
    }
    f.box(2.76*s,y-.42,0,.45,1.19,2.06,iron,'hull',true)
    f.box(2.76*s,y-.35,0,.52,.09,2.23,orange,'light',true)
    for(let i=0;i<3;i++){
      const h=7.55+i*.27
      f.beam([2.8*s,h,1.02],[3.72*s,h+.13,1.02],.071,ochre,'trim',7)
      f.beam([3.72*s,h+.13,1.02],[4.02*s,6.34,1.02],.072,titanium,'trim',7)
    }
  }
  const n=low?24:48
  for(const [front,back,r,c] of [[-.68,-1.24,2.41,iron],[.4,-.86,2.69,graphite],[.53,.378,2.77,titanium],[.58,.51,2.56,midnight]]){
    f.beam([0,y,back],[0,y,front],r,c,'hull',n,true)
  }
  for(let i=0;i<n;i++){
    const a=tau*i/n,b=tau*(i+1)/n
    const p=(r,t,d)=>at(r,t,d)
    f.surface([p(2.3,a,.88),p(2.3,b,.88),p(2.3,b,.55),p(2.3,a,.55)],iron)
    f.surface([p(2.3,a,.88),p(2.53,a,.88),p(2.53,b,.88),p(2.3,b,.88)],i%3===0?iron:graphite)
    if(i%(low?3:6)!==0){
      f.surface([p(2.411,a,.898),p(2.49,a,.898),p(2.49,b,.898),p(2.411,b,.898)],orange,'light',4.62)
      f.surface([p(2.137,a,.609),p(2.262,a,.609),p(2.262,b,.609),p(2.137,b,.609)],orange,'light',2.84)
    }
    if(i%(low?3:6)===0){
      f.beam(at(2.21,a,.66),at(2.83,a,.67),.126,ochre,'trim',5)
      f.beam(at(2.72,a,-.77),at(2.72,a,.791),.118,iron,'trim',5,true)
      f.beam(at(2.69,a,.811),at(2.69,a,.89),.063,titanium,'trim',6,true)
      f.halo(...at(2.43,a+.14,.924),.94,orange,.086)
    }
  }
  for(let k=0;k<3;k++) {
    const a=tau*k/3+Math.PI/2
    f.beam(at(.35,a,1.127),at(2.362,a,.943),.071,titanium,'trim',5)
  }
  f.beam([0,y,.77],[0,y,1.194],.603,iron,'hull',n,true)
  f.beam([0,y,1.197],[0,y,1.254],.532,midnight,'trim',n,true)
  f.decal('Amark',0,y,1.257,2.611,.807)
  for(const d of [-1,1]){
    const back=dock.frame(x,z+d*1.28,0,d)
    if(d<0) {
      back.plate(0,y,0,3.44,1.48,.052,.173,midnight)
      back.decal('A',0,y,.063,3.18,1.067)
      back.glow(0,y+.626,.066,3.12,.07,orange,3.5)
    }
  }
  const rotor=dock.mechanism(scene,'Turbine / winding',blade=>{
    const vanes=low?11:17,segments=low?4:7
    for(let k=0;k<vanes;k++){
      const angle=tau*k/vanes
      const corner=(j,s)=>{
        const t=j/segments,a=angle+.551*t*t
        return radial(.41+t*1.83,a+s*tau/vanes*(.88-.25*t),.813-s*.176+.029*t)
      }
      for(let j=0;j<segments;j++){
        blade.surface([corner(j,0),corner(j+1,0),corner(j+1,1),corner(j,1)],j===segments-1?ochre:k%4===0?iron:titanium)
        if(!low)blade.beam(corner(j,0),corner(j+1,0),.015,graphite,'trim',4)
      }
    }
  })
  rotor.position.set(x,y,z)
  // At the turbine's own place she stands still until her lamp is lit, then takes three seconds to come up.
  let lost=0,was=0,speed=1
  return t=>{
    const dt=Math.max(0,t-was)
    was=t
    speed=lampState.place==='turbine'&&!lampState.woken?0:Math.min(1,speed+Math.min(dt,.1)/3)
    lost+=(1-speed)*dt
    rotor.rotation.z=-.635*(t-lost)
  }
}

function receiver(dock,scene) {
  const low=dock.low
  const x=21.46,z=-23.43,y=12.46
  dock.locate(x,z)
  const f=dock.frame(x,z)
  f.beam([0,7.26,0],[0,9.46,0],.942,graphite,'hull',12,true)
  for(const [r,h,c] of [[1.22,8.82,titanium],[1.16,9.184,blue],[1.08,9.49,iron]]){
    f.beam([0,h-.093,0],[0,h+.077,0],r,c,c===blue?'light':'trim',16,true)
  }
  for(const s of sides){
    f.beam([0,9.46,0],[3.23*s,9.81,0],.228,iron,'hull',7)
    f.beam([3.23*s,9.81,0],[3.48*s,y,0],.242,titanium,'hull',7)
    f.beam([3.49*s,y,0],[2.85*s,y,0],.55,graphite,'hull',12,true)
    f.beam([3.54*s,y,0],[3.6*s,y,0],.359,blue,'light',12,true)
    f.beam([3.45*s,10.76,0],[4.21*s,7.25,0],.155,iron,'trim',8)
    f.beam([3.4*s,10.04,.144],[3.52*s,11.83,.144],.054,blue,'light',6)
    f.halo(3.49*s,y,.39,.878,blue,.17)
  }
  const dish=dock.mechanism(scene,'Array / tracking petals',panel=>{
    const spokes=low?16:32
    const section=(r,a)=>radial(r,a,-.861+.146*r*r)
    for(let i=0;i<spokes;i++){
      const a=tau*i/spokes+.006,b=tau*(i+1)/spokes-.006
      for(let j=0;j<4;j++){
        const r=.31+.691*j,s=r+.684
        const p=section(r,a),q=section(s,a),m=section(s,b),n=section(r,b)
        panel.surface([p,q,m,n],i%4===2?iron:i%3===0?titanium:0x638290)
        panel.surface([n,m,q,p],graphite)
      }
      if(i%2===0){
        panel.beam(section(.45,a),section(3.037,a),.041,midnight,'trim',5)
        panel.beam([0,0,-1.243],section(2.96,a),.058,iron,'trim',5)
      }
      panel.beam(section(3.089,a),section(3.089,b),.101,midnight,'trim',6)
      if(i%(low?4:8)!==0){
        panel.beam(radial(3.089,a,.597),radial(3.089,b,.597),.056,cyan,'light',5)
      }
    }
    for(let i=0;i<4;i++){
      const a=(i+.5)*tau/4
      panel.beam(section(2.25,a),[0,0,1.82],.053,graphite,'trim',5)
      panel.beam(radial(.18,a,1.768),radial(.18,a,2.06),.043,cyan,'light',5)
    }
    panel.beam([0,0,-1.36],[0,0,-.27],.43,titanium,'trim',12,true)
    panel.beam([0,0,1.48],[0,0,1.971],.268,iron,'trim',10,true)
    panel.beam([0,0,1.978],[0,0,2.198],.181,blue,'light',10,true)
    panel.halo(0,0,2.267,1.84,blue,.33)
    panel.beam([0,0,-1.371],[0,0,-1.45],.682,midnight,'trim',12,true)
    panel.beam([0,0,-1.479],[0,0,-1.591],.406,blue,'light',12,true)
  })
  dish.position.set(x,y,z)
  return t=>{dish.rotation.x=-.45-.201*Math.sin(t*.276)}
}

export function navigationBeacons(dock,scene) {
  const fan=pressureFan(dock,scene)
  const aerial=receiver(dock,scene)
  return t=>{fan(t);aerial(t)}
}
