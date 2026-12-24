// The Quince's orchard afloat: fruit trees in tubs on the foredeck under jam-jar lamps on a
// sagging wire. The jars swing with the swell; two of them are the real light on the two faces.
import * as T from 'three';
import * as L from '../lib.js';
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
  parent.add(trees, fruit);

  return {
    fruit, lamps: lamps.map(l => l.light),
    points: lamps.map(({ light }) => ({ p: light.position.toArray(), color: 0xffb066, power: 6 })),
    tick(t) {
      for (const { jar, phase } of jars) jar.rotation.set(.09 * Math.sin(t * 1.35 + phase), 0, .11 * Math.sin(t * 1.02 + phase * 1.7));
    },
  };
}
