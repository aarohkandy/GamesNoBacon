import * as THREE from 'three'
import type { World } from './world'
import { waterfrontSky } from './waterfrontSky'

const width = 88, depth = 148, scale = 6
const cols = width * scale, rows = depth * scale
const saturate = (v:number) => Math.max(0, Math.min(1, v))
const ease = (v:number) => v*v*(3-2*v)

function texture(pixels:Uint8Array, w:number, h:number) {
  const t = new THREE.DataTexture(pixels,w,h)
  t.generateMipmaps = true
  t.minFilter = THREE.LinearMipmapLinearFilter
  t.magFilter = THREE.LinearFilter
  t.needsUpdate = true
  return t
}

function grain() {
  let s = 714293
  return () => (s = Math.imul(s,1664525) + 1013904223 >>> 0) / 4294967296
}

/** Eight metres of dressed stone. R stores linear albedo, GB the signed
 * slopes of the surface in world X/Z and A the porosity. All four share the
 * same anisotropic mip chain, so the shallow bevels disappear in the distance. */
function slabs() {
  const n=512, pixels=new Uint8Array(n*n*4)
  const height=new Float32Array(n*n)
  const random=grain()
  const tones=Array.from({length:32},()=>random()*19-9.5)
  const flecks=Float32Array.from({length:128*128},random)
  function mottling(x:number,y:number,period:number) {
    const w=n/period, x0=Math.floor(x/period), y0=Math.floor(y/period)
    const x1=(x0+1)%w, y1=(y0+1)%w
    const a=ease(x/period-x0), b=ease(y/period-y0)
    const row=y0*128, next=y1*128
    return (flecks[row+x0]*(1-a)+flecks[row+x1]*a)*(1-b)+
      (flecks[next+x0]*(1-a)+flecks[next+x1]*a)*b-.5
  }
  const linear=Uint8Array.from({length:256},(_,i)=>
    Math.round(i<=10 ? i/12.92 : 255*((i/255+.055)/1.055)**2.4))
  for(let j=0;j<n;j++) {
    const row=j>>6, z=j%64
    const brushed=(random()-.5)*3
    for(let i=0;i<n;i++) {
      const u=(i+64*(row%2)+28)%n, x=u%128, tile=(u>>7)+4*row
      const joint=Math.min(x,z,127-x,63-z)
      const aggregate=random()-.5
      const stone=mottling(i,j,16)
      const grit=mottling(i,j,4)
      const patina=mottling(i,j,64)
      const bolt=(Math.abs(x-63.5)-57)**2+(Math.abs(z-31.5)-25)**2<2.3
      const chipped=joint<4 && grit+aggregate*.4<-.27
      const pitted=aggregate<-.485 || (grit<-.32 && aggregate<-.33)
      const tone=joint===0 ? -48 : joint===1 ? -8 : joint===2 ? 5 : 0
      const damage=bolt ? -53 : chipped ? -19 : pitted ? -24 : 0
      const value=145+tones[tile]+brushed+tone+damage+stone*17+grit*16+patina*14+aggregate*21
      const k=(i+j*n)*4
      pixels[k]=linear[Math.max(0,Math.round(value))]
      pixels[k+3]=joint===0 ? 12 : Math.round(128+aggregate*74+grit*62+stone*48)
      // Heights in millimetres, including a recessed and slightly chipped joint.
      height[i+j*n]=(joint===0 ? -5.2 : joint===1 ? -1.6 : 0)+
        (bolt ? -2.6 : chipped ? -1.6 : pitted ? -.82 : 0)+
        aggregate*.48+grit*1.34+stone*2.4+patina*4.6
    }
  }
  // Each texel spans 15.625 mm. V increases toward negative world Z.
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
    const k=(i+j*n)*4
    pixels[k+1]=128+Math.round((height[((i-1)&511)+j*n]-height[((i+1)&511)+j*n])*9)
    pixels[k+2]=128+Math.round((height[i+((j+1)&511)*n]-height[i+((j-1)&511)*n])*9)
  }
  const map=texture(pixels,n,n)
  map.wrapS=map.wrapT=THREE.RepeatWrapping
  map.repeat.set(width/8,depth/8)
  map.anisotropy=4
  return map
}

/** A low-resolution, non-repeating material survey in world coordinates.
 * R = ground visibility, G = dampness, B = masonry height, A = lamp radiance.
 * It is baked once, so adding a contact shadow never adds a draw call. */
function survey(w:World) {
  const random=grain()
  const noise=Float32Array.from({length:256*256},random)
  const sample=(x:number,z:number)=>{
    const i=Math.floor(x),j=Math.floor(z)
    const a=ease(x-i),b=ease(z-j)
    const left=i&255,right=(i+1)&255,near=(j&255)*256,far=((j+1)&255)*256
    return (noise[left+near]*(1-a)+noise[right+near]*a)*(1-b)+
      (noise[left+far]*(1-a)+noise[right+far]*a)*b
  }
  const field=new Uint8Array(cols*rows*4)
  for(let j=0;j<rows;j++){
    const z=48-(j+.5)/scale
    for(let i=0;i<cols;i++){
      const x=(i+.5)/scale-44
      const k=(j*cols+i)*4
      const road=Math.min(Math.abs(x),Math.abs(x+34))
      const gutter=saturate(1-Math.abs(road-2.85)/.94)
      const runoff=saturate(1-Math.abs(x+43.5)/4)
      const worn=saturate(1-Math.abs(road-1.2)/.41)
      const rail=saturate(1-Math.abs(road-3.43)/.24)
      // Runoff spreads along drain channels and pools in shallow dips.
      const low=sample(x*.24+8,z*.31+16)
      const rain=sample(x*.73+17,z*1.16+2)
      const ripples=sample(x*1.51,z*3.2)
      const depression=saturate(1-((x+.9)/2.15)**2-((z-21.6)/1.55)**2)
      const rainLevel=.51*low+.3*rain+.15*ripples+.04*random()
      const wet=rainLevel+gutter*.16+runoff*.1+depression*.31-worn*.04
      field[k]=Math.round((.89+.11*low-.06*worn-.055*gutter-.17*rail)*255)
      field[k+1]=Math.round(255*saturate(wet))
    }
  }

  for(const b of w.solids) {
    if(b.bottom>.36||b.top<.22)continue
    const wide=Math.max(b.width,b.depth)>3
    const radius=wide ? 2.5 : 1.2
    const power=wide ? .57 : .39
    const x0=Math.max(0,Math.floor((b.x+44-b.width/2-radius)*scale))
    const x1=Math.min(cols,Math.ceil((b.x+44+b.width/2+radius)*scale))
    const z0=Math.max(0,Math.floor((48-b.z-b.depth/2-radius)*scale))
    const z1=Math.min(rows,Math.ceil((48-b.z+b.depth/2+radius)*scale))
    for(let j=z0;j<z1;j++){
      const dz=Math.max(0,Math.abs(48-(j+.5)/scale-b.z)-b.depth/2)
      for(let i=x0;i<x1;i++) {
        const dx=Math.max(0,Math.abs((i+.5)/scale-44-b.x)-b.width/2)
        const d=Math.sqrt(dx*dx+dz*dz)
        const k=(j*cols+i)*4
        const falloff=saturate(1-d/radius)
        // Narrow contact occlusion and a broader soft penumbra, offset
        // away from the low sun. Both remain present with shadows off.
        const contact=saturate(1-d/.29)
        const shadeX=Math.max(0,Math.abs((i+.5)/scale-44-b.x-.29)-b.width/2)
        const shadeZ=Math.max(0,Math.abs(48-(j+.5)/scale-b.z-.34)-b.depth/2)
        const shade=saturate(1-(shadeX*shadeX+shadeZ*shadeZ)/(.48*radius*radius))
        const occlusion=power*falloff**3+.13*contact*contact+.11*shade
        field[k]=Math.min(field[k],Math.round(255*(1-occlusion)))
        if(d<.14&&b.top>=2.8)field[k+2]=Math.max(field[k+2],Math.min(255,Math.round(b.top*12)))
      }
    }
  }

  // Project the bright street bulbs onto a common plane. The fragment shader
  // intersects each reflected eye ray with this plane, independent of yaw.
  w.static.traverse(obj=>{
    if(!(obj instanceof THREE.Mesh) || !(obj.material instanceof THREE.MeshBasicMaterial))return
    const {x,y,z}=obj.position
    if(y<4.48||y>5.14||obj.material.color.getHex()!==0xffd58e)return
    const u=(x+44)*scale, v=(48-z)*scale
    const r=12
    for(let j=Math.max(0,Math.floor(v-r));j<Math.min(rows,v+r);j++){
      for(let i=Math.max(0,Math.floor(u-r));i<Math.min(cols,u+r);i++){
        const k=(j*cols+i)*4+3
        const rad=((i+.5-u)**2+(j+.5-v)**2)/(scale*scale)
        const halo=.73*Math.exp(-rad*5)+.27*Math.exp(-rad*.8)
        field[k]=Math.max(field[k],Math.round(halo*255))
      }
    }
  })
  return texture(field,cols,rows)
}

// Broad wet patches mirror the sunset and the nearby city's height field.
// Only wetted fragments sample the reflected lights. No extra render pass.
const surface = /* glsl */ `
  vec4 quay = texture2D(quayMap,vQuayUv);
  vec2 ground = vQuayUv * vec2(88.,-148.) + vec2(-44.,48.);
  vec2 relief = (diffuseColor.gb-vec2(128./255.))*.9;
  float grain = diffuseColor.a-.5;
  float rain = quay.g + grain*.23;
  float damp = smoothstep(.355,.725,rain);
  float pool = smoothstep(.66,.73,rain);
  float road = min(abs(ground.x),abs(ground.x+34.));
  float walk = smoothstep(3.36,3.61,road);
  vec3 stone = mix(vec3(.75,.912,1.077),vec3(1.055,1.018,.952),walk);
  diffuseColor.rgb = diffuseColor.r * stone * mix(vec3(1.),vec3(.48,.568,.665),damp)*quay.r;
  diffuseColor.a = 1.;
  roughnessFactor = clamp(mix(.86,.445,damp) + grain*.15 - pool*.208,.225,.96);
  vec3 quayNormal = normalize(vec3(relief.x,0.,relief.y)*(1.-pool*.79)+vec3(0.,1.,0.));
`
const reflection = /* glsl */ `
  if(damp>.035) {
    vec3 delta = vec3(ground.x,0.,ground.y)-cameraPosition;
    vec3 reflected = normalize(reflect(delta,quayNormal));
    float edge = clamp(1.-reflected.y,0.,1.);
    float fresnel = .087+.68*edge*edge*edge;
    vec2 slope = reflected.xz / max(.075,reflected.y) / vec2(88.,-148.);
    vec3 twilight = waterfrontSky(reflected);
    vec4 lamps = textureLod(quayMap,vQuayUv+slope*4.72,.75);
    float nearHeight = textureLod(quayMap,vQuayUv+slope*1.65,1.1).b;
    float roof = textureLod(quayMap,vQuayUv+slope*8.7,1.7).b;
    float skyline = max(smoothstep(.058,.127,nearHeight),
      max(smoothstep(.165,.29,lamps.b),smoothstep(.318,.53,roof)));
    vec3 city = mix(twilight,vec3(.031,.069,.085)+twilight*.045,skyline*.895);
    city += vec3(2.68,1.384,.454)*lamps.a;
    float coverage = (.22*damp+.74*pool)*quay.r;
    outgoingLight = mix(outgoingLight,city,coverage*fresnel);
  }
`

export function addPaving(w:World) {
  const map=slabs(), field=survey(w)
  const material=new THREE.MeshStandardMaterial({map,roughness:.85,metalness:.012})
  material.onBeforeCompile=shader=>{
    shader.uniforms.quayMap={value:field}
    shader.vertexShader='varying vec2 vQuayUv;\n'+shader.vertexShader.replace('#include <uv_vertex>',
      '#include <uv_vertex>\n vQuayUv = uv;')
    shader.fragmentShader=waterfrontSky+'varying vec2 vQuayUv;\nuniform sampler2D quayMap;\n'+shader.fragmentShader
      .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\n'+surface)
      .replace('#include <normal_fragment_maps>',
        '#include <normal_fragment_maps>\nnormal = normalize(mat3(viewMatrix)*quayNormal);')
      .replace('#include <opaque_fragment>',reflection+'\n#include <opaque_fragment>')
  }
  material.addEventListener('dispose',()=>{map.dispose();field.dispose()})
  const mesh=new THREE.Mesh(new THREE.PlaneGeometry(width,depth),material)
  mesh.name='Meridian / rain-swept paving'
  mesh.rotation.x=-Math.PI/2
  mesh.position.z=-26
  mesh.receiveShadow=true
  w.scene.add(mesh)
  return mesh
}
