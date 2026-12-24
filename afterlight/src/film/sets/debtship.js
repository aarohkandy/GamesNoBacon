// Dock Nine and the debt ship (PLACES.md, place 16): bills falling down the side of a ship as big as
// a cliff. It lives inside the Quince's deck set. For a scene whose place starts "Debt ship" or
// "Dock Nine" the Quince and her city are hidden and this stands in their place; the floor stays at
// y 0, so the deck's marks and anchors keep working in a skiff and on a landing in front of the hull.
// Every mesh and lamp is built with the set. Later only visibility of meshes, intensity and position
// of lamps and uniforms change, so nothing is compiled mid-play.
import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import * as L from './lib.js';
import { DRY } from './dry.js';
import { gloveGeometry } from './hand.js';

const { box, cyl, tube, rng } = L;
const PI = Math.PI;
const WL = -.3;              // the water: a skiff's freeboard under the floor
const FRONT = -8;            // the face of her plates
const STRAKE = 1.15, LIP = .052; // each plate laps the one below, standing 6 cm proud at its foot
const HATCH = { x: 3.0, y: .45, w: .95, h: 1.5 };
const PORTS = [-4.4, -3.0, -1.6, -.2];
const PLACE = /^(Debt ship|Dock Nine)/;
// sodium lamps on the mooring posts astern and abeam: whatever way the camera turns there is one
// glaring, its column in the water and the paper orange under it
const MASTS = [[6.8, 3.1, 11], [-11, 3.9, 5], [9.5, 4.6, -3.5]];

/** Adds Dock Nine to the finished deck set. `shore` is the deck's quay-and-city group,
 *  `ashore` the things on it that the story writes (the dock's board). */
export async function dockNine(kit, set, shore, ashore) {
  const deck = set.group;
  const r = rng(29);
  const time = set.time;
  // what the story shows and hides itself is hidden until written: never touch those
  const written = new Set(deck.children.filter(o => !o.visible));
  const glove = await gloveGeometry(kit.renderer).catch(() => null);
  if (glove) kit.own(glove);

  const ship = new T.Group(), dock = new T.Group(), dockRight = new T.Group(), dockLong = new T.Group(), hut = new T.Group(), boat = new T.Group();
  const root = new T.Group();
  root.name = 'Dock Nine';
  root.visible = false;
  root.add(ship, boat, dock, dockRight, dockLong, hut);

  // ---- materials ----
  const iron = kit.pbr('debtIron', 'rusty_painted_metal', 2.6, { color: 0xb09080, roughness: .55, metalness: .35 });
  streaks(iron);
  const stud = kit.std('debtStud', { color: 0x6e5346, roughness: .42, metalness: .55, vertexColors: false });
  const tar = kit.std('debtTar', { color: 0x2b241f, roughness: .42, metalness: .1 });
  const coat = kit.std('debtCoat', { color: 0x14110f, roughness: .85 });
  const tin = kit.std('debtTin', { color: 0x9a9488, roughness: .3, metalness: .75 });
  const cotton = kit.std('debtCotton', { color: 0xe4e0d4, roughness: .95, side: T.DoubleSide, emissive: 0x1a1612, vertexColors: false });
  const room = kit.basic('debtRoom', { map: kit.own(roomPicture()), color: new T.Color(1.35, 1.1, .85) });
  const pane = kit.basic('debtPane', { color: new T.Color(0x6a3a14) });

  // ---- the wall ----
  const plates = L.createBatch(kit);
  const studs = [];
  // a plate of one strake, minus the hatch
  const plate = (x0, x1, y0, y1, tint) => {
    const hx0 = HATCH.x - HATCH.w / 2, hx1 = HATCH.x + HATCH.w / 2, hy0 = HATCH.y, hy1 = HATCH.y + HATCH.h;
    if (x1 > hx0 && x0 < hx1 && y1 > hy0 && y0 < hy1) {
      if (x0 < hx0) plate(x0, hx0, y0, y1, tint);
      if (x1 > hx1) plate(hx1, x1, y0, y1, tint);
      const a = Math.max(x0, hx0), b = Math.min(x1, hx1);
      if (y0 < hy0) plate(a, b, y0, hy0, tint);
      if (y1 > hy1) plate(a, b, hy1, y1, tint);
      return;
    }
    // the foot of the whole strake is at `base`; a cut piece keeps its place on the slope
    const base = -1.45 + Math.floor((y0 + y1) / 2 / STRAKE + 1.45 / STRAKE) * STRAKE;
    const mid = (y0 + y1) / 2 - base - STRAKE / 2;
    plates.add(iron, box(x1 - x0 - .012, y1 - y0 + .02, .08), { p: [(x0 + x1) / 2, (y0 + y1) / 2, FRONT - .04 - mid * LIP], r: [-LIP, 0, 0], tint });
  };
  const inHatch = (x, y) => Math.abs(x - HATCH.x) < HATCH.w / 2 + .1 && y > HATCH.y - .12 && y < HATCH.y + HATCH.h + .12;
  const at = (x, y, z) => { if (!inHatch(x, y)) studs.push([x, y, z]); };
  const tints = [0xffffff, 0xd8ccc4, 0xf0e2d6, 0xbcb2ac, 0xe6d0c0];
  for (let j = 0; j < 15; j++) {
    const y0 = -1.45 + j * STRAKE, shift = (j % 2) * 1.6;
    for (let x0 = -28.8 + shift; x0 < 28; x0 += 3.2) {
      plate(x0, x0 + 3.2, y0, y0 + STRAKE, y0 < .2 ? 0x8a8478 : tints[(r() * tints.length) | 0]);
      // the butt strap over the seam, with its two files of rivets
      if (!inHatch(x0, y0 + .57) && Math.abs(x0) < 24) {
        plates.add(iron, box(.17, STRAKE - .09, .05), { p: [x0, y0 + STRAKE / 2 + .02, FRONT + .012], tint: 0xc8bab0 });
        for (let y = y0 + .16; y < y0 + 1.05; y += .17) for (const dx of [-.048, .048]) at(x0 + dx, y, FRONT + .04);
      }
    }
    if (j < 12) for (let x = -19; x < 19; x += .21) {
      at(x + r() * .018, y0 + .085, FRONT + (STRAKE / 2 - .085) * LIP + .002);
      at(x + .1 + r() * .018, y0 + STRAKE - .11, FRONT - (STRAKE / 2 - .11) * LIP + .002);
    }
  }
  // two heavy rubbing strakes run the length of her
  for (const y of [-.02, 5.95]) {
    plates.add(iron, cyl(.11, .11, 56, 10), { p: [0, y, FRONT + .02], r: [0, 0, PI / 2], tint: 0x8a7468 });
  }
  plates.build(ship);
  const dome = kit.own(new T.SphereGeometry(.04, 7, 3, 0, PI * 2, 0, PI / 2).rotateX(PI / 2));
  const rivets = new T.InstancedMesh(dome, stud, studs.length);
  const m = new T.Matrix4();
  studs.forEach((p, i) => rivets.setMatrixAt(i, m.makeTranslation(.../** @type {[number, number, number]} */ (p))));
  rivets.castShadow = rivets.receiveShadow = true;
  rivets.raycast = () => {};
  ship.add(rivets);

  // ---- the hatch, the man in it, the tin he passes out ----
  const hw = HATCH.w / 2, hy = HATCH.y, top = hy + HATCH.h;
  const fit = L.createBatch(kit);
  fit.add(room, new T.PlaneGeometry(HATCH.w + .5, HATCH.h + .4), { p: [HATCH.x, hy + HATCH.h / 2, FRONT - .65], keepUV: true });
  for (const s of [-1, 1]) fit.add(tar, box(.03, HATCH.h, .62), { p: [HATCH.x + s * (hw + .03), hy + HATCH.h / 2, FRONT - .36] });
  for (const [w, h, x, y] of [[HATCH.w + .24, .12, 0, top + .05], [HATCH.w + .34, .14, 0, hy - .05], [.11, HATCH.h + .1, -hw - .06, (hy + top) / 2], [.11, HATCH.h + .1, hw + .06, (hy + top) / 2]]) {
    fit.add(iron, new RoundedBoxGeometry(w, h, .17, 2, .025), { p: [HATCH.x + x, y, FRONT + .05], tint: 0x9a8070 });
  }
  // her door, swung back against the plates on two hinges
  const door = [HATCH.x + hw + .14 + .46, (hy + top) / 2, FRONT + .2];
  fit.add(iron, new RoundedBoxGeometry(HATCH.w, HATCH.h, .07, 2, .02), { p: door, r: [0, -.22, 0], tint: 0xa08878 });
  for (const y of [hy + .25, top - .25]) fit.add(tar, cyl(.035, .035, .2, 8), { p: [HATCH.x + hw + .11, y, FRONT + .12] });
  for (let i = 0; i < 5; i++) for (const x of [-.36, .36]) fit.add(tar, new T.SphereGeometry(.022, 6, 4), { p: [door[0] + x, hy + .18 + i * .29, door[2] + .045 + x * .22] });
  // the man: shoulders and a capped head against the room, leaning out with a tin
  const bust = new T.LatheGeometry([[0, 0], [.25, .02], [.27, .22], [.245, .4], [.17, .5], [.07, .55], [.062, .62], [0, .63]].map(([x, y]) => new T.Vector2(x, y)), 20);
  fit.add(coat, bust, { p: [HATCH.x - .13, hy + .08, FRONT - .3], r: [.22, 0, -.05], s: [1, 1.12, .66] });
  fit.add(coat, new T.SphereGeometry(.118, 18, 14), { p: [HATCH.x - .15, hy + .86, FRONT - .17], s: [.92, 1.08, 1] });
  fit.add(coat, new T.SphereGeometry(.128, 16, 8, 0, PI * 2, 0, PI * .46), { p: [HATCH.x - .15, hy + .9, FRONT - .17] });
  const elbow = [HATCH.x + .18, hy + .3, FRONT - .03], wrist = [HATCH.x + .12, hy + .38, FRONT + .34];
  fit.add(coat, tube([[HATCH.x + .06, hy + .55, FRONT - .26], elbow, wrist], .062, 16, 10), {});
  fit.add(tin, cyl(.068, .068, .15, 20), { p: [wrist[0] - .02, wrist[1] + .06, wrist[2] + .17] });
  for (const y of [-.075, .075]) fit.add(tin, new T.TorusGeometry(.069, .006, 6, 24), { p: [wrist[0] - .02, wrist[1] + .06 + y, wrist[2] + .17], r: [PI / 2, 0, 0] });
  // the lamp on its hook above the door
  fit.add(tar, tube([[HATCH.x - .3, top + .42, FRONT], [HATCH.x - .3, top + .46, FRONT + .28], [HATCH.x - .3, top + .34, FRONT + .34]], .014, 12), {});
  // ---- the hands at the ports ----
  for (const x of PORTS) {
    fit.add(pane, new T.PlaneGeometry(.52, .62), { p: [x, 1.32, FRONT + .045], keepUV: true });
    for (const [w, h, dx, dy] of [[.68, .08, 0, .35], [.68, .08, 0, -.35], [.08, .7, -.3, 0], [.08, .7, .3, 0]]) fit.add(iron, new RoundedBoxGeometry(w, h, .1, 2, .02), { p: [x + dx, 1.32 + dy, FRONT + .07], tint: 0x8a7264 });
    for (const dx of [-.09, .09]) fit.add(tar, cyl(.012, .012, .64, 8), { p: [x + dx, 1.32, FRONT + .1] });
  }
  fit.build(ship);
  if (glove) {
    // fingers up against the glass; the last one holds the tin
    const list = PORTS.flatMap((x, i) => [[x - .14, 1.1 + (i % 3) * .05, FRONT + .08, PI, .2, 0, 1], [x + .13, 1.22 - (i % 2) * .08, FRONT + .08, PI, -.18, 0, -1]]);
    list.push([wrist[0], wrist[1], wrist[2], 0, .1, 1.5, 1]);
    const hands = new T.InstancedMesh(glove, cotton, list.length);
    const q = new T.Quaternion(), e = new T.Euler(0, 0, 0, 'YXZ');
    list.forEach(([x, y, z, turn, roll, tip, side], i) => hands.setMatrixAt(i, m.compose(L.V(x, y, z), q.setFromEuler(e.set(tip, turn, roll)), L.V(side, 1, 1))));
    hands.name = 'debt hands';
    hands.frustumCulled = false;
    hands.raycast = () => {};
    ship.add(hands);
  }

  // ---- a chain hanging from somewhere far above ----
  const link = kit.own(new T.TorusGeometry(.085, .024, 6, 14).scale(1, 1.55, 1));
  const chain = new T.Group();
  chain.position.set(1.55, 13, FRONT + .42);
  const links = new T.InstancedMesh(link, stud, 60);
  for (let i = 0; i < 60; i++) links.setMatrixAt(i, m.makeRotationY(i % 2 ? PI / 2 : 0).setPosition(0, -i * .2, 0));
  links.castShadow = true;
  links.frustumCulled = false;
  links.raycast = () => {};
  chain.add(links);
  ship.add(chain);

  // ---- the bills ----
  const bills = paperStorm(kit, time, r);
  root.add(bills.mesh);

  // ---- the skiff: tarred, clinker-sided, her floor at y 0 ----
  const punt = L.createBatch(kit);
  const outline = [[-.95, 2.05], [.95, 2.05], [1.28, .7], [1.34, -.6], [1.06, -2.1], [.55, -3.05], [0, -3.65], [-.55, -3.05], [-1.06, -2.1], [-1.34, -.6], [-1.28, .7]];
  outline.forEach(([x0, z0], i) => {
    const [x1, z1] = outline[(i + 1) % outline.length];
    const len = Math.hypot(x1 - x0, z1 - z0), turn = Math.atan2(x1 - x0, z1 - z0);
    for (let k = 0; k < 3; k++) {
      punt.add(tar, box(.05 + k * .006, .2, len + .06), { p: [(x0 + x1) / 2 * (.95 + k * .03), -.34 + k * .17, (z0 + z1) / 2 * (.97 + k * .015)], r: [0, turn, 0], tint: k % 2 ? 0xffffff : 0xb8aca0 });
    }
    punt.add('timber', tube([[x0 * 1.02, .14, z0], [x1 * 1.02, .14, z1]], .045, 2, 8), { tint: 0x9a8a78 });
  });
  for (let x = -1.18; x <= 1.19; x += .197) {
    const a = Math.abs(x), z0 = a < .5 ? -3.0 + a * .5 : a < 1.05 ? -2.1 : -.9, z1 = a < 1 ? 2.0 : 1.1;
    punt.add('planks', box(.185, .05, z1 - z0), { p: [x, -.027, (z0 + z1) / 2], tint: r() < .5 ? 0x6e6052 : 0x84725e });
  }
  for (const [z, w] of [[1.55, 2.2], [-2.0, 2.1]]) punt.add('planks', box(w, .05, .26), { p: [0, .2, z], tint: 0x776652 });
  // a box between them, and the lantern on it
  punt.add('planks', box(.34, .44, .34), { p: [.02, .22, .48], r: [0, .3, 0], tint: 0x8a745a });
  const lantern = L.lantern(kit, punt, boat, [.02, .6, .48], { power: 0, distance: 6, size: .9 });
  punt.add('rope', new T.TorusGeometry(.17, .025, 6, 24), { p: [.6, .03, 1.2], r: [PI / 2, 0, 0] });
  punt.build(boat);

  // ---- the landings: port side (bench, teo), starboard (the board), and the radio shack ----
  const stage = (group, x0, x1, z0, z1) => {
    const b = L.createBatch(kit);
    for (let z = z0; z < z1 - .05; z += .23) b.add('planks', box(x1 - x0 - r() * .05, .07, .215), { p: [(x0 + x1) / 2, -.035, z + .11], tint: r() < .5 ? 0x6e6052 : 0x8a7862 });
    for (const x of [x0 + .1, x1 - .1]) {
      b.add('timber', box(.14, .14, z1 - z0), { p: [x, -.14, (z0 + z1) / 2], tint: 0x6a5c4c });
      for (let z = z0 + .15; z < z1; z += 1.6) b.add('timber', cyl(.085, .1, 1.2, 9), { p: [x, -.66, z], tint: 0x8a7c6a });
    }
    b.build(group);
  };
  stage(dock, -2.65, -1.45, -1.7, 1.9);
  stage(dockRight, 3.6, 6.8, -3.6, 2.5);
  stage(dockLong, 2.25, 6.8, -7.4, 2.5);
  const bits = L.createBatch(kit);
  bits.add('planks', box(.62, .46, 1.3), { p: [-1.93, .232, 1.0], tint: 0x7c6a54 });
  bits.add('timber', cyl(.09, .11, 2.6, 10), { p: [-1.85, .4, -2.52], tint: 0x8a7c6a });
  bits.build(dock);
  const shack = L.createBatch(kit);
  stage(hut, -1.5, 1.7, 1.8, 3.05);
  for (let x = -1.45; x < 1.7; x += .16) shack.add(iron, cyl(.085, .085, 2.5, 8), { p: [x, 1.2, 3.0], tint: ((x * 37) % 3) > 1 ? 0x8a7468 : 0xa89488 });
  shack.add('timber', box(3.4, .12, .3), { p: [.1, 2.5, 2.9], tint: 0x7a6a58 });
  shack.build(hut);

  // ---- away from her side: mooring posts with their lamps, piles, the dock sheds far off ----
  const astern = new T.Group();
  root.add(astern);
  const posts = L.createBatch(kit);
  const sodiumGlass = kit.basic('debtSodium', { color: new T.Color(0xff8a20).multiplyScalar(6), vertexColors: false });
  const halo = kit.own(new T.SpriteMaterial({ map: kit.own(glarePicture()), color: 0xff8a28, blending: T.AdditiveBlending, depthWrite: false, opacity: .8 }));
  for (const [x, y, z] of MASTS) {
    for (const [dx, dz, tall] of [[0, 0, y + .5], [.28, .1, y * .55], [.1, -.3, y * .4]]) posts.add('timber', cyl(.11, .15, tall + 1, 9), { p: [x + .2 + dx, (tall - 1) / 2, z + dz], tint: 0x76685a });
    posts.add(tar, tube([[x + .2, y + .5, z], [x + .15, y + .65, z], [x, y + .42, z]], .025, 10), {});
    posts.add(tar, cyl(.05, .2, .12, 12), { p: [x, y + .34, z] });
    const bulb = new T.Mesh(kit.own(new T.SphereGeometry(.11, 12, 9)), sodiumGlass);
    bulb.position.set(x, y + .2, z);
    const glare = new T.Sprite(halo);
    glare.position.copy(bulb.position);
    glare.scale.setScalar(1.7);
    glare.raycast = bulb.raycast = () => {};
    astern.add(bulb, glare);
  }
  for (let i = 0; i < 34; i++) {
    const a = r() * PI * 1.3 - PI * .15, d = 9 + r() * 20, tall = .25 + r() * r() * 1.8;
    posts.add('timber', cyl(.09, .13, tall + 1, 8), { p: [Math.cos(a) * d, (tall - 1) / 2, Math.sin(a) * d], r: [(r() - .5) * .15, 0, (r() - .5) * .15], tint: 0x5e5248 });
  }
  // the warehouses across the basin, a few windows awake
  for (let x = -46; x < 46;) {
    const w = 6 + r() * 8, h = 3 + r() * 6;
    posts.add(coat, box(w - .4, h, 3), { p: [x + w / 2, h / 2 - .5, 38 + r() * 5] });
    for (let k = 0; k < 2; k++) if (r() < .55) posts.add(pane, new T.PlaneGeometry(.55, .75), { p: [x + 1 + r() * (w - 2), .8 + r() * (h - 2), 36.3], r: [0, PI, 0], keepUV: true });
    x += w;
  }
  posts.build(astern, { shadows: false });

  // ---- water and rain at the skiff's height ----
  const low = kit.quality === 'low';
  const mirror = L.createMirror(kit, WL, low ? 384 : 512, low ? 216 : 288);
  const lampSet = L.lampUniforms([
    ...MASTS.map(([x, y, z]) => ({ p: [x, y + .2, z], color: 0xff8a28, power: 46 })),
    { p: [HATCH.x - .3, top + .25, FRONT + .5], color: 0xffa040, power: 16 },
    { p: [-9, 3, -6.4], color: 0xff8a28, power: 40 }, { p: [-3, 3.5, -7.4], color: 0xff8a28, power: 18 },
    { p: [.02, .6, .48], color: 0xffb066, power: 3 },
  ]);
  const water = L.createWater(kit, { y: WL, time, lamps: lampSet, mirror, fog: set.fog, swell: 1.3 });
  const rain = L.createRain(kit, { time, lamps: lampSet, count: low ? 2200 : 3400, area: 18, floor: WL, dry: DRY.debtship });
  root.add(water, rain);
  deck.add(root);

  // ---- three lamps, always in the set ----
  // the sodium far off to port, low to the plates: every lap, strap and rivet throws a line
  const sodium = new T.SpotLight(0xff8a28, 0, 48, .62, .8, 1.25);
  sodium.position.set(-13, 5.5, -5.9);
  sodium.target.position.set(3, 2.2, -8.3);
  sodium.castShadow = true;
  sodium.shadow.mapSize.set(2048, 1024);
  sodium.shadow.camera.near = 1;
  sodium.shadow.camera.far = 34;
  sodium.shadow.bias = -.0004;
  sodium.shadow.normalBias = .015;
  const hatch = new T.PointLight(0xffa040, 0, 11, 2);
  hatch.position.set(HATCH.x - .3, top + .25, FRONT + .5);
  lantern.light.intensity = 0;
  deck.add(sodium, sodium.target, hatch, lantern.light);

  // ---- switching ----
  const undo = [];
  const keep = new Set([root, sodium, sodium.target, hatch, lantern.light]);
  const hasLight = o => { let found = false; o.traverse(c => { if (c.isLight) found = true; }); return found; };
  const hide = o => {
    if (o.isLight) return;
    if (hasLight(o)) { o.children.forEach(hide); return; }
    if (!o.visible) return;
    o.visible = false;
    undo.push(() => { o.visible = true; });
  };
  const put = (vector, x, y, z) => {
    const was = vector.clone();
    vector.set(x, y, z);
    undo.push(() => vector.copy(was));
  };
  const swap = (list, next) => {
    const was = [...list];
    list.splice(0, list.length, ...next);
    undo.push(() => list.splice(0, list.length, ...was));
  };
  const anchor = (name, p, yaw = 0) => {
    const was = set.anchors[name];
    set.anchors[name] = { p, yaw };
    undo.push(() => { if (was) set.anchors[name] = was; else delete set.anchors[name]; });
  };
  let there = false, gone = false;

  function enter(list, node) {
    there = true;
    gone = node.id === 'ferry-spoon';   // she has left the quay for the pay office window
    const radio = list.some(line => /^TALK SWITCH/.test(line)) || gone;
    // the Quince, her orchard and her city go; what the story has written stays
    for (const child of deck.children) {
      if (keep.has(child) || written.has(child) || child.name === 'sky') continue;
      if (child === shore) { for (const o of shore.children) if (!ashore.includes(o)) hide(o); continue; }
      if (radio && fixtures.has(child)) continue;
      hide(child);
    }
    // the deck's own lamps leave with her; their count stays the same
    for (const child of deck.children) {
      if (keep.has(child)) continue;
      child.traverse(o => {
        if (o.isPointLight || o.isSpotLight) put(o.position, o.position.x, o.position.y - 400, o.position.z);
      });
    }
    shore.position.set(0, 0, 0); // we float: the board does not sink with the tide (water() sets it again next shot)
    swap(set.mirrors, [mirror]);
    swap(set.hide, [water, rain]);

    // the story's things move from the Quince to the hull
    for (const g of written) {
      if (!g.visible || !g.getObjectByName('gloves')) continue;
      if (node.id === 'ferry-nine') { g.visible = false; }          // the old flat hull alongside
      if (node.id === 'ferry-hatch') put(g.position, HATCH.x - .95, HATCH.y + .02, FRONT + .25 + 1.85); // linen up out of the hatch
    }
    if (!gone) {
      anchor('window', [PORTS[2], 1.32, FRONT + .1]);
      anchor('hatch', [HATCH.x, HATCH.y + .55, FRONT + .2]);
      anchor('keeper', [HATCH.x - .1, HATCH.y + .75, FRONT]);
      anchor('hull', [0, 2.2, FRONT]);
    }

    root.visible = true;
    ship.visible = !gone;
    boat.visible = true;
    hut.visible = radio;
    dockLong.visible = node.id === 'ferry-margin';
    dockRight.visible = !dockLong.visible;
    sodium.intensity = gone ? 0 : 420;
    sodium.shadow.autoUpdate = !gone;
    lantern.light.intensity = 3.2;
  }

  function leave() {
    while (undo.length) undo.pop()();
    there = false;
    root.visible = false;
    sodium.intensity = hatch.intensity = lantern.light.intensity = 0;
    sodium.shadow.autoUpdate = false;
  }
  sodium.shadow.needsUpdate = true;
  sodium.shadow.autoUpdate = false;

  // the radio, its shelf and horn stand on the Quince's saloon front: the shack behind them keeps them
  const fixtures = new Set(deck.children.filter(o => {
    if (written.has(o) || o === root || o === shore) return false;
    const b = new T.Box3().setFromObject(o);
    return !b.isEmpty() && b.min.z > 2.4 && b.max.z < 2.95 && b.max.x - b.min.x < 2.4;
  }));

  const write = set.write, tick = set.tick;
  set.write = function (list, node) {
    leave();
    write.call(this, list, node);
    if (PLACE.test(node?.place ?? '')) enter(list, node);
  };
  set.tick = (t, dt, camera) => {
    tick?.(t, dt, camera);
    if (!there) return;
    chain.rotation.set(.004 * Math.sin(t * .7), 0, .007 * Math.sin(t * .53));
    // the hatch lamp swings on its hook
    hatch.position.x = HATCH.x - .3 + .16 * Math.sin(t * 1.25);
    hatch.intensity = gone ? 0 : 11 * (1 + .05 * Math.sin(t * 8.3));
    lantern.light.intensity = 3.2 * (1 + .04 * Math.sin(t * 9.1) + .025 * Math.sin(t * 23));
  };
  return set;
}

// Rust weeping under every lap and a dark weedy foot at the waterline, worked out in world metres.
function streaks(material) {
  material.onBeforeCompile = shader => {
    shader.vertexShader = 'varying vec3 debtAt;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\ndebtAt = (modelMatrix * vec4(transformed, 1.)).xyz;');
    shader.fragmentShader = `varying vec3 debtAt;
      float debtHash(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
      float debtNoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
        return mix(mix(debtHash(i), debtHash(i + vec2(1., 0.)), f.x), mix(debtHash(i + vec2(0., 1.)), debtHash(i + 1.), f.x), f.y); }\n` +
      shader.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
        float under = fract((debtAt.y + 1.45) / ${STRAKE.toFixed(2)});       // 1 just below the next lap
        float run = smoothstep(.52, .86, debtNoise(vec2(debtAt.x * 8., debtAt.y * .45))) * smoothstep(.05, 1., under);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.14, .045, .012), run * .75);
        diffuseColor.rgb *= .68 + .55 * debtNoise(debtAt.xy * vec2(.55, .9)) + .12 * debtNoise(debtAt.xy * 9.);
        float wet = smoothstep(.34, -.02, debtAt.y + .16 * debtNoise(vec2(debtAt.x * 2.3, 1.)));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.006, .012, .008), wet * .85);`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor *= mix(1., .25, wet);');
  };
  material.customProgramCacheKey = () => 'debtIron';
}

function glarePicture() {
  return L.canvasTexture(128, 128, g => {
    const glow = g.createRadialGradient(64, 64, 2, 64, 64, 64);
    glow.addColorStop(0, '#fff'); glow.addColorStop(.09, '#aaa'); glow.addColorStop(.25, '#333'); glow.addColorStop(1, '#000');
    g.fillStyle = glow; g.fillRect(0, 0, 128, 128);
  });
}

// The room behind the hatch: a lamp high on the left, shelves and a bunk in its light.
function roomPicture() {
  return L.canvasTexture(256, 384, g => {
    g.fillStyle = '#2a1405'; g.fillRect(0, 0, 256, 384);
    const glow = g.createRadialGradient(70, 90, 6, 70, 90, 300);
    glow.addColorStop(0, '#ffdc9a'); glow.addColorStop(.12, '#e8933c'); glow.addColorStop(.45, '#8a4614'); glow.addColorStop(1, '#1c0c03');
    g.fillStyle = glow; g.fillRect(0, 0, 256, 384);
    g.fillStyle = 'rgba(20,9,2,.7)';
    for (const [x, y, w, h] of [[120, 120, 136, 9], [134, 200, 122, 9], [150, 96, 22, 24], [190, 90, 30, 30], [160, 172, 46, 28], [0, 300, 256, 14], [232, 0, 12, 384], [20, 0, 6, 70]]) g.fillRect(x, y, w, h);
  });
}

// One printed demand: heading, ruled lines, a red stamp.
function billPicture() {
  return L.canvasTexture(128, 172, g => {
    g.fillStyle = '#e9e4d6'; g.fillRect(0, 0, 128, 172);
    g.fillStyle = '#1d1a16'; g.textAlign = 'center';
    g.font = '900 22px Georgia, serif'; g.fillText('ARREARS', 64, 28);
    g.fillRect(12, 36, 104, 3);
    g.font = '700 11px Georgia, serif'; g.fillText('FINAL NOTICE', 64, 53);
    for (let i = 0; i < 9; i++) g.fillRect(14, 66 + i * 9, i % 4 === 3 ? 60 : 100, 2);
    g.strokeStyle = g.fillStyle = 'rgba(160,30,22,.85)'; g.lineWidth = 4;
    g.save(); g.translate(72, 144); g.rotate(-.16); g.strokeRect(-40, -14, 80, 28); g.font = '900 18px sans-serif'; g.fillText('OWING', 0, 7); g.restore();
  });
}

// Three kinds of the same sheet, all moved on the card: falling and tumbling (thickest round the
// hatch), rocking on the water (thickest against her), and pasted wet to the plates.
function paperStorm(kit, time, r) {
  const FALL = 380, FLOAT = 420, STUCK = 46, AIR = 260, CARPET = 1100, COUNT = FALL + FLOAT + STUCK + AIR + CARPET, SPAN = 11.5;
  const geometry = kit.own(new T.PlaneGeometry(.24, .32, 1, 3));
  const p = geometry.attributes.position;
  for (let i = 0; i < p.count; i++) p.setZ(i, .022 * Math.sin((p.getY(i) / .32 + .5) * PI) - .012); // a soft curl
  geometry.computeVertexNormals();
  const where = new Float32Array(COUNT * 4), how = new Float32Array(COUNT * 4);
  const gauss = () => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * PI * r());
  let n = 0;
  const add = (x, y, z, kind, speed, turn, tone) => {
    where.set([x, y, z, kind], n * 4);
    how.set([r() * 6.283, speed, turn, tone], n * 4);
    n++;
  };
  for (let i = 0; i < FALL; i++) {
    const near = i < 24; // a few cross close to the lens
    const x = near ? -2.6 + r() * 5 : HATCH.x - 1.6 + gauss() * (i % 3 ? 2.6 : 6.5);
    const z = near ? -2.5 + r() * 4 : FRONT + .2 + r() * r() * 4.2;
    add(x, r() * SPAN, z, 0, .32 + r() * .5, r() * 6.283, .8 + r() * .2);
  }
  // none inside the skiff or on the landings
  const aboard = (x, z) => Math.abs(x) < 1.5 && z > -3.6 && z < 2.2 || x < -1.4 && x > -2.8 && z > -1.9 && z < 2.1 || x > 2.2 && x < 7 && z > -3.7 && z < 2.6;
  while (n < FALL + FLOAT) {
    const against = r() < .62;
    const x = against ? HATCH.x - 2.5 + gauss() * 4.5 : -9 + r() * 18;
    const z = against ? FRONT + .14 + Math.abs(gauss()) * .7 : FRONT + .2 + r() * r() * 10;
    if (aboard(x, z)) continue;
    add(x, WL + .006 + r() * (against ? .05 : .012), z, 1, 0, r() * 6.283, .45 + r() * .35);
  }
  for (let i = 0; i < STUCK; i++) {
    const x = HATCH.x + gauss() * 4, y = .1 + r() * r() * 4;
    add(Math.abs(x - HATCH.x) < 1.6 && y < 2.4 ? x - 2.6 : x, y, FRONT + .05 + r() * .02, 2, 0, (r() - .5) * 1.4, .55 + r() * .4);
  }
  // the same all round: sheets still coming down far from her, and the basin carpeted with them
  for (let i = 0; i < AIR; i++) {
    const a = r() * PI * 2, d = 2.5 + r() * r() * 15;
    add(Math.cos(a) * d, r() * SPAN, Math.max(FRONT + .4, Math.sin(a) * d), 0, .3 + r() * .5, r() * 6.283, .7 + r() * .3);
  }
  while (n < COUNT) {
    const a = r() * PI * 2, d = 1.6 + r() * r() * 26 + r() * 3;
    const x = Math.cos(a) * d, z = Math.sin(a) * d;
    if (z < FRONT + .2 || aboard(x, z)) continue;
    add(x, WL + .006 + r() * .014, z, 1, 0, r() * 6.283, .4 + r() * .4);
  }
  geometry.setAttribute('billAt', new T.InstancedBufferAttribute(where, 4));
  geometry.setAttribute('billHow', new T.InstancedBufferAttribute(how, 4));
  const material = kit.own(new T.MeshStandardMaterial({ name: 'debtBill', map: kit.own(billPicture()), roughness: .8, side: T.DoubleSide, emissive: 0x9a9080, emissiveIntensity: .11 }));
  material.emissiveMap = material.map;
  material.onBeforeCompile = shader => {
    shader.uniforms.billTime = time;
    shader.uniforms.billMasts = { value: MASTS.map(([x, y, z]) => new T.Vector3(x, y, z)) };
    shader.vertexShader = `attribute vec4 billAt, billHow; uniform float billTime; uniform vec3 billMasts[3]; varying float billTone, billWarm;
      mat3 billX(float a){ float c = cos(a), s = sin(a); return mat3(1.,0.,0., 0.,c,s, 0.,-s,c); }
      mat3 billY(float a){ float c = cos(a), s = sin(a); return mat3(c,0.,-s, 0.,1.,0., s,0.,c); }
      mat3 billZ(float a){ float c = cos(a), s = sin(a); return mat3(c,s,0., -s,c,0., 0.,0.,1.); }\n` +
      shader.vertexShader
        .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
          float billPhase = billHow.x, t = billTime;
          vec3 billPos = billAt.xyz;
          billTone = billHow.w;
          mat3 billR;
          if (billAt.w < .5) {
            billPos.y = ${WL.toFixed(2)} + mod(billAt.y - t * billHow.y, ${SPAN.toFixed(1)});
            // it slips from side to side as it tumbles
            float swing = sin(t * (1.1 + billHow.y) + billPhase);
            billPos.x += .3 * swing + .12 * sin(t * .37 + billPhase * 3.);
            billPos.z += .14 * cos(t * .9 + billPhase);
            billR = billY(billHow.z + t * .35) * billX(billPhase + t * (billHow.y * 2.6)) * billZ(.5 * swing);
          } else if (billAt.w < 1.5) {
            // the swell under it: a slow lift and a tilt, running across the water
            float wave = t * 1.25 + billPos.x * 1.7 + billPos.z * 1.1;
            billPos.y += .018 * sin(wave) + .008 * sin(wave * 2.3 + billPhase);
            billPos.x += .05 * sin(t * .21 + billPhase);
            billPos.z += .035 * cos(t * .17 + billPhase);
            billR = billY(billHow.z + .12 * sin(t * .13 + billPhase)) * billX(-1.5708 + .09 * cos(wave)) * billY(.09 * sin(wave * .8 + billPhase));
          } else {
            billR = billZ(billHow.z) * billX(.05 * sin(t * 2.1 + billPhase));
          }
          objectNormal = billR * objectNormal;`)
        .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed = billR * transformed + billPos;\n' +
          'billWarm = 0.; for (int i = 0; i < 3; i++) { vec3 d = billMasts[i] - billPos; billWarm += 9. / (9. + dot(d, d)); }');
    shader.fragmentShader = 'varying float billTone, billWarm;\n' + shader.fragmentShader
      .replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb *= billTone;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance = totalEmissiveRadiance * billTone * billTone + diffuseColor.rgb * vec3(1., .4, .07) * billWarm * .55;');
  };
  material.customProgramCacheKey = () => 'debtBill';
  const mesh = new T.InstancedMesh(geometry, material, COUNT);
  mesh.name = 'debt bills';
  mesh.frustumCulled = false;
  mesh.receiveShadow = false;
  mesh.raycast = () => {};
  return { mesh };
}
