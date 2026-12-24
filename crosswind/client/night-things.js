// What a night's rule puts in the street (shared/night-rules.js): the balloon's winch and cable, the
// boat's flare bursting overhead, the white rags of the two boys who will not shoot. All of it is
// built at load with plain materials and only shown, moved or hidden in play.
import * as THREE from 'three'
import { WINCH, FLARE, CRATE } from '../shared/night-rules.js'
import { sites } from '../shared/arena.js'
import { buildRoundThings } from './round-events.js'
import { cableTop } from './nights/Wednesday.js'
import * as rules from '../shared/night-rules.js'
import { boyHands } from './boy-sound.js'

// A soft round glow, made once.
function glowTexture(size = 64) {
  const data = new Uint8Array(size * size * 4)
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const r = Math.hypot(x + .5 - size / 2, y + .5 - size / 2) / (size / 2)
    data.set([255, 255, 255, 255 * Math.max(0, 1 - r) ** 2], (y * size + x) * 4)
  }
  const map = new THREE.DataTexture(data, size, size)
  map.magFilter = map.minFilter = THREE.LinearFilter
  map.needsUpdate = true
  return map
}
const glow = (map, color, size) => {
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }))
  sprite.scale.setScalar(size)
  return sprite
}
const rod = (from, to, radius, material) => {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, from.distanceTo(to), 8), material)
  mesh.position.addVectors(from, to).multiplyScalar(.5)
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.clone().sub(from).normalize())
  return mesh
}

// The winch on Clock Avenue and the red cable from it up to the balloon.
// The winch drum's paint: the trams' red gone dull, grimed toward the cheeks, rubbed through to dark
// iron where the cable rides and chipped all over. u runs round the drum, v along it.
function drumPaint() {
  const W = 256, H = 128, data = new Uint8Array(W * H * 4)
  let seed = 41
  const rand = () => (seed = seed * 16807 % 2147483647) / 2147483647
  const grid = Array.from({ length: 33 * 17 }, rand)
  const noise = (x, y) => {
    const gx = x / W * 32, gy = y / H * 16, i = Math.floor(gx), j = Math.floor(gy), fx = gx - i, fy = gy - j
    const at = (a, b) => grid[b * 33 + a % 32]
    return (at(i, j) * (1 - fx) + at(i + 1, j) * fx) * (1 - fy) + (at(i, j + 1) * (1 - fx) + at(i + 1, j + 1) * fx) * fy
  }
  const rubbed = Array.from({ length: H }, (_, y) => Math.abs(y / H - .5) < .28 && rand() < .34 ? .4 + .6 * rand() : 0)
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const v = y / (H - 1), n = noise(x, y), fine = rand()
    const grime = (1 - .5 * Math.max(0, Math.abs(v - .5) * 2 - .55) / .45) * (.7 + .5 * n)
    const bare = Math.max(rubbed[y] * Math.min(1, noise((x * 3) % W, y) * 1.6), noise((x * 5) % W, (y * 5) % H) > .74 ? .9 : 0, fine > .985 ? .7 : 0)
    const red = [92, 12, 8], steel = [52, 40, 34]
    for (let k = 0; k < 3; k++) data[(y * W + x) * 4 + k] = Math.min(255, (red[k] * grime * (1 - bare) + steel[k] * bare) * (.9 + .2 * fine))
    data[(y * W + x) * 4 + 3] = 255
  }
  const map = new THREE.DataTexture(data, W, H)
  map.colorSpace = THREE.SRGBColorSpace
  map.wrapS = THREE.RepeatWrapping
  map.magFilter = THREE.LinearFilter
  map.minFilter = THREE.LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.needsUpdate = true
  return map
}

function winch(map, ground) {
  const here = new THREE.Group(), y = ground(WINCH.x, WINCH.z)
  const iron = new THREE.MeshStandardMaterial({ color: 0x3a3d42, roughness: .5, metalness: .6 })
  const red = new THREE.MeshStandardMaterial({ color: 0xc02a1a, roughness: .55, emissive: 0x8a1808 })
  const frame = new THREE.Group()
  const paint = new THREE.MeshStandardMaterial({ map: drumPaint(), roughness: .66, metalness: .08, envMapIntensity: .5 })
  for (const x of [-.55, .55]) {
    const side = new THREE.Mesh(new THREE.BoxGeometry(.09, .95, .8), iron)
    side.position.set(x, .48, 0)
    frame.add(side)
  }
  const base = new THREE.Mesh(new THREE.BoxGeometry(1.5, .14, 1), iron)
  base.position.y = .07
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(.3, .3, 1, 32).rotateZ(Math.PI / 2), paint)
  drum.position.y = .68
  // Its two iron cheeks, and the spare turns of her cable wound on it.
  const cheek = new THREE.CylinderGeometry(.37, .37, .05, 32).rotateZ(Math.PI / 2)
  for (const x of [-.48, .48]) {
    const end = new THREE.Mesh(cheek, iron)
    end.position.set(x, .68, 0)
    frame.add(end)
  }
  const turns = Array.from({ length: 161 }, (_, i) => new THREE.Vector3(-.22 + i / 160 * .44, Math.cos(i / 160 * Math.PI * 18) * .314, Math.sin(i / 160 * Math.PI * 18) * .314))
  const coil = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(turns), 320, .017, 5), iron)
  coil.position.y = .68
  frame.add(base, drum, coil)
  frame.position.set(WINCH.x, y, WINCH.z)
  // Up to her (nights/Wednesday.js says where): a steel cable of three strands twisted together. Each
  // that parts leaves a curled end at the drum and one thrashing under the basket, and shakes the rest.
  const MAN = /** @type {any} */ (rules).BOY !== false
  const steel = MAN ? new THREE.MeshStandardMaterial({ color: 0x646c76, roughness: .34, metalness: .85, emissive: 0x07090c }) : red
  const foot = new THREE.Vector3(WINCH.x, y + .95, WINCH.z)
  const bend = points => new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)))
  const tail = new THREE.TubeGeometry(bend([[0, 0, 0], [.02, .2, 0], [.12, .34, .02], [.24, .32, .04], [.27, .2, .03], [.2, .14, .02]]), 20, .014, 5)
  // One metre high and one `thick` wide: a helix, so the three lie round each other. Its rings lie
  // flat, for the mesh is stretched many metres upward and a ring on edge would be stretched with it.
  const lay = phase => {
    if (!MAN) return new THREE.CylinderGeometry(1, 1, 1, 8, 1, true).translate(0, .5, 0)
    const rings = 160, sides = 5, position = [], normal = [], index = []
    for (let k = 0; k <= rings; k++) {
      const turn = phase + k / rings * Math.PI * 2 * 11
      for (let j = 0; j <= sides; j++) {
        const a = j / sides * Math.PI * 2, x = Math.cos(a), z = Math.sin(a)
        position.push(Math.cos(turn) * .9 + x * .85, k / rings, Math.sin(turn) * .9 + z * .85)
        normal.push(x, 0, z)
      }
    }
    for (let k = 0; k < rings; k++) for (let j = 0; j < sides; j++) {
      const a = k * (sides + 1) + j, b = a + sides + 1
      index.push(a, b, a + 1, a + 1, b, b + 1)
    }
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3))
    geometry.setIndex(index)
    return geometry
  }
  // The eye the street is drawn for (not the puddles', which is under the road).
  let eye = null
  const strands = [0, 1, 2].map(i => {
    const geometry = lay(i / 3 * Math.PI * 2), line = new THREE.Mesh(geometry, steel)
    line.frustumCulled = false
    line.onBeforeRender = (_, __, camera) => { if (camera.matrixWorld.elements[13] > 0) eye = camera }
    const curl = new THREE.Mesh(tail, steel)
    curl.position.set(foot.x + (i - 1) * .22, foot.y - .05, foot.z)
    curl.rotation.y = i * 2.1
    here.add(line, curl)
    return { line, curl, base: geometry.attributes.position.array.slice(), moved: false }
  })
  // Broken wires standing out of it, more with each strand gone.
  const wires = Array.from({ length: 10 }, (_, i) => {
    const wire = new THREE.Mesh(new THREE.CylinderGeometry(.004, .004, 1, 4).translate(0, .5, 0), steel)
    here.add(wire)
    return { wire, at: .16 + .08 * i + .03 * Math.sin(i * 7), turn: i * 2.4 }
  })
  const lamp = glow(map, 0xff3a22, 1.5)
  // With him up there, a third: his lamp is to be the only warm thing near him.
  if (MAN) lamp.material.color.multiplyScalar(1 / 3)
  lamp.position.set(WINCH.x, y + 1.35, WINCH.z)
  here.add(frame, lamp)
  const up = new THREE.Vector3(0, 1, 0), from = new THREE.Vector3(), to = new THREE.Vector3(), along = new THREE.Vector3(), side = new THREE.Vector3()
  let count = 0, partedAt = -1e9
  const kink = new THREE.Vector3(), ray = new THREE.Vector3(), span = new THREE.Vector3(), rel = new THREE.Vector3()
  const local = new THREE.Vector3(), back = new THREE.Quaternion()
  // How far along the cable the cutters' jaws lie, and `kink` set to what brings it between them as
  // the man holding them sees it; 0 when nobody here holds them to it.
  function jawsAt() {
    const jaws = boyHands.jaws
    if (!eye || performance.now() - jaws.at > 200) return 0
    const from_ = ray.set(jaws.x, jaws.y, .5).unproject(eye).sub(eye.position).normalize()
    span.copy(cableTop).sub(foot)
    rel.copy(eye.position).sub(foot)
    const b = from_.dot(span), c = span.lengthSq(), d = from_.dot(rel)
    const t = THREE.MathUtils.clamp((span.dot(rel) - b * d) / (c - b * b), .08, .7)
    const k = t * b - d
    if (k < .3) return 0
    kink.copy(eye.position).addScaledVector(from_, k).sub(foot).addScaledVector(span, -t)
    return t
  }
  return {
    group: here,
    update(time, game) {
      const cut = game.deed.cut, parted = game.deed.strands ?? 0, plain = game.deed.boy === undefined
      if (parted !== count) partedAt = parted > count ? time : -1e9, count = parted
      const jolt = time - partedAt
      // Cut, the loose end whips up after her.
      const whip = cut == null ? 0 : game.time - cut
      const held = !plain && cut == null ? jawsAt() : 0
      strands.forEach((strand, i) => {
        const { line, curl } = strand
        // Without him it is one cable: the middle strand, thick, gone at the cut.
        const whole = plain ? i === 1 : i >= parted
        line.visible = cut == null ? whole : !plain && whip < .55
        curl.visible = !plain && (cut != null || !whole)
        if (!line.visible) return
        from.copy(foot)
        to.copy(cableTop)
        along.copy(to).sub(from)
        side.crossVectors(along, up).normalize()
        // Thinner with each one gone, and the last sings with the strain.
        const thick = plain ? .055 : .024 - .003 * parted
        if (parted === 2 && cut == null) from.addScaledVector(side, .006 * Math.sin(time * 90))
        if (cut != null) {
          // What is left on the drum lashes round and drops.
          const k = whip / .55, long = 3.2 * (1 - k) + .2
          to.set(Math.sin(whip * 31 + i * 2) * .8, 1 - 1.4 * k, Math.cos(whip * 23 + i * 3) * .8).normalize().multiplyScalar(long).add(from)
        }
        along.copy(to).sub(from)
        const length = along.length()
        line.position.copy(from)
        line.quaternion.setFromUnitVectors(up, along.divideScalar(length))
        line.scale.set(thick, length, thick)
        // A wave runs up it when a strand goes, and again, harder, as the last one does.
        const wave = !plain && jolt < 2 ? .22 * Math.exp(-jolt * 2.6) : 0
        if (MAN && (wave > .002 || held || strand.moved)) {
          const at = line.geometry.attributes.position, was = strand.base
          if (held) local.copy(kink).applyQuaternion(back.copy(line.quaternion).invert()), local.set(local.x / thick, local.y / length, local.z / thick)
          for (let k = 0; k < at.count; k++) {
            const h = was[k * 3 + 1]
            const w = held ? h < held ? h / held : (1 - h) / (1 - held) : 0
            at.setXYZ(k, was[k * 3] + wave / thick * Math.sin(Math.PI * h) * Math.sin(9 * h - 34 * jolt + i) + (held ? local.x * w : 0),
              h + (held ? local.y * w : 0), was[k * 3 + 2] + (held ? local.z * w : 0))
          }
          at.needsUpdate = true
          strand.moved = wave > .002 || !!held
        }
      })
      along.copy(cableTop).sub(foot)
      wires.forEach(({ wire, at, turn }, i) => {
        wire.visible = !plain && cut == null && i < parted * 5
        if (!wire.visible) return
        wire.position.copy(foot).addScaledVector(along, at)
        wire.quaternion.setFromUnitVectors(up, side.set(Math.cos(turn), .7 + .2 * Math.sin(time * 5 + i), Math.sin(turn)).normalize())
        wire.scale.y = .16 + .1 * (i % 3) / 2
      })
      // While he hangs there its red haze would lie across him.
      lamp.visible = cut == null && time % 1 < .6 && (plain || !parted)
    }
  }
}

// The boat's flare: a spark climbing for the warning, then a burst over the middle of the town.
// `red`: how strong the frame round the view burns (a round's flare asks for less than the boat's).
export function flare(map, red = 1) {
  const here = new THREE.Group()
  const spark = glow(map, 0xffb070, 1.3), core = glow(map, 0xffd0c0, 4.5), wash = glow(map, 0xff2a14, 34)
  here.add(spark, core, wash)
  // Tests build the nights with no page to paint on.
  const wall = typeof document === 'undefined' ? null : document.createElement('div')
  if (wall) Object.assign(wall, { id: 'flare-wash' }).style.cssText = 'position:fixed;inset:0;pointer-events:none;opacity:0;transition:opacity .12s;' +
    'background:radial-gradient(ellipse at 50% 20%,rgba(255,60,30,.2),rgba(200,20,10,.45) 100%);box-shadow:inset 0 0 0 6px #ff3a22'
  if (wall) document.body.append(wall)
  let phase = 'dark', at = 0
  return {
    group: here,
    update(time, game) {
      const now = game.phase === 'live' ? game.deed.phase : 'dark'
      if (now !== phase) { phase = now; at = time }
      const age = time - at, up = phase === 'warn' ? Math.min(1, age / FLARE.warn) : 1
      spark.visible = phase === 'warn'
      spark.position.set(-4, 2 + 14 * up, 4)
      core.visible = wash.visible = phase === 'lit'
      core.position.set(-4, 16 - age * .7, 4)
      wash.position.copy(core.position)
      wash.material.opacity = .85 + .15 * Math.sin(time * 37)
      if (wall) wall.style.opacity = phase === 'lit' ? String(red) : '0'
    },
    off() { if (wall) wall.style.opacity = '0' }
  }
}

// A white rag on a stick beside each boy who waits to be sent home.
function rags() {
  const here = new THREE.Group()
  const cloth = new THREE.MeshStandardMaterial({ color: 0xd8d3c4, roughness: .95, emissive: 0x3c3a34, side: THREE.DoubleSide })
  const wood = new THREE.MeshStandardMaterial({ color: 0x4a3826, roughness: .9 })
  const all = [0, 1].map(() => {
    const one = new THREE.Group()
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(.025, .025, 1.7, 6), wood)
    stick.position.y = 1.55
    const rag = new THREE.Mesh(new THREE.PlaneGeometry(.66, .44, 10, 3), cloth)
    const p = rag.geometry.getAttribute('position')
    // Folds that deepen away from the stick, and a free end that hangs.
    for (let i = 0; i < p.count; i++) {
      const out = (p.getX(i) + .33) / .66
      p.setXYZ(i, p.getX(i), p.getY(i) - .17 * out * out, .1 * out * Math.sin(out * 9 + p.getY(i) * 5))
    }
    rag.geometry.computeVertexNormals()
    rag.position.set(.35, 2.17, 0)
    one.add(stick, rag)
    here.add(one)
    return one
  })
  return {
    group: here,
    update(time, game) {
      all.forEach((one, i) => {
        const boy = game.deed.boys[i], man = boy && game.players.find(p => p.id === boy.id)
        one.visible = !!man?.alive && (boy.state === 'waiting' || boy.state === 'going')
        if (!one.visible) return
        // In his left hand, turned to the man it is shown to.
        one.position.set(man.x - .42 * Math.cos(man.yaw), man.y, man.z + .42 * Math.sin(man.yaw))
        one.rotation.y = man.yaw + .14 * Math.sin(time * 3 + i * 2)
      })
    }
  }
}

// Rings on the water where a man is running: white for our own side, red for theirs and seen
// through walls, because sound goes round them.
function rings(ground) {
  const here = new THREE.Group(), one = new THREE.Object3D()
  const shape = new THREE.RingGeometry(.76, 1, 36).rotateX(-Math.PI / 2)
  const make = (color, opacity, depthTest) => {
    const mesh = new THREE.InstancedMesh(shape, new THREE.MeshBasicMaterial({ color, opacity, transparent: true, depthWrite: false, depthTest, fog: false }), 48)
    mesh.frustumCulled = false
    mesh.renderOrder = 30
    mesh.count = 0
    here.add(mesh)
    return mesh
  }
  const mine = make(0xdcebff, .75, true), theirs = make(0xff3a22, .85, false)
  return {
    group: here,
    update(time, game) {
      let a = 0, b = 0
      for (const r of game.deed.rings ?? []) {
        const age = Math.max(0, game.time - r.at)
        if (age > 1.1) continue
        one.position.set(r.x, ground(r.x, r.z) + .09, r.z)
        one.scale.setScalar(.35 + age * 1.5)
        one.updateMatrix()
        const mesh = r.mine ? mine : theirs, i = r.mine ? a++ : b++
        if (i < 48) mesh.setMatrixAt(i, one.matrix)
      }
      mine.count = Math.min(48, a)
      theirs.count = Math.min(48, b)
      mine.instanceMatrix.needsUpdate = theirs.instanceMatrix.needsUpdate = true
    }
  }
}

// The crate of guns on the crane's rope, lowering onto the Plaza with a lamp on it.
export function crate(map, scene) {
  const here = new THREE.Group(), load = new THREE.Group()
  const wood = new THREE.MeshStandardMaterial({ color: 0x2e2116, roughness: .9 })
  const hemp = new THREE.MeshStandardMaterial({ color: 0x6a5e44, roughness: 1 })
  // The WTEC case of the stacks beside it: their own shape and paint (they are in the street by now),
  // so it takes the same light and builds no shader of its own.
  const stack = /** @type {any} */ (scene.getObjectByName('Blackwater / cover / long'))
  if (stack) {
    const body = new THREE.InstancedMesh(stack.geometry, stack.material, 1)
    body.setMatrixAt(0, new THREE.Matrix4().makeScale(1.5, .92, 1))
    body.setColorAt(0, new THREE.Color(0xffffff))
    body.receiveShadow = true   // it moves, so it throws no shadow into the held ones
    load.add(body)
  } else {
    // A street with no stacks of its own: a plain case.
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.5, .92, 1), wood)
    body.position.y = .46
    load.add(body)
  }
  load.scale.setScalar(1.4)
  // Two rope strops round it, and their legs up to the hook.
  const strops = new THREE.Group(), legs = new THREE.Group()
  const rope3 = (to, a, b) => to.add(rod(new THREE.Vector3(...a), new THREE.Vector3(...b), .026, hemp))
  for (const x of [-.5, .5]) {
    const loop = [[x, -.01, -.52], [x, -.01, .52], [x, .94, .52], [x, .94, -.52]]
    loop.forEach((from, i) => rope3(strops, from, loop[(i + 1) % 4]))
    for (const z of [-.52, .52]) rope3(legs, [x, .94, z], [0, 1.95, 0])
  }
  // Shown only once it is broken open: the lid, thrown aside.
  const lid = new THREE.Mesh(new THREE.BoxGeometry(1.56, .08, 1.06), wood)
  lid.position.set(.9, .08, 0)
  lid.rotation.z = -.35
  const rope = rod(new THREE.Vector3(0, 1.95, 0), new THREE.Vector3(0, 24, 0), .04, hemp)
  load.add(strops, legs, lid, rope)
  const lamp = glow(map, 0xffc060, 2.6)
  lamp.position.y = 1.5
  load.add(lamp)
  // A column of light to run to, seen from either start.
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(.45, .9, 30, 20, 1, true),
    new THREE.MeshBasicMaterial({ color: 0xffc060, transparent: true, opacity: .16, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }))
  beam.position.y = 15
  here.add(load, beam)
  here.position.set(CRATE.x, 0, CRATE.z)
  let open = false
  return {
    group: here,
    update(time, game) {
      open = !!game.deed.taken
      load.position.y = game.phase === 'live' ? game.deed.height : CRATE.drop
      rope.visible = legs.visible = !open && load.position.y > .05
      strops.visible = !open
      lid.visible = open
      lamp.visible = beam.visible = !open && time % 1.2 < .95
    }
  }
}

// The clock's light stands on the one site that can send tonight.
export function beacon(map, ground) {
  const here = new THREE.Group()
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(.7, 1.6, 40, 24, 1, true),
    new THREE.MeshBasicMaterial({ color: 0xffe2a0, transparent: true, opacity: .2, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }))
  beam.position.y = 20
  const pool = new THREE.Mesh(new THREE.RingGeometry(3.6, 4.2, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffd070, transparent: true, opacity: .7, depthWrite: false, fog: false }))
  pool.position.y = .1
  const star = glow(map, 0xffd890, 4)
  star.position.y = 7
  here.add(beam, pool, star)
  return {
    group: here,
    update(time, game) {
      const site = sites.find(s => s.id === game.site)
      here.visible = !!site && !game.device
      if (!site) return
      here.position.set(site.x, ground(site.x, site.z), site.z)
      // It flickers for the last seconds before the clock moves it.
      beam.material.opacity = game.deed.left < 4 && time % .4 < .2 ? .05 : .2
    }
  }
}

/** Once per renderer, before warm(). Returns update(time, game). */
export function buildNightThings(scene, mapName, ground) {
  const map = glowTexture()
  const things = {}
  if (mapName === 'storm') Object.assign(things, { cable: winch(map, ground), wade: rings(ground), clock: beacon(map, ground) })
  if (mapName === 'cape') Object.assign(things, { flare: flare(map), crate: crate(map, scene) })
  if (mapName === 'ridge') things.boys = rags()
  for (const [rule, thing] of Object.entries(things)) {
    thing.group.name = 'Night rule / ' + rule
    thing.group.visible = false
    scene.add(thing.group)
  }
  const round = buildRoundThings(scene, map, ground)
  return (time, game) => {
    round(time, game)
    for (const [rule, thing] of Object.entries(things)) {
      const on = game?.deed?.rule === rule
      thing.group.visible = on
      if (on) thing.update(time, game)
      else thing.off?.()
    }
  }
}
