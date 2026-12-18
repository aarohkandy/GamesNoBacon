import * as THREE from 'three'
import { loft, Parts } from './model-parts.js'

const carbon = 0x19232d, rubber = 0x10181f, inset = 0x26333c

function targetingFrame(p, s, gun, insetPin) {
  const high = gun === 'prism'
  const small = gun === 'pulse'
  const y = s.lens
  const z = high ? 0.074 : small ? 0.115 : 0.049
  if (small || gun === 'gust') {
    // Open rear notch, protected post and dull ivory sight inserts.
    p.box(0x505250, .068, y - .086, .038, 0, (y + .04) / 2, z, .002, null, 'alloy')
    for (const side of [-1, 1]) {
      const guard = [[.009,-.026],[.034,-.026],[.034,-.017],[.024,-.006],[.012,-.006]]
      if (side < 0) guard.reverse()
      const rings = [-.018,.009,.014].map(d => guard.map(([x, h]) => [
        x * side, y + h - (d < 0 ? .009 : 0), z + d,
      ]))
      p.add(loft(rings, false, true), s.dark, 0, 0, 0, null, 'alloy')
      p.rod(0x1b2425, .0047, .0015, side * .018, y - .012, z + .014, 'z', 14)
      p.rod(0xa1a494, .0032, .0011, side * .018, y - .012, z + .0147, 'z', 12, 'shell')
      p.rod(0xbdbfac, .0021, .0009, side * .018, y - .012, z + .0153, 'z', 10, 'light')
      for (let row=0; row<3; row++) {
        p.box(0x2b2b2a, .019, .0013, .0012, side * .021, y - .019 - .0029*row,
          z + .0141, 0, null, 'alloy')
      }
    }
    const post = small ? -.099 : -.202
    p.box(s.dark, .011, y - .071, .014, 0, (y + .055) / 2, post, .0015, null, 'alloy')
    p.box(0xe5b363, .004, .006, .001, 0, y - .014, post + .0073, 0, null, 'light')
    p.box(0x232929, .055, .009, .001, 0, y - .0315, z + .0192)
    p.box(0x978468, .007, .0014, .0013, 0, y - .0315, z + .0197, 0, null, 'alloy')
    for (const side of [-1, 1]) {
      for (let i=1;i<=4;i++) {
        p.box(0x9a9786,.0009, i%2 ? .0029 : .0047,.0013,
          side*(.003+.005*i), y-.0315,z+.0197,0,null,'alloy')
      }
    }
    return
  }
  const r = high ? .054 : .042
  const depth = high ? .174 : .057
  p.box(0x292c2c, .079, .026, depth + .026, 0, y - r - .009, z, .003)
  if (!high) p.box(carbon, .074, .014, .078, 0, .074, z, .002)
  for (const sign of [-1, 1]) {
    const offset = z + sign * depth * .37
    p.box(0x3d4140, .09, .022, .017, 0, y - r - .013, offset, .002, null, 'alloy')
    insetPin(p, -.045, y - r - .013, offset, .0064)
  }
  if (high) p.box(s.dark, 0.108, 0.038, 0.242, 0, 0.078, 0.016, 0.009)
  // Revolve each hollow housing as a continuous turned part. The two
  // internal shoulders keep the aperture clear through the full travel.
  function collar(radius, length, position, color, thickness, finish = 'alloy') {
    const outside = radius + thickness / 2, inside = radius - thickness / 2
    const lip = Math.min(.0013, length * .24, thickness * .28)
    const end = length / 2
    const section = [
      [outside, -end + lip], [outside, end - lip], [outside - lip, end],
      [inside + lip, end], [inside, end - lip], [inside, -end + lip],
      [inside + lip, -end], [outside - lip, -end], [outside, -end + lip],
    ].map(([x, y]) => new THREE.Vector2(x, y))
    const ring = new THREE.LatheGeometry(section, 32)
    p.add(ring, color, 0, y, position, [Math.PI / 2, 0, 0], finish)
  }
  const back = z + depth / 2
  const base = y - r - .009
  p.box(0x454948,.07,.018,.003,0,base,back+.0132,.0013,null,'alloy')
  for (const side of [-1,1]) {
    p.rod(0x83897c,.0047,.0016,.027*side,base,back+.0144,'z',12)
    p.rod(0x23292a,.0028,.0015,.027*side,base,back+.0148,'z',6)
  }
  for (let i=-4;i<=4;i++) {
    p.box(i ? 0x96968a : 0xc4a96f,.0014,i%2 ? .003 : .006,.001,.004*i,
      base,back+.0149,0,null,'shell')
  }
  collar(r, depth, z, 0x424543, high ? .012 : .009)
  collar(r + .004, .016, back - .011, s.dark, .011, 'soft')
  collar(r - .0035, .003, back + .0008, 0x939287, .0025)
  collar(r - .005, .004, back - .006, rubber, .003)
  if (high) {
    collar(r + .004, .021, z - depth * .42, s.trim, .014)
    p.rod(inset, .021, .029, -.062, y, z, 'x', 16)
    p.rod(s.trim, .017, .005, -.078, y, z, 'x', 16)
    p.rod(carbon, .012, .007, -.08, y, z, 'x', 16)
  }
  // Witness line on the fixed rim and an indexed adjustment collar.
  collar(r + .0047, .0032, back - .021, 0x797971, .002)
  for (let i = -5; i <= 5; i++) {
    const a = 2 * Math.PI * i / 28
    const radius = r + .0049
    p.box(0xbcb7a4, .0009, i % 2 ? .0029 : .005, .001,
      -radius * Math.sin(a), y + radius * Math.cos(a), back - .003, 0, [0,0,a], 'shell')
  }
  // Moulded thumb ridges on the eyepiece and a single stamped zero line.
  for (let i = 0; i < 28; i++) {
    const a = 2 * Math.PI * i / 28
    p.box(i ? rubber : 0xaaa38d, .004, .002, .012, -(r + .0097) * Math.sin(a),
      y + (r + .0097) * Math.cos(a), back - .011, 0, [0, 0, a], i ? 'soft' : 'alloy')
  }
}

// Independent strips are exposed in order by the magazine's draw range.
// Keep the bezel and unlit recesses on the receiver even when it is empty.
export function fieldOptics(p, s, gun, insetPin) {
  targetingFrame(p, s, gun, insetPin)
  if (p.simple) return null
  const y = gun === 'gust' ? 0 : gun === 'prism' ? .014 : .009
  const z = s.tail + (gun === 'gust' ? .01 : .004)
  p.fairing(0x272e31, [[z-.009,.079,.042,y,.005],[z+.005,.08,.043,y,.005],
    [z+.009,.072,.035,y,.004]], 'soft')
  p.fairing(0x878879, [[z+.008,.071,.033,y,.004],[z+.010,.071,.033,y,.004],
    [z+.012,.066,.028,y,.002]], 'alloy')
  p.box(0x242a2c, .051, .022, .0014, 0, y, z + .0122, .0006, null, 'shell')
  const bars = new Parts()
  for (let i = 0; i < 5; i++) {
    const x = -.018 + i * .009
    p.box(0x101416, .006, .014, .001, x, y, z + .0129, .0004, null, 'alloy')
    p.box(0x888d7c, .0024, .0009, .001, x, y - .0085, z + .0129)
    bars.box(i ? s.light : 0xe17a45, .003, .010, .0007, x, y + .0005, z + .01335, 0, null, 'light')
  }
  for (const side of [-1, 1]) {
    const cx = .029*side
    p.rod(0x282d2c, .0027, .0011, cx, y, z+.0122, 'z', 10, 'shell')
    p.rod(0xbcbcad, .0021, .0012, cx, y, z+.0125, 'z', 10)
    p.rod(0x232c2a, .0013, .0013, cx, y, z+.0127, 'z', 6)
    for (const height of [y - .024, y + .024]) {
      const x = side * .031
      p.rod(0x212a2e, .0053, .0039, x, height, z-.0046, 'z', 14)
      p.rod(0x787e78, .0041, .0042, x, height, z-.004, 'z', 12)
      p.rod(rubber, .0022, .0045, x, height, z-.0037, 'z', 6)
    }
  }
  return bars.build('chargeMeter')
}
