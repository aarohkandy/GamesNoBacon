// The Low Bell night market: wet setts, striped canvas stalls of fish and roots, the watchman's
// booth, the locked turnstiles with the hill stairs behind them, and the fish slip on the right.
// Mara and Sil stand at the origin. The camera side is +Z, the stairs -Z, the water +X.
// The flood night: water stands on the setts by the story clock (clock, street-flood.js); flood(metres) sets a
// floor under it; 0 leaves it to the clock.
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import * as L from './lib.js';
import { DRY } from './dry.js';
import { createActor } from '../cast.js';
import { marketCrowd } from './crowd.js';
import { bakePools, catchLamps, lampGlass, lantern, puffs } from './market-light.js';
import { sack, sign } from './quay.js';
import { createCity } from './city.js';
import { createStage } from './city-stage.js';
import { stageMarket } from './market-stage.js';
import { createBulbs } from './parts/bulbs.js';
import { createHill } from './hill.js';
import { createFishBeds } from './parts/fishbed.js';
import { createStreetFlood } from './parts/street-flood.js';
import { grille } from './parts/grille.js';
import { moves } from '../moves.js';

const { box, cyl, tube, rod, rng, V } = L;
const PI = Math.PI;
const WATER = -1.3;
const EDGE = 4.7;
// bulbs on wire, zigzag from stall to stall toward the gate: [from, to, bulbs, sag]
const STRINGS = [
  [[-2.95, 2.82, 2.4], [2.9, 2.75, .45], 14, .2], [[2.9, 2.75, .45], [-2.95, 2.75, -1.4], 14, .24],
  [[-2.95, 2.75, -1.4], [2.85, 2.75, -2.65], 14, .24], [[2.85, 2.75, -2.65], [-2.9, 2.75, -3.6], 13, .22],
  [[-2.9, 2.75, -3.6], [1.66, 2.8, -3.45], 9, .16],
];
// scenes where the watchman has folded the gates back
const GATES_OPEN = ['rush', 'line'];

export default async function market(kit) {
  L.commonMaterials(kit);
  const models = await kit.models(['wooden_crate_02', 'Barrel_01', 'wooden_bucket_01', 'vintage_radio_transceiver', 'brass_pan_01', 'vintage_suitcase']);
  const group = new T.Group();
  group.name = 'Night market';
  const batch = L.createBatch(kit);
  const r = rng(31);
  const time = { value: 0 };
  const mirror = L.createMirror(kit, 0, kit.quality === 'high' ? 640 : 448, kit.quality === 'high' ? 360 : 252);
  const fog = new T.FogExp2(0x110f10, .022);
  const lamp = new T.Color().setRGB(1, .62, .32);
  // the core of a lamp is warm and stays below clipping, inside glass and under a shade
  kit.materials.bulb.color.set(L.WARM).multiplyScalar(1.25);
  kit.std('lampGlass', lampGlass());
  kit.basic('shadeIn', { color: new T.Color(L.WARM).multiplyScalar(.5), side: T.BackSide });

  L.wet(kit.pbr('cobble', 'cobblestone_floor_08', 2.3, { mean: [.1, .094, .086], normal: 1.6 }), { time }, mirror, { puddles: .65 });
  L.wet(kit.pbr('coping', 'rustic_stone_wall_02', 1.6, { mean: [.16, .148, .128], normal: 1.2 }), { time }, null, { puddles: .7 });
  kit.std('fish', { color: 0xaab6b4, roughness: .24, metalness: .45 });
  kit.std('ice', { color: 0x8fa4aa, roughness: .16, metalness: .1, flatShading: true });
  kit.std('wicker', { color: 0x9b7a4c, roughness: .82 });
  kit.std('root', { color: 0xb3a26e, roughness: .9 });
  kit.std('leaf', { color: 0x66804a, roughness: .75 });
  kit.std('cloth', { color: 0xcfccbe, roughness: .9, side: T.DoubleSide });
  kit.basic('boothGlow', { color: new T.Color(.028, .02, .013) });
  // tomato canvas, lit through from the bulb that hangs under each roof (the emissive map is that falloff)
  const awnings = [['awningGreen', '#7d2a1e'], ['awningBlue', '#8e3b2a'], ['awningRust', '#6e2419']].map(([name, stripe]) => canvas(kit, name, stripe, true));
  canvas(kit, 'awningWreck', '#6e2419');

  // Setts, the slip's stone edge and the piles under it.
  batch.add('cobble', new T.PlaneGeometry(EDGE + 6.5, 20).rotateX(-PI / 2), { p: [(EDGE - 6.5) / 2, 0, -2] });
  for (let z = -12; z < 8; z += 1.14) batch.add('coping', box(.55, .2, 1.1), { p: [EDGE + .12 + r() * .02, -.05 + r() * .012, z + .57], tint: r() < .3 ? 0xb0aaa0 : 0xffffff });
  batch.add('stone', box(.36, 1.9, 20), { p: [EDGE + .05, -1.1, -2], tint: 0x8a8a80 });
  for (let z = 6; z > -12; z -= 2.6) batch.add('timber', cyl(.13, .15, 2.4, 10), { p: [EDGE + .35, -.9, z] });
  for (const z of [1.1, -1.7]) {
    batch.add('iron', cyl(.12, .15, .55, 12), { p: [EDGE - .25, .27, z] });
    batch.add('iron', cyl(.17, .14, .09, 12), { p: [EDGE - .25, .57, z] });
    for (let i = 0; i < 4; i++) batch.add('rope', new T.TorusGeometry(.3 - i * .035, .033, 6, 26), { p: [EDGE - .7 + r() * .04, .03 + i * .033, z + .45 + r() * .04], r: [PI / 2, 0, 0] });
  }

  // Stalls down both sides, each facing the middle of the aisle.
  const stallLamps = [];
  const stall = (x, z, turn, awning, goods) => {
    batch.base.compose(V(x, 0, z), new T.Quaternion().setFromAxisAngle(V(0, 1, 0), turn), V(1, 1, 1));
    buildStall(kit, batch, r, models, awning, goods);
    stallLamps.push(V(-.3, 1.86, .55).applyMatrix4(batch.base).toArray());
    batch.base.identity();
  };
  stall(-3.45, .45, PI / 2 - .12, awnings[0], 'iced');
  stall(-3.6, -2.35, PI / 2 + .06, awnings[2], 'roots');
  stall(3.45, -.55, -PI / 2 + .1, awnings[1], 'fish');
  stall(3.35, -3.55, -PI / 2 - .05, awnings[0], 'roots');

  // Crates of ice and silver fish: the near stall's counter, and two trays standing out into the aisle.
  const trays = [];
  const tray = (x, y, z, turn, w, d, count, tilt = 0) => trays.push({ w, d, fish: count, matrix: new T.Matrix4().compose(V(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(tilt, turn, 0, 'YXZ')), V(1, 1, 1)) });
  tray(-3.45 + .03, .93, .45, PI / 2 - .12, 1.8, .74, 32);
  for (const [x, z, turn] of [[-1.3, 2.3, .34], [1.85, 1.85, -.4]]) {
    tray(x, .86, z, turn, .86, .52, 16, .2);
    batch.base.compose(V(x, 0, z), new T.Quaternion().setFromAxisAngle(V(0, 1, 0), turn), V(1, 1, 1));
    batch.add('planks', box(.94, .05, .6), { p: [0, .815, 0], r: [.2, 0, 0] });
    for (const [w, d, px, pz] of [[.94, .03, 0, .3], [.94, .03, 0, -.3], [.03, .6, .47, 0], [.03, .6, -.47, 0]]) batch.add('timber', box(w, .09, d), { p: [px, .85 - pz * .2, pz * .98], r: [.2, 0, 0] });
    batch.model(models.wooden_crate_02, { p: [0, 0, 0], r: [0, .12, 0], s: 1.05 });
    batch.model(models.wooden_crate_02, { p: [.04, .3, -.02], r: [0, -.2, 0], s: .9 });
    batch.base.identity();
  }
  createFishBeds(kit, group, trays);

  // The low table of crates at the front left: where an ending's small thing is set down.
  batch.model(models.wooden_crate_02, { p: [-2.15, 0, -.75], r: [0, .25, 0], s: 1.05 });
  batch.add('planks', box(.9, .05, .62), { p: [-2.15, .59, -.75], r: [0, .12, 0] });

  // Barrows, barrels, sacks: the traders' clutter.
  barrow(batch, models, r, [-3.1, 2.35], .5);
  barrow(batch, models, r, [3.05, 1.9], -2.5);
  for (const [x, z] of [[-4.9, -.95], [-4.6, -4.2], [4.15, -5.2], [4.1, 3.1], [-4.7, 2.4]]) batch.model(models.Barrel_01, { p: [x, .01, z], r: [0, r() * 6, 0], tint: 0x4a4440 });
  for (const [x, z, s] of [[-2.5, .35, 1], [3.9, -2.1, .9], [-4.2, -3.6, 1]]) batch.model(models.wooden_bucket_01, { p: [x, .01, z], s });
  for (const [x, y, z, turn] of [[-4.55, .3, -1.35, 1.4], [-4.6, .3, 1.75, 1.8], [4.35, .3, -4.4, .3], [-2.95, .3, -3.65, .9]]) {
    batch.add('burlap', sack(r), { p: [x, y, z], r: [0, turn, (r() - .5) * .14], s: [.28, .31, .28] });
  }

  // The watchman's booth, left of the gates, with his coins on the sill.
  const booth = new T.Matrix4().compose(V(-2.25, 0, -3.35), new T.Quaternion().setFromAxisAngle(V(0, 1, 0), .32), V(1, 1, 1));
  batch.base.copy(booth);
  batch.add('planks', box(1.2, 1.08, .08), { p: [0, .54, .5], grime: .3 });
  batch.add('timber', box(1.34, .06, .28), { p: [0, 1.11, .55] });
  for (const s of [-1, 1]) {
    batch.add('planks', box(.08, 2.25, 1.0), { p: [s * .6, 1.125, 0], grime: .3 });
    batch.add('timber', box(.09, 2.25, .09), { p: [s * .59, 1.125, .5] });
  }
  batch.add('planks', box(1.2, 2.25, .08), { p: [0, 1.125, -.5] });
  batch.add('boothGlow', new T.PlaneGeometry(1.1, 1.1), { p: [0, 1.65, -.455] });
  batch.add('planks', box(1.2, .28, .08), { p: [0, 2.11, .5] });
  batch.add('slate', box(1.5, .07, 1.4), { p: [0, 2.34, .05], r: [.1, 0, 0] });
  for (let i = 0; i < 11; i++) batch.add('brass', cyl(.022, .022, .006 + (i % 4) * .006, 10), { p: [-.28 + (i % 6) * .055 + r() * .02, 1.146, .58 + Math.floor(i / 6) * .06] });
  batch.add('cloth', box(.2, .012, .15), { p: [.3, 1.146, .56], r: [0, .3, 0] });
  // his own lamp: green glass under a tin shade, so the booth is nobody else's colour
  kit.basic('greenGlass', { color: new T.Color(.5, 3.4, 1.7) });
  batch.add('greenGlass', new T.SphereGeometry(.05, 14, 10), { p: [.56, 1.86, .6], s: [1, 1.25, 1] }); // the small signal, outside
  batch.add('iron', cyl(.03, .13, .08, 18, true), { p: [.56, 1.95, .6] });
  rod(batch, 'iron', [.56, 1.98, .6], [.56, 2.16, .55], .006);
  sign(kit, batch, 'WATCH', [0, 2.11, .545], 0, .6, .2);
  batch.base.identity();
  const watch = V(0, 1.58, .05).applyMatrix4(booth);

  // The evacuation bell on its post, rope hanging in reach.
  batch.add('timber', box(.13, 2.75, .13), { p: [-1.42, 1.37, -3.15] });
  rod(batch, 'iron', [-1.42, 2.66, -3.15], [-1.05, 2.66, -3.05], .025);
  batch.add('brass', new T.LatheGeometry([[0, .27], [.07, .25], [.11, .16], [.13, .05], [.19, 0], [.17, -.01]].map(([x, y]) => new T.Vector2(x, y)), 18), { p: [-1.07, 2.36, -3.06] });
  batch.add('rope', tube([[-1.07, 2.4, -3.06], [-1.09, 1.9, -3.03], [-1.05, 1.35, -3.05]], .016, 12));
  batch.add('brass', new T.TorusGeometry(.05, .012, 6, 14), { p: [-1.05, 1.3, -3.05] });

  // The hill gates: one black grille with the flood behind it, so whoever stands against it is a silhouette.
  const gate = L.createBatch(kit), back = L.createBatch(kit);
  grille(gate, { x0: -1.75, x1: 2.25, z: -3.75 });
  grille(back, { x0: -1.75, x1: 2.25, z: -3.75, folded: true });
  for (const [from, to] of [[2.36, 2.75]]) {
    for (let x = from; x <= to + .01; x += .13) rod(batch, 'iron', [x, 0, -3.75], [x, 2.55, -3.75], .016);
    rod(batch, 'iron', [from, 2.45, -3.75], [to, 2.45, -3.75], .028);
  }
  // The hill stairs, climbing away under an iron arcade roof.
  const STEPS = 17, RISE = .17, RUN = .3, FOOT = -4.5;
  for (let i = 0; i < STEPS; i++) {
    batch.add('coping', box(3.9, RISE * (i + 1), RUN), { p: [.25, RISE * (i + 1) / 2, FOOT - RUN * i - RUN / 2], tint: i % 3 ? 0xffffff : 0xc4beb0 });
  }
  // left behind on the lower steps: a suitcase, one shoe, a birdcage
  const onStep = (n, x) => [x, RISE * (n + 1), FOOT - RUN * n - RUN / 2];
  batch.model(models.vintage_suitcase, { p: onStep(1, -1.05), r: [0, .5, 0], s: .62 });
  {
    const [x, y, z] = onStep(0, .75);
    batch.add('rubber', new T.SphereGeometry(.055, 12, 8), { p: [x, y + .03, z], s: [1, .62, 2.1], r: [0, .7, .2] });
    batch.add('rubber', cyl(.045, .052, .09, 10, true), { p: [x - .045, y + .07, z - .055], r: [-.25, 0, .15] });
  }
  {
    const [x, y, z] = onStep(2, 1.35);
    batch.add('brass', cyl(.17, .18, .03, 20), { p: [x, y + .015, z] });
    for (const h of [.16, .3]) batch.add('brass', new T.TorusGeometry(.155, .006, 5, 28), { p: [x, y + h, z], r: [PI / 2, 0, 0] });
    for (let i = 0; i < 16; i++) {
      const c = Math.cos(i / 16 * PI * 2) * .155, q = Math.sin(i / 16 * PI * 2) * .155;
      batch.add('brass', tube([[x + c, y + .02, z + q], [x + c, y + .3, z + q], [x + c * .6, y + .41, z + q * .6], [x, y + .45, z]], .0045, 10, 4));
    }
    batch.add('brass', new T.TorusGeometry(.03, .006, 5, 12), { p: [x, y + .48, z] });
  }
  const top = RISE * STEPS, back2 = FOOT - RUN * STEPS;
  batch.add('stone', box(4.6, top, 1.6), { p: [.25, top / 2, back2 - .8] });
  for (const x of [-1.72, .25, 2.22]) {
    rod(batch, 'iron', [x, .95, FOOT + .1], [x, top + .95, back2], .025);
    for (let i = 0; i <= STEPS; i += 4) rod(batch, 'iron', [x, RISE * i, FOOT - RUN * i - .05], [x, RISE * i + .97, FOOT - RUN * i - .05], .02);
  }
  for (const z of [-3.95, -7.2, -10.2]) {
    for (const x of [-2.05, 2.55]) {
      batch.add('iron', cyl(.06, .09, 4.3, 10), { p: [x, 2.15, z] });
      rod(batch, 'iron', [x, 3.55, z], [x + (x < 0 ? .6 : -.6), 4.25, z], .025);
    }
    batch.add('iron', box(4.9, .11, .11), { p: [.25, 4.3, z] });
    for (const s of [-1, 1]) rod(batch, 'timber', [.25 + s * 2.6, 4.32, z], [.25, 5.15, z], .05);
  }
  for (const s of [-1, 1]) batch.add('slate', box(2.8, .06, 6.6), { p: [.25 + s * 1.3, 4.76, -7.1], r: [0, 0, -s * .31] });
  rod(batch, 'timber', [.25, 5.16, -3.8], [.25, 5.16, -10.4], .06);
  sign(kit, batch, 'HILL STAIRS', [.25, 4.02, -3.86], 0, 1.7, .42);

  // Houses: the hill behind the stairs, the street wall on the left, a row behind the camera.
  wall(batch, r, [-.5, 0, -10.6], 0, 12, 8.2, 'plaster', 0xa9b0a8, .5);
  wall(batch, r, [-6.45, 0, -2.5], PI / 2, 15, 6.4, 'brick', 0xd8ccc4);
  wall(batch, r, [-1, 0, 9.5], PI, 14, 6, 'brick', 0xb8aca4);

  // The slip's fish hoist: post, jib over the water, pedal wheel, hook and net.
  const hx = EDGE - .5, hz = -2.9;
  batch.add('timber', cyl(.1, .13, 3.5, 10), { p: [hx, 1.75, hz] });
  rod(batch, 'timber', [hx, 3.35, hz], [hx + 1.5, 3.8, hz + .2], .07);
  rod(batch, 'timber', [hx, 2.5, hz], [hx + .8, 3.58, hz + .1], .04);
  batch.add('iron', new T.TorusGeometry(.33, .025, 6, 22), { p: [hx - .02, 1.05, hz + .16] });
  for (let a = 0; a < 6; a++) rod(batch, 'iron', [hx - .02, 1.05, hz + .16], [hx - .02 + Math.cos(a) * .33, 1.05 + Math.sin(a) * .33, hz + .16], .012);
  rod(batch, 'rope', [hx + 1.5, 3.78, hz + .2], [hx + 1.5, 1.75, hz + .2], .012);
  batch.add('iron', new T.TorusGeometry(.07, .016, 6, 14, PI * 1.5), { p: [hx + 1.5, 1.68, hz + .2] });
  for (let a = 0; a < 9; a++) {
    const c = Math.cos(a / 9 * PI * 2), s = Math.sin(a / 9 * PI * 2), x = hx + 1.5, z = hz + .2;
    batch.add('rope', tube([[x, 1.62, z], [x + c * .34, 1.12, z + s * .34], [x + c * .2, .72, z + s * .2], [x, .66, z]], .008, 10, 4));
  }
  for (const [y, q] of [[1.12, .34], [.85, .28]]) batch.add('rope', new T.TorusGeometry(q, .008, 4, 18), { p: [hx + 1.5, y, hz + .2], r: [PI / 2, 0, 0] });
  for (let i = 0; i < 6; i++) fish(batch, r, [hx + 1.5 + (r() - .5) * .25, .8 + r() * .12, hz + .2 + (r() - .5) * .25], r() * 6);

  // Lamps. Three of the hanging ones carry real lights, the fourth is the flood at the stair head (the only
  // light on the flight); the others are pools baked into the surfaces.
  const HEAD = [.25, 4.05, -10.25];
  const lamps = [[-1.7, 3.1, 1.35], stallLamps[2], [1.25, 2.85, -2.75], HEAD, stallLamps[0], stallLamps[1], stallLamps[3], [EDGE - .5, 3.05, -2.75]];
  lamps.forEach((at, i) => { if (i === 0 || i === 2 || i === 7) lantern(batch, at, i < 4 ? .45 : .3, i === 0 ? .2 : .46); });
  for (const [from, to] of STRINGS) for (const [x, y, z] of /** @type {number[][]} */ ([from, to])) batch.add('timber', cyl(.022, .03, y, 6), { p: [x, y / 2, z] });
  rod(batch, 'iron', [1.25, 0, -2.75 - 1], [1.25, 3.2, -3.75], .03);
  rod(batch, 'iron', [1.25, 3.2, -3.75], [1.25, 3.2, -2.75], .022);
  rod(batch, 'rope', [-2.05, 3.7, -3.95], [-1.65, 3.66, 2.6], .012);
  rod(batch, 'rope', [2.55, 3.5, -3.95], [2.3, 3.5, 2.4], .012);
  for (const [x, z] of [[-1.9, 2.6], [2.3, 2.4]]) batch.add('timber', cyl(.06, .08, 3.75, 8), { p: [x * 2.35, 1.87, z] });
  rod(batch, 'rope', [-1.9, 3.72, 2.6], [-4.47, 3.72, 2.6], .012);
  rod(batch, 'rope', [2.3, 3.5, 2.4], [5.4, 3.6, 2.4], .012);

  for (const name of ['lampGlass', 'shadeIn', 'rope', 'rubber', 'burlap', 'fish', 'ice', 'awningGreen', 'awningBlue', 'awningRust', 'slate', 'brick', 'plaster']) kit.materials[name].userData.noShadow = true;
  batch.build(group);
  const gates = new T.Group(), folded = new T.Group();
  gate.build(gates);
  back.build(folded);
  folded.visible = false;
  group.add(gates, folded);
  const bulbs = createBulbs(kit, group, { time, strings: STRINGS, singles: stallLamps.map(([x, y, z]) => [x, y, z, 1.5]) });
  L.blockers(kit, group, [[.3, 6, 16, -6.6, 3, -2], [12, 8, .3, -.5, 4, -10.8]]);
  createCity(kit, group, { waterY: WATER, fog, time, arcs: [[30, -8, 80, -PI / 2], [-4, -48, 90, 0], [30, -42, 50, -PI / 4], [28, 30, 60, -3 * PI / 4]], ferries: [[0, -.1]] });

  const warm = (at, power, distance) => {
    const light = new T.PointLight(lamp, power, distance, 2);
    light.position.set(at[0], at[1] - .03, at[2]);
    return light;
  };
  // short of the stairs: nothing warm reaches the flight
  const key = new T.SpotLight(new T.Color(1, .46, .16), 18, 7, 1.32, .8, 2);
  key.position.set(lamps[0][0], lamps[0][1] - .03, lamps[0][2]);
  key.target.position.set(-.5, .4, -.6);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.camera.near = .2;
  key.shadow.bias = -.0006;
  key.shadow.normalBias = .03;
  key.shadow.radius = 5;
  const real = [key, warm(lamps[1], 11, 7), warm(lamps[2], 8, 4.5)];
  group.add(...real, key.target);
  // his lamp: warm, inside the hut, to one side of his face (only the signal glass outside is green)
  const green = new T.PointLight(new T.Color(1, .62, .34), 1.3, 1.7, 2);
  green.position.set(-.42, 1.74, .32).applyMatrix4(booth);
  group.add(green);
  const cold = new T.Color(0xcfe0ff);
  const practicals = lamps.map((p, i) => ({ p, color: i === 3 ? cold : lamp, power: i === 3 ? 3 : i < 4 ? 1.4 : .8, light: real[i] ?? null }));
  const pools = [
    ...[4, 5, 6].map(i => ({ p: lamps[i], power: 5.5, reach: 3.4 })),
    { p: lamps[7], power: 5, reach: 4 },
    ...bulbs.slice(0, 64).filter((_, i) => i % 3 === 1).map(([x, y, z]) => ({ p: [x, y, z], power: .55, reach: 2.6 })),
  ];
  const lampSet = L.lampUniforms(practicals);
  const shore = [[27, -24], [28, -13], [27, -3], [29, 7], [24, -34]].map(([x, z], i) => ({ p: [x, 1.2 + (i % 3) * .7, z], color: lamp, power: .6 + (i % 2) * .4 }));
  const onWater = [...[1, 7, 6].map(i => ({ ...practicals[i], power: .16 })), ...shore];
  const water = L.createWater(kit, { y: WATER, time, lamps: L.lampUniforms(onWater), fog, sky: [0x1d3040, 0x08131a] });
  const rain = L.createRain(kit, { time, lamps: lampSet, count: kit.quality === 'high' ? 2400 : 1500, floor: -.1, dry: DRY.market });
  const splashes = L.createSplashes(kit, { time, lamps: lampSet, rect: [-5, 4.4, -3.4, 4.5, .006], count: 200, dry: DRY.market });
  const skyDome = L.createSky(kit, { low: 0x17202b, high: 0x03060a });
  group.add(water, rain, splashes, skyDome);
  // the water in the street: rings round the fish crates and the two posts by the gate
  const street = createStreetFlood(kit, group, { rect: [-6.4, 8, -6, 6.4], pierced: [[-1.3, 2.3], [1.85, 1.85], [-2.9, -3.6], [1.66, -3.45]], time, lamps: lampSet, mirror, fog, models });
  const fill = { uSky: { value: new T.Color() }, uLamps: { value: 1 } };
  const night = new T.Color(0x3a5a78).multiplyScalar(.4); // next to nothing: every lit thing has a lamp that lights it
  fill.uSky.value.copy(night);
  for (const m of /** @type {any[]} */ (group.children)) if (/^(cobble|coping)/.test(m.name)) catchLamps(m.material, lampSet, fill);

  const people = await crowd(kit, group, models, street).catch(error => (console.warn('Afterlight market crowd missing', error), null));

  // the story's signs, papers, props and walk-ons; before the pools so the lamps reach them too
  const stage = createStage(kit, group);
  await stageMarket(kit, group, stage, models, { hoistX: EDGE - .5 });
  bakePools(kit, group, pools, fill);
  // the hill stairs behind the gate (hill.js): after the pools, its people light themselves
  const hill = await createHill(kit, group, { foot: FOOT, run: RUN, rise: RISE, steps: STEPS, head: HEAD, aim: [.25, .9, -5.6], time });
  const mouths = people?.mouths ?? [];
  const air = puffs(kit, group, { steam: [[3.0, .98, -.3], [3.08, 1, -.92], [2.95, 1, -3.4]], mouths });

  // The watchman stands behind his sill, his feet out of sight. On his own lines film.js casts a watchman and puts
  // him on this spot (a 'walk-on' gives way to him); this one holds the booth whenever that one is not in the picture.
  const watchman = await createActor('watchman').catch(error => (console.warn('Afterlight watchman missing', error), null));
  let vacated = false; // the ending that lost him: the booth stands empty (mourn.js)
  const post = new T.Group();
  post.name = 'walk-on';
  post.position.set(watch.x, 0, watch.z);
  group.add(post);
  const herHead = V(.6, 1.55, .2);
  if (watchman) {
    watchman.place(V(), .32);
    // a hand either side of the coins (+x of the booth is his left)
    for (const hand of ['left', 'right']) {
      const sill = new T.Object3D();
      sill.position.copy(V(hand === 'left' ? .26 : -.3, 1.15, .5).applyMatrix4(booth));
      group.add(sill);
      watchman.person.reach(hand, sill, 1);
    }
    watchman.root.traverse(o => { o.raycast = () => {}; if (o.isMesh) o.castShadow = false; });
    post.add(watchman.root);
    for (let i = 0; i < 12; i++) watchman.update(.05, { look: herHead, mood: 'tension' });
  }

  const background = new T.Color(0x110f10);
  const lit = real.map(l => l.intensity);
  const skies = { night: [night, 1], first: [new T.Color(0x93a6c4).multiplyScalar(2), .8], day: [new T.Color(0xc6cdd4).multiplyScalar(3.4), 0] };
  const light = mode => {
    const [sky, on] = skies[mode] ?? skies.night;
    const airColour = mode === 'day' ? 0x7d868c : mode === 'first' ? 0x3d4a59 : 0x110f10;
    fill.uSky.value.copy(sky);
    fill.uLamps.value = on;
    background.set(airColour);
    fog.color.set(airColour);
    real.forEach((l, i) => { l.visible = on > 0; l.intensity = lit[i] * on; });
    hill.light(on);
    green.intensity = 1.3 * on;
  };

  stage.on(node => {
    gates.visible = !(folded.visible = GATES_OPEN.includes(node.id));
    people?.mode(node.id);
    // the one scene that has him down on the floor, over the chalk line
    if (stage.anchors.watchman) stage.anchors.watchman.p = node.id === 'ferry-carts' ? [-.7, 0, -1.35] : watch.toArray();
  });
  // hand-set shots marked `bare` are lit by the set's own lamps alone: the camera's portrait key and rim go out
  const path = new T.Line3(), near = V();
  const unlight = camera => {
    let scene = /** @type {any} */ (group);
    while (scene.parent) scene = scene.parent;
    if (scene === group) return;
    for (const shots of Object.values(moves)) for (const m of Object.values(shots)) {
      if (!m.bare || path.set(path.start.fromArray(m.from.p), path.end.fromArray(m.to.p)).closestPointToPoint(camera.position, true, near).distanceTo(camera.position) > .08) continue;
      for (const l of scene.children) if (l.isSpotLight) l.intensity = 0;
      return;
    }
  };

  // the sea comes up the slip with it, and stays just under the setts
  let tide = 0;
  const level = () => { water.position.y = Math.min(-.04, WATER + tide + street.level * 4); };

  return {
    group, fog, time, practicals,
    background,
    light,
    exposure: 1.2,
    envIntensity: .2,
    envAt: [0, 1.7, -1],
    mirrors: [mirror],
    mirrorEvery: 2,
    lean: true, // film.js: dark lamps leave the shaders, and the set's lamp is the only shadow caster
    hide: [water, rain, splashes, street.mesh, hill.group, ...group.children.filter(o => /^(cobble|coping|rope|rubber|burlap|fish|ice|sign-)/.test(o.name))],
    water(m) { tide = m; level(); },
    flood(m = 0) { street.flood(m); level(); },
    clock(h) { street.clock(h); level(); },
    tick(t, dt, camera) {
      unlight(camera);
      hill.update(t, camera);
      street.tick(t, dt);
      level();
      splashes.position.y = street.level;
      people?.sway(t, dt);
      if (globalThis.__crowd) globalThis.__crowd.now = { cam: camera && [...camera.position.toArray(), ...camera.getWorldDirection(V(0, 0, 0)).toArray(), camera.fov].map(v => +v.toFixed(2)), water: +street.level.toFixed(3), // PROBE
        people: [...people?.figures.map(f => [f.spec.id, f.root.position, f.root.visible]) ?? [], ...(group.parent?.children ?? []).filter(o => o.userData.headBone && o.visible).map(o => [o.name || 'cast', o.position, true])].filter(f => f[2]).map(f => [f[0], +f[1].x.toFixed(2), +f[1].z.toFixed(2)]) }; // PROBE
      stage.tick(dt, camera);
      air.tick(t, camera);
      const cast = group.parent?.children.find(o => o.name === 'watchman');
      post.visible = !vacated && !cast?.visible;
      if (watchman && vacated) watchman.root.visible = false;
      if (watchman && post.visible) {
        watchman.root.visible = true;
        watchman.update(dt, { look: herHead, mood: 'tension' });
      }
    },
    write: stage.write,
    vacate(on) { vacated = on; },
    anchors: stage.merge({
      mara: { p: [.6, 0, .2], yaw: -PI / 2 },
      sil: { p: [-.6, 0, 0], yaw: PI / 2 },
      teo: { p: [1.3, 0, -.85], yaw: -.6 },
      ines: { p: [-1.25, 0, -.95], yaw: .6 },
      table: { p: [-2.15, .62, -.75], yaw: 0 },
      stall: { p: [-3.2, .95, .45], yaw: PI / 2 },
      watchman: { p: watch.toArray(), yaw: .32 },
      bell: { p: [-1.07, 2.36, -3.06], yaw: 0 },
      turnstile: { p: [.25, .95, -3.75], yaw: 0 },
      stairs: { p: [.25, 1.5, -6], yaw: 0 },
      hoist: { p: [EDGE + 1, 1.2, -2.7], yaw: -PI / 2 },
      boy: { p: [EDGE - .55, 1.1, .35], yaw: -PI / 2 },
      gangway: { p: [3.2, 0, 1], yaw: -PI / 2 },
    }),
    walk: {
      floorY: 0,
      polygon: [[-2.6, -2.2], [2.7, -2.2], [2.7, 3.2], [-2.6, 3.2]],
      blocks: [{ x: -2.15, z: -.75, r: .55 }, { x: -1.3, z: 2.3, r: .55 }, { x: 1.85, z: 1.85, r: .55 }],
    },
  };
}

// Striped canvas, faded and stained: the awnings are the market's colour.
function canvas(kit, name, stripe, lit = false) {
  const r = rng(name.length * 7);
  let cloth;
  kit.std(name, {
    side: T.DoubleSide, roughness: .9, color: new T.Color().setScalar(.66),
    roughnessMap: kit.own(L.canvasTexture(4, 64, (g, W, H) => {
      const wet = g.createLinearGradient(0, H * .45, 0, H);
      wet.addColorStop(0, '#fff');
      wet.addColorStop(1, '#6a6a6a');
      g.fillStyle = wet;
      g.fillRect(0, 0, W, H);
    }, { color: false })),
    map: cloth = kit.own(L.canvasTexture(512, 256, (g, W, H) => {
      for (let i = 0; i < 12; i++) {
        g.fillStyle = i % 2 ? stripe : '#b9ae93';
        g.fillRect(i * W / 12, 0, W / 12 + 1, H);
      }
      for (let i = 0; i < 260; i++) {
        g.fillStyle = `rgba(30,28,22,${r() * .09})`;
        g.beginPath(); g.ellipse(r() * W, r() * H, 2 + r() * 22, 2 + r() * 30, 0, 0, 7); g.fill();
      }
      for (let x = 0; x < W; x += 3) { g.fillStyle = `rgba(255,250,235,${r() * .07})`; g.fillRect(x, 0, 1, H); }
      const soak = g.createLinearGradient(0, H * .5, 0, H);
      soak.addColorStop(0, 'rgba(8,11,14,0)');
      soak.addColorStop(1, 'rgba(8,11,14,.6)');
      g.fillStyle = soak;
      g.fillRect(0, H * .5, W, H * .5);
    })),
  });
  if (lit) {
    const material = kit.materials[name];
    material.emissive.set(0xb0301a);
    material.emissiveIntensity = 1.1;
    // bright over the bulb (front, a third of the way along), dying toward the far corners
    material.emissiveMap = kit.own(L.canvasTexture(512, 256, (g, W, H) => {
      g.drawImage(cloth.image, 0, 0);
      g.globalCompositeOperation = 'multiply';
      g.setTransform(1, 0, 0, 1.6, 0, 0);
      const fall = g.createRadialGradient(W * .37, H * .87 / 1.6, 0, W * .37, H * .87 / 1.6, W * .66);
      fall.addColorStop(0, '#fff');
      fall.addColorStop(.3, '#b4b4b4');
      fall.addColorStop(.65, '#545454');
      fall.addColorStop(1, '#1c1c1c');
      g.fillStyle = fall;
      g.fillRect(0, 0, W, H);
    }));
  }
  return name;
}

function fish(batch, r, [x, y, z], turn) {
  const body = new T.LatheGeometry([[0, -.17], [.018, -.14], [.048, -.06], [.052, .03], [.036, .11], [.012, .15], [0, .155]].map(([a, b]) => new T.Vector2(a, b)), 9);
  body.rotateZ(PI / 2).scale(1, .55, 1);
  const tail = cyl(.001, .05, .08, 4).rotateZ(-PI / 2).scale(1, .12, 1).translate(.18, 0, 0);
  const g = mergeGeometries([body.toNonIndexed(), tail.toNonIndexed()]);
  const s = .8 + r() * .5, tint = [0xffffff, 0xc8d4d0, 0x8c9a98, 0xd8d0c0][r() * 4 | 0];
  batch.add('fish', g, { p: [x, y, z], r: [0, turn, (r() - .5) * .2], s, tint });
}

// A wicker basket heaped with something round.
function basket(batch, r, [x, y, z], material = 'root', q = .2) {
  batch.add('wicker', new T.LatheGeometry([[0, 0], [q * .72, 0], [q * .92, q * .5], [q, q], [q * .94, q * 1.02], [q * .86, q * .9]].map(([a, b]) => new T.Vector2(a, b)), 16), { p: [x, y, z] });
  for (const h of [.25, .55, .8, 1]) batch.add('wicker', new T.TorusGeometry(q * (.78 + h * .22), q * .045, 5, 18), { p: [x, y + q * h, z], r: [PI / 2, 0, 0], tint: 0xc9b083 });
  for (let i = 0; i < 22; i++) {
    const a = r() * 7, d = Math.sqrt(r()) * q * .72;
    batch.add(material, new T.IcosahedronGeometry(q * (.2 + r() * .09), 1), { p: [x + Math.cos(a) * d, y + q * (.9 + (1 - d / q) * .3), z + Math.sin(a) * d], s: [1, .82, 1], tint: [0xffffff, 0xd8c8b0, 0xb8b090][i % 3] });
  }
}

// Built facing +Z around the origin.
function buildStall(kit, batch, r, models, awning, goods) {
  for (const x of [-.95, .95]) {
    batch.add('timber', box(.08, 2.45, .08), { p: [x, 1.22, -.5] });
    batch.add('timber', box(.08, 2.1, .08), { p: [x, 1.05, .52] });
    batch.add('timber', box(.07, .82, .07), { p: [x * .94, .41, .28] });
    rod(batch, 'timber', [x, 2.44, -.55], [x, 2.08, .62], .025);
  }
  batch.add('planks', box(1.95, .06, .9), { p: [0, .83, .02], r: [.07, 0, 0] });
  batch.add('planks', box(1.95, .2, .05), { p: [0, .76, .47] });
  batch.add('burlap', box(1.9, .7, .04), { p: [0, .38, .38], tint: 0x9a9484, grime: .5 });
  batch.add('planks', box(1.95, .05, .26), { p: [0, 1.25, -.46] });
  // canvas roof with a belly in it, and a scalloped hem
  const roof = new T.PlaneGeometry(2.25, 1.32, 18, 8).rotateX(-PI / 2);
  const p = roof.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i) / 2.25 + .5, v = p.getZ(i) / 1.32 + .5;
    p.setY(i, 2.47 - .36 * v - .09 * Math.sin(u * PI) * Math.sin(v * PI) + .012 * Math.sin(u * 40) * v);
  }
  roof.computeVertexNormals();
  batch.add(awning, roof, { p: [0, 0, .04] });
  const hem = new T.PlaneGeometry(2.25, .2, 36, 1);
  const q = hem.attributes.position;
  for (let i = 0; i < q.count; i++) if (q.getY(i) < 0) q.setY(i, -.1 + .065 * Math.abs(Math.sin(q.getX(i) * PI / .25)) - .065);
  for (let i = 0; i < hem.attributes.uv.count; i++) hem.attributes.uv.setY(i, hem.attributes.uv.getY(i) * .34); // all in the soaked band
  batch.add(awning, hem, { p: [0, 2.01, .7] });
  if (goods === 'iced') {
    basket(batch, r, [1.28, 0, .25], 'ice', .19);
  } else if (goods === 'fish') {
    for (let i = 0; i < 90; i++) batch.add('ice', new T.IcosahedronGeometry(.028 + r() * .03, 0), { p: [(r() - .5) * 1.8, .875 + (r() - .5) * .02, (r() - .5) * .72], r: [r() * 3, r() * 3, r() * 3], s: [1, .55, 1] });
    for (let row = 0; row < 2; row++) for (let i = 0; i < 9; i++) fish(batch, r, [-.75 + i * .18 + r() * .03, .93 - row * .02, -.17 + row * .38], PI / 2 + (r() - .5) * .35);
    basket(batch, r, [1.28, 0, .25], 'ice', .19);
    for (let i = 0; i < 5; i++) fish(batch, r, [1.28 + (r() - .5) * .18, .23 + r() * .05, .25 + (r() - .5) * .18], r() * 6);
  } else {
    basket(batch, r, [-.62, .84, .06], 'root', .22);
    basket(batch, r, [.02, .84, -.04], 'leaf', .23);
    basket(batch, r, [.66, .84, .08], 'root', .2);
    basket(batch, r, [1.3, 0, .2], 'leaf', .22);
  }
  // scales and weights
  batch.add('brass', cyl(.012, .02, .3, 8), { p: [.82, 1.42, -.45] });
  rod(batch, 'brass', [.62, 1.56, -.45], [1.02, 1.54, -.45], .008);
  for (const x of [.62, 1.02]) batch.add('brass', new T.SphereGeometry(.07, 12, 6, 0, PI * 2, PI / 2, PI / 2), { p: [x, 1.46, -.45], s: [1, .45, 1] });
  for (let i = 0; i < 3; i++) batch.add('iron', cyl(.028 - i * .005, .032 - i * .005, .05, 10), { p: [.35 + i * .075, 1.3, -.45] });
  batch.model(models.wooden_crate_02, { p: [-.55, 0, -.25], r: [0, .1, 0], s: .8 });
  batch.model(models.wooden_crate_02, { p: [.45, 0, -.22], r: [0, -.2, 0], s: .7 });
  // the pole the stall's bare bulb hangs from (bulbs.js)
  rod(batch, 'iron', [-.95, 2.08, .52], [.95, 2.08, .52], .015);
  rod(batch, 'iron', [-.3, 2.08, .53], [-.3, 1.9, .55], .004);
}

function barrow(batch, models, r, [x, z], turn) {
  batch.base.compose(V(x, 0, z), new T.Quaternion().setFromAxisAngle(V(0, 1, 0), turn), V(1, 1, 1));
  batch.add('planks', box(.82, .06, 1.15), { p: [0, .56, 0] });
  for (const s of [-1, 1]) {
    batch.add('planks', box(.05, .18, 1.15), { p: [s * .41, .66, 0] });
    batch.add('iron', new T.TorusGeometry(.33, .028, 6, 22), { p: [s * .5, .36, -.15], r: [0, PI / 2, 0] });
    for (let a = 0; a < 8; a++) rod(batch, 'timber', [s * .5, .36, -.15], [s * .5, .36 + Math.sin(a * PI / 4) * .32, -.15 + Math.cos(a * PI / 4) * .32], .016);
    rod(batch, 'timber', [s * .33, .57, .5], [s * .3, .72, 1.12], .025);
    rod(batch, 'timber', [s * .33, .55, .42], [s * .33, 0, .5], .03);
  }
  batch.model(models.wooden_crate_02, { p: [.05, .59, -.15], r: [0, r() - .5, 0], s: .72 });
  batch.add('burlap', sack(r), { p: [-.12, .76, .34], r: [1.4, .4, 0], s: [.2, .26, .2] });
  batch.base.identity();
}

// A house front with real openings, turned to face `turn`.
function wall(batch, r, [x, y, z], turn, width, height, material, tint, share = .17) {
  const holes = [];
  for (let floor = 0; floor < Math.floor((height - 2.4) / 2.2) + 1; floor++) {
    for (let bay = 0; bay < Math.floor(width / 2.2); bay++) holes.push([.7 + bay * 2.2, 1.2 + floor * 2.2, .85, 1.25]);
  }
  const place = new T.Matrix4().compose(V(x, y, z), new T.Quaternion().setFromAxisAngle(V(0, 1, 0), turn), V(1, 1, 1));
  batch.add(material, L.pierced(width, height, .3, holes), { matrix: place, tint, grime: .45 });
  for (const [hx, hy, w, h] of holes) {
    L.windowUnit(batch, { x: hx - width / 2, y: hy, w, h, z: -.22, matrix: place, lit: r() < share ? .45 + r() * .4 : 0, tint: 0x6a7068 });
    batch.add('stone', box(w + .2, .1, .2), { matrix: place.clone().multiply(new T.Matrix4().makeTranslation(hx - width / 2 + w / 2, hy - .05, .04)) });
  }
  batch.add('stone', box(width, .22, .34), { matrix: place.clone().multiply(new T.Matrix4().makeTranslation(0, height, 0)) });
}

// ---------- the crowd ----------
// Townsfolk from the shared cast, each with their own coat, head, load and business (crowd.js, crowd-plan.js).
async function crowd(kit, group, models, street) {
  const people = await marketCrowd(kit, group, models, street);
  // the boy on the slip who takes the line, in a pale apron
  const apron = new T.Mesh(kit.own(new T.PlaneGeometry(.26, .52)), kit.materials.cloth);
  apron.geometry.setAttribute('color', new T.Float32BufferAttribute(new Array(apron.geometry.attributes.position.count * 3).fill(.6), 3));
  apron.position.set(EDGE - .5 + Math.sin(PI / 2 + .3) * .16, .66, .35 + Math.cos(PI / 2 + .3) * .16);
  apron.rotation.y = PI / 2 + .3;
  apron.raycast = () => {};
  group.add(apron);
  return people;
}
