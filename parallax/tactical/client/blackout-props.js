// What people left in the Rain District: scanned Poly Haven props (CC0, see
// ATTRIBUTION.md), the fish cart under its tarpaulin and three small shirts.
// Props hug walls and stay off every walked route; nothing here collides.
import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { mergeVertices, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js'
import { lampLit } from './blackout-light.js'

const gauss = (x, c, w) => Math.exp(-(((x-c)/w)**2))

// The big cover in the arrivals lane: a handcart of goods roped down under canvas.
// The same canvas covers a handcart, or a load stacked on pallets.
export function tarpedCart({ x, z, w, h, d }, add, rod, cart = true) {
  const hem = cart ? .46 : .17
  // Canvas height over the load, u and v in -1..1 across the cart.
  // What is under it shows: two stacks of crates and a gap, the canvas hanging between their corners.
  const stack = (t, a, b) => Math.min(1, Math.max(0, (t - a)/.07)) * Math.min(1, Math.max(0, (b - t)/.07))
  const top = (u, v) => hem + (h - hem - .42 + .46*stack(u, -.86, -.2)*stack(v, -.9, .74) + .3*stack(u, .12, .8)*stack(v, -.6, .95)
    - .1*gauss(u, -.04, .12)) * (1 - .1*v**4) + .022*Math.sin(u*13 + v*4) * Math.sin(v*9 - u*3)
  const box = new T.BoxGeometry(2, 1, 2, 32, 10, 18)
  box.deleteAttribute('uv')
  box.deleteAttribute('normal')
  const g = mergeVertices(box)
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i), v = p.getZ(i), t = p.getY(i) + .5
    const side = Math.max(Math.abs(u), Math.abs(v)) > .999
    const along = Math.abs(u) > .999 ? v*d/2 + u*5 : u*w/2 + v*9
    // Folds hang from the lashings: deep near the hem, flat where it is pulled tight.
    const fold = side ? (.1*Math.sin(along*7.3 + 1.7*Math.sin(along*2.9)) + .032*Math.sin(along*19) - .03) * (1 - t)**.55 : 0
    const tuck = .16*t**5
    const drop = side && t < .001 ? .11*Math.sin(along*3.1) + .07*Math.sin(along*8.7) : 0
    const flare = 1 + (1 - t)*.04
    // Creases left from being folded in a shed all summer.
    // Sharp ridges where canvas has been folded and dragged, and pulls running to the lashings.
    const ridge = (a) => (1 - Math.abs(Math.sin(a)))**3
    const crease = .03*Math.sin(u*23 + v*11 + t*9) * Math.sin(v*31 - u*7 - t*13)
      + .05*ridge(u*7.1 + v*4.3 + 1.6*Math.sin(v*5)) + .035*ridge(u*3.7 - v*9.4 + 1.3*Math.sin(u*6))
      - .045*[-.83, -.28, .2, .74].reduce((sum, k) => sum + gauss(u, k, .07), 0)*(1 - .4*v*v)
    p.setXYZ(i,
      x + u*(w/2 - .07 - (Math.abs(u) > .999 ? tuck : 0))*flare + (Math.abs(u) > .999 ? fold*Math.sign(u) : 0),
      hem + drop + t*(top(u, v) - hem - drop) + crease*t,
      z + v*(d/2 - .07 - (Math.abs(v) > .999 ? tuck : 0))*flare + (Math.abs(v) > .999 ? fold*Math.sign(v) : 0))
  }
  g.computeVertexNormals()
  g.setAttribute('uv', new T.BufferAttribute(new Float32Array(p.count*2), 2))
  // Stiff wet canvas breaks sharp over a corner and does not swell like a cushion.
  const creased = toCreasedNormals(g, .42)
  // Road water has wicked up the hem: near black at the edge, drying toward the top.
  const cloth = add('tarp', creased, cart ? 0x46545e : 0x4b544a)
  const c = cloth.attributes.color, at = cloth.attributes.position
  for (let i = 0; i < c.count; i++) {
    const wet = at.getY(i) - hem - .13 - .07*Math.sin(at.getX(i)*9 + at.getZ(i)*7)
    const k = Math.min(1, .38 + Math.max(0, wet)*3.2)
    // Faded on top, stained where water has lain, a patch sewn on.
    const px = at.getX(i), py = at.getY(i), pz = at.getZ(i)
    const blot = Math.sin(px*3.1 + 2*Math.sin(pz*2.3)) * Math.sin(pz*4.7 - py*3.9 + Math.sin(px*5.3))
    const patched = Math.abs(px - x - w*.17) < .27 && Math.abs(pz - z - d*.2) < .34 && py > h*.45
    // Dirt lies in the low places and the hollows of the folds; the ridges are rubbed pale.
    const low = 1 - .3*Math.min(1, Math.max(0, (h - .22 - py)/.3)) * (py > h*.4 ? 1 : 0)
    const grain = .86 + .28*Math.abs(Math.sin(px*13.7 + 3*Math.sin(pz*7.1 + py*9.3)))
    const m = k*(1 + .34*blot)*(patched ? .6 : 1)*low*grain
    c.setXYZ(i, c.getX(i)*m*(1 + .16*Math.max(0, -blot)), c.getY(i)*m, c.getZ(i)*m*(1 - .12*Math.max(0, -blot)))
  }
  // Lashings over the top and down to the chassis.
  for (const u of [-.83, -.28, .2, .74]) {
    const px = x + u*(w/2 - .1)
    const foot = cart ? .5 : .1
    const path = [[px, foot, z - d/2 - .01]]
    for (let i = 0; i <= 10; i++) { const v = i/5 - 1; path.push([px, top(u, v*.93) + .012, z + v*(d/2 - .1)]) }
    path.push([px, foot, z + d/2 + .01])
    for (let i = 1; i < path.length; i++) rod('leaf', path[i-1], path[i], .011, 0x40351f, 5)
  }
  // One rope lengthwise, sagging into the dip between the two heaps.
  let last = [x - w/2 - .01, hem + .05, z]
  for (let i = 0; i <= 14; i++) {
    const next = [x + (i/7 - 1)*(w/2 - .08), top(i/7 - 1, 0) + .016, z]
    rod('leaf', last, next, .01, 0x40351f, 5)
    last = next
  }
  if (!cart) {
    for (const s of [-1, 0, 1]) rod('planks', [x - w/2 + .06, .11, z + s*(d/2 - .16)], [x + w/2 - .06, .11, z + s*(d/2 - .16)], .045, 0x8a6e4e, 4)
    for (let i = 0; i < 4; i++) {
      const px = x - w/2 + .14 + i*(w - .28)/3
      rod('planks', [px, .04, z - d/2 + .04], [px, .04, z + d/2 - .04], .04, 0x6a5238, 4)
    }
    return
  }
  // Chassis, axles and the drawbar somebody dropped.
  for (const s of [-1, 1]) {
    rod('planks', [x - w/2 + .2, .47, z + s*(d/2 - .34)], [x + w/2 - .2, .47, z + s*(d/2 - .34)], .065, 0x4c3a2a, 6)
    rod('trim', [x + s*(w/2 - .75), .31, z - d/2 + .12], [x + s*(w/2 - .75), .31, z + d/2 - .12], .035, 0x555555, 6)
    rod('planks', [x - w/2 + .2, .47, z + s*.34], [x - w/2 - .5, .03, z + s*.1], .04, 0x5a4430, 6)
  }
  rod('planks', [x - w/2 - .5, .04, z - .2], [x - w/2 - .5, .04, z + .2], .035, 0x5a4430, 6)
}

// Three little shirts and a sheet, forgotten on a line.
export function washing(add, rod, from, to, tints = [0xd8cdb4, 0x8fa3ad, 0xc9a45c, 0x5f7896], size = 1) {
  const a = new T.Vector3(...from), b = new T.Vector3(...to)
  const at = t => a.clone().lerp(b, t).add(new T.Vector3(0, -.16*4*t*(1-t), 0))
  for (let i = 0; i < 12; i++) rod('trim', at(i/12).toArray(), at((i+1)/12).toArray(), .007, 0x777060, 4)
  const along = b.clone().sub(a).normalize(), yaw = Math.atan2(-along.z, along.x)
  const hang = (t, w, h, tint, shirt, seed) => {
    const g = new T.PlaneGeometry(w, h, shirt ? 16 : 24, shirt ? 16 : 22).toNonIndexed()
    const p = g.attributes.position, keep = []
    for (let i = 0; i < p.count; i += 3) {
      let cx = 0, cy = 0
      for (let k = 0; k < 3; k++) { cx += p.getX(i+k)/3/w; cy += p.getY(i+k)/3/h }
      const neck = cy > .5 - .12 + cx*cx*2.2 && Math.abs(cx) < .12
      const under = Math.abs(cx) > .27 && cy < .06 - (Math.abs(cx) - .27)*.6
      if (!shirt || !(neck || under)) keep.push(i, i+1, i+2)
    }
    const flat = new Float32Array(keep.length*3)
    keep.forEach((v, i) => {
      const x = p.getX(v), y = p.getY(v), low = .5 - y/h
      const big = shirt ? 1 : 2.2
      flat.set([x*(1 - .1*low*big) + .02*low*Math.sin(y*11 + seed),
        y - h/2 - .012*big*Math.abs(Math.sin(x*26 + seed)) - (shirt ? 0 : .09*low*low*Math.sin(x*7 + 1)),
        low*big*(.05*Math.sin(x*21 + seed + y*5) + .03*Math.sin(x*47 - y*9)) + (shirt ? 0 : .045*Math.sin(x*16 + 2.))], i*3)
    })
    const cloth = new T.BufferGeometry()
    cloth.setAttribute('position', new T.BufferAttribute(flat, 3))
    cloth.setAttribute('uv', new T.BufferAttribute(new Float32Array(keep.length*2), 2))
    cloth.computeVertexNormals()
    const top = at(t)
    // Thin cloth: the folds read dark, and whatever burns behind it glows through the middle.
    const shade = new Float32Array(keep.length)
    for (let i = 0; i < keep.length; i++) {
      const x = flat[i*3]/w, y = flat[i*3+1]/h + .5, z = flat[i*3+2]
      shade[i] = (.55 + 4*Math.abs(z)) * (shirt ? 1 : .45 + 1.4*Math.exp(-(x*x*11 + (y - .45)*(y - .45)*7)))
    }
    const hung = add('tarp', cloth.rotateY(yaw).translate(top.x, top.y - .012, top.z), tint)
    const c = hung.attributes.color
    for (let i = 0; i < c.count; i++) c.setXYZ(i, c.getX(i)*shade[i], c.getY(i)*shade[i], c.getZ(i)*shade[i])
    for (const s of [-1, 1]) {
      const peg = top.clone().addScaledVector(along, s*w*.36)
      rod('planks', [peg.x, peg.y + .045, peg.z], [peg.x, peg.y - .045, peg.z], .012, 0xc0a070, 4)
    }
    g.dispose()
  }
  ;/** @type {[number, number, number, boolean, number][]} */ ([[.2, .5, .46, true, 1], [.37, .46, .42, true, 4], [.53, .42, .4, true, 8], [.77, .95, 1.05, false, 2]])
    .forEach(([t, w, h, shirt, seed], i) => hang(t, w*size, h*size, tints[i], shirt, seed))
}

const HALF = Math.PI/2
// [x, y, z, turn about y, lean about x, lean about z]
const PLACED = {
  // South Quay: somebody waiting for the ferry, the chandler's barrels.
  painted_wooden_bench: [[-10.62, 0, 21.4, HALF], [-28.2, 0, 21.82, 0], [33.0 - .4, 0, 8.2, -HALF]],
  vintage_suitcase: [[-10.62, .46, 20.95, HALF + .2], [-10.55, 0, 22.35, HALF - .3], [21.2, 0, 27.5, .7]],
  lifebuoy: [[-10.93, 1.5, 19.1, HALF, 0, .12], [8.43, 1.55, 23.2, -HALF, 0, -.1]],
  Barrel_01: [[8.14, 0, 22.55, .4], [8.12, 0, 21.9, 2.1], [-24.66, 0, 13.4, 1], [-24.62, 0, 14.1, 4.2], [-32.6, 0, 3.45, 2], [11.55, 0, 6.3, 3]],
  wooden_crate_02: [[8.12, 0, 20.95, .1], [8.14, .47, 20.98, -.22], [-24.55, 0, 18.6, HALF + .15], [-17.95, 0, 4.2, HALF - .1], [-30.6, 0, -10.2, .2], [-30.55, .47, -10.2, -.15], [-29.3, 0, -9.62, 1.9]],
  wooden_bucket_01: [[-14.4, 0, 17.14, .5], [-17.95, 0, 5.25, 2], [-28.9, 0, 21.9, 1], [7.95, 0, 19.9, 4]],
  old_tyre: [[2.5, .31, 16.62, 0], [2.5, .31, 18.98, 0], [5.95, .31, 16.62, 0], [5.95, .31, 18.98, 0], [1.72, .07, 19.55, .4, -HALF], [-24.8, .3, 12.55, HALF, 0, -.18]],
  planter_pot_clay: [[-28.45, .46, 21.8, 0], [-28.05, .46, 21.86, 2], [-27.6, .46, 21.8, 4], [-27.05, 0, 21.84, 1], [-26.7, 0, 21.72, 3],
    // Mrs Han's, under the orchids.
    ...Array.from({ length: 8 }, (_, i) => [-37.7, 1.45, 17.85 + i*.98, i*2.1, 0, 0, 1.3]), ...Array.from({ length: 9 }, (_, i) => [-39.2, 2.08, 17.85 + i*.87, i*1.3, 0, 0, 1.3])],
  painted_wooden_chair_01: [[-13.45, 0, 16.9, -2.2], [27.9, 0, 3.6, 1.1, 0, HALF]],
  barrel_stove: [[-26.3, 0, -15.62, 0]],
}

export function buildProps(group) {
  // Node tests have no image loader, and need no props.
  if (typeof document === 'undefined' || !document.createElementNS) return
  const loader = new GLTFLoader()
  const matrix = new T.Matrix4(), turn = new T.Quaternion(), euler = new T.Euler(), size = new T.Vector3()
  for (const [name, placed] of Object.entries(PLACED)) loader.load(`/props/${name}.glb`, gltf => {
    gltf.scene.updateMatrixWorld(true)
    gltf.scene.traverse(node => {
      const source = /** @type {T.Mesh} */ (node)
      if (!source.isMesh) return
      const material = /** @type {T.MeshStandardMaterial} */ (source.material)
      // Everything out here is wet.
      material.roughness = .78
      material.color.multiplyScalar(name === 'old_tyre' ? .3 : name === 'painted_wooden_chair_01' ? .16 : .6)
      // The bench's scan is carnival red; out here it is weathered green.
      if (name === 'painted_wooden_bench') material.color.setRGB(.13, .24, .22)
      // Only the drums are metal; the packed map would mirror the flash off wood and rubber.
      if (!/Barrel|stove/.test(name)) { material.metalnessMap = null; material.metalness = 0 }
      const mesh = new T.InstancedMesh(source.geometry, lampLit(material, { grime: false }), placed.length)
      placed.forEach(([x, y, z, ry = 0, rx = 0, rz = 0, scale = 1], i) => {
        matrix.compose(new T.Vector3(x, y, z), turn.setFromEuler(euler.set(rx, ry, rz, 'YXZ')), size.setScalar(scale))
        mesh.setMatrixAt(i, matrix.multiply(source.matrixWorld))
      })
      mesh.name = 'Rain District / ' + name
      // Small things are left out of the wet ground's mirror: nobody can pick them out in it.
      mesh.userData.skipDeckReflection = !['Barrel', 'wooden_crate'].includes(name)
      mesh.castShadow = mesh.receiveShadow = true
      mesh.computeBoundingSphere()
      group.add(mesh)
    })
  }, undefined, error => console.warn('A prop did not load: ' + name, error))
}
