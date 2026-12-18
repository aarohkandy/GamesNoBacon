import * as THREE from 'three'
import { boxes, mapId } from '../shared/arena.js'
import { extensions } from '../shared/extensions.js'

// All shadows use one small filtered mask. Its outermost texels are black so
// clipped, rotated quads can safely sample beyond the footprint of the boot.
function contactMask() {
  const size = 64, data = new Uint8Array(size * size * 4)
  for (let i = 0; i < size * size; i++) {
    const x = (i % size) / (size - 1) * 2 - 1
    const z = Math.floor(i / size) / (size - 1) * 2 - 1
    data[i * 4 + 1] = 255 * Math.max(0, 1 - x * x - z * z) ** 2.8
  }
  const texture = new THREE.DataTexture(data, size, size)
  texture.generateMipmaps = true
  texture.minFilter = THREE.LinearMipmapLinearFilter
  texture.magFilter = THREE.LinearFilter
  texture.needsUpdate = true
  return texture
}

const finish = new THREE.MeshBasicMaterial({
  name: 'Operator / floor occlusion', color: 0x02050a, alphaMap: contactMask(),
  transparent: true, depthWrite: false, depthTest: true, vertexColors: true,
  polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1, toneMapped: false
})
const floors = new WeakMap()
const pavement = { x0: -37, x1: 37, z0: -37, z1: 37, y: 0 }
const bootFalloff = .235
function surfaces() {
  if (!floors.has(boxes)) {
    floors.set(boxes, [...boxes, ...extensions[mapId]].map(b => ({
      x0: b.x - b.w / 2, x1: b.x + b.w / 2, z0: b.z - b.d / 2, z1: b.z + b.d / 2,
      y: b.y + b.h, step: b.step
    })))
  }
  return floors.get(boxes)
}

// A single translucent batch per actor, including the shadow of both boots.
// Each rail, stair tread and platform receives only its own clipped rectangle.
export function operatorContact(group) {
  const capacity = 64
  const geometry = new THREE.BufferGeometry()
  const position = new THREE.BufferAttribute(new Float32Array(capacity * 12), 3)
  const uv = new THREE.BufferAttribute(new Float32Array(capacity * 8), 2)
  const color = new THREE.BufferAttribute(new Uint8Array(capacity * 16).fill(255), 4, true)
  for (const [name, attr] of Object.entries({ position, uv, color })) {
    geometry.setAttribute(name, attr.setUsage(THREE.DynamicDrawUsage))
  }
  const indices = []
  for (let i = 0; i < capacity * 4; i += 4) indices.push(i, i + 1, i + 2, i, i + 2, i + 3)
  geometry.setIndex(indices)
  const contact = new THREE.Mesh(geometry, finish)
  const air = new THREE.Mesh(geometry, finish)
  contact.name = 'Foot contact'
  air.name = 'Airborne occlusion'
  for (const mesh of [contact, air]) {
    mesh.renderOrder = 3
    mesh.frustumCulled = false // Already culled along with its operator by drawPlayers.
    mesh.userData.skipDeckReflection = true
    group.add(mesh)
  }
  const local = []
  const origin = group.position
  const projected = new THREE.Vector3()
  let ca = 1, sa = 0, count = 0, grounded = true
  let direct = 1, legX = 0, legZ = 0, load = 0

  function begin(planted, exposure = 1) {
    grounded = planted
    // Match the squared skylight response on the uniform and gloves.
    direct = THREE.MathUtils.clamp(exposure, 0, 1) ** 2
    legX = legZ = load = 0
    const yaw = group.rotation.y
    contact.rotation.y = air.rotation.y = -yaw
    ca = Math.cos(yaw)
    sa = Math.sin(yaw)
    count = local.length = 0
    if (origin.y < 1.55) local.push(pavement)
    for (const b of surfaces()) {
      // Allow for an interpolated riser, never project onto an overhead deck.
      if (b.y > origin.y + (b.step ? .2 : .025) || origin.y - b.y > 1.55) continue
      if (b.x1 < origin.x - 1.4 || b.x0 > origin.x + 1.4 ||
        b.z1 < origin.z - 1.4 || b.z0 > origin.z + 1.4) continue
      local.push(b)
    }
  }

  function vertex(x, z, y, dx, dz, c, s, w, d, opacity) {
    position.setXYZ(count, x, y, z)
    uv.setXY(count, .5 + (dx * c - dz * s) / (w * 2), .5 + (dx * s + dz * c) / (d * 2))
    color.setW(count, opacity)
    count++
  }

  function patch(x, z, height, w, d, yaw, density, falloff, ceiling = Infinity) {
    if (density < .005) return
    const c = Math.cos(yaw), s = Math.sin(yaw)
    const rx = Math.hypot(w * c, d * s), rz = Math.hypot(w * s, d * c)
    for (const b of local) {
      if (b.y > ceiling) continue
      const gap = Math.max(0, origin.y + height - b.y)
      const opacity = density * Math.max(0, 1 - gap / falloff) ** 2
      if (opacity < .005) continue
      const left = Math.max(x - rx, b.x0 - origin.x), right = Math.min(x + rx, b.x1 - origin.x)
      const near = Math.max(z - rz, b.z0 - origin.z), far = Math.min(z + rz, b.z1 - origin.z)
      if (right <= left || far <= near) continue
      const y = b.y - origin.y + (b.y ? .008 : .005)
      vertex(left, near, y, left - x, near - z, c, s, w, d, opacity)
      vertex(left, far, y, left - x, far - z, c, s, w, d, opacity)
      vertex(right, far, y, right - x, far - z, c, s, w, d, opacity)
      vertex(right, near, y, right - x, near - z, c, s, w, d, opacity)
    }
  }

  function foot(root, target, side, lift, drop, toeYaw = -.16 * side) {
    if (!grounded || drop >= .95) return
    // Target is in pelvis space. Project the centre of the sole, 54 mm in
    // front of the ankle, after the root's yaw and lateral weight transfer.
    projected.copy(target).applyQuaternion(root.quaternion).add(root.position)
    const yaw = group.rotation.y + root.rotation.y + toeYaw
    const x = projected.x * ca + projected.z * sa - .054 * Math.sin(yaw)
    const z = projected.z * ca - projected.x * sa - .054 * Math.cos(yaw)
    let support = -Infinity
    for (const b of local) {
      if (origin.x + x >= b.x0 && origin.x + x <= b.x1 &&
        origin.z + z >= b.z0 && origin.z + z <= b.z1) support = Math.max(support, b.y)
    }
    // Place the ankle before solving its knee. A foot over the outside edge
    // of the balcony must never stretch down to the street to find support.
    if (Math.abs(support - origin.y) <= .24 && !drop) {
      target.y += support - origin.y
      projected.y += support - origin.y
    }
    const height = projected.y - .093
    if (direct < 1) {
      // Weight each lower leg against its own tread. A recovering heel
      // or a foot hanging over a ledge contributes little to local occlusion.
      const weight = THREE.MathUtils.clamp(1 - (origin.y + height - support) / bootFalloff, 0, 1) ** 2
      legX += x * weight
      legZ += z * weight
      load += weight
    }
    patch(x, z, height, .195 + .045 * lift, .315 + .048 * lift, yaw, .94 * (1 - drop), bootFalloff, origin.y + height + .03)
  }

  function end(drop, moving) {
    const city = mapId === 'ridge'
    const strength = grounded ? 1 : .78
    patch(0, 0, 0, .69 + .6 * drop, .62 + .17 * moving, group.rotation.y, .57 * strength, 1.52)
    // Reuse the sun's penumbra for a softer pool between the supporting
    // legs indoors. The boot and broad body contacts remain independent.
    const localWeight = .42 * (1 - direct) / Math.max(1, load)
    const density = .37 * direct + .15 * (1 - direct) * Math.min(1, load)
    patch((city ? .21 : .28) * direct + legX * localWeight,
      (city ? -.15 : .33) * direct + legZ * localWeight, 0,
      .38 + .04 * direct, .38 + (city ? .36 : .57) * direct, city ? -.96 : .69,
      density * strength * (1 - drop), .48 + .64 * direct)
    contact.visible = grounded && count > 0
    air.visible = !grounded && count > 0
    geometry.setDrawRange(0, count * 1.5)
    for (const attr of [position, uv, color]) {
      attr.clearUpdateRanges()
      if (count) attr.addUpdateRange(0, count * attr.itemSize)
      attr.needsUpdate = true
    }
  }

  return { begin, foot, end, dispose: () => geometry.dispose() }
}
