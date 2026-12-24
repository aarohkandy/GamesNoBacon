// First-person arms and hands: Microsoft Rocketbox people (MIT), their own sleeves and
// fingers. A wrist is placed in view space, the arm reaches it from a shoulder below the
// screen, and the fingers close until they meet the gun. Poses are worked out once per gun.
import * as THREE from 'three'
import { assets } from './weapon-assets.js'
import { weaponMaterials, dye } from './weapon-surfaces.js'

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)
const deg = Math.PI / 180
const FINGERS = ['1', '2', '3', '4']
const TEAM = { striker: 'armA', company: 'armB' }

// An orthonormal frame from a direction and a second direction that only has to lean the right way.
function frame(along, side, out = new THREE.Matrix4()) {
  const y = along.clone().normalize()
  const x = side.clone().addScaledVector(y, -side.dot(y)).normalize()
  return out.makeBasis(x, y, x.clone().cross(y))
}
const turnBetween = (fromA, fromB, toA, toB) => new THREE.Quaternion().setFromRotationMatrix(
  frame(toA, toB).multiply(frame(fromA, fromB).transpose()))

// The skeleton of one person's two arms, read in its bind pose.
function readArm(root, side) {
  const bone = name => {
    const found = root.getObjectByName('Bip01_' + side + '_' + name) ?? root.getObjectByName('Bip01 ' + side + ' ' + name) ??
      root.getObjectByName('Bip01' + side + name)
    if (!found) throw new Error('Arm rig lacks ' + side + ' ' + name)
    return found
  }
  const upper = bone('UpperArm'), fore = bone('Forearm'), hand = bone('Hand')
  const fingers = FINGERS.map(n => [bone('Finger' + n), bone('Finger' + n + '1'), bone('Finger' + n + '2')])
  const thumb = [bone('Finger0'), bone('Finger01'), bone('Finger02')]
  const all = [upper, fore, hand, ...thumb, ...fingers.flat()]
  const rest = new Map(all.map(b => [b, {
    at: b.getWorldPosition(V()), world: b.getWorldQuaternion(new THREE.Quaternion()),
    local: b.quaternion.clone(), position: b.position.clone()
  }]))
  const at = b => rest.get(b).at
  const forward = at(fingers[1][0]).clone().sub(at(hand)).normalize()
  const across = at(fingers[0][0]).clone().sub(at(fingers[3][0]))
  across.addScaledVector(forward, -across.dot(forward)).normalize()
  // Out of the palm: the sign differs between the hands.
  const palm = side === 'R' ? across.clone().cross(forward) : forward.clone().cross(across)
  // Turning about this bends straight fingers into the palm.
  const curlAxis = forward.clone().cross(palm).normalize()
  const segments = fingers.map(chain => {
    const list = [0, 1].map(k => at(chain[k + 1]).clone().sub(at(chain[k])))
    list.push(list[1].clone().setLength(0.024))
    return list
  })
  return { side, upper, fore, hand, fingers, thumb, rest, at, forward, palm, across, curlAxis, segments,
    upperLength: at(upper).distanceTo(at(fore)), foreLength: at(fore).distanceTo(at(hand)) }
}

// A pose as plain numbers, and back onto a pair of arms; the finger bones go in one fixed order.
export const packPose = pose => [pose.position, pose.quaternion, ...pose.fingers.flatMap(f => [f.rest, f.squeeze])]
  .flatMap(v => v.toArray().slice(0, v.isVector3 ? 3 : 4).map(x => Math.round(x * 1e5) / 1e5))
export function unpackPose(arm, numbers) {
  const bones = [...arm.fingers.flat(), ...arm.thumb]
  let at = 7
  const turn = () => new THREE.Quaternion().fromArray(numbers, (at += 4) - 4)
  return { position: V().fromArray(numbers), quaternion: new THREE.Quaternion().fromArray(numbers, 3), bones,
    fingers: bones.map(() => ({ rest: turn(), squeeze: turn() })) }
}

// Points over a gun's surface, hashed, so a finger can ask what it touches.
export function surface(meshes, count = 9000) {
  const cell = 0.012, grid = new Map(), tris = []
  let total = 0
  const a = V(), b = V(), c = V()
  for (const mesh of meshes) {
    const p = mesh.geometry.getAttribute('position'), index = mesh.geometry.index
    const n = index ? index.count : p.count
    for (let i = 0; i < n; i += 3) {
      const corners = [0, 1, 2].map(k => V().fromBufferAttribute(p, index ? index.getX(i + k) : i + k))
      const area = a.copy(corners[1]).sub(corners[0]).cross(b.copy(corners[2]).sub(corners[0])).length()
      tris.push([corners, area])
      total += area
    }
  }
  let seed = 4177
  const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296)
  const add = p => {
    const key = Math.floor(p.x / cell) + ',' + Math.floor(p.y / cell) + ',' + Math.floor(p.z / cell)
    if (!grid.has(key)) grid.set(key, [])
    grid.get(key).push(p)
  }
  for (const [corners, area] of tris) {
    let n = area / total * count
    for (const corner of corners) add(corner)
    for (; n > random(); n--) {
      let u = random(), v = random()
      if (u + v > 1) u = 1 - u, v = 1 - v
      add(corners[0].clone().addScaledVector(c.copy(corners[1]).sub(corners[0]), u)
        .addScaledVector(a.copy(corners[2]).sub(corners[0]), v))
    }
  }
  // Is anything within `reach` of the point?
  return (point, reach) => {
    const lo = [point.x, point.y, point.z].map(v => Math.floor((v - reach) / cell))
    const hi = [point.x, point.y, point.z].map(v => Math.floor((v + reach) / cell))
    for (let x = lo[0]; x <= hi[0]; x++) for (let y = lo[1]; y <= hi[1]; y++) for (let z = lo[2]; z <= hi[2]; z++) {
      for (const p of grid.get(x + ',' + y + ',' + z) ?? []) if (p.distanceToSquared(point) < reach * reach) return true
    }
    return false
  }
}

// A hand pose in the space of whatever it holds: wrist placement and every finger's local turn.
export function createPose(arm, { knuckle, forward, palm, thumb, touch = null, curl = null, trigger = null, press = 0 }) {
  const out = V(...palm).normalize()
  const ahead = V(...forward).addScaledVector(out, -V(...forward).dot(out)).normalize()
  const turn = turnBetween(arm.forward, arm.palm, ahead, out)
  const offset = arm.at(arm.fingers[1][0]).clone().sub(arm.at(arm.hand))
  const wrist = V(...knuckle).sub(offset.applyQuaternion(turn))
  const place = v => v.clone().sub(arm.at(arm.hand)).applyQuaternion(turn).add(wrist)
  // Back the palm off until it rests on the surface and is not buried in it.
  if (touch) {
    const centre = arm.fingers.map(f => place(arm.at(f[0])).lerp(wrist, 0.35))
    for (let i = 0; i < 16 && centre.some(p => touch(p, 0.013)); i++) {
      wrist.addScaledVector(out, -0.003)
      for (const p of centre) p.addScaledVector(out, -0.003)
    }
  }
  const fingers = []
  const bones = []
  const spreadAxis = arm.palm
  arm.fingers.forEach((chain, f) => {
    const solve = (angles, spread) => {
      const points = []
      let p = place(arm.at(chain[0])), sum = 0
      const q = new THREE.Quaternion(), s = new THREE.Quaternion().setFromAxisAngle(spreadAxis, spread * deg)
      for (let k = 0; k < 3; k++) {
        sum += angles[k]
        q.setFromAxisAngle(arm.curlAxis, sum * deg)
        const step = arm.segments[f][k].clone().applyQuaternion(q).applyQuaternion(s).applyQuaternion(turn)
        points.push([p.clone().addScaledVector(step, 0.55), p.add(step).clone()])
      }
      return points
    }
    let angles = curl ? [...(curl[f] ?? curl[0])] : [4, 6, 6], spread = 0
    if (f === 0 && trigger) {
      // The first finger goes to the trigger, wherever that takes it.
      const target = V(...trigger)
      let best = Infinity
      for (let s = -24; s <= 24; s += 6) for (let a = -10; a <= 80; a += 6) for (let b = 0; b <= 100; b += 8) {
        const tip = solve([a, b, b * 0.6], s)[2][0]
        const d = tip.distanceToSquared(target) + (s * s) * 2e-8
        if (d < best) best = d, angles = [a, b, b * 0.6], spread = s
      }
    } else if (!curl && touch) {
      // The curl that lays the finger on the gun without passing through it. Closing until the
      // first touch left a finger straight whenever the palm already rested on the stock.
      // A finger a little sunk in the wood is hidden by it; one standing in the air is not.
      const gap = p => touch(p, 0.004) ? 2 : touch(p, 0.012) ? 0 : touch(p, 0.018) ? 1 : touch(p, 0.028) ? 2 : 4
      let best = Infinity
      // The outer fingers may also lean in toward the others, or they pass under the stock and
      // stand out beyond it.
      // the little finger has the least to hold: it may curl and lean further to find the gun
      const [wide, deep, hooked] = f === 3 ? [36, 92, 110] : f ? [27, 84, 102] : [0, 84, 102]
      for (let lean = -wide; lean <= wide; lean += 9) for (let a = 4; a <= deep; a += 8) for (let b = 6; b <= hooked; b += 8) {
        const trial = [a, b, b * 0.7]
        const points = solve(trial, lean)
        // the tip is what shows: it counts twice, and the middle of the last joint with it
        let cost = gap(points[2][0]) + gap(points[2][1]) * 2
        for (const [mid, end] of points) cost += gap(mid) + gap(end)
        cost += 3 * (1 - (a + b) / 186) + Math.abs(lean) * 0.02
        if (cost <= best) best = cost, angles = trial, spread = lean
      }
    }
    const s = new THREE.Quaternion().setFromAxisAngle(spreadAxis, spread * deg)
    chain.forEach((bone, k) => {
      const info = arm.rest.get(bone)
      const inverse = info.world.clone().invert()
      const axis = arm.curlAxis.clone().applyQuaternion(inverse)
      const q = new THREE.Quaternion()
      if (!k && spread) q.premultiply(inverse.clone().multiply(s).multiply(info.world))
      q.multiply(new THREE.Quaternion().setFromAxisAngle(axis, angles[k] * deg))
      const squeeze = info.local.clone().multiply(q).multiply(new THREE.Quaternion().setFromAxisAngle(axis, (f === 0 ? press : 0) * deg))
      bones.push(bone)
      fingers.push({ rest: info.local.clone().multiply(q), squeeze })
    })
  })
  // The thumb is aimed in gun space, so it lies along the stock whatever the wrist does.
  const world = turn.clone().multiply(arm.rest.get(arm.hand).world)
  let parent = world
  let previous = null
  arm.thumb.forEach((bone, k) => {
    const info = arm.rest.get(bone)
    const next = arm.thumb[k + 1]
    const along = next ? arm.at(next).clone().sub(info.at) : previous.clone()
    previous = along.clone()
    const posed = parent.clone().multiply(info.local)
    const current = along.clone().applyQuaternion(info.world.clone().invert()).applyQuaternion(posed).normalize()
    const desired = V(...thumb[k]).normalize()
    // The ball of the thumb only goes part of the way, or the web of the hand tears.
    const swing = new THREE.Quaternion().setFromUnitVectors(current, desired)
    if (!k) swing.slerp(new THREE.Quaternion(), 0.45)
    const aimed = swing.multiply(posed)
    bones.push(bone)
    const local = parent.clone().invert().multiply(aimed)
    fingers.push({ rest: local, squeeze: local })
    parent = aimed
  })
  return { position: wrist, quaternion: world, bones, fingers }
}

export const emptyPose = () => ({ position: V(), quaternion: new THREE.Quaternion(), bones: [], fingers: [] })

// Skin under a cold lamp goes grey and waxy. Where the roughness map marks skin (its red
// channel, painted by the arm bake) light keeps its strength but loses most of its colour
// cast, and what passes under the surface comes back red past the shadow line.
function skin(material) {
  if (material.userData.skin || !material.roughnessMap) return
  material.userData.skin = true
  material.customProgramCacheKey = () => 'skin'
  material.onBeforeCompile = shader => {
    const lighting = THREE.ShaderChunk.lights_physical_pars_fragment
      .replace('vec3 irradiance = dotNL * directLight.color;',
        'vec3 light = skinLight( directLight.color );\n\tvec3 irradiance = dotNL * light;')
      .replace('reflectedLight.directDiffuse += irradiance * diffuseBRDF * ( 1.0 - F );',
        'vec3 wrap = vec3( .34, .17, .1 ) * skinMask;\n\tvec3 spread = saturate( ( vec3( dot( geometryNormal, directLight.direction ) ) + wrap ) / ( 1. + wrap ) ) * light;\n\treflectedLight.directDiffuse += mix( irradiance, spread, skinMask ) * diffuseBRDF * ( 1.0 - F );')
      .replace('vec3 cosineWeightedIrradiance = irradiance * RECIPROCAL_PI;',
        'vec3 cosineWeightedIrradiance = skinLight( irradiance ) * RECIPROCAL_PI;')
      .replace('vec3 diffuse = irradiance * BRDF_Lambert( material.diffuseContribution )',
        'vec3 diffuse = skinLight( irradiance ) * BRDF_Lambert( material.diffuseContribution )')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <lights_physical_pars_fragment>', `float skinMask = 0.;
vec3 skinLight( vec3 light ) { return mix( light, dot( light, vec3( .2126, .7152, .0722 ) ) * vec3( 1.09, .97, .87 ), skinMask * .72 ); }
${lighting}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
#ifdef USE_ROUGHNESSMAP
  skinMask = texelRoughness.r;
#endif`)
  }
}

// One person's arms, ready to be posed every frame without allocating.
export function createArms(kind, parent) {
  const root = assets[kind]
  const group = new THREE.Group()
  group.name = 'arms/' + kind
  parent.add(group)
  // One copy per side, so each hand is its own mesh and can be hidden on its own.
  const sides = {}
  for (const side of ['R', 'L']) {
    const copy = cloneSkinned(root)
    copy.updateMatrixWorld(true)
    const meshes = []
    copy.traverse(o => { if (o instanceof THREE.SkinnedMesh) meshes.push(o) })
    let mesh
    for (const m of meshes) {
      if (m.name.includes('_arm_' + side) && !mesh) mesh = m
      else m.removeFromParent()
    }
    mesh.name = side === 'R' ? 'glove/firing' : 'glove/support'
    mesh.frustumCulled = false
    mesh.material.envMapIntensity = 1.1
    skin(mesh.material)
    const arm = readArm(copy, side)
    const holder = new THREE.Group()
    holder.add(copy)
    group.add(holder)
    copy.attach(arm.upper)
    arm.mesh = mesh
    arm.holder = holder
    // Low enough that the sleeve's open end stays under the frame at the longest reach.
    arm.shoulder = side === 'R' ? V(0.21, -0.46, 0.02) : V(-0.27, -0.7, -0.02)
    arm.pole = V(side === 'R' ? 0.75 : -0.75, -0.85, 0.15)
    holder.add(armband(arm, kind))
    sides[side] = arm
  }

  const shoulder = V(), reach = V(), bend = V(), elbow = V(), dir = V(), side2 = V()
  const upperQ = new THREE.Quaternion(), foreQ = new THREE.Quaternion(), turn = new THREE.Quaternion()
  const restFrame = new THREE.Matrix4(), nowFrame = new THREE.Matrix4()
  const x = V(), y = V(), z = V(), mix = new THREE.Quaternion(), spin = new THREE.Quaternion()

  function basis(along, lean, out) {
    y.copy(along).normalize()
    x.copy(lean).addScaledVector(y, -lean.dot(y)).normalize()
    z.crossVectors(x, y)
    return out.makeBasis(x, y, z)
  }
  function between(fromA, fromB, toA, toB, out) {
    basis(fromA, fromB, restFrame).transpose()
    basis(toA, toB, nowFrame).multiply(restFrame)
    return out.setFromRotationMatrix(nowFrame)
  }

  const restUpper = {}, restFore = {}, restBend = {}
  for (const [name, arm] of Object.entries(sides)) {
    restUpper[name] = arm.at(arm.fore).clone().sub(arm.at(arm.upper))
    restFore[name] = arm.at(arm.hand).clone().sub(arm.at(arm.fore))
    // The elbow of a standing body points backwards.
    restBend[name] = V(0, 0, -1)
  }

  // position and quaternion: the hand bone in view space. a, b: finger poses to blend by k.
  function place(name, position, quaternion, a, b = a, k = 0, squeeze = 0) {
    const arm = sides[name]
    const l1 = arm.upperLength, l2 = arm.foreLength
    shoulder.copy(arm.shoulder)
    reach.copy(position).sub(shoulder)
    let d = reach.length()
    reach.divideScalar(d || 1)
    // A viewmodel shoulder slides to keep the elbow bent.
    if (d > (l1 + l2) * 0.95) {
      d = (l1 + l2) * 0.95
      shoulder.copy(position).addScaledVector(reach, -d)
    }
    d = Math.max(d, Math.abs(l1 - l2) + 0.02)
    const along = (l1 * l1 - l2 * l2 + d * d) / (2 * d)
    const height = Math.sqrt(Math.max(0, l1 * l1 - along * along))
    bend.copy(arm.pole).addScaledVector(reach, -arm.pole.dot(reach)).normalize()
    elbow.copy(shoulder).addScaledVector(reach, along).addScaledVector(bend, height)
    dir.copy(elbow).sub(shoulder)
    between(restUpper[name], restBend[name], dir, bend, turn)
    upperQ.copy(turn).multiply(arm.rest.get(arm.upper).world)
    arm.upper.position.copy(shoulder)
    arm.upper.quaternion.copy(upperQ)
    // The forearm rolls with the palm, so the wrist never wrings.
    side2.copy(arm.across).applyQuaternion(mix.copy(arm.rest.get(arm.hand).world).invert()).applyQuaternion(quaternion)
    dir.copy(position).sub(elbow)
    between(restFore[name], arm.across, dir, side2, turn)
    foreQ.copy(turn).multiply(arm.rest.get(arm.fore).world)
    // A turned palm rolls the forearm against the upper arm, and the elbow's skin wrings shut.
    // The upper arm takes the same roll, so the twist goes to the shoulder, out of the frame.
    mix.copy(upperQ).multiply(spin.copy(arm.rest.get(arm.upper).world).invert()).invert().multiply(turn)
    y.copy(restFore[name]).normalize()
    const roll = 2 * Math.atan2(mix.x * y.x + mix.y * y.y + mix.z * y.z, mix.w)
    upperQ.premultiply(spin.setFromAxisAngle(z.copy(elbow).sub(shoulder).normalize(), roll))
    arm.upper.quaternion.copy(upperQ)
    arm.fore.quaternion.copy(upperQ).invert().multiply(foreQ)
    arm.hand.quaternion.copy(foreQ).invert().multiply(quaternion)
    for (let i = 0; i < a.bones.length; i++) {
      // Poses are shared between the two teams' rigs, so bones are found by place, not identity.
      const bone = i < 12 ? arm.fingers[i / 3 | 0][i % 3] : arm.thumb[i - 12]
      bone.quaternion.copy(a.fingers[i].rest)
      if (squeeze && i < 3) bone.quaternion.slerp(a.fingers[i].squeeze, squeeze)
      if (k) bone.quaternion.slerp(b.fingers[i].rest, k)
    }
  }

  function show(name, visible) { sides[name].holder.visible = visible }
  return { group, sides, place, show }
}

// SkeletonUtils.clone for this one case: meshes get the cloned bones.
function cloneSkinned(source) {
  const copy = source.clone()
  const from = [], to = []
  source.traverse(o => from.push(o))
  copy.traverse(o => to.push(o))
  const twin = new Map(from.map((o, i) => [o, to[i]]))
  for (const [i, o] of from.entries()) {
    if (!(o instanceof THREE.SkinnedMesh)) continue
    const mesh = /** @type {THREE.SkinnedMesh} */ (to[i])
    const skeleton = o.skeleton.clone()
    skeleton.bones = o.skeleton.bones.map(b => /** @type {THREE.Bone} */ (twin.get(b)))
    mesh.bind(skeleton, o.bindMatrix)
  }
  return copy
}

// The team armband, sewn round the sleeve where it shows in front of the face. It is cut to
// the sleeve's own cross-section, so there is no gap to look into.
function armband(arm, kind) {
  const p = arm.mesh.geometry.getAttribute('position'), cut = arm.mesh.geometry.index
  const bind = arm.mesh.bindMatrix
  const elbow = arm.at(arm.fore), axis = arm.at(arm.hand).clone().sub(elbow)
  const length = axis.length()
  axis.normalize()
  const u = V(0, 0, 1).cross(axis).normalize(), w = axis.clone().cross(u)
  const sectors = 24, at = 0.42, half = 0.022
  const near = []
  for (let i = 0; i < (cut ? cut.count : p.count); i += 3) {
    const corners = [0, 1, 2].map(k => V().fromBufferAttribute(p, cut ? cut.getX(i + k) : i + k).applyMatrix4(bind).sub(elbow))
    if (corners.every(c => c.lengthSq() < (length * 1.2) ** 2)) near.push(corners)
  }
  // How far out the cloth is, from a point on the forearm's axis in one direction.
  const ray = new THREE.Ray(), hit = V()
  function reach(along, angle) {
    ray.origin.copy(axis).multiplyScalar(along)
    ray.direction.copy(u).multiplyScalar(Math.cos(angle)).addScaledVector(w, Math.sin(angle))
    let far = 0
    for (const [a, b, c] of near) {
      if (ray.intersectTriangle(a, b, c, false, hit)) far = Math.max(far, Math.min(0.075, hit.distanceTo(ray.origin)))
    }
    return far || 0.042
  }
  const positions = [], uv = [], color = [], index = []
  const rows = [[-half, 0.0006], [-half * 0.82, 0.0034], [-half * 0.3, 0.0028], [half * 0.35, 0.0036], [half * 0.82, 0.0032], [half, 0.0006]]
  const from = arm.rest.get(arm.fore).world.clone().invert()
  rows.forEach(([t, lift], j) => {
    const edge = j === 0 || j === rows.length - 1
    for (let i = 0; i <= sectors; i++) {
      const a = (i + 0.5) / sectors * Math.PI * 2
      const r = reach(length * at + t, a) + lift + (edge ? 0 : 0.0006 * Math.sin(a * 5 + j * 2.1))
      const v = axis.clone().multiplyScalar(length * at + t)
        .addScaledVector(u, Math.cos(a) * r).addScaledVector(w, Math.sin(a) * r).applyQuaternion(from)
      positions.push(v.x, v.y, v.z)
      uv.push(i / sectors * 4, j * 0.3)
      const shade = edge ? 0.55 : 0.92 + 0.1 * Math.sin(a * 7 + j)
      color.push(shade, shade, shade)
    }
  })
  for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < sectors; i++) {
    const a = j * (sectors + 1) + i, b = a + sectors + 1
    index.push(a, a + 1, b, a + 1, b + 1, b)
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(color, 3))
  geometry.setIndex(index)
  geometry.computeVertexNormals()
  // Worn and rain-dark: in the hand it must read as cloth, not as a marker.
  const material = dye(weaponMaterials()[TEAM[kind]].clone(), kind === 'company' ? 'company' : 'strikers', 0.5)
  const band = new THREE.Mesh(geometry, material)
  band.name = 'armband'
  band.frustumCulled = false
  // Rides the forearm bone without joining the skeleton's clone.
  band.matrixAutoUpdate = false
  band.updateMatrixWorld = function () {
    this.matrixWorld.copy(arm.fore.matrixWorld)
  }
  return band
}
