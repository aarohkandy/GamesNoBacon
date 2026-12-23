// The Low Bell night market: wet setts, striped canvas stalls of fish and roots, the watchman's
// booth, the locked turnstiles with the hill stairs behind them, and the fish slip on the right.
// Mara and Sil stand at the origin. The camera side is +Z, the stairs -Z, the water +X.
// flood(metres) lays a sheet of sea over the setts; 0 takes it away again.
import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import * as L from './lib.js';
import { createActor } from '../cast.js';
import { dress } from '../acting/cloth.js';
import { bakePools, catchLamps, lampGlass, lantern, puffs } from './market-light.js';
import { loadMotion, retarget } from '../kit/motion.js';
import { sack, sign } from './quay.js';
import { createCity } from './city.js';

const { box, cyl, tube, rod, rng, V } = L;
const PI = Math.PI;
const WATER = -1.3;
const EDGE = 4.7;

export default async function market(kit) {
  L.commonMaterials(kit);
  const models = await kit.models(['wooden_crate_02', 'Barrel_01', 'wooden_bucket_01']);
  const group = new T.Group();
  group.name = 'Night market';
  const batch = L.createBatch(kit);
  const r = rng(31);
  const time = { value: 0 };
  const mirror = L.createMirror(kit, 0, kit.quality === 'high' ? 640 : 448, kit.quality === 'high' ? 360 : 252);
  const fog = new T.FogExp2(0x1a2835, .022);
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
  const awnings = [['awningGreen', '#4e6b62'], ['awningBlue', '#4b5d76'], ['awningRust', '#8a5642']].map(([name, stripe]) => canvas(kit, name, stripe));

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
  stall(-3.45, .45, PI / 2 - .12, awnings[0], 'fish');
  stall(-3.6, -2.35, PI / 2 + .06, awnings[2], 'roots');
  stall(3.45, -.55, -PI / 2 + .1, awnings[1], 'fish');
  stall(3.35, -3.55, -PI / 2 - .05, awnings[0], 'roots');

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
  lantern(batch, [.38, 1.86, .3], .12);
  sign(kit, batch, 'WATCH', [0, 2.11, .545], 0, .6, .2);
  batch.base.identity();
  const watch = V(0, 1.58, .05).applyMatrix4(booth);

  // The evacuation bell on its post, rope hanging in reach.
  batch.add('timber', box(.13, 2.75, .13), { p: [-1.42, 1.37, -3.15] });
  rod(batch, 'iron', [-1.42, 2.66, -3.15], [-1.05, 2.66, -3.05], .025);
  batch.add('brass', new T.LatheGeometry([[0, .27], [.07, .25], [.11, .16], [.13, .05], [.19, 0], [.17, -.01]].map(([x, y]) => new T.Vector2(x, y)), 18), { p: [-1.07, 2.36, -3.06] });
  batch.add('rope', tube([[-1.07, 2.4, -3.06], [-1.09, 1.9, -3.03], [-1.05, 1.35, -3.05]], .016, 12));
  batch.add('brass', new T.TorusGeometry(.05, .012, 6, 14), { p: [-1.05, 1.3, -3.05] });

  // Locked turnstiles in an iron fence.
  for (const x of [-.75, .25, 1.25]) turnstile(batch, x, -3.75, r() * 2);
  for (const [from, to] of [[-1.65, -1.25], [1.75, 2.75]]) {
    for (let x = from; x <= to + .01; x += .16) rod(batch, 'iron', [x, 0, -3.75], [x, 1.12, -3.75], .013);
    rod(batch, 'iron', [from, 1.08, -3.75], [to, 1.08, -3.75], .028);
    rod(batch, 'iron', [from, .2, -3.75], [to, .2, -3.75], .022);
  }
  for (let i = 0; i < 9; i++) batch.add('iron', new T.TorusGeometry(.035, .009, 5, 10), { p: [-.02 + i * .05, .9 - Math.sin(i / 8 * PI) * .12, -3.55], r: [i % 2 * PI / 2, 0, .3] });

  // The hill stairs, climbing away under an iron arcade roof.
  const STEPS = 17, RISE = .17, RUN = .3, FOOT = -4.5;
  for (let i = 0; i < STEPS; i++) {
    batch.add('coping', box(3.9, RISE * (i + 1), RUN), { p: [.25, RISE * (i + 1) / 2, FOOT - RUN * i - RUN / 2], tint: i % 3 ? 0xffffff : 0xc4beb0 });
  }
  const top = RISE * STEPS, back = FOOT - RUN * STEPS;
  batch.add('stone', box(4.6, top, 1.6), { p: [.25, top / 2, back - .8] });
  for (const x of [-1.72, .25, 2.22]) {
    rod(batch, 'iron', [x, .95, FOOT + .1], [x, top + .95, back], .025);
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

  // Lamps. Four of the hanging ones carry the real lights; the others are pools baked into the surfaces.
  const lamps = [[-1.7, 3.1, 1.35], stallLamps[2], [1.25, 2.85, -2.75], [.25, 3.6, -5.6], stallLamps[0], stallLamps[1], stallLamps[3], [EDGE - .5, 3.05, -2.75], [.25, 4.0, -9.2], [-4.9, 3.2, -5]];
  lamps.forEach((at, i) => { if (i !== 1 && (i < 4 || i > 6)) lantern(batch, at, i < 4 ? .45 : .3, i === 3 ? 1.3 : i === 0 ? .2 : .46); });
  const booth3 = V(.38, 1.86, .3).applyMatrix4(booth).toArray();
  rod(batch, 'iron', [1.25, 0, -2.75 - 1], [1.25, 3.2, -3.75], .03);
  rod(batch, 'iron', [1.25, 3.2, -3.75], [1.25, 3.2, -2.75], .022);
  rod(batch, 'rope', [-2.05, 3.7, -3.95], [-1.65, 3.66, 2.6], .012);
  rod(batch, 'rope', [2.55, 3.5, -3.95], [2.3, 3.5, 2.4], .012);
  for (const [x, z] of [[-1.9, 2.6], [2.3, 2.4]]) batch.add('timber', cyl(.06, .08, 3.75, 8), { p: [x * 2.35, 1.87, z] });
  rod(batch, 'rope', [-1.9, 3.72, 2.6], [-4.47, 3.72, 2.6], .012);
  rod(batch, 'rope', [2.3, 3.5, 2.4], [5.4, 3.6, 2.4], .012);

  for (const name of ['lampGlass', 'shadeIn', 'rope', 'rubber', 'burlap', 'fish', 'ice', 'awningGreen', 'awningBlue', 'awningRust', 'slate', 'brick', 'plaster']) kit.materials[name].userData.noShadow = true;
  batch.build(group);
  L.blockers(kit, group, [[.3, 6, 16, -6.6, 3, -2], [12, 8, .3, -.5, 4, -10.8]]);
  createCity(kit, group, { waterY: WATER, fog, time, arcs: [[30, -8, 80, -PI / 2], [-4, -48, 90, 0], [30, -42, 50, -PI / 4], [28, 30, 60, -3 * PI / 4]], ferries: [[0, -.1]] });

  const warm = (at, power, distance) => {
    const light = new T.PointLight(lamp, power, distance, 2);
    light.position.set(at[0], at[1] - .03, at[2]);
    return light;
  };
  const key = new T.SpotLight(lamp, 34, 11, 1.32, .8, 2);
  key.position.set(lamps[0][0], lamps[0][1] - .03, lamps[0][2]);
  key.target.position.set(-.5, .4, -.6);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.camera.near = .2;
  key.shadow.bias = -.0006;
  key.shadow.normalBias = .03;
  key.shadow.radius = 5;
  const real = [key, warm(lamps[1], 14, 7), warm(lamps[2], 13, 8), warm(lamps[3], 16, 9)];
  group.add(...real, key.target);
  const practicals = lamps.map((p, i) => ({ p, color: lamp, power: i < 4 ? 1.6 : .8, light: real[i] ?? null }));
  const pools = [
    ...[4, 5, 6].map(i => ({ p: lamps[i], power: 5.5, reach: 3.4 })),
    { p: booth3, power: 1.6, reach: 2 },
    ...[7, 8, 9].map(i => ({ p: lamps[i], power: 7, reach: 5 })),
  ];
  const lampSet = L.lampUniforms(practicals);
  const shore = [[27, -24], [28, -13], [27, -3], [29, 7], [24, -34]].map(([x, z], i) => ({ p: [x, 1.2 + (i % 3) * .7, z], color: lamp, power: .6 + (i % 2) * .4 }));
  const onWater = [...[1, 7, 6].map(i => ({ ...practicals[i], power: .16 })), ...shore];
  const water = L.createWater(kit, { y: WATER, time, lamps: L.lampUniforms(onWater), fog, sky: [0x1d3040, 0x08131a] });
  const rain = L.createRain(kit, { time, lamps: lampSet, count: kit.quality === 'high' ? 2400 : 1500, floor: -.1, dry: [-2.3, 0, -10.6, 2.8, 4.7, -3.9] });
  const splashes = L.createSplashes(kit, { time, lamps: lampSet, rect: [-5, 4.4, -3.4, 4.5, .006], count: 200 });
  const skyDome = L.createSky(kit, { low: 0x435a70, high: 0x0b131d });
  group.add(water, rain, splashes, skyDome);
  const fill = { uSky: { value: new T.Color() }, uLamps: { value: 1 } };
  const night = new T.Color(0x7f98bc).multiplyScalar(2);
  fill.uSky.value.copy(night);
  for (const m of group.children) if (/^(cobble|coping)/.test(m.name)) catchLamps(m.material, lampSet, fill);

  const people = await crowd(kit, group, r, { foot: FOOT, run: RUN, rise: RISE }).catch(error => {
    console.warn('Afterlight market crowd missing', error);
    return null;
  });

  bakePools(kit, group, pools, fill);
  const mouths = people?.mouths ?? [];
  const air = puffs(kit, group, { steam: [[3.15, .96, -.6], [3.25, .96, -1.05]], mouths });

  // The watchman has a face: he speaks, and the camera can go to him.
  const watchman = await createActor('spare').catch(error => (console.warn('Afterlight watchman missing', error), null));
  if (watchman) {
    watchman.place(V(0, .36, -.14).applyMatrix4(booth), .32); // far enough back that his shins stay inside
    watchman.play('sit');
    watchman.update(.001, { still: true });
    watchman.root.traverse(o => { if (o.isMesh) o.castShadow = false; });
    watchman.root.updateMatrixWorld(true);
    let head = null;
    watchman.root.traverse(o => { if (!head && o.isBone && HEAD.test(o.name)) head = o; });
    if (head) {
      const at = head.getWorldPosition(V()), cap = new T.Group();
      const serge = kit.own(new T.MeshStandardMaterial({ color: 0x1b2230, roughness: .85 }));
      const crown = new T.Mesh(kit.own(new T.SphereGeometry(.118, 18, 8, 0, PI * 2, 0, PI / 2).scale(1, .66, 1.1)), serge);
      const peak = new T.Mesh(kit.own(cyl(.082, .082, .014, 16).scale(1, 1, .8)), serge);
      peak.position.set(0, .006, .1);
      cap.add(crown, peak);
      cap.position.set(at.x + Math.sin(.32) * .012, at.y + .135, at.z + Math.cos(.32) * .012);
      cap.rotation.y = .32;
      group.add(cap);
      head.attach(cap);
    }
    watchman.root.traverse(o => { o.raycast = () => {}; });
    group.add(watchman.root);
  }

  const background = new T.Color(0x1a2835);
  const lit = real.map(l => l.intensity);
  const skies = { night: [night, 1], first: [new T.Color(0x93a6c4).multiplyScalar(2.4), .8], day: [new T.Color(0xc6cdd4).multiplyScalar(3.6), 0] };
  const light = mode => {
    const [sky, on] = skies[mode] ?? skies.night;
    const airColour = mode === 'day' ? 0x7d868c : mode === 'first' ? 0x3d4a59 : 0x1a2835;
    fill.uSky.value.copy(sky);
    fill.uLamps.value = on;
    background.set(airColour);
    fog.color.set(airColour);
    real.forEach((l, i) => { l.visible = on > 0; l.intensity = lit[i] * on; });
  };

  let tide = 0, flood = 0;
  const level = () => { water.position.y = flood > 0 ? flood : WATER + tide; };

  return {
    group, fog, time, practicals,
    background,
    light,
    exposure: 1.2,
    envIntensity: 1.25,
    envAt: [0, 1.7, -1],
    mirrors: [mirror],
    mirrorEvery: 2,
    lean: true, // film.js: dark lamps leave the shaders, and the set's lamp is the only shadow caster
    hide: [water, rain, splashes, ...group.children.filter(o => /^(cobble|coping|rope|rubber|burlap|fish|ice|sign-)/.test(o.name))],
    water(m) { tide = m; level(); },
    flood(m = 0) { flood = m; level(); },
    tick(t, dt, camera) {
      people?.sway(t, dt);
      air.tick(t, camera);
      watchman?.update(dt, { look: camera.position, mood: 'tension' });
    },
    anchors: {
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
    },
    walk: {
      floorY: 0,
      polygon: [[-2.6, -2.2], [2.7, -2.2], [2.7, 3.2], [-2.6, 3.2]],
      blocks: [{ x: -2.15, z: -.75, r: .55 }],
    },
  };
}

// Striped canvas, faded and stained: the awnings are the market's colour.
function canvas(kit, name, stripe) {
  const r = rng(name.length * 7);
  kit.std(name, {
    side: T.DoubleSide, roughness: .9, color: new T.Color().setScalar(.66),
    roughnessMap: kit.own(L.canvasTexture(4, 64, (g, W, H) => {
      const wet = g.createLinearGradient(0, H * .45, 0, H);
      wet.addColorStop(0, '#fff');
      wet.addColorStop(1, '#6a6a6a');
      g.fillStyle = wet;
      g.fillRect(0, 0, W, H);
    }, { color: false })),
    map: kit.own(L.canvasTexture(512, 256, (g, W, H) => {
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
  if (goods === 'fish') {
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
  // the stall's own bulb under the front pole
  rod(batch, 'iron', [-.95, 2.08, .52], [.95, 2.08, .52], .015);
  lantern(batch, [-.3, 1.86, .55], .2);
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

function turnstile(batch, x, z, turn) {
  batch.add('iron', cyl(.075, .1, 1.05, 12), { p: [x, .52, z] });
  batch.add('brass', new T.SphereGeometry(.08, 12, 8), { p: [x, 1.08, z], s: [1, .7, 1] });
  for (let i = 0; i < 3; i++) {
    const a = turn + i * PI * 2 / 3;
    rod(batch, 'iron', [x, .9, z], [x + Math.cos(a) * .42, .9, z + Math.sin(a) * .42], .024);
    rod(batch, 'iron', [x, .48, z], [x + Math.cos(a) * .42, .48, z + Math.sin(a) * .42], .02);
  }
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
// Our own people, each posed once from captured movement (kit/motion), thinned to a few thousand
// triangles. One draw each, their own coat, height, hat and load, shifting their weight at their own pace.

const HUMANS = new URL('../../../assets/models/humans/', import.meta.url).href;
const MOTION = new URL('../../../assets/motion/', import.meta.url);
const POSES = ['idle', 'idle_heavy', 'idle_look', 'look_wary', 'walk_sad', 'hold', 'rail'];
const HIDDEN = /teeth|tongue|eye|lash|brow|button|pencil/;
const COATS = [0x1e2936, 0x35261c, 0x252a1f, 0x232326, 0x3b2220, 0x33312d, 0x172a28, 0x44361f];
const SCARVES = [0x6e2f25, 0x56603f, 0x5a5042, 0x2f4058, 0x8a6a30];
const HEAD = /^head$/i;

// One posed body, or one that keeps moving: every part merged into one skinned mesh, so one draw each.
function figure(kit, material, gltf, lib, { pose, at, coat, legs, hat, scarf, basket, live }) {
  const model = cloneSkinned(gltf.scene);
  model.updateMatrixWorld(true);
  // nobody is ever left in the model's bind pose: the captured clip, or the body's own idle
  const clip = lib?.[pose] ? retarget(model, lib[pose]) : gltf.animations.find(a => a.name.toLowerCase().endsWith('idle'));
  const mixer = new T.AnimationMixer(model);
  mixer.clipAction(clip).play();
  mixer.setTime(at % clip.duration);
  model.updateMatrixWorld(true);
  const bones = [], inverses = [], slot = new Map();
  const position = [], color = [], cloth = [], joints = [], weights = [], index = [];
  const v = V(), c = new T.Color();
  model.traverse((/** @type {any} */ o) => {
    if (!o.isSkinnedMesh || HIDDEN.test(o.name)) return;
    const remap = o.skeleton.bones.map((bone, i) => {
      if (!slot.has(bone.name)) { slot.set(bone.name, bones.length); bones.push(bone); inverses.push(o.skeleton.boneInverses[i]); }
      return slot.get(bone.name);
    });
    const material = o.material.name;
    const cell = /head/.test(o.name) ? .013 : .028;
    const skin = /skin/.test(material), hair = /hair/.test(material), coatPart = !skin && !hair && !/boots|trousers/.test(material);
    c.set(skin ? 0x7d5b4a : hair ? 0x1f1812 : /boots/.test(material) ? 0x16110d : /trousers/.test(material) ? legs : coat);
    // vertices that fall in one small cube become one
    const seen = new Map(), sums = [], map = [];
    const { position: from, skinIndex, skinWeight } = o.geometry.attributes;
    for (let i = 0; i < from.count; i++) {
      v.fromBufferAttribute(from, i).applyMatrix4(o.bindMatrix);
      const key = Math.round(v.x / cell) + ',' + Math.round(v.y / cell) + ',' + Math.round(v.z / cell);
      let j = seen.get(key);
      if (j === undefined) {
        seen.set(key, j = sums.length);
        sums.push([0, 0, 0, 0, i]);
      }
      const s = sums[j];
      s[0] += v.x; s[1] += v.y; s[2] += v.z; s[3]++;
      map.push(j);
    }
    const first = position.length / 3;
    for (const [sx, sy, sz, n, i] of sums) {
      const x = sx / n, y = sy / n, z = sz / n;
      position.push(x, y, z);
      // wool hangs in long folds, darker in the valleys
      const fold = coatPart && y < 1.45 ? Math.max(0, Math.sin(Math.atan2(x, z) * 13 + Math.sin(y * 7) * 1.6)) ** 2 : 0;
      const k = 1 - .26 * fold;
      color.push(c.r * k, c.g * k, c.b * k);
      cloth.push(skin || hair ? 0 : 1);
      joints.push(remap[skinIndex.getX(i)], remap[skinIndex.getY(i)], remap[skinIndex.getZ(i)], remap[skinIndex.getW(i)]);
      weights.push(skinWeight.getX(i), skinWeight.getY(i), skinWeight.getZ(i), skinWeight.getW(i));
    }
    const list = o.geometry.index;
    for (let i = 0; i < list.count; i += 3) {
      const a = map[list.getX(i)], b = map[list.getX(i + 1)], d = map[list.getX(i + 2)];
      if (a !== b && b !== d && a !== d) index.push(first + a, first + b, first + d);
    }
  });
  const body = new T.BufferGeometry();
  body.setAttribute('position', new T.Float32BufferAttribute(position, 3));
  body.setAttribute('color', new T.Float32BufferAttribute(color, 3));
  body.setAttribute('cloth', new T.Float32BufferAttribute(cloth, 1));
  body.setAttribute('skinIndex', new T.Uint16BufferAttribute(joints, 4));
  body.setAttribute('skinWeight', new T.Float32BufferAttribute(weights, 4));
  body.setIndex(index);
  body.computeVertexNormals();
  crevices(body);

  // hats and loads are placed on the posed person, then carried back to the bind pose on one bone
  const where = name => bones.find(b => name.test(b.name));
  const headBone = where(HEAD), neckBone = where(/^neck/i), handBone = where(/^hand_?r$/i);
  const head = headBone.getWorldPosition(V()), neck = neckBone.getWorldPosition(V()), hand = handBone.getWorldPosition(V());
  const parts = [body];
  const on = (part, hex, x, y, z, bone) => {
    const i = bones.indexOf(bone), count = part.attributes.position.count, tone = new T.Color(hex);
    part.deleteAttribute('uv');
    if (!part.index) part.setIndex([...Array(count).keys()]);
    part.translate(x, y, z).applyMatrix4(bone.matrixWorld.clone().multiply(inverses[i]).invert());
    part.setAttribute('color', new T.Float32BufferAttribute(Array.from({ length: count }, () => [tone.r, tone.g, tone.b]).flat(), 3));
    part.setAttribute('cloth', new T.Float32BufferAttribute(new Array(count).fill(1), 1));
    part.setAttribute('skinIndex', new T.Uint16BufferAttribute(Array.from({ length: count }, () => [i, 0, 0, 0]).flat(), 4));
    part.setAttribute('skinWeight', new T.Float32BufferAttribute(Array.from({ length: count }, () => [1, 0, 0, 0]).flat(), 4));
    parts.push(part);
  };
  if (hat === 'cap') {
    on(new T.SphereGeometry(.108, 14, 7, 0, PI * 2, 0, PI / 2).scale(1, .62, 1.1), 0x2a2925, head.x, head.y + .13, head.z + .012, headBone);
    on(cyl(.075, .075, .014, 12).scale(1, 1, .8), 0x1d1c19, head.x, head.y + .135, head.z + .11, headBone);
  } else if (hat === 'felt') {
    on(cyl(.078, .097, .1, 14), 0x2b2420, head.x, head.y + .175, head.z + .012, headBone);
    on(cyl(.15, .15, .012, 18), 0x2b2420, head.x, head.y + .132, head.z + .012, headBone);
  } else if (hat === 'kerchief') {
    on(new T.SphereGeometry(.122, 14, 9, 0, PI * 2, 0, PI * .62).rotateX(-.45), scarf ?? 0x6e2f25, head.x, head.y + .08, head.z - .004, headBone);
  }
  if (scarf && hat !== 'kerchief') {
    // round the neck, not the face
    on(new T.TorusGeometry(.062, .024, 8, 16).rotateX(PI / 2).scale(1, 1.2, 1.15), scarf, neck.x, neck.y + .005, neck.z + .012, neckBone);
    on(box(.066, .2, .022), scarf, neck.x + .032, neck.y - .13, neck.z + .092, neckBone);
  }
  if (basket) {
    on(cyl(.16, .12, .17, 14), 0x6a5030, hand.x - .04, hand.y - .2, hand.z + .02, handBone);
    on(new T.TorusGeometry(.14, .012, 6, 16, PI), 0x5a4228, hand.x - .04, hand.y - .13, hand.z + .02, handBone);
    for (let i = 0; i < 5; i++) on(new T.IcosahedronGeometry(.05, 1), i % 2 ? 0x54643c : 0x8a7a50, hand.x - .11 + i * .035, hand.y - .11, hand.z + .02 + (i % 2) * .05, handBone);
  }
  const geometry = mergeGeometries(parts);
  const mesh = new T.SkinnedMesh(geometry, material);
  mesh.bind(new T.Skeleton(bones, inverses), new T.Matrix4());
  const person = new T.Group();
  if (live) {
    kit.own(geometry);
    kit.own(mesh.skeleton);
    mesh.frustumCulled = false;
    person.add(model, mesh);
    model.traverse(o => { if (o.isMesh) o.visible = false; });
    return { person, mesh, mixer, head: headBone };
  }
  // frozen: the pose is written into plain geometry once
  mesh.updateMatrixWorld(true);
  mesh.skeleton.update();
  const posed = geometry.clone();
  const to = posed.attributes.position;
  for (let i = 0; i < to.count; i++) { mesh.getVertexPosition(i, v); to.setXYZ(i, v.x, v.y, v.z); }
  posed.deleteAttribute('skinIndex');
  posed.deleteAttribute('skinWeight');
  posed.computeVertexNormals();
  geometry.dispose();
  mesh.skeleton.dispose();
  const still = new T.Mesh(kit.own(posed), material);
  person.add(still);
  return { person, mesh: still };
}

// darken where the surface folds inward: under the arms, at the collar, in the gathers
function crevices(geometry) {
  const p = geometry.attributes.position, n = geometry.attributes.normal, colour = geometry.attributes.color, index = geometry.index;
  const sum = Array.from({ length: p.count }, () => [0, 0, 0, 0]);
  for (let i = 0; i < index.count; i += 3) for (let e = 0; e < 3; e++) {
    const a = index.getX(i + e), b = index.getX(i + (e + 1) % 3);
    for (const [x, y] of [[a, b], [b, a]]) { sum[x][0] += p.getX(y); sum[x][1] += p.getY(y); sum[x][2] += p.getZ(y); sum[x][3]++; }
  }
  sum.forEach(([x, y, z, count], i) => {
    if (!count) return;
    const hollow = (x / count - p.getX(i)) * n.getX(i) + (y / count - p.getY(i)) * n.getY(i) + (z / count - p.getZ(i)) * n.getZ(i);
    const k = 1 - T.MathUtils.clamp(hollow * 110, -.1, .42);
    colour.setXYZ(i, colour.getX(i) * k, colour.getY(i) * k, colour.getZ(i) * k);
  });
}

async function crowd(kit, group, r, { foot, run, rise }) {
  const names = ['sil', 'ines', 'sil', 'spare'];
  const [bodies, lib] = await Promise.all([
    Promise.all(names.map(n => new GLTFLoader().loadAsync(HUMANS + n + '.glb'))),
    loadMotion(MOTION, POSES).catch(error => (console.warn('Afterlight crowd motion missing', error), null)),
  ]);
  // the same woven normal as the leads' coats, and nowhere on skin or hair
  const wool = { material: new T.MeshStandardMaterial({ name: 'wool', vertexColors: true }) };
  const material = kit.own(dress(wool));
  wool.material = null;
  material.envMapIntensity = .35;
  const woven = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    woven.call(material, shader, renderer);
    shader.vertexShader = 'attribute float cloth; varying float vCloth;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvCloth = cloth;');
    shader.fragmentShader = 'varying float vCloth;\n' + shader.fragmentShader.replace('float hx=dot(grad', 'grad *= vCloth; float hx=dot(grad');
  };
  material.customProgramCacheKey = () => 'crowd-wool';
  const people = [], moving = [];
  const put = (x, y, z, yaw, body, pose, extra = {}) => {
    const i = people.length + moving.length;
    const made = figure(kit, material, bodies[body], lib, {
      pose, at: 1.3 + i * 1.77, coat: COATS[(i * 3) % COATS.length], legs: [0x17171a, 0x241d17, 0x1c2024][i % 3],
      hat: ['cap', 'felt', 'cap', null, 'kerchief'][(i * 2 + body) % 5], ...extra,
    });
    const { person, mesh } = made;
    mesh.name = 'crowd';
    person.position.set(x, y, z);
    person.rotation.y = yaw;
    person.scale.setScalar(extra.size ?? .9 + r() * .17);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.raycast = () => {};
    group.add(person);
    if (extra.live) moving.push({ ...made, rate: .8 + r() * .35 });
    else people.push({ person, mesh, x, yaw, pace: .45 + r() * .7, phase: r() * 9 });
  };
  const step = n => [rise * (n + 1), foot - run * n - run / 2];

  // at the gates: two talking, a mother and child, a porter with his load, the rest craning at the stairs
  put(-.55, 0, -2.75, 1.25, 0, 'idle_heavy', { hat: 'cap', scarf: SCARVES[0], live: true });
  put(.18, 0, -2.7, -1.2, 1, 'idle_look', { hat: 'felt', live: true });
  put(1.35, 0, -3.25, PI - .15, 3, 'rail', { hat: 'cap' });
  put(1.15, 0, -2.3, PI + .5, 1, 'idle_look', { hat: 'kerchief', scarf: SCARVES[1], basket: true, live: true });
  put(1.55, 0, -2.2, PI + 1.3, 3, 'idle', { hat: null, size: .66, scarf: SCARVES[4], live: true });
  put(-.4, 0, -3.3, PI - .5, 0, 'idle', { hat: 'felt', scarf: SCARVES[3] });
  put(2.3, 0, -2.6, PI + .8, 0, 'hold', { hat: 'cap' });
  // families already climbing, spread out so each one reads
  for (const [x, n, body, pose, extra] of [
    [-.95, 2, 1, 'walk_sad', { basket: true }], [-.4, 3, 3, 'walk_sad', { size: .68 }], [1.4, 4, 0, 'idle_look', { scarf: SCARVES[2] }],
    [.4, 7, 1, 'walk_sad', {}], [-1.15, 9, 3, 'idle', { scarf: SCARVES[0] }], [1.55, 10, 1, 'walk_sad', {}], [.1, 13, 0, 'idle_heavy', {}],
  ]) {
    const [y, z] = step(n);
    put(x, y, z, PI + (r() - .5) * .9, body, pose, extra);
  }
  // a pair over the fish, shoppers and a porter down the sides
  put(-2.75, 0, -.35, -1.5, 1, 'idle', { hat: 'kerchief', scarf: SCARVES[3], basket: true, live: true });
  put(-2.8, 0, -1.6, -2.2, 0, 'idle_heavy', {});
  put(2.7, 0, -1.3, 1.5, 3, 'idle_look', { scarf: SCARVES[2], live: true });
  put(2.75, 0, -4.5, 2.2, 3, 'hold', {});
  put(-3.0, 0, -5.2, .4, 3, 'idle', {});
  // the boy on the slip who takes the line, in a pale apron
  put(EDGE - .5, 0, .35, PI / 2 + .3, 3, 'idle_look', { hat: 'cap', size: .79 });
  const apron = new T.Mesh(kit.own(new T.PlaneGeometry(.26, .52)), kit.materials.cloth);
  apron.geometry.setAttribute('color', new T.Float32BufferAttribute(new Array(apron.geometry.attributes.position.count * 3).fill(.6), 3));
  apron.position.set(EDGE - .5 + Math.sin(PI / 2 + .3) * .16, .66, .35 + Math.cos(PI / 2 + .3) * .16);
  apron.rotation.y = PI / 2 + .3;
  apron.raycast = () => {};
  group.add(apron);

  // beyond 8 m: one draw for all of them, no shadow, a plain cloth without the weave, swaying in the vertex shader
  const clock = { value: 0 }, plain = kit.own(new T.MeshStandardMaterial({ vertexColors: true, roughness: material.roughness, envMapIntensity: .35 }));
  plain.onBeforeCompile = shader => {
    shader.uniforms.uClock = clock;
    shader.vertexShader = 'attribute vec2 stance; uniform float uClock;\n' + shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\ntransformed.x += sin(uClock * .8 + stance.x) * .018 * smoothstep(.1, 1.4, position.y - stance.y);');
  };
  plain.customProgramCacheKey = () => 'crowd-far';
  const far = people.filter(p => p.person.position.z < -4);
  const block = new T.Mesh(kit.own(mergeGeometries(far.map(entry => {
    entry.person.updateMatrix();
    group.remove(entry.person);
    people.splice(people.indexOf(entry), 1);
    const geometry = kit.own(entry.mesh.geometry.clone().applyMatrix4(entry.person.matrix)), { count } = geometry.attributes.position;
    geometry.setAttribute('stance', new T.Float32BufferAttribute(Array.from({ length: count * 2 }, (_, i) => i % 2 ? entry.person.position.y : entry.phase), 2));
    return geometry;
  }))), plain);
  block.name = 'crowd';
  block.receiveShadow = true;
  block.raycast = () => {};
  group.add(block);

  return {
    mouths: moving.map(({ head, person }) => ({ head, person })),
    sway(t, dt) {
      clock.value = t;
      for (const { person, x, yaw, pace, phase } of people) {
        person.rotation.y = yaw + Math.sin(t * pace * .6 + phase) * .08;
        person.position.x = x + Math.sin(t * pace + phase) * .018;
      }
      for (const { mixer, rate } of moving) mixer.update(dt * rate);
    },
  };
}
