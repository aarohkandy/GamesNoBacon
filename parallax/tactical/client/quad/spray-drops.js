import * as T from 'three'
import { seeded } from '../bay-surfaces.js'
import { strandCounts, strands } from './spray-strands.js'
import { bladePose,strokeOffset } from './oars.js'

const gravity=9.81
const turn=Math.PI*2
const jet=/* glsl */`
  attribute vec4 jetOrigin;
  attribute vec4 jetVelocity;
  varying vec2 uvJet;
  varying float opacity;
  varying float strand;
  void main(){
    vec3 centre=(modelViewMatrix*vec4(jetOrigin.xyz,1.)).xyz;
    vec3 velocity=mat3(modelViewMatrix)*jetVelocity.xyz;
    vec2 up=normalize(velocity.xy+vec2(.00001));
    vec2 across=vec2(up.y,-up.x);
    // Thin streaks align with the projected ballistic arc. Bound the
    // exposure so the drops remain small in an overhead or side view.
    strand=step(jetOrigin.w,0.);
    float radius=abs(jetOrigin.w);
    float height=radius+min(.014,length(velocity.xy)*.0046);
    if(strand>.5){
      centre+=velocity*position.y;
      centre.xy+=position.x*radius*across;
    }else centre.xy+=position.x*radius*across+position.y*height*up;
    gl_Position=projectionMatrix*vec4(centre,1.);
    uvJet=position.xy;
    opacity=jetVelocity.w;
  }
`
const glitter=/* glsl */`
  varying vec2 uvJet;
  varying float opacity;
  varying float strand;
  void main(){
    float d=dot(uvJet,uvJet*vec2(1.,1.-.81*strand));
    float coverage=1.-smoothstep(.085,1.,d);
    float glint=1.-smoothstep(.01,.61,length(uvJet-vec2(.21,.2)));
    glint=mix(glint,.46*(1.-smoothstep(.06,.83,abs(uvJet.x))),strand);
    vec3 shade=mix(vec3(.46,.69,.79),vec3(2.32,2.52,2.63),glint);
    gl_FragColor=vec4(shade,opacity*coverage);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

function spriteBatch(group,limit){
  const geometry=new T.InstancedBufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,1,-1,0,1,1,0,-1,1,0],3))
  geometry.setIndex([0,1,2,0,2,3])
  function buffer(key){
    const attr=new T.InstancedBufferAttribute(new Float32Array(limit*4),4)
    attr.setUsage(T.DynamicDrawUsage)
    geometry.setAttribute(key,attr)
    return attr
  }
  const position=buffer('jetOrigin'),speed=buffer('jetVelocity')
  geometry.boundingSphere=new T.Sphere(new T.Vector3(),10.93)
  const material=new T.ShaderMaterial({
    transparent:true,depthWrite:false,vertexShader:jet,fragmentShader:glitter
  })
  const mesh=new T.Mesh(geometry,material)
  mesh.name='UW / racing spray'
  mesh.userData.skipDeckReflection=true
  group.add(mesh)
  let count=0
  function drop(x,y,z,vx,vy,vz,r,a){
    position.setXYZW(count,x,y,z,r)
    speed.setXYZW(count,vx,vy,vz,a)
    count++
  }
  function line(a,b,width,alpha){
    drop((a.x+b.x)*.5,(a.y+b.y)*.5,(a.z+b.z)*.5,
      (b.x-a.x)*.5,(b.y-a.y)*.5,(b.z-a.z)*.5,-width,alpha)
  }
  function flush(){
    geometry.instanceCount=count
    position.needsUpdate=true
    speed.needsUpdate=true
    count=0
  }
  return {drop,line,flush}
}

// A little spray enters ahead of the blade at the catch. Water pulled
// with the spoon travels astern, then separates into smaller falling beads
// as the blade turns on its long axis. Each parcel has a fixed launch state.
function ejections(index,trace,pace,low,random){
  const {rate}=trace.state
  const samples=[]
  const before=new T.Vector3(),after=new T.Vector3(),a=new T.Vector3(),b=new T.Vector3()
  const bursts=[
    [.962,.036,19,1.81],[.012,.06,7,1.27],[.091,.222,14,.93],
    [.368,.054,27,2.06],[.424,.033,11,1.21],[.46,.088,7,.47]
  ]
  for(const [start,spread,n,height] of bursts){
    const count=low?Math.ceil(n*.41):n
    for(let i=0;i<count;i++){
      const impact=start===.46&&i===0
      const event=impact?.482:start+random()*spread
      const local=event-strokeOffset(index)
      const draining=event>.423&&event<.62
      bladePose(local-.001,index,before,a,b)
      bladePose(local+.001,index,after,a,b)
      const transfer=draining?.74:.234
      const travel=pace-.136*rate*turn*Math.cos(turn*local)
      const flight=.29+.76*random()
      const x=(after.x-before.x)*rate*500*transfer
      const z=((after.z-before.z)*rate*500+travel)*transfer
      const along=draining?.13+random()*.107:(random()-.46)*.464
      const intensity=random()
      samples.push({event,along,draining,impact,
        x:x+(random()-.5)*(draining?.33:1.71),
        z:z+(random()-.61)*(draining?.39:1.67),
        lift:height*flight,
        radius:(draining?.0046:.0079)+.0127*intensity**2,
        alpha:.39+.58*random()})
    }
  }
  return samples
}

export function spray(group,trace,lane,pace,low){
  const rand=seeded(74531+lane*541)
  const bench=Array.from({length:8},(_,seat)=>ejections(seat,trace,pace,low,rand))
  const sparks=Array.from({length:low?24:57},(_,i)=>{
    const s=i%2===0?1:-1
    return {s,delay:rand(),speed:.37+rand()*.81,r:.004+rand()*.008,reach:rand()}
  })
  const limit=bench.reduce((sum,p)=>sum+p.length,sparks.length)
  const counts=strandCounts(low)
  const {drop,line,flush}=spriteBatch(group,limit+counts.limit)
  const ribbon=strands(trace,lane,counts,line)
  return uniforms=>{
    const impacts=uniforms?.wakeDrops.value
    const time=trace.state.phase/trace.state.rate
    for(let i=0;i<8;i++){
      for(const parcel of bench[i]){
        const age=trace.ageOf(i,parcel.event)
        if(age>.53&&!parcel.impact)continue
        const {waterHeight,axis,across,heave,x,z,dx,dz,cosine:c,sine:s}=trace.sample(i,age)
        const edge=parcel.draining?-.101:0
        const start=parcel.draining?Math.max(.014,waterHeight+axis.y*parcel.along+edge*across.y):.012
        const h=start+age*(parcel.lift-.5*gravity*age)
        if(h<0&&!parcel.impact)continue
        const u=(parcel.x*c+parcel.z*s),v=(parcel.z*c-parcel.x*s)
        const a=x+parcel.along*dx+(across.x*c+across.z*s)*edge
        const b=z+parcel.along*dz+(across.z*c-across.x*s)*edge
        if(parcel.impact&&impacts){
          // Follow a representative drop all the way to the lake. Its
          // small capillary rings begin at the exact ballistic impact,
          // even if a render frame spans the splash.
          const t=(parcel.lift+Math.sqrt(parcel.lift**2+2*gravity*start))/gravity
          const k=4*(lane*8+i)
          impacts[k]=a+u*t
          impacts[k+1]=b+v*t
          impacts[k+2]=age-t
          impacts[k+3]=parcel.alpha
        }
        if(h<0)continue
        const alpha=parcel.alpha*Math.min(1,h*21+.27)
        drop(a+u*age,h-heave,b+v*age,u,parcel.lift-age*gravity,v,parcel.radius,alpha)
      }
    }
    // Fine drops kicked out by the bow divide into two shallow fans.
    for(const {s,delay,speed,r,reach} of sparks){
      const age=((time*3.43+delay)%1)*.2915
      const h=.004+age*(speed-.5*gravity*age)
      if(h<0)continue
      const x=s*(.07+.227*reach+age*(.82+.49*reach))
      const z=8.18-1.05*reach-(pace-1.47)*age
      drop(x,h-trace.state.heave,z,s*.96,speed-gravity*age,1.47,r,.49)
    }
    ribbon()
    flush()
  }
}
