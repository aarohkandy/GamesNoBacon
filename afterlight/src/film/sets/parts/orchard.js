// The Quince's orchard afloat: fruit trees in tubs on the foredeck under jam-jar lamps on a
// sagging wire. The jars swing with the swell; two of them are the real light on the two faces.
import * as T from 'three';
import * as L from '../lib.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { quince } from '../ferry.js';

const TREES = [[-1.9, -1.9, 1.15], [1.85, -2.2, 1.25], [1.95, .3, .9], [-2.0, 2.0, 1.0]];
export const TREE_BLOCKS = TREES.map(([x, z]) => ({ x, z, r: .34 }));
// bow stanchion to the saloon front, crossing from port to starboard and back over their heads
const WIRE = [[.15, 2.5, -3.35], [-.9, 2.22, -2.2], [-1.25, 2.12, -.95], [-.15, 2.2, .05], [1.2, 2.12, -.1], [1.0, 2.22, 1.4], [-.1, 2.42, 2.85]];
const KEYS = [2, 5]; // which jars carry a real lamp: Mara's (port), Sil's (starboard)

export function orchardAfloat(kit, parent, models, r) {
  const fruit = new T.Group(), trees = new T.Group();
  fruit.name = 'lit fruit';
  trees.name = 'orchard';
  kit.std('quinceLit', { color: 0xc8861c, roughness: .3, emissive: 0x4a2a00 });
  const wood = L.createBatch(kit), lit = L.createBatch(kit);
  for (const [x, z, s] of TREES) quince(wood, models, r, x, z, s, { fruit: 0 });
  for (const [x, z, s] of TREES) {
    for (let i = 0; i < 16; i++) {
      const a = r() * Math.PI * 2, d = (.2 + .14 * r()) * s;
      lit.add('quinceLit', new T.SphereGeometry(.045, 12, 9), { p: [x + Math.cos(a) * d, (.34 + .62) * s + (r() - .6) * .42 * s, z + Math.sin(a) * d], s: [1, 1.12, 1] });
    }
  }
  wood.build(trees);
  lit.build(fruit);

  const wire = L.createBatch(kit);
  const curve = new T.CatmullRomCurve3(WIRE.map(p => L.V(...p)));
  wire.add('iron', new T.TubeGeometry(curve, 90, .005, 4));
  L.rod(wire, 'iron', [.15, 0, -3.38], [.15, 2.5, -3.35], .025);
  wire.build(trees, { shadows: false });

  const glass = kit.own(new T.MeshStandardMaterial({ color: 0x9ab0a0, roughness: .05, metalness: .2, transparent: true, opacity: .22, depthWrite: false }));
  const flame = kit.own(new T.MeshBasicMaterial({ color: new T.Color(0xffc060).multiplyScalar(5) }));
  const cord = kit.own(new T.MeshStandardMaterial({ color: 0x1c1a16, roughness: .8 }));
  const jarG = kit.own(new T.CylinderGeometry(.06, .052, .15, 14, 1, true));
  const flameG = kit.own(new T.SphereGeometry(.021, 8, 6));
  const lidG = kit.own(new T.CylinderGeometry(.064, .064, .022, 14));
  const cordG = kit.own(new T.CylinderGeometry(.004, .004, .14, 4));
  const jars = [], lamps = [];
  for (let i = 0; i < 9; i++) {
    const at = curve.getPoint((i + .6) / 9.4);
    const jar = new T.Group();
    jar.position.copy(at);
    const add = (g, m, y, s) => {
      const mesh = new T.Mesh(g, m);
      mesh.position.y = y;
      if (s) mesh.scale.set(...s);
      mesh.raycast = () => {};
      jar.add(mesh);
    };
    add(cordG, cord, -.07);
    add(lidG, cord, -.145);
    add(jarG, glass, -.23);
    add(flameG, flame, -.255, [1, 1.7, 1]);
    trees.add(jar);
    jars.push({ jar, at, phase: r() * 6 });
    const k = KEYS.indexOf(i);
    if (k >= 0) {
      const light = new T.PointLight(0xffb066, 5, 4.5, 2);
      light.position.copy(at).y -= .25;
      trees.add(light);
      lamps.push({ light, jar });
    }
  }
  // bench: two pillows, a blanket, a tin mug (Sil's deck place)
  if (!kit.materials.wool) kit.pbr('wool', 'hessian_230', .4, { color: 0x8290a8, roughness: 1 });
  if (!kit.materials.tin) kit.std('tin', { color: 0x9aa4a0, roughness: .35, metalness: .6 });
  if (!kit.materials.burlap) kit.pbr('burlap', 'hessian_230', .55, { color: 0xd6cbb4, roughness: 1 });
  const bench = L.createBatch(kit);
  bench.add('wool', new RoundedBoxGeometry(.34, .12, .46, 3, .05), { p: [-2.0, .53, .62], r: [0, .1, .06], tint: 0xe0d8c8 });
  bench.add('wool', new RoundedBoxGeometry(.34, .11, .42, 3, .05), { p: [-1.98, .63, .66], r: [0, -.18, .1], tint: 0xb0b8a8 });
  bench.add('burlap', new RoundedBoxGeometry(.46, .07, .5, 3, .03), { p: [-1.92, .5, 1.45], r: [0, .06, 0], tint: 0x8a6050 });
  bench.add('burlap', new RoundedBoxGeometry(.04, .34, .46, 2, .015), { p: [-1.69, .33, 1.45], r: [0, .06, -.08], tint: 0x8a6050 });
  bench.add('tin', L.cyl(.042, .038, .095, 16, true), { p: [-1.8, .51, 1.0] });
  bench.build(trees);

  // the two things that come between the lens and her (parts/silshots.js): a jar that glows and a sprig
  const hero = new T.Group(), sprig = new T.Group();
  const amber = kit.own(new T.MeshBasicMaterial({ color: new T.Color(0xffa850).multiplyScalar(.95) }));
  const part = (g, m, y) => {
    const mesh = new T.Mesh(kit.own(g), m);
    mesh.position.y = y;
    mesh.raycast = () => {};
    hero.add(mesh);
  };
  part(new T.CylinderGeometry(.05, .046, .11, 18), amber, -.015);
  part(new T.CylinderGeometry(.054, .054, .022, 18), cord, .052);
  part(new T.CylinderGeometry(.05, .052, .02, 18), cord, -.078);
  part(new T.TorusGeometry(.04, .003, 6, 20, Math.PI), cord, .064);
  const leaves = L.createBatch(kit);
  const blade = new T.SphereGeometry(1, 8, 5).scale(.014, .003, .032);
  for (let i = 0; i < 110; i++) {
    const a = r() * Math.PI * 2, d = Math.sqrt(r()) * .085;
    leaves.add('leaf', blade, { p: [Math.cos(a) * d * .8, Math.sin(a) * d * 1.5, (r() - .5) * .07], r: [r() * 3, r() * 3, r() * 3] });
  }
  leaves.add('quinceLit', new T.SphereGeometry(.022, 12, 9), { p: [.01, -.045, .02] });
  leaves.build(sprig, { shadows: false });
  const park = () => { hero.position.set(0, -30, 0); sprig.position.set(0, -30, 0); };
  park();
  const warm = new T.PointLight(0xffb066, 0, 1.6, 2); // the jar's own light on her eyes; dark until used
  parent.add(trees, fruit, hero, sprig, warm);

  return {
    screen(to) {
      park();
      warm.intensity = 0;
      if (to?.jar) { hero.position.copy(to.jar); warm.position.copy(to.jar).y += .06; warm.intensity = .35; }
      if (to?.leaves) sprig.position.copy(to.leaves);
    },
    fruit, lamps: lamps.map(l => l.light),
    points: lamps.map(({ light }) => ({ p: light.position.toArray(), color: 0xffb066, power: 6 })),
    tick(t) {
      for (const { jar, phase } of jars) jar.rotation.set(.09 * Math.sin(t * 1.35 + phase), 0, .11 * Math.sin(t * 1.02 + phase * 1.7));
    },
  };
}
