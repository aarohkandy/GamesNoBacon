import * as T from 'three'
import { Outfit, amber, ice, lavender, mint, pearl, rig } from './actorMesh'
import type { Paint } from './actorMesh'
import { makePerson } from './actors'
import { shadowMap } from './port'
import type { World } from './world'

const ink = 0x14293b
const brass = 0xe2a74e
const enamel = 0xffeed1
const teal = 0x19868d
const sides = [-1, 1]
const tau = 2 * Math.PI
const fin = new T.OctahedronGeometry()

function koi(scale: number, lamp: Paint) {
  const g = new Outfit()
  g.oval([0, 0, 0], [0.108, 0.124, 0.239], scale, undefined, true)
  g.oval([0, -0.033, 0.074], [0.099, 0.104, 0.154], enamel)
  g.ring([0, 0, 0.013], 0.109, 0.014, lamp, undefined, [1, 1.15, 1], 12)
  g.append(fin, lamp, [0, 0.114, -0.076], [0.014, 0.078, 0.162], [0.29, 0, 0])
  for (const s of sides) {
    g.oval([s * 0.079, 0.021, 0.129], [0.024, 0.034, 0.035], ink)
    g.oval([s * 0.098, 0.026, 0.139], [0.012, 0.015, 0.015], pearl)
    g.append(fin, lamp, [s * 0.14, -0.031, -0.028], [0.089, 0.016, 0.132], [0, -s * 0.66, s * 0.13])
  }
  const tail = g.pivot([0, 0, -0.176])
  for (const s of sides) {
    g.append(fin, lamp, [0, s * 0.065, -0.271], [0.024, 0.059, 0.145], [s * 0.58, 0, 0])
  }
  const { mesh, bones } = rig(g.finish())
  mesh.name = 'Lantern koi'
  return { mesh, tail: bones[tail] }
}

// Three offset loops swing from the performer's hands to a high arch and back.
// Different depths keep the fish apart as the loops cross in the audience's view.
function swim(p: T.Vector3, t: number, i: number) {
  const a = t * 1.55 + i * tau / 3
  return p.set(1.06 * Math.sin(a), 2.06 + 0.64 * Math.cos(a * 2) + 0.19 * Math.cos(a),
    0.4 + 0.47 * Math.cos(a) + 0.22 * Math.sin(t * 0.73 + i))
}

function performance(stage: T.Group) {
  const g = new Outfit()
  g.tube([0, 0, 0], [0, 0.016, 0], 1.12, 1.12, ink, 36)
  for (const r of [0.82, 1.06]) g.ring([0, 0.022, 0], r, 0.015, brass, [Math.PI / 2, 0, 0], [1, 1, 1], 36)
  for (let i = 0; i < 12; i++) {
    const a = i * tau / 12
    g.box([0.94 * Math.sin(a), 0.023, 0.94 * Math.cos(a)], [0.074, 0.008, 0.143], i % 3 ? teal : ice, [0, a, 0])
  }
  stage.add(rig(g.finish()).mesh)
  const fish = [koi(0xff6936, amber), koi(0x389ab1, ice), koi(0xb44594, lavender)]
  const n = 17
  const streak = new T.BufferGeometry()
  const points = new T.Float32BufferAttribute(new Float32Array(n * 9), 3).setUsage(T.DynamicDrawUsage)
  const colors: number[] = []
  for (const [i, f] of fish.entries()) {
    stage.add(f.mesh)
    for (let j = 0; j < n; j++) {
      const c = new T.Color([0xffbc77, 0x89ffff, 0xffaeee][i]).multiplyScalar(1.55 * (1 - j / n))
      colors.push(c.r, c.g, c.b)
    }
  }
  streak.setAttribute('position', points)
  streak.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  streak.boundingSphere = new T.Sphere(new T.Vector3(0, 2, 0.4), 2)
  stage.add(new T.Points(streak, new T.PointsMaterial({
    size: 0.043, vertexColors: true, depthWrite: false, transparent: true, blending: T.AdditiveBlending,
  })))
  const p = new T.Vector3()
  return (t: number) => {
    for (const [i, { mesh, tail }] of fish.entries()) {
      swim(mesh.position, t, i)
      swim(p, t + 0.012, i)
      mesh.lookAt(stage.localToWorld(p))
      tail.rotation.y = 0.56 * Math.sin(t * 13 + i)
      for (let j = 0; j < n; j++) {
        swim(p, t - 0.017 * (j + 4), i)
        points.setXYZ(i * n + j, p.x, p.y, p.z)
      }
    }
    points.needsUpdate = true
  }
}

function parcelBot() {
  const g = new Outfit()
  // The side drums roll independently of the crate and swivelling visor.
  g.loft(0, 0, [[0.144, 0.24, 0.28], [0.247, 0.323, 0.332], [0.512, 0.304, 0.303], [0.611, 0.237, 0.253]], teal)
  g.tube([0, 0.511, 0], [0, 0.544, 0], 0.307, 0.303, brass, 12)
  g.box([0, 0.402, 0.299], [0.273, 0.113, 0.043], ink)
  g.box([0, 0.413, 0.321], [0.218, 0.029, 0.012], amber)
  g.box([0, 0.56, -0.265], [0.502, 0.438, 0.262], 0xe56734)
  for (const s of sides) {
    g.box([s * 0.158, 0.56, -0.269], [0.043, 0.451, 0.275], brass)
    g.box([s * 0.054, 0.59, -0.401], [0.139, 0.028, 0.013], enamel, [0, 0, 0.54 * s])
  }
  const wheels = sides.map(s => {
    const joint = g.pivot([s * 0.278, 0.183, 0])
    g.tube([s * 0.235, 0.183, 0], [s * 0.359, 0.183, 0], 0.183, 0.183, ink, 14)
    g.tube([s * 0.36, 0.183, 0], [s * 0.371, 0.183, 0], 0.117, 0.112, enamel, 12)
    g.box([s * 0.377, 0.183, 0], [0.013, 0.17, 0.044], teal)
    return joint
  })
  const head = g.pivot([0, 0.68, 0.11])
  g.oval([0, 0.806, 0.131], [0.319, 0.252, 0.233], enamel, undefined, true)
  g.oval([0, 0.812, 0.232], [0.297, 0.175, 0.166], ink, undefined, true)
  for (const s of sides) {
    g.tube([s * 0.277, 0.803, 0.11], [s * 0.337, 0.803, 0.11], 0.113, 0.099, brass)
    g.tube([s * 0.331, 0.803, 0.11], [s * 0.355, 0.803, 0.11], 0.065, 0.061, mint)
  }
  g.tube([-0.161, 0.969, 0.067], [-0.241, 1.272, 0.037], 0.014, 0.01, ink)
  g.oval([-0.241, 1.272, 0.037], [0.045, 0.045, 0.045], amber)
  const eyes = g.pivot([0, 0.819, 0.383], head)
  for (const s of sides) g.oval([s * 0.1, 0.819, 0.385], [0.028, 0.065, 0.023], mint)
  const { mesh, bones } = rig(g.finish())
  mesh.name = 'Night Mail / parcel courier'
  return { mesh, wheels: wheels.map(i => bones[i]), head: bones[head], eyes: bones[eyes] }
}

/** An ambient show on the west apron and a delivery run on the east. No player collision. */
export function buildCityLife(w: World): void {
  const live = new T.Group()
  live.name = 'Arrival Plaza / street life'
  w.scene.add(live)
  const shade = new T.MeshBasicMaterial({ color: 0x071829, map: shadowMap(), depthWrite: false, transparent: true })
  const patch = new T.PlaneGeometry(1.61, 1.18)
  const shadow = () => {
    const obj = new T.Mesh(patch, shade)
    obj.rotation.x = -Math.PI / 2
    live.add(obj)
    return obj
  }
  const cast = [[-5.84, 9.39, 2], [-4.14, 11.26, 1], [-7.04, 11.37, 3]].map(([x, z, seed], i) => {
    const actor = makePerson(i === 1 ? 'worker' : 'commuter', seed)
    const y = w.ground(x, z, 0.3)
    actor.root.position.set(x, y + (i ? 0 : 0.018), z)
    actor.root.rotation.y = i ? Math.atan2(-5.84 - x, 9.39 - z) : 0.27
    live.add(actor.root)
    const shoulders = actor.root.skeleton.bones.filter(b => Math.abs(b.position.x) > 0.23)
    return { ...actor, shoulders }
  })
  const stage = new T.Group()
  stage.position.copy(cast[0].root.position)
  stage.position.y -= 0.018
  stage.rotation.y = 0.27
  live.add(stage)
  const show = performance(stage)
  const bot = parcelBot()
  live.add(bot.mesh)
  const contact = shadow()
  const update = (t: number) => {
    show(t)
    for (const [i, actor] of cast.entries()) {
      actor.update(t, 0)
      const clap = T.MathUtils.smoothstep(Math.sin(1.34 * t + i * 0.87), -0.35, 0.22)
      for (const shoulder of actor.shoulders) {
        const s = Math.sign(shoulder.position.x)
        const beat = Math.sin(t * 3.1 + s * 1.2)
        const elbow = shoulder.children[0]
        if (!i) {
          shoulder.rotation.set(-0.66 - beat * 0.36, s * 0.47, s * (0.34 + beat * 0.14), 'YXZ')
          elbow.rotation.x = -1.11 - beat * 0.26
        } else {
          // Pause to watch, then applaud. Each observer responds on a different beat.
          shoulder.rotation.set(-0.84 * clap, -s * (0.31 + 0.17 * Math.cos(t * 15 + i)) * clap,
            s * 0.1 * (1 - clap), 'YXZ')
          elbow.rotation.x = -0.26 - 0.77 * clap
        }
      }
    }

    // Both turns happen at rest. The first half-turn lets the courier face west for the show.
    const leg = Math.floor(t / 10)
    const f = T.MathUtils.smoothstep(t % 10, 0, 7.6)
    const turn = T.MathUtils.smoothstep(t % 10, 7.6, 10)
    const z = 21.64 - 10.92 * (leg % 2 ? 1 - f : f)
    const detour = 1.37 * Math.exp(-0.25 * (z - 14.81) ** 2)
    const x = 4.72 + detour
    const y = w.ground(x, z, 0.3)
    bot.mesh.position.set(x, y, z)
    bot.mesh.rotation.y = Math.PI * (1 + leg + turn) + Math.atan(-0.5 * (z - 14.81) * detour)
    bot.head.rotation.set(-0.105 * Math.sin(2.9 * t), 0.49 * Math.sin(1.96 * t), 0.085 * Math.cos(2.28 * t))
    bot.eyes.scale.y = Math.min(1, 0.08 + Math.abs(t % 3.82 - 1.6) * 11)
    for (const wheel of bot.wheels) wheel.rotation.x = (leg + f) * 62.83
    contact.position.set(x, y + 0.047, z)
  }
  update(0)
  w.animate(update)
}
