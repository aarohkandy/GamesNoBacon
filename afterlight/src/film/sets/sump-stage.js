// The pump hall's part in the story: the clock over the wheel, the shift board, the switchboard with its
// three jacks, the valves, the fitter's bench and what is laid out on it from scene to scene.
import * as T from 'three';
import * as L from './lib.js';
import { slab, lathe, words, chain, leaf, sandal, handLantern, propMaterials } from './city-stage.js';
import { makeClockFace } from './clock.js';

const { cyl, rod, rng, V } = L;
const PI = Math.PI;
const HAND = '"Bradley Hand", "Segoe Print", cursive';
const RED = '#9a2015';

export async function stageSump(kit, group, stage, models, { bench: B, gauge: G, wheel: W, window: WIN }) {
  propMaterials(kit);
  const r = rng(57);
  const card = o => stage.card(o);
  // lettering that stands free: a one-sided face each way, so a lens behind it never reads it in mirror writing
  const both = o => { const [x, y, z] = o.r ?? [0, 0, 0]; for (const r of [[x, y, z], [-x, y + PI, -z]]) card({ ...o, r }).material.side = T.FrontSide; };
  const has = prefix => (node, entries) => entries.some(e => e.startsWith(prefix));
  const white = geometry => (geometry.setAttribute('color', new T.BufferAttribute(new Float32Array(geometry.attributes.position.count * 3).fill(1), 3)), geometry);
  const solid = (geometry, material, parent = group) => { const mesh = new T.Mesh(kit.own(white(geometry)), kit.materials[material]); mesh.receiveShadow = true; mesh.raycast = () => {}; parent.add(mesh); return mesh; };
  const prop = (build, ids) => stage.prop(build, { ids, shadows: false });
  const stand = (b, x, y, z) => { // a slim iron stand with a splayed foot
    b.add('iron', cyl(.025, .03, y, 10), { p: [x, y / 2, z] });
    b.add('iron', lathe([[0, 0], [.17, 0], [.15, .025], [.04, .05], [0, .05]]), { p: [x, 0, z] });
  };

  // ---------- the clock over the wheel ----------
  const clock = makeClockFace(kit, .19);
  clock.mesh.position.set(-.25, 3.5, -2.3);
  group.add(clock.mesh);
  stage.at('clock', [-.25, 3.5, -2.3], 0);
  prop(b => {
    b.add('brass', new T.TorusGeometry(.2, .024, 10, 40), { p: [-.25, 3.5, -2.3] });
    b.add('iron', cyl(.215, .215, .07, 32), { p: [-.25, 3.5, -2.342], r: [PI / 2, 0, 0] });
    for (const x of [-.36, -.14]) rod(b, 'iron', [x, 3.66, -2.34], [x, 5.7, -1.62], .012);
  });
  let written = null, hour = 1.37;
  stage.on((node, entries) => {
    const at = entries.map(e => /^CLOCK[^:]*?:? *(?:reads )?(\d+):(\d+)/.exec(e)).find(Boolean);
    written = at ? +at[1] + at[2] / 60 : entries.some(e => /nine minutes fast/.test(e)) ? hour + 9 / 60 : null;
    if (written !== null) clock.set(written);
  });
  const setClock = hours => { hour = hours; if (written === null) clock.set(hours); };

  // ---------- the red wheel, the order on its rail ----------
  const R = [-1.72, 1.08, -1.12];
  prop(b => {
    b.add('girder', cyl(.05, .065, 1.02, 14), { p: [R[0], .51, R[2] - .08] });
    b.add('plate', cyl(.13, .15, .05, 18), { p: [R[0], .025, R[2] - .08] });
    b.add('redEnamel', new T.TorusGeometry(.2, .026, 12, 40), { p: R });
    for (let i = 0; i < 3; i++) b.add('redEnamel', cyl(.013, .013, .39, 8), { p: R, r: [0, 0, i * PI / 3] });
    b.add('brass', new T.SphereGeometry(.045, 16, 12), { p: [R[0], R[1], R[2] + .012] });
    b.add('iron', cyl(.02, .02, .1, 8), { p: [R[0], R[1], R[2] - .045], r: [PI / 2, 0, 0] });
    for (const x of [-.19, .19]) rod(b, 'brass', [R[0] + x, .78, R[2] - .06], [R[0] + x, .8, R[2] + .02], .008);
    rod(b, 'brass', [R[0] - .2, .8, R[2] + .02], [R[0] + .2, .8, R[2] + .02], .01);
    b.add('brass', slab(.05, .03, .02), { p: [R[0], .8, R[2] + .035] });
  });
  both({ always: 'WORKS ORDER\nFlood Low Bell street\nif the pumps fail.\n\nby hand of the Director', w: .2, h: .26, p: [R[0], .66, R[2] + .045], r: [-.1, 0, .03] });
  both({ match: /^WHEEL: HILL BYPASS/, text: () => 'HILL BYPASS', style: 'brass', w: .3, h: .085, p: [R[0], 1.36, R[2] + .02] });
  card({ match: /^BYPASS WHEEL:/, clear: true, color: '#0d0906', w: .5, h: .5, px: 900, p: [R[0], R[1], R[2] + .06], draw: (g, W2, H) => {
    g.fillStyle = 'rgba(12,8,5,.92)';
    for (let i = 0; i < 6; i++) { // a hand's print: palm, four fingers, thumb, all round the rim
      const a = i / 6 * PI * 2 + .25;
      g.save(); g.translate(W2 / 2 + Math.cos(a) * W2 * .34, H / 2 + Math.sin(a) * H * .34); g.rotate(a + PI / 2);
      const s = W2 / 470;
      g.beginPath(); g.ellipse(0, 10 * s, 24 * s, 28 * s, 0, 0, 7); g.fill();
      for (let f = 0; f < 4; f++) { g.beginPath(); g.ellipse((f - 1.5) * 13 * s, -34 * s + Math.abs(f - 1.5) * 4 * s, 5.5 * s, 19 * s, (f - 1.5) * .1, 0, 7); g.fill(); }
      g.beginPath(); g.ellipse(31 * s, 2 * s, 6 * s, 18 * s, .9, 0, 7); g.fill();
      g.restore();
    }
  } });
  stage.at('order', [R[0], .68, R[2] + .06]);
  stage.at('wheel', R, 0, undefined, ['spire-first-turn', 'spire-brother']);

  // ---------- chalk on the gauge ----------
  card({ match: /^GAUGE:/, text: () => 'ONE START\nLEFT', style: 'slate', w: .27, h: .15, p: [G.x, G.y - .34, G.z + .075], r: [-.12, 0, -.05] });
  stage.at('gauges', G.toArray());
  // the mug spills every time the needle jumps
  kit.std('tea', { color: 0x3a1e0c, roughness: .06, metalness: .2 });
  const drips = new T.Group();
  group.add(drips);
  const drop = solid(new T.SphereGeometry(.011, 10, 8).scale(1, 1.6, 1), 'tea', drips);
  for (let i = 0; i < 7; i++) solid(new T.SphereGeometry(.009 + r() * .016, 10, 6).scale(1.4, .16, 1), 'tea', drips).position.set(G.x - .13 + r() * .24, .005, G.z + .1 + r() * .18);
  solid(new T.SphereGeometry(.012, 8, 6).scale(.7, 5, .4), 'tea', drips).position.set(G.x + .02, G.y + .28, G.z + .068);
  stage.show(drips, ['little', 'pump-entry']);

  // ---------- the shift board ----------
  const S = [1.02, 1.42, -1.27];
  stage.show(prop(b => {
    stand(b, S[0] - .2, S[1] - .2, S[2] - .03); stand(b, S[0] + .2, S[1] - .2, S[2] - .03);
    b.add('timber', slab(.6, .46, .035, .012), { p: [S[0], S[1], S[2] - .02] });
  }), has('SHIFT BOARD'));
  card({ match: /^SHIFT BOARD:/, w: .54, h: .4, p: [S[0], S[1], S[2]], style: 'slate', px: 1500, draw: (g, w, h) => {
    const chalk = { color: '#e8eadf', font: HAND, weight: '600', align: 'left' };
    words(g, 'PUMP HALL · WHO IS ON', w * .06, h * .02, w * .88, h * .13, { ...chalk, align: 'center' });
    g.fillStyle = 'rgba(232,234,223,.7)'; g.fillRect(w * .05, h * .17, w * .9, 3);
    for (const x of [.4, .58]) g.fillRect(w * x, h * .19, 2, h * .76);
    words(g, 'NAME', w * .07, h * .19, w * .3, h * .08, chalk); words(g, 'ON', w * .42, h * .19, w * .14, h * .08, chalk); words(g, 'OFF', w * .62, h * .19, w * .3, h * .08, chalk);
    words(g, 'O. VENN', w * .07, h * .31, w * .32, h * .16, chalk);
    words(g, 'ON', w * .42, h * .31, w * .15, h * .16, chalk);
    words(g, 'never signed off', w * .61, h * .31, w * .36, h * .13, { ...chalk, color: '#e9b7a4' });
    words(g, 'nine years ago', w * .07, h * .47, w * .32, h * .1, chalk);
    words(g, 'T. VENN', w * .07, h * .65, w * .32, h * .16, { ...chalk, color: '#f4efc8' });
  } });
  stage.at('shiftboard', [S[0], S[1], S[2]]);

  // ---------- the switchboard ----------
  const X = new T.Group();
  X.position.set(2.32, 0, -1.02);
  X.rotation.y = -.35;
  group.add(X);
  const desk = L.createBatch(kit);
  desk.add('timber', slab(.76, .58, .2, .025), { p: [0, 1.22, -.11], tint: 0x9a8570 });
  desk.add('bakelite', slab(.68, .5, .02, .008), { p: [0, 1.22, -.006] });
  for (const x of [-.3, .3]) desk.add('timber', slab(.06, .95, .14, .012), { p: [x, .475, -.11] });
  const jacks = /** @type {[string, number][]} */ ([['pumps', -.21], ['tower', 0], ['ferries', .21]]);
  for (const [, x] of jacks) {
    desk.add('brass', new T.TorusGeometry(.036, .011, 10, 24), { p: [x, 1.19, .012] });
    desk.add('iron', new T.CircleGeometry(.028, 20), { p: [x, 1.19, .008] });
    desk.add('brass', new T.TorusGeometry(.028, .007, 8, 24), { p: [x, 1.335, .012] });
  }
  // the plug and its cord, waiting on the ledge
  desk.add('brass', slab(.66, .02, .09, .006), { p: [0, .955, .03] });
  desk.add('brass', cyl(.014, .014, .09, 12), { p: [-.1, .985, .05], r: [0, 0, PI / 2] });
  desk.add('bakelite', cyl(.024, .024, .07, 14), { p: [-.02, .985, .05], r: [0, 0, PI / 2] });
  desk.add('tar', L.tube([[.015, .985, .05], [.16, .97, .09], [.27, .8, .1], [.22, .62, .02], [.05, .75, -.05]], .009, 40, 8));
  desk.build(X);
  const lit = kit.own(new T.MeshBasicMaterial({ color: new T.Color(5, 2.4, .7), vertexColors: true }));
  const out = kit.own(new T.MeshStandardMaterial({ color: 0x2a1c10, roughness: .2, metalness: .3, vertexColors: true }));
  const lamps = jacks.map(([name, x]) => {
    const lamp = new T.Mesh(kit.own(white(new T.SphereGeometry(.025, 16, 12))), lit);
    lamp.position.set(x, 1.335, .016);
    X.add(lamp);
    card({ always: name.toUpperCase(), style: 'brass', w: .18, h: .06, p: [x, 1.095, .012], parent: X, px: 1500 });
    return lamp;
  });
  card({ match: /^SWITCHBOARD:/, text: () => 'ONE LINE · CHOOSE ONE', style: 'paper', w: .46, h: .06, p: [0, 1.425, .012], parent: X, px: 1500 });
  const choose = id => lamps.forEach((lamp, i) => { lamp.material = !id || ['engine', 'air', 'water'][i] === id ? lit : out; });
  stage.on(node => choose(node.id.startsWith('pump-') || node.id === 'silence-after' ? 'engine' : node.id.startsWith('spire-') ? 'air' : node.id.startsWith('ferry-') ? 'water' : null));
  X.updateMatrixWorld(true);
  const onBoard = (x, y, z) => V(x, y, z).applyMatrix4(X.matrixWorld).toArray();
  for (const [name, x] of jacks) stage.at('jack-' + name, onBoard(x, 1.22, .03), -.35);
  stage.at('jacks', onBoard(0, 1.23, .03), -.35);
  stage.at('board', onBoard(0, 1.23, .03), -.35);
  stage.at('switch', onBoard(0, 1.23, .03), -.35);

  // ---------- three valves and their dials ----------
  const N = new T.Group();
  N.position.set(2.72, 0, .22);
  N.rotation.y = -.75;
  group.add(N);
  const bank = L.createBatch(kit);
  bank.add('girder', cyl(.07, .07, .92, 16), { p: [0, .42, -.06], r: [0, 0, PI / 2], tint: 0xc8c0b4 });
  const valves = /** @type {[string, number, string][]} */ ([['VAULT', -.31, 'plate'], ['GARDEN', 0, 'greenPaint'], ['', .31, 'plate']]);
  for (const [, x, paint] of valves) {
    bank.add('girder', cyl(.035, .035, .86, 12), { p: [x, .83, -.06] });
    bank.add(paint, new T.TorusGeometry(.095, .016, 10, 30), { p: [x, .86, .02] });
    for (let i = 0; i < 2; i++) bank.add(paint, cyl(.008, .008, .18, 8), { p: [x, .86, .02], r: [0, 0, i * PI / 2 + .3] });
    bank.add('brass', new T.SphereGeometry(.022, 10, 8), { p: [x, .86, .028] });
    bank.add('brass', cyl(.1, .1, .05, 28), { p: [x, 1.27, -.04], r: [PI / 2, 0, 0] });
  }
  bank.build(N);
  for (const [name, x] of valves) {
    const face = kit.own(new T.MeshStandardMaterial({ roughness: .3, map: kit.own(L.canvasTexture(192, 192, (g, w) => {
      g.fillStyle = '#ddd4ba'; g.fillRect(0, 0, w, w); g.translate(w / 2, w / 2); g.strokeStyle = '#1c1a16';
      for (let i = 0; i <= 10; i++) { const a = PI * .75 + i / 10 * PI * 1.5; g.lineWidth = 4; g.beginPath(); g.moveTo(Math.cos(a) * 66, Math.sin(a) * 66); g.lineTo(Math.cos(a) * 84, Math.sin(a) * 84); g.stroke(); }
      const a = PI * .75 + (name === 'VAULT' ? .2 : name ? .55 : .9) * PI * 1.5; g.lineWidth = 7; g.strokeStyle = '#8c2c1e'; g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a) * 70, Math.sin(a) * 70); g.stroke();
    })) }));
    const dial = new T.Mesh(kit.own(new T.CircleGeometry(.086, 32)), face);
    dial.position.set(x, 1.27, -.012);
    N.add(dial);
    card({ always: name, style: 'brass', w: .2, h: .075, p: [x, 1.085, .012], parent: N, px: 1500, draw: name ? null : (g, w, h) => {
      g.strokeStyle = RED; g.lineWidth = 6; // a wheel drawn in red pencil
      for (const k of [1, .9]) { g.beginPath(); g.ellipse(w / 2, h / 2, h * .38 * k, h * .38 * k * 1.04, .2, 0, 7); g.stroke(); }
      for (let i = 0; i < 4; i++) { const a = i * PI / 4; g.beginPath(); g.moveTo(w / 2 - Math.cos(a) * h * .38, h / 2 - Math.sin(a) * h * .38); g.lineTo(w / 2 + Math.cos(a) * h * .38, h / 2 + Math.sin(a) * h * .38); g.stroke(); }
    } });
  }
  card({ match: /^BOARD AT THE PUMPS:/, text: () => 'ALL STREETS\nDRY', style: 'slate', w: .56, h: .24, p: [0, 1.55, -.02], parent: N });
  N.updateMatrixWorld(true);
  const onBank = (x, y, z) => V(x, y, z).applyMatrix4(N.matrixWorld).toArray();
  for (const [name, x] of [['dial-vault', -.31], ['dial-garden', 0], ['dial-wheel', .31]]) stage.at(name, onBank(x, 1.17, .03), -.75);
  stage.at('dial', onBank(.31, 1.17, .03), -.75);
  stage.at('station', onBank(0, 1.1, 0), -.75);

  // ---------- the lever ----------
  const lever = prop(b => {
    b.add('plate', slab(.24, .07, .42, .015), { p: [0, .035, 0] });
    for (const x of [-.045, .045]) b.add('iron', new T.TorusGeometry(.2, .012, 8, 24, PI), { p: [x, .06, 0], r: [0, PI / 2, 0] });
    rod(b, 'iron', [0, .05, 0], [0, .84, -.14], .022, { seg: 10 });
    b.add('redEnamel', lathe([[0, 0], [.03, .005], [.034, .09], [.026, .15], [0, .16]]), { p: [0, .83, -.138], r: [-.18, 0, 0] });
    b.add('timber', slab(.34, .12, .02, .006), { p: [0, .62, -.06] });
  });
  lever.position.set(1.28, 0, .3);
  stage.show(lever, (node, entries) => entries.some(e => /LEVER/.test(e)) || node.id === 'pump-brake');
  card({ match: /^LEVER:/, text: () => 'STOPS PUMP\nAND LIFT', style: 'red', w: .32, h: .11, p: [1.28, .62, .262], px: 1500 });
  card({ match: /^BRAKE LEVER/, text: () => 'BRAKE', style: 'red', w: .32, h: .11, p: [1.28, .62, .262], px: 1500 });
  stage.at('lever', [1.28, .76, .25]);

  // ---------- the flywheel's boss: pencil under old paint ----------
  const F = [W.x + .02, W.y + .02, -2.27];
  const fly = prop(b => {
    b.add('girder', cyl(.265, .265, .1, 36), { p: [F[0], F[1], F[2] - .06], r: [PI / 2, 0, 0] });
    for (let i = 0; i < 12; i++) b.add('iron', new T.SphereGeometry(.016, 8, 6), { p: [F[0] + Math.cos(i * PI / 6) * .238, F[1] + Math.sin(i * PI / 6) * .238, F[2] - .008] });
  });
  stage.show(fly, (node, entries) => node.id === 'pump-arrows' || entries.some(e => e.startsWith('FLYWHEEL')));
  const boss = (g, w, h, arrows) => {
    g.fillStyle = '#5c6a62'; g.beginPath(); g.arc(w / 2, h / 2, w * .49, 0, 7); g.fill();
    for (let i = 0; i < 300; i++) { g.fillStyle = r() < .6 ? `rgba(190,180,160,${r() * .5})` : `rgba(40,30,20,${r() * .4})`; g.beginPath(); g.ellipse(r() * w, r() * h, 2 + r() * 14, 2 + r() * 8, r() * 3, 0, 7); g.fill(); }
    g.strokeStyle = g.fillStyle = RED; g.lineCap = 'round';
    const arc = (from, to, rad, label) => {
      g.lineWidth = w * .022;
      g.beginPath(); g.arc(w / 2, h / 2, w * rad, from, to, to < from); g.stroke();
      const x = w / 2 + Math.cos(to) * w * rad, y = h / 2 + Math.sin(to) * w * rad, t = to + (to < from ? -PI / 2 : PI / 2);
      g.beginPath(); g.moveTo(x + Math.cos(t) * w * .07, y + Math.sin(t) * w * .07); g.lineTo(x + Math.cos(t + 2.3) * w * .05, y + Math.sin(t + 2.3) * w * .05); g.lineTo(x + Math.cos(t - 2.3) * w * .05, y + Math.sin(t - 2.3) * w * .05); g.fill();
      words(g, label, w / 2 + Math.cos((from + to) / 2) * w * (rad - .13) - w * .09, h / 2 + Math.sin((from + to) / 2) * w * (rad - .13) - w * .09, w * .18, h * .18, { color: RED, font: HAND });
    };
    if (arrows) { arc(PI * 1.1, PI * 1.75, .36, 'W'); arc(PI * .9, PI * .25, .36, 'S'); }
    else {
      for (let i = 0; i < 7; i++) { g.lineWidth = 3; g.beginPath(); g.moveTo(w * (.24 + i * .075), h * .3); g.lineTo(w * (.26 + i * .075), h * (.42 + (i === 3 ? .1 : 0))); g.stroke(); }
      words(g, '1  2  3  4 ✕', w * .14, h * .55, w * .72, h * .14, { color: RED, font: HAND });
      words(g, 'stops on four', w * .2, h * .69, w * .6, h * .1, { color: RED, font: HAND });
    }
  };
  card({ match: /^(FLYWHEEL: two red arrows|CLOCK reads)/, w: .48, h: .48, px: 1300, p: [F[0], F[1], F[2]], geometry: new T.CircleGeometry(.24, 40), draw: (g, w, h) => boss(g, w, h, true) });
  card({ match: /^FLYWHEEL: red pencil/, w: .48, h: .48, px: 1300, p: [F[0], F[1], F[2]], geometry: new T.CircleGeometry(.24, 40), draw: (g, w, h) => boss(g, w, h, false) });
  stage.at('arrows', F); stage.at('marks', F);

  // ---------- the bench: what each scene lays on it ----------
  const top = B.y + .001;
  /** @returns {[number, number, number]} */
  const on = (dx, dz, dy = 0) => [B.x + dx, top + dy, B.z + dz];
  // Mum's lantern and the child's light
  prop(b => handLantern(b, on(.12, .06), 1.05), ['pump-pilot', 'pump-ninety', 'little', 'pump-pit', 'spire-reserve']);
  prop(b => handLantern(b, on(.4, .14), .62), ['pump-pilot', 'pump-ninety']);
  stage.at('lantern', on(.22, .1, .1));
  prop(b => handLantern(b, on(.41, -.02), 1.05), ['pump-almanac']);
  stage.at('lantern', on(.41, -.02, .1), 0, undefined, ['pump-almanac']);
  // turned over, so the foot shows its scratches
  const foot = new T.Group();
  foot.position.set(.../** @type {[number, number, number]} */ (on(.14, .08, .1)));
  foot.rotation.set(-PI / 2 - .5, -.34, 0, 'YXZ');
  group.add(foot);
  const laid = L.createBatch(kit);
  handLantern(laid, [0, -.1, 0], 1.05, { lit: false });
  laid.build(foot);
  stage.show(foot, has('BRASS FOOT'));
  card({ match: /^BRASS FOOT/, w: .15, h: .15, px: 2600, p: [0, -.103, 0], r: [PI / 2, 0, 0], parent: foot, geometry: new T.CircleGeometry(.074, 32), style: 'brass', draw: (g, w, h) => {
    g.strokeStyle = 'rgba(60,42,16,.55)'; g.lineWidth = 3;
    for (const k of [.46, .3]) { g.beginPath(); g.arc(w / 2, h / 2, w * k, 0, 7); g.stroke(); }
    const scratch = pts => { for (const [dx, color, width] of /** @type {[number, string, number][]} */ ([[3, '#f4e2ac', 5], [0, '#241604', 8]])) { g.strokeStyle = color; g.lineWidth = width; g.beginPath(); pts.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x * w + dx, y * h + dx)); g.stroke(); } };
    scratch([[.2, .68], [.23, .34], [.33, .53], [.42, .31], [.45, .66]]);   // M, crooked
    scratch([[.53, .36], [.79, .31]]); scratch([[.665, .34], [.645, .68]]); // T
  } });
  stage.at('lantern', on(.14, .14, .11), 0, undefined, ['pump-hands']);
  // a tin cup with one brass socket, empty
  prop(b => {
    b.add('plate', lathe([[0, 0], [.055, 0], [.075, .11], [.07, .112], [.052, .012], [0, .012]], 24), { p: on(-.2, .16) });
    b.add('brass', new T.TorusGeometry(.034, .009, 8, 24), { p: on(-.2, .16, .02), r: [PI / 2, 0, 0] });
    for (let i = 0; i < 3; i++) b.add('brass', slab(.012, .035, .012), { p: on(-.2 + Math.cos(i * 2.1) * .03, .16 + Math.sin(i * 2.1) * .03, .028) });
  }, ['pump-pilot', 'pump-ninety']);
  card({ match: /^CUP:/, text: () => 'ONE LIGHT', style: 'brass', w: .1, h: .035, p: on(-.2, .236, .022), r: [-.4, 0, 0], px: 2600 });
  stage.at('cup', on(-.2, .16, .07)); stage.at('brass', on(-.2, .16, .07));
  // the lost property drawer, pulled out
  prop(b => {
    const [x, y, z] = [B.x - .34, .66, B.z + .42];
    b.add('timber', slab(.36, .02, .26, .006), { p: [x, y, z] });
    for (const s of [-1, 1]) b.add('timber', slab(.02, .09, .26, .006), { p: [x + s * .17, y + .045, z] });
    b.add('timber', slab(.38, .12, .025, .008), { p: [x, y + .04, z + .14] });
    b.add('brass', new T.TorusGeometry(.03, .007, 8, 18, PI), { p: [x, y + .04, z + .157], r: [0, 0, PI] });
    handLantern(b, [x + .07, y + .012, z - .02], .48, { lit: false });
    b.add('rope', new T.TorusGeometry(.03, .002, 6, 20), { p: [x - .02, y + .02, z], r: [PI / 2, 0, 0] });
  }, ['pump-pilot']);
  card({ match: /^TAG: LOST PROPERTY/, text: () => 'LOST PROPERTY\nlaundry mark  ◇ T 7', w: .18, h: .095, p: [B.x - .42, .71, B.z + .58], r: [0, 0, .1], px: 2600 });
  stage.at('drawer', [B.x - .34, .69, B.z + .44]); stage.at('tag', [B.x - .4, .71, B.z + .57]);
  // two little blue sandals, buckled
  prop(b => { sandal(b, on(-.08, .14), -.25); sandal(b, on(.02, .17), .18); }, ['pump-pit', 'pump-blue']);
  stage.at('sandals', on(-.03, .15, .03), 0, undefined);
  card({ match: /^TWO LITTLE BLUE SANDALS/, text: () => 'EXHIBIT 2\nbuckled', w: .13, h: .07, p: on(.17, .22, .002), r: [-PI / 2, -.15, 0], px: 2600 });
  // the almanac: a whole extra tide pencilled in, and the court's stamp
  prop(b => {
    b.add('wool', slab(.52, .022, .36, .008), { p: on(0, .06, .011) });
    for (const s of [-1, 1]) b.add('paper', leaf(.24, .33, .008), { p: on(s * .123, .06, .027) });
  }, ['pump-almanac']);
  card({ match: /^OPEN PAGES:/, w: .47, h: .31, px: 1900, p: on(0, .06, .038), r: [-PI / 2, 0, 0], draw: (g, w, h) => {
    g.fillStyle = 'rgba(60,40,20,.35)'; g.fillRect(w / 2 - 2, 0, 4, h);
    const print = { font: 'Georgia, serif', color: '#231c13', align: 'left' };
    words(g, 'TIDE ALMANAC', w * .04, h * .03, w * .42, h * .11, { ...print, align: 'center' });
    ['SPRING', 'SUMMER', 'AUTUMN', 'WINTER'].forEach((s, i) => { words(g, s, w * .05, h * (.18 + i * .19), w * .18, h * .09, print); g.fillRect(w * .26, h * (.23 + i * .19), w * .2, 3); });
    const pencil = { font: HAND, color: '#3c4048', align: 'center' };
    words(g, 'one more tide\nbetween WINTER\nand SPRING', w * .54, h * .1, w * .42, h * .5, pencil);
    g.strokeStyle = '#3c4048'; g.lineWidth = 4; g.beginPath(); g.moveTo(w * .56, h * .66);
    for (let i = 0; i <= 40; i++) g.lineTo(w * (.56 + i * .009), h * (.66 + .06 * Math.sin(i * .6))); g.stroke();
  } });
  card({ match: /^STAMP:/, clear: true, w: .24, h: .08, px: 2400, p: on(.12, .16, .042), r: [-PI / 2, .3, 0], draw: (g, w, h) => {
    g.strokeStyle = '#a0180f'; g.lineWidth = 7; g.strokeRect(6, 6, w - 12, h - 12);
    words(g, 'INADMISSIBLE', w * .06, h * .1, w * .88, h * .8, { color: '#a0180f', font: 'Impact, Georgia' });
  } });
  stage.at('pages', on(0, .08, .05));
  // the socket in the shape of a lantern foot, and three watches
  prop(b => {
    b.add('timber', slab(.22, .05, .22, .012), { p: on(-.2, .1, .025) });
    b.add('brass', new T.TorusGeometry(.062, .014, 10, 36), { p: on(-.2, .1, .052), r: [PI / 2, 0, 0] });
    for (let i = 0; i < 4; i++) b.add('brass', slab(.02, .018, .03), { p: on(-.2 + Math.cos(i * PI / 2) * .046, .1 + Math.sin(i * PI / 2) * .046, .052), r: [0, -i * PI / 2, 0] });
    b.add('tar', new T.CircleGeometry(.047, 24).rotateX(-PI / 2), { p: on(-.2, .1, .051) });
  }, ['spire-reserve']);
  card({ match: /^SOCKET by the desk/, text: () => 'RESERVE', style: 'brass', w: .11, h: .035, p: on(-.2, .213, .03), px: 2600 });
  prop(b => { for (const [dx, dz] of [[.34, .2], [.46, .12], [.44, .27]]) { b.add('brass', cyl(.036, .036, .014, 24), { p: on(dx - .1, dz - .03, .007) }); b.add('paper', new T.CircleGeometry(.029, 24).rotateX(-PI / 2), { p: on(dx - .1, dz - .03, .015) }); b.add('tar', slab(.003, .001, .022), { p: on(dx - .1, dz - .038, .016), r: [0, dx * 9, 0] }); } }, ['spire-reserve']);
  stage.at('socket', on(-.2, .1, .06)); stage.at('watches', on(.32, .15, .02));
  // the recording disc, the needle held above it
  prop(b => {
    b.add('timber', slab(.32, .07, .28, .012), { p: on(-.1, .08, .035) });
    b.add('bakelite', cyl(.12, .12, .008, 40), { p: on(-.12, .08, .076) });
    b.add('brass', cyl(.028, .028, .012, 20), { p: on(-.12, .08, .08) });
    for (const q of [.05, .075, .1]) b.add('tar', new T.TorusGeometry(q, .0012, 4, 48), { p: on(-.12, .08, .081), r: [PI / 2, 0, 0] });
    rod(b, 'brass', on(.04, -.03, .07), on(.04, -.03, .14), .008);
    rod(b, 'brass', on(.04, -.03, .14), on(-.09, .1, .12), .006);
    b.add('iron', new T.ConeGeometry(.006, .03, 8), { p: on(-.092, .102, .104), r: [PI, 0, 0] });
  }, ['spire-needle', 'spire-trickle']);
  card({ match: /^RECORDING DISC/, text: () => 'TOWER · SIDE ONE', style: 'paper', w: .15, h: .045, p: on(-.1, .222, .04), px: 2600 });
  stage.at('needle', on(-.1, .09, .1)); stage.at('disc', on(-.12, .08, .08)); stage.at('desk', on(0, .1, .02));
  // a canvas sack with a tag
  prop(b => {
    b.add('burlap', lathe([[0, 0], [.1, .005], [.125, .07], [.1, .17], [.045, .21], [.062, .26], [0, .25]], 18), { p: on(.28, .02) });
    b.add('rope', new T.TorusGeometry(.05, .008, 6, 20), { p: on(.28, .02, .208), r: [PI / 2, 0, 0] });
  }, ['spire-trickle']);
  card({ match: /^CANVAS SACK tagged/, text: () => 'T. VENN', w: .14, h: .07, p: on(.3, .16, .13), r: [-.2, 0, -.15], px: 2600 });
  stage.at('sack', on(.28, .1, .13)); stage.at('pencil', on(.05, .2, .02));
  // a tray of brass handles and little doors, each tied with a name
  prop(b => {
    b.add('timber', slab(.62, .025, .36, .008), { p: on(0, .06, .012) });
    for (const s of [-1, 1]) { b.add('timber', slab(.62, .05, .02, .006), { p: on(0, .06 + s * .17, .03) }); b.add('timber', slab(.02, .05, .36, .006), { p: on(s * .3, .06, .03) }); }
    for (let i = 0; i < 4; i++) {
      b.add('brass', new T.TorusGeometry(.045, .01, 8, 20, PI), { p: on(-.21 + i * .14, -.02, .034), r: [-PI / 2, 0, (i - 1.5) * .3] });
      b.add('brass', slab(.08, .016, .1, .005), { p: on(-.21 + i * .14, .14, .033), r: [0, (r() - .5) * .5, 0] });
      b.add('iron', new T.SphereGeometry(.008, 8, 6), { p: on(-.19 + i * .14, .14, .045) });
    }
  }, ['spire-donors']);
  const names = ['A. Hobb', 'the Ferrows', 'Old Ness', 'R. Calder'];
  names.forEach((name, i) => card({ match: /^TRAY of brass/, text: () => name, w: .11, h: .05, p: on(-.21 + i * .14, .06 + (i % 2) * .02, .033), r: [-PI / 2, (i % 2 ? .25 : -.2), 0], px: 2600 }));
  stage.at('handle', on(0, .06, .04)); stage.at('tray', on(0, .06, .04));
  stage.at('tags', on(0, .06, .04), 0, undefined, ['spire-donors']);
  // the set on the bench, three brass tags on their ring
  const radio = L.createBatch(kit);
  radio.model(models.vintage_radio_transceiver, { p: on(-.36, -.08), r: [0, .5, 0], s: .75 });
  const set1 = new T.Group();
  radio.build(set1);
  group.add(set1);
  stage.show(set1, ['spire-orders', 'ferry-landings']);
  stage.at('radio', on(-.34, -.04, .17), .5);
  const tags = ['BATHS', 'BRIDGE', 'DOCK 9'];
  prop(b => {
    b.add('iron', new T.TorusGeometry(.04, .005, 6, 24), { p: on(.1, .2, .005), r: [PI / 2, 0, 0] });
    tags.forEach((_, i) => b.add('brass', cyl(.052, .052, .006, 28), { p: on(.02 + i * .11, .25, .003) }));
  }, ['ferry-landings']);
  tags.forEach((name, i) => card({ match: /^THREE BRASS TAGS/, text: () => name, style: 'brass', w: .09, h: .09, px: 3000, p: on(.02 + i * .11, .25, .008), r: [-PI / 2, 0, 0], geometry: new T.CircleGeometry(.046, 28) }));
  stage.at('tags', on(.13, .24, .01), 0, undefined, ['ferry-landings']);

  // ---------- the wall telephone, the tide calendar, the reservoir map ----------
  const post = [-2.08, 1.4, -1.22];
  const phone = L.createBatch(kit);
  stand(phone, post[0], 1.2, post[2] - .06);
  phone.add('timber', slab(.3, .42, .05, .012), { p: [post[0], post[1], post[2] - .04] });
  phone.model(models.vintage_telephone_wall_clock, { p: [post[0], post[1] - .17, post[2] - .012], s: .78 });
  phone.build(group);
  stage.at('phone', [post[0], post[1], post[2] + .1]);
  both({ always: 'TIDE CARD\n01:00  low\n02:10  HIGH\n03:20  low', w: .24, h: .3, p: [-3.06, 1.36, -1.19], r: [0, .22, 0] });
  prop(b => { stand(b, -3.06, 1.2, -1.22); });
  stage.at('calendar', [-3.06, 1.36, -1.18], .22);
  stage.show(prop(b => { stand(b, -3.62, 1.1, -.8); b.add('timber', slab(.62, .46, .03, .01), { p: [-3.62, 1.28, -.83], r: [0, .55, 0] }); }), ['spire-orders']);
  card({ ids: ['spire-orders'], always: 'map', w: .56, h: .4, px: 1500, p: [-3.61, 1.28, -.813], r: [0, .55, 0], draw: (g, w, h) => {
    g.strokeStyle = '#2c4a66'; g.lineWidth = 9; g.beginPath(); g.ellipse(w * .26, h * .34, w * .14, h * .16, .4, 0, 7); g.stroke(); g.fillStyle = 'rgba(60,100,130,.45)'; g.fill();
    g.beginPath(); g.moveTo(w * .36, h * .44); g.bezierCurveTo(w * .5, h * .5, w * .45, h * .8, w * .8, h * .82); g.stroke();
    words(g, 'HILL RESERVOIR', w * .06, h * .04, w * .44, h * .12); words(g, 'LOW BELL', w * .56, h * .86, w * .38, h * .11); words(g, 'SEA GATE', w * .6, h * .32, w * .34, h * .11);
    g.fillStyle = '#1d1812'; for (let i = 0; i < 40; i++) g.fillRect(w * (.62 + (i % 8) * .04), h * (.58 + Math.floor(i / 8) * .045), w * .024, h * .024);
  } });
  stage.at('map', [-3.6, 1.28, -.8], .55);

  // ---------- the lift over the pit, the hatch in the floor ----------
  const lift = [1.78, 1.55, -2.15];
  stage.show(prop(b => {
    const [x, y, z] = lift;
    for (const s of [-.36, .36]) for (const t of [-.36, .36]) rod(b, 'iron', [x + s, y - .55, z + t], [x + s, y + .55, z + t], .016);
    for (const dy of [-.55, .55]) { b.add('plate', slab(.78, .05, .78, .012), { p: [x, y + dy, z] }); }
    for (let i = -.27; i <= .28; i += .09) for (const t of [-.36, .36]) { rod(b, 'iron', [x + i, y - .53, z + t], [x + i, y + .53, z + t], .005); rod(b, 'iron', [x + t, y - .53, z + i], [x + t, y + .53, z + i], .005); }
    chain(b, [[x, y + .57, z], [x + .05, y + 1.9, z], [x, y + 4.2, z]], .045);
    for (let i = 0; i < 7; i++) handLantern(b, [x - .22 + (i % 4) * .15, y - .52, z - .1 + Math.floor(i / 4) * .24], .72);
  }), ['pump-lift']);
  stage.at('lift', lift); stage.at('up', [lift[0], lift[1] + .5, lift[2]]);
  stage.show(prop(b => {
    b.add('plate', slab(.8, .03, .8, .01), { p: [.25, .016, .95] });
    b.add('iron', new T.TorusGeometry(.09, .018, 8, 26), { p: [.25, .045, 1.12], r: [PI / 2, 0, 0] });
    for (const x of [-.06, .56]) b.add('iron', slab(.05, .015, .7, .004), { p: [x, .037, .95] });
  }), ['pump-lift', 'spire-window']);
  stage.at('hatch', [.25, .05, .95]);

  // ---------- green doors to the hill, and the trays of lights ----------
  const D = new T.Group();
  D.position.set(-3.72, 0, .55);
  D.rotation.y = .55;
  group.add(D);
  const doors = L.createBatch(kit);
  for (const x of [-.42, .42]) {
    doors.add('greenPaint', slab(.8, 2.05, .07, .014), { p: [x, 1.025, 0] });
    for (const y of [.5, 1.45]) doors.add('greenPaint', slab(.6, .66, .03, .012), { p: [x, y, .045] });
    doors.add('brass', new T.SphereGeometry(.035, 14, 10), { p: [x * .22, 1.02, .07] });
  }
  for (const x of [-.9, .9]) doors.add('girder', slab(.12, 2.3, .16, .02), { p: [x, 1.15, 0] });
  doors.add('girder', slab(1.92, .14, .18, .02), { p: [0, 2.3, 0] });
  doors.add('brass', new T.TorusGeometry(.055, .014, 10, 28), { p: [.56, 1.3, .1] });
  rod(doors, 'brass', [.56, 1.245, .1], [.56, 1.05, .1], .013);
  for (const [dy, w] of [[1.06, .055], [1.1, .035]]) doors.add('brass', slab(w, .022, .016), { p: [.56 + w / 2, dy, .1] });
  doors.add('iron', new T.SphereGeometry(.014, 10, 8), { p: [.56, 1.37, .08] });
  doors.build(D);
  card({ match: /^GREEN DOORS:/, text: () => 'HILL — DIRECTOR ONLY', style: 'enamel', w: .9, h: .2, p: [0, 1.82, .075], parent: D });
  stage.show(D, ['pump-lottery', 'pump-jam']);
  D.updateMatrixWorld(true);
  const onDoor = (x, y, z) => V(x, y, z).applyMatrix4(D.matrixWorld).toArray();
  stage.at('door', onDoor(0, 1.5, .08), .55);
  stage.at('key', onDoor(.56, 1.18, .1), .55);
  stage.at('floor', [.3, .02, .6]);
  const trays = [-2.85, 0, 1.45];
  stage.show(prop(b => {
    for (let i = 0; i < 3; i++) {
      const y = .55 + i * .28, z = trays[2] + i * .06;
      b.add('plate', slab(.62, .02, .3, .008), { p: [trays[0], y, z] });
      b.add('plate', slab(.62, .05, .02, .006), { p: [trays[0], y + .025, z + .15] });
      for (let k = 0; k < 4; k++) handLantern(b, [trays[0] - .22 + k * .147, y + .012, z], .6, { lit: (i + k) % 3 === 0 });
    }
    for (const x of [-.33, .33]) rod(b, 'iron', [trays[0] + x, 0, trays[2] - .12], [trays[0] + x, 1.3, trays[2] - .12], .018);
  }), ['pump-lottery']);
  stage.at('trays', [trays[0], .9, trays[2] + .1]);
  // the winding drum: the doors' weights hang off it
  const drum = [-2.86, .92, 1.05];
  stage.show(prop(b => {
    const [x, y, z] = drum;
    b.add('girder', cyl(.17, .17, .42, 24), { p: [x, y, z], r: [PI / 2, 0, 0] });
    for (const s of [-.24, .24]) { // spoked cheeks, so the rope shows
      b.add('plate', new T.TorusGeometry(.26, .028, 8, 36), { p: [x, y, z + s] });
      for (let i = 0; i < 3; i++) b.add('plate', cyl(.016, .016, .52, 8), { p: [x, y, z + s], r: [0, 0, i * PI / 3] });
    }
    for (let i = -7; i <= 7; i++) b.add('rope', new T.TorusGeometry(.176, .011, 6, 30), { p: [x, y, z + i * .024] });
    for (const s of [-.3, .3]) rod(b, 'iron', [x, 0, z + s], [x, y, z + s], .03);
    rod(b, 'iron', [x, y, z - .34], [x, y, z + .34], .022);
    chain(b, [[x + .19, y, z], [x + .2, y - .3, z], [x + .2, .42, z]], .024);
    b.add('iron', lathe([[0, 0], [.09, .01], [.1, .2], [.05, .24], [0, .24]], 20), { p: [x + .2, .14, z] });
    b.add('tar', slab(.16, .012, .1, .004), { p: [x + .36, .008, z + .06], r: [0, .5, 0] });
  }), ['pump-jam']);
  // the vault door, black with soot
  stage.show(prop(b => {
    b.add('tar', cyl(.82, .82, .12, 44), { p: [0, 1.0, 0], r: [PI / 2, 0, 0] });
    b.add('iron', new T.TorusGeometry(.84, .07, 10, 56), { p: [0, 1.0, .05] });
    b.add('iron', new T.TorusGeometry(.24, .03, 8, 36), { p: [0, 1.0, .12] });
    for (let i = 0; i < 4; i++) b.add('iron', cyl(.018, .018, .5, 8), { p: [0, 1.0, .11], r: [0, 0, i * PI / 4] });
    for (let i = 0; i < 16; i++) b.add('iron', new T.SphereGeometry(.03, 8, 6), { p: [Math.cos(i * PI / 8) * .7, 1.0 + Math.sin(i * PI / 8) * .7, .07] });
  }), ['pump-jam']).position.set(-3.45, 0, -.62);
  card({ match: /^VAULT DOOR/, text: () => 'VAULT', clear: true, color: '#b9b2a2', w: .6, h: .18, p: [-3.45, 1.52, -.48] });
  stage.at('vault', [-3.45, 1.15, -.5], 0, undefined);
  stage.at('drum', drum); stage.at('coin', on(.3, .2, .02)); stage.at('roofs', [WIN.x, 1.7, WIN.z]);

  // ---------- water, one mug each ----------
  stage.show(prop(b => {
    b.model(models.Barrel_01, { p: [3.0, 0, 1.45] });
    rod(b, 'iron', [2.72, 0, 1.72], [2.72, 1.42, 1.72], .02);
    for (let i = 0; i < 3; i++) b.add('plate', lathe([[0, 0], [.04, 0], [.048, .09], [.044, .092], [.034, .01], [0, .01]], 18), { p: [2.86 + i * .11, .93, 1.6 - i * .07] });
  }), ['pump-backward']);
  both({ match: /^SIGN: WATER/, text: () => 'WATER\nONE MUG\nPER PERSON', style: 'enamel', w: .42, h: .38, p: [2.72, 1.45, 1.745], r: [0, -.45, 0] });
  stage.at('queue', [2.72, 1.4, 1.73], -.45); stage.at('street', [2.4, 1.1, 1.9]);

  // ---------- nine blankets, a street's name chalked over each ----------
  const streets = ['LOW BELL', 'NET LOFTS', 'TAR WYND', 'SAIL ROW', 'EEL STAIR', 'PITCH LANE', 'CHANDLERY', 'COLD BATH', 'SLIPWAY'];
  stage.show(prop(b => {
    for (let i = 0; i < 6; i++) b.add('timber', slab(1.62, .035, .28, .008), { p: [-2.53, .2, 1.1 + i * .31], tint: new T.Color().setScalar(.7 + r() * .4) });
    for (const x of [-3.24, -2.53, -1.82]) b.add('timber', slab(.09, .18, 1.86, .015), { p: [x, .09, 1.87], tint: 0x807060 });
    streets.forEach((_, i) => {
      const x = -3.05 + (i % 3) * .52, z = 1.25 + Math.floor(i / 3) * .62;
      b.add('wool', slab(.42, .08, .46, .038), { p: [x, .258, z], r: [0, (r() - .5) * .25, 0], tint: new T.Color().setScalar(.7 + r() * .5) });
      b.add('wool', slab(.4, .05, .16, .024), { p: [x, .318, z - .12], r: [0, (r() - .5) * .2, 0] });
    });
  }), has('NINE STREET NAMES'));
  streets.forEach((name, i) => card({ match: /^NINE STREET NAMES/, text: () => name, clear: true, w: .44, h: .13, px: 1500, p: [-3.05 + (i % 3) * .52, .346, 1.4 + Math.floor(i / 3) * .62], r: [-PI / 2, 0, 0] }));
  stage.at('blankets', [-2.53, .32, 1.87]);

  // ---------- the empty lantern on the step ----------
  stage.show(prop(b => {
    b.add('plate', slab(.62, .12, .34, .02), { p: [0, .06, -.55] });
    handLantern(b, [0, .12, -.55], 1.1, { lit: false });
  }), ['spire-ninety']);
  card({ match: /^EMPTY LANTERN/, text: () => 'SPENT', style: 'paper', w: .11, h: .05, p: [.14, .123, -.45], r: [-PI / 2, .3, 0], px: 2600 });
  stage.at('socket', [0, .22, -.55], 0, undefined, ['spire-ninety']);
  stage.at('gates', [-.25, 1.25, -2.4], 0);
  stage.at('gate', [R[0], R[1], R[2]]);

  // ---------- the broken pane, the handset through it ----------
  card({ ids: ['spire-window'], always: '', clear: true, w: 1.1, h: 1.3, px: 700, p: [WIN.x + .1, WIN.y - .42, WIN.z + .13], draw: (g, w, h) => {
    const cx = w * .55, cy = h * .5;
    g.fillStyle = '#05080a'; g.beginPath();
    for (let i = 0; i <= 14; i++) { const a = i / 14 * PI * 2, q = (i % 2 ? .1 : .2) * w * (.8 + r() * .5); g[i ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * q, cy + Math.sin(a) * q * 1.25); }
    g.fill();
    g.strokeStyle = '#eef6f8';
    for (let i = 0; i < 13; i++) {
      let a = i / 13 * PI * 2 + r() * .3, x = cx + Math.cos(a) * w * .14, y = cy + Math.sin(a) * w * .17;
      g.lineWidth = 3.5; g.beginPath(); g.moveTo(x, y);
      for (let k = 0; k < 4; k++) { a += (r() - .5) * .5; x += Math.cos(a) * w * .1; y += Math.sin(a) * w * .1; g.lineTo(x, y); }
      g.stroke();
    }
  } });
  stage.show(prop(b => {
    const [x, y, z] = [WIN.x + .16, WIN.y - .42, WIN.z + .2];
    b.add('bakelite', new T.TorusGeometry(.13, .022, 10, 30, PI * .62), { p: [x, y - .075, z], r: [0, 0, PI * .19 + .35] });
    for (const a of [PI * .19 + .35, PI * .81 + .35]) {
      const px = x + Math.cos(a) * .13, py = y - .075 + Math.sin(a) * .13;
      b.add('bakelite', lathe([[0, 0], [.047, .002], [.05, .022], [.028, .05], [0, .052]], 20), { p: [px, py, z - .012], r: [PI / 2, 0, 0] });
      b.add('tar', new T.CircleGeometry(.03, 18), { p: [px, py, z + .042] });
    }
    b.add('tar', L.tube([[x - .1, y - .02, z + .04], [x - .18, y - .3, z + .14], [x - .05, y - .7, z + .1], [x - .2, y - 1.2, z + .04]], .007, 36, 6));
  }), ['spire-window']);
  stage.at('handset', [WIN.x + .16, WIN.y - .42, WIN.z + .2]);
  stage.at('roof', [WIN.x, WIN.y + .4, WIN.z]);
  stage.at('constable', [1.2, 1.6, -.5]); stage.at('baths', [1.2, -.6, -2.1]);
  stage.at('tunnel', [-4.6, 1.2, -3]); stage.at('wall', [-2, 1.3, -5.6]); stage.at('stairs', [-3.85, 2.2, -4.6]);
  stage.at('tower', [WIN.x, WIN.y, WIN.z]); stage.at('boat', [1.2, -.6, -2.1]); stage.at('city', [WIN.x, WIN.y, WIN.z]); stage.at('room', [0, 1.4, -2]);

  // places the lines look toward
  for (const [name, p] of /** @type {[string, number[]][]} */ ([['bench', [B.x, B.y, B.z]], ['coat', [-.55, 1.2, -.3]], ['pit', [W.x, -.4, -1.9]], ['spoke', [W.x + 1.2, 1.5, -2.6]], ['yard', [.2, 1.2, 2.6]], ['fitters', [1.6, 1.2, -2]], ['hand', [-.5, 1.1, -.2]], ['tags', on(.13, .24, .01)]])) stage.at(name, p);

  // ---------- walk-ons ----------
  const pinched = solid(new T.ConeGeometry(.007, .07, 8), 'brass');
  await Promise.all([
    stage.person('woman', 'townsfolk_4', { p: [1.5, 0, -.35], yaw: -.7, clip: 'idle_2', ids: ['spire-donors'] }),
    stage.person('clerk', 'townsfolk_5', { p: [-3.3, 0, -.15], yaw: 1.35, clip: 'docs_hold', ids: ['spire-trickle', 'spire-needle'], holding: pinched, grip: { pos: [.11, .015, .02], rot: [0, 0, PI / 2], type: 'small' } }),
    stage.person('queue', 'townsfolk_6', { p: [2.45, 0, 2.05], yaw: 2.6, clip: 'wait_1', ids: ['pump-backward'], anchor: false }),
  ]);

  // ---------- Teo's talk (sump.js view): the dial with him behind it, the water, his hand on her red wheel ----------
  const look = (p, q, at, fov, extra) => ({ from: { p, at }, to: { p: q, at }, fov, secs: 8, hold: true, ...extra });
  const TALK = {
    'little:open': look([1.86, 1.3, -.02], [1.8, 1.3, -.1], [1.38, 1.34, -.8], 31, { stand: { teo: [.72, -1.06, 1] } }),
    'little:0': look([2.9, 1.55, 1.25], [2.7, 1.5, 1.05], [-.2, .75, -2.2], 36),
    'little:1': look([-2.85, 1.53, -.02], [-2.72, 1.5, -.12], [-1.52, 1.34, -.95], 31),
    'little:choice': look([-2.1, 1.56, .95], [-2.0, 1.55, .82], [-1.33, 1.47, -.58], 24, { face: true, stand: { teo: [-1.25, -.55, -.5] } }),
  };

  // the drop that falls from the mug when the needle jumps
  return {
    view: (beat, node) => beat && TALK[node + ':' + beat.when] || null,
    setClock,
    choose,
    tick(t, needle) {
      const k = (t % 2.6) / 2.6;
      if (drips.visible) {
        drop.visible = k < .28;
        drop.position.set(G.x + .045, G.y + .33 - 9.8 * (k * 2.6) ** 2 * .5 - .06, G.z + .075);
        if (k < .1) needle.rotation.z -= .5 * Math.sin(k / .1 * PI);
      }
    },
  };
}
