// South Sump. Measurements are in metres, with the operator's deck at y = 0.
import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

const { PI, sin, cos, sqrt } = Math
const tau = 2 * PI
const vec = (x, y, z) => new T.Vector3(x, y, z)
const up = vec(0, 1, 0)
const belt = new T.Quaternion().setFromAxisAngle(vec(1, 0, 0), PI / 2)
const aroundZ = a => new T.Quaternion().setFromAxisAngle(vec(0, 0, 1), a)
const pixel = (url, loader) => {
  const texture = loader.load(new URL('../../assets/models/' + url + '.jpg', import.meta.url).href)
  texture.colorSpace = T.SRGBColorSpace
  texture.wrapS = texture.wrapT = T.RepeatWrapping
  texture.anisotropy = 4
  return texture
}

function surfaces(loader, high) {
  const iron = pixel('plant-iron', loader)
  const concrete = pixel('plant-concrete', loader)
  const bronze = pixel('vault-bronze', loader)
  const pbr = (name, color, metalness, roughness, map = null, bump = .006) =>
    new T.MeshStandardMaterial({
      name, color, metalness, roughness, map,
      bumpMap: high ? map : null, bumpScale: bump,
    })
  const lit = (r, g, b) => new T.MeshBasicMaterial({ color: new T.Color().setRGB(r, g, b) })
  return {
    iron: pbr('Salt iron', 0xb2c8c8, .64, .314, iron),
    rim: pbr('Polished tire', 0xc3b49c, .78, .24, iron, .004),
    copper: pbr('Old bronze', 0xffdbb0, .68, .33, bronze),
    oil: pbr('Oil black', 0x1a282b, .62, .39),
    steel: pbr('Machined steel', 0x949b98, .86, .21),
    brick: pbr('Cast wall', 0x928e82, .07, .85, concrete, .019),
    slab: pbr('Damp sill', 0x626d6c, .12, .6, concrete, .015),
    enamel: pbr('Harbor green', 0x6caaa6, .34, .32, iron),
    oxide: pbr('Red lead', 0xe66436, .38, .38, iron),
    stripe: pbr('Ochre stripe', 0xe6ac57, .36, .45, concrete),
    glow: lit(3, 1.45, .62),
    blue: lit(.2, .59, .67),
    amber: lit(.95, .55, .25),
    glass: lit(.062, .152, .194),
  }
}

// Build the castings once, then instance all fittings with the same profile
// and finish. A moving assembly has its own local coordinate frame.
function workshop(high) {
  const shapes = new Map()
  function shape(key, create) {
    if (!shapes.has(key)) {
      const geometry = create()
      geometry.clearGroups()
      shapes.set(key, geometry)
    }
    return shapes.get(key)
  }
  const cube = shape('box', () => new T.BoxGeometry())
  const round = shape('rounded', () => new RoundedBoxGeometry(1, 1, 1, 1, .065))
  const circle = high ? 32 : 18
  const cylinder = sides => shape('c' + sides, () => new T.CylinderGeometry(1, 1, 1, sides))
  const frame = (name, parent, x = 0, y = 0, z = 0) => {
    const group = new T.Group()
    group.name = name
    group.position.set(x, y, z)
    parent.add(group)
    return group
  }
  function batch(parent) {
    const groups = new Map()
    const scratch = new T.Matrix4()
    const size = new T.Vector3()
    const translate = new T.Vector3()
    const noTurn = new T.Quaternion()
    function add(g, m, x, y, z, w = 1, h = 1, d = 1, q = noTurn) {
      const key = g.id + '/' + m.id
      if (!groups.has(key)) groups.set(key, { g, m, list: [] })
      const item = groups.get(key)
      scratch.compose(translate.set(x, y, z), q, size.set(w, h, d))
      item.list.push(...scratch.elements)
    }
    function box(m, x, y, z, w, h, d, q, soft = false) {
      add(soft ? round : cube, m, x, y, z, w, h, d, q)
    }
    function post(m, x, y, z, r, height, q = noTurn, sides = circle) {
      add(cylinder(sides), m, x, y, z, r, height, r, q)
    }
    function member(m, a, b, r, width = 0, sides = 8) {
      const delta = b.clone().sub(a)
      const length = delta.length()
      const q = new T.Quaternion().setFromUnitVectors(up, delta.normalize())
      const p = a.clone().lerp(b, .5)
      add(width ? cube : cylinder(sides), m, p.x, p.y, p.z, r, length, width || r, q)
    }
    function arc(m, x, y, z, radius, thickness, q = noTurn, a = tau) {
      const g = shape(['arc', radius, thickness, a].join('/'), () =>
        new T.TorusGeometry(radius, thickness, high ? 10 : 6, Math.max(10, Math.ceil(circle * 1.8 * a / tau)), a))
      add(g, m, x, y, z, 1, 1, 1, q)
    }
    function pipe(m, key, coords, radius) {
      const g = shape(key, () => new T.TubeGeometry(
        new T.CatmullRomCurve3(coords.map(p => vec(...p))), coords.length * 4, radius, high ? 20 : 12, false))
      add(g, m, 0, 0, 0)
    }
    function finish() {
      for (const { g, m, list } of groups.values()) {
        const pieces = new T.InstancedMesh(g, m, list.length / 16)
        pieces.name = m.name || 'Fittings'
        pieces.instanceMatrix.array.set(list)
        pieces.computeBoundingSphere()
        parent.add(pieces)
      }
      groups.clear()
    }
    return { box, post, member, arc, add, pipe, finish }
  }
  return { shape, batch, frame, high }
}

function sleeve(b, m, x, y, z, radius, axis = 'y', count = 12) {
  const q = axis === 'y' ? undefined : belt
  const axial = (material, r, length, offset = 0) => {
    b.post(material, x, y + (q ? 0 : offset), z + (q ? offset : 0), radius * r, radius * length, q)
  }
  axial(m.iron, 1.29, .35)
  axial(m.oil, 1.31, .046)
  axial(m.rim, 1.16, .065, .213 * radius)
  for (let i = 0; i < count; i++) {
    const angle = tau * i / count
    const offset = 1.14 * radius
    b.post(m.steel, x + cos(angle) * offset, y + (q ? sin(angle) * offset : 0),
      z + (q ? 0 : sin(angle) * offset), .071 * radius, .52 * radius, q, 6)
  }
}

function platform(b, m) {
  // Open bar grating. The lower water and passing pool light are visible
  // through the gaps, including between the feet of each console.
  b.box(m.iron, 0, -.107, 7.21, 7.25, .21, 4)
  for (let i = -64; i <= 64; i++) {
    b.box(m.iron, i * .056, -.039, 1.98, .021, .077, 6.55)
  }
  for (let i = 0; i < 62; i++) b.box(m.rim, 0, -.026, -1.28 + i * .107, 7.22, .046, .013)
  for (const x of [-3.62, -2.05, -.68, .68, 2.05, 3.62]) {
    b.box(m.iron, x, -.142, 1.98, .147, .27, 6.62)
    b.box(m.rim, x, -.013, 1.98, .115, .035, 6.62)
    for (let i = 0; i < 12; i++) b.post(m.steel, x, .005, -.89 + .49 * i, .021, .015, undefined, 6)
  }
  for (const z of [-1.32, .53, 2.51, 4.56]) {
    b.box(m.oil, 0, -.18, z, 7.46, .36, .16)
    b.box(m.iron, 0, -.022, z, 7.46, .042, .14)
  }
  for (const x of [-1.36, 0, 1.36]) {
    b.box(m.oil, x, -.007, 0, 1.24, .013, 1.01)
    b.post(m.enamel, x, .45, -1.28, .13, 1.06, belt)
    sleeve(b, m, x, .45, -1.14, .13, 'z', 8)
    b.arc(m.enamel, x, -.04, -1.81, .49, .13,
      new T.Quaternion().setFromEuler(new T.Euler(0, PI / 2, 0)), PI / 2)
    b.post(m.enamel, x, -1.6, -2.3, .13, 3.12)
    sleeve(b, m, x, -.63, -2.3, .13)
  }
  for (const side of [-1, 1]) {
    const x = 3.63 * side
    b.box(m.stripe, x, .056, 1.95, .08, .112, 6.64)
    for (let i = 0; i < 6; ++i) {
      const z = -1.29 + i * 1.32
      b.post(m.iron, x, .57, z, .042, 1.14)
      b.post(m.rim, x, .11, z, .076, .22)
      b.post(m.iron, x, -.97, z, .115, 2.4)
      b.member(m.iron, vec(x, -.3, z), vec(x, -1.82, z + 1.32), .06, .052)
    }
    for (const y of [.54, 1.15]) {
      b.post(m.copper, x, y, 2, .043, 6.68, belt)
      b.member(m.copper, vec(x, y, -1.29), vec(2.09 * side, y, -1.29), .042)
    }
    b.post(m.iron, side * 2.09, .57, -1.29, .051, 1.16)
    b.post(m.rim, side * 2.09, .12, -1.29, .086, .25)
    b.box(m.iron, side * 2.87, .07, -1.29, 1.56, .15, .11)
    for (let i = 0; i < 8; i++) {
      b.box(m.stripe, side * (2.22 + i * .182), .073, -1.232, .081, .15, .009, aroundZ(.38))
    }
    b.pipe(m.oil, 'deck cable' + side, [
      [side * 1.86, .044, -.11], [side * 2.17, .046, -.61],
      [side * 2.82, .045, -.46], [side * 2.66, .045, .37],
      [side * 2.44, .048, 1.29], [side * 3.12, .048, 1.82],
      [side * 3.43, .05, 3.08], [side * 3.33, .044, 5.47],
    ], .032)
  }
}

// The rim is a closed stepped lathe section with raised retaining lips. The
// connecting rod length stays constant while the slipper travels vertically.
function engine(shop, root, fixed, m, x, y, z, radius, phase, rate) {
  const { batch, frame, shape, high } = shop
  const shaft = frame('Flywheel', root, x, y, z)
  const b = batch(shaft)
  const rim = shape('rim', () => {
    const profile = [
      [.855, -.068], [.872, -.077], [.971, -.077], [.976, -.092],
      [1, -.092], [1, .092], [.976, .092], [.97, .078], [.873, .078],
      [.872, .086], [.844, .086], [.844, -.065], [.855, -.068],
    ].map(([r, h]) => new T.Vector2(r, h))
    return new T.LatheGeometry(profile, high ? 96 : 56).rotateX(PI / 2)
  })
  b.add(rim, m.iron, 0, 0, 0, radius, radius, radius)
  for (const f of [.848, .981]) b.arc(m.rim, 0, 0, radius * .088, f * radius, .028)
  const spokes = radius > 3.3 ? 10 : 8
  for (let i = 0; i < spokes; ++i) {
    const angle = i * tau / spokes
    const radial = (mat, length, w, h, d, offset) =>
      b.box(mat, cos(angle) * length * radius, sin(angle) * length * radius,
        radius * offset, w * radius, h * radius, d * radius, aroundZ(angle))
    radial(m.iron, .507, .73, .078, .087, .0)
    radial(m.rim, .515, .709, .109, .013, .042)
    radial(m.iron, .808, .11, .142, .132, 0)
    radial(m.oil, .508, .54, .036, .008, .049)
    for (let j = 0; j < (high ? 8 : 4); j++) {
      const a = angle + j * tau / (spokes * (high ? 8 : 4))
      b.post(m.steel, cos(a) * radius * .936, sin(a) * radius * .936, radius * .08, .039, .052, belt, 6)
    }
    b.post(m.copper, cos(angle) * radius * .171, sin(angle) * radius * .171, radius * .143, .052, .058, belt, 6)
  }
  for (const [r, d, mat] of [[.21, .257, m.iron], [.155, .294, m.rim], [.114, .327, m.copper]]) {
    b.post(mat, 0, 0, 0, r * radius, d * radius, belt)
  }
  const throwRadius = radius * .28
  const length = radius * .77
  const front = radius * .248
  b.box(m.oxide, -.265 * radius, 0, .118 * radius, .307 * radius, .36 * radius, .084 * radius, undefined, true)
  b.box(m.rim, .075 * radius, 0, .188 * radius, .56 * radius, .154 * radius, .075 * radius, undefined, true)
  b.post(m.steel, throwRadius, 0, front, .105 * radius, .18 * radius, belt)
  b.post(m.oil, throwRadius, 0, front + .103 * radius, .077 * radius, .039 * radius, belt)
  b.post(m.copper, throwRadius, 0, front + .125 * radius, .05 * radius, .03 * radius, belt, 6)
  b.finish()

  const arm = frame('Connecting rod', root, x, y, z + front)
  const rod = batch(arm)
  rod.box(m.rim, 0, length / 2, 0, .11 * radius, length, .095 * radius, undefined, true)
  rod.box(m.iron, 0, length / 2, .047 * radius, .065 * radius, .74 * length, .007 * radius)
  for (const k of [0, length]) {
    rod.post(m.copper, 0, k, 0, .114 * radius, .132 * radius, belt)
    rod.post(m.steel, 0, k, .066 * radius, .081 * radius, .011 * radius, belt)
  }
  rod.finish()
  const carriage = frame('Crosshead', root, x, y, z + front)
  const ram = batch(carriage)
  ram.post(m.steel, 0, 1.87, 0, .052 * radius, 3.79)
  ram.box(m.iron, 0, 0, -.244, .31 * radius, .149 * radius, .17 * radius, undefined, true)
  ram.post(m.copper, 0, .32, 0, .071 * radius, .15)
  ram.finish()

  // Bedplate, fixed journals, cylinder and guides.
  fixed.post(m.rim, x, y, z - 1.6, .41, 3.9, belt)
  fixed.box(m.slab, x, (y - 3.2) * .5, z - 1.1, 2.7, y + 3.2, 1.18)
  fixed.box(m.iron, x, y, z - 1.1, 2.34, 1.5, 1.1, undefined, true)
  const head = y + length + throwRadius + 1.81
  const depth = z + front
  fixed.post(m.enamel, x, head, depth, .22 * radius, 3.23)
  for (const delta of [-1.6, -1.21, 1.54]) sleeve(fixed, m, x, head + delta, depth, .22 * radius)
  for (const sign of [-1, 1]) {
    fixed.post(m.rim, x + sign * radius * .17, head - 3.04, depth, .063, 3.08)
    fixed.box(m.iron, x + sign * radius * .31, head + 1.55, z - 1.41, .26, head + 4.6, .38)
  }
  fixed.box(m.iron, x, head + 1.86, depth - .44, 3.22, .37, 1.84)
  fixed.post(m.iron, x, head + 4.56, depth, .368, 6.18)

  return time => {
    const a = phase + time * rate
    shaft.rotation.z = a
    const dx = cos(a) * throwRadius
    const dy = sin(a) * throwRadius
    const rise = sqrt(length * length - dx * dx)
    arm.position.set(x + dx, y + dy, depth)
    arm.rotation.z = Math.atan2(dx, rise)
    carriage.position.y = y + dy + rise
  }
}

function architecture(b, m, high) {
  const rear = -19.8
  b.box(m.brick, 0, 6, rear, 29, 20, .65)
  b.box(m.slab, 0, 15, -7, 30, .65, 29)
  for (const y of [-1.53, 2.68, 8.46, 13.67]) {
    b.box(m.slab, 0, y, rear + .35, 28, .43, .36)
    b.box(m.iron, 0, y - .2, rear + .54, 28, .066, .124)
  }
  // The old clerestory is divided into offset bays of glass brick. Some
  // panes have been boarded over since the last breach.
  for (let j = -3; j <= 3; j++) {
    const x = j * 3.74
    b.box(m.slab, x - 1.84, 6.12, rear + .5, .49, 19.5, .92)
    b.box(m.iron, x - 1.84, 2.68, rear + .5, .65, .9, 1.08)
    for (let tier = 0; tier < 2; tier++) {
      const h = 5.6 + tier * 5.55
      b.box(m.oil, x, h, rear + .365, 3, 5.28, .19)
      for (let row = 0; row < 7; row++) {
        for (let col = 0; col < 5; col++) {
          const chip = Math.abs(31 * row + 17 * col + 23 * j + tier * 5)
          const pane = chip % 17 === 0 ? m.iron : chip % 7 === 0 ? m.glass : j === -1 && tier === 0 ? m.amber : m.blue
          b.box(pane, x + .549 * (col - 2), h + .696 * (row - 3), rear + .49, .503, .64, .043)
        }
      }
      b.box(m.slab, x, h - 2.54, rear + .59, 3.16, .15, .52)
    }
  }
  for (const side of [-1, 1]) {
    const edge = side * 13.7
    b.box(m.brick, edge, 6, -6, .72, 20, 28)
    for (const z of [2.5, -3.7, -9.9, -16.1]) {
      const x = 11.58 * side
      b.box(m.slab, x, 5, z, 1.2, 19.65, 1.62)
      b.box(m.brick, x, 4.2, z, 1.57, .67, 1.91)
      b.box(m.iron, x, 3.78, z, 1.66, .15, 2.04)
      b.box(m.iron, x, 11.87, z, 1.82, .98, 2)
      b.box(m.slab, x, -.34, z, 1.82, 2.51, 2.17)
      for (let k = 0; k < 3; k++) {
        b.box(m.glass, edge - side * .396, 6.85, z - 1.87 - k * 1.3, .08, 9.22, 1.17)
        for (let i = 0; i < 8; i++) {
          b.box(m.oil, edge - side * .465, 3 + i * 1.04, z - 1.87 - k * 1.3, .12, .06, 1.3)
        }
      }
      b.member(m.iron, vec(x, 9.6, z), vec(x * .64, 13.7, z), .54, .56)
      if (side === 1) b.box(m.iron, 0, 13.3, z, 24, 1.03, .7)
    }
    // Broad mains with split flanges, high-pressure elbows and return lines.
    for (let i = 0; i < 3; i++) {
      const z = -2.2 - i * 3.4
      const x = side * (4.52 + 1.12 * i)
      const r = i ? .29 : .46
      const h = .68 + i * 1.24
      b.post(i ? m.iron : m.enamel, x, (h - 4.5) / 2, z, r, h + 1.5)
      const corner = new T.Quaternion().setFromAxisAngle(vec(0, 1, 0), side > 0 ? PI : 0)
      b.arc(i ? m.iron : m.enamel, x + side * 1.5, h - 1.5, z, 1.5, r, corner, PI / 2)
      b.member(i ? m.iron : m.enamel, vec(x + side * 1.5, h, z), vec(side * 13.8, h, z), r, 0, high ? 32 : 18)
      for (const d of [1.78, 3.69, 5.6]) {
        b.post(m.rim, x + side * d, h, z, r * 1.24, .18, aroundZ(PI / 2))
        b.post(m.oil, x + side * d, h, z, r * 1.27, .026, aroundZ(PI / 2))
      }
      sleeve(b, m, x, h - 1.86, z, r)
      const wallX = side * (8.61 + i * .76)
      b.post(m.enamel, wallX, 5.65, z + .81, .31, 18.71)
      for (let k = 0; k < 5; k++) sleeve(b, m, wallX, k * 2.63 - .6, z + .81, .31, 'y', 8)
    }
    // Narrow pressure pipes run across the pits into the far wall.
    for (let i = 0; i < 3; i++) {
      const x = side * (3.32 + .25 * i)
      b.post(i === 1 ? m.copper : m.iron, x, -.48 + i * .21, -11.2, .086, 16.2, belt)
      for (const z of [-4.61, -9.96, -15.29]) {
        b.post(m.steel, x, -.48 + i * .21, z, .126, .098, belt)
      }
    }
  }
  // Three suspended drums carry the relief lines from the operator’s deck.
  for (const side of [-1, 0, 1]) {
    const x = side * 1.36
    b.post(m.iron, x, -1.86, -7.7, .14, 10.8, belt)
    b.post(m.oxide, x, -.43, -12.88, .46, 3.02)
    for (const y of [-1.55, .71]) sleeve(b, m, x, y, -12.88, .46)
    b.post(m.copper, x, 1.29, -12.88, .12, .47)
    b.arc(m.oxide, x, 1.57, -12.88, .34, .04, belt)
    for (const q of [0, PI / 2]) {
      b.member(m.oxide, vec(x - cos(q) * .34, 1.57, -12.88 - sin(q) * .34),
        vec(x + cos(q) * .34, 1.57, -12.88 + sin(q) * .34), .022)
    }
  }
  for (const [z, y] of [[-15.3, 2.43], [-17, 8.2], [-11.67, 10.82]]) {
    b.box(m.iron, 0, y, z, 25.7, .25, 1.43)
    b.box(m.rim, 0, y + .124, z + .71, 25.7, .12, .115)
    for (let i = -10; i <= 10; i++) {
      const x = i * 1.2
      b.post(m.iron, x, y + .64, z + .6, .039, 1.07)
      b.member(m.iron, vec(x, y - .13, z + .65), vec(x + .6, y - .85, z + .65), .072, .078)
      b.member(m.iron, vec(x + .6, y - .85, z + .65), vec(x + 1.2, y - .13, z + .65), .072, .078)
    }
    for (const height of [1.19, .72, -.87]) {
      b.member(m.iron, vec(-12.86, y + height, z + .6), vec(12.86, y + height, z + .6), .048)
    }
  }
  // The landings alternate between the two maintenance galleries.
  for (let flight = 0; flight < 3; ++flight) {
    const d = flight === 1 ? 1 : -1
    const start = -1.1 - d * 2.44
    const y = -.47 + flight * 2.9
    const z = -14.04 + flight * .58
    for (let i = 0; i < 16; i++) {
      b.box(m.iron, start + d * .305 * i, y + i * .18125, z, .329, .052, 1.03)
      if (i % 3 === 0) b.post(m.iron, start + d * .305 * i, y + .48 + i * .18125, z + .49, .026, 1)
    }
    for (const dz of [.49, -.49]) {
      b.member(m.rim, vec(start, y - .14, z + dz), vec(start + 4.88 * d, y + 2.76, z + dz), .06, .17)
      b.member(m.iron, vec(start, y + .98, z + dz), vec(start + 4.88 * d, y + 3.88, z + dz), .045)
    }
    b.box(m.iron, start + d * 5.43, y + 2.8, z + .25, 1.5, .2, 1.71)
  }
}

function service(b, m, high) {
  // Gate wheels, return lines and the high bypasses just beyond the deck.
  for (const side of [-1, 1]) {
    const x = side * 4.14
    const z = -3.23
    b.post(m.enamel, x, .52, z, .247, 5.67)
    for (const y of [-.58, 1.45, 3.07]) sleeve(b, m, x, y, z, .247)
    b.pipe(m.enamel, 'return' + side,
      [[x, 3.27, z], [x, 3.85, z], [x + side * .35, 4.42, z], [x + side * 1.1, 4.55, z], [side * 10, 4.55, z]], .247)
    b.pipe(m.copper, 'bypass' + side,
      [[x, .17, z], [x - .48 * side, .17, z], [x - .68 * side, .35, z], [x - .68 * side, 2.44, z], [x - .48 * side, 2.59, z], [x, 2.59, z]], .062)
    b.post(m.iron, x, 1.06, z + .37, .12, .55, belt)
    b.post(m.copper, x, 1.06, z + .69, .266, .141, belt)
    b.post(m.oil, x, 1.06, z + .767, .224, .02, belt)
    b.arc(m.oxide, x, 1.06, z + .85, .34, .037)
    for (let k = 0; k < 4; k++) {
      const a = k * PI / 2
      b.member(m.oxide, vec(x, 1.06, z + .85), vec(x + .34 * cos(a), 1.06 + .34 * sin(a), z + .85), .023)
    }
    b.post(m.rim, x, 1.06, z + .86, .083, .12, belt, 6)
    if (high) {
      for (let i = 0; i < 3; i++) {
        const dx = x + side * (.12 + .38 * i)
        b.pipe(m.oil, 'loom' + side + i, [
          [dx + side * .68, 12, z - .41], [dx, 7.12, z - .08], [dx, 5.42, z - .1],
          [dx + side * 1.3, 5.11 - i * .33, z - .45], [dx + side * 3.2, 5.84, z - 1.5],
          [side * 9, 9, z - 3.71],
        ], .027)
      }
    }
  }
}

function illuminate(root, b, m, high) {
  function lamp(x, y, z, length) {
    b.post(m.oil, x, y + length / 2 + .25, z, .025, length + .08)
    b.post(m.copper, x, y + .18, z, .205, .093)
    b.post(m.iron, x, y + .267, z, .13, .09)
    b.post(m.glow, x, y, z, .113, .295)
    b.post(m.rim, x, y - .17, z, .145, .05)
    for (let i = 0; i < 6; i++) {
      b.post(m.iron, x + .126 * cos(i * PI / 3), y, z + .126 * sin(i * PI / 3), .008, .33, undefined, 6)
    }
  }
  for (const side of [-1, 1]) {
    lamp(side * 3.16, 2.97, -2.87, 1.31)
    lamp(side * 8.16, 2.7, -5.84, 8.54)
    lamp(side * 5.44, 1.77, -14.65, .46)
    lamp(side * 8.39, 7.44, -16.34, .46)
  }
  // Cable trays and brass couplers under the overhead traveling crane.
  for (const z of [-10.91, -6.55]) {
    for (const y of [6.53, 7.05]) b.box(m.rim, 0, y, z, 23.2, .071, .54)
    b.box(m.iron, 0, 6.79, z, 23.24, .52, .168)
    for (let i = -14; i <= 14; i++) {
      b.box(m.iron, i * .787, 6.79, z, .064, .52, .48)
      b.post(m.steel, i * .787 + .21, 6.79, z + .096, .042, .035, belt, 6)
    }
  }
  lamp(-1.92, 4.83, -11.16, 1.51)
  lamp(2.16, 3.33, -10.82, 2.99)
  const point = (color, intensity, range, x, y, z) => {
    const light = new T.PointLight(color, intensity, range, 2)
    light.position.set(x, y, z)
    root.add(light)
    return light
  }
  const sky = new T.HemisphereLight(0x95c9d3, 0x3c3630, .74)
  const back = new T.DirectionalLight(0xa4e5fa, 2.25)
  back.position.set(6, 9, -13)
  const face = new T.DirectionalLight(0x95bdd1, .34)
  face.position.set(5, 3, 4)
  root.add(sky, back, face)
  // One lamp beside each console, all on the same side: the eye goes lamp, gauge, wheel.
  for (const x of [-1.36, 0, 1.36]) {
    const at = vec(x - .57, 1.87, .12)
    b.post(m.iron, at.x, at.y + 2.1, at.z, .006, 4)   // hung on its cable from the crane
    b.post(m.oil, at.x, at.y + .105, at.z, .095, .055)
    b.post(m.copper, at.x, at.y + .065, at.z, .065, .028)
    b.post(m.glow, at.x, at.y, at.z, .032, .1)
    const spot = new T.SpotLight(0xffc084, 13, 4.5, .74, .7, 2)
    spot.position.set(x - .8, 2.12, .62)
    spot.target.position.set(x + .08, 1.16, .02)
    spot.castShadow = high
    spot.shadow.mapSize.set(1024, 1024)
    spot.shadow.camera.near = .2
    spot.shadow.bias = -.0004
    spot.shadow.normalBias = .012
    root.add(spot, spot.target)
  }
  const workLight = point(0xffc084, 34, 9.4, -3.1, 3.22, -3.28)
  point(0xffc084, 64, 11, 1.96, 3.18, -10.44)
  if (high) {
    point(0x6edbf3, 93, 10.4, 8.44, 5.92, -5.21)
    point(0x79c0c4, 15, 6.8, -.78, -.89, -3.85)
  }
  return time => {
    const strain = .5 * sin(time * 1.24) + .32 * sin(time * 7.9) + .13 * cos(time * 31.4)
    workLight.intensity = 33 + 2.1 * strain
  }
}

const display = /* glsl */ `
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
`

function lightWells(root) {
  // Oblique shafts between iron trusses, behind the engines. Barely visible
  // streaks are split by the mullions and attenuate toward the flooded floor.
  const vertexShader = /* glsl */ `
    varying vec2 coord;
    uniform float lean;
    void main() {
      coord = uv;
      vec3 p = vec3(position.x * mix(6., 1.98, uv.y) + lean * position.y,
                    position.y * 15., .0);
      gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
    }
  `
  const fragmentShader = /* glsl */ `
    varying vec2 coord;
    uniform vec3 tint;
    void main() {
      float d = abs(coord.x - .5);
      float slats = .87 + .09 * sin(57. * coord.x) + .04 * sin(126. * coord.x);
      float core = (1. - smoothstep(.045, .5, d)) * slats;
      float alpha = smoothstep(.01, .56, coord.y) * core;
      gl_FragColor = vec4(tint, alpha * .117);
      ${display}
    }
  `
  const plane = new T.PlaneGeometry()
  for (const [x, z, lean, color] of [[-3.3, -9.8, -9, 0xe8a86c], [3.4, -9.7, 7, 0xa7eaff], [7.94, -7.3, 5, 0x9de0ef]]) {
    const shaft = new T.Mesh(plane, new T.ShaderMaterial({
      transparent: true, depthWrite: false, blending: T.AdditiveBlending,
      uniforms: { lean: { value: lean }, tint: { value: new T.Color(color) } },
      vertexShader, fragmentShader,
    }))
    shaft.name = 'Clerestory light'
    shaft.position.set(x, 5.76, z)
    shaft.frustumCulled = false
    root.add(shaft)
  }
}

function steam(root, high, clock) {
  // Instanced billboards expand upward from the two relief valves and the
  // submerged condensers. All steam banks share a single draw.
  const outlets = [
    [-3.46, 2.57, -3.22], [3.46, 2.57, -3.22], [-.94, -1.72, -6.41],
    [6.41, -.82, -10.5], [-6.4, -1.41, -5.1], [1.41, -.79, -13],
  ]
  const count = high ? 17 : 8
  const geometry = new T.InstancedBufferGeometry()
  const quad = new T.PlaneGeometry()
  geometry.index = quad.index
  geometry.setAttribute('position', quad.attributes.position)
  geometry.setAttribute('uv', quad.attributes.uv)
  geometry.instanceCount = outlets.length * count
  const seed = []
  for (const outlet of outlets) {
    for (let i = 0; i < count; i++) seed.push(...outlet, (i + .5) / count)
  }
  geometry.setAttribute('emitter', new T.InstancedBufferAttribute(new Float32Array(seed), 4))
  const material = new T.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { clock },
    blending: T.AdditiveBlending,
    vertexShader: /* glsl */ `
      uniform float clock;
      attribute vec4 emitter;
      varying vec2 st;
      varying float opacity;
      varying float id;
      void main() {
        id = emitter.w * 79.1 + emitter.x;
        float k = fract(emitter.w + clock * .202 + emitter.x * .341);
        vec3 world = emitter.xyz;
        world.x += k * (.48 * sin(id) + .5 * sin(5. * k + emitter.z + clock * .71));
        world.y += k * (2.48 + .64 * sin(id * 1.31));
        world.z += .25 * k * sin(id + clock);
        vec4 eye = modelViewMatrix * vec4(world, 1.);
        eye.xy += (.23 + 1.87 * k) * position.xy;
        st = uv * 2. - 1.;
        opacity = smoothstep(0., .21, k) * (1. - smoothstep(.23, 1., k));
        gl_Position = projectionMatrix * eye;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec2 st;
      varying float opacity;
      varying float id;
      uniform float clock;
      void main() {
        vec2 q = st + vec2(.14 * sin(5.24 * st.y + id + clock), .14 * sin(st.x * 7. - id));
        float field = 1. - smoothstep(.02, .93, length(q));
        float billow = .73 + .27 * cos(4.5 * q.x - 6.2 * q.y + clock + id);
        gl_FragColor = vec4(.28, .38, .39, opacity * field * billow * ${high ? '.105' : '.18'});
        ${display}
      }
    `,
  })
  const vapor = new T.Mesh(geometry, material)
  vapor.name = 'Relief steam'
  vapor.frustumCulled = false
  root.add(vapor)
}

function beamSteam(root, clock) {
  const veil = new T.Mesh(new T.PlaneGeometry(7, 2.6), new T.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { clock },
    vertexShader: /* glsl */ `
      varying vec3 world;
      void main() {
        world = (modelMatrix * vec4(position, 1.)).xyz;
        gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float clock;
      varying vec3 world;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3. - 2. * f);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y);
      }
      void main() {
        vec2 p = world.xy * vec2(1.5, 2.3) - clock * vec2(.16, .07);
        float wisp = noise(p) * .55 + noise(p * 2.3 - clock * .05) * .3 + noise(p * 5.1) * .15;
        float beam = 0.;
        for (int i = 0; i < 3; i++) {
          vec2 d = world.xy - vec2(-2. + 1.36 * float(i), 2.14);
          beam += smoothstep(.76, .99, dot(normalize(d), normalize(vec2(.66, -1.)))) / (1. + dot(d, d) * .9);
        }
        beam = min(beam * 1.5, 1.);
        float edge = smoothstep(.3, .8, world.y) * (1. - smoothstep(2.3, 2.9, world.y)) * (1. - smoothstep(2.5, 3.5, abs(world.x)));
        vec3 color = mix(vec3(.09, .2, .22), vec3(.85, .55, .3), beam);
        gl_FragColor = vec4(color, smoothstep(.42, .82, wisp) * (.12 + .3 * beam) * edge);
        ${display}
      }
    `,
  }))
  veil.name = 'Beam steam'
  veil.position.set(0, 1.6, -.66)
  root.add(veil)
}

function sea(root, clock, high) {
  const geometry = new T.PlaneGeometry(30, 33, high ? 84 : 42, high ? 91 : 46)
  geometry.rotateX(-PI / 2)
  const material = new T.ShaderMaterial({
    uniforms: { clock },
    vertexShader: /* glsl */ `
      uniform float clock;
      varying vec3 world;
      void main() {
        world = (modelMatrix * vec4(position, 1.)).xyz;
        world.y += .063 * sin(world.x * 1.4 - world.z * 1.51 + clock * 1.87);
        world.y += .051 * sin(world.z * 1.17 + world.x + clock * 1.27);
        gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float clock;
      varying vec3 world;
      float spec(vec3 lamp, vec3 V, vec3 N) {
        vec3 H = normalize(normalize(lamp - world) + V);
        return pow(max(dot(H,N), 0.), 240.);
      }
      void main() {
        vec2 p = world.xz;
        vec3 V = normalize(cameraPosition - world);
        float a = sin(12. * p.x - 7.7 * p.y + clock * 3.1);
        float b = sin(8.1 * p.x + 23. * p.y - clock * 4.1);
        vec3 N = normalize(vec3(.108 * a + .061 * b, 1., .129 * b + .03 * a + .09 * sin(4.73 * p.y - clock)));
        float amber = spec(vec3(-3.15, 3., -3.), V, N) + spec(vec3(2., 3., -11.), V, N);
        float cold = spec(vec3(6., 6., -7.), V, N) + spec(vec3(-5., 5., -16.), V, N);
        float f = pow(1. - max(dot(V,N), 0.), 3.);
        vec3 color = vec3(.004, .014, .016) + vec3(.032, .09, .1) * f;
        color += vec3(.93, .34, .049) * amber + vec3(.26, .6, .79) * cold;
        gl_FragColor = vec4(color, 1.);
        ${display}
      }
    `,
  })
  const water = new T.Mesh(geometry, material)
  water.name = 'Flooded intake'
  water.position.set(0, -1.87, -6.1)
  root.add(water)
}

/**
 * @param {T.Scene} scene
 * @param {{ quality?: string, motion?: boolean, camera?: T.Camera, renderer?: T.WebGLRenderer, textureLoader?: T.TextureLoader }} options
 */
export function createPlant(scene, { quality = 'high', motion = true, renderer = null, textureLoader = new T.TextureLoader() } = {}) {
  const high = quality === 'high'
  const previous = { fog: scene.fog, background: scene.background }
  const shop = workshop(high)
  const root = shop.frame('South Sump · engine room', scene)
  const m = surfaces(textureLoader, high)
  const b = shop.batch(root)
  const clock = { value: 0 }
  scene.fog = new T.FogExp2(0x233c40, .048)
  scene.background = new T.Color(0x101e22)
  platform(b, m)
  architecture(b, m, high)
  service(b, m, high)
  const port = engine(shop, root, b, m, -5.33, 2.02, -6.81, 3.07, .7, .64)
  const starboard = engine(shop, root, b, m, 5.84, 2.53, -7.32, 3.73, 4.3, -.53)
  const lights = illuminate(root, b, m, high)
  b.finish()
  sea(root, clock, high)
  steam(root, high, clock)
  beamSteam(root, clock)
  lightWells(root)
  /** @type {(time: number, dt?: number) => void} */
  const update = time => {
    const seconds = motion ? time : 0
    clock.value = seconds
    port(seconds)
    starboard(seconds)
    lights(seconds)
  }
  update(0)
  if (renderer && high) renderer.shadowMap.enabled = true
  // The instrument is built after the set, so it joins the shadows on the first frame.
  let shadowed = false
  function joinShadows() {
    shadowed = true
    for (const part of scene.children) part.traverse(node => {
      if (!(node instanceof T.Mesh) || !node.material.isMeshStandardMaterial || node.material.transparent) return
      node.receiveShadow = true
      node.castShadow = part !== root
    })
  }
  let disposed = false
  function dispose() {
    if (disposed) return
    disposed = true
    root.removeFromParent()
    scene.fog = previous.fog
    scene.background = previous.background
    const shapes = new Set()
    const materials = new Set()
    for (const material of Object.values(m)) materials.add(material)
    const maps = new Set()
    root.traverse(node => {
      if (node instanceof T.InstancedMesh || node instanceof T.Light) node.dispose()
      if (node instanceof T.Mesh) shapes.add(node.geometry)
      if (node instanceof T.Mesh) materials.add(node.material)
    })
    for (const g of shapes) g.dispose()
    for (const material of materials) {
      if (material.map) maps.add(material.map)
      material.dispose()
    }
    for (const map of maps) map.dispose()
    root.clear()
  }
  return {
    update(time, dt) {
      if (!shadowed) joinShadows()
      update(time, dt)
    },
    dispose,
  }
}
