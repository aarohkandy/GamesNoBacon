// Stops 0 and 1: the Night Market, left in a hurry. A river of tangerines runs down the lane from a
// tipped barrow under CLUB; your light runs down it and each fruit lights and stays lit. Stop 2: the Relay Club forecourt, where
// a dead mirror ball turns the player's own light into a hundred moving spots over smoke, walls, ground
// and people. Imports nothing from the game: everything comes through kit (ART-KIT.md).
import { since } from './finale.js'
import { build as buildBand, spot as bandSpot } from '../band-stage.js'

const COBALT = 0x7c9cff, GOLD = 0xffc65a, CLUB_WHITE = 0xffe2b0

const market = {
  word: 'welcome', map: 'ridge', rain: 3,
  // Electric cobalt on everything above; tangerine only on the ground.
  sky: { zenith: 0x12152a, horizon: 0x4f67a8, glow: 0x87a0e0, glowDir: [-.17, .2, -.96], stars: 0, cloud: .8, scroll: 1.6 },
  ring: { at: [-150, -30, -380], radius: 220, tilt: [0, .3, .2], edge: 0x87a0e0, gap: .35, haze: .6 },
  fill: [0.1633, 0.2067, 0.4], floor: [0.0027, 0.0032, 0.006], litFill: [0.24, 0.2467, 0.4], fog: 0x1d2440, litFog: 0x212538, density: .02,
  tint: 0x282330,
  rim: 0x7c9cff,
  moon: { colour: 0x86a6ff, intensity: .7, dir: [-.33, .7, -.63] },
  hands: { rim: 0x91aeff, rimDir: [-.3, 1, -.3], fill: 0xff7a14, fillLevel: .45 },
  spot: { at: [20.6, 4.7, 3.4], to: [19.2, 0, 11.5], colour: 0x9cb5ff, intensity: 70, angle: .8, penumbra: .7 },
  lamps: [
    [18, 5, 8, 1.8, 10, 0x7c9cff],
    // The pot left on its burner.
    [17.25, 1.6, 12.9, .42, 4, 0xffd0a0],
    // The barrow's hurricane lamp: the river starts lit.
    [20.7, 1.2, 8.6, .9, 5, 0xff8a20],
    [19.9, .6, 9.9, .4, 3, 0xff8a20, { wake: true }],
    [19.1, .6, 11.3, .4, 3, 0xff8a20, { wake: true }],
    [18.6, .6, 12.8, .4, 3, 0xff8a20, { wake: true }],
    [18.4, .6, 14.4, .4, 3, 0xff8a20, { wake: true }],
    [22.0, 3.0, 13.4, .5, 6, COBALT],
    // The second stop: a lantern over a stall, the sky between the roofs, one left burning beyond the crew.
    [17.7, 2.15, .95, .7, 6, 0xffc080],
    [15.6, 4.4, 3.0, 1.1, 8, COBALT],
    [8.3, 2.75, 1.0, 1.2, 8, 0xffa050],
    [16.6, 3.8, -3.2, .8, 8, COBALT],
    [11.8, 3.6, -3.0, 1.1, 8, COBALT],
    // The battery sign.
    [20.6, 3.0, 5.35, .4, 5, GOLD],
    [20.0, 3.3, 3.0, .8, 8, 0xffc084, { wake: true }],
  ],
  steam: [[17.15, 1.15, 12.9, 1.5, .25, .5, .2, 0], [19.6, .1, 3.6, 1.8, 1.2, 1.4, .06, 0]],
}

const club = {
  word: 'welcome', map: 'ridge', rain: 0,
  fill: [0.1167, 0.0867, 0.15], floor: [0.0013, 0.001, 0.0018], litFill: [0.1367, 0.1033, 0.15], fog: 0x150e18, litFog: 0x1c0f1c, density: .024,
  tint: 0x1c0d18,
  rim: 0xb060a0,
  moon: { colour: 0x8a4a86, intensity: .18, dir: [.3, .7, .65] },
  hands: { rim: 0xb060a0, rimDir: [-.6, .5, -.6], fill: 0x401838, fillLevel: .25 },
  // The only other light: a stage on the man who is only standing there.
  spot: { at: [30, 6, -1.2], to: [31.9, .8, 3.4], colour: CLUB_WHITE, intensity: 150, angle: .36, penumbra: .5 },
  lamps: [
    [31.6, 2.5, 7.3, 1.2, 7.5, 0xc0182c],
    [33.0, 1.2, 7.4, .5, 4, 0xc0182c],
    [30.6, 3.4, -1.4, .3, 5, 0x8c6190],
  ],
  steam: [[31.0, .05, 4.6, .9, 2.6, 2.2, .1, 0]],
}

export const moods = [market, market, club]
// rose, electric blue, gold, sea green: the ball's ending
const PARTY = [[1.5, .16, .55], [.14, .5, 1.6], [1.5, .9, .16], [.14, 1.3, .7]]

export function build({ T, add, box, rod, glow, letters, rand, dress, group, root, sheet, card, load }) {
  const ball = (r, x, y, z, detail = 0) => new T.IcosahedronGeometry(r, detail).translate(x, y, z)
  // Everything that is only there on the campaign's night (never in a match, never in a neighbour's view).
  const stall = new T.Group(), dance = new T.Group()
  /** @type {any[]} */
  const keep = []
  stall.name = 'night market'
  dance.name = 'relay club'
  group.add(stall, dance)

  // A material of my own that takes the town's lamps, made from the kit's lit card.
  const lit = (colour, roughness = .8, map = null) => {
    const piece = card({ at: [0, 0, 0], lit: true, map }), m = /** @type {any} */ (piece.material)
    piece.removeFromParent()
    piece.geometry.dispose()
    m.color.set(colour)
    m.roughness = roughness
    m.transparent = false
    m.depthWrite = true
    m.side = T.FrontSide
    return m
  }
  const mesh = (parent, geometry, material, shadow = false) => {
    const o = new T.Mesh(geometry, material)
    o.receiveShadow = true
    o.castShadow = shadow
    parent.add(o)
    return o
  }
  // Many small pieces in one draw, each with its own colour.
  const pile = () => {
    const position = [], normal = [], uv = [], color = [], c = new T.Color()
    return {
      put(geometry, tint) {
        const g = geometry.index ? geometry.toNonIndexed() : geometry
        c.set(tint)
        position.push(...g.attributes.position.array)
        normal.push(...g.attributes.normal.array)
        uv.push(...g.attributes.uv.array)
        for (let i = 0; i < g.attributes.position.count; i++) color.push(c.r, c.g, c.b)
      },
      done() {
        const g = new T.BufferGeometry()
        for (const [name, data, n] of /** @type {[string, number[], number][]} */ ([['position', position, 3], ['normal', normal, 3], ['uv', uv, 2], ['color', color, 3]])) g.setAttribute(name, new T.Float32BufferAttribute(data, n))
        return g
      },
    }
  }
  const painted = (roughness, map) => Object.assign(lit(0xffffff, roughness, map), { vertexColors: true })
  const noise = (w, h, value) => {
    const data = new Uint8Array(w*h*4)
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const [v, a = 255] = [value((i + .5)/w, (j + .5)/h)].flat()
      data.set([v, v, v, a], (j*w + i)*4)
    }
    const map = new T.DataTexture(data, w, h)
    map.magFilter = T.LinearFilter
    map.minFilter = T.LinearMipmapLinearFilter
    map.generateMipmaps = true
    map.wrapS = map.wrapT = T.RepeatWrapping
    map.needsUpdate = true
    return map
  }

  // kit.sheet's shader names a variable `cast`, a reserved word in GLSL: it does not compile without this.
  const cloth = options => {
    const piece = sheet(options), m = /** @type {any} */ (piece.material)
    const before = m.onBeforeCompile, key = m.customProgramCacheKey()
    m.onBeforeCompile = (shader, renderer) => {
      before.call(m, shader, renderer)
      shader.fragmentShader = shader.fragmentShader.replace(/\bcast\b(?=[ .]=?)/g, 'castLamp')
    }
    m.customProgramCacheKey = () => key + '-mended'
    return piece
  }

  // Hung cloths of one kind become one draw, each keeping its own colour.
  function stitch(pieces) {
    const geometry = pile(), hang = []
    for (const piece of pieces) {
      piece.updateMatrix()
      const g = piece.geometry.toNonIndexed().applyMatrix4(piece.matrix)
      geometry.put(g, piece.material.color)
      hang.push(...g.attributes.hang.array)
      piece.removeFromParent()
    }
    const all = geometry.done()
    all.setAttribute('hang', new T.Float32BufferAttribute(hang, 1))
    const material = pieces[0].material
    material.color.set(0xffffff)
    material.vertexColors = true
    const whole = new T.Mesh(all, material)
    whole.receiveShadow = true
    return whole
  }

  // ---- The strung bulbs and the CLUB sign (they stand in the town) ----
  dress('relay-club', () => {
    for (const [z, y, x0, x1, sag] of [[7.7, 3.22, 16.8, 23.45, .28], [13.3, 3.45, 16.8, 23.45, .34]]) {
      const at = t => [x0 + (x1 - x0)*t, y - sag*4*t*(1 - t), z + .25*Math.sin(t*Math.PI)]
      for (let i = 0; i < 12; i++) rod('trim', at(i/12), at((i + 1)/12), .008, 0x777060, 4)
      for (let i = 1; i < 13; i++) {
        const [px, py, pz] = at(i/13)
        add('trim', new T.CylinderGeometry(.022, .03, .06, 6).translate(px, py - .04, pz), 0x3a3a34)
        const on = (i*5 + Math.round(z)) % 7 === 0
        glow(ball(.045, px, py - .11, pz, 1), 'relay-club', on ? [1.9, 1.1, .5] : [.05, .03, .015], [3.2, 2.1, 1.1])
      }
    }
    // Battery bulbs beside the passage: most still going, a few dead.
    const x = 20.6, y = 3.0, z = 4.9
    box('planks', x, y, z - .08, 4.15, 1.08, .08, 0x241a14, .012)
    for (const s of [-1, 1]) box('iron', x, y + s*.55, z - .06, 4.25, .06, .1, 0x3a3430, .01)
    for (const s of [-1, 1]) rod('trim', [x + s*1.6, y + .5, z - .08], [x + s*1.35, 3.9, z - .08], .012, 0x777060, 4)
    letters('CLUB', .172, (u, v) => glow(ball(.06, x + u, y + v, z, 1), 'relay-club',
      rand() < .93 ? [1.7, 1.1, .45] : [.1, .06, .025], [3.8, 2.6, 1.2]))
  })

  // ---- The Night Market's stalls, left as they were ----
  const wood = 0x8a6e4e, dark = 0x4a3a2a
  const table = (x, z, len = 1.6) => {
    box('planks', x, .84, z, .72, .06, len, wood, .012)
    for (const s of [-1, 1]) {
      box('planks', x, .42, z + s*(len/2 - .16), .6, .06, .08, dark)
      for (const t of [-1, 1]) rod('planks', [x + t*.3, 0, z + s*(len/2 - .1)], [x - t*.24, .84, z + s*(len/2 - .16)], .03, dark, 5)
    }
    // A cloth thrown half over the end.
    box('tarp', x, .885, z - len*.3, .76, .012, len*.34, 0x5a2418)
    box('tarp', x + (x < 20 ? .37 : -.37), .68, z - len*.3, .012, .42, len*.34, 0x5a2418)
  }
  dress('relay-club', () => {
    for (const [x, z, len] of [[17.15, 12.4, 1.7], [17.1, 9.4, 1.7], [17.2, 6.9, 1.4], [23.0, 13.6, 1.5], [22.95, 11.2, 1.7]]) {
      table(x, z, len)
      // Uprights and the bare ridge of an awning.
      for (const s of [-1, 1]) rod('planks', [x + (x < 20 ? -.3 : .3), 0, z + s*len*.56], [x + (x < 20 ? -.3 : .3), 2.45, z + s*len*.56], .032, dark, 6)
      rod('planks', [x + (x < 20 ? -.3 : .3), 2.42, z - len*.6], [x + (x < 20 ? -.3 : .3), 2.42, z + len*.6], .025, dark, 5)
      // What was for sale: tins, jars, a stack of bowls, bread boxes.
      for (let i = 0; i < 14; i++) {
        const px = x + (rand() - .5)*.55, pz = z + (rand() - .25)*len*.62, kind = rand()
        if (kind < .35) add('iron', new T.CylinderGeometry(.06, .055, .09 + rand()*.13, 10).translate(px, .93, pz), [0x8a8a80, 0x9a5a3a, 0x3a6a5a, 0x8a2a20][i % 4])
        else if (kind < .55) {
          add('trim', new T.CylinderGeometry(.038, .048, .22, 8).translate(px, .98, pz), [0x35603a, 0x6a4a20, 0x2a4a6a][i % 3])
          add('trim', new T.CylinderGeometry(.012, .02, .09, 6).translate(px, 1.13, pz), 0x55504a)
        } else for (let k = 0; k < 3; k++) add('cover', new T.CylinderGeometry(.1, .06, .045, 12, 1, true).translate(px, .9 + k*.035, pz), 0xb8ad98)
      }
      for (let i = 0; i < 2; i++) box('planks', x + (rand() - .5)*.2, .2 + i*.33, z + (i ? -.1 : .15), .5, .3, .5, [wood, 0x6a5238][i], .02)
    }
    // Striped awnings out from the wall, one torn loose at a corner.
    for (const [z, len, y, drop, tint] of /** @type {[number, number, number, number, number][]} */ ([[12.4, 1.9, 2.55, 0, 0x22346a], [9.3, 1.8, 2.45, .3, 0x2a4a5a], [6.9, 1.4, 2.6, 0, 0x22346a]])) {
      for (let i = 0; i < 9; i++) {
        const g = new T.PlaneGeometry(.95, len/9, 6, 1).rotateX(-Math.PI/2), p = g.attributes.position
        for (let k = 0; k < p.count; k++) {
          const u = p.getX(k)/.95 + .5
          p.setY(k, -.34*u - .07*Math.sin(u*Math.PI) - drop*u*i/9)
        }
        g.computeVertexNormals()
        add('tarp', g.translate(17.22, y, z - len/2 + (i + .5)*len/9), i % 2 ? 0x8a8c94 : tint)
        add('tarp', new T.PlaneGeometry(len/9, .16 + .05*(i % 2)).rotateY(Math.PI/2).translate(17.695, y - .43 - drop*i/9, z - len/2 + (i + .5)*len/9), i % 2 ? 0x8a8c94 : tint)
      }
    }
    // What still hangs from the ridges: pans, bundles, a coat somebody did not stop for.
    for (const [x, from, to] of [[16.95, 6.2, 13.4], [23.15, 11.0, 14.4]]) {
      for (let z = from; z < to; z += .34 + rand()*.3) {
        const y = 2.0 - rand()*.3, kind = rand()
        rod('trim', [x, 2.42, z], [x, y, z], .004, 0x6a5a3c, 3)
        if (kind < .4) {
          add('iron', new T.CylinderGeometry(.11 + rand()*.05, .09, .06, 12).rotateZ(Math.PI/2).translate(x, y - .12, z), [0x6a6660, 0x8a5a30][rand()*2 | 0])
          rod('iron', [x, y - .02, z], [x, y - .14, z], .012, 0x4a4540, 4)
        } else for (let k = 0; k < 7; k++) add('cover', new T.IcosahedronGeometry(.04 + rand()*.02, 1).scale(1, 1.3, 1).translate(x + (rand() - .5)*.09, y - .05 - k*.055, z + (rand() - .5)*.09), [0xb8a078, 0x8a3420, 0x7a6a30][(z*3 | 0) % 3])
      }
    }
    // A pot left boiling on its little blue burner.
    add('iron', new T.CylinderGeometry(.13, .14, .07, 14).translate(17.15, .9, 12.9), 0x3a3a3e)
    glow(new T.TorusGeometry(.085, .016, 6, 18).rotateX(Math.PI/2).translate(17.15, .945, 12.9), 'relay-club', [.25, .7, 3], [.25, .7, 3])
    add('iron', new T.CylinderGeometry(.17, .15, .2, 18).translate(17.15, 1.07, 12.9), 0x9a9a96)
    add('trim', new T.TorusGeometry(.17, .014, 6, 20).rotateX(Math.PI/2).translate(17.15, 1.17, 12.9), 0xaaaaa4)
    for (const s of [-1, 1]) box('iron', 17.15, 1.12, 12.9 + s*.2, .04, .03, .09, 0x2a2624, .008)
    // A child's red shoe.
    add('cover', new T.SphereGeometry(.055, 10, 8).scale(2, .8, 1).rotateY(.7).translate(18.15, .045, 12.05), 0xc01418)
    add('cover', new T.SphereGeometry(.05, 10, 8).scale(1, 1.1, 1).translate(18.09, .065, 12.1), 0xa01014)
    add('trim', new T.TorusGeometry(.03, .007, 6, 10).rotateX(Math.PI/2).translate(18.085, .12, 12.105), 0xd8d0c0)
    box('planks', 17.3, .99, 11.95, .14, .2, .34, 0x2a2624, .02)
    glow(new T.BoxGeometry(.006, .03, .14).translate(17.375, 1.03, 11.93), 'relay-club', [.3, 1.1, .7], [.3, 1.1, .7])
    rod('trim', [17.3, 1.09, 11.82], [17.22, 1.55, 11.7], .005, 0x999999, 3)

    // The barrow that went over: where the river starts.
    const tip = new T.Matrix4().makeRotationZ(1.05).premultiply(new T.Matrix4().makeRotationY(.35)).setPosition(21.75, .5, 8.3)
    const part = (key, g, tint) => add(key, g.applyMatrix4(tip), tint)
    part('planks', new T.BoxGeometry(1.05, .07, 1.6), wood)
    for (const s of [-1, 1]) {
      part('planks', new T.BoxGeometry(.07, .26, 1.6).translate(s*.5, .16, 0), dark)
      part('planks', new T.BoxGeometry(1.05, .26, .07).translate(0, .16, s*.78), dark)
      part('planks', new T.BoxGeometry(.06, .06, .75).translate(s*.4, 0, 1.15), wood)
      if (s > 0) continue
      part('iron', new T.TorusGeometry(.42, .035, 6, 24).rotateY(Math.PI/2).translate(s*.6, -.3, -.25), 0x2a2420)
      for (let i = 0; i < 6; i++) part('planks', new T.BoxGeometry(.03, .8, .045).rotateX(i*Math.PI/6).translate(s*.6, -.3, -.25), dark)
    }
    // Crates that went with it, one split.
    for (const [x, y, z, turn, lean] of [[21.6, .17, 9.35, .5, .1], [22.5, .17, 9.3, -.3, 0], [22.5, .49, 9.3, .2, 0], [20.9, .1, 7.2, 1.2, 1.4], [19.55, .17, 2.25, 1.9, .12]]) {
      const m = new T.Matrix4().makeRotationZ(lean).premultiply(new T.Matrix4().makeRotationY(turn)).setPosition(x, y, z)
      for (const s of [-1, 1]) {
        for (let k = 0; k < 3; k++) {
          add('planks', new T.BoxGeometry(.56, .075, .022).translate(0, -.11 + k*.11, s*.2).applyMatrix4(m), 0xa98c6c)
          add('planks', new T.BoxGeometry(.022, .075, .4).translate(s*.27, -.11 + k*.11, 0).applyMatrix4(m), 0x9a7c5c)
        }
        for (const t of [-1, 1]) add('planks', new T.BoxGeometry(.05, .32, .05).translate(s*.26, 0, t*.2).applyMatrix4(m), dark)
      }
    }
    // Dropped: a shopping bag, a shoe, papers trodden into the wet.
    box('tarp', 17.75, .11, 10.3, .34, .2, .22, 0x8a2028, .05)
    for (let i = 0; i < 26; i++) {
      const w = .12 + rand()*.16
      add('cover', new T.PlaneGeometry(w, w*.7).rotateX(-Math.PI/2).rotateY(rand()*6.3).translate(17.4 + rand()*5.2, .006 + rand()*.004, 6 + rand()*9), [0x8a8478, 0x6a6458, 0x9a8a68][i % 3])
    }
    // Canvas roofs, a few, each sagging full of rain, roped to the walls.
    const tarp = (corners, sag, tint) => {
      const g = new T.PlaneGeometry(1, 1, 14, 12), p = g.attributes.position, uv = g.attributes.uv
      const [a, b, c, d] = corners.map(v => new T.Vector3(...v)), v1 = new T.Vector3(), v2 = new T.Vector3()
      for (let i = 0; i < p.count; i++) {
        const u = uv.getX(i), v = uv.getY(i)
        v1.lerpVectors(a, b, u); v2.lerpVectors(d, c, u); v1.lerp(v2, v)
        const belly = Math.sin(Math.PI*u)*Math.sin(Math.PI*v)
        // Deep in the middle, scalloped between the ties, creased from the folding.
        v1.y -= sag*belly**.8 + .09*Math.abs(Math.sin(u*Math.PI*3))*(v < .02 || v > .98 ? 1 : 0) + .035*Math.sin(u*17 + v*5)*Math.sin(v*13 - u*4) + .03*Math.sin((u + v)*29)*belly
        p.setXYZ(i, v1.x, v1.y, v1.z)
      }
      g.computeVertexNormals()
      add('tarp', g, tint)
      for (const [from, to] of [[a, 0], [b, 1], [c, 1], [d, 0]]) rod('trim', from.toArray(), [to ? 23.5 : 16.75, from.y + .35, from.z], .009, 0x8a7a5a, 4)
    }
    tarp([[16.9, 3.62, 11.9], [19.0, 3.25, 11.7], [18.8, 3.05, 10.1], [16.9, 3.5, 9.9]], .2, 0x1a2a66)
    tarp([[20.6, 3.5, 10.0], [23.3, 3.68, 10.1], [23.3, 3.5, 8.0], [20.9, 3.05, 8.3]], .24, 0x2450b8)
    // Their posts in the lane's edges.
    for (const [x, y, z] of [[19.0, 3.3, 11.7], [20.6, 3.55, 10.0]]) rod('iron', [x, 3.75, z], [x, y - .02, z], .014, 0x5c5850, 4)
  })

  dress('relay-club', () => {
    // Two more stalls along the yard wall past the sign, one against the sign's own wall.
    for (const [x, z, len] of [[17.8, .72, 1.5], [15.3, .72, 1.6], [19.3, 3.08, 1.3]]) {
      const back = z < 2 ? -.28 : .28
      box('planks', x, .84, z, len, .06, .68, wood, .012)
      for (const s of [-1, 1]) {
        for (const t of [-1, 1]) rod('planks', [x + s*(len/2 - .1), 0, z + t*.28], [x + s*(len/2 - .16), .84, z - t*.22], .03, dark, 5)
        rod('planks', [x + s*len*.55, 0, z + back], [x + s*len*.55, 2.5, z + back], .032, dark, 6)
      }
      rod('planks', [x - len*.6, 2.48, z + back], [x + len*.6, 2.48, z + back], .025, dark, 5)
      box('tarp', x + len*.25, .882, z, len*.4, .012, .72, 0x1e3a78)
      box('tarp', x + len*.25, .66, z + (z < 2 ? .35 : -.35), len*.4, .44, .012, 0x1e3a78)
      for (let i = 0; i < 13; i++) {
        const px = x + (rand() - .65)*len*.62, pz = z + (rand() - .5)*.5, kind = rand()
        if (kind < .4) add('iron', new T.CylinderGeometry(.065, .06, .09 + rand()*.15, 10).translate(px, .93, pz), [0x8a8a80, 0x9a5a3a, 0x3a6a5a, 0x8a2a20][i % 4])
        else add('trim', new T.CylinderGeometry(.036, .048, .24, 8).translate(px, .99, pz), [0x35603a, 0x6a4a20, 0x2a4a6a][i % 3])
      }
      box('planks', x - len*.2, .2, z, .55, .36, .44, wood, .02)
    }
    // Their lanterns: one over a stall, one hung in the arcade's mouth.
    for (const [x, y, z, top] of [[17.7, 2.15, .95, 2.48], [8.3, 2.95, 1.0, 4.1]]) {
      rod('trim', [x, top, z], [x, y + .16, z], .006, 0x777060, 3)
      add('trim', new T.ConeGeometry(.14, .1, 10).translate(x, y + .14, z), 0x5a4a30)
      add('trim', new T.CylinderGeometry(.09, .09, .04, 10).translate(x, y - .14, z), 0x5a4a30)
      glow(new T.CylinderGeometry(.065, .075, .21, 10).translate(x, y, z), 'relay-club', [3, 1.7, .6], [3.4, 2.1, 1])
    }
    for (const [corners, tint] of /** @type {[number[][], number][]} */ ([
      [[[13.9, 3.6, 4.4], [17.2, 3.3, 4.0], [17.0, 3.1, .4], [14.2, 3.7, .4]], 0x2244a8]])) {
      const g = new T.PlaneGeometry(1, 1, 12, 12), p = g.attributes.position, uv = g.attributes.uv
      const [a, b, c, d] = corners.map(v => new T.Vector3(...v)), v1 = new T.Vector3(), v2 = new T.Vector3()
      for (let i = 0; i < p.count; i++) {
        const u = uv.getX(i), v = uv.getY(i)
        v1.lerpVectors(a, b, u); v2.lerpVectors(d, c, u); v1.lerp(v2, v)
        const belly = Math.sin(Math.PI*u)*Math.sin(Math.PI*v)
        v1.y -= .24*belly**.8 + .035*Math.sin(u*17 + v*5)*Math.sin(v*13 - u*4)
        p.setXYZ(i, v1.x, v1.y, v1.z)
      }
      g.computeVertexNormals()
      add('tarp', g, tint)
      for (const v of [a, b, c, d]) rod('iron', [v.x, v.y, v.z], [v.x, v.y + .5, v.z + (v.z > 2 ? .2 : -.2)], .009, 0x8a7a5a, 4)
    }
  })

  // The wall under the sign: a shut kiosk front, bills over bills, crates waiting for morning.
  dress('relay-club', () => {
    for (let i = 0; i < 26; i++) box('planks', 19.0 + i*.19, 1.22, 4.84, .17, 2.1, .03 + rand()*.02, [0x2a3a34, 0x243230, 0x33402e][i % 3], .008)
    for (const y of [.34, 1.9]) box('iron', 21.4, y, 4.89, 4.95, .09, .04, 0x3a3430, .01)
    for (let i = 0; i < 34; i++) {
      const w = .2 + rand()*.3, h = .28 + rand()*.4, x = 19.2 + rand()*4.4, y = .65 + rand()*1.3
      add('cover', new T.PlaneGeometry(w, h).rotateZ((rand() - .5)*.16).translate(x, y, 4.877 + i*.0004), [0x8a7a5a, 0x7a3424, 0x2c4a6a, 0x9a8e74, 0x3a3428, 0xa8641c][i % 6])
    }
    for (const [x, y] of [[19.3, .2], [19.95, .2], [19.5, .6], [22.7, .2], [23.0, .6], [23.25, .2]]) {
      box('planks', x, y, 5.1, .55, .37, .4, [0x8a6a48, 0x6a5038][rand()*2 | 0], .02)
      for (const s of [-1, 1]) box('planks', x + s*.2, y, 5.31, .06, .39, .02, 0x4a3624)
    }
  })

  // The shutter's painted lock notice is a match's business: canvas hangs over it on this night.
  const drapes = []
  for (const [z, w, h, colour] of [[11.95, .95, 2.2, 0x10182c], [10.95, 1.15, 2.75, 0x101c48], [9.85, .9, 2.35, 0x16141c], [8.85, 1.05, 2.9, 0x14203c], [7.95, .7, 2.0, 0x121830]]) {
    drapes.push(cloth({ at: [23.14, 3.62, z], width: w, height: h, yaw: -Math.PI/2, colour, sway: .045, folds: .08, sag: .12, through: .18 }))
  }
  for (const [z, w, h, colour] of [[11.1, .8, 1.9, 0x141c3a], [10.2, .7, 1.5, 0x1c1a22], [8.15, .95, 2.3, 0x0e1430], [5.9, .9, 1.7, 0x161a2c]]) {
    drapes.push(cloth({ at: [16.97, 3.0 + (z % 1)*.4, z], width: w, height: h, yaw: Math.PI/2, colour, sway: .04, folds: .075, sag: .12, through: .1 }))
  }
  stall.add(stitch(drapes))

  // ---- The river of tangerines ----
  // Wet and dark until your light comes near or a throw runs over them; then each one glows, and stays.
  const feet = { value: new T.Vector2(0, 999) }
  const river = (() => {
    const base = new T.SphereGeometry(1, 8, 6), bp = base.attributes.position, bi = base.index.array, V = bp.count
    const position = [], normal = [], uv = [], colour = [], home = [], index = [], fruit = []
    const c = new T.Color(), v = new T.Vector3(), turn = new T.Euler()
    const put = (x, y, z, r0) => {
      const from = fruit.length*V
      // Each fruit its own size (0.8 to 1.2), lifted so it still sits where it was put.
      const r = r0*(.8 + .4*rand())
      y += (r - r0)*.88
      // Its own tone: a few darker, the rest deeper or paler, some yellower, some redder.
      c.set([0xd8690c, 0xe2740e, 0xc85a08, 0xcc6410, 0xd88a18][rand()*5 | 0])
      c.multiplyScalar(rand() < .15 ? .72 : .9 + .2*rand())
      c.g *= .9 + .25*rand()
      // Its own glow when lit: a quarter more or less than the next.
      const gain = .875 + .25*rand()
      turn.set(rand()*3, rand()*6, 0)
      const squat = .86 + rand()*.1
      for (let i = 0; i < V; i++) {
        v.fromBufferAttribute(bp, i).applyEuler(turn)
        position.push(x + v.x*r, y + v.y*r*squat, z + v.z*r)
        normal.push(v.x, v.y, v.z)
        uv.push(base.attributes.uv.getX(i), base.attributes.uv.getY(i))
        colour.push(c.r, c.g, c.b)
        home.push(x, z)
      }
      for (const i of bi) index.push(from + i)
      // The stretch nearest the barrow is awake from the start: the first thing to look at.
      const awake = Math.hypot(x - 21.2, z - 8.6) < 1.55 ? 1 : 0
      fruit.push({ x, y, z, r, gain, awake, glow: awake, shown: -1 })
    }
    const clear = (x, z) => Math.hypot(x - 18.5, z - 5.5) > .8 && Math.hypot(x - 21.9, z - 6.1) > .8
    const taken = []
    const room = (x, z, r, tight) => {
      if (!clear(x, z) || taken.some(([a, b, k]) => (a - x)**2 + (b - z)**2 < (k + r)**2*tight)) return false
      taken.push([x, z, r])
      return true
    }
    // From the barrow's mouth, narrow and deep, meandering out to three metres at your feet.
    const bed = t => [21.15 - 2.6*Math.min(1, t*1.25) + .55*Math.sin(t*8), 8.3 + 6.9*t, .28 + 1.2*t**1.2]
    for (let i = 0, n = 0; n < 640 && i < 9000; i++) {
      const t = rand()**.95, [cx, cz, wide] = bed(t)
      const across = (rand() + rand() + rand() - 1.5)/1.5
      const x = Math.min(22.3, cx + across*wide*1.3), z = cz + (rand() - .5)*.5
      const r = .062 + rand()*.028
      if (!room(x, z, r, .7)) continue
      n++
      put(x, r*.88, z, r)
      if (t < .3 && Math.abs(across) < .4 && rand() < .6) put(x + .05, Math.min(.16, r*2.2), z + .02, r)
    }
    // Strays that rolled on alone.
    for (let i = 0; i < 70; i++) {
      const x = 17.4 + rand()*4.8, z = 7.5 + rand()*8
      if (room(x, z, .08, 1)) put(x, .068, z, .066 + rand()*.015)
    }
    // A second spill from a burst crate runs on to the next stop.
    for (let i = 0, n = 0; n < 190 && i < 3000; i++) {
      const t = rand()**1.5, x = 19.4 - 9.4*t + (rand() - .5)*.3, z = 2.0 - .2*t + .28*Math.sin(t*14) + (rand() - .5)*(.3 + t*.7)
      if (!room(x, z, .075, .75)) continue
      n++
      put(x, .068, z, .066 + rand()*.02)
    }
    // Some still in the crates.
    for (const [x, y, z] of [[21.6, .34, 9.35], [22.5, .66, 9.3], [19.55, .34, 2.25]]) for (let i = 0; i < 9; i++) put(x + (i % 3 - 1)*.15, y + (i === 4 ? .07 : 0), z + ((i/3 | 0) - 1)*.12, .072)

    // Heaped on the stalls, as they were set out that evening.
    for (const [x, z] of [[17.05, 9.0], [17.2, 9.8], [23.0, 11.4], [19.0, 3.05], [19.55, 3.1], [17.4, .72], [15.0, .72], [23.0, 13.3]]) {
      for (const [n, y, wide] of [[9, .93, .12], [4, 1.04, .06], [1, 1.13, 0]]) for (let i = 0; i < n; i++) {
        const a = i*Math.PI*2/Math.max(1, n - 1), far = i === n - 1 ? 0 : wide
        put(x + Math.cos(a)*far, y, z + Math.sin(a)*far, .06 + rand()*.012)
      }
    }

    const g = new T.BufferGeometry()
    for (const [name, data, n] of /** @type {[string, number[], number][]} */ ([['position', position, 3], ['normal', normal, 3], ['uv', uv, 2], ['color', colour, 3], ['home', home, 2]])) g.setAttribute(name, new T.Float32BufferAttribute(data, n))
    g.setAttribute('wake', new T.BufferAttribute(new Float32Array(fruit.length*V), 1))
    // Per fruit: its glow gain, and how much it sits against others (touching fruit are darker there).
    const shade = new Float32Array(fruit.length*V*2)
    fruit.forEach((f, i) => {
      let touch = 0
      for (const o of fruit) if (o !== f && (f.x - o.x)**2 + (f.y - o.y)**2 + (f.z - o.z)**2 < (f.r + o.r)**2*1.2) touch++
      for (let k = 0; k < V; k++) { shade[(i*V + k)*2] = f.gain; shade[(i*V + k)*2 + 1] = Math.min(1, touch/3) }
    })
    g.setAttribute('fruitShade', new T.BufferAttribute(shade, 2))
    g.setIndex(index)
    const peel = noise(128, 128, () => 226 + 29*rand() - (rand() < .08 ? 30 : 0))
    peel.repeat.set(3, 2)
    const material = painted(.42, peel)
    const before = material.onBeforeCompile, key = material.customProgramCacheKey()
    material.onBeforeCompile = (shader, renderer) => {
      before.call(material, shader, renderer)
      shader.uniforms.fruitFeet = feet
      // Fruit parts round your feet and drifts back behind you.
      shader.vertexShader = 'attribute vec2 home; attribute float wake; attribute vec2 fruitShade; uniform vec2 fruitFeet; varying float vWake, vUp, vStem, vGain, vContact;\n' + shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        vec2 away = home - fruitFeet;
        float near = length(away);
        transformed.xz += away / max(near, .001) * .35 * (1. - smoothstep(.3, 1., near)) * step(position.y, .5);
        vWake = wake; vUp = normal.y; vStem = uv.y; vGain = fruitShade.x; vContact = fruitShade.y;`)
      // Lit from inside: brightest through the top, a darker dimpled underside.
      shader.fragmentShader = 'varying float vWake, vUp, vStem, vGain, vContact;\n' + shader.fragmentShader.replace('#include <opaque_fragment>', `
        float dimple = .9 + .2*grimeNoise(vec2(lampPos.x + lampPos.y, lampPos.z - lampPos.y)*95.);
        float thick = .25 + .75*pow(clamp(dot(normal, normalize(vViewPosition)), 0., 1.), 1.5);
        outgoingLight += vec3(1., .11, .001) * vWake * vGain * dimple*dimple * thick * (.16 + .78*smoothstep(-.6, .9, vUp));
        // asleep it is still orange under a blue sky, not brown
        outgoingLight += vec3(.075, .019, 0.) * (1. - vWake) * dimple * (.4 + thick*.6);
        // the stalk's scar
        outgoingLight *= 1. - .55*smoothstep(.93, .98, vStem);
        // darker towards the underside and where the fruit touches others
        float under = smoothstep(.2, -.8, vUp);
        outgoingLight *= 1. - .52*under - .42*vContact*(.35 + .65*under);
        #include <opaque_fragment>`)
    }
    material.customProgramCacheKey = () => key + '-fruit'
    const whole = mesh(stall, g, material)
    keep.push(whole)
    whole.frustumCulled = false
    whole.name = 'tangerines'

    // Weight: each one that lies on the stones or on a stall has its own dark under it.
    {
      const soles = pile()
      for (const f of fruit) {
        const ground = f.y < .1, stallTop = Math.abs(f.y - .93) < .035
        if (!ground && !stallTop) continue
        soles.put(new T.PlaneGeometry(f.r*4.2, f.r*4.2).rotateX(-Math.PI/2).translate(f.x, ground ? .016 + Math.abs(f.x*7.3 % 1)*.002 : f.y - f.r*.8, f.z), 0x000000)
      }
      // Dark right up to where it touches, gone a fruit's width out.
      const dot = new Uint8Array(64*64*4)
      for (let i = 0; i < 64*64; i++) dot[i*4 + 3] = 255*Math.min(1, Math.max(0, 1 - Math.hypot(i % 64 - 31.5, (i >> 6) - 31.5)/32)*1.9)**1.4
      const contact = new T.DataTexture(dot, 64, 64)
      contact.magFilter = contact.minFilter = T.LinearFilter
      contact.needsUpdate = true
      const under = card({ at: [0, 0, 0], colour: 0x000000, map: contact, alpha: .86 })
      ;/** @type {any} */ (under.material).fog = false
      ;/** @type {any} */ (under.material).side = T.FrontSide
      under.geometry.dispose()
      under.geometry = soles.done()
      under.frustumCulled = false
      under.renderOrder = 1
      stall.add(under)
    }

    // The light woken fruit gives the stones, pooled by where it lies.
    const cells = new Map()
    for (const f of fruit) {
      if (f.y > .2) continue
      const k = Math.round(f.x/.55) + ',' + Math.round(f.z/.55)
      if (!cells.has(k)) cells.set(k, [])
      cells.get(k).push(f)
    }
    const pools = [...cells.values()]
    const quads = pile()
    for (const list of pools) {
      const x = list.reduce((n, f) => n + f.x, 0)/list.length, z = list.reduce((n, f) => n + f.z, 0)/list.length
      quads.put(new T.PlaneGeometry(1.35, 1.35).rotateX(-Math.PI/2).translate(x, .014, z), 0x000000)
    }
    const spill = card({ at: [0, 0, 0], colour: [1, 1, 1], additive: true })
    spill.geometry.dispose()
    spill.geometry = quads.done()
    const spillMaterial = /** @type {any} */ (spill.material)
    spillMaterial.vertexColors = true
    spillMaterial.fog = false
    spill.frustumCulled = false
    stall.add(spill)

    const wake = g.attributes.wake, glowing = spill.geometry.attributes.color
    const spread = spill.geometry.attributes.position, whole6 = spread.array.slice()
    // A throw starts a wave that runs down the river on its own.
    const wave = { x: 0, z: 0, r: 99 }
    let last = 0
    return {
      reset() { wave.r = 99; for (const f of fruit) { f.awake = Math.hypot(f.x - 21.2, f.z - 8.6) < 1.55 ? 1 : 0; f.glow = f.awake } },
      frame(dt, state) {
        const eye = state.eye, k = state.burst.k, at = state.burst.at
        if (k > .2 && k > last + .1) Object.assign(wave, { x: at.x, z: at.z, r: 0 })
        last = k
        if (wave.r < 10) wave.r = Math.max(wave.r + 11*dt, Math.min(9, state.burst.front))
        const reach = wave.r < 10 ? Math.min(10, wave.r) : 0
        if (eye) feet.value.set(eye.x, eye.z)
        let changed = false
        for (let i = 0; i < fruit.length; i++) {
          const f = fruit[i]
          if (!f.awake && (state.woken || eye && (f.x - eye.x)**2 + (f.z - eye.z)**2 < 15 || (f.x - wave.x)**2 + (f.z - wave.z)**2 < reach*reach)) f.awake = 1
          f.glow += (f.awake - f.glow)*Math.min(1, dt*3.5)
          if (Math.abs(f.glow - f.shown) < .02) continue
          f.shown = f.glow
          wake.array.fill(f.glow, i*V, (i + 1)*V)
          changed = true
        }
        if (!changed) return
        wake.needsUpdate = true
        pools.forEach((list, i) => {
          const lit = list.reduce((n, f) => n + f.glow, 0)*.06
          const n = Math.min(.26, lit)
          for (let q = 0; q < 6; q++) glowing.setXYZ(i*6 + q, n, n*.14, n*.006)
          // A pool with no light adds nothing: folded to a point, so no pixels are blended for it.
          if (n) spread.array.set(whole6.subarray(i*18, i*18 + 18), i*18)
          else spread.array.fill(0, i*18, i*18 + 18)
        })
        glowing.needsUpdate = spread.needsUpdate = true
      },
    }
  })()

  // Where the torn tarps pour.
  const falls = [[16.95, 3.45, 9.95], [20.95, 3.04, 8.3]]

  // ---- Hard rain: rings opening in the wet all down the lane ----
  const rings = card({ at: [0, 0, 0], colour: [1, 1, 1], map: noise(64, 64, (u, v) => [255, 255*Math.max(0, 1 - Math.abs(Math.hypot(u - .5, v - .5)*2 - .82)*7)]), additive: true })
  const drops = Array.from({ length: 70 }, () => ({ x: 17 + rand()*6, z: 4.8 + rand()*11, phase: rand(), rate: 1.1 + rand() }))
  // Where the tarps pour, the rings come thick and wide.
  for (const [x, , z] of falls) for (let i = 0; i < 4; i++) drops.push({ x, z, phase: i/4, rate: 2.2 })
  {
    const quads = pile()
    for (let i = 0; i < drops.length; i++) quads.put(new T.PlaneGeometry(1, 1).rotateX(-Math.PI/2), 0x000000)
    rings.geometry.dispose()
    rings.geometry = quads.done()
    const m = /** @type {any} */ (rings.material)
    m.vertexColors = true
    m.fog = false
    rings.frustumCulled = false
    stall.add(rings)
  }
  const unit = [[-.5, .5], [.5, .5], [-.5, -.5], [.5, .5], [.5, -.5], [-.5, -.5]]
  function patter(time) {
    const p = rings.geometry.attributes.position, c = rings.geometry.attributes.color
    drops.forEach((d, i) => {
      const t = (time*d.rate + d.phase) % 1, s = .04 + .24*t, k = .11*(1 - t)*(1 - t)
      unit.forEach(([u, v], j) => { p.setXYZ(i*6 + j, d.x + u*s, .016, d.z + v*s); c.setXYZ(i*6 + j, k*.55, k*.7, k*1.4) })
    })
    p.needsUpdate = c.needsUpdate = true
  }
  patter(0)

  // ---- What they were doing: a wheel still turning, an umbrella rocking ----
  const tipped = new T.Quaternion().setFromEuler(new T.Euler(0, .35, 1.05, 'YXZ'))
  const wheel = (() => {
    const parts = pile()
    parts.put(new T.TorusGeometry(.42, .038, 8, 28).rotateY(Math.PI/2), 0x2a2420)
    for (let i = 0; i < 6; i++) parts.put(new T.BoxGeometry(.03, .8, .045).rotateX(i*Math.PI/6), 0x6a5238)
    parts.put(new T.CylinderGeometry(.06, .06, .14, 10).rotateZ(Math.PI/2), 0x4a4540)
    const o = mesh(stall, parts.done(), painted(.6))
    o.position.set(.6, -.3, -.25).applyQuaternion(tipped).add(new T.Vector3(21.75, .5, 8.3))
    return o
  })()
  const umbrella = (() => {
    const parts = pile()
    for (let i = 0; i < 8; i++) parts.put(new T.ConeGeometry(.45, .26, 3, 1, true, i*Math.PI/4, Math.PI/4).translate(0, .12, 0), i % 2 ? 0x50546a : 0x141c48)
    parts.put(new T.CylinderGeometry(.008, .008, .72, 6).translate(0, -.14, 0), 0x8a8a90)
    parts.put(new T.TorusGeometry(.04, .012, 6, 10, Math.PI).rotateZ(Math.PI).translate(.04, -.5, 0), 0x3a2414)
    const m = painted(.3)
    m.side = T.DoubleSide
    const o = mesh(stall, parts.done(), m)
    o.position.set(22.15, .46, 11.9)
    return o
  })()
  const spin = new T.Quaternion(), axle = new T.Vector3(1, 0, 0)

  // ---- Water off the tarps ----
  const streaks = noise(16, 128, (u, v) => {
    const edge = Math.max(0, 1 - Math.abs(u - .5)*2)
    const run = .5 + .5*Math.sin(v*Math.PI*14 + Math.floor(u*5)*2.4)
    return [255, 255*edge*run**10]
  })
  const water = pile()
  for (const [x, y, z] of falls) for (const turn of [0, Math.PI/2]) water.put(new T.PlaneGeometry(.04, y).rotateY(turn).translate(x, y/2, z), 0xffffff)
  {
    const piece = card({ at: [0, 0, 0], colour: [.07, .1, .2], map: streaks, additive: true })
    piece.geometry.dispose()
    piece.geometry = water.done()
    piece.geometry.deleteAttribute('color')
    stall.add(piece)
  }

  // The band on the forecourt (plays/band.js): its players, lanterns, dancers and the doors behind them.
  const band = buildBand(T, dance, lit)
  /** @type {any[]} */
  const leaves = []

  // ---- The club's front, behind the man ----
  const front = pile()
  let timber
  {
    const grain = noise(64, 256, (u, v) => 150 + 60*rand() + 40*Math.sin(u*Math.PI*14 + Math.sin(v*5)*2))
    const slab = (x, y, z, w, h, d, tint) => front.put(new T.BoxGeometry(w, h, d).translate(x, y, z), tint)
    // Posts and lintel of the doorway, black paint gone at the corners.
    for (const x of [29.55, 32.75]) slab(x, 1.75, 6.95, .34, 3.5, .4, 0x2a2026)
    slab(31.15, 3.38, 6.95, 3.55, .55, .45, 0x241a20)
    slab(31.15, 3.7, 6.85, 3.8, .09, .7, 0x3a2a30)
    // Both leaves swung out, panelled, with brass rails.
    // (each on its hinge, ajar until the band plays)
    for (const [hinge, side] of [[29.72, 1], [32.58, -1]]) {
      const panels = pile()
      const leaf = (x, y, z, w, h, d, tint) => panels.put(new T.BoxGeometry(w, h, d).translate(side*x, y, z), tint)
      leaf(.66, 1.52, 0, 1.3, 3.0, .08, 0x3a1218)
      for (const [y, h] of [[.55, .7], [1.62, 1.05], [2.62, .55]]) leaf(.66, y, -.05, 1.0, h, .03, 0x4a1a20)
      leaf(.66, 1.05, -.085, 1.14, .05, .05, 0x9a7a3a)
      leaf(1.18, 1.4, -.09, .05, .4, .06, 0x9a7a3a)
      const door = mesh(dance, panels.done(), painted(.55, /** @type {any} */ (grain)))
      door.position.set(hinge, 0, 6.8)
      door.rotation.y = side*.14
      leaves.push([door, side])
    }
    // Speaker stacks either side, cones and dust caps and corner irons. (Against the front: the band plays before it.)
    for (const x of [29.15, 33.15]) {
      const z = 6.35
      for (const [y, h, r] of [[.6, 1.2, .38], [1.62, .82, .26]]) {
        slab(x, y, z, 1.0, h - .03, .68, 0x1c181c)
        for (const s of [-1, 1]) for (const t of [-1, 1]) slab(x + s*.48, y + t*(h/2 - .06), z - .34, .08, .09, .06, 0x6a6660)
        front.put(new T.TorusGeometry(r, .035, 8, 28).translate(x, y, z - .35), 0x3a343a)
        front.put(new T.ConeGeometry(r - .02, .12, 28, 1, true).rotateX(Math.PI/2).translate(x, y, z - .29), 0x141014)
        front.put(new T.SphereGeometry(r*.28, 14, 8, 0, Math.PI*2, 0, Math.PI/2).rotateX(-Math.PI/2).translate(x, y, z - .3), 0x2a262a)
      }
      slab(x, 2.18, z, .44, .26, .34, 0x1c181c)
    }
    // A velvet rope on brass posts, one post down, and what broke when they ran.
    for (const x of [29.45, 30.4]) {
      front.put(new T.CylinderGeometry(.025, .025, 1.0, 10).translate(x, .5, 1.2), 0xb8903a)
      front.put(new T.SphereGeometry(.055, 10, 8).translate(x, 1.03, 1.2), 0xc8a048)
      front.put(new T.CylinderGeometry(.16, .18, .05, 16).translate(x, .025, 1.2), 0xa8802a)
    }
    front.put(new T.TubeGeometry(new T.CatmullRomCurve3([new T.Vector3(29.45, .98, 1.2), new T.Vector3(29.92, .62, 1.2), new T.Vector3(30.4, .98, 1.2)]), 20, .035, 8), 0x8a1424)
    front.put(new T.CylinderGeometry(.025, .025, 1.0, 10).rotateZ(1.52).rotateY(.6).translate(33.0, .06, 2.0), 0xb8903a)
    front.put(new T.CylinderGeometry(.16, .18, .05, 16).rotateZ(1.52).rotateY(.6).translate(33.45, .17, 1.7), 0xa8802a)
    for (let i = 0; i < 90; i++) {
      const x = 29.8 + rand()*3.4, z = -.6 + rand()*4.6
      front.put(new T.TetrahedronGeometry(.012 + rand()*rand()*.05).scale(1, .2, 1).rotateY(rand()*6).translate(x, .01, z), [0x7a9a8a, 0x8a6a30, 0x9aa0a8][i % 3])
    }
    for (const [x, z, a] of [[30.2, 1.2, .4], [33.1, .4, 2.1], [31.4, -.9, 1.1]]) {
      front.put(new T.CylinderGeometry(.04, .046, .22, 10).rotateZ(Math.PI/2).rotateY(a).translate(x, .045, z), 0x2a5a30)
      front.put(new T.CylinderGeometry(.014, .02, .09, 8).rotateZ(Math.PI/2).rotateY(a).translate(x + Math.cos(a)*.15, .03, z - Math.sin(a)*.15), 0x2a5a30)
    }
    // Torn bills on the posts.
    for (let i = 0; i < 14; i++) slab((i % 2 ? 29.55 : 32.75) + (rand() - .5)*.1, .7 + rand()*2, 6.74, .16 + rand()*.1, .2 + rand()*.18, .006, [0x8a7a60, 0x9a4a3a, 0x3a5a7a, 0xa89a80][i % 4])
    // RELAY CLUB, painted on a board: paint, not light.
    slab(31.15, 3.4, 6.68, 3.3, .42, .04, 0x140e10)
    const dot = (text, x) => letters(text, .058, (u, v) => slab(x - u, 3.4 + v, 6.65, .054, .056, .012, rand() < .12 ? 0x6a5a40 : 0xc8ae78))
    dot('RELAY', 31.98)
    dot('CLUB', 30.3)
    timber = grain
    // Dark red inside: a heavy curtain the red lamp shows through.
    const curtain = cloth({ at: [31.15, 3.15, 7.55], width: 3.2, height: 3.15, yaw: Math.PI, colour: 0x6a0c18, folds: .14, sway: .02, sag: .01, through: .8 })
    dance.add(curtain)
    band.doors(leaves, curtain)
  }

  // ---- The mirror ball ----
  const centre = new T.Vector3(31.2, 4.0, 5.6), R = .62
  const facets = []
  {
    for (let y = centre.y + R + .03, i = 0; y < 6.4; y += .07, i++) front.put(new T.TorusGeometry(.035, .008, 5, 8).rotateY(i % 2 ? Math.PI/2 : 0).scale(1, 1.3, 1).translate(centre.x, y, centre.z), 0x8a8a90)
    front.put(new T.CylinderGeometry(.09, .09, .12, 12).translate(centre.x, centre.y + R + .02, centre.z), 0x6a6a70)
    front.put(new T.SphereGeometry(R*.975, 24, 16).translate(centre.x, centre.y, centre.z), 0x14121a)
    keep.push(mesh(dance, front.done(), painted(.55, /** @type {any} */ (timber)), true))
  }
  const mirror = card({ at: [0, 0, 0] }), mirrorMaterial = /** @type {any} */ (mirror.material)
  {
    // Square tiles in rings, as a real one is made.
    const p = []
    const rows = 22
    for (let j = 1; j < rows - 1; j++) {
      const a0 = j/rows*Math.PI, a1 = (j + .9)/rows*Math.PI
      const n = Math.max(6, Math.round(rows*2*Math.sin((a0 + a1)/2)))
      for (let i = 0; i < n; i++) {
        const b0 = i/n*Math.PI*2 + j, b1 = (i + .9)/n*Math.PI*2 + j
        const at = (a, b) => [R*Math.sin(a)*Math.cos(b), R*Math.cos(a), R*Math.sin(a)*Math.sin(b)]
        const q = [at(a0, b0), at(a1, b0), at(a1, b1), at(a0, b1)]
        p.push(...q[0], ...q[2], ...q[1], ...q[0], ...q[3], ...q[2])
        const am = (a0 + a1)/2 + (rand() - .5)*.12, bm = (b0 + b1)/2 + (rand() - .5)*.12
        facets.push({ n: new T.Vector3(Math.sin(am)*Math.cos(bm), Math.cos(am), Math.sin(am)*Math.sin(bm)), lost: rand() < .03 })
      }
    }
    mirror.geometry.dispose()
    mirror.geometry = new T.BufferGeometry()
    mirror.geometry.setAttribute('position', new T.Float32BufferAttribute(p, 3))
    mirror.geometry.setAttribute('uv', new T.BufferAttribute(new Float32Array(p.length/3*2), 2))
    mirror.geometry.setAttribute('color', new T.BufferAttribute(new Float32Array(p.length), 3))
    mirrorMaterial.map = null
    mirrorMaterial.vertexColors = true
    mirrorMaterial.transparent = false
    mirrorMaterial.depthWrite = true
    mirror.position.copy(centre)
    mirror.name = 'mirror ball'
    dance.add(mirror)
  }

  // Its spots: where rays from the ball land on the yard, worked out every frame. One draw. Only on the ground: the
  // boxes below only stand in the way, they are not the walls themselves, and a spot drawn on one hung in the air.
  const DOTS = 340
  const solids = [
    // ground, the walls each side, the doorway and curtain, the deck overhead and its panels, the speakers
    [20, -1, -20, 40, 0, 22],
    [33, 0, 4, 36, 4.8, 15], [23.5, 0, 7, 29, 5.85, 18.5], [26.35, 0, 5, 29, 1.24, 7],
    [29.35, 0, 6.75, 29.75, 3.6, 7.15], [32.55, 0, 6.75, 33, 3.6, 7.15], [29.4, 3.1, 6.7, 32.9, 3.68, 7.15], [29.5, 0, 7.45, 32.8, 3.2, 7.65],
    [28.65, 0, 6.0, 29.65, 2.3, 6.7], [32.65, 0, 6.0, 33.65, 2.3, 6.7],
    [30.05, 2.55, -10.9, 36, 2.73, -2.75], [26.4, 2.55, -6, 30.05, 2.73, -2.75],
    [31.85, 0, -10.85, 36, 2.55, -9.4], [29.2, 0, -2, 30, 4.85, .3], [29.2, 0, -18.25, 30, 4.85, -6.25],
    [36, 0, -37, 37, 1.25, 37], [14, 4.85, -18.25, 30, 5.5, .3],
    // the stair up the east side
    [33.9, 0, -2.9, 36, 2.9, 1.3],
    // the far end of the yard, so spots that leave it still land somewhere
    [28, 0, 18.5, 37, 9, 19.5],
  ]
  const spotMap = noise(64, 64, (u, v) => [255, 255*Math.max(0, 1 - Math.hypot(u*2 - 1, v*2 - 1))**1.5])
  spotMap.wrapS = spotMap.wrapT = T.ClampToEdgeWrapping
  spotMap.generateMipmaps = false
  spotMap.minFilter = T.LinearFilter
  const spots = card({ at: [0, 0, 0], colour: [1, 1, 1], map: spotMap, additive: true })
  const quads = DOTS
  const sp = new Float32Array(quads*12), sc = new Float32Array(quads*12), su = new Float32Array(quads*8), index = []
  for (let i = 0; i < quads; i++) {
    su.set([0, 0, 1, 0, 1, 1, 0, 1], i*8)
    const o = i*4
    index.push(o, o + 1, o + 2, o, o + 2, o + 3)
  }
  spots.geometry.dispose()
  spots.geometry = new T.BufferGeometry()
  spots.geometry.setIndex(index)
  spots.geometry.setAttribute('position', new T.BufferAttribute(sp, 3))
  spots.geometry.setAttribute('uv', new T.BufferAttribute(su, 2))
  spots.geometry.setAttribute('color', new T.BufferAttribute(sc, 3))
  const spotsMaterial = /** @type {any} */ (spots.material)
  spotsMaterial.vertexColors = true
  spotsMaterial.fog = false
  spotsMaterial.polygonOffset = true
  spotsMaterial.polygonOffsetFactor = -2
  spots.frustumCulled = false
  spots.name = 'mirror spots'
  dance.add(spots)
  const rays = Array.from({ length: DOTS }, (_, i) => {
    // Spread evenly, but more below than above: that is where there is something to fall on.
    const y = 1 - 2*(i + .5)/DOTS, down = y > .3 ? y*.6 : y
    const r = Math.sqrt(1 - down*down), t = i*2.399963
    return { x: r*Math.cos(t), y: down, z: r*Math.sin(t), size: .75 + rand()*.5, heat: rand() }
  })

  // People standing in the yard catch spots too: found by their skinned bodies, a few times a second.
  let people = [], looked = -1
  const spot = new T.Vector3()
  function findPeople(time) {
    if (Math.abs(time - looked) < .4) return
    looked = time
    let top = root
    while (top.parent) top = top.parent
    const seen = []
    top.traverseVisible(o => {
      if (!(/** @type {any} */ (o).isSkinnedMesh)) return
      for (let up = o; up; up = up.parent) if (up.userData.noSpots) return
      o.getWorldPosition(spot)
      if (spot.x > 28 && spot.x < 36 && spot.z > -3 && spot.z < 9 && !seen.some(([x, z]) => Math.hypot(x - spot.x, z - spot.z) < .5)) seen.push([spot.x, spot.z])
    })
    people = seen
  }

  const hit = { t: 0, nx: 0, ny: 0, nz: 0 }
  function cast(dx, dy, dz) {
    hit.t = 30
    let found = false
    const o = [centre.x, centre.y, centre.z], d = [dx, dy, dz]
    for (const s of solids) {
      let t0 = 0, t1 = hit.t, axis = -1
      for (let i = 0; i < 3 && t0 <= t1; i++) {
        const inv = 1/d[i]
        let a = (s[i] - o[i])*inv, b = (s[i + 3] - o[i])*inv
        if (a > b) { const q = a; a = b; b = q }
        if (a > t0) { t0 = a; axis = i }
        if (b < t1) t1 = b
      }
      if (t0 > t1 || axis < 0) continue
      found = true
      hit.t = t0
      hit.nx = axis === 0 ? -Math.sign(dx) : 0
      hit.ny = axis === 1 ? -Math.sign(dy) : 0
      hit.nz = axis === 2 ? -Math.sign(dz) : 0
    }
    // Upright bodies: a cylinder about as wide as shoulders.
    const flat = dx*dx + dz*dz
    for (const [px, pz] of people) {
      const ox = centre.x - px, oz = centre.z - pz, b = ox*dx + oz*dz, c = ox*ox + oz*oz - .055
      const q = b*b - flat*c
      if (q <= 0 || flat < 1e-6) continue
      const t = (-b - Math.sqrt(q))/flat, y = centre.y + dy*t
      if (t <= 0 || t >= hit.t || y < .05 || y > 1.82) continue
      found = true
      hit.t = t
      hit.nx = (ox + dx*t)/.235; hit.ny = 0; hit.nz = (oz + dz*t)/.235
    }
    return found
  }

  const a = new T.Vector3(), b = new T.Vector3(), n = new T.Vector3(), up = new T.Vector3(), view = new T.Vector3()
  const quad = (i, c, ux, uy, uz, vx, vy, vz) => sp.set([
    c.x - ux - vx, c.y - uy - vy, c.z - uz - vz, c.x + ux - vx, c.y + uy - vy, c.z + uz - vz,
    c.x + ux + vx, c.y + uy + vy, c.z + uz + vz, c.x - ux + vx, c.y - uy + vy, c.z - uz + vz], i*12)
  const tint = (i, r, g, bl) => { for (let k = 0; k < 4; k++) sc.set([r, g, bl], i*12 + k*3) }
  const facetColours = mirror.geometry.attributes.color.array

  let energy = 0, flash = 0, turn = 0, playing = { party: 0, beat: 0, loud: 0 }
  function mirrorBall(dt, time, state) {
    const near = Math.max(0, Math.min(1, (16 - state.burst.at.distanceTo(centre))/6))
    const struck = state.burst.k*near
    // Any light near enough fills it; it lets go slowly. flash is the white moment itself.
    // The ending (finale.js): the ball takes everything, spins up and fills the yard with four colours.
    const end = since('relay-club', dt), rise = Math.max(Math.min(1, end/2.6), .8*playing.party)
    energy = Math.max(struck > .12 ? 1 : struck, energy*Math.exp(-dt/4), state.woken ? .34 : 0, rise, .7*playing.loud)
    flash = Math.max(Math.min(1, struck*2), flash*Math.exp(-dt/.7), end ? .6*Math.max(0, Math.sin(end*13))**8*rise : 0,
      // once all four play, a flash on every beat
      .3*playing.party*Math.exp(-5*(playing.beat % 1)))
    // Still until somebody gives it light, then it turns, and keeps turning a while.
    turn += dt*(.035 + .3*energy + .5*rise)
    // From the market side nothing of the club is drawn: no rays, no mirrors to work out.
    if (!dance.visible) return
    findPeople(time)
    const eye = state.eye
    const bright = Math.min(1, energy*1.35)
    const cos = Math.cos(turn), sin = Math.sin(turn)
    const flare = 1 + 1.3*flash
    for (let i = 0; i < DOTS; i++) {
      const r = rays[i], dx = r.x*cos - r.z*sin, dz = r.x*sin + r.z*cos, dy = r.y
      // Asleep only a handful: the stage lamp on a few of its mirrors.
      const k = Math.max(bright*(.55 + .45*Math.sin(r.heat*40 + time*2.3)**2)*flare, r.heat < .12 ? .22 : 0)
      if (!k || !cast(dx, dy, dz) || centre.y + dy*hit.t > .02) {
        tint(i, 0, 0, 0)
        sp.fill(0, i*12, i*12 + 12) // and no size, or its black square is still blended
        continue
      }
      n.set(hit.nx, hit.ny, hit.nz).normalize()
      a.set(centre.x + dx*hit.t, centre.y + dy*hit.t, centre.z + dz*hit.t).addScaledVector(n, hit.ny > .5 ? .018 : .075)
      up.set(Math.abs(n.y) > .9 ? 1 : 0, Math.abs(n.y) > .9 ? 0 : 1, 0)
      b.crossVectors(up, n).normalize()
      up.crossVectors(n, b)
      const size = (.05 + .017*Math.min(10, hit.t))*r.size*(1 + .3*flash + 1.1*rise)
      // Grazing light draws a spot out long.
      const graze = 1/Math.max(.35, Math.abs(n.x*dx + n.y*dy + n.z*dz))
      view.set(dx, dy, dz).addScaledVector(n, -(n.x*dx + n.y*dy + n.z*dz)).normalize()
      if (view.lengthSq() > .5) { b.copy(view); up.crossVectors(n, b) }
      quad(i, a, b.x*size*graze, b.y*size*graze, b.z*size*graze, up.x*size, up.y*size, up.z*size)
      const gain = k*(1.1 - Math.min(.6, hit.t*.045))
      // White-gold, a few turned amber or rose by their own mirror.
      if (rise > 0 && (i*7 + Math.floor(end*3)) % 8 < rise*8) {
        const [cr, cg, cb] = PARTY[(i + Math.floor(playing.beat)) % 4], loud = gain*(1 + 1.6*rise)
        tint(i, loud*cr, loud*cg, loud*cb)
      } else tint(i, gain*1.15, gain*(r.heat > .85 ? .45 : .72), gain*(r.heat > .93 ? .65 : .27))
    }
    spots.geometry.attributes.position.needsUpdate = true
    spots.geometry.attributes.color.needsUpdate = true
    // The mirrors: each shows the dim yard, and flashes when it lines up with a light and the eye.
    if (!eye) return
    view.subVectors(eye, centre).normalize()
    for (let i = 0; i < facets.length; i++) {
      const f = facets[i]
      const x = f.n.x*cos - f.n.z*sin, y = f.n.y, z = f.n.x*sin + f.n.z*cos
      const facing = x*view.x + y*view.y + z*view.z
      const rx = 2*facing*x - view.x, ry = 2*facing*y - view.y, rz = 2*facing*z - view.z
      // What it reflects: plum smoke above, the red door, the white stage lamp, the hands.
      const stage = Math.max(0, rx*-.52 + ry*.66 + rz*-.57)**40
      const red = Math.max(0, ry*-.2 + rz*.98)**8
      const hands = Math.max(0, rx*view.x + ry*view.y + rz*view.z)**6
      const sky = .016 + .06*Math.max(0, ry) + .02*(1 - Math.abs(ry))
      const wink = energy*Math.max(0, Math.sin(i*12.9898 + time*5 + turn*30))**24*3
      const shine = flash*hands*5 + wink + stage*3.5
      const d = f.lost ? .1 : 1
      const r = (sky*1.1 + red*.22 + shine + energy*.05)*d
      const g = (sky*.62 + red*.02 + shine*.82 + energy*.038)*d
      const bl = (sky*1.55 + red*.04 + shine*.58 + energy*.03)*d
      for (let k = 0; k < 6; k++) facetColours.set([r, g, bl], i*18 + k*3)
    }
    mirror.geometry.attributes.color.needsUpdate = true
  }

  // ---- Smoke in the yard ----
  const puff = noise(128, 128, (u, v) => {
    const d = Math.hypot(u - .5, v - .5)*2
    const wisp = .5 + .25*Math.sin(u*13 + Math.sin(v*9)*2) + .25*Math.sin(v*17 - u*11 + Math.sin(u*23))
    return [255, 255*Math.max(0, 1 - d)**1.6*wisp]
  })
  const smoke = [[31.2, 1.2, 5.6, 2.8], [30.4, 2.2, 6.2, 2.2], [32.6, .7, 4.0, 2.4], [30.2, .5, 2.2, 1.9], [33.4, 2.6, 2.8, 2.6], [31.6, 3.9, 2.6, 2.4], [34.6, 1.4, .6, 2.2], [29.6, 3.0, 1.6, 2.0]]
  const drift = card({ at: [0, 0, 0], colour: [.11, .052, .13], map: puff, alpha: .34 })
  {
    const quads = pile()
    for (const [, , , s] of smoke) quads.put(new T.PlaneGeometry(s*1.5, s), 0xffffff)
    drift.geometry.dispose()
    drift.geometry = quads.done()
    drift.geometry.deleteAttribute('color')
    drift.frustumCulled = false
    dance.add(drift)
  }
  const corners = [[-1, 1], [-1, -1], [1, 1], [-1, -1], [1, -1], [1, 1]]
  function billow(time, eye) {
    const p = drift.geometry.attributes.position
    smoke.forEach(([x, y, z, s], i) => {
      const k = i*2.3, px = x + .35*Math.sin(time*.13 + k), py = y + .12*Math.sin(time*.21 + k*2), pz = z + .3*Math.cos(time*.11 + k)
      const dx = (eye?.x ?? px) - px, dz = (eye?.z ?? pz - 1) - pz, d = Math.hypot(dx, dz) || 1
      corners.forEach(([u, v], j) => p.setXYZ(i*6 + j, px + u*s*.75*dz/d, py + v*s*.5, pz - u*s*.75*dx/d))
    })
    p.needsUpdate = true
  }
  billow(0, null)

  // What was carried out and left.
  for (const [name, x, y, z, turn, lean, parent] of /** @type {[string, number, number, number, number, number, any][]} */ ([
    ['painted_wooden_chair_01', 30.0, .23, .9, 2.2, 1.57, dance], ['painted_wooden_chair_01', 33.6, 0, 1.6, -.7, 0, dance], 
    ['painted_wooden_chair_01', 22.1, .23, 12.1, .8, 1.57, stall], ['painted_wooden_chair_01', 17.9, 0, 8.3, -2.4, 0, stall],     ['Barrel_01', 23.05, 0, 7.2, .3, 0, stall],
  ])) load(`/props/${name}.glb`).then(o => {
    o.position.set(x, y, z)
    o.rotation.set(0, turn, lean, 'YXZ')
    // Small things on the ground: not worth a second draw for their shadows.
    o.traverse(n => { n.castShadow = false })
    parent.add(o)
  })

  let shown = null
  // Only the fruit and the club's front throw shadows: every other piece would be drawn a second time for little.
  for (const g of [stall, dance]) g.traverse(o => { if (!keep.includes(o)) o.castShadow = false })
  // Two-sided see-through cards are drawn once, not once for each face.
  for (const g of [stall, dance]) g.traverse(/** @param {any} o */ o => { if (o.material) o.material.forceSinglePass = true })

  return {
    show(place) {
      shown = place
      stall.visible = dance.visible = place === 'relay-club'
      // The night is new again the next time you come.
      if (place && place !== 'relay-club') river.reset(), bandSpot.reset()
    },
    frame(dt, time, state) {
      if (shown !== 'relay-club') return
      // Each half is drawn only from its own side of the arcade.
      if (state.eye) { stall.visible = state.eye.x < 27; dance.visible = state.eye.x > 23 }
      river.frame(dt, state)
      if (stall.visible) patter(time)
      wheel.quaternion.copy(tipped).multiply(spin.setFromAxisAngle(axle, time*.4))
      umbrella.rotation.set(1.9 + .09*Math.sin(time*1.7), .6, .25*Math.sin(time*1.1) + .1*state.wind)
      streaks.offset.y = (time*2.4) % 1
      streaks.updateMatrix()
      if (dance.visible) billow(time, state.eye), playing = band.frame(dt, time, state.spot)
      mirrorBall(dt, time, state)
    },
  }
}
