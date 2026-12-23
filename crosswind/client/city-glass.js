import * as THREE from 'three'
import { fires } from '../shared/storm.js'

// The window mesh is recessed behind its stone opening. Trace a second, local
// compartment behind the glass so curtains, reveals and ceiling beams slide
// against the exterior mullions as the player moves along the pavement.
export function installGlass(material) {
  const clock = { value:0 }
  const centres = { value:fires.map(f => new THREE.Vector3(f.x,f.y+1.18*f.size,f.z)) }
  material.onBeforeCompile = shader => {
    shader.uniforms.paneTime = clock
    shader.uniforms.paneFire = centres
    shader.vertexShader = `
      varying vec3 paneWorld;
      varying vec3 paneAxis;
    ` + shader.vertexShader.replace('#include <project_vertex>', `
      #include <project_vertex>
      paneWorld = (modelMatrix * vec4(transformed,1.)).xyz;
      paneAxis = mat3(modelMatrix) * objectNormal;
    `)
    shader.fragmentShader = `
      varying vec3 paneWorld;
      varying vec3 paneAxis;
      uniform float paneTime;
      uniform vec3 paneFire[${fires.length}];
    ` + shader.fragmentShader.replace('#include <map_fragment>', `
      vec3 PN = normalize(paneAxis);
      vec3 PV = normalize(cameraPosition - paneWorld);
      vec3 PT = vec3(PN.z,0.,-PN.x);
      const vec2 paneGrid = vec2(8.,3.);
      vec2 cell = floor(vMapUv * paneGrid);
      vec2 uvRoom = fract(vMapUv * paneGrid);
      float face = max(.09,dot(PV,PN));
      vec2 direction = vec2(dot(PV,PT),PV.y) / face;
      vec2 pv = uvRoom - .5;
      vec2 ray = -direction * vec2(.235,.153);
      vec2 cap = (.5 - sign(ray)*pv) / max(abs(ray),vec2(.0001));
      float depth = min(1.,min(cap.x,cap.y));
      vec2 inRoom = clamp(uvRoom+ray*depth,vec2(.035),vec2(.965));
      float border = min(min(inRoom.x,inRoom.y),min(1.-inRoom.x,1.-inRoom.y));
      float reveal = smoothstep(.03,.25,border);
      float around = depth < .998 ? .26 + .42 * depth : .63 + .37 * reveal;
      vec3 glassBack = texture2D(map, (cell+inRoom)/paneGrid).rgb * around;
      vec3 runoff = texture2D(map, vMapUv).rgb;
      float droplet = fract(sin(dot(floor(vec2(dot(paneWorld,PT)*147.,paneWorld.y*7.+paneTime*.45)), vec2(44.53,16.28)))*2374.889);
      float drip = max(0.,droplet-.915)*(1.-smoothstep(.3,.49,abs(uvRoom.x-.5)));
      vec3 RR = reflect(-PV,PN);
      vec3 mirrored = vec3(.004,.007,.013) * (1.+4.*max(RR.y,0.));
      for (int i=0; i<${fires.length}; ++i) {
        vec3 offset = paneFire[i] - paneWorld;
        vec3 trace = normalize(offset);
        vec3 dd = RR - trace;
        dd.y *= .43;
        float spec = exp(-52.*dot(dd,dd));
        float flicker = .89+.11*sin(13.26*paneTime+paneWorld.y*1.23+float(i)*2.1);
        mirrored += vec3(2.2,.51,.08)*spec*flicker*max(0.,dot(trace,PN)) /
          (1.+.014*dot(offset,offset));
      }
      // Broken edges belong to the near glass. Keep them fixed while the
      // deeper interior moves and remove reflections from the missing shard.
      float broken = (1.-step(.5,cell.y))*step(2.5,cell.x);
      float hole = broken*(1.-smoothstep(.005,.012,runoff.b));
      vec3 paneFilm = mix(glassBack,runoff,mix(.13,.89,broken));
      paneFilm += (1.-hole)*(mirrored*(.34+pow(1.-min(1.,face),3.)) + drip*vec3(.13,.18,.23));
      // Up close the compartment trace and the streaks magnify into a grey sheet: darken the pane
      // and let it hold a dim reflection of the lit windows across the street.
      float away = smoothstep(.9,3.2,distance(cameraPosition,paneWorld));
      vec2 look = vec2(atan(RR.x,RR.z)*14.,RR.y*16.);
      vec2 across = floor(look), inside = abs(fract(look)-.5);
      float soft = (1.-smoothstep(.1,.5,inside.x))*(1.-smoothstep(.15,.5,inside.y));
      float lit = step(.86,fract(sin(dot(across,vec2(12.99,78.23)))*43758.55));
      paneFilm = paneFilm*mix(.3,1.,away) + (1.-away)*(1.-hole)*lit*soft*vec3(.035,.022,.01);
      diffuseColor.rgb *= paneFilm;
    `).replace('#include <emissivemap_fragment>', `
      totalEmissiveRadiance *= paneFilm;
    `)
  }
  material.customProgramCacheKey = () => 'blackwater-glass-v4'
  return clock
}
