// What a night's rule puts in the street (shared/night-rules.js): the balloon's winch and cable, the
// boat's flare bursting overhead, the white rags of the two boys who will not shoot. All of it is
// built at load with plain materials and only shown, moved or hidden in play.
import * as THREE from 'three'
import { WINCH, FLARE } from '../shared/night-rules.js'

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
  const wall = typeof document === 'undefined' ? { style: {} } : document.createElement('div')
  wall.id = 'flare-wash'
  wall.style.cssText = 'position:fixed;inset:0;pointer-events:none;opacity:0;transition:opacity .12s;' +
    'background:radial-gradient(ellipse at 50% 20%,rgba(255,60,30,.34),rgba(200,20,10,.55) 100%);box-shadow:inset 0 0 0 6px #ff3a22'
  if (typeof document !== 'undefined') document.body.append(wall)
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
      wall.style.opacity = phase === 'lit' ? '1' : '0'
    },
    off() { wall.style.opacity = '0' }
  }
}

// A white rag on a stick beside each boy who waits to be sent home.
function rags() {
  const here = new THREE.Group()
  const cloth = new THREE.MeshStandardMaterial({ color: 0xf2f0e8, roughness: .85, emissive: 0x77756c, side: THREE.DoubleSide })
  const wood = new THREE.MeshStandardMaterial({ color: 0x4a3826, roughness: .9 })
  const all = [0, 1].map(() => {
    const one = new THREE.Group()
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(.022, .022, 1.5, 6), wood)
    stick.position.y = 1.55
    const rag = new THREE.Mesh(new THREE.PlaneGeometry(.62, .42, 6, 1), cloth)
    const p = rag.geometry.getAttribute('position')
    for (let i = 0; i < p.count; i++) p.setZ(i, .05 * Math.sin((p.getX(i) + .31) * 14))
    rag.geometry.computeVertexNormals()
    rag.position.set(.33, 2.07, 0)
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

/** Once per renderer, before warm(). Returns update(time, game). */
export function buildNightThings(scene, mapName, ground) {
  const map = glowTexture()
  const things = {}
  if (mapName === 'storm') things.cable = winch(map, ground)
  if (mapName === 'cape') things.flare = flare(map)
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
