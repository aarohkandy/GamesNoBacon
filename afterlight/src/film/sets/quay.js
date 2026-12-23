// South Quay at 01:06. Mara walks toward -Z; warehouses on her left, the harbor on her right,
// the Quince lying broadside at the far end.
import * as T from 'three';
import * as L from './lib.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { buildFerry, ferryMaterials, FERRY_MODELS } from './ferry.js';
import { skiff } from './heights.js';

const { box, cyl, tube, rod, rng, V } = L;
const PI = Math.PI;
const WATER = -1.3;

export default async function quay(kit) {
  L.commonMaterials(kit);
  ferryMaterials(kit);
  // Brick a lamp can light: red about twice blue.
  kit.pbr('brick', 'brick_wall_006', 2.4, { mean: [.155, .105, .08], roughness: .9, normal: 1.3 }).userData.noShadow = true;
  kit.pbr('hull', 'weathered_brown_planks', .9, { mean: [.14, .11, .085], roughness: .6, side: T.DoubleSide });
  kit.pbr('wool', 'hessian_230', .4, { color: 0x8290a8, roughness: 1, side: T.DoubleSide });
  kit.std('tin', { color: 0x9aa4a0, roughness: .35, metalness: .6 });
  const models = await kit.models([...FERRY_MODELS, 'industrial_wall_lamp']);
  const group = new T.Group();
  group.name = 'South Quay';
  const batch = L.createBatch(kit);
  const r = rng(12);
  const time = { value: 0 };
  const groundMirror = L.createMirror(kit, 0, kit.quality === 'high' ? 640 : 448, kit.quality === 'high' ? 360 : 252);
  const seaMirror = L.createMirror(kit, WATER, kit.quality === 'high' ? 448 : 320, kit.quality === 'high' ? 252 : 180);
  const fog = new T.FogExp2(0x111c28, .015);

  // Setts, wet, with puddles that mirror the lamps.
  L.wet(kit.pbr('cobble', 'cobblestone_floor_08', 2.3, { mean: [.075, .07, .062], normal: 1.6 }), { time }, groundMirror);
  L.wet(kit.pbr('coping', 'rustic_stone_wall_02', 1.6, { mean: [.12, .11, .096], normal: 1.2 }), { time }, null, { puddles: .8 });
  batch.add('cobble', new T.PlaneGeometry(9.2, 38).rotateX(-PI / 2), { p: [-1.6, 0, -6.6] });
  for (let z = 12.4; z > -25.6; z -= 1.14) batch.add('coping', box(.52, .2, 1.1), { p: [3.3 + r() * .02, -.05 + r() * .012, z - .57], tint: r() < .3 ? 0xb0aaa0 : 0xffffff });
  for (let x = -6.2; x < 3.2; x += 1.1) batch.add('coping', box(1.06, .2, .52), { p: [x + .55, -.05 + r() * .012, -25.75] });
  batch.add('stone', box(.36, 1.9, 38.4), { p: [3.26, -1.1, -6.7], tint: 0xaeaca0 });
  batch.add('stone', box(9.6, 1.9, .36), { p: [-1.6, -1.1, -25.82], tint: 0xaeaca0 });
  for (let z = 10; z > -25; z -= 2.9) {
    batch.add('timber', cyl(.13, .15, 2.3, 10), { p: [3.52, -1, z], tint: 0xb4aa98 });
    batch.add('rubber', new T.TorusGeometry(.17, .03, 6, 16), { p: [3.52, -.1, z], r: [PI / 2, 0, 0] });
  }

  // The old water stair by the flood post: seven steps once, two showing tonight.
  for (let i = 0; i < 7; i++) {
    batch.add('coping', box(.62, .2, 1.05 - i * .02), { p: [3.75 + i * .02, -.42 - i * .3, -17.9 + i * -.0 ], tint: i > 1 ? 0x55605c : 0xffffff });
    batch.add('stone', box(.62, .3, 1.05), { p: [3.75 + i * .02, -.66 - i * .3, -17.9], tint: 0x5a5f58 });
  }

  // Iron mooring posts, one of them large in the near foreground.
  const profile = [[0, 0], [.24, 0], [.24, .06], [.15, .1], [.12, .42], [.17, .5], [.19, .57], [.12, .63], [0, .64]].map(([x, y]) => new T.Vector2(x, y));
  const posts = [[2.85, 1.6], [2.85, -8.6], [2.85, -20.4], [2.4, -25.2]];
  for (const [x, z] of posts) {
    batch.add('iron', new T.LatheGeometry(profile, 18), { p: [x, 0, z] });
    batch.add('rope', new T.TorusGeometry(.14, .032, 6, 20), { p: [x, .3, z], r: [PI / 2, 0, 0] });
  }
  for (const [x, z] of [[2.35, 1.0], [2.3, -9.4]]) {
    for (let i = 0; i < 4; i++) batch.add('rope', new T.TorusGeometry(.33 - i * .035, .034, 6, 30), { p: [x + r() * .04, .03 + i * .035, z + r() * .04], r: [PI / 2, 0, 0] });
    batch.add('rope', tube([[x + .32, .04, z], [x + .5, .03, z + .2], [2.85, .3, z + .6]], .032, 16));
  }

  // Warehouses. Facades are built facing +Z, then turned to face the water.
  const houses = [
    { z: 8.5, w: 9, h: 7.4, wall: 'brick', lit: [[1, 2]] },
    { z: .2, w: 7.4, h: 9.2, wall: 'plaster', lit: [[2, 0]], tint: 0x9aa39a },
    { z: -7.4, w: 7.6, h: 6.4, wall: 'brick', lit: [], tint: 0xc0b4ac },
    { z: -14.6, w: 6.6, h: 8.4, wall: 'plaster', lit: [[1, 1]], tint: 0xa89a88 },
    { z: -21.3, w: 6.6, h: 7, wall: 'brick', lit: [[1, 0]] },
  ];
  for (const [index, house] of houses.entries()) facade(batch, house, r, index);

  // Drowned Low Bell out in the water.
  for (const [x, z, w, h, turn] of [[13, -9, 4.2, -.5, .2], [17.5, -16, 5, .1, -.1], [23, -6, 6, .5, .35], [15, -24, 3.6, -.35, 0], [29, -19, 7, .9, -.3], [12, 3, 3.4, -.7, .5]]) {
    const at = [x, WATER + h, z];
    batch.add('brick', box(w, 1.4, w * .6), { p: [x, at[1] - .7, z], r: [0, turn, 0], tint: 0xa8a298 });
    for (const s of [1, -1]) {
      const slab = box(w + .2, .1, w * .44);
      batch.add('slate', slab, { p: [x + Math.sin(turn) * s * w * .17, at[1] + .55, z + Math.cos(turn) * s * w * .17], r: [s * .68, turn, 0] });
    }
    batch.add('brick', box(.45, 1.5, .45), { p: [x + w * .28, at[1] + .9, z], r: [0, turn, 0] });
  }
  // The bell tower that gave the district its name.
  batch.add('brick', box(2.6, 5.4, 2.6), { p: [20.5, WATER + 2, -27], r: [0, .4, 0], tint: 0xb0a898 });
  batch.add('stone', box(2.9, .25, 2.9), { p: [20.5, WATER + 4.8, -27], r: [0, .4, 0] });
  for (const [dx, dz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    const c = Math.cos(.4), s = Math.sin(.4);
    batch.add('stone', box(.3, 1.7, .3), { p: [20.5 + (dx * c + dz * s) * 1.05, WATER + 5.7, -27 + (dz * c - dx * s) * 1.05], r: [0, .4, 0] });
  }
  const spire = cyl(.02, 2.1, 2.2, 4);
  spire.rotateY(PI / 4);
  batch.add('slate', spire, { p: [20.5, WATER + 7.6, -27], r: [0, .4, 0] });
  batch.add('brass', new T.LatheGeometry([[0, .7], [.2, .66], [.3, .45], [.36, .1], [.52, 0]].map(([x, y]) => new T.Vector2(x, y)), 16), { p: [20.5, WATER + 5.2, -27] });

  // Flood-line post at the edge.
  batch.add('timber', cyl(.19, .22, 4, 12), { p: [3.85, .3, -17], tint: 0x6a6258 });
  batch.add('redPaint', cyl(.2, .2, .09, 12, true), { p: [3.85, 1.62, -17], tint: 0xff6a5a });
  for (let y = .2; y < 1.5; y += .2) batch.add('whitePaint', box(.02, .025, .16), { p: [3.64, y, -17] });
  // A storm lamp on the flood post, so the mark and the drowned stair can be read.
  rod(batch, 'iron', [3.85, 2.2, -17], [3.45, 2.25, -16.7], .016);
  const floodLamp = L.lantern(kit, batch, group, [3.45, 2.06, -16.7], { power: 6, distance: 7, size: .8 });
  sign(kit, batch, 'LOW BELL', [3.63, 1.86, -17], -PI / 2, .72, .2);

  // Return post: stacked mail sacks under the wall lamp.
  // [x, y, z, turn, lean] - upright ones at the front, the rest slumped on top.
  const sacks = [[-4.55, .33, -6.3, 1.5, .05], [-4.55, .31, -7, 1.7, -.04], [-4.5, .33, -7.7, 1.4, .08],
    [-3.98, .3, -6.65, 1.9, .16], [-3.95, .28, -7.4, 1.2, -.22], [-4.45, .76, -6.65, 1.6, 1.45], [-4.45, .74, -7.45, 1.5, -1.38]];
  for (const [i, [x, y, z, turn, lean]] of sacks.entries()) {
    batch.add('burlap', sack(r), { p: [x, y, z], r: [0, turn, lean], s: [.31, .34 + r() * .04, .33], tint: i % 3 === 2 ? 0xa59a86 : 0xffffff });
    if (Math.abs(lean) < 1) batch.add('rope', new T.TorusGeometry(.085, .017, 5, 12), { p: [x - Math.sin(lean) * .27, y + .28, z], r: [PI / 2, lean, 0], s: [1, .5, 1] });
    if (i === 3 || i === 4) sign(kit, batch, 'RETURNS', [x + .3, y - .04, z], PI / 2, .24, .1);
  }
  for (let row = 0; row < 3; row++) {
    for (let i = 0; i < 3 - Number(row === 2); i++) {
      batch.add('burlap', sack(r), {
        p: [-4.62 + row * .04, .13 + row * .235, -8.55 - i * .56 - (row % 2) * .27], r: [PI / 2 + (r() - .5) * .1, 0, (r() - .5) * .12],
        s: [.27, .3, .14], tint: 0x9c927c,
      });
    }
  }
  chalk(kit, batch, 'NET LANE', [-4.27, .37, -9.1], PI / 2, .62, .17);
  batch.model(models.wooden_crate_02, { p: [-4.4, .03, -5.5], r: [0, .2, 0] });
  batch.model(models.wooden_crate_02, { p: [-4.42, .5, -5.45], r: [0, -.15, 0], s: .85 });

  // Chalk tide board.
  tideBoard(kit, batch, [-5.13, 1.55, -13]);

  // Harbor clutter.
  for (const [x, z] of [[-4.5, -.9], [-4.1, -1.5], [-4.4, -16.8], [2.3, -23]]) batch.model(models.Barrel_01, { p: [x, .01, z], r: [0, r() * 6, 0], tint: 0x9c9286 });
  for (const [x, y, z, a] of [[-4.4, .03, -11.4, -.3], [-4.3, .03, -22, 1.4]]) batch.model(models.wooden_crate_02, { p: [x, y, z], r: [0, a, 0] });
  batch.model(models.wooden_bucket_01, { p: [-4.2, .01, -17.6] });
  tarp(kit, batch, r, [-4.35, -16], .8, 1.4, .95);
  tarp(kit, batch, r, [-4.45, 2.4], .7, 1.1, .8);

  // The ferry, moored across the end of the quay, and her lines.
  const ferryAt = new T.Matrix4().makeTranslation(-3, .8, -29.9);
  batch.base.copy(ferryAt);
  const ferryLamps = buildFerry(kit, batch, group, models, { railLight: false });
  batch.base.identity();
  rod(batch, 'rope', [2.4, .34, -25.2], [5.3, 1.2, -28], .022);
  batch.add('rope', tube([[-6, .4, -25.8], [-7.6, .2, -26.6], [-9.4, 1.15, -27.6]], .026, 20));
  // Gangway.
  batch.add('planks', box(1.1, .08, 2.35), { p: [.8, .42, -26.3], r: [.37, 0, 0] });
  for (const x of [.27, 1.33]) {
    for (let k = 0; k < 3; k++) rod(batch, 'iron', [x, .1 + k * .33, -25.45 - k * .85], [x, 1.05 + k * .33, -25.45 - k * .85], .022);
    rod(batch, 'rope', [x, 1.02, -25.4], [x, 1.74, -27.2], .02);
  }

  // Lamps: posts over the water side, brackets on the walls.
  const lamps = [];
  for (const [x, z] of [[2.95, -3.2], [2.95, -14.2], [2.55, -24.3]]) {
    batch.add('iron', cyl(.17, .2, .3, 12), { p: [x, .15, z] });
    batch.add('iron', cyl(.055, .09, 3.6, 10), { p: [x, 1.95, z] });
    batch.add('iron', new T.TorusGeometry(.075, .02, 6, 14), { p: [x, 3.1, z], r: [PI / 2, 0, 0] });
    batch.add('iron', tube([[x, 3.7, z], [x - .15, 4.02, z], [x - .55, 3.98, z], [x - .66, 3.72, z]], .028, 20));
    lamps.push(L.lantern(kit, batch, group, [x - .66, 3.5, z], { power: z < -20 ? 42 : 26, size: 1.25 }));
    batch.add('iron', cyl(.008, .008, .14, 4), { p: [x - .66, 3.72, z] });
  }
  for (const z of [-7, -19]) {
    batch.model(models.industrial_wall_lamp, { p: [-5.17, 2.95, z], r: [0, PI / 2, 0] });
    batch.add('iron', tube([[-5.2, 3.1, z], [-4.95, 3.22, z], [-4.62, 3.08, z]], .022, 12));
    lamps.push(L.lantern(kit, batch, group, [-4.6, 2.84, z], { power: 13, distance: 11, light: z > -10 }));
  }
  const practicals = [...lamps, floodLamp, ...ferryLamps];

  // What people left: a loaded handcart under the first lamp, nets hung up to dry, a coat, a cup.
  handcart(batch, r, [1.75, 0, -6.1], -.28);
  for (const z of [-10.2, -13.2]) rod(batch, 'timber', [3.02, 0, z], [3.0, 1.75, z], .045);
  rod(batch, 'timber', [3.0, 1.72, -10.05], [3.0, 1.72, -13.35], .035);
  for (let i = 0; i < 7; i++) batch.add('rope', new T.SphereGeometry(.075, 10, 8), { p: [3.0, .92 + Math.sin(i * 2.3) * .06, -10.45 - i * .43], tint: 0xd8b890 });
  coat(batch, [-5.02, 1.3, -10.4], PI / 2);
  mug(batch, 'tin', [-4.34, .93, -5.42]);
  // A skiff tied off below the quay with a lamp still burning in it, and another adrift.
  for (const [x, z, turn] of [[6.4, -11.5, 1.75], [9.5, -3.5, .6]]) {
    skiff(batch, r, new T.Matrix4().makeRotationY(turn).setPosition(x, WATER + .1, z), 0xc0b0a0);
  }
  rod(batch, 'iron', [6.25, WATER, -10.6], [6.25, WATER + .75, -10.6], .02);
  const skiffLamp = L.lantern(kit, batch, group, [6.25, WATER + .86, -10.6], { power: 9, light: false, size: .8 });
  practicals.unshift(skiffLamp); // first, so the water and the mist catch it

  for (const name of ['rope', 'rubber', 'burlap']) kit.materials[name].userData.noShadow = true;
  batch.build(group);
  const net = netting(kit, group, 3.3, 1.35, [3.0, 1.05, -11.7], [0, PI / 2, 0]);
  L.blockers(kit, group, [
    [1, 8, 38, -5.75, 4, -6], // warehouse fronts
    [9.6, 2.4, 3.7, -5.2, 2, -29.9], // saloon of the Quince
    [2.5, 1.9, 2.7, -1.7, 4.1, -29.9], // wheelhouse
  ]);
  L.createCity(kit, group, {
    waterY: WATER, haze: true, pane: 1.7,
    arcs: [[8, -92, 130, 0, 3], [75, -18, 90, -PI / 2, 3], [-48, -20, 70, PI / 2, 2], [10, 85, 120, PI, 2],
      [72, -80, 55, -PI / 4, 2], [-55, -75, 55, PI / 4, 2], [70, 55, 55, -3 * PI / 4, 1]],
  });

  const moon = new T.DirectionalLight(0x93aac6, 1.0);
  moon.position.set(-4, 11, 4);
  group.add(moon, new T.HemisphereLight(0x45566c, 0x141210, 1.5));
  // A soft cool edge from across the water keeps silhouettes off the black.
  const rim = new T.DirectionalLight(0x6f93c0, .6);
  rim.position.set(11, 8, 6);
  group.add(rim);

  // The one shadow caster follows whichever quay lamp the camera is looking past.
  const key = L.createSpotKey({ intensity: 45, distance: 15, angle: 1.3 });
  group.add(key, key.target);
  let current = 0, frames = 0;
  key.shadow.autoUpdate = false;
  const look = V(), at = V();
  function followKey(camera, dt) {
    key.shadow.needsUpdate = frames++ % 4 === 0;
    camera.getWorldDirection(look);
    at.setFromMatrixPosition(camera.matrixWorld).addScaledVector(look, 4);
    let best = current, bestD = Infinity;
    lamps.forEach((lamp, i) => {
      const d = Math.hypot(lamp.p[0] - at.x, lamp.p[2] - at.z) - (i === current ? 1.5 : 0);
      if (d < bestD) { bestD = d; best = i; }
    });
    const fade = Math.min(1, dt * 4);
    if (best !== current && key.intensity < 3) current = best;
    key.intensity += ((best === current ? 45 : 0) - key.intensity) * fade;
    const [x, y, z] = lamps[current].p;
    key.position.set(x, y - .1, z);
    key.target.position.set(x * .35 - .2, 0, z - .2);
  }
  followKey({ getWorldDirection: v => v.set(0, 0, -1), matrixWorld: new T.Matrix4().makeTranslation(0, 1.6, 1) }, 9);

  const lampSet = L.lampUniforms(practicals);
  const haze = mist(kit, { time, lamps: lampSet, fog, y: WATER, rects: [[3.6, 34, -44, 14]] });
  const water = L.createWater(kit, { y: WATER, time, lamps: lampSet, mirror: seaMirror, fog });
  const rain = L.createRain(kit, { time, lamps: lampSet, count: kit.quality === 'high' ? 3600 : 2000, floor: -.1 });
  const splashes = L.createSplashes(kit, { time, lamps: lampSet, rect: [-5, 3.4, -25, 4, .005], count: 220 });
  group.add(water, rain, splashes, haze, L.createSky(kit));

  return {
    group, fog, time, practicals,
    background: new T.Color(0x111c28),
    exposure: 1.15,
    envIntensity: .9,
    envAt: [0, 1.7, -8],
    mirrors: [groundMirror, seaMirror],
    mirrorEvery: 2,
    // Small clutter never reads in a rippled reflection, so it is not drawn there.
    exclude: '^net',
    hide: [water, rain, splashes, haze, net, ...group.children.filter(o => /^(cobble|coping|rope|rubber|burlap|tarp|chalk|sign-)/.test(o.name))],
    water(m) {
      water.position.y = seaMirror.height = WATER + m;
    },
    tick(t, dt, camera) { followKey(camera, dt); },
    anchors: {
      start: { p: [0, 0, 1], yaw: PI },
      gangway: { p: [.8, 0, -25], yaw: PI },
      look_bags: { p: [-3, 0, -7], yaw: -PI / 2 },
      look_board: { p: [-3.9, 0, -13], yaw: -PI / 2 },
      look_water: { p: [2.5, 0, -17], yaw: PI / 2 },
      sil: { p: [-.6, .8, -27.5], yaw: 0 },
    },
    walk: {
      floorY: 0,
      polygon: [[-3.6, 3], [2.8, 3], [2.8, -25.2], [-3.6, -25.2]],
      blocks: [
        ...posts.map(([x, z]) => ({ x, z, r: .32 })),
        { x: 2.95, z: -3.2, r: .28 }, { x: 2.95, z: -14.2, r: .28 }, { x: 2.55, z: -24.3, r: .28 },
        { x: -4, z: -7, r: .75 }, { x: 1.75, z: -6.1, r: .75 }, { x: -3.7, z: -1.4, r: .4 }, { x: 2.35, z: 1, r: .4 }, { x: 2.3, z: -9.4, r: .4 }, { x: 2.3, z: -23, r: .34 },
      ],
    },
  };
}

function facade(batch, { z, w, h, wall, lit, tint = 0xffffff }, r, index) {
  const X = -5.2 - (index % 2) * .14;
  const place = new T.Matrix4().makeRotationY(PI / 2).premultiply(new T.Matrix4().makeTranslation(X, 0, z));
  const put = (name, g, x, y, depth, extra = {}) => {
    const m = new T.Matrix4().makeTranslation(x, y, depth);
    if (extra.turn) m.multiply(new T.Matrix4().makeRotationFromEuler(new T.Euler(...extra.turn)));
    batch.add(name, g, { tint: extra.tint, grime: extra.grime, matrix: place.clone().multiply(m) });
  };
  const floors = Math.floor((h - 3) / 2.3) + 1;
  const bays = Math.max(2, Math.floor(w / 2.2));
  const step = w / bays;
  const doorBay = index % 2 ? 0 : bays - 1;
  const holes = [], windows = [];
  for (let f = 0; f < floors; f++) {
    for (let b = 0; b < bays; b++) {
      if (f === 0 && b === doorBay) continue;
      const ww = .95, wh = f === 0 ? 1.25 : 1.35;
      const x = step * b + (step - ww) / 2, y = f === 0 ? 1.05 : 3.2 + (f - 1) * 2.3;
      holes.push([x, y, ww, wh]);
      windows.push({ x: x - w / 2, y, w: ww, h: wh, on: lit.some(([bay, floor]) => bay === b && floor === f) });
    }
  }
  const dx = step * doorBay + (step - 1.3) / 2;
  holes.push([dx, .02, 1.3, 2.35]);
  batch.add(wall, L.pierced(w, h, .34, holes), { matrix: place, tint, grime: .5 });
  for (const win of windows) {
    L.windowUnit(batch, {
      x: win.x, y: win.y, w: win.w, h: win.h, z: -.24, matrix: place,
      lit: win.on ? .55 + r() * .5 : 0, tint: r() < .5 ? 0x7a756a : 0x55605c, bars: [1, win.y < 2 ? 1 : 2],
    });
    put('stone', box(win.w + .18, .11, .22), win.x + win.w / 2, win.y - .05, .03);
    put('stone', box(win.w + .26, .19, .1), win.x + win.w / 2, win.y + win.h + .1, .0);
    if (!win.on && r() < .3) for (const s of [.3, .7]) put('planks', box(win.w * .9, .16, .04), win.x + win.w / 2, win.y + win.h * s, -.1, { turn: [0, 0, (r() - .5) * .35] });
  }
  const doorX = dx - w / 2 + .65;
  put('timber', box(1.3, 2.33, .07), doorX, 1.18, -.27, { tint: 0x8a8578 });
  for (const s of [-.33, 0, .33]) put('iron', box(.015, 2.2, .02), doorX + s, 1.17, -.228);
  put('iron', box(1.2, .06, .02), doorX, 1.8, -.222);
  put('brass', new T.SphereGeometry(.035, 8, 6), doorX + .45, 1.1, -.2);
  put('stone', box(1.62, .22, .16), doorX, 2.47, 0);
  put('stone', box(1.6, .1, .42), doorX, .05, .08);
  put('stone', box(w, .42, .09), 0, .21, .01, { grime: .4 });
  put('stone', box(w + .06, .14, .2), 0, 2.78, 0, { tint: 0x8a867c });
  put('stone', box(w + .1, .24, .34), 0, h - .06, -.02);
  // Downpipe with brackets and a shoe that drips into the gutter.
  const px = (index % 2 ? 1 : -1) * (w / 2 - .22);
  put('iron', cyl(.06, .06, h, 8), px, h / 2, .1);
  for (let y = .6; y < h; y += 1.5) put('iron', box(.17, .05, .12), px, y, .06);
  put('iron', cyl(.062, .062, .3, 8), px, .2, .19, { turn: [.9, 0, 0] });
  put('iron', cyl(.09, .09, w, 8, true), 0, h + .12, .14, { turn: [0, 0, PI / 2] });
  // Pitched slate roof, gables and chimneys.
  const pitch = .62, run = 3.2;
  for (const s of [1, -1]) put('slate', box(w + .1, .09, run / Math.cos(pitch)), 0, h + Math.tan(pitch) * run / 2 + .08, -run / 2 - .02 + s * (run / 2), { turn: [s * pitch, 0, 0] });
  const gable = new T.Shape([new T.Vector2(.0, 0), new T.Vector2(run * 2, 0), new T.Vector2(run, Math.tan(pitch) * run)]);
  for (const s of [-1, 1]) {
    const g = new T.ExtrudeGeometry(gable, { depth: .2, bevelEnabled: false }).rotateY(PI / 2).translate(-.1, 0, 0);
    put(wall, g, s * (w / 2 - .1), h, 0, { tint });
  }
  put('tar', cyl(.09, .09, w + .2, 8), 0, h + Math.tan(pitch) * run + .12, -run, { turn: [0, 0, PI / 2] });
  for (const s of [-.28, .33]) {
    const cx = w * s, cy = h + Math.tan(pitch) * run * .7;
    put('brick', box(.75, 1.9, .5), cx, cy + .3, -run * .75, { tint: 0xa8988c });
    put('stone', box(.88, .12, .62), cx, cy + 1.3, -run * .75);
    for (const o of [-.18, .18]) put('redPaint', cyl(.09, .11, .34, 8), cx + o, cy + 1.5, -run * .75);
  }
}

export function sack(r) {
  const g = new T.SphereGeometry(1, 20, 16);
  const p = g.attributes.position;
  const a = r() * 6, b = r() * 6;
  const square = v => Math.sign(v) * Math.abs(v) ** .62;
  for (let i = 0; i < p.count; i++) {
    let x = square(p.getX(i)), y = square(p.getY(i)), z = square(p.getZ(i)) * .78;
    const fold = 1 + .055 * Math.sin(x * 4.2 + a) * Math.sin(y * 5.1 + b) + .04 * Math.sin(z * 9 + y * 7 + a);
    const t = Math.max(0, (y - .45) / .55);
    const neck = 1 - .72 * t * t * (3 - 2 * t);
    x *= fold * neck * (y < -.4 ? 1.08 : 1);
    z *= fold * (1 - .55 * t) * (y < -.4 ? 1.12 : 1);
    if (t > .8) x *= 1.5;
    p.setXYZ(i, x, y * fold * (1 + .1 * t), z);
  }
  g.computeVertexNormals();
  return g;
}

// A street name in chalk, struck through.
function chalk(kit, batch, text, p, turn, w, h) {
  kit.std('chalked', {
    transparent: true, depthWrite: false, roughness: .9,
    map: kit.own(L.canvasTexture(512, 140, (g, W, H) => {
      g.fillStyle = '#e8e8dc';
      g.strokeStyle = '#e8e8dc';
      g.font = '86px "Bradley Hand", cursive';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(text, W / 2, H / 2);
      g.lineWidth = 7;
      g.beginPath(); g.moveTo(30, H * .56); g.lineTo(W - 30, H * .46); g.stroke();
    })),
  });
  batch.add('chalked', new T.PlaneGeometry(w, h), { p, r: [0, turn, 0] });
}

export function sign(kit, batch, text, p, turn, w, h) {
  const name = 'sign-' + text;
  if (!kit.materials[name]) {
    kit.std(name, {
      roughness: .75,
      map: kit.own(L.canvasTexture(256, 96, (g, W, H) => {
        g.fillStyle = '#8d8470';
        g.fillRect(0, 0, W, H);
        g.fillStyle = '#1d1a16';
        g.font = `600 ${text.length > 7 ? 40 : 46}px Georgia, serif`;
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText(text, W / 2, H / 2);
        for (let i = 0; i < 380; i++) {
          g.fillStyle = `rgba(40,30,20,${Math.random() * .25})`;
          g.fillRect(Math.random() * W, Math.random() * H, Math.random() * 7, Math.random() * 3);
        }
      })),
    });
  }
  batch.add(name, new T.PlaneGeometry(w, h), { p, r: [0, turn, 0] });
}

function tideBoard(kit, batch, [x, y, z]) {
  kit.std('chalk', {
    roughness: .55,
    map: kit.own(L.canvasTexture(384, 448, (g, W, H) => {
      g.fillStyle = '#141a18';
      g.fillRect(0, 0, W, H);
      for (let i = 0; i < 90; i++) {
        g.fillStyle = `rgba(190,200,190,${Math.random() * .035})`;
        g.fillRect(Math.random() * W, Math.random() * H, 40 + Math.random() * 120, 6 + Math.random() * 22);
      }
      g.fillStyle = 'rgba(225,228,215,.88)';
      g.textAlign = 'center';
      g.font = '46px "Bradley Hand", cursive';
      g.fillText('HIGH WATER', W / 2, 60);
      g.font = '40px "Bradley Hand", cursive';
      ['23:00 ...... 3.1', '00:00 ...... 3.9', '01:00  4.2  4.6', '02:13 ...... wall 5.2'].forEach((line, i) => g.fillText(line, W / 2, 135 + i * 62));
      g.strokeStyle = 'rgba(225,228,215,.8)';
      g.lineWidth = 4;
      g.beginPath(); g.ellipse(W / 2, 318, 170, 30, -.02, 0, 7); g.stroke();
      g.fillText('LOW BELL: GO UP', W / 2, 405);
      g.beginPath(); g.moveTo(152, 247); g.lineTo(245, 240); g.stroke();
    })),
  });
  batch.add('chalk', new T.PlaneGeometry(1.05, 1.22), { p: [x + .06, y, z], r: [0, PI / 2, 0] });
  for (const [dy, dz, h, w] of [[.65, 0, .08, 1.2], [-.65, 0, .08, 1.2], [0, .57, 1.3, .08], [0, -.57, 1.3, .08]]) {
    batch.add('timber', box(.09, h, w), { p: [x + .06, y + dy, z + dz] });
  }
  batch.add('timber', box(.14, .05, 1.0), { p: [x + .11, y - .72, z] });
}

// A roped tarpaulin over something square.
function tarp(kit, batch, r, [x, z], w, d, h) {
  if (!kit.materials.tarp) kit.pbr('tarp', 'hessian_230', .9, { color: 0x7c8468, roughness: .55, normal: .5 });
  const g = new T.BoxGeometry(w, h, d, 8, 6, 10);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    let px = p.getX(i), py = p.getY(i) + h / 2, pz = p.getZ(i);
    const k = 1 + .2 * (1 - py / h) ** 2;
    const wrinkle = .025 * Math.sin(px * 17 + pz * 9) + .02 * Math.sin(py * 23 + pz * 14);
    px = px * k + wrinkle; pz = pz * k + wrinkle;
    if (py > h - .01) py -= .06 * Math.sin((px / w + .5) * PI * 2) ** 2 + .03 * Math.sin(pz * 11) ** 2;
    p.setXYZ(i, px, Math.max(.01, py + wrinkle * .5), pz);
  }
  g.computeVertexNormals();
  batch.add('tarp', g, { p: [x, 0, z] });
  for (const s of [-.28, .28]) rod(batch, 'rope', [x + w * .62, .05, z + d * s], [x + w * .45, h + .01, z + d * s], .012);
}

// A handcart packed in a hurry: two cases, a rolled mattress, a kitchen chair upside down.
function handcart(batch, r, at, turn) {
  const place = new T.Matrix4().makeRotationY(turn).setPosition(...at);
  const put = (name, g, x, y, z, tint, rot = [0, 0, 0]) => batch.add(name, g, {
    tint, matrix: place.clone().multiply(new T.Matrix4().makeRotationFromEuler(new T.Euler(...rot)).setPosition(x, y, z)),
  });
  for (let i = 0; i < 5; i++) put('planks', box(.16, .05, 1.45), -.34 + i * .17, .56, 0, 0xc8bca8);
  for (const x of [-.44, .44]) {
    put('timber', box(.05, .2, 1.5), x, .66, 0, 0xc0b4a0);
    put('rubber', new T.TorusGeometry(.4, .035, 8, 32), x * 1.16, .43, .1, 0xffffff, [0, PI / 2, 0]);
    for (let k = 0; k < 4; k++) put('timber', box(.03, .78, .035), x * 1.16, .43, .1, 0xd0b898, [k * PI / 4, 0, 0]);
    put('iron', cyl(.06, .06, .08, 10), x * 1.16, .43, .1, 0xffffff, [0, 0, PI / 2]);
    put('timber', cyl(.025, .025, .8, 8), x * .8, .6, 1.1, 0xc0b4a0, [PI / 2 - .06, 0, 0]);
  }
  put('timber', box(.05, .52, .05), 0, .28, -.62, 0xb0a490);
  const trunk = (w, h, d, x, y, z, tint, a) => {
    put('wool', box(w, h, d), x, y, z, tint, [0, a, 0]);
    for (const s of [-.28, .28]) put('rope', box(.035, h + .012, d + .012), x + Math.cos(a) * w * s, y, z - Math.sin(a) * w * s, 0xd0b080, [0, a, 0]);
  };
  trunk(.62, .24, .42, -.08, .71, -.38, 0xd0a080, .12);
  trunk(.5, .19, .36, .04, .93, -.36, 0xb8c0a0, -.2);
  put('burlap', cyl(.17, .17, .82, 16), 0, .76, .3, 0xffffff, [0, .1, PI / 2]);
  for (const x of [-.26, .26]) put('rope', new T.TorusGeometry(.175, .014, 6, 18), x, .76, .3 - x * .1, 0xffffff, [0, PI / 2 + .1, 0]);
  put('timber', box(.34, .04, .34), .1, .98, .28, 0xd8c4a4, [.14, .3, 0]);
  for (const [x, z] of [[-.04, .15], [.24, .15], [-.04, .41], [.24, .41]]) put('timber', box(.035, .38, .035), x, 1.17, z, 0xd8c4a4, [.14, .3, 0]);
}

// A heavy coat left on a hook.
export function coat(batch, [x, y, z], turn) {
  const place = new T.Matrix4().makeRotationY(turn).setPosition(x, y, z);
  const hang = (top, bottom, len, px, py, lean) => {
    const g = new T.CylinderGeometry(top, bottom, len, 26, 8);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const a = Math.atan2(p.getZ(i), p.getX(i)), low = .5 - p.getY(i) / len;
      const fold = 1 + (Math.sin(a * 7 + 1) * .14 + Math.sin(a * 3 + 2) * .1) * low + .05 * Math.sin(p.getY(i) * 21 + a * 3);
      p.setXYZ(i, p.getX(i) * fold, p.getY(i), p.getZ(i) * fold * .42);
    }
    g.computeVertexNormals();
    batch.add('wool', g, { matrix: place.clone().multiply(new T.Matrix4().makeRotationZ(lean).setPosition(px, py, 0)) });
  };
  hang(.15, .25, .86, 0, 0, 0);
  hang(.045, .15, .12, 0, .48, 0);
  for (const s of [-1, 1]) hang(.065, .048, .68, s * .21, .06, s * .09);
  batch.add('iron', box(.04, .04, .1), { matrix: place.clone().multiply(new T.Matrix4().makeTranslation(0, .56, -.04)) });
}

export function mug(batch, name, [x, y, z]) {
  batch.add(name, cyl(.045, .04, .095, 16, true), { p: [x, y, z] });
  batch.add(name, new T.TorusGeometry(.028, .007, 6, 12), { p: [x + .05, y, z] });
}

// A fishing net: knotted diamonds, sagging in folds.
export function netting(kit, group, w, h, p, r) {
  if (!kit.materials.net) {
    const map = kit.own(L.canvasTexture(256, 256, (g, W) => {
      g.strokeStyle = '#b39a70'; g.lineWidth = 5;
      for (let i = -W; i < W * 2; i += 32) {
        g.beginPath(); g.moveTo(i, 0); g.lineTo(i + W, W); g.stroke();
        g.beginPath(); g.moveTo(i, 0); g.lineTo(i - W, W); g.stroke();
      }
    }, { repeat: true }));
    kit.std('net', { map, alphaTest: .3, side: T.DoubleSide, roughness: 1, vertexColors: false });
  }
  const g = kit.own(new T.PlaneGeometry(w, h, 48, 12));
  const at = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < at.count; i++) {
    const x = at.getX(i), y = at.getY(i), low = .5 - y / h;
    at.setZ(i, Math.sin(x * 9) * .07 * low + Math.sin(x * 3.7 + 1) * .08);
    at.setY(i, y - low * (.1 + .12 * Math.abs(Math.sin(x * 4.3))));
    uv.setXY(i, uv.getX(i) * w / .8, uv.getY(i) * h / .8);
  }
  g.computeVertexNormals();
  const mesh = new T.Mesh(g, kit.materials.net);
  mesh.name = 'net';
  mesh.position.set(...p);
  mesh.rotation.set(...r);
  mesh.raycast = () => {};
  group.add(mesh);
  return mesh;
}

// Low mist lying on the water: the sea's cool, warmed only where a lamp stands in it.
export function mist(kit, { time, lamps, fog, y, rects, density = .2 }) {
  const layers = rects.flatMap(([x0, x1, z0, z1]) => [.16, .5, .95].map((up, i) =>
    new T.PlaneGeometry(x1 - x0, z1 - z0).rotateX(-PI / 2).translate((x0 + x1) / 2, y + up, (z0 + z1) / 2)));
  const merged = kit.own(mergeGeometries(layers));
  layers.forEach(g => g.dispose());
  const mesh = new T.Mesh(merged, kit.own(new T.ShaderMaterial({
    name: 'mist', transparent: true, depthWrite: false, side: T.DoubleSide,
    uniforms: { ...lamps, wetTime: time, fogColor: { value: fog.color }, density: { value: density }, base: { value: y } },
    vertexShader: `varying vec3 wPos; void main(){ wPos = (modelMatrix*vec4(position,1.)).xyz; gl_Position = projectionMatrix*viewMatrix*vec4(wPos,1.); }`,
    fragmentShader: `uniform float wetTime, density, base; uniform vec3 fogColor, lampPos[8], lampCol[8]; varying vec3 wPos;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
      float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+1.),f.x), f.y); }
      void main(){
        vec2 p = wPos.xz * vec2(.22, .34) + vec2(wetTime * .045, wetTime * .02) + (wPos.y - base) * 3.1;
        float cloud = smoothstep(.42, .82, n(p) * .65 + n(p * 2.7) * .35);
        vec3 c = fogColor * 2.2 + .004;
        for (int i = 0; i < 8; i++) { vec3 d = lampPos[i] - wPos; c += lampCol[i] * .11 / (1. + dot(d, d) * .22); }
        float near = smoothstep(1.5, 6., distance(cameraPosition, wPos));
        gl_FragColor = vec4(c, cloud * density * near);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })));
  mesh.name = 'mist';
  mesh.renderOrder = 3;
  mesh.raycast = () => {};
  return mesh;
}
