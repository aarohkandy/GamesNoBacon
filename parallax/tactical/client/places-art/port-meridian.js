// Port Meridian: the great lamp's tower and the harbour's name.
// Moved as it was from blackout-places.js and blackout-moods.js. Imports nothing from the game:
// everything comes through kit (ART-KIT.md).
const PALE = 0xffd6a8

export const mood = {
  word: 'nearly', map: 'cape',
  lamps: [[25.4, 3.3, -5.2, 2, 10, PALE]],
  key: { at: [23.4, 3.2, -4.85], colour: 0xffd3a0, power: 74, woken: 0xffc084 },
  dim: .62, litDim: 1,
  sky: 0x1f2735, litSky: 0x362d2c, density: .013, hemi: 0.05, litHemi: 0.10, moon: .85, litMoon: 1.1,
  steam: [[23.8, .05, -3, 1.4, 1.2, 1.4, .09, .5], [28, .05, -5, 1.2, 1.5, 1.6, .08, .3]],
}

export function build({ T, add, rod, letters, root, load, materials, since }) {
  // Port Meridian: the great lamp's tower, up on the deckhouse, dark until the boat needs it.
  {
    const x = 32, z = -22, base = 8.9, gallery = 18.4
    const at = (y, a, r) => [x + Math.cos(a)*r, y, z + Math.sin(a)*r]
    const radius = y => 2.4 - (y - base)/(gallery - base)*1.1
    for (let i = 0; i < 4; i++) {
      const a = i*Math.PI/2 + Math.PI/4, b = a + Math.PI/2
      rod('steel', at(base, a, radius(base)), at(gallery, a, radius(gallery)), .14, 0x8a8478, 8)
      for (let y = base, n = 0; n < 4; y += (gallery - base)/4, n++) {
        const up = y + (gallery - base)/4
        rod('steel', at(y, a, radius(y)), at(up, b, radius(up)), .055, 0x6a645c, 5)
        rod('steel', at(y, b, radius(y)), at(up, a, radius(up)), .055, 0x6a645c, 5)
        rod('steel', at(up, a, radius(up)), at(up, b, radius(up)), .07, 0x7a746a, 5)
      }
    }
    // The lantern room is big enough to read from the quay.
    const room = new T.Matrix4().makeTranslation(x, gallery, z).scale(new T.Vector3(1.4, 1.4, 1.4)).multiply(new T.Matrix4().makeTranslation(-x, -gallery, -z))
    const grown = since()
    add('steel', new T.CylinderGeometry(2.1, 1.9, .3, 16).translate(x, gallery + .15, z), 0x6a645c)
    for (let i = 0; i < 16; i++) {
      const a = i*Math.PI/8
      rod('steel', at(gallery + .3, a, 2), at(gallery + 1.15, a, 2), .035, 0x8a8478, 4)
      rod('steel', at(gallery + 1.15, a, 2), at(gallery + 1.15, a + Math.PI/8, 2), .045, 0x9a9488, 4)
    }
    for (let i = 0; i < 10; i++) rod('steel', at(gallery + .3, i*Math.PI/5, 1.35), at(gallery + 3.1, i*Math.PI/5, 1.35), .05, 0x8a8478, 5)
    add('steel', new T.ConeGeometry(1.75, 1.1, 16).translate(x, gallery + 3.6, z), 0x5a6a64)
    add('steel', new T.SphereGeometry(.22, 10, 8).translate(x, gallery + 4.35, z), 0x9a8a60)
    for (let i = 0; i < 9; i++) add('lens', new T.TorusGeometry(.72 - Math.abs(i - 4)*.075, .06, 6, 28).rotateX(Math.PI/2).translate(x, gallery + .65 + i*.26, z), 0xffffff)
    grown(room)
  }

  // Port Meridian: the harbour's own name on the wall you come to, a hawser coiled under it.
  {
    const x = 18.3, face = -.04
    add('paint', new T.BoxGeometry(2.9, .98, .08).translate(x, 2.95, face), 0x14222e)
    for (const y of [2.44, 3.46]) add('paint', new T.BoxGeometry(2.98, .05, .11).translate(x, y, face), 0x8a7a50)
    const name = (text, y, pixel) => letters(text, pixel, (u, v) =>
      add('paint', new T.BoxGeometry(pixel*.94, pixel*1.08, .02).translate(x + u, y + v*1.12, face + .05), 0xa8a08c))
    name('PORT', 3.2, .05)
    name('MERIDIAN', 2.78, .052)
    for (let i = 0; i < 5; i++) add('wool', new T.TorusGeometry(.42 - i*.035, .055, 6, 22).rotateX(Math.PI/2).translate(15.7 + i*.02, .06 + i*.085, .25), 0x9a825a)
  }

  // Lifebuoys either side of the name.
  load('/props/lifebuoy.glb', { lit: false }).then(scene => {
    scene.updateMatrixWorld(true)
    scene.traverse(node => {
      const source = /** @type {any} */ (node)
      if (!source.isMesh) return
      const mesh = new T.InstancedMesh(source.geometry.clone().applyMatrix4(source.matrixWorld), source.material, 2), at = new T.Matrix4()
      for (const [i, x] of [16.3, 20.55].entries()) mesh.setMatrixAt(i, at.makeTranslation(x, 1.6, -.04))
      root.add(mesh)
    })
  })
  return {
    show(place, lit) { /** @type {any} */ (materials.lens).color.setRGB(.62, .47, .28).multiplyScalar(lit ? 2.6 : 1) },
  }
}
