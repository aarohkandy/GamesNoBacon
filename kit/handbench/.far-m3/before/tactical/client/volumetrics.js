import * as T from 'three'
import { lightVolumes } from './atmo-light.js'
import { droplets, flecks } from './atmo-vapor.js'

const gold=0xffb45f, ice=0x6bdfff, frost=0xc9e3ff, copper=0xff7b3c
const silver=[.75,.86,1.03], blue=[.43,.73,.96], warm=[1.05,.64,.35]

// Surveyed against the actual emitter bars, pressure valves and canopy soffits.
// The high bay and arrival plaza keep clear sight lines at eye height.
const hangar=[
  [[-3.15,3.86,21.85],[-2.62,.08,23.85],1.67,gold,.285],
  [[3.15,3.86,21.85],[2.62,.08,23.85],1.67,gold,.285],
  [[-8,3.17,22.37],[-8,.07,24.52],1.56,frost,.235],
  [[9,3.17,23.87],[9.2,.07,26],1.56,gold,.24],
  [[-3.28,3.54,19.5],[-2.76,.07,19.5],1.39,ice,.15],
  [[3.28,3.54,19.5],[2.76,.07,19.5],1.39,ice,.15],
  [[-22.35,5.32,-18.13],[-22.8,.08,-15.26],2.51,gold,.26],
  [[23,5.32,-19.63],[23.4,.08,-16.83],2.55,ice,.24],
  [[-23.25,3.54,19],[-23.25,.08,17.87],1.5,frost,.2],
  [[-17,3.54,.25],[-17,.08,1.5],1.31,copper,.21],
  [[18.27,3.54,6.6],[18.27,.07,8.1],1.57,ice,.2],
  [[29,3.54,8],[29,.07,6.54],1.72,gold,.17],
  [[-2.91,3.54,-13.25],[-1.72,.08,-13.25],1.63,gold,.19],
  [[2.43,3.54,-13.25],[1.62,.08,-13.25],1.34,ice,.19],
  [[-18.5,3.17,-31.72],[-18.5,.08,-29.67],1.48,frost,.23],
  [[18.5,3.17,-30.72],[18.5,.08,-28.65],1.62,gold,.23],
  [[-8,3.17,16.7],[-7.58,.08,14.12],1.7,frost,.19],
  [[12.22,3.17,9.29],[12.22,.08,11.28],1.5,copper,.21]
]
// Rain caught in two sodium lamps. The fixtures and their haze live in blackout.js.
const street=[
  [[-6.6,3.15,8.15],[-6.6,.07,9.3],1.6,copper,.1],
  [[18.6,3.15,28.3],[18,.07,26.9],1.6,copper,.1],
]

function fogTexture(random) {
  // Two seamless turbulence fields, baked once. Smooth interpolation survives
  // the grazing angles where procedurally evaluated noise tends to shimmer.
  const size=128, values=new Float32Array(size*size*2)
  let weight=1, sum=0
  for(let n=4;n<=64;n*=2){
    const grid=Float32Array.from({length:n*n*2},random)
    sum+=weight
    for(let y=0;y<size;y++){
      const fy=y*n/size, j=Math.floor(fy), b=fy-j, v=b*b*(3-2*b)
      const row=j*n, next=((j+1)%n)*n
      for(let x=0;x<size;x++){
        const fx=x*n/size,i=Math.floor(fx),a=fx-i,u=a*a*(3-2*a)
        const k=(i+1)%n
        for(let c=0;c<2;c++){
          const a0=grid[2*(row+i)+c]*(1-u)+grid[2*(row+k)+c]*u
          const a1=grid[2*(next+i)+c]*(1-u)+grid[2*(next+k)+c]*u
          values[2*(y*size+x)+c]+=weight*((1-v)*a0+v*a1)
        }
      }
    }
    weight*=.56
  }
  const data=Uint8Array.from(values,x=>Math.max(0,Math.min(255,128+(x/sum-.5)*350)))
  const map=new T.DataTexture(data,size,size,T.RGFormat)
  map.name='Atmosphere / advected vapor'
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.minFilter=T.LinearMipmapLinearFilter
  map.magFilter=T.LinearFilter
  map.generateMipmaps=true
  map.needsUpdate=true
  return map
}

export function buildAtmospherics(scene,quality,mapId) {
  const city=mapId==='ridge', group=new T.Group()
  group.name=city?'Rain District / steamworks':'Aphelion / fuel transfer'
  let seed=51915497
  const random=()=>(seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296
  const uniforms={field:{value:fogTexture(random)},clockS:{value:0},reach:{value:46}}
  const haze=(x,z,y,tint)=>({
    origin:[x,y,z],velocity:[6.7,.06,2.3],tint,
    size:[3.2,.5,1.72],life:8+random()*4,opacity:city?.075:.215,phase:random(),lift:0
  })
  const vent=(origin,velocity,lift,phase,tint=silver)=>({
    origin,velocity,lift,phase,tint,size:[1.27,.85,1.08],life:2.65,opacity:city?.09:.42
  })
  const torch=(origin,velocity,lift,phase)=>({
    origin,velocity,lift,phase,size:[.29,.36,.44],tint:[4.2,.43,.016],life:.49,opacity:1.37
  })
  const mist=city?[
    haze(-8.2,17.25,.18,silver),haze(7.6,24.6,.23,silver),haze(-3.6,-6.51,.3,silver),
    haze(13.14,-17.38,.19,silver),haze(-18.41,-5.2,.15,silver),haze(19.8,6.97,.25,silver),
    haze(-13.75,-29.21,.26,silver),haze(10,-21.45,.19,silver)
  ]:[
    haze(-6.3,23.32,.19,blue),haze(7.72,25.23,.17,warm),haze(-1.33,15.08,.21,silver),
    haze(-23.43,-16.36,.12,warm),haze(22.18,-17.44,.21,blue),haze(12,11.4,.27,blue),
    haze(-12.15,14.32,.19,silver),haze(-4.08,-19.06,.21,blue),haze(6.35,-25.7,.19,warm),
    haze(-10.11,-28.71,.19,silver)
  ]
  const steam=city?[
    vent([-8.68,2.5,4.6],[-1.6,.6,.12],.8,.35),
    vent([15.17,1.3,-4.7],[1.2,.44,.22],1.12,.56),
    vent([-11.21,.09,16.78],[1.1,.33,.32],1.45,.73),
    vent([7.66,.12,23.4],[-.77,.29,1.17],1.27,.22),
    vent([10.84,.09,-20.78],[-.84,.43,-.42],1.77,.94)
  ]:[
    vent([-5.15,.59,22.42],[-.18,.14,1.96],1.16,.77),
    vent([10.5,.59,23.93],[.2,.12,1.95],1.47,.93,warm),
    vent([-20,.59,-18.08],[-.41,.2,1.7],1.27,.71,warm),
    vent([18.24,.59,-19.56],[.38,.18,1.96],1.13,.48,blue),
    vent([-8,9.55,19.5],[-.12,2.36,.35],1.66,.11),
    vent([9,7.9,19.25],[.71,1.8,.24],1.25,.24,warm),
    vent([-11.5,9.1,1.35],[.43,2.14,.19],1.62,.88),
    vent([7.55,9.85,-12.5],[.77,2.26,.19],1.67,.42),
  ]
  const jets=city?[]:[
    torch([-5.15,.59,22.46],[-.09,.07,1.47],.53,.88),
    torch([10.5,.59,23.95],[.07,.05,1.38],.39,.034),
    torch([-20,.59,-18.05],[-.14,.05,1.21],.29,.52),
    torch([9,7.9,19.25],[.12,1.34,.18],.6,.19)
  ]
  const [shafts,pools]=lightVolumes(city?street:hangar,jets.filter(j=>j.origin[1]<2),uniforms)
  const {haze:ground,fumes,flames}=droplets(uniforms,mist,steam,jets)
  const sparks=flecks(uniforms,jets,random)
  // In the town the lamps are shown by what they light (blackout-rain.js), not by drawn cones.
  shafts.visible=pools.visible=!city
  group.add(pools,shafts,ground,fumes,flames,sparks)
  scene.add(group)
  let current
  function update(time,_camera,level=quality) {
    uniforms.clockS.value=time
    if(level===current)return
    current=level
    const low=level==='low',high=level==='high'
    uniforms.reach.value=low?29:high?63:46
    ground.visible=!low
    ground.geometry.instanceCount=mist.length*(high?3:2)
    fumes.geometry.instanceCount=steam.length*(low?2:high?7:5)
    flames.geometry.instanceCount=jets.length*(low?4:high?9:7)
    sparks.geometry.setDrawRange(0,jets.length*2*(low?14:high?48:31))
  }
  update(0,null,quality)
  return update
}
