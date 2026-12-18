import * as THREE from 'three'
import { carrierLight } from './void-light.js'

// Indexed hard-surface extrusion. The material derives the plane normal from
// the world-space derivatives, so each machined vertex can serve three sides.
const surfaceVertex = /* glsl */`
  attribute float emission;
  varying vec3 world;
  varying vec3 local;
  varying vec4 tint;
  void main() {
    tint = vec4(color, emission);
    local = position;
    vec4 p = modelMatrix * vec4(position, 1.);
    world = p.xyz;
    gl_Position = projectionMatrix * viewMatrix * p;
  }
`

const surfaceFragment = /* glsl */`
  ${carrierLight}
  uniform sampler2D uWeather, uMetal, uFinish, uNormals;
  uniform float uTime;
  varying vec3 world;
  varying vec3 local;
  varying vec4 tint;
  const vec3 key=vec3(-.5793,.4073,-.7061);
  const vec3 sun=vec3(1.64,1.27,.92);
  vec3 paintHull(vec3 face, vec3 eye) {
    vec3 axis=abs(face);
    vec2 plane=axis.y>.62?local.xz:(axis.x>.69?local.zy:local.xy);
    vec2 uv=plane/vec2(2.56,1.17);
    vec2 cell=floor(uv),st=fract(uv)-.5;
    vec2 grad=max(fwidth(uv),vec2(.001));
    float detail=1.-smoothstep(.17,.91,max(grad.x,grad.y));
    vec3 jointNoise=texture2D(uWeather,(cell+.5)*.0253).rgb;
    float joint=.5-max(abs(st.x),abs(st.y));
    float bevel=1.-smoothstep(.003,.021+grad.x*.18,joint);
    float lightEdge=(abs(st.x)>abs(st.y)?st.x:-st.y)*2.;
    vec2 bolt=abs(st)-vec2(.418,.384);
    float fastener=1.-smoothstep(.015,.026+grad.x*.14,length(bolt*vec2(2.,1.)));
    float occlusion=skyExposure(world,face);
    float exposed=directShadow(world,face);
    vec2 tiling=plane*.161+vec2(.1,.07);
    vec3 finish=texture2D(uFinish,tiling).rgb;
    vec3 scan=texture2D(uMetal,tiling).rgb;
    float value=dot(scan,vec3(.19,.68,.13));
    vec2 normalXY=texture2D(uNormals,tiling).xy*2.-1.;
    float loaded=step(.008,value);
    vec3 disturbance=axis.y>.62?vec3(normalXY.x,0.,normalXY.y):(axis.x>.69?vec3(0.,normalXY.yx):vec3(normalXY,0.));
    vec3 n=normalize(face+disturbance*.66*loaded);
    float pitting=texture2D(uWeather,plane*vec2(.109,.036)).g;
    float variation=.78+jointNoise.g*.47+jointNoise.b*.16;
    float patina=1.+loaded*clamp((value-.21)*3.2,-.44,.68);
    float weather=mix(1.,finish.r,loaded)*(.62+.71*pitting);
    vec3 albedo=tint.rgb*patina*weather*variation;
    float day=clamp(dot(key,n),0.,1.)*exposed;
    float fade=detail*clamp(.94-.55*grad.x,.0,.97);
    albedo*=1.-fade*(.74*bevel+.61*fastener);
    albedo+=fade*bevel*max(.0,lightEdge)*(.038+.24*day);
    float rough=mix(.39,clamp(.09+finish.g+.1*jointNoise.r,.27,.69),loaded);
    float fresnel=pow(1.-clamp(dot(eye,n),0.,1.),4.);
    float spec=pow(max(.0,dot(normalize(eye+key),n)),6.+13./(rough*rough));
    vec3 r=reflect(-eye,n);
    vec3 hemi=mix(vec3(.021,.042,.083),vec3(.19,.295,.484),.5+.5*n.y);
    hemi+=vec3(.039,.086,.146)*max(0.,-n.z);
    vec3 reflected=mix(vec3(.004,.008,.023),vec3(.054,.115,.226),.5+.5*r.y);
    float limb=abs(dot(r,normalize(vec3(.108,.082,-.99)))-.831);
    reflected+=vec3(.25,.51,.78)*exp(-limb*(36.-21.*rough));
    vec3 color=albedo*(hemi*occlusion+day*sun);
    color+=occlusion*reflected*(.035+fresnel*.64)*(.9-.5*rough);
    color+=sun*spec*exposed*(.31+1.6*(1.-rough));
    return color;
  }
  void main() {
    vec3 eye=cameraPosition-world;
    float d=length(eye);
    vec3 n=normalize(cross(dFdx(world),dFdy(world)));
    vec3 color;
    if(tint.a>.5) {
      float signal=tint.a>8.?.3+.7*smoothstep(.76,.96,sin(uTime*3.2+floor(local.y))):1.;
      color=tint.rgb*tint.a*signal;
    } else color=paintHull(n,eye/max(.001,d));
    float air=1.-exp(-.0011*d);
    color=mix(color,vec3(.032,.073,.147),air*.86);
    gl_FragColor=vec4(color,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

export function hullPaint(uniforms,quality='medium') {
  function plate(channel) {
    if(typeof Image==='undefined')return null
    const t=new THREE.TextureLoader().load('/ship/blue_metal_plate_'+channel+'_1k.jpg')
    t.wrapS=t.wrapT=THREE.RepeatWrapping
    t.anisotropy=quality==='low'?1:4
    return t
  }
  return new THREE.ShaderMaterial({
    uniforms:{...uniforms,uMetal:{value:plate('diff')},uNormals:{value:plate('nor_gl')},
      uFinish:{value:plate('arm')}},
    defines:quality==='low'?{ECONOMY:1}:{},
    vertexColors:true, side:THREE.DoubleSide,
    vertexShader:surfaceVertex, fragmentShader:surfaceFragment
  })
}

const flareVertex = /* glsl */`
  varying vec3 glow;
  attribute float radius;
  uniform float uTime;
  void main() {
    vec4 p = modelViewMatrix*vec4(position,1.);
    float pulse = radius < 0. ? .06+.94*smoothstep(.76,.96,sin(uTime*3.2+floor(position.y))) : 1.;
    glow = color*pulse;
    gl_Position = projectionMatrix*p;
    gl_PointSize = clamp(abs(radius)*825./max(1.,-p.z),3.,108.);
  }
`
const flareFragment = /* glsl */`
  varying vec3 glow;
  void main() {
    vec2 delta = gl_PointCoord-.5;
    float r = length(delta)*2.;
    float star = exp(-5.*r) + 1.8*exp(-15.*r);
    star += .21*exp(-abs(delta.y)*108.)*(1.-smoothstep(.0,.47,abs(delta.x)));
    gl_FragColor = vec4(glow*star*(1.-smoothstep(.62,1.,r)),1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

export function lightPaint(uniforms) {
  return new THREE.ShaderMaterial({
    uniforms, vertexColors:true, transparent:true, depthWrite:false,
    vertexShader:flareVertex, fragmentShader:flareFragment, blending:THREE.AdditiveBlending
  })
}

const swatches = new Map()
function rgb(hex) {
  if (!swatches.has(hex)) swatches.set(hex,new THREE.Color(hex).toArray())
  return swatches.get(hex)
}

const forward = new THREE.Vector3(), long = new THREE.Vector3(), short = new THREE.Vector3()
const east = new THREE.Vector3(1,0,0), up = new THREE.Vector3(0,1,0)
export class Hull {
  position = []
  color = []
  index = []
  emission = []
  beacons = []
  hue = []
  radii = []
  vertex(x,y,z,color,glow) {
    this.position.push(x,y,z)
    this.color.push(...rgb(color))
    this.emission.push(glow)
  }
  cap(k,sides) {
    for (let i=1;i<sides-1;i++) this.index.push(k, k+i, k+i+1)
  }
  join(k,sides) {
    for (let i=0;i<sides;i++) {
      const a = k+i, b = k+(i+1)%sides
      this.index.push(a,b,b+sides,a,b+sides,a+sides)
    }
  }
  // A box or an octagonal pressure vessel between arbitrary world points.
  beam(a,b,width,height,color,glow=0,taper=1,sides=4) {
    const k = this.emission.length
    forward.set(b[0]-a[0],b[1]-a[1],b[2]-a[2]).normalize()
    long.crossVectors(Math.abs(forward.y)>.99 ? east:up,forward).normalize()
    short.crossVectors(forward,long)
    for (let end=0;end<2;end++) {
      const p = end ? b : a
      const scale = .5*(end?taper:1)
      for (let i=0;i<sides;i++) {
        const angle = (i+.5)*Math.PI*2/sides
        const s = sides===4 ? (i===0||i===3?1:-1) : Math.cos(angle)
        const c = sides===4 ? (i<2?1:-1) : Math.sin(angle)
        const u=width*scale*s, v=height*scale*c
        this.vertex(p[0]+u*long.x+v*short.x,p[1]+u*long.y+v*short.y,p[2]+u*long.z+v*short.z,color,glow)
      }
    }
    this.join(k,sides)
    this.cap(k,sides)
    this.cap(k+sides,sides)
  }
  box(x,y,z,w,h,d,color,glow=0) {
    this.beam([x,y,z-d*.5],[x,y,z+d*.5],w,h,color,glow)
  }
  tube(a,b,diameter,color,taper=1,glow=0) {
    this.beam(a,b,diameter,diameter,color,glow,taper,8)
  }
  flare(x,y,z,color,radius) {
    this.beacons.push(x,y,z)
    this.hue.push(...rgb(color))
    this.radii.push(radius)
  }
  build(group,paint,lights,name) {
    if (this.index.length) {
      const geo = new THREE.BufferGeometry()
      geo.setAttribute('position',new THREE.Float32BufferAttribute(this.position,3))
      geo.setAttribute('color',new THREE.Float32BufferAttribute(this.color,3))
      geo.setAttribute('emission',new THREE.Float32BufferAttribute(this.emission,1))
      geo.setIndex(this.index)
      geo.computeBoundingSphere()
      const shell = new THREE.Mesh(geo,paint)
      shell.name = name
      group.add(shell)
    }
    if(this.radii.length) {
      const g = new THREE.BufferGeometry()
      g.setAttribute('position',new THREE.Float32BufferAttribute(this.beacons,3))
      g.setAttribute('color',new THREE.Float32BufferAttribute(this.hue,3))
      g.setAttribute('radius',new THREE.Float32BufferAttribute(this.radii,1))
      const glints = new THREE.Points(g,lights)
      glints.name = name+' / marker lights'
      group.add(glints)
    }
  }
}
