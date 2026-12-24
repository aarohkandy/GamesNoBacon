// Stops 0 and 1: the Night Market, left in a hurry. A river of oranges runs down the lane from an
// overturned barrow, under a few wet tarps, to the CLUB bulbs. Stop 2: the Relay Club forecourt, where
// a dead mirror ball turns the player's own light into a hundred moving spots over smoke, walls, ground
// and people. Imports nothing from the game: everything comes through kit (ART-KIT.md).
const TANGERINE = 0xff8a2a, COBALT = 0x3a6aff, GOLD = 0xffc65a, CLUB_WHITE = 0xffe2b0

const market = {
  word: 'welcome', map: 'ridge', rain: 2,
  // Cobalt from the sky in every shadow, tangerine from what still burns. The street's own lamps are turned
  // down to a dim amber so the walls fall away.
  fill: [0.055, 0.105, 0.36], floor: [0.0012, 0.0016, 0.0045], litFill: [0.16, 0.17, 0.4], fog: 0x0c1234, litFog: 0x161428, density: .022,
  tint: 0x4a2a1c,
  rim: TANGERINE,
  moon: { colour: 0x6c8cff, intensity: .55, dir: [-.33, .7, -.63] },
  hands: { rim: 0xff8a20, rimDir: [-1, .15, -.3], fill: 0x2a50c8, fillLevel: .3 },
  spot: { at: [20.9, 3.05, 7.3], to: [18.9, 0, 12.6], colour: 0xff9a48, intensity: 34, angle: .95, penumbra: .75 },
  lamps: [
    // The hurricane lamp that went over with the barrow: the river is lit from where it starts.
    [20.7, 1.25, 8.6, 1.5, 7, 0xff9030],
    [18.9, .85, 11.8, .32, 4, 0xff9030],
    // The lamp someone left on the stall.
    [17.2, 1.55, 12.5, .22, 3.5, 0xffc890],
    // Sky light through the holes in the roof.
    [17.6, 4.6, 8.0, 1.0, 8, COBALT],
    [22.0, 3.0, 13.4, .8, 6, COBALT],
    // The second stop: a lantern over a stall, the sky between the roofs, one left burning beyond the crew.
    [17.7, 2.15, .95, .8, 6, 0xff9030],
    [15.6, 4.4, 3.0, .9, 8, COBALT],
    [8.3, 2.75, 1.0, 1.3, 8, 0xff8a28],
    [16.6, 3.8, -3.2, .7, 8, COBALT],
    // The battery sign.
    [20.6, 3.0, 5.35, .4, 5, GOLD],
    [20.0, 3.3, 3.0, .8, 8, 0xffc084, { wake: true }],
    [18.6, 3.2, 14.6, .45, 6, 0xffd6a8, { wake: true }],
  ],
  steam: [[16.95, 1.15, 12.2, 1.3, .25, .45, .16, 1], [19.6, .1, 3.6, 1.8, 1.2, 1.4, .06, 0]],
}

const club = {
  word: 'welcome', map: 'ridge', rain: 0,
  fill: [0.05, 0.028, 0.072], floor: [0.001, 0.0006, 0.0018], litFill: [0.13, 0.08, 0.15], fog: 0x140918, litFog: 0x1c0f1c, density: .024,
  tint: 0x1c0d18,
  rim: 0xb060a0,
  moon: { colour: 0x8a4a86, intensity: .18, dir: [.3, .7, .65] },
  hands: { rim: 0xb060a0, rimDir: [-.6, .5, -.6], fill: 0x401838, fillLevel: .25 },
  // The only other light: a stage on the man who is only standing there.
  spot: { at: [30, 6, -1.2], to: [31.9, .8, 3.4], colour: CLUB_WHITE, intensity: 150, angle: .36, penumbra: .5 },
  lamps: [
    [31.6, 2.5, 7.3, 1.2, 7.5, 0xc0182c],
    [33.0, 1.2, 7.4, .5, 4, 0xc0182c],
    [30.6, 3.4, -1.4, .3, 5, 0x8a4a90],
  ],
  steam: [[31.0, .05, 4.6, .9, 2.6, 2.2, .1, 0]],
}

export const moods = [market, market, club]

export function build({ T, add, box, rod, glow, letters, rand, dress, group, root, sheet, card, load }) {
  const ball = (r, x, y, z, detail = 0) => new T.IcosahedronGeometry(r, detail).translate(x, y, z)
  // Everything that is only there on the campaign's night (never in a match, never in a neighbour's view).
  const stall = new T.Group(), dance = new T.Group()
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
    box('planks', x, y, z - .08, 3.7, .98, .08, 0x241a14, .012)
    for (const s of [-1, 1]) box('iron', x, y + s*.5, z - .06, 3.8, .06, .1, 0x3a3430, .01)
    for (const s of [-1, 1]) rod('trim', [x + s*1.6, y + .5, z - .08], [x + s*1.35, 3.9, z - .08], .012, 0x777060, 4)
    letters('CLUB', .15, (u, v) => glow(ball(.056, x + u, y + v, z, 1), 'relay-club',
      rand() < .94 ? [2.9, 1.9, .8] : [.12, .07, .03], [3.6, 2.4, 1.1]))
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
        } else if (kind < .7) for (let k = 0; k < 3; k++) add('cover', new T.CylinderGeometry(.1, .06, .045, 12, 1, true).translate(px, .9 + k*.035, pz), 0xb8ad98)
        else box('planks', px, .93 + rand()*.02, pz, .14 + rand()*.14, .1 + rand()*.08, .12 + rand()*.14, [0x9a7a50, 0x6a4a30, 0xa88a60][i % 3], .012)
      }
      for (let i = 0; i < 2; i++) box('planks', x + (rand() - .5)*.2, .2 + i*.33, z + (i ? -.1 : .15), .5, .3, .5, [wood, 0x6a5238][i], .02)
    }
    // The lamp left burning on the near stall, and a little radio beside it.
    add('trim', new T.CylinderGeometry(.09, .11, .06, 10).translate(17.15, .9, 12.55), 0x6a5a30)
    add('trim', new T.ConeGeometry(.09, .09, 10).translate(17.15, 1.2, 12.55), 0x6a5a30)
    glow(new T.CylinderGeometry(.05, .062, .2, 10).translate(17.15, 1.04, 12.55), 'relay-club', [2.6, 1.6, .7], [3, 2, 1])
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
      part('iron', new T.TorusGeometry(.42, .035, 6, 24).rotateY(Math.PI/2).translate(s*.6, -.3, -.25), 0x2a2420)
      for (let i = 0; i < 6; i++) part('planks', new T.BoxGeometry(.03, .8, .045).rotateX(i*Math.PI/6).translate(s*.6, -.3, -.25), dark)
    }
    // Crates that went with it, one split.
    for (const [x, y, z, turn, lean] of [[21.0, .17, 9.0, .5, .1], [22.5, .17, 9.3, -.3, 0], [22.5, .49, 9.3, .2, 0], [20.9, .1, 7.2, 1.2, 1.4]]) {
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
    tarp([[16.9, 3.62, 11.9], [19.3, 3.25, 11.7], [19.1, 3.05, 10.1], [16.9, 3.5, 9.9]], .2, 0xc85a18)
    tarp([[20.4, 3.5, 10.0], [23.3, 3.68, 10.1], [23.3, 3.5, 8.0], [20.7, 3.05, 8.3]], .24, 0x2244a8)
    tarp([[16.9, 3.95, 7.9], [19.9, 3.7, 7.7], [19.6, 3.6, 5.8], [16.9, 3.9, 5.7]], .18, 0x24408c)
    tarp([[20.7, 3.6, 14.9], [23.4, 3.7, 15.2], [23.4, 3.55, 12.8], [20.9, 3.2, 12.6]], .22, 0xb04c14)
    tarp([[16.9, 3.55, 16.2], [18.3, 3.2, 16.0], [18.2, 3.1, 14.2], [16.9, 3.6, 14.0]], .16, 0x1e3a88)
    // Their posts in the lane's edges.
    for (const [x, y, z] of [[19.3, 3.3, 11.7], [20.4, 3.55, 10.0], [19.9, 3.75, 7.7]]) rod('iron', [x, 3.75, z], [x, y - .02, z], .014, 0x5c5850, 4)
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
        else if (kind < .65) add('trim', new T.CylinderGeometry(.036, .048, .24, 8).translate(px, .99, pz), [0x35603a, 0x6a4a20, 0x2a4a6a][i % 3])
        else box('planks', px, .93, pz, .14 + rand()*.14, .1 + rand()*.1, .12 + rand()*.12, [0x9a7a50, 0x6a4a30, 0xa88a60][i % 3], .012)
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
      [[[16.6, 3.5, 3.45], [19.2, 3.25, 3.4], [18.8, 3.0, .35], [16.8, 3.4, .35]], 0xc85a18],
      [[[12.9, 3.6, 4.6], [15.7, 3.3, 4.2], [15.9, 3.15, .4], [13.4, 3.7, .4]], 0x2244a8]])) {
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
  for (const [z, w, colour] of [[10.35, 1.75, 0x7a3a14], [12.1, 1.8, 0x1c3068], [8.75, 1.45, 0x4a2418]]) {
    const c = cloth({ at: [23.14, 3.7, z], width: w, height: 3.1, yaw: -Math.PI/2, colour, sway: .035, folds: .05 })
    stall.add(c)
  }

  // ---- The river of oranges ----
  {
    const peel = noise(128, 128, (u, v) => 205 + 50*rand() - (rand() < .06 ? 60 : 0))
    peel.repeat.set(3, 2)
    const fruit = pile()
    const near = new T.SphereGeometry(1, 10, 7), far = new T.SphereGeometry(1, 7, 5)
    const taken = []
    const put = (x, y, z, r) => {
      const g = (z > 11.4 ? near : far).clone().scale(r, r*(.9 + rand()*.1), r).rotateX(rand()*3).rotateY(rand()*6).translate(x, y, z)
      fruit.put(g, rand() < .06 ? 0xa0a018 : rand() < .1 ? 0xc87010 : [0xffa008, 0xf89804, 0xffb010, 0xf08c06][rand()*4 | 0])
    }
    // It leaves the barrow narrow and deep, swings across the lane and spreads toward the eye.
    const bed = t => [21.25 - 2.9*Math.min(1, t*1.35) + .55*Math.sin(t*7.5), 8.3 + 7*t, .2 + .85*t**.8]
    for (let i = 0, n = 0; n < 500 && i < 6000; i++) {
      const t = rand()**.85, [cx, cz, wide] = bed(t)
      const across = (rand() + rand() + rand() - 1.5)/1.5
      const x = cx + across*wide*1.25, z = cz + (rand() - .5)*.5
      const r = .055 + rand()*.022
      if (taken.some(([a, b, c]) => (a - x)**2 + (b - z)**2 < (c + r)**2*.62)) continue
      taken.push([x, z, r]); n++
      put(x, r*.94, z, r)
      // Heaped where it pours out.
      if (t < .32 && Math.abs(across) < .45 && rand() < .7) put(x + .05, r*2.3 + rand()*.05*(1 - t*3), z + .02, r)
    }
    for (let i = 0; i < 90; i++) put(21.35 + (rand() - .5)*.8, .08 + rand()*rand()*.42, 8.45 + (rand() - .5)*.7, .07 + rand()*.015)
    // Strays that rolled on alone, and some still in the barrow and the crates.
    for (let i = 0; i < 45; i++) put(17.6 + rand()*4.6, .07, 6.5 + rand()*9, .07)
    for (const [x, y, z] of [[21.0, .34, 9.0], [22.5, .66, 9.3]]) for (let i = 0; i < 9; i++) put(x + (i % 3 - 1)*.15, y + (i === 4 ? .07 : 0), z + ((i/3 | 0) - 1)*.12, .072)
    // The same went on beyond the sign: a crate burst, the fruit run out toward the arcade.
    for (let i = 0; i < 170; i++) {
      const t = rand()**1.6, x = 18.6 - 6*t + (rand() - .5)*(.3 + t), z = .9 + 1.5*t + .25*Math.sin(t*9) + (rand() - .5)*(.25 + t*.9)
      put(x, .062, z, .055 + rand()*.02)
    }
    mesh(stall, fruit.done(), painted(.46, peel))
  }

  // ---- Water off the tarps ----
  const streaks = noise(16, 128, (u, v) => {
    const edge = Math.max(0, 1 - Math.abs(u - .5)*2)
    const run = .5 + .5*Math.sin(v*Math.PI*14 + Math.floor(u*5)*2.4)
    return [255, 255*edge*run**6]
  })
  const falls = [[16.95, 3.45, 9.95], [22.6, 3.3, 8.45], [21.0, 3.18, 12.65]].map(([x, y, z]) => {
    const water = card({ at: [x, y/2, z], size: [.045, y], colour: [.1, .13, .24], map: streaks, additive: true, alpha: .7 })
    stall.add(water)
    const splash = card({ at: [x, .1, z], size: [.55, .24], colour: [.09, .11, .2], additive: true, face: true })
    stall.add(splash)
    return { water, splash, x, z }
  })
  // A paper bag that will not settle.
  const bag = card({ at: [18.9, .2, 9.6], size: [.3, .24], colour: 0x9a7a50, lit: true, map: noise(32, 32, () => 190 + rand()*60) })
  stall.add(bag)

  // ---- The club's front, behind the man ----
  {
    const grain = noise(64, 256, (u, v) => 150 + 60*rand() + 40*Math.sin(u*Math.PI*14 + Math.sin(v*5)*2))
    const front = pile()
    const slab = (x, y, z, w, h, d, tint) => front.put(new T.BoxGeometry(w, h, d).translate(x, y, z), tint)
    // Posts and lintel of the doorway, black paint gone at the corners.
    for (const x of [29.55, 32.75]) slab(x, 1.75, 6.95, .34, 3.5, .4, 0x2a2026)
    slab(31.15, 3.38, 6.95, 3.55, .55, .45, 0x241a20)
    slab(31.15, 3.7, 6.85, 3.8, .09, .7, 0x3a2a30)
    // Both leaves swung out, panelled, with brass rails.
    for (const [hinge, side] of [[29.72, 1], [32.58, -1]]) {
      const m = new T.Matrix4().makeRotationY(side*1.15).setPosition(hinge, 0, 6.8)
      const leaf = (x, y, z, w, h, d, tint) => front.put(new T.BoxGeometry(w, h, d).translate(side*x, y, z).applyMatrix4(m), tint)
      leaf(.66, 1.52, 0, 1.3, 3.0, .08, 0x3a1218)
      for (const [y, h] of [[.55, .7], [1.62, 1.05], [2.62, .55]]) leaf(.66, y, -.05, 1.0, h, .03, 0x4a1a20)
      leaf(.66, 1.05, -.085, 1.14, .05, .05, 0x9a7a3a)
      leaf(1.18, 1.4, -.09, .05, .4, .06, 0x9a7a3a)
    }
    // Speaker stacks either side, cones and dust caps and corner irons.
    for (const x of [29.3, 33.0]) {
      const z = x < 31 ? 4.9 : 3.6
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
    for (const x of [29.9, 30.9]) {
      front.put(new T.CylinderGeometry(.025, .025, 1.0, 10).translate(x, .5, 3.0), 0xb8903a)
      front.put(new T.SphereGeometry(.055, 10, 8).translate(x, 1.03, 3.0), 0xc8a048)
      front.put(new T.CylinderGeometry(.16, .18, .05, 16).translate(x, .025, 3.0), 0xa8802a)
    }
    front.put(new T.TubeGeometry(new T.CatmullRomCurve3([new T.Vector3(29.9, .98, 3), new T.Vector3(30.4, .62, 3), new T.Vector3(30.9, .98, 3)]), 20, .035, 8), 0x8a1424)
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
    mesh(dance, front.done(), painted(.55, grain), true)
    // Dark red inside: a heavy curtain the red lamp shows through.
    for (const [x, w] of [[30.35, 1.35], [31.95, 1.35]]) dance.add(cloth({ at: [x, 3.15, 7.55], width: w + .25, height: 3.15, yaw: Math.PI, colour: 0x6a0c18, folds: .14, sway: .02, sag: .01, through: .8 }))
  }

  // ---- The mirror ball ----
  const centre = new T.Vector3(32, 3.45, 1.0), R = .62
  const facets = []
  {
    const chain = pile()
    for (let y = centre.y + R + .03, i = 0; y < 6.4; y += .07, i++) chain.put(new T.TorusGeometry(.035, .008, 5, 8).rotateY(i % 2 ? Math.PI/2 : 0).scale(1, 1.3, 1).translate(centre.x, y, centre.z), 0x8a8a90)
    chain.put(new T.CylinderGeometry(.09, .09, .12, 12).translate(centre.x, centre.y + R + .02, centre.z), 0x6a6a70)
    chain.put(new T.SphereGeometry(R*.975, 24, 16).translate(centre.x, centre.y, centre.z), 0x14121a)
    mesh(dance, chain.done(), painted(.4), true)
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

  // Its spots: where rays from the ball land on the yard, worked out every frame, with a shaft of smoke
  // light along some of them. One draw: left half of the map is the spot, right half the shaft.
  const DOTS = 260, SHAFTS = 46
  const solids = [
    // ground, the walls each side, the doorway and curtain, the deck overhead and its panels, the speakers
    [20, -1, -20, 40, 0, 22],
    [33, 0, 4, 36, 4.8, 15], [23.5, 0, 7, 29, 5.85, 18.5], [26.35, 0, 5, 29, 1.24, 7],
    [29.35, 0, 6.75, 29.75, 3.6, 7.15], [32.55, 0, 6.75, 33, 3.6, 7.15], [29.4, 3.1, 6.7, 32.9, 3.68, 7.15], [29.5, 0, 7.45, 32.8, 3.2, 7.65],
    [28.8, 0, 4.55, 29.8, 2.3, 5.25], [32.5, 0, 3.25, 33.5, 2.3, 3.95],
    [30.05, 2.55, -10.9, 36, 2.73, -2.75], [26.4, 2.55, -6, 30.05, 2.73, -2.75],
    [31.85, 0, -10.85, 36, 2.55, -9.4], [29.2, 0, -2, 30, 4.85, .3], [29.2, 0, -18.25, 30, 4.85, -6.25],
    [36, 0, -37, 37, 1.25, 37], [14, 4.85, -18.25, 30, 5.5, .3],
    // the far end of the yard, so shafts that leave it still land somewhere
    [28, 0, 18.5, 37, 9, 19.5],
  ]
  const spotMap = noise(128, 64, (u, v) => {
    if (u < .5) {
      const d = Math.hypot(u*4 - 1, v*2 - 1)
      return [255, 255*Math.min(1, Math.max(0, (1 - d)*3.2))*(.8 + .2*(1 - d))]
    }
    const along = (u - .5)*2
    return [255, 255*Math.max(0, 1 - Math.abs(v - .5)*2)**1.6*Math.min(1, along*5)*(1 - along)**.6]
  })
  spotMap.wrapS = spotMap.wrapT = T.ClampToEdgeWrapping
  spotMap.generateMipmaps = false
  spotMap.minFilter = T.LinearFilter
  const spots = card({ at: [0, 0, 0], colour: [1, 1, 1], map: spotMap, additive: true })
  const quads = DOTS + SHAFTS
  const sp = new Float32Array(quads*12), sc = new Float32Array(quads*12), su = new Float32Array(quads*8), index = []
  for (let i = 0; i < quads; i++) {
    const shaft = i >= DOTS, u0 = shaft ? .5 : 0, u1 = shaft ? 1 : .5
    su.set([u0, 0, u1, 0, u1, 1, u0, 1], i*8)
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

  let energy = 0, turn = 0
  function mirrorBall(dt, time, state) {
    const near = Math.max(0, Math.min(1, (16 - state.burst.at.distanceTo(centre))/6))
    const struck = state.burst.k*near
    energy = Math.max(struck, energy*Math.exp(-dt/2.6), state.woken ? .34 : 0)
    // Still until somebody gives it light, then it turns, and keeps turning a while.
    turn += dt*(.035 + .3*energy)
    findPeople(time)
    const eye = state.eye
    const bright = Math.min(1, energy*1.35)
    const cos = Math.cos(turn), sin = Math.sin(turn)
    const flare = 1 + 1.6*struck
    for (let i = 0; i < DOTS; i++) {
      const r = rays[i], dx = r.x*cos - r.z*sin, dz = r.x*sin + r.z*cos, dy = r.y
      // Asleep only a handful: the stage lamp on a few of its mirrors.
      const k = Math.max(bright*(.55 + .45*Math.sin(r.heat*40 + time*2.3)**2)*flare, r.heat < .12 ? .22 : 0)
      const shaft = i % Math.floor(DOTS/SHAFTS) === 0 ? i/Math.floor(DOTS/SHAFTS) : -1
      if (!k || !cast(dx, dy, dz)) {
        tint(i, 0, 0, 0)
        if (shaft >= 0 && shaft < SHAFTS) tint(DOTS + shaft, 0, 0, 0)
        continue
      }
      n.set(hit.nx, hit.ny, hit.nz).normalize()
      a.set(centre.x + dx*hit.t, centre.y + dy*hit.t, centre.z + dz*hit.t).addScaledVector(n, hit.ny > .5 ? .018 : .075)
      up.set(Math.abs(n.y) > .9 ? 1 : 0, Math.abs(n.y) > .9 ? 0 : 1, 0)
      b.crossVectors(up, n).normalize()
      up.crossVectors(n, b)
      const size = (.022 + .008*Math.min(10, hit.t))*r.size*(1 + .25*struck)
      // Grazing light draws a spot out long.
      const graze = 1/Math.max(.35, Math.abs(n.x*dx + n.y*dy + n.z*dz))
      view.set(dx, dy, dz).addScaledVector(n, -(n.x*dx + n.y*dy + n.z*dz)).normalize()
      if (view.lengthSq() > .5) { b.copy(view); up.crossVectors(n, b) }
      quad(i, a, b.x*size*graze, b.y*size*graze, b.z*size*graze, up.x*size, up.y*size, up.z*size)
      const gain = k*(1.25 - Math.min(.7, hit.t*.05))
      // White-gold, a few turned amber or rose by their own mirror.
      tint(i, gain, gain*(r.heat > .85 ? .42 : .7), gain*(r.heat > .93 ? .62 : .34))
      if (shaft >= 0 && shaft < SHAFTS) {
        // A shaft in the smoke from the ball to the spot, turned to face the eye.
        b.set(centre.x + dx*(R + .03), centre.y + dy*(R + .03), centre.z + dz*(R + .03))
        view.copy(b).add(a).multiplyScalar(.5)
        if (eye) view.sub(eye); else view.set(0, 0, 1)
        up.set(dx, dy, dz).cross(view).normalize()
        const w0 = .01, w1 = .02 + size*1.1
        const e = a
        sp.set([
          b.x - up.x*w0, b.y - up.y*w0, b.z - up.z*w0, e.x - up.x*w1, e.y - up.y*w1, e.z - up.z*w1,
          e.x + up.x*w1, e.y + up.y*w1, e.z + up.z*w1, b.x + up.x*w0, b.y + up.y*w0, b.z + up.z*w0], (DOTS + shaft)*12)
        // Never a bar across the eye: a shaft that passes close fades out.
        const close = eye ? Math.max(0, Math.min(1, (e.distanceTo(eye) - 3)/3)) : 1
        const s = (bright*.11 + struck*.07)*close
        tint(DOTS + shaft, s, s*.74, s*.45)
      }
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
      const flash = struck*hands*5 + wink + stage*3.5
      const d = f.lost ? .1 : 1
      const r = (sky*1.1 + red*.22 + flash + energy*.05)*d
      const g = (sky*.62 + red*.02 + flash*.82 + energy*.038)*d
      const bl = (sky*1.55 + red*.04 + flash*.58 + energy*.03)*d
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
  const smoke = [[31.2, 1.2, 5.6, 2.8], [30.4, 2.2, 6.2, 2.2], [32.6, .7, 4.0, 2.4], [30.2, .5, 2.2, 1.9], [33.4, 2.6, 2.8, 2.6], [31.6, 3.9, 2.6, 2.4], [34.6, 1.4, .6, 2.2], [29.6, 3.0, 1.6, 2.0]].map(([x, y, z, s], i) => {
    const c = card({ at: [x, y, z], size: [s*1.5, s], colour: [.11, .052, .13], map: puff, alpha: .34, face: true })
    dance.add(c)
    return { c, x, y, z, k: i*2.3 }
  })

  // What was carried out and left.
  for (const [name, x, y, z, turn, lean, parent] of /** @type {[string, number, number, number, number, number, any][]} */ ([
    ['painted_wooden_chair_01', 30.0, .23, .9, 2.2, 1.57, dance], ['painted_wooden_chair_01', 33.7, 0, 3.2, -.7, 0, dance], ['wooden_crate_02', 29.2, 0, 2.6, .4, 0, dance],
    ['painted_wooden_chair_01', 22.1, .23, 12.1, .8, 1.57, stall], ['painted_wooden_chair_01', 17.9, 0, 8.3, -2.4, 0, stall], ['vintage_suitcase', 17.9, 0, 11.1, .7, 0, stall],
    ['wooden_bucket_01', 22.2, 0, 7.3, 1, 0, stall], ['Barrel_01', 23.05, 0, 7.2, .3, 0, stall],
  ])) load(`/props/${name}.glb`).then(o => {
    o.position.set(x, y, z)
    o.rotation.set(0, turn, lean, 'YXZ')
    parent.add(o)
  })

  let shown = null
  return {
    show(place) {
      shown = place
      stall.visible = dance.visible = place === 'relay-club'
    },
    frame(dt, time, state) {
      if (shown !== 'relay-club') return
      for (let i = 0; i < falls.length; i++) {
        const f = falls[i]
        f.water.rotation.y = state.eye ? Math.atan2(state.eye.x - f.x, state.eye.z - f.z) : 0
        const s = 1 + .25*Math.sin(time*13 + i*2)
        f.splash.scale.set(s, 2 - s, 1)
      }
      streaks.offset.y = (time*2.4) % 1
      streaks.updateMatrix()
      const gust = Math.max(0, state.wind - .45)
      bag.position.set(18.9 + Math.sin(time*.9)*.25, .14 + gust*.5*Math.abs(Math.sin(time*3.1)), 9.6 + Math.sin(time*.5)*.4)
      bag.rotation.set(time*1.3*gust, time*.7, Math.sin(time*2)*.6)
      for (const s of smoke) s.c.position.set(s.x + .35*Math.sin(time*.13 + s.k), s.y + .12*Math.sin(time*.21 + s.k*2), s.z + .3*Math.cos(time*.11 + s.k))
      mirrorBall(dt, time, state)
    },
  }
}
