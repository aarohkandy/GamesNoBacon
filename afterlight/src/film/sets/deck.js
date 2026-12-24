// Quince foredeck at her mooring. Bow points -Z, the wheelhouse front is behind at +Z,
// the harbor opens to port and ahead, a quay with its lamp lies to starboard.
import * as T from 'three';
import * as L from './lib.js';
import { createCity } from './city.js';
import { buildFerry, ferryMaterials, FERRY_MODELS } from './ferry.js';
import { sack, mug, mist } from './quay.js';
import { aboard } from './aboard.js';
import { orchardAfloat, TREE_BLOCKS } from './parts/orchard.js';
import { debtShip } from './parts/debtship.js';

const { box, cyl, tube, rod, rng } = L;
const PI = Math.PI;
const WATER = -1.4;

export default async function deck(kit) {
  L.commonMaterials(kit);
  ferryMaterials(kit);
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

  // The saloon front: a lifebelt under one window, a coil on its peg under the other, and the
  // weather on the plaster: rust below each bolt and a foot that never dries.
  batch.add('whitePaint', new T.TorusGeometry(.27, .065, 10, 36), { p: [1.19, .6, 2.83] });
  for (let i = 0; i < 4; i++) batch.add('redPaint', new T.TorusGeometry(.27, .07, 10, 8, .36), { p: [1.19, .6, 2.83], r: [0, 0, i * PI / 2 + .6] });
  batch.add('iron', box(.05, .05, .14), { p: [-1.18, .93, 2.85] });
  for (let i = 0; i < 6; i++) batch.add('rope', new T.TorusGeometry(.19 + r() * .045, .016, 6, 30), { p: [-1.18 + (r() - .5) * .04, .7 + (r() - .5) * .04, 2.87 - i * .012], r: [0, 0, r() * PI], s: [.9, 1.1, 1] });
  batch.build(group);
  group.add(weather(kit, r));
  L.blockers(kit, group, [[3.7, 2.4, 9.6, 0, 1.2, 7.3], [2.7, 1.9, 2.5, 0, 3.4, 4.2]]);
  shoreBatch.build(shore);
  const things = await aboard(kit, group, shore, { water: WATER, batched: (name, fn) => group.children.filter(o => o.name === name).forEach(fn) });
  createCity(kit, shore, {
    waterY: WATER, seed: 9, fog, time, smoke: [3, -.27], ferries: [[3, -.3], [2, .1]],
    arcs: [[-58, -20, 120, PI / 2, 3], [-8, -82, 110, 0, 3], [44, -24, 80, -PI / 2, 2], [-6, 70, 110, PI, 2],
      [-60, -76, 45, PI / 4, 2], [46, -74, 50, -PI / 4, 2], [46, 52, 45, -3 * PI / 4, 2], [-55, 55, 45, 3 * PI / 4, 1]],
  });

  const moon = new T.DirectionalLight(0x93aecb, .5);
  moon.position.set(-6, 11, -2);
  group.add(moon, new T.HemisphereLight(0x45586e, 0x161210, .1));
  const orchard = orchardAfloat(kit, group, models, rng(63));
  // Warm spill from the wheelhouse lamp keys both faces and throws soft shadows.
  const key = L.createSpotKey({ intensity: 9, distance: 12, angle: 1 });
  key.position.set(.5, 3.2, 2.7);
  key.target.position.set(-.3, .5, -.6);
  group.add(key, key.target);
  const fill = new T.PointLight(0x6a86a8, 1.5, 9, 2);
  fill.position.set(-3.6, 1.8, -2.6);
  group.add(fill);

  const lampSet = L.lampUniforms([...practicals, ...orchard.points, { p: [-20, 3, -55], power: 14 }, { p: [-40, 4, -5], power: 14 }]);
  const haze = mist(kit, { time, lamps: lampSet, fog, y: WATER, rects: [[-34, -3.4, -40, 12], [-3.4, 24, -40, -10]] });
  const water = L.createWater(kit, { y: WATER, time, lamps: lampSet, mirror: seaMirror, fog, swell: 1.25 });
  const rain = L.createRain(kit, { time, lamps: lampSet, count: kit.quality === 'high' ? 4800 : 3200, area: 20, dry: [-1.9, -1, 2.55, 1.9, 2.4, 14.5] });
  const splashes = L.createSplashes(kit, { time, lamps: lampSet, rect: [-2.1, 2.1, -2.6, 2.4, .006], count: 130 });
  group.add(water, rain, splashes, haze, L.createSky(kit));

  // at Dock Nine the same deck lies under the debt ship: one sodium hatch, and every other lamp low
  const debt = debtShip(kit, group, WATER, rng(29));
  const dimmed = [[moon, .12], [fill, 0], [key, 1.5], [orchard.lamps[0], .8], [orchard.lamps[1], .8]].map(([light, low]) => [light, light.intensity, low]);
  const atDock = yes => {
    debt.show(yes);
    shore.visible = !yes;
    for (const [light, was, low] of dimmed) light.intensity = yes ? low : was;
  };

  return {
    group, fog, time, practicals,
    background: new T.Color(0x111c28),
    exposure: 1.15,
    envIntensity: .2, // the captured sky is a fill from everywhere: keep it to a shine on wet things
    rig: { key: .25, rim: .3, look: .45 },
    envAt: [-.5, 1.6, -1],
    mirrors: [deckMirror, seaMirror],
    water(m) { shore.position.y = -m; },
    clock: things.clock,
    write(list, node) {
      things.write(list, node);
      const gain = /** @type {any} */ (this).bake?.gain; // the baked deck lamps sink with the rest at Dock Nine
      if (gain) gain.lamp = /^(Debt ship|Dock Nine)/.test(node?.place ?? '') ? .18 : 1.4;
      atDock(/^(Debt ship|Dock Nine)/.test(node?.place ?? ''));
      orchard.fruit.visible = !debt.ship.visible && !list.some(line => /^EIGHT TREES/.test(line));
    },
    tick(t) { things.update(group.parent); orchard.tick(t); debt.tick(t); },
    hide: [water, rain, splashes, haze, ...group.children.filter(o => o.name === 'deck')],
    anchors: {
      mara: { p: [-.62, 0, -.35], yaw: PI / 2 },
      sil: { p: [.62, 0, -.35], yaw: -PI / 2 },
      bench: { p: [-1.93, .468, 1.0], yaw: PI / 2 },
      rail_mara: { p: [-2.28, 0, -.25], yaw: -PI / 2 },
      rail_sil: { p: [-1.98, 0, -1.3], yaw: -PI / 2 },
      bow: { p: [0, 0, -2.9], yaw: PI },
      ...things.anchors,
    },
    walk: {
      floorY: 0,
      polygon: [[-2.3, 2.3], [2.3, 2.3], [2.3, -.8], [1.3, -2.8], [0, -3.4], [-1.3, -2.8], [-2.3, -.8]],
      blocks: [{ x: .95, z: -1.85, r: .45 }, { x: 1.22, z: -1.05, r: .2 }, { x: -1.9, z: .6, r: .35 }, { x: -1.9, z: 1.2, r: .35 }, { x: -1.9, z: 1.8, r: .35 }, { x: -1.8, z: 2.4, r: .4 }, { x: 1.75, z: 2.4, r: .4 }, { x: 2.0, z: 1.75, r: .35 }, ...TREE_BLOCKS],
    },
  };
}

// One decal over the whole 3.7 x 2.35 m wall. Canvas x runs from the port end to the starboard end.
function weather(kit, r) {
  const W = 1024, H = 650, m = W / 3.7;
  const map = kit.own(L.canvasTexture(W, H, g => {
    const streak = (x, y, len, wide, alpha) => {
      const fade = g.createLinearGradient(0, y, 0, y + len);
      fade.addColorStop(0, `rgba(112,52,20,${alpha})`); fade.addColorStop(1, 'rgba(112,52,20,0)');
      g.fillStyle = fade;
      g.beginPath(); g.moveTo(x - wide, y); g.lineTo(x + wide, y); g.lineTo(x + wide * .25, y + len); g.lineTo(x - wide * .4, y + len * .8); g.fill();
    };
    for (let x = 34; x < W; x += 82) {
      for (const y of [30, 2.35 * m - 1.0 * m]) {
        if (y > 30 && r() < .5) continue;
        const bad = r();   // a few bolts weep badly, most hardly at all
        for (let i = 0; i < 1 + bad * bad * 6; i++) streak(x + (r() - .5) * 18, y, 30 + bad * bad * r() * 440, 2 + bad * r() * 9, .14 + bad * .4);
        g.fillStyle = '#4a2a18'; g.beginPath(); g.arc(x, y, 5.5, 0, 7); g.fill();
        g.fillStyle = '#9a7a5a'; g.beginPath(); g.arc(x - 1.5, y - 1.5, 2, 0, 7); g.fill();
      }
    }
    for (let i = 0; i < 260; i++) {
      g.fillStyle = `rgba(${r() < .5 ? '96,58,30' : '50,52,40'},${.03 + r() * .09})`;
      g.beginPath(); g.ellipse(r() * W, H - r() * r() * H, 3 + r() * 30, 2 + r() * 14, 0, 0, 7); g.fill();
    }
    // the wet foot, with a ragged tide line
    for (let x = 0; x < W; x += 6) {
      const top = H - (.3 + .09 * Math.sin(x * .021) + r() * .09) * m;
      const wet = g.createLinearGradient(0, top, 0, H);
      wet.addColorStop(0, 'rgba(34,28,18,.15)'); wet.addColorStop(.3, 'rgba(30,27,20,.55)'); wet.addColorStop(1, 'rgba(14,18,16,.8)');
      g.fillStyle = wet; g.fillRect(x, top, 6, H - top);
    }
    // nothing on the glass or the door
    for (const [x, y, w, h] of [[.3, 1.05, .72, .8], [2.68, 1.05, .72, .8], [1.42, 0, .86, 1.95]]) g.clearRect(x * m, H - (y + h) * m, w * m, h * m);
  }));
  const mesh = new T.Mesh(kit.own(new T.PlaneGeometry(3.7, 2.35)), kit.own(new T.MeshStandardMaterial({ name: 'weather', map, transparent: true, depthWrite: false, roughness: .55 })));
  mesh.position.set(0, 1.175, 2.892);
  mesh.rotation.y = PI;
  mesh.raycast = () => {};
  return mesh;
}
