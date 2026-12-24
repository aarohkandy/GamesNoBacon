import * as T from 'three'
import { boxes } from '../shared/ridge.js'
import { buildHorizon } from './citysky-horizon.js'
import { lamps } from './blackout-light.js'
import { deckGlints, deckTints } from './deck-surface.js'
import { lampColor } from './blackout-light.js'

// One stationary, tileable noise field feeds the independently advected cloud
// layers and the rain curtains. Data textures keep the entire scene offline.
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

function buildClouds(scene,uniforms) {
  const shader = new T.ShaderMaterial({
    uniforms,side:T.BackSide,depthWrite:false,
    vertexShader:`
      varying vec3 ray;
      void main(){
        ray=position;
        vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*ray,1.);
        gl_Position=p.xyww;
      }
    `,
    fragmentShader:`
      varying vec3 ray;
      uniform sampler2D field;
      uniform float time;
      uniform float flash;
      vec2 valueNoise(vec2 uv) {
        vec2 f=fract(uv);
        vec2 p=floor(uv)+f*f*(3.-2.*f)+.5;
        return texture2D(field,p/256.).rg;
      }
      vec2 shape(vec2 x){
        const mat2 turn=mat2(1.76,1.02,-1.02,1.76);
        vec2 r=valueNoise(x)*.5;
        x=turn*x;
        r+=valueNoise(x)*.27;
        x=turn*x;
        r+=valueNoise(x)*.145;
        x=turn*x;
        r+=valueNoise(x)*.072;
        x=turn*x;
        r+=valueNoise(x)*.036;
        return r;
      }
      void main(){
        vec3 d=normalize(ray);
        float v=max(0.,d.y);
        vec3 focus=normalize(vec3(-.35,.36,-.84));
        float scatter=max(0.,dot(d,focus));
        float rim=pow(scatter,7.);
        float high=smoothstep(.03,1.,v);
        vec3 shade=mix(vec3(.030,.045,.072),vec3(.006,.010,.022),high);
        vec2 wind=vec2(.050,.008)*time;
        vec2 plane=vec2(2.,3.3)*d.xz/(.135+v);
        vec2 vapor=shape(plane-wind);
        vec2 body=shape(plane*2.08-wind*2.9+vapor*2.4);
        float thickness=clamp(vapor.x*.8+body.y*.51+body.x*.12-.18,0.,1.);
        float coverage=smoothstep(.24,.68,thickness);
        float edges=1.-smoothstep(.04,.30,abs(thickness-.43));
        float storm=pow(max(dot(d,normalize(vec3(.27,.43,-.97))),0.),7.);
        float bloom=pow(scatter,70.);
        vec3 sky=shade+vec3(.07,.095,.14)*rim+vec3(.09,.10,.13)*bloom;
        vec3 cloud=mix(vec3(.066,.092,.135),vec3(.009,.014,.030),thickness);
        cloud*=.49+.73*body.x;
        cloud+=edges*vec3(.083,.109,.155)*rim;
        cloud+=vec3(.42,.53,.70)*storm*flash*(body.y+.2);
        vec3 color=mix(sky,cloud,coverage*.9);
        vec3 glow=vec3(.010,.018,.030)*pow(max(dot(d,normalize(vec3(.5,.17,.75))),0.),12.);
        color+=glow+vec3(.030,.014,.006)*pow(max(dot(d,normalize(vec3(-1.,.08,.1))),0.),9.);
        float lowMist=1.-smoothstep(.025,.44,v);
        color=mix(color,vec3(.036,.050,.078)+vec3(.02,.028,.04)*rim,.8*lowMist);
        color+=vec3(.058,.075,.12)*flash;
        gl_FragColor=vec4(color*.62,1.); // blackout: only the overcast is left to see by
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  })
  const sky=new T.Mesh(new T.BoxGeometry(2,2,2),shader)
  sky.name='Rain District / cold front'
  sky.frustumCulled=false
  sky.renderOrder=8
  scene.add(sky)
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

// Low industrial cloud beds behind the foreground. The field is advected in
// world space so the steam does not slide across windows when the camera turns.
function buildMist(scene,uniforms) {
  const material=new T.ShaderMaterial({
    uniforms,side:T.BackSide,transparent:true,depthWrite:false,
    vertexShader:`
      varying vec3 wp;
      void main(){
        wp=(modelMatrix*vec4(position,1.)).xyz;
        gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);
      }`,
    fragmentShader:`
      varying vec3 wp;
      uniform sampler2D field;
      uniform float time;
      uniform float flash;
      void main(){
        vec2 q=vec2(wp.x*.44+wp.z*.35,wp.y*1.27)-vec2(time*.59,time*.045);
        float a=texture2D(field,(q*.43+.5)/256.).r;
        float b=texture2D(field,(q*1.3+.5)/256.).g;
        float mist=smoothstep(.28,.78,.73*a+.27*b);
        float edge=smoothstep(0.,7.,wp.y+2.)*(1.-smoothstep(11.,36.,wp.y));
        gl_FragColor=vec4(.07,.095,.14,.16*edge*mist*(1.+.53*flash));
      }`,
  })
  const bank=new T.Mesh(new T.CylinderGeometry(58,57,40,72,1,true),material)
  bank.name='Rain District / low stratus'
  bank.position.y=17.8
  bank.renderOrder=9
  scene.add(bank)
}

export function buildCitySky(scene,quality) {
  let seed=0x42af187
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  const uniforms={time:{value:0},field:{value:cloudMap(random)},flash:{value:0}}
  buildClouds(scene,uniforms)
  buildHorizon(scene,quality,random,uniforms.flash)
  const rain=buildRain(scene,uniforms,quality,random)
  buildMist(scene,uniforms)
  return (time,camera,reduced=false)=>{
    rain(reduced,camera)
    uniforms.time.value=time
    const phase=time%38.4
    const burst=(start,width)=>Math.max(0,1-Math.abs(phase-start)/width)**2
    uniforms.flash.value=burst(9,.25)*.72+burst(9.43,.52)+burst(30.2,.33)*.61
  }
}
