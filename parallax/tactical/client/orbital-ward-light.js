// The wall emitter, scanner and centre stripe share the same scan plane. The
// ceiling panels are narrow area sources, so their reflections span several
// metres across lacquered floor plates and stop at the pressure doors.
const wash=/* glsl */ `
  vec3 positionWard = cameraPosition - vViewPosition * mat3(viewMatrix);
  vec3 finishWard = normal * mat3(viewMatrix);
  float sideWard = abs(positionWard.x);
  float lengthWard = abs(positionWard.z + 65.5);
  if (lengthWard < 11. && sideWard < 3.48 && positionWard.y < 3.56) {
    float door = 1. - smoothstep(8.96,11.,lengthWard);
    float wall = smoothstep(2.36,3.24,sideWard);
    float floorWard = clamp(finishWard.y,0.,1.);
    float bay = .5 + .5*cos((positionWard.z+65.5) * 2.315);
    float lamp = .43 + .37*floorWard + .46*wall;
    vec3 tint = mix(vec3(.44,.59,.67),vec3(.34,.77,.71),wall);
    outgoingLight += diffuseColor.rgb * tint * door * lamp * (.78 + bay*.22);
    vec3 ray = reflect(-normalize(vViewPosition) * mat3(viewMatrix),finishWard);
    vec2 ceiling = positionWard.xz + ray.xz * (3.24-positionWard.y)/max(.014,ray.y);
    float panel = abs(abs(ceiling.x)-2.117);
    float strip = 1. - smoothstep(.01,.62+roughnessFactor*.82,panel);
    float rail = 1. - smoothstep(.12,.64,abs(abs(ceiling.x)-3.144));
    float stripLength = 1. - smoothstep(8.3,10.,abs(ceiling.y+65.5));
    float bar = smoothstep(-.95,-.19,cos((ceiling.y+65.5)*2.315));
    float falloff = clamp(1.16-roughnessFactor,.16,.91);
    float reflection = stripLength*max(strip*(.59+.41*bar),rail*.29)*falloff;
    outgoingLight += vec3(.51,.83,.87)*reflection*floorWard*door*.62;
    float distanceScan = abs(positionWard.z - scannerPlane);
    float bleed = 1. - smoothstep(.01,1.11,distanceScan);
    float hit = 1. - smoothstep(.004,.038,distanceScan);
    outgoingLight += vec3(.18,.82,.67) * (pow(bleed,3.)*.21+hit*.66) * door;
  }
  if (positionWard.z < -85. && positionWard.z > -91.5 && sideWard < 4.) {
    float range = length(vec2(sideWard-1.687,abs(positionWard.z+87.5)-1.69));
    float led = 1. - smoothstep(.03,1.77,range);
    float flash = .75+.25*sin(wardClock*2.1);
    outgoingLight += vec3(.71,.046,.013)*led*led*.31*flash;
  }
  #include <opaque_fragment>
`

export function wardLighting(stock) {
  const scannerPlane={value:-65.5},wardClock={value:0}
  function lit(m){
    const mat=m.clone()
    mat.customProgramCacheKey=()=> 'Aphelion / ward wash'
    mat.onBeforeCompile=shader=>{
      Object.assign(shader.uniforms,{scannerPlane,wardClock})
      shader.fragmentShader='uniform float scannerPlane;\nuniform float wardClock;\n'+
        shader.fragmentShader.replace('#include <opaque_fragment>',wash)
    }
    return mat
  }
  const materials={...stock,hull:lit(stock.hull),trim:lit(stock.trim)}
  function update(time,z){
    scannerPlane.value=z
    wardClock.value=time
  }
  return {materials,update}
}
