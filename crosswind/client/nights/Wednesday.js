// Wednesday, "Lamplighters": the company's barrage balloon is moored far too low and has snagged
// between the roofs, a giant silver belly on top of the avenue. Twenty-two metres of doped fabric,
// three fat fins against the east roofs, four mooring cables, a basket with a lamp that drifts over
// Clock Court, one red lamp under the flank, and the stars of a clear night. Lowest point 11 m.
// Owner: landmarks. PLACES.md has the plan.
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { scannedMaterial } from '../materials.js'
import { avenueLit } from '../lamps.js'
import { perches, strew } from '../nights.js'

// A clear cold night: moon, knee mist, no rain, and gas mantles on the avenue.
export const row = { fog: [0x151a44, 18, 130], sky: [0x0c0a2c, 0x3a3478], key: [0xb4c4ff, 1.15, [-20, 50, 10]], lampTint: 0xd6e29a, rain: 0, fires: ['off', 'off', true] }

// Over the avenue, nose south-west, fins north-east against the east roofs.
const HOME = new THREE.Vector3(1.5, 18, -6), SCALE = 1.375, HEADING = .58
const LENGTH = 16, GIRTH = 6
const BASKET = new THREE.Vector3(1.5, 12.4, -6)
const v = (x, y, z) => new THREE.Vector3(x, y, z)

// Gores, hoop seams, patches, and the dirt that runs down to the belly. u goes round, w nose to tail.
function fabric() {
  const w = 1024, h = 512, data = new Uint8Array(w * h * 4)
  let seed = 77
  const rand = () => ((seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296)
  const patches = Array.from({ length: 46 }, () => [rand() * w, rand() * h, 8 + rand() * 30, 6 + rand() * 20, .8 + rand() * .36])
  const streak = Array.from({ length: w }, () => rand())
  const coarse = Array.from({ length: 33 * 17 }, () => rand())
  const stitch = x => Math.floor(x / 4) % 2
  const noise = (x, y) => {
    const gx = x / w * 32, gy = y / h * 16, i = Math.floor(gx), j = Math.floor(gy), fx = gx - i, fy = gy - j
    const at = (a, b) => coarse[b * 33 + (a % 32)]
    return (at(i, j) * (1 - fx) + at(i + 1, j) * fx) * (1 - fy) + (at(i, j + 1) * (1 - fx) + at(i + 1, j + 1) * fx) * fy
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const gore = (x / w * 20) % 1, hoop = (y / h * 9) % 1
    let tone = .86 + .1 * Math.sin(gore * Math.PI) - (gore < .03 ? .24 : gore < .07 && stitch(y) ? .1 : 0) - (hoop < .016 ? .18 : hoop < .034 && stitch(x) ? .09 : 0)
    // Patches glued over the tears, each with its darker hem.
    for (const [px, py, pw, ph, shade] of patches) {
      const dx = Math.abs(x - px), dy = Math.abs(y - py)
      if (dx < pw && dy < ph) tone *= dx > pw - 2.5 || dy > ph - 2.5 ? .78 : shade
    }
    tone *= .8 + .34 * noise(x, y)
    tone *= 1 - .18 * streak[x] * noise(x * 3 % w, y)
    tone += (rand() - .5) * .05
    const i = (y * w + x) * 4, c = Math.max(0, Math.min(1, tone))
    data.set([c * 236, c * 240, c * 246, 255], i)
  }
  const map = new THREE.DataTexture(data, w, h)
  map.colorSpace = THREE.SRGBColorSpace
  map.magFilter = THREE.LinearFilter
  map.minFilter = THREE.LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.wrapS = THREE.RepeatWrapping
  map.anisotropy = 4
  map.needsUpdate = true
  return map
}

// An ellipsoid along x, blunt at the nose (-x) and drawn out to the tail.
function envelope() {
  const g = new THREE.SphereGeometry(1, 64, 44).rotateZ(-Math.PI / 2)
  const p = g.getAttribute('position')
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), taper = x > 0 ? 1 - .34 * x * x : 1 + .05 * -x
    // The fabric sags a little between the gores.
    const round = 1 + .016 * Math.abs(Math.sin(Math.atan2(p.getZ(i), p.getY(i)) * 10))
    p.setXYZ(i, x * LENGTH / 2, p.getY(i) * GIRTH / 2 * taper * round, p.getZ(i) * GIRTH / 2 * taper * round)
  }
  g.computeVertexNormals()
  return g
}
// One inflated tail fin, standing out from the tail at the given angle round the axis.
function fin(angle) {
  const g = new THREE.SphereGeometry(1, 20, 14).rotateZ(-Math.PI / 2)
  g.scale(2.7, 1.9, .75)
  g.translate(0, 2.35, 0)
  g.rotateX(angle)
  g.translate(LENGTH / 2 - 2.3, 0, 0)
  return g
}

// One metre of rope along +z from the origin: every rope is this, stretched.
const unit = () => new THREE.CylinderGeometry(1, 1, 1, 5, 1, true).translate(0, .5, 0).rotateX(Math.PI / 2)

function glow(color) {
  const size = 64, data = new Uint8Array(size * size * 4)
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const d = Math.hypot(x + .5 - size / 2, y + .5 - size / 2) / (size / 2)
    data.set([255, 255, 255, Math.round(255 * Math.max(0, 1 - d) ** 2.4)], (y * size + x) * 4)
  }
  const map = new THREE.DataTexture(data, size, size)
  map.magFilter = map.minFilter = THREE.LinearFilter
  map.needsUpdate = true
  return new THREE.Sprite(new THREE.SpriteMaterial({ map, color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }))
}

function stars() {
  const n = 600, at = new Float32Array(n * 3), colour = new Float32Array(n * 3)
  let seed = 9001
  const rand = () => ((seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296)
  for (let i = 0; i < n; i++) {
    const azimuth = rand() * Math.PI * 2, up = .08 + .92 * rand(), flat = Math.sqrt(1 - up * up)
    at.set([Math.cos(azimuth) * flat * 300, up * 300, Math.sin(azimuth) * flat * 300], i * 3)
    // Few bright ones, many faint; fainter low in the haze.
    const bright = (.08 + 1.3 * rand() ** 5) * Math.min(1, up * 2.5), warm = rand()
    colour.set([bright * (.85 + .2 * warm), bright * .92, bright * (1.1 - .25 * warm)], i * 3)
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(at, 3))
  geometry.setAttribute('color', new THREE.BufferAttribute(colour, 3))
  const points = new THREE.Points(geometry, new THREE.PointsMaterial({ size: 1.7, sizeAttenuation: false, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }))
  points.renderOrder = 99
  points.frustumCulled = false
  // They come with the eye, so no walking brings them nearer.
  points.onBeforeRender = (_, __, camera) => { points.position.setFromMatrixPosition(camera.matrixWorld); points.updateMatrixWorld() }
  return points
}

// A rigging band of rope along each flank, scalloped between its toggles.
function band() {
  const parts = []
  for (const side of [-1, 1]) {
    const points = Array.from({ length: 49 }, (_, i) => {
      const x = -.86 + i / 48 * 1.6, taper = x > 0 ? 1 - .34 * x * x : 1 + .05 * -x
      const angle = 1.95 + .09 * Math.abs(Math.sin(i / 48 * Math.PI * 8))
      return v(x * LENGTH / 2, Math.cos(angle) * GIRTH / 2 * taper * 1.025, side * Math.sin(angle) * GIRTH / 2 * taper * 1.025)
    })
    parts.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 96, .035, 4))
    for (let i = 6; i < 48; i += 6) parts.push(new THREE.TorusGeometry(.1, .025, 4, 10).translate(points[i].x, points[i].y, points[i].z))
  }
  return mergeGeometries(parts.map(g => g.toNonIndexed()))
}

// A length of mooring rope that came over a gutter: a slack loop along the wall and one loose end.
function slackRope() {
  const run = (points, segments) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(p => v(...p))), segments, .045, 4)
  return mergeGeometries([
    run([[-2.6, .06, -.1], [-2.2, .05, .03], [-1.1, -.85, .06], [.3, -1.25, .05], [1.5, -.6, .06], [2.1, .05, .03], [2.6, .08, -.1]], 36),
    run([[1.7, .06, .02], [1.9, -.7, .06], [1.75, -1.5, .04], [2.05, -2.15, .05]], 12)
  ])
}

// A rag of the envelope, torn off and hanging by its top edge: ragged below, creased all over.
function shred() {
  const g = new THREE.PlaneGeometry(1.15, .95, 9, 6).translate(0, -.475, 0), p = g.getAttribute('position')
  let seed = 23
  const rand = () => (seed = seed * 16807 % 2147483647) / 2147483647
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), low = -y / .95
    p.setXYZ(i, x * (1 - .45 * low * low) + (rand() - .5) * .09, y * (1 - .55 * rand() * (low > .8 ? 1 : .15)), .05 + .045 * Math.sin(x * 11 + y * 6) * low + (rand() - .5) * .03)
  }
  g.computeVertexNormals()
  return g
}

// Silver that the gas mantles below can warm: only what faces down takes it.
function silverSkin(map, belly) {
  const material = new THREE.MeshStandardMaterial({ map, bumpMap: map, bumpScale: 1.6, color: 0xc6cedb, roughness: .45, metalness: .6, fog: false })
  material.onBeforeCompile = shader => {
    shader.uniforms.bellyGlow = belly
    shader.fragmentShader = 'uniform float bellyGlow;\n' + shader.fragmentShader.replace('#include <emissivemap_fragment>',
      '#include <emissivemap_fragment>\n  totalEmissiveRadiance += vec3(.672, .761, .323) * diffuseColor.rgb * bellyGlow * smoothstep(0., .9, -inverseTransformDirection(normal, viewMatrix).y);')
  }
  material.customProgramCacheKey = () => 'balloon-belly'
  return material
}

export function build(ctx) {
  const group = new THREE.Group()
  const belly = { value: .16 }
  // It takes no fog: the mist lies below it and the moon must pick out its back.
  const cloth = fabric()
  const silver = silverSkin(cloth, belly)
  const cord = new THREE.MeshStandardMaterial({ color: 0x1a1a1e, roughness: .75, metalness: .35, fog: false })
  const wood = scannedMaterial('timber', { roughness: .8 })

  const balloon = new THREE.Group()
  balloon.position.copy(HOME)
  balloon.scale.setScalar(SCALE)
  balloon.rotation.y = HEADING
  balloon.add(new THREE.Mesh(mergeGeometries([envelope(), fin(0), fin(Math.PI * 2 / 3), fin(-Math.PI * 2 / 3)]), silver))
  balloon.add(new THREE.Mesh(band(), cord))
  // The red lamp, a third of a metre under the belly's east flank.
  const red = new THREE.Mesh(new THREE.SphereGeometry(.17, 12, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(7, .3, .16), fog: false }))
  red.position.set(2.2, -2.72, 1.45)
  const redGlow = glow(0xff2a18)
  redGlow.position.copy(red.position)
  balloon.add(red, redGlow)
  group.add(balloon)

  // The basket hangs still: wicker, its rim and posts, and the lamp under it.
  const car = [
    new THREE.BoxGeometry(1.9, .95, 1.3).translate(0, 0, 0),
    new THREE.BoxGeometry(2.04, .09, 1.44).translate(0, .5, 0),
    new THREE.BoxGeometry(2.04, .09, 1.44).translate(0, -.5, 0)
  ]
  // The basket never moves, so its wicker and iron join the other wood and iron of the night.
  const place = new THREE.Matrix4().makeRotationY(HEADING).setPosition(BASKET)
  const timbers = car.map(g => g.applyMatrix4(place))
  const iron = [new THREE.CylinderGeometry(.34, .42, .4, 20, 1, true).translate(0, -.75, 0), new THREE.TorusGeometry(.43, .035, 5, 24).rotateX(Math.PI / 2).translate(0, -.96, 0)]
  for (const x of [-.95, .95]) for (const z of [-.65, .65]) iron.push(new THREE.CylinderGeometry(.03, .03, 1.5, 6).translate(x, .2, z))
  for (const g of iron) g.applyMatrix4(place)
  // Every flame of the night, the gondola's lens among them, is one mesh with its colour per vertex.
  const painted = (g, r, gr, b) => {
    const flat = g.toNonIndexed(), colours = new Float32Array(flat.getAttribute('position').count * 3)
    for (let i = 0; i < colours.length; i += 3) colours.set([r, gr, b], i)
    return flat.setAttribute('color', new THREE.BufferAttribute(colours, 3))
  }
  const white = new THREE.Color(0xdfe8ff).multiplyScalar(5)
  const lights = [painted(new THREE.CircleGeometry(.36, 24).rotateX(Math.PI / 2).translate(BASKET.x, BASKET.y - .93, BASKET.z), white.r, white.g, white.b)]

  // Every rope in one batch: four mooring cables that sag and pull taut, and the basket's rigging.
  const moorings = [
    { skin: v(-5.2, -1.3, -2.3), roof: v(-8.5, 14.3, 6.3), sag: .5 }, { skin: v(-4.4, -1.2, 2.45), roof: v(8.5, 14.3, 7.5), sag: .7 },
    { skin: v(4.6, -1.3, -2.1), roof: v(-8.5, 17.6, -15), sag: .65 }, { skin: v(4.2, -1.1, 2.2), roof: v(8.5, 14.3, -5.5), sag: .5 }
  ]
  const rigging = []
  for (const x of [-4.2, -1.6, 1.2, 3.6]) for (const z of [-1, 1]) {
    const taper = x > 0 ? 1 - .34 * (x / 8) ** 2 : 1
    rigging.push({ skin: v(x, -2.62 * taper, z * 1.45 * taper), foot: v(Math.sign(x) * .95, .55, z * .65) })
  }
  const PIECES = 10
  // Steel wire, pale enough under the moon to be followed all the way to the roofs.
  const wire = new THREE.MeshStandardMaterial({ color: 0x9a9ea8, roughness: .38, metalness: .5, emissive: 0x14171f, fog: false })
  const ropes = new THREE.InstancedMesh(unit(), wire, moorings.length * PIECES + rigging.length)
  ropes.frustumCulled = false
  group.add(ropes)
  const a = v(0, 0, 0), b = v(0, 0, 0), top = v(0, 0, 0), along = v(0, 0, 1), turn = new THREE.Quaternion(), size = v(1, 1, 1), matrix = new THREE.Matrix4()
  const span = (i, from, to, radius) => {
    const length = along.copy(to).sub(from).length()
    turn.setFromUnitVectors(b.set(0, 0, 1), along.divideScalar(length))
    ropes.setMatrixAt(i, matrix.compose(from, turn, size.set(radius, radius, length)))
  }
  const from = v(0, 0, 0), to = v(0, 0, 0)
  // A point a share u of the way up a cable from the roof to the envelope, hanging slack by `sag`.
  const hang = (out, roof, u, sag) => { out.copy(roof).lerp(top, u).y -= 4 * u * (1 - u) * sag }
  function rig(time) {
    let n = 0
    for (const [k, m] of moorings.entries()) {
      top.copy(m.skin).applyMatrix4(balloon.matrixWorld)
      const sag = m.sag * (.65 + .35 * Math.sin(time * Math.PI / 10 + k * 2))
      for (let i = 0; i < PIECES; i++, n++) {
        hang(from, m.roof, i / PIECES, sag)
        hang(to, m.roof, (i + 1) / PIECES, sag)
        span(n, from, to, .075)
      }
    }
    for (const r of rigging) {
      top.copy(r.skin).applyMatrix4(balloon.matrixWorld)
      span(n++, a.copy(r.foot).applyAxisAngle(size.set(0, 1, 0), HEADING).add(BASKET), top, .022)
    }
    ropes.instanceMatrix.needsUpdate = true
  }

  group.add(stars())

  // The lamplighter's ladder, flat against the post at (6.65, 4.9): two rails and eleven rungs.
  const rungs = []
  for (const z of [-.19, .19]) rungs.push(new THREE.BoxGeometry(.045, 3.6, .035).translate(6.43, 1.8, 4.9 + z))
  for (let i = 0; i < 11; i++) rungs.push(new THREE.CylinderGeometry(.018, .018, .38, 6).rotateX(Math.PI / 2).translate(6.43, .28 + i * .31, 4.9))
  const timber = new THREE.Mesh(mergeGeometries([...timbers, ...rungs]), wood)
  timber.castShadow = timber.receiveShadow = true
  group.add(timber)

  // Hurricane lamps hung at the doors, flush to the walls.
  const doors = [[-8.45, 13.85, 1], [-8.45, 18.05, 1], [8.45, 12.95, -1]]
  for (const [x, z] of doors) {
    lights.push(painted(new THREE.CylinderGeometry(.045, .055, .12, 10).translate(x, 2.02, z), 3.4, 2, .8))
    iron.push(new THREE.ConeGeometry(.095, .09, 10).translate(x, 2.14, z), new THREE.CylinderGeometry(.08, .08, .04, 10).translate(x, 1.94, z),
      new THREE.TorusGeometry(.07, .007, 4, 12).translate(x, 2.23, z))
  }
  group.add(new THREE.Mesh(mergeGeometries(lights), new THREE.MeshBasicMaterial({ vertexColors: true, fog: false })), new THREE.Mesh(mergeGeometries(iron), cord))

  // What it dragged off on its way down, all over town: rope slack across the gutters, and rags of
  // its silver skin caught on gutters and lamp posts. Flat on the walls or well overhead.
  const roofs = perches(ctx.boxes, { gutters: true, every: 7, chance: .75, seed: 5 })
  const posts = []
  for (const x of [-6.65, 6.65]) for (const z of [-25, -10, 4.9, 21.6]) posts.push({ x: x - Math.sign(x) * .2, y: 4.65, z, nx: -Math.sign(x), nz: 0 })
  strew(group, roofs.filter((_, i) => i % 2), slackRope(), new THREE.MeshStandardMaterial({ color: 0x9a8862, roughness: .9 }), { lift: .06, size: [.8, 1.2] })
  strew(group, [...roofs.filter((_, i) => i % 2 === 0), ...posts], shred(),
    new THREE.MeshStandardMaterial({ map: cloth, color: 0xc6cedb, roughness: .42, metalness: .45, side: THREE.DoubleSide }), { lift: .05, tilt: .3, size: [.75, 1.25] })
  ctx.night.addLamps(doors.map(([x, z, out]) => ({ x: x + out * .1, y: 2.02, z, color: [26, 14, 5], radius: 6, soft: .3, mark: 'wednesday-doors' })))

  // Every ten seconds or so the upper fin drags on a chimney and grit comes down the east wall.
  const GRIT = 90, grit = new Float32Array(GRIT * 3)
  const dust = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(grit, 3)),
    new THREE.PointsMaterial({ color: 0x8c7a6a, size: .07, transparent: true, opacity: .8, depthWrite: false }))
  dust.frustumCulled = false
  group.add(dust)

  const aim = v(0, 0, -39), at = v(0, 0, 0)
  let last = null, litAt = -10, was = true
  function update(time) {
    const step = last === null ? 0 : Math.min(.1, Math.max(0, time - last))
    last = time
    // It breathes and yaws three degrees over twenty seconds.
    const yaw = Math.sin(time * Math.PI / 10)
    balloon.position.y = HOME.y + .12 * Math.sin(time * .5)
    balloon.rotation.y = HEADING + .05 * yaw
    balloon.rotation.z = .012 * Math.sin(time * .31)
    balloon.scale.setScalar(SCALE * (1 + .005 * Math.sin(time * 1.3)))
    balloon.updateMatrixWorld()
    rig(time)
    // Dark stays dark: the belly is warmed only by lamps that are alight, with a swell as they return.
    const lit = avenueLit()
    if (lit && !was) litAt = time
    was = lit
    const swell = Math.max(0, 1 - Math.abs(time - litAt - .8) / .8)
    const goal = lit ? .16 + .09 * swell : 0
    belly.value += (goal - belly.value) * Math.min(1, step * 8)
    const on = (time % 2.4) < 1.3
    red.visible = on
    redGlow.scale.setScalar(on ? 1.9 : .01)
    for (let i = 0; i < GRIT; i++) {
      const fall = (time + .013 * i) % 9.7 - .02 * (i % 17)
      const shown = fall > 0 && fall < 1.8
      grit.set(shown ? [8.3 - .5 * Math.sin(i * 7.1) ** 2, 16 - 4.9 * fall * fall * (.6 + .4 * Math.sin(i * 3.3) ** 2), -10.5 + Math.sin(i * 5.7) * .7] : [0, -5, 0], i * 3)
    }
    dust.geometry.attributes.position.needsUpdate = true
    aim.x = 6 * Math.sin(time * .2)
    at.set(BASKET.x, BASKET.y - 1.05, BASKET.z)
    const spot = ctx.lights.spot1
    spot.position.copy(at)
    spot.target.position.copy(aim)
    spot.color.set(0xdfe8ff)
    Object.assign(spot, { intensity: 1500, distance: 55, decay: 2, angle: .12, penumbra: .6 })
    spot.userData.beam = .8
  }
  const shown = on => ctx.night.level('wednesday-doors', on ? 1 : 0)
  return { group, update, shown }
}
