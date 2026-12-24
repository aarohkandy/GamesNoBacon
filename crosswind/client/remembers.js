// The city remembers last night: from Tuesday, one big thing hangs where the player is first looking,
// put there by what they did the night before, and the man beside them says so.
// Everything hangs on ropes with its lowest point over 3.5 m: nobody walks there, no lane is shut,
// and no solid is needed. Every variant is built at load (nights.js), so warm() compiles it; a night
// only shows one. No lights, no shadows.
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { MATCHES, loadSave, letGo, verdict, didNothing } from '../shared/campaign.js'
import { alsoWait } from './materials.js'
import { streetModel } from './wrecks-models.js'
import { storage } from './launcher-mode.js'

const DAYS = MATCHES.map(m => m.day)
const MAPS = MATCHES.map(m => m.map)
const live = typeof window !== 'undefined' && typeof Image !== 'undefined'

// The player's first place each night and where they look (shared/landmarks.js), and how far ahead
// and to the right of it the thing hangs. It is drawn `size` times as built, then moved by `lift`.
const PLACE = {
  Tuesday: { x: 7.3, z: -32.5, yaw: 1.48, ahead: 9.5, right: -3 },
  Wednesday: { x: 0, z: 34, yaw: -.04, ahead: 11, right: 0 },
  Thursday: { x: -5, z: -32, yaw: 2.85, ahead: 11, right: 0, size: 1.12, lift: -1 },
  Friday: { x: 0, z: 29, yaw: 0, ahead: 6.8, right: 0 },
  Saturday: { x: 9, z: -31, yaw: 3.07, ahead: 11, right: 0, size: 1.2, lift: -1.35 },
  Sunday: { x: 0, z: 34, yaw: -.06, ahead: 11, right: 0, lift: -.8 }
}

// What is said under each thing. public/voice/remember_<id>.m4a holds exactly these words.
export const SAID = Object.freeze({
  tue_won: 'We heard your wire. Look what they hung up for us.',
  tue_lost: 'That tram got past us. Now their flags hang over our heads.',
  wed_won: 'We held the square. So the dockers strung up their lorry.',
  wed_lost: 'They took the square. That was our banner.',
  thu_won: 'Old Abel lit every lamp he had. That is for you.',
  thu_lost: 'We lost the avenue. They are still chalking up the count.',
  fri_won: 'You turned that boat round. We kept her anchor.',
  fri_lost: 'They got ashore. That is their cargo coming in.',
  sat_won: 'You got the money out. There is bread for every house.',
  sat_lost: 'Our money is still shut behind that iron door.',
  sun_home: 'You let those boys go home. They left us their coats.',
  sun_shot: 'They asked to go. Those candles are for them.',
  sun_held: 'The army stopped at the station. Those are their rifles.',
  sun_lost: 'That train got through. The army is in the city.',
  nan: 'Davy cannot stand. I have come in his place.'
})

/** Which thing tonight's city shows, from the night before alone; null when there was none. */
export function remembered(save, day) {
  const i = DAYS.indexOf(day)
  if (i < 1 || typeof save.won[i - 1] !== 'boolean') return null
  const won = save.won[i - 1], last = save.nights?.[i - 1]
  // Sunday answers to Saturday's soldiers before it answers to the score.
  if (day === 'Sunday') return 'sun_' + (last?.home > 0 ? 'home' : last?.shot > 0 ? 'shot' : won ? 'held' : 'lost')
  return day.slice(0, 3).toLowerCase() + (won ? '_won' : '_lost')
}

// The same things as the night's last page names them, before they are seen.
export const SEEN = Object.freeze({
  tue_won: 'Our red banner hung across Clock Court.',
  tue_lost: 'The Company\u2019s flags hung over Clock Court.',
  wed_won: 'Their lorry, hauled up over the avenue.',
  wed_lost: 'Our banner, burnt, over the avenue.',
  thu_won: 'Every lamp Abel has, lit over the Cape.',
  thu_lost: 'The count of our dead, chalked up over the Cape.',
  fri_won: 'Their boat\u2019s anchor, hung over the Portico.',
  fri_lost: 'Their cargo, coming ashore over the Portico.',
  sat_won: 'Bread for every house, hung over Frostline.',
  sat_lost: 'The iron door, still shut, over Frostline.',
  sun_home: 'The coats of the soldiers who went home, under a white flag.',
  sun_shot: 'Black cloth and candles for the soldiers who were shot.',
  sun_held: 'The soldiers\u2019 rifles, crossed and hung over the avenue.',
  sun_lost: 'The army\u2019s colours over the avenue.'
})
// After Sunday there is no next night: there is Monday morning (story.js).
const MORNING = {
  won: 'The tram running again, and the street out to meet it.',
  settled: 'The tram running, and three men left standing by.',
  lost: 'The men walking back to work, heads down.'
}

/** What night `index` has put in front of the player next, for its last page: [heading, what].
 *  `save` already holds the night. A lost night can be fought again, so it is said as what will
 *  happen if the week moves on. */
export function foretold(save, index) {
  const won = save.won[index]
  if (typeof won !== 'boolean') return null
  const heading = won ? 'Tomorrow, because of tonight' : 'If the week moves on, you will find'
  if (index < MATCHES.length - 1) return [heading, SEEN[remembered(save, DAYS[index + 1])]]
  return [won ? 'Monday morning, because of this week' : heading, MORNING[verdict(save.match > index ? save : letGo(save))]]
}

// ---- paint ------------------------------------------------------------------------------------------
const dice = seed => () => (seed = seed * 16807 % 2147483647) / 2147483647

function painted(w, h, paint) {
  if (!live) return null
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  paint(canvas.getContext('2d'), w, h, dice(w + h * 7))
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 4
  map.wrapS = map.wrapT = THREE.RepeatWrapping
  return map
}
// Cloth, wood and paint: lit by the street, with a little of its own colour so that it reads at night.
function stuff(colour, { map = null, glow = .28, rough = .92, metal = 0, cut = 0 } = {}) {
  const material = new THREE.MeshStandardMaterial({ color: map ? 0xffffff : colour, map, emissive: map ? 0xffffff : colour, emissiveMap: map,
    emissiveIntensity: glow, roughness: rough, metalness: metal, side: THREE.DoubleSide, alphaTest: cut })
  material.fog = false
  return material
}
const flame = colour => new THREE.MeshBasicMaterial({ color: colour, fog: false })

// Weave, soot and the shadow of each fold.
function weave(g, w, h, rand, folds = 7) {
  for (let i = 0; i < folds; i++) {
    const x = (i + .5 + (rand() - .5) * .5) / folds * w, wide = w / folds * .7
    const shade = g.createLinearGradient(x - wide, 0, x + wide, 0)
    shade.addColorStop(0, 'rgba(0,0,0,0)')
    shade.addColorStop(.45, 'rgba(0,0,0,.34)')
    shade.addColorStop(.75, 'rgba(255,240,220,.1)')
    shade.addColorStop(1, 'rgba(0,0,0,0)')
    g.fillStyle = shade
    g.fillRect(x - wide, 0, wide * 2, h)
  }
  for (let i = 0; i < 2600; i++) {
    g.fillStyle = rand() < .5 ? 'rgba(0,0,0,.13)' : 'rgba(255,255,255,.06)'
    g.fillRect(rand() * w, rand() * h, 1 + rand() * 5, 1 + rand() * 2)
  }
}
const dye = (colour, emblem) => (g, w, h, rand) => {
  g.fillStyle = colour
  g.fillRect(0, 0, w, h)
  emblem?.(g, w, h, rand)
  weave(g, w, h, rand)
}
// The strikers' mark: the wire's mast, sending.
const mast = (g, w, h) => {
  g.strokeStyle = g.fillStyle = '#f2e6c8'
  g.lineCap = 'round'
  g.lineWidth = h * .045
  const x = w / 2, foot = h * .86, top = h * .22
  g.beginPath()
  g.moveTo(x - h * .2, foot); g.lineTo(x, top); g.lineTo(x + h * .2, foot)
  for (const k of [.42, .66]) {
    const y = top + (foot - top) * k, half = h * .2 * k
    g.moveTo(x - half, y); g.lineTo(x + half, y)
  }
  g.stroke()
  g.beginPath(); g.arc(x, top, h * .05, 0, 7); g.fill()
  for (const r of [.16, .28, .4]) for (const side of [0, Math.PI]) {
    g.beginPath(); g.arc(x, top, h * r, side - .6, side + .6); g.stroke()
  }
  g.fillRect(0, h * .025, w, h * .035)
  g.fillRect(0, h * .94, w, h * .035)
}
// The Company's mark: a white lamp that watches.
const eye = (g, w, h) => {
  g.fillStyle = '#e8ecf0'
  g.beginPath(); g.arc(w / 2, h * .34, w * .34, 0, 7); g.fill()
  g.fillStyle = '#0b0c0f'
  g.beginPath(); g.ellipse(w / 2, h * .34, w * .27, w * .13, 0, 0, 7); g.fill()
  g.fillStyle = '#e8ecf0'
  g.beginPath(); g.arc(w / 2, h * .34, w * .07, 0, 7); g.fill()
  g.fillRect(w * .1, h * .62, w * .8, h * .05)
  g.fillRect(w * .1, h * .72, w * .8, h * .05)
}
const star = (g, w, h) => {
  g.fillStyle = '#e9e1c4'
  g.beginPath()
  for (let i = 0; i < 10; i++) {
    const a = i * Math.PI / 5 - Math.PI / 2, r = i % 2 ? w * .14 : w * .36
    g.lineTo(w / 2 + Math.cos(a) * r, h * .36 + Math.sin(a) * r)
  }
  g.fill()
  g.fillRect(0, h * .66, w, h * .07)
}

// ---- shapes -----------------------------------------------------------------------------------------
const UP = new THREE.Vector3(0, 1, 0)
/** A rope, chain or bar from a to b. */
function rod(a, b, r = .025, sides = 4) {
  const from = new THREE.Vector3(...a), along = new THREE.Vector3(...b).sub(from), length = along.length()
  const geometry = new THREE.CylinderGeometry(r, r, length, sides, 1, true).translate(0, length / 2, 0)
  geometry.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, along.normalize()))
  return geometry.translate(from.x, from.y, from.z)
}
const box = (w, h, d, x, y, z, turn = 0) => new THREE.BoxGeometry(w, h, d).rotateZ(turn).translate(x, y, z)
const ball = (r, x, y, z, sx = 1, sy = 1, sz = 1) => new THREE.SphereGeometry(r, 12, 8).scale(sx, sy, sz).translate(x, y, z)

/** A hanging cloth, centred on x with its top at `top`: folded, sagging between its corners, and cut
 *  at the foot by `hem(u)`, in metres off the bottom. */
function cloth(width, height, top, { x = 0, z = 0, deep = .16, folds = 6, hem = null } = {}) {
  const geometry = new THREE.PlaneGeometry(width, height, 40, 12), p = geometry.getAttribute('position')
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i) / width + .5, v = p.getY(i) / height + .5
    p.setZ(i, Math.sin(u * folds * Math.PI * 2) * deep * (1.15 - v * .6) + Math.sin(u * 17 + v * 5) * .03)
    let y = p.getY(i) - Math.sin(u * Math.PI) * .22 * v
    if (hem) y += hem(u) * (1 - v)
    p.setY(i, y)
  }
  geometry.computeVertexNormals()
  return geometry.translate(x, top - height / 2, z)
}

/** Parts by material, one mesh each, so a thing is a few draws however many pieces it has. */
function make(name, parts) {
  const group = new THREE.Group()
  group.name = name
  for (const [material, geometries] of parts) {
    const flat = geometries.map(g => g.index ? g.toNonIndexed() : g)
    group.add(new THREE.Mesh(mergeGeometries(flat), material))
  }
  return group
}

const shared = {}
const rope = () => shared.rope ??= flame(0x15110e)
const iron = () => shared.iron ??= stuff(0x4a4038, { glow: .22, rough: .55, metal: .6 })
const timber = () => shared.timber ??= stuff(0x6b4a2c, { glow: .18 })

// A soft round glare for every lamp of a thing: one draw.
function glares(points, size, colour) {
  const map = painted(64, 64, g => {
    const soft = g.createRadialGradient(32, 32, 0, 32, 32, 32)
    soft.addColorStop(0, '#ffffff'); soft.addColorStop(.25, '#909090'); soft.addColorStop(1, '#000000')
    g.fillStyle = soft
    g.fillRect(0, 0, 64, 64)
  })
  const geometry = new THREE.BufferGeometry().setFromPoints(points.map(p => new THREE.Vector3(...p)))
  return new THREE.Points(geometry, new THREE.PointsMaterial({ map, color: colour, size, transparent: true, depthWrite: false,
    blending: THREE.AdditiveBlending, fog: false }))
}

// Sagging lines of lamps from one side to the other: their globes, wires and glare.
function lampStrings(rows, colour = 0xffc266, r = .17) {
  const wire = [], globes = [], caps = [], points = []
  for (const [y, z, count, half, sag] of rows) {
    let last = [-half - 1, y + .5, z]
    for (let i = 0; i < count; i++) {
      const u = (i + .5) / count, x = (u * 2 - 1) * half, at = y - Math.sin(u * Math.PI) * sag
      wire.push(rod(last, [x, at, z], .014))
      wire.push(rod([x, at, z], [x, at - .22, z], .012))
      globes.push(ball(r, x, at - .42, z, 1, 1.25, 1))
      caps.push(box(r * 1.1, .08, r * 1.1, x, at - .2, z))
      points.push([x, at - .42, z + .05])
      last = [x, at, z]
    }
    wire.push(rod(last, [half + 1, y + .5, z], .014))
  }
  const group = make('lamps', [[rope(), wire], [flame(colour), globes], [iron(), caps]])
  group.add(glares(points, r * 7.5, colour))
  return group
}

const redBanner = () => shared.red ??= stuff(0xa31f17, { map: painted(1024, 384, dye('#b3241a', mast)), glow: .5 })
// The banner's own ropes, up out of sight.
const guys = (half, top) => [rod([-half, top, 0], [-half - 1.4, 14, 0]), rod([half, top, 0], [half + 1.4, 14, 0]), rod([-half - .1, top, 0], [half + .1, top, 0], .05, 6)]

// A flag with a swallow tail, hung by its head.
function pennant(width, height, x, top, z) {
  return cloth(width, height, top, { x, z, deep: .1, folds: 2, hem: u => (1 - Math.abs(u - .5) * 2) * height * .2 })
}

// ---- the fourteen things --------------------------------------------------------------------------
const THINGS = {
  // Monday held: the wire was heard, and the street has raised their colour, with lamps over it.
  tue_won() {
    const group = make('their colour', [[redBanner(), [cloth(7.2, 2.7, 6.5)]], [rope(), guys(3.6, 6.5)]])
    group.add(lampStrings([[8.1, .2, 11, 4.6, .7]]))
    return group
  },
  // Monday lost: the Company's flags walked in over the court.
  tue_lost() {
    const black = stuff(0x14161b, { map: painted(256, 512, dye('#15171d', eye)), glow: .55 })
    const group = make('Company flags', [[black, [-2.6, 0, 2.6].map(x => pennant(2.1, 3.5, x, 7.2, 0))],
      [rope(), [rod([-6, 8.2, 0], [0, 7.2, 0], .035), rod([0, 7.2, 0], [6, 8.2, 0], .035)]],
      [iron(), [-2.6, 0, 2.6].map(x => box(2.3, .14, .14, x, 7.22, 0))]])
    group.add(lampStrings([[8.7, -.3, 5, 4.4, .3]], 0xbfd8ff, .2))
    return group
  },
  // Tuesday held: the Company's lorry, hoisted by its axles, with the red flag over it.
  wed_won(lorry) {
    const group = make('their lorry, hung', [
      [iron(), [rod([-2.4, 5.6, 0], [-3.4, 14, 0], .06, 6), rod([2.4, 5.6, 0], [3.4, 14, 0], .06, 6), box(5.4, .22, .3, 0, 5.62, 0, .09)]],
      [redBanner(), [pennant(1.7, 3, -3.9, 6.9, .2), pennant(1.7, 3, 3.9, 6.9, .2)]], [iron(), [box(1.9, .12, .12, -3.9, 6.92, .2), box(1.9, .12, .12, 3.9, 6.92, .2)]],
      [rope(), [rod([-3.9, 6.9, .2], [-4.6, 14, 0]), rod([3.9, 6.9, .2], [4.6, 14, 0])]]])
    group.add(lampStrings([[7.4, .9, 5, 2.6, .2]]))
    lorry(group, copy => {
      // Upside down, broadside to the player, one end lower than the other.
      const hung = new THREE.Group()
      hung.position.set(0, 4.65, 0)
      hung.rotation.set(0, Math.PI / 2, .1, 'ZYX')
      copy.rotation.z = Math.PI
      copy.position.y = 1.15
      copy.scale.setScalar(3)
      hung.add(copy)
      group.add(hung)
    })
    return group
  },
  // Tuesday lost: their banner, down on one side and burnt.
  wed_lost() {
    const rand = dice(5), tatter = Array.from({ length: 41 }, () => rand())
    const burnt = stuff(0x6d1a12, { map: painted(1024, 384, (g, w, h, r) => {
      dye('#7c1d15', mast)(g, w, h, r)
      const soot = g.createLinearGradient(0, h * .2, w * .3, h)
      soot.addColorStop(0, 'rgba(8,6,5,0)'); soot.addColorStop(1, 'rgba(8,6,5,.95)')
      g.fillStyle = soot
      g.fillRect(0, 0, w, h)
      g.globalCompositeOperation = 'destination-out'
      for (let i = 0; i < 46; i++) {
        g.beginPath()
        g.ellipse(r() * w * (i % 3 ? .55 : 1), h - r() * r() * h * .8, 8 + r() * 46, 6 + r() * 30, r() * 3, 0, 7)
        g.fill()
      }
    }), glow: .42, cut: .5 })
    const flag = cloth(6.8, 2.7, 0, { x: 3.4, folds: 5, deep: .26, hem: u => tatter[Math.round(u * 40)] * 1.1 })
    flag.rotateZ(-.22).translate(-3.3, 7.3, 0)
    const group = make('our banner, burnt', [[burnt, [flag]], [rope(), [rod([-3.3, 7.3, 0], [-4.8, 14, 0]), rod([3.2, 5.8, 0], [3.4, 4.2, .1], .03)]],
      [stuff(0x17110e, { glow: .1 }), [rod([-3.4, 7.35, 0], [3.4, 5.75, 0], .07, 6)]],
      [flame(0xff6a1c), Array.from({ length: 26 }, () => {
        const u = rand()
        return ball(.03 + rand() * .06, -3 + u * 6, 4.7 - u * 1.3 + rand() * .5, rand() * .4)
      })]])
    group.add(glares(Array.from({ length: 7 }, (_, i) => [-2.6 + i, 4.6 - i * .2, .35]), 1.3, 0x7a2a08))
    return group
  },
  // Wednesday held: every lamp in the city, lit.
  thu_won: () => make('every lamp', []).add(lampStrings([[8.4, -.4, 9, 4.8, .8], [6.9, .2, 8, 4.4, .9], [5.5, .5, 7, 3.6, .8]], 0xffbd5c, .22)),
  // Wednesday lost: the count of their dead, chalked up on a slate as big as a shop front.
  thu_lost() {
    const slate = stuff(0x232a2c, { map: painted(1024, 512, (g, w, h, rand) => {
      g.fillStyle = '#1b2326'
      g.fillRect(0, 0, w, h)
      for (let i = 0; i < 90; i++) {
        g.fillStyle = 'rgba(220,226,220,' + rand() * .05 + ')'
        g.beginPath(); g.ellipse(rand() * w, rand() * h, 20 + rand() * 90, 8 + rand() * 30, rand(), 0, 7); g.fill()
      }
      g.strokeStyle = 'rgba(238,238,228,.92)'
      g.lineCap = 'round'
      const stroke = (x, y, x2, y2) => {
        g.lineWidth = 7 + rand() * 5
        g.beginPath(); g.moveTo(x + rand() * 6, y); g.lineTo(x2 - rand() * 6, y2); g.stroke()
      }
      for (let row = 0; row < 3; row++) for (let five = 0; five < (row === 2 ? 3 : 6); five++) {
        const x = 70 + five * 160, y = 64 + row * 148
        for (let k = 0; k < 4; k++) stroke(x + k * 27, y, x + k * 27 + 5, y + 96)
        stroke(x - 18, y + 74, x + 104, y + 20)
      }
      // And a cross for each of those who did not get up.
      for (let i = 0; i < 3; i++) {
        const x = 690 + i * 120
        stroke(x, 350, x + 4, 462); stroke(x - 34, 386, x + 38, 384)
      }
    }), glow: .8 })
    const board = new THREE.PlaneGeometry(7, 3.4).translate(0, 5.75, .14)
    const group = make('the count', [[slate, [board]],
      [timber(), [box(7.4, .26, .3, 0, 7.55, 0), box(7.4, .26, .3, 0, 3.95, 0), box(.26, 3.6, .3, -3.6, 5.75, 0), box(.26, 3.6, .3, 3.6, 5.75, 0), box(7, 3.4, .1, 0, 5.75, 0)]],
      [iron(), [rod([-3.4, 7.6, 0], [-4.2, 14, 0], .05), rod([3.4, 7.6, 0], [4.2, 14, 0], .05)]]])
    group.add(lampStrings([[8.6, .4, 2, 2.4, .1]], 0xbfd8ff, .15))
    return group
  },
  // Thursday held: the boat that turned left its anchor.
  fri_won() {
    const rust = stuff(0x7a4a34, { glow: .34, rough: .6, metal: .5 })
    const ring = new THREE.TorusGeometry(.55, .13, 10, 24).translate(0, 8, 0)
    const arms = new THREE.TorusGeometry(2, .2, 10, 32, Math.PI * .78).rotateZ(Math.PI * 1.11).translate(0, 5.9, 0)
    const fluke = side => new THREE.ConeGeometry(.55, 1.1, 4).scale(1, 1, .4).rotateZ(-side * .62).translate(side * 1.86, 5.3, 0)
    const group = make('their anchor', [[rust, [ring, rod([0, 7.5, 0], [0, 3.9, 0], .22, 8), box(2.6, .22, .22, 0, 7, 0), ball(.24, -1.3, 7, 0), ball(.24, 1.3, 7, 0), arms, fluke(1), fluke(-1)]],
      [iron(), Array.from({ length: 14 }, (_, i) => new THREE.TorusGeometry(.2, .055, 6, 10).rotateY(i % 2 ? Math.PI / 2 : 0).translate(0, 8.75 + i * .32, 0))],
      [redBanner(), [pennant(1.6, 2.4, -2.1, 6.9, .1), pennant(1.6, 2.4, 2.1, 6.9, .1)]]])
    group.add(lampStrings([[9, .5, 7, 3.6, .5]]))
    return group
  },
  // Thursday lost: they are ashore, and their cargo is coming off over the street.
  fri_lost() {
    const wood = stuff(0x8a6a42, { map: painted(256, 256, (g, w, h, rand) => {
      g.fillStyle = '#80603a'
      g.fillRect(0, 0, w, h)
      weave(g, w, h, rand, 5)
      g.strokeStyle = '#3c2a18'
      g.lineWidth = 18
      g.strokeRect(9, 9, w - 18, h - 18)
      g.beginPath(); g.moveTo(9, 9); g.lineTo(w - 9, h - 9); g.stroke()
      g.fillStyle = '#e6dcc0'
      g.font = 'bold 54px sans-serif'
      g.textAlign = 'center'
      g.fillText('CO.', w / 2, h * .4)
    }), glow: .34 })
    const crates = [[-1.5, 4.5, 0], [0, 4.5, .15], [1.5, 4.5, -.1], [-.75, 5.85, -.1], [.75, 5.85, .1], [0, 7.2, 0]].map(([x, y, turn]) =>
      new THREE.BoxGeometry(1.34, 1.24, 1.2).rotateY(turn).translate(x, y, 0))
    const net = []
    for (const z of [-.68, .68]) {
      for (const x of [-2.3, -.8, .8, 2.3]) net.push(rod([0, 8.7, 0], [x, 4.6, z], .035), rod([x, 4.6, z], [x * .7, 3.75, z], .035))
      for (const [y, half] of [[3.8, 1.65], [5.2, 2.2], [6.55, 1.5]]) net.push(rod([-half, y, z], [half, y, z], .035))
    }
    const black = stuff(0x14161b, { map: painted(256, 512, dye('#15171d', eye)), glow: .55 })
    const group = make('their cargo', [[wood, crates], [rope(), net], [iron(), [rod([0, 8.7, 0], [0, 15, 0], .07, 6), new THREE.TorusGeometry(.3, .09, 8, 14).translate(0, 8.9, 0)]],
      [black, [pennant(1.3, 2.8, -3.2, 7.6, 0), pennant(1.3, 2.8, 3.2, 7.6, 0)]], [iron(), [box(1.5, .1, .1, -3.2, 7.62, 0), box(1.5, .1, .1, 3.2, 7.62, 0)]]])
    group.add(lampStrings([[9.2, .8, 5, 4, .2]], 0xbfd8ff, .17))
    return group
  },
  // Friday held: the fund is out, and there is bread.
  sat_won() {
    const rand = dice(12), tray = [], loaves = [], sacks = []
    for (let row = 0; row < 3; row++) {
      const y = 4.2 + row * 1.35, half = 3.2 - row * .7
      tray.push(box(half * 2 + .5, .14, 1, 0, y, 0))
      for (let x = -half; x <= half; x += .62) {
        loaves.push(ball(.3, x + rand() * .06, y + .3, .15, .85, .75 + rand() * .2, 1.4))
        loaves.push(ball(.27, x + .28, y + .66, -.1, .85, .7, 1.3))
      }
    }
    for (const x of [-3.9, 3.9]) sacks.push(ball(.7, x, 4.7, 0, .9, 1.25, .8), ball(.22, x, 5.65, 0, 1, .8, 1))
    const group = make('bread', [[timber(), tray], [stuff(0xd4922f, { glow: .42, rough: .7 }), loaves], [stuff(0xcdb98a, { glow: .32 }), sacks],
      [rope(), [-3.45, 3.45].flatMap(x => [rod([x, 4.2, 0], [x * .55, 8.6, 0], .03), rod([x * .55, 8.6, 0], [x * .6, 15, 0], .03)])
        .concat([-3.9, 3.9].map(x => rod([x, 5.6, 0], [x * 1.1, 14, 0], .03)))],
      [redBanner(), [cloth(3.8, 1.35, 8.95, { folds: 3 })]]])
    group.add(lampStrings([[9.5, .3, 11, 5, .7]]))
    return group
  },
  // Friday lost: the iron door, shut, with the fund behind it.
  sat_lost() {
    const rivets = [], bars = []
    for (let x = -2; x <= 2.01; x += .5) for (const y of [3.95, 7.65]) rivets.push(ball(.08, x, y, .2))
    for (let y = 4.4; y <= 7.3; y += .48) for (const x of [-2.05, 2.05]) rivets.push(ball(.08, x, y, .2))
    for (const y of [4.6, 7]) bars.push(box(4.5, .24, .1, 0, y, .2))
    const group = make('the iron door', [[stuff(0x55606a, { glow: .26, rough: .5, metal: .55 }), [box(4.5, 4, .3, 0, 5.8, 0)]], [iron(), bars.concat(rivets)],
      [stuff(0xb08a3c, { glow: .5, rough: .4, metal: .7 }), [new THREE.TorusGeometry(.72, .09, 10, 28).translate(0, 5.8, .38), box(1.44, .1, .1, 0, 5.8, .38),
        box(.1, 1.44, .1, 0, 5.8, .38), box(.62, .56, .2, 1.45, 5.2, .36), new THREE.TorusGeometry(.2, .055, 8, 16, Math.PI).translate(1.45, 5.48, .36)]],
      [iron(), [-1.9, 1.9].map(x => rod([x, 7.8, 0], [x * 1.3, 15, 0], .07, 6))]])
    group.add(lampStrings([[8.7, .5, 2, 3.4, .1]], 0xbfd8ff, .18))
    return group
  },
  // Saturday, soldiers let go: their greatcoats on a line under a white flag.
  sun_home() {
    const coats = [], caps = [], line = [], belts = [], buttons = []
    const shape = new THREE.Shape([[-.2, 1.9], [-.62, 1.72], [-.95, .75], [-.68, .68], [-.46, 1.25], [-.42, .75], [-.66, -.15], [.66, -.15], [.42, .75], [.46, 1.25], [.68, .68], [.95, .75], [.62, 1.72], [.2, 1.9], [0, 1.66]]
      .map(([x, y]) => new THREE.Vector2(x, y)))
    for (let i = 0; i < 5; i++) {
      const x = (i - 2) * 1.75, y = 3.75 + Math.abs(i - 2) * .12
      coats.push(new THREE.ExtrudeGeometry(shape, { depth: .16, bevelEnabled: false }).translate(x, y, 0))
      belts.push(box(.9, .13, .04, x, y + .76, .19), box(.05, 1.6, .03, x, y + .8, .18),
        box(.07, .62, .04, x - .17, y + 1.42, .19, .42), box(.07, .62, .04, x + .17, y + 1.42, .19, -.42))
      for (const at of [1.45, 1.15, .5, .22]) buttons.push(ball(.05, x + .13, y + at, .21))
      caps.push(new THREE.CylinderGeometry(.27, .31, .22, 14).translate(x, y + 2.3, .1), box(.34, .05, .24, x, y + 2.19, .36))
      line.push(rod([x, y + 1.9, .08], [x, 6.3, .05], .016))
    }
    line.push(rod([-6, 6.6, .05], [6, 6.6, .05], .03))
    const white = stuff(0xe8e2d2, { map: painted(1024, 256, dye('#e6e0d0')), glow: .46 })
    const group = make('their coats', [[stuff(0x6a6440, { map: painted(256, 256, (g, w, h, rand) => {
      g.fillStyle = '#6c6641'
      g.fillRect(0, 0, w, h)
      weave(g, w, h, rand, 3)
    }), glow: .24 }), coats], [stuff(0x2e2416, { glow: .2 }), belts], [stuff(0xd0a648, { glow: .55, metal: .6, rough: .35 }), buttons], [stuff(0x4c4a30, { glow: .3 }), caps], [rope(), line.concat(guys(3.6, 8.3))],
      [white, [cloth(7.2, 1.7, 8.3)]]])
    group.add(lampStrings([[9.6, .3, 9, 5, .5]]))
    return group
  },
  // Saturday, soldiers shot: black cloth, white crosses and a row of candles.
  sun_shot() {
    const rand = dice(31), wax = [], flames = [], points = []
    const black = stuff(0x101012, { map: painted(1024, 384, dye('#121214', (g, w, h) => {
      g.fillStyle = '#e6e2d6'
      for (const x of [.22, .5, .78]) {
        g.fillRect(w * x - 14, h * .17, 28, h * .66)
        g.fillRect(w * x - 66, h * .34, 132, 28)
      }
    })), glow: .5 })
    for (const [y, count, half] of [[4.05, 17, 3.9], [3.75, 14, 3.2]]) for (let i = 0; i < count; i++) {
      const x = (i / (count - 1) * 2 - 1) * half + (rand() - .5) * .14, tall = .22 + rand() * .3, z = y < 4 ? .75 : .45
      wax.push(new THREE.CylinderGeometry(.065, .075, tall, 8).translate(x, y + tall / 2, z))
      flames.push(ball(.06, x, y + tall + .1, z, .8, 1.9, .8))
      points.push([x, y + tall + .11, z + .03])
    }
    const group = make('candles', [[black, [cloth(7.4, 2.8, 7.4)]], [rope(), guys(3.7, 7.4).concat([-3.9, 3.9].map(x => rod([x, 4.05, .5], [x, 7.4, 0], .02)))],
      [timber(), [box(8.2, .08, .2, 0, 4.01, .45), box(6.8, .08, .2, 0, 3.71, .75)]], [stuff(0xe8dfc4, { glow: .45 }), wax], [flame(0xffc45e), flames]])
    group.add(glares(points, .75, 0xc97a22))
    return group
  },
  // Saturday held: their rifles, crossed and hung up in pairs.
  sun_held() {
    const wood = [], steel = [], straps = [], rosettes = []
    // One rifle, muzzle up, from its butt.
    const stock = new THREE.Shape([[-.26, 0], [.2, .06], [.13, .95], [.17, 1.05], [.15, 1.7], [.1, 2.75], [-.08, 2.75], [-.11, 1.7], [-.1, 1.1], [-.06, .9]]
      .map(([x, y]) => new THREE.Vector2(x, y)))
    for (const [x, z] of [[-2.7, 0], [0, .12], [2.7, 0]]) for (const lean of [-1, 1]) {
      const turn = lean * .62
      const put = (part, dz = 0) => part.translate(0, -1.75, 0).rotateZ(turn).translate(x, 5.7, z + dz + (lean > 0 ? .13 : 0))
      wood.push(put(new THREE.ExtrudeGeometry(stock, { depth: .12, bevelEnabled: false })))
      steel.push(put(rod([0, 1.5, .06], [0, 3.6, .06], .055, 8)), put(box(.3, .08, .06, .2, 1.5, .06)), put(box(.04, .2, .04, 0, 3.55, .06)),
        put(new THREE.TorusGeometry(.13, .025, 6, 14, Math.PI).rotateZ(-Math.PI / 2).translate(.1, 1.15, .06)))
      straps.push(put(rod([-.1, .5, .14], [-.3, 1.5, .14], .03)), put(rod([-.3, 1.5, .14], [-.07, 2.6, .14], .03)))
      if (lean > 0) rosettes.push(new THREE.CircleGeometry(.3, 20).translate(x, 5.7, z + .42))
    }
    const group = make('their rifles', [[stuff(0x9a6232, { glow: .32, rough: .6 }), wood], [stuff(0xa0a8b0, { glow: .3, rough: .35, metal: .7 }), steel],
      [stuff(0xb7a070, { glow: .3 }), straps], [redBanner(), rosettes], [rope(), [-2.7, 0, 2.7].map(x => rod([x, 5.7, 0], [x, 15, 0], .03)).concat(rod([-6, 7.6, 0], [6, 7.6, 0], .03))]])
    group.add(lampStrings([[8.6, .3, 9, 5, .5]]))
    return group
  },
  // Saturday lost: the army's colours are up in the city.
  sun_lost() {
    const drab = stuff(0x5c5a34, { map: painted(256, 512, dye('#5f5c36', star)), glow: .46 })
    const group = make('army colours', [[drab, [-2.7, 0, 2.7].map((x, i) => pennant(2.3, i === 1 ? 4.7 : 4, x, 8.5, 0))],
      [iron(), [box(8.4, .18, .18, 0, 8.55, 0), rod([-4, 8.55, 0], [-5, 15, 0], .05), rod([4, 8.55, 0], [5, 15, 0], .05)]]])
    group.add(lampStrings([[9.6, .4, 5, 4.6, .2]], 0xbfd8ff, .2))
    return group
  }
}

// The Company's lorry from the street's own model, for the one night it is strung up.
function lorryLoader() {
  return (group, hang) => {
    if (!live) return
    alsoWait(streetModel().then(gltf => {
      const copy = gltf.scene.getObjectByName('lorry').clone()
      copy.position.set(0, 0, 0)
      copy.traverse(o => {
        if (!(o instanceof THREE.Mesh)) return
        o.material = o.material.clone()
        o.material.fog = false
        o.material.emissive?.set(0x6a5a48)
        o.material.emissiveMap = o.material.map
        o.material.emissiveIntensity = 1.3
      })
      hang(copy)
    }))
  }
}

/** Builds every thing that can stand on this map. Returns show(time, dayKey). */
export function buildRemembers(scene, map) {
  const built = [], lorry = lorryLoader()
  for (const [id, thing] of Object.entries(THINGS)) {
    const day = DAYS.find(d => d.slice(0, 3).toLowerCase() === id.slice(0, 3))
    if (MAPS[DAYS.indexOf(day)] !== map) continue
    const at = PLACE[day], sin = Math.sin(at.yaw), cos = Math.cos(at.yaw)
    const group = thing(lorry)
    group.position.set(at.x - sin * at.ahead + cos * at.right, at.lift ?? -.45, at.z - cos * at.ahead - sin * at.right)
    group.scale.setScalar(at.size ?? 1)
    group.rotation.y = at.yaw
    group.name = 'Remembers / ' + id
    group.visible = false
    group.userData = { id, day }
    scene.add(group)
    built.push(group)
  }
  let key = null, read = 0, on = null
  return (time, day) => {
    // The week is written when a night ends; once a second is soon enough to notice.
    if (day !== key || time - read > 1 || time < read) {
      key = day
      read = time
      const id = live ? remembered(loadSave(storage()), day) : null
      on = built.find(g => g.userData.id === id) ?? null
    }
    for (const group of built) group.visible = group === on
    // It hangs from long ropes: it never quite stops moving.
    if (on) on.rotation.z = Math.sin(time * .7) * .006
  }
}

// ---- the word for it ------------------------------------------------------------------------------
let said = '', since = null, clock = 0

/** Once a night, a moment into the first round: the one beside you says what hangs there.
 *  Returns { name, text, file } when it is time, else null. `quiet` while an opening shot is on. */
export function remark(game, player, day, quiet, now, save) {
  if (!game || !day || game.round !== 1 || (game.phase !== 'buy' && game.phase !== 'live') || quiet) {
    if (game?.phase === 'finished') said = ''
    since = null
    return null
  }
  // A match started over is a new night for this.
  if (game.time < clock) said = ''
  clock = game.time
  since ??= now
  if (now - since < 700) return null
  const match = game.seed + ' ' + day
  if (said === match) return null
  const week = save ?? loadSave(storage())
  const id = remembered(week, day)
  if (!id) return null
  said = match
  const mate = game.players.find(p => p.mate && p.team === player.team)
  // Nan is only here because Davy was hurt last night: that comes first.
  const line = mate?.name === 'Nan Rue' ? 'nan' : id
  // These lines thank him. Say none after a night he did nothing in, nor hear a wire he never set.
  const did = week.deeds?.[DAYS.indexOf(day) - 1]
  if (line !== 'nan' && (didNothing(did) || (line === 'tue_won' && did && !did.set.length))) return null
  return { name: mate?.name ?? 'Davy Rue', text: SAID[line], file: 'remember_' + line }
}
