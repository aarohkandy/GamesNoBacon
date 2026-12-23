// The hill stairs when the siren goes: broad wet steps climbing between house fronts, everyone
// going up with what they can carry. Shot long from below; the quay water is at the camera's back.
import * as T from 'three';
import * as L from './lib.js';
import { createCity } from './city.js';
import { addFronts } from './street.js';
import { addClockTower } from './clock.js';
import { mist } from './quay.js';
import { createCrowd } from './crowd.js';

const { box, cyl, tube, rng } = L;
const PI = Math.PI;
const STEP = .17, RUN = .42, COUNT = 34, FOOT = -2, HALF = 3;
export const stairY = z => Math.max(0, Math.min(COUNT, Math.floor((FOOT - z) / RUN) + 1)) * STEP;

export default async function stairs(kit) {
  L.commonMaterials(kit);
  const models = await kit.models(['Barrel_01', 'wooden_crate_02', 'vintage_suitcase', 'wicker_basket_01']);
  const group = new T.Group();
  group.name = 'Hill stairs';
  const batch = L.createBatch(kit);
  const r = rng(23);
  const time = { value: 0 };
  const fog = new T.FogExp2(0x101b28, .018);
  const seaMirror = L.createMirror(kit, -.1, 384, 216);
  L.wet(kit.pbr('cobble', 'cobblestone_floor_08', 2.0, { mean: [.075, .07, .062], normal: 1.6 }), { time }, null, { puddles: 1.1 });
  L.wet(kit.pbr('tread', 'rustic_stone_wall_02', 1.7, { mean: [.14, .13, .11], normal: 1.3 }), { time }, null, { puddles: .7 });

  batch.add('cobble', new T.PlaneGeometry(14, 10).rotateX(-PI / 2), { p: [0, 0, FOOT + 5] });
  for (let i = 0; i < COUNT; i++) {
    const z = FOOT - (i + .5) * RUN, y = (i + 1) * STEP;
    batch.add('tread', box(HALF * 2, .07, RUN + .06), { p: [r() * .02, y - .035, z + .02], tint: r() < .3 ? 0xb4aea2 : 0xffffff });
    batch.add('stone', box(HALF * 2, STEP, .1), { p: [0, y - STEP / 2 - .03, z + RUN / 2 - .07], tint: 0x8a867c });
  }
  const topZ = FOOT - COUNT * RUN, topY = COUNT * STEP;
  batch.add('cobble', new T.PlaneGeometry(10, 9).rotateX(-PI / 2), { p: [0, topY, topZ - 4.5] });
  batch.add('stone', box(HALF * 2, topY, 9), { p: [0, topY / 2 - .1, topZ - 4.5], tint: 0x6a665e });
  // iron handrail down the middle and along both sides
  for (const x of [-HALF + .25, .1, HALF - .25]) {
    for (let i = 0; i <= COUNT; i += 4) batch.add('iron', cyl(.028, .028, .95, 8), { p: [x, stairY(FOOT - i * RUN) + .47, FOOT - i * RUN + .1] });
    batch.add('iron', tube([[x, .95, FOOT + .5], [x, topY + .95, topZ]], .03, 8));
  }
  // houses stepping up both sides
  const fronts = [];
  for (let k = 0; k < 2; k++) {
    const z = 4 - k * 12, y = k ? 2.6 : -.2;
    fronts.push([k ? 'frontB' : 'frontA', [-HALF - .5, y, z], PI / 2], [k ? 'frontA' : 'frontC', [HALF + .5, y, z - 12], -PI / 2]);
    batch.add('stone', box(.3, y + .4, 12), { p: [-HALF - .5, y / 2, z - 6], tint: 0x6a665e });
    batch.add('stone', box(.3, y + .4, 12), { p: [HALF + .5, y / 2, z - 6], tint: 0x6a665e });
  }
  await addFronts(kit, batch, fronts);
  for (const s of [-1, 1]) batch.add('tar', box(.2, 14, 30), { p: [s * (HALF + 1.3), 5, -8] });

  const lampBatch = L.createBatch(kit);
  const lamps = [];
  for (const [x, z, power] of [[-HALF + .3, FOOT - 1.5, 26], [HALF - .3, FOOT - 7.5, 22], [-HALF + .3, topZ - .5, 30]]) {
    const y = stairY(z);
    lampBatch.add('iron', cyl(.05, .08, 3, 10), { p: [x, y + 1.5, z] });
    lamps.push(L.lantern(kit, lampBatch, group, [x, y + 3.15, z], { power, distance: 13, size: 1.1 }));
  }
  lampBatch.build(group);
  // things put down and given up on
  batch.model(models.vintage_suitcase, { p: [1.9, stairY(FOOT - 1.1) + .27, FOOT - 1.1], r: [0, .5, 0], s: .5 });
  batch.model(models.wicker_basket_01, { p: [-2.2, .02, FOOT + .8] });
  batch.model(models.wooden_crate_02, { p: [2.5, .02, FOOT + 1], r: [0, -.3, 0] });
  batch.model(models.Barrel_01, { p: [-2.6, .01, FOOT + 1.6] });
  L.blockers(kit, group, [[.6, 14, 30, -HALF - .9, 5, -8], [.6, 14, 30, HALF + .9, 5, -8]]);
  batch.build(group);
  const clock = addClockTower(kit, group, { at: [-2.6, topY - 4, topZ - 11], turn: .2, height: 13 });
  createCity(kit, group, { waterY: topY - 6, seed: 29, fog, time, ferries: [], smoke: [0, .3], arcs: [[0, topZ - 34, 90, 0, 3]] });

  const crowd = await createCrowd(kit, group, {
    count: 12, models,
    // each walks the flight from the foot and starts again, spread out so there is always a line
    path(i, t) {
      const run = COUNT * RUN + 4, s = (t * (.34 + (i % 3) * .04) + i * run / 12 + (i % 2) * .5) % run;
      const x = ((i * 1.73) % 1 - .5) * 3.6 + .35, z = FOOT + 1.2 - s;
      return [x, stairY(z), z, PI + Math.sin(i * 3.1) * .12];
    },
  });

  const moon = new T.DirectionalLight(0x8ea6c4, 1.0);
  moon.position.set(3, 9, 5);
  group.add(moon, new T.HemisphereLight(0x50627a, 0x161210, 1.5));
  const lampSet = L.lampUniforms(lamps);
  const water = L.createWater(kit, { y: -.14, size: 60, time, lamps: lampSet, mirror: seaMirror, fog, swell: 1.6 });
  water.position.z = FOOT + 34;
  const rain = L.createRain(kit, { time, lamps: lampSet, count: 2200, area: 16, height: 10, floor: 0 });
  const haze = mist(kit, { time, lamps: lampSet, fog, y: .2, rects: [[-3, 3, topZ, FOOT]], density: .1 });
  group.add(water, rain, haze, L.createSky(kit));

  return {
    group, fog, time, practicals: lamps,
    background: new T.Color(0x101b28),
    exposure: 1.25,
    envIntensity: .85,
    envAt: [0, 2, 2],
    mirrors: [seaMirror],
    mirrorEvery: 2,
    hide: [water, rain, haze],
    water(metres = 0) { water.position.y = -.14 + metres; seaMirror.height = water.position.y; },
    clock: clock.set,
    tick(t) { crowd.update(t); },
    anchors: {
      mara: { p: [1.2, 0, 2], yaw: PI },
      sil: { p: [-1.4, 0, 2.2], yaw: PI / 2 },
      stairs: { p: [0, 2, -7], yaw: PI },
      clock: { p: clock.face.toArray(), yaw: 0 },
      suitcase: { p: [1.9, .2, FOOT - 1.1], yaw: 0 },
    },
    walk: { floorY: 0, polygon: [[-2.6, -1.9], [2.6, -1.9], [2.6, 3.4], [-2.6, 3.4]], blocks: [] },
  };
}
