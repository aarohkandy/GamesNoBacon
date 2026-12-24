// Wednesday, "Lamplighters": a silver barrage balloon hangs over the clock and watches the dark
// avenue. Sixteen metres of doped fabric, three fat fins, its cables to the station roof, a basket
// with a lamp that drifts over Clock Court, one red riding light, and the stars of a clear night.
// Owner: landmarks. PLACES.md has the plan.
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { scannedMaterial } from '../materials.js'

// A clear cold night: moon, knee mist, no rain, and gas mantles on the avenue.
export const row = { fog: [0x131c38, 18, 130], sky: [0x070b1c, 0x283866], key: [0x9db6e8, .9, [-20, 50, 10]], lampTint: 0xd6e29a, rain: 0 }

// Broadside over the station front, clear of the tower's roof and high above the clock.
const HOME = new THREE.Vector3(-7, 33.5, -33)
const LENGTH = 16, GIRTH = 6
const v = (x, y, z) => new THREE.Vector3(x, y, z)

// Gores, hoop seams, patches, and the dirt that runs down to the belly. u goes round, w nose to tail.
function fabric() {
  const w = 512, h = 256, data = new Uint8Array(w * h * 4)
  let seed = 77
  const rand = () => ((seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296)
  const patches = Array.from({ length: 34 }, () => [rand() * w, rand() * h, 5 + rand() * 18, 4 + rand() * 12, .82 + rand() * .34])
  const streak = Array.from({ length: w }, () => rand())
  const coarse = Array.from({ length: 33 * 17 }, () => rand())
  const noise = (x, y) => {
    const gx = x / w * 32, gy = y / h * 16, i = Math.floor(gx), j = Math.floor(gy), fx = gx - i, fy = gy - j
    const at = (a, b) => coarse[b * 33 + (a % 32)]
    return (at(i, j) * (1 - fx) + at(i + 1, j) * fx) * (1 - fy) + (at(i, j + 1) * (1 - fx) + at(i + 1, j + 1) * fx) * fy
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const gore = (x / w * 20) % 1, hoop = (y / h * 9) % 1
    let tone = .86 + .1 * Math.sin(gore * Math.PI) - (gore < .06 ? .22 : 0) - (hoop < .035 ? .16 : 0)
    for (const [px, py, pw, ph, shade] of patches) if (Math.abs(x - px) < pw && Math.abs(y - py) < ph) tone *= shade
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
  const g = new THREE.SphereGeometry(1, 48, 32).rotateZ(-Math.PI / 2)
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

// A rope from a to b as a unit cylinder along +z, so a moving end costs no new geometry.
const unit = () => new THREE.CylinderGeometry(1, 1, 1, 5, 1, true).translate(0, .5, 0).rotateX(Math.PI / 2)
function rope(a, b, radius) {
  const to = b.clone().sub(a)
  return unit().applyMatrix4(new THREE.Matrix4().compose(a, new THREE.Quaternion().setFromUnitVectors(v(0, 0, 1), to.clone().normalize()), v(radius, radius, to.length())))
}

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

export function build(ctx) {
  const group = new THREE.Group()
  const map = fabric()
  // Above the mist, so it takes no fog: the moon lights its back and the belly goes near black.
  const silver = new THREE.MeshStandardMaterial({ map, bumpMap: map, bumpScale: 1.4, color: 0xc6cedb, roughness: .45, metalness: .6, fog: false })
  const cord = new THREE.MeshStandardMaterial({ color: 0x16161a, roughness: .8, metalness: .2, fog: false })

  const balloon = new THREE.Group()
  balloon.add(new THREE.Mesh(mergeGeometries([envelope(), fin(0), fin(Math.PI * 2 / 3), fin(-Math.PI * 2 / 3)]), silver))
  // Rigging down to the basket, and the basket itself.
  const basket = v(-1.2, -5.6, 0)
  const lines = []
  for (const x of [-5, -2.6, .2, 2.6]) for (const z of [-1, 1]) {
    const taper = x > 0 ? 1 - .34 * (x / 8) ** 2 : 1
    lines.push(rope(v(x, -2.55 * taper, z * 1.45 * taper), basket.clone().add(v((x + 1.2) * .12, .55, z * .4)), .025))
  }
  lines.push(new THREE.BoxGeometry(1.5, .85, 1.05).translate(basket.x, basket.y, basket.z))
  lines.push(new THREE.TorusGeometry(.82, .045, 5, 20).rotateX(Math.PI / 2).translate(basket.x, basket.y + .45, basket.z))
  lines.push(new THREE.CylinderGeometry(.36, .42, .42, 20, 1, true).translate(basket.x, basket.y - .62, basket.z))
  balloon.add(new THREE.Mesh(mergeGeometries(lines.map(g => g.toNonIndexed())), cord))
  const lamp = new THREE.Mesh(new THREE.CircleGeometry(.36, 24).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xdfe8ff).multiplyScalar(5), fog: false }))
  lamp.position.set(basket.x, basket.y - .82, basket.z)
  const flare = glow(0xdfe8ff)
  flare.position.copy(lamp.position)
  flare.scale.setScalar(3.4)
  const red = new THREE.Mesh(new THREE.SphereGeometry(.2, 10, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(7, .35, .2), fog: false }))
  red.position.set(LENGTH / 2 - .4, -1.2, 0)
  const redGlow = glow(0xff2a18)
  redGlow.position.copy(red.position)
  balloon.add(lamp, flare, red, redGlow)
  group.add(balloon)

  // Two steel cables, nose and tail, down to the station roof.
  const moorings = [[v(-5.4, -2.2, 0), v(-14, 12.1, -42.4)], [v(5.4, -1.7, 0), v(14, 12.1, -42.4)]].map(([top, foot]) => {
    const cable = new THREE.Mesh(unit(), cord)
    cable.position.copy(foot)
    group.add(cable)
    return { top, cable, at: v(0, 0, 0) }
  })
  group.add(stars())

  // The lamplighter's ladder, flat against the post at (6.65, 4.9): two rails and eleven rungs.
  const wood = scannedMaterial('timber', { roughness: .8 })
  const rungs = []
  for (const z of [-.19, .19]) rungs.push(new THREE.BoxGeometry(.045, 3.6, .035).translate(6.43, 1.8, 4.9 + z))
  for (let i = 0; i < 11; i++) rungs.push(new THREE.CylinderGeometry(.018, .018, .38, 6).rotateX(Math.PI / 2).translate(6.43, .28 + i * .31, 4.9))
  const ladder = new THREE.Mesh(mergeGeometries(rungs), wood)
  ladder.castShadow = ladder.receiveShadow = true
  group.add(ladder)

  // Hurricane lamps hung at the doors, flush to the walls.
  const doors = [[-8.42, 13.85, 1], [-8.42, 18.05, 1], [8.42, 12.95, -1]]
  const flames = new THREE.InstancedMesh(new THREE.CylinderGeometry(.045, .055, .12, 10), new THREE.MeshBasicMaterial({ color: new THREE.Color(3.4, 2, .8) }), doors.length)
  const frames = []
  for (const [i, [x, z]] of doors.entries()) {
    flames.setMatrixAt(i, new THREE.Matrix4().makeTranslation(x, 2.02, z))
    frames.push(new THREE.ConeGeometry(.095, .09, 10).translate(x, 2.14, z), new THREE.CylinderGeometry(.08, .08, .04, 10).translate(x, 1.94, z),
      new THREE.TorusGeometry(.07, .007, 4, 12).translate(x, 2.23, z))
  }
  group.add(flames, new THREE.Mesh(mergeGeometries(frames), cord))
  ctx.night.addLamps(doors.map(([x, z, out]) => ({ x: x + out * .1, y: 2.02, z, color: [26, 14, 5], radius: 6, soft: .3, mark: 'wednesday-doors' })))

  const aim = v(0, 0, -28), at = v(0, 0, 0)
  function update(time) {
    balloon.position.set(HOME.x, HOME.y + .5 * Math.sin(time * .41), HOME.z)
    balloon.rotation.y = .1 + .105 * Math.sin(time * Math.PI / 10)
    balloon.rotation.z = .02 * Math.sin(time * .23)
    balloon.updateMatrixWorld()
    for (const m of moorings) {
      m.at.copy(m.top).applyMatrix4(balloon.matrixWorld)
      m.cable.lookAt(m.at)
      m.cable.scale.set(.04, .04, m.cable.position.distanceTo(m.at))
    }
    const on = (time % 2.4) < 1.3
    red.visible = on
    redGlow.scale.setScalar(on ? 2.4 : .01)
    aim.x = 7 * Math.sin(time * .2)
    at.copy(lamp.position).applyMatrix4(balloon.matrixWorld)
    const spot = ctx.lights.spot1
    spot.position.copy(at)
    spot.target.position.copy(aim)
    spot.color.set(0xdfe8ff)
    Object.assign(spot, { intensity: 1500, distance: 70, decay: 2, angle: .14, penumbra: .6 })
    spot.userData.beam = .8
  }
  const shown = on => ctx.night.level('wednesday-doors', on ? 1 : 0)
  return { group, update, shown }
}
