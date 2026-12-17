import * as T from 'three'

// Geometry limits shader cost to the projected light volumes. The first visible
// face is also the integration origin, avoiding a full-screen ray march.
const beamVertex = /* glsl */`
  attribute vec4 source;
  attribute vec4 target;
  attribute vec4 radiance;
  varying vec3 world;
  varying vec4 top;
  varying vec4 foot;
  varying vec4 tint;
  void main(){
    top=source;
    foot=target;
    tint=radiance;
    world=position;
    gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);
  }
`

const beamFragment = /* glsl */`
  uniform float clockS;
  uniform float reach;
  uniform sampler2D field;
  varying vec3 world;
  varying vec4 top;
  varying vec4 foot;
  varying vec4 tint;
  float density(vec3 p, vec3 axis, float height, float slope){
    float t=dot(p,axis);
    vec3 ortho=p-t*axis;
    float radius=max(.005,top.w+t*slope);
    float radial=clamp(1.-dot(ortho,ortho)/(radius*radius),0.,1.);
    float taper=1.-.85*smoothstep(.0,height,t);
    return radial*radial*taper/max(.3,radius);
  }
  void main(){
    vec3 ray=world-cameraPosition;
    float d=length(ray);
    if (d<.08 || d>reach) discard;
    ray/=d;
    vec3 axis=foot.xyz-top.xyz;
    float h=length(axis);
    axis/=h;
    float slope=(foot.w-top.w)/h;
    vec3 o=world-top.xyz;
    float y=dot(o,axis);
    float v=dot(ray,axis);
    float radius=top.w+slope*y;
    // Intersect the view ray with the opposite wall and both end planes
    // of the truncated cone. The signed quadratic also handles axial views.
    float a=1.-v*v*(1.+slope*slope);
    float b=dot(o,ray)-v*(y+radius*slope);
    float c=min(0.,dot(o,o)-y*y-radius*radius);
    float discr=b*b-a*c;
    float exitT=(v>0.?h-y:-y)/(abs(v)<.00001?.00001:v);
    if (abs(v)<.00001) exitT=3.*h;
    if (discr>0.) {
      float q=sqrt(discr);
      if (a>.00001) exitT=min(exitT,(-b+q)/a);
      else if(b>.00001) exitT=min(exitT,-c/(b+q));
    }
    if(exitT<=.001) discard;
    vec3 along=ray*exitT;
    float scatter=density(o+along*.5,axis,h,slope)*.444444+
      (density(o+along*.112702,axis,h,slope)+density(o+along*.887298,axis,h,slope))*.277778;
    vec3 probe=world+.52*along;
    vec2 flow=probe.xy*.142+probe.z*vec2(.091,-.125)+clockS*vec2(.035,-.012);
    vec2 vapor=texture2D(field,flow).rg;
    float visibility=smoothstep(.1,1.15,d)*(1.-smoothstep(.55*reach,reach,d));
    float absorption=1.-exp(-exitT*scatter*tint.w*(.63+.37*vapor.x+.33*vapor.y));
    gl_FragColor=vec4(tint.rgb,absorption*visibility);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

const poolVertex = /* glsl */`
  attribute vec4 radiance;
  attribute float pulse;
  varying vec2 pointUV;
  varying vec4 tint;
  varying vec3 world;
  uniform float clockS;
  void main(){
    world=position;
    pointUV=uv;
    tint=radiance;
    if (pulse>0.) {
      float cycle=fract(clockS*.136+1.-pulse);
      float on=smoothstep(.012,.042,cycle)*(1.-smoothstep(.12,.27,cycle));
      tint.w*=.16+on*(.88+.12*sin(25.*clockS+6.28*pulse));
    }
    gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);
  }
`

const poolFragment = /* glsl */`
  uniform sampler2D field;
  uniform float reach;
  varying vec2 pointUV;
  varying vec4 tint;
  varying vec3 world;
  void main() {
    float r2=dot(pointUV,pointUV);
    if(r2>1.)discard;
    float mottling=.75+.29*texture2D(field,world.xz*.33).r+
      .19*texture2D(field,world.zx*1.7).g;
    float halo=exp(-4.15*r2)+.54*exp(-18.*r2);
    float fade=1.-smoothstep(.54*reach,reach,distance(world,cameraPosition));
    float power=tint.w*(1.-smoothstep(.53,1.,r2))*halo*mottling*fade;
    gl_FragColor=vec4(tint.rgb,power);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`
const vector=xyz=>new T.Vector3(...xyz)

export function lightVolumes(anchors, jets, uniforms) {
  const cones={position:[],source:[],target:[],radiance:[],index:[]}
  const pools={position:[],radiance:[],uv:[],pulse:[],index:[]}
  function pool(x,z,rx,rz,color,alpha,phase=0){
    const first=pools.position.length/3
    for(const [a,b] of [[-1,-1],[-1,1],[1,1],[1,-1]]){
      pools.position.push(x+rx*a,.006,z+rz*b)
      pools.radiance.push(...color,alpha)
      pools.uv.push(a,b)
      pools.pulse.push(phase)
    }
    pools.index.push(first,first+1,first+2,first,first+2,first+3)
  }
  for(const [source,target,radius,color,intensity] of anchors){
    const start=vector(source), end=vector(target)
    const axis=end.clone().sub(start).normalize()
    const across=axis.clone().cross(new T.Vector3(1,0,0)).normalize()
    const side=axis.clone().cross(across)
    const c=new T.Color(color).toArray()
    const slices=20
    const inner=Math.min(.22,radius*.19)
    const first=cones.position.length/3
    const vertex=point=>{
      cones.position.push(...point.toArray())
      cones.source.push(...source,inner)
      cones.target.push(...target,radius)
      cones.radiance.push(...c,intensity)
    }
    for(let i=0;i<slices;i++){
      const a=i*Math.PI*2/slices
      const dir=side.clone().multiplyScalar(Math.sin(a)).addScaledVector(across,Math.cos(a))
      vertex(start.clone().addScaledVector(dir,inner))
      vertex(end.clone().addScaledVector(dir,radius))
      const n=first+i*2,next=first+((i+1)%slices)*2
      cones.index.push(n,next,next+1, n,next+1,n+1)
      if(i>0&&i<slices-1)cones.index.push(first,next,n,first+1,n+1,next+1)
    }
    // Static spill is traced on the receiving surfaces. Only live jets need decals.
  }
  for(const {origin,velocity,phase} of jets){
    pool(origin[0]+velocity[0]*.45,origin[2]+velocity[2]*.45,1.9,2.28,[3.4,.68,.048],.46,phase)
  }

  function pack(data,vert,frag,name){
    const g=new T.BufferGeometry()
    for(const [key,values] of Object.entries(data)){
      if(key==='index')g.setIndex(values)
      else g.setAttribute(key,new T.Float32BufferAttribute(values,values.length*3/data.position.length))
    }
    const material=new T.ShaderMaterial({
      uniforms,transparent:true,blending:T.AdditiveBlending,depthWrite:false,
      vertexShader:vert,fragmentShader:frag
    })
    const obj=new T.Mesh(g,material)
    obj.name=name
    obj.userData.skipDeckReflection=true
    return obj
  }
  return [pack(cones,beamVertex,beamFragment,'Atmosphere / suspended light'),
    pack(pools,poolVertex,poolFragment,'Atmosphere / fixture spill')]
}
