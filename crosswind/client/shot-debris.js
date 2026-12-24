// What a shot leaves lying: brass that flies from the breech, rings on the setts and stays a while,
// and chips and splinters knocked out of what the round met. Two instanced draws, built at load.
import * as THREE from 'three'
import { floorHeight, groundMaterial } from './shot-surface.js'

const SHELLS = 48, CHIPS = 180, SHELL_LIFE = 9

function brass() {
  const shape = [[0, 0], [1.1, 0], [1.1, .07], [.92, .1], [1, .14], [1, .72], [.8, .82], [.8, 1], [.62, 1]]
  return new THREE.LatheGeometry(shape.map(([r, y]) => new THREE.Vector2(r, y - .5)), 9)
}

// A broken bit of wall: a block with every corner knocked somewhere else, flat faces.
function broken() {
  const shape = new THREE.BoxGeometry(1.15, 1.15, 1.15).toNonIndexed(), at = shape.attributes.position
  for (let i = 0; i < at.count; i++) {
    const corner = (at.getX(i) > 0 ? 4 : 0) + (at.getY(i) > 0 ? 2 : 0) + (at.getZ(i) > 0 ? 1 : 0)
    const knock = k => .52 + .48 * Math.abs(Math.sin(corner * 12.9 + k * 78.2))
    at.setXYZ(i, at.getX(i) * knock(1), at.getY(i) * knock(2), at.getZ(i) * knock(3))
  }
  shape.computeVertexNormals()
  return shape
}

/** onLand({x, y, z, speed, surface}) is called for a shell the first two times it strikes. */
export function createDebris(root, onLand) {
  const shellMesh = new THREE.InstancedMesh(brass(),
    new THREE.MeshStandardMaterial({ color: 0xe0b256, metalness: .7, roughness: .28, emissive: 0x42300a, side: THREE.DoubleSide }), SHELLS)
  const chipMesh = new THREE.InstancedMesh(broken(),
    new THREE.MeshLambertMaterial({ color: 0xc6bdb6 }), CHIPS)
  shellMesh.name = 'Spent brass'
  chipMesh.name = 'Chips'
  // One that flies past the eye would fill the picture: within arm's reach it shrinks to nothing.
  const eye = new THREE.Vector3(0, 1e6, 0)
  chipMesh.onBeforeRender = (_renderer, _scene, camera) => { eye.setFromMatrixPosition(camera.matrixWorld) }
  const white = new THREE.Color(1, 1, 1)
  for (let i = 0; i < CHIPS; i++) chipMesh.setColorAt(i, white)
  for (const mesh of [shellMesh, chipMesh]) {
    mesh.frustumCulled = false
    mesh.castShadow = mesh.receiveShadow = false
    mesh.count = 0
    root.add(mesh)
  }
  const pool = size => Array.from({ length: size }, () => ({
    on: false, age: 0, life: 1, p: new THREE.Vector3(), v: new THREE.Vector3(), r: new THREE.Euler(), w: new THREE.Vector3(),
    size: new THREE.Vector3(1, 1, 1), color: new THREE.Color(), floor: 0, hits: 0, rest: false
  }))
  const shells = pool(SHELLS), chips = pool(CHIPS)
  let nextShell = 0, nextChip = 0

  function launch(item, position, velocity, floor, life) {
    item.on = true
    item.rest = false
    item.age = item.hits = 0
    item.life = life
    item.p.copy(position)
    item.v.copy(velocity)
    item.floor = floor
    item.r.set(Math.random() * 6, Math.random() * 6, Math.random() * 6)
    item.w.set(Math.random() * 2 - 1, Math.random() * 2 - 1, Math.random() * 2 - 1).multiplyScalar(26)
  }

  // position, velocity: world. floor: the feet of whoever fired. long: a rifle or shotgun case.
  function shell(position, velocity, floor = 0, long = 1) {
    const s = shells[nextShell++ % SHELLS]
    launch(s, position, velocity, floor, SHELL_LIFE + Math.random())
    s.size.set(.0058, .028 * long, .0058)
  }

  function chip(position, velocity, color, size, long = 1) {
    const c = chips[nextChip++ % CHIPS]
    launch(c, position, velocity, floorHeight(position.x, position.z), 3.2 + Math.random() * 2)
    c.size.set(size * long, size * .55, size * .8)
    c.color.copy(color)
  }

  const dummy = new THREE.Object3D()
  function move(item, dt, shellLike) {
    item.v.y -= 9.8 * dt
    item.p.addScaledVector(item.v, dt)
    item.r.x += item.w.x * dt
    item.r.y += item.w.y * dt
    item.r.z += item.w.z * dt
    // The setts stand a little proud of the flat ground: a case lies on them, not between them.
    const half = shellLike ? item.size.x : item.size.y * .6
    const floor = Math.max(item.floor, floorHeight(item.p.x, item.p.z)) + half + .012
    if (item.p.y > floor || item.v.y > 0) return
    item.p.y = floor
    const speed = -item.v.y
    const surface = shellLike && item.hits < 2 ? groundMaterial(item.p.x, item.p.z) : null
    if (surface) onLand?.({ x: item.p.x, y: item.p.y, z: item.p.z, speed, surface, hit: item.hits })
    item.hits++
    // Snow and standing water swallow a case; stone throws it back up.
    const dead = surface === 'snow' || surface === 'water'
    item.v.y = speed * (dead ? 0 : shellLike ? .42 : .25)
    item.v.x *= dead ? 0 : .6
    item.v.z *= dead ? 0 : .6
    item.w.multiplyScalar(.55)
    if (item.v.y < .45) {
      item.rest = true
      if (shellLike) item.r.set(Math.PI / 2, 0, item.r.z, 'XZY')
      else item.r.set(0, item.r.y, 0)
    }
  }

  function step(list, mesh, dt, shellLike) {
    let live = 0
    for (const item of list) {
      if (!item.on) continue
      item.age += dt
      if (item.age > item.life) { item.on = false; continue }
      if (!item.rest) move(item, dt, shellLike)
      dummy.position.copy(item.p)
      dummy.rotation.copy(item.r)
      dummy.scale.copy(item.size).multiplyScalar(Math.min(1, (item.life - item.age) * 1.5)
        * (shellLike ? 1 : THREE.MathUtils.smoothstep(eye.distanceTo(item.p), .45, 1.5)))
      dummy.updateMatrix()
      mesh.setMatrixAt(live, dummy.matrix)
      if (!shellLike) mesh.setColorAt(live, item.color)
      live++
    }
    mesh.count = live
    mesh.visible = live > 0
    if (!live) return
    mesh.instanceMatrix.needsUpdate = true
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
  }

  return {
    shell, chip,
    update(dt) {
      step(shells, shellMesh, dt, true)
      step(chips, chipMesh, dt, false)
    },
    clear() {
      for (const item of [...shells, ...chips]) item.on = false
      shellMesh.count = chipMesh.count = 0
    }
  }
}
