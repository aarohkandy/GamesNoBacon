// What the evacuation left standing in the flood: a second handcart with a mattress and cases,
// axle deep, and a chair and crates that have floated off and turn slowly. Returns tick(t).
import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import * as L from '../lib.js';

const { box, cyl } = L;
const PI = Math.PI;

export function evacuation(kit, parent, models, r) {
  const cart = L.createBatch(kit);
  const place = new T.Matrix4().makeRotationY(.55).setPosition(-2.1, 0, -15.6);
  const put = (name, g, x, y, z, rot = [0, 0, 0], tint = 0xffffff) => cart.add(name, g, {
    tint, matrix: place.clone().multiply(new T.Matrix4().makeRotationFromEuler(new T.Euler(...rot)).setPosition(x, y, z)),
  });
  for (let i = 0; i < 5; i++) put('planks', box(.19, .05, 1.6), -.4 + i * .2, .5, 0);
  for (const x of [-.55, .55]) {
    put('timber', box(.06, .18, 1.7), x * .95, .57, 0);
    put('iron', new T.TorusGeometry(.42, .03, 6, 28), x * 1.08, .4, .1, [0, PI / 2, 0]);
    for (let k = 0; k < 4; k++) put('timber', box(.035, .8, .035), x * 1.08, .4, .1, [k * PI / 4, 0, 0]);
    put('timber', cyl(.028, .028, 1, 8), x * .8, .46, 1.25, [PI / 2 - .12, 0, 0]);
  }
  put('wool', new RoundedBoxGeometry(.9, .18, 1.9, 3, .07), .02, .64, -.05, [.02, .06, .05]);
  put('wool', new RoundedBoxGeometry(.6, .12, .34, 3, .05), 0, .78, -.72, [.1, -.2, 0], 0xd8d0c0);
  for (const s of [-.45, .35]) put('rope', box(.93, .2, .02), .02, .65, s);
  const whole = new T.Group();
  whole.name = 'left behind';
  parent.add(whole);
  const at = (x, y, z) => new T.Vector3(x, y, z).applyMatrix4(place).toArray();
  cart.model(models.vintage_suitcase, { p: at(-.12, .73, .35), r: [0, .4, 0] });
  cart.model(models.vintage_suitcase, { p: at(.08, .97, .28), r: [0, 1.0, 0], s: .85 });
  cart.model(models.vintage_suitcase, { p: at(.18, .73, -.45), r: [0, -.5, .08], s: .9 });
  cart.model(models.painted_wooden_chair_01, { p: at(-.2, 1.65, -.3), r: [PI, .9, .06] });
  cart.build(whole);

  const things = [];
  const float = (x, z, y, turn, fill) => {
    const g = new T.Group(), batch = L.createBatch(kit);
    fill(batch);
    batch.build(g);
    g.position.set(x, y, z);
    g.rotation.y = turn;
    whole.add(g);
    things.push({ g, y, turn, phase: r() * 6 });
  };
  // the chair on its side, half under
  float(1.25, -17.6, .17, .7, b => b.model(models.painted_wooden_chair_01, { p: [0, 0, 0], r: [0, 0, PI / 2] }));
  float(-2.9, -19.4, -.12, .3, b => b.model(models.wooden_crate_02, { p: [0, 0, 0], r: [.14, 0, .1] }));
  float(.5, -21.2, -.18, 1.9, b => b.model(models.wooden_crate_02, { p: [0, 0, 0], r: [-.1, 0, .2] }));
  float(1.9, -13.4, -.2, -.6, b => b.model(models.wooden_crate_02, { p: [0, 0, 0], r: [.08, 0, -.16], s: .9 }));

  return t => things.forEach(({ g, y, turn, phase }) => {
    g.position.y = y + .03 * Math.sin(t * 1.1 + phase);
    g.rotation.set(.04 * Math.sin(t * .8 + phase), turn + .09 * Math.sin(t * .13 + phase), .03 * Math.cos(t * .9 + phase));
  });
}
