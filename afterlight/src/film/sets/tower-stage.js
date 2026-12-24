// What the signal tower shows for the story: three jacks, the order with its empty witness line, the
// notice a night clerk tears down, the lines out to the boat and the jetty, and a year on.
import * as T from 'three';
import * as L from './lib.js';
import { slab, lathe, words, chain, leaf, handLantern, propMaterials } from './city-stage.js';
import { makeClockFace } from './clock.js';

const { cyl, rod, rng } = L;
const PI = Math.PI;
const HAND = '"Bradley Hand", "Segoe Print", cursive';
const DESK = .781;

export async function stageTower(kit, group, stage, models, { radius, doorTurn }) {
  propMaterials(kit);
  const r = rng(47);
  const card = o => stage.card(o);
  const prop = (build, ids, options) => stage.prop(build, { ids, shadows: false, ...options });
  const has = prefix => (node, entries) => entries.some(e => e.startsWith(prefix));
  const at = (n, x, y, z, ids) => stage.at(n, [x, y, z], 0, undefined, ids);
  const walk = (who, asset, p, yaw, clip, ids, o = {}) => stage.person(who, asset, { p, yaw, clip, ids, ...o });
  const paper = (match, x, z, w, h, o = {}) => card({ match, w, h, px: 2400, p: [x, o.y ?? DESK + .012 + (o.lift ?? 0), z], r: [-PI / 2, 0, 0], turn: true, ...o });
  const white = m => { m.geometry.setAttribute('color', new T.BufferAttribute(new Float32Array(m.geometry.attributes.position.count * 3).fill(1), 3)); return m; };

  // a board on an iron stand that swings to face the lens
  const stand = (x, y, z, w, h, when, o = {}) => {
    const own = prop(b => {
      b.add('walnut', slab(w + .07, h + .07, .028, .01), { p: [0, y, 0] });
      rod(b, 'iron', [0, 0, -.03], [0, y - h / 2, -.03], .014);
      b.add('iron', lathe([[0, 0], [.14, 0], [.12, .022], [.03, .042], [0, .042]]), { p: [0, 0, -.03] });
    }, undefined, { turn: true });
    own.position.set(x, 0, z);
    stage.show(own, when);
    if (o.draw || o.match) card({ w, h, p: [0, y, .018], parent: own, px: 1500, ...o });
    return own;
  };

  // ---------- the clock over the lines ----------
  const post = prop(b => {
    rod(b, 'iron', [0, 0, -.05], [0, 1.6, -.05], .018);
    b.add('brass', new T.TorusGeometry(.17, .022, 10, 40), { p: [0, 1.72, 0] });
    b.add('bakelite', cyl(.175, .175, .05, 40), { p: [0, 1.72, -.03], r: [PI / 2, 0, 0] });
  }, undefined, { turn: true });
  post.position.set(-1.35, 0, -1.75);
  const clock = makeClockFace(kit, .155);
  clock.mesh.material.emissiveIntensity = .25;
  clock.mesh.position.set(0, 1.72, .006);
  post.add(clock.mesh);
  at('clock', -1.35, 1.72, -1.75);

  // ---------- three jacks, three coloured cords ----------
  const jacks = prop(b => {
    b.add('walnut', slab(.34, .1, .12, .02), { p: [0, .05, 0] });
    for (const [i, cord] of /** @type {[number, string][]} */ ([[-1, 'cordRed'], [0, 'cordGreen'], [1, 'tar']])) {
      b.add('brass', new T.TorusGeometry(.022, .007, 8, 18), { p: [i * .1, .103, 0], r: [PI / 2, 0, 0] });
      b.add('brass', cyl(.012, .012, .05, 10), { p: [i * .1, .125, 0] });
      b.add(cord, cyl(.017, .017, .05, 12), { p: [i * .1, .165, 0] });
      b.add(cord, L.tube([[i * .1, .185, 0], [i * .1, .22, -.05], [i * .13, .1, -.12], [i * .16, .005, -.16]], .007, 24, 6));
    }
  }, ['spire-entry'], { turn: true });
  jacks.position.set(.22, DESK, -.56);
  card({ match: /^THREE JACKS/, w: .32, h: .07, p: [0, .046, .063], parent: jacks, px: 2400, draw: (g, w, h) => {
    g.fillStyle = '#e4dcc4'; g.fillRect(0, 0, w, h);
    [['KITCHENS', '#a81a10'], ['CALLS', '#1c6a34'], ['GATES', '#141210']].forEach(([label, color], i) => words(g, label, w * (i / 3 + .015), h * .1, w * .3, h * .8, { color }));
  } });
  at('jacks', .22, DESK + .1, -.56);

  // ---------- the orders, on the desk; the pen; the notebook ----------
  const order = (match, title, body, foot) => paper(match, -.4, -.58, .22, .29, { draw: (g, w, h) => {
    g.fillStyle = '#e2dabf'; g.fillRect(0, 0, w, h);
    words(g, title, w * .07, h * .03, w * .86, h * .13);
    words(g, body, w * .09, h * .2, w * .82, h * .44, { weight: '400' });
    words(g, foot, w * .07, h * .7, w * .86, h * .12);
    g.fillStyle = '#2a241c'; g.fillRect(w * .1, h * .87, w * .8, 3);
  } });
  order(/^ORDER under her wrist/, 'ORDER 0133', 'Cut the hill line.\nHold the lower\nstairs dark.', 'WITNESS:');
  order(/^ORDER: OPEN THE SEA GATE/, 'ORDER', 'OPEN THE\nSEA GATE.', 'WITNESS: ______');
  order(/^ORDER, director/, 'DIRECTOR’S COPY', 'Flood Low Bell\nif the pumps fail.', 'signed  E. Voss');
  prop(b => {
    b.add('redEnamel', new T.SphereGeometry(.012, 10, 8), { p: [-.4, DESK + .026, -.71] });
    b.add('brass', cyl(.0016, .0016, .02, 6), { p: [-.4, DESK + .016, -.71] });
  }, ['spire-stay']);
  prop(b => {
    rod(b, 'bakelite', [-.25, DESK + .022, -.5], [-.14, DESK + .022, -.55], .008);
    b.add('brass', cyl(.001, .008, .03, 8), { p: [-.263, DESK + .022, -.494], r: [0, .43, PI / 2] });
    b.add('tar', new T.CircleGeometry(.012, 12).rotateX(-PI / 2), { p: [-.272, DESK + .0125, -.49] });
  }, ['spire-pledge', 'spire-entry']);
  at('order', -.4, DESK, -.58); at('pen', -.2, DESK + .03, -.52); at('desk', -.2, DESK, -.7);
  prop(b => {
    b.add('redPaint', slab(.3, .018, .21, .006), { p: [-.4, DESK + .009, -.58] });
    for (const s of [-1, 1]) b.add('paper', leaf(.14, .19, .005), { p: [-.4 + s * .071, DESK + .022, -.58] });
  }, ['spire-stay']);
  at('notebook', -.4, DESK + .03, -.58, ['spire-stay']);

  // ---------- the notice of light thieves, and the clerk who tears it down ----------
  const notice = stand(1.25, 1.34, -1.62, .42, .56, has('WITH THE PINK RECEIPT ONLY'), { match: /^WITH THE PINK RECEIPT ONLY/, draw: (g, w, h) => {
    g.fillStyle = '#e8e0c6'; g.fillRect(0, 0, w, h);
    words(g, 'LIGHT\nTHIEVES', w * .06, h * .02, w * .88, h * .32, { color: '#a81a10' });
    words(g, 'HOBB\nFERROW\nVENN', w * .1, h * .38, w * .8, h * .38);
    words(g, 'by order of the\nOffice of Works', w * .1, h * .8, w * .8, h * .14, { weight: '400' });
  } });
  prop(b => b.add('paper', leaf(.14, .13, .03), { p: [0, 1.57, .03], r: [PI / 2 - .5, 0, .2] }), ['spire-entry']); // its torn corner, coming away
  notice.userData.yaw = 0;
  at('notice', 1.25, 1.34, -1.62);

  // ---------- the recording disc and its needle ----------
  prop(b => {
    b.add('walnut', slab(.3, .05, .3, .012), { p: [.2, DESK + .025, -.55] });
    b.add('bakelite', cyl(.125, .125, .008, 44), { p: [.2, DESK + .056, -.55] });
    b.add('brass', cyl(.026, .026, .01, 20), { p: [.2, DESK + .057, -.55] });
    for (const q of [.05, .078, .105]) b.add('tar', new T.TorusGeometry(q, .0012, 4, 48), { p: [.2, DESK + .061, -.55], r: [PI / 2, 0, 0] });
    rod(b, 'brass', [.34, DESK + .05, -.66], [.34, DESK + .12, -.66], .008);
    rod(b, 'brass', [.34, DESK + .12, -.66], [.26, DESK + .1, -.56], .006);
    b.add('iron', cyl(.001, .006, .022, 8), { p: [.26, DESK + .086, -.56] });
  }, ['spire-needle']);
  paper(/^RECORDING DISC/, .2, -.385, .2, .05, { text: () => 'RECORD · 01:36', style: 'brass' });
  at('needle', .25, DESK + .08, -.55);

  // ---------- a telephone; the line keys with their names ----------
  prop(b => {
    const [x, y, z] = [.3, DESK, -.54];
    b.add('bakelite', slab(.17, .06, .13, .025), { p: [x, y + .03, z] });
    b.add('brass', cyl(.035, .035, .006, 24), { p: [x, y + .063, z + .015] });
    for (const s of [-1, 1]) b.add('brass', cyl(.008, .008, .03, 8), { p: [x + s * .05, y + .072, z - .03] });
    b.add('bakelite', new T.TorusGeometry(.075, .013, 8, 24, PI), { p: [x, y + .08, z - .03], s: [1, .5, 1] });
    for (const s of [-1, 1]) b.add('bakelite', cyl(.026, .03, .035, 16), { p: [x + s * .075, y + .083, z - .03] });
    b.add('cordGreen', L.tube([[x - .08, y + .03, z], [x - .16, y + .01, z - .04], [x - .12, y + .01, z - .2], [x, y - .05, z - .36]], .005, 24, 5));
  }, ['spire-needle', 'spire-orders', 'spire-stay', 'spire-seal', 'spire-reserve', 'spire-calls']);
  at('phone', .3, DESK + .06, -.54);
  // one key and lamp to a line, the live one lit
  const line = (name, label, ids) => {
    const own = prop(b => {
      b.add('walnut', slab(.24, .08, .12, .016), { p: [0, .04, 0] });
      b.add('brass', cyl(.012, .012, .08, 10), { p: [-.05, .11, 0], r: [.4, 0, 0] });
      b.add('bakelite', new T.SphereGeometry(.022, 14, 10), { p: [-.05, .148, .017] });
      b.add('brass', new T.TorusGeometry(.02, .006, 8, 18), { p: [.055, .084, 0], r: [PI / 2, 0, 0] });
      b.add('pilot', new T.SphereGeometry(.018, 14, 10), { p: [.055, .09, 0] });
    }, ids, { turn: true });
    own.position.set(.24, DESK, -.55);
    card({ always: label, ids, w: .2, h: .05, style: 'brass', p: [0, .038, .062], parent: own, px: 2600 });
    at(name, .24, DESK + .09, -.55, ids);
    if (!stage.anchors[name]) at(name, .24, DESK + .09, -.55);
  };
  line('boat', 'BOAT LINE', ['spire-calls', 'spire-bridge']);
  line('jetty', 'JETTY LINE', ['spire-jack']);
  line('market', 'MARKET LINE', ['spire-pledge']); // spare: the porter's end
  line('jack', 'FEVER WARD', ['spire-case']);
  at('market', 1.4, 1.0, -.9, ['spire-calls']);
  at('jack', .24, DESK + .09, -.55, ['spire-jack']);

  // ---------- the fever ward's lamp across the bay ----------
  const far = [.6, .35, -11];
  const red = new T.Mesh(kit.own(new T.SphereGeometry(.16, 16, 12)), kit.basic('wardLamp', { color: new T.Color(7, .9, .4), fog: false }));
  red.position.set(.../** @type {[number, number, number]} */ (far));
  group.add(red);
  stage.show(red, has('FEVER WARD'));
  card({ match: /^FEVER WARD/, text: () => 'FEVER WARD', style: 'enamel', w: 2.2, h: .5, p: [far[0], far[1] - .55, far[2]], glow: .5, px: 260 });
  at('lamp', ...far);

  // ---------- the board that says where the case goes; the evacuation board ----------
  stand(-.95, 1.36, -1.3, .48, .36, has('BOARD: COURT'), { match: /^BOARD: COURT/, style: 'slate', text: () => 'COURT\nPUMP ROOM\nVAULT' });
  stand(-.95, 1.36, -1.3, .56, .44, has('EVACUATION BOARD'), { match: /^EVACUATION BOARD/, draw: (g, w, h) => {
    g.fillStyle = '#1d211f'; g.fillRect(0, 0, w, h);
    const chalk = { color: '#e8eadf', font: HAND };
    words(g, 'EVACUATED', w * .04, h * .01, w * .92, h * .14, chalk);
    ['School steps', 'Net lofts', 'Fever ward', 'Market square', 'Low Bell'].forEach((n, i) => {
      const y = h * (.18 + i * .16);
      words(g, n, w * .06, y, w * .62, h * .13, { ...chalk, align: 'left' });
      g.strokeStyle = '#e8eadf'; g.lineWidth = 4; g.strokeRect(w * .78, y + h * .01, h * .1, h * .1);
      if (i < 3) { g.beginPath(); g.moveTo(w * .79, y + h * .06); g.lineTo(w * .82, y + h * .1); g.lineTo(w * .9, y); g.stroke(); }
    });
    g.strokeStyle = '#c83a24'; g.lineWidth = 5; g.strokeRect(w * .03, h * .65, w * .94, h * .16);
  } });
  at('board', -.95, 1.36, -1.3);

  // ---------- the reservoir map, the wireless ----------
  stand(-.95, 1.36, -1.3, .56, .42, node => node.id === 'spire-orders', { always: '', ids: ['spire-orders'], draw: (g, w, h) => {
    g.fillStyle = '#d6c9a2'; g.fillRect(0, 0, w, h);
    words(g, 'RESERVOIR AND SEA GATE', w * .04, h * .02, w * .92, h * .12);
    g.fillStyle = '#4a7488'; g.beginPath(); g.ellipse(w * .3, h * .42, w * .18, h * .18, .3, 0, 7); g.fill();
    g.strokeStyle = '#4a7488'; g.lineWidth = w * .03; g.beginPath(); g.moveTo(w * .42, h * .5); g.bezierCurveTo(w * .6, h * .55, w * .5, h * .72, w * .84, h * .74); g.stroke();
    g.strokeStyle = '#a81a10'; g.lineWidth = w * .016; g.beginPath(); g.moveTo(w * .78, h * .62); g.lineTo(w * .78, h * .86); g.stroke();
    words(g, 'reservoir', w * .15, h * .64, w * .32, h * .1, { font: HAND });
    words(g, 'SEA GATE', w * .62, h * .87, w * .34, h * .1, { color: '#a81a10' });
  } });
  at('map', -.95, 1.36, -1.3, ['spire-orders']);
  at('map', -.95, 1.36, -1.3);
  prop(b => { b.model(models.vintage_radio_transceiver, { p: [-.45, DESK, -.6], r: [0, .5, 0], s: .6 }); }, ['spire-orders', 'spire-successor']);
  at('radio', -.45, DESK + .14, -.6);

  // ---------- the hill bypass wheel ----------
  const wheel = prop(b => {
    rod(b, 'iron', [0, 0, -.08], [0, 1.05, -.08], .04);
    rod(b, 'iron', [0, 1.05, -.08], [0, 1.05, .02], .025);
    b.add('redPaint', new T.TorusGeometry(.2, .022, 12, 40), { p: [0, 1.05, .02] });
    for (let i = 0; i < 6; i++) rod(b, 'redPaint', [0, 1.05, .02], [Math.cos(i * PI / 3) * .2, 1.05 + Math.sin(i * PI / 3) * .2, .02], .01);
    b.add('brass', new T.SphereGeometry(.035, 14, 10), { p: [0, 1.05, .035] });
    b.add('iron', slab(.34, .1, .02, .006), { p: [0, .74, -.04] });
  }, ['spire-brother'], { turn: true });
  wheel.position.set(1.05, 0, -1.3);
  card({ match: /^WHEEL: HILL BYPASS/, text: () => 'HILL BYPASS', style: 'enamel', w: .32, h: .09, p: [0, .74, -.028], parent: wheel });
  at('wheel', 1.05, 1.05, -1.3, ['spire-brother']); at('fitters', 1.05, 1.0, -1.3);
  at('wheel', .3, DESK + .06, -.54);

  // ---------- the last rack and its tag ----------
  const rack = prop(b => {
    for (const y of [.86, 1.18, 1.5]) {
      b.add('walnut', slab(.66, .03, .18, .006), { p: [0, y, 0] });
      for (let i = 0; i < 4; i++) handLantern(b, [-.24 + i * .16, y + .016, 0], .62, { lit: y < 1.2 || i < 2 });
    }
    for (const x of [-.34, .34]) rod(b, 'iron', [x, 0, -.06], [x, 1.7, -.06], .016);
  }, ['spire-claims'], { turn: true });
  rack.position.set(-1.0, 0, -1.45);
  card({ match: /^RACK TAG/, text: () => '109 FAMILIES\nWAITING', w: .26, h: .13, p: [.14, 1.07, .1], parent: rack, px: 2200 });
  at('rack', -.9, 1.14, -1.35); at('lanterns', -1.0, 1.2, -1.45);

  // ---------- the channel, in grease pencil on the glass ----------
  card({ match: /^WINDOW:/, clear: true, w: .9, h: .56, p: [0, 1.5, -radius + .03], glow: .55, draw: (g, w, h) => {
    g.strokeStyle = '#f4d27a'; g.lineWidth = 7; g.lineCap = 'round';
    for (const d of [-.09, .09]) { g.beginPath(); g.moveTo(w * .03, h * (.66 + d)); g.bezierCurveTo(w * .28, h * (.1 + d), w * .46, h * (.95 + d), w * .66, h * (.45 + d)); g.bezierCurveTo(w * .78, h * (.2 + d), w * .9, h * (.3 + d), w * .97, h * (.2 + d)); g.stroke(); }
    for (const [x, y] of [[.2, .42], [.47, .66], [.73, .38]]) { g.beginPath(); g.moveTo(w * x - 12, h * y - 12); g.lineTo(w * x + 12, h * y + 12); g.moveTo(w * x + 12, h * y - 12); g.lineTo(w * x - 12, h * y + 12); g.stroke(); }
    words(g, 'bends', w * .7, h * .72, w * .26, h * .18, { color: '#f4d27a', font: HAND });
  } });

  // ---------- the harbour chain on its winch; the shutter levers ----------
  prop(b => {
    const [x, y, z] = [.24, DESK, -.56];
    b.add('iron', slab(.26, .02, .14, .006), { p: [x, y + .01, z] });
    for (const s of [-.09, .09]) b.add('iron', slab(.02, .12, .1, .006), { p: [x + s, y + .07, z] });
    b.add('brass', cyl(.035, .035, .16, 20), { p: [x, y + .1, z], r: [0, 0, PI / 2] });
    chain(b, [[x - .03, y + .1, z + .036], [x - .1, y + .03, z + .11], [x - .26, y + .02, z + .14]], .012);
  }, ['spire-bells']);
  at('chain', .18, DESK + .08, -.5);
  const levers = prop(b => {
    b.add('iron', slab(.3, .07, .14, .016), { p: [0, .035, 0] });
    for (const s of [-.07, .07]) {
      rod(b, 'brass', [s, .06, 0], [s, .2, .04], .011);
      b.add('redPaint', new T.SphereGeometry(.026, 14, 10), { p: [s, .21, .043] });
    }
  }, ['spire-shutters'], { turn: true });
  levers.position.set(.24, DESK, -.55);
  card({ always: 'MARKET SHUTTERS', ids: ['spire-shutters'], w: .24, h: .04, style: 'brass', p: [0, .033, .072], parent: levers, px: 2600 });
  at('shutter', .24, DESK + .13, -.55);

  // ---------- the road, its sign ----------
  const road = stand(1.05, 1.25, -1.45, .5, .26, has('ROAD SIGN'), { match: /^ROAD SIGN:/, style: 'enamel', text: () => 'HIGH ROAD  →\n10 yards past\nthe last stair' });
  road.userData.yaw = 0;
  at('stairs', 0, .4, -radius + .3); at('patients', 0, -.5, -radius + .3); at('water', 0, .2, -radius + .2); at('tower', 0, 1.4, -.8);

  // ---------- the brass lock and what opens it ----------
  prop(b => {
    b.add('brass', slab(.12, .1, .05, .018), { p: [-.02, DESK + .05, -.5] });
    b.add('iron', new T.TorusGeometry(.036, .011, 8, 20, PI), { p: [-.02, DESK + .1, -.5] });
    b.add('tar', new T.CircleGeometry(.01, 12), { p: [-.02, DESK + .034, -.474] });
    b.add('brass', new T.TorusGeometry(.024, .006, 8, 18), { p: [.14, DESK + .007, -.5], r: [PI / 2, 0, 0] });
    rod(b, 'brass', [.163, DESK + .007, -.5], [.25, DESK + .007, -.5], .006);
    b.add('brass', slab(.012, .006, .03, .002), { p: [.24, DESK + .007, -.485] });
  }, ['spire-seal']);
  card({ match: /^BRASS LOCK/, text: () => 'CALL SIGN', w: .09, h: .03, style: 'brass', p: [-.02, DESK + .066, -.474], px: 3600 });
  at('lock', -.02, DESK + .07, -.5); at('key', .19, DESK + .01, -.5);

  // ---------- the socket, the lantern held over it, three watches ----------
  prop(b => {
    b.add('brass', new T.TorusGeometry(.075, .014, 10, 36), { p: [.24, DESK + .012, -.55], r: [PI / 2, 0, 0] });
    b.add('tar', new T.CircleGeometry(.066, 30).rotateX(-PI / 2), { p: [.24, DESK + .004, -.55] });
    handLantern(b, [.24, DESK + .1, -.55], .95);
    for (const [i, x] of [-.46, -.36, -.26].entries()) {
      b.add('brass', cyl(.038, .038, .014, 28), { p: [x, DESK + .008, -.52 - i * .012] });
      b.add('paper', new T.CircleGeometry(.031, 28).rotateX(-PI / 2), { p: [x, DESK + .016, -.52 - i * .012] });
      rod(b, 'tar', [x, DESK + .018, -.52 - i * .012], [x + .02 * Math.cos(i), DESK + .018, -.52 - i * .012 - .02 * Math.sin(i + 1)], .0018);
    }
  }, ['spire-reserve']);
  paper(/^SOCKET by the desk/, .24, -.41, .16, .045, { text: () => 'LANTERN SOCKET', style: 'brass' });
  at('lantern', .24, DESK + .18, -.55); at('socket', .24, DESK + .02, -.55); at('watches', -.36, DESK + .02, -.53); at('gate', 0, .6, -radius + .4);

  // ---------- the chair and its plate ----------
  const chair = prop(b => {
    b.model(models.painted_wooden_chair_01, { p: [0, 0, 0] });
  }, ['spire-office']);
  chair.position.set(1.0, 0, -.75);
  chair.rotation.y = -1.1;
  const plate = prop(b => b.add('brass', slab(.25, .075, .012, .004), { p: [0, 0, 0] }), ['spire-office'], { turn: true });
  plate.position.set(.98, .93, -.74);
  card({ match: /^CHAIR PLATE/, text: () => 'DIRECTOR', style: 'brass', w: .24, h: .065, p: [0, 0, .008], parent: plate, px: 2600 });
  at('chair', .98, .93, -.74);

  // ---------- a year on: the door, the photograph, two budgets ----------
  const inward = [-Math.sin(doorTurn), -Math.cos(doorTurn)];
  const onDoor = (y, off = .09) => [-inward[0] * (radius - off), y, -inward[1] * (radius - off)];
  card({ match: /^DOOR: DIRECTOR/, w: .5, h: .15, p: onDoor(1.33, .1), r: [0, doorTurn + PI, 0], px: 1400, draw: (g, w, h) => {
    g.fillStyle = '#9a7a3a'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#b8a070'; g.fillRect(w * .02, h * .06, w * .34, h * .88); // where a word was scraped away
    g.strokeStyle = 'rgba(70,50,20,.5)'; g.lineWidth = 2;
    for (let i = 0; i < 70; i++) { const x = w * (.03 + r() * .3), y = h * (.1 + r() * .75); g.beginPath(); g.moveTo(x, y); g.lineTo(x + 22, y + 6 * r()); g.stroke(); }
    words(g, 'DIRECTOR', w * .4, h * .12, w * .56, h * .76, { color: '#1a1206' });
  } });
  at('door', ...onDoor(1.33, .1));
  const photo = stand(-.45, DESK + .14, -.62, .2, .15, has('FRAMED PHOTO'), { match: /^FRAMED PHOTO/, draw: (g, w, h) => {
    g.fillStyle = '#8c8a80'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#4c5458'; g.fillRect(0, h * .55, w, h * .45);
    g.strokeStyle = '#202326'; g.lineWidth = 5;
    for (const [x, t] of [[.16, .1], [.34, .3], [.62, -.2], [.8, .15]]) { g.beginPath(); g.moveTo(w * x, h * .66); g.lineTo(w * (x + t * .2), h * .2); g.stroke(); }
    g.fillStyle = '#17191b'; g.beginPath(); g.moveTo(w * .4, h * .6); g.lineTo(w * .7, h * .5); g.lineTo(w * .74, h * .66); g.lineTo(w * .46, h * .7); g.fill();
    words(g, 'the ferry yard', w * .08, h * .8, w * .84, h * .17, { color: '#f2efe4', font: HAND });
  } });
  photo.userData.yaw = 0;
  at('photograph', -.45, DESK + .14, -.62);
  for (const [x, title, sum] of [[-.02, 'SEA WALL', 'stone 4,000\nlabour 900\nshort: 2,100'], [.24, 'FLEET', 'eleven hulls\ncoal 3,300\nshort: 2,100']]) paper(/^DESK: two budgets/, x, -.56, .2, .28, { draw: (g, w, h) => {
    g.fillStyle = '#e4ddc4'; g.fillRect(0, 0, w, h);
    words(g, title, w * .06, h * .04, w * .88, h * .2);
    words(g, sum, w * .1, h * .34, w * .8, h * .5, { weight: '400' });
  } });
  at('papers', .11, DESK, -.56);

  // ---------- the night court sits at her desk: two pages, a red pad, one lamp ----------
  const court = ['spire-injunction'];
  prop(b => {
    b.add('iron', slab(.14, .022, .1, .008), { p: [.4, DESK + .011, -.55] });
    b.add('redEnamel', slab(.115, .012, .078, .004), { p: [.4, DESK + .026, -.55] });
    b.add('iron', slab(.14, .006, .1, .003), { p: [.4, DESK + .06, -.62], r: [-1.25, 0, 0] });
  }, court);
  for (const [x, turn] of [[.02, .06], [.2, -.05]]) card({ ids: court, always: '', w: .16, h: .23, px: 2400, p: [x, DESK + .013, -.55], r: [-PI / 2, 0, turn], draw: (g, w, h) => {
    g.fillStyle = '#e2dabf'; g.fillRect(0, 0, w, h);
    words(g, 'WITNESS\nagainst the city', w * .08, h * .05, w * .84, h * .18);
    g.strokeStyle = 'rgba(40,34,26,.55)'; g.lineWidth = 3;
    for (let i = 0; i < 6; i++) { g.beginPath(); g.moveTo(w * .1, h * (.34 + i * .065)); g.lineTo(w * (.72 + r() * .18), h * (.34 + i * .065)); g.stroke(); }
    g.fillStyle = 'rgba(168,26,16,.88)';
    g.beginPath(); g.ellipse(w * .68, h * .83, w * .09, h * .085, .25, 0, 7); g.fill();
    g.strokeStyle = 'rgba(226,218,191,.55)'; g.lineWidth = 2;
    for (let i = 1; i < 6; i++) { g.beginPath(); g.ellipse(w * .68, h * .835, w * .015 * i, h * .014 * i, .25, 0, 6); g.stroke(); }
  } });
  for (const [name, p] of /** @type {[string, number[]][]} */ ([['table', [.11, DESK, -.55]], ['pages', [.11, DESK + .02, -.55]], ['page', [.2, DESK + .02, -.55]],
    ['print', [.25, DESK + .02, -.47]], ['ink', [.4, DESK + .035, -.55]]])) at(name, ...p, court);
  stage.at('mara', [.05, 0, -.14], PI, undefined, court);

  // ---------- speaking to the whole port: her mark at the microphone, the city behind her ----------
  stage.at('speak', [-.35, 0, -1.4], .75);
  stage.at('speak-camera', [-1.28, 1.74, -.05], 2.46);
  stage.at('speak-look', [-.22, 1.45, -1.28], 0);

  // ---------- who else is up here ----------
  const slip = (tint = 'pinkPaper') => { const m = white(new T.Mesh(kit.own(leaf(.1, .15, .006)), kit.materials[tint])); group.add(m); return m; };
  await Promise.all([
    walk('magistrate', 'townsfolk_2', [.95, 0, -.6], -1.75, 'wait_2', court),
    walk('court-clerk', 'townsfolk_5', [-1.0, 0, -.55], 1.75, 'docs_hold', court, { holding: slip('paper'), grip: { pos: [.06, .03, 0], type: 'flat' }, anchor: false }),
    walk('clerk', 'townsfolk_5', [1.75, 0, -1.25], -1.75, 'point_right', ['spire-entry'], { holding: slip(), grip: { pos: [.05, .02, 0], type: 'flat' } }),
    walk('night-clerk', 'townsfolk_5', [-1.55, 0, .85], 2.0, 'docs_hold', ['spire-needle', 'spire-case', 'spire-claims'], { holding: slip('paper'), grip: { pos: [.06, .03, 0], type: 'flat' }, anchor: false }),
    walk('nurse', 'townsfolk_4', [-1.45, 0, .9], 2.2, 'idle_2', ['spire-jack']),
    walk('porter', 'townsfolk_3', [1.7, 0, -.9], -1.9, 'wait_1', ['spire-shutters', 'spire-calls']),
    walk('gatekeeper', 'townsfolk_2', [-1.9, 0, -.2], 1.6, 'wait_2', ['spire-orders']),
    walk('courier', 'townsfolk_2', [1.5, 0, 1.95], -2.5, 'idle_2', ['spire-successor']),
    walk('keeper', 'townsfolk_6', [-1.6, 0, .9], 2.2, 'wait_2', ['spire-seal']),
  ]);
  // lines said of people in the room go to them, whether or not this scene brought them on
  for (const [who, p] of /** @type {[string, number[]][]} */ ([['clerk', [-1.55, 1.55, .85]], ['nurse', [-1.45, 1.55, .9]], ['porter', [1.7, 1.55, -.9]], ['gatekeeper', [-1.9, 1.55, -.2]], ['courier', [1.5, 1.55, 1.95]], ['keeper', [-1.6, 1.55, .9]]])) {
    if (!stage.anchors[who]) at(who, ...p);
  }
  at('clerk', -1.0, 1.55, -.55, court);
  return { clock: clock.set };
}
