import * as THREE from 'three'
import { pipe } from './peer-finish.js'
import { trim } from './operator-detail.js'

const carbon = 0x19232d, rubber = 0x10181f, metal = 0x52606a, inset = 0x26333c

// The close-view field emitter is a knuckle-mounted instrument. Its coil,
// exchangeable cell and charge readout each move independently from the
// fixed shell. All four modules use the same mechanical docking footprint.
export const modules = {
  pulse:  { width: .079, length: .085, radius: .023, vents: 3, lobes: 3, rpm: 1.1 },
  gust:   { width: .098, length: .091, radius: .021, vents: 7, lobes: 6, rpm: 3.7 },
  vector: { width: .088, length: .114, radius: .025, vents: 4, lobes: 4, rpm: 1.8 },
  prism:  { width: .104, length: .12, radius: .031, vents: 5, lobes: 3, rpm: -.62 },
}

export function powerDeck(p, s, spec, id) {
  const { width: w, length: h, radius: r } = spec
  const color = id === 'pulse' ? 0xa5b5b6 : id === 'gust' ? 0xe6791e : id === 'vector' ? 0x1b797c : 0x575973
  // Chamfered and stepped seats keep the seams legible in oblique poses.
  p.fairing(rubber, [
    [-.013, w * .73, h * .83, 0, .013], [-.004, w, h, 0, .017],
    [.005, w, h, 0, .017], [.008, w * .94, h * .91, 0, .011],
  ])
  if (p.simple) p.mark(trim.clasp)
  p.fairing(color, [
    [.005, w * .97, h * .97, 0, .015], [.009, w, h, 0, .018],
    [.016, w * .87, h * .89, 0, .013], [.017, w * .72, h * .85, 0, .012],
  ])
  p.fairing(carbon, [
    [.015, w * .83, h * .84, .001, .012], [.019, w * .79, h * .8, .001, .013],
    [.02, w * .69, h * .76, .001, .01],
  ], 'alloy')
  for (const sign of [-1, 1]) {
    const x = sign * (w * .5 - .002)
    const overhang = id === 'vector' ? .016 : id === 'prism' ? .009 : 0
    const rail = id === 'gust' ? .017 : .01
    const end = h * .29 + overhang
    if (p.simple) p.mark(trim.sling)
    p.box(s.dark, rail, h * .65 + overhang, .023, x, .004 + overhang / 2, .005, .004)
    p.box(color, rail + .0015, h * .32, .019, x, end, .007, .003, [0, 0, sign * .09])
    p.box(rubber, rail * .67, h * .52, .004, x, .004, .016, .0015)
    p.box(s.light, .0014, h * .45, .0017, x + sign * .0013, .005, .0181, 0, null, 'light')
    if (p.simple) continue
    for (let i = 0; i < spec.vents; i++) {
      const y = (.18 - i / spec.vents * .42) * h
      p.box(metal, rail * .77, .0028, .0028, x, y, .0186, .0006, [0, 0, sign * .35], 'alloy')
    }
    for (const direction of [-1, 1]) {
      const bx = sign * w * .302, by = direction * h * .342
      p.rod(0x9ba9af, .003, .0035, bx, by, .018, 'z', 10)
      p.rod(rubber, .00145, .0014, bx, by, .01945, 'z', 6)
    }
    if (id === 'vector' || id === 'prism') {
      const tip = h * .47 + overhang
      p.bridge(color, [x, .012, .007], [x * .67, tip, .004], .012, .017, .003)
      p.bridge(s.light, [x * .91, .026, .0171], [x * .70, tip - .003, .012], .0025, .0035, 0, 'light')
    }
  }
  const count = id === 'prism' ? 8 : id === 'gust' ? 12 : 36
  const y = .007
  if (p.simple) {
    // A turned lip and recessed dark face. The back is inside the deck.
    const rim = new THREE.CylinderGeometry(r+.001,r+.005,.007,20,1,true)
    p.add(rim,metal,0,y,.023,[Math.PI/2,0,0])
    p.add(new THREE.RingGeometry(r-.001,r+.001,20),metal,0,y,.0265)
    p.add(new THREE.CircleGeometry(r-.0005,20),rubber,0,y,.026)
    pipe(p,s.light,.6*r,.76*r,y,.027,24)
    pipe(p,s.light,.20*r,.42*r,y,.0276,18)
    for(let i=0;i<12;i++){
      const a = i*Math.PI/6
      p.box(i%3===0?s.light:metal,.0015,i%3===0?.004:.002,.0012,
        .91*r*Math.sin(a),y+.91*r*Math.cos(a),.027,0,[0,0,-a],i%3===0?'light':'alloy')
    }
    p.add(new THREE.CircleGeometry(.16*r,12),0xf3fbff,0,y,.0276,null,'light')
    for(const u of [-1,1])for(const v of [-1,1]){
      const x=u*w*.29, y=v*h*.305
      p.add(new THREE.CircleGeometry(.0031,8),0x8295a1,x,y,.0204,null,'alloy')
      p.add(new THREE.PlaneGeometry(.004,.0012),rubber,x,y,.0206,[0,0,.61*u*v])
    }
    p.mark(trim.watch).box(inset,.038,.011,.003,0,-.31*h,.021)
    for(let j=-2;j<3;j++)p.add(new THREE.PlaneGeometry(.0038,.0056),s.light,.006*j,-.31*h,.0226,[0,0,-.24],'light')
    p.mark(trim.stripe).box(s.leading, .027, .011, .013, 0, -.46 * h, .01)
    return
  }
  p.rod(metal, r + .0042, .006, 0, y, .021, 'z', count)
  p.rod(rubber, r + .0022, .007, 0, y, .022, 'z', count)
  p.rod(s.dark, r - .0012, .007, 0, y, .023, 'z', count)
  p.rod(0x09202a, r - .0047, .008, 0, y, .023, 'z', count)
  p.add(new THREE.TorusGeometry(r + .0005, .00095, 6, count), titaniumEdge(id), 0, y, .0257, null, 'alloy')
  for (let i = 0; i < 24; i++) {
    const angle = i / 24 * Math.PI * 2
    p.box(i % 3 === 0 ? s.light : metal, .00095, i % 3 ? .0018 : .0033, .001,
      Math.sin(angle) * (r - .0027), y + Math.cos(angle) * (r - .0027), .027,
      0, [0, 0, -angle], i % 3 === 0 ? 'light' : 'alloy')
  }
  p.rod(s.light, r * .39, .002, 0, y, .0276, 'z', count, 'light')
  p.rod(0x162e38, r * .32, .002, 0, y, .028, 'z', count)
  if (id === 'prism') {
    const crystal = new THREE.OctahedronGeometry(r * .33)
    crystal.scale(.73, 1.2, .72)
    p.add(crystal, s.light, 0, y, .03, null, 'light')
  } else {
    p.rod(0xe0fff7, r * .18, .002, 0, y, .029, 'z', 16, 'light')
  }
}

function titaniumEdge(id) {
  return id === 'gust' ? 0xcaa36d : id === 'prism' ? 0xbab7ce : 0x9eacaa
}
