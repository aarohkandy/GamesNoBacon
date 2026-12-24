// The fever ward: they put the sick in a drained swimming bath, under the diving board (PLACES.md 13).
// office.js builds the four beds that carry its anchors and calls this for everything round them:
// tile to 2.4, the stone deck and rail, brick above, the board against the roof panes, one cold
// floodlight straight down, one candle, and three people looking over the rim.
import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import * as L from './lib.js';
import { createActor } from '../cast.js';
import { createHand } from './hand.js';

const { box, cyl, tube, rod, rng, V } = L;
const PI = Math.PI;
const X0 = -4.6, X1 = 2.6, Z0 = -2.8, Z1 = 3.3, WIDE = X1 - X0, CX = (X0 + X1) / 2, DEEP = Z1 - Z0, MID = (Z0 + Z1) / 2;
const RIM = 2.4, DECK = 2.52, TOP = 6, OUT = 1; // tile height, deck floor, brick height, how far the deck goes back
const BOARD = -.3; // the diving board's x
const SA = .7, SB = 2.1, RUN = 2.7; // the steps out at the shallow end: between these x, this far back
// a stretch of the shallow wall, in the two pieces either side of the steps
const shallow = (a, b) => [[a, Math.min(b, SA)], [Math.max(a, SB), b]].map(([from, to]) => [to - from, (from + to) / 2]);
const round = (w, h, d, r = .012) => new RoundedBoxGeometry(w, h, d, 2, r);

// where the camera stands for her hand under a patient's (moves.js has the same point)
const HANDS_CAM = V(.55, 1.2, -.62), HANDS = V(.6, .69, -1.4);
const CANDLE = [.22, .74, .16], BEDSIDE = [.38, .6, -1.66];

// light('night'|'first'|'day'): little fill at any hour, the panes and the flood carry the time
export const WARD_SKY = {
  night: { pane: [1, 1, 1], spill: 9, fill: .08, lamps: 1, exposure: 1.2 },
  first: { pane: [1.25, 1.2, 1.15], spill: 14, fill: .11, lamps: 1, exposure: 1.2 },
  day: { pane: [1.6, 1.55, 1.45], spill: 24, fill: .12, lamps: 0, exposure: 1.15, key: 0xe2eaee, air: 0x9aa8b0, floor: 0x55524a },
};

function surfaces(kit) {
  const tiles = (name, base, grout, color, seed) => {
    const map = kit.own(L.canvasTexture(512, 512, (g, w) => {
      const r = rng(seed), step = w / 4;
      g.fillStyle = grout; g.fillRect(0, 0, w, w);
      for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
        const v = r() * 20 - 10;
        g.fillStyle = `rgb(${base[0] + v},${base[1] + v},${base[2] + v})`;
        g.fillRect(x * step + 3, y * step + 3, step - 6, step - 6);
        for (let i = 0; i < 40; i++) { // grime settles along the lower edge and in the joints
          g.fillStyle = `rgba(78,66,40,${r() * .08})`;
          g.beginPath(); g.ellipse(x * step + r() * step, y * step + r() ** .3 * step, 1 + r() * 10, 1 + r() * 4, 0, 0, PI * 2); g.fill();
        }
        if (r() < .12) {
          g.strokeStyle = 'rgba(50,48,38,.65)'; g.lineWidth = 1.5; g.beginPath();
          g.moveTo(x * step + r() * step, y * step); g.lineTo(x * step + r() * step, y * step + step * (.4 + r() * .6)); g.stroke();
        }
      }
    }, { repeat: true }));
    const m = kit.std(name, { map, bumpMap: map, bumpScale: 1.4, color, roughness: .2 });
    m.userData.tile = .6;
    m.userData.noShadow = true;
  };
  tiles('poolTile', [178, 206, 192], '#5e5a48', 0xd8e4dc, 41);
  tiles('poolFloor', [140, 164, 156], '#45402f', 0xc0ccc4, 43);
  const speck = kit.own(L.canvasTexture(256, 256, (g, w, h) => {
    const r = rng(12);
    g.fillStyle = '#b5b0a0'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(${r() < .5 ? '60,54,40' : '236,232,220'},${r() * .3})`; g.fillRect(r() * w, r() * h, 1 + r() * 3, 1 + r() * 2); }
  }, { repeat: true }));
  kit.std('coping', { map: speck, color: 0xc4c0b2, roughness: .55 }).userData.tile = 1.1;
  kit.std('chrome', { color: 0xdfe6ea, metalness: .95, roughness: .16 });
  kit.std('lane', { color: 0x1b2c42, roughness: .22 });
  const streak = kit.own(L.canvasTexture(128, 256, (g, w, h) => {
    const r = rng(9);
    for (let i = 0; i < 70; i++) {
      const y = r() ** 2 * h * .7;
      g.fillStyle = `rgba(70,56,30,${.05 + r() * .08})`;
      g.beginPath(); g.ellipse(w / 2 + (r() - .5) * w * .55 * (1 - y / h), y + 10, 2 + r() * 9, 10 + r() * 40, 0, 0, PI * 2); g.fill();
    }
  }));
  const run = kit.std('runoff', { map: streak, transparent: true, depthWrite: false, roughness: .3, polygonOffset: true, polygonOffsetFactor: -2 });
  run.userData.noShadow = true;
  const depth = kit.std('depthMark', { transparent: true, depthWrite: false, roughness: .3, polygonOffset: true, polygonOffsetFactor: -2,
    map: kit.own(L.canvasTexture(768, 256, (g, w, h) => {
      g.fillStyle = '#141e2c'; g.font = '700 210px Georgia'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText('3.0 m', w / 2, h / 2 + 8);
    })) });
  depth.userData.noShadow = true;
  const low = kit.std('depthMark10', { transparent: true, depthWrite: false, roughness: .3, polygonOffset: true, polygonOffsetFactor: -2,
    map: kit.own(L.canvasTexture(768, 256, (g, w, h) => {
      g.fillStyle = '#141e2c'; g.font = '700 210px Georgia'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText('1.0 m', w / 2, h / 2 + 8);
    })) });
  low.userData.noShadow = true;
  // roof panes: old glass, sooted along the bottom of each, rain run down it
  const glass = kit.own(L.canvasTexture(256, 256, (g, w, h) => {
    const r = rng(77);
    const sky = g.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#e4f2f8'); sky.addColorStop(.75, '#c4dbe6'); sky.addColorStop(1, '#6f8690');
    g.fillStyle = sky; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 140; i++) { g.fillStyle = `rgba(${r() < .5 ? '255,255,255' : '90,116,130'},${r() * .12})`; g.fillRect(r() * w, r() * h, 1 + r() * 2, 8 + r() * 60); }
    for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(80,92,90,${r() * .18})`; g.beginPath(); g.ellipse(r() * w, h - r() * r() * 70, 4 + r() * 18, 3 + r() * 9, 0, 0, PI * 2); g.fill(); }
  }));
  kit.basic('pane', { map: glass, color: new T.Color(0xd8ecf4).multiplyScalar(1.25), fog: false });
}

function shell(kit, batch, r) {
  batch.add('poolFloor', box(WIDE, .1, DEEP), { p: [CX, -.05, MID] });
  // tile in three courses, darker where the water stood longest
  for (const [y, h, tint] of [[.3, .6, 0xa8a896], [1.1, 1, 0xdcdccc], [2, .8, 0xffffff]]) {
    for (const x of [X0 - .08, X1 + .08]) batch.add('poolTile', box(.16, h, DEEP), { p: [x, y, MID], tint });
    batch.add('poolTile', box(WIDE + .32, h, .16), { p: [CX, y, Z0 - .08], tint });
    for (const [w, x] of shallow(X0 - .16, X1 + .16)) batch.add('poolTile', box(w, h, .16), { p: [x, y, Z1 + .08], tint });
    for (const x of [SA - .08, SB + .08]) batch.add('poolTile', box(.16, h, RUN), { p: [x, y, Z1 + RUN / 2 + .16], tint });
  }
  // the black tide line at 1.6, and what ran down from the deck
  for (const x of [X0 + .004, X1 - .004]) batch.add('tar', box(.008, .075, DEEP), { p: [x, 1.6, MID] });
  batch.add('tar', box(WIDE, .075, .008), { p: [CX, 1.6, Z0 + .004] });
  for (const [w, x] of shallow(X0, X1)) batch.add('tar', box(w, .075, .008), { p: [x, 1.6, Z1 - .004] });
  // wide stone steps cut up through the shallow end, a brass-bright rail either side
  const step = RIM / 9 + .013;
  for (let i = 0; i < 9; i++) {
    const z = Z1 + i * RUN / 9;
    batch.add('poolTile', box(SB - SA, step * (i + 1), RUN / 9), { p: [(SA + SB) / 2, step * (i + 1) / 2, z + RUN / 18], tint: 0xb8c4b8 });
    batch.add('coping', round(SB - SA, .06, RUN / 9 + .03, .02), { p: [(SA + SB) / 2, step * (i + 1) + .005, z + RUN / 18 - .015], tint: new T.Color().setScalar(.85 + r() * .25) });
  }
  for (const x of [SA + .08, (SA + SB) / 2, SB - .08]) {
    rod(batch, 'chrome', [x, .9, Z1 - .15], [x, DECK + 1.05, Z1 + RUN], .026, { seg: 8 });
    for (let i = 0; i <= 3; i++) rod(batch, 'chrome', [x, i * RIM / 3, Z1 - .15 + i * RUN / 3.1], [x, .9 + i * (DECK + .15) / 3, Z1 - .15 + i * (RUN + .15) / 3], .018, { seg: 6 });
  }
  batch.add('depthMark10', new T.PlaneGeometry(1.5, .5), { p: [-2.35, 2.02, Z1 - .008], r: [0, PI, 0] });
  for (let i = 0; i < 16; i++) {
    const h = .7 + r() * 1.3, w = .25 + r() * .5;
    const side = i % 4;
    let p = side < 2 ? [X0 + .3 + r() * (WIDE - .6), RIM - h / 2, side ? Z1 - .006 : Z0 + .006] : [side === 2 ? X0 + .006 : X1 - .006, RIM - h / 2, Z0 + .3 + r() * (DEEP - .6)];
    if (side === 1 && p[0] > SA - .4 && p[0] < SB + .4) p = [p[0] - 2.2, p[1], p[2]];
    batch.add('runoff', new T.PlaneGeometry(w, h), { p, r: [0, [0, PI, PI / 2, -PI / 2][side], 0] });
  }
  batch.add('depthMark', new T.PlaneGeometry(1.4, .46), { p: [1.85, 2.07, Z0 + .008] });
  // lane lines on the floor, each ending in its T
  for (const x of [-2.4, .1]) {
    batch.add('lane', box(.2, .006, DEEP - 1.3), { p: [x, .002, MID + .05] });
    for (const z of [Z0 + .7, Z1 - .6]) batch.add('lane', box(.7, .006, .2), { p: [x, .003, z] });
  }
  batch.add('iron', box(.34, .008, .34), { p: [-1.15, .004, -.2] });
  for (let i = -3; i <= 3; i++) batch.add('tar', box(.025, .006, .3), { p: [-1.15 + i * .045, .01, -.2] });

  // the deck: a pale stone nose standing .3 out over the tile
  const copes = [[WIDE + 2 * OUT, OUT + .3, CX, Z0 + .3 - (OUT + .3) / 2],  [OUT + .3, DEEP, X0 + .3 - (OUT + .3) / 2, MID], [OUT + .3, DEEP, X1 - .3 + (OUT + .3) / 2, MID]];
  for (const [w, d, x, z] of copes) batch.add('coping', box(w, .12, d), { p: [x, RIM + .06, z] });
  for (const [w, x] of shallow(X0 - OUT, X1 + OUT)) batch.add('coping', box(w, .12, RUN + .5), { p: [x, RIM + .06, Z1 - .3 + (RUN + .5) / 2] });
  // its rounded edge, stone by stone
  const nose = (ax, at, from, to) => {
    for (let a = from; a < to - .01; a += .82) {
      const n = Math.min(.81, to - a), c = a + n / 2;
      batch.add('coping', round(ax ? n : .09, .15, ax ? .09 : n, .03), { p: ax ? [c, RIM + .05, at] : [at, RIM + .05, c], tint: new T.Color().setScalar(.9 + r() * .2) });
    }
  };
  nose(true, Z0 + .3, X0 + .3, X1 - .3); nose(true, Z1 - .3, X0 + .3, SA); nose(true, Z1 - .3, SB, X1 - .3);
  nose(false, X0 + .3, Z0 + .3, Z1 - .3); nose(false, X1 - .3, Z0 + .3, Z1 - .3);

  // chrome rail on the edge: open where the board leaves it
  const rail = (a, b) => {
    const n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 1.05));
    for (let i = 0; i <= n; i++) {
      const x = a[0] + (b[0] - a[0]) * i / n, z = a[1] + (b[1] - a[1]) * i / n;
      rod(batch, 'chrome', [x, DECK, z], [x, 3.28, z], .022, { seg: 8 });
      batch.add('chrome', cyl(.05, .06, .03, 10), { p: [x, DECK + .015, z] });
    }
    for (const y of [2.9, 3.28]) rod(batch, 'chrome', [a[0], y, a[1]], [b[0], y, b[1]], y > 3 ? .028 : .017, { seg: 8 });
  };
  const e = .22; // back from the nose
  rail([X0 + e, Z0 + e], [BOARD - .62, Z0 + e]); rail([BOARD + .62, Z0 + e], [X1 - e, Z0 + e]);
  rail([X0 + e, Z1 - e], [SA - .1, Z1 - e]); rail([SB + .1, Z1 - e], [X1 - e, Z1 - e]);
  rail([X0 + e, Z0 + e], [X0 + e, Z1 - e]); rail([X1 - e, Z0 + e], [X1 - e, Z1 - e]);

  // brick above the deck, no ceiling
  for (const x of [X0 - OUT - .1, X1 + OUT + .1]) batch.add('brick', box(.2, TOP - RIM, DEEP + 2 * OUT), { p: [x, (TOP + RIM) / 2, MID], tint: 0x8a8684 });
  for (const z of [Z0 - OUT - .1, Z1 + RUN + .4]) batch.add('brick', box(WIDE + 2 * OUT, TOP - RIM, .2), { p: [CX, (TOP + RIM) / 2, z], tint: 0x8a8684 });

  // the roof panes behind the board, 3.6 to 5.6, in iron glazing bars
  const Z = Z0 - OUT + .012;
  for (let i = 0; i < 9; i++) for (let j = 0; j < 3; j++) {
    const w = WIDE / 9, h = 2 / 3;
    batch.add('pane', new T.PlaneGeometry(w, h), { p: [X0 + w * (i + .5), 3.6 + h * (j + .5), Z], keepUV: true, tint: new T.Color().setScalar(.82 + r() * .22) });
  }
  for (let i = 0; i <= 9; i++) batch.add('iron', box(.05, 2.08, .07), { p: [X0 + WIDE / 9 * i, 4.6, Z + .03] });
  for (let j = 0; j <= 3; j++) batch.add('iron', box(WIDE, j % 3 ? .035 : .09, .08), { p: [CX, 3.6 + 2 / 3 * j, Z + .035] });

  // ladder out of the deep end, over the nose
  for (const x of [-1.95, -1.55]) batch.add('chrome', tube([[x, .15, Z0 + .09], [x, 2.15, Z0 + .09], [x, 2.42, Z0 + .39], [x, 3.05, Z0 + .39], [x, 3.25, Z0 + .2], [x, 3.1, Z0 - .15], [x, DECK, Z0 - .2]], .024, 48, 8));
  for (let y = .35; y < 2.2; y += .3) batch.add('chrome', box(.4, .03, .07), { p: [-1.75, y, Z0 + .09] });

  // the board: a box pier on the deck, the plank out over the beds, two rails
  batch.add('coping', box(.95, .36, .75), { p: [BOARD, DECK + .18, Z0 - .28], tint: 0xc8c4b8 });
  batch.add('timber', round(.7, .13, 3.3, .03), { p: [BOARD, 2.95, -1.85], tint: 0xb0aaa0 });
  batch.add('burlap', box(.62, .012, 2.5), { p: [BOARD, 3.021, -1.6], tint: 0x506878 });
  rod(batch, 'iron', [BOARD, 2.9, -1.95], [BOARD, DECK, Z0 + .18], .05, { seg: 10 });
  for (const dx of [-.4, .4]) {
    batch.add('chrome', tube([[BOARD + dx, 2.9, -1.35], [BOARD + dx, 3.6, -1.42], [BOARD + dx, 3.82, -1.65], [BOARD + dx, 3.85, -2.9], [BOARD + dx, 3.75, -3.2]], .028, 40, 8));
    for (const z of [-2.2, -2.95]) rod(batch, 'chrome', [BOARD + dx, 2.9, z], [BOARD + dx, 3.84, z], .022, { seg: 8 });
    rod(batch, 'chrome', [BOARD + dx, 3.42, -1.5], [BOARD + dx, 3.42, -3.15], .016, { seg: 8 });
  }
  // the door at the shallow end that the clinic lamp hangs by
  batch.add('timber', box(1.12, 2.16, .06), { p: [-.9, 1.08, Z1 - .02], tint: 0x807468 });
  batch.add('walnut', round(.96, 2.04, .05), { p: [-.9, 1.03, Z1 - .06], tint: 0x8a7a70 });
  batch.add('brass', new T.SphereGeometry(.033, 10, 8), { p: [-.55, 1.05, Z1 - .11] });
}

// Three more iron cots, so the beds stand in rows. Head at local -z.
function cots(batch) {
  const spots = [[2.08, -1.72, 0], [-3.55, -2.18, PI / 2], [-3.55, .42, PI / 2]];
  spots.forEach(([x, z, turn]) => {
    const place = new T.Matrix4().makeRotationY(turn).setPosition(x, 0, z);
    const put = (name, g, px = 0, py = 0, pz = 0, tint) => batch.add(name, g, { tint, matrix: place.clone().multiply(new T.Matrix4().makeTranslation(px, py, pz)) });
    const bar = (a, b, rad) => rod(batch, 'iron', V(...a).applyMatrix4(place).toArray(), V(...b).applyMatrix4(place).toArray(), rad, { seg: 8, tint: 0xc0c4c0 });
    for (const [end, h] of [[-.98, 1.02], [.98, .76]]) {
      for (const dx of [-.42, .42]) bar([dx, 0, end], [dx, h, end], .022);
      bar([-.42, h, end], [.42, h, end], .018);
      bar([-.42, .5, end], [.42, .5, end], .014);
      for (let i = -2; i <= 2; i++) bar([i * .14, .5, end], [i * .14, h, end], .008);
    }
    for (const dx of [-.42, .42]) bar([dx, .4, -.98], [dx, .4, .98], .02);
    put('burlap', round(.84, .16, 1.9, .06), 0, .48, 0, 0xc8c0b0);
    put('linen', round(.82, .04, 1.86, .018), 0, .56, 0, 0xd8d4c8);
  });
}

// Every bed has someone in it: a sleeper under a blanket that was dropped over a real body (cloth
// simulation, round2/leads/afterlight/props/sleepers.py). All the cloth is one mesh, breathing; heads
// share a mesh per face. Four sleepers, three of them mirrored into the other beds, no two dyed alike.
async function blankets(kit, group, time) {
  // [x, z, turn, which sleeper, mirrored, cloth] of all seven beds (the first four are office.js beds())
  const beds = [[-1.55, -1.72, 0, 0, 1, 0xb4ada0], [.95, -1.72, 0, 1, 1, 0x8b9284], [1.55, 2.3, -PI / 2, 2, 1, 0xa29a8c], [-3.55, -.9, PI / 2, 3, 1, 0x7f8690],
    [2.08, -1.72, 0, 2, -1, 0xb9ae98], [-3.55, -2.18, PI / 2, 0, -1, 0x948a7a], [-3.55, .42, PI / 2, 1, -1, 0x9d9c94]];
  const gltf = await new GLTFLoader().loadAsync(new URL('../../../assets/models/sets/sleepers/sleepers.glb', import.meta.url).href);
  gltf.scene.updateMatrixWorld(true);
  const found = [];
  gltf.scene.traverse((/** @type {any} */ o) => {
    const m = o.isMesh && /^v(\d)_(blanket|pillow|shirt|head_skin|head_hair)/.exec(o.name);
    if (m) found.push({mesh:o, n:+m[1], part:m[2]});
    if (o.isMesh) { kit.own(o.geometry); kit.own(o.material); if (o.material.map) kit.own(o.material.map); }
  });
  const cloth = [], heads = new Map();
  beds.forEach(([x, z, turn, n, mirror, dye], bed) => {
    const place = new T.Matrix4().makeRotationY(turn).setPosition(x, 0, z).multiply(new T.Matrix4().makeScale(mirror, 1, 1));
    const tone = new T.Color(dye);
    for (const {mesh, part} of found.filter(f => f.n === n)) {
      const head = part.startsWith('head'), from = mesh.geometry, g = new T.BufferGeometry();
      const copy = (name, size) => {
        const a = from.getAttribute(name), out = new Float32Array(a.count * size);
        for (let i = 0; i < a.count; i++) for (let k = 0; k < size; k++) out[i * size + k] = a.getComponent(i, k);
        g.setAttribute(name, new T.BufferAttribute(out, size));
      };
      copy('position', 3); copy('normal', 3); copy('uv', 2);
      const index = Array.from(from.index.array);
      if (mirror < 0) for (let i = 0; i < index.length; i += 3) [index[i + 1], index[i + 2]] = [index[i + 2], index[i + 1]];
      g.setIndex(index);
      if (!head) {
        const p = g.attributes.position, baked = from.getAttribute('color');
        const color = new Float32Array(p.count * 3), breath = new Float32Array(p.count * 2);
        const dyed = part === 'blanket' ? tone : new T.Color(part === 'pillow' ? 0xd8d2c4 : 0xc4beb0);
        for (let i = 0; i < p.count; i++) {
          color.set([baked.getX(i) * dyed.r, baked.getY(i) * dyed.g, baked.getZ(i) * dyed.b], i * 3);
          breath.set([part === 'pillow' ? 0 : Math.max(0, 1 - (p.getX(i) / .3) ** 2 - ((p.getZ(i) + .26) / .42) ** 2), bed * 2.4], i * 2);
        }
        g.setAttribute('color', new T.BufferAttribute(color, 3));
        g.setAttribute('breath', new T.BufferAttribute(breath, 2));
      }
      g.applyMatrix4(mesh.matrixWorld);
      g.applyMatrix4(place);
      if (!head) { cloth.push(g); continue; }
      if (!heads.has(mesh)) heads.set(mesh, []);
      heads.get(mesh).push(g);
    }
  });
  const merged = (parts, material, shadow) => {
    if (!parts.length) return; // (the headless tests load a stand-in)
    const mesh = new T.Mesh(kit.own(mergeGeometries(parts)), material);
    parts.forEach(g => g.dispose());
    mesh.castShadow = shadow;
    mesh.receiveShadow = true;
    mesh.raycast = () => {};
    group.add(mesh);
  };
  const material = kit.std('wardBlanket', { color: 0xffffff, roughness: .95, normalMap: kit.map('hessian_230_nor'), side: T.DoubleSide });
  material.normalScale.setScalar(.45);
  material.onBeforeCompile = shader => {
    shader.uniforms.breathT = time;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 breath;\nuniform float breathT;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.y += breath.x * .014 * sin(breathT * (1.5 + .2 * sin(breath.y)) + breath.y);');
  };
  material.customProgramCacheKey = () => 'ward-blanket';
  merged(cloth, material, true);
  for (const [{material:skin}, parts] of heads) {
    Object.assign(skin, {transparent:false, depthWrite:true, alphaTest:skin.name.startsWith('hair') ? .45 : 0, side:T.DoubleSide, metalness:0});
    merged(parts, skin, false);
  }
}

/** Builds the bath round the four beds. `lamp` is office.js's list of lamps. -> {tick(t, dt, camera), hide} */
export async function createBaths(kit, batch, group, { time, lamp }) {
  surfaces(kit);
  const r = rng(29);
  shell(kit, batch, r);
  cots(batch);
  await blankets(kit, group, time);

  // the floodlight on the baths roof, straight down: the board lies across the blankets
  const flood = L.createSpotKey({ color: 0xcfe6f4, intensity: 95, distance: 13, angle: .94 });
  flood.position.set(BOARD + .1, 5.8, -1.7);
  flood.target.position.set(BOARD + .1, 0, -1.3);
  flood.shadow.bias = -.001;
  flood.shadow.normalBias = .04;
  flood.shadow.radius = 3;
  group.add(flood, flood.target);
  lamp({ p: flood.position.toArray(), light: flood, power: 1, day: 1 });

  // one candle at the table, a second stub unlit-to-lit by the same lamp for the close shot of the hands
  batch.add('walnut', cyl(.14, .14, .035, 20), { p: [BEDSIDE[0], BEDSIDE[1] - .018, BEDSIDE[2]] });
  for (let i = 0; i < 3; i++) rod(batch, 'walnut', [BEDSIDE[0] + Math.cos(i * 2.1) * .13, 0, BEDSIDE[2] + Math.sin(i * 2.1) * .13], [BEDSIDE[0], BEDSIDE[1] - .03, BEDSIDE[2]], .016);
  for (const [x, y, z] of [CANDLE, BEDSIDE]) {
    batch.add('enamel', cyl(.05, .055, .012, 16), { p: [x, y + .006, z] });
    batch.add('enamel', cyl(.016, .018, .11, 10), { p: [x, y + .065, z], tint: 0xe8d8b0 });
    batch.add('shadeLit', new T.SphereGeometry(.011, 8, 6), { p: [x, y + .14, z], s: [1, 2.2, 1] });
  }
  const candle = new T.PointLight(0xffa040, 4, 3.6, 2);
  candle.position.set(CANDLE[0], CANDLE[1] + .22, CANDLE[2]);
  group.add(candle);
  lamp({ p: candle.position.toArray(), light: candle, power: 1, day: 0 });

  // a kettle on a spirit stove where the light falls, and its steam going up through it
  const K = [-.65, -.55];
  batch.add('iron', cyl(.11, .13, .06, 16), { p: [K[0], .45, K[1]] });
  for (let i = 0; i < 3; i++) rod(batch, 'iron', [K[0] + Math.cos(i * 2.1) * .16, 0, K[1] + Math.sin(i * 2.1) * .16], [K[0] + Math.cos(i * 2.1) * .08, .44, K[1] + Math.sin(i * 2.1) * .08], .011);
  batch.add('chrome', new T.LatheGeometry([[0, 0], [.1, .005], [.115, .06], [.085, .13], [.04, .15], [0, .155]].map(p => new T.Vector2(...p)), 24), { p: [K[0], .48, K[1]], tint: 0x9aa4a8 });
  batch.add('chrome', tube([[K[0] + .09, .53, K[1]], [K[0] + .17, .59, K[1]], [K[0] + .2, .66, K[1]]], .014, 12, 8), { tint: 0x9aa4a8 });
  batch.add('iron', new T.TorusGeometry(.075, .008, 6, 20, PI), { p: [K[0], .62, K[1]] });
  const soft = kit.own(L.canvasTexture(128, 128, (g, w) => {
    const s = rng(61);
    for (let i = 0; i < 26; i++) {
      const x = w / 2 + (s() - .5) * w * .4, y = w / 2 + (s() - .5) * w * .4, rad = w * (.1 + s() * .16);
      const f = g.createRadialGradient(x, y, 0, x, y, rad);
      f.addColorStop(0, 'rgba(255,255,255,.22)'); f.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = f; g.fillRect(0, 0, w, w);
    }
  }));
  const steam = Array.from({ length: 9 }, (_, i) => {
    const sprite = new T.Sprite(kit.own(new T.SpriteMaterial({ map: soft, color: 0xd4e8f4, transparent: true, depthWrite: false, opacity: 0, rotation: i * 2.3 })));
    group.add(sprite);
    return sprite;
  });

  // the shaft from the panes, two crossed cards
  const beam = kit.own(L.canvasTexture(128, 256, (g, w, h) => {
    const s = rng(8);
    for (let i = 0; i < 90; i++) {
      const x = w * (.15 + s() * .7), width = 2 + s() * 14;
      const f = g.createLinearGradient(x - width, 0, x + width, 0);
      f.addColorStop(0, 'rgba(255,255,255,0)'); f.addColorStop(.5, 'rgba(255,255,255,.07)'); f.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = f; g.fillRect(x - width, 0, width * 2, h);
    }
    g.globalCompositeOperation = 'destination-in';
    const fade = g.createLinearGradient(0, 0, 0, h);
    fade.addColorStop(0, 'rgba(0,0,0,0)'); fade.addColorStop(.25, 'rgba(0,0,0,1)'); fade.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = fade; g.fillRect(0, 0, w, h);
  }));
  const shaft = new T.MeshBasicMaterial({ map: beam, color: 0xbcd8ea, transparent: true, opacity: .12, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide, fog: false });
  kit.own(shaft);
  const shafts = [[0, -1.25], [.9, -.9], [-.8, -1.6]].map(([turn, z], i) => {
    const card = new T.Mesh(kit.own(new T.PlaneGeometry(i ? 1.1 : 1.9, 5.6)), shaft);
    card.position.set(BOARD - .35 + i * .15, 2.8, z - i * .1);
    card.rotation.y = turn;
    group.add(card);
    return card;
  });

  // three on the rim, black against the panes; one of them turns and goes
  const rim = await Promise.all(/** @type {[string, number, number, number][]} */ ([['spare', -2.45, -3.02, .25], ['ines', -1.85, -3.12, -.1], ['teo', 1.15, -3.05, -.2], ['spare', -2.2, Z1 + .02, PI + .2], ['ines', 1.2, Z1 + 2.45, PI - .15]]).map(async ([who, x, z, yaw]) => {
    const actor = await createActor(who, { silhouette: true }).catch(error => (console.warn('Afterlight rim figure', error), null));
    if (!actor) return null;
    actor.root.name = 'rim';
    actor.place(V(x, DECK, z), yaw);
    actor.update(.001, { still: true });
    actor.root.traverse(o => { o.raycast = () => {}; });
    group.add(actor.root);
    kit.own(actor);
    return actor;
  }));
  const walker = rim[2];

  // her hand under a patient's. Only in front of that one camera: from anywhere else they have no bodies.
  // who, which way the fingers and the back of the hand point, where the finger tips lie, how closed
  const laid = /** @type {[string, T.Vector3, T.Vector3, number, number, number][]} */ ([['mara', V(1, 0, -.12), V(0, -1, .25), -.055, -.012, .3], ['old_man', V(-1, -.06, .15), V(0, 1, .2), .055, .022, .45]]);
  const hands = await Promise.all(laid.map(async ([who, forward, back, dx, dy, curl]) => {
      const hand = await createHand(kit.renderer, who).catch(error => (console.warn('Afterlight ward hand', error), null));
      if (!hand) return null;
      // hand.js poses toward a camera: give it the one that would see this hand lying this way
      const basis = (f, b) => {
        const z = f.clone().normalize(), y = b.clone().addScaledVector(z, -b.dot(z)).normalize();
        return new T.Matrix4().makeBasis(new T.Vector3().crossVectors(y, z), y, z);
      };
      const own = basis(V(-.55, .62, -.55), V(.6, .25, .75));
      const eye = { matrixWorld: basis(forward, back).multiply(own.transpose()) };
      hand.root.visible = true;
      hand.pose(eye, HANDS.clone().add(V(dx, dy, 0)), curl, 0);
      group.add(hand.root);
      kit.own(hand);
      return hand;
    }));
  const near = hands.filter(Boolean).map(h => h.root);

  let shown = true;
  return {
    hide: shafts,
    tick(t, dt = .016, camera = undefined) {
      time.value = t;
      steam.forEach((s, i) => {
        const k = (t * .09 + i / steam.length) % 1;
        s.position.set(K[0] + .2 + Math.sin(i * 7 + t * .5) * .16 * k, .7 + k * 2.3, K[1] + Math.cos(i * 4 + t * .4) * .13 * k);
        s.scale.setScalar(.09 + k * .75);
        s.material.opacity = .2 * Math.min(1, k * 7) * (1 - k);
        s.material.rotation = i * 2.3 + t * .12 * (i % 2 ? 1 : -1);
      });
      shafts.forEach((card, i) => { card.position.x = BOARD - .35 + i * .15 + Math.sin(t * .13 + i * 2) * .06; });
      rim.forEach(actor => actor?.update(dt, {}));
      if (walker) {
        // stands and looks, then walks off along the deck; comes back while nobody is counting
        const k = (t % 40) / 40, gone = T.MathUtils.smoothstep(k, .25, .5) - T.MathUtils.smoothstep(k, .75, 1);
        walker.root.position.x = 1.15 + gone * 1.9;
        const moving = (k > .25 && k < .5) || k > .75;
        walker.play(moving ? 'walk' : 'idle');
        walker.root.rotation.y = moving ? (k < .5 ? PI / 2 : -PI / 2) : -.2;
      }
      if (!camera) return;
      const close = camera.position.distanceTo(HANDS_CAM) < .3;
      if (close !== shown) {
        shown = close;
        near.forEach(o => { o.visible = close; });
        const at = close ? BEDSIDE : CANDLE;
        candle.position.set(at[0], at[1] + .22, at[2]);
      }
    },
  };
}
