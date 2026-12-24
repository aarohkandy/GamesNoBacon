// Needle Lane: what colour anything is. Dyed cloth hung high over the lane, black until light falls on it,
// the dyers' hanks, vats and wringer, and the foundry mouth at the end with its last embers.
// Imports nothing from the game: everything comes through kit (ART-KIT.md).
import { flares, glints, since } from './finale.js'

const WARM = 0xffc084, FIRE = 0xffa45c, FROST = 0xc4d6ff, PALE = 0xffd6a8
const MADDER = 0x5c241f, INDIGO = 0x1d2640, SAFFRON = 0x7a571f, UNDYED = 0x777062
const DYES = [MADDER, INDIGO, SAFFRON, UNDYED]
// Two work lamps on the drying gantry, above the cloth: they show its colour from above.
const HIGH = [[-2, 6.75, 12], [6, 6.75, 14]]

export const mood = {
  word: 'cold', map: 'ridge',
  // Very little from everywhere: your throw is what paints the lane.
  fill: [0.05, 0.05, 0.07], floor: [0.0018, 0.0027, 0.0047], litFill: [0.363, 0.330, 0.380], fog: 0x0b0c10, litFog: 0x18120f, density: .014,
  rim: 0xc4d6ff, tint: FROST,
  spot: { at: [11.35, 1.25, 12.2], to: [-10, 1.3, 11.4], colour: 0xff6a1f, intensity: 110, angle: .75, penumbra: .8, distance: 34, decay: 1.25 },
  lamps: [
    [4.6, 3.7, 16.1, 2.5, 13, FROST, { post: true }],
    [11.2, 1.1, 12.2, 1.6, 7, FIRE],
    [11.2, 1.6, 12.2, 2.2, 10, FIRE, { wake: true }],
    [7.4, 3.4, 15.4, 1.2, 9, WARM, { wake: true, post: true }],
    ...HIGH.map(([x, y, z]) => [x, y, z, .5, 5, PALE]),
  ],
  steam: [[11.5, .9, 12.2, 2.4, .35, .7, .09, .35], [2.6, .05, 15.6, .5, 1.8, 1.8, .06, 0]],
}

// Lengths out of the dye bath, four side by side so no two hang alike: taken up unevenly, run down where they
// drained, sodden and near black toward the foot with a pale salt line where the wet stops.
function dyed(T) {
  const n = 256, wide = n*4, data = new Uint8Array(wide*n*4)
  let seed = 77
  const r = () => (seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296
  const grid = Float32Array.from({ length: 32*32 }, r)
  const noise = (x, y) => {
    const i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, u = a*a*(3 - 2*a), v = b*b*(3 - 2*b)
    const at = (p, q) => grid[((q % 32 + 32) % 32)*32 + (p % 32 + 32) % 32]
    return (at(i, j)*(1 - u) + at(i + 1, j)*u)*(1 - v) + (at(i, j + 1)*(1 - u) + at(i + 1, j + 1)*u)*v
  }
  for (let y = 0; y < n; y++) for (let x = 0; x < wide; x++) {
    const which = Math.floor(x/n), u = (x % n)/(n - 1), v = y/(n - 1), o = which*9.7
    // the dye took in clouds
    let k = .84 + .62*(noise(u*3 + o, v*4) - .5) + .28*(noise(u*11 + o, v*13) - .5) + (x % 3 === 0 ? -.05 : 0) + (y % 3 === 0 ? -.04 : 0) + (r() - .5)*.08
    // long runs where it drained
    const run = noise(u*27 + o, v*1.3 + o)
    k *= 1 - .55*Math.max(0, run - .58)/.42*(1 - .6*v)
    // gathered at the wire
    k *= 1 - .35*Math.max(0, v - .93)/.07
    // soaked: the water has wicked up unevenly
    const line = .26 + .12*which/3 + .34*(noise(u*2.6 + o, 8.1) - .5) + .07*(noise(u*13, 3.3 + o) - .5), soak = line - v
    if (soak > 0) k *= .56 - .2*Math.min(1, soak/.2)
    else if (soak > -.022) k *= 1.34
    const edge = Math.min(u, 1 - u)
    if (edge < .03) k *= .66
    const c = Math.max(0, Math.min(255, k*255))
    data.set([c, c, c, 255], (y*wide + x)*4)
  }
  const map = new T.DataTexture(data, wide, n)
  map.magFilter = T.LinearFilter
  map.minFilter = T.LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.anisotropy = 4
  map.needsUpdate = true
  return map
}

// One length hanging wet over its wire: held at two pegs, gathered into pleats by its own weight, one corner
// dragged lower by the water in it, the hem uneven and here and there torn. u across, h down, both 0 to 1.
function drape(T, width, height, key) {
  const nx = Math.ceil(width*24), ny = Math.ceil(height*9)
  const g = new T.PlaneGeometry(1, 1, nx, ny), p = g.attributes.position, uv = g.attributes.uv
  const hang = new Float32Array(p.count), shade = new Float32Array(p.count)
  const any = i => { const q = Math.sin(key*12.9898 + i*78.233)*43758.5453; return q - Math.floor(q) }
  const folds = 2.2 + any(1)*2.4, pinch = .12 + any(2)*.24, low = .15 + any(3)*.7, sagged = .1 + any(4)*.28
  const variant = Math.floor(any(5)*4), flip = any(6) > .5
  for (let i = 0; i < p.count; i++) {
    const u = uv.getX(i), h = 1 - uv.getY(i), down = Math.min(1, h/.55), grown = down*down*(3 - 2*down)
    const warped = u + .07*Math.sin(u*7 + any(7)*6) + .03*Math.sin(u*17 + any(8)*6)
    const phase = warped*folds*Math.PI*2 + any(9)*6 + 1.1*h*Math.sin(h*2.3 + u*3 + any(10)*6)
    const wave = Math.sin(phase) + .34*Math.sin(2.3*phase + any(11)*6)
    const deep = width*(.022 + .085*grown)*(.55 + .7*(.5 + .5*Math.sin(u*5.3 + any(12)*6)))
    const gathered = 1 - pinch*Math.sin(Math.min(1, h*1.2)*Math.PI*.78) - .05*h
    const x = (u - .5)*width*gathered + deep*.45*Math.cos(phase) + .07*Math.sin(h*4 + any(13)*6)*h
    const y = -h*height - .08*Math.sin(u*Math.PI)*(1 - h)*(1 - h)
      - h*h*h*(sagged*Math.exp(-(((u - low)/.24)**2)) + (any(14) - .5)*.34*(u - .5))
      + (h > .985 ? .05*Math.sin(u*37 + key) + .03*Math.sin(u*89) + (Math.sin(u*11 + any(15)*6) > .93 ? .13 : 0) : 0)
    const z = deep*wave*Math.min(1, h*14)
    const twist = (any(16) - .5)*1.3*h*h
    p.setXYZ(i, x*Math.cos(twist) - z*Math.sin(twist), y, x*Math.sin(twist) + z*Math.cos(twist))
    uv.setXY(i, (variant + .004 + .992*(flip ? 1 - u : u))/4, 1 - h)
    hang[i] = h
    // the inside of a pleat sees little of the sky
    shade[i] = (1 + .34*Math.max(-1.1, Math.min(.8, wave))*(.35 + .65*grown))*(.82 + .36*any(17))
  }
  g.setAttribute('hang', new T.BufferAttribute(hang, 1))
  g.setAttribute('shade', new T.BufferAttribute(shade, 1))
  g.computeVertexNormals()
  return g
}

// What this place asks of the kit's cloth (blackout-places.js sheet()), changed on the way to the shader.
function mend(material) {
  const before = material.onBeforeCompile, key = material.customProgramCacheKey()
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer)
    // Unlit it is nearly black; your light gives it its colour.
    shader.fragmentShader = shader.fragmentShader.replace('hit*.55', 'min(hit*6., 1.5)')
      // The street's own lamps barely touch the dye; what you throw meets all of it.
      .replace('lampE * shade * facing * diffuseColor.rgb', 'lampE * shade * facing * diffuseColor.rgb * .28')
      .replace('lampE * .32', 'lampE * .16')
      // light comes through the dry upper cloth, hardly through the sodden foot
      .replace('float thin = ', 'float thin = mix(1.5, .25, smoothstep(.3, .85, vHang)) * ').replace('transformed.z += hang', 'transformed += objectNormal*hang')
  }
  material.customProgramCacheKey = () => key + '-dyed'
}

export function build({ T, add, box, rod, glow, rand, dress, group, sheet }) {
  const ball = (r, x, y, z, detail = 0) => new T.IcosahedronGeometry(r, detail).translate(x, y, z)

  // ---- The drying gantry: timber on the south side, wires across to the arcade roof, the cloth. ----
  const WIRES = [-5.6, -1.6, 3.2, 7.8]
  const wireY = (x, z) => { const t = (z - 7.4)/(18.3 - 7.4); return 6.72 - .28*4*t*(1 - t) + .02*Math.sin(x*3) }
  dress('needle-lane', () => {
    for (const x of [-7.8, 1, 9.8]) {
      rod('planks', [x, 0, 18.35], [x, 7.1, 18.35], .09, 0x55432f, 8)
      rod('planks', [x, 5.4, 18.35], [x + 1.2, 6.85, 18.35], .05, 0x55432f, 6)
      rod('planks', [x, 5.4, 18.35], [x - 1.2, 6.85, 18.35], .05, 0x55432f, 6)
    }
    box('planks', 1, 6.9, 18.35, 18.4, .16, .14, 0x5e4a34, .02)
    for (const x of WIRES) {
      let from = [x, 6.82, 7.4]
      for (let i = 1; i <= 10; i++) {
        const z = 7.4 + 1.09*i, to = [x, i === 10 ? 6.86 : wireY(x, z), z]
        rod('trim', from, to, .012, 0x8a8a80, 4)
        from = to
      }
    }
    for (const [x, y, z] of HIGH) {
      rod('trim', [x, y + .5, z], [x, y + .12, z], .008, 0x8a8a80, 4)
      add('iron', new T.ConeGeometry(.22, .14, 12).translate(x, y + .1, z), 0x3a3a36)
      glow(ball(.055, x, y, z, 1), 'needle-lane', [2.2, 1.7, 1.2], [3, 2.2, 1.4])
    }
  })

  // Lengths: [wire, along it, width, length, dye]. They hang clear of the walk (hem 3.2 and up).
  const HUNG = [
    [0, 8.7, 1.3, 3.0, 0], [0, 11.0, 1.0, 2.0, 2], [0, 14.6, 1.5, 3.25, 1], [0, 16.7, .95, 2.5, 3],
    [1, 8.4, 1.0, 2.4, 1], [1, 10.4, 1.5, 3.3, 0], [1, 13.0, .9, 1.8, 3], [1, 15.9, 1.4, 3.1, 2],
    [2, 9.3, 1.6, 2.6, 2], [2, 11.6, 1.0, 3.2, 1], [2, 14.1, 1.3, 2.2, 0], [2, 16.5, 1.2, 3.3, 1],
    [3, 8.8, 1.2, 3.25, 3], [3, 11.1, 1.4, 2.3, 0], [3, 13.9, 1.0, 3.0, 2], [3, 16.3, 1.5, 2.8, 0],
  ]
  const cloth = dyed(T), sheets = []
  // All the cloth that lets the same light through is one mesh: one draw.
  function stitch(meshes) {
    const parts = meshes.map(mesh => {
      const g = mesh.geometry.toNonIndexed()
      mesh.updateMatrix()
      g.applyMatrix4(mesh.matrix)
      const colour = new Float32Array(g.attributes.position.count*3)
      for (let i = 0; i < colour.length; i += 3) {
        mesh.material.color.toArray(colour, i)
        for (let k = 0; k < 3; k++) colour[i + k] *= g.attributes.shade.getX(i/3)
      }
      g.setAttribute('color', new T.BufferAttribute(colour, 3))
      mesh.removeFromParent()
      return g
    })
    const all = new T.BufferGeometry()
    for (const [name, size] of [['position', 3], ['normal', 3], ['uv', 2], ['hang', 1], ['color', 3]]) {
      const data = new Float32Array(parts.reduce((n, g) => n + g.attributes[name].array.length, 0))
      let from = 0
      for (const g of parts) { data.set(g.attributes[name].array, from); from += g.attributes[name].array.length }
      all.setAttribute(name, new T.BufferAttribute(data, size))
    }
    const material = meshes[0].material
    material.color.set(0xffffff)
    material.vertexColors = true
    material.normalMap = null
    material.roughness = .86
    material.map = cloth
    mend(material)
    const whole = new T.Mesh(all, material)
    whole.name = 'cloth'
    whole.receiveShadow = true
    group.add(whole)
  }
  // One length over a wire: top middle, facing yaw.
  function length(x, top, z, width, high, dye, yaw, key) {
    const height = Math.min(high, top - 3.2), facing = yaw + (rand() - .5)*.34
    const tint = () => new T.Color(DYES[dye]).multiplyScalar(.8).getHex()
    const hung = (at, wide, long, turned, seed, sway) => {
      const mesh = sheet({ at, width: wide, height: long, yaw: turned, colour: tint(), sway, through: .34 })
      mesh.geometry.dispose()
      mesh.geometry = drape(T, wide, long, seed)
      sheets.push(mesh)
    }
    hung([x, top, z], width, height, facing, key, .1)
    const c = Math.cos(yaw), s = Math.sin(yaw)
    for (const side of [-.42, .42]) rod('planks', [x + c*side*width, top + .05, z - s*side*width], [x + c*side*width, top - .06, z - s*side*width], .016, 0x9a7c50, 4)
    // Thrown over the wire: on some the short end shows behind.
    if (Math.abs(Math.sin(key*3.1)) > .8) {
      hung([x - s*.09, top, z - c*.09], width*.8, height*(.3 + .25*Math.abs(Math.sin(key*4.7))), facing + Math.PI, key + 31, .12)
    }
  }
  for (const [wire, z, width, high, dye] of HUNG) length(WIRES[wire], wireY(WIRES[wire], z) - .02, z, width, high, dye, -Math.PI/2, z + wire*3.7)

  // The same trade goes on down the lane: across the second stop's street and the foundry yard.
  const strung = (a, b, yaw, list) => {
    const from = new T.Vector3(...a), to = new T.Vector3(...b)
    const at = t => from.clone().lerp(to, t).add(new T.Vector3(0, -.22*4*t*(1 - t), 0))
    for (let i = 0; i < 8; i++) rod('trim', at(i/8).toArray(), at((i + 1)/8).toArray(), .012, 0x8a8a80, 4)
    for (const [t, width, high, dye] of list) { const q = at(t); length(q.x, q.y - .02, q.z, width, high, dye, yaw, q.x*1.3 + q.z) }
  }
  for (const [x, z] of [[-14.7, -9], [-14.7, -13], [-26.5, -7.4], [-29.4, -7.4]]) rod('planks', [x, 0, z], [x, 6.2, z], .08, 0x55432f, 8)
  strung([-14.7, 6.05, -9], [-9.5, 6.2, -9], 0, [[.22, 1.1, 2.6, 1], [.52, 1.4, 1.9, 0], [.8, .9, 2.9, 3]])
  strung([-14.7, 6.0, -13], [-9.5, 6.2, -13], 0, [[.18, 1.3, 2.4, 2], [.48, 1.0, 2.7, 0], [.76, 1.5, 2.2, 1]])
  strung([-26.5, 6.1, -7.4], [-26.5, 6.0, -16], Math.PI/2, [[.2, 1.2, 2.7, 0], [.47, .95, 1.8, 3], [.73, 1.4, 2.5, 1]])
  strung([-29.4, 6.05, -7.4], [-29.4, 5.9, -16], Math.PI/2, [[.3, 1.5, 2.3, 2], [.62, 1.1, 2.6, 0], [.85, .9, 2.0, 1]])
  stitch(sheets)
  // The ending: firelight runs up the lane from the foundry and every length takes its own colour from it.
  const roused = { value: 0 }
  {
    const material = /** @type {any} */ (sheets[0].material), before = material.onBeforeCompile, key = material.customProgramCacheKey()
    material.onBeforeCompile = (shader, renderer) => {
      before.call(material, shader, renderer)
      shader.uniforms.roused = roused
      shader.fragmentShader = 'uniform float roused;\n' + shader.fragmentShader.replace('#include <opaque_fragment>', `
        if (roused > 0.) {
          float due = clamp((lampPos.x + 34.)*.15, 0., 2.6) + .2;
          outgoingLight += diffuseColor.rgb*smoothstep(due, due + .5, roused)*vec3(1.7, 1.15, .8)*(.45 + .75*vHang*vHang)*(1. + .08*sin(roused*9. + lampPos.z*2.));
        }
        #include <opaque_fragment>`)
    }
    material.customProgramCacheKey = () => key + '-roused'
  }

  // ---- Hanks on racks along both edges, the four dyes. ----
  const hank = (x, y, z, tint, long) => {
    const drop = .55*long, lean = (rand() - .5)*.12
    for (let k = 0; k < 5; k++) {
      const a = (rand() - .5)*.14, b = (rand() - .5)*.12, d = drop*(.8 + rand()*.25)
      const loop = new T.CatmullRomCurve3([[a*.3, 0, b*.3], [a - .05, -d*.3, b], [a + lean - .06, -d*.82, b], [a + lean, -d, b*.6], [a + lean + .06, -d*.8, b], [a + .04, -d*.3, b], [a*.3, 0, -b*.3]]
        .map(([px, py, pz]) => new T.Vector3(x + px, y + py, z + pz)))
      add('tarp', new T.TubeGeometry(loop, 9, .016 + rand()*.009, 3), tint)
    }
    // the tie, and a tail that slipped it
    add('tarp', new T.CylinderGeometry(.05, .04, .06, 7).translate(x + lean*.3, y - drop*.22, z), tint)
    if (rand() < .5) rod('tarp', [x + lean, y - drop*.8, z], [x + lean + (rand() - .5)*.2, y - drop*(1.15 + rand()*.3), z + .03], .008, tint, 3)
  }
  dress('needle-lane', () => {
    for (const [x0, x1, z] of [[-6.2, 5.8, 8.05], [-7.2, 1.4, 17.85]]) {
      for (const x of [x0, (x0 + x1)/2, x1]) {
        rod('planks', [x, 0, z - .22], [x, 2.12, z], .035, 0x5a4632, 6)
        rod('planks', [x, 0, z + .22], [x, 2.12, z], .035, 0x5a4632, 6)
      }
      rod('planks', [x0 - .2, 2.1, z], [x1 + .2, 2.1, z], .035, 0x6a5238, 8)
      for (let x = x0 + .2, i = 0; x < x1 - .1; x += rand() < .14 ? .65 : .17 + rand()*.12, i++)
        hank(x, 2.11, z + (rand() - .5)*.06, DYES[Math.floor(i/4 + z) % 4], 1.25 + rand()*.95)
    }

    // ---- The wringer: two iron rollers in an oak frame, a red length half through. ----
    const X = -3.75, Z = 10.7
    for (const s of [-1, 1]) {
      box('planks', X, .9, Z + s*.9, .16, 1.8, .13, 0x6a5238, .02)
      box('planks', X, .07, Z + s*.9, .85, .14, .16, 0x55432f, .02)
      rod('planks', [X - .34, .1, Z + s*.9], [X, .75, Z + s*.9], .035, 0x55432f, 6)
      for (const y of [1.2, 1.52]) box('iron', X - .085, y, Z + s*.9, .02, .14, .17, 0x6a6258, .006)
    }
    box('planks', X, 1.83, Z, .18, .14, 2, 0x5e4a34, .025)
    box('planks', X, .55, Z, .1, .1, 1.8, 0x55432f, .02)
    for (const y of [1.2, 1.52]) rod('iron', [X, y, Z - .88], [X, y, Z + .88], .15, 0x8a8a88, 18)
    add('iron', new T.TorusGeometry(.3, .028, 6, 28).translate(X, 1.2, Z + 1.06), 0x6a5a50)
    for (let k = 0; k < 4; k++) rod('iron', [X - .29*Math.cos(k*.79), 1.2 - .29*Math.sin(k*.79), Z + 1.06], [X + .29*Math.cos(k*.79), 1.2 + .29*Math.sin(k*.79), Z + 1.06], .014, 0x6a5a50, 4)
    rod('planks', [X + .29, 1.2, Z + 1.06], [X + .29, 1.2, Z + 1.24], .03, 0x8a6a44, 8)
    // The cloth: in folds on the far side, between the rollers, hanging heavy and pooled on this side.
    const run = [[.62, .72], [.34, 1.1], [.08, 1.36], [-.16, 1.34], [-.3, 1.05], [-.36, .65], [-.42, .24], [-.55, .06], [-.82, .04]]
    const red = new T.PlaneGeometry(1.35, 1, 24, run.length - 1).toNonIndexed(), p = red.attributes.position
    for (let i = 0; i < p.count; i++) {
      const u = p.getX(i), k = Math.round((.5 - p.getY(i))*(run.length - 1)), [dx, y] = run[k]
      const fold = Math.sin(u*17 + k*.7)*.035 + Math.sin(u*41)*.012
      p.setXYZ(i, X + dx + (k > 3 ? fold : fold*.3), y + (k > 6 ? Math.abs(fold) : 0), Z + u*(1 - .22*Math.min(1, k/6)))
    }
    red.computeVertexNormals()
    add('tarp', red, MADDER)

    // ---- Two vats, a red bath and a blue one. ----
    for (const [x, z] of VATS) {
      const n = 22
      for (let i = 0; i < n; i++) {
        const a = i/n*Math.PI*2
        add('planks', new T.BoxGeometry(.2, .66 + rand()*.04, .06).rotateY(Math.PI/2 - a).translate(x + Math.cos(a)*.68, .34, z + Math.sin(a)*.68), [0x6a5138, 0x55412e, 0x614a34][i % 3])
      }
      for (const y of [.14, .55]) add('iron', new T.CylinderGeometry(.722, .722, .06, 32, 1, true).translate(x, y, z), 0x4a423a)
      // a paddle left standing in it, and a length lying over the side
      rod('planks', [x + .2, .2, z - .1], [x + .75, 1.55, z - .5], .028, 0x8a6a48, 8)
    }
  })

  // The bath itself: flat, dark and glossy, so it holds whatever light there is.
  for (const [i, [x, z]] of VATS.entries()) {
    const liquid = new T.Mesh(new T.CircleGeometry(.66, 36).rotateX(-Math.PI/2), new T.MeshStandardMaterial({ color: i ? 0x17225c : 0x5c0d0a, roughness: .16, metalness: .15 }))
    liquid.position.set(x, .585, z)
    group.add(liquid)
  }

  // ---- Drips off the cloth, and the rings they make. ----
  const DRIPS = 44
  const drops = new T.InstancedMesh(new T.OctahedronGeometry(1).scale(.01, .055, .01), new T.MeshBasicMaterial({ color: 0x4a5570 }), DRIPS)
  const rings = new T.InstancedMesh(new T.RingGeometry(.82, 1, 24).rotateX(-Math.PI/2), new T.MeshBasicMaterial({ color: 0x283048, transparent: true, opacity: .5, depthWrite: false, blending: T.AdditiveBlending }), DRIPS)
  drops.frustumCulled = rings.frustumCulled = false
  const fall = Array.from({ length: DRIPS }, (_, i) => {
    const [x, y, z] = i < 6 ? [VATS[i % 2][0] + (rand() - .5)*.7, .59, VATS[i % 2][1] + (rand() - .5)*.7] : [WIRES[i % 4] + (rand() - .5)*.3, .015, 8.4 + rand()*9]
    return { x, y, z, from: i < 6 ? 2.6 : 3.35, phase: rand()*5, every: 1.6 + rand()*2.4 }
  })
  group.add(drops, rings)

  // ---- Sparks out of the foundry mouth. ----
  const SPARKS = 46
  const sparks = new T.InstancedMesh(new T.OctahedronGeometry(1), new T.MeshBasicMaterial({ color: new T.Color(5, 1.6, .25) }), SPARKS)
  sparks.frustumCulled = false
  const flight = Array.from({ length: SPARKS }, () => ({ u: (rand() - .5)*1.7, phase: rand()*9, every: 1.8 + rand()*3, drift: rand()*6 }))
  group.add(sparks)

  // ---- Needle Lane: the foundry mouth, cold but for one dying bed of embers ----
  // It is built facing -z at the origin and turned onto the west face of the works, where you meet it head on.
  {
    const x = 0, face = 0
    const turn = g => g.rotateY(Math.PI/2).translate(12, 0, 12.2)
    const at = ([u, v, w]) => [12 + w, v, 12.2 - u]
    const put = (key, g, tint) => add(key, turn(g), tint)
    const slab = (key, u, v, w, wide, high, deep, tint, bevel) => box(key, 12 + w, v, 12.2 - u, deep, high, wide, tint, bevel)
    const bar = (key, a, b, r, tint, sides) => rod(key, at(a), at(b), r, tint, sides)
    const ember = (g, asleep, lit) => glow(turn(g), 'needle-lane', asleep, lit)
    slab('leaf', x, 1.75, face - .04, 2.9, 3.5, .05, 0x030201)
    for (const s of [-1, 1]) {
      for (let y = .16, i = 0; y < 2.2; y += .29, i++) slab('brick', x + s*(1.68 + (i%2)*.03), y, face - .3, .6, .27, .55, [0xa87a68, 0x8a6258, 0x74605a][i%3], .025)
      // The iron doors, swung back and left open.
      const door = new T.BoxGeometry(1.15, 2.3, .07).translate(s*.57, 0, 0).rotateY(s*-.55).translate(x + s*1.98, 1.4, face - .55)
      put('iron', door, 0x5a4c44)
      for (const y of [.55, 1.4, 2.25]) put('trim', new T.BoxGeometry(1.1, .09, .03).translate(s*.57, 0, -.05).rotateY(s*-.55).translate(x + s*1.98, y, face - .55), 0x8a7a6a)
    }
    for (let i = 0; i <= 14; i++) {
      const a = Math.PI*i/14
      put('brick', new T.BoxGeometry(.56, .33, .56).rotateZ(a).translate(x + Math.cos(a)*1.66, 2.2 + Math.sin(a)*1.66, face - .3), i%2 ? 0xb08472 : 0x80605a)
    }
    slab('iron', x, 4.3, face - .42, 4.5, .2, .85, 0x3a3430, .04)
    slab('concrete', x, .24, face - .42, 2.8, .48, .8, 0x6a625a, .04)
    for (let i = 0; i < 150; i++) {
      const u = (rand() - .5)*2.3, v = (rand() - .5)*.56, high = .5 + .1*(1 - (u/1.2)**2) + rand()*.09
      const g = ball(.045 + rand()*.06, x + u, high, face - .42 + v)
      // One corner still alive; the rest is clinker and grey ash.
      const hot = Math.hypot(u + .25, v*2)
      if (hot < .72 && rand() < .7) ember(g, [2.2*(1 - hot), .5*(1 - hot), .09*(1 - hot)], [4.2, 1.5, .3])
      else if (rand() < .3) ember(g, [.14, .025, .006], [2.6, .75, .12])
      else put('leaf', g, rand() < .5 ? 0x4a4440 : 0x1c1816)
    }
    // The chimney above, without its smoke: tall enough to stand against the slot of sky.
    for (let i = 0; i < 19; i++) slab('brick', x, 5 + i*.66, face + 1.1, 1.55 - i*.032, .65, 1.55 - i*.032, i%2 ? 0x8a6a62 : 0x7a5c56, .03)
    for (const y of [5.9, 9.5, 13.4, 16.6]) slab('iron', x, y, face + 1.1, 1.66 - (y - 5)*.048, .1, 1.66 - (y - 5)*.048, 0x2e2a28)
    slab('concrete', x, 17.5, face + 1.1, 1.15, .18, 1.15, 0x5a5650, .03)
    // A ladle on its chain, and the long irons left leaning.
    bar('iron', [2.3, 4.3, face - .1], [2.5, 3.5, face - .75], .05, 0x4a4440, 6)
    for (let y = 3.5; y > 2.1; y -= .13) put('trim', new T.TorusGeometry(.055, .012, 4, 8).rotateY((y*23) % 3).translate(2.5, y, face - .75), 0x6a625a)
    put('iron', new T.CylinderGeometry(.44, .3, .62, 12, 1, true).rotateZ(.22).translate(2.5, 1.75, face - .75), 0x6a4a3a)
    for (const s of [0, 1, 2]) bar('iron', [-2.25 + s*.13, 0, face - .55 - s*.06], [-2.1 + s*.19, 2.5 + s*.2, face - .06], .022, 0x6a6258, 5)
  }

  const m = new T.Matrix4(), none = new T.Matrix4().makeScale(0, 0, 0)
  // Her fire is back: behind the foundry's lattice (the lodge's east face, x -31.5) the panes take the furnace
  // from the floor up, and its stacks throw sparks into the night.
  const furnace = (() => {
    const panes = [], FACE = -31.42
    for (const [z0, z1] of [[-15.3, -13.4], [-12.6, -10.7]]) for (let row = 0; row < 4; row++) for (let col = 0; col < 3; col++) {
      const k = [1, .8, .55, .4][row]
      panes.push({ at: [FACE, .75 + row*.86, z0 + (col + .5)*(z1 - z0)/3], yaw: Math.PI/2, delay: .25 + row*.45 + rand()*.35, colour: [2.3*k, .7*k*k + .07, .07*k*k] })
    }
    const fire = glints(T, 'foundry panes', panes, { shape: new T.PlaneGeometry(.54, .74), over: .7 })
    const sparks = flares(T, Array.from({ length: 12 }, (_, i) => ({ from: [-32.2, 4.6, -15 + (i*7 % 12)*.4], to: [-30.9 - (i % 3)*.4, 6.6 + (i % 4)*.9, -15 + (i*5 % 12)*.42], at: 1.4 + i*.27, colour: [3.6, 1.4, .25] })), { stars: 60, size: .12, spread: 1.8 })
    group.add(fire.group, sparks.points)
    return [fire, sparks]
  })()

  return {
    frame(dt, time, state) {
      fall.forEach((d, i) => {
        const t = (time + d.phase) % d.every, down = Math.sqrt((d.from - d.y)/4.9)
        drops.setMatrixAt(i, t < down ? m.makeTranslation(d.x, d.from - 4.9*t*t, d.z) : none)
        const age = (t - down)/.7
        const r = .03 + .16*age
        rings.setMatrixAt(i, age > 0 && age < 1 ? m.makeScale(r*(1 - age*age*.3), 1, r*(1 - age*age*.3)).setPosition(d.x, d.y + .004, d.z) : none)
      })
      drops.instanceMatrix.needsUpdate = rings.instanceMatrix.needsUpdate = true
      roused.value = since('needle-lane', dt)
      for (const part of furnace) part.update(roused.value)
      // The embers breathe; lit, they throw more.
      const breath = .75 + .18*Math.sin(time*1.9) + .07*Math.sin(time*7.3)
      flight.forEach((f, i) => {
        const age = ((time + f.phase) % f.every)/f.every
        const k = .014*(1 - age)*(state.woken ? 1.4 : .8)
        if (!state.woken && i % 2) return sparks.setMatrixAt(i, none)
        m.makeScale(k, k*2.4, k).setPosition(11.45 - age*age*1.6 + Math.sin(time*2 + f.drift)*.12*age, .65 + age*2.9, 12.2 + f.u*(1 - age*.5) + Math.sin(time*3.1 + f.drift)*.1*age)
        sparks.setMatrixAt(i, m)
      })
      sparks.instanceMatrix.needsUpdate = true
      const spot = state.spot
      if (spot && state.stop === 1) {
        // The second stop's lamps go out and the foundry's is out of reach: the place lamp, unused there, stays
        // faint on the house fronts beside the lane. High and aside, so who comes is still found by your hand.
        spot.position.set(...ASIDE.at)
        spot.target.position.set(...ASIDE.to)
        spot.target.updateMatrixWorld()
        spot.color.set(FROST)
        spot.angle = ASIDE.angle
        spot.penumbra = 1
        spot.intensity = ASIDE.intensity
      } else if (spot && spot.intensity > 0 && spot.color.r > spot.color.b*3) spot.intensity = mood.spot.intensity*breath
    },
  }
}

const VATS = [[-4.9, 8.9], [-6.1, 15.1]]
const ASIDE = { at: [-11.5, 6.5, -2.5], to: [-7.5, 1.5, -10], angle: .8, intensity: 30 }
