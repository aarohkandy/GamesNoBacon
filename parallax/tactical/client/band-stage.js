// What you see of the Relay Club band: four players with their instruments and lanterns, the light they make,
// the doors behind them and the people who come out to dance. places-art/relay-club.js builds it with the town and
// calls frame(); plays/band.js says who plays and how loud (`spot`). No light is added, hidden or removed here.
import { createBody, loadBodies } from './crew-body.js'
import { makeLantern } from './lamps.js'

// From left to right as you see them, in the order of band-audio.js PARTS. turn: how far round from facing you.
export const SEATS = [
  { part: 'trumpet', x: 32.22, z: 3.3, turn: .5, who: 'crew_4', lamp: [-.52, .12] },
  { part: 'piano', x: 31.48, z: 4.5, turn: -.6, who: 'oda', lamp: [-.68, .2] },
  { part: 'drum', x: 30.52, z: 4.3, turn: .15, who: 'teo', lamp: [.72, .35] },
  { part: 'bass', x: 29.62, z: 3.8, turn: .2, who: 'company_3', lamp: [.42, .42] },
]
// where you stand to conduct (plays/band.js walks you there)
export const EYE = { x: 31.2, z: 1 }
// the drummer's riser, and the club's step the dancers stand on
const RISER = .34, STEP = .22
// who comes out of the doors when all four play: where each ends up
/** @type {[string, number, number][]} */
const DANCERS = [['townsfolk_5', 32.62, 5.15], ['townsfolk_6', 31.25, 5.55], ['striker_4', 29.75, 5.15], ['company_4', 32.0, 6.1], ['townsfolk_5', 30.45, 6.1]]
const DOOR = [31.15, 7.2]
// one colour for each part, in the order of SEATS
const PARTY = [[1, .55, .08], [.1, .4, 1], [1, .08, .3], [.08, .92, .4]]

/** The one place the play and the art meet. level: 0 = sitting dark, else how loud. touch: a hand is on them. */
export const spot = {
  level: [0, 0, 0, 0], touch: [0, 0, 0, 0], call: -1, party: false, on: false,
  // soft: the light holds still (Osei's question)
  soft: false,
  /** beats on the band's own clock, when it sounds */
  clock: /** @type {null | (() => number)} */ (null),
  lay: () => {},
  reset() {
    spot.level.fill(0); spot.touch.fill(0)
    spot.call = -1
    spot.party = spot.on = spot.soft = false
    spot.clock = null
  },
}

let cast = false
loadBodies().then(() => { cast = true; spot.lay() }, () => {})

/**
 * Everything goes in `group`, which the place shows only on its own night.
 * @returns {{ frame(dt: number, time: number, lamp?: any): { party: number, beat: number, loud: number }, doors(leaves: any[], curtain: any): void }}
 */
export function build(T, group, paint) {
  const root = new T.Group()
  root.name = 'relay band'
  group.add(root)
  // Whatever a player holds, with their own lantern's light on it: `mine` collects what glows with it.
  let mine = /** @type {any[]} */ ([])
  const mat = (colour, roughness, metalness = 0) => {
    const m = Object.assign(paint(colour, roughness), { metalness })
    m.emissive.copy(m.color).multiply(new T.Color(1, .7, .42))
    m.emissiveIntensity = 0
    mine.push(m)
    return m
  }
  let red, skin, brass, steel, wood, crate, dark, ivory, bell
  const paintSet = () => {
    mine = []
    red = mat(0x6a1420, .32, .2), skin = mat(0xcfc3a4, .75), brass = mat(0xc89a3c, .28, .85), steel = mat(0x8b8e96, .35, .8)
    wood = mat(0x52240c, .38, .1), crate = mat(0x1e140d, .8), dark = mat(0x14100e, .45), ivory = mat(0xd8d0bc, .4)
    bell = mat(0xd6a844, .22, .85)
    bell.side = T.DoubleSide
    return mine
  }
  paintSet()
  const add = (parent, geometry, material, x = 0, y = 0, z = 0) => {
    const mesh = new T.Mesh(geometry, material)
    mesh.position.set(x, y, z)
    mesh.receiveShadow = true
    parent.add(mesh)
    return mesh
  }
  const cyl = (r, h, n = 20) => new T.CylinderGeometry(r, r, h, n)
  // a thin rod from one point to another
  const rod = (parent, material, a, b, r = .011) => {
    const from = new T.Vector3(...a), to = new T.Vector3(...b), mid = from.clone().add(to).multiplyScalar(.5)
    const mesh = add(parent, cyl(r, from.distanceTo(to), 6), material, mid.x, mid.y, mid.z)
    mesh.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), to.sub(from).normalize())
    return mesh
  }
  const falloff = power => {
    const n = 64, data = new Uint8Array(n * n * 4)
    for (let i = 0; i < n * n; i++) {
      const d = Math.hypot((i % n + .5) / n - .5, (Math.floor(i / n) + .5) / n - .5) * 2
      data.set([255, 255, 255, 255 * Math.max(0, 1 - d) ** power], i * 4)
    }
    const map = new T.DataTexture(data, n, n)
    map.magFilter = map.minFilter = T.LinearFilter
    map.needsUpdate = true
    return map
  }
  const soft = falloff(1.8)
  // light lying on something: one card that only adds
  const wash = (w, h, x, y, z, flat = true, order = 1) => {
    const mesh = add(root, new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: 0, map: soft, transparent: true, depthWrite: false, blending: T.AdditiveBlending, fog: false, side: T.DoubleSide }), x, y, z)
    if (flat) mesh.rotation.x = -Math.PI / 2
    mesh.renderOrder = order
    mesh.userData.skipDeckReflection = true
    return mesh
  }

  // ---- the instruments, in the player's own space: +x their left, +z the way they face ----
  const instruments = {
    drum(g) {
      const kick = add(g, cyl(.29, .28, 30).rotateX(Math.PI / 2), red, 0, .29, .62)
      kick.name = 'kick'
      for (const s of [-1, 1]) {
        add(g, new T.CircleGeometry(.265, 30).rotateY(s > 0 ? 0 : Math.PI), skin, 0, .29, .62 + s * .142)
        add(g, new T.TorusGeometry(.28, .016, 6, 32), steel, 0, .29, .62 + s * .142)
      }
      add(g, cyl(.18, .14, 24), red, -.24, .62, .36)
      add(g, cyl(.172, .012, 24), skin, -.24, .696, .36)
      add(g, new T.TorusGeometry(.176, .009, 5, 28).rotateX(Math.PI / 2), steel, -.24, .69, .36)
      add(g, cyl(.14, .15, 22).rotateX(.35), red, .14, .66, .56)
      add(g, cyl(.132, .01, 22).rotateX(.35), skin, .14, .735, .587)
      for (const y of [.86, .885]) add(g, cyl(.17, .007, 26), brass, .42, y, .36)
      const ride = add(g, cyl(.25, .008, 30), brass, -.55, 1.04, .42)
      ride.rotation.set(-.22, 0, -.14)
      for (const [x, z, h] of [[-.24, .36, .56], [.42, .36, .9], [-.55, .42, 1.04]]) {
        rod(g, steel, [x, 0, z], [x, h, z])
        for (const a of [0, 2.1, 4.2]) rod(g, steel, [x, .16, z], [x + .17 * Math.cos(a), 0, z + .17 * Math.sin(a)], .008)
      }
    },
    piano(root) {
      // played standing: the keys on long legs
      const g = new T.Group()
      g.position.y = .22
      root.add(g)
      for (const s of [-1, 1]) {
        rod(root, steel, [s * .46, .9, .38], [s * .46, 0, .66], .016)
        rod(root, steel, [s * .46, .9, .66], [s * .46, 0, .38], .016)
      }
      add(g, new T.BoxGeometry(1.12, .15, .36), red, 0, .73, .5)
      add(g, new T.BoxGeometry(1.02, .022, .15), ivory, 0, .815, .39)
      for (let i = 0; i < 24; i++) if (![2, 6].includes(i % 7)) add(g, new T.BoxGeometry(.019, .018, .085), dark, -.48 + i * .041, .83, .42)
      add(g, new T.BoxGeometry(1.14, .02, .09), brass, 0, .814, .61)
    },
    bass(g) {
      const body = new T.Group()
      body.position.set(.24, .1, .34)
      body.rotation.set(-.08, -.25, -.14)
      g.add(body)
      const s = new T.Shape()
      s.moveTo(0, 0)
      s.bezierCurveTo(.26, 0, .36, .12, .34, .3)
      s.bezierCurveTo(.32, .42, .19, .46, .19, .56)
      s.bezierCurveTo(.19, .66, .27, .68, .26, .82)
      s.bezierCurveTo(.25, 1.0, .12, 1.06, 0, 1.08)
      s.bezierCurveTo(-.12, 1.06, -.25, 1.0, -.26, .82)
      s.bezierCurveTo(-.27, .68, -.19, .66, -.19, .56)
      s.bezierCurveTo(-.19, .46, -.32, .42, -.34, .3)
      s.bezierCurveTo(-.36, .12, -.26, 0, 0, 0)
      add(body, new T.ExtrudeGeometry(s, { depth: .16, bevelSize: .025, bevelThickness: .025, curveSegments: 14 }), wood, 0, .08, -.08)
      add(body, new T.BoxGeometry(.075, .74, .05), dark, 0, 1.46, .07)
      add(body, new T.TorusGeometry(.045, .022, 6, 14).rotateY(Math.PI / 2), wood, 0, 1.9, .06)
      add(body, new T.BoxGeometry(.09, .34, .02), dark, 0, .3, .13)
      add(body, new T.BoxGeometry(.19, .025, .05), ivory, 0, .5, .14)
      for (let i = 0; i < 4; i++) rod(body, steel, [-.03 + i * .02, .42, .15], [-.024 + i * .016, 1.82, .1], .0028)
      rod(body, steel, [0, .08, 0], [0, -.1, 0], .012)
    },
    trumpet() {},
  }
  // the trumpet goes where their mouth is, so it is its own group, moved each frame
  function horn(g) {
    const t = new T.Group()
    t.scale.setScalar(1.3)
    g.add(t)
    add(t, cyl(.014, .5, 8).rotateX(Math.PI / 2), brass, 0, 0, .25)
    add(t, new T.LatheGeometry([[.014, 0], [.02, .08], [.036, .13], [.092, .17]].map(([r, y]) => new T.Vector2(r, y)), 22).rotateX(Math.PI / 2), bell, 0, 0, .46)
    add(t, new T.TorusGeometry(.05, .012, 6, 18, Math.PI * 2).rotateY(Math.PI / 2).scale(1, 1, 2.4), brass, 0, -.045, .24)
    for (let i = 0; i < 3; i++) {
      add(t, cyl(.017, .11, 8), brass, 0, -.01, .19 + i * .045)
      add(t, cyl(.012, .012, 8), ivory, 0, .052, .19 + i * .045)
    }
    add(t, cyl(.018, .025, 10).rotateX(Math.PI / 2), steel, 0, 0, -.01)
    return t
  }

  const at = new T.Vector3(), grip = new T.Vector3(), knee = [[.16, -.12, 1], [.03, -1, .05]]
  const sit = () => ({ speed: 0, drop: .9, way: 'crate', body: 1, legs: knee, wR: 1, wL: 1, armR: [[-.2, -.86, .46], [.25, -.3, .9]], armL: [[.2, -.86, .46], [-.25, -.3, .9]], spine: [0, 1, .16], head: [0, .9, .44], fist: false })

  const upright = () => ({ speed: 0, drop: .03, body: 1, wR: 1, wL: 1, armR: [[-.2, -.86, .46], [.25, -.3, .9]], armL: [[.2, -.86, .46], [-.25, -.3, .9]], spine: [0, 1, .1], head: [0, .9, .3], fist: false })

  // ---- the players ----
  // the club's step, for the people who come out
  add(root, new T.BoxGeometry(3.55, STEP, 1.75), crate, 31.15, STEP / 2, 5.75)
  add(root, new T.BoxGeometry(3.58, .03, .04), brass, 31.15, STEP, 4.87)
  const glassBase = makeLantern()
  const players = SEATS.map((seat, i) => {
    const g = new T.Group()
    const drum = seat.part === 'drum', lift = drum ? RISER : 0
    g.name = 'musician ' + seat.part
    g.position.set(seat.x, lift, seat.z)
    const face = Math.atan2(EYE.x - seat.x, EYE.z - seat.z) + seat.turn
    g.rotation.y = face
    root.add(g)
    const paints = paintSet()
    if (drum) {
      add(g, new T.BoxGeometry(1.55, lift, 1.15), crate, -.05, -lift / 2, .34)
      add(g, new T.BoxGeometry(1.58, .03, 1.18), brass, -.05, -.02, .34)
    }
    instruments[seat.part](g)
    // their lantern stands beside them, on a crate
    const [lx, lz] = seat.lamp, side = new T.Group()
    side.position.set(seat.x, 0, seat.z)
    side.rotation.y = Math.atan2(EYE.x - seat.x, EYE.z - seat.z)
    root.add(side)
    add(side, new T.BoxGeometry(.26, .24, .26), crate, lx, .12, lz)
    const lamp = i ? makeLantern() : glassBase
    lamp.scale.setScalar(1.35)
    lamp.position.set(lx, .24 + .45, lz)
    const glass = /** @type {any} */ (lamp.children[1]).material = /** @type {any} */ (lamp.children[1]).material.clone()
    const wick = /** @type {any} */ (lamp.children[3]).material = /** @type {any} */ (lamp.children[3]).material.clone()
    side.add(lamp)
    side.updateMatrixWorld(true)
    const horned = seat.part === 'trumpet' ? horn(g) : null
    return {
      seat, g, face, glass, wick, paints, lift, lampAt: lamp.getWorldPosition(new T.Vector3()).add(new T.Vector3(0, -.27, 0)),
      floor: wash(2.3, 2.3, seat.x, .03 + i * .002, seat.z), glow: wash(.5, .5, 0, 0, 0, false, 3), horn: horned,
      body: /** @type {any} */ (null), head: /** @type {any} */ (null), pose: drum ? sit() : upright(), sticks: /** @type {any[]} */ ([]), seen: 0, play: 0,
    }
  })
  for (const p of players) {
    p.glow.position.copy(p.lampAt).z -= .1
    if (p.seat.part === 'drum') p.sticks = [0, 1].map(() => add(root, cyl(.009, .36, 6).translate(0, .16, 0), ivory))
  }
  const dancers = DANCERS.map(([who, x, z]) => ({ who, x, z, body: /** @type {any} */ (null) }))

  // the warm room behind the doors, and its light on the ground
  const inside = wash(3.3, 4.4, 31.15, 1.25, 7.3, false, 2), spill = wash(4.6, 4.2, 31.15, .045, 5.6)
  // four coloured pools going round the yard on the beat
  const pools = PARTY.map((_, i) => wash(2.8, 2.8, 31.6, .05 + i * .003, 2))
  // the beat's colour thrown on the walls round them: the front behind the dancers, and the house each side
  const walls = [wash(5.4, 4.4, 31.15, 2.4, 6.5, false, 2), wash(4.2, 4.2, 32.55, 2, 4.4, false, 2), wash(4.2, 4.2, 29.12, 2, 4.4, false, 2)]
  walls[1].rotation.y = walls[2].rotation.y = Math.PI / 2
  // on the right (the front one spills there too) a long tail: with a firmer edge it stood as a flat round slab
  walls[0].material.map = walls[2].material.map = falloff(3)

  let leaves = /** @type {any[]} */ ([]), curtain = /** @type {any} */ (null)
  // (no tape, no tool: these are friends)
  const dress = body => {
    if (body.tool) body.group.remove(body.tool)
    body.group.traverse(o => { if (/tape/.test(o.name)) o.visible = false; if (o.isMesh) o.castShadow = false })
  }
  // Their own copy of the cast's materials: matte (wet cloth threw hard little squares under the stage lamp), and
  // for a player lit from inside by their own colours, as their lantern on face and clothes. (No light is added:
  // a light would rebuild every shader in the street.) No mirror spots on any of them either.
  const own = (body, glows = true) => {
    body.group.userData.noSpots = true
    const copies = new Map(), warm = new T.Color(1, .66, .4)
    body.group.traverse(o => {
      if (!o.isMesh) return
      const copy = from => {
        if (!from.emissive) return from
        let m = copies.get(from)
        if (m) return m
        m = from.clone()
        m.onBeforeCompile = from.onBeforeCompile
        m.customProgramCacheKey = from.customProgramCacheKey
        if (m.roughness !== undefined) m.roughness *= 1.7
        if (glows) {
          m.emissive.copy(warm).multiply(m.color)
          m.emissiveMap = m.map
          m.emissiveIntensity = 0
        }
        copies.set(from, m)
        return m
      }
      o.material = Array.isArray(o.material) ? o.material.map(copy) : copy(o.material)
    })
    return [...copies.values()]
  }
  // All of them behind the loading screen: a body made in play held the picture.
  spot.lay = () => {
    if (!cast) return
    for (const p of players) {
      if (p.body) continue
      const body = createBody('stripped', { who: p.seat.who })
      if (body.fallback) return
      p.body = body
      dress(body)
      p.paints.push(...own(body))
      p.g.add(body.group)
      body.group.position.z = p.seat.part === 'drum' ? -.02 : 0
      for (let i = 0; i < 3; i++) body.apply(p.pose, .4)
      p.head = body.person?.bones['Bip01 Head']
    }
    for (const d of dancers) {
      if (d.body) continue
      d.body = createBody('stripped', { who: d.who })
      dress(d.body)
      own(d.body, false)
      root.add(d.body.group)
      d.body.group.position.set(d.x, STEP, d.z)
      d.body.apply({ speed: 0 }, .1)
    }
  }
  spot.lay()

  let party = 0, clock = 0, since = 0
  // how hard a stroke is, `every` beats apart, `off` beats in
  const stroke = (beat, every, off = 0, fall = 9) => Math.exp(-fall * ((((beat - off) % every) + every) % every))

  // The place's one lamp, on the stage: down low while they sit in the dark, up as they join, then a new colour on
  // every beat. Put back as it was when the band is gone.
  let own0 = /** @type {null | { colour: any, intensity: number }} */ (null), still = 0
  const jump = new T.Color(), white = new T.Color()
  function stage(lamp, beat, dt) {
    if (!lamp) return
    if (!spot.on) {
      if (own0) lamp.color.copy(own0.colour), lamp.intensity = own0.intensity
      own0 = null
      return
    }
    own0 ||= { colour: lamp.color.clone(), intensity: lamp.intensity }
    still += ((spot.soft ? 1 : 0) - still) * Math.min(1, dt * 2)
    const n = spot.level.filter(l => l > 0).length, hit = stroke(beat, 1, 0, 3), wild = party * (1 - still)
    const dim = .06 + .11 * n + .04 * Math.max(...spot.touch)
    jump.setRGB(...PARTY[Math.floor(beat) % 4])
    lamp.color.copy(own0.colour).lerp(white.copy(jump), wild)
    lamp.intensity = own0.intensity * (dim * (1 - party) + party * ((.45 + 1.5 * hit) * (1 - still) + (.8 + .12 * hit) * still))
  }

  function frame(dt, time, lamp) {
    const beat = spot.clock ? spot.clock() : (clock += dt) * 1.6
    party += ((spot.party ? 1 : 0) - party) * Math.min(1, dt * 1.6)
    since = spot.party ? since + dt : 0
    let loud = 0
    players.forEach((p, i) => {
      const level = spot.level[i], touch = spot.touch[i], on = level > 0
      loud += level / 4
      // The lantern answers at once: an ember, brighter under your hand, then as bright as they are loud.
      const call = spot.call === i ? .5 + .5 * Math.sin(time * 5) : 0
      const want = on ? .35 + .65 * level : .22 + .16 * touch + .14 * call
      p.seen += (want - p.seen) * Math.min(1, dt * 22)
      p.play += ((on ? 1 : 0) - p.play) * Math.min(1, dt * 6)
      const k = p.seen, hit = 1 + .16 * stroke(beat, 1, 0, 5) * p.play
      p.glass.emissiveIntensity = (.12 + 1.8 * k * k) * hit
      p.wick.color.setRGB(3.6 * k, 2 * k, .65 * k)
      // their own light on their face, hands and instrument: there from the start, so you see where to point
      const shine = (on ? .14 + .1 * level : .17 + .2 * touch + .12 * call) * (1 - .55 * party) * hit
      for (const m of p.paints) m.emissiveIntensity = shine
      // warm by lantern; their own colour once all four play, jumping on their beat
      const [r, gr, bl] = PARTY[i], mine = stroke(beat - i, 4, 0, 3) * party, f = k * k * hit
      p.floor.material.color.setRGB(.55 * f * (1 - party) + r * party * (.1 + .7 * mine), .27 * f * (1 - party) + gr * party * (.1 + .7 * mine), .08 * f * (1 - party) + bl * party * (.1 + .7 * mine))
      p.glow.material.color.setRGB(.22 * f * (1 - party) + r * party * (.05 + .16 * mine), .11 * f * (1 - party) + gr * party * (.05 + .16 * mine), .03 * f * (1 - party) + bl * party * (.05 + .16 * mine))
      if (!p.body) return
      const pose = p.pose, q = p.play, big = q * (.45 + .55 * level), nod = stroke(beat, 1, 0, 4) * big
      const mix = (a, b) => a.map((v, j) => v + (b[j] - v) * q)
      const rest = [[[-.2, -.86, .46], [.25, -.3, .9]], [[.2, -.86, .46], [-.25, -.3, .9]]]
      let right, left, lean, chin, twist
      if (p.seat.part === 'drum') {
        const hat = stroke(beat, .5, 0, 7), snare = stroke(beat, 2, 1, 6)
        right = [[-.42, -.72, .46], [.12, .32 - .55 * hat, .88]]
        left = [[.34, -.7, .5], [-.3, .48 - .8 * snare, .76]]
        lean = .2; chin = -.05; twist = .08 * Math.sin(beat * Math.PI)
      } else if (p.seat.part === 'bass') {
        const pluck = stroke(beat, 1, 0, 6)
        right = [[-.12, -.9, .38], [.6 - .2 * pluck, -.16, .72]]
        left = [[.62, -.3, .6], [-.34, .78 + .1 * Math.sin(beat * Math.PI * .5), .36]]
        lean = .14; chin = -.02; twist = .1 * Math.sin(beat * Math.PI * .5)
      } else if (p.seat.part === 'piano') {
        const a = stroke(beat, 2, 0, 5), b = stroke(beat, 2, 1 + 2 / 3, 5)
        right = [[-.2, -.82, .5], [.06 - .1 * Math.sin(beat * 1.3), .08 - .28 * a, 1]]
        left = [[.2, -.82, .5], [-.06 - .1 * Math.sin(beat * .9), .08 - .28 * b, 1]]
        lean = .28; chin = -.1; twist = .12 * Math.sin(beat * Math.PI * .5)
      } else {
        right = [[-.36, -.68, .58], [.42, .72, .46]]
        left = [[.34, -.7, .56], [-.4, .7, .5]]
        lean = -.03 - .1 * level; chin = -.2 - .22 * level + .1 * Math.sin(beat * Math.PI * .5); twist = .07 * Math.sin(beat * Math.PI * .5)
      }
      pose.armR = [mix(rest[0][0], right[0]), mix(rest[0][1], right[1])]
      pose.armL = [mix(rest[1][0], left[0]), mix(rest[1][1], left[1])]
      pose.spine = [twist * big, 1, .16 + (lean - .16) * q]
      pose.head = [twist * .8 * big, .9, .44 + (chin - .44) * q + .28 * nod]
      pose.fist = q > .5 && (p.seat.part === 'drum' || p.seat.part === 'trumpet')
      p.body.apply(pose, dt)
      if (p.seat.part === 'drum') {
        p.sticks.forEach((stick, s) => {
          const hand = p.body.person?.bones[`Bip01 ${s ? 'L' : 'R'} Hand`]
          if (hand) hand.getWorldPosition(at)
          root.worldToLocal(at)
          stick.position.copy(at)
          const drop = s ? stroke(beat, 2, 1, 6) : stroke(beat, .5, 0, 7)
          stick.rotation.set(1.25 + (-.55 + .75 * drop) * q, p.face + (s ? -.35 : .35), 0, 'YXZ')
        })
      }
      if (p.horn && p.head) {
        p.head.getWorldPosition(at)
        p.g.worldToLocal(at)
        // hanging from their right hand, by the valves, until they are asked
        const hand = p.body.person?.bones['Bip01 R Hand']
        if (hand) p.g.worldToLocal(hand.getWorldPosition(grip))
        p.horn.position.set(at.x * q + grip.x * (1 - q), (at.y - .045) * q + (grip.y + .18) * (1 - q), (at.z + .11) * q + (grip.z - .29) * (1 - q))
        p.horn.rotation.set((.02 - .42 * level + .05 * nod) * q + .5 * (1 - q), 0, 0)
      }
    })
    // the people from the lane: out of the doors, then they dance until you leave
    dancers.forEach((d, i) => {
      if (!d.body) return
      const way = Math.hypot(d.x - DOOR[0], d.z - DOOR[1]), walked = Math.max(0, since - .7 - i * .45) * 1.7, k = Math.min(1, walked / way)
      const out = spot.party && walked > 0
      d.body.group.visible = !!out
      if (!out) return
      const s = Math.sin(beat * Math.PI * .5 + i * 1.7), c = Math.sin(beat * Math.PI + i)
      if (k < 1) {
        d.body.group.position.set(DOOR[0] + (d.x - DOOR[0]) * k, STEP, DOOR[1] + (d.z - DOOR[1]) * k)
        d.body.group.rotation.y = Math.atan2(d.x - DOOR[0], d.z - DOOR[1])
        d.body.apply({ speed: 1.3 }, dt)
      } else {
        d.body.group.position.set(d.x + .14 * s, STEP + .07 * Math.abs(c), d.z + .08 * c)
        d.body.group.rotation.y = Math.atan2(EYE.x - d.x, EYE.z - d.z) + .7 * Math.sin(beat * Math.PI * .25 + i * 2)
        const up = i % 2 ? .55 : .15
        d.body.apply({
          speed: 0, drop: .03 + .09 * Math.abs(c), body: 1, wR: 1, wL: 1, spine: [.22 * s, 1, .05], head: [.3 * s, 1, .1],
          armR: [[-.75, -.15 + up * .7 + .3 * s, .3], [-.1 + .3 * s, .85, .45]], armL: [[.75, -.15 + (.7 - up) * .7 - .3 * s, .3], [.1 + .3 * s, .85, .45]],
        }, dt)
      }
    })
    // the doors, the room behind them and the colours
    const open = Math.min(1, Math.max(0, since - .2) / 1.6), ease = party * open * open * (3 - 2 * open)
    for (const [leaf, side] of leaves) leaf.rotation.y = side * (.14 + 1.43 * ease)
    if (curtain) curtain.scale.y = 1 - .82 * ease
    const pulse = .55 + .45 * stroke(beat, 1, 0, 3.5)
    inside.material.color.setRGB(.9 * ease * (.7 + .3 * pulse), .5 * ease * (.7 + .3 * pulse), .16 * ease)
    spill.material.color.setRGB(.36 * ease, .2 * ease, .07 * ease)
    pools.forEach((pool, i) => {
      const a = beat * Math.PI / 8 + i * Math.PI / 2, [r, g, b] = PARTY[(i + Math.floor(beat)) % 4], v = .42 * party * pulse * (spot.soft ? .4 : 1)
      pool.position.x = 31.2 + 1.5 * Math.cos(a)
      pool.position.z = 3.6 + 1.8 * Math.sin(a)
      pool.material.color.setRGB(r * v, g * v, b * v)
    })
    const [r, g, b] = PARTY[Math.floor(beat) % 4], thrown = party * (spot.soft ? .1 : .1 + .42 * stroke(beat, 1, 0, 3))
    walls.forEach((wall, i) => wall.material.color.setRGB(r * thrown, g * thrown, b * thrown).multiplyScalar(i === 2 ? .5 : 1))
    stage(lamp, beat, dt)
    return { party, beat, loud }
  }

  return { frame, doors(l, c) { leaves = l; curtain = c } }
}
