import * as T from 'three'

// The exterior, loading road and service walls use the same local scan.
// Three keeps the channels linear. The average value drives patina, leaving
// the warm and cool painted alloys in the hand-authored palettes intact.
const loaded=new Map()
export function plate(channel,low=false) {
  if(typeof Image==='undefined')return null
  const key=channel+(low?' / low':'')
  if(!loaded.has(key)){
    const t=new T.TextureLoader().load('/ship/blue_metal_plate_'+channel+'_1k.jpg')
    t.wrapS=t.wrapT=T.RepeatWrapping
    t.anisotropy=low?1:4
    t.name='Aphelion / rolled steel '+key
    loaded.set(key,t)
    t.addEventListener('dispose',()=>{if(loaded.get(key)===t)loaded.delete(key)})
  }
  return loaded.get(key)
}

const shared=/* glsl */`
  uniform sampler2D coatSteel,coatMetal,coatNormal;
  struct Coating { float value; float wear; float grain; float activeMap; vec2 slope; };
  Coating inspectCoating(vec2 uv) {
    vec3 sampleMetal=texture2D(coatSteel,uv).rgb;
    vec3 physical=texture2D(coatMetal,uv).rgb;
    float intensity=dot(sampleMetal,vec3(.298,.48,.222));
    float activeMap=step(.016,intensity);
    float roll = clamp((intensity-.211)*3.,-.36,.56);
    float worn = smoothstep(.275,.432,intensity);
    float value=(1.+roll)*mix(1.,physical.r,.58);
    float grain=clamp((physical.g-.45)*1.44,-.54,.45);
    vec2 slope=texture2D(coatNormal,uv).xy*2.-1.;
    return Coating(mix(1.,value,activeMap),worn,grain*activeMap,activeMap,
      slope*step(.018,physical.r)*step(.01,slope.x+1.)*activeMap);
  }
`

const rugged=/* glsl */`
  #include <roughnessmap_fragment>
  vec3 shellP=cameraPosition-vViewPosition*mat3(viewMatrix);
  vec3 shellN=normalize(cross(dFdx(shellP),dFdy(shellP)));
  vec3 basis=abs(shellN);
  bool roof=basis.y>.647;
  bool sideWall=basis.x>basis.z;
  vec2 uvShip=(roof?shellP.xz:sideWall?shellP.zy:shellP.xy)*.324;
  Coating coat=inspectCoating(uvShip);
  float edgeWear=1.-smoothstep(.26,.83,shellP.y);
  float shadeCoat=mix(1.,coat.value,.69+.22*edgeWear);
  float scuff=coat.wear*(.16+.25*edgeWear);
  vec3 brightAlloy=vec3(.297,.341,.362);
  diffuseColor.rgb=mix(diffuseColor.rgb*shadeCoat,brightAlloy,scuff);
  roughnessFactor=clamp(roughnessFactor+coat.grain*.295-.07*coat.wear,.162,.89);
  vec2 slope=coat.slope*(.53+.21*edgeWear);
  vec3 steelTilt=roof?vec3(slope.x,0.,slope.y):sideWall?vec3(0.,slope.y,slope.x):vec3(slope,0.);
`

function scans() {
  return {coatSteel:{value:plate('diff')},coatMetal:{value:plate('arm')},coatNormal:{value:plate('nor_gl')}}
}

export function coatWalls(stock,low) {
  if(low||typeof Image==='undefined')return
  const scanner=new T.Vector2()
  const uniforms={...scans(),headXY:{value:scanner}}
  for(const m of [stock.trim,stock.hull]){
    m.customProgramCacheKey=()=> 'Aphelion / worn service steel'
    m.onBeforeCompile=p=>{
      Object.assign(p.uniforms,uniforms)
      p.fragmentShader=shared+'uniform vec2 headXY;\n'+p.fragmentShader
        .replace('#include <roughnessmap_fragment>',rugged)
        .replace('#include <normal_fragment_maps>',`
          #include <normal_fragment_maps>
          normal=normalize(normal+mat3(viewMatrix)*steelTilt);
        `)
        .replace('#include <opaque_fragment>',`
          // The cut-off housings leave a cold wash on the underside of
          // the gantry and a warm reflected edge on the locking jaws.
          vec3 q=vec3(abs(shellP.x),shellP.y,shellP.z-19.5);
          if(q.x<4.48 && abs(q.z)<3.72 && q.y<4.76){
            float lampRow=clamp(floor(.5+q.z/.93),-2.,2.)*.93;
            vec3 toStrip=vec3(clamp(q.x,.0,2.27),3.53,lampRow)-q;
            float d2=dot(toStrip,toStrip);
            float bay=.056/(.093+d2)*(.59+.41*abs(shellN.y));
            vec3 toFlood=vec3(3.15,3.86,2.35)-q;
            toFlood.x*=sign(shellP.x);
            float facing=.14+.86*max(0.,dot(shellN,toFlood)*inversesqrt(.01+dot(toFlood,toFlood)));
            float lip=.27*facing/(.17+dot(toFlood,toFlood));
            vec3 spill=vec3(.235,.665,1.)*bay+vec3(1.,.448,.097)*lip;
            float edge=1.-smoothstep(3.14,3.72,abs(q.z));
            edge*=1.-smoothstep(4.02,4.48,q.x);
            outgoingLight+=spill*(.082+1.74*diffuseColor.rgb)*edge;
          }
          vec3 probeD=shellP-vec3(headXY,23.753);
          float radius2=dot(probeD,probeD);
          if(radius2<1.44) {
            float flux=.022/(.018+radius2)-.015;
            float incidence=.285+.715*max(0.,dot(shellN,normalize(vec3(0.,0.,.112)-probeD)));
            outgoingLight+=vec3(.33,.88,1.)*(.2+diffuseColor.rgb*2.1)*flux*incidence;
          }
          #include <opaque_fragment>
        `)
    }
  }
  return scanner
}

export function coatLanding(program,low) {
  if(low||typeof Image==='undefined')return
  Object.assign(program.uniforms,scans())
  program.fragmentShader=shared+program.fragmentShader.replace('#include <normal_fragment_begin>',`
    Coating coat=inspectCoating(floorXZ*vec2(.284,.291));
    diffuseColor.rgb*=mix(1.,coat.value,.551*(1.-paint*.57));
    roughnessFactor=clamp(roughnessFactor-.117+coat.grain*.227-.1*coat.wear,.119,.87);
    bumps+=coat.slope*(.42-.216*puddle);
    ripple+=coat.slope*.24;
    #include <normal_fragment_begin>
  `)
}
