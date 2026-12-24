// Out on the flooded bay, where Sil is when she is on the line from the tower: black water, her in a skiff that
// rocks under her, and behind her the hospital with its stairs coming up out of the flood and people going up
// them, the ward carried on stretchers. view() is the camera for each thing she talks about (shots.js TELLS):
// the thing itself, then her face with it still behind her. She stands at the origin; the hospital is at -Z.
import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import * as L from './lib.js';
import { createCity } from './city.js';
import { createCrowd } from './crowd.js';
import { skiff } from './heights.js';

const { box, cyl, tube, rng } = L;
const PI = Math.PI;
const FLOOR = .08; // the skiff's boards, above the water
// the flight runs along the hospital's face, left to right and up, out of the water
const X0 = -6.6, RUN = .44, RISE = .2, STEPS = 25, Z = -8.4;
const TOP = STEPS * RISE - .4;
const stepY = x => Math.min(TOP, Math.max(-.4, Math.floor((x - X0) / RUN + 1) * RISE - .4));

export default async function bay(kit) {
  L.commonMaterials(kit);
  kit.pbr('hull', 'weathered_brown_planks', .9, { color: 0xb0a898, roughness: .6, side: T.DoubleSide });
  kit.std('sheet', { color: 0xd9d6cc, roughness: .9, emissive: 0x1c1b18 });
  kit.std('blanket', { color: 0x8a3a30, roughness: .95, emissive: 0x160806 });
  kit.std('skin', { color: 0xb98a6c, roughness: .75, emissive: 0x1a0f0a });
  kit.std('cross', { color: 0xd8231a, roughness: .5, emissive: 0xc01a10, emissiveIntensity: 1.6 });
  const models = await kit.models(['vintage_suitcase', 'wicker_basket_01']);
  const group = new T.Group();
  group.name = 'Flooded bay';
  const batch = L.createBatch(kit);
  const r = rng(57);
  const time = { value: 0 };
  const fog = new T.FogExp2(0x101b28, .014);
  const mirror = L.createMirror(kit, 0, 512, 288);

  // ---------- the skiff she stands in ----------
  const boat = new T.Group(), boatBatch = L.createBatch(kit);
  skiff(boatBatch, rng(12), new T.Matrix4().makeScale(1.2, 1.15, 1.2).setPosition(.2, .17, 0), 0x8a6a58);
  const boatLamp = L.lantern(kit, boatBatch, boat, [1.25, .78, .12], { power: 5, distance: 6, size: .8 });
  boatBatch.add('iron', cyl(.02, .025, .55, 8), { p: [1.25, .36, .12] });
  boatBatch.build(boat);
  group.add(boat);

  // ---------- the hospital: stairs out of the water, its face with the wards lit, the red cross ----------
  for (let i = 0; i < STEPS; i++) {
    const x = X0 + (i + .5) * RUN, y = (i + 1) * RISE - .4;
    batch.add('stone', box(RUN, y + .8, 1.5), { p: [x, (y - .8) / 2, Z], tint: 0x8a867c });
    batch.add('stone', box(RUN + .07, .07, 1.62), { p: [x - .02, y, Z + .02], tint: 0xe4ded0 });
  }
  const topX = X0 + STEPS * RUN;
  batch.add('stone', box(3.6, TOP + .8, 1.5), { p: [topX + 1.8, (TOP - .8) / 2, Z], tint: 0x8a867c });
  batch.add('stone', box(3.6, .07, 1.62), { p: [topX + 1.8, TOP, Z + .02], tint: 0xe4ded0 });
  // the rail on the water side
  for (let x = X0 + .2; x < topX + 3.6; x += 1.1) batch.add('iron', cyl(.025, .025, .9, 7), { p: [x, stepY(x) + .45, Z + .76] });
  batch.add('iron', tube([[X0 + .2, stepY(X0 + .2) + .9, Z + .76], [topX, TOP + .92, Z + .76], [topX + 3.5, TOP + .92, Z + .76]], .032, 40));
  const wall = Z - 1.2;
  batch.add('brick', box(22, 11, .5), { p: [1, 4.5, wall - .25], tint: 0x9a8a80 });
  for (const y of [2.7, 5.5, 8.3]) batch.add('stone', box(22, .16, .3), { p: [1, y, wall + .1] });
  for (let x = -9; x <= 11; x += 2.5) batch.add('stone', box(.34, 11, .26), { p: [x, 4.5, wall + .1], tint: 0x8a847a });
  for (let row = 0; row < 3; row++) for (let i = 0; i < 8; i++) {
    const x = -7.75 + i * 2.5, y = 1.55 + row * 2.8;
    if (y < stepY(x) + 2.2 && x > X0 - .4) continue; // no window where the flight climbs past
    const lit = r() < .62;
    batch.add(lit ? 'glassLit' : 'glassDark', new T.PlaneGeometry(.9, 1.35), { p: [x, y, wall + .02], tint: lit ? 0x8c8478 : 0xffffff });
    for (const [w, h, dx, dy] of [[1.06, .09, 0, .72], [1.14, .12, 0, -.73], [.08, 1.45, -.49, 0], [.08, 1.45, .49, 0], [.05, 1.35, 0, 0], [.9, .05, 0, .12]]) {
      batch.add('timber', box(w, h, .1), { p: [x + dx, y + dy, wall + .07] });
    }
  }
  // the door they are all making for
  const door = topX + 1.7;
  batch.add('glassLit', new T.PlaneGeometry(1.5, 2.4), { p: [door, TOP + 1.2, wall + .04], tint: 0xfff0d0 });
  for (const dx of [-.82, 0, .82]) batch.add('timber', box(.1, 2.5, .12), { p: [door + dx, TOP + 1.25, wall + .1] });
  batch.add('timber', box(1.74, .14, .14), { p: [door, TOP + 2.5, wall + .1] });
  batch.add('sheet', box(1.05, 1.05, .12), { p: [door, TOP + 3.4, wall + .3] });
  batch.add('cross', box(.78, .24, .06), { p: [door, TOP + 3.4, wall + .38] });
  batch.add('cross', box(.24, .78, .06), { p: [door, TOP + 3.4, wall + .38] });

  const lampBatch = L.createBatch(kit);
  const lamps = [boatLamp];
  for (const [x, power] of [[X0 + 1.6, 34], [X0 + 6, 34], [topX + .2, 40]]) {
    const y = stepY(x);
    lampBatch.add('iron', cyl(.05, .07, 2.7, 9), { p: [x, y + 1.35, Z - .6] });
    lampBatch.add('iron', tube([[x, y + 2.65, Z - .6], [x, y + 2.85, Z - .3], [x, y + 2.75, Z + .1]], .022, 10));
    lamps.push(L.lantern(kit, lampBatch, group, [x, y + 2.55, Z + .1], { power, distance: 9, size: 1.1 }));
  }
  lampBatch.build(group);

  // the sea chart she lost, floating just under her hand's reach: paper, coast and depth lines, no words
  const sea = kit.own(L.canvasTexture(512, 360, (g, W, H) => {
    g.fillStyle = '#cfc4a4'; g.fillRect(0, 0, W, H);
    g.strokeStyle = 'rgba(70,90,110,.45)'; g.lineWidth = 2;
    for (let x = 40; x < W; x += 72) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); }
    for (let y = 40; y < H; y += 72) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
    g.fillStyle = '#8f7f55'; g.strokeStyle = '#3c3526'; g.lineWidth = 4;
    g.beginPath(); g.moveTo(0, 0); g.lineTo(190, 0); g.bezierCurveTo(150, 80, 230, 130, 140, 190); g.bezierCurveTo(90, 230, 120, 300, 40, H); g.lineTo(0, H); g.fill(); g.stroke();
    g.setLineDash([12, 10]); g.strokeStyle = '#9a2a1c'; g.lineWidth = 5;
    g.beginPath(); g.moveTo(180, 320); g.bezierCurveTo(260, 200, 330, 270, 470, 70); g.stroke(); g.setLineDash([]);
    for (let i = 0; i < 60; i++) { g.fillStyle = '#4a4636'; g.fillRect(180 + (i * 97) % 310, 20 + (i * 53) % 320, 5, 5); }
    g.strokeStyle = '#3c3526'; g.lineWidth = 3; g.beginPath(); g.arc(420, 290, 40, 0, 7); g.moveTo(420, 240); g.lineTo(420, 340); g.moveTo(370, 290); g.lineTo(470, 290); g.stroke();
  }));
  const chart = new T.Mesh(kit.own(new T.PlaneGeometry(1.15, .8).rotateX(-PI / 2)),
    kit.own(new T.MeshStandardMaterial({ name: 'seachart', map: sea, roughness: .35, emissive: 0x23201a, transparent: true, opacity: .93 })));
  chart.position.set(-.55, .012, 1.35);
  chart.rotation.y = .4;
  chart.raycast = () => {};
  group.add(chart);

  batch.build(group);
  createCity(kit, group, { waterY: -.3, seed: 41, fog, time, ferries: [[2, -.3]],
    arcs: [[0, 48, 110, PI, 3], [46, 2, 80, -PI / 2, 2], [-46, 2, 80, PI / 2, 2]] });

  // ---------- the people going up: walkers, and three of the ward on stretchers between two bearers ----------
  const LONG = topX + 1.2 - X0, SPEED = .24;
  const TEAMS = [.6, 5.1, 9.4], SINGLES = [3.2, 4, 7.7, 8.5, 11.9, 12.7];
  const along = (s, t) => (s + t * SPEED) % (LONG + .6);
  const teamX = (k, t) => X0 + along(TEAMS[k], t);
  const BEARERS = TEAMS.length * 2, APART = 1.7;
  const crowd = await createCrowd(kit, group, {
    count: BEARERS + SINGLES.length, models,
    path(i, t) {
      const bearer = i < BEARERS;
      const x = bearer ? teamX(i >> 1, t) + (i % 2) * APART : X0 + along(SINGLES[i - BEARERS], t);
      return [x, stepY(x), bearer ? Z + .2 : Z - .38, PI / 2];
    },
  });
  const stretchers = TEAMS.map((_, k) => {
    const g = new T.Group(), b = L.createBatch(kit);
    for (const z of [-.25, .25]) b.add('timber', cyl(.022, .022, 2.05, 7), { p: [0, 0, z], r: [0, 0, PI / 2] });
    b.add('sheet', box(1.6, .06, .52), { p: [0, .02, 0] });
    b.add('blanket', new RoundedBoxGeometry(1.0, .24, .48, 3, .11), { p: [-.22, .17, 0] });
    b.add('sheet', new RoundedBoxGeometry(.14, .25, .49, 2, .06), { p: [.3, .17, 0] });
    b.add('sheet', new RoundedBoxGeometry(.34, .11, .4, 3, .05), { p: [.6, .1, 0] });
    b.add('skin', new T.SphereGeometry(.125, 18, 14), { p: [.56, .24, 0] });
    b.add('tar', new T.SphereGeometry(.128, 18, 10, 0, PI * 2, 0, PI * .42), { p: [.585, .25, 0], r: [0, 0, -.7] });
    b.build(g);
    g.name = 'stretcher ' + k;
    group.add(g);
    return g;
  });
  const carry = t => stretchers.forEach((g, k) => {
    const x = teamX(k, t), back = stepY(x), front = stepY(x + APART);
    g.position.set(x + APART / 2, (back + front) / 2 + .98, Z + .2);
    g.rotation.z = Math.atan2(front - back, APART) * .8;
  });
  carry(0);

  const moon = new T.DirectionalLight(0x93aecb, 1.1);
  moon.position.set(-4, 9, 6);
  group.add(moon, new T.HemisphereLight(0x50627a, 0x161210, 1.1));
  const lampSet = L.lampUniforms(lamps);
  const water = L.createWater(kit, { y: 0, size: 400, time, lamps: lampSet, mirror, fog, swell: 1.35 });
  const rain = L.createRain(kit, { time, lamps: lampSet, count: 2200, area: 18, height: 10, floor: 0 });
  group.add(water, rain, L.createSky(kit));

  // she rides the boat: up, down and over with it
  const rock = t => {
    const bob = .03 * Math.sin(t * 1.35) + .012 * Math.sin(t * 2.3), roll = .055 * Math.sin(t * 1.05), pitch = .022 * Math.sin(t * .8);
    boat.position.y = bob;
    boat.rotation.set(roll, 0, pitch);
    chart.position.y = .012 + .006 * Math.sin(t * 1.9);
    const sil = group.parent?.children.find(o => o.name === 'sil');
    if (sil) { sil.position.y = FLOOR + bob; sil.rotation.x = roll * .6; sil.rotation.z = pitch * .6; }
  };

  // ---------- the cameras: [from, to, looked at, lens], and which way she is turned ----------
  const view = (from, to, at, fov, extra) => ({ from: { p: from, at }, to: { p: to, at }, fov, secs: 7, hold: true, ...extra });
  const VIEWS = {
    // her and the boat on the black water, the far city behind
    boat: view([-2.6, 1.05, -4.6], [-2.35, 1.02, -4.2], [.15, .85, 0], 27, { turn: { sil: -2.2 } }),
    // the stairs from the boat: she is behind the lens
    stairs: view([.2, 1.5, 3.2], [.3, 1.55, 2.6], [.1, 2.1, Z], 30, { hide: ['sil'] }),
    // the chart under the water, beside the boat
    water: view([-1.6, 1.9, 3.7], [-1.5, 1.75, 3.45], [-.35, .1, .9], 30, { hide: ['sil'] }),
    // the whole bay, as she says it
    window: view([-3.4, 1.7, -6], [-3.1, 1.65, -5.5], [.4, .8, 0], 30, { turn: { sil: -2.3 } }),
    face: view([-.85, 1.48, -2.45], [-.78, 1.48, -2.25], [-.05, 1.52, 0], 24, { face: true, turn: { sil: -2.55 } }),
    faceStairs: view([-.45, 1.32, 2.5], [-.4, 1.33, 2.3], [.05, 1.57, 0], 25, { face: true, turn: { sil: .42 } }),
  };

  return {
    group, fog, time, practicals: lamps,
    background: new T.Color(0x101b28),
    exposure: 1.2,
    envIntensity: .5,
    envAt: [0, 1.6, 1],
    rig: { key: .8, rim: .7, look: 1.6 },
    mirrors: [mirror],
    hide: [water, rain],
    /** the hand-set picture for one of the script's shots (camera.js take), or none */
    view(beat) {
      if (!beat) return null;
      if (beat.on === 'sil') return beat.behind === 'stairs' ? VIEWS.faceStairs : VIEWS.face;
      return VIEWS[beat.on] ?? null;
    },
    tick(t) {
      crowd.update(t);
      carry(t);
      rock(t);
    },
    anchors: {
      sil: { p: [-.05, FLOOR, 0], yaw: -2.55 },
      // where she looks: at Mara (the lens), up at the stairs, down at the water
      mara: { p: [-.8, 1.5, -2.4], yaw: 0 },
      stairs: { p: [2.6, 2.6, .9], yaw: 0 },
      water: { p: [-1.6, 0, 1], yaw: 0 },
      boat: { p: [1.2, .5, 0], yaw: 0 },
    },
    walk: { floorY: FLOOR, polygon: [[-1, -.4], [1, -.4], [1, .4], [-1, .4]], blocks: [] },
  };
}
