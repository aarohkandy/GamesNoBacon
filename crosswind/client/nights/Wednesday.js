// Wednesday, "Lamplighters": the company's barrage balloon is moored far too low and has snagged
// between the roofs, a giant silver belly on top of the avenue. Twenty-two metres of doped fabric,
// three fat fins against the east roofs, four mooring cables, a basket with a lamp that drifts over
// Clock Court, one red lamp under the flank, and the stars of a clear night. Lowest point 11 m.
// Owner: landmarks. PLACES.md has the plan.
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { scannedMaterial } from '../materials.js'
import { avenueLit, lampRank } from '../lamps.js'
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

// The belly takes the street: a warm, uneven patch above every lamp post that is alight, soft at its
// edge and dying up the flanks into the cold, and the red lamp's spill on the cloth round it. Worked
// out here from where the lamps stand, so no light is added. `skin` holds the uniforms.
const POSTS = [-25, -10, 4.9, 21.6]
function silverSkin(map, skin) {
  const material = new THREE.MeshStandardMaterial({ map, bumpMap: map, bumpScale: 1.6, color: 0xc6cedb, roughness: .45, metalness: .6, fog: false })
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, skin)
    shader.vertexShader = 'varying vec3 skinAt;\n' + shader.vertexShader.replace('#include <project_vertex>',
      '#include <project_vertex>\n  skinAt = (modelMatrix * vec4(transformed, 1.)).xyz;')
    shader.fragmentShader = 'varying vec3 skinAt;\nuniform float postLit[4], redOn;\nuniform vec3 redAt;\n' + shader.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      float under = smoothstep(-.3, .95, -inverseTransformDirection(normal, viewMatrix).y);
      float warm = 0.;
      ${POSTS.map((z, i) => `for (float x = -6.65; x < 7.; x += 13.3) warm += postLit[${i}] * exp(-dot(skinAt.xz - vec2(x, ${z.toFixed(2)}), skinAt.xz - vec2(x, ${z.toFixed(2)})) / 17.);`).join('\n      ')}
      float patchy = .78 + .34 * sin(skinAt.x * 1.9 + 2. * sin(skinAt.z * .9)) * sin(skinAt.z * 1.6 + sin(skinAt.x * .7));
      totalEmissiveRadiance += diffuseColor.rgb * under * vec3(.95, .68, .26) * min(warm, 1.2) * patchy * .62;
      totalEmissiveRadiance += diffuseColor.rgb * vec3(1.5, .09, .05) * redOn * exp(-dot(skinAt - redAt, skinAt - redAt) / 3.5);`)
  }
  material.customProgramCacheKey = () => 'balloon-belly'
  return material
}

// The sky light the balloon takes from the setts under it: a soft dark patch lying on the street.
function shade(ground) {
  const g = new THREE.PlaneGeometry(27, 14, 54, 28).rotateX(-Math.PI / 2), p = g.getAttribute('position')
  const dark = new Float32Array(p.count * 4)
  for (let i = 0; i < p.count; i++) {
    const r = Math.min(1, Math.max(0, (Math.hypot(p.getX(i) / 13.5, p.getZ(i) / 7) - .35) / .65))
    dark[i * 4 + 3] = .5 * (1 - r * r * (3 - 2 * r))
  }
  g.setAttribute('color', new THREE.BufferAttribute(dark, 4))
  g.rotateY(HEADING).translate(HOME.x, 0, HOME.z)
  for (let i = 0; i < p.count; i++) p.setY(i, ground(p.getX(i), p.getZ(i)) + .035)
  const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }))
  mesh.renderOrder = 1
  return mesh
}

// A lamplighter's ladder standing flat to a wall: two rails and its rungs, 3.4 m, origin at its foot.
function wallLadder() {
  const parts = [-.2, .2].map(x => new THREE.BoxGeometry(.05, 3.4, .04).translate(x, 1.7, 0))
  for (let i = 0; i < 10; i++) parts.push(new THREE.BoxGeometry(.4, .035, .03).translate(0, .3 + i * .31, 0))
  return mergeGeometries(parts)
}

export function build(ctx) {
  const group = new THREE.Group()
  const skin = { postLit: { value: [0, 0, 0, 0] }, redOn: { value: 0 }, redAt: { value: new THREE.Vector3() } }
  // It takes no fog: the mist lies below it and the moon must pick out its back.
  const cloth = fabric()
  const silver = silverSkin(cloth, skin)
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
  balloon.add(red)
  const patch = shade(ctx.b.ground)
  group.add(balloon, patch)

  // The basket hangs still: wicker, its rim and posts, and the lamp under it.
  const car = [
    new THREE.BoxGeometry(1.9, .95, 1.3).translate(0, 0, 0),
    new THREE.BoxGeometry(2.04, .09, 1.44).translate(0, .5, 0),
    new THREE.BoxGeometry(2.04, .09, 1.44).translate(0, -.5, 0)
  ]
  // The basket goes up with her when her cable is cut, so it is a group of its own.
  const gondola = new THREE.Group()
  group.add(gondola)
  const place = new THREE.Matrix4().makeRotationY(HEADING).setPosition(BASKET)
  const wicker = car.map(g => g.applyMatrix4(place))
  gondola.add(new THREE.Mesh(mergeGeometries(wicker), wood))
  const iron = [new THREE.CylinderGeometry(.34, .42, .4, 20, 1, true).translate(0, -.75, 0), new THREE.TorusGeometry(.43, .035, 5, 24).rotateX(Math.PI / 2).translate(0, -.96, 0)]
  for (const x of [-.95, .95]) for (const z of [-.65, .65]) iron.push(new THREE.CylinderGeometry(.03, .03, 1.5, 6).translate(x, .2, z))
  for (const g of iron) g.applyMatrix4(place)
  gondola.add(new THREE.Mesh(mergeGeometries(iron.splice(0)), cord))
  // Every flame of the night, the gondola's lens among them, is one mesh with its colour per vertex.
  const painted = (g, r, gr, b) => {
    const flat = g.toNonIndexed(), colours = new Float32Array(flat.getAttribute('position').count * 3)
    for (let i = 0; i < colours.length; i += 3) colours.set([r, gr, b], i)
    return flat.setAttribute('color', new THREE.BufferAttribute(colours, 3))
  }
  const white = new THREE.Color(0xdfe8ff).multiplyScalar(5)
  const lens = painted(new THREE.CircleGeometry(.36, 24).rotateX(Math.PI / 2).translate(BASKET.x, BASKET.y - .93, BASKET.z), white.r, white.g, white.b)
  gondola.add(new THREE.Mesh(lens, new THREE.MeshBasicMaterial({ vertexColors: true, fog: false })))
  const lights = []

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
  function rig(time, rise) {
    let n = 0
    // Cut loose, the mooring cables are gone and only the basket's rigging goes up with her.
    for (const [k, m] of (rise ? [] : moorings).entries()) {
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
      a.copy(r.foot).applyAxisAngle(size.set(0, 1, 0), HEADING).add(BASKET).y += rise
      span(n++, a, top, .022)
    }
    ropes.count = n
    ropes.instanceMatrix.needsUpdate = true
  }

  group.add(stars())

  // The lamplighter's ladder, flat against the post at (6.65, 4.9): two rails and eleven rungs.
  const rungs = []
  for (const z of [-.19, .19]) rungs.push(new THREE.BoxGeometry(.045, 3.6, .035).translate(6.43, 1.8, 4.9 + z))
  for (let i = 0; i < 11; i++) rungs.push(new THREE.CylinderGeometry(.018, .018, .38, 6).rotateX(Math.PI / 2).translate(6.43, .28 + i * .31, 4.9))
  const timber = new THREE.Mesh(mergeGeometries(rungs), wood)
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
  const caught = roofs.filter((_, i) => i % 2 === 0)
  const rags = strew(group, [...caught, ...posts], shred(),
    new THREE.MeshStandardMaterial({ map: cloth, color: 0xc6cedb, roughness: .42, metalness: .45, side: THREE.DoubleSide }), { lift: .05, tilt: .3, size: [.75, 1.25] })
  // Those on the posts hang a hand from the mantle, which would burn them out to flat white.
  const bright = new THREE.Color(1, 1, 1), sooted = new THREE.Color(.1, .1, .11)
  for (let i = 0; i < rags.count; i++) rags.setColorAt(i, i < caught.length ? bright : sooted)
  strew(group, perches(ctx.boxes, { height: [.02, .02], every: 9, chance: .17, seed: 31 }), wallLadder(), wood, { lift: .09, tilt: .012 })
  ctx.night.addLamps(doors.map(([x, z, out]) => ({ x: x + out * .1, y: 2.02, z, color: [26, 14, 5], radius: 6, soft: .3, mark: 'wednesday-doors' })))

  const aim = v(0, 0, -39), at = v(0, 0, 0)
  let last = null, litAt = -10, was = true
  function update(time, game) {
    // The cable cut (shared/night-rules.js): slowly at first, then away over the roofs.
    // The cut is on the match's clock; `time` here is the picture's own.
    const cut = game?.deed?.cut, rise = cut == null ? 0 : Math.min(70, 2.2 * Math.max(0, game.time - cut) ** 1.6)
    gondola.position.set(rise * .18, rise, -rise * .3)
    patch.visible = !rise
    const step = last === null ? 0 : Math.min(.1, Math.max(0, time - last))
    last = time
    // It breathes and yaws three degrees over twenty seconds.
    const yaw = Math.sin(time * Math.PI / 10)
    balloon.position.set(HOME.x + rise * .18, HOME.y + rise + .12 * Math.sin(time * .5), HOME.z - rise * .3)
    balloon.rotation.y = HEADING + .05 * yaw
    balloon.rotation.z = .012 * Math.sin(time * .31)
    balloon.scale.setScalar(SCALE * (1 + .005 * Math.sin(time * 1.3)))
    balloon.updateMatrixWorld()
    rig(time, rise)
    // Dark stays dark: the belly is warmed only by lamps that are alight, with a swell as they return.
    // Dark stays dark: only lamps that are alight warm the belly, pair by pair as they return.
    const lit = avenueLit()
    if (lit && !was) litAt = time
    was = lit
    const posts = skin.postLit.value
    POSTS.forEach((z, i) => {
      const goal = lit ? THREE.MathUtils.clamp((time - litAt - .25 * lampRank(z)) / .12, 0, 1) : 0
      posts[i] += (goal - posts[i]) * (step ? Math.min(1, step * 8) : 1)
    })
    const on = (time % 2.4) < 1.3
    red.visible = on
    skin.redOn.value = on ? 1 : 0
    red.getWorldPosition(skin.redAt.value)
    aim.x = 6 * Math.sin(time * .2)
    at.set(BASKET.x, BASKET.y - 1.05, BASKET.z)
    const spot = ctx.lights.spot1
    spot.position.copy(at)
    spot.position.y += rise
    spot.target.position.copy(aim)
    spot.color.set(0xdfe8ff)
    Object.assign(spot, { intensity: rise ? 0 : 1500, distance: 55, decay: 2, angle: .12, penumbra: .6 })
    spot.userData.beam = rise ? 0 : .8
  }
  const shown = on => ctx.night.level('wednesday-doors', on ? 1 : 0)
  return { group, update, shown }
}
