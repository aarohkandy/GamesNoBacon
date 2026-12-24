import * as THREE from 'three'
import { textured } from './blackout-textures.js'
import { lampLit } from './blackout-light.js'

function dataImage(data,size,name,tile=false) {
  const t = new THREE.DataTexture(data,size,size)
  t.name=name
  t.generateMipmaps=true
  t.magFilter=THREE.LinearFilter
  t.minFilter=THREE.LinearMipmapLinearFilter
  if(tile) t.wrapS=t.wrapT=THREE.RepeatWrapping
  t.anisotropy=tile?4:2
  t.needsUpdate=true
  return t
}

const clamp = v => Math.min(Math.max(0,v),1)
const curve = x => x*x*(3-2*x)
export function deckFields(arena, city) {
  let seed=city?27553:411127
  const rand=()=>(seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296
  const tile=256, grain=new Uint8Array(tile*tile*4), noise=Float32Array.from({length:tile*tile},rand)
  const sample = (x,y) => noise[(x&255)+((y&255)<<8)]
  function smooth(x,y) {
    const i=Math.floor(x),j=Math.floor(y),a=curve(x-i),b=curve(y-j)
    return (sample(i,j)*(1-a)+sample(i+1,j)*a)*(1-b)+(sample(i,j+1)*(1-a)+sample(i+1,j+1)*a)*b
  }
  // Microfacet slopes, local stone/metal roughness, and aggregate value.
  for(let j=0;j<tile;j++){
    const band=rand()-.5
    for(let i=0;i<tile;i++) {
      const k=(i+j*tile)*4
      const a=sample(i,j),gx=sample(i-1,j)-sample(i+1,j),gz=sample(i,j-1)-sample(i,j+1)
      const grit=smooth(i/4,j/4)
      grain[k]=128+80*gx
      grain[k+1]=128+73*gz+(city?0:band*39)
      grain[k+2]=255*(a*.42+grit*.58)
      grain[k+3]=Math.round(255*clamp(.48*a+.36*grit+.16*(city?smooth(i/8,j/8):band+.5)))
    }
  }

  const n=512, survey=new Uint8Array(n*n*4), scale=n/74
  for(let j=0;j<n;j++){
    const z=37-(j+.5)/scale
    for(let i=0;i<n;i++){
      const x=(i+.5)/scale-37, k=(j*n+i)*4
      const a=smooth(x*.25,z*.29), b=smooth(x*.78,z*.9), c=smooth(x*1.8,z*2.54)
      const groove=city?Math.min(Math.abs(Math.abs(x+3)-1.18),Math.abs(Math.abs(z-27)-1.45)):
        Math.abs(Math.abs(x)-2.82)
      const rut=clamp(1-groove/.45)
      const apron=clamp(1-((x-(city?-3:0))/6)**2-((z-24)/4.5)**2)
      survey[k]=255
      survey[k+1]=255*clamp(.46*a+.24*b+.19*c+.11*rand()+rut*.1+(city?.14:.07)+apron*(city?.15:.115))
      survey[k+2]=255*clamp(.45*b+.39*c+.16*a)
      survey[k+3]=255*clamp(.9+(.5-a)*.09-rut*.09)
    }
  }
  // Bake a two-scale contact term and a soft penumbra under canopies.
  for(const b of arena.boxes) {
    const hanging=b.y>0
    const radius=hanging?1.4:b.h>3?2.1:1.03
    const left=Math.max(0,Math.floor((37+b.x-b.w/2-radius)*scale))
    const right=Math.min(n,Math.ceil((37+b.x+b.w/2+radius)*scale))
    const top=Math.max(0,Math.floor((37-b.z-b.d/2-radius)*scale))
    const bottom=Math.min(n,Math.ceil((37-b.z+b.d/2+radius)*scale))
    for(let j=top;j<bottom;j++){
      const dz=Math.max(0,Math.abs(37-(j+.5)/scale-b.z)-b.d/2)
      for(let i=left;i<right;i++){
        const dx=Math.max(0,Math.abs((i+.5)/scale-37-b.x)-b.w/2)
        const d=Math.sqrt(dx*dx+dz*dz), k=(j*n+i)*4
        const soft=clamp(1-d/radius)
        const shade=hanging?.23*curve(soft):.45*soft*soft+.32*clamp(1-d/.41)**2
        survey[k]=Math.min(survey[k],Math.round(255*(1-shade)))
        if(hanging)survey[k+1]=Math.max(0,survey[k+1]-15*soft)
      }
    }
  }
  return {
    micro:dataImage(grain,tile,'Deck / brushed normal and roughness',true),
    survey:dataImage(survey,n,'Deck / ambient contact and accumulated rain')
  }
}

const vary = /* glsl */`
varying vec4 deckClip;
varying vec2 deckUV;
`
const materialMask = /* glsl */`
  vec2 floorXZ = (deckUV - .5) * vec2(74.,-74.);
  vec2 localUV = (floorXZ - deckOrigin) * vec2(.125,-.125) + .5;
  vec4 stencil = texture2D(deckStencil,localUV);
  float inPatch = step(max(abs(localUV.x-.5),abs(localUV.y-.5)),.5);
  diffuseColor.rgb = mix(diffuseColor.rgb,stencil.rgb,stencil.a*inPatch);
  vec4 patina = texture2D(deckSurvey,deckUV);
  vec4 fine = texture2D(deckMicro,deckUV*29.0);
  vec4 worn = texture2D(deckMicro,deckUV*vec2(6.5,10.1)+.16);
  vec4 aggregate = texture2D(deckMicro,deckUV*vec2(73.2,62.4));
  float rainfall = patina.g + .24*(worn.a-.5) + .14*(fine.a-.5) + .08*(aggregate.a-.5);
  float soaked = smoothstep(.34,.74,rainfall);
  float puddle = smoothstep(.603,.697,rainfall);
  float paint = smoothstep(.19,.52,max(diffuseColor.g,diffuseColor.r));
  float chip = smoothstep(.65,.82,.5*fine.a+.32*worn.a+.18*patina.b);
  diffuseColor.rgb *= 1.0-.72*chip*paint;
  diffuseColor.rgb *= patina.r*patina.a*mix(.81,1.18,patina.b);
  diffuseColor.rgb *= mix(.52,1.48,fine.a)*mix(.67,1.33,aggregate.a)*(1.-.34*soaked+.085*paint);
  // Signed bevels and flush countersunk fasteners follow the four-by-three
  // metre panel pattern, retaining relief well inside the atlas texel size.
  vec2 seamTilt=vec2(0.);
  if (deckCarrier>.5) {
    vec2 plate = mod(floorXZ,vec2(4.,3.))-vec2(2.,1.5);
    vec2 borderDistance = vec2(2.,1.5)-abs(plate);
    float gap=min(borderDistance.x,borderDistance.y);
    float aa=max(.002,fwidth(gap)*.56);
    float seam=1.-smoothstep(.023-aa,.023+aa,gap);
    float bevel=1.-smoothstep(.0,.016+aa,abs(gap-.049));
    vec2 fastener = abs(plate)-vec2(1.79,1.28);
    float r = length(fastener);
    float rim=1.-smoothstep(.002,.009+aa,abs(r-.042));
    float core=1.-smoothstep(.016-aa,.016+aa,r);
    float nearFade = 1.-smoothstep(.024,.058,aa);
    vec2 side=borderDistance.x<borderDistance.y ? vec2(sign(plate.x),0.) : vec2(0.,sign(plate.y));
    seamTilt=nearFade*(.32*side*bevel-.23*sign(plate)*fastener*rim/max(.01,r));
    diffuseColor.rgb *= 1.+nearFade*(.46*bevel-.67*seam+.64*rim-.71*core);
    puddle *= 1.-nearFade*.72*max(seam,rim);
  }
  float sheen=0.;
  vec2 settBump=vec2(0.);
  roughnessFactor = mix(.82,.32,soaked) + .12*(fine.b-.5) -.115*puddle + paint*.12;
  vec2 ripple = (fine.rg-.5)*.39 + (worn.rg-.5)*.6;
  float wave = .011*sin(deckTime*2.9+deckUV.x*980.+deckUV.y*1670.)*puddle;
  vec2 bumps = ripple*mix(.44,.08,soaked) + wave + seamTilt + (aggregate.rg-.5)*mix(.16,.045,puddle);
`
// Blackout: granite setts with real height. The scan's height (red of its roughness map) shifts the stones
// against the eye, holds dirt in the joints and lets rainwater stand only in the low places.
// The Needle Lane view (deckSoft 0) keeps the surface the look team traced it with.
const setts = /* glsl */`
  float paintMask = smoothstep(.16,.36,max(diffuseColor.r,diffuseColor.g)) * smoothstep(.2,.75,worn.a+.3*fine.a);
  float wide = texture2D(deckMicro,deckUV*3.1+.4).a;
  if(deckSoft<.5){
    vec2 settUV = floorXZ/1.9;
    vec3 sett = texture2D(settColor,settUV).rgb;
    puddle = smoothstep(.585,.71,rainfall);
    diffuseColor.rgb = sett*mix(.13,.34,wide)*mix(1.,.5,soaked)*(1.-.7*puddle)*patina.r;
    diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.17,.15,.10)*(.4+2.2*sett.g),paintMask*.45*(1.-puddle));
    roughnessFactor = mix(texture2D(settRough,settUV).g*.72,.06,clamp(soaked*.45+puddle,0.,1.));
    settBump = texture2D(settNormal,settUV).rg*2.-1.;
    bumps = vec2(settBump.x,-settBump.y)*mix(.75,.04,puddle) + wave + (aggregate.rg-.5)*.05*(1.-puddle);
    sheen = .06+soaked*.49+puddle*.43;
  } else {
    vec3 toEye = cameraPosition - vec3(floorXZ.x,0.,floorXZ.y);
    vec2 lean = toEye.xz/max(toEye.y,.45);
    float high = texture2D(settRough,floorXZ/1.9).r;
    // Parallax: the joints lie 5 cm under the crowns.
    vec2 at = floorXZ - lean*(1.-high)*.048;
    vec2 settUV = at/1.9;
    vec3 sett = texture2D(settColor,settUV).rgb;
    vec3 heightRough = texture2D(settRough,settUV).rgb;
    high = heightRough.r;
    // Where water gathers: the low ground of the street, in the ruts and against the kerbs.
    float level = smoothstep(.45,.72,rainfall+.2*(wide-.5))*.86;
    puddle = smoothstep(-.015,.05,level-high);
    float joint = 1.-smoothstep(.18,.46,high);
    float filled = joint*soaked;
    float edge = smoothstep(-.2,-.01,level-high)*(1.-puddle);      // the dark damp rim round a puddle
    vec3 stone = sett*sett*.9 + sett*.12;                          // the stones differ: keep their own colour
    stone = mix(vec3(dot(stone,vec3(.21,.72,.07))),stone,.6);
    stone *= mix(.55,1.05,wide)*mix(.82,1.12,worn.a);
    vec3 mud = vec3(.030,.022,.014)*(.6+1.4*aggregate.a);
    stone = mix(stone,mud,joint*.85);
    // Grit and leaf litter caught in the joints and against the high stones.
    float litter = smoothstep(.66,.8,aggregate.a*.6+fine.a*.45)*(1.-smoothstep(.45,.8,high))*(1.-puddle);
    stone = mix(stone,vec3(.075,.043,.016)*(.5+fine.a),litter*.75);
    stone = mix(stone,vec3(.17,.15,.10)*(.4+2.2*sett.g),paintMask*.4*smoothstep(.45,.75,high));
    stone *= mix(1.,.6,max(soaked*.7,edge));
    diffuseColor.rgb = stone*(1.-.6*puddle)*patina.r;
    roughnessFactor = clamp(heightRough.g*mix(1.05,.7,soaked)-.1*edge,.34,1.);
    roughnessFactor = mix(roughnessFactor,.2,filled);
    roughnessFactor = mix(roughnessFactor,.1,puddle);
    settBump = texture2D(settNormal,settUV).rg*2.-1.;
    bumps = settBump*(1.25*(1.-puddle)) + (ripple*.02+wave)*puddle + (aggregate.rg-.5)*.12*(1.-puddle);
    // Crowns polished by feet and wet catch a little of the street; standing water catches all of it.
    sheen = .015 + .16*soaked*smoothstep(.55,.95,high) + .3*filled + .2*edge + .9*puddle;
  }
`
// The ship: welds, rivet rows and dents of the steel underfoot, at the walls' own true size.
const plates = /* glsl */`
  vec2 dent = texture2D(deckPlate,floorXZ/3.1+vec2(.13,.41)).rg*2.-1.;
  bumps += dent*.65*(1.-.8*puddle);
`
const wetLight = /* glsl */`
  if(deckBlend>0. && deckClip.w>.05){
    vec2 st = .5+.5*deckClip.xy/deckClip.w;
    vec2 margin=min(st,1.-st);
    float border=smoothstep(.0,.04,min(margin.x,margin.y));
    float grazing=1.-clamp(dot(normalize(vViewPosition),normal),.0,1.);
    float fresnel=.12+.77*pow(grazing,3.1);
    vec2 smear=(ripple+wave)*vec2(.017,.051)*mix(1.6,.54,puddle);
    float spread=clamp(.09+roughnessFactor*2.92-puddle*.24,0.,3.6);
    vec3 reflection=textureLod(deckMirror,clamp(st+smear,vec2(.002),vec2(.998)),spread).rgb;
    if(deckSoft>.5){
      // Wet stone is never a mirror: the picture in it is soft, broken and drawn out towards the eye.
      smear*=2.6;
      float soft=spread+1.7+roughnessFactor*2.-puddle*.5;
      reflection=vec3(0.);
      for(int i=0;i<5;i++) reflection+=textureLod(deckMirror,clamp(st+smear+vec2(0.,float(i-2)*(.011+.02*(1.-puddle))),vec2(.002),vec2(.998)),soft).rgb;
      reflection*=.2;
    }
    float wet=(deckCarrier>.5 ? .06+soaked*.49+puddle*.43 : sheen)*(1.-paint*.42);
    float factor=wet*border*fresnel*patina.r;
    factor=max(factor,puddle*(1.-deckCarrier)*border*(.14+.62*grazing*grazing)*patina.r); // standing water mirrors
    factor*=1.-.3*deckSoft;
    outgoingLight=mix(outgoingLight,reflection,factor);
  }
`

// Lamps further down the street, set each frame by citysky.js: x, y, z, strength.
export const deckGlints = { value: Array.from({length: 6}, () => new THREE.Vector4()) }
export const deckTints = { value: Array.from({length: 6}, () => new THREE.Vector3(1, .5, .19)) }
// 1: blurred, broken reflections. 0 where the Needle Lane view is being rebuilt elsewhere and stays as it was.
export const deckSoft = { value: 1 }
// Each lays a warm streak on the wet road, where its mirror image would be seen from the eye. No light is added.
const glints = /* glsl */`
  {
    float glint=0.;
    vec3 hue=vec3(0.);
    for(int i=0;i<6;i++){
      vec4 l=deckGlints[i];
      if(l.w<=0.) continue;
      vec2 way=l.xz-cameraPosition.xz;
      float reach=max(length(way),.001);
      way/=reach;
      vec2 rel=floorXZ-mix(cameraPosition.xz,l.xz,cameraPosition.y/(cameraPosition.y+l.y))+ripple*.3+settBump*.22;
      float along=dot(rel,way)/(.45+reach*.085), across=dot(rel,vec2(-way.y,way.x))/(.055+reach*.006);
      float lay=l.w*exp(-along*along-across*across);
      glint+=lay;
      hue+=lay*mix(vec3(1.,.5,.19),deckTints[i],deckSoft);
    }
    // The joints between the stones break it up.
    float stones=1.-.85*smoothstep(.12,.5,length(settBump))*(1.-puddle);
    outgoingLight+=hue/max(glint,1e-4)*min(glint,1.)*(deckSoft<.5?.19:.14)*stones*(.12+.88*max(puddle,soaked*(deckSoft<.5?.55:.3)))*(.3+1.4*aggregate.a);
  }
`

export function wetMaterial({atlas,stencil,center}, fields, city) {
  const material = new THREE.MeshStandardMaterial({
    map:atlas, roughness: .7, metalness: city ? .064 : .35
  })
  const uniforms = {
    deckSurvey:{ value:fields.survey }, deckMicro:{ value:fields.micro },
    deckStencil:{value:stencil}, deckOrigin:{value:new THREE.Vector2(...center)},
    deckCarrier:{value:city?0:1},
    deckMirror:{ value:null }, deckProject:{ value:new THREE.Matrix4() },
    deckBlend:{ value:0 }, deckTime:{ value:0 }
  }
  uniforms.deckSoft=deckSoft
  if(city){
    const scan=textured('cobble')
    uniforms.deckGlints=deckGlints
    uniforms.deckTints=deckTints
    Object.assign(uniforms,{settColor:{value:scan.map},settNormal:{value:scan.normalMap},settRough:{value:scan.roughnessMap}})
  }
  else uniforms.deckPlate={value:textured('iron').normalMap}
  material.onBeforeCompile = program => {
    Object.assign(program.uniforms,uniforms)
    program.vertexShader = vary+'uniform mat4 deckProject;\n'+program.vertexShader
      .replace('#include <project_vertex>',`
        #include <project_vertex>
        deckUV=uv;
        deckClip=deckProject*modelMatrix*vec4(transformed,1.);
      `)
    program.fragmentShader = vary+`
      uniform sampler2D deckSurvey,deckMicro,deckMirror,deckStencil;
      uniform vec2 deckOrigin;
      uniform float deckCarrier;
      uniform float deckBlend,deckTime,deckSoft;
    `+(city?'uniform sampler2D settColor,settNormal,settRough;\nuniform vec4 deckGlints[6];\nuniform vec3 deckTints[6];\n':'uniform sampler2D deckPlate;\n')+program.fragmentShader.replace('#include <roughnessmap_fragment>',
      '#include <roughnessmap_fragment>\n'+materialMask+(city?setts:plates))
      .replace('#include <normal_fragment_maps>',`
        #include <normal_fragment_maps>
        normal=normalize(normal + mat3(viewMatrix)*vec3(bumps.x,0.,bumps.y));
      `)
      .replace('#include <opaque_fragment>',wetLight+(city?glints:'')+'\n#include <opaque_fragment>')
  }
  material.addEventListener('dispose',()=>{
    atlas.dispose()
    stencil.dispose()
    fields.micro.dispose()
    fields.survey.dispose()
  })
  if(city)lampLit(material,{grime:false,gain:3.4})
  return { material, uniforms }
}
