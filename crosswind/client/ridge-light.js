// Frostline's lamps and lit windows. Every entry here is a thing a player can see
// (ridge-interior.js models the fittings, ridge.js the windows), and nothing else
// lights the station but the sun and the baked sky (ridge-bounce.js).
//
// They are read by three.js's light chunk from one small float texture rather than
// added as PointLights: one loop walks only the lamps of the room a fragment is in,
// players and crates are lit by the same code as the walls, and cover throws a real
// shadow. The loop matters: with a copy of RE_Direct per lamp, the first enemy to
// appear compiled so large a shader that the graphics context was lost. So does the
// texture: as constant arrays the lamps were thousands of lines in every program,
// which was slow to link.
import * as THREE from 'three'
import { boxes } from '../shared/ridge.js'

const amber = [1, .63, .33], oil = [1, .72, .45], fire = [1, .42, .14], dusk = [.34, .5, .86]

// kind: 'pendant' hangs from the ceiling in an enamel shade, 'stove' is a barrel
// stove with an open firebox, 'window' and 'skylight' are the dusk coming in.
const pendant = (x, y, z, power = 14, range = 10, color = amber) => ({ kind: 'pendant', x, y, z, power, range, color })
const stove = (x, z, yaw) => ({ kind: 'stove', x, y: .62, z, yaw, power: 7, range: 5.5, color: fire })
const opening = (x, y, z, power = 3.2, range = 6.5) => ({ kind: 'clerestory', x, y, z, power, range, color: dusk })
const skylight = (x, y, z) => ({ kind: 'skylight', x, y, z, power: 7, range: 8, color: dusk })

const canopies = boxes.filter(b => b.kind === 'canopy')
function lampsFor(b) {
  if (b.w > 16.5) {
    // The middle hall is fought through: a man at the far side has to stand out, so its
    // lamps are strong enough to light boards, posts and beams, and the snow outside
    // throws its light in at the three open sides.
    // Power, not reach, does it: a longer reach puts more cargo in each pixel's shadow loop.
    return [pendant(-4.7, 3.2, -1.6, 32), pendant(4.9, 3.2, -1.5, 32), pendant(-4.5, 3.2, 4.5, 32),
      pendant(2.1, 3.2, 5, 32), pendant(-.3, 3.3, .5, 28, 8, oil), stove(-7.05, -3.05, .8),
      opening(0, 2.3, 6.35, 8.5), opening(-7.3, 2.3, 5.2, 8.5), opening(7.3, 2.3, -2.1, 8.5)]
  }
  if (b.w > 10) {
    // The gallery is where men fight for Site B: its lamps are the big ones.
    return [pendant(18, 3.6, -14.3, 39, 11), pendant(26.3, 3.6, -13.2, 39, 11), pendant(21.3, 3.6, -9.9, 44, 11),
      pendant(17.6, 3.6, -3.3, 37, 11), pendant(26.9, 3.6, -3.6, 37, 11), stove(28.6, -16.85, -.8),
      skylight(22, 4.6, -5.8), skylight(22, 4.6, -12)]
  }
  return [pendant(b.x, b.y - .62, b.z, 9, 6.5, oil)]
}

export const rooms = canopies.map(b => {
  // The inset keeps outside wall faces, which lie on the footprint, in the dusk.
  const inset = b.w > 10 ? .3 : 0
  return {
    box: b,
    min: [b.x - b.w / 2 + inset, -.2, b.z - b.d / 2 + inset],
    max: [b.x + b.w / 2 - inset, b.y + .06, b.z + b.d / 2 - inset],
    lamps: lampsFor(b)
  }
})

export function indoors(x, y, z) {
  return rooms.some(r => x > r.min[0] && x < r.max[0] && y < r.max[1] && z > r.min[2] && z < r.max[2])
}

// An open door is a window the size of the doorway, on the lit room behind it.
const door = (x, z, nx, nz, w) => ({ kind: 'window', x, y: 1.3, z, nx, nz, w, h: 2.6, power: 7, range: 7, bars: false, back: 2.2 })
export const doorways = [
  door(-3.22, 7.55, 0, 1, 3.9), door(4.45, 7.55, 0, 1, 4.1), door(-1.88, -4.55, 0, -1, 3.8),
  door(-8.55, 1.27, -1, 0, 3.8), door(8.55, 1.27, 1, 0, 3.8),
  door(20.7, .35, 0, 1, 4.2), door(25.65, -18.3, 0, -1, 4), door(13.95, -10.5, -1, 0, 4)
]

const n = v => v.toFixed(4)
const vec = a => `vec${a.length}(${a.map(n).join(', ')})`
const cargo = boxes.filter(b => b.kind === 'bin')

// How each kind spreads: a shade throws the light down, a skylight only looks down,
// a stove or a dusk opening spills all round; a lit window is projected through its pane.
const spread = { pendant: 0, lantern: 0, skylight: 1, stove: 2, clerestory: 2, window: 3 }

// The texture is this many texels wide.
const WIDE = 128

// Neither the lamps nor the cargo ever move, so their light is worked out once, at load. A volume
// over the 74 m field holds the light arriving at each point and where it mostly comes from, and
// walls, ground and men alike read it twice. Depth holds four stacks of LAYERS: the light in the
// yard and in the rooms, then the direction of each. ?lamps=live runs the lamp loop per pixel.
const CELL = .25, GRID = 74 / CELL, TALL = .35, LAYERS = 16, LOW = -.05
// How much of light arriving from all sides a surface takes.
const AROUND = .22
const live = /[?&]lamps=live\b/.test(globalThis.location?.search ?? '')

const block = `
// Length of the way from a point to a lamp that lies inside a box of cargo.
float frostBlock(vec3 from, vec3 to, vec3 lo, vec3 hi) {
  vec3 inv = 1. / (to - from);
  vec3 a = (lo - from) * inv, b = (hi - from) * inv;
  vec3 near = min(a, b), far = max(a, b);
  float enter = max(max(near.x, near.y), max(near.z, 0.));
  float leave = min(min(far.x, far.y), min(far.z, 1.));
  return 1. - .93 * smoothstep(0., .22, (leave - enter) * length(to - from));
}
`

// Outdoors the ground is cut into cells, and each holds the lamps that reach into it. Small ones: every lamp
// listed costs every pixel of its cell a texture read, in reach or not.
const cells = 24, side = 74 / cells

// The GLSL for the lamps: `tables` goes at global scope and `field` after three's
// own lights.
export function lampField(shadows, outside = []) {
  const lamps = [], cover = []
  const add = (o, boxesNear) => {
    const window = o.kind === 'window'
    // Cargo that could stand between this source and something it lights.
    const sx = o.x + (window ? o.nx * .25 : 0), sz = o.z + (window ? o.nz * .25 : 0)
    const from = cover.length
    if (shadows) for (const b of boxesNear) {
      if (Math.hypot(b.x - sx, b.z - sz) < o.range * .72) cover.push(cargo.indexOf(b))
    }
    const colour = (o.color ?? amber).map(c => c * o.power)
    lamps.push({
      at: [o.x, o.y, o.z, o.range],
      colour: [...colour, spread[o.kind]],
      face: [o.nx ?? 0, o.nz ?? 0, o.w ?? 0, o.h ?? 0],
      extra: [o.back ?? 1.15, o.bars === false ? 0 : 1, from, cover.length]
    })
  }
  const list = [], starts = [0]
  for (const o of outside) add(o, cargo)
  for (let j = 0; j < cells; j++) {
    for (let i = 0; i < cells; i++) {
      const x = -37 + i * side, z = -37 + j * side
      outside.forEach((o, n) => {
        const dx = Math.max(x - o.x, 0, o.x - x - side), dz = Math.max(z - o.z, 0, o.z - z - side)
        if (Math.hypot(dx, dz) < o.range) list.push(n)
      })
      starts.push(list.length)
    }
  }
  const ranges = rooms.map(room => {
    const from = list.length
    const near = cargo.filter(b => b.x > room.min[0] && b.x < room.max[0] && b.z > room.min[2] && b.z < room.max[2])
    for (const lamp of room.lamps) {
      list.push(lamps.length)
      add(lamp, near)
    }
    return [from, list.length]
  })
  // Lamps take four texels each; the lists are packed four to a texel; then the cargo.
  const data = []
  for (const l of lamps) data.push(...l.at, ...l.colour, ...l.face, ...l.extra)
  const pack = values => {
    const base = data.length / 4
    for (let i = 0; i < Math.ceil(values.length / 4) * 4; i++) data.push(values[i] ?? 0)
    return base
  }
  const at = { list: pack(list), cell: pack(starts), cover: pack(cover) }
  at.lo = data.length / 4
  for (const b of cargo) data.push(b.x - b.w / 2, -.1, b.z - b.d / 2, 0)
  at.hi = data.length / 4
  for (const b of cargo) data.push(b.x + b.w / 2, b.h - .02, b.z + b.d / 2, 0)
  while (data.length % (WIDE * 4)) data.push(0)
  const tables = `
uniform highp sampler2D frostData;
vec4 frostTexel(int i) { return texelFetch(frostData, ivec2(i & ${WIDE - 1}, i >> ${Math.log2(WIDE)}), 0); }
int frostInt(int base, int i) { return int(frostTexel(base + (i >> 2))[i & 3]); }
` + (shadows ? block : '')
  const where = rooms.map((room, i) => `${i ? 'else ' : ''}if (all(greaterThan(frostAt, ${vec(room.min)})) && all(lessThan(frostAt, ${vec(room.max)}))) {
    frostFrom = ${ranges[i][0]}; frostTo = ${ranges[i][1]}; frostRoom = true;
  }`).join('\n  ')
  // Cargo shadow only where there is light enough to see one, easing in so that no edge shows.
  const shade = from_ => !cover.length ? '' : `
    if (lit > .04) {
      for (int j = int(extra.z); j < int(extra.w); j++) {
        int b = frostInt(${at.cover}, j);
        open_ *= frostBlock(${from_}, shadeAt, frostTexel(${at.lo} + b).xyz, frostTexel(${at.hi} + b).xyz);
      }
      open_ = mix(1., open_, smoothstep(.04, .1, lit));
    }`
  const rays = (facing, from_) => `
  for (int k_ = frostFrom; k_ < frostTo; k_++) {
    int i = frostInt(${at.list}, k_) * 4;
    vec4 at = frostTexel(i);
    vec3 rel = frostAt - at.xyz, shadeAt = at.xyz, L;
    float d2 = dot(rel, rel), k = d2 / (at.w * at.w), power;
    if (k >= 1.) continue;
    // Read only for a lamp in reach.
    vec4 colour = frostTexel(i + 1), face = frostTexel(i + 2), extra = frostTexel(i + 3);
    if (colour.w < 2.5) {
      vec3 out_ = vec3(face.x, 0., face.y);
      // A wall lamp does not shine through the wall it is bolted to.
      if (dot(face.xy, face.xy) > 0. && dot(rel + out_ * .47, out_) <= 0.) continue;
      L = -rel * inversesqrt(max(d2, 1e-4));
      ${facing}
      float fade = 1. - k * k;
      float cone = colour.w < .5 ? mix(.15, 1.9, smoothstep(.55, .9, L.y)) : colour.w < 1.5 ? smoothstep(-.05, .7, L.y) : 1.;
      power = fade * fade * cone / (1. + d2 * .5);
    } else {
      // A lit window: a lamp standing back inside the room, seen through the pane, so
      // the patch it throws on the snow has the window's shape and its glazing bars.
      vec3 out_ = vec3(face.x, 0., face.y), along = vec3(face.y, 0., -face.x);
      float front = dot(rel, out_);
      L = normalize(vec3(0., .2, 0.) - rel);
      if (front <= .01) continue;
      ${facing}
      vec3 back = vec3(0., .75, 0.) - out_ * extra.x, ray = rel - back;
      vec3 pane = back + ray * (extra.x / dot(ray, out_));
      float a = dot(pane, along), b = pane.y;
      float soft = .025 + .035 * front;
      float light = (1. - smoothstep(-soft, soft, abs(a) - face.z * .5)) * (1. - smoothstep(-soft, soft, abs(b) - face.w * .5));
      light *= mix(1., (1. - .75 * (1. - smoothstep(.025, .035 + soft, abs(a)))) * (1. - .75 * (1. - smoothstep(.02, .03 + soft, abs(b - face.w * .19)))), extra.y);
      // The room's own brightness spills a little all round the sharp patch.
      light = light * .9 + .14 * smoothstep(0., .9, front);
      power = (1. - k * k) * light / (1. + d2 * .2);
      shadeAt += out_ * .25;
    }
    // Too faint to see: leave before the shadow and the lighting model.
    float lit = power * max(colour.r, max(colour.g, colour.b));
    if (lit < .02) continue;
    float open_ = 1.;${shade(from_)}
`
  // The first-person hands are drawn by a camera at the origin: they are not in a room.
  const here = `#if defined( RE_Direct )
if (dot(viewMatrix[3].xyz, viewMatrix[3].xyz) > .3) {
  vec3 frostAt = ((vec4(geometryPosition, 1.) - viewMatrix[3]) * viewMatrix).xyz;
  vec3 frostN = transformNormalByInverseViewMatrix(geometryNormal, viewMatrix);`
  const field = `
${here}
  ivec2 frostGround = ivec2(clamp((frostAt.xz + 37.) / ${n(side)}, 0., ${n(cells - 1)}));
  int frostAcross = frostGround.y * ${cells} + frostGround.x;
  int frostFrom = frostInt(${at.cell}, frostAcross), frostTo = frostInt(${at.cell}, frostAcross + 1);
  bool frostRoom = false;
  ${where}
${rays('if (dot(frostN, L) <= 0.) continue;', 'frostAt + frostN * .05')}    directLight.color = colour.rgb * (power * open_);
    directLight.direction = normalize((viewMatrix * vec4(L, 0.)).xyz);
    // Out in the yard snow, timber and stone are too rough to show a lamp's glint: diffuse light alone.
    // Indoors the sheen of the lamps on the boards is seen, so a room keeps the whole model.
    #ifdef STANDARD
    if (!frostRoom && material.metalness < .1 && material.roughness > .45) {
      reflectedLight.directDiffuse += saturate(dot(geometryNormal, directLight.direction)) * directLight.color * BRDF_Lambert(material.diffuseContribution);
      continue;
    }
    #endif
    RE_Direct(directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
  }
}
#endif
`
  // The volume, one layer a draw. A point just inside a crate is moved out through its nearest face,
  // so that no face reads the dark within; deeper points stay dark, as a recessed panel is.
  const out_ = cover.length ? `
  for (int b = 0; b < ${cargo.length}; b++) {
    vec3 lo = frostTexel(${at.lo} + b).xyz, hi = frostTexel(${at.hi} + b).xyz;
    if (all(greaterThan(frostAt, lo)) && all(lessThan(frostAt, hi))) {
      vec3 a = frostAt - lo, c = hi - frostAt;
      float m = min(min(a.x, c.x), min(c.y, min(a.z, c.z)));
      if (m > ${n(CELL / 2)}) continue;
      if (m == a.x) frostAt.x = lo.x - .02; else if (m == c.x) frostAt.x = hi.x + .02;
      else if (m == c.y) frostAt.y = hi.y + .04; else if (m == a.z) frostAt.z = lo.z - .02; else frostAt.z = hi.z + .02;
    }
  }` : ''
  const near = rooms.map((room, i) => `if (all(greaterThan(frostAt, ${vec(room.min.map(v => v - .6))})) && all(lessThan(frostAt, ${vec(room.max.map(v => v + .6))}))) {
      frostFrom = ${ranges[i][0]}; frostTo = ${ranges[i][1]};
    }`).join('\n    else ')
  const bake = `precision highp float;
precision highp int;
precision highp sampler2D;
${tables}
uniform int frostPass;
uniform float frostLayer;
out vec4 frostOut;
void main() {
  // The ground has the bottom layer to itself: it is worked out at the ground.
  vec3 frostAt = vec3(gl_FragCoord.x * ${n(CELL)} - 37., frostLayer < .5 ? .02 : ${n(LOW)} + (frostLayer + .5) * ${n(TALL)}, gl_FragCoord.y * ${n(CELL)} - 37.);
  ${out_}
  int frostFrom = 0, frostTo = 0;
  if ((frostPass & 1) == 0) {
    ivec2 frostGround = ivec2(clamp((frostAt.xz + 37.) / ${n(side)}, 0., ${n(cells - 1)}));
    int frostAcross = frostGround.y * ${cells} + frostGround.x;
    frostFrom = frostInt(${at.cell}, frostAcross); frostTo = frostInt(${at.cell}, frostAcross + 1);
  } else {
    ${near}
  }
  vec4 sum = vec4(0.);
  vec3 way = vec3(0.);
${rays('', 'frostAt')}    vec3 c = colour.rgb * (power * open_);
    float w = dot(c, vec3(.2126, .7152, .0722));
    sum += vec4(c, w);
    way += L * w;
  }
  frostOut = frostPass < 2 ? sum : vec4(way, 0.);
}`
  const inside = rooms.map(room => `all(greaterThan(frostAt, ${vec(room.min)})) && all(lessThan(frostAt, ${vec(room.max)}))`).join('\n    || ')
  const baked = `
${here}
  bool frostRoom = ${inside};
  // Off the surface, so that the far side of a crate is not read: half a cell sideways, less upright,
  // or the underside of a lamp's own hood is read from below the lamp.
  vec3 frostP = frostAt + frostN * vec3(${n(CELL / 2)}, ${n(TALL / 4)}, ${n(CELL / 2)});
  vec2 frostUv = (frostP.xz + 37.) / 74.;
  float frostH = clamp((frostP.y - ${n(LOW)}) / ${n(TALL)}, .5, ${n(LAYERS - .5)});
  float frostSlab = frostRoom ? 1. : 0.;
  vec4 frostSum = texture(frostLight, vec3(frostUv, (frostSlab * ${n(LAYERS)} + frostH) / ${n(4 * LAYERS)}));
  if (frostSum.a > .004) {
    vec3 way = texture(frostLight, vec3(frostUv, ((frostSlab + 2.) * ${n(LAYERS)} + frostH) / ${n(4 * LAYERS)})).xyz / frostSum.a;
    float one = min(length(way), 1.);
    // Light reaching an underside comes from below; the cells beside a lamp's own hood can say otherwise.
    if (frostN.y < -.5) way.y = -abs(way.y);
    vec3 light = frostSum.rgb * (1. - smoothstep(${n(LOW + LAYERS * TALL - .2)}, ${n(LOW + LAYERS * TALL + 1.2)}, frostP.y));
    vec3 around = light * (${n(AROUND)} * (1. - one));
    directLight.color = light * one;
    directLight.direction = normalize((viewMatrix * vec4(way + vec3(0., 1e-5, 0.), 0.)).xyz);
    #ifdef STANDARD
    reflectedLight.directDiffuse += around * BRDF_Lambert(material.diffuseContribution);
    // Out in the yard, as ever, rough surfaces take diffuse light alone.
    if (!frostRoom && material.metalness < .1 && material.roughness > .45)
      reflectedLight.directDiffuse += saturate(dot(geometryNormal, directLight.direction)) * directLight.color * BRDF_Lambert(material.diffuseContribution);
    else {
      RE_Direct(directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
    }
    #else
    reflectedLight.directDiffuse += around * BRDF_Lambert(material.diffuseColor);
    RE_Direct(directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
    #endif
  }
}
#endif
`
  return { tables, field, bake, baked, data: new Float32Array(data), lamps: lamps.length, list, starts, at }
}

let stock, volume
// Must run before the first Frostline material compiles. One map per page load.
export function lightRooms(low, outside = []) {
  stock ??= { begin: THREE.ShaderChunk.lights_fragment_begin, pars: THREE.ShaderChunk.lights_pars_begin }
  const { tables, field, bake, baked, data } = lampField(!low, [...outside, ...doorways])
  const texture = new THREE.DataTexture(data, WIDE, data.length / 4 / WIDE, THREE.RGBAFormat, THREE.FloatType)
  texture.name = 'Frostline / lamps'
  texture.needsUpdate = true
  let uniform = 'frostData'
  /** @type {THREE.Texture} */
  let value = texture
  if (!live) {
    const target = new THREE.WebGL3DRenderTarget(GRID, GRID, 4 * LAYERS,
      { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter })
    value = target.texture
    value.name = 'Frostline / lamp light'
    // Three would hand each material an empty copy of a drawn texture: hand on this one.
    value.isRenderTargetTexture = false
    Object.assign(value, { clone: () => target.texture })
    uniform = 'frostLight'
    const material = new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false,
      uniforms: { frostData: { value: texture }, frostPass: { value: 0 }, frostLayer: { value: 0 } },
      vertexShader: 'in vec3 position; void main() { gl_Position = vec4(position, 1.); }',
      fragmentShader: bake
    })
    volume = { target, material }
  }
  // Three clones these for every built-in material it compiles, walls and men alike.
  for (const id of ['standard', 'physical', 'lambert', 'phong', 'toon']) THREE.ShaderLib[id].uniforms[uniform] = { value }
  // Three's chunks can end on a directive with no newline; ours must start on a line of its own.
  THREE.ShaderChunk.lights_pars_begin = stock.pars + '\n' + (live ? tables : 'uniform highp sampler3D frostLight;\n')
  THREE.ShaderChunk.lights_fragment_begin = stock.begin + '\n' + (live ? field : baked)
}

// Fills the volume, once, behind the loading card, before anything is drawn with it.
export function bakeLamps(renderer) {
  // The tests configure the map's lights with a bare stand-in for the renderer.
  if (!volume || !renderer.getRenderTarget) return
  const { target, material } = volume
  const scene = new THREE.Scene(), camera = new THREE.Camera()
  const corners = new THREE.BufferGeometry()
  corners.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3))
  const sheet = new THREE.Mesh(corners, material)
  sheet.frustumCulled = false
  scene.add(sheet)
  const fill = () => {
    const was = renderer.getRenderTarget(), clear = renderer.autoClear
    renderer.autoClear = false
    for (let pass = 0; pass < 4; pass++) {
      for (let layer = 0; layer < LAYERS; layer++) {
        material.uniforms.frostPass.value = pass
        material.uniforms.frostLayer.value = layer
        renderer.setRenderTarget(target, pass * LAYERS + layer)
        renderer.render(scene, camera)
      }
    }
    renderer.setRenderTarget(was)
    renderer.autoClear = clear
  }
  fill()
  // A lost graphics context comes back with the volume empty.
  renderer.domElement?.addEventListener('webglcontextrestored', fill)
}
