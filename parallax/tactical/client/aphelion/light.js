import * as T from 'three'
import { height } from '../../shared/cupola.js'
import { createPanels } from './panels.js'

// Linear fixtures above the axial aisle, amber service rooms and slanted
// blue cupola. The same disk aperture changes the sky access and floor image.
const indirect=/* glsl */`
  uniform float domeOpen, habitatTime;
  vec3 cabinLighting(vec3 base, vec3 lit, vec3 p, vec3 n, vec3 view, float grain) {
    if (p.x > -46.2) return lit;
    p.y -= ${height};
    float inBridge = smoothstep(-68.83,-68.2,p.x);
    float inDome = 1.-smoothstep(-5.12,-4.2,p.z);
    float u = p.x+83.5;
    float side = sign(u);
    float outer = smoothstep(6.65,7.21,abs(u))*(1.-inBridge);
    float aisle = 1.-outer;
    float kitchen = smoothstep(8.7,9.3,p.z);
    float sun = .5+.5*sin(habitatTime*.68);
    // Area fill, chair-height light spill and a moving watch station glow.
    vec3 lineTint = mix(vec3(1.36,.79,.39),vec3(.56,.94,1.),step(0.,side));
    vec3 bounce = mix(vec3(.68,.78,.83),lineTint,.28+.62*outer);
    vec3 sky = vec3(.31,.57,1.11)*(.72+.13*sun);
    vec3 spill = mix(vec3(.87,.46,.222),vec3(.32,.73,.89),step(0.,side));
    float joint = min(abs(abs(u)-7.13),15.3-abs(u));
    float roomEdge = mix(min(abs(p.z+4.7),abs(p.z-19.72)),abs(p.z-9.3),outer);
    float wallAO = smoothstep(0.,1.22,min(.48+joint,.4+roomEdge));
    float foot = 1.-smoothstep(.03,.84,p.y);
    float trim = exp2(-2.68*max(0.,joint))*(1.-smoothstep(.12,.82,p.y))*.34;
    float ao = (.72+.28*wallAO)*(1.-.31*foot*(1.-max(0.,n.y)));
    float pitch = .56+.44*pow(.5+.5*cos((p.z-1.5)*1.611),2.);
    float axis = mix(3.97,10.9,outer);
    float thickness = mix(2.53,2.08,outer);
    float local = 1.-smoothstep(.1,thickness+.95,abs(abs(u)-axis));
    vec3 source=vec3(side*axis-u,4.9-p.y,.0);
    float nr = clamp(dot(n,normalize(source)),.0,1.);

    vec3 air = bounce*(.17+.61*nr*local*pitch)+spill*trim;
    air += sky*.114*(1.-kitchen)*aisle;
    air += vec3(.083,.18,.15)*exp2(-.25*length(vec2(u-9.,p.z+2.4)));
    // Warm spots at the booths and on the galley prep surfaces.
    air += vec3(.71,.31,.138)*outer*kitchen*(1.-step(.0,side))*
      smoothstep(.0,.71,pitch)*max(.0,dot(n,normalize(vec3(.61,.72,.19))));
    // Facing the glass, the shutters throw daylight farther into the ship
    // as they roll clear. Narrow warm console pools break up the blue fill.
    float distanceToBow = clamp(p.z+18.55,0.,19.);
    float wedge = smoothstep(-.6,1.,-.63*n.z+.56*n.y);
    float awning = 1.-smoothstep(3.7,19.,distanceToBow);
    vec3 bridge = vec3(.036,.07,.104)+vec3(.087,.137,.16)*nr;
    bridge += sky*(.33+.85*awning)*wedge*domeOpen;
    vec2 deck = vec2(abs(u)-8.1,p.z+11.71);
    bridge += vec3(.98,.45,.19)*(.93+.07*sun)*exp2(-.9*length(deck*.83));
    bridge += vec3(.22,.51,.76)*exp2(-.67*length(vec2(u*.51,p.z+17.85)));
    bridge += vec3(.17,.36,.4)*exp2(-4.*abs(abs(u)-3.85))*(.34+foot);
    air = mix(air,bridge,inDome);
    // Frame by frame, the nearest luminous ceiling rail projects the long
    // highlight across polished table edges, handle curves and trim.
    vec3 V = normalize(view);
    vec3 ray = reflect(-V,n);
    vec2 hit = vec2(u,p.z)+ray.xz*(5.2-p.y)/max(.07,ray.y);
    float delta = abs(abs(hit.x)-axis);
    float gloss = 1.-smoothstep(.08,.92,grain);
    float rail = exp2(-delta*(8.-6.*grain))*smoothstep(.0,.3,ray.y);
    float shine = rail*gloss*(1.-inDome)*(.52+.48*smoothstep(-1.,-.5,cos(hit.y*1.611)));
    vec3 spec = bounce*shine*.177;
    // Open glazed spinal bridge. Solar streaks across the repeated truss bays.
    float rib = .5+.5*sin((p.x+48.)*3.141593);
    vec3 walkway = lit*(.72+.21*rib)+base*(.14+.16*nr)*vec3(.82,.81,.74);
    vec3 cabin = lit*mix(.254,.131,inDome) + base*air*ao + spec;
    cabin = mix(cabin,lit,smoothstep(5.8,6.31,p.y)*(1.-inDome));
    return mix(cabin,walkway,inBridge);
  }
`

const mirror=/* glsl */`
  uniform sampler2D deckMirror;
  uniform float deckBlend;
  uniform mat4 deckProject;
  vec3 reflectedFloor(vec3 source,vec3 p,vec3 n,vec3 V,float wear) {
    vec4 clip=deckProject*vec4(p,1.);
    if(deckBlend<.01||clip.w<.02)return source;
    vec2 uv = .5+.5*clip.xy/clip.w;
    vec2 margin=min(uv,1.-uv);
    float border=smoothstep(.001,.04,min(margin.x,margin.y));
    vec2 split=n.xz*.035;
    float incidence=clamp(dot(n,V),.0,1.);
    float coated=.051+.51*pow(1.-incidence,3.21);
    vec3 gloss=textureLod(deckMirror,clamp(uv+split,.001,.999),.92+1.9*wear).rgb;
    return mix(source,gloss,border*coated*(1.-.16*wear));
  }
`

function lining(stock,uniforms,kind){
  const mat=stock.clone()
  const ground=kind==='deck'
  mat.fog=false
  mat.customProgramCacheKey=()=> 'Port lights / '+kind
  mat.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,uniforms)
    const shade=/* glsl */`
      vec3 cabinWorld=cameraPosition-vViewPosition*mat3(viewMatrix);
      vec3 cabinEye=normalize(cameraPosition-cabinWorld);
      vec3 cabinNormal=normal*mat3(viewMatrix);
      outgoingLight=cabinLighting(diffuseColor.rgb,outgoingLight,cabinWorld,cabinNormal,cabinEye,roughnessFactor);
      ${ground?'outgoingLight=reflectedFloor(outgoingLight,cabinWorld,cabinNormal,cabinEye,roughnessFactor);':''}
      #include <opaque_fragment>
    `
    shader.fragmentShader=indirect+(ground?mirror:'')+shader.fragmentShader.replace('#include <opaque_fragment>',shade)
  }
  return mat
}

export function habitatFinishes(stock,low) {
  const uniforms={
    domeOpen:{value:0},habitatTime:{value:0},
    deckMirror:{value:null},deckProject:{value:new T.Matrix4()},deckBlend:{value:0}
  }
  const materials={...stock,
    trim:lining(stock.trim,uniforms,'trim'),hull:lining(stock.hull,uniforms,'hull'),
    paintwork:createPanels(low)
  }
  const floor=lining(stock.hull,uniforms,'deck')
  floor.metalness=.377
  floor.roughness=.634
  floor.normalScale.set(.27,.31)
  return {materials,uniforms,floor}
}
