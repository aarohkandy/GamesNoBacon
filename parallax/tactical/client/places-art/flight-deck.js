// Flight Deck: people asleep, the landing ring, the windsock.
// Moved as it was from blackout-places.js and blackout-moods.js. Imports nothing from the game:
// everything comes through kit (ART-KIT.md).
const WARM = 0xffc084, FROST = 0xc4d6ff

export const mood = {
  word: 'hush', map: 'cape',
  lamps: [[6.9, .9, -5.9, 1.5, 6, WARM], [1.4, 2.6, -5.8, .7, 6, FROST]],
  key: { at: [6.85, 1.1, -5.6], colour: 0xffb46c, power: 20, woken: 0xffc084 },
  // The work lamps are turned down so that nobody wakes.
  dim: .34, litDim: .75,
  sky: 0x171d2b, litSky: 0x28242a, density: .017, hemi: 0.04, litHemi: 0.09, moon: .62, litMoon: .8,
  steam: [[9.3, .05, -4.6, 1.4, .5, 1.1, .08, .3]],
}

// Height of a body on its side from the neck (-.62) to the feet (.82): shoulder, waist, hip, knees, ankles.
const BODY = [[-.72, .06], [-.56, .3], [-.42, .34], [-.18, .25], [.04, .3], [.24, .22], [.4, .23], [.62, .12], [.76, .13], [.9, .02]]
function lie(u) {
  if (u <= BODY[0][0] || u >= BODY[BODY.length-1][0]) return 0
  const i = BODY.findIndex(([at]) => at > u), [a, low] = BODY[i-1], [b, high] = BODY[i], t = (u - a)/(b - a)
  return low + (high - low)*t*t*(3 - 2*t)
}
function sleeper({ T, add, rand }, x, z, yaw, tint, bend) {
  const place = g => g.rotateY(yaw).translate(x, 0, z)
  const g = new T.PlaneGeometry(1.7, 1, 34, 18).rotateX(-Math.PI/2), p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i) + .1, v = p.getZ(i)
    // Knees drawn up a little to one side; the blanket falls round the body and lies flat past it.
    const spine = bend*.16*Math.exp(-(((u - .38)/.24)**2)), across = Math.min(1, Math.abs(v - spine)/.34)
    const fold = .006*Math.sin(u*13 + v*11)*Math.sin(v*17 - u*4)
    p.setY(i, .025 + lie(u)*Math.sqrt(1 - across*across)*(1 - .25*across) + fold)
    p.setX(i, u)
  }
  g.computeVertexNormals()
  add('wool', place(g), tint)
  // Pillow, then the head: a face turned to the lamp and hair over the crown.
  add('wool', place(new T.SphereGeometry(1, 12, 8).scale(.2, .075, .27).translate(-.74, .05, 0)), 0xc4bcaa)
  add('skin', place(new T.SphereGeometry(.12, 14, 10).scale(1.08, .96, .94).translate(-.69, .19, .03)), 0xb07a5c)
  add('skin', place(new T.SphereGeometry(.128, 14, 10, 0, Math.PI*2, 0, Math.PI*.6).rotateX(-.6).rotateZ(.95).translate(-.705, .198, .02)), [0x1c120c, 0x3a2416, 0x6a6258][Math.floor(rand()*3)])
  // The blanket turned back at the shoulders, and an arm left out on top of it: a person, not a heap.
  const turn = new T.PlaneGeometry(.17, .72, 4, 16).rotateX(-Math.PI/2), q = turn.attributes.position
  for (let i = 0; i < q.count; i++) {
    const u = q.getX(i) - .43, across = Math.min(1, Math.abs(q.getZ(i))/.34)
    q.setXYZ(i, u, .04 + lie(u)*Math.sqrt(1 - across*across)*(1 - .25*across) + .01*Math.sin(q.getZ(i)*31), q.getZ(i))
  }
  turn.computeVertexNormals()
  add('wool', place(turn), 0xc4bcaa)
  add('wool', place(new T.CapsuleGeometry(.05, .34, 4, 8).rotateZ(Math.PI/2 - .12).translate(-.22, lie(-.22) + .035, -.13)), tint)
  add('skin', place(new T.SphereGeometry(.045, 8, 6).scale(1.5, .7, 1).translate(.04, lie(.04) + .045, -.13)), 0xb07a5c)
  // Boots, set down beside the blanket, one leaning on the other.
  const shaft = [[0, .02], [.055, .02], [.06, .1], [.078, .3], [.066, .3], [.052, .12]].map(([r, y]) => new T.Vector2(r, y))
  for (const side of [0, 1]) {
    const boot = new T.LatheGeometry(shaft, 10).rotateZ(side ? .22 : 0).translate(.5 + side*.17, 0, .62)
    add('skin', place(boot), 0x3a2a1c)
    add('skin', place(new T.SphereGeometry(.066, 10, 8).scale(1, .7, 2).translate(.5 + side*.15, .042, .71)), 0x3a2a1c)
  }
}

export function build({ T, add, rod, rand, root, load }) {
  // Flight deck: people asleep along the deckhouse, a storm lantern left among them.
  const blankets = [0x6a6e74, 0x7a4a34, 0x5a5e3c, 0x4a5a70, 0x8a7a5a, 0x6a3a38]
  ;[[4.3, -6.35, 3.16, .5], [6.9, -6.4, .08, -.7], [8.1, -3.5, 1.5, .6], [6.6, -2.2, -2.75, -.5], [7.6, -.3, 3.0, .8], [-.2, -6.55, .05, -.4]]
    .forEach(([x, z, yaw, bend], i) => sleeper({ T, add, rand }, x, z, yaw, blankets[i], bend))

  // Flight deck: the landing ring and its H, worn but still there, and the windsock over the sleepers.
  {
    const x = 2.6, z = -1.3
    const worn = hex => new T.Color(hex).multiplyScalar(.3 + .6*rand()*(.4 + rand()))
    for (let i = 0; i < 44; i++) if (i % 11 !== 6) for (let k = 0; k < 12; k++) if (rand() > .22) add('paint', new T.RingGeometry(3.05 + .118*(k % 3), 3.05 + .118*(k % 3) + .1 + rand()*.02, 2, 1,
      (i + .24*Math.floor(k/3))*Math.PI/22, Math.PI/22*(.18 + .08*rand())).rotateX(-Math.PI/2).translate(x, .012, z), worn(0xc49a30))
    for (const [dx, w, d] of [[-.85, .34, 2.5], [.85, .34, 2.5], [0, 1.36, .34]]) {
      const nx = Math.round(w/.11), nz = Math.round(d/.11)
      for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) if (rand() > .18) add('paint', new T.PlaneGeometry(w/nx*(.8 + rand()*.35), d/nz*(.8 + rand()*.35))
        .rotateX(-Math.PI/2).translate(x + dx - w/2 + w/nx*(i + .5), .013, z - d/2 + d/nz*(j + .5)), worn(0xb8b4a4))
    }
    const foot = [7.6, 0, -6.9], head = [7.6, 4.5, -6.9]
    rod('steel', foot, head, .06, 0xd8d4c4, 8)
    // Five bands, filled by a light wind and drooping.
    for (let i = 0; i < 5; i++) {
      const r = .34 - i*.045, len = .34
      add('paint', new T.CylinderGeometry(r - .045, r, len, 12, 1, true).rotateZ(Math.PI/2 + .14 + i*.07).translate(7.6 - .26 - i*.32, 4.44 - i*i*.022, -6.9), i % 2 ? 0xe8e2d4 : 0xe0641e)
    }
  }

  // The lantern's flame, and the scanned lantern around it.
  const flame = new T.Mesh(new T.SphereGeometry(.035, 8, 6).scale(1, 1.6, 1), new T.MeshBasicMaterial({ color: new T.Color(4.5, 2.4, .8) }))
  flame.position.set(6.85, .2, -5.7)
  root.add(flame)
  load('/props/wooden_lantern_01.glb', { lit: false }).then(lantern => {
    lantern.position.set(6.85, 0, -5.7)
    lantern.rotation.y = -.6
    lantern.traverse(node => {
      const mesh = /** @type {any} */ (node)
      if (mesh.isMesh) mesh.visible = !/glass/.test(mesh.material.name)
    })
    root.add(lantern)
  })
  flame.position.y = .2
}
