// What the evacuation left standing in the flood: a table still laid with its lamp still lit, three
// chairs round it and a fourth floating away, a handcart sunk to its axle, crates adrift.
import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import * as L from '../lib.js';

const { box, cyl } = L;
const PI = Math.PI;
export const TABLE = { x: -.55, z: -12.6, top: .66 };

// The pictures of the night in which Low Bell's street goes under: after any of them the lamp is out.
const LOST = new Set(('pump-winter pump-cellar pump-grove spire-correction spire-homecoming spire-orchard spire-impostor '
  + 'spire-missing-bell spire-chain spire-carillon ferry-beds ferry-empty ferry-eleven ferry-tea ferry-bell ferry-current ferry-breach').split(' '));
/** For a story node: [metres the flood stands higher on the table's legs, is the lamp still lit]. */
export function tableFor(node) {
  const [h, m] = (node?.time ?? '1:00').split(':').map(Number);
  return [Math.min(.2, Math.max(0, h + m / 60 - 1.05) * .06), !LOST.has(node?.id)];
}
const CHAIRS = [[-1.15, -11.75, PI + .25], [.2, -11.85, PI - .3], [-.45, -13.4, .15]];

// where something breaks the water's surface: the flood shader rings each one
export const PIERCED = [
  ...[[-1.05, -.45], [1.05, -.45], [-1.05, .45], [1.05, .45]].map(([x, z]) => [TABLE.x + x, TABLE.z + z]),
  ...CHAIRS.map(([x, z]) => [x, z]), [1.7, -10.6], [-2.3, -15.5], [-1.9, -15.75],
];

/** Returns { lamp: a practical for the set's list, tick(t) }. */
export function evacuation(kit, parent, models, r) {
  let flood = /** @type {any} */ ({ position: {} });
  const whole = new T.Group();
  whole.name = 'left behind';
  parent.add(whole);
  kit.std('tablecloth', { color: 0xcfc8b8, roughness: .85 });
  kit.std('china', { color: 0xd8d8d0, roughness: .2 });
  // the laid table is a batch of its own: the title picture is taken without it (laid)
  const still = L.createBatch(kit), dinner = L.createBatch(kit), spread = new T.Group();
  whole.add(spread);

  // the table, its legs standing 0.3 under the setts so the water cuts them
  const { x, z, top } = TABLE;
  dinner.model(models.painted_wooden_table, { p: [x, top - .958, z], tint: 0x9a8a76 });
  dinner.add('tablecloth', new RoundedBoxGeometry(2.46, .025, 1.18, 2, .01), { p: [x, top + .012, z] });
  for (const s of [-1, 1]) {
    dinner.add('tablecloth', box(2.46, .2, .012), { p: [x, top - .085, z + s * .592], r: [s * .06, 0, 0] });
    dinner.add('tablecloth', box(.012, .2, 1.18), { p: [x + s * 1.232, top - .085, z], r: [0, 0, -s * .06] });
  }
  const plate = new T.LatheGeometry([[0, 0], [.09, 0], [.135, .024], [.14, .028], [.095, .01], [0, .008]].map(([a, c]) => new T.Vector2(a, c)), 24);
  for (const [px, pz] of [[-.5, .27], [.52, .2]]) dinner.add('china', plate, { p: [x + px, top + .025, z + pz] });
  dinner.add('china', cyl(.045, .038, .1, 16, true), { p: [x + .22, top + .075, z + .34] });
  dinner.add('china', cyl(.05, .085, .19, 18), { p: [x - .36, top + .12, z - .2] });
  dinner.model(models.vintage_oil_lamp, { p: [x, top + .025, z], s: .62 });
  const flame = [x, top + .24, z];
  // the flame has a material of its own, so that it can go out
  const fire = new T.Color(0xffb060).multiplyScalar(5);
  const flameMesh = new T.Mesh(kit.own(new T.SphereGeometry(.022, 10, 8)), kit.own(new T.MeshBasicMaterial({ color: fire.clone() })));
  flameMesh.position.set(.../** @type {[number, number, number]} */ (flame));
  flameMesh.scale.y = 2.1;
  parent.add(flameMesh);
  for (const [cx, cz, turn] of CHAIRS) dinner.model(models.painted_wooden_chair_01, { p: [cx, -.3, cz], r: [0, turn, 0] });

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
  dinner.build(spread);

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
  const fourth = Object.assign(float(1.7, -10.6, .15, .7, b => b.model(models.painted_wooden_chair_01, { p: [.45, 0, 0], r: [0, 0, PI / 2] })), { drift: .03, spin: .05 });
  float(-2.9, -19.4, -.12, .3, b => b.model(models.wooden_crate_02, { p: [0, 0, 0], r: [.14, 0, .1] }));
  float(.5, -21.2, -.18, 1.9, b => b.model(models.wooden_crate_02, { p: [0, 0, 0], r: [-.1, 0, .2] }));
  float(1.9, -14.4, -.2, -.6, b => b.model(models.wooden_crate_02, { p: [0, 0, 0], r: [.08, 0, -.16], s: .9 }));

  // live, never baked: it has to be able to go out
  const light = new T.PointLight(0xffb060, 26, 16, 2);
  light.userData.live = true;
  light.position.set(x, .95, z);
  parent.add(light);

  let rise = 0, lit = true, dying = null, now = 0;
  const practical = { p: light.position.toArray(), color: 0xffb060, power: 26 / 14 };
  return {
    /** Off for the title: no table, cloth or chairs (pale blocks in that picture), and the lamp's light is
     *  back up in the dark globe of the middle post, where it came from. */
    laid(on, lampAt) {
      spread.visible = fourth.g.visible = on;
      light.position.set(...(on ? [x, .95, z] : [2.29, 3.45, -14.2]));
      flameMesh.position.set(...(on ? flame : [2.29, 3.5, -14.2]));
      flameMesh.scale.set(...(on ? [1, 2.1, 1] : [3.6, 4.8, 3.6]));
      lampAt?.copy(light.position);
      // the flood rings only what stands in it (the first eight: table legs, chairs)
      for (let i = 0; i < 8; i++) flood.material?.uniforms.legs.value[i].set(...(on ? PIERCED[i] : [999, 999]));
    },
    lamp: practical,
    set flood(mesh) { flood = mesh; },
    /** The one call: how much higher the water stands on the legs, and whether the lamp still burns.
     *  Going from lit to out takes a second of flame, then there is only the water. */
    table(level, burns, onColor) {
      rise = level;
      if (burns) { dying = null; lit = true; }
      else if (lit) { lit = false; dying = -1; }
      flood.position.y = .04 + rise;
      this.shine = onColor ?? this.shine;
    },
    tick(t) {
      now = t;
      if (dying === -1) dying = now;
      // full, a gutter, a last flare, gone
      const age = dying === null ? 9 : now - dying;
      const k = lit ? 1 + .05 * Math.sin(t * 9.7) + .03 * Math.sin(t * 23) : age < 1 ? Math.max(0, (1 - age * .7) * (.55 + .45 * Math.sin(age * 31))) : 0;
      light.intensity = 26 * k;
      flameMesh.material.color.copy(fire).multiplyScalar(Math.min(1, k * 1.4));
      flameMesh.visible = true;
      this.shine?.(Math.max(0, k));
      for (const thing of things) {
        const { g, x: x0, z: z0, y, turn, phase, drift, spin } = thing;
        const gone = drift * (t % 90);
        g.position.set(x0 - gone * .35, y + rise + .025 * Math.sin(t * 1.1 + phase), z0 - gone);
        g.rotation.set(.03 * Math.sin(t * .8 + phase), turn + spin * t + .06 * Math.sin(t * .13 + phase), .025 * Math.cos(t * .9 + phase));
      }
    },
  };
}
