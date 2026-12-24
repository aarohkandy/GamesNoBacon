// The village across the valley from the lookout, 100 to 200 m off and built at
// that size: farmhouses, barns, a church, an inn and the halt, gathered in
// knots along the road that climbs the slope. From the station it is only snow on
// roofs, smoke and lit windows, standing in the valley's mist: no trim, no shutters,
// nothing with a hard edge to make it read as a model. One lit batch, one of smoke.
import * as THREE from 'three'
import { District } from './scenery-mesh.js'
import { aerial } from './alpine-weather.js'

const v = (x, y, z) => new THREE.Vector3(x, y, z)
// Window light is brighter than white, which the shader reads as self-lit.
const lamp = [new THREE.Color(2.3, 1.1, .36), new THREE.Color(1.7, .76, .22), new THREE.Color(2.7, 1.55, .62), new THREE.Color(1.2, .5, .17)]
const snow = 0xdfe8f2, snowShade = 0xc2d0e2, soot = 0x2b2421, stone = 0x77716c
// The lookout the village is composed for.
const eye = v(-32, 1.6, 9)

export const road = [[-101, -104], [-113, -74], [-120, -46], [-133, -24], [-128, 0], [-136, 22], [-153, 33], [-171, 26],
  [-176, 6], [-187, -12], [-201, -22], [-216, -46]]

// [kind, x, z, yaw, extra]. Yaw 0 turns a gable to the lookout, a quarter turn the long side.
export const plots = /** @type {[string, number, number, number][]} */ ([
  // The halt under the cableway, with its goods shed.
  ['halt', -112, -52, 1.35], ['shed', -110, -68, .3], ['farm', -128, -61, -.2], ['barn', -141, -54, 1.2],
  // Lower hamlet by the bend.
  ['chalet', -121, -12, .15], ['stone', -117, 4, 1.45], ['chalet', -123, 14, -.35], ['shed', -116, 21, 1.1],
  ['stone', -141, -14, 1.7], ['barn', -143, -30, .25],
  // Church, inn and the houses round them.
  ['church', -150, 8, .1], ['inn', -145, 46, 1.62], ['stone', -156, 19, -.15], ['chalet', -149, -5, .5],
  ['stone', -137, 37, 1.25], ['chalet', -163, 41, .2], ['shed', -160, 49, -.4],
  // Upper farms, apart from one another.
  ['farm', -181, 37, .9], ['barn', -186, 25, -.25], ['chalet', -170, -8, 1.3], ['chalet', -194, -31, .2],
  ['barn', -205, -12, 1.4], ['farm', -178, -48, -.5], ['shed', -172, -58, .8],
  // Outliers along the valley.
  ['chalet', -116, 55, .4], ['barn', -128, 70, 1.3], ['farm', -152, 77, .1], ['shed', -107, 36, .2],
  ['chalet', -106, -28, 1.9], ['barn', -178, 66, .7]
])

const kinds = {
  chalet: { w: 9.5, d: 8, h: 5.2, pitch: .46, wall: [0x5e3f2c, 0x71503a, 0x4c3428], rows: 2, balcony: true, chimneys: 1, plinth: true },
  farm: { w: 13, d: 9, h: 5.6, pitch: .7, wall: [0xb9ab93, 0x9d8d76], rows: 2, chimneys: 2, shutters: true },
  stone: { w: 8, d: 6.6, h: 5.8, pitch: .92, wall: [0xa39b8c, 0x8b7d6c, 0xc2b399, 0x93654c], rows: 2, chimneys: 1, shutters: true },
  barn: { w: 12, d: 8.6, h: 4.4, pitch: .68, wall: [0x392d26, 0x46362a, 0x2f2723], rows: 1, barn: true },
  shed: { w: 5, d: 4, h: 2.6, pitch: .55, wall: [0x43342a, 0x54412f], rows: 1, barn: true },
  inn: { w: 22, d: 10.5, h: 9.2, pitch: .62, wall: [0xbca883], rows: 3, chimneys: 3, shutters: true, dormers: 4 },
  halt: { w: 15, d: 6, h: 3.8, pitch: .42, wall: [0x8d5f45], rows: 1, chimneys: 2, canopy: true },
  church: { w: 17, d: 8.4, h: 6.4, pitch: .9, wall: [0x6f6a63], rows: 1, tall: true, tower: true }
}

function builder(mesh, x, y, z, yaw) {
  const c = Math.cos(yaw), s = Math.sin(yaw)
  const p = (u, h, w) => v(x + u * c + w * s, y + h, z - u * s + w * c)
  const quad = (a, b, c2, d, paint) => {
    mesh.triangle(a, b, c2, paint)
    mesh.triangle(a, c2, d, paint)
  }
  function box(u0, u1, h0, h1, w0, w1, paint) {
    const q = (i, j, k) => p(i ? u1 : u0, j ? h1 : h0, k ? w1 : w0)
    quad(q(0, 0, 1), q(1, 0, 1), q(1, 1, 1), q(0, 1, 1), paint)
    quad(q(1, 0, 0), q(0, 0, 0), q(0, 1, 0), q(1, 1, 0), paint)
    quad(q(1, 0, 1), q(1, 0, 0), q(1, 1, 0), q(1, 1, 1), paint)
    quad(q(0, 0, 0), q(0, 0, 1), q(0, 1, 1), q(0, 1, 0), paint)
    quad(q(0, 1, 1), q(1, 1, 1), q(1, 1, 0), q(0, 1, 0), paint)
  }
  return { p, quad, box }
}

// A gable roof along u, snow above, dark timber at the eaves and barge boards.
function roof(b, w, d, h, pitch, over, gable) {
  const rise = Math.tan(pitch) * d / 2, run = d / 2 + over, low = h - Math.tan(pitch) * over
  const u = w / 2 + over
  for (const s of [-1, 1]) {
    const a = b.p(-u, low + .32, s * run), c = b.p(u, low + .32, s * run)
    const top0 = b.p(-u, h + rise + .32, 0), top1 = b.p(u, h + rise + .32, 0)
    b.quad(a, c, top1, top0, s > 0 ? snow : snowShade)
    b.quad(b.p(-u, low, s * run), b.p(u, low, s * run), c, a, soot)
    for (const e of [-u, u]) {
      b.quad(b.p(e, low, s * run), b.p(e, low + .32, s * run), b.p(e, h + rise + .32, 0), b.p(e, h + rise, 0), soot)
    }
    b.quad(b.p(-u, low, s * run), b.p(u, low, s * run), b.p(u, h, s * d / 2), b.p(-u, h, s * d / 2), 0x1d1714)
  }
  for (const e of [-w / 2, w / 2]) {
    const a = b.p(e, h, -d / 2), c = b.p(e, h, d / 2), t = b.p(e, h + rise, 0)
    b.quad(a, c, t, t, gable)
  }
  return rise
}

function house(mesh, plot, ground, random, chimneys) {
  const [kind, x, z, yaw] = plot
  const k = kinds[kind]
  const { w, d, h } = k
  const c = Math.cos(yaw), s = Math.sin(yaw)
  let low = Infinity, high = -Infinity
  for (const [i, j] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) {
    const at = ground(x + i * w / 2 * c + j * d / 2 * s, z - i * w / 2 * s + j * d / 2 * c)
    low = Math.min(low, at)
    high = Math.max(high, at)
  }
  const floor = high - (high - low) * .55
  const b = builder(mesh, x, floor, z, yaw)
  const wall = k.wall[Math.floor(random() * k.wall.length)]
  b.box(-w / 2 - .14, w / 2 + .14, low - floor - .7, .75, -d / 2 - .14, d / 2 + .14, stone)
  b.box(-w / 2, w / 2, .75, h, -d / 2, d / 2, wall)
  const rise = roof(b, w, d, h, k.pitch, kind === 'chalet' || kind === 'farm' ? .95 : .5, wall)

  // Only walls the lookout can see get openings.
  const sides = [
    { n: [c, -s], at: (a, up, out) => b.p(w / 2 + out, up, a), span: d, gable: true },
    { n: [-c, s], at: (a, up, out) => b.p(-w / 2 - out, up, -a), span: d, gable: true },
    { n: [s, c], at: (a, up, out) => b.p(a, up, d / 2 + out), span: w },
    { n: [-s, -c], at: (a, up, out) => b.p(-a, up, -d / 2 - out), span: w }
  ].filter(side => side.n[0] * (eye.x - x) + side.n[1] * (eye.z - z) > 0)
  for (const side of sides) {
    const panel = (a, up, width, height, out, paint) => b.quad(
      side.at(a - width / 2, up - height / 2, out), side.at(a + width / 2, up - height / 2, out),
      side.at(a + width / 2, up + height / 2, out), side.at(a - width / 2, up + height / 2, out), paint)
    if (k.barn) {
      // A lantern only now and then.
      if (random() < .2) panel(-side.span * .3, 2, .55, .6, .07, lamp[3])
      continue
    }
    const columns = Math.max(2, Math.round(side.span / (k.tall ? 3.4 : 2.45)))
    const storey = (h - .9) / k.rows
    for (let row = 0; row < k.rows; row++) {
      for (let col = 0; col < columns; col++) {
        const a = ((col + .5) / columns - .5) * (side.span - .8) + (random() - .5) * .16
        const up = .9 + storey * (row + .52)
        const width = k.tall ? .95 : .9, height = k.tall ? storey * .64 : Math.min(1.25, storey * .52)
        // Some windows burn; the rest are lost in the dark of the wall.
        if (random() < (row === 0 ? .52 : .36)) panel(a, up, width, height, .075, lamp[Math.floor(random() * lamp.length)])
      }
    }
    if (side.gable && rise > 2 && !k.tall && random() < .3) panel(0, h + rise * .34, .66, .7, .07, lamp[1])
    if (k.balcony && side.gable) {
      const up = .9 + storey
      b.quad(side.at(-side.span / 2, up, 0), side.at(side.span / 2, up, 0), side.at(side.span / 2, up, .95), side.at(-side.span / 2, up, .95), snow)
    }
  }
  for (let i = 0; i < (k.dormers || 0); i++) {
    const u = ((i + .5) / k.dormers - .5) * (w - 2)
    for (const way of [-1, 1]) {
      if (way * (s * (eye.x - x) + c * (eye.z - z)) <= 0) continue
      const front = way * (d / 2 - 1.1), up = h + Math.tan(k.pitch) * 1.1 + .2
      b.box(u - .7, u + .7, up, up + 1.35, Math.min(front, front - way * 1.6), Math.max(front, front - way * 1.6), wall)
      b.box(u - .9, u + .9, up + 1.35, up + 1.62, Math.min(front + way * .2, front - way * 2), Math.max(front + way * .2, front - way * 2), snow)
      if (random() < .35) {
        b.quad(b.p(u - .34, up + .28, front + way * .03), b.p(u + .34, up + .28, front + way * .03),
          b.p(u + .34, up + 1.08, front + way * .03), b.p(u - .34, up + 1.08, front + way * .03), lamp[0])
      }
    }
  }
  for (let i = 0; i < (k.chimneys || 0); i++) {
    const u = ((i + .5) / k.chimneys - .5) * w * .72, off = (i % 2 ? -1 : 1) * d * .16
    const top = h + rise + .9
    b.box(u - .35, u + .35, h + .2, top, off - .35, off + .35, 0x6d5c55)
    b.box(u - .45, u + .45, top, top + .18, off - .45, off + .45, 0x33302f)
    b.box(u - .4, u + .4, top + .18, top + .3, off - .4, off + .4, snow)
    if (random() < .72) chimneys.push(b.p(u, top + .35, off))
  }
  if (k.canopy) {
    // Platform roof on posts, facing the lookout's side.
    const way = s * (eye.x - x) + c * (eye.z - z) > 0 ? 1 : -1
    const near = way * d / 2, far = way * (d / 2 + 2.6)
    b.box(-w / 2 - .5, w / 2 + .5, 2.75, 2.92, Math.min(near, far), Math.max(near, far), snow)
    b.box(-w / 2 - .5, w / 2 + .5, 2.55, 2.75, far - .08, far + .08, soot)
    for (let u = -w / 2; u <= w / 2; u += w / 5) b.box(u - .08, u + .08, -.4, 2.6, far - .08, far + .08, soot)
    b.box(-w / 2 - 1, w / 2 + 1, low - floor - .4, .12, Math.min(near, way * (d / 2 + 3.4)), Math.max(near, way * (d / 2 + 3.4)), 0x8f9299)
    for (const u of [-w * .3, w * .3]) b.box(u - .16, u + .16, 2.2, 2.52, far - .16, far + .16, lamp[2])
  }
  if (k.tower) {
    const u = w / 2 + 2.1
    b.box(u - 2.5, u + 2.5, low - floor - .7, 12.5, -2.5, 2.5, wall)
    b.box(u - 2.72, u + 2.72, 12.5, 12.85, -2.72, 2.72, snowShade)
    for (const [du, dw] of [[2.53, 0], [0, 2.53], [0, -2.53]]) {
      // The clock, lit from behind.
      b.box(u + du - (du ? .05 : .6), u + du + (du ? .05 : .6), 9.4, 10.6, dw - (du ? .6 : .05), dw + (du ? .6 : .05), lamp[3])
    }
    const tip = b.p(u, 19.5, 0)
    for (let i = 0; i < 8; i++) {
      const a0 = i / 8 * Math.PI * 2, a1 = (i + 1) / 8 * Math.PI * 2
      mesh.triangle(b.p(u + Math.cos(a0) * 2.9, 12.8, Math.sin(a0) * 2.9), tip, b.p(u + Math.cos(a1) * 2.9, 12.8, Math.sin(a1) * 2.9), i % 2 ? snowShade : 0x2c3843)
    }
  }
}

function lane(mesh, ground, lamps) {
  const curve = new THREE.CatmullRomCurve3(road.map(([x, z]) => v(x, 0, z)))
  const count = Math.ceil(curve.getLength() / 3)
  let last
  for (let i = 0; i <= count; i++) {
    const at = curve.getPointAt(i / count), way = curve.getTangentAt(i / count)
    const row = [-2.1, -.55, .55, 2.1].map(o => {
      const x = at.x - way.z * o, z = at.z + way.x * o
      return v(x, ground(x, z) + .28, z)
    })
    if (last) {
      // Two dark ruts either side of a snowy crown.
      for (const [k, paint] of [[0, 0x65718a], [1, 0xb9c6d9], [2, 0x65718a]]) {
        mesh.triangle(last[k], row[k + 1], row[k], paint)
        mesh.triangle(last[k], last[k + 1], row[k + 1], paint)
      }
    }
    last = row
    if (i % 9 === 4) lamps.push(v(at.x - way.z * 3, ground(at.x, at.z), at.z + way.x * 3))
  }
}

function fences(mesh, ground, random) {
  for (const [x0, z0, x1, z1] of [[-108, -20, -108, 16], [-124, 26, -138, 44], [-160, -16, -182, -26],
    [-132, -44, -156, -38], [-168, 48, -196, 44], [-104, 46, -112, 76], [-190, 0, -214, 8]]) {
    const n = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 2.6)
    let last
    for (let i = 0; i <= n; i++) {
      const x = x0 + (x1 - x0) * i / n, z = z0 + (z1 - z0) * i / n, y = ground(x, z)
      const top = v(x + (random() - .5) * .2, y + 1.15, z)
      const b = builder(mesh, x, y, z, 0)
      b.box(-.08, .08, -.3, 1.2, -.08, .08, 0x2e241d)
      if (last) {
        for (const drop of [0, .45]) {
          mesh.triangle(v(last.x, last.y - drop, last.z), v(top.x, top.y - drop, top.z), v(top.x, top.y - drop - .11, top.z), 0x3a2e25)
          mesh.triangle(v(last.x, last.y - drop, last.z), v(top.x, top.y - drop - .11, top.z), v(last.x, last.y - drop - .11, last.z), 0x3a2e25)
        }
      }
      last = top
    }
  }
}

// Spruces standing among the houses; the forest plants them with its own atlas.
export function villageTrees(random) {
  const spots = []
  for (let n = 0; n < 420 && spots.length < 190; n++) {
    const x = -96 - random() * 126, z = random() * 190 - 98
    const woodland = Math.sin(x * .071 + z * .049) + Math.sin(z * .083 - x * .031)
    if (woodland < .25) continue
    if (plots.some(([, px, pz]) => Math.hypot(px - x, pz - z) < 13)) continue
    if (road.some(([px, pz]) => Math.hypot(px - x, pz - z) < 9)) continue
    spots.push([x, z, 4.5 + random() * 7])
  }
  return spots
}

// Snow mist lying in the valley: thickest low down and far off, so only what is high
// or bright stands clear of it.
export const valleyMist = `
  float valleyMist(vec3 at) {
    float far = 1. - exp(-max(0., distance(at, cameraPosition) - 55.) / 105.);
    return far * (1. - .34 * smoothstep(-4., 22., at.y));
  }
`

const villageMaterial = uniforms => new THREE.ShaderMaterial({
  name: 'Frostline / village at dusk',
  uniforms,
  vertexColors: true,
  side: THREE.DoubleSide,
  vertexShader: `
    varying vec3 world;
    varying vec3 tone;
    varying vec3 facing;
    void main() {
      tone = color;
      facing = normal;
      world = position;
      gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.);
    }
  `,
  fragmentShader: `
    varying vec3 world;
    varying vec3 tone;
    varying vec3 facing;
    uniform vec3 mist;
    uniform vec3 glowAt;
    uniform vec3 sunLight;
    uniform float nightMix;
    uniform vec3 nightZenith;
    uniform vec3 nightHorizon;
    ${valleyMist}
    void main() {
      vec3 n = normalize(gl_FrontFacing ? facing : -facing);
      vec3 colour;
      if (tone.r > 1.) colour = tone * .95;
      else {
        // The night's own sky from above and its own low sun: snow takes both, and
        // walls turned from them go nearly black, so a house is its roof and windows.
        vec3 sky = mix(vec3(.17, .24, .4), mix(nightHorizon, nightZenith, .4) * 1.5, nightMix);
        float up = .5 + .5 * n.y;
        colour = tone * (sky * up * up * 1.4 + sunLight * .3 * max(0., dot(n, normalize(glowAt))));
      }
      float veil = valleyMist(world);
      // Lit glass carries further through the air than a painted wall.
      gl_FragColor = vec4(mix(colour, mist * 1.12, veil * (tone.r > 1. ? .35 : 1.)), 1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }
  `
})

function smoke(scene, chimneys, uniforms, low) {
  const puffs = low ? 5 : 9
  const base = [], corner = [], phase = [], index = []
  chimneys.forEach((at, n) => {
    for (let i = 0; i < puffs; i++) {
      const start = base.length / 3
      for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        base.push(at.x, at.y, at.z)
        corner.push(a, b)
        phase.push(i / puffs + n * .137)
      }
      index.push(start, start + 1, start + 2, start, start + 2, start + 3)
    }
  })
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(base, 3))
  geometry.setAttribute('corner', new THREE.Float32BufferAttribute(corner, 2))
  geometry.setAttribute('phase', new THREE.Float32BufferAttribute(phase, 1))
  geometry.setIndex(index)
  const mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
    name: 'Frostline / chimney smoke',
    uniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: `
      uniform float time;
      attribute vec2 corner;
      attribute float phase;
      varying vec2 at;
      varying float age;
      varying vec3 world;
      void main() {
        age = fract(phase + time * .055);
        at = corner;
        // Up from the pot, then bent over by the same wind that drives the snow.
        vec3 p = position + vec3(age * age * 9. + sin(phase * 40. + age * 5.) * .7 * age,
          age * 8.5 - age * age * 2.5, age * age * 3.5);
        world = p;
        vec4 eye = viewMatrix * vec4(p, 1.);
        eye.xy += corner * (.45 + age * 2.7);
        gl_Position = projectionMatrix * eye;
      }
    `,
    fragmentShader: `
      varying vec2 at;
      varying float age;
      varying vec3 world;
      uniform sampler2D weather;
      uniform vec3 mist;
      uniform vec3 sunPosition;
      ${aerial}
      uniform vec3 nightDim;
      void main() {
        float curl = texture2D(weather, at * .19 + vec2(age * .7, world.x * .03)).r;
        float body = smoothstep(1., .15, length(at) + (curl - .5) * 1.3);
        float alpha = body * smoothstep(0., .08, age) * (1. - age) * .55;
        vec3 colour = aerial(vec3(.2, .23, .3) + vec3(.09, .04, .02) * (1. - age), world, mist, normalize(sunPosition));
        gl_FragColor = vec4(colour * nightDim, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  }))
  mesh.name = 'Frostline chimney smoke'
  mesh.frustumCulled = false
  scene.add(mesh)
}

export function village(scene, ground, random, contact, uniforms, low) {
  const mesh = new District()
  const chimneys = [], lamps = []
  lane(mesh, ground, lamps)
  for (const plot of plots) {
    house(mesh, plot, ground, random, chimneys)
    const k = kinds[plot[0]]
    contact(plot[1], plot[2], Math.max(k.w, k.d) * .55, k.h + 2, .7)
  }
  for (const at of lamps) {
    const b = builder(mesh, at.x, at.y, at.z, 0)
    b.box(-.09, .09, -.2, 3.6, -.09, .09, 0x1a1a1c)
    b.box(-.24, .24, 3.6, 4.05, -.24, .24, lamp[2])
    b.box(-.34, .34, 4.05, 4.16, -.34, .34, soot)
  }
  fences(mesh, ground, random)
  const batch = /** @type {THREE.Mesh<THREE.BufferGeometry, THREE.Material>} */ (mesh.finish(scene, 'Village on the opposite slope'))
  ;/** @type {THREE.Material} */ (batch.material).dispose()
  batch.material = villageMaterial(uniforms)
  smoke(scene, chimneys, uniforms, low)
}
