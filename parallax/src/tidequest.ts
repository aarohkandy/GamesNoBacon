import * as T from 'three'
import { Yard, amber, bronze, ice, ink, pearl, sea } from './harborKit'
import type { QuestHost, SideQuest } from './quests'
import type { Pos, World } from './world'

const bells = [
  { x: -6.18, y: 0, z: 20.4, yaw: .75, place: 'ARRIVAL PLAZA', pitch: 62 },
  { x: -40.5, y: 0, z: -16.5, yaw: 1.18, place: 'MARKET PIER', pitch: 69 },
  { x: -92, y: 3, z: 18.5, yaw: .88, place: 'WEST LIGHT', pitch: 78 },
]
const clues = [
  'Keepers called sky rays with three bells. Start by the orange tree in Arrival Plaza.',
  'A second bell answers. Follow the market’s west aisle out to the pier entrance.',
  'The last note is high above the waves. Climb the ramp to West Light and circle the lighthouse.',
  'The keepers’ song is whole. Look northwest over the water from West Light.',
]
const tau = 2 * Math.PI
const brass = 0xf7aa47
const gold = 0xffd153

function station(world: World, i: number) {
  const { x, y, z, yaw, place } = bells[i]
  const kit = new Yard(world)
  kit.group.position.set(x, y, z)
  kit.group.rotation.y = yaw
  world.solid(x, z, 1.22, 1.22, y, y + 2.64)
  kit.post(0, .09, 0, .71, .18, ink, false, 16)
  kit.post(0, .2, 0, .63, .055, bronze, false, 16)
  kit.post(0, .26, 0, .57, .07, ice, true, 16)
  kit.part(new T.CylinderGeometry(.36, .59, .63, 12), sea, 0, .58, 0)
  kit.post(0, .895, 0, .43, .09, bronze)
  kit.box(0, .63, .44, 1.24, .41, .12, bronze)
  kit.sign(x + .504 * Math.sin(yaw), y + .63, z + .504 * Math.cos(yaw),
    1.17, .344, yaw, 'TIDE BELL', place, '0' + (i + 1))
  kit.part(new T.TorusGeometry(.744, .087, 7, 40), ink, 0, 1.728, 0)
  for (const s of [-1, 1]) {
    kit.beam([s * .27, .89, 0], [s * .72, 1.57, 0], .069, bronze)
    kit.beam([s * .41, .96, 0], [s * .83, 1.72, 0], .027, ice, true)
    kit.post(s * .761, 1.734, 0, .136, .17, bronze)
    kit.post(s * .761, 1.737, 0, .14, .055, amber, true)
  }
  kit.post(0, 2.39, 0, .114, .38, bronze)
  for (let j = 0; j <= i; j++) {
    const a = (j - i / 2) * .34
    kit.part(new T.OctahedronGeometry(.114), amber, Math.sin(a) * .9, 1.728 + Math.cos(a) * .9, 0, true)
  }
  const body = kit.moving('Tide bell ' + (i + 1), () => {
    const section = [[.01, 0], [.142, -.041], [.209, -.135], [.243, -.37],
      [.286, -.524], [.396, -.64], [.399, -.686], [.345, -.686], [.218, -.475], [.01, -.41]]
    kit.part(new T.LatheGeometry(section.map(([r, h]) => new T.Vector2(r, h)), 20), brass, 0, 0, 0)
    kit.post(0, -.561, 0, .323, .049, ink, false, 20)
    kit.post(0, -.682, 0, .41, .048, pearl, false, 20)
    kit.post(0, -.58, 0, .03, .52, ink)
    kit.part(new T.IcosahedronGeometry(.105, 1), bronze, 0, -.835, 0)
  })
  const halo = new T.Mesh(new T.TorusGeometry(.633, .04, 6, 44), new T.MeshBasicMaterial({ color: ice }))
  const mount = new T.Group()
  mount.position.set(x, y, z)
  mount.rotation.y = yaw
  body.position.y = 2.18
  halo.position.y = 1.728
  mount.add(body, halo)
  world.scene.add(mount)
  return { body, halo, mount, rung: -10 }
}

/** Closed, articulated wings with a luminous rim, a curled pair of feeding fins,
 * and a long trailing filament. One indexed mesh per ray, including the markings. */
function skyRay() {
  const verts: number[] = [], colors: number[] = [], faces: number[] = []
  const color = new T.Color()
  const vertex = (x: number, y: number, z: number, tint: number) => {
    verts.push(x, y, z)
    color.setHex(tint).toArray(colors, colors.length)
  }
  const slices = 24, ribs = 10
  for (const side of [-1, 1]) {
    const base = verts.length / 3
    for (let i = 0; i <= slices; i++) {
      const u = i * 2 / slices - 1, f = Math.abs(u)
      const front = -1.12 + 1.01 * f ** 1.48
      const rear = .04 + 1.46 * (1 - f) ** 1.36
      for (let j = 0; j <= ribs; j++) {
        const v = j / ribs
        const thick = Math.sin(Math.PI * v) * (.41 * (1 - f) ** 2 + .08) * (1 - f ** 8)
        const line = j === 0 || j === ribs || f === 1
        const spot = i % 2 === 0 && j === 3 && f > .12 && f < .83
        const shade = side < 0 ? (f < .2 ? 0xfff0c8 : 0x51cbc9) : (j < 4 ? 0x168ba9 : 0x3c4995)
        vertex(u * 3.12, .13 * (1 - f) + thick * side, front + v * (rear - front),
          line ? 0xbfffff : spot ? 0xffefc9 : j === 7 ? 0x84f0ff : shade)
        if (i && j) {
          const k = base + i * (ribs + 1) + j
          faces.push(k - ribs - 2, k - 1, k, k - ribs - 2, k, k - ribs - 1)
        }
      }
    }
  }
  function strand(s: number) {
    const base = verts.length / 3
    const steps = s ? 6 : 10
    for (let i = 0; i <= steps; i++) {
      const v = i / steps
      const r = s ? .17 - .124 * v : .085 - .067 * v
      const x = s * (.42 + Math.sin(v * Math.PI) * .072 - .185 * v)
      const z = s ? -.83 - v * .92 : 1.16 + v * 3.5
      const y = s ? .15 - .18 * Math.sin(v * Math.PI * 1.33) : .075 - .29 * Math.sin(v * Math.PI)
      for (let j = 0; j < 5; j++) {
        const a = j * tau / 5
        vertex(x + r * Math.cos(a), y + r * Math.sin(a), z, v > .75 ? 0xffdc97 : 0x8dffff)
        if (i) {
          const k = base + i * 5
          const l = k + j, m = k + (j + 1) % 5
          faces.push(l - 5, m - 5, l, l, m - 5, m)
        }
      }
    }
  }
  strand(-1)
  strand(1)
  strand(0)
  const g = new T.BufferGeometry()
  const position = new T.Float32BufferAttribute(verts, 3).setUsage(T.DynamicDrawUsage)
  g.setAttribute('position', position)
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  g.setIndex(faces)
  g.boundingSphere = new T.Sphere(new T.Vector3(), 5.1)
  const mesh = new T.Mesh(g, new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide }))
  const swim = (beat: number) => {
    for (let i = 0; i < position.count; i++) {
      const x = verts[i * 3], y = verts[i * 3 + 1], z = verts[i * 3 + 2]
      const reach = Math.abs(x) / 3.12
      const sweep = Math.sin(beat - 1.75 * reach - z * .4)
      const tail = Math.max(0, z - 1.4)
      position.setXYZ(i, x * (1 - .17 * sweep ** 2 * reach) + tail * .14 * Math.sin(beat - z),
        y + reach ** 1.55 * 1.18 * sweep + tail * .17 * Math.cos(beat - z), z)
    }
    position.needsUpdate = true
  }
  return { mesh, swim }
}

function migration(world: World) {
  const flock = new T.Group()
  flock.name = 'West Light • sky ray migration'
  const rays = Array.from({ length: 5 }, () => skyRay())
  rays.forEach(r => flock.add(r.mesh))
  flock.visible = false
  world.scene.add(flock)
  return (age: number) => {
    flock.visible = age >= 0
    if (!flock.visible) return
    rays.forEach(({ mesh, swim }, i) => {
      const a = .53 + age * .224 - i * .36
      const radius = 15 - i % 2 * 3.6
      const depth = 9 + i % 3 * 2
      const lift = a * 2 + i * 1.94
      mesh.position.set(-110 + radius * Math.cos(a), 8.2 + 2.4 * Math.sin(lift) + i * .27, 1 + depth * Math.sin(a))
      mesh.rotation.set(Math.atan2(4.8 * Math.cos(lift), Math.hypot(radius * Math.sin(a), depth * Math.cos(a))),
        Math.atan2(radius * Math.sin(a), -depth * Math.cos(a)), -.35 + .21 * Math.cos(lift), 'YXZ')
      mesh.scale.setScalar((i === 0 ? 1.28 : .77 + i * .044) * T.MathUtils.smoothstep(age, 0, .85))
      swim(age * 2.2 + i * 1.7)
    })
  }
}

export function buildTideQuest(host: QuestHost): SideQuest {
  const stations = bells.map((_, i) => station(host.world, i))
  const fly = migration(host.world)
  let progress = 0, t = 0, age = -1, timing = -1, harmony = 0
  const nowGold = () => timing >= 0 && timing % 3.1 >= 1.66
  const nearby = (p: Pos) => bells.findIndex(b => Math.hypot(b.x - p.x, b.z - p.z, b.y - p.y) <= 2.94)
  const note = (i: number) => {
    if (host.note) host.note(bells[i].pitch)
    else host.cue(i === 2 ? 'clear' : 'secret')
  }
  function ring(i: number) {
    if (i < 0) return false
    const here = stations[i]
    if (i !== progress) {
      here.rung = t
      note(i)
      host.toast(clues[progress], 5)
      return true
    }
    if (i === 2 && !nowGold()) {
      if (timing < 0) {
        timing = 0
        here.rung = t
        note(0)
        host.toast('One last note. Ring again when the halo turns gold.', 4)
      } else {
        host.cue('ui')
        host.toast('Wait for the gold halo. The beat will come around again.', 2.5)
      }
      return true
    }
    progress++
    here.rung = t
    note(i)
    if (progress === 3) {
      timing = -1
      age = 0
      harmony = 0
      host.toast('The sky rays are back! Look northwest over the water.', 6)
    } else host.toast(clues[progress], 6)
    return true
  }
  return {
    key: 'tide',
    save: () => progress,
    restore(value) {
      progress = Number.isInteger(value) && value >= 0 && value <= 3 ? value : 0
      timing = -1
      harmony = 3
      age = progress === 3 ? 6 : -1
      for (const s of stations) s.rung = -10
      fly(age)
    },
    target: () => progress === 3 ? null : { x: bells[progress].x, y: bells[progress].y, z: bells[progress].z },
    status: () => timing < 0 ? '' : nowGold() ? 'West Light   /   Ring now!' : 'West Light   /   Wait for gold',
    tick(time, dt, p) {
      t = time
      if (timing >= 0) timing = nearby(p) === 2 ? timing + dt : -1
      for (let i = 0; i < stations.length; i++) {
        const { body, halo, mount, rung } = stations[i]
        mount.visible = Math.hypot(bells[i].x - p.x, bells[i].z - p.z) < 88
        const elapsed = t - rung
        body.rotation.z = Math.sin(elapsed * 9) * .56 * Math.exp(-elapsed * 1.7)
        const active = i === progress
        halo.material.color.setHex(i === 2 && nowGold() ? gold : active ? ice : i < progress ? 0x65ffad : 0x37859a)
        halo.scale.setScalar(i === 2 && timing >= 0 ? (nowGold() ? 1.01 : .78 + timing % 3.1 * .13) :
          active ? .964 + .044 * Math.sin(time * 3) : .98)
      }
      if (age >= 0) {
        age += dt
        if (harmony < 3 && age > .45 + harmony * .33) note(harmony++)
        fly(age)
      }
    },
    prompt(p) {
      const i = nearby(p)
      if (i < 0) return ''
      if (timing >= 0 && i === 2) return nowGold() ? 'Ring on gold' : 'Wait for the gold halo'
      return i === progress ? 'Ring tide bell ' + (i + 1) + ' of 3' : 'Play the tide bell'
    },
    interact: p => ring(nearby(p)),
  }
}
