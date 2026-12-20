import { scanMaps, SCAN_METRES } from './materials.js'

// Keep the 4 m hand-laid pattern, the painted route colours in the vertex
// stream and the independent ground contact UVs. The concrete scan supplies
// mineral grain at its captured scale on both sides of the arch threshold.
export function finishPaving(mesh,low) {
  const stone = scanMaps('concrete')
  const mat = mesh.material
  mat.bumpMap = null
  mat.normalMap = stone.normalMap
  mat.roughnessMap = stone.roughnessMap
  mat.metalness = 0
  mat.roughness = .88
  mat.normalScale.setScalar(low ? .72 : .93)
  const compile = mat.onBeforeCompile
  const key = mat.customProgramCacheKey()
  mat.customProgramCacheKey = () => key+'-solis-limestone'
  mat.onBeforeCompile = (shader,renderer) => {
    compile.call(mat,shader,renderer)
    shader.uniforms.capeStone = {value:stone.map}
    shader.uniforms.capeFrequency = {value:4/SCAN_METRES.concrete}
    shader.fragmentShader = `
      uniform sampler2D capeStone;
      uniform float capeFrequency;
    `+shader.fragmentShader
      .replace('#include <map_fragment>',course)
      .replace('#include <roughnessmap_fragment>',finish)
      .replace('#include <normal_fragment_maps>',relief)
  }
}

// The source averages 95, 85, 73 in sRGB. Centre the decoded scan around
// unity so the flagstones keep the local quarry colour. A longer oblique
// sample breaks up repeated cracks and gently erodes the straight joints.
const course = /* glsl */ `
  vec2 capeWashUV = mat2(.413,.259,-.259,.413)*vMapUv + vec2(.36,.81);
  vec2 capeWash = clamp(texture2D( capeStone, capeWashUV ).rg *
    vec2(8.45,10.74)-1.,vec2(-.6),vec2(.6));
  vec2 capeStoneUV = vMapUv*capeFrequency + capeWash*.044;
  vec3 capeGrain = clamp(texture2D( capeStone, capeStoneUV ).rgb *
    vec3(8.45,10.74,14.42)-1.,vec3(-.65),vec3(.62));
  vec2 capeSurface = texture2D( roughnessMap, capeStoneUV ).rg;
  vec2 capeCourseUV = vMapUv + .00185*vec2(capeGrain.g,capeWash.r);
  float capeSlab = texture2D( map, capeCourseUV ).r;
  float capePits = clamp((.96-capeSurface.r)*3.8-.27*capeGrain.g,0.,.78);
  float capeFlag = smoothstep(.39,.66,capeSlab-.13*capePits);
  float capeDust = 1.-capeFlag;
  vec3 capeLime = vec3(.137+.79*capeSlab) *
    (1.+.35*capeGrain+.15*capeWash.g-.17*capePits);
  vec3 capeGrout = vec3(.323,.30,.264) * (1.+.32*capeGrain.g+.14*capeWash.r);
  diffuseColor.rgb *= mix(capeGrout,capeLime,capeFlag);
`

const finish = /* glsl */ `
  float roughnessFactor = clamp(roughness*capeSurface.g+.118*capeDust+
    .09*capePits-.085*capeWash.g,.66,.98);
`

// Convert the millimetre height of the joint into a view-space slope from
// the same filtered footprint as the albedo. Bound the slope at grazing
// angles so distant seams do not turn into glittering lines.
const relief = /* glsl */ `
  vec3 capeN = texture2D( normalMap, capeStoneUV ).xyz * 2.-1.;
  capeN.xy *= normalScale*(1.-.35*capeDust);
  float capeHeight = .0046*capeFlag+.0015*capeSlab-.0008*capePits;
  vec3 capeX = dFdx(-vViewPosition), capeY = dFdy(-vViewPosition);
  vec3 capeU = cross(capeY,normal), capeV = cross(normal,capeX);
  float capeArea = dot(capeX,capeU);
  vec3 capeSlope = (capeU*dFdx(capeHeight)+capeV*dFdy(capeHeight)) *
    sign(capeArea)/max(abs(capeArea),1.e-8);
  capeSlope *= inversesqrt(1.+3.*dot(capeSlope,capeSlope));
  normal = normalize(tbn*capeN-capeSlope);
`
