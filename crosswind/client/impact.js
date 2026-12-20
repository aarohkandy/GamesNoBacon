import { Color, Vector3 } from 'three'
import { boxes, mapId } from '../shared/arena.js'
import { surfaceAt } from './footing.js'

const up = new Vector3(0, 1, 0)
const powder = [0xf5fcff, 0xdae9f3, 0xffffff, 0xc0d6e8].map(c => new Color(c))
const timber = [0xd49a63, 0xf3cb8e, 0xb57b46, 0xe6b26f, 0xf8d8a3].map(c => new Color(c))
const enamel = [new Color(0xd46230), new Color(0x7f94a0)]
const steel = new Color(0xc8d5dc), silver = new Color(0xf2faff)
// Thin visual caps sit above the solid floor used by movement and shots.
const capHeight = { bin: .034, curb: .0245, spruce: .0245, panel: .087, canopy: .12 }

function ridgeMaterial(p, b, n) {
  if (!b) return surfaceAt('ridge', p.x, p.z) === 'snow' ? 'snow' : null
  // Powder caps cover outdoor crates. Under a canopy the lids are exposed.
  if (n.y > 0 && b.kind !== 'trunk' &&
      (b.kind !== 'bin' || surfaceAt('ridge', b.x, b.z) === 'snow')) return 'snow'
  if (b.kind === 'trunk') return 'timber'
  if (b.kind === 'bin') {
    if (b.tone !== 2) return 'enamel'
    // The wood case has a reinforced band at both ends.
    return n.y > 0 || (p.y > .18 && p.y < b.h - .18) ? 'timber' : null
  }
  if (b.kind === 'panel') {
    if (p.y < .37 || p.y > b.h - .205) return null
    // The high hall panels have a steel kick plate and an upper glass band.
    if (b.h > 3 && (p.y < 1.62 || (p.y > 2.29 && p.y < 3.79))) return null
    return 'timber'
  }
  if (b.kind !== 'lodge' || p.y < .98) return null
  // Match the bay spacing in ridge.js. Avoid splinters on a lodge's hatch,
  // lower stone plinth and the two courses of glazing.
  const span = n.z ? b.w : b.d
  const along = (p.x - b.x) * n.z - (p.z - b.z) * n.x
  const bays = Math.max(1, Math.floor(span / 2.17)), step = span / bays
  const bay = Math.min(bays - 1, Math.floor((along + span / 2) / step))
  const offset = Math.abs(along - (step * (bay + .5) - span / 2))
  if (bays > 1 && bay === Math.floor(bays * .49)) {
    if (p.y < 2.65 && offset < .89) return null
  } else if (p.y < 2.45 && offset < Math.min(1.6, step * .69) / 2 + .07) return null
  if (b.h > 4.55 && Math.abs(p.y - 3.77) < .72 && offset < Math.min(1.91, step * .74) / 2 + .07) return null
  return 'timber'
}

// Resolve the host's endpoint once. The winning face supplies both the
// pigment normal and the material, with no second ray through the scene.
export function impactSurface(p, dir) {
  const ridge = mapId === 'ridge'
  const epsilon = ridge ? .0001 : .025
  if (Math.abs(p.y) < epsilon && dir.y < 0) {
    return { normal: up, ground: true, material: ridge ? ridgeMaterial(p, null, up) : null, offset: .014 }
  }
  let normal, box, best = -.001
  for (const b of boxes) {
    const x = p.x - b.x, y = p.y - (b.y || 0), z = p.z - b.z
    if (Math.abs(x) > b.w / 2 + epsilon || Math.abs(z) > b.d / 2 + epsilon || y < -epsilon || y > b.h + epsilon) continue
    const sx = Math.sign(x), sz = Math.sign(z)
    if (Math.abs(Math.abs(x) - b.w / 2) < epsilon && sx * dir.x < best) {
      normal = new Vector3(sx, 0, 0)
      best = sx * dir.x
      box = b
    }
    if (Math.abs(Math.abs(z) - b.d / 2) < epsilon && sz * dir.z < best) {
      normal = new Vector3(0, 0, sz)
      best = sz * dir.z
      box = b
    }
    const sy = y < b.h / 2 ? -1 : 1
    if (Math.min(Math.abs(y), Math.abs(y - b.h)) < epsilon && sy * dir.y < best) {
      normal = new Vector3(0, sy, 0)
      best = sy * dir.y
      box = b
    }
  }
  if (!normal) return null
  const material = ridge ? ridgeMaterial(p, box, normal) : null
  const cap = material === 'snow' ? capHeight[box.kind] || 0 : 0
  const offset = material === 'enamel' && !normal.y ? .041 : .014 + cap
  return { normal, material, tone: box.tone, offset }
}

// Six slots per miss, shared with the original pigment effect. A random
// rotation spreads the fragments around the face without clustering them.
export function scatterImpact(particles, start, { normal, material, tone = 0 }) {
  const snow = material === 'snow', wood = material === 'timber'
  const turn = Math.random() * Math.PI * 2
  for (let i = 0; i < 6; i++) {
    const angle = turn + i * 2.4
    const haze = snow ? i < 4 : wood && i === 5
    const speed = (haze ? .65 : 1.55) + Math.random() * (haze ? .75 : 1.46)
    const side = Math.cos(angle) * speed, rise = Math.sin(angle) * speed
    const velocity = normal.y
      ? new Vector3(side, .68 + Math.random() * 1.35, rise)
      : new Vector3(side * normal.z, rise + .66, -side * normal.x).addScaledVector(normal, .55 + Math.random())
    let kind, life, size, color
    if (haze) {
      kind = 2
      color = snow ? powder[i] : timber[0]
      life = snow ? .32 + Math.random() * .11 : .23
      size = snow ? .14 + Math.random() * .082 : .11
    } else if (wood) {
      kind = 4
      color = timber[i]
      life = .2 + Math.random() * .12
      size = .007 + Math.random() * .005
    } else if (!snow && i === 5) {
      kind = 1
      color = silver
      life = .115
      size = .115
      velocity.set(0, 0, 0)
    } else {
      kind = 5
      color = snow ? silver : i % 2 ? enamel[tone] : steel
      life = .15 + Math.random() * .085
      size = .009 + Math.random() * .006
    }
    particles.push({ start, velocity, kind, life, size, color, age: 0 })
  }
}
