// Quince foredeck at her mooring. Bow points -Z, the wheelhouse front is behind at +Z,
// the harbor opens to port and ahead, a quay with its lamp lies to starboard.
import * as T from 'three';
import * as L from './lib.js';
import { buildFerry, ferryMaterials, FERRY_MODELS } from './ferry.js';
import { sack, coat, mug, netting, mist } from './quay.js';

const { box, cyl, tube, rod, rng } = L;
const PI = Math.PI;
const WATER = -1.4;

export default async function deck(kit) {
  L.commonMaterials(kit);
  ferryMaterials(kit);
  kit.pbr('wool', 'hessian_230', .4, { color: 0x8290a8, roughness: 1, side: T.DoubleSide });
  const models = await kit.models(FERRY_MODELS);
  const group = new T.Group();
  group.name = 'Quince foredeck';
  const batch = L.createBatch(kit);
  const r = rng(44);
  const time = { value: 0 };
  const low = kit.quality === 'low';
  const deckMirror = L.createMirror(kit, 0, low ? 480 : 720, low ? 270 : 405);
  const seaMirror = L.createMirror(kit, WATER, low ? 384 : 512, low ? 216 : 288);
  const fog = new T.FogExp2(0x111c28, .014);
  L.wet(kit.materials.deck, { time }, deckMirror, { puddles: .9 });

  batch.base.makeTranslation(0, 0, 5.5).multiply(new T.Matrix4().makeRotationY(PI / 2));
  const ferryLamps = buildFerry(kit, batch, group, models, { glow: .8 });
  batch.base.identity();

  // Bench against the port rail: the night bag and lantern sit here.
  for (const z of [.55, 1.85]) {
    for (const x of [-2.12, -1.72]) batch.add('iron', box(.05, .42, .05), { p: [x, .21, z] });
    batch.add('iron', box(.05, .5, .05), { p: [-2.2, .66, z], r: [0, 0, .12] });
  }
  for (const x of [-2.1, -1.93, -1.76]) batch.add('planks', box(.15, .045, 1.7), { p: [x, .437, 1.2] });
  for (const y of [.7, .86]) batch.add('planks', box(.04, .13, 1.7), { p: [-2.2 - (y - .66) * .12, y, 1.2] });
  // A mail sack slumped beside it, a tea mug, coiled line.
  batch.add('burlap', sack(r), { p: [-1.85, .2, 2.3], r: [.1, .6, .15], s: [.26, .26, .24] });
  mug(batch, 'whitePaint', [-1.8, .505, 1.75]);
  // Sil's other coat by the door, under the lamp; a net waiting to be mended on the starboard rail.
  coat(batch, [.66, 1.2, 2.83], PI);
  for (let i = 0; i < 5; i++) batch.add('rope', new T.SphereGeometry(.07, 10, 8), { p: [2.16 - (i % 2) * .08, .09 + (i % 3) * .05, -.2 + i * .24], tint: 0xd8b890 });

  // Starboard: the quay she is tied to, with a lamp standard and posts. The boat floats, so a
  // rising port shows as this shore and the city sinking past her.
  const shore = new T.Group(), shoreBatch = L.createBatch(kit);
  group.add(shore);
  shoreBatch.add('stone', box(3.4, 2.4, 26), { p: [8, -1.2, -2], tint: 0xa6a696 });
  shoreBatch.add('stone', box(3.6, .2, 26), { p: [8, .05, -2] });
  for (let z = 8; z > -14; z -= 2.6) shoreBatch.add('timber', cyl(.13, .15, 2.4, 9), { p: [6.2, -.9, z], tint: 0xb0a694 });
  for (const z of [3, -5]) {
    shoreBatch.add('iron', cyl(.16, .2, .55, 12), { p: [6.8, .4, z] });
    shoreBatch.add('rope', tube([[6.8, .55, z], [4.4, -.2, z - .6], [2.6, .36, z - .2]], .028, 20));
  }
  shoreBatch.add('iron', cyl(.06, .1, 4.4, 10), { p: [7.2, 2.2, -2.4] });
  shoreBatch.add('iron', tube([[7.2, 4.3, -2.4], [7, 4.6, -2.4], [6.5, 4.5, -2.4]], .03, 14));
  const quayLamp = L.lantern(kit, shoreBatch, shore, [6.45, 4.25, -2.4], { power: 40, distance: 20, size: 1.4 });
  for (const z of [1.4, .5, -.5]) shoreBatch.model(models.Barrel_01, { p: [7.6, .15, z - 4], tint: 0x9c9286 });
  shoreBatch.model(models.wooden_crate_02, { p: [7.8, .15, 1], r: [0, .4, 0] });
  // A lantern on a bent stanchion by the port rail keys the two faces from the side.
  rod(batch, 'iron', [-1.85, 0, -2.45], [-1.85, 2.55, -2.45], .025);
  batch.add('iron', tube([[-1.85, 2.55, -2.45], [-1.75, 2.72, -2.4], [-1.5, 2.7, -2.33], [-1.45, 2.56, -2.3]], .014, 14));
  const railLamp = L.lantern(kit, batch, group, [-1.45, 2.38, -2.3], { power: 9, distance: 9, size: .85 });
  const practicals = [quayLamp, railLamp, ...ferryLamps];

  batch.build(group);
  const net = netting(kit, group, 2.1, .95, [2.34, .62, .3], [0, -PI / 2, .03]);
  L.blockers(kit, group, [[3.7, 2.4, 9.6, 0, 1.2, 7.3], [2.7, 1.9, 2.5, 0, 3.4, 4.2]]);
  shoreBatch.build(shore);
  L.createCity(kit, shore, {
    waterY: WATER, seed: 9, haze: true, pane: 1.7,
    arcs: [[-58, -20, 120, PI / 2, 3], [-8, -82, 110, 0, 3], [44, -24, 80, -PI / 2, 2], [-6, 70, 110, PI, 2],
      [-60, -76, 45, PI / 4, 2], [46, -74, 50, -PI / 4, 2], [46, 52, 45, -3 * PI / 4, 2], [-55, 55, 45, 3 * PI / 4, 1]],
  });

  const moon = new T.DirectionalLight(0x93aecb, 1.3);
  moon.position.set(-6, 11, -2);
  group.add(moon, new T.HemisphereLight(0x45586e, 0x161210, 1.6));
  // Warm spill from the wheelhouse lamp keys both faces and throws soft shadows.
  const key = L.createSpotKey({ intensity: 26, distance: 12, angle: 1 });
  key.position.set(.5, 3.2, 2.7);
  key.target.position.set(-.3, .5, -.6);
  group.add(key, key.target);
  const fill = new T.PointLight(0x6a86a8, 5, 9, 2);
  fill.position.set(-3.6, 1.8, -2.6);
  group.add(fill);

  const lampSet = L.lampUniforms([...practicals, { p: [-20, 3, -55], power: 14 }, { p: [-40, 4, -5], power: 14 }]);
  const haze = mist(kit, { time, lamps: lampSet, fog, y: WATER, rects: [[-34, -3.4, -40, 12], [-3.4, 24, -40, -10]] });
  const water = L.createWater(kit, { y: WATER, time, lamps: lampSet, mirror: seaMirror, fog, swell: 1.25 });
  const rain = L.createRain(kit, { time, lamps: lampSet, count: kit.quality === 'high' ? 4800 : 3200, area: 20, dry: [-1.9, -1, 2.55, 1.9, 2.4, 14.5] });
  const splashes = L.createSplashes(kit, { time, lamps: lampSet, rect: [-2.1, 2.1, -2.6, 2.4, .006], count: 130 });
  group.add(water, rain, splashes, haze, L.createSky(kit));

  return {
    group, fog, time, practicals,
    background: new T.Color(0x111c28),
    exposure: 1.15,
    envIntensity: .9,
    envAt: [-.5, 1.6, -1],
    mirrors: [deckMirror, seaMirror],
    water(m) { shore.position.y = -m; },
    exclude: '^net',
    hide: [water, rain, splashes, haze, net, ...group.children.filter(o => o.name === 'deck')],
    anchors: {
      mara: { p: [-.62, 0, -.35], yaw: PI / 2 },
      sil: { p: [.62, 0, -.35], yaw: -PI / 2 },
      bench: { p: [-1.93, .468, 1.0], yaw: PI / 2 },
      rail_mara: { p: [-2.28, 0, -.25], yaw: -PI / 2 },
      rail_sil: { p: [-1.98, 0, -1.3], yaw: -PI / 2 },
      bow: { p: [0, 0, -2.9], yaw: PI },
    },
    walk: {
      floorY: 0,
      polygon: [[-2.3, 2.3], [2.3, 2.3], [2.3, -.8], [1.3, -2.8], [0, -3.4], [-1.3, -2.8], [-2.3, -.8]],
      blocks: [{ x: -1.9, z: .6, r: .35 }, { x: -1.9, z: 1.2, r: .35 }, { x: -1.9, z: 1.8, r: .35 }, { x: -1.8, z: 2.4, r: .4 }, { x: 1.75, z: 2.4, r: .4 }, { x: 2.0, z: 1.75, r: .35 }],
    },
  };
}
