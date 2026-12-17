import * as THREE from 'three'
import { SCAN_METRES, scanMaps } from './materials.js'

// The scan has thirteen horizontal boards with seams half a board from
// the tile boundary. Line them up with the actual battens in arena.js.
function cutBoards(geometry) {
  const { position, uv } = geometry.attributes
  const face = new THREE.BufferAttribute(new Float32Array(position.count * 4), 4)
  const grain = new THREE.BufferAttribute(new Float32Array(position.count * 2), 2)
  const a = new THREE.Vector3(), b = new THREE.Vector3()
  const tile = SCAN_METRES.timber
  for (let i = 0; i < position.count; i += 4) {
    a.fromBufferAttribute(position, i)
    const w = a.distanceTo(b.fromBufferAttribute(position, i + 1))
    const h = a.distanceTo(b.fromBufferAttribute(position, i + 3))
    const shutter = Math.abs(w - 1.04 * .482) < .001 && Math.abs(h - 1.46) < .001
    const vertical = !shutter && h > w
    const across = vertical ? w : h
    const rows = shutter ? Math.ceil(h / .13) : Math.max(1, Math.round(across * 13 / tile))
    const start = (Math.floor(uv.getY(i) * 13) + .5) / 13
    // Preserve world-projected UVs for other consumers. Offset neighbouring
    // cuts along the grain so paired shutters show different knots.
    const phase = uv.getX(i) + uv.getY(i) * .37
    for (let j = 0; j < 4; j++) {
      const x = j === 1 || j === 2 ? 1 : 0
      const y = j >= 2 ? 1 : 0
      face.setXYZW(i + j, x * w, y * h, w, shutter ? -h : h)
      grain.setXY(i + j, phase + (vertical ? y * h : x * w) / tile,
        start + (vertical ? x : y) * rows / 13)
    }
  }
  geometry.setAttribute('timberFace', face)
  geometry.setAttribute('timberUv', grain)
}

const paint = /* glsl */ `
  vec3 timber = texture2D(map, vMapUv).rgb;
  float grain = dot(timber, vec3(.30,.60,.10));
  vec2 size = abs(vTimberFace.zw);
  vec2 edge = min(vTimberFace.xy, size-vTimberFace.xy);
  vec2 pixel = max(fwidth(vTimberFace.xy), vec2(.0001));
  vec2 rim = (1.-smoothstep(vec2(0.), vec2(.012)+pixel, edge))*min(vec2(1.), .012/pixel);
  float rub = max(rim.x,rim.y);
  float shade = 1.;
  if (vTimberFace.w < 0.) {
    // The dark slits cover the middle 81 percent of each shutter.
    // Give each lip a shadow underneath, leaving the outer stiles intact.
    float spacing = size.y/ceil(size.y/.13);
    float slot = (fract(vTimberFace.y/spacing+.5)-.5)*spacing;
    float inset = smoothstep(.095*size.x-pixel.x,.095*size.x+pixel.x,edge.x)
      * smoothstep(.04,.085,edge.y) * (1.-smoothstep(.014,.056,pixel.y));
    float joint = 1.-smoothstep(.006,.026+pixel.y,abs(slot+.007));
    float lip = 1.-smoothstep(0.,.013+pixel.y,abs(slot-.014));
    shade += inset * (.17*lip-.48*joint);
    rub = max(rub,.48*inset*lip);
  }
  float wear = rub * smoothstep(.056,.19,grain);
  #include <color_fragment>
  diffuseColor.rgb *= shade * clamp(.54+4.9*grain,.55,1.46);
  diffuseColor.rgb = mix(diffuseColor.rgb, timber*1.65, .62*wear);
`

export function finishTimber(mesh, low) {
  cutBoards(mesh.geometry)
  const mat = mesh.material
  const maps = scanMaps('timber')
  mat.map = maps.map
  mat.bumpMap = null
  mat.normalMap = low ? null : maps.normalMap
  mat.normalScale.setScalar(.54)
  mat.roughnessMap = low ? null : maps.roughnessMap
  mat.roughness = .93
  const compile = mat.onBeforeCompile
  const key = mat.customProgramCacheKey()
  mat.customProgramCacheKey = () => key + '-cape-timber-' + (low ? 'low' : 'full')
  mat.onBeforeCompile = (shader, renderer) => {
    compile.call(mat, shader, renderer)
    shader.vertexShader = 'attribute vec4 timberFace; attribute vec2 timberUv; varying vec4 vTimberFace;\n' +
      shader.vertexShader.replace('#include <uv_vertex>', `
        #include <uv_vertex>
        vTimberFace = timberFace;
        vMapUv = timberUv;
        #ifdef USE_NORMALMAP
          vNormalMapUv = timberUv;
        #endif
        #ifdef USE_ROUGHNESSMAP
          vRoughnessMapUv = timberUv;
        #endif`)
    shader.fragmentShader = 'varying vec4 vTimberFace;\n' + shader.fragmentShader
      .replace('#include <map_fragment>', '')
      .replace('#include <color_fragment>', paint)
      .replace('#include <roughnessmap_fragment>', `
        #include <roughnessmap_fragment>
        roughnessFactor = clamp(roughnessFactor - .14*wear, .48, .97);`)
  }
  mat.needsUpdate = true
}
