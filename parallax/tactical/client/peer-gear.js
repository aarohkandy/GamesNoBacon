import * as THREE from 'three'
import { PeerParts, pipe, sensor } from './peer-finish.js'
import { trim } from './operator-detail.js'

const carbon = 0x19232d, rubber = 0x10181f, metal = 0x52606a, inset = 0x26333c

// At match distance a metre of equipment can occupy fewer than 100 pixels.
// Gang the side inlays into the same two indexed batches as the shell. Each
// inlay needs just two faces, including the slanted machined parting lines.
function inlay(p, color, x, z, y, length, height, rake = 0, lit = false) {
  const a = length / 2, b = height / 2, d = rake / 2
  for (const sign of [-1, 1]) {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute([
      0, -b, -a - d, 0, b, -a + d, 0, b, a + d, 0, -b, a - d,
    ], 3))
    g.setIndex(sign > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2])
    g.computeVertexNormals()
    p.add(g, color, sign * x, y, z, null, lit ? 'light' : 'shell')
  }
}

export function athleteTagger(gun, spec, finish) {
  const { nose, tail } = spec
  const small = gun === 'pulse', heavy = gun === 'prism', short = gun === 'gust'
  const power = spec.light
  const slate = new THREE.Color(finish.shell).lerp(new THREE.Color(finish.dark),.51)
  const steel = 0x738390, edge = 0x526571
  const p = new PeerParts()
  const width = small ? .094 : heavy ? .12 : .108
  const x = width / 2, head = small ? nose + .061 : -.117
  const back = small ? tail : .173

  // Graphite chassis, sloping rear cover and a separate lower grip cradle.
  p.mark(trim.belt).fairing(carbon, [
    [head - .014, width * .74, .064], [head + .012, width, .093],
    [.101, width, .103, -.004], [back - .015, width * .8, .075, .004],
    [back, width * .64, .054, .004],
  ])
  p.mark(trim.shell).fairing(slate, [
    [head, width * .91, .053, .018], [head + .025, width + .009, .078, .021, .013],
    [.095, width + .009, .078, .021, .013], [.126, width, .056, .022],
  ])
  const face = x + .005
  inlay(p, rubber, face, .019, .013, .132, .037, .012)
  inlay(p, edge, face + .0007, .021, .013, .12, .026, .007)
  inlay(p, rubber, face + .0014, .019, .013, .111, .017, .004)
  inlay(p, power, face + .002, .012, .013, .078, .0075, .003, true)
  inlay(p, steel, face + .002, .063, .013, .009, .009, .003)
  for (let i = 0; i < 3; i++) {
    inlay(p, rubber, face, head + .035 + i * .012, .019, .006, .035, -.011)
  }
  inlay(p, rubber, face + .0003, .087, .021, .0045, .049, .011)
  p.mark(trim.sling).box(rubber, width * .66, .015, .16, 0, .064, .009)
  p.mark(trim.clasp).box(edge, width * .77, .008, .075, 0, .071, -.026)
  p.bridge(rubber, [0, -.028, .102], [0, -.184, .138], .055, .068)
  p.mark(trim.palm).bridge(slate, [0, -.062, .113], [0, -.164, .137], .059, .055)
  p.box(carbon, .066, .022, .081, 0, -.184, .137, 0, [-.15, 0, 0])
  p.box(edge, .067, .005, .071, 0, -.176, .133, 0, [-.15, 0, 0])
  p.bridge(inset, [0, -.041, -.013], [0, -.093, .016], .038, .021)
  p.bridge(inset, [0, -.09, .009], [0, -.085, .095], .038, .016)

  if (small) {
    p.box(inset, .052, .042, .055, 0, .075, .084, 0, [.24, 0, 0])
    p.box(steel, .056, .012, .049, 0, .096, .087, 0, [.24, 0, 0])
    p.box(power, .03, .007, .007, 0, .079, .114, 0, null, 'light')
  } else {
    // A negative-space shoulder loop and angled lower brace break the long
    // silhouette up. The forward sleeve meets the support hand on the rig.
    p.bridge(slate, [0, .026, .131], [0, .016, tail - .012], .071, .038)
    p.bridge(carbon, [0, -.028, .125], [0, -.074, tail - .011], .053, .023)
    p.box(rubber, .083, .135, .029, 0, -.022, tail - .012, 0, [.093, 0, 0])
    p.box(edge, .085, .025, .03, 0, .024, tail - .018, 0, [.093, 0, 0])
    p.box(slate, .071, .061, .087, 0, -.068, -.039, 0, [.22, 0, 0])
    p.box(rubber, .078, .035, .09, 0, -.105, -.051, 0, [.22, 0, 0])
    inlay(p, edge, .0396, -.049, -.106, .067, .008, .002)
    p.box(rubber, .081, .043, .134, 0, -.053, -.197)
    p.bridge(inset, [0, -.064, -.238], [0, -.098, -.166], .072, .028)
    const start = nose + .054, end = head + .014
    const length = end - start, center = (start + end) / 2
    p.mark(trim.clasp).fairing(inset, [
      [start - .014, .064, .054], [start + .02, .09, .082],
      [end - .022, width * .94, .095], [end, width * .72, .073],
    ])
    const flank = heavy ? .061 : .051
    p.mark(trim.forearm).box(slate, flank * 2, .054, length * .79, 0, .011, center)
    inlay(p, rubber, flank + .0005, center, .019, length * .68, .018, -.009)
    inlay(p, power, flank + .0012, center, .019, length * .57, .007, -.004, true)
    const cuts = short ? 3 : heavy ? 7 : 5
    for (let i = 0; i < cuts; i++) {
      inlay(p, rubber, flank + .0005, center + length * .6 * (i / (cuts - 1) - .5), -.003, .009, .017, .008)
    }
    const lengthOptic = heavy ? .16 : short ? .048 : .073
    p.mark(trim.sling).box(carbon, .059, .031, lengthOptic, 0, .081, .029)
    // Open front collar with a short hood over the glass.
    const radius = heavy ? .041 : .03, front = .029-lengthOptic*.5
    const shell = new THREE.CylinderGeometry(radius,radius,lengthOptic,12,1,true)
    p.mark(trim.sling).add(shell,inset,0,.112,.029,[Math.PI/2,0,0])
    p.add(new THREE.CircleGeometry(radius,12),rubber,0,.112,front+lengthOptic)
    const hood = new THREE.CylinderGeometry(radius,radius+.003,.014,12,1,true)
    p.add(hood,edge,0,.112,front,[Math.PI/2,0,0])
    p.add(new THREE.RingGeometry(radius*.83,radius+.003,12),edge,0,.112,front-.007,[0,Math.PI,0])
    sensor(p,radius*.9,.112,front-.003)
  }

  // A dark octagonal emitter lip with a luminous recessed aperture. Side
  // windows stay readable when an operator turns perpendicular to the view.
  p.mark(trim.clasp).fairing(metal, [
    [nose, .074, .069, 0, .017], [nose + .012, .088, .079, 0, .018],
    [nose + .045, .088, .079, 0, .018], [nose + .056, .071, .064, 0, .014],
  ])
  p.box(rubber, .092, .055, .011, 0, 0, nose + .041)
  p.box(power, .093, .035, .007, 0, 0, nose + .038, 0, null, 'light')
  p.add(new THREE.CircleGeometry(.033,12),rubber,0,0,nose-.001,[0,Math.PI,0])
  pipe(p,power,.016,.027,0,nose-.0035,12,true)
  p.add(new THREE.CircleGeometry(.008,12),0xe0f9fa,0,0,nose-.004,[0,Math.PI,0],'light')
  for (const sign of [-1, 1]) {
    p.add(new THREE.CircleGeometry(.018,8),rubber,sign*(face+.003),.006,.104,[0,sign*Math.PI/2,0])
    p.add(new THREE.RingGeometry(.008, .013, 8), power, sign * (face + .0036), .006, .104,
      [0, sign * Math.PI / 2, 0], 'light')
  }
  return p.build('tagger/' + gun)
}
