// The lane where Mara delivers her first lantern: two scanned house fronts close on either side,
// wet setts, and at the end one door with a lamp over it and a stone step to sit on.
// door(k) swings it open (0..1); the light inside spills out with it.
import * as T from 'three';
import * as L from './lib.js';
import { createCity } from './city.js';
import { addFronts } from './street.js';
import { sign, mist } from './quay.js';
import { makePaper } from './paper.js';
import { at, courier, createWriting } from './signs.js';

const { box, cyl, tube, rng } = L;
const PI = Math.PI;
const HALF = 2.3, END = -11;

export default async function lane(kit) {
  L.commonMaterials(kit);
  const models = await kit.models(['Barrel_01', 'wooden_crate_02', 'wooden_bucket_01', 'industrial_wall_lamp',
    'painted_wooden_bench', 'rubber_boots', 'vintage_oil_lamp', 'wall_clock', 'standing_picture_frame_01', 'painted_wooden_stool', 'wicker_basket_01']);
  const group = new T.Group();
  group.name = 'Cooper’s Lane';
  const batch = L.createBatch(kit);
  const r = rng(71);
  const time = { value: 0 };
  const fog = new T.FogExp2(0x101a25, .022);
  const mirror = L.createMirror(kit, 0, 448, 252);

  L.wet(kit.pbr('cobble', 'cobblestone_floor_08', 2.0, { mean: [.075, .07, .062], normal: 1.7 }), { time }, mirror, { puddles: 1.05 });
  batch.add('cobble', new T.PlaneGeometry(HALF * 2, 30).rotateX(-PI / 2), { p: [0, 0, -1] });
  // the gutter down the middle
  batch.add('tar', box(.16, .012, 26), { p: [-.35, .002, -1] });

  // fronts along both sides, staggered so no two doors face each other
  await addFronts(kit, batch, [
    ['frontA', [-HALF, 0, 6], PI / 2], ['frontC', [-HALF, 0, -6], PI / 2],
    ['frontB', [HALF, 0, -14], -PI / 2], ['frontA', [HALF, 0, -2], -PI / 2],
  ]);
  // what is behind them, so no sky shows through a doorway
  batch.add('tar', box(.2, 9.6, 26), { p: [-HALF - .75, 4.8, -5] });
  batch.add('tar', box(.2, 9.6, 26), { p: [HALF + .75, 4.8, -5] });

  // the end house: brick, one door, two windows
  const wall = new T.Matrix4().makeTranslation(0, 0, END);
  batch.add('brick', L.pierced(HALF * 2 + .2, 6.4, .34, [[HALF + .1 - .56, .16, 1.12, 2.3], [HALF * 2 - 1.15, 1.05, .9, 1.2], [1.1, 3.6, .9, 1.25], [HALF * 2 - 1.8, 3.6, .9, 1.25]]), { matrix: wall, grime: .5, tint: 0xb0a49c });
  for (const [x, y, lit] of [[HALF - 1.25, 1.05, .55], [-HALF + 1, 3.6, 0], [HALF - 1.9, 3.6, 0]]) {
    L.windowUnit(batch, { x, y, w: .9, h: y > 3 ? 1.25 : 1.2, z: END - .22, lit, bars: [1, 1] });
    batch.add('stone', box(1.12, .12, .22), { p: [x + .45, y - .05, END + .03] });
    batch.add('stone', box(1.16, .18, .1), { p: [x + .45, y + (y > 3 ? 1.33 : 1.28), END] });
  }
  batch.add('stone', box(HALF * 2 + .3, .14, .2), { p: [0, 2.85, END], tint: 0x8a867c });
  batch.add('stone', box(HALF * 2 + .3, .24, .34), { p: [0, 6.35, END] });
  batch.add('slate', box(HALF * 2 + .4, .1, 3), { p: [0, 7.15, END - 1.2], r: [.6, 0, 0] });
  // door surround, and the step he sits on
  for (const s of [-1, 1]) batch.add('stone', box(.2, 2.4, .2), { p: [s * .66, 1.34, END + .02] });
  batch.add('stone', box(1.62, .22, .24), { p: [0, 2.6, END + .02] });
  batch.add('stone', box(1.7, .18, .9), { p: [0, .09, END + .44] });
  batch.add('stone', box(1.4, .17, .62), { p: [0, .25, END + .24] });
  sign(kit, batch, '7', [.93, 1.9, END + .02], 0, .2, .16);
  // inside: a narrow hall, lamp-warm, so the open door shows a home
  kit.pbr('hall', 'plastered_wall_04', 2, { color: 0x8a7258, roughness: .95 });
  batch.add('hall', box(.1, 2.5, 2.2), { p: [-.72, 1.35, END - 1.4] });
  batch.add('hall', box(.1, 2.5, 2.2), { p: [.72, 1.35, END - 1.4] });
  batch.add('hall', box(1.54, 2.5, .1), { p: [0, 1.35, END - 2.5] });
  batch.add('timber', box(1.54, .08, 2.2), { p: [0, .29, END - 1.4] });
  batch.add('timber', box(1.54, .08, 2.2), { p: [0, 2.52, END - 1.4] });
  batch.add('timber', box(.62, .04, .16), { p: [.36, 1.34, END - 2.38] });
  batch.model(models.standing_picture_frame_01, { p: [.2, 1.36, END - 2.38], r: [0, .2, 0] });
  batch.model(models.vintage_oil_lamp, { p: [.54, 1.36, END - 2.38], s: .85 });
  batch.model(models.wall_clock, { p: [.4, 1.9, END - 2.44], s: .9 });
  batch.model(models.painted_wooden_bench, { p: [-.52, .33, END - 1.75], r: [0, PI / 2, 0], s: .62 });
  batch.model(models.wicker_basket_01, { p: [-.5, .62, END - 1.55], s: .7 });
  batch.model(models.rubber_boots, { p: [.45, .33, END - 1.35], r: [0, -.7, 0], tint: 0x55524a });
  batch.model(models.painted_wooden_stool, { p: [.46, .33, END - 2.05] });
  // the lamp on the shelf is what lights the hall
  const shelfGlow = new T.PointLight(0xffb866, .9, 2.6, 2);
  shelfGlow.position.set(.54, 1.58, END - 2.2);
  group.add(shelfGlow);

  // the door itself, on its hinge
  const door = new T.Group(), leaf = L.createBatch(kit);
  door.position.set(-.55, .34, END - .22);
  leaf.add('timber', box(1.1, 2.1, .06), { p: [.55, 1.05, 0], tint: 0x7c8a84 });
  for (const x of [.2, .55, .9]) leaf.add('timber', box(.26, .8, .02), { p: [x, 1.45, .035], tint: 0x6c7a74 });
  for (const x of [.3, .8]) leaf.add('timber', box(.38, .7, .02), { p: [x, .55, .035], tint: 0x6c7a74 });
  leaf.add('brass', new T.SphereGeometry(.035, 10, 8), { p: [.96, 1.0, .07] });
  leaf.add('brass', box(.22, .05, .012), { p: [.55, 1.0, .045] });
  leaf.build(door);
  group.add(door);

  // the lamps: one over the door, one on a bracket half way, a third behind the camera
  const lampBatch = L.createBatch(kit);
  // the light in the lit end window falls out onto the setts and the step
  const spill = new T.PointLight(0xffa955, 2.6, 4.5, 2);
  spill.position.set(HALF - .8, 1.7, END + .3);
  group.add(spill);
  const over = L.lantern(kit, lampBatch, group, [-.95, 2.55, END + .42], { power: 9, distance: 7, size: .9 });
  lampBatch.add('iron', tube([[-.95, 2.95, END], [-.95, 2.95, END + .3], [-.95, 2.8, END + .42]], .016, 10));
  const mid = L.lantern(kit, lampBatch, group, [HALF - .55, 3.1, -4.6], { power: 14, distance: 10 });
  lampBatch.add('iron', tube([[HALF, 3.6, -4.6], [HALF - .4, 3.65, -4.6], [HALF - .55, 3.36, -4.6]], .02, 10));
  const near = L.lantern(kit, lampBatch, group, [-HALF + .55, 3.2, 2.6], { power: 11, distance: 10 });
  lampBatch.add('iron', tube([[-HALF, 3.7, 2.6], [-HALF + .4, 3.75, 2.6], [-HALF + .55, 3.46, 2.6]], .02, 10));
  const inside = new T.PointLight(0xffc98a, 0, 6, 2);
  inside.position.set(.1, 2.1, END - 1.1);
  group.add(inside);
  const practicals = [over, mid, near];

  // what stands against the walls
  for (const [x, z] of [[-1.95, -3.2], [-2.0, -3.9]]) batch.model(models.Barrel_01, { p: [x, .01, z], r: [0, r() * 6, 0], tint: 0x8c8276 });
  batch.model(models.wooden_crate_02, { p: [1.95, .02, -6.8], r: [0, .2, 0] });
  batch.model(models.wooden_crate_02, { p: [-1.05, .02, END + 1.05], r: [0, .35, 0] }); // the night bag rests here
  batch.model(models.wooden_crate_02, { p: [1.97, .5, -6.75], r: [0, -.2, 0], s: .8 });
  batch.model(models.wooden_bucket_01, { p: [1.0, .01, END + .45] });
  batch.model(models.wooden_bucket_01, { p: [-1.9, .01, .4], r: [0, 2, 0] });
  for (const z of [-2, -7.5]) batch.add('iron', cyl(.05, .05, 7.5, 8), { p: [-HALF + .08, 3.75, z] });
  // a washing line someone forgot
  batch.add('rope', tube([[-HALF, 4.6, -6.2], [0, 4.35, -6.35], [HALF, 4.7, -6.5]], .008, 16));
  for (const [x, w, h, tint] of [[-1.1, .5, .72, 0x7a7468], [-.35, .34, .45, 0x59636e], [.7, .62, .8, 0x8a8478]]) {
    const cloth = new T.PlaneGeometry(w, h, 8, 8);
    const at = cloth.attributes.position;
    for (let i = 0; i < at.count; i++) at.setZ(i, .035 * Math.sin(at.getX(i) * 19 + x) * (.5 - at.getY(i) / h));
    cloth.computeVertexNormals();
    kit.materials.linen ??= kit.pbr('linen', 'hessian_230', .5, { side: T.DoubleSide, roughness: 1, normal: .5 });
    batch.add('linen', cloth, { p: [x, 4.4 - h / 2 + Math.abs(x) * .06, -6.33], tint });
  }

  L.blockers(kit, group, [[.6, 7, 28, -HALF - .4, 3.5, -2], [.6, 7, 28, HALF + .4, 3.5, -2], [HALF * 2, 6, .3, 0, 3, END - .3]]);
  batch.build(group);
  // the wall beside the step: what this town says about Oda Venn, and what it pasted over it
  const news = await makePaper(kit, 'news'), poster = await makePaper(kit, 'poster'), older = await makePaper(kit, 'poster', .9);
  news.position.set(-1.42, 1.62, END + .02);
  news.rotation.z = .03;
  older.position.set(-HALF + .03, 1.7, END + 1.4);
  older.rotation.set(0, PI / 2, -.05);
  // the newer bill, peeling off the roll over the newspaper: peel(0..1)
  poster.position.set(-1.42, 1.62, END + .045);
  poster.visible = false;
  group.add(news, poster, older);

  // the lantern she carries here, with its tag
  const lamp = (await kit.models(['wooden_lantern_01'])).wooden_lantern_01.clone(true);
  const tag = await makePaper(kit, 'tag', 1.15);
  const lantern = new T.Group(), flame = new T.PointLight(0xffc27a, 1.6, 2.5, 2);
  const core = new T.Mesh(kit.own(new T.SphereGeometry(.022, 12, 10).scale(1, 1.6, 1)), kit.materials.bulb);
  const box3 = new T.Box3().setFromObject(lamp), size = box3.getSize(new T.Vector3());
  lamp.scale.multiplyScalar(.36 / size.y);
  lamp.position.y = -box3.min.y * .36 / size.y;
  core.position.y = flame.position.y = .15;
  tag.position.set(.03, .1, .11);
  tag.rotation.set(-.08, 0, .06);
  lantern.add(lamp, core, flame, tag);
  lantern.position.set(.34, .34, END + .42);
  group.add(lantern);
  // what she reads here: the old woman's tag on the way in, her mother's after; the order and her
  // red notebook on the step
  const oldTag = await makePaper(kit, 'oldtag', 1.15);
  oldTag.position.copy(tag.position);
  oldTag.rotation.copy(tag.rotation);
  lantern.add(oldTag);
  tag.visible = false;
  const writing = createWriting(group), worn = courier(kit, group);
  const order = await makePaper(kit, 'order', 1.1);
  const notebook = (await kit.models(['binder_notebook'])).binder_notebook.clone(true);
  notebook.traverse(o => {
    if (!o.isMesh) return;
    o.material = kit.own(o.material.clone());
    o.material.color.set(0xb0231c);
    o.castShadow = o.receiveShadow = true;
  });
  const bound = new T.Box3().setFromObject(notebook).getSize(new T.Vector3());
  notebook.scale.multiplyScalar(.16 / Math.max(bound.x, bound.z));
  // the camera of an insert stands to the left of her and a little past: the sheet leans to face it
  const toLens = Math.atan2(-.72, -.3);
  order.rotation.order = 'YXZ';
  writing.add(/^ORDER: OPEN THE SEA GATE/, at(order, [-.16, .465, END + .46], [-.42, toLens, .03]), at(notebook, [.02, .338, END + .46], [0, toLens + .4, 0]));
  const rest = new T.Vector3(.34, .34, END + .42), tagAt = new T.Vector3();
  writing.on(/^TAG: ODA/, hit => {
    lantern.rotation.y = hit ? toLens : 0; // the photograph toward whoever is reading it
    tagAt.copy(tag.position).applyEuler(lantern.rotation).add(rest);
    anchors.tag.p = tagAt.toArray();
  });
  // Whoever carries the lantern carries its tag too; the lantern on the step is then not there, and
  // its light goes with the one in their hand.
  const carried = [tag.clone(), oldTag.clone()];
  let lit = 1, theirs = false; // theirs: the old woman's, not her mother's
  const hand = new T.Vector3(), toward = new T.Vector3();
  function hang(scene, camera) {
    let held = null;
    for (const who of ['mara', 'old_man']) {
      const root = scene?.getObjectByName(who), prop = root?.userData.props?.lantern;
      if (root?.visible && prop?.visible) { held = prop; break; }
    }
    lamp.visible = !held;
    core.visible = !held && lit > .05;
    const step = !held && !theirs;
    tag.visible = step;
    oldTag.visible = !held && theirs;
    carried.forEach(t => { t.visible = false; });
    if (!held) { flame.position.set(0, .15, 0); return; }
    held.getWorldPosition(hand);
    hand.y -= .17; // the ring is its origin: this is the middle of the glass
    lantern.updateWorldMatrix(true, false);
    lantern.worldToLocal(flame.position.copy(hand));
    const mine = carried[theirs ? 1 : 0];
    if (mine.parent !== held) held.add(mine);
    mine.visible = true;
    if (!camera) return;
    toward.copy(camera.position).sub(hand).setY(0).normalize();
    held.worldToLocal(mine.position.copy(hand).addScaledVector(toward, .1).setY(hand.y + .02));
    mine.lookAt(camera.position);
  }
  // the town behind the end house
  createCity(kit, group, { waterY: -3, seed: 17, fog, time, ferries: [], smoke: [0, .2], arcs: [[0, -48, 70, 0, 2]] });

  // hardly any sky down here: what shows is what a lamp reaches
  const moon = new T.DirectionalLight(0x8ea6c4, .28);
  moon.position.set(1.5, 10, 3);
  group.add(moon, new T.HemisphereLight(0x52647e, 0x16120e, .28));
  // the bracket lamp half way down, throwing its shadows toward the door
  const key = L.createSpotKey({ intensity: 46, distance: 13, angle: 1.15 });
  key.position.set(HALF - .6, 2.98, -4.78);
  key.target.position.set(-.5, 0, -9.4);
  group.add(key, key.target);

  const lampSet = L.lampUniforms(practicals);
  const rain = L.createRain(kit, { time, lamps: lampSet, count: 1500, area: 11, floor: 0 });
  const splashes = L.createSplashes(kit, { time, lamps: lampSet, rect: [-2.1, 2.1, -10.6, 3, .006], count: 130 });
  const haze = mist(kit, { time, lamps: lampSet, fog, y: -.05, rects: [[-2.2, 2.2, -10.5, -3]], density: .12 });
  group.add(rain, splashes, haze, L.createSky(kit));

  let open = 0;
  const swing = k => {
    open = k;
    door.rotation.y = k * 1.9;
    inside.intensity = 4.5 * Math.min(1, k * 2);
  };
  swing(0);
  const anchors = {
    start: { p: [0, 0, -3.4], yaw: PI },
    mara: { p: [.05, 0, -9.4], yaw: PI },
    old_man: { p: [-.05, .34, -10.85], yaw: 0 },
    step: { p: [0, .18, END + .32], yaw: 0 },
    bag: { p: [-1.05, .56, END + 1.05], yaw: .35 },
    door: { p: [0, 1.3, END], yaw: 0 },
    lantern: { p: [.34, .52, END + .42], yaw: 0 },
    tag: { p: [.37, .44, END + .54], yaw: 0 },
    news: { p: [-1.42, 1.62, END + .03], yaw: 0 },
    newspaper: { p: [-1.42, 1.62, END + .03], yaw: 0 },
    poster: { p: [-1.42, 1.62, END + .05], yaw: 0 },
    wall: { p: [-1.42, 1.62, END + .04], yaw: 0 },
    calm: { p: [-HALF + .04, 1.7, END + 1.4], yaw: PI / 2 }, // the older STAY CALM bill on the side wall (walk.js)
    order: { p: [-.16, .47, END + .46], yaw: toLens },
    hands: { p: [-.02, 1.15, END + .55], yaw: 0 },
    lane: { p: [0, 1.3, -9.4], yaw: 0 },
  };
  return {
    group, fog, time, practicals,
    background: new T.Color(0x101a25),
    exposure: 1.2,
    envIntensity: .28,
    envAt: [0, 1.7, -5],
    mirrors: [mirror],
    mirrorEvery: 2,
    hide: [rain, splashes, haze, ...group.children.filter(o => o.name === 'cobble')],
    door: swing,
    write(list = [], node) {
      writing.write(list);
      worn.write(list);
      theirs = node?.id === 'returns';
    },
    /** the walk to the door writes nothing: the lantern she brings there is his wife's, with her tag */
    bring() { theirs = true; },
    tick(t, dt, camera) {
      worn.update();
      hang(group.parent, camera);
    },
    skyFloor: true,
    paste(on = true) { poster.visible = on; this.peel(0); },
    /** 0..1: the newer bill comes away from the top corner and falls */
    peel(k) {
      const at = poster.geometry.attributes.position;
      const flatSheet = poster.userData.flat ??= at.array.slice();
      const line = .75 - k * 1.7; // a fold running from the top right corner to the bottom left
      for (let i = 0; i < at.count; i++) {
        const x = flatSheet[i * 3], y = flatSheet[i * 3 + 1];
        const over = Math.max(0, (x / .31 + y / .45) / 2 - line) * (k > 0 ? 1 : 0);
        at.setXYZ(i, x - over * .34, y - over * .5, flatSheet[i * 3 + 2] + Math.sin(Math.min(1.6, over * 2.4)) * .14);
      }
      at.needsUpdate = true;
      poster.geometry.computeVertexNormals();
      if (k >= 1) poster.visible = false;
    },
    /** the light inside: 1 lit, 0 seen and used up */
    shine(k) { lit = k; flame.intensity = 1.6 * k; core.visible = k > .05; },
    lantern,
    get opened() { return open; },
    anchors,
    walk: { floorY: 0, polygon: [[-1.6, 1], [1.6, 1], [1.6, -10], [-1.6, -10]], blocks: [{ x: -1.95, z: -3.5, r: .6 }] },
  };
}
