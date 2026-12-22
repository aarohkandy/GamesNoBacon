// BLACKOUT lighting. The sodium emergency lamps are baked once into a small 3D
// grid (colour, dominant direction, sky visibility) with box shadows, so every
// patched surface pays two texture reads however many lamps there are.
import * as T from 'three'
import { boxes } from '../shared/ridge.js'
import { relayShutter } from '../shared/arena.js'
import { extensions } from '../shared/extensions.js'

const SODIUM = 0xff9a45, DIM = 0xff8c38
// [x, y, z, power, range, colour, fixture]
/** @type {[number, number, number, number, number, number?, boolean?][]} */
const placed = [
  [-18,3.15,31.62,1,11], [18.6,3.25,28.62,1,11], [-13,3.1,24.38,.85,10], [8.12,3.2,20.6,.9,10],
  [-6.6,3.25,7.92,1,11], [-2.6,3.92,1.6,.6,8,DIM], [5.6,3.92,-1.9,.5,8,DIM], [-12.12,3.2,3.2,.7,9],
  [-22.4,3.42,19.5,.6,8,DIM], [-33.2,2.25,3.45,.6,8], [-19.6,3.3,-15.62,1.1,12], [17.4,3.2,-31.62,.9,11],
  [-17,2.9,-31.62,.6,9], [-3.48,3.35,-14.6,.9,11], [18.2,4.55,-6.6,.8,10,DIM], [25.8,4.55,-13.4,.7,10,DIM],
  [20.2,3.45,11.4,.55,8,DIM], [27.6,3.05,18.88,.9,10], [32.62,3.05,9.6,.8,10], [33.2,4.95,-6.6,.8,8,DIM], [28.4,2.4,-4.4,.35,6,DIM,false],
  [-29.88,3.2,19,.8,10], 
  [-10.62,3.2,21.4,.75,10], [9.6,3.1,-.2,.5,9,DIM],
  [26.3,2.62,12.3,.45,7,DIM], [1,2.05,11.62,.4,7,DIM],
  // Candles behind glass: baked glow only, no fixture.
  [-20.4,4.5,32-.45,.16,4,0xffa850,false], [12.1,4.6,24.4,.14,4,0xffa850,false],
]
export const lamps = placed.map(([x,y,z,power,range,color=SODIUM,fixture=true]) => ({ x, y, z, power, range, color: new T.Color(color), fixture }))

const origin = new T.Vector3(-38, 0, -38), size = new T.Vector3(76, 9, 76)
const NX = 96, NY = 13, NZ = 96
export const bakeUniforms = {
  bakeColor: { value: null }, bakeDir: { value: null },
  bakeOrigin: { value: origin }, bakeSize: { value: size }
}

function blocked(solids, ax, ay, az, bx, by, bz) {
  const dx = bx-ax, dy = by-ay, dz = bz-az
  for (const s of solids) {
    let t0 = 0, t1 = .97
    for (let i = 0; i < 3; i++) {
      const a = i === 0 ? ax : i === 1 ? ay : az, d = i === 0 ? dx : i === 1 ? dy : dz
      const lo = s[i], hi = s[i+3]
      if (Math.abs(d) < 1e-6) { if (a < lo || a > hi) { t0 = 2; break } continue }
      let u = (lo-a)/d, v = (hi-a)/d
      if (u > v) { const q = u; u = v; v = q }
      if (u > t0) t0 = u
      if (v < t1) t1 = v
      if (t0 > t1) break
    }
    if (t0 <= t1) return true
  }
  return false
}

export function bakedLight() {
  if (bakeUniforms.bakeColor.value) return
  // The arcade is baked with its passage cut out, the two shutters standing in the mouths.
  const gate = relayShutter, cut = []
  for (const b of boxes) {
    if (b.kind !== 'lodge' || b.x !== gate.x || b.w !== gate.w || Math.abs(b.z-gate.z) >= b.d/2) { cut.push(b); continue }
    const piece = (from, to) => ({ ...b, z: (from+to)/2, d: to-from })
    cut.push(piece(b.z-b.d/2, gate.z-gate.d/2), piece(gate.z+gate.d/2, b.z+b.d/2), { ...b, z: gate.z, d: gate.d, y: gate.h, h: b.h-gate.h })
    for (const s of [-1,1]) cut.push({ x: gate.x+s*(gate.w/2-.05), z: gate.z, w: .1, d: gate.d, h: gate.h })
  }
  const solids = [...cut.filter(b => b.kind !== 'curb' && b.kind !== 'spruce'), ...extensions.ridge.filter(b => b.role === 'deck' || b.role === 'roof')]
    .map(b => [b.x-b.w/2, b.y||0, b.z-b.d/2, b.x+b.w/2, (b.y||0)+b.h, b.z+b.d/2])
  const near = (x, z, r) => solids.filter(s => s[0] < x+r && s[3] > x-r && s[2] < z+r && s[5] > z-r)
  const active = lamps.map(l => ({ ...l, solids: near(l.x, l.z, l.range) }))
  const color = new Uint8Array(NX*NY*NZ*4), dir = new Uint8Array(NX*NY*NZ*4)
  const skyRays = [[0,8,0], [3,4,0], [-3,4,0], [0,4,3], [0,4,-3]]
  for (let k = 0; k < NZ; k++) for (let i = 0; i < NX; i++) {
    const x = origin.x + (i+.5)*size.x/NX, z = origin.z + (k+.5)*size.z/NZ
    const around = near(x, z, 4)
    for (let j = 0; j < NY; j++) {
      const y = (j+.5)*size.y/NY, n = (i + j*NX + k*NX*NY)*4
      let r = 0, g = 0, b = 0, vx = 0, vy = 0, vz = 0, sum = 0, open = 0
      for (const l of active) {
        const dx = l.x-x, dy = l.y-y, dz = l.z-z, d2 = dx*dx+dy*dy+dz*dz
        if (d2 > l.range*l.range) continue
        if (blocked(l.solids, x, y, z, l.x, l.y, l.z)) continue
        const window = 1 - (d2/(l.range*l.range))**2
        // Lamps are shaded from above: the pool falls downward.
        const hood = dy > -.3 ? 1 : .3
        const e = l.power * window*window * hood / (1 + d2*.1)
        r += l.color.r*e; g += l.color.g*e; b += l.color.b*e
        const inv = e/Math.sqrt(d2+.01)
        vx += dx*inv; vy += dy*inv; vz += dz*inv; sum += e
      }
      for (const [ox,oy,oz] of skyRays) if (!blocked(around, x, y, z, x+ox, y+oy, z+oz)) open += .2
      // Square-root encoding keeps the dim end smooth in eight bits.
      color[n] = 255*Math.min(1, Math.sqrt(r)); color[n+1] = 255*Math.min(1, Math.sqrt(g))
      color[n+2] = 255*Math.min(1, Math.sqrt(b)); color[n+3] = 255*open
      const len = Math.hypot(vx, vy, vz) || 1
      dir[n] = 127.5 + 127*vx/len; dir[n+1] = 127.5 + 127*vy/len; dir[n+2] = 127.5 + 127*vz/len
      dir[n+3] = sum ? 255*Math.min(1, len/sum) : 0
    }
  }
  const volume = data => {
    const map = new T.Data3DTexture(data, NX, NY, NZ)
    map.magFilter = map.minFilter = T.LinearFilter
    map.unpackAlignment = 1
    map.needsUpdate = true
    return map
  }
  bakeUniforms.bakeColor.value = volume(color)
  bakeUniforms.bakeDir.value = volume(dir)
}

/** Add the baked lamps, grime and height dirt to a MeshStandardMaterial.
 * Runs after any onBeforeCompile the material already has. */
export function lampLit(material, { gain = 4.2, grime = true } = {}) {
  bakedLight()
  const before = material.onBeforeCompile
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer)
    Object.assign(shader.uniforms, bakeUniforms)
    shader.vertexShader = 'varying vec3 lampPos;\n' + shader.vertexShader.replace('#include <project_vertex>', `
      #include <project_vertex>
      lampPos = (modelMatrix * vec4(transformed, 1.)).xyz;
    `)
    shader.fragmentShader = `
      precision highp sampler3D;
      varying vec3 lampPos;
      uniform sampler3D bakeColor, bakeDir;
      uniform vec3 bakeOrigin, bakeSize;
      float grimeHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float grimeNoise(vec2 p) {
        vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
        return mix(mix(grimeHash(i), grimeHash(i+vec2(1,0)), f.x), mix(grimeHash(i+vec2(0,1)), grimeHash(i+vec2(1,1)), f.x), f.y);
      }
    ` + shader.fragmentShader
      .replace('#include <roughnessmap_fragment>', grime ? `
        #include <roughnessmap_fragment>
        float streak = grimeNoise(vec2((lampPos.x + lampPos.z)*2.3, lampPos.y*.35));
        float blotch = grimeNoise((lampPos.xz + lampPos.yy*.7)*.62);
        float splash = smoothstep(.02, .95, lampPos.y + (blotch-.5)*.8);
        diffuseColor.rgb *= mix(.55, 1.12, blotch) * mix(.72, 1.05, streak) * mix(.48, 1., splash);
        roughnessFactor = clamp(roughnessFactor * mix(.55, 1.05, smoothstep(.2, .8, streak*blotch*1.6)) * mix(.5, 1., splash), .16, 1.);
      ` : '#include <roughnessmap_fragment>')
      .replace('#include <lights_fragment_end>', `
        #include <lights_fragment_end>
        vec3 lampN = inverseTransformDirection(normal, viewMatrix);
        vec3 lampUv = (lampPos + lampN*.45 - bakeOrigin) / bakeSize;
        vec4 lampC = texture(bakeColor, lampUv), lampD = texture(bakeDir, lampUv);
        float facing = mix(.5, clamp(dot(lampN, normalize(lampD.xyz*2.-1.))*.8 + .25, 0., 1.), lampD.a);
        reflectedLight.directDiffuse += lampC.rgb*lampC.rgb * ${gain.toFixed(2)} * facing * diffuseColor.rgb;
        float sky = mix(.2, 1., lampC.a);
        reflectedLight.indirectDiffuse *= sky;
        reflectedLight.indirectSpecular *= mix(.35, 1., lampC.a);
        reflectedLight.directDiffuse *= mix(.45, 1., lampC.a);
      `)
  }
  material.customProgramCacheKey = () => 'blackout-' + gain + grime + before.toString().length
  return material
}
