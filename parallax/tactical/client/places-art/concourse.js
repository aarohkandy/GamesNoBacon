// Monument to the Concourse: the stopped clock with the ring round it, the square full of candles,
// and the names. Imports nothing from the game: everything comes through kit (ART-KIT.md).
import { catching, sag, since, glints } from './finale.js'

const PALE = 0xffd6a8, FIRE = 0xffa45c, WARM = 0xffc084

export const mood = {
  word: 'remembrance', map: 'ridge', rain: 0,
  fill: [0.3333, 0.3467, 0.56], floor: [0.0028, 0.0031, 0.0049], litFill: [0.405, 0.383, 0.455], fog: 0x1a1b2e, litFog: 0x1e1922, density: .016,
  rim: 0xc1c7ee, tint: 0xdee3f2,
  sky: { zenith: 0x0d0d18, horizon: 0x373b60, glow: 0x42476e, glowDir: [.62, .74, .26], stars: 1, cloud: .1, scroll: .12 },
  // A halo round the dial as the first stop sees it.
  ring: { at: [72, 27.2, 9.2], radius: 19, tilt: [0, -1.71, 0], edge: 0x949bc4, gap: 0, haze: .25 },
  moon: { colour: 0xbcc2ff, intensity: .55, dir: [.84, .52, .14] },
  hands: { rim: 0xb2b8ff, rimDir: [.4, .5, -.75], fill: 0xffa45c, fillLevel: .35 },
  lamps: [
    // The candle field, low and warm.
    [17.9, .55, -24, .9, 6, FIRE], [12.3, .5, -29.6, .8, 5.5, FIRE], [17.6, .5, -30, .8, 5.5, FIRE], [12, .5, -23.6, .6, 4.5, FIRE],
    // The candles on the crates, and the hood lamp over the dial.
    [12.35, 1.85, -26.25, .5, 4.5, FIRE],
    [18.3, 8.7, -25.3, .7, 4, PALE],
    [17.9, 3.3, -28.6, 1.3, 9, WARM, { wake: true }],
    [18.6, 3.4, -22.6, 1.1, 8, WARM, { wake: true }],
  ],
  steam: [],
}

const NAMES = ['Ada Venn', 'J. Okoro', 'Little Sam', 'Mrs Ilse Dahl', 'Teo & Mira', 'R. Haddad', 'Grandad Pol', 'Nia Castell', 'Bo Lindqvist', 'Yusuf A.', 'Hanne', 'The Marlow boys', 'K. Ferreira', 'Old Wen', 'Lucia M.', 'Danny Roe', 'Asha', 'P. Novak', 'Eli, 6', 'Sister Joan', 'Mo Tan', 'Freya K.', 'Ruben', 'Iris & Jo']

// Forty slips of paper in one picture: names in different hands, some with a photograph.
function slipAtlas(T, rand) {
  if (typeof document === 'undefined' || !document.createElementNS) return new T.Texture()
  const c = document.createElement('canvas'), W = 128, H = 180
  c.width = W*8; c.height = H*5
  const g = c.getContext('2d')
  for (let n = 0; n < 40; n++) {
    g.save()
    g.translate((n % 8)*W, Math.floor(n/8)*H)
    // Torn and damp at the edges.
    g.beginPath()
    for (let i = 0; i < 40; i++) {
      const t = i/10, edge = Math.floor(t), f = t - edge, j = rand()*5
      const [x, y] = [[6 + f*(W - 12), 4 + j], [W - 4 - j, 6 + f*(H - 12)], [W - 6 - f*(W - 12), H - 4 - j], [4 + j, H - 6 - f*(H - 12)]][edge]
      i ? g.lineTo(x, y) : g.moveTo(x, y)
    }
    g.clip()
    g.fillStyle = ['#e6ddc6', '#d9d2c2', '#efe8d6', '#d8c9a2', '#cfd4d2'][n % 5]
    g.fillRect(0, 0, W, H)
    for (let i = 0; i < 9; i++) {
      const x = rand()*W, y = rand()*H, r = 8 + rand()*34, s = g.createRadialGradient(x, y, 0, x, y, r)
      s.addColorStop(0, `rgba(120,96,60,${.06 + rand()*.14})`); s.addColorStop(1, 'rgba(120,96,60,0)')
      g.fillStyle = s; g.fillRect(x - r, y - r, r*2, r*2)
    }
    const photo = n % 3 === 0
    if (photo) {
      g.filter = 'blur(1.6px)'
      const x = 18 + rand()*10, y = 16
      g.fillStyle = '#f4f0e6'; g.fillRect(x - 5, y - 5, 92, 102)
      const back = g.createLinearGradient(x, y, x, y + 88)
      back.addColorStop(0, ['#7a6a52', '#4d5a66', '#8a7258'][n % 9 % 3]); back.addColorStop(1, '#2c2620')
      g.fillStyle = back; g.fillRect(x, y, 82, 88)
      const cx = x + 36 + rand()*12
      g.fillStyle = ['#1a1412', '#2e2226', '#242c38'][n % 7 % 3]
      g.beginPath(); g.ellipse(cx, y + 92, 32 + rand()*8, 34, 0, Math.PI, Math.PI*2); g.fill()
      g.fillStyle = ['#b98a6a', '#8a5a40', '#d0a888', '#6a4430'][n % 4]
      g.beginPath(); g.ellipse(cx, y + 42, 15, 19, 0, 0, Math.PI*2); g.fill()
      g.fillStyle = ['#161010', '#3a2416', '#77706a', '#8a5a2a'][n % 11 % 4]
      g.beginPath(); g.ellipse(cx, y + 30, 18, 13 + rand()*5, (rand() - .5)*.4, Math.PI*.9, Math.PI*2.1); g.fill()
      // The face has light on one side, eyes, a mouth.
      g.fillStyle = 'rgba(20,10,8,.45)'
      g.beginPath(); g.ellipse(cx + 8, y + 44, 7, 17, 0, 0, Math.PI*2); g.fill()
      for (const s of [-6, 6]) g.fillRect(cx + s - 2, y + 39, 4, 3)
      g.fillRect(cx - 5, y + 52, 10, 2)
      g.filter = 'none'
      for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(${rand() < .5 ? '255,245,220' : '30,20,10'},.14)`; g.fillRect(x + rand()*82, y + rand()*88, 2, 2) }
    }
    g.fillStyle = ['#1c2036', '#2a1c18', '#141414', '#5a1a14'][Math.floor(rand()*4)]
    g.textAlign = 'center'
    let y = photo ? 128 : 30 + rand()*14
    if (!photo && n % 4 === 1) { g.font = 'bold 21px sans-serif'; g.fillText(n % 8 === 1 ? 'MISSING' : 'HAVE YOU SEEN', W/2, y, W - 16); y += 30 }
    g.font = `italic ${n % 2 ? 22 : 25}px serif`
    g.save(); g.translate(W/2, y); g.rotate((rand() - .5)*.1); g.fillText(NAMES[n % NAMES.length], 0, 0, W - 14); g.restore()
    // The rest is written too small to read: strokes.
    g.strokeStyle = g.fillStyle; g.lineWidth = 1.4; g.globalAlpha = .75
    for (let line = y + 18; line < H - 14; line += 11 + rand()*4) {
      let x = 14 + rand()*8
      const end = W - 14 - rand()*40
      g.beginPath(); g.moveTo(x, line)
      while (x < end) { x += 2 + rand()*4; g.lineTo(x, line + (rand() - .5)*6); if (rand() < .1) { x += 6; g.moveTo(x, line) } }
      g.stroke()
    }
    g.restore()
  }
  const map = new T.CanvasTexture(c)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 8
  return map
}

// The dial: old enamel, roman hours, a crack and the weather of sixty years.
function dialMap(T, rand) {
  if (typeof document === 'undefined' || !document.createElementNS) return new T.Texture()
  const c = document.createElement('canvas'), n = 1024, m = n/2
  c.width = c.height = n
  const g = c.getContext('2d')
  g.beginPath(); g.arc(m, m, m - 4, 0, Math.PI*2); g.clip()
  const face = g.createRadialGradient(m, m*.8, 40, m, m, m)
  face.addColorStop(0, '#f3e9cc'); face.addColorStop(.7, '#e2d3ac'); face.addColorStop(1, '#a8956e')
  g.fillStyle = face; g.fillRect(0, 0, n, n)
  for (let i = 0; i < 260; i++) {
    const x = rand()*n, y = rand()*n, r = 6 + rand()*rand()*90, s = g.createRadialGradient(x, y, 0, x, y, r)
    s.addColorStop(0, `rgba(96,76,44,${rand()*.16*(.4 + y/n)})`); s.addColorStop(1, 'rgba(96,76,44,0)')
    g.fillStyle = s; g.fillRect(x - r, y - r, r*2, r*2)
  }
  // Rain has run down from the fixings.
  for (let i = 0; i < 70; i++) {
    const x = rand()*n, y = rand()*n*.7, len = 60 + rand()*320, s = g.createLinearGradient(x, y, x, y + len)
    s.addColorStop(0, `rgba(70,56,36,${.08 + rand()*.14})`); s.addColorStop(1, 'rgba(70,56,36,0)')
    g.fillStyle = s; g.fillRect(x, y, 2 + rand()*7, len)
  }
  g.strokeStyle = g.fillStyle = '#17130f'
  for (const [r, w] of [[492, 16], [470, 3], [430, 3], [300, 2]]) { g.lineWidth = w; g.beginPath(); g.arc(m, m, r, 0, Math.PI*2); g.stroke() }
  for (let i = 0; i < 60; i++) {
    g.save(); g.translate(m, m); g.rotate(i*Math.PI/30)
    g.fillRect(i % 5 ? -3 : -9, -470, i % 5 ? 6 : 18, 40)
    g.restore()
  }
  g.font = '80px "Times New Roman", serif'; g.textAlign = 'center'; g.textBaseline = 'middle'
  ;['XII', 'I', 'II', 'III', 'IIII', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'].forEach((t, i) => {
    g.save(); g.translate(m, m); g.rotate(i*Math.PI/6); g.scale(.82, 1.12); g.fillText(t, 0, -326); g.restore()
  })
  g.font = '30px serif'; g.fillText('APHELION', m, m - 140); g.font = 'italic 24px serif'; g.fillText('civic time', m, m + 150)
  g.strokeStyle = 'rgba(40,30,20,.65)'
  let x = 700, y = 30
  g.lineWidth = 3; g.beginPath(); g.moveTo(x, y)
  for (let i = 0; i < 26; i++) { x -= rand()*22 - 4; y += 8 + rand()*16; g.lineTo(x, y) }
  g.stroke()
  const map = new T.CanvasTexture(c)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 8
  return map
}

export function build({ T, add, box, rod, glow, rand, group, uniforms, card, load }) {
  const ball = (r, x, y, z, detail = 0) => new T.IcosahedronGeometry(r, detail).translate(x, y, z)
  const pick = list => list[Math.floor(rand()*list.length)]
  const face = 19.3, mid = -25.3, hub = 6.6

  // ---- The clock tower: brick between stone corners, cornices, a slate cap. ----
  box('brick', face + 1.25, 6.55, mid, 2.4, 4.5, 3.9, 0x9a8880)
  for (const side of [-1, 1]) for (let y = 4.45, i = 0; y < 8.6; y += .34, i++) {
    const long = i % 2 ? .62 : .42
    box('concrete', face + .02, y + .17, mid + side*(1.98 - long/2 + .06), .24, .31, long, 0xa8a294, .025)
  }
  for (const [y, h, out, tint] of [[4.42, .34, .3, 0x9c968a], [8.72, .16, .22, 0xa8a294], [8.9, .2, .42, 0xb0aa9c], [9.08, .1, .3, 0x8c877c]]) box('concrete', face + 1.25 - out/2, y, mid, 2.4 + out, h, 3.9 + out*2, tint, .035)
  for (let z = -1.9; z <= 1.9; z += .29) box('concrete', face - .03, 8.56, mid + z, .2, .15, .13, 0x9a958a)
  add('trim', new T.ConeGeometry(2.55, .9, 4, 1).rotateY(Math.PI/4).scale(.72, 1, 1.02).translate(face + 1.25, 9.55, mid), 0x3c4658)
  rod('trim', [face + 1.25, 9.9, mid], [face + 1.25, 10.75, mid], .03, 0x8a8a86)
  add('trim', ball(.11, face + 1.25, 10.3, mid, 1), 0xa89058)
  // The dial in its stone ring.
  for (const [r, tube, out, tint] of [[1.9, .11, -.03, 0xa8a294], [1.775, .045, -.11, 0x9a7c40]]) add(tint === 0xa8a294 ? 'concrete' : 'trim', new T.TorusGeometry(r, tube, 10, 64).rotateY(Math.PI/2).translate(face + out, hub, mid), tint)
  const dial = card({ at: [face - .09, hub, mid], size: [3.52, 3.52], colour: [.62, .58, .5], map: dialMap(T, rand), yaw: -Math.PI/2 })
  // Stopped at fourteen minutes past nine.
  const hand = (turns, long, wide, out) => {
    const blade = new T.Shape([[-wide, -.28], [wide, -.28], [wide*.55, long*.72], [wide*1.5, long*.8], [0, long], [-wide*1.5, long*.8], [-wide*.55, long*.72]].map(([a, b]) => new T.Vector2(a, b)))
    add('leaf', new T.ShapeGeometry(blade).rotateY(-Math.PI/2).rotateX(turns*Math.PI*2).translate(face - out, hub, mid), 0x0c0a0a)
  }
  hand((9 + 14/60)/12, 1.02, .07, .15)
  hand(14/60, 1.48, .045, .17)
  add('trim', new T.SphereGeometry(.11, 12, 8).scale(.6, 1, 1).translate(face - .18, hub, mid), 0x9a7c40)
  // The little hood lamp over it, on its own battery.
  rod('trim', [face, 8.6, mid], [face - .75, 8.5, mid], .025, 0x8a8a86, 4)
  add('trim', new T.ConeGeometry(.26, .17, 10).translate(face - .8, 8.46, mid), 0x4a463e)
  glow(ball(.07, face - .8, 8.36, mid, 1), 'concourse', [2.6, 2, 1.2], [3.6, 2.7, 1.6])

  // ---- The names: paper on every wall of the square, unread until light passes. ----
  const slips = []
  const slip = (x, y, z, yaw, { tilt = (rand() - .5)*.34, pitch = 0, scale = .8 + rand()*.55 } = {}) => slips.push({ x, y, z, yaw, tilt, pitch, scale })
  // wall(start, along, yaw, length, how many, lowest, highest): clusters, never rows.
  const wall = (x, z, yaw, length, n, low = .7, high = 3.1) => {
    const ax = Math.cos(yaw), az = -Math.sin(yaw), nx = Math.sin(yaw), nz = Math.cos(yaw)
    let u = 0, y = 1.6
    for (let i = 0; i < n; i++) {
      if (i % 14 === 0) { u = rand()*length; y = low + .35 + rand()*(high - low - .7) }
      // half in knots round the first one pinned, half wherever there was room
      const loose = rand() < .2, a = loose ? rand()*length : Math.max(0, Math.min(length, u + (rand() - .5)*1.7)), out = .12 + rand()*.02
      slip(x + ax*a + nx*out, loose ? low + rand()*rand()*(high - low) + rand()*.2 : Math.max(low, Math.min(high + rand()*.5, y + (rand() - .5)*1.1)), z + az*a + nz*out, yaw)
    }
  }
  wall(19.3, -28.2, -Math.PI/2, 5.8, 190, .8, 3.7)
  wall(13.2, -32, 0, 11.5, 130)
  wall(23.4, -18.25, Math.PI, 8.4, 110)
  wall(19.5, -22.25, 0, 7, 60)
  wall(14.8, -12.7, Math.PI/2, 5.4, 100)
  wall(10.45, -8, Math.PI/2, 9, 70)
  wall(14, -8, -Math.PI/2, 7, 40)
  // Strung on cords between nails, where there was no wall left.
  for (const [a, b] of [[[13.4, 3.55, -31.75], [19.2, 3.2, -28.45]], [[19.15, 3.75, -28.2], [19.15, 3.75, -22.4]]]) {
    let last = a
    for (let i = 1; i <= 16; i++) {
      const t = i/16, p = a.map((v, k) => v + (b[k] - v)*t)
      p[1] -= .28*Math.sin(t*Math.PI)
      rod('leaf', last, p, .006, 0x9a8a70, 3)
      if (i < 16 && rand() < .75) slip(p[0] - .02, p[1] - .09 - rand()*.08, p[2] + .02, Math.atan2(-(b[2] - a[2]), b[0] - a[0]) + (a[0] > 19 ? Math.PI : 0) + (rand() - .5)*.7, { tilt: (rand() - .5)*.8, scale: .55 + rand()*.6 })
      last = p
    }
  }

  // A board for the official list under the dial.
  box('planks', face - .03, 2.35, mid, .09, 1.75, 4.6, 0x6a5444, .012)
  for (const y of [1.45, 3.28]) box('planks', face - .08, y, mid, .1, .09, 4.75, 0x4a3a30, .012)
  for (let i = 0; i < 46; i++) slip(face - .085 - rand()*.012, 1.66 + rand()*1.42, mid + (rand() - .5)*4.3, -Math.PI/2)

  // ---- The candles, the shoes and the flowers on the wet stones. ----
  // Wax, wicks, shoes and stems: one mesh of this place's own, lit by the baked lamps like the street.
  const pieces = []
  // glow [foot, top, strength]: wax and glass lit from inside by their own flame, brightest at the top
  function small(geometry, tint, glow) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry, c = new T.Color(tint)
    const colour = new Float32Array(g.attributes.position.count*3)
    for (let i = 0; i < colour.length; i += 3) c.toArray(colour, i)
    g.setAttribute('color', new T.BufferAttribute(colour, 3))
    const at = g.attributes.position, wick = new Float32Array(at.count)
    if (glow) for (let i = 0; i < at.count; i++) wick[i] = glow[2]*Math.max(0, Math.min(1, (at.getY(i) - glow[0])/(glow[1] - glow[0])))**2
    g.setAttribute('wick', new T.BufferAttribute(wick, 1))
    pieces.push(g)
  }
  const flames = []
  // The walk from the spawn and where the night crew stand stay bare.
  const open = (x, z) => !(x > 12.9 && x < 16.9 && z > -27.4 && z < -25.05) && !(x > 16.1 && z > -26.95 && z < -25.5)
    && !(x < 13 && z > -27.7 && z < -24.6) && ![[14.7, -22], [16.8, -23.1], [12, -27], [18, -21], [6, -27]].some(([a, b]) => Math.hypot(x - a, z - b) < 1.05)
    && x < 19.05 && z > -31.8 && x > 8.6
  const WAX = [0xd8ceb6, 0xe8e0cc, 0xc8b894, 0xb8463a, 0xa8907a, 0xdcd4c4]
  const flame = (x, y, z, size = 1) => flames.push({ x, y, z, size, seed: rand(), flat: 0, order: Math.hypot(x - face, z - mid) })
  const seedAt = (x, z) => { const q = Math.sin(x*91.7 + z*47.3)*4375.85; return q - Math.floor(q) }
  function candle(x, z, y = 0, scale = 1) {
    const kind = rand()
    if (kind < .16) {
      // A glass jar with the flame down inside it.
      const r = (.042 + rand()*.018)*scale, h = (.09 + rand()*.05)*scale, red = rand() < .6
      small(new T.CylinderGeometry(r*1.08, r, h, 10, 1, true).translate(x, y + h/2, z), red ? 0x8a2a1a : 0xa8701a, [y - h*.5, y + h*.8, 1.5])
      small(new T.TorusGeometry(r*1.08, .006, 4, 10).rotateX(Math.PI/2).translate(x, y + h, z), 0x8a8070)
      small(new T.CylinderGeometry(r*.8, r*.8, h*.35, 8).translate(x, y + h*.18, z), 0xd8ceb6)
      flame(x, y + h*.75, z, .75*scale)
      return
    }
    const r = (kind > .93 ? .05 : .016 + rand()*.022)*scale, h = (.05 + rand()*rand()*.26)*scale
    // burnt down unevenly and leaning a little
    const lean = (seedAt(x, z) - .5)*.14
    small(new T.CylinderGeometry(r*.92, r*1.05, h, 8, 3).rotateZ(lean).translate(x, y + h/2, z), pick(WAX), [y + h*.25, y + h, .45])
    // Run wax round its foot.
    small(new T.CylinderGeometry(r*(1.6 + rand()), r*(2 + rand()), .008, 9).scale(1, 1, .7 + rand()*.5).rotateY(rand()*6).translate(x, y + .006, z), 0x8a8270)
    small(new T.CylinderGeometry(.003, .003, .018, 3).translate(x, y + h + .009, z), 0x14100c)
    flame(x, y + h + .045*scale, z, scale*(.8 + rand()*.45))
  }
  const drift = (x, z, n, sx, sz) => {
    for (let i = 0, tries = 0; i < n && tries < n*5; tries++) {
      const r = Math.sqrt(-2*Math.log(1 - rand()*.98))*.5, a = rand()*Math.PI*2, px = x + Math.cos(a)*r*sx, pz = z + Math.sin(a)*r*sz
      if (!open(px, pz)) continue
      candle(px, pz)
      i++
    }
  }
  drift(18.5, -24, 70, .7, 1.4)
  drift(18.4, -28.4, 70, .8, 1.6)
  drift(17.6, -30.9, 55, 1.8, .8)
  drift(14.2, -30.6, 55, 1.6, 1)
  drift(11.4, -29, 55, 1.4, .9)
  drift(12.6, -23.8, 40, 1.3, .7)
  drift(15.4, -24.4, 30, 1.2, .5)
  drift(10, -30.4, 30, 1, 1)
  drift(15.2, -28.3, 30, 1.6, .6)
  for (let i = 0; i < 26; i++) candle(face - .2 - rand()*.35, mid + (rand() - .5)*4.6, .9, .9)
  // Round the foot of the other walls, for the streets that lead off.
  for (let i = 0; i < 16; i++) {
    const [x, z, dx, dz] = pick([[15, -17.6, 0, 5], [15, -17.6, 0, 5], [10.65, -8, 0, 8.5], [15.5, -18.5, 6, 0], [20, -22, 6.5, 0]])
    const t = rand(), n = 3 + Math.floor(rand()*9)
    for (let k = 0; k < n; k++) candle(x + dx*t + (rand() - .5)*(dz ? .25 : .7) + (dz ? .15 : 0), z + dz*t + (rand() - .5)*(dx ? .25 : .7))
  }

  // Shoes set down in pairs, mostly small ones among them.
  const shoe = (x, z, yaw, s, tint) => {
    for (const side of [-1, 1]) {
      const at = g => g.scale(s, s, s).translate(side*.075*s, 0, side*(rand() - .5)*.03).rotateY(yaw).translate(x, 0, z)
      small(at(new T.SphereGeometry(.055, 10, 6).scale(.92, .66, 2.1).translate(0, .036, .02)), tint)
      small(at(new T.CylinderGeometry(.047, .056, .07, 10).translate(0, .062, -.055)), tint)
      small(at(new T.BoxGeometry(.1, .014, .235).translate(0, .007, .012)), 0x141210)
      small(at(new T.CircleGeometry(.036, 9).rotateX(-Math.PI/2).translate(0, .098, -.055)), 0x0a0807)
    }
  }
  // Stems in brown paper, the heads all one way, some already going over.
  const bunch = (x, z, yaw) => {
    const bloom = pick([0xb83a48, 0xd8d0c0, 0xc8a030, 0x8a4a9a, 0xd87858])
    const at = g => g.rotateY(yaw).translate(x, 0, z)
    small(at(new T.CylinderGeometry(.085, .018, .28, 9, 1, true).rotateX(Math.PI/2).translate(0, .065, 0)), pick([0x9a7a56, 0xc8bca4, 0x6a5a48]))
    for (let i = 0; i < 9; i++) {
      const px = (rand() - .5)*.17, py = .045 + rand()*.11, pz = .15 + rand()*.13
      small(at(new T.CylinderGeometry(.004, .004, .3, 3).rotateX(Math.PI/2).translate(px*.6, py*.8, .03)), 0x3a5a30)
      // a head of loose petals, none lying like the next
      const size = .022 + rand()*.016
      for (let k = 0, from = rand()*6; k < 6; k++)
        small(at(new T.SphereGeometry(size, 6, 3).scale(.5, .12, 1.05).translate(0, 0, size*.8).rotateX(-.25 - rand()*.7).rotateY(from + k*1.05 + rand()*.4).translate(px, py, pz)), bloom)
      if (i % 2) small(at(new T.SphereGeometry(.035, 6, 4).scale(.5, .12, 1).rotateY(rand()*2 - 1).translate(px*1.2, py*.6, pz*.6)), 0x3f6034)
    }
  }
  for (const [x, z, n] of [[17.9, -23.6, 3], [18.2, -28.1, 4], [12.4, -28.6, 3], [15.6, -30.3, 4], [13, -23.6, 3], [18.4, -30.6, 3], [15, -19, 2], [11, -9, 3]]) {
    for (let i = 0; i < n; i++) {
      const px = x + (rand() - .5)*1.4, pz = z + (rand() - .5)*1
      if (!open(px, pz)) continue
      if (rand() < .5) shoe(px, pz, rand()*6, .75 + rand()*.35, pick([0x2a2624, 0x6a3a28, 0x8a1a20, 0x3a4a6a, 0xc8c0b0, 0x4a3a2a]))
      else bunch(px, pz, rand()*6)
    }
  }
  // Photographs stood against the candles, and some blown flat.
  for (let i = 0; i < 70; i++) {
    const x = 9.5 + rand()*9.3, z = -31.5 + rand()*8.6
    if (!open(x, z)) continue
    const stands = rand() < .6, yaw = -Math.PI/2 + (rand() - .5)*1.1
    slip(x, stands ? .13 : .012 + rand()*.004, z, yaw, stands ? { pitch: -.28, tilt: (rand() - .5)*.2 } : { pitch: -Math.PI/2, tilt: rand()*6 })
  }

  // The crates in front of the list have become where people leave things: a dark cloth over them to the
  // ground, a runner, photographs pinned to it and candles on top.
  {
    const x0 = 12.56, x1 = 16.95, z0 = -27.42, z1 = -25.06, top = 1.52
    const drape = new T.BoxGeometry(x1 - x0, top, z1 - z0, 40, 8, 24), p = drape.attributes.position
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), hang = Math.min(1, (top/2 - y)/top)
      const side = Math.abs(x) > (x1 - x0)/2 - .001, end = Math.abs(z) > (z1 - z0)/2 - .001, u = side ? z : x
      const fold = hang*(.16*Math.sin(u*9 + Math.sin(u*3.1)*2) + .035*Math.sin(u*23 + 1)) + hang*hang*.05
      if (side) p.setX(i, x + Math.sign(x)*fold)
      if (end) p.setZ(i, z + Math.sign(z)*fold)
    }
    drape.computeVertexNormals()
    add('tarp', drape.translate((x0 + x1)/2, top/2, (z0 + z1)/2), 0x3c2a48)
    add('tarp', new T.PlaneGeometry(x1 - x0 + .06, .9).rotateX(-Math.PI/2).translate((x0 + x1)/2, top + .012, -26.2), 0xb0a490)
    for (let i = 0, z = -26.9, y = 1.05; i < 19; i++) {
      // pinned in knots, one over another, none straight
      if (i % 5 === 0) { z = -27.15 + (i/19)*1.85 + rand()*.25; y = .8 + rand()*.5 }
      slip(x0 - .2 - i*.0017, y + (rand() - .5)*.42, Math.max(-27.3, Math.min(-25.15, z + (rand() - .5)*.55)), -Math.PI/2 + (rand() - .5)*.3, { tilt: (rand() - .5)*.75, scale: .55 + rand()*.8 })
    }
    // What was brought to stand things on: a fruit box, a drawer, a step, none level with another.
    for (const [z, wide, high, deep, turn, tint] of [[-27.02, .62, .46, .3, .14, 0x5a4232], [-26.3, .42, .27, .34, -.22, 0x6a5440], [-25.55, .7, .6, .28, -.08, 0x4a3628], [-25.2, .3, .2, .3, .3, 0x6a5a48]]) {
      const x = x0 - .2 - deep/2
      // slats with the dark showing between them, on corner posts
      for (let k = 0; k < 3; k++) add('planks', new T.BoxGeometry(deep, high/3 - .022, wide - .02*(k % 2)).rotateY(turn + (rand() - .5)*.04).translate(x, high*(k + .5)/3, z), tint)
      add('planks', new T.BoxGeometry(deep - .05, high - .03, wide - .05).rotateY(turn).translate(x, (high - .03)/2, z), 0x1a120c)
      for (const a of [-1, 1]) for (const b of [-1, 1]) add('planks', new T.BoxGeometry(.035, high, .035).translate(a*deep/2, high/2, b*wide/2).rotateY(turn).translate(x, 0, z), 0x3a2a1c)
      for (let i = 0; i < 3 + wide*8; i++) candle(x + (rand() - .5)*deep*.6, z + (rand() - .5)*wide*.85, high, .55 + rand()*.55)
    }
    // Frames leaning there, each round one of the photographs, the moulding round it and not over it.
    for (const [z, w, h, yaw] of [[-26.68, .22, .29, .16], [-25.98, .17, .22, -.3], [-24.98, .2, .27, -.2]]) {
      const at = g => g.rotateZ(-.2).rotateY(yaw).translate(x0 - .52, h/2 + .006, z)
      for (const side of [-1, 1]) {
        small(at(new T.BoxGeometry(.026, h, .024).translate(0, 0, side*(w/2 - .012))), 0x241810)
        small(at(new T.BoxGeometry(.026, .024, w - .048).translate(0, side*(h/2 - .012), 0)), 0x241810)
      }
      small(at(new T.BoxGeometry(.006, h - .02, w - .02).translate(.008, 0, 0)), 0x1a120c)
      slip(x0 - .522, h/2 + .006, z, -Math.PI/2 + yaw, { pitch: -.2, tilt: 0, scale: (h - .048)/.25 })
    }
    // and at its foot, more, against the cloth
    for (let i = 0; i < 30; i++) candle(x0 - .12 - rand()*.3, -27.35 + rand()*2.2)
    for (let i = 0; i < 6; i++) bunch(x0 - .3 - rand()*.15, -27.2 + i*.38, -Math.PI/2 + rand() - .5)
    for (let i = 0; i < 34; i++) candle(x0 + .1 + rand()*rand()*1.4, -27.3 + rand()*2.1, top + .012, .9)
  }

  {
    const mesh = card({ at: [0, 0, 0], colour: 0xffffff, lit: true })
    const material = /** @type {any} */ (mesh.material)
    Object.assign(material, { vertexColors: true, transparent: false, depthWrite: true, side: T.FrontSide, roughness: .75 })
    const all = new T.BufferGeometry()
    for (const [name, size] of [['position', 3], ['normal', 3], ['color', 3], ['wick', 1]]) {
      const data = new Float32Array(pieces.reduce((n, g) => n + g.attributes[name].array.length, 0))
      let from = 0
      for (const g of pieces) { data.set(g.attributes[name].array, from); from += g.attributes[name].array.length }
      all.setAttribute(name, new T.BufferAttribute(data, size))
    }
    const before = material.onBeforeCompile, key = material.customProgramCacheKey()
    material.onBeforeCompile = (shader, renderer) => {
      before.call(material, shader, renderer)
      shader.vertexShader = 'attribute float wick; varying float vWick;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvWick = wick;')
      shader.fragmentShader = 'varying float vWick;\n' + shader.fragmentShader.replace('#include <opaque_fragment>', 'outgoingLight += diffuseColor.rgb*vec3(1.5, .62, .2)*vWick;\n#include <opaque_fragment>')
    }
    material.customProgramCacheKey = () => key + '-wick' 
    for (const g of pieces) g.dispose()
    mesh.geometry = all
    mesh.name = 'candles'
  }

  // ---- What the candles light. Their own light, worked out once for the stones, the front of the shrine and the
  // board, and laid over what is there by multiplying it up: wet stones and cloth keep their grain. ----
  const spills = (() => {
    const awake = { value: 0 }, flick = { value: 1 }
    // a sheet from `from`, `across` and `up` wide, facing `out`; texels per metre
    const spill = (from, across, up, out, per, reach, gain, sink = 0) => {
      const A = new T.Vector3(...across), B = new T.Vector3(...up), N = new T.Vector3(...out), O = new T.Vector3(...from)
      const w = Math.ceil(A.length()*per), h = Math.ceil(B.length()*per), light = new Float32Array(w*h*2)
      const ua = A.clone().normalize(), ub = B.clone().normalize(), d = new T.Vector3()
      for (const f of flames) {
        d.set(f.x, f.y, f.z).sub(O)
        const lift = d.dot(N) + sink, u = d.dot(ua)*per, v = d.dot(ub)*per, far = reach*3
        if (lift < .02 || lift > far) continue
        const channel = f.seed < .42 ? 0 : 1
        for (let j = Math.max(0, Math.floor(v - far*per)); j < Math.min(h, v + far*per); j++) for (let i = Math.max(0, Math.floor(u - far*per)); i < Math.min(w, u + far*per); i++) {
          const q = ((i + .5 - u)**2 + (j + .5 - v)**2)/per/per + lift*lift
          // a small flame on a surface: falls with the square of the way and with how flat it arrives
          light[(j*w + i)*2 + channel] += f.size*(lift/Math.sqrt(q))**.6/(1 + q/reach/reach)**2.2
        }
      }
      const data = new Uint8Array(w*h*4)
      for (let i = 0; i < w*h; i++) {
        const x = i % w, y = i/w | 0, edge = Math.min(1, Math.min(x, w - 1 - x, y, h - 1 - y)/(per*.25))
        for (let c = 0; c < 2; c++) data[i*4 + c] = 255*edge*(1 - Math.exp(-light[i*2 + c]*.34))
      }
      const map = new T.DataTexture(data, w, h)
      map.magFilter = map.minFilter = T.LinearFilter
      map.needsUpdate = true
      const g = new T.BufferGeometry(), P = [], U = []
      for (const [s, t] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) { P.push(...O.clone().addScaledVector(A, s).addScaledVector(B, t).toArray()); U.push(s, t) }
      g.setAttribute('position', new T.Float32BufferAttribute(P, 3))
      g.setAttribute('uv', new T.Float32BufferAttribute(U, 2))
      const mesh = new T.Mesh(g, new T.ShaderMaterial({
        uniforms: { map: { value: map }, awake, flick, gain: { value: gain } },
        transparent: true, depthWrite: false, side: T.DoubleSide,
        blending: T.CustomBlending, blendSrc: T.DstColorFactor, blendDst: T.OneFactor,
        vertexShader: 'varying vec2 q; void main(){ q = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position, 1.); }',
        fragmentShader: `uniform sampler2D map; uniform float awake, flick, gain; varying vec2 q;
          void main(){
            vec2 l = texture2D(map, q).rg;
            float k = (l.r + l.g*awake)*flick;
            gl_FragColor = vec4(vec3(1., .5, .17)*k*gain + vec3(.25, .2, .05)*k*k*gain, 1.);
          }`,
      }))
      mesh.name = 'candle light'
      mesh.userData.skipDeckReflection = true
      mesh.renderOrder = -1
      group.add(mesh)
    }
    return { spill, awake, flick }
  })()

  // ---- The names quilt: what the night readers sew while they read. Under the shelter, behind the crates. ----
  // Meshes of its own with names of their own (baked light untouched), and its own run of numbers.
  {
    let seed = 71
    const r = () => (seed = Math.imul(seed, 1664525) + 1013904223 >>> 0)/4294967296
    const picture = (w, h, draw) => {
      if (typeof document === 'undefined' || !document.createElementNS) return new T.Texture()
      const c = document.createElement('canvas')
      c.width = w
      c.height = h
      const g = c.getContext('2d')
      if (!g) return new T.Texture()
      draw(g, w, h)
      // the weave, over everything that was sewn or painted on it
      for (let i = 0; i < w*h/28; i++) {
        g.fillStyle = r() < .5 ? `rgba(255,240,215,${r()*.13})` : `rgba(20,10,5,${r()*.2})`
        g.fillRect(r()*w, r()*h, r() < .5 ? 5 : 1.5, r() < .5 ? 1.5 : 4)
      }
      const map = new T.CanvasTexture(c)
      map.colorSpace = T.SRGBColorSpace
      map.anisotropy = 8
      return map
    }
    const scan = name => {
      const map = typeof document === 'undefined' || !document.createElementNS ? new T.Texture() : new T.TextureLoader().load(`/textures/${name}_n.jpg`)
      map.wrapS = map.wrapT = T.RepeatWrapping
      map.repeat.set(3, 3)
      return map
    }
    const made = (name, geometry, map, normal = 'hessian') => {
      const mesh = card({ at: [0, 0, 0], colour: 0xffffff, map, lit: true })
      Object.assign(/** @type {any} */ (mesh.material), { transparent: false, depthWrite: true, side: T.DoubleSide, roughness: .92, normalMap: scan(normal) })
      mesh.geometry.dispose()
      mesh.geometry = geometry
      mesh.name = 'concourse ' + name
      mesh.receiveShadow = true
      return mesh
    }
    const stitches = (g, x, y, w, h) => {
      g.strokeStyle = 'rgba(240,230,200,.85)'
      g.lineWidth = 4
      g.setLineDash([11, 9])
      g.strokeRect(x, y, w, h)
      g.setLineDash([])
    }
    const quilt = picture(1024, 800, (g, W, H) => {
      g.fillStyle = '#3a2c34'
      g.fillRect(0, 0, W, H)
      // The band along the top, letters cut from a yellow oilskin.
      g.fillStyle = '#22386a'
      g.fillRect(14, 14, W - 28, 190)
      stitches(g, 28, 28, W - 56, 162)
      g.textAlign = 'center'
      g.textBaseline = 'middle'
      g.font = 'bold 134px "Trebuchet MS", sans-serif'
      let x = W/2 - g.measureText('COME HOME').width/2
      for (const letter of 'COME HOME') {
        const wide = g.measureText(letter).width
        g.save()
        g.translate(x + wide/2, 112 + (r() - .5)*12)
        g.rotate((r() - .5)*.1)
        g.fillStyle = '#12101c'
        g.fillText(letter, 5, 6)
        g.fillStyle = '#f2c04a'
        g.fillText(letter, 0, 0)
        g.restore()
        x += wide
      }
      const cloth = ['#9a3a30', '#d8c8a4', '#3c6a62', '#b9772e', '#5a3a6a', '#c9b7b0', '#56713a', '#2f4a78', '#a45a66', '#e0d6c0']
      const w = (W - 28)/5, h = (H - 232)/3
      for (let j = 0; j < 3; j++) for (let i = 0; i < 5; i++) {
        const n = j*5 + i, px = 14 + i*w, py = 218 + j*h
        const ground = cloth[(n*3 + j)%cloth.length], pale = ['#d8c8a4', '#c9b7b0', '#e0d6c0', '#b9772e'].includes(ground)
        const ink = pale ? '#241820' : '#f4ead0'
        g.fillStyle = ground
        g.fillRect(px + 5, py + 5, w - 10, h - 10)
        // a print on some of the cloth
        g.fillStyle = 'rgba(0,0,0,.13)'
        if (n%3 === 1) for (let k = 14; k < w - 14; k += 26) g.fillRect(px + k, py + 5, 9, h - 10)
        if (n%4 === 2) for (let a = 20; a < w - 10; a += 30) for (let b = 20; b < h - 10; b += 30) { g.beginPath(); g.arc(px + a, py + b, 6, 0, 7); g.fill() }
        stitches(g, px + 12, py + 12, w - 24, h - 24)
        // one is still empty, the needle left in it
        if (n === 13) {
          g.strokeStyle = '#d8d8d0'
          g.lineWidth = 5
          g.beginPath(); g.moveTo(px + 60, py + 60); g.lineTo(px + 112, py + 104); g.stroke()
          g.strokeStyle = '#9a1c20'
          g.lineWidth = 3
          g.beginPath(); g.moveTo(px + 60, py + 60); g.bezierCurveTo(px + 20, py + 120, px + 150, py + 130, px + 100, py + h + 20); g.stroke()
          continue
        }
        const cx = px + w/2, cy = py + h*.4
        g.fillStyle = g.strokeStyle = ink
        g.lineWidth = 7
        g.lineJoin = g.lineCap = 'round'
        g.beginPath()
        if (n%5 === 0) { // a house
          g.strokeRect(cx - 36, cy - 8, 72, 52)
          g.moveTo(cx - 48, cy - 4); g.lineTo(cx, cy - 46); g.lineTo(cx + 48, cy - 4); g.stroke()
          g.fillStyle = '#f2c04a'; g.fillRect(cx + 8, cy + 6, 18, 18)
        } else if (n%5 === 1) { // a hand, pressed in paint
          g.ellipse(cx, cy + 14, 26, 30, 0, 0, 7); g.fill()
          for (let k = 0; k < 5; k++) { const a = -2.5 + k*.46; g.lineWidth = 13; g.beginPath(); g.moveTo(cx + Math.cos(a)*18, cy + 10 + Math.sin(a)*18); g.lineTo(cx + Math.cos(a)*(k ? 52 : 40), cy + 10 + Math.sin(a)*(k ? 52 : 40)); g.stroke() }
        } else if (n%5 === 2) { // a boat
          g.moveTo(cx - 52, cy + 14); g.lineTo(cx + 52, cy + 14); g.lineTo(cx + 30, cy + 38); g.lineTo(cx - 32, cy + 38); g.closePath(); g.fill()
          g.beginPath(); g.moveTo(cx, cy + 10); g.lineTo(cx, cy - 46); g.lineTo(cx + 40, cy + 2); g.closePath(); g.stroke()
        } else if (n%5 === 3) { // a heart
          g.moveTo(cx, cy + 40); g.bezierCurveTo(cx - 74, cy - 10, cx - 26, cy - 56, cx, cy - 16); g.bezierCurveTo(cx + 26, cy - 56, cx + 74, cy - 10, cx, cy + 40)
          g.fillStyle = ground === '#9a3a30' ? '#f4ead0' : '#a81c28'; g.fill()
        } else { // a face, as a child draws one
          g.arc(cx, cy, 40, 0, 7); g.stroke()
          for (const e of [-13, 13]) { g.beginPath(); g.arc(cx + e, cy - 9, 5, 0, 7); g.fill() }
          g.beginPath(); g.arc(cx, cy + 4, 20, .5, 2.65); g.stroke()
          for (let k = 0; k < 9; k++) { g.beginPath(); g.moveTo(cx - 34 + k*8.5, cy - 30 - Math.sin(k/8*3.14)*12); g.lineTo(cx - 40 + k*10, cy - 52 - Math.sin(k/8*3.14)*12); g.stroke() }
        }
        g.fillStyle = ink
        g.font = 'italic bold 34px serif'
        g.fillText(NAMES[(n*5 + 2) % NAMES.length], cx, py + h - 40, w - 30)
      }
    })
    // Cloth hung or laid: at(u, v) gives the point, the picture lies on it once (or the window uv asks for).
    const cloth = (nu, nv, at, uv = (u, v) => [u, 1 - v]) => {
      const g = new T.PlaneGeometry(1, 1, nu, nv), p = g.attributes.position, t = g.attributes.uv
      for (let i = 0; i < p.count; i++) {
        const u = t.getX(i), v = 1 - t.getY(i)
        p.setXYZ(i, ...at(u, v))
        t.setXY(i, ...uv(u, v))
      }
      g.computeVertexNormals()
      return g
    }
    // The quilt on its pole, pinched up at five ties, the foot heavy and uneven. u runs toward -x: it reads from the clock side.
    made('quilt', cloth(48, 36, (u, v) => {
      const sag = .09*Math.abs(Math.sin(u*Math.PI*4))*(1 - v*.7)
      const fold = (.025 + .085*v)*Math.sin(u*27 + Math.sin(v*4 + u*5)*1.3) + .03*v*Math.sin(u*61)
      return [18.95 - u*4.1 + .03*Math.sin(v*9)*(u - .5), 4.08 - v*2.85 - sag + v*v*v*.07*Math.sin(u*13), -5.4 + fold]
    }), quilt)
    // What it hangs from: a ship's spar on two ropes, and the tied tassels.
    const bits = [new T.CylinderGeometry(.05, .06, 4.5, 9).rotateZ(Math.PI/2).translate(16.9, 4.12, -5.37)]
    for (const x of [14.95, 18.85]) bits.push(new T.CylinderGeometry(.014, .014, .9, 5).translate(x, 4.55, -5.37))
    for (let k = 0; k <= 4; k++) bits.push(new T.TorusGeometry(.075, .016, 5, 10).rotateY(Math.PI/2).translate(18.95 - k*1.025, 4.1, -5.37))
    const spar = mergeParts(bits)
    const painted = (mesh, hex) => /** @type {any} */ (mesh.material).color.setHex(hex)
    painted(made('spar', spar, null, 'planks'), 0x4a3424)

    // The two crates are where they sew: a plaid blanket over one, down to the stones, and another quilt half done.
    const plaid = picture(512, 512, (g, W) => {
      g.fillStyle = '#7a2a2e'
      g.fillRect(0, 0, W, W)
      for (const [from, wide, ink] of /** @type {[number, number, string][]} */ ([[0, 70, 'rgba(20,40,70,.55)'], [96, 14, 'rgba(230,214,170,.7)'], [140, 34, 'rgba(16,48,40,.55)']]))
        for (let a = from; a < W; a += 192) { g.fillStyle = ink; g.fillRect(a, 0, wide, W); g.fillRect(0, a, W, wide) }
    })
    // over the back edge, across the top, down the face that looks at the clock
    const over = (x0, wide, drop, seedling) => (u, v) => {
      const x = x0 - u*wide, ripple = Math.sin(u*17 + seedling) + .5*Math.sin(u*39 + seedling*2)
      if (v < .42) { const k = v/.42; return [x, 1.53 + .012*ripple*k + .03*Math.sin(k*9 + u*4)**2, -6.0 - k*1.76] }
      const k = (v - .42)/.58
      return [x + .05*k*Math.sin(u*7 + seedling), 1.53 - k*(drop + .09*Math.sin(u*5 + seedling*3)), -7.775 - Math.min(1, k*7)*.025 - k*(.07 + .06*ripple)]
    }
    made('blanket', cloth(36, 30, over(17.78, 1.22, 1.45, 1.7)), plaid)
    made('patchwork', cloth(30, 26, over(18.84, .92, .78, 4.1), (u, v) => [.02 + u*.4, .72 - v*.7]), quilt)

    // Candles and a tin of thread where the hands rest.
    const wax = []
    for (const [x, y, z, h] of [[16.42, 1.52, -7.55, .22], [16.62, 1.52, -7.35, .13], [16.36, 1.52, -7.2, .3], [17.45, 1.56, -7.5, .1], [16.55, 0, -8.05, .26], [16.3, 0, -7.98, .14], [16.8, 0, -8.12, .1]]) {
      wax.push(new T.CylinderGeometry(.034, .04, h, 9).translate(x, y + h/2, z), new T.CylinderGeometry(.075, .09, .012, 10).translate(x, y + .006, z))
      flames.push({ x, y: y + h + .045, z, size: 1, seed: r(), flat: 0, order: Math.hypot(x - face, z - mid) })
    }
    painted(made('wax', mergeParts(wax), null, 'plaster'), 0xd8cbb0)

    // Where the reader sits, and the bucket the candle ends go in.
    for (const [path, x, z, yaw] of /** @type {[string, number, number, number][]} */ ([['/props/painted_wooden_bench.glb', 17.15, -8.22, Math.PI - .08],
      ['/props/wooden_bucket_01.glb', 18.2, -8.4, .4]]))
      load(path).then(o => { o.position.set(x, 0, z); o.rotation.y = yaw; group.add(o) })
    // A square half sewn, left over the arm of the bench.
    made('square', cloth(14, 12, (u, v) => [17.55 - u*.55, v < .4 ? .49 + .012*Math.sin(u*9) : .49 - (v - .4)*.62, v < .4 ? -7.98 - v*1.15 : -8.47 - .03*Math.sin(u*14)*(v - .4)], (u, v) => [.42 + u*.19, .48 - v*.24]), quilt)
  }

  // Several pieces as one, no index.
  function mergeParts(list) {
    const flat = list.map(g => g.index ? g.toNonIndexed() : g), out = new T.BufferGeometry()
    for (const [name, size] of [['position', 3], ['normal', 3], ['uv', 2]]) {
      const data = new Float32Array(flat.reduce((n, g) => n + g.attributes[name].array.length, 0))
      let from = 0
      for (const g of flat) { data.set(g.attributes[name].array, from); from += g.attributes[name].array.length }
      out.setAttribute(name, new T.BufferAttribute(data, size))
    }
    for (const g of new Set([...list, ...flat])) g.dispose()
    return out
  }

  spills.spill([8, .022, -7], [12, 0, 0], [0, 0, -26], [0, 1, 0], 11, .46, 8)
  spills.spill([12.29, .02, -27.55], [0, 0, 2.65], [0, 1.6, 0], [-1, 0, 0], 40, .42, 2.6, .22)
  spills.spill([face - .14, .9, mid - 2.45], [0, 0, 4.9], [0, 2.5, 0], [-1, 0, 0], 24, .55, 2.2)

  // ---- The paper: one draw, lit by the candles below it and by whatever light passes. ----
  const shared = { time: uniforms.time, burst: uniforms.burst, burstAt: uniforms.burstAt, awake: { value: 0 }, seen: { value: 0 }, ending: { value: 0 } }
  {
    const g = new T.PlaneGeometry(.18, .25, 3, 4), cells = new Float32Array(slips.length*3)
    const mesh = new T.InstancedMesh(g, new T.ShaderMaterial({
      uniforms: { ...shared, map: { value: slipAtlas(T, rand) } }, side: T.DoubleSide,
      vertexShader: `attribute vec3 cell; uniform float time; varying vec2 vUv; varying vec3 world, normalW; varying float seed;
        void main(){
          seed = cell.z;
          vUv = (cell.xy + uv)*vec2(.125, .2);
          vec3 p = position;
          float loose = .5 - p.y/.25;
          // pinned at the top, the foot lifting, one corner curled
          p.z += loose*loose*(.014 + .012*sin(time*(.7 + seed) + seed*40.)) + p.x*p.x*(seed*3.) + max(p.x*sign(seed - .5) - p.y - .11, 0.)*.5;
          vec4 w = modelMatrix*instanceMatrix*vec4(p, 1.);
          world = w.xyz;
          normalW = normalize(mat3(modelMatrix*instanceMatrix)*vec3(0., 0., 1.));
          gl_Position = projectionMatrix*viewMatrix*w;
        }`,
      fragmentShader: `uniform sampler2D map; uniform float time, awake, seen, ending; uniform vec4 burst; uniform vec3 burstAt;
        varying vec2 vUv; varying vec3 world, normalW; varying float seed;
        void main(){
          vec4 paper = texture2D(map, vUv);
          if (paper.a < .5) discard;
          // moon on it, then the candles from below, dying out up the wall
          vec3 light = vec3(.03, .036, .095);
          float flick = .9 + .1*sin(time*7. + world.x*4. + world.z*5.)*sin(time*3.3 + world.z*2.);
          light += vec3(1., .5, .18)*exp(-max(world.y - .2, 0.)*1.5)*(.2 + .25*awake)*flick*(.6 + .8*seed);
          light += vec3(.5, .36, .2)*awake*.22;
          // the ending: every name takes its own light, outward from where you stand, with a bright crest
          if (ending > 0.) {
            float due = length(world.xz - vec2(15., -10.))*.22 + seed*.35;
            light += vec3(1.25, .82, .38)*smoothstep(due, due + .25, ending)*flick + vec3(2.6, 1.9, 1.)*exp(-pow((ending - due - .3)*3.5, 2.))*step(due, ending);
          }
          // the player's light: white as the front passes, and the names stay legible for a while after
          vec3 away = burstAt - world;
          float hit = 1. - smoothstep(burst.w*.8, burst.w + 3., length(away));
          light += min(burst.rgb*hit*11. + vec3(.55, .5, .41)*seen, vec3(.95))*(.35 + .65/(1. + .006*dot(away, away)));
          // foxed, rain-darkened from the foot up, the ink run here and there
          float damp = texture2D(map, vUv*.999).a;
          float blot = sin(world.x*31. + world.y*17. + seed*60.)*sin(world.y*43. - world.z*29.) + .6*sin(world.z*71. + world.y*59.);
          paper.rgb *= damp*(.86 + .09*blot)*mix(.62, 1., smoothstep(0., .7 + .3*seed, fract(vUv.y*5.) + .25*blot));
          gl_FragColor = vec4(paper.rgb*light*(.75 + .35*seed), 1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }), slips.length)
    const o = new T.Object3D()
    slips.forEach((s, i) => {
      o.position.set(s.x, s.y, s.z)
      o.rotation.set(s.pitch, s.yaw, s.tilt, 'YXZ')
      o.scale.setScalar(s.scale)
      o.updateMatrix()
      mesh.setMatrixAt(i, o.matrix)
      cells.set([Math.floor(rand()*8), Math.floor(rand()*5), rand()], i*3)
    })
    g.setAttribute('cell', new T.InstancedBufferAttribute(cells, 3))
    mesh.name = 'names'
    mesh.frustumCulled = false
    group.add(mesh)
  }

  // ---- The flames: one draw. Each is a tongue of fire with its halo, and its pool on the wet stone. ----
  {
    const pools = flames.filter((f, i) => i % 3 === 0).map(f => ({ ...f, flat: 1, y: f.y > .7 ? f.y - .2 : .016 }))
    const all = [...flames, ...pools]
    const g = new T.PlaneGeometry(1, 1), at = new Float32Array(all.length*4), more = new Float32Array(all.length*3)
    all.forEach((f, i) => { at.set([f.x, f.y, f.z, f.size], i*4); more.set([f.seed, f.order, f.flat], i*3) })
    const mesh = new T.InstancedMesh(g, new T.ShaderMaterial({
      uniforms: { ...shared, wave: { value: 0 } }, transparent: true, depthWrite: false, blending: T.AdditiveBlending,
      vertexShader: `attribute vec4 at; attribute vec3 more; uniform float time, wave; varying vec2 q; varying float power, pool, hue;
        void main(){
          pool = more.z; hue = fract(more.x*7.);
          // Two in five burn all night; the rest are lit outward from the clock.
          float on = more.x < .42 ? 1. : smoothstep(more.y, more.y + .6, wave);
          power = on*(.86 + .09*sin(time*(9. + more.x*6.) + more.x*50.) + .05*sin(time*23. + more.x*90.));
          q = position.xy*2.;
          vec4 p;
          if (more.z > .5) p = viewMatrix*vec4(at.xyz + vec3(position.x, 0., position.y)*.62*at.w, 1.);
          else {
            p = viewMatrix*vec4(at.xyz, 1.);
            p.x += position.x*.2*at.w + q.y*q.y*.004*sin(time*5. + more.x*30.)*step(0., q.y);
            p.y += position.y*.26*at.w;
            p.z += .03;
          }
          gl_Position = power > 0. ? projectionMatrix*p : vec4(2., 2., 2., 1.);
        }`,
      fragmentShader: `varying vec2 q; varying float power, pool, hue;
        void main(){
          float d = length(q);
          vec3 c;
          if (pool > .5) c = vec3(1., .42, .1)*pow(max(1. - d, 0.), 2.2)*.11;
          else {
            vec2 f = vec2(q.x*5.4*(1. + max(q.y, 0.)*1.7), (q.y + .03)*(q.y > 0. ? 2.6 : 4.2));
            float body = smoothstep(1., .35, length(f));
            float core = smoothstep(.75, .1, length(f*vec2(1.6, 1.3) + vec2(0., .25)));
            vec3 fire = mix(vec3(3.4, 1.15, .2), vec3(3.6, 1.7, .4), hue);
            c = fire*body + vec3(3., 2.6, 1.7)*core + vec3(.5, .2, .045)*pow(max(1. - d, 0.), 2.6);
            c *= 1. - .6*body*smoothstep(-.02, -.16, q.y);
          }
          gl_FragColor = vec4(c*power, 1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }), all.length)
    g.setAttribute('at', new T.InstancedBufferAttribute(at, 4))
    g.setAttribute('more', new T.InstancedBufferAttribute(more, 3))
    mesh.name = 'candle flames'
    mesh.frustumCulled = false
    group.add(mesh)
    shared.wave = mesh.material.uniforms.wave
  }

  // A bench where someone has been sitting up, and a child's chair brought out and left.
  for (const [path, x, z, yaw, s] of [['/props/painted_wooden_bench.glb', 12.4, -31.45, 0, 1], ['/props/painted_wooden_chair_01.glb', 17.2, -28.9, -1.9, .62]])
    load(path).then(o => { o.position.set(x, 0, z); o.rotation.y = yaw; o.scale.multiplyScalar(s); group.add(o) })

  // Her ending: the hall clock over the passage takes its light and its hands run round to now, and strings of
  // lamps light away from it across the square, while every name below takes its own (the paper's shader).
  const garlands = (() => {
    const eye = [18, 1.55, -14.2], ahead = [-.64, 0, .768], side = [-.768, 0, -.64]
    const at = (far, across, y) => [eye[0] + ahead[0]*far + side[0]*across, y, eye[2] + ahead[2]*far + side[2]*across]
    const hub = at(6, .3, 3.35), yaw = Math.atan2(-ahead[0], -ahead[2])
    const turned = a => [Math.cos(yaw)*Math.sin(a), Math.cos(a), -Math.sin(yaw)*Math.sin(a)]
    const round = (r, a, out) => [hub[0] + turned(a)[0]*r - ahead[0]*out, hub[1] + turned(a)[1]*r, hub[2] + turned(a)[2]*r - ahead[2]*out]
    // the case and the dark face are there all night
    const face = card({ at: round(0, 0, .02), size: [1.8, 1.8], colour: [.05, .047, .042], map: dialMap(T, rand), yaw })
    face.material.depthWrite = true
    const frame = new T.Mesh(new T.TorusGeometry(.91, .07, 8, 48), new T.MeshBasicMaterial({ color: 0x4a3c22 }))
    frame.name = 'finale clock rim'
    frame.position.fromArray(hub)
    frame.rotation.y = yaw
    group.add(frame)
    face.name = 'finale clock face'
    const hands = [[.45, .07], [.72, .042]].map(([long, wide]) => {
      const hand = new T.Mesh(new T.PlaneGeometry(wide, long).translate(0, long*.42, 0), new T.MeshBasicMaterial({ color: 0x0b0908, side: T.DoubleSide }))
      hand.name = 'finale clock hand'
      hand.position.fromArray(round(0, 0, .09 + wide*.2))
      group.add(hand)
      return hand
    })
    for (const s of [-1, 1]) { const rod_ = new T.Mesh(new T.CylinderGeometry(.03, .03, 1.6, 5).translate(0, .8, 0), new T.MeshBasicMaterial({ color: 0x6a5836 })); rod_.name = 'finale clock chain'; rod_.position.fromArray(round(.75, s*.6, 0)); group.add(rod_) }
    const marks = Array.from({ length: 60 }, (_, i) => ({ at: round(.91, i/60*Math.PI*2, .09), delay: .15 + i*.022, colour: [4.5, 2.9, 1.1], scale: i % 5 ? .6 : 1.25 }))
    const bulbs = []
    for (const [n, end] of [at(2.6, -2.2, 3.75), at(2.6, 2, 3.75), at(7, -5, 3.3), at(5.5, 2.8, 3.1), at(13, -4, 3.9), at(13, 3.5, 3.9)].entries()) {
      sag([hub[0], hub[1] + .95, hub[2]], end, 22, .45).forEach((p, i) => bulbs.push({ at: p, delay: 1 + (n % 2)*.2 + Math.floor(n/2)*.35 + i*.055, colour: i % 6 === 3 ? [4, 1.1, .5] : [4.6, 3, 1.3] }))
    }
    const parts = [
      glints(T, 'concourse dial', marks, { shape: new T.SphereGeometry(.04, 8, 6), over: .2 }),
      glints(T, 'concourse lamps', bulbs, { shape: new T.SphereGeometry(.05, 8, 6), over: .3 }),
    ]
    for (const part of parts) group.add(part.group)
    parts.push({ group: face, update(t) {
      const k = catching(t, .5, 1.1)
      face.material.color.setRGB(.05 + 1.0*k, .047 + .82*k, .042 + .52*k)
      // from fourteen past nine, running to catch up with the night
      const run = t ? Math.min(1, Math.max(0, (t - .6)/3.6)) : 0, turns = run*run*(3 - 2*run)*5
      for (const [i, hand] of hands.entries()) {
        hand.rotation.set(0, yaw, 0, 'YXZ')
        hand.rotateZ(-(i ? 14/60 + turns : (9 + 14/60)/12 + turns/12)*Math.PI*2)
      }
    } })
    parts.at(-1).update(0)
    return parts
  })()

  return {
    frame(dt, time, state) {
      shared.awake.value += ((state.woken ? 1 : 0) - shared.awake.value)*Math.min(1, dt*.7)
      shared.seen.value = Math.max(shared.seen.value*Math.exp(-dt/1.4), Math.min(1, state.burst.k*3))
      shared.wave.value = state.woken ? shared.wave.value + dt*5 : 0
      shared.ending.value = since('concourse', dt)
      spills.awake.value = Math.min(1, shared.wave.value/12)
      spills.flick.value = .93 + .05*Math.sin(time*8.3)*Math.sin(time*2.9) + .03*Math.sin(time*17)
      for (const part of garlands) part.update(shared.ending.value)
      const k = shared.awake.value
      dial.material.color.setRGB(.62 + .75*k, .58 + .55*k, .5 + .25*k)
    },
  }
}
