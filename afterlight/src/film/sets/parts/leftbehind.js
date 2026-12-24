// What the evacuation left standing in the flood: a table still laid with its lamp still lit, three
// chairs round it and a fourth floating away, a handcart sunk to its axle, crates adrift.
import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import * as L from '../lib.js';

const { box, cyl } = L;
const PI = Math.PI;
export const TABLE = { x: -.55, z: -12.6, top: .66 };
const CHAIRS = [[-1.15, -11.75, PI + .25], [.2, -11.85, PI - .3], [-.45, -13.4, .15]];

// where something breaks the water's surface: the flood shader rings each one
export const PIERCED = [
  ...[[-1.05, -.45], [1.05, -.45], [-1.05, .45], [1.05, .45]].map(([x, z]) => [TABLE.x + x, TABLE.z + z]),
  ...CHAIRS.map(([x, z]) => [x, z]), [1.7, -10.6], [-2.3, -15.5], [-1.9, -15.75],
];

/** Returns { lamp: a practical for the set's list, tick(t) }. */
export function evacuation(kit, parent, models, r) {
  const whole = new T.Group();
  whole.name = 'left behind';
  parent.add(whole);
  kit.std('tablecloth', { color: 0xcfc8b8, roughness: .85 });
  kit.std('china', { color: 0xd8d8d0, roughness: .2 });
  const still = L.createBatch(kit);

  // the table, its legs standing 0.3 under the setts so the water cuts them
  const { x, z, top } = TABLE;
  still.model(models.painted_wooden_table, { p: [x, top - .958, z], tint: 0x9a8a76 });
  still.add('tablecloth', new RoundedBoxGeometry(2.46, .025, 1.18, 2, .01), { p: [x, top + .012, z] });
  for (const s of [-1, 1]) {
    still.add('tablecloth', box(2.46, .2, .012), { p: [x, top - .085, z + s * .592], r: [s * .06, 0, 0] });
    still.add('tablecloth', box(.012, .2, 1.18), { p: [x + s * 1.232, top - .085, z], r: [0, 0, -s * .06] });
  }
  const plate = new T.LatheGeometry([[0, 0], [.09, 0], [.135, .024], [.14, .028], [.095, .01], [0, .008]].map(([a, c]) => new T.Vector2(a, c)), 24);
  for (const [px, pz] of [[-.5, .27], [.52, .2]]) still.add('china', plate, { p: [x + px, top + .025, z + pz] });
  still.add('china', cyl(.045, .038, .1, 16, true), { p: [x + .22, top + .075, z + .34] });
  still.add('china', cyl(.05, .085, .19, 18), { p: [x - .36, top + .12, z - .2] });
  still.model(models.vintage_oil_lamp, { p: [x, top + .025, z], s: .62 });
  const flame = [x, top + .24, z];
  still.add('bulb', new T.SphereGeometry(.022, 10, 8), { p: flame, s: [1, 2.1, 1] });
  for (const [cx, cz, turn] of CHAIRS) still.model(models.painted_wooden_chair_01, { p: [cx, -.3, cz], r: [0, turn, 0] });

  // the handcart, down to its axle
  const place = new T.Matrix4().makeRotationY(.55).setPosition(-2.1, -.34, -15.6);
  const put = (name, g, px, py, pz, rot = [0, 0, 0], tint = 0xffffff) => still.add(name, g, {
    tint, matrix: place.clone().multiply(new T.Matrix4().makeRotationFromEuler(new T.Euler(...rot)).setPosition(px, py, pz)),
  });
  for (let i = 0; i < 5; i++) put('planks', box(.19, .05, 1.6), -.4 + i * .2, .5, 0);
  for (const s of [-.55, .55]) {
    put('timber', box(.06, .18, 1.7), s * .95, .57, 0);
    put('iron', new T.TorusGeometry(.42, .03, 6, 28), s * 1.08, .4, .1, [0, PI / 2, 0]);
    for (let k = 0; k < 4; k++) put('timber', box(.035, .8, .035), s * 1.08, .4, .1, [k * PI / 4, 0, 0]);
    put('timber', cyl(.028, .028, 1, 8), s * .8, .46, 1.25, [PI / 2 - .12, 0, 0]);
  }
  put('wool', new RoundedBoxGeometry(.9, .18, 1.9, 3, .07), .02, .64, -.05, [.02, .06, .05]);
  const at = (px, py, pz) => new T.Vector3(px, py, pz).applyMatrix4(place).toArray();
  still.model(models.vintage_suitcase, { p: at(-.1, .93, .35), r: [0, .4, 0], s: .4 });
  still.model(models.vintage_suitcase, { p: at(.14, .9, -.45), r: [0, -.5, .08], s: .34 });
  still.build(whole);

  const things = [];
  const float = (px, pz, y, turn, fill) => {
    const g = new T.Group(), batch = L.createBatch(kit);
    fill(batch);
    batch.build(g);
    g.position.set(px, y, pz);
    g.rotation.y = turn;
    whole.add(g);
    const thing = { g, x: px, z: pz, y, turn, phase: r() * 6, drift: 0, spin: 0 };
    things.push(thing);
    return thing;
  };
  // the fourth chair, on its side on the water, turning and going
  Object.assign(float(1.7, -10.6, .15, .7, b => b.model(models.painted_wooden_chair_01, { p: [.45, 0, 0], r: [0, 0, PI / 2] })), { drift: .03, spin: .05 });
  float(-2.9, -19.4, -.12, .3, b => b.model(models.wooden_crate_02, { p: [0, 0, 0], r: [.14, 0, .1] }));
  float(.5, -21.2, -.18, 1.9, b => b.model(models.wooden_crate_02, { p: [0, 0, 0], r: [-.1, 0, .2] }));
  float(1.9, -14.4, -.2, -.6, b => b.model(models.wooden_crate_02, { p: [0, 0, 0], r: [.08, 0, -.16], s: .9 }));

  const light = new T.PointLight(0xffb060, 26, 16, 2);
  light.position.set(x, .95, z);
  parent.add(light);
  return {
    lamp: { p: light.position.toArray(), light, color: 0xffb060, power: 26 / 14, glow: { material: {}, scale: new T.Vector3(), visible: false } },
    tick: t => things.forEach(({ g, x: x0, z: z0, y, turn, phase, drift, spin }) => {
      const gone = drift * (t % 90);
      g.position.set(x0 - gone * .35, y + .025 * Math.sin(t * 1.1 + phase), z0 - gone);
      g.rotation.set(.03 * Math.sin(t * .8 + phase), turn + spin * t + .06 * Math.sin(t * .13 + phase), .025 * Math.cos(t * .9 + phase));
    }),
  };
}
