// What people have carried up onto the roofs: the signs they paint there, the crate they read at, the
// tree in its tub, the lift cage under the brown water.
import * as T from 'three';
import * as L from './lib.js';
import { slab, lathe, words, chain, leaf, handLantern, propMaterials } from './city-stage.js';

const { cyl, rod, rng } = L;
const PI = Math.PI;
const HAND = '"Bradley Hand", "Segoe Print", cursive';

export async function stageHeights(kit, group, stage, models, { water }) {
  propMaterials(kit);
  kit.pbr('walnut', 'dark_wood', .9, { mean: [.15, .122, .1], roughness: .52, normal: .8 });
  kit.std('linen', { color: 0xb8b0a0, roughness: .95 });
  kit.std('plate', { color: 0x7c8486, roughness: .4, metalness: .7 });
  kit.std('pearSkin', { color: 0x8a9a34, roughness: .5 });
  kit.std('iceShard', { color: 0xd8ecf4, roughness: .06, metalness: .1, transparent: true, opacity: .75 });
  const r = rng(61);
  const card = o => stage.card(o);
  const prop = (build, ids, options) => stage.prop(build, { ids, shadows: false, ...options });
  const has = prefix => (node, entries) => entries.some(e => e.startsWith(prefix));
  const at = (n, x, y, z, ids) => stage.at(n, [x, y, z], 0, undefined, ids);
  const walk = (who, asset, p, yaw, clip, ids, o = {}) => stage.person(who, asset, { p, yaw, clip, ids, ...o });
  // on the fish crate they use for a table
  const TABLE = .545;
  const paper = (match, x, z, w, h, o = {}) => card({ match, w, h, px: 2400, p: [x, TABLE + (o.lift ?? 0), z], r: [-PI / 2, 0, 0], turn: true, ...o });

  // a thing on a post that swings to face the lens: a painted board, a slate, a slab of stone
  const stand = (x, y, z, w, h, when, o = {}) => {
    const own = prop(b => {
      b.add(o.back ?? 'planks', slab(w + .07, h + .07, .035, .012), { p: [0, y, 0] });
      for (const s of [-w * .36, w * .36]) rod(b, 'timber', [s, -.05, -.035], [s, y, -.035], .022);
    }, undefined, { turn: true });
    own.position.set(x, 0, z);
    stage.show(own, when);
    if (o.draw || o.match) card({ w, h, p: [0, y, .022], parent: own, px: 1500, ...o });
    return own;
  };
  const SIGN = [-1.22, 1.22, -.82]; // under the chimney lamp
  const sign = (prefix, w, h, o) => stand(SIGN[0], SIGN[1], SIGN[2], w, h, has(prefix), o);

  sign('SIGN: WINTER SHELTER', .66, .34, { match: /^SIGN: WINTER SHELTER/, style: 'enamel', text: () => 'WINTER SHELTER\n109 BEDS' });
  sign('CHALKBOARD', .6, .38, { match: /^CHALKBOARD:/, style: 'slate', text: () => 'SECOND\nSITTING' });
  sign('CHALK: 109', .5, .4, { match: /^CHALK: 109/, draw: (g, w, h) => {
    g.fillStyle = '#1d211f'; g.fillRect(0, 0, w, h);
    words(g, '109', w * .06, h * .06, w * .88, h * .42, { color: '#cfd2c8', font: HAND });
    g.strokeStyle = '#e8eadf'; g.lineWidth = h * .035; g.beginPath(); g.moveTo(w * .24, h * .34); g.lineTo(w * .76, h * .2); g.stroke();
    words(g, '110', w * .06, h * .5, w * .88, h * .46, { color: '#f6f8ee', font: HAND });
  } });
  sign('PAPER SIGN', .5, .34, { match: /^PAPER SIGN:/, text: () => 'BEDS\nASK AT THE DOOR' });
  sign('NEW STONE', .6, .46, { match: /^NEW STONE:/, back: 'stone', draw: (g, w, h) => {
    g.fillStyle = '#a9a49a'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 700; i++) { g.fillStyle = r() < .5 ? 'rgba(60,56,50,.2)' : 'rgba(220,216,205,.25)'; g.fillRect(r() * w, r() * h, 2 + r() * 3, 2 + r() * 2); }
    words(g, 'ALL OUR\nPEOPLE', w * .08, h * .14, w * .84, h * .72, { color: '#2b2823' });
  } });
  sign('BAKERY CARD', .44, .3, { match: /^BAKERY CARD:/, draw: (g, w, h) => {
    g.fillStyle = '#e6dcc0'; g.fillRect(0, 0, w, h);
    words(g, 'HELP WANTED', w * .06, h * .08, w * .88, h * .36);
    g.strokeStyle = '#2a2018'; g.lineWidth = h * .035; g.beginPath(); g.moveTo(w * .08, h * .27); g.lineTo(w * .92, h * .24); g.stroke();
    words(g, 'TAKEN', w * .1, h * .52, w * .8, h * .4, { color: '#a81a10', font: HAND });
  } });
  sign('DEPARTURE BOARD', .7, .34, { match: /^DEPARTURE BOARD:/, draw: (g, w, h) => {
    g.fillStyle = '#14120f'; g.fillRect(0, 0, w, h);
    words(g, 'DEPARTURES', w * .04, h * .04, w * .92, h * .2, { color: '#f1d489', font: 'Georgia' });
    words(g, 'INLAND · FIRST TRAIN', w * .04, h * .34, w * .92, h * .3, { color: '#f4efe0', font: 'ui-monospace, Menlo, monospace' });
    words(g, 'from the top of the arcade', w * .06, h * .72, w * .88, h * .18, { color: '#b8b09c', weight: '400' });
  } });
  at('board', ...SIGN); at('sign', ...SIGN);

  // ---------- on the crate ----------
  paper(/^NEWSPAPER:/, 1.42, -.72, .34, .3, { style: 'news', text: () => 'EVERY SIXTH LIGHT\nHILL AND DOCKS', lift: .004 });
  paper(/^SHOPPING LIST/, 1.42, -.72, .24, .3, { lift: .004, draw: (g, w, h) => {
    g.fillStyle = '#d3c6a0'; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(60,70,80,.18)'; g.lineWidth = 3; for (let k = 0; k < 5; k++) { g.beginPath(); g.moveTo(0, h * (.1 + k * .2)); g.bezierCurveTo(w * .3, h * (.2 + k * .2), w * .7, h * (k * .2), w, h * (.14 + k * .2)); g.stroke(); } // the chart showing through
    ['BREAD', 'CANDLES', 'MIDWIFE', 'STAIRS'].forEach((n, i) => words(g, n, w * .12, h * (.08 + i * .22), w * .76, h * .17, { font: HAND, align: 'left' }));
  } });
  prop(b => {
    for (let i = 0; i < 4; i++) b.add('paper', slab(.2, .003, .13, .001), { p: [1.4 + (r() - .5) * .05, .53 + i * .004, -.7 + (r() - .5) * .04], r: [0, (r() - .5) * .7, 0] });
  }, ['spire-dismissed']);
  paper(/^ENVELOPES covered/, 1.4, -.69, .22, .145, { lift: .006, draw: (g, w, h) => {
    g.fillStyle = '#cdb98c'; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(30,26,40,.75)'; g.lineWidth = 3;
    for (const d of [.38, .62]) { g.beginPath(); g.moveTo(w * .04, h * d); g.lineTo(w * .96, h * (d - .06)); g.stroke(); }
    for (let i = 0; i < 8; i++) for (const [y, k] of [[.12, 0], [.68, 1]]) {
      const x = w * (.06 + i * .114);
      g.strokeRect(x, h * (y - i * .006), w * .085, h * .2);
      if ((i * 3 + k) % 5 === 1) words(g, 'STICKS', x, h * (y + .05 - i * .006), w * .085, h * .1, { color: '#a81a10' });
    }
    words(g, 'our street', w * .3, h * .43, w * .4, h * .12, { font: HAND });
  } });
  at('envelope', 1.4, TABLE + .01, -.69); at('list', 1.42, TABLE, -.72); at('map', 1.49, TABLE, -.76);

  // ---------- the tub: a pear tree, its zinc tag ----------
  const TUB = [-1.75, 0, .55];
  prop(b => {
    const [x, , z] = TUB;
    b.add('planks', cyl(.27, .22, .42, 18), { p: [x, .21, z], tint: 0xb89878 });
    for (const y of [.08, .34]) b.add('iron', new T.TorusGeometry(y > .2 ? .262 : .237, .012, 6, 30), { p: [x, y, z], r: [PI / 2, 0, 0] });
    rod(b, 'bark', [x, .42, z], [x + .02, 1.05, z - .02], .03);
    for (const [a, y] of [[.3, .9], [2.2, 1.0], [4.3, .82]]) rod(b, 'bark', [x + .01, y - .1, z], [x + Math.cos(a) * .24, y + .17, z + Math.sin(a) * .2], .012);
    for (let i = 0; i < 190; i++) {
      const a = r() * PI * 2, q = Math.sqrt(r()) * .34, y = 1.08 + (r() - .5) * .44;
      b.add('leafGreen', new T.SphereGeometry(.042, 8, 6).scale(1, .16, .62), { p: [x + Math.cos(a) * q, y, z + Math.sin(a) * q * .85], r: [(r() - .5) * 1.2, r() * PI, (r() - .5)], tint: new T.Color().setScalar(.55 + r() * .9) });
    }
    b.add('pearSkin', lathe([[0, -.045], [.032, -.035], [.038, -.012], [.024, .016], [.014, .036], [0, .04]], 18), { p: [x + .2, .9, z + .16] });
    rod(b, 'bark', [x + .2, .94, z + .16], [x + .19, .99, z + .14], .004);
  }, ['pump-eighth', 'spire-pears', 'ferry-roots']);
  const tag = prop(b => b.add('plate', slab(.19, .085, .008, .003), {}), ['spire-pears'], { turn: true });
  tag.position.set(TUB[0] + .16, .7, TUB[2] + .24);
  card({ match: /^ZINC TAG/, w: .18, h: .075, p: [0, 0, .006], parent: tag, px: 3000, draw: (g, w, h) => {
    g.fillStyle = '#8f9698'; g.fillRect(0, 0, w, h);
    words(g, 'WINTER NELIS', w * .06, h * .12, w * .88, h * .5, { color: '#15191a', font: HAND });
    words(g, 'pear · grafted', w * .1, h * .62, w * .8, h * .3, { color: '#2a3032', weight: '400' });
  } });
  card({ match: /^CORK TUB/, text: () => 'FROM THE BOAT', w: .2, h: .06, style: 'brass', p: [TUB[0] + .1, .25, TUB[2] + .27], r: [0, .35, 0], px: 2400 });
  at('tree', TUB[0] + .16, .8, TUB[2] + .2); at('basin', TUB[0], .5, TUB[2]); at('orchard', TUB[0], 1.0, TUB[2]);

  // ---------- mattresses hung out with their house numbers ----------
  prop(b => {
    for (const [x, a] of [[-1.15, .06], [.15, -.05], [1.45, .04]]) {
      b.add('linen', slab(.62, .96, .14, .06), { p: [x - .15, .5, -1.5], r: [-.2, a, 0], tint: 0xc8bca8 });
      for (const y of [.28, .5, .72]) b.add('rope', cyl(.008, .008, .64, 6), { p: [x - .15, y, -1.415 - (y - .5) * .2], r: [0, a, PI / 2] });
    }
  }, ['pump-mattresses']);
  for (const [x, n] of [[-1.3, '14'], [0, '17'], [1.3, '23']]) card({ match: /^HOUSE NUMBERS/, text: () => n, style: 'enamel', w: .22, h: .17, p: [x, .66, -1.42], r: [-.2, 0, 0], px: 1600 });
  at('house', 0, .66, -1.42); at('street', 0, -.6, -4);

  // ---------- the post with ice on it and the glove; the letterbox ----------
  const POST = [1.0, 0, .9];
  prop(b => {
    const [x, , z] = POST;
    rod(b, 'timber', [x, -.1, z], [x, 1.25, z], .065);
    for (let i = 0; i < 26; i++) b.add('iceShard', new T.OctahedronGeometry(.012 + r() * .024), { p: [x + (r() - .5) * .13, .86 + r() * .3, z + (r() - .5) * .13], r: [r() * 3, r() * 3, r() * 3] });
    b.add('blueCloth', slab(.11, .13, .045, .022), { p: [x, 1.0, z + .085] });
    for (let f = 0; f < 4; f++) b.add('blueCloth', slab(.022, .075, .03, .011), { p: [x - .036 + f * .024, 1.095, z + .085] });
    b.add('blueCloth', slab(.026, .07, .03, .012), { p: [x + .072, 1.02, z + .085], r: [0, 0, -.8] });
    for (const [dx, dy] of [[-.022, .02], [.024, -.022], [0, -.002]]) {
      b.add('redEnamel', new T.SphereGeometry(.011, 10, 8), { p: [x + dx, 1.0 + dy, z + .11], s: [1.5, .8, .4] });
      b.add('redEnamel', new T.ConeGeometry(.006, .018, 8), { p: [x + dx - .018, 1.004 + dy, z + .11], r: [0, 0, PI / 2] });
    }
  }, ['ferry-glove']);
  card({ match: /^CHIPPED ICE/, text: () => 'MOORING 4', style: 'enamel', w: .2, h: .075, p: [POST[0], .72, POST[2] + .075], px: 2400, turn: false });
  at('glove', POST[0], 1.0, POST[2] + .09); at('hands', POST[0], 1.0, POST[2] + .09);
  const box = prop(b => {
    rod(b, 'timber', [0, -.05, -.05], [0, .82, -.05], .03);
    b.add('greenPaint', slab(.36, .26, .16, .03), { p: [0, .98, -.02] });
    b.add('brass', slab(.2, .022, .012, .005), { p: [0, 1.04, .062] });
  }, ['ferry-keel'], { turn: true });
  box.position.set(SIGN[0], 0, SIGN[2]);
  card({ match: /^LETTERBOX/, text: () => 'S. ADER\nNUMBER ONE', style: 'brass', w: .25, h: .11, p: [0, .945, .062], parent: box, px: 2400 });

  // ---------- the net on the crane arm ----------
  prop(b => {
    const [x, z] = [-1.3, -1.25];
    rod(b, 'timber', [x - .5, -.05, z - .1], [x - .5, 2.2, z - .1], .06);
    rod(b, 'timber', [x - .5, 2.15, z - .1], [x + .4, 2.3, z + .1], .045);
    for (let i = -4; i <= 4; i++) {
      rod(b, 'rope', [x + .3, 2.26, z + .08], [x + .3 + i * .11, 1.0 + Math.abs(i) * .03, z + .08 + (4 - Math.abs(i)) * .03], .006);
    }
    for (const y of [1.05, 1.28, 1.51, 1.74]) chain(b, [[x - .14 + (y - 1) * .2, y, z + .1], [x + .3, y - .04, z + .2], [x + .74 - (y - 1) * .2, y, z + .1]], .006, 'rope');
    for (let i = 0; i < 9; i++) rod(b, 'redEnamel', [x + .2 + i * .022, 1.3 + (i % 2) * .08, z + .2], [x + .22 + i * .022, 1.38 - (i % 2) * .08, z + .2], .006); // where it has been darned
  }, ['ferry-catch']);
  const free = stand(-.35, 1.0, -1.2, .44, .16, has('NET on the crane'), { match: /^NET on the crane/, text: () => 'LIFT, NO CHARGE' });
  free.userData.yaw = 0;
  at('net', -1.0, 1.4, -1.05); at('crane', -1.0, 1.7, -1.15);

  // ---------- eight little trees in turf, and the notice lying down ----------
  prop(b => {
    for (let i = 0; i < 8; i++) {
      const x = -1.35 + (i % 4) * .34, z = -1.45 + Math.floor(i / 4) * .34;
      b.add('leafGreen', slab(.3, .05, .3, .02), { p: [x, .02, z], tint: 0x8aa860 });
      rod(b, 'bark', [x, .02, z], [x + (r() - .5) * .04, .4, z], .012);
      for (let k = 0; k < 30; k++) b.add('leafGreen', new T.SphereGeometry(.028, 8, 6).scale(1, .2, .6), { p: [x + (r() - .5) * .2, .34 + r() * .22, z + (r() - .5) * .2], r: [(r() - .5), r() * PI, (r() - .5)], tint: new T.Color().setScalar(.7 + r() * .7) });
    }
    rod(b, 'timber', [.05, .05, -1.12], [.34, .07, -.98], .016);
    b.add('planks', slab(.5, .03, .24, .01), { p: [.46, .06, -.95], r: [0, -.45, .12] });
  }, ['ferry-roots']);
  card({ match: /^EIGHT TREES/, text: () => 'KEEP OFF\nTHE GRASS', w: .46, h: .2, p: [.46, .092, -.95], r: [-PI / 2, -.45, 0], turn: true });

  // ---------- the lift cage, under the brown water off the eaves ----------
  const cage = prop(b => {
    for (let i = -4; i <= 4; i++) for (const s of [-.45, .45]) {
      b.add('iron', cyl(.016, .016, 1.3, 8), { p: [i * .11, .2, s] });
      b.add('iron', cyl(.016, .016, 1.3, 8), { p: [s, .2, i * .11] });
    }
    for (const y of [.85, .15]) for (const s of [-.45, .45]) { b.add('iron', slab(.94, .06, .05, .012), { p: [0, y, s] }); b.add('iron', slab(.05, .06, .94, .012), { p: [s, y, 0] }); }
    chain(b, [[0, .85, 0], [.1, 1.8, .3], [.25, 3.2, .9]], .045);
    handLantern(b, [-.7, .55, .2], 1.2);
    b.add('planks', slab(.3, .06, .3, .02), { p: [-.7, .52, .2] });
  }, ['ferry-note']);
  cage.position.set(.4, water - .25, -5.0);
  // the murk the water has turned, over the foot of it
  const murk = new T.Mesh(kit.own(new T.CircleGeometry(1.5, 40).rotateX(-PI / 2)), kit.own(new T.MeshStandardMaterial({ color: 0x4a3420, roughness: .12, transparent: true, opacity: .82, depthWrite: false })));
  murk.position.set(.4, water + .12, -5.0);
  group.add(murk);
  stage.show(murk, ['ferry-note']);
  card({ match: /^EMPTY LIFT CAGE/, text: () => 'CAGE 2', style: 'enamel', w: .34, h: .14, p: [.4, water + .42, -4.52], glow: .2, px: 1200 });
  at('cage', .4, water + .45, -4.7);

  // ---------- the pipes, the valve and its listening tube ----------
  const VALVE = [1.0, 0, -.75];
  prop(b => {
    const [x, , z] = VALVE;
    rod(b, 'iron', [x, -.1, z], [x, .8, z], .05);
    rod(b, 'iron', [x - .4, .1, z], [x + .45, .1, z - .2], .05);
    rod(b, 'iron', [x, .8, z], [x, .8, z + .08], .03);
    b.add('redPaint', new T.TorusGeometry(.14, .018, 10, 36), { p: [x, .8, z + .08] });
    for (let i = 0; i < 4; i++) rod(b, 'redPaint', [x, .8, z + .08], [x + Math.cos(i * PI / 2) * .14, .8 + Math.sin(i * PI / 2) * .14, z + .08], .009);
    b.add('brass', cyl(.075, .075, .045, 28), { p: [x, 1.03, z], r: [PI / 2, 0, 0] });
    b.add('paper', new T.CircleGeometry(.063, 28), { p: [x, 1.03, z + .025] });
    rod(b, 'tar', [x, 1.03, z + .028], [x + .045, 1.065, z + .028], .004);
    b.add('brass', L.tube([[x - .05, .5, z], [x - .24, .8, z + .06], [x - .28, 1.05, z + .1], [x - .22, 1.16, z + .14]], .014, 32, 8));
    b.add('brass', lathe([[.014, 0], [.018, .03], [.04, .06], [.058, .065]], 24), { p: [x - .22, 1.16, z + .14], r: [.9, 0, -.5] });
  }, ['pump-garden']);
  at('valve', VALVE[0], .95, VALVE[2] + .05); at('tube', VALVE[0] - .2, 1.18, VALVE[2] + .14); at('pipe', VALVE[0], .3, VALVE[2]);

  // ---------- a winch, a rope on the post, a throttle lever ----------
  const winch = prop(b => {
    b.add('iron', slab(.46, .05, .3, .015), { p: [0, .03, 0] });
    for (const s of [-.17, .17]) b.add('iron', slab(.04, .42, .2, .012), { p: [s, .26, 0] });
    b.add('timber', cyl(.07, .07, .3, 20), { p: [0, .4, 0], r: [0, 0, PI / 2] });
    for (let i = -5; i <= 5; i++) b.add('rope', new T.TorusGeometry(.078, .012, 8, 24), { p: [i * .022, .4, 0], r: [0, PI / 2, 0] });
    rod(b, 'iron', [.19, .4, 0], [.26, .4, 0], .016); rod(b, 'iron', [.26, .4, 0], [.26, .54, .06], .012);
    b.add('walnut', cyl(.018, .018, .09, 10), { p: [.3, .54, .06], r: [0, 0, PI / 2] });
    b.add('rope', L.tube([[0, .47, .03], [0, .5, .3], [0, .1, .55], [0, -.3, .9]], .012, 30, 6));
  }, ['pump-stew'], { turn: true });
  winch.position.set(1.0, 0, -1.1);
  at('winch', 1.0, .42, -1.1);
  prop(b => {
    const [x, z] = [1.0, .9];
    rod(b, 'timber', [x, -.1, z], [x, .85, z], .07);
    for (let i = 0; i < 5; i++) b.add('rope', new T.TorusGeometry(.085, .019, 8, 26), { p: [x, .5 + i * .04, z], r: [PI / 2 + (r() - .5) * .1, 0, 0] });
    b.add('rope', L.tube([[x + .08, .6, z], [x + .3, .4, z + .4], [x + .6, -.3, z + 1.4], [x + 1.0, -1.6, z + 3]], .02, 40, 6));
  }, ['pump-tow']);
  at('rope', 1.0, .62, .9);
  const throttle = prop(b => {
    b.add('walnut', slab(.3, .5, .2, .03), { p: [0, .25, 0] });
    b.add('brass', slab(.16, .03, .12, .01), { p: [0, .515, 0] });
    rod(b, 'brass', [0, .52, 0], [0, .76, .08], .014);
    b.add('redEnamel', new T.SphereGeometry(.035, 16, 12), { p: [0, .775, .085] });
  }, ['ferry-glove'], { turn: true });
  throttle.position.set(-1.1, 0, -.9);
  at('throttle', -1.1, .68, -.85);

  // ---------- the telephone; the coin; the gate, the steps, the galley, the line ----------
  prop(b => {
    const [x, y, z] = [1.4, .524, -.7];
    b.add('bakelite', slab(.16, .06, .12, .024), { p: [x, y + .03, z] });
    b.add('bakelite', new T.TorusGeometry(.07, .012, 8, 24, PI), { p: [x, y + .075, z], s: [1, .5, 1] });
    for (const s of [-1, 1]) b.add('bakelite', cyl(.024, .028, .032, 16), { p: [x + s * .07, y + .078, z] });
  }, ['pump-porter']);
  at('phone', 1.4, .6, -.7);

  // lines said of places out over the water
  for (const [name, p] of /** @type {[string, number[]][]} */ ([['bridge', [0, -1.2, -5]], ['gate', [.3, -1.4, -6]], ['steps', [1.6, -.4, -3.2]], ['gap', [0, -.8, -3]], ['galley', [-1.0, water + .3, -4.9]], ['line', [-1.2, water + .5, -4.95]], ['boat', [.9, water + .4, 5.0]], ['boats', [-1.2, water + .4, -5]], ['far-side', [-3, 0, -20]], ['market', [-6, -1, -14]], ['hill', [-10, 1, -30]], ['valley', [0, -2, -12]], ['viaduct', [11, -1, -9]], ['reeds', [13, -1.5, -16]], ['roofs', [1.5, -.5, -13]], ['roof', [-.4, 0, -.9]], ['mud', [.3, .02, .9]], ['window', [-9.5, -1, -7]], ['train', [5.6, 1, -3.2]], ['arcade', [2.6, 0, -5.5]], ['palms', [-9.5, -.6, -7]], ['bedroom', [-1.6, .3, .7]], ['door', [-2.75, .9, -.7]]])) at(name, ...p);

  // ---------- who has climbed up ----------
  await Promise.all([
    walk('porter', 'townsfolk_3', [-1.9, 0, .2], 1.4, 'docs_hold', ['pump-porter']),
    walk('girl', 'townsfolk_1', [-1.55, 0, .75], 2.0, 'idle_2', ['pump-porter'], { size: .7 }),
    walk('woman', 'townsfolk_4', [-1.7, 0, -.15], 1.5, 'idle_2', ['pump-stew', 'ferry-note', 'ferry-roof', 'ferry-keel', 'ferry-roots']),
    walk('nurse', 'townsfolk_6', [-1.6, 0, -.3], 1.5, 'docs_hold', ['ferry-island']),
    walk('watchman', 'townsfolk_2', [2.05, 0, .3], -1.6, 'wave_1', ['ferry-clock', 'ferry-catch']),
    walk('householder', 'townsfolk_5', [-2.1, 0, .95], 2.3, 'wait_2', ['pump-tow', 'pump-mattresses'], { anchor: false }),
  ]);
  for (const [who, p] of /** @type {[string, number[]][]} */ ([['porter', [-1.9, 1.6, .2]], ['girl', [-1.55, 1.12, .75]], ['woman', [-1.7, 1.6, -.15]], ['nurse', [-1.6, 1.6, -.3]], ['watchman', [2.05, 1.6, .3]]])) if (!stage.anchors[who]) at(who, ...p);
  for (const who of ['boy', 'family', 'guests', 'bride', 'people', 'children', 'families', 'householders']) at(who, -1.7, who === 'children' || who === 'boy' ? .9 : 1.45, .4);
  return {};
}
