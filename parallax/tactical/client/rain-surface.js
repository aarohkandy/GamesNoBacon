import { scan } from './bay-surfaces.js'

// A repeating scan carries the actual size of aggregate and oil spotting.
// Leave the survey, local high-resolution road paint and its wear masks intact.
export function bindAsphalt(uniforms,low) {
  if(typeof Image==='undefined')return
  const {map,normalMap,roughnessMap}=scan('asphalt_01',1,low,1)
  uniforms.roadGrain={value:map}
  uniforms.roadStone={value:normalMap}
  uniforms.roadOil={value:roughnessMap}
  return ()=>{
    map.dispose()
    normalMap.dispose()
    roughnessMap.dispose()
  }
}

export const rainHeaders = /* glsl */`
  uniform sampler2D roadGrain,roadStone,roadOil;
  // A splash is a radial capillary wave. Give each cell its own phase so
  // centre positions change only while the wave has zero amplitude.
  vec2 dropSlope(vec2 coords,float t) {
    vec2 cell=floor(coords);
    float phase=fract(dot(fract(cell*.067),vec2(16.71,7.281)))*3.69+t;
    float elapsed=fract(phase);
    vec3 seed=fract(vec3(cell.x,cell.y,floor(phase))*.1031);
    seed+=dot(seed,seed.yzx+33.33);
    vec2 center=.32+.36*fract((seed.xx+seed.yz)*seed.zy);
    vec2 local=fract(coords)-center;
    float r=length(local);
    float d=r-.258*sqrt(elapsed);
    float excitation=smoothstep(.01,.073,elapsed)*(1.-smoothstep(.13,.85,elapsed));
    float slope=sin(d*186.)*exp(-d*d*1120.)*excitation;
    return local/max(.003,r)*slope;
  }
`

export const rainRelief = /* glsl */`
  vec2 roadUV=floorXZ*vec2(.289,-.289);
  vec3 roadTone=texture2D(roadGrain,roadUV).rgb;
  vec3 arm=texture2D(roadOil,roadUV).rgb;
  vec2 gravel=(texture2D(roadStone,roadUV).rg-.5)*vec2(2.,-2.);
  float ready=step(.004,roadTone.g);
  vec2 grain=texture2D(roadGrain,roadUV.yx*.47).rg;
  float value=.68*dot(roadTone,vec3(.238,.627,.135))+.32*grain.g;
  float asphalt=mix(1.,clamp(.22+6.1*value,.24,1.96)*arm.r,ready);
  float grooves=1.-smoothstep(.054,.145,value);
  float footprint=max(length(dFdx(floorXZ)),length(dFdy(floorXZ)));
  float nearSplash=1.-smoothstep(.006,.034,footprint);
  vec2 wake=dropSlope(floorXZ*1.31,deckTime*1.62);
  wake+=dropSlope(floorXZ.yx*.86+vec2(6.2,1.9),deckTime*1.12).yx;
  wake*=nearSplash*smoothstep(.28,.79,soaked)*.146;
  float wash=1.-smoothstep(.051,.085,abs(rainfall-.597));
  float swale=(.021+.074*wash)*gravel.x;
  puddle=smoothstep(.601,.706,rainfall+swale);
  roughnessFactor=clamp(roughnessFactor+ready*(arm.g-.71)*.28-.024*puddle,.114,.978);
  ripple+=wake+gravel*ready*mix(.39,.049,puddle);
  bumps+=wake*.78+gravel*ready*mix(.67,.081,puddle);
  float wornPaint=1.-paint*grooves*.47*ready;
  diffuseColor.rgb*=mix(asphalt,1.,paint*.42)*wornPaint;
`

// Under camera pressure there may be no mirror render. Keep the local
// colours of the market clock, lamps and terminal on the wet road. Project
// to their vertical planes from a virtual eye below the pavement.
export const wetSignal = /* glsl */`
  if(deckBlend<.05 && floorXZ.y>8. && floorXZ.y<32.){
    vec3 toEye=cameraPosition-vec3(floorXZ.x,0.,floorXZ.y);
    vec3 d=normalize(toEye);
    float grazing=1.-d.y;
    float sheen=patina.r*soaked*(.13+.3*puddle)*grazing*grazing;
    d.xz+=(ripple+.14*(fine.rg-.5))*.083;
    float ray=max(.001,d.z);
    vec2 hit=floorXZ+vec2(-d.x,d.y)*(floorXZ.y-8.28)/ray;
    hit.y-=floorXZ.y;
    float ring=exp(-4.*abs(length(hit-vec2(-4.44,6.65))-1.51));
    vec2 board=abs(hit-vec2(-.12,6.6));
    float neon=(1.-smoothstep(2.,3.,board.x))*(1.-smoothstep(1.42,2.22,board.y));
    float louver=.53+.47*sin(hit.y*13.12+sin(hit.x*14.16));
    vec3 reflected=vec3(1.67,.12,.042)*(.28*neon*louver+ring);
    vec2 lamp=floorXZ+vec2(-d.x,d.y)*(floorXZ.y-20.26)/ray;
    lamp.y-=floorXZ.y;
    reflected+=vec3(1.1,.53,.096)*exp(-1.9*length(lamp-vec2(-7.08,4.33)));
    reflected+=vec3(.19,.52,1.02)*exp(-2.4*length(lamp-vec2(4.66,4.1)));
    outgoingLight+=reflected*sheen*smoothstep(.01,.31,d.z);
  }
`
