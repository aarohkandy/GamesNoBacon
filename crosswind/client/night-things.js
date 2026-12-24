// What a night's rule puts in the street (shared/night-rules.js): the balloon's winch and cable, the
// boat's flare bursting overhead, the white rags of the two boys who will not shoot. All of it is
// built at load with plain materials and only shown, moved or hidden in play.
import * as THREE from 'three'
import { WINCH, FLARE, CRATE } from '../shared/night-rules.js'
import { sites as stormSites } from '../shared/storm.js'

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
function winch(map, ground) {
  const here = new THREE.Group(), y = ground(WINCH.x, WINCH.z)
  const iron = new THREE.MeshStandardMaterial({ color: 0x3a3d42, roughness: .5, metalness: .6 })
  const red = new THREE.MeshStandardMaterial({ color: 0xc02a1a, roughness: .55, emissive: 0x8a1808 })
  const frame = new THREE.Group()
  for (const x of [-.55, .55]) {
    const side = new THREE.Mesh(new THREE.BoxGeometry(.09, .95, .8), iron)
    side.position.set(x, .48, 0)
    frame.add(side)
  }
  const base = new THREE.Mesh(new THREE.BoxGeometry(1.5, .14, 1), iron)
  base.position.y = .07
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(.3, .3, 1, 18).rotateZ(Math.PI / 2), red)
  drum.position.y = .68
  frame.add(base, drum)
  frame.position.set(WINCH.x, y, WINCH.z)
  // To her belly (nights/Wednesday.js): thick enough to follow by eye from either start.
  const cable = rod(new THREE.Vector3(WINCH.x, y + .95, WINCH.z), new THREE.Vector3(2, 14.6, -4.5), .055, red)
  const lamp = glow(map, 0xff3a22, 1.5)
  lamp.position.set(WINCH.x, y + 1.35, WINCH.z)
  here.add(frame, cable, lamp)
  return {
    group: here,
    update(time, game) {
      const cut = game.deed.cut
      // Cut, the loose end whips up after her.
      cable.visible = cut == null
      lamp.visible = cut == null && time % 1 < .6
    }
  }
}

// The boat's flare: a spark climbing for the warning, then a burst over the middle of the town.
function flare(map) {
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
      if (wall) wall.style.opacity = phase === 'lit' ? '1' : '0'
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
function crate(map) {
  const here = new THREE.Group(), load = new THREE.Group()
  const wood = new THREE.MeshStandardMaterial({ color: 0x8a6438, roughness: .8, emissive: 0x4a2e10 })
  const band = new THREE.MeshStandardMaterial({ color: 0x23262b, roughness: .5, metalness: .6 })
  const box = new THREE.Mesh(new THREE.BoxGeometry(1.5, .9, 1), wood)
  box.position.y = .45
  load.add(box)
  load.scale.setScalar(1.4)
  for (const x of [-.52, .52]) {
    const strap = new THREE.Mesh(new THREE.BoxGeometry(.09, .94, 1.04), band)
    strap.position.set(x, .45, 0)
    load.add(strap)
  }
  const lid = new THREE.Mesh(new THREE.BoxGeometry(1.56, .08, 1.06), band)
  lid.position.y = .92
  load.add(lid)
  const rope = rod(new THREE.Vector3(0, .95, 0), new THREE.Vector3(0, 24, 0), .04, band)
  load.add(rope)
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
      rope.visible = load.position.y > .05
      lamp.visible = beam.visible = !open && time % 1.2 < .95
      lid.position.set(open ? .9 : 0, open ? .08 : .92, 0)
      lid.rotation.z = open ? -.35 : 0
    }
  }
}

// The clock's light stands on the one site that can send tonight.
function beacon(map, ground) {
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
      const site = stormSites.find(s => s.id === game.site)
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
  if (mapName === 'cape') Object.assign(things, { flare: flare(map), crate: crate(map) })
  if (mapName === 'ridge') things.boys = rags()
  for (const [rule, thing] of Object.entries(things)) {
    thing.group.name = 'Night rule / ' + rule
    thing.group.visible = false
    scene.add(thing.group)
  }
  return (time, game) => {
    for (const [rule, thing] of Object.entries(things)) {
      const on = game?.deed?.rule === rule
      thing.group.visible = on
      if (on) thing.update(time, game)
      else thing.off?.()
    }
  }
}
