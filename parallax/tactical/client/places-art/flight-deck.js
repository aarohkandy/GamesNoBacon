// Flight Deck: above the weather, people asleep round one honey lantern. One sleeper's shadow lies
// eight metres long on the windbreak behind them, breathing. Imports nothing from the game: everything comes through kit.
const HONEY = 0xffa648, FROST = 0xc4d6ff
// The lantern, and the canvas its light is thrown on.
const LAMP = [7.3, .14, -5.02], WALL = -6.55

export const mood = {
  word: 'hush', map: 'cape',
  lamps: [[LAMP[0], .6, LAMP[2] + .2, .9, 5, 0xffb050], [1.4, 2.6, -5.8, .25, 4, FROST], [2.3, .55, -11.7, .55, 4.5, 0xffa648]],
  key: { at: [LAMP[0] - .2, 1.05, LAMP[2] + .9], colour: 0xffa648, power: 7, woken: 0xffc084 },
  // The work lamps are off so that nobody wakes.
  dim: .09, litDim: .6,
  sky: 0x171d2b, litSky: 0x28242a, fog: 0x16233f, density: .004, hemi: 0.035, litHemi: 0.09, moon: .62, litMoon: .8,
  hands: { rim: 0xb8ccff, rimDir: [.2, .9, -.35], fill: 0xffa648, fillLevel: .3 },
  steam: [],
}

// One sleeper's shape: rounded lumps [along, across, height, half length, half width], head toward -along.
const SHAPES = {
  side: [[-.5, 0, .5, .24, .28], [-.18, .02, .3, .26, .24], [.1, -.02, .46, .24, .27], [.42, .12, .6, .2, .19], [.66, -.04, .24, .2, .16], [.86, -.02, .2, .1, .14]],
  back: [[-.5, 0, .3, .26, .3], [-.12, 0, .27, .32, .26], [.28, -.1, .58, .2, .15], [.56, .12, .22, .34, .12], [.86, .13, .2, .09, .09]],
  curl: [[-.3, 0, .34, .2, .22], [-.02, .1, .26, .22, .2], [.18, -.05, .36, .18, .2], [.36, .1, .2, .14, .14]],
  sit: [[-.34, 0, .9, .3, .34], [-.2, 0, .72, .3, .3], [.02, 0, .4, .3, .28], [.26, .02, .62, .17, .24], [.5, 0, .14, .16, .2]],
}

// A blanket over that shape: it touches the lumps, hangs between them and lies in folds on the deck.
function blanket(T, shape, seed, bands) {
  const long = 1.74, wide = 1.3, nx = 58, nz = 36
  const g = new T.PlaneGeometry(long, wide, nx, nz).rotateX(-Math.PI/2).translate(.18, 0, 0), p = g.attributes.position
  const h = new Float32Array(p.count)
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i), v = p.getZ(i)
    for (const [a, b, top, ra, rb] of shape) {
      const d = ((u - a)/ra)**2 + ((v - b)/rb)**2
      if (d < 1) h[i] = Math.max(h[i], top*Math.sqrt(1 - d*d*.35 - d*.65))
    }
  }
  // Cloth does not follow hollows: it spans them, sagging a little for every step.
  const row = nx + 1, lift = new Float32Array(h)
  for (let pass = 0; pass < 15; pass++) for (let z = 1; z < nz; z++) for (let x = 1; x < nx; x++) {
    const i = z*row + x
    lift[i] = Math.max(h[i], (lift[i - 1] + lift[i + 1] + lift[i - row] + lift[i + row])/4 - .0055)
  }
  const colour = new Float32Array(p.count*3), c = new T.Color(), stripe = new T.Color()
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i), v = p.getZ(i), y = lift[i]
    const slack = Math.max(0, 1 - y*2.4)
    const fold = .03*Math.sin(u*9 + 3*Math.sin(v*7 + seed) + seed) *Math.sin(v*11 + u*4) + .012*Math.sin(u*27 - v*19 + seed*3) + slack*.016*Math.sin((Math.abs(u) + Math.abs(v))*23 + Math.sin(u*5 + seed)*3)
    p.setY(i, Math.max(.006, (y + .014)*Math.min(1, .45 + (u + .69)*3) + fold*(.5 + slack)))
    p.setX(i, u + .02*Math.sin(v*9 + seed))
    p.setZ(i, v + .035*Math.sin(u*6.5 + seed*2)*(1 - y))
    c.set(bands[0])
    const t = ((u + 2)*3.1 + seed*.37) % 1
    if (t < .16) c.lerp(stripe.set(bands[1]), .9)
    else if (t > .24 && t < .29) c.lerp(stripe.set(bands[1]), .6)
    if (Math.abs(((v + 2)*4.3) % 1 - .5) < .05) c.lerp(stripe.set(bands[1]), .4)
    c.multiplyScalar(.56 + .16*Math.sin(u*31 + seed)*Math.sin(v*37) + y*.12).toArray(colour, i*3)
  }
  g.setAttribute('color', new T.BufferAttribute(colour, 3))
  g.computeVertexNormals()
  return g
}

const BANDS = [[0x8a8078, 0x4a3a34], [0x9a5438, 0xd8b88a], [0x6a7048, 0x2e3424], [0x4a6080, 0xc8c0a8], [0xa88a58, 0x5a3a28], [0x7a3c3c, 0x2c2024], [0x70767c, 0x9a5a30]]
const SKINS = [0xc08a6a, 0x8a5a40, 0xd4a888, 0x6a4430], HAIR = [0x1c120c, 0x3a2416, 0x77706a, 0x8a5a2a]

// One person asleep on their back, in profile, head left: a bag, round head with nose and chin, chest, folded
// hands, one knee up, feet. Red = the body, green = the head alone (it can turn), blue = both, out of focus.
function shadowMap(T) {
  if (typeof document === 'undefined' || !document.createElementNS) return new T.Texture()
  const c = document.createElement('canvas'), W = 1024, H = 512
  c.width = W; c.height = H
  const g = c.getContext('2d')
  const bag = [[0, 0], [.004, .12], [.04, .17], [.16, .16], [.2, 0]]
  const head = [[.03, .16], [.02, .27], [.028, .39], [.052, .48], [.085, .52], [.114, .5], [.127, .44], [.14, .49], [.153, .62], [.16, .46], [.168, .5], [.173, .43], [.181, .47], [.193, .44], [.193, .33], [.178, .26], [.182, .14], [.05, .1]]
  const body = [[.17, 0], [.2, .15], [.23, .19], [.265, .45], [.315, .56], [.36, .53], [.388, .69], [.408, .65], [.428, .7], [.448, .49], [.51, .37], [.56, .39], [.63, .68], [.672, .95], [.708, .92], [.77, .56], [.83, .29], [.91, .21], [.938, .46], [.97, .49], [.99, .2], [1, 0]]
  // Heights are shares of 2.75 m standing on a floor line 1 m up a 4.4 m cloth; the figure spans 7.9 m of 8.4.
  const at = ([x, y]) => [(.03 + x*.94)*W, H - (1 + y*2.75)/4.4*H]
  const fill = (points, colour) => {
    const p = points.map(at), n = p.length
    g.fillStyle = colour
    g.beginPath()
    g.moveTo((p[n - 1][0] + p[0][0])/2, (p[n - 1][1] + p[0][1])/2)
    for (let i = 0; i < n; i++) g.quadraticCurveTo(p[i][0], p[i][1], (p[i][0] + p[(i + 1) % n][0])/2, (p[i][1] + p[(i + 1) % n][1])/2)
    g.fill()
    g.fillRect(p[0][0], H - 1.14/4.4*H, p[n - 1][0] - p[0][0], 1.14*H/4.4)
  }
  g.fillStyle = '#000'; g.fillRect(0, 0, W, H)
  g.globalCompositeOperation = 'lighter'
  g.filter = 'blur(2px)'
  fill(bag, '#f00'); fill(body, '#f00'); fill(head, '#0f0')
  g.filter = 'blur(11px)'
  for (const p of [bag, body, head]) fill(p, '#00f')
  const map = new T.CanvasTexture(c)
  map.wrapS = map.wrapT = T.ClampToEdgeWrapping
  return map
}

export function build({ T, add, rod, rand, group, card }) {
  const blankets = [new Map(), new Map()]
  const cloth = new T.MeshStandardMaterial({ vertexColors: true, roughness: .96, side: T.DoubleSide, normalScale: new T.Vector2(1.6, 1.6) })
  let child = null

  // x, z, which way the feet point, shape, size.
  function sleeper(i, x, z, yaw, kind, size = 1) {
    const place = g => g.scale(size, size, size).rotateY(yaw).translate(x, 0, z)
    blankets[i % 2].set(i, place(blanket(T, SHAPES[kind], i*2.7 + 1, BANDS[i % BANDS.length])))
    const skin = SKINS[(i*3 + 1) % 4], hair = HAIR[(i*5 + 2) % 4]
    const [hx, hy] = kind === 'sit' ? [-.32, .98] : kind === 'curl' ? [-.56, .17] : [-.82, .17]
    const head = []
    const part = (g, tint) => head.push([g.translate(0, 0, 0), tint])
    part(new T.SphereGeometry(.128, 22, 16).scale(1.05, 1, .94), skin)
    part(new T.SphereGeometry(.14, 22, 14, 0, Math.PI*2, 0, Math.PI*.58).rotateZ(kind === 'sit' ? .5 : 1.2).rotateX(-.35), hair)
    part(new T.SphereGeometry(.02, 8, 6).scale(1, 1.5, .9).translate(kind === 'sit' ? .02 : .035, -.005, .103), skin)
    for (const s of [-1, 1]) {
      // Shut eyes and the brow over them.
      part(new T.CapsuleGeometry(.004, .022, 2, 5).rotateZ(Math.PI/2).translate(s*.038 + .01, .022, .104), 0x3a241a)
      part(new T.CapsuleGeometry(.005, .03, 2, 5).rotateZ(Math.PI/2 + s*.12).translate(s*.04 + .01, .046, .101), hair)
    }
    part(new T.CapsuleGeometry(.006, .03, 2, 5).rotateZ(Math.PI/2).translate(.012, -.045, .098), 0x7a3a30)
    if (i === 2) {
      child = new T.Group()
      for (const [g, tint] of head) child.add(new T.Mesh(g, new T.MeshStandardMaterial({ color: tint, roughness: .7 })))
      child.position.set(hx, hy, 0)
      const holder = new T.Group()
      holder.add(child)
      holder.scale.setScalar(size)
      holder.rotation.y = yaw
      holder.position.set(x, 0, z)
      group.add(holder)
    } else for (const [g, tint] of head) add('skin', place(g.translate(hx, hy, 0)), tint)
    if (kind === 'sit') {
      // A hood pulled up, a scarf, and the duffel at the back.
      add('wool', place(new T.SphereGeometry(.17, 20, 14, 0, Math.PI*2, 0, Math.PI*.5).rotateX(-1.15).rotateZ(.2).translate(hx - .02, hy + .012, -.02)), BANDS[i % BANDS.length][0])
      add('wool', place(new T.TorusGeometry(.1, .045, 8, 16).rotateX(Math.PI/2).translate(hx, hy - .11, 0)), 0x7a3a2a)
      add('wool', place(new T.CapsuleGeometry(.24, .42, 6, 14).rotateZ(.25).translate(-.68, .4, 0)), 0x4c5040)
    } else {
      // A rolled coat under the head, and a hand left out.
      add('wool', place(new T.CapsuleGeometry(.075, .24, 4, 10).rotateX(Math.PI/2).translate(hx, .06, 0)), BANDS[(i + 3) % 7][0])
      add('skin', place(new T.CapsuleGeometry(.028, .07, 4, 8).rotateZ(Math.PI/2 - .2).translate(hx + .2, .045, .36)), skin)
      for (let f = 0; f < 4; f++) add('skin', place(new T.CapsuleGeometry(.009, .045, 2, 5).rotateZ(Math.PI/2).translate(hx + .14, .03, .33 + f*.022)), skin)
    }
  }
  // The row under the lantern: their shadows are the hills.
  sleeper(0, 7.02, -5.52, 0, 'side')
  sleeper(1, 8.3, -5.62, -.12, 'sit', .95)
  sleeper(2, 5.3, -5.5, .18, 'curl', .85)
  // The rest round it, further off.
  sleeper(3, 3.75, -6.15, .2, 'back')
  sleeper(4, 8.6, -3.5, 1.5, 'side')
  sleeper(5, 6.75, -1.9, -2.75, 'back', .95)
  sleeper(6, 7.6, -.2, 3.0, 'curl')
  sleeper(7, -.2, -6.5, .05, 'back')
  // Two more along the walls of the passage, clear of the way through.
  sleeper(8, 2.5, -10.4, 1.55, 'side', .95)
  sleeper(9, -3.0, -12.1, -1.62, 'curl')

  const hessian = typeof document !== 'undefined' && document.createElementNS ? new T.TextureLoader().load('/textures/hessian_n.jpg') : null
  if (hessian) {
    hessian.wrapS = hessian.wrapT = T.RepeatWrapping
    hessian.repeat.set(5, 3)
    cloth.normalMap = hessian
  }
  const breathing = blankets.map((map, n) => {
    const list = [...map.values()], total = list.reduce((a, g) => a + g.index.count, 0)
    const all = new T.BufferGeometry()
    for (const name of ['position', 'normal', 'uv', 'color']) {
      const size = list[0].attributes[name].itemSize, data = new Float32Array(list.reduce((a, g) => a + g.attributes[name].array.length, 0))
      let at = 0
      for (const g of list) { data.set(g.attributes[name].array, at); at += g.attributes[name].array.length }
      all.setAttribute(name, new T.BufferAttribute(data, size))
    }
    const index = new Uint32Array(total)
    let at = 0, from = 0
    for (const g of list) {
      for (const k of g.index.array) index[at++] = k + from
      from += g.attributes.position.count
      g.dispose()
    }
    all.setIndex(new T.BufferAttribute(index, 1))
    const mesh = new T.Mesh(all, cloth)
    mesh.name = 'blankets ' + n
    mesh.castShadow = mesh.receiveShadow = true
    group.add(mesh)
    return mesh
  })

  // ---- The windbreak: canvas lashed to the deckhouse, and on it one sleeper, eight metres long. ----
  // The lantern's wash and the shadow are painted by one shader (PLACES.md 9): no shadow map to go stale.
  const uniforms = { mask: { value: shadowMap(T) }, weave: { value: null }, breath: { value: 0 }, turn: { value: 0 }, more: { value: 0 }, flick: { value: 1 } }
  if (typeof document !== 'undefined' && document.createElementNS) {
    const weave = new T.TextureLoader().load('/textures/hessian_d.jpg')
    weave.wrapS = weave.wrapT = T.RepeatWrapping
    uniforms.weave.value = weave
  }
  const wind = new T.Mesh(new T.PlaneGeometry(8.4, 4.4, 84, 12).translate(7.6, 2.2, WALL), new T.ShaderMaterial({
    uniforms,
    vertexShader: `varying vec2 q; varying vec3 world;
      void main(){
        q = uv;
        vec3 p = position;
        // it hangs in folds, and sags between its lashings
        p.z += .035*sin(p.x*7.3 + sin(p.y*1.7))*(1.1 - uv.y) + .02*sin(p.x*17.);
        p.y -= .05*abs(sin(p.x*5.07))*uv.y*uv.y;
        vec4 w = modelMatrix*vec4(p, 1.);
        world = w.xyz;
        gl_Position = projectionMatrix*viewMatrix*w;
      }`,
    fragmentShader: `uniform sampler2D mask, weave; uniform float breath, turn, more, flick; varying vec2 q; varying vec3 world;
      float body(vec2 at, float rise){
        // the chest lifts; only what is above the floor line moves
        float chest = exp(-pow((at.x - .36)/.13, 2.));
        vec2 b = vec2(at.x, .23 + (at.y - .23)/(1. + rise*chest*step(.23, at.y)));
        // the head turns about the neck
        vec2 neck = vec2(.175, .3), d = (at - neck)*vec2(1.9, 1.);
        float c = cos(turn), n = sin(turn);
        vec2 h = neck + vec2(c*d.x - n*d.y, n*d.x + c*d.y)/vec2(1.9, 1.);
        float sharp = max(texture2D(mask, b).r, texture2D(mask, h).g);
        float soft = texture2D(mask, b).b;
        return mix(sharp, soft, smoothstep(.35, .95, at.y)*.4);
      }
      void main(){
        vec2 from = world.xy - vec2(7.3, .1);
        float reach = length(from*vec2(.72, 1.));
        float pool = pow(max(1. - reach/5.4, 0.), 1.5);
        float shade = body(q, .06*breath);
        // the second sleeper's, higher and fainter, once one has been left a light
        shade = max(shade, more*.5*body(vec2(1.12 - q.x*1.25, q.y - .2), -.05*breath));
        float cloth = texture2D(weave, world.xy*.9).g;
        float fold = .82 + .18*sin(world.x*7.3 + sin(world.y*1.7) + 1.4) + .07*sin(world.x*17. + world.y);
        float seam = 1. - .35*smoothstep(.012, 0., abs(fract(world.x/1.37) - .5)*1.37);
        vec3 warm = vec3(1., .33, .035)*pool*1.6*flick*(1. - .95*shade);
        vec3 moon = mix(vec3(.01, .014, .03)*(.5 + .5*q.y), vec3(.012, .006, .003), shade);
        vec3 colour = (warm + moon)*(.45 + 1.1*cloth)*fold*seam;
        gl_FragColor = vec4(colour, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }))
  wind.name = 'the shadow wall'
  group.add(wind)
  rod('steel', [3.3, 4.42, WALL - .03], [11.9, 4.42, WALL - .03], .045, 0x6a6258, 8)
  for (let x = 3.45; x < 11.8; x += .62) {
    add('skin', new T.TorusGeometry(.05, .011, 6, 10).translate(x, 4.38, WALL + .03), 0x6a5a44)
    rod('skin', [x, 4.4, WALL + .03], [x + (rand() - .5)*.3, 4.85, WALL - .2], .008, 0x8a7a5a, 4)
  }
  for (let x = 3.6; x < 11.7; x += .55 + rand()*.3) add('wool', new T.CapsuleGeometry(.09, .24, 4, 10).rotateZ(Math.PI/2 + (rand() - .5)*.2).scale(1, .75, 1).translate(x, .07, WALL + .12), [0x6a6250, 0x5a5448, 0x73654c][Math.floor(rand()*3)])

  // ---- What they set down before they slept. ----
  const boot = [[0, .02], [.055, .02], [.06, .1], [.078, .3], [.066, .3], [.052, .12]].map(([r, y]) => new T.Vector2(r, y))
  for (const [x, z, yaw] of [[7.95, -4.55, .4], [5.55, -4.9, -1], [9.6, -3.0, 2], [5.6, -1.5, 1.2], [.9, -6.2, 0]]) {
    for (const side of [0, 1]) {
      const at = g => g.translate(side*.17 - .08, 0, side*.04).rotateY(yaw).translate(x, 0, z)
      add('skin', at(new T.LatheGeometry(boot, 14).rotateZ(side && rand() < .5 ? .2 : 0)), 0x3a2a1c)
      add('skin', at(new T.SphereGeometry(.066, 14, 10).scale(1, .72, 2).translate(0, .045, .09)), 0x3a2a1c)
      add('skin', at(new T.BoxGeometry(.13, .022, .29).translate(0, .011, .08)), 0x14100c)
    }
  }
  for (const [x, z, tint] of [[7.62, -4.6, 0x8a9498], [7.85, -4.95, 0x5a7a8a], [6.85, -4.55, 0xb8ac90]]) {
    add('steel', new T.CylinderGeometry(.045, .04, .1, 14, 1, true).translate(x, .05, z), tint)
    add('steel', new T.TorusGeometry(.03, .008, 6, 10).translate(x + .055, .05, z), tint)
  }
  add('steel', new T.CylinderGeometry(.06, .06, .26, 14).translate(8.0, .13, -4.75), 0x4a6a5a)
  add('steel', new T.CylinderGeometry(.03, .045, .06, 12).translate(8.0, .29, -4.75), 0xa8a8a0)
  for (const [x, z, yaw, w, h, d, tint] of [[9.9, -5.6, .2, .62, .42, .4, 0x6a4a2c], [9.95, -5.55, -.15, .46, .3, .34, 0x8a2a20], [3.85, -5.0, .7, .5, .34, .36, 0x3a4a5a]]) {
    const y = x === 9.95 ? .57 : h/2
    add('wool', new T.BoxGeometry(w, h, d, 2, 2, 2).rotateY(yaw).translate(x, y, z), tint)
    for (const s of [-.3, .3]) add('skin', new T.BoxGeometry(.035, h + .012, d + .012).translate(s*w, 0, 0).rotateY(yaw).translate(x, y, z), 0x2a1c12)
  }

  // Flight deck: the landing ring and its H, worn but still there, and the windsock over the sleepers.
  {
    const x = 2.6, z = -1.3
    const worn = hex => new T.Color(hex).multiplyScalar(.34 + .14*rand())
    for (let a = 0; a < Math.PI*2;) {
      const run = .03 + rand()*.16
      if (rand() > .12) add('wool', new T.RingGeometry(3.08 + rand()*.02, 3.34 + rand()*.02, 3, 1, a, run + .002).rotateX(-Math.PI/2).translate(x, .016, z), worn(0xb89038))
      a += run + (rand() < .08 ? rand()*.12 : 0)
    }
    for (const [dx, w, d] of [[-.85, .34, 2.5], [.85, .34, 2.5], [0, 1.36, .34]]) {
      const along = d > w, long = along ? d : w, thin = (along ? w : d)/10
      for (let i = 0; i < 10; i++) for (let u = 0; u < long;) {
        const run = Math.min(long - u, .06 + rand()*rand()*1.1)
        if (rand() > (i === 0 || i === 9 ? .5 : .1)) add('wool', new T.PlaneGeometry(along ? thin : run, along ? run : thin).rotateX(-Math.PI/2)
          .translate(x + dx + (along ? -w/2 + thin*(i + .5) : -w/2 + u + run/2), .017 + i*.00005, z + (along ? -d/2 + u + run/2 : -d/2 + thin*(i + .5))), worn(0xb0aea4))
        u += run + rand()*rand()*.14
      }
    }
    const foot = [7.6, 0, -6.9], head = [7.6, 5.7, -6.9]
    rod('steel', foot, head, .06, 0xd8d4c4, 8)
    // Five bands, filled by a light wind and drooping.
    for (let i = 0; i < 5; i++) {
      const r = .34 - i*.045, len = .34
      add('paint', new T.CylinderGeometry(r - .045, r, len, 16, 1, true).rotateZ(Math.PI/2 + .14 + i*.07).translate(7.6 - .26 - i*.32, 5.64 - i*i*.022, -6.9), i % 2 ? 0xc8c2b4 : 0xb8501a)
    }
  }

  // Breath in the cold: a small cloud from each near mouth, every four seconds.
  const breath = [[6.22, .34, -5.3], [6.2, .28, -5.25], [8.0, 1.0, -5.45]].map(at => card({ at, size: [.3, .22], colour: 0x9aa8c4, alpha: 0, face: true }))

  // The lantern: its flame, its halo, the pool it lies in, and the scanned lantern round them.
  const flame = new T.Mesh(new T.SphereGeometry(.028, 10, 8).scale(1, 1.9, 1), new T.MeshBasicMaterial({ color: new T.Color(6, 3, .8) }))
  flame.position.set(LAMP[0], .2, LAMP[2])
  group.add(flame)
  const halo = card({ at: [LAMP[0], .22, LAMP[2] + .05], size: [.62, .62], colour: [1.1, .5, .12], alpha: .5, additive: true, face: true })
  // The lantern itself is built here, not loaded: a scan would compile its own shader after the start.
  const hurricane = (x, z) => {
    const turned = (profile, tint) => add('steel', new T.LatheGeometry(profile.map(([r, y]) => new T.Vector2(r, y)), 20).translate(x, 0, z), tint)
    turned([[0, 0], [.085, 0], [.092, .015], [.088, .05], [.05, .075], [.036, .09], [.036, .115], [0, .115]], 0x7a3a26)
    turned([[.052, .29], [.07, .3], [.03, .325], [.038, .345], [.014, .36], [0, .36]], 0x6a3020)
    turned([[.05, .112], [.058, .12], [.05, .128]], 0x8a7a5a)
    turned([[.048, .278], [.056, .288], [.048, .296]], 0x8a7a5a)
    for (const s of [-1, 1]) {
      rod('steel', [x + s*.082, .045, z], [x + s*.082, .3, z], .007, 0x5a2c1e)
      rod('steel', [x + s*.082, .3, z], [x + s*.03, .33, z], .007, 0x5a2c1e)
    }
    for (let i = 0; i < 4; i++) {
      const a = Math.PI/4 + i*Math.PI/2
      rod('steel', [x + Math.cos(a)*.05, .115, z + Math.sin(a)*.05], [x + Math.cos(a)*.064, .2, z + Math.sin(a)*.064], .0025, 0x9a9080, 4)
      rod('steel', [x + Math.cos(a)*.064, .2, z + Math.sin(a)*.064], [x + Math.cos(a)*.048, .285, z + Math.sin(a)*.048], .0025, 0x9a9080, 4)
    }
    add('steel', new T.TorusGeometry(.085, .0045, 5, 20, Math.PI*.9).rotateZ(Math.PI*.05).translate(x, .29, z), 0x9a9080)
  }
  hurricane(LAMP[0], LAMP[2])
  hurricane(2.42, -11.75)

  // The second light: a lamp left burning in the passage.
  const second = flame.clone()
  second.position.set(2.42, .2, -11.75)
  group.add(second)
  card({ at: [2.42, .22, -11.7], size: [.6, .6], colour: [1.1, .5, .12], alpha: .42, additive: true, face: true })

  let stir = 0
  return {
    frame(dt, time, state) {
      // Chests rise and fall.
      breathing.forEach((mesh, n) => { mesh.scale.y = 1 + .022*Math.sin(time*1.5 + n*2.1) })
      breath.forEach((puff, i) => {
        const t = (time*1.5 + (i === 2 ? 0 : 2.1))/(Math.PI*2) % 1
        puff.material.opacity = t < .6 ? .11*Math.sin(t/.6*Math.PI) : 0
        puff.scale.setScalar(.5 + t*1.6)
        puff.position.y = [.34, .28, 1.0][i] + t*.22
      })
      const flick = .95 + .03*Math.sin(time*11) + .02*Math.sin(time*29 + 1)
      halo.material.opacity = .42*flick
      flame.scale.set(1, flick*flick, 1)
      uniforms.breath.value = Math.sin(time*1.4)
      uniforms.flick.value = flick
      uniforms.more.value += ((state.woken ? 1 : 0) - uniforms.more.value)*Math.min(1, dt*.6)
      // Too much light and one of them turns her head.
      stir = Math.max(0, stir - dt*.25) + (state.burst.k > .25 ? dt*2.5 : 0)
      if (child) child.rotation.x = -Math.min(1, stir)*.7
      // The big head turns a little before the real one does.
      uniforms.turn.value = Math.min(1, stir*1.6)*.16
    },
  }
}
