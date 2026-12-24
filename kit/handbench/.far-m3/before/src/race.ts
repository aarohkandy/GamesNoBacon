import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { Kit } from './upperKit'
import type { SideQuest, QuestHost } from './quests'
import type { Pos, World } from './world'

const post = { x: 69, y: 8, z: -38.5 }
const limit = 65
const point = (x: number, z: number, y = 8): Pos => ({ x, y, z })
// Each turn is on a landing. Walkers can stop and turn without losing the line.
const course = [
  point(72, -32), point(72, -26.7), point(63.5, -26.7), point(57, -26.7),
  point(57, -37.5, 10.5), point(57, -48, 12), point(57, -58.5, 10.5),
  point(57, -69), point(64.5, -69), point(72, -69), point(72, -57),
  point(72, -47), point(72, -38.5),
]
const hex = (n: number) => new THREE.Color(n)

// Paint a single two-sided enamel placard. The winged envelope also reads from the side.
function courierPost(w: World) {
  const { x, y, z } = post
  const kit = new Kit(w)
  w.solid(x, z, .83, .83, y, y + 1.81)
  kit.drum(x, y + .16, z, .48, .62, .26, 'navy', 10)
  kit.drum(x, y + .34, z, .37, .47, .12, 'brass', 10)
  kit.drum(x, y + .88, z, .43, .37, 1, 'vermilion', 10)
  for (let i = 0; i < 10; i++) {
    const a = i * Math.PI / 5
    kit.block(x + .4 * Math.sin(a), y + .91, z + .4 * Math.cos(a), .042, .85, .043, 'brass', a)
  }
  kit.drum(x, y + 1.44, z, .41, .55, .19, 'navy', 10)
  kit.ring(x, y + 1.51, z, .46, .046, 'warm', 20)
  kit.block(x, y + 1.66, z, 1.07, .42, .52, 'brass')
  kit.block(x, y + 1.67, z, .95, .32, .54, 'navy')
  kit.block(x, y + 1.76, z, .63, .055, .56, 'warm')
  kit.drum(x, y + 1.92, z, .12, .24, .15, 'brass', 8)
  const hoop = kit.ring(x, y + 2.58, z, .61, .049, 'brass', 36)
  hoop.rotation.x = 0
  const lamp = kit.ring(x, y + 2.58, z, .544, .024, 'warm', 36)
  lamp.rotation.x = 0
  kit.block(x, y + 2.57, z, .72, .43, .15, 'lamp')
  for (const side of [-1, 1]) {
    kit.bar([x, y + 2.52, z], [x + .34 * side, y + 2.77, z], .19, .045, 'vermilion')
    for (let j = 0; j < 3; j++) {
      kit.bar([x + .62 * side, y + 2.43 + .13 * j, z], [x + (.87 + .15 * j) * side, y + 2.55 + .18 * j, z],
        .09, .082, j === 1 ? 'brass' : 'warm')
    }
  }
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 128
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#132d3a'
  ctx.fillRect(0, 0, 512, 128)
  ctx.fillStyle = '#ffda7e'
  ctx.font = 'bold 28px monospace'
  ctx.textAlign = 'center'
  ctx.fillText('NIGHT MAIL   /   65 SEC', 256, 36)
  ctx.fillStyle = '#feecd3'
  ctx.font = 'bold 60px sans-serif'
  ctx.fillText('LANTERN RUN', 256, 105)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 4
  const label = new THREE.PlaneGeometry(1.74, .435)
  kit.block(x, y + 3.5, z, 1.83, .53, .12, 'brass')
  kit.block(x, y + 3.22, z, .13, .19, .13, 'brass')
  const ink = new THREE.MeshBasicMaterial({ map: texture })
  const front = label.clone().translate(x, y + 3.5, z + .066)
  const back = label.rotateY(Math.PI).translate(x, y + 3.5, z - .066)
  const sign = new THREE.Mesh(mergeGeometries([front, back]), ink)
  sign.name = 'Night Mail / Lantern Run'
  w.scene.add(sign)
}

// Vertex colours let the cast-metal ribs, inset lights and paper all share one draw.
function painted(g: THREE.BufferGeometry, color: number) {
  const c = hex(color)
  const rgb = new Float32Array(g.attributes.position.count * 3)
  for (let i = 0; i < rgb.length; i += 3) c.toArray(rgb, i)
  g.setAttribute('color', new THREE.BufferAttribute(rgb, 3))
  return g
}

function gateGeometry() {
  const parts: THREE.BufferGeometry[] = []
  const band = (r: number, size: number, color: number) => {
    const hoop = new THREE.TorusGeometry(r, size, 5, 24, Math.PI).translate(0, 1.48, 0)
    parts.push(painted(hoop, color))
    for (const side of [-1, 1]) {
      const upright = new THREE.CylinderGeometry(size, size, 1.48, 5).translate(r * side, .74, 0)
      parts.push(painted(upright, color))
    }
  }
  band(1.9, .088, 0xffac43)
  band(1.76, .035, 0xfffcda)
  for (const side of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      parts.push(painted(new THREE.BoxGeometry(.34, .12, .2).rotateZ(-side * .54)
        .translate(side * 2.12, .6 + i * .38, 0), 0xfff2a5))
    }
  }
  parts.push(painted(new THREE.BoxGeometry(.44, .44, .18).rotateZ(Math.PI / 4).translate(0, 3.4, 0), 0xffefad))
  return mergeGeometries(parts)
}

function lanternFleet(w: World) {
  const parts: THREE.BufferGeometry[] = []
  for (const sign of [-1, 1]) {
    parts.push(painted(new THREE.CylinderGeometry(sign > 0 ? .22 : .4, sign > 0 ? .4 : .22, .45, 8)
      .translate(0, sign * .225, 0), sign > 0 ? 0xffcf97 : 0xff8f53))
    parts.push(painted(new THREE.CylinderGeometry(.24, .24, .09, 8).translate(0, sign * .46, 0), 0x753942))
  }
  parts.push(painted(new THREE.CylinderGeometry(.41, .41, .032, 8), 0xfffbcd))
  parts.push(painted(new THREE.BoxGeometry(.055, .34, .055).translate(0, -.65, 0), 0xffb355))
  const lanterns = new THREE.InstancedMesh(mergeGeometries(parts), new THREE.MeshBasicMaterial({ vertexColors: true }), 42)
  lanterns.name = 'Night Mail / lantern fleet'
  lanterns.visible = false
  lanterns.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  lanterns.boundingSphere = new THREE.Sphere(new THREE.Vector3(69, 19, -48), 49)
  w.scene.add(lanterns)
  const dummy = new THREE.Object3D()
  return (active: boolean, t = 0, rise = 1) => {
    lanterns.visible = active
    if (!active) return
    for (let i = 0; i < lanterns.count; i++) {
      const f = (i + .5) / lanterns.count, a = t * .048 + Math.PI * 2 * f
      const radius = 15.8 + 4 * Math.sin(2.6 * i)
      const altitude = 5 + (i % 5) * 1.65 + 1.2 * Math.sin(7 * a)
      const lift = THREE.MathUtils.smoothstep(rise - .24 * f, 0, .76)
      dummy.position.set(69 + radius * Math.cos(a), 11.8 + altitude * lift + .57 * Math.sin(i * 3.1 + t),
        -48 + 29 * Math.sin(a) + 3 * Math.cos(i))
      dummy.rotation.set(.08 * Math.cos(a), a, .13 * Math.sin(a * 5 + t))
      dummy.scale.setScalar((.78 + (i % 4) * .175) * (.4 + .6 * lift))
      dummy.updateMatrix()
      lanterns.setMatrixAt(i, dummy.matrix)
    }
    lanterns.instanceMatrix.needsUpdate = true
  }
}

export function buildRace(host: QuestHost): SideQuest {
  const { world, toast, cue } = host
  courierPost(world)
  const fleet = lanternFleet(world)
  const geometry = gateGeometry()
  const current = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ vertexColors: true }))
  const ahead = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({
    color: 0xa2fff0, transparent: true, opacity: .43, depthWrite: false,
  }))
  current.name = 'Night Mail / delivery gate'
  ahead.name = 'Night Mail / next gate'
  const chevrons = new THREE.InstancedMesh(mergeGeometries([-1, 1].map(side =>
    new THREE.BoxGeometry(.52, .032, .115).rotateY(side * .61).translate(side * .2, 0, -.146))),
  new THREE.MeshBasicMaterial({color: 0xffd266}), 5)
  chevrons.frustumCulled = false
  chevrons.name = 'Night Mail / direction'
  current.visible = ahead.visible = chevrons.visible = false
  world.scene.add(current, ahead, chevrons)
  let index = -1, elapsed = 0, best = 0, rise = 1
  function place(mesh: THREE.Mesh, i: number) {
    mesh.visible = !!course[i]
    if (!mesh.visible) return
    const to = course[i], from = course[i - 1] ?? post
    mesh.position.set(to.x, to.y + .08, to.z)
    mesh.rotation.y = Math.atan2(to.x - from.x, to.z - from.z)
  }
  function display(next: number) {
    index = next
    place(current, index)
    place(ahead, index < 0 ? -1 : index + 1)
    chevrons.visible = index >= 0
    if (index < 0) return
    const to = course[index], from = course[index - 1] ?? post
    const dummy = new THREE.Object3D()
    dummy.rotation.y = current.rotation.y
    for (let i = 0; i < chevrons.count; i++) {
      const f = (i + 1) / (chevrons.count + 1)
      const x = from.x + (to.x - from.x) * f
      const z = from.z + (to.z - from.z) * f
      const h = world.ground(x, z)
      dummy.position.set(x, h + .18, z)
      dummy.updateMatrix()
      chevrons.setMatrixAt(i, dummy.matrix)
    }
    chevrons.instanceMatrix.needsUpdate = true
  }
  const near = (p: Pos) => Math.hypot(post.x - p.x, post.y - p.y, post.z - p.z) < 2.85
  return {
    key: 'race',
    save: () => best,
    restore(n) {
      display(-1)
      elapsed = 0
      best = Number.isInteger(n) && n > 0 && n <= limit * 100 ? n : 0
      rise = 1
      fleet(best > 0)
    },
    status: () => index < 0 ? '' : `Lantern Run   /   ${index + 1} of ${course.length}   /   ${(limit - elapsed).toFixed(1)} s`,
    target: () => course[index] ?? null,
    prompt(p) {
      if (!near(p)) return ''
      if (index >= 0) return 'Cancel Lantern Run'
      return best ? `Run again  ·  Best ${(best / 100).toFixed(2)} s` : 'Start Lantern Run  ·  65 s'
    },
    interact(p) {
      if (!near(p)) return false
      if (index >= 0) {
        display(-1)
        toast('Night mail returned. Start again at the winged post.')
        return true
      }
      elapsed = 0
      display(0)
      cue('advance')
      toast('Deliver the night mail through 13 gold gates. Head south to light the garden.', 4)
      return true
    },
    tick(t, dt, p) {
      if (best) {
        rise = Math.min(1, rise + dt / 4)
        fleet(true, t, rise)
      }
      if (index < 0) return
      elapsed += dt
      if (elapsed > limit) {
        display(-1)
        toast('The last tram has left. Retry at the winged post in the observatory.', 4)
        return
      }
      const goal = course[index]
      const dx = goal.x - p.x, dz = goal.z - p.z
      const c = Math.cos(current.rotation.y), s = Math.sin(current.rotation.y)
      if (Math.abs(dx * s + dz * c) > .97 || Math.abs(dx * c - dz * s) > 2 || Math.abs(goal.y - p.y) > 1.6) return
      if (index < course.length - 1) {
        host.note?.(440 * 2 ** ([0, 4, 7, 9, 12, 16][index % 6] / 12))
        cue('hit')
        display(index + 1)
        return
      }
      const result = Math.max(1, Math.round(elapsed * 100))
      const first = !best
      if (first || result < best) best = result
      if (first) rise = 0
      display(-1)
      fleet(true, t, rise)
      cue('clear')
      toast(`Mail delivered in ${(result / 100).toFixed(2)} s. ` + (first
        ? 'The sky lanterns are back. Look up outside the observatory!'
        : `Personal best  ${(best / 100).toFixed(2)} s.`), 6)
    },
  }
}
