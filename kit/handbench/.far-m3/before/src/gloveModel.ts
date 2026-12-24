import * as THREE from 'three'

// All dimensions are millimetres, in a right-hand coordinate system with +Y
// running up the fingers and +Z on the back of the glove. Mirror at the root.
type Point = [number, number, number]
type Ring = [y: number, width: number, depth: number, cx?: number, cz?: number, shade?: number]

const rubber = 0x102036
const joint = 0x1f3450
const fabric = 0x314966
const metal = 0x577690
const pale = 0xdce7df
const white = 0xfff3da
const orange = 0xff5525
const gold = 0xffad51
const glow = 0x52ffec
const ice = 0xcefff8
const up = new THREE.Vector3(0, 1, 0)

class Batch {
  private readonly position: number[] = []
  private readonly normal: number[] = []
  private readonly color: number[] = []
  private readonly indices: number[] = []
  private readonly bone: number[] = []
  private readonly weight: number[] = []

  add(g: THREE.BufferGeometry, tint: number, bone: number) {
    const base = this.position.length / 3
    const rgb = new THREE.Color(tint)
    const p = g.getAttribute('position'), n = g.getAttribute('normal'), ao = g.getAttribute('shade')
    for (let i = 0; i < p.count; i++) {
      const k = ao ? ao.getX(i) : 1
      this.position.push(p.getX(i), p.getY(i), p.getZ(i))
      this.normal.push(n.getX(i), n.getY(i), n.getZ(i))
      this.color.push(k * rgb.r, k * rgb.g, k * rgb.b)
      this.bone.push(bone, 0, 0, 0)
      this.weight.push(1, 0, 0, 0)
    }
    const ii = g.index
    if (ii) {
      for (let i = 0; i < ii.count; i++) this.indices.push(base + ii.getX(i))
    } else {
      for (let i = 0; i < p.count; i++) this.indices.push(base + i)
    }
    g.dispose()
  }

  bind(root: THREE.Group, skeleton: THREE.Skeleton, material: THREE.Material) {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.position, 3))
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.normal, 3))
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.color, 3))
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(this.bone, 4))
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(this.weight, 4))
    g.setIndex(this.indices)
    const mesh = new THREE.SkinnedMesh(g, material)
    mesh.frustumCulled = false
    // Every part is already authored in its bone's local space.
    mesh.bind(skeleton, new THREE.Matrix4())
    root.add(mesh)
    return mesh
  }
}

// Loft asymmetric soft or hard-edged contours. The extra brightness channel
// bakes in the creases where padded layers slide underneath the armour.
function loft(rings: Ring[], power: number, steps: number) {
  const vertices: number[] = [], shade: number[] = [], indices: number[] = []
  for (const [y, w, d, cx = 0, cz = 0, light = 1] of rings) {
    const offset = vertices.length / 3
    for (let i = 0; i < steps; i++) {
      const a = 2 * Math.PI * i / steps
      const c = Math.cos(a), s = Math.sin(a)
      vertices.push(cx + w * Math.sign(c) * Math.abs(c) ** power, y, cz + d * Math.sign(s) * Math.abs(s) ** power)
      shade.push(light)
      if (offset) {
        const k = offset + i, next = offset + (i + 1) % steps
        indices.push(k - steps, k, next - steps, next - steps, k, next)
      }
    }
  }
  const end = (rings.length - 1) * steps
  for (let j = 1; j < steps - 1; j++) {
    indices.push(0, j, j + 1, end, end + j + 1, end + j)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3))
  g.setAttribute('shade', new THREE.Float32BufferAttribute(shade, 1))
  g.setIndex(indices)
  g.computeVertexNormals()
  return g
}

class Parts {
  readonly shell = new Batch()
  readonly light = new Batch()
  readonly bones: THREE.Bone[] = []
  private index = 0

  attach(parent: THREE.Object3D, x = 0, y = 0, z = 0) {
    const b = new THREE.Bone()
    b.position.set(x, y, z)
    parent.add(b)
    this.index = this.bones.length
    this.bones.push(b)
    return b
  }

  shape(tint: number, rings: Ring[], power = 0.67, steps = 12, lit = false) {
    const b = lit ? this.light : this.shell
    b.add(loft(rings, power, steps), tint, this.index)
  }

  tile(tint: number, at: Point, size: Point, angle = 0, lit = false) {
    const g = new THREE.BoxGeometry(...size)
    g.rotateZ(angle).translate(...at)
    const b = lit ? this.light : this.shell
    b.add(g, tint, this.index)
  }

  pad(tint: number, at: Point, scale: Point, lit = false) {
    const g = new THREE.SphereGeometry(1, 10, 6)
    g.scale(...scale).translate(...at)
    const b = lit ? this.light : this.shell
    b.add(g, tint, this.index)
  }

  wire(tint: number, a: Point, b: Point, radius: number, lit = false) {
    const start = new THREE.Vector3(...a), end = new THREE.Vector3(...b)
    const axis = end.clone().sub(start)
    const g = new THREE.CylinderGeometry(radius, radius, axis.length(), 6)
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, axis.normalize()))
    const mid = start.lerp(end, 0.5)
    g.translate(mid.x, mid.y, mid.z)
    const batch = lit ? this.light : this.shell
    batch.add(g, tint, this.index)
  }

  disc(tint: number, at: Point, radius: number, h: number, lit = false) {
    const g = new THREE.CylinderGeometry(radius, radius, h, 24)
    g.rotateX(Math.PI / 2).translate(...at)
    const b = lit ? this.light : this.shell
    b.add(g, tint, this.index)
  }

  arc(tint: number, at: Point, radius: number, width: number, start: number, length: number, lit = true) {
    const g = new THREE.RingGeometry(radius - width, radius, Math.ceil(8 * length), 1, start, length)
    g.translate(...at)
    const b = lit ? this.light : this.shell
    b.add(g, tint, this.index)
  }
}

function makeSleeve(p: Parts, root: THREE.Group, right: boolean) {
  const cuff = p.attach(root)
  p.shape(rubber, [[-83, 47, 39], [-71, 50, 40], [-17, 45, 36], [4, 35, 27]], 0.79, 16)
  p.shape(pale, [[-68, 49, 40], [-63, 53, 42], [-29, 50, 41], [-24, 43, 35]], 0.62, 16)
  p.shape(joint, [[-31, 49, 41], [-28, 51, 42], [-16, 49, 40], [-13, 42, 36]], 0.75, 16)
  p.shape(right ? orange : metal, [[-64, 53.5, 43], [-56, 53, 43]], 0.62, 16)
  p.shape(glow, [[-22, 50.1, 41.4], [-19, 49.7, 41.2]], 0.76, 16, true)
  p.shape(rubber, [[-15, 43, 35], [-10, 43, 36], [-6, 42, 35], [2, 33, 27]], 0.8, 16)

  // An armillary compass on the left, three cell gauges on the right.
  if (right) {
    p.shape(metal, [[-64, 23, 5, 0, 40], [-60, 31, 7, 0, 41], [-32, 29, 7, 0, 40], [-28, 20, 4, 0, 39]], 0.37)
    p.tile(rubber, [0, -46, 47], [47, 21, 4])
    for (let i = -1; i <= 1; i++) {
      p.tile(i === 1 ? gold : glow, [i * 13, -46, 49.5], [8, 13, 1.5], -0.3, true)
    }
  } else {
    p.disc(metal, [0, -44, 42], 31, 12)
    p.disc(rubber, [0, -44, 48], 28, 5)
    p.disc(0x004450, [0, -44, 50.5], 23, 2, true)
    p.arc(ice, [0, -44, 52], 22, 1.6, -0.7, 5.2)
    p.arc(glow, [0, -44, 52], 17, 2.7, 0.43, 2.41)
    for (let i = 0; i < 12; i++) {
      const a = Math.PI / 6 * i
      p.tile(i % 3 ? metal : ice, [24.7 * Math.cos(a), -44 + 24.7 * Math.sin(a), 52], [3.3, 1.6, 1], a, true)
    }
    p.tile(gold, [0, -44, 53], [3, 28, 1], -0.4, true)
    p.disc(ice, [0, -44, 54], 3, 1.4, true)
  }
  const sleeve = p.attach(cuff, 0, -65, 0)
  p.shape(fabric, [[-389, 65, 62], [-244, 63, 59], [-120, 61, 56], [-33, 49, 44], [0, 47, 39, 0, 0, 0.5]], 0.81, 16)
  p.shape(joint, [[-144, 51, 13, 0, 45], [-128, 58, 19, 0, 45], [-29, 47, 16, 0, 37], [-12, 35, 12, 0, 35]], 0.52)
  p.shape(right ? orange : white, [[-148, 23, 5, 0, 58], [-130, 39, 8, 0, 60], [-43, 33, 7, 0, 51], [-28, 20, 3, 0, 51]], 0.5)
  // The nested diamonds on the bracers match the harbour wayfinding mark.
  for (const side of [-1, 1]) {
    p.wire(rubber, [0, -72, 61.8], [side * 19, -91, 63.9], 2.6)
    p.wire(rubber, [side * 19, -91, 63.9], [0, -110, 66.2], 2.6)
    p.wire(metal, [side * 39, -39, 37], [side * 51, -138, 40], 3.2)
    p.pad(joint, [side * 50, -138, 40], [7, 8, 5])
    p.wire(joint, [side * 45, -30, 26], [side * 55, -163, 30], 5.3)
  }
  p.tile(right ? white : orange, [0, -91, 64.4], [12, 12, 2.6], Math.PI / 4)
  p.shape(rubber, [[-182, 62, 58], [-179, 64, 60], [-158, 64, 60], [-155, 62, 57]], 0.82, 16)
  p.shape(metal, [[-175, 64.2, 60.3], [-171, 64.2, 60.3]], 0.82, 16)
  for (let i = 0; i < 3; i++) {
    p.shape(rubber, [[-16 + 6 * i, 51, 45], [-13 + 6 * i, 51, 45]], 0.72)
  }
  return { cuff, sleeve }
}

function makePalm(p: Parts, root: THREE.Group, right: boolean) {
  const hand = p.attach(root)
  p.shape(joint, [[-11, 31, 22, 0, 0, 0.5], [2, 35, 24], [25, 41, 24, -2], [53, 45, 22, -1], [74, 45, 19], [84, 33, 14, -4]], 0.74, 16)
  p.shape(rubber, [[6, 26, 12, -2, -9], [26, 39, 17, -2, -11], [62, 41, 14, 0, -10], [75, 32, 9, -2, -7]], 0.8)
  p.shape(fabric, [[-1, 25, 13, 0, 11], [17, 38, 15, 0, 11], [60, 44, 16, -1, 9], [78, 35, 10, -4, 6]], 0.56)
  p.shape(rubber, [[6, 19, 5, 0, 21], [19, 35, 7, 0, 22], [61, 43, 9, -1, 19], [75, 33, 6, -4, 18]], 0.38)
  p.shape(pale, [[12, 20, 5, 0, 24, 0.6], [17, 27, 7, 0, 24], [50, 40, 7, -1, 23], [63, 40, 6, -2, 23], [72, 28, 4, -4, 22]], 0.4)
  p.shape(right ? orange : metal, [[32, 4, 3, 27, 25], [49, 7, 4, 32, 25], [64, 6, 3, 31, 26]], 0.4)
  for (let i = 0; i < 3; i++) {
    p.tile(rubber, [-24 - i * 2.8, 49 + 6 * i, 30.3], [12, 2, 1.5], 0.24)
  }
  p.disc(joint, [1, 41, 30], 19, 4.7)
  p.disc(metal, [1, 41, 32.6], 16.2, 2.5)
  p.disc(rubber, [1, 41, 34], 13.6, 2)
  p.arc(right ? glow : gold, [1, 41, 35.3], 12, 2.3, -0.86, 5.14)
  p.arc(ice, [1, 41, 35.4], 8, 1, 0.45, 2.3)
  p.disc(right ? ice : orange, [1, 41, 35.6], 4.1, 1.5, true)
  for (const side of [-1, 1]) {
    p.wire(metal, [side * 28, 10, 16], [side * 42, 49, 15], 2.4)
    p.wire(rubber, [side * 26, 10, 15], [side * 40, 49, 15], 3.2)
  }
  return hand
}

// The tactical game's plain work glove: worn leather, stitching, dark wool coat.
const hide = 0x3d2f23, hideDark = 0x241c16, patch = 0x4d3a2b, thread = 0x8f7b60
const wool = 0x23252a, woolDark = 0x17191d, brass = 0x9c7c46

function makeWorkSleeve(p: Parts, root: THREE.Group) {
  const cuff = p.attach(root)
  p.shape(hide, [[-72, 45, 37], [-60, 47, 39], [-34, 41, 34], [-12, 38, 31], [4, 34, 26]], 0.82, 18)
  p.shape(hideDark, [[-34, 42.5, 35.5], [-20, 41, 34]], 0.82, 18)
  p.tile(brass, [0, -27, 36], [13, 11, 4])
  p.tile(hideDark, [0, -27, 38.5], [7, 5, 2])
  p.shape(thread, [[-61, 47.6, 39.6], [-59.4, 47.5, 39.5]], 0.82, 18)
  const sleeve = p.attach(cuff, 0, -65, 0)
  p.shape(wool, [[-389, 60, 56], [-300, 56, 53], [-262, 58, 54], [-228, 52, 49], [-170, 53, 50], [-138, 48, 45],
    [-108, 52, 48], [-70, 45, 42], [-44, 48, 45], [-8, 46, 42], [6, 43, 39, 0, 0, 0.6]], 0.86, 18)
  p.shape(woolDark, [[-24, 50, 46], [-19, 51.5, 47.5], [2, 50, 46], [8, 45, 41]], 0.86, 18)
  p.tile(woolDark, [0, -52, 48], [22, 58, 5])
  p.disc(hideDark, [0, -34, 51], 7, 4)
  return { cuff, sleeve }
}

function makeWorkPalm(p: Parts, root: THREE.Group) {
  const hand = p.attach(root)
  p.shape(hide, [[-11, 31, 22, 0, 0, 0.55], [2, 35, 23], [25, 42, 24, -2], [53, 46, 22, -1], [74, 45, 19], [86, 34, 13, -4, 0, 0.8]], 0.76, 18)
  p.shape(hideDark, [[4, 25, 11, -2, -13], [26, 38, 15, -2, -11], [62, 41, 13, 0, -10], [76, 32, 9, -2, -7]], 0.8, 14)
  p.shape(patch, [[10, 22, 4, 0, 21], [20, 31, 5, 0, 21], [56, 37, 5, -1, 18], [66, 30, 3, -3, 17]], 0.45, 14)
  for (const x of [-18, -2, 14]) p.wire(thread, [x, 14, 26.5], [x * 1.25 - 1, 66, 22.5], 0.7)
  p.pad(patch, [-1, 74, 14], [39, 9, 8])
  p.pad(hide, [-27, 30, -4], [16, 24, 17])
  return hand
}

type Finger = { base: THREE.Bone, mid: THREE.Bone, end: THREE.Bone, tip: THREE.Object3D }

function digit(p: Parts, parent: THREE.Bone, origin: Point, lengths: Point, radius: number, id: number, right: boolean, work: boolean): Finger {
  let jointParent = parent
  const joints: THREE.Bone[] = []
  for (let i = 0; i < 3; i++) {
    const length = lengths[i]
    const r = radius * (1 - i * 0.09)
    const b = i === 0 ? p.attach(jointParent, ...origin) : p.attach(jointParent, 0, lengths[i - 1], 0)
    joints.push(b)
    jointParent = b
    if (work) {
      const w = r * 1.06
      p.pad(hide, [0, 0, 0], [w * .97, w, w * .97])
      p.shape(hide, [[-r * 0.2, w, w, 0, 0, 0.72], [length * 0.45, w * 1.02, w * 1.02], [length - 1, w * 0.93, w * 0.9, 0, 0, 0.8]], 0.86, 12)
      if (i < 2) p.shape(patch, [[2, r * 0.6, r * 0.3, 0, r * 0.86], [length * 0.55, r * 0.68, r * 0.34, 0, r * 0.88], [length - 4, r * 0.45, r * 0.2, 0, r * 0.86]], 0.6, 10)
      else p.pad(hideDark, [0, length - 3, 0], [w * 0.97, w * 0.8, w * 0.96])
      continue
    }
    p.pad(rubber, [0, 0, 0], [r * 1.01, r * 1.03, r * 1.04])
    p.shape(joint, [[-r * 0.2, r, r, 0, 0, 0.6], [length * 0.4, r * 1.01, r * 1.03], [length - 2, r * 0.92, r * 0.87, 0, 0, 0.69]], 0.78, 8)
    if (i === 2) p.pad(rubber, [0, length - 2.5, 0], [r * 0.92, r * 0.76, r * 0.95])
    const tint = id === 0 && i === 2 && right ? orange : i === 1 ? metal : pale
    p.shape(tint, [
      [-1, r * 0.67, r * 0.34, 0, r * 0.78, 0.6],
      [2, r * 0.95, r * 0.51, 0, r * 0.76],
      [length * 0.62, r * 0.8, r * 0.38, 0, r * 0.78],
      [length - 3.1, r * 0.55, r * 0.24, 0, r * 0.83, 0.84],
    ], 0.59, 8)
    if (i === 0) {
      p.tile(id === 0 ? orange : joint, [0, length * 0.3, r * 1.22], [r * 1.27, 3, 1.3])
    }
    if (id === 0 && i === 2 && right) {
      p.shape(glow, [[length - 6, r, r], [length - 3, r, r]], 0.8, 12, true)
      p.pad(ice, [0, length - 1, 1], [r * 0.66, r * 0.7, r * 0.72], true)
    }
  }
  const tip = new THREE.Object3D()
  tip.position.set(0, lengths[2] + 3, 1)
  jointParent.add(tip)
  return { base: joints[0], mid: joints[1], end: joints[2], tip }
}

const fingers: [Point, Point, number][] = [
  [[-28, 84, 0], [39, 23, 19], 10.5],
  [[-6, 87, 0], [42, 26, 20], 10.7],
  [[16, 83, -1], [39, 25, 19], 10.1],
  [[35, 75, -3], [31, 20, 16], 8.9],
]

export function buildGlove(right: boolean, work = false) {
  const p = new Parts()
  const root = new THREE.Group()
  root.name = right ? 'Right wrist' : 'Left wrist'
  root.scale.x = right ? 1 : -1
  const { cuff, sleeve } = work ? makeWorkSleeve(p, root) : makeSleeve(p, root, right)
  const hand = work ? makeWorkPalm(p, root) : makePalm(p, root, right)
  const digits = fingers.map(([origin, lengths, r], i) => digit(p, hand, origin, lengths, r, i, right, work))
  const thumb = digit(p, hand, [-29, 34, -7], [36, 30, 25], 13.5, 4, right, work)
  const rig = new THREE.Skeleton(p.bones, p.bones.map(() => new THREE.Matrix4()))
  p.shell.bind(root, rig, new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.59, metalness: 0.18 }))
  const lights = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false })
  if (!work) p.light.bind(root, rig, lights)
  const tip = digits[0].tip
  tip.name = right ? 'Tag emitter' : 'Left index'
  thumb.tip.name = right ? 'Right thumb' : 'Left thumb'
  const temp = new THREE.Vector3()
  const localTip = new THREE.Vector3()

  function pose(pinch: number, tension: number, t: number) {
    for (let i = 0; i < digits.length; i++) {
      const f = digits[i]
      const idle = Math.sin(t * 1.73 + i * 0.61) * 0.024
      const clench = i === 0 ? 0 : 0.12 * tension
      const curl = (i === 0 ? (right ? 0.12 : 0.27) : 0.25 + i * 0.105) + clench + idle
      const fan = (1.3 - i) * 0.085
      const blend = i === 0 ? pinch : 0
      f.base.rotation.set(-THREE.MathUtils.lerp(curl, 0.36, blend), 0, THREE.MathUtils.lerp(fan, 0.36, blend), 'ZXY')
      f.mid.rotation.x = -THREE.MathUtils.lerp(curl * 1.58, 0.95, blend)
      f.end.rotation.x = -THREE.MathUtils.lerp(curl * 0.85, 0.75, blend)
    }
    thumb.base.rotation.set(-0.59 - 0.08 * pinch, -0.09, 0.89 - pinch * 0.24, 'ZXY')
    thumb.mid.rotation.set(0.17 - 0.15 * pinch, 0.05, -0.21 - 0.31 * pinch, 'ZXY')
    thumb.end.rotation.set(-0.03 + 0.1 * pinch, 0, -0.27 - 0.16 * pinch, 'ZXY')
    // Compute the distal emitter in hand space without a second skeleton pass.
    localTip.copy(tip.position)
    for (const b of [digits[0].end, digits[0].mid, digits[0].base]) {
      localTip.applyQuaternion(b.quaternion).add(b.position)
    }
    temp.copy(localTip).applyQuaternion(hand.quaternion)
    temp.x *= root.scale.x
    return temp
  }

  return { root, hand, cuff, sleeve, pose, lights, tip }
}
