// South Quay: who is behind the cloth. Two lines of washing with a lantern behind them, the ferry road's
// dead posts, a gull on its bollard. Imports nothing from the game: everything comes through kit (ART-KIT.md).
const WARM = 0xffc084, PALE = 0xffd6a8
// The storm lantern behind the washing: what throws the crew's shadows on it.
const LANTERN = [-3.6, 2.4, 9.6]

export const mood = {
  word: 'waiting', map: 'ridge',
  fill: [0.24, 0.25, 0.46], floor: [0.0017, 0.0024, 0.0048], litFill: [0.330, 0.363, 0.512], fog: 0x232a3c, litFog: 0x211e26, density: .022,
  rim: 0x9db6e8,
  spot: { at: LANTERN, to: [1.2, 1, 22], colour: 0xffb266, intensity: 64, angle: 1.1, penumbra: .7, distance: 26 },
  lamps: [
    [-3.4, 3.15, 9.2, 2.7, 13, WARM, { post: true }],
    [-9.2, 3.45, 11.25, .4, 4.5, PALE],
    [2.6, 3.3, 11.6, 1.2, 8, WARM, { wake: true, post: true }],
    [-7.6, 3.2, 12.2, 1.1, 8, WARM, { wake: true, post: true }],
  ],
  steam: [[-1.2, .1, 9.8, 1.7, 1.2, 1.5, .07, .8], [-4.6, .1, 10, 1.5, 1, 1.3, .06, .8]],
}

// Washed linen as it really is: the square creases from the fold, a stitched hem, darker where it is
// still wet, a few old marks. One picture, multiplied over each cloth's own colour.
function linen(T) {
  const n = 256, data = new Uint8Array(n*n*4)
  let seed = 1234
  const r = () => (seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296
  const grid = Float32Array.from({ length: 32*32 }, r)
  const noise = (x, y) => {
    const i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, u = a*a*(3 - 2*a), v = b*b*(3 - 2*b)
    const at = (p, q) => grid[((q % 32 + 32) % 32)*32 + (p % 32 + 32) % 32]
    return (at(i, j)*(1 - u) + at(i + 1, j)*u)*(1 - v) + (at(i, j + 1)*(1 - u) + at(i + 1, j + 1)*u)*v
  }
  const marks = Array.from({ length: 7 }, () => [r(), r()*.8, .025 + r()*.06, .08 + r()*.14])
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const u = x/(n - 1), v = y/(n - 1)
    let k = .86 + .1*(noise(u*6, v*9) - .5) + .08*(noise(u*23, v*31) - .5)
    // weave, warp and weft
    k += (x % 3 === 0 ? -.045 : 0) + (y % 3 === 0 ? -.035 : 0) + (r() - .5)*.05
    // creases: a ridge of light with its shadow beside it
    for (const [p, c] of [[u, .34], [u, .67], [v, .28], [v, .52], [v, .76]]) {
      const d = (p - c - .012*(noise(u*9, v*9) - .5))*n
      if (Math.abs(d) < 3) k += d < 0 ? .1*(1 - -d/3) : -.11*(1 - d/3)
    }
    // hems, doubled cloth
    const edge = Math.min(u, 1 - u, v*1.3, (1 - v)*1.3)
    if (edge < .035) k *= edge > .026 && (x + y) % 6 < 3 ? .6 : .8
    // still wet at the bottom, with its tide line
    const wet = .26 + .12*noise(u*5, 3.3) - v
    if (wet > 0) k *= .72 + (wet < .02 ? -.1 : 0)
    for (const [mx, my, mr, dark] of marks) {
      const d = Math.hypot(u - mx, v - my)/mr
      if (d < 1) k *= 1 - dark*(1 - d*d*.4)
    }
    // runs of water from the pegs
    k *= 1 - .12*Math.max(0, noise(u*40, 1.7) - .62)*3*v
    const c = Math.max(0, Math.min(255, k*255))
    data.set([c, c*.985, c*.955, 255], (y*n + x)*4)
  }
  const map = new T.DataTexture(data, n, n)
  map.magFilter = T.LinearFilter
  map.minFilter = T.LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.anisotropy = 4
  map.needsUpdate = true
  return map
}

// Who stands between the lantern and the cloth. The place lamp's shadow map is not redrawn in the town,
// so the cloth works the shadow out itself: the line from each thread to the lantern against a few rods
// laid along each person's own bones. Posed, soft with distance, no shadow map.
const RODS = 30
const behind = { rodA: { value: null }, rodB: { value: null }, rods: { value: 0 }, lantern: { value: null } }
// [from, to, thickness]
const BODY = [['pelvis', 'neck', .17], ['neck', 'head', .11, 1.3], ['l thigh', 'l calf', .085], ['l calf', 'l foot', .065],
  ['r thigh', 'r calf', .085], ['r calf', 'r foot', .065], ['l upperarm', 'l forearm', .06], ['l forearm', 'l hand', .045],
  ['r upperarm', 'r forearm', .06], ['r forearm', 'r hand', .045]]
const SHADOW = `
uniform vec4 rodA[${RODS}], rodB[${RODS}];
uniform int rods;
uniform vec3 lantern;
float whoStands(vec3 p){
  float open = 1.;
  vec3 u = lantern - p;
  for (int i = 0; i < ${RODS}; i++) {
    if (i >= rods) break;
    vec3 a = rodA[i].xyz, v = rodB[i].xyz - a, w = p - a;
    float uu = dot(u, u), uv = dot(u, v), vv = max(dot(v, v), 1e-5), uw = dot(u, w), vw = dot(v, w);
    float s = clamp((uv*vw - vv*uw)/max(uu*vv - uv*uv, 1e-5), 0., 1.);
    float t = clamp((uv*s + vw)/vv, 0., 1.);
    s = clamp((uv*t - uw)/uu, 0., 1.);
    float d = length(w + u*s - v*t), soft = .012 + .12*s;
    open *= mix(1., smoothstep(rodA[i].w - soft, rodA[i].w + soft, d), step(.012, s));
  }
  return open;
}
`

// The kit's cloth shader names a variable `cast`, a reserved word in GLSL, and so never compiles
// (blackout-places.js, another owner's file). Rename it on the way through; does nothing once it is fixed.
function mend(material) {
  const before = material.onBeforeCompile, key = material.customProgramCacheKey()
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer)
    Object.assign(shader.uniforms, behind)
    shader.fragmentShader = SHADOW + shader.fragmentShader.replace(/\bcast\b(?=[ .]=?)/g, 'castLamp')
      .replace('float thin =', '// (your own light washes the shadows off it)\n        float stands = mix(whoStands(lampPos), 1., clamp(dot(burst.rgb, vec3(2.)), 0., 1.));\n        glowThrough *= stands;\n        outgoingLight *= .2 + .8*stands;\n        float thin =')
      // The cloth is lit from behind: the street's own lamps give its near face little.
      .replace('lampE * shade * facing * diffuseColor.rgb', 'lampE * shade * facing * diffuseColor.rgb * .45')
      // The street lamps glow through only a little: the lantern does it, so that whoever stands between shows.
      .replace('lampE * .32', 'lampE * .08').replace('hit*.55', 'hit*2.4')
      // The folds stand out against the light: thinner where the cloth faces you.
      .replace('(glowThrough*thin*sheetThrough', '(glowThrough*thin*sheetThrough*(.25 + .75*pow(abs(dot(normal, normalize(vViewPosition))), 5.))').replace('transformed.z += hang', 'transformed += objectNormal*hang')
  }
  material.customProgramCacheKey = () => key + '-mended'
}

export function build({ T, add, box, rod, glow, letters, dress, group, sheet, load, uniforms, rand }) {
  const ball = (r, x, y, z, detail = 0) => new T.IcosahedronGeometry(r, detail).translate(x, y, z)
  const cloth = linen(T)
  behind.lantern.value = new T.Vector3(...LANTERN)
  behind.rodA.value = Array.from({ length: RODS }, () => new T.Vector4())
  behind.rodB.value = Array.from({ length: RODS }, () => new T.Vector4())
  // The night crew who are about, by their bones; looked up again twice a second.
  let bodies = [], looked = -1
  const where = new T.Vector3()
  function stand() {
    const now = performance.now()
    if (now - looked > 500) {
      looked = now
      let top = group
      while (top.parent) top = top.parent
      bodies = []
      top.traverse(o => {
        if (!o.name.startsWith('crew ')) return
        const bones = {}
        o.traverse(b => {
          if (!b.isBone) return
          const name = b.name.toLowerCase().replace(/_/g, ' ').replace(/^bip01 /, '')
          bones[{ 'hand l': 'l hand', 'hand r': 'r hand', 'neck 01': 'neck' }[name] || name] = b
        })
        if (bones.pelvis) bodies.push({ root: o, bones })
      })
    }
    let n = 0
    for (const { root, bones } of bodies) {
      let shown = true
      for (let o = root; o; o = o.parent) shown &&= o.visible
      root.getWorldPosition(where)
      if (!shown || n > RODS - BODY.length || Math.hypot(where.x + 3.6, where.z - 13.5) > 7) continue
      for (const [from, to, thick, over] of /** @type {[string, string, number, number?][]} */ (BODY)) {
        const past = over || 0
        const a = bones[from], b = bones[to]
        where.setFromMatrixPosition((a || bones.pelvis).matrixWorld)
        behind.rodA.value[n].set(where.x, where.y, where.z, a && b ? thick : 0)
        where.setFromMatrixPosition((b || bones.pelvis).matrixWorld)
        // the skull stands above its bone
        if (past) behind.rodB.value[n].set(where.x + (where.x - behind.rodA.value[n].x)*past, where.y + (where.y - behind.rodA.value[n].y)*past, where.z + (where.z - behind.rodA.value[n].z)*past, 0)
        else behind.rodB.value[n].set(where.x, where.y, where.z, 0)
        n++
      }
    }
    behind.rods.value = n
  }
  // Which part of the rectangle is cloth: a shirt, a pair of trousers. u across, v down from the line.
  const CUTS = {
    shirt: (u, v) => {
      const a = Math.abs(u - .5)
      if (v < .11 && a < .11 - v*.4) return false
      if (a > .29 && v > .38 + (a - .29)*.5) return false
      return !(a > .25 && a < .29 && v > .42)
    },
    trousers: (u, v) => !(v > .32 && Math.abs(u - .5) < .04 + (v - .32)*.16),
  }
  const sheets = []
  // All the cloth that lets the same light through is one mesh: one draw.
  function stitch(meshes) {
    const parts = meshes.map(mesh => {
      const { width, height, flip } = mesh.userData, uv = mesh.geometry.attributes.uv
      for (let i = 0; i < uv.count; i++) {
        const u = uv.getX(i)*1.2/width + .5
        uv.setXY(i, flip ? 1 - u : u, uv.getY(i)*1.2/height + 1)
      }
      const g = mesh.geometry.toNonIndexed()
      mesh.updateMatrix()
      g.applyMatrix4(mesh.matrix)
      const colour = new Float32Array(g.attributes.position.count*3)
      for (let i = 0; i < colour.length; i += 3) mesh.material.color.toArray(colour, i)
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
    material.map = cloth
    mend(material)
    const whole = new T.Mesh(all, material)
    whole.name = 'cloth'
    whole.receiveShadow = true
    group.add(whole)
  }
  // One thing on a line: top middle, size, colour; hung with two pegs.
  function hang(x, y, z, width, height, colour, /** @type {{ cut?: string, yaw?: number, through?: number }} */ { cut, yaw = 0, through = 1 } = {}) {
    const mesh = sheet({ at: [x, y, z], width, height, yaw, colour, sag: cut ? .012 : .13, folds: cut ? .03 : .085, sway: cut ? .05 : .09 })
    if (through < 1) mesh.material.color.multiplyScalar(.72)
    const g = mesh.geometry, p = g.attributes.position, uv = g.attributes.uv
    if (cut) {
      const keep = [], index = g.index.array
      for (let i = 0; i < index.length; i += 3) {
        let u = 0, v = 0
        for (let k = 0; k < 3; k++) { u += (uv.getX(index[i+k])*1.2/width + .5)/3; v += -uv.getY(index[i+k])*1.2/height/3 }
        if (CUTS[cut](u, v)) keep.push(index[i], index[i+1], index[i+2])
      }
      g.setIndex(keep)
    }
    // Gathered where it is pegged, falling away between, one corner kicked over by the wind.
    if (!cut) for (let i = 0; i < p.count; i++) {
      const low = -uv.getY(i)*1.2/height, px = p.getX(i), u = px/width + .5
      const top = (1 - low)**3, gap = Math.abs(Math.sin((u*width/.55 + x)*Math.PI))
      p.setY(i, p.getY(i) - .07*top*gap + (low > .8 ? (low - .8)**2*6*Math.max(0, u - .72)*(Math.sin(x*5) > 0 ? 1 : .2) : 0))
      p.setX(i, px*(1 - .09*Math.sin(low*Math.PI)) + .05*low*low*Math.sin(x*3))
      p.setZ(i, p.getZ(i) + .05*gap*(1 - low)*Math.sin(u*width*11))
    }
    // The hem is never straight.
    for (let i = 0; i < p.count; i++) {
      const low = -uv.getY(i)*1.2/height
      if (low > .93) p.setY(i, p.getY(i) + (low - .93)*(Math.sin(p.getX(i)*7 + x*3)*.5 + Math.sin(p.getX(i)*19)*.2))
    }
    g.computeVertexNormals()
    mesh.userData = { width, height, flip: Math.sin(x*7.7 + z) > 0 }
    sheets.push(mesh)
    const c = Math.cos(yaw), s = Math.sin(yaw)
    for (const side of [-.38, .38]) rod('planks', [x + c*side*width, y + .07, z - s*side*width], [x + c*side*width, y - .06, z - s*side*width], .014, 0xb89868, 4)
    return mesh
  }
  // A line between two poles: the cord sags, the poles lean and are forked at the top.
  function line(a, b, poles = [true, true]) {
    const from = new T.Vector3(...a), to = new T.Vector3(...b)
    const at = t => from.clone().lerp(to, t).add(new T.Vector3(0, -.07*4*t*(1 - t), 0)).toArray()
    for (let i = 0; i < 14; i++) rod('trim', at(i/14), at((i + 1)/14), .009, 0x9a927c, 4)
    for (const [i, [x, y, z]] of [a, b].entries()) if (poles[i]) {
      const lean = i ? .09 : -.09
      rod('planks', [x + lean, 0, z + .05], [x, y - .02, z], .042, 0x6a5540, 6)
      for (const s of [-1, 1]) rod('planks', [x, y - .09, z], [x + s*.07, y + .1, z], .02, 0x6a5540, 4)
      box('concrete', x + lean, .06, z + .05, .26, .12, .26, 0x55524c, .02)
    }
  }

  // ---- The washing. Line S and line N stand between the eye and the crew, the lantern behind them. ----
  dress('south-quay', () => {
    line([-6.55, 3.05, 15.05], [-3.35, 2.98, 15.0])
    line([-7.6, 3.12, 13.4], [1.5, 3.08, 13.4])
    line([-7.4, 3.16, 11.5], [1.5, 3.2, 11.5])
    // A near line off the walk, on the left: it frames what stands behind.
    line([-7.3, 3.02, 17.5], [-4.3, 2.94, 16.3])

    // The second stop: washing left across the end of the arcade.
    line([-24.55, 3.05, 13.9], [-24.55, 3.0, 18.4])
    // ---- The ferry road: a sign, then twelve dead posts leading away west. ----
    for (const x of [-10.35, -8.05]) rod('planks', [x, 0, 10.86], [x, 4.45, 10.9], .06, 0x5a4a3a, 6)
    box('planks', -9.2, 3.99, 10.9, 2.55, .78, .07, 0x1f2e3a, .01)
    letters('FERRY', .062, (u, v) => box('leaf', -9.38 + u, 4.03 + v*1.15, 10.945, .06, .07, .012, 0xd8d0ba))
    for (const [u, v, w] of [[-8.2, 4.01, .26], [-8.12, 4.11, .09], [-8.12, 3.91, .09], [-8.05, 4.06, .09], [-8.05, 3.96, .09]]) box('leaf', u, v, 10.945, w, .06, .012, 0xd8d0ba)
    rod('trim', [-9.2, 3.12, 10.9], [-9.2, 3.55, 11.22], .018, 0x8a8a86, 4)
    add('trim', new T.ConeGeometry(.14, .11, 8).translate(-9.2, 3.55, 11.25), 0x666055)
    glow(ball(.055, -9.2, 3.47, 11.25), 'south-quay', [.5, .33, .18], [3, 2, 1.05])
    POSTS.forEach(([x, z], i) => {
      const h = 1.1 + rand()*.5, lx = (rand() - .5)*.08, lz = (rand() - .5)*.08
      rod('planks', [x, 0, z], [x + lx, h, z + lz], .085, 0x4a3c2e, 7)
      for (const y of [h*.55, h - .08]) add('iron', new T.CylinderGeometry(.098, .098, .05, 8, 1, true).translate(x + lx*y/h, y, z + lz*y/h), 0x55463a)
      add('iron', new T.ConeGeometry(.12, .09, 8).translate(x + lx, h + .15, z + lz), 0x4a4540)
      for (let k = 0; k < 3; k++) rod('iron', [x + lx + Math.cos(k*2.1)*.07, h, z + lz + Math.sin(k*2.1)*.07], [x + lx + Math.cos(k*2.1)*.07, h + .12, z + lz + Math.sin(k*2.1)*.07], .006, 0x4a4540, 3)
      tops[i] = [x + lx, h + .055, z + lz]
      // no rope from the third post to the fourth: the way to the next stop goes between them
      if (i && i % 3 !== 2 && i !== 3) {
        const [px, ph, pz] = tops[i-1]
        const mid = [(px + x)/2, (ph + h)/2 - .5, (pz + z)/2]
        rod('trim', [px, ph - .12, pz], mid, .012, 0x6a5a3c, 3)
        rod('trim', mid, [x + lx, h - .08, z + lz], .012, 0x6a5a3c, 3)
      }
    })

    // ---- Mooring bollards and rope. ----
    for (const [x, z] of [[-7.9, 10.55], [-6.2, 10.55], [-3.9, 17.1]]) {
      add('iron', new T.CylinderGeometry(.11, .16, .5, 12).translate(x, .25, z), 0x3a3734)
      add('iron', new T.CylinderGeometry(.2, .15, .12, 12).translate(x, .55, z), 0x5a524a)
      add('iron', new T.CylinderGeometry(.24, .24, .05, 12).translate(x, .025, z), 0x2e2a28)
    }
    for (const [x, z] of [[-7.05, 10.5], [-3.4, 17.35]]) for (let i = 0; i < 7; i++)
      add('leaf', new T.TorusGeometry(.27 - (i % 4)*.04, .028, 5, 20).rotateX(Math.PI/2 + (rand() - .5)*.08).translate(x + (rand() - .5)*.05, .03 + Math.floor(i/4)*.05, z), i % 2 ? 0x7a6844 : 0x665638)
    // The lantern's pole and arm, and what stands under the line.
    rod('planks', [LANTERN[0] - .35, 0, LANTERN[2]], [LANTERN[0] - .32, 2.85, LANTERN[2]], .05, 0x4a3c2e, 8)
    rod('trim', [LANTERN[0] - .33, 2.8, LANTERN[2]], [LANTERN[0] + .02, 2.74, LANTERN[2]], .016, 0x6a6258, 5)
    rod('trim', [LANTERN[0], 2.75, LANTERN[2]], [LANTERN[0], 2.56, LANTERN[2]], .007, 0x6a6258, 4)
    glow(ball(.05, LANTERN[0], 2.33, LANTERN[2], 1), 'south-quay', [3.4, 1.7, .6], [3.6, 2, .8])
    // Its cage: base, cap and four wires.
    add('iron', new T.CylinderGeometry(.11, .13, .07, 12).translate(LANTERN[0], 2.19, LANTERN[2]), 0x55463a)
    add('iron', new T.ConeGeometry(.14, .1, 12).translate(LANTERN[0], 2.51, LANTERN[2]), 0x55463a)
    for (let k = 0; k < 4; k++) rod('iron', [LANTERN[0] + Math.cos(k*1.57 + .4)*.09, 2.2, LANTERN[2] + Math.sin(k*1.57 + .4)*.09], [LANTERN[0] + Math.cos(k*1.57 + .4)*.09, 2.48, LANTERN[2] + Math.sin(k*1.57 + .4)*.09], .008, 0x55463a, 4)
  })

  // What hangs. Unbleached linen is what the eye finds first; dye has washed out of the rest.
  const LINEN = 0xc2b594, OLD = 0xa39a84, BLUE = 0x7f98a6, ROSE = 0xa8786a, DARK = 0x4c5668
  // In front of the second of the crew.
  hang(-4.95, 2.96, 15.03, 1.85, 2.45, LINEN)
  hang(-3.55, 2.96, 15.0, .72, .86, BLUE, { cut: 'shirt' })
  // In front of the first; the walk goes through the gap to its right.
  hang(-6.9, 3.07, 13.4, 1.15, 2.2, OLD)
  hang(-5.55, 3.02, 13.4, .7, 1.25, DARK, { cut: 'trousers' })
  hang(-4.55, 3.01, 13.4, .95, .9, ROSE, { cut: 'shirt' })
  hang(-1.95, 3.0, 13.4, 1.75, 2.5, LINEN)
  hang(.62, 3.02, 13.4, 1.25, 2.3, OLD)
  hang(1.33, 3.05, 13.41, .1, .5, ROSE)
  // Farther back, smaller washing and one more sheet, so the lines have depth.
  hang(-6.3, 3.12, 11.5, 1.5, 1.9, OLD, { through: .5 })
  hang(-4.8, 3.11, 11.5, .9, .9, LINEN, { cut: 'shirt', through: .5 })
  hang(-2.4, 3.1, 11.5, .7, 1.3, DARK, { cut: 'trousers', through: .5 })
  hang(-.7, 3.11, 11.5, 1.6, 1.15, BLUE, { through: .5 })
  hang(.9, 3.14, 11.5, .55, .62, ROSE, { cut: 'shirt', through: .5 })

  // The near line.
  const slant = Math.atan2(1.2, 3)
  hang(-6.55, 2.95, 17.2, 1.3, 2.35, OLD, { yaw: slant })
  hang(-5.45, 2.92, 16.76, .8, 1.3, DARK, { cut: 'trousers', yaw: slant })
  hang(-4.75, 2.9, 16.48, .62, .72, LINEN, { cut: 'shirt', yaw: slant })

  const across = Math.PI/2
  hang(-24.55, 3.0, 14.75, 1.5, 2.3, LINEN, { yaw: across })
  hang(-24.55, 2.96, 16.2, .9, .9, BLUE, { cut: 'shirt', yaw: across })
  hang(-24.55, 2.96, 17.45, 1.25, 1.9, OLD, { yaw: across })

  stitch(sheets)

  // ---- Water still running off the hems. ----
  const hems = [[-4.95, .55, 15.03, 1.7], [-1.95, .52, 13.4, 1.6], [.62, .74, 13.4, 1.1], [-6.9, .9, 13.4, 1]]
  const drops = new T.InstancedMesh(new T.OctahedronGeometry(1).scale(.008, .034, .008), new T.MeshBasicMaterial({ color: 0x9a8a6e }), 40)
  drops.frustumCulled = false
  const fall = Array.from({ length: 40 }, (_, i) => { const [x, y, z, w] = hems[i % hems.length]; return [x + (rand() - .5)*w, y, z + .04, rand()*3, .7 + rand()*1.1] })
  group.add(drops)

  // ---- The ferry road's lamps: dead, then lit one after another by the deed. ----
  const panes = new T.InstancedMesh(new T.CylinderGeometry(.062, .05, .11, 8), new T.MeshBasicMaterial(), POSTS.length)
  const dead = new T.Color(.012, .014, .02), live = new T.Color(3.2, 2, .9), tint = new T.Color()
  const spot = new T.Matrix4()
  tops.forEach(([x, y, z], i) => { panes.setMatrixAt(i, spot.makeTranslation(x, y, z)); panes.setColorAt(i, dead) })
  group.add(panes)

  // ---- The gull, on the near bollard. It looks about. ----
  const gull = new T.Group(), head = new T.Group()
  const white = 0xc9c6bc, grey = 0x6a7078, black = 0x17181a, horn = 0xc08a30
  const feathers = new T.MeshStandardMaterial({ vertexColors: true, roughness: .8 }), tone = new T.Color()
  const bits = new Map([[gull, []], [head, []]])
  const part = (to, colour, geometry) => bits.get(to).push([geometry.index ? geometry.toNonIndexed() : geometry, colour])
  part(gull, white, new T.SphereGeometry(.11, 14, 10).scale(.85, .9, 1.55).translate(0, .2, 0))
  for (const s of [-1, 1]) {
    part(gull, grey, new T.SphereGeometry(.09, 10, 8).scale(.32, .72, 1.75).rotateX(.14).translate(s*.082, .22, -.05))
    part(gull, black, new T.ConeGeometry(.022, .15, 6).rotateX(-1.45).translate(s*.035, .22, -.23))
    part(gull, horn, new T.CylinderGeometry(.007, .007, .12, 5).translate(s*.035, .06, .02))
    part(gull, horn, new T.BoxGeometry(.035, .008, .06).translate(s*.035, .005, .04))
    part(head, black, new T.SphereGeometry(.009, 6, 4).translate(s*.043, .085, .075))
  }
  part(head, white, new T.CylinderGeometry(.042, .065, .11, 10).rotateX(.4).translate(0, .03, .01))
  part(head, white, new T.SphereGeometry(.055, 12, 9).scale(.95, .95, 1.15).translate(0, .085, .045))
  part(head, horn, new T.ConeGeometry(.018, .08, 6).rotateX(1.68).translate(0, .07, .135))
  for (const [to, list] of bits) {
    const whole = new T.BufferGeometry()
    for (const name of ['position', 'normal', 'color']) {
      const data = []
      for (const [g, colour] of list) {
        tone.set(colour)
        for (let i = 0; i < g.attributes.position.count; i++) {
          if (name === 'color') data.push(tone.r, tone.g, tone.b)
          else data.push(g.attributes[name].getX(i), g.attributes[name].getY(i), g.attributes[name].getZ(i))
        }
      }
      whole.setAttribute(name, new T.Float32BufferAttribute(data, 3))
    }
    to.add(new T.Mesh(whole, feathers))
  }
  head.position.set(0, .23, .12)
  gull.add(head)
  gull.position.set(-3.9, .61, 17.1)
  gull.rotation.y = 1.15
  group.add(gull)

  // ---- Real things: the lantern, what the washing came in, what somebody was taking to the ferry. ----
  const put = (path, x, y, z, yaw, scale = 1) => load(path).then(o => {
    o.position.set(x, y, z); o.rotation.y = yaw; o.scale.setScalar(scale); group.add(o)
  })
  put('/props/wooden_bucket_01.glb', -2.95, 0, 13.75, .4)
  put('/props/vintage_suitcase.glb', -.1, 0, 13.75, -.7)

  let lit = 0
  const q = new T.Matrix4()
  return {
    frame(dt, time, state) {
      stand()
      const wind = uniforms.wind.value
      fall.forEach(([x, y, z, phase, every], i) => {
        const t = ((time + phase) % every)/.42
        const h = y - 4.9*.42*.42*t*t
        q.makeTranslation(x, h, z)
        if (t > 1 || h < .02) q.makeScale(0, 0, 0)
        drops.setMatrixAt(i, q)
      })
      drops.instanceMatrix.needsUpdate = true
      lit = state.woken ? lit + dt : 0
      for (let i = 0; i < POSTS.length; i++) {
        const k = Math.max(0, Math.min(1, (lit - .3 - i*.22)*3))
        panes.setColorAt(i, tint.copy(dead).lerp(live, k))
      }
      panes.instanceColor.needsUpdate = true
      // Long stillness, then a quick turn of the head, the way a bird does.
      const beat = Math.floor(time/1.7), want = Math.sin(beat*12.9898)*1.1
      head.rotation.y += (want - head.rotation.y)*Math.min(1, dt*14)
      gull.position.y = .61 + Math.max(0, wind - .8)*.02*Math.sin(time*9)
    },
  }
}

const POSTS = [[-9.6, 10.6], [-12.1, 10.7], [-14.4, 11.1], [-18.9, 10.4], [-21.3, 9.6], [-23.8, 8.8], [-26.4, 8.1], [-29, 7.2], [-31.6, 6.2], [-34.1, 5.1], [-36.6, 3.8], [-39, 2.4]]
const tops = []
