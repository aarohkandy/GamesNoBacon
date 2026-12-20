import { furniture,shops,terrace } from '../../shared/lantern-walk.js'
import { lookout,wharfShops } from '../../shared/ridge-explore.js'

const gold=0xffb772, amber=0xff7c37, cyan=0xb3e1ff, red=0xff5632
const box=(x,z,w,d,y,h)=>({x,z,w,d,y,h})

// Use the actual open window boxes for lighting. A single solid from pavement
// to roof would occlude the lanterns, shelves and table lamps behind the pane.
export function kingLights(){
  const buildings=[
    ...furniture.filter(b=>b.role!=='arch'),...terrace.filter(b=>b.role!=='handrail'),
    box(47.9,0,4.1,72,4.38,1.94),
    box(59.4,-2.07,13.54,9.56,7.55,6.19),
    box(55.765,26.97,9.27,.653,4.75,1.86),
    box(55.765,22.7,.83,.83,0,5.03),box(55.765,31.23,.83,.83,0,5.03)
  ]
  const lamps=[]
  const lamp=(x,y,z,r,tint,power,targetY=0)=>lamps.push([[x,y,z],[x,targetY,z],r,tint,power])
  for(const b of shops){
    const {x,z,w,d,h,role}=b
    const side=x>50?-1:1
    buildings.push(box(x,z,w,d,2.967,h-2.967))
    buildings.push(box(x-.95*side,z,w-1.9,d,0,2.96))
    const n=Math.round((d-.74)/2.197)
    for(let j=0;j<n;j++) {
      const v=z+((j+.5)/n-.5)*(d-.74)
      const warm=role==='laundry'?cyan:role==='noodles'?0xffb279:0xffc48a
      lamp(x+(w/2-.62)*side,2.671,v,1.29,warm,j%3===1?.74:1.14,.55)
      if(j%2===0)lamp(x+(w/2+.92)*side,2.718,v,1.56,warm,.32)
    }
  }
  for(const z of [5.7,10.4,15.1,19.8,24.5,29.2]){
    for(const x of [51.5,56.75,61.5,65.18]){
      if(x<54&&z>22)continue
      lamp(x,x>63?4.31:3.53,z,1.79,amber,.124)
    }
  }
  for(const z of [23.68,30.26])lamp(55.68,4.55,z,1.42,red,.61)
  for(let j=-5;j<=5;j++)for(const x of [46.28,49.52])lamp(x,4.39,j*6,1.77,cyan,.214)
  for(const x of [53.68,59.12,64.52])for(const z of [-4.365,.218])lamp(x,6.975,z,2.35,0xffdfb3,.53)
  for(const x of [62.81,72.96])for(const z of [-32.66,-26.27,-19.74])lamp(x,4.27,z,2.34,gold,.56)
  for(const z of [-32.23,-25.72,-19.76]){
    for(const x of [59.54,77.11])lamp(x,6.71,z,1.72,gold,.245,5.045)
  }
  for(const x of [62.19,67.49,72.97])lamp(x,6.67,-32.35,1.66,0xffc48c,.36,5.03)
  for(const x of [62.19,74.43]){
    lamp(x,2.56,-8.56,1.83,gold,.21)
    for(let j=1;j<=3;j++)lamp(x,.985+1.663*j,-8.56-3.52*j,1.31,gold,.28,1.665*j-.45)
  }
  return {buildings,lamps}
}

export function dockLights(){
  const ride=wharfShops.find(b=>b.role==='grill')
  const buildings=[...wharfShops.filter(b=>b!==ride),...lookout.filter(b=>b.role!=='stepRail'),
    box(ride.x,ride.z,ride.w,ride.d,3.57,.33),
    box(ride.x,ride.z,1.31,1.31,0,3.57)]
  const lamps=[]
  for(const [x,z] of [[-40.7,5.48],[-51.5,5.48],[-60.4,5.48],[-81.8,5.48],[-68.82,33.42],
    [-83.67,33.42],[-86.9,19.35],[-86.9,9.52],[-49.1,23.93],[-39.08,23.93],[-65.69,23.93]]){
    const v=z<6?z+1.21:z>23?z-1.11:z
    lamps.push([[x,3.69,z],[x,.13,v],1.97,gold,.61])
  }
  for(const b of wharfShops){
    if(b.h<2)continue
    for(const s of [-1,1]){
      const z=b.z+(b.d/2+.46)*s
      lamps.push([[b.x,b.h-.66,z],[b.x,0,z+.61*s],1.44,gold,.47])
    }
  }
  for(let i=0;i<8;i++){
    const a=i*Math.PI/4,x=ride.x+1.95*Math.cos(a),z=ride.z+1.95*Math.sin(a)
    lamps.push([[x,3.41,z],[x,.47,z],1.46,0xffc686,.676])
  }
  return {buildings,lamps}
}
