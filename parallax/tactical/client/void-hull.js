import * as THREE from 'three'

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
  uniform sampler2D uWeather;
  uniform float uTime;
  varying vec3 world;
  varying vec3 local;
  varying vec4 tint;
  void main() {
    vec3 n = normalize(cross(dFdx(world), dFdy(world)));
    vec3 eye = cameraPosition-world;
    float d = length(eye);
    eye /= max(.001,d);
    vec3 key = normalize(vec3(-64.,45.,-78.));
    float day = max(0.,dot(key,n));
    float edge = pow(1.-max(0.,dot(eye,n)),3.);
    float spec = pow(max(0.,dot(normalize(key+eye), n)), 33.);
    vec3 hemi = mix(vec3(.088,.15,.23),vec3(.58,.75,.98),n.y*.5+.5);
    vec3 albedo = tint.rgb;
    if (tint.a < .5) {
      // Different frequencies keep seams and surface pitting legible at
      // distinct distances. The projection follows each panel's main plane.
      vec3 axis = abs(n);
      vec2 uv = axis.y>.62 ? local.xz : (axis.x>.69 ? local.zy : local.xy);
      uv /= vec2(3.8,1.55);
      uv.x += floor(uv.y)*.49;
      vec2 joint = abs(fract(uv)-.5);
      vec2 grad = max(fwidth(uv),vec2(.001));
      float seam = 1.-smoothstep(.44,.50,max(joint.x,joint.y));
      float variation = texture2D(uWeather,(floor(uv)+.5)*.0371).g;
      float wear = texture2D(uWeather,uv*vec2(.13,.016)).g;
      float surface = .58+.32*variation+.19*wear +.15*seam;
      albedo *= mix(surface,1.,smoothstep(.15,.7,max(grad.x,grad.y)));
    }
    vec3 color = albedo*(hemi+day*vec3(1.12,1.01,.88));
    color += vec3(.05,.17,.24)*edge + vec3(1.,.88,.71)*spec*.83;
    if (tint.a>.5) {
      float signal = tint.a>8. ? .3+.7*smoothstep(.76,.96,sin(uTime*3.2+floor(local.y))) : 1.;
      color = albedo*tint.a*signal;
    }
    float air = 1.-exp(-.00265*d);
    color = mix(color,vec3(.041,.074,.131),air*.81);
    gl_FragColor = vec4(color,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

export function hullPaint(uniforms) {
  return new THREE.ShaderMaterial({
    uniforms, vertexColors:true, side:THREE.DoubleSide,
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
