import * as T from 'three'
import { boxes } from '../shared/ridge.js'
import { buildHorizon } from './citysky-horizon.js'
import { skyUniforms } from './place-sky.js'
import { lamps } from './blackout-light.js'
import { deckGlints, deckTints } from './deck-surface.js'
import { lampColor } from './blackout-light.js'

// One stationary, tileable noise field. Data textures keep the entire scene offline.
function cloudMap(random) {
  const data=new Uint8Array(256*256*2)
  for(let i=0;i<data.length;i++)data[i]=random()*256
  const tex=new T.DataTexture(data,256,256,T.RGFormat)
  tex.wrapS=tex.wrapT=T.RepeatWrapping
  tex.magFilter=T.LinearFilter
  tex.minFilter=T.LinearMipmapLinearFilter
  tex.generateMipmaps=true
  tex.needsUpdate=true
  return tex
}

// Rasterize only the collision roofs. Below the monorail or the station
// galleries the downpour remains visible outside, never through the ceiling.
function shelterMap() {
  const size=256
  const data=new Uint8Array(size*size)
  for(const b of boxes) {
    if(b.h+b.y<.4)continue
    const u0=Math.max(0,Math.floor((b.x-b.w/2+40)*size/80))
    const v0=Math.max(0,Math.floor((b.z-b.d/2+40)*size/80))
    const u1=Math.min(size,Math.ceil((b.x+b.w/2+40)*size/80))
    const v1=Math.min(size,Math.ceil((b.z+b.d/2+40)*size/80))
    for(let j=v0;j<v1;j++)for(let i=u0;i<u1;i++){
      const index=i+j*size
      data[index]=Math.max(data[index],Math.ceil((b.y+b.h)*10))
    }
  }
  const tex=new T.DataTexture(data,size,size,T.RedFormat)
  tex.needsUpdate=true
  return tex
}

function buildRain(scene,uniforms,quality,random) {
  const n=quality==='high'?7100:quality==='low'?1550:4150
  const positions=new Float32Array(n*12), seeds=new Float32Array(n*16)
  const indices=new Uint16Array(n*6)
  for(let i=0;i<n;i++){
    const seed=[random(),random(),random(),random()]
    for(let j=0;j<4;j++){
      positions.set([j===0||j===3?-1:1,j<2?0:1,0],i*12+j*3)
      seeds.set(seed,i*16+j*4)
    }
    const k=i*4
    indices.set([k,k+1,k+2,k,k+2,k+3],i*6)
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.BufferAttribute(positions,3))
  geometry.setAttribute('rainSeed',new T.BufferAttribute(seeds,4))
  geometry.setIndex(new T.BufferAttribute(indices,1))
  const lampAt=Array.from({length:4},()=>new T.Vector4())
  const rain=new T.Mesh(geometry,new T.ShaderMaterial({
    uniforms:{...uniforms,shelter:{value:shelterMap()},lampAt:{value:lampAt}},transparent:true,
    blending:T.AdditiveBlending,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,
    vertexShader:`
      uniform float time;
      uniform sampler2D shelter;
      uniform vec4 lampAt[4];
      attribute vec4 rainSeed;
      varying float warmth;
      varying float intensity;
      varying vec2 uvDrop;
      void main(){
        float speed=12.+rainSeed.w*8.;
        vec2 xz=rainSeed.xz*40.+vec2(1.95,-.83)*time;
        xz=mod(xz-cameraPosition.xz+20.,40.)-20.+cameraPosition.xz;
        float y=mod(rainSeed.y*23.-speed*time,23.);
        vec3 p=vec3(xz.x,y,xz.y);
        float roof=texture2D(shelter,xz/80.+.5).r*25.5;
        vec3 hit=p-cameraPosition;
        float dist=length(hit);
        intensity=smoothstep(1.15,3.3,dist)*(1.-smoothstep(14.,20.,dist))
                  *smoothstep(roof,roof+.33,y)*(.07+.19*rainSeed.w);
        // Rain is seen by the lamp behind or beside it: distance from each lamp to the sight line.
        vec3 sight=hit/dist;
        float glow=0.;
        for(int k=0;k<4;k++){
          vec3 to=lampAt[k].xyz-cameraPosition;
          vec3 miss=to-sight*max(dot(to,sight),dist*.7);
          glow+=lampAt[k].w/(1.+dot(miss,miss)*.45);
        }
        warmth=min(glow,1.);
        intensity*=.08+.75*warmth;
        vec3 velocity=vec3(1.95,-speed,-.83);
        vec3 side=vec3(viewMatrix[0].x,viewMatrix[1].x,viewMatrix[2].x);
        float width=clamp(.00078*dist,.006,.026);
        p+=side*width*position.x+velocity*(.022+.012*rainSeed.x)*position.y;
        uvDrop=position.xy;
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }
    `,
    fragmentShader:`
      varying float warmth;
      varying float intensity;
      varying vec2 uvDrop;
      void main() {
        // Multisampled edges extrapolate the quad: without the clamp a streak subtracts light.
        float k=clamp(1.-abs(uvDrop.x),0.,1.)*sin(3.14159*clamp(uvDrop.y,0.,1.));
        gl_FragColor=vec4(mix(vec3(.47,.71,.90),vec3(1.,.78,.52),warmth),max(intensity*k,0.));
      }
    `,
  }))
  rain.name='Rain District / windblown rain'
  // The streak field follows the real camera. A mirrored pass would draw
  // a second, unrelated shower around the reflection camera.
  rain.userData.skipDeckReflection=true
  rain.frustumCulled=false
  rain.renderOrder=13
  scene.add(rain)
  const sparseCount=6*Math.max(450,Math.ceil(n*.25))
  geometry.setDrawRange(0,indices.length)
  const ahead=new T.Vector3()
  // A streak belongs to a lamp the eye can see: no tall wall may stand between them.
  const walls=boxes.filter(b=>b.h>2.6&&!b.y)
  const seen=(ax,az,bx,bz)=>{
    const short=1-.5/Math.hypot(bx-ax,bz-az),dx=(bx-ax)*short,dz=(bz-az)*short
    return !walls.some(b=>{
      let from=0,to=1
      for(const [o,v,c,half] of [[ax,dx,b.x,b.w/2],[az,dz,b.z,b.d/2]]){
        if(Math.abs(v)<1e-6){if(Math.abs(o-c)>half)return false;continue}
        const p=(c-half-o)/v,q=(c+half-o)/v
        from=Math.max(from,Math.min(p,q));to=Math.min(to,Math.max(p,q))
      }
      return from<to
    })
  }
  return (reduced,camera)=>{
    if(camera){
      const {x,y,z}=camera.position
      const near=lamps.filter(l=>l.lit&&l.fixture).map(l=>({d:(l.x-x)**2+(l.y-y)**2+(l.z-z)**2,l})).sort((a,b)=>a.d-b.d)
      lampAt.forEach((v,i)=>{const l=near[i]?.l;if(l)v.set(l.x,l.y,l.z,l.power);else v.w=0})
      // The road shows the way: streaks from lit lamps well ahead, faded in past the near ones.
      camera.getWorldDirection(ahead)
      const far=near.filter(({d,l})=>d>49&&d<900&&(l.x-x)*ahead.x+(l.z-z)*ahead.z>Math.sqrt(d)*.5&&seen(x,z,l.x,l.z))
      deckGlints.value.forEach((v,i)=>{const e=far[i];if(e)v.set(e.l.x,e.l.y,e.l.z,e.l.power*Math.min(1,(Math.sqrt(e.d)-7)/4));else v.w=0})
      far.slice(0,6).forEach(({l},i)=>{const c=lampColor(l),top=Math.max(c.r,c.g,c.b,1e-3);deckTints.value[i].set(c.r/top,c.g/top,c.b/top)})
    }
    // Each random seed already has a uniform distribution. Selecting a prefix
    // lets retained drops stay on their exact trajectories during a change.
    const count=reduced?sparseCount:indices.length
    if(geometry.drawRange.count!==count)geometry.setDrawRange(0,count)
  }
}

export function buildCitySky(scene,quality) {
  let seed=0x42af187
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  const uniforms={time:{value:0},field:{value:cloudMap(random)},flash:{value:0}}
  buildHorizon(scene,quality,random,uniforms.flash)
  const rain=buildRain(scene,uniforms,quality,random)
  return (time,camera,reduced=false)=>{
    rain(reduced,camera)
    uniforms.time.value=time
    const phase=time%38.4
    const burst=(start,width)=>Math.max(0,1-Math.abs(phase-start)/width)**2
    uniforms.flash.value=burst(9,.25)*.72+burst(9.43,.52)+burst(30.2,.33)*.61
    // The same lightning in the sky (place-sky.js).
    if(uniforms.flash.value>0)skyUniforms.flash.value=Math.max(skyUniforms.flash.value,uniforms.flash.value*.5)
  }
}
