import * as T from 'three'

// Each packet is a moving ellipsoid. Advect a world-space field through it
// and integrate across the ray chord, so the motion holds up from the side.
const vaporVertex = /* glsl */`
  uniform float clockS;
  uniform float reach;
  attribute vec4 outlet;
  attribute vec4 motion;
  attribute vec4 shape;
  attribute vec4 shade;
  attribute vec2 phase;
  varying vec3 local;
  varying vec3 world;
  varying vec3 radii;
  varying vec4 vapor;
  varying float heat;
  void main(){
    float kind=outlet.w;
    float age=fract(clockS/shape.w+phase.x);
    float eddy=6.28318*phase.x+clockS*.67;
    float pulse=fract(clockS*.136+1.-phase.y);
    float pressure=smoothstep(.012,.042,pulse)*(1.-smoothstep(.12,.27,pulse));
    vec3 center=outlet.xyz;
    float weight=shade.a;
    heat=0.;
    if(kind<.5) {
      // Wind-swept ground haze is wider than it is tall.
      center+=motion.xyz*(age-.5);
      center.y+=.085*sin(eddy);
      radii=shape.xyz*(.88+.11*sin(eddy*1.7));
      weight*=sin(age*3.14159);
    }else if(kind<1.5) {
      float speed=1.-pow(1.-age,2.2);
      center+=motion.xyz*speed;
      center.y+=motion.w*age*age;
      center.x+=age*(.53*cos(eddy)+.29*sin(eddy*2.73));
      center.z+=age*.41*sin(eddy*2.);
      radii=shape.xyz*(.21+age*.99);
      #ifdef CONDENSATE
        // Cold purge gas leaves the valve as a narrow turbulent sheet.
        // The trailing edge widens and rolls over as it warms and rises.
        center.x+=.28*age*sin(2.*eddy+6.*age);
        center.y+=.11*age*sin(eddy+age*12.);
        radii*=vec3(.66+.42*age,.69+.26*age,1.22);
        weight*=.71;
      #endif
      weight*=smoothstep(.002,.065,age)*(1.-smoothstep(.25,1.,age));
      weight*=.26+.74*smoothstep(.19,.56,.5+.5*sin(6.28*phase.y+clockS*1.2-age*2.));
    }else{
      heat=1.;
      center+=motion.xyz*age;
      center.y+=age*age*motion.w;
      center.x+=.11*age*sin(19.*clockS+phase.x*7.);
      center.z+=.09*age*cos(17.*clockS+phase.x*8.);
      radii=shape.xyz*(1.-age*.56)*(.76+.24*sin(15.*clockS+7.*phase.x));
      weight*=pressure*smoothstep(.0,.05,age)*(1.-smoothstep(.18,1.,age));
    }
    float d=distance(center,cameraPosition);
    weight*=1.-smoothstep(.62*reach,reach,d);
    local=position;
    world=center+position*radii;
    vapor=vec4(shade.rgb,weight);
    gl_Position=weight<.002?vec4(0.,0.,2.,1.):projectionMatrix*viewMatrix*vec4(world,1.);
  }
`

const vaporFragment = /* glsl */`
  uniform float clockS;
  uniform sampler2D field;
  varying vec3 local;
  varying vec3 world;
  varying vec3 radii;
  varying vec4 vapor;
  varying float heat;
  float fogField(vec3 p) {
    vec2 uv=vec2(p.x+.34*p.z,p.y-.65*p.z)*.14;
    vec2 wind=vec2(.047,-.073)*clockS*(1.+heat*3.1);
    vec2 e=texture2D(field,uv+wind).rg;
    vec2 warp=texture2D(field,uv.yx*2.6-wind.yx*.72+e*.15).rg;
    return e.r*.62+warp.g*.38;
  }
  void main(){
    vec3 eye=world-cameraPosition;
    float near=smoothstep(.18,1.15,length(eye));
    vec3 ray=normalize(eye/radii);
    float t=-dot(local,ray);
    float w=max(0.,1.-dot(local,local)+t*t);
    vec3 mid=world+t*ray*radii;
    vec3 delta=ray*radii*.44*sqrt(w);
    float f=.43*fogField(mid-delta)+.57*fogField(mid+delta);
    float clouds=smoothstep(.255,.74,f)*1.4;
    #ifdef CONDENSATE
      vec2 whorl=mid.xy*vec2(.71,.89)+mid.z*.34+vec2(.18,-.31)*clockS;
      vec2 curls=texture2D(field,whorl+vec2(f*.47,-f*.31)).rg;
      float billow=.63*f+.25*curls.x+.12*curls.y;
      clouds=smoothstep(.325,.641,billow)*1.21;
    #endif
    float density=clouds*w*w;
    float alpha=(1.-exp(-density*vapor.w))*near;
    vec3 light=mix(vapor.rgb*(.63+.74*f),vapor.rgb+vec3(1.4,.89,.24)*w*w,heat);
    gl_FragColor=vec4(light,alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

export function droplets(uniforms, mist, steam, jets, coolant=false) {
  const base=new T.SphereGeometry(1,12,8)
  function batch(items,kind,count,name) {
    const g=new T.InstancedBufferGeometry()
    g.setAttribute('position',base.attributes.position)
    g.setIndex(base.index)
    const a={outlet:[],motion:[],shape:[],shade:[],phase:[]}
    // Interleave the emitters so lowering instanceCount reduces every
    // emitter's density rather than switching off one side of the map.
    for(let i=0;i<count;i++){
      for(const {origin,velocity,size,life,phase,tint,lift,opacity} of items){
        a.outlet.push(...origin,kind)
        a.motion.push(...velocity,lift)
        a.shape.push(...size,life)
        a.shade.push(...tint,opacity)
        a.phase.push((i*.618034+phase)%1,phase)
      }
    }
    for(const [key,values] of Object.entries(a)){
      g.setAttribute(key,new T.InstancedBufferAttribute(new Float32Array(values),key==='phase'?2:4))
    }
    g.instanceCount=items.length*count
    const mat=new T.ShaderMaterial({
      transparent:true,depthWrite:false,
      blending:kind===2?T.AdditiveBlending:T.NormalBlending,
      defines:coolant&&kind===1?{CONDENSATE:1}:{},
      uniforms,vertexShader:vaporVertex,fragmentShader:vaporFragment
    })
    const m=new T.Mesh(g,mat)
    m.name=name
    m.renderOrder=4+kind
    m.frustumCulled=false
    m.userData.skipDeckReflection=kind!==2
    return m
  }
  const haze=batch(mist,0,3,'Atmosphere / deck haze')
  const fumes=batch(steam,1,7,'Atmosphere / pressure vents')
  const flames=batch(jets,2,9,'Atmosphere / exhaust ignition')
  return {haze,fumes,flames}
}

const fleckVertex = /* glsl */`
  uniform float clockS;
  uniform float reach;
  attribute vec4 flight;
  attribute vec2 phase;
  varying float light;
  void main(){
    float cycle=fract(clockS*.136+1.-phase.x);
    float age=cycle/.136-phase.y;
    float t=max(0.,age-.024*flight.w);
    vec3 p=position+flight.xyz*t;
    p.y-=5.45*t*t;
    float d=distance(p,cameraPosition);
    light=(1.-smoothstep(.27,1.08,t))*smoothstep(.0,.03,p.y);
    light*=1.-smoothstep(.45*reach,reach,d);
    light*=1.-.9*flight.w;
    gl_Position=age<0.||age>1.13?vec4(0.,0.,2.,1.):projectionMatrix*viewMatrix*vec4(p,1.);
  }
`

const fleckFragment = /* glsl */`
  varying float light;
  void main(){
    gl_FragColor=vec4(vec3(7.,.57,.031)+pow(light,4.)*vec3(2.8,1.65,.26),light);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

export function flecks(uniforms,jets,random) {
  const position=[],flight=[],phase=[]
  for(let i=0;i<48;i++)for(const jet of jets){
    const vx=(random()-.5)*4+jet.velocity[0]*1.75
    const vy=(1.6+random()*3.2)*Math.min(1,jet.origin[1]+.14)
    const vz=(random()-.5)*2.6+jet.velocity[2]*1.91
    const time=.22+random()*.98
    for(const tail of [0,1]){
      position.push(...jet.origin)
      flight.push(vx,vy,vz,tail)
      phase.push(jet.phase,time)
    }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(position,3))
  g.setAttribute('flight',new T.Float32BufferAttribute(flight,4))
  g.setAttribute('phase',new T.Float32BufferAttribute(phase,2))
  const mat=new T.ShaderMaterial({uniforms,transparent:true,depthWrite:false,
    blending:T.AdditiveBlending,vertexShader:fleckVertex,fragmentShader:fleckFragment})
  const sparks=new T.LineSegments(g,mat)
  sparks.name='Atmosphere / ionized metal'
  sparks.renderOrder=8
  sparks.frustumCulled=false
  return sparks
}
