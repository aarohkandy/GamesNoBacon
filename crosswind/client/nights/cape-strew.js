// The pieces that put each Cape night into every street, not only under its landmark. Each is one geometry
// for nights.js strew(): its origin on a wall face, +z out of the wall, hanging down -y, never more
// than 15 cm out of the wall, so that nothing is in anybody's way and nothing reads as cover.
import * as THREE from 'three'

const hash = (i, k) => { const s = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return s - Math.floor(s) }

function finish(position, colour, index = null) {
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colour, 3))
  if (index) geometry.setIndex(index)
  geometry.computeVertexNormals()
  return geometry
}

/** Red parachute silk caught on a gutter or a bracket: gathered in folds, torn and singed along its lower edge. */
export function silk() {
  const COLS = 6, ROWS = 9, WIDTH = 1.05, LONG = 2.3
  const position = [], colour = [], index = [], base = new THREE.Color(0xb02818), char = new THREE.Color(0x1c0d0b), tint = new THREE.Color()
  for (let r = 0; r <= ROWS; r++) for (let c = 0; c <= COLS; c++) {
    const u = c / COLS - .5, t = r / ROWS
    // The cloth narrows as it hangs, and the tear runs jagged: the lowest threads give out first.
    const torn = r === ROWS ? .22 * hash(c, 1) + .12 * Math.sin(c * 2.3) : 0
    const y = -t * LONG * (1 - torn * .5) + .12 * Math.sin(c * 1.7 + 1) * t
    const x = u * WIDTH * (1 - .35 * t) + .05 * Math.sin(t * 6 + c)
    // Out of the wall: gathered over the edge at the top, folded in ripples, then close.
    const z = .02 + .1 * Math.exp(-t * 7) + .03 * (1 + Math.sin(c * 2.9 + t * 5)) * (1 - t * .5)
    position.push(x, y, z)
    const burn = Math.min(1, Math.max(0, (t - .45) * 1.6) * (.5 + .7 * hash(c + r * 7, 2)))
    tint.copy(base).multiplyScalar(.55 + .55 * hash(c, 3) * (1 - t * .4)).lerp(char, burn)
    colour.push(tint.r, tint.g, tint.b)
  }
  const at = (r, c) => r * (COLS + 1) + c
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    // Holes where it has burnt right through.
    if (r > 4 && hash(r * 11 + c, 4) < .1 + (r - 4) * .04) continue
    index.push(at(r, c), at(r + 1, c), at(r + 1, c + 1), at(r, c), at(r + 1, c + 1), at(r, c + 1))
  }
  return finish(position, colour, index)
}

/** A hawser cut away from the launch's tackle, a run of chain and a rope of weed, all wet and hanging side by side. */
export function tackle() {
  const position = [], colour = [], index = []
  const ring = (cx, cy, cz, radius, sides, tint) => {
    const first = position.length / 3
    for (let s = 0; s < sides; s++) {
      const a = s / sides * Math.PI * 2
      position.push(cx + Math.cos(a) * radius, cy, cz + Math.sin(a) * radius)
      colour.push(tint[0], tint[1], tint[2])
    }
    return first
  }
  const tube = (points, radius, sides, tint) => {
    let before = null
    for (const [i, [x, y, z]] of points.entries()) {
      const taper = i === points.length - 1 ? .35 : 1
      const first = ring(x, y, z, radius * taper, sides, tint.map(v => v * (.9 + .2 * hash(i, 5))))
      if (before !== null) for (let s = 0; s < sides; s++) {
        const n = (s + 1) % sides
        index.push(before + s, first + s, first + n, before + s, first + n, before + n)
      }
      before = first
    }
  }
  // Three-strand rope, kinked where the weight of the water has pulled it.
  const rope = Array.from({ length: 9 }, (_, i) => [-.42 + .035 * Math.sin(i * 1.3), -i * .27, .06 + .02 * Math.sin(i * 2.1)])
  tube(rope, .026, 5, [.2, .15, .1])
  tube(rope.map(([x, y, z], i) => [x + .035, y - .02, z + .012 * Math.sin(i)]), .012, 4, [.28, .21, .14])
  // A knot and a frayed end.
  const knot = ring(-.42, -1.2, .06, .05, 6, [.16, .12, .08])
  position.push(-.42, -1.17, .06); colour.push(.16, .12, .08)
  position.push(-.42, -1.25, .06); colour.push(.16, .12, .08)
  for (let s = 0; s < 6; s++) { const n = (s + 1) % 6; index.push(knot + s, knot + n, position.length / 3 - 2, knot + s, position.length / 3 - 1, knot + n) }
  // Stud-link chain: every link a flat loop, each turned square to the last.
  for (let i = 0; i < 9; i++) {
    const turned = i % 2
    const w = turned ? .018 : .075, d = turned ? .075 : .018, y = -.1 - i * .19
    const first = position.length / 3
    for (const [x, yy, z] of [[-w, y + .1, -d], [w, y + .1, d], [w, y - .1, d], [-w, y - .1, -d]]) {
      position.push(.04 + x, yy, .05 + z); colour.push(.1, .1, .11)
    }
    for (const [a, b, c] of [[0, 1, 2], [0, 2, 3]]) index.push(first + a, first + b, first + c, first + a, first + c, first + b)
  }
  // Weed: ribbons that part and trail, near black green with a pale tip.
  for (let k = 0; k < 4; k++) {
    const x = .38 + k * .075, long = 1.05 + .5 * hash(k, 6)
    const first = position.length / 3
    for (let i = 0; i <= 5; i++) {
      const t = i / 5, sway = .08 * Math.sin(t * 4 + k * 1.7)
      const half = .05 * (1 - t * .8) + .005
      position.push(x + sway - half, -t * long, .05, x + sway + half, -t * long, .05 + .03 * t)
      const green = [.07 + .1 * t, .14 + .1 * t, .06 + .02 * t]
      colour.push(...green, ...green)
    }
    for (let i = 0; i < 5; i++) index.push(first + i * 2, first + i * 2 + 1, first + i * 2 + 3, first + i * 2, first + i * 2 + 3, first + i * 2 + 2)
  }
  return finish(position, colour, index)
}

/** Like nights.js strew(), but each point may bring its own `scale`, and the points wander with `lift` off the wall. */
export function lay(parent, points, geometry, material, { lift = .03, seed = 3, name = '' } = {}) {
  const mesh = new THREE.InstancedMesh(geometry, material, points.length), one = new THREE.Object3D()
  points.forEach((p, i) => {
    one.position.set(p.x + p.nx * lift, p.y, p.z + p.nz * lift)
    one.rotation.set(0, Math.atan2(p.nx, p.nz), (hash(i, seed) - .5) * .1, 'YXZ')
    one.scale.setScalar((p.scale ?? 1) * (.85 + .35 * hash(i, seed + 1)))
    one.updateMatrix()
    mesh.setMatrixAt(i, one.matrix)
  })
  mesh.name = name
  mesh.computeBoundingSphere()
  parent.add(mesh)
  return mesh
}

/** Open ground between the buildings, for things that lie or float: [x, z] pairs clear of every solid by `margin`. */
export function openGround(boxes, count, seed, margin = .6) {
  const found = []
  for (let i = 0; found.length < count && i < count * 40; i++) {
    const x = (hash(i, seed) - .5) * 70, z = (hash(i, seed + 1) - .5) * 70
    if (boxes.some(b => b.h > .3 && Math.abs(x - b.x) < b.w / 2 + margin && Math.abs(z - b.z) < b.d / 2 + margin)) continue
    found.push([x, z])
  }
  return found
}

export { hash }
