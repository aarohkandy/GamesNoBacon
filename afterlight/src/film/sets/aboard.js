// What the story puts on and around the Quince's foredeck: her radio, winch, hatch and throttle, and
// the things later nights name in writing (boards, tags, tickets, a dock, a landing with beds, a debt
// ship). Everything is built with the set and hidden until a scene calls for it.
import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import * as L from './lib.js';
import { quince } from './ferry.js';
import { addClockTower } from './clock.js';
import { gloveGeometry } from './hand.js';
import { FONT, text, at, group, mesh, paper, enamel, board, marks, brassTag, inHand, createWriting } from './signs.js';

const { box, cyl, tube, rng } = L;
const PI = Math.PI;
const FRONT = 2.86; // the saloon wall, facing the bow

export async function aboard(kit, deck, shore, { water, batched }) {
  const writing = createWriting(deck), ashore = createWriting(shore);
  const r = rng(91);
  const models = await kit.models(['vintage_radio_transceiver', 'planter_pot_clay']);
  /** a group of merged, tinted geometry from the set's own materials */
  const build = fill => {
    const g = new T.Group(), batch = L.createBatch(kit);
    fill(batch);
    batch.build(g);
    return g;
  };
  const show = g => (deck.add(g), g);
  const timber = kit.own(kit.materials.timber.clone()); // for loose posts, which carry no tint of their own
  timber.vertexColors = false;
  const onNode = [];
  const only = (ids, ...parts) => {
    const g = group(...parts);
    g.visible = false;
    deck.add(g);
    onNode.push([ids, g]);
    return g;
  };

  // ---- her radio on a shelf by the door, the horn over it, the clock tower out over the water ----
  const radio = models.vintage_radio_transceiver.clone(true);
  const wide = new T.Box3().setFromObject(radio).getSize(new T.Vector3());
  const scale = .34 / Math.max(wide.x, wide.z);
  radio.scale.setScalar(scale);
  if (wide.z > wide.x) radio.rotation.y = -PI / 2;
  radio.position.set(-.68, 1.03, FRONT - .12);
  radio.traverse(o => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; o.raycast = () => {}; } });
  show(radio);
  show(build(b => {
    b.add('planks', box(.46, .035, .24), { p: [-.68, 1.01, FRONT - .09] });
    for (const x of [-.87, -.49]) b.add('iron', tube([[x, .8, FRONT], [x, .97, FRONT - .14], [x, .99, FRONT - .18]], .009, 8));
    // a brass hailer on a stalk
    b.add('brass', new T.LatheGeometry([[.03, 0], [.045, .08], [.08, .17], [.15, .24], [.165, .25]].map(([x, y]) => new T.Vector2(x, y)), 24), { p: [.66, 2.18, FRONT - .02], r: [-PI / 2 + .12, 0, 0] });
    b.add('iron', tube([[.66, 1.98, FRONT], [.66, 2.12, FRONT - .02], [.66, 2.18, FRONT - .04]], .014, 8));
  }));
  show(at(enamel(kit, .2, .065, (g, W, H) => text(g, 'TALK', W / 2, H / 2 + 2, H * .6, { font: FONT.plate, weight: '800' })), [-.68, .93, FRONT - .2], [0, PI, 0]));

  const tower = addClockTower(kit, deck, { at: [-23, water - .6, -4], turn: PI / 2, height: 8.5 });
  // the transmit key held down: a lever on a brass plate, a teaspoon jammed between it and the shelf
  const steel = kit.own(new T.MeshStandardMaterial({ color: 0xd4d8dc, metalness: .85, roughness: .26 }));
  const sx = -.52, sz = FRONT - .215;
  writing.add(/^TALK SWITCH/, build(b => {
    b.add('brass', box(.07, .09, .012), { p: [sx, .925, sz + .006] });
    b.add('iron', tube([[sx, .93, sz], [sx - .004, .912, sz - .028], [sx - .006, .9, sz - .045]], .009, 8));
    b.add('brass', new T.SphereGeometry(.015, 10, 8), { p: [sx - .006, .9, sz - .045] });
  }), mesh(kit, new T.TubeGeometry(new T.CatmullRomCurve3([[sx - .085, .878, sz - .055], [sx - .02, .907, sz - .05], [sx + .03, .962, sz - .036], [sx + .046, .99, sz - .02]].map(p => new T.Vector3(...p))), 24, .0055, 8), steel, [0, 0, 0]),
  mesh(kit, new T.SphereGeometry(.026, 18, 12).scale(1.35, .85, .32), steel, [sx - .11, .867, sz - .057], [0, 0, .45]));

  // ---- winch at the bow, bilge plugs, hatch, throttle ----
  show(build(b => {
    b.add('iron', cyl(.14, .14, .46, 18), { p: [0, .26, -2.95], r: [0, 0, PI / 2] });
    for (let i = 0; i < 7; i++) b.add('rope', new T.TorusGeometry(.15, .018, 6, 24), { p: [-.15 + i * .045, .26, -2.95], r: [0, PI / 2, 0] });
    for (const x of [-.27, .27]) {
      b.add('iron', new T.CylinderGeometry(.05, .15, .34, 4), { p: [x, .17, -2.95], r: [0, PI / 4, 0] });
      b.add('iron', new T.TorusGeometry(.17, .022, 8, 28), { p: [x * 1.16, .26, -2.95], r: [0, PI / 2, 0] });
      for (let k = 0; k < 4; k++) b.add('iron', cyl(.012, .012, .32, 8), { p: [x * 1.16, .26, -2.95], r: [k * PI / 4, 0, 0] });
    }
    b.add('brass', tube([[.33, .26, -2.95], [.4, .26, -2.95], [.4, .43, -2.95], [.47, .43, -2.95]], .016, 14));
    for (const x of [-.6, -.45]) {
      b.add('brass', cyl(.045, .05, .025, 20), { p: [x, .012, -2.4] });
      b.add('brass', box(.06, .014, .016), { p: [x, .032, -2.4], r: [0, x * 9, 0] });
    }
    // hatch: a raised coaming, its lid thrown back
    for (const [w, d, x, z] of [[.74, .06, 0, -.34], [.74, .06, 0, .34], [.06, .62, -.34, 0], [.06, .62, .34, 0]]) {
      b.add('timber', new RoundedBoxGeometry(w, .11, d, 2, .012), { p: [.95 + x, .055, -1.85 + z] });
    }
    b.add('tar', box(.6, .012, .6), { p: [.95, .012, -1.85] });
    b.add('planks', new RoundedBoxGeometry(.72, .05, .72, 2, .012), { p: [.95, .38, -2.4], r: [1.3, 0, 0] });
    // throttle quadrant
    b.add('iron', cyl(.05, .09, .82, 12), { p: [1.22, .41, -1.05] });
    b.add('brass', new T.CylinderGeometry(.13, .13, .05, 24, 1, false, PI / 2, PI), { p: [1.22, .84, -1.05], r: [0, 0, PI / 2] });
    b.add('brass', tube([[1.19, .84, -1.05], [1.19, 1.0, -.99], [1.19, 1.08, -.95]], .011, 10));
    b.add('timber', new T.SphereGeometry(.033, 14, 10), { p: [1.19, 1.1, -.94] });
  }));
  show(at(enamel(kit, .18, .06, (g, W, H) => text(g, 'ASTERN \u00b7 STOP \u00b7 AHEAD', W / 2, H / 2 + 1, H * .34, { font: FONT.plate, weight: '700', max: W * .86 })), [1.155, .78, -1.05], [0, -PI / 2, 0]));
  writing.add(/^WINCH:/, at(enamel(kit, .36, .11, (g, W, H) => {
    text(g, 'FIT ONE', W / 2, H * .33, H * .3, { font: FONT.plate, weight: '800' });
    text(g, 'SEALED LIGHT', W / 2, H * .69, H * .3, { font: FONT.plate, weight: '800', max: W * .84 });
  }), [0, .5, -2.77], [-.35, 0, 0]));

  // ---- the trees: cork tubs for the ones already aboard, one quince on one of them, five more when counted ----
  batched('fruit', m => { m.visible = false; });
  const pot = new T.Box3().setFromObject(models.planter_pot_clay).getSize(new T.Vector3());
  kit.std('cork', { color: 0xffffff, roughness: .97, map: kit.own(L.canvasTexture(128, 128, g => {
    g.fillStyle = '#9b7a52'; g.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(${r() < .5 ? '60,40,22' : '200,170,125'},${.2 + r() * .5})`; g.fillRect(r() * 128, r() * 128, 1 + r() * 4, 1 + r() * 3); }
  })) });
  const tub = (b, x, z, s) => {
    const w = pot.x * .85 * s + .012, h = pot.y * 1.7 * s * .96;
    b.add('cork', new T.LatheGeometry([[w * .82, 0], [w, h * .12], [w * 1.04, h], [w * .96, h + .02], [w * .9, h - .02]].map(([a, c]) => new T.Vector2(a, c)), 24), { p: [x, 0, z] });
    for (const y of [h * .24, h * .82]) b.add('iron', new T.TorusGeometry(w * 1.035, .007, 6, 32), { p: [x, y, z], r: [PI / 2, 0, 0] });
  };
  show(build(b => {
    for (const [x, z, s] of [[1.75, 2.45, 1], [2.02, 1.75, .8], [-1.15, 2.4, .9]]) tub(b, x, z, s);
    b.add('fruit', new T.SphereGeometry(.05, 18, 14), { p: [1.84, .72, 1.6], s: [1, 1.14, 1], tint: 0xfff0a0 });
    b.add('timber', tube([[1.9, .8, 1.66], [1.85, .79, 1.61], [1.84, .77, 1.6]], .006, 8));
  }));
  writing.add(/^EIGHT TREES/, build(b => {
    const seed = rng(17);
    for (const [x, z, s] of [[2.06, 1.05, .72], [1.62, -2.0, .8], [.92, -2.7, .68], [-.95, -2.75, .72], [-1.55, -2.2, .76]]) {
      quince(b, models, seed, x, z, s, { fruit: 0, pot: false });
      tub(b, x, z, s);
    }
  }));

  // ---- paper and tags, lying where hands left them ----
  const flat = (object, p, turn = 0) => {
    object.rotation.order = 'YXZ';
    return at(object, p, [-PI / 2, turn, 0]);
  };
  // the dawn list, as she has it on the boat before it is pasted up ashore
  writing.add(/^PUBLIC LIST OF THE DEAD/, flat(paper(kit, .26, .34, (g, W, H) => {
    g.fillStyle = '#17120c';
    text(g, 'PUBLIC LIST', W / 2, H * .09, H * .075, { weight: '900', max: W * .9 });
    text(g, 'OF THE DEAD', W / 2, H * .18, H * .075, { weight: '900', max: W * .9 });
    g.fillRect(W * .08, H * .25, W * .84, 3);
    text(g, 'T. VENM', W / 2, H * .41, H * .11, { font: FONT.type, weight: '700', max: W * .8 });
    g.strokeStyle = '#9a1c14'; g.lineWidth = 6;
    g.beginPath(); g.moveTo(W * .18, H * .42); g.lineTo(W * .82, H * .39); g.stroke();
    text(g, 'T. VENN', W / 2, H * .6, H * .13, { font: FONT.hand, color: '#9a1c14', max: W * .85 });
    for (let i = 0; i < 5; i++) g.fillRect(W * .1, H * (.74 + i * .045), W * (i === 4 ? .4 : .8), 2);
  }, { torn: false, curl: .004 }), [-1.84, .476, .5], PI));
  writing.add(/^SLIP:/, flat(paper(kit, .22, .12, (g, W, H) => {
    g.fillStyle = '#2a241a';
    text(g, 'CITY REQUISITION', W / 2, H * .2, H * .15, { font: FONT.type, weight: '700', max: W * .9 });
    g.fillRect(W * .06, H * .33, W * .88, 3);
    text(g, 'VESSEL: QUINCE', W * .08, H * .48, H * .11, { font: FONT.type, align: 'left' });
    text(g, 'SIGNED BY', W * .08, H * .66, H * .11, { font: FONT.type, align: 'left' });
    text(g, 'M. VENN', W * .5, H * .76, H * .22, { font: FONT.script, color: '#1b2750' });
  }, { tint: '#d9b9a4' }), [-1.84, .475, .5], PI));
  writing.add(/^TICKET STUB/, flat(paper(kit, .24, .11, (g, W, H) => {
    g.strokeStyle = g.fillStyle = '#3a1d14';
    g.lineWidth = 6; g.strokeRect(14, 14, W - 28, H - 28);
    g.setLineDash([8, 10]); g.beginPath(); g.moveTo(W * .16, 14); g.lineTo(W * .16, H - 14); g.stroke(); g.setLineDash([]);
    text(g, 'BELLWEATHER FERRY', W * .58, H * .27, H * .13, { weight: '700', max: W * .74 });
    text(g, 'ONE PASSENGER', W * .58, H * .58, H * .24, { font: FONT.plate, weight: '800', max: W * .76 });
    text(g, '\u2116 0614', W * .58, H * .82, H * .11, { font: FONT.type });
  }, { tint: '#c9a06a', torn: false }), [-1.4, .014, 1.35], -.2));
  writing.add(/^NEWSPAPER: DIRECTOR RESIGNS/, flat(paper(kit, .34, .46, (g, W, H) => {
    g.fillStyle = '#1c160e';
    text(g, 'THE PORT EVENING POST', W / 2, H * .06, H * .035, { weight: '700', max: W * .9 });
    g.fillRect(W * .05, H * .095, W * .9, 5);
    ['DIRECTOR', 'RESIGNS', 'BY RADIO'].forEach((t, i) => text(g, t, W / 2, H * (.19 + i * .11), H * .1, { weight: '900', max: W * .9 }));
    g.fillRect(W * .05, H * .49, W * .9, 3);
    for (let c = 0; c < 3; c++) for (let l = 0; l < 30; l++) g.fillRect(W * (.07 + c * .3), H * (.53 + l * .0145), W * .26 * (l % 9 === 8 ? .5 : 1), H * .004);
  }, { tint: '#bcae8a' }), [-1.42, .012, .75], .25));
  writing.add(/^NOTICE: STOLEN/, at(paper(kit, .34, .46, (g, W, H) => {
    g.fillStyle = '#17120c';
    text(g, 'NOTICE', W / 2, H * .1, H * .07, { weight: '700' });
    text(g, 'STOLEN', W / 2, H * .26, H * .18, { font: FONT.plate, weight: '900', max: W * .9, color: '#8a1a14' });
    text(g, 'FERRY', W / 2, H * .45, H * .12, { weight: '900' });
    text(g, 'QUINCE', W / 2, H * .59, H * .12, { weight: '900', max: W * .9 });
    text(g, 'Report to the Harbour Office', W / 2, H * .74, H * .035, { font: FONT.serif, max: W * .9 });
    text(g, 'BY ORDER', W / 2, H * .84, H * .045, { weight: '700' });
  }, { tint: '#d8cca8' }), [-1.85, 1.38, -2.41]));
  // the margin of the dead man's ledger: two names, two small feet, one red stroke
  writing.add(/^NOTEBOOK MARGIN:/, flat(paper(kit, .3, .22, (g, W, H) => {
    g.strokeStyle = 'rgba(60,90,130,.5)'; g.lineWidth = 2;
    for (let y = H * .16; y < H; y += H * .1) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
    g.strokeStyle = '#a3231c'; g.lineWidth = 7; g.beginPath(); g.moveTo(W * .7, 8); g.lineTo(W * .68, H - 8); g.stroke();
    g.fillStyle = '#20242e';
    text(g, 'TEO 3', W * .33, H * .26, H * .18, { font: FONT.hand });
    text(g, 'MARA 1', W * .33, H * .52, H * .18, { font: FONT.hand });
    g.strokeStyle = '#3a3a42'; g.lineWidth = 3.5;
    for (const [x, y, s] of [[W * .2, H * .8, 1], [W * .46, H * .82, .66]]) {
      g.beginPath(); g.ellipse(x, y, H * .045 * s, H * .11 * s, -.2, 0, 7); g.stroke();
      for (let k = 0; k < 5; k++) { g.beginPath(); g.arc(x - H * .05 * s + k * H * .027 * s, y - H * (.145 - .012 * k) * s, H * (.017 - k * .0018) * s, 0, 7); g.stroke(); }
    }
  }, { torn: false }), [-1.93, .49, 1.02], -.15));

  const tags = group(...['BATHS', 'BRIDGE', 'DOCK 9'].map((name, i) => at(brassTag(kit, .062, .084, name.split(' ')), [(i - 1) * .048, -.07 - (i % 2) * .016, i * .008], [0, 0, (1 - i) * .16])));
  writing.add(/^THREE BRASS TAGS/, tags);
  const handOver = inHand(tags, 'mara', (object, bones) => {
    bones.Hand.updateWorldMatrix(true, true);
    bones.Finger1.getWorldPosition(object.position);
    object.rotation.set(0, PI, 0);
    object.updateMatrixWorld(true);
    bones.Hand.attach(object);
  });

  // ---- the launch switch on the port rail, its tag; a locker; grease-pencil names on the glass ----
  const launch = build(b => {
    b.add('iron', cyl(.022, .03, 1, 10), { p: [-2.0, .5, -.05] });
    b.add('iron', new RoundedBoxGeometry(.11, .17, .13, 2, .02), { p: [-2.0, 1.08, -.05] });
    b.add('brass', tube([[-1.94, 1.11, -.05], [-1.88, 1.17, -.05]], .012, 6));
    b.add('redPaint', new T.SphereGeometry(.028, 14, 10), { p: [-1.87, 1.18, -.05] });
    b.add('rope', new T.TorusGeometry(.03, .003, 6, 20), { p: [-1.93, 1.0, -.05], r: [0, PI / 2, 0] });
  });
  const crew = () => brassTag(kit, .13, .085, ['CREW CALLED', 'TO HILL']);
  writing.add(/^BRASS TAG on the launch/, launch, group(at(crew(), [-1.915, .93, -.052], [0, PI, 0]), at(crew(), [-1.915, .93, -.046])));
  writing.add(/^LOCKER:/, at(group(build(b => {
    b.add('iron', new RoundedBoxGeometry(.46, 1.3, .38, 3, .025), { p: [0, .65, 0], tint: 0x9aa89a });
    b.add('iron', new RoundedBoxGeometry(.4, 1.2, .02, 2, .008), { p: [0, .65, .195], tint: 0xb6c4b2 });
    for (let i = 0; i < 4; i++) b.add('tar', box(.22, .012, .006), { p: [0, 1.1 - i * .04, .207] });
    b.add('brass', tube([[.14, .7, .207], [.14, .72, .235], [.14, .62, .235], [.14, .6, .207]], .008, 10));
    for (const y of [.25, 1.05]) b.add('iron', cyl(.012, .012, .1, 8), { p: [-.205, y, .2] });
  }), at(marks(kit, .3, .1, (g, W, H) => text(g, 'M. VENN', W / 2, H / 2, H * .74, { font: FONT.plate, weight: '800', max: W * .94 }), { color: '#e8e2cc' }), [0, .88, .212])), [-1.93, 0, -.72], [0, .5, 0]));
  const names = ['HANNE COLE', 'P. OSEI', 'THE ROWES, 3', 'LIN & BABY', 'JO MARSH', 'OLD SAUL', 'ADA PIKE', 'THE QUAYLES', 'M. ORTA', 'BEN, 9', 'SISTER ENA', 'N. DARBY'];
  writing.add(/^NAMES in grease pencil/, ...[-1.19, 1.19].map((x, side) => at(marks(kit, .72, .8, (g, W, H, rand) => {
    for (let i = 0; i < 17; i++) {
      const y = H * (.04 + i * .056);
      if (side && i > 6 && i < 10) continue; // the one clean patch, left to see out by
      g.save(); g.translate(W * (.05 + rand() * .12), y); g.rotate(rand() * .06 - .03);
      text(g, names[(i + side * 5) % names.length] + (i % 3 ? '   ' + names[(i + 7) % names.length] : ''), 0, 0, H * .044, { font: FONT.hand, align: 'left', max: W * .82 });
      g.restore();
    }
  }, { color: '#f2ead2', grain: .4, glow: .16 }), [x, 1.45, FRONT - .012], [0, PI, 0])));

  // ---- a sign on the new bank: a post in the water off the port bow ----
  writing.add(/^HAND-PAINTED SIGN/, group(
    mesh(kit, new T.CylinderGeometry(.06, .08, 2.6, 10), timber, [-3.9, water + 1.1, -3.6]),
    at(board(kit, 1.5, .46, (g, W, H) => {
      text(g, 'BELLWEATHER', W / 2, H * .46, H * .46, { weight: '900', max: W * .92 });
      text(g, 'all welcome', W / 2, H * .82, H * .2, { font: FONT.script });
    }), [-3.9, water + 2.35, -3.52], [0, .35, -.025])));

  // ---- the gloves of the debt ship: a real hand, in white polishing cotton ----
  const glove = await gloveGeometry(kit.renderer).catch(error => (console.warn('Afterlight gloves missing', error), null));
  const cotton = kit.own(new T.MeshStandardMaterial({ color: 0xe4e0d4, roughness: .95, side: T.DoubleSide, emissive: 0x1a1915 }));
  if (glove) kit.own(glove);
  const hands = (places) => {
    const m = new T.InstancedMesh(glove ?? kit.own(new T.BufferGeometry()), cotton, places.length);
    const q = new T.Quaternion(), e = new T.Euler(0, 0, 0, 'YXZ'), mat = new T.Matrix4();
    places.forEach(([x, y, z, turn = 0, roll = 0, tip = 0, side = 1], i) => m.setMatrixAt(i, mat.compose(new T.Vector3(x, y, z), q.setFromEuler(e.set(tip, turn, roll)), new T.Vector3(side, 1, 1))));
    m.name = 'gloves';
    m.frustumCulled = false;
    m.raycast = () => {};
    return m;
  };

  // her hull alongside, three ports lit, and a hand or two against every one
  const plate = kit.pbr('debtHull', 'rusty_painted_metal', 2.4, { color: 0x3a3a40, roughness: .6, metalness: .35 });
  const lit = kit.materials.glassLit;
  const port = (x) => {
    const g = new T.PlaneGeometry(.62, .74);
    g.setAttribute('color', new T.BufferAttribute(new Float32Array(12).fill(1), 3));
    return mesh(kit, g, lit, [x, 1.4, 1.585], [0, PI, 0]);
  };
  const debt = only(['ferry-nine'], build(b => {
    b.add(plate, box(4.4, 3.4, .5), { p: [5.55, 1.3 + water * 0, 1.85] });
    b.add('iron', tube([[3.35, 3.02, 1.57], [7.75, 3.02, 1.57]], .045, 20));
    b.add('iron', tube([[3.35, .5, 1.58], [7.75, .5, 1.58]], .035, 20));
    for (let y = .1; y < 2.9; y += .28) for (const x of [3.42, 4.55, 5.55, 6.55, 7.68]) b.add('iron', new T.SphereGeometry(.018, 6, 5), { p: [x, y, 1.595] });
    for (const x of [4.05, 5.05, 6.05]) {
      for (const [w, h, dx, dy] of [[.74, .07, 0, .4], [.74, .07, 0, -.4], [.07, .86, -.34, 0], [.07, .86, .34, 0]]) b.add('iron', new RoundedBoxGeometry(w, h, .09, 2, .02), { p: [x + dx, 1.4 + dy, 1.57] });
    }
  }), ...[4.05, 5.05, 6.05].map(port), hands([4.05, 5.05, 6.05].flatMap((x, i) => [[x - .15, 1.13 + i * .05, 1.555, PI, .22], [x + .13, 1.28 - i * .04, 1.555, PI, -.15, 0, -1]])));
  only(['ferry-margin'], build(b => {
    b.add('brass', tube([[4.6, 1.05, -7], [4.6, 1.05, 2]], .03, 12));
    for (let z = -7; z <= 2; z += 1.5) b.add('iron', cyl(.025, .03, 1.1, 8), { p: [4.6, .55, z] });
  }), hands(Array.from({ length: 36 }, (_, i) => [4.56 + r() * .1, 1.1 + r() * .22, -6.8 + i * .24 + r() * .12, -PI / 2 + r() - .5, r() * .9 - .45, 0, i % 2 ? 1 : -1])));
  only(['ferry-hatch'], hands([[.82, .14, -1.92, .3, .35, .5], [1.08, .12, -1.78, -.5, -.3, .7, -1]]), build(b => {
    for (const [x, y, z, s] of [[.95, .1, -1.85, 1], [.8, .14, -1.72, .7]]) {
      const cloth = new T.SphereGeometry(.17 * s, 24, 12);
      const p = cloth.attributes.position;
      for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) * (1 + .18 * Math.sin(p.getZ(i) * 41)), p.getY(i) * .42, p.getZ(i) * (1 + .2 * Math.sin(p.getX(i) * 37)));
      cloth.computeVertexNormals();
      b.add('burlap', cloth, { p: [x, y, z], tint: 0xf4f0e6 });
    }
  }));
  // Sil's glove, left on the boards
  only(['ferry-beds'], at(mesh(kit, glove?.clone() ?? new T.BufferGeometry(), kit.own(new T.MeshStandardMaterial({ color: 0x6a4a30, roughness: .75, side: T.DoubleSide }))), [-.5, .03, -.95], [-PI / 2, 0, .7]));
  // the wire they foul on, sagging across the channel just ahead
  only(['cables'], build(b => b.add('iron', tube([[-7, .75, -3.9], [-2, .12, -4.15], [1, .04, -4.2], [7, .7, -4.0]], .016, 40), {})));

  // the dock's own board on the quay
  ashore.add(/^BOARD: DOCK NINE/, at(board(kit, 2.1, 1.05, (g, W, H) => {
    text(g, 'DOCK NINE', W / 2, H * .26, H * .26, { weight: '900', max: W * .9 });
    text(g, 'PERSONS IN DEBT', W / 2, H * .53, H * .15, { weight: '700', max: W * .9 });
    text(g, '106', W / 2, H * .8, H * .28, { font: FONT.chalk, color: '#8a1a14' });
  }), [6.2, 1.15, -.7], [0, -PI / 2, 0]),
  mesh(kit, new T.CylinderGeometry(.05, .06, 1.3, 8), timber, [6.28, .65, -1.6]),
  mesh(kit, new T.CylinderGeometry(.05, .06, 1.3, 8), timber, [6.28, .65, .2]));

  // a landing off the port side: seven iron cots and the space for an eighth
  writing.add(/^SEVEN BEDS/, build(b => {
    const y = water + .22;
    b.add('planks', box(2.6, .14, 7.4), { p: [-5, y, -3.6] });
    for (let z = -.2; z > -7.3; z -= 1.4) for (const x of [-6.2, -3.8]) b.add('timber', cyl(.09, .1, .9, 9), { p: [x, y - .2, z] });
    for (let i = 0; i < 8; i++) {
      const z = -.35 - i * .9;
      if (i === 3) continue; // the eighth place
      for (const x of [-5.75, -4.15]) for (const dz of [-.27, .27]) b.add('iron', cyl(.018, .018, x < -5 ? .62 : .42, 8), { p: [x, y + (x < -5 ? .38 : .28), z + dz] });
      b.add('iron', box(1.66, .04, .58), { p: [-4.95, y + .36, z] });
      b.add('burlap', new RoundedBoxGeometry(1.6, .13, .54, 3, .055), { p: [-4.95, y + .44, z], tint: 0xd8d2c0 });
      b.add('burlap', new RoundedBoxGeometry(1.05, .07, .57, 3, .03), { p: [-4.68, y + .5, z], tint: 0x8d97a6 });
      b.add('burlap', new RoundedBoxGeometry(.34, .1, .4, 3, .045), { p: [-5.55, y + .54, z], tint: 0xf2eee0 });
    }
  }));

  // the flood put a ship through a window: a warehouse out to port with a bow in its third floor
  writing.add(/^the ship.s bow through/, build(b => {
    b.add('brick', box(.6, 10, 9), { p: [-19, water + 4, -13] });
    for (let f = 0; f < 4; f++) for (let i = 0; i < 4; i++) {
      if (f === 2 && (i === 1 || i === 2)) continue;
      b.add('glassDark', box(.1, 1.2, .9), { p: [-18.66, water + 1.4 + f * 2.2, -16 + i * 2] });
      b.add('stone', box(.24, .16, 1.15), { p: [-18.62, water + .74 + f * 2.2, -16 + i * 2] });
    }
    const side = new T.Shape([[0, 0], [2.6, 0], [4.3, 1.9], [0, 1.9]].map(([x, y]) => new T.Vector2(x, y)));
    const bow = new T.ExtrudeGeometry(side, { depth: .5, bevelEnabled: true, bevelSize: .35, bevelThickness: .55, bevelSegments: 4 });
    b.add('redPaint', bow, { p: [-20.3, water + 4.4, -13.3], r: [0, 0, .12] });
    b.add('whitePaint', tube([[-20.3, water + 6.35, -12.75], [-17.7, water + 6.65, -12.75], [-15.95, water + 6.8, -13.05]], .07, 20), {});
  }));

  const anchors = {
    radio: { p: [-.68, 1.14, FRONT - .14], yaw: PI }, spoon: { p: [-.53, .925, FRONT - .26], yaw: PI },
    loudspeaker: { p: [.66, 2.18, FRONT - .2], yaw: PI }, window: { p: [1.19, 1.45, FRONT - .02], yaw: PI }, glass: { p: [1.19, 1.45, FRONT - .02], yaw: PI },
    winch: { p: [0, .42, -2.8], yaw: 0 }, plugs: { p: [-.52, .05, -2.4], yaw: 0 }, hatch: { p: [.95, .12, -1.85], yaw: 0 }, throttle: { p: [1.19, .98, -1.02], yaw: 0 },
    tree: { p: [1.84, .74, 1.6], yaw: 0 }, slip: { p: [-1.84, .48, .5], yaw: PI }, list: { p: [-1.84, .48, .5], yaw: PI },
    tags: { p: [-.5, .92, -.4], yaw: PI }, launch: { p: [-1.92, 1.0, -.05], yaw: PI }, notebook: { p: [-1.93, .49, 1.02], yaw: 0 }, book: { p: [-1.93, .49, 1.02], yaw: 0 },
    glove: { p: [-.5, .05, -.95], yaw: 0 }, post: { p: [-1.85, 1.2, -2.45], yaw: 0 }, stair: { p: [3.2, -.3, 1], yaw: -PI / 2 },
    boat: { p: [0, .4, -1], yaw: PI }, deck: { p: [0, .02, -.6], yaw: 0 }, hands: { p: [0, 1.08, -.35], yaw: 0 },
    water: { p: [-3.3, water, -2], yaw: 0 }, river: { p: [0, water, -22], yaw: 0 }, flood: { p: [-8, water, -8], yaw: 0 }, basin: { p: [-6, water, 0], yaw: 0 }, wreck: { p: [-12, water, -10], yaw: 0 },
    quay: { p: [6.4, .7, -2.4], yaw: -PI / 2 }, gangway: { p: [2.45, .35, -.5], yaw: -PI / 2 }, hull: { p: [-2.55, -.45, .6], yaw: PI / 2 }, rope: { p: [2.12, .16, .25], yaw: -PI / 2 },
    lamps: { p: [-1.45, 2.36, -2.3], yaw: 0 }, wire: { p: [0, .1, -4.18], yaw: 0 }, bridge: { p: [0, 4, -20], yaw: 0 }, hill: { p: [30, 8, -70], yaw: 0 },
    beds: { p: [-4.9, water + .7, -3], yaw: PI / 2 }, baths: { p: [-19, 1, -13], yaw: PI / 2 }, ward: { p: [-19, 1, -13], yaw: PI / 2 }, patients: { p: [-19, 1, -13], yaw: PI / 2 },
    lift: { p: [-15, 4, -18], yaw: 0 }, gym: { p: [6.4, 1.4, -7], yaw: -PI / 2 }, clocktower: { p: tower.face.toArray(), yaw: PI / 2 },
  };

  return {
    anchors,
    clock: tower.set,
    write(list, node) {
      writing.write(list);
      ashore.write(list);
      for (const [ids, g] of onNode) g.visible = ids.includes(node?.id);
      anchors.window.p = debt.visible ? [4.92, 1.28, 1.55] : [1.19, 1.45, FRONT - .02];
    },
    update(scene) { handOver(scene); },
  };
}
