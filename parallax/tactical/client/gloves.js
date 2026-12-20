import * as THREE from 'three'
import { buildGlove } from '../../src/gloveModel.ts'
import { dressSkin, Parts, shadeGauges } from './model-parts.js'
import { buildGuard, compressionSleeve, guardFinish } from './sleeve.js'
import { compass, lamps } from './wrist-instruments.js'
import { burnish, tailorFingers } from './glove-wear.js'

const ink = 0x0b141c, seal = 0x172330, steel = 0x647985, titanium = 0xb0bec0
const kit = {
  a: { paint: 0xb54823, light: 0xffbf67 },
  b: { paint: 0x20647b, light: 0x65d6d0 },
}
const up = new THREE.Vector3(0, 1, 0)
const { clamp, damp, lerp, smoothstep } = THREE.MathUtils

// A flexible gasket and two machined shoulder plates straddle the wrist.
// The gasket travels with the cuff, independently of the telescoping sleeve.
function bracer(left) {
  const p = new Parts()
  for (const side of [-1, 1]) {
    p.box(ink, .021, .051, .016, side * .035, -.045, .037, .005)
    p.box(steel, .012, .048, .016, side * .039, -.045, .039, .003)
    p.box(seal, .011, .023, .004, side * .039, -.045, .047, .002)
    for (const y of [-.06, -.03]) {
      p.rod(titanium, .0036, .0018, side * .039, y, .047, 'z', 12, 'shell')
      p.rod(ink, .0018, .0019, side * .039, y, .0472, 'z', 6, 'shell')
    }
    for (let j = 0; j < 4; j++) {
      p.box(steel, .006, .0016, .0013, side * .039, -.052 + j * .0045, .0494, 0, [0, 0, -.32])
    }
    for (let j = 0; j < 9; j++) {
      p.box(titanium, .0024, .0011, .001, side * (.004 + j * .0037), -.012, .0361 - j * j * .000126)
    }
  }
  if (left) {
    // A short raised rim protects the compass glass.
    const rim = new THREE.TorusGeometry(.028, .0014, 6, 40)
    p.add(rim, titanium, 0, -.044, .051)
    for (let i = 0; i < 32; i++) {
      const a = i * Math.PI / 16
      p.box(i % 4 ? steel : titanium, .001, .0026, .0015,
        .0296 * Math.sin(a), -.044 + .0296 * Math.cos(a), .049, 0, [0, 0, -a])
    }
  } else {
    for (const y of [-.057, -.035]) {
      p.box(steel, .046, .0026, .0022, 0, y, .0498, .0006)
    }
  }
  const first = p.batches.get('shell').v.length / 3
  buildGuard(p, left)
  const obj = p.build('Locking cuff')
  obj.scale.setScalar(1000)
  return { cuff: obj, coat: guardFinish(obj, first) }
}

function seamGuards() {
  const p = new Parts()
  for (const [x, y, z] of [[-.028, .084, 0], [-.006, .087, 0], [.016, .083, -.001], [.035, .075, -.003]]) {
    p.box(ink, .0184, .023, .011, x, y - .012, z + .013, .004)
    p.box(steel, .0164, .018, .009, x, y - .011, z + .017, .003)
    p.box(seal, .0128, .003, .002, x, y - .007, z + .0216, .0006)
    p.box(titanium, .0092, .001, .0016, x, y - .011, z + .0215)
  }
  for (const sign of [-1, 1]) {
    for (let i = 0; i < 10; i++) {
      p.box(steel, .0012, .0026, .0014, sign * (.027 + .00124 * i),
        .015 + .0036 * i, .0209, 0, [0, 0, -.29 * sign])
    }
  }
  const obj = p.build('Knuckle bearings')
  obj.scale.setScalar(1000)
  return obj
}

// Preserve the shading baked into each articulated piece. Paint and EL strips
// get team colours once on a side change, never when a new frame arrives.
function teamFinish(mesh, left) {
  const emissive = mesh.material.isMeshBasicMaterial
  const painted = mesh.geometry.attributes.color.count
  // The tactical shell replaces the harbour sleeve on bone 1. Every
  // triangle has a single rigid bone, including the three wrist seals.
  const g = mesh.geometry
  g.setIndex(new THREE.BufferAttribute(g.index.array.filter(i => g.attributes.skinIndex.getX(i) !== 1), 1))
  if (!emissive) tailorFingers(mesh, left)
  const color = mesh.geometry.getAttribute('color')
  const paint = new THREE.Color(), glow = new THREE.Color()
  if (!emissive) {
    dressSkin(mesh, painted)
    burnish(mesh.geometry.attributes, painted)
    // The tan repair and the dark knuckle folds use the same matte weave.
    const { finish } = mesh.geometry.attributes
    for (let i = painted; i < color.count; i++) finish.setXYZW(i, 1, .89, 0, 0)
  }
  const pixels = color.array.slice(0, painted * 3)
  return team => {
    paint.setHex(kit[team].paint)
    glow.setHex(kit[team].light)
    for (let i = 0; i < painted; i++) {
      const r = pixels[3 * i], g = pixels[3 * i + 1], b = pixels[3 * i + 2]
      if (emissive && Math.max(r, g, b) > .36 && (r < g * .6 || g < r * .68)) {
        color.setXYZ(i, glow.r, glow.g, glow.b)
      } else if (!emissive && r > .3 && g < .3 * r) {
        color.setXYZ(i, paint.r * r, paint.g * r, paint.b * r)
      } else if (!emissive && g > .34 && b > .28) {
        color.setXYZ(i, r * .24, g * .28, b * .3)
      } else if (!emissive) {
        color.setXYZ(i, r * .61, g * .64, b * .64)
      }
    }
    if (emissive && !left) shadeGauges(mesh)
    color.needsUpdate = true
  }
}

// The shared skeleton starts each frame in its authored idle/pinch pose.
// Blend in the measured flexion independently for each digit. The two pads
// that make a pinch must converge even when one obscures the other's joints.
function fingerDriver(glove, thumb, fingers, left) {
  const prefix = left ? 'Left ' : 'Right '
  glove.hand.name = prefix + 'palm'
  const chains = [thumb, ...fingers].map((base, i) => {
    const mid = base.children[0], end = mid.children[0], tip = end.children[0]
    if (i > 1) tip.name = prefix + ['middle', 'ring', 'little'][i - 2]
    return { base, mid, end, tip, curl: 0, weight: 0, fan: i ? (2.3 - i) * .119 : .94 }
  })
  const pads = chains.map(() => new THREE.Vector3())
  return function articulate(curls, spread, contact, step) {
    const k = step === 0 ? 1 : 1 - Math.exp(-35 * step)
    for (let i = 0; i < chains.length; i++) {
      const chain = chains[i]
      const { base, mid, end } = chain
      const value = curls?.[i]
      const valid = Number.isFinite(value)
      if (valid) {
        const target = clamp(value, 0, 1)
        chain.curl = chain.weight < .01 ? target : lerp(chain.curl, target, k)
      }
      chain.weight = lerp(chain.weight, valid ? 1 : 0, k)
      const angle = spread?.[i]
      const fan = Number.isFinite(angle)
        ? i === 0 ? clamp(.33 + .91 * angle, .45, 1.38) : clamp(angle, -.57, .46)
        : i === 0 ? .94 : (2.3 - i) * .119
      chain.fan = lerp(chain.fan, fan, k)
      const w = chain.weight * (i < 2 ? 1 - contact : 1)
      if (w < .0001) continue
      const c = chain.curl
      if (i === 0) {
        // Thumb opposition travels diagonally across the palm.
        base.rotation.x = lerp(base.rotation.x, -.37 - .46 * c, w)
        base.rotation.y = lerp(base.rotation.y, -.09 + .27 * c, w)
        base.rotation.z = lerp(base.rotation.z, chain.fan - .62 * c, w)
        mid.rotation.x = lerp(mid.rotation.x, .13 - .08 * c, w)
        mid.rotation.z = lerp(mid.rotation.z, -.09 - .85 * c, w)
        end.rotation.x = lerp(end.rotation.x, -.05 - .2 * c, w)
        end.rotation.z = lerp(end.rotation.z, -.08 - .57 * c, w)
      } else {
        // The middle joint bends furthest. Spread an open hand and bring
        // the four fingers together as their pads approach the palm.
        const amount = i === 4 ? .92 * c : c
        base.rotation.x = lerp(base.rotation.x, -.055 - 1.09 * amount, w)
        base.rotation.z = lerp(base.rotation.z, chain.fan * (1 - .8 * c), w)
        mid.rotation.x = lerp(mid.rotation.x, -.035 - 1.41 * amount, w)
        end.rotation.x = lerp(end.rotation.x, -.026 - .93 * amount, w)
      }
    }
    for (let i = 0; i < chains.length; i++) {
      const { tip, end, mid, base } = chains[i]
      pads[i].copy(tip.position).applyQuaternion(end.quaternion).add(end.position)
        .applyQuaternion(mid.quaternion).add(mid.position)
        .applyQuaternion(base.quaternion).add(base.position)
        .applyQuaternion(glove.hand.quaternion).multiply(glove.root.scale).multiplyScalar(.001)
    }
    return pads
  }
}

// Intersect the allowed wrist positions for all five pads. At steep angles
// a fingertip can be much nearer to the camera than the wrist. Its own depth
// defines its available width and height, especially on portrait displays.
function fitReach(position, pads, aspect, height) {
  const slope = height / -position.z
  const margin = .012
  let loX = -.5 * height * aspect + .033, hiX = -loX
  let loY = -.5 * height + .017, hiY = -loY
  for (const pad of pads) {
    const half = .5 * slope * (-position.z - pad.z)
    const w = half * aspect - margin, h = half - margin
    loX = Math.max(loX, -w - pad.x)
    hiX = Math.min(hiX, w - pad.x)
    loY = Math.max(loY, -h - pad.y)
    hiY = Math.min(hiY, h - pad.y)
  }
  position.x = clamp(position.x, loX, hiX)
  position.y = clamp(position.y, loY, hiY)
}

export function createGauntlet(left) {
  const sign = left ? -1 : 1
  const glove = buildGlove(!left)
  const skin = glove.root.children.filter(child => child instanceof THREE.SkinnedMesh)
  const thumbEnd = glove.hand.getObjectByName(left ? 'Left thumb' : 'Right thumb').parent
  const thumbMid = thumbEnd.parent, thumbBase = thumbMid.parent
  const fingers = glove.hand.children.filter(child => child instanceof THREE.Bone && child !== thumbBase)
  const articulate = fingerDriver(glove, thumbBase, fingers, left)
  const finish = skin.map(mesh => teamFinish(mesh, left))
  const light = skin.find(mesh => mesh.material.isMeshBasicMaterial)
  const instrument = left ? compass(light) : lamps(light)
  const frame = new THREE.Group()
  frame.name = left ? 'supportGlove' : 'gripGlove'
  const metric = new THREE.Group()
  metric.scale.setScalar(.001)
  frame.add(metric)
  metric.add(glove.root)
  const { cuff, coat } = bracer(left)
  const cloth = compressionSleeve()
  glove.cuff.add(cuff)
  glove.sleeve.add(cloth.group)
  glove.hand.add(seamGuards())
  const axis = new THREE.Vector3()
  const adjustment = new THREE.Vector3()
  const tip = new THREE.Vector3()
  let team, pinch = 0, reach = 0, turn = left ? .43 : .47
  let x = left ? .205 : .751, y = left ? .875 : .784
  let pitch = -.4, yaw = .18, elbowX = 0, elbowY = 0, missing = 1

  // Coordinates arrive already mirrored. Apply the camera projection once,
  // then point the forearm back to an elbow just outside the view.
  function update(s, camera, step) {
    if (team !== s.team) {
      team = s.team
      finish.forEach(apply => apply(team))
      coat(kit[team].paint)
      instrument.repaint()
    }
    const tracked = s.hand
    const settled = s.snap || step === 0
    // A one-frame hand occlusion should not throw the cuff across the
    // screen. Ease only the rendered joints. Contact releases immediately.
    missing = tracked ? 0 : s.live ? missing + step : 1
    const displayStep = step * (tracked ? 1 : .018 + .982 * smoothstep(missing, .05, .109))
    const approach = (a, b, rate) => settled ? b : damp(a, b, rate, displayStep)
    reach = approach(reach, tracked ? 1 : 0, 20)
    pinch = settled ? (tracked?.pinch ? 1 : 0) : damp(pinch, tracked?.pinch ? 1 : 0, 34, step)
    let tx = tracked ? clamp(tracked.x, .035, .965) : s.x
    const ty = tracked ? clamp(tracked.y, .092, .985) : s.y
    if (tracked && s.sighting) {
      // While the player steers, a wrist passing over the centre would put
      // the opaque forearm between the eye and the target. Compress only
      // the inside of each reach. Actual aim and elbow data stay unchanged.
      const offset = sign * (tx - .5) * camera.aspect
      const radius = .124 + .1 * smoothstep(ty, .43, .63)
      const inner = radius + .041 * Math.tanh(offset / .18)
      const correction = Math.max(0, inner - offset) * (1 - smoothstep(ty, .75, .92))
      tx += sign * correction / camera.aspect
    } else if (tracked) {
      // Reserve a narrow sightline around the fixed match crosshair, using
      // viewport height for both dimensions so the offset scales with FOV.
      const near = 1 - smoothstep(Math.abs(tx - .5) * camera.aspect, 0, .135)
      const across = 1 - smoothstep(Math.abs(ty - .5), .05, .19)
      tx += sign * near * across * .091 / camera.aspect
    }
    x = approach(x, tx, tracked ? 26 : 32)
    y = approach(y, ty, tracked ? 26 : 32)
    const narrow = 1 - smoothstep(camera.aspect, .45, .95)
    const depth = lerp(s.depth, .558 + (left ? .025 : 0) + .18 * narrow, reach)
    const h = 2 * depth * Math.tan(THREE.MathUtils.degToRad(camera.getEffectiveFOV() / 2))
    frame.position.set((x - .5) * h * camera.aspect, (.5 - y) * h, -depth)
    const heading = Math.atan2((x - s.aimX) * sign * camera.aspect, y - s.aimY + .3)
    // The input is already mirrored. Left-hand bone space reflects X, so
    // yaw and roll must change sign once more in that local frame.
    const fallback = lerp(s.roll, clamp(heading, -.64, 1.23), reach * (left ? .24 : .64))
    const rollTarget = Number.isFinite(tracked?.roll) ? -sign * clamp(tracked.roll, -1.55, 1.55) : fallback
    const yawTarget = Number.isFinite(tracked?.yaw) ? sign * clamp(tracked.yaw, -1.2, 1.2) : s.twist
    const pitchTarget = Number.isFinite(tracked?.pitch) ? clamp(tracked.pitch, -1.15, 1.15) * .85 - .05 : lerp(s.pitch, -.39, reach)
    const edge = reach * (1 - smoothstep((.5 - Math.abs(x - .5)) * camera.aspect, .085, .24))
    const overhead = reach * (1 - smoothstep(y, .105, .29))
    const low = reach * smoothstep(y, .8, .97)
    const limit = Math.max(edge, overhead, low * .65)
    turn = approach(turn, lerp(rollTarget, sign * Math.sign(x - .5) * .38, edge), tracked ? 29 : 23)
    yaw = approach(yaw, lerp(yawTarget, .09, limit), 29)
    pitch = approach(pitch, lerp(pitchTarget, -1.07, limit), 29)
    glove.hand.rotation.set(pitch + s.kick * (1 - limit), yaw, turn, 'ZXY')
    // The rig's authoring units are millimetres. Compute the fingertip in
    // overlay metres, independently of any world transform on the camera.
    const contact = Math.max(pinch, s.grab ?? 0)
    glove.pose(contact, s.clench, s.time)
    // Relax the thumb toward the palm. Ease the opposition away as the
    // articulated pinch takes over, so contact stays exact at either speed.
    const relaxed = 1 - contact
    thumbBase.rotation.z -= (left ? .19 : .13) * relaxed
    thumbBase.rotation.x -= (left ? .2 : .12) * relaxed
    thumbMid.rotation.z -= (left ? .15 : .18) * relaxed
    thumbEnd.rotation.x -= (left ? .22 : .27) * relaxed
    // At rest the fingers close progressively toward the little finger.
    // Leave the firing index out of that curl. The support hand opens to
    // receive a cell and both hands yield to a tracked wrist.
    const rest = (1 - reach) * relaxed
    thumbBase.rotation.z -= (left ? .065 : .26) * rest
    thumbMid.rotation.z -= (left ? .08 : .21) * rest
    for (let i = left ? 0 : 1; i < fingers.length; i++) {
      const base = fingers[i], mid = base.children[0], end = mid.children[0]
      const curl = (i ? .16 + .052 * i + .07 * s.clench : .095) * rest
      base.rotation.z *= 1 - .62 * rest
      base.rotation.x -= curl
      mid.rotation.x -= 1.46 * curl
      end.rotation.x -= .64 * curl
    }
    const pads = articulate(tracked?.curls, tracked?.spread, contact, settled ? 0 : displayStep)
    if (tracked) fitReach(frame.position, pads, camera.aspect, h)
    tip.copy(pads[1]).add(frame.position)
    if (s.grab > 0) {
      adjustment.subVectors(s.contact, tip).multiplyScalar(s.grab)
      frame.position.add(adjustment)
      tip.add(adjustment)
    }
    // The cuff and palm remain rigid. Only the fabric length changes as
    // the user's wrist rises or crosses the midline.
    // Keep the elbow below the viewport while letting the forearm swing
    // with the measured joint. A slower follow here leaves the fingertip
    // and the aim calculations completely independent of elbow jitter.
    const elbow = tracked?.elbow
    const follow = Number.isFinite(elbow?.lateral) && Number.isFinite(elbow?.lift)
    elbowX = approach(elbowX, follow ? sign * clamp(elbow.lateral, -1, 1) : 0, 14)
    elbowY = approach(elbowY, follow ? clamp(elbow.lift, -1, 1) : 0, 14)
    const anchorX = Math.max(.153, .348 * camera.aspect / 1.78 + .112 * elbowX * Math.min(1, camera.aspect))
    axis.set(sign * frame.position.x - anchorX, frame.position.y + .397 - elbowY * .116, .222 - depth)
    const length = axis.length()
    glove.cuff.quaternion.setFromUnitVectors(up, axis.normalize())
    cloth.stretch(length)
    instrument.update(s, frame, glove.cuff)
    const exposure = s.lightAt?.(frame.position) ?? s.exposure
    glove.lights.color.setScalar(.12 + .27 * exposure + s.flash * .52)
    return exposure
  }

  function dispose() {
    skin[0].skeleton.dispose()
    glove.root.traverse(mesh => {
      if (mesh instanceof THREE.Mesh) mesh.geometry.dispose()
      if (mesh instanceof THREE.SkinnedMesh && !Array.isArray(mesh.material)) mesh.material.dispose()
    })
  }
  return { frame, hand: glove.hand, cuff: glove.cuff, update, dispose, tip }
}

// Field terminal unfolds from the left wrist during objective play.
export function createTerminal() {
  const p = new Parts()
  p.box(ink, .15, .086, .012, 0, 0, 0, .005)
  p.box(steel, .144, .081, .008, 0, 0, .005, .004)
  p.box(0x062531, .137, .073, .005, 0, 0, .009, .002)
  p.box(0x164952, .112, .009, .002, 0, -.019, .012)
  for (let i = 0; i < 5; i++) {
    p.box(0x9bf5e5, .006, .006 + i * .004, .001, -.052 + i * .012, .008 + i * .002, .012, 0, null, 'light')
  }
  for (const sign of [-1, 1]) {
    p.box(0xfcc268, .016, .004, .002, sign * .049, .029, .012, 0, null, 'light')
    p.box(0x4f959a, .024, .002, .002, sign * .04, -.029, .012, 0, null, 'light')
  }
  const panel = p.build('fieldTerminal')
  const bar = new Parts()
  bar.box(0x67ffe0, .112, .006, .001, .056, 0, 0, 0, null, 'light')
  const fill = bar.build('linkProgress')
  fill.position.set(-.056, -.019, .014)
  panel.add(fill)
  panel.visible = false
  return { panel, fill }
}
