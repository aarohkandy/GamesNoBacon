import * as T from 'three'
import { lanternWalk } from '../../shared/lantern-walk.js'

// The old street atlas extends through the three gateways at its original
// texel density. Only the new blocks need their own ambient contact field.
export function eveningLight() {
  const w=352,h=576,data=new Uint8ClampedArray(w*h*4).fill(255)
  for(const b of lanternWalk){
    if(b.y>.52 || b.step || b.role==='handrail')continue
    const x=b.x,z=b.z,u=b.w*.5,v=b.d*.5
    const span=Math.min(4,.52+b.h*.51)
    const j0=Math.max(0,Math.floor((x-u-span-35)*8)),j1=Math.min(w,Math.ceil((x+u+span-35)*8))
    const k0=Math.max(0,Math.floor((z-v-span+36)*8)),k1=Math.min(h,Math.ceil((z+v+span+36)*8))
    for(let k=k0;k<k1;k++)for(let j=j0;j<j1;j++){
      const dx=Math.max(0,Math.abs(j/8+35+.0625-x)-u),dz=Math.max(0,Math.abs(k/8-36+.0625-z)-v)
      const r=Math.sqrt(dx*dx+dz*dz),i=(j+k*w)*4
      const ambient=.47*Math.max(0,1-r/.31)+.39*Math.max(0,1-r/span)**2
      data[i]=Math.min(data[i],255*(1-ambient))
    }
  }
  const aim=(x,z,a,b)=>Math.max(0,1-(x/a)**2-(z/b)**2)**2
  for(let k=0;k<h;k++)for(let j=0;j<w;j++){
    const x=j/8+35+.0625,z=k/8-36+.0625,i=(j+k*w)*4
    const arcade=aim(x-68.4,z-.42,6,3.2)
    const gate=aim(x-55.76,z-26.87,6.8,5.4)
    const station=aim(x-58,z+2.13,12,6.43)
    const strings=aim(x-59,z-17.6,11,20)*(.24+.76*Math.cos((z-5)*.69)**4)
    const viaduct=Math.max(0,1-((x-47.9)/3.2)**2)
    const salt=aim(x-67.5,z-24.3,6,8)+aim(x-66.5,z-11.6,4,7)
    const terrace=aim(x-68.2,z+26,12,10)
    data[i+1]=255*Math.min(1,.88*salt+.43*gate+.45*strings+.65*terrace+.48*arcade)
    data[i+2]=255*Math.min(1,.65*aim(x-43.5,z-13,6,9)+.58*station+.52*arcade+.38*viaduct)
    data[i+3]=255*(1-.38*viaduct-.49*station-.58*terrace)
  }
  const map=new T.DataTexture(new Uint8Array(data.buffer),w,h)
  map.minFilter=map.magFilter=T.LinearFilter
  map.needsUpdate=true
  map.name='King St / underpass falloff'
  return map
}

export const extension = /* glsl */`
  vec3 shopBounce=vec3(0.);
  if(floorXZ.x>35.) {
    vec2 blockUV=(floorXZ+vec2(-35.,36.))/vec2(44.,72.);
    vec4 lightPool=texture2D(kingStreet,blockUV);
    float asphalt=smoothstep(35.,36.7,floorXZ.x);
    vec2 broad=texture2D(deckMicro,vec2(floorXZ.y*.024,floorXZ.x*.087)).ba;
    vec4 east=vec4(lightPool.r,.446+.3*broad.y+.12*broad.x,.22+.47*broad.x,lightPool.a);
    east.g*=mix(.8,1.,lightPool.a);
    patina=mix(patina,east,asphalt);
    vec2 kerb=abs(floorXZ-vec2(58.42,26.84));
    float stripe=1.-smoothstep(.045,.065,abs(kerb.y-.125));
    stripe*=1.-smoothstep(50.49,50.57,floorXZ.x);
    float crossing=step(52.14,floorXZ.x)*step(floorXZ.x,60.)*step(kerb.y,1.61);
    float walk=crossing*step(.39,fract((floorXZ.x-.08)*1.58));
    float edge=step(5.19,kerb.x)*step(kerb.x,5.31)*step(floorXZ.y,23.)*step(1.7,floorXZ.y);
    vec2 gutter=vec2(floorXZ.x-64.,floorXZ.y);
    vec2 paver=abs(fract(gutter*vec2(1.3,.65))-.5);
    float street=step(5.61,kerb.x)*step(5.,floorXZ.y)*step(floorXZ.y,25.);
    float sill=step(.48,max(paver.x,paver.y));
    vec3 surface=mix(vec3(.084,.086,.087),vec3(.128,.128,.116),street*(1.-sill));
    surface=mix(surface,vec3(.71,.47,.112),stripe);
    surface=mix(surface,vec3(.62,.57,.43),max(walk,edge));
    diffuseColor.rgb=mix(diffuseColor.rgb,surface,asphalt);
    shopBounce=(lightPool.g*vec3(.23,.058,.016)+lightPool.b*vec3(.012,.068,.093))*asphalt*lightPool.r;
  }
`
