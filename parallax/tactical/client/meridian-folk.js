// People seen as outlines with a lantern each: the back of the crowd on the pier and those at the Morrow's rail.
// One mesh and one set of halos however many, no light of their own: the lantern's warmth is painted on the side
// that faces it, low and raised, and `raise(k)` lifts every lamp, each a little after the last.
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { rand } from './meridian-stone.js'

const UP = new THREE.Vector3(0, 1, 0)
const COATS = [0x273040, 0x3b2b22, 0x4a2620, 0x2c3327, 0x35343a, 0x1f2b36, 0x52402c]
// How far a raised lamp goes up.
const LIFT = 1.02

let halo = null
function haloMap() {
  if (halo) return halo
  const size = 64, data = new Uint8Array(size * size * 4)
  for (let i = 0; i < size * size; i++) {
    const r = Math.hypot((i % size + .5) / size * 2 - 1, (Math.floor(i / size) + .5) / size * 2 - 1)
    const a = Math.max(0, 1 - r)
    data.set([255, 255, 255, 255 * Math.min(1, a * a * a * 1.3 + Math.exp(-r * r * 60))], i * 4)
  }
  halo = new THREE.DataTexture(data, size, size)
  halo.magFilter = halo.minFilter = THREE.LinearFilter
  halo.needsUpdate = true
  return halo
}

/** Soft warm points of light; `positions` may be moved later. */
export function glows(positions, size, colour = 0xff9a40) {
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  const points = new THREE.Points(geometry, new THREE.PointsMaterial({
    map: haloMap(), color: colour, size, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }))
  points.frustumCulled = false
  return points
}

/** @param {{x:number, y:number, z:number, face:number, scale?:number}[]} list  face: the way they look, 0 = +Z
 *  @param {string} name */
export function createFolk(list, name, seed = 7) {
  const random = rand(seed), parts = [], lamps = []
  const part = new THREE.Matrix4(), turn = new THREE.Quaternion()
  for (const who of list) {
    const scale = who.scale ?? 1, mine = random(), stagger = random()
    const coat = COATS[Math.floor(mine * COATS.length)]
    const hold = random() < .5 ? -1 : 1, wide = .9 + random() * .25
    const low = new THREE.Vector3(.27 * hold, .92, .3), high = low.clone().setY(low.y + LIFT)
    const stand = new THREE.Matrix4().compose(new THREE.Vector3(who.x, who.y, who.z),
      new THREE.Quaternion().setFromAxisAngle(UP, who.face), new THREE.Vector3(scale, scale, scale))
    // lift: how much of the raise each vertex takes. `own`: it gives light and takes none.
    const add = (geometry, matrix, tint, lift = (/** @type {THREE.Vector3} */ _v) => 0, own = false) => {
      const g = geometry.index ? geometry.toNonIndexed() : geometry
      if (g !== geometry) geometry.dispose()
      g.applyMatrix4(matrix)
      const p = g.attributes.position, n = g.attributes.normal, count = p.count
      const colour = new Float32Array(count * 3), raised = new Float32Array(count * 3), weight = new Float32Array(count)
      const base = new THREE.Color(tint), v = new THREE.Vector3(), normal = new THREE.Vector3(), to = new THREE.Vector3()
      for (let i = 0; i < count; i++) {
        v.fromBufferAttribute(p, i)
        normal.fromBufferAttribute(n, i)
        const k = weight[i] = lift(v)
        for (const up of [0, 1]) {
          const into = up ? raised : colour
          if (own) { into.set([base.r, base.g, base.b], i * 3); continue }
          to.copy(up ? high : low).sub(v)
          to.y -= k * LIFT * up
          const d = to.length(), facing = Math.max(0, normal.dot(to.divideScalar(d || 1)))
          const warm = (.08 + facing) / (1 + d * d * 4.5) * 2.6
          // The sky behind them: a thin cold edge along heads and shoulders, so the outline holds.
          const sky = Math.max(0, normal.y) * .9 + Math.max(0, -normal.z) * .25
          into.set([
            base.r * (.12 + warm * 1.9) + sky * .009,
            base.g * (.14 + warm * .9) + sky * .014,
            base.b * (.2 + warm * .34) + sky * .028], i * 3)
        }
      }
      g.deleteAttribute('uv')
      g.applyMatrix4(stand)
      g.setAttribute('color', new THREE.BufferAttribute(colour, 3))
      g.setAttribute('raised', new THREE.BufferAttribute(raised, 3))
      g.setAttribute('lift', new THREE.BufferAttribute(weight, 1))
      g.setAttribute('later', new THREE.BufferAttribute(new Float32Array(count).fill(stagger), 1))
      parts.push(g)
    }
    const put = (x, y, z, sx = 1, sy = 1, sz = 1) => part.compose(new THREE.Vector3(x, y, z), turn.identity(), new THREE.Vector3(sx, sy, sz))
    const limb = (a, b, radius, tint, lift) => {
      const from = new THREE.Vector3(...a), way = new THREE.Vector3(...b).sub(from), length = way.length()
      part.compose(from.addScaledVector(way, .5), turn.setFromUnitVectors(UP, way.divideScalar(length)), new THREE.Vector3(1, 1, 1))
      add(new THREE.CylinderGeometry(radius * .8, radius, length, 6, 2), part, tint, lift)
    }
    for (const side of [-1, 1]) limb([side * .1, 0, 0], [side * .09, .84, 0], .075, 0x14110f)
    const hem = .55 + random() * .2
    add(new THREE.LatheGeometry([[0, hem], [.24, hem + .02], [.19, 1], [.19, 1.22], [.24, 1.4], [.17, 1.48], [.07, 1.53], [0, 1.54]]
      .map(([r, y]) => new THREE.Vector2(r, y)), 12), put(0, 0, 0, wide, 1, .68), coat)
    add(new THREE.SphereGeometry(.108, 10, 8), put(0, 1.66, 0, 1, 1.12, 1), 0x8a6049)
    const hat = random()
    if (hat < .35) add(new THREE.CylinderGeometry(.1, .135, .09, 10), put(0, 1.76, 0), 0x211d1c)
    else if (hat < .65) add(new THREE.SphereGeometry(.14, 10, 8), put(0, 1.68, -.035, 1, 1.1, .95), coat)
    else add(new THREE.SphereGeometry(.118, 10, 6, 0, Math.PI * 2, 0, Math.PI * .55), put(0, 1.69, -.012), 0x2a1c12)
    limb([-.21 * hold, 1.42, 0], [-.29 * hold, .84, .02], .058, coat)
    // The lamp arm: shoulder stays, elbow goes half the way, hand and lantern all of it.
    limb([.21 * hold, 1.42, 0], [.33 * hold, 1.13, .08], .062, coat, v => .5 * THREE.MathUtils.clamp((1.42 - v.y) / .29, 0, 1))
    limb([.33 * hold, 1.13, .08], [.27 * hold, 1.05, .3], .05, coat, v => .5 + .5 * THREE.MathUtils.clamp((v.z - .08) / .22, 0, 1))
    const all = () => 1
    add(new THREE.BoxGeometry(.085, .12, .085), put(low.x, low.y, low.z), new THREE.Color(5.2, 2.5, .7), all, true)
    add(new THREE.ConeGeometry(.08, .06, 4), put(low.x, low.y + .095, low.z), 0x0c0a08, all, true)
    add(new THREE.BoxGeometry(.1, .025, .1), put(low.x, low.y - .075, low.z), 0x0c0a08, all, true)
    lamps.push({ low: low.clone().applyMatrix4(stand), stagger, lift: LIFT * scale })
  }
  const uniforms = { raise: { value: 0 } }
  const material = new THREE.MeshBasicMaterial({ vertexColors: true })
  material.onBeforeCompile = shader => {
    shader.uniforms.raise = uniforms.raise
    shader.vertexShader = 'attribute vec3 raised; attribute float lift, later; uniform float raise;\n' + shader.vertexShader
      .replace('#include <color_vertex>', '#include <color_vertex>\n float up_ = smoothstep(later*.6, later*.6 + .4, raise);\n vColor.rgb = mix(color.rgb, raised, up_);')
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n transformed.y += lift*smoothstep(later*.6, later*.6 + .4, raise)*${LIFT};`)
  }
  material.customProgramCacheKey = () => 'meridian-folk'
  const group = new THREE.Group()
  group.name = name
  let mesh = null, lit = null, at = 0
  if (list.length) {
    mesh = new THREE.Mesh(mergeGeometries(parts, false), material)
    for (const g of parts) g.dispose()
    lit = glows(lamps.flatMap(l => l.low.toArray()), .15, 0xffb060)
    group.add(mesh, lit)
  }
  return {
    group, count: list.length,
    raise(k) {
      k = THREE.MathUtils.clamp(k, 0, 1)
      if (k === at || !lit) return
      uniforms.raise.value = at = k
      const p = lit.geometry.attributes.position
      lamps.forEach((l, i) => p.setY(i, l.low.y + l.lift * THREE.MathUtils.smoothstep(k, l.stagger * .6, l.stagger * .6 + .4)))
      p.needsUpdate = true
    },
    dispose() {
      group.removeFromParent()
      for (const o of [mesh, lit]) { o?.geometry.dispose(); o?.material.dispose() }
    }
  }
}
