import * as T from 'three'
import { streetHeight } from './rainstreet-height.js'

const { exp, abs, sin, max, sqrt } = Math

function contactMask() {
  const n=96
  const data=new Uint8Array(n*n*4)
  for(let y=0;y<n;y++) for(let x=0;x<n;x++) {
    const u=abs((x+.5)*2/n-1), v=abs((y+.5)*2/n-1)
    const p=(y*n+x)*4
    // The street renderer is already attenuating reflected light. A dark
    // translucent field below each axle adds occlusion to the *direct* light.
    data[p]=3
    data[p+1]=4
    data[p+2]=6
    const d=sqrt(max(0,u-.31)**2+max(0,v-.41)**2)
    data[p+3]=Math.round(255 * exp(-d*d*12.35) * (1-T.MathUtils.smoothstep(max(u,v),.78,.993)))
  }
  const map=new T.DataTexture(data,n,n)
  map.magFilter=T.LinearFilter
  map.minFilter=T.LinearMipmapLinearFilter
  map.generateMipmaps=true
  map.needsUpdate=true
  return map
}

export function attachContacts(group, vehicles, saloonAxles = [-1.44,1.472]) {
  const pos=[], uv=[], index=[], color=[]
  const stamp=(x,z,halfW,halfD,alpha)=>{
    const i=pos.length/3
    const y=streetHeight(x,z)+.004
    pos.push(x-halfW,y,z-halfD,x-halfW,y,z+halfD,x+halfW,y,z+halfD,x+halfW,y,z-halfD)
    uv.push(0,0,0,1,1,1,1,0)
    for(let j=0;j<4;j++)color.push(1,1,1,alpha)
    index.push(i,i+1,i+2,i,i+2,i+3)
  }
  for (const v of vehicles) {
    const van=v.kind==='van', tram=v.kind==='tram'
    // The tram's stops at its own sides: past them, on the lit setts, it showed as a black ragged patch.
    stamp(v.x,v.z,v.w*(tram?.52:.663),v.d*(tram?.5:.65),tram?.7:.83)
    const axles=van ? [-1.762,1.817] : tram ? [-4.014,-2.646,2.646,4.014] : saloonAxles
    for (const s of [-1,1]) for (const z of axles) {
      const offset= s*(van ? 1.009 : tram ? .971 : .872)
      const a=v.yaw+Math.PI
      const x0=v.x+offset*Math.cos(a)+z*Math.sin(a)
      const z0=v.z+z*Math.cos(a)-offset*Math.sin(a)
      stamp(x0,z0,tram?.46:.39,tram?.34:.49,.91)
      stamp(x0,z0,tram?.23:.16,tram?.16:.22,.95)
    }
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  geometry.setAttribute('color',new T.Float32BufferAttribute(color,4))
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geometry.setIndex(index)
  const material=new T.MeshBasicMaterial({
    map:contactMask(),vertexColors:true,depthWrite:false,transparent:true,
    polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1,
    side:T.FrontSide,toneMapped:false
  })
  const mesh=new T.Mesh(geometry,material)
  mesh.name='Wheel and chassis contact'
  mesh.renderOrder=-2
  group.add(mesh)
}

// A scanned metal mask provides non-uniform paint loss. The geometry's local
// damage weights separate roadside dirt, burnt paint and heat under the hood.
// The smooth glass material only gets beads and the fine streak layer.
export function finishWear(material, rust, clock, glazing=false) {
  material.customProgramCacheKey=()=> 'transit-wear-4-' + Number(glazing)
  material.onBeforeCompile=shader=>{
    shader.uniforms.oxideMap={value:rust.map}
    shader.uniforms.heatTime=clock
    shader.vertexShader='attribute vec4 weather; varying vec4 bodyWear;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\nbodyWear = weather;')
    shader.fragmentShader='varying vec4 bodyWear; uniform sampler2D oxideMap; uniform float heatTime;\n'+shader.fragmentShader
      .replace('#include <map_fragment>',`#include <map_fragment>
        vec3 patina = texture2D(oxideMap,vMapUv*.52+vec2(.13,.44)).rgb;
        float rustPixel = 1.-smoothstep(.021,.174,dot(patina,vec3(.22,.66,.12)));
        vec2 beadUV = vMapUv * vec2(2.2, .8) + vec2(.43, heatTime*.055);
        float runoff = texture2D(map, beadUV).r;
        float exposure = clamp(rustPixel * (.65*bodyWear.x + .38*bodyWear.y)
          + max(0.,.694-runoff)*.44, .0, .95);
        ${glazing ? `
          diffuseColor.rgb = diffuseColor.rgb * (.84 + .21*runoff)
            + vec3(.022,.031,.036)*(1.-.75*exposure);
          exposure *= .34;
        ` : `
          vec3 metalUnder = patina * vec3(.78,.62,.48) + vec3(.016,.012,.01);
          float scales = smoothstep(.29,.65,exposure);
          diffuseColor.rgb = mix(diffuseColor.rgb*(1.-.32*exposure),metalUnder,scales*.81);
          diffuseColor.rgb *= 1.-.31*bodyWear.y*(1.-runoff);
        `}
      `)
      .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
        if (bodyWear.w > 1.5) roughnessFactor = .83;
        else if (bodyWear.w > .5) roughnessFactor *= .81;
        roughnessFactor = clamp(roughnessFactor + .26*exposure - .16*max(0.,runoff-.64), .102, .91);
      `)
      .replace('#include <metalnessmap_fragment>',`#include <metalnessmap_fragment>
        if (bodyWear.w > 1.5) metalnessFactor = .06;
        else if (bodyWear.w > .5) metalnessFactor = .69;
      `)
      .replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
        float thermal = .97 + .098*sin(heatTime*12.6) + .047*sin(heatTime*26.7 + 4.*vMapUv.y);
        vec3 bounce = vec3(.042,.011,.003) * bodyWear.z * thermal * (.65+.46*runoff);
        totalEmissiveRadiance += bounce * (1.-.46*exposure);
      `)
  }
}

// Shared weak current in the failed tram's lighting circuit. The emitters are
// modeled tubes, separate from the steady matrix display and the road van.
export function vehicleAnimation(group, clock) {
  const tubes=group.getObjectByName('Weathered transit / fluorescent')
  return function update(time) {
    clock.value=time
    if (tubes?.isMesh) {
      const cycle=(time+.73)%5.84
      const drop=(cycle<.067 || (cycle>.19&&cycle<.33) || (cycle>.47&&cycle<.49))
      const strength=drop ? .13 : .96 + .023*sin(41*time) + .018*sin(93*time)
      tubes.material.color.setScalar(strength)
    }
  }
}
