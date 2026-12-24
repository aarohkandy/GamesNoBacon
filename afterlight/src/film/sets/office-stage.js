// The part the desk, the vault and the ward play in the story: tags, orders, ledgers and boards that say
// what the scene says they say, and the people who come to the counter.
import * as T from 'three';
import * as L from './lib.js';
import { slab, lathe, words, chain, leaf, sandal, handLantern, propMaterials } from './city-stage.js';
import { makeClockFace } from './clock.js';

const { cyl, rod, rng } = L;
const PI = Math.PI;
const HAND = '"Bradley Hand", "Segoe Print", cursive';
const MONO = 'ui-monospace, Menlo, monospace';
const DESK = .781;

export async function stageOffice(kit, group, stage, models, name) {
  propMaterials(kit);
  const r = rng(131);
  const card = o => stage.card(o);
  const has = prefix => (node, entries) => entries.some(e => e.startsWith(prefix));
  const prop = (build, ids, options) => stage.prop(build, { ids, shadows: false, ...options });

  // a sheet of paper lying on something, turned the right way up for whoever looks down at it
  const paper = (match, x, z, w, h, o = {}) => card({ match, w, h, px: 2400, p: [x, o.y ?? DESK + .012 + (o.lift ?? 0), z], r: [-PI / 2, 0, 0], turn: true, ...o });
  // a board on its own iron stand that swings to face the lens
  const stand = (x, y, z, w, h, when, o = {}) => {
    const own = prop(b => {
      b.add('timber', slab(w + .07, h + .07, .028, .01), { p: [0, y, 0], tint: 0x9a8066 });
      rod(b, 'iron', [0, 0, -.03], [0, y - h / 2, -.03], .014);
      b.add('iron', lathe([[0, 0], [.14, 0], [.12, .022], [.03, .042], [0, .042]]), { p: [0, 0, -.03] });
    }, undefined, { turn: true });
    own.position.set(x, 0, z);
    stage.show(own, when);
    if (o.draw || o.match || o.always) card({ w, h, p: [0, y, .018], parent: own, px: 1500, ...o });
    return own;
  };
  const at = (n, x, y, z, ids) => stage.at(n, [x, y, z], 0, undefined, ids);
  const walk = (who, asset, p, yaw, clip, ids, o = {}) => stage.person(who, asset, { p, yaw, clip, ids, ...o });

  kit.std('orange', { color: 0xd8660e, roughness: .55 });
  kit.std('girder', { color: 0x2c3436, roughness: .55, metalness: .6 });
  kit.std('plate', { color: 0x6c7478, roughness: .4, metalness: .7 });
  const clock = makeClockFace(kit, .165);
  clock.mesh.material.emissiveIntensity = .14;

  if (name === 'office') return office();
  if (name === 'vault') return vault();
  return ward();

  async function office() {
    // ---------- the wall clock that was stopped at a quarter to two ----------
    clock.mesh.position.set(2.51, 2.3, -1);
    clock.mesh.rotation.y = -PI / 2;
    group.add(clock.mesh);
    at('clock', 2.5, 2.3, -1);

    // ---------- the duty tags, and the back of one ----------
    stand(-.98, 1.28, -.46, .52, .38, has('TAGS:'), { match: /^TAGS:/, draw: (g, w, h) => {
      g.fillStyle = '#3a2a1a'; g.fillRect(0, 0, w, h);
      words(g, 'DUTY TONIGHT', w * .05, h * .02, w * .9, h * .2, { color: '#eee6d0' });
      const names = ['HOBB', 'FERROW', 'NESS', 'CALDER', 'ORLEY', 'VAIZEY', 'BARLOW', 'QUELL', 'MARSH', 'TANE', 'LISLE', 'VENN, T.'];
      names.forEach((n, i) => {
        const x = w * (.05 + (i % 4) * .235), y = h * (.26 + Math.floor(i / 4) * .245);
        g.fillStyle = '#b08a46'; g.beginPath(); g.arc(x + w * .1, y, w * .012, 0, 7); g.fill();
        g.fillStyle = '#e8ddc0'; g.fillRect(x, y + h * .025, w * .2, h * .17);
        words(g, n, x + w * .01, y + h * .035, w * .18, h * .15);
      });
    } });
    paper(/^TAG BACK:/, -.3, .25, .25, .15, { draw: (g, w, h) => {
      g.fillStyle = '#e6dfca'; g.fillRect(0, 0, w, h);
      g.strokeStyle = '#4a4030'; g.lineWidth = 3; g.beginPath(); g.arc(w * .07, h * .5, h * .06, 0, 7); g.stroke();
      words(g, 'RELEASED\nFROM DUTY.', w * .14, h * .05, w * .82, h * .55);
      words(g, 'SIGNED ______', w * .14, h * .64, w * .82, h * .28, { weight: '400' });
    } });
    prop(b => rod(b, 'tar', [-.14, DESK + .012, .3], [-.22, DESK + .022, .34], .007), ['advance-tag']);
    at('tag', -.3, DESK, .25, ['advance-tag']);
    at('tags', -.98, 1.28, -.44, ['advance-tag']);
    at('hands', -.3, DESK + .03, .25);

    // ---------- Nell's envelope, the notes counted out of the drawer ----------
    paper(/^ENVELOPE: NELL/, -.33, .24, .24, .15, { draw: (g, w, h) => {
      g.fillStyle = '#b79c6c'; g.fillRect(0, 0, w, h);
      g.strokeStyle = 'rgba(80,60,30,.5)'; g.lineWidth = 4; g.beginPath(); g.moveTo(0, 0); g.lineTo(w / 2, h * .52); g.lineTo(w, 0); g.stroke();
      words(g, 'NELL.\nTEN POUNDS.', w * .08, h * .3, w * .84, h * .62, { font: HAND });
    } });
    prop(b => { for (let i = 0; i < 6; i++) b.add('paper', slab(.14, .0022, .072, .001), { p: [.36 + r() * .012, DESK + .004 + i * .0025, .2 + r() * .012], r: [0, (r() - .5) * .3, 0], tint: 0x9fb89a }); }, ['sixpence']);
    paper(/^ENVELOPE: NELL/, .34, .31, .13, .1, { always: null, draw: (g, w, h) => { g.fillStyle = '#d9cfae'; g.fillRect(0, 0, w, h); words(g, 'BILL\nRENT DUE 10', w * .06, h * .08, w * .88, h * .84); } });
    at('envelope', -.33, DESK, .24); at('money', .36, DESK + .02, .2); at('bill', .34, DESK, .31);

    // ---------- the void receipt and the drawer of pink slips ----------
    paper(/^RECEIPT: VOID/, -.3, .25, .2, .24, { draw: (g, w, h) => {
      g.fillStyle = '#ddd5bd'; g.fillRect(0, 0, w, h);
      words(g, 'OFFICE OF WORKS\nRECEIPT No. 609\nstorage, one light\nreceived of N. ____', w * .07, h * .04, w * .86, h * .66, { weight: '400' });
      g.save(); g.translate(w / 2, h * .56); g.rotate(-.45);
      words(g, 'VOID', -w * .46, -h * .17, w * .92, h * .34, { color: '#a81a10', font: 'Impact, Georgia' });
      g.restore();
    } });
    prop(b => {
      const [x, y, z] = [.34, DESK, .24];
      b.add('walnut', slab(.34, .014, .22, .004), { p: [x, y + .008, z] });
      for (const s of [-1, 1]) b.add('walnut', slab(.014, .05, .22, .004), { p: [x + s * .163, y + .032, z] });
      for (const s of [-1, 1]) b.add('walnut', slab(.34, .05, .014, .004), { p: [x, y + .032, z + s * .103] });
      b.add('brass', new T.TorusGeometry(.03, .006, 8, 18, PI), { p: [x, y + .032, z + .112], r: [PI / 2, 0, 0] });
      for (let s = 0; s < 3; s++) for (let i = 0; i < 7; i++) b.add('pinkPaper', slab(.09, .0025, .12, .001), { p: [x - .1 + s * .1, y + .018 + i * .0034, z - .01 + r() * .014], r: [0, (r() - .5) * .14, 0] });
    }, ['backhand']);
    card({ match: /^a drawer of identical pink slips/, text: () => 'PAID', w: .075, h: .05, px: 3200, p: [.34, DESK + .044, .23], r: [-PI / 2, 0, 0], turn: true });
    at('receipt', -.3, DESK, .25, ['backhand']); at('drawer', .34, DESK + .04, .24);

    // ---------- two orders, nine years apart ----------
    for (const [x, year] of [[-.36, 'TONIGHT'], [.31, 'NINE YEARS AGO']]) paper(/^ORDER on her desk:/, x, .2, .22, .3, { draw: (g, w, h) => {
      g.fillStyle = year === 'TONIGHT' ? '#e0d8c0' : '#c3af82'; g.fillRect(0, 0, w, h);
      words(g, year, w * .06, h * .02, w * .88, h * .09, { color: '#a81a10' });
      words(g, 'OFFICE OF WORKS\nFlood Low Bell\nstreet if the\npumps fail.', w * .08, h * .14, w * .84, h * .5);
      words(g, 'E. Voss', w * .2, h * .7, w * .7, h * .16, { font: '"Snell Roundhand", cursive', align: 'right' });
    } });
    at('order', -.03, DESK, .22);
    // the lanterns she looks down on are the real windows and lamps below the glass
    at('vault-from-window', 1.1, 1.6, -2.8); at('lanterns', 1.1, 1.3, -2.8);

    // ---------- the photograph of a plaque ----------
    const photo = stand(.36, DESK + .16, .02, .24, .18, has('PHOTO OF A PLAQUE'), { match: /^PHOTO OF A PLAQUE:/, draw: (g, w, h) => {
      g.fillStyle = '#d9d4c4'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#54524a'; g.fillRect(w * .05, h * .06, w * .9, h * .88);
      g.fillStyle = '#8a7a52'; g.fillRect(w * .14, h * .18, w * .72, h * .64);
      words(g, 'LOST IN THE TIDE', w * .16, h * .2, w * .68, h * .15, { color: '#1c1608' });
      words(g, '609', w * .2, h * .36, w * .6, h * .42, { color: '#1c1608' });
      g.strokeStyle = '#141008'; g.lineWidth = w * .016;
      g.beginPath(); g.moveTo(w * .57, h * .72); g.lineTo(w * .68, h * .42); g.stroke();
      words(g, '11', w * .66, h * .27, w * .2, h * .2, { color: '#10141c', font: HAND });
    } });
    photo.userData.yaw = 0;
    at('photo', .36, DESK + .16, .02);

    // ---------- the pencil, the scorched sofa ----------
    at('pencil', -.33, DESK, .3);
    prop(b => {
      const x = -4.05, z = .35;
      b.add('wool', slab(.78, .28, 1.7, .11), { p: [x, .3, z], tint: 0x8a5a4a });
      b.add('wool', slab(.26, .66, 1.7, .11), { p: [x - .3, .62, z], tint: 0x8a5a4a });
      for (const s of [-1, 1]) b.add('wool', slab(.82, .5, .24, .11), { p: [x, .4, z + s * .86], tint: 0x7a4e42 });
      for (const s of [-1, 1]) for (const t of [-1, 1]) b.add('walnut', cyl(.035, .025, .16, 10), { p: [x + s * .3, .08, z + t * .86] });
      b.add('tar', new T.CircleGeometry(.075, 18).rotateX(-PI / 2), { p: [x + .1, .652, z + .86], s: [1.3, 1, .8] });
    });
    at('sofa', -3.95, .66, 1.21);

    // ---------- the wall map with three lines, the name tag ----------
    stand(-4, 1.3, -2.6, .58, .4, has('WALL MAP'), { match: /^WALL MAP:/, glow: .35, draw: (g, w, h) => {
      g.fillStyle = '#b9ab84'; g.fillRect(0, 0, w, h);
      words(g, 'LINES FROM THE WORKS', w * .05, h * .01, w * .9, h * .12);
      g.fillStyle = 'rgba(50,80,96,.55)'; g.fillRect(0, h * .84, w, h * .16);
      const ends = /** @type {[string, number, string][]} */ ([['PUMPS', .17, '#c8321c'], ['TOWER', .5, '#e8920c'], ['FERRIES', .83, '#1c6ab0']]);
      for (const [label, x, color] of ends) {
        g.strokeStyle = color; g.lineWidth = w * .016; g.shadowColor = color; g.shadowBlur = 18;
        g.beginPath(); g.moveTo(w / 2, h * .22); g.bezierCurveTo(w / 2, h * .45, w * x, h * .4, w * x, h * .66); g.stroke();
        g.fillStyle = color; g.beginPath(); g.arc(w * x, h * .66, w * .025, 0, 7); g.fill();
        g.shadowBlur = 0;
        words(g, label, w * (x - .15), h * .71, w * .3, h * .11);
      }
      g.fillStyle = '#1d1812'; g.beginPath(); g.arc(w / 2, h * .22, w * .032, 0, 7); g.fill();
      words(g, 'LOW BELL', w * .36, h * .86, w * .28, h * .1, { color: '#f0ead8' });
    } });
    at('map', -4, 1.3, -2.6);
    // the story's writing lies over the key's own card, and is put aside while the key is in your hand (lift.js)
    const keyTag = paper(/^KEY TAG:/, -.11, .27, .15, .085, { lift: .004, text: e => e.includes('blank') ? '' : e.replace(/^KEY TAG:\s*/, ''), draw: (g, w, h, value) => {
      g.fillStyle = '#eee8d6'; g.fillRect(0, 0, w, h);
      words(g, 'WORKS · AUTHORITY', w * .06, h * .04, w * .88, h * .28);
      words(g, 'name', w * .04, h * .55, w * .22, h * .3, { weight: '400' });
      g.fillStyle = '#3a3328'; g.fillRect(w * .28, h * .83, w * .66, 3);
      if (value) words(g, value, w * .28, h * .4, w * .66, h * .44, { font: HAND });
    } });
    keyTag.userData.keyTag = true;
    at('tag', -.1, DESK + .01, .26, ['authority', 'signature', 'refusal']);

    // ---------- the counter with its glass and hatch ----------
    const COUNTER = ['pump-mark', 'ferry-stay'];
    prop(b => {
      b.add('walnut', slab(.4, .06, 1.3, .015), { p: [1.55, 1.0, .5], tint: 0xc8b8a0 });
      b.add('walnut', slab(.34, .96, 1.22, .02), { p: [1.57, .49, .5], tint: 0x8a7a68 });
      for (const z of [-.12, 1.14]) b.add('brass', cyl(.012, .012, .66, 10), { p: [1.52, 1.36, z] });
      rod(b, 'brass', [1.52, 1.7, -.12], [1.52, 1.7, 1.14], .012);
      b.add('brass', new T.TorusGeometry(.03, .006, 8, 16), { p: [1.34, 1.04, .72], r: [PI / 2, 0, 0] });
    }, COUNTER);
    at('counter', 1.42, 1.1, .5); at('glass', 1.52, 1.45, .5); at('hatch', 1.4, 1.06, .72);
    paper(/^CUFF:/, 1.43, .46, .16, .12, { y: 1.036, draw: (g, w, h) => { // the cuff laid to the glass, its mark inked in
      g.fillStyle = '#b4bcc4'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#8c96a0'; g.fillRect(0, h * .76, w, h * .08);
      g.fillStyle = '#e8e4da'; g.beginPath(); g.arc(w * .86, h * .9, h * .07, 0, 7); g.fill();
      words(g, '◇ T 7', w * .05, h * .08, w * .9, h * .6, { color: '#10151c', font: MONO });
    } });
    at('cuff', 1.43, 1.05, .46); at('button', 1.95, 1.05, .46);

    // ---------- the ration office's green eye, at a child's height ----------
    const eye = stand(-.35, .98, 2.3, .34, .55, has('SIGN: RATION OFFICE'));
    kit.std('greenEye', { color: 0x1d6a48, roughness: .04, metalness: .3, emissive: 0x1f8a58, emissiveIntensity: .8 });
    const lens = new T.Mesh(kit.own(new T.SphereGeometry(.05, 24, 16, 0, PI * 2, 0, PI / 2).rotateX(PI / 2).scale(1, 1, .55)), kit.materials.greenEye);
    lens.geometry.setAttribute('color', new T.BufferAttribute(new Float32Array(lens.geometry.attributes.position.count * 3).fill(1), 3));
    lens.position.set(0, .92, .016);
    eye.add(lens);
    card({ match: /^SIGN: RATION OFFICE/, text: () => 'RATION\nOFFICE', style: 'enamel', w: .3, h: .17, p: [0, 1.14, .018], parent: eye, px: 1500 });
    at('eye', -.35, .93, 2.3); at('door', -.35, 1.05, 2.3, ['pump-scales']);

    // ---------- the notice and the minutes; the sandals; the almanac ----------
    paper(/^NOTICE:/, -.34, .24, .2, .26, { text: () => 'NOTICE\nEVACUATION\nSUCCESSFUL\nby order of the\nOffice of Works' });
    paper(/^MINUTES:/, .32, .22, .15, .3, { draw: (g, w, h) => {
      g.fillStyle = '#d8cfb4'; g.fillRect(0, 0, w, h);
      words(g, 'MINUTES', w * .08, h * .01, w * .84, h * .09);
      ['A. Hobb', 'M. Hobb', 'L. Ferrow', 'T. Ness', 'J. Ness', 'R. Calder', 'P. Calder', 'S. Orley', 'E. Orley', 'D. Vaizey', 'N. Barlow', 'K. Barlow', 'B. Quell', 'I. Marsh', 'W. Tane', 'F. Lisle']
        .forEach((n, i) => words(g, n, w * .1, h * (.11 + i * .054), w * .8, h * .05, { align: 'left', weight: '400' }));
    } });
    at('list', .32, DESK, .22); at('screen', -.34, DESK, .24);
    prop(b => { sandal(b, [-.36, DESK + .003, .22], -.3); sandal(b, [-.24, DESK + .003, .25], .2); }, ['pump-blue']);
    paper(/^TWO LITTLE BLUE SANDALS/, -.3, .37, .13, .065, { text: () => 'EXHIBIT 2\nbuckled' });
    at('sandals', -.3, DESK + .04, .24);
    const almanac = prop(b => {
      b.add('wool', slab(.46, .018, .32, .007), { p: [0, .01, 0] });
      for (const s of [-1, 1]) b.add('paper', leaf(.215, .29, .007), { p: [s * .109, .024, 0] });
    }, ['pump-almanac'], { turn: true });
    almanac.position.set(-.3, DESK, .18);
    paper(/^OPEN PAGES:/, 0, 0, .42, .28, { y: .036, turn: false, parent: almanac, draw: (g, w, h) => {
      g.fillStyle = '#ddd4ba'; g.fillRect(0, 0, w, h);
      g.fillStyle = 'rgba(60,40,20,.4)'; g.fillRect(w / 2 - 2, 0, 4, h);
      words(g, 'SPRING\n \nSUMMER\n \nAUTUMN\n \nWINTER', w * .05, h * .08, w * .4, h * .84, { align: 'left', weight: '400' });
      words(g, 'one more tide\nbetween WINTER\nand SPRING', w * .53, h * .12, w * .44, h * .6, { font: HAND, color: '#3c4048' });
    } });
    paper(/^STAMP:/, .1, .08, .2, .065, { y: .04, turn: false, parent: almanac, clear: true, draw: (g, w, h) => {
      g.strokeStyle = '#a0180f'; g.lineWidth = 7; g.strokeRect(6, 6, w - 12, h - 12);
      words(g, 'INADMISSIBLE', w * .06, h * .1, w * .88, h * .8, { color: '#a0180f', font: 'Impact, Georgia' });
    } });
    prop(b => handLantern(b, [.36, DESK, .2], .9), ['pump-almanac']);
    at('pages', -.3, DESK + .04, .18); at('lantern', .36, DESK + .1, .2);

    // ---------- the court's page, the red pad, the newspaper ----------
    paper(/^COURT PAGE:/, -.34, .22, .22, .29, { draw: (g, w, h) => {
      g.fillStyle = '#e4ddc6'; g.fillRect(0, 0, w, h);
      words(g, 'PUBLIC INQUIRY\nsworn statement', w * .06, h * .03, w * .88, h * .2);
      g.fillStyle = 'rgba(40,36,28,.6)'; for (let y = .27; y < .6; y += .055) g.fillRect(w * .1, h * y, w * (.6 + r() * .22), 3);
      for (const x of [.3, .7]) for (let k = 0; k < 9; k++) {
        g.strokeStyle = `rgba(168,22,14,${.75 - k * .03})`; g.lineWidth = 3.4;
        g.beginPath(); g.ellipse(w * x + Math.sin(k) * 2, h * .76, w * .013 * (k + 1), w * .019 * (k + 1), .2 * (x - .5), .3 * r(), 6.2); g.stroke();
      }
    } });
    prop(b => { b.add('bakelite', slab(.13, .02, .09, .006), { p: [-.11, DESK + .01, .3] }); b.add('redCloth', slab(.108, .006, .068, .002), { p: [-.11, DESK + .022, .3] }); }, ['spire-injunction']);
    paper(/^NEWSPAPER:/, .32, .22, .3, .34, { style: 'news' });
    at('pages', -.34, DESK, .22, ['spire-injunction']); at('ink', -.11, DESK + .02, .3); at('print', -.34, DESK, .26); at('page', -.34, DESK, .22);

    // ---------- the booking ledger, two Venns; the microphone ----------
    const ledger = prop(b => {
      b.add('leather', slab(.5, .026, .34, .008), { p: [0, .013, 0], tint: 0x8a5040 });
      for (const s of [-1, 1]) b.add('paper', leaf(.235, .31, .008), { p: [s * .119, .031, 0] });
    }, ['spire-voice'], { turn: true });
    ledger.position.set(-.3, DESK, .19);
    paper(/^BOOKING LEDGER:/, 0, 0, .46, .3, { y: .042, turn: false, parent: ledger, draw: (g, w, h) => {
      g.fillStyle = '#ddd2b2'; g.fillRect(0, 0, w, h);
      g.fillStyle = 'rgba(60,40,20,.4)'; g.fillRect(w / 2 - 2, 0, 4, h);
      g.fillStyle = 'rgba(70,90,120,.45)'; for (let y = .2; y < .96; y += .12) g.fillRect(w * .03, h * y, w * .94, 2);
      words(g, 'BOOKED', w * .05, h * .03, w * .4, h * .14, { align: 'left' });
      words(g, 'nine years ago', w * .05, h * .21, w * .4, h * .1, { align: 'left', font: HAND });
      words(g, 'VENN, O.', w * .1, h * .31, w * .36, h * .14, { align: 'left', font: HAND });
      words(g, 'tonight', w * .53, h * .57, w * .4, h * .1, { align: 'left', font: HAND });
      words(g, 'VENN, M.', w * .57, h * .67, w * .36, h * .14, { align: 'left', font: HAND });
    } });
    prop(b => {
      b.add('iron', lathe([[0, 0], [.075, 0], [.06, .02], [.012, .032], [0, .032]]), { p: [.3, DESK, .14] });
      b.add('brass', cyl(.008, .008, .2, 10), { p: [.3, DESK + .12, .14] });
      b.add('brass', new T.TorusGeometry(.045, .006, 8, 28), { p: [.3, DESK + .25, .14] });
      b.add('iron', new T.SphereGeometry(.033, 16, 12), { p: [.3, DESK + .25, .14], s: [1, 1, .55] });
    }, ['spire-voice', 'ferry-eleven']);
    at('microphone', .3, DESK + .24, .14); at('ledger', -.3, DESK + .04, .19);

    // ---------- the recording disc, the printer with mint in it, the bill ----------
    prop(b => {
      b.add('bakelite', cyl(.13, .13, .007, 44), { p: [-.34, DESK + .005, .22] });
      b.add('brass', cyl(.028, .028, .009, 20), { p: [-.34, DESK + .006, .22] });
      for (const q of [.05, .08, .11]) b.add('tar', new T.TorusGeometry(q, .0012, 4, 48), { p: [-.34, DESK + .009, .22], r: [PI / 2, 0, 0] });
    }, ['spire-lost-names']);
    at('disc', -.34, DESK + .01, .22);
    const printer = [.34, DESK, .2];
    prop(b => {
      const [x, y, z] = printer;
      b.add('iron', slab(.3, .12, .2, .035), { p: [x, y + .06, z] });
      b.add('bakelite', cyl(.035, .035, .34, 16), { p: [x, y + .13, z - .02], r: [0, 0, PI / 2] });
      for (const s of [-1, 1]) b.add('brass', new T.SphereGeometry(.022, 10, 8), { p: [x + s * .175, y + .13, z - .02] });
      for (let i = 0; i < 46; i++) { // the mint somebody planted in it
        const a = r() * PI * 2, q = r() * .075, leafShape = new T.SphereGeometry(.018 + r() * .012, 8, 6).scale(1, .22, .62);
        b.add('leafGreen', leafShape, { p: [x + Math.cos(a) * q * 1.3, y + .15 + r() * .09 - q * .5, z - .03 + Math.sin(a) * q * .7], r: [(r() - .5) * 1.2, r() * PI, (r() - .5) * 1.2], tint: new T.Color().setScalar(.7 + r() * .7) });
      }
    }, ['spire-lost-names']);
    paper(/^BILL: STORAGE RENT/, .1, .33, .14, .17, { lift: .004, text: () => 'BILL\nSTORAGE RENT\nYEAR 9' });
    paper(/^MINT planted/, .34, .39, .2, .05, { y: DESK + .012, text: () => 'PRINTER 3 · dead' });
    at('printer', .34, DESK + .12, .2); at('road', .34, DESK + .1, .2);

    // ---------- the spoon in a handkerchief ----------
    prop(b => {
      b.add('paper', leaf(.2, .2, .018), { p: [-.33, DESK + .006, .22], r: [0, .5, 0], tint: 0xdfe4ea });
      rod(b, 'brass', [-.39, DESK + .018, .27], [-.3, DESK + .016, .2], .0055, { seg: 10 });
      b.add('brass', new T.SphereGeometry(.028, 20, 14).scale(1, .3, .72), { p: [-.275, DESK + .018, .18], r: [0, .67, 0] });
    }, ['spire-impostor']);
    paper(/^A SPOON in a handkerchief/, -.14, .33, .11, .06, { text: () => 'EXHIBIT 1' });
    prop(b => { // the hill lock, brass, on its hasp
      b.add('brass', slab(.1, .09, .035, .014), { p: [.32, DESK + .045, .26] });
      b.add('iron', new T.TorusGeometry(.03, .009, 8, 20, PI), { p: [.32, DESK + .09, .26] });
    }, ['spire-impostor']);
    at('spoon', -.33, DESK + .03, .22); at('lock', .32, DESK + .06, .26);
    prop(b => { b.model(models.vintage_radio_transceiver, { p: [.45, DESK, -.02], r: [0, -.5, 0], s: .6 }); }, ['spire-impostor', 'spire-voice', 'ferry-eleven']);
    at('phone', .45, DESK + .14, .02);

    // ---------- the canteen board: nine names, none of them hers ----------
    stand(-.95, 1.34, -.42, .54, .46, has('CANTEEN BOARD'), { match: /^CANTEEN BOARD:/, style: 'slate', draw: (g, w, h) => {
      g.fillStyle = '#1d211f'; g.fillRect(0, 0, w, h);
      const chalk = { color: '#e8eadf', font: HAND, weight: '600' };
      words(g, 'CHAIR', w * .05, h * .01, w * .9, h * .14, chalk);
      ['D. Ames', 'R. Calder', 'N. Barlow', 'P. Ferrow', 'J. Ness', 'S. Orley', 'B. Quell', 'W. Tane', 'A. Upper (lock)'].forEach((n, i) => words(g, `${i + 1}.  ${n}`, w * .08, h * (.17 + i * .09), w * .84, h * .085, { ...chalk, align: 'left' }));
    } });
    at('canteen', -.95, 1.34, -.42); at('crowd', -1.4, 1.5, 2.3); at('room', -.9, 1.4, 1.8);

    // ---------- reception: a ticket, a name on the door ----------
    const ticket = stand(-1.5, 1.2, 1.5, .2, .28, has('TICKET DISPENSER'), { match: /^TICKET DISPENSER:/, draw: (g, w, h) => {
      g.fillStyle = '#7c1c14'; g.fillRect(0, 0, w, h);
      words(g, 'TAKE A\nTICKET', w * .08, h * .03, w * .84, h * .32, { color: '#f1e9d6' });
      g.fillStyle = '#f1e9d6'; g.fillRect(w * .15, h * .44, w * .7, h * .48);
      words(g, '301', w * .18, h * .5, w * .64, h * .36, { font: MONO });
    } });
    ticket.userData.yaw = 0;
    stand(-.3, 1.5, 2.55, .46, .16, has('DOOR: DIRECTOR VOSS'), { match: /^DOOR: DIRECTOR/, text: () => 'DIRECTOR\nVOSS', style: 'brass' });
    at('reception', -1.5, 1.2, 1.5); at('door', -.3, 1.5, 2.55, ['spire-office-hours']);

    // ---------- the children's labels and the register ----------
    prop(b => {
      for (const [x, z, a] of [[-1.9, 1.55, .3], [-2.4, 2.05, -.4]]) { // two children asleep in flour sacks, warm feet sticking out
        b.add('burlap', slab(.3, .2, .66, .09), { p: [x, .11, z], r: [0, a, 0], tint: 0xf0e8d8 });
        b.add('burlap', new T.SphereGeometry(.11, 18, 14), { p: [x - Math.sin(a) * .42, .13, z - Math.cos(a) * .42], tint: 0x8a6a50 });
        for (const s of [-.07, .07]) b.add('linen', new T.SphereGeometry(.045, 14, 10).scale(.85, 1.25, .8), { p: [x + Math.sin(a) * .39 + Math.cos(a) * s, .08, z + Math.cos(a) * .39 - Math.sin(a) * s], tint: 0xe2b294 });
      }
    }, ['ferry-roll']);
    card({ match: /^FLOUR-SACK LABELS/, text: () => 'PLAIN FLOUR\n56 lb', w: .2, h: .13, px: 2000, p: [-1.86, .214, 1.67], r: [-PI / 2, .3, 0] });
    paper(/^REGISTER BOOK/, -.32, .22, .26, .33, { style: 'wood', text: () => 'REGISTER\nof arrivals' });
    at('children', -1.9, .25, 1.7); at('book', -.32, DESK, .22);

    // ---------- ferry papers, the stamped sheet, the envelope of signatures ----------
    for (const [x, a] of [[-.38, .12], [-.2, -.1]]) paper(/^TWO FERRY PAPERS/, x, .24, .15, .21, { lift: a > 0 ? 0 : .002, text: () => 'FERRY PAPER\nONE PASSAGE\ngiven up' });
    at('channel', 1.1, 1.6, -2.8); at('courthouse', -.29, DESK, .24);
    paper(/^ENVELOPE with four hundred/, -.33, .23, .27, .18, { draw: (g, w, h) => {
      g.fillStyle = '#b79c6c'; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 190; i++) { g.strokeStyle = 'rgba(30,26,40,.55)'; g.lineWidth = 1.4; const x = r() * w, y = r() * h; g.beginPath(); g.moveTo(x, y); for (let k = 1; k < 6; k++) g.lineTo(x + k * 6, y + (r() - .5) * 9); g.stroke(); }
      g.fillStyle = '#e4dcc4'; g.fillRect(w * .24, h * .3, w * .52, h * .4);
      words(g, 'MARA', w * .26, h * .33, w * .48, h * .34, { font: HAND });
    } });
    prop(b => {
      b.add('paper', leaf(.18, .24, .005), { p: [.3, DESK + .006, .24] });
      b.add('brass', lathe([[0, 0], [.035, 0], [.035, .02], [.014, .032], [.016, .07], [.028, .09], [0, .1]]), { p: [.42, DESK, .16] });
      b.add('tar', new T.RingGeometry(.026, .034, 28).rotateX(-PI / 2), { p: [.3, DESK + .013, .26], tint: 0xa03828 });
      b.add('orange', new T.SphereGeometry(.042, 20, 16), { p: [.14, DESK + .042, .32] });
    }, ['ferry-installments']);
    at('sheet', .3, DESK + .02, .24); at('hatch', .14, DESK + .06, .32, ['ferry-installments']);

    // ---------- tea chests stencilled EXPORT ----------
    prop(b => {
      for (const [x, z, a] of [[-2.0, -.35, .25], [-2.1, .42, -.15]]) {
        b.add('planks', slab(.55, .55, .55, .02), { p: [x, .275, z], r: [0, a, 0] });
        for (const s of [-.265, .265]) for (const t of [-.265, .265]) b.add('iron', slab(.035, .57, .035, .006), { p: [x + Math.cos(a) * s + Math.sin(a) * t, .285, z - Math.sin(a) * s + Math.cos(a) * t], r: [0, a, 0] });
      }
      handLantern(b, [-1.72, 0, .05], 1);
      handLantern(b, [-2.02, .55, -.34], .9);
      handLantern(b, [-2.31, .55, .5], .8);
    }, ['ferry-cargo']);
    card({ match: /^TEA CHESTS/, text: () => 'EXPORT\nTEA · 40 lb', clear: true, color: '#14100c', w: .34, h: .22, p: [-2.04, .556, .4], r: [-PI / 2, 0, 0], turn: true, px: 2000 });
    at('hall', -2.0, .7, 0); at('lights', -1.75, .35, .06);

    // ---------- white gloves on the rail; ships past the window ----------
    prop(b => {
      rod(b, 'brass', [1.34, 1.2, -.1], [1.34, 1.2, 1.1], .012);
      for (let i = 0; i < 7; i++) { // limp white gloves over the rail, fingers down
        const z = -.02 + i * .17;
        b.add('glove', slab(.022, .075, .07, .01), { p: [1.325, 1.165, z], r: [(r() - .5) * .3, 0, .12] });
        for (let f = 0; f < 4; f++) b.add('glove', slab(.014, .07 - Math.abs(f - 1.5) * .01, .013, .006), { p: [1.318, 1.098, z - .026 + f * .0175], r: [(r() - .5) * .1, 0, .12] });
        b.add('glove', slab(.014, .045, .014, .006), { p: [1.318, 1.14, z + .046], r: [-.6, 0, .12] });
      }
    }, ['ferry-stay', 'ferry-eleven']);
    card({ match: /^ROW OF WHITE GLOVES/, text: () => 'PAY HERE', w: .24, h: .09, style: 'enamel', p: [1.33, 1.4, .5], r: [0, -PI / 2, 0], px: 1600 });
    at('gangway', 1.34, 1.15, .5); at('quay', 1.1, 1.6, -2.8);
    card({ match: /^ELEVEN SHIPS/, clear: true, w: 1.7, h: .8, px: 600, p: [1.2, 1.5, -3.34], glow: .5, draw: (g, w, h) => {
      for (let i = 0; i < 11; i++) {
        const x = w * (.04 + (i % 6) * .165 + (i > 5 ? .08 : 0)), y = h * (i > 5 ? .42 : .74), s = w * (i > 5 ? .055 : .08);
        g.fillStyle = '#0c1116';
        g.beginPath(); g.moveTo(x, y); g.lineTo(x + s * 1.6, y); g.lineTo(x + s * 1.3, y + s * .38); g.lineTo(x + s * .25, y + s * .38); g.fill();
        g.fillRect(x + s * .5, y - s * .45, s * .5, s * .45); g.fillRect(x + s * .9, y - s * .75, s * .14, s * .75);
        g.fillStyle = '#ffd27a'; for (let k = 0; k < 4; k++) g.fillRect(x + s * (.35 + k * .28), y + s * .1, s * .08, s * .08);
      }
    } });
    at('harbour', 1.1, 1.6, -2.8);

    // ---------- walk-ons ----------
    const sheet = () => { const m = new T.Mesh(kit.own(leaf(.19, .26, .008)), kit.materials.paper); m.geometry.setAttribute('color', new T.BufferAttribute(new Float32Array(m.geometry.attributes.position.count * 3).fill(1), 3)); group.add(m); return m; };
    await Promise.all([
      walk('girl', 'townsfolk_1', [1.98, 0, .5], -PI / 2, 'idle_2', ['pump-mark'], { size: .7 }),
      walk('clerk', 'townsfolk_5', [1.9, 0, .25], -PI / 2 - .2, 'docs_hold', ['ferry-roll', 'spire-office-hours'], { holding: sheet(), grip: { pos: [.06, .03, 0], type: 'flat' } }),
      walk('attendant', 'townsfolk_3', [1.45, 0, 1.55], -2.3, 'idle_2', ['spire-voice']),
      walk('hands-1', 'townsfolk_2', [-1.75, 0, 2.5], 2.7, 'wave_1', ['spire-caucus', 'ferry-eleven'], { anchor: false }),
      walk('hands-2', 'townsfolk_4', [-2.45, 0, 2.2], 2.4, 'wave_1', ['spire-caucus', 'ferry-eleven'], { anchor: false, at: .9 }),
      walk('keeper', 'townsfolk_6', [2.0, 0, 1.0], -2, 'idle_2', ['ferry-installments', 'ferry-stay'], { anchor: false }),
    ]);
    return { clock: clock.set };
  }

  async function vault() {
    // ---------- what she finds under our street's name ----------
    stand(-1.05, 1.34, -.55, .56, .34, has('SHELF TAGS'), { match: /^SHELF TAGS:/, draw: (g, w, h) => {
      g.fillStyle = '#2a1c10'; g.fillRect(0, 0, w, h);
      words(g, 'LOW BELL STREET', w * .04, h * .02, w * .92, h * .2, { color: '#e8dcc0' });
      ['HOBB', 'FERROW', 'NESS', 'CALDER', 'ORLEY', 'BARLOW'].forEach((n, i) => {
        const x = w * (.04 + (i % 3) * .32), y = h * (.3 + Math.floor(i / 3) * .34);
        g.fillStyle = '#e4d8b4'; g.fillRect(x, y, w * .28, h * .28);
        words(g, n, x + w * .02, y + h * .02, w * .24, h * .12);
        g.save(); g.translate(x + w * .14, y + h * .2); g.rotate(-.18);
        words(g, 'OVERDUE', -w * .13, -h * .06, w * .26, h * .12, { color: '#a81a10', font: 'Impact, Georgia' });
        g.restore();
      });
    } });
    at('shelves', -1.05, 1.34, -.55); at('aisle', -.2, 1.0, -3.0); at('tags', -1.05, 1.34, -.55); at('vault', -.2, 1.4, -3.5);
    // the four things on the desk catch the light
    paper(/^TAG: T\. VENN/, -.34, .26, .17, .1, { text: () => 'T. VENN, PUMPS.\nDUTY TONIGHT.' });
    paper(/^BILL: NELL/, .34, .22, .16, .22, { text: () => 'BILL\nNELL, FISH,\nSTORAGE,\n8 YEARS' });
    paper(/^RECEIPT: RECEIVED/, -.1, .28, .17, .22, { text: () => 'RECEIPT\nRECEIVED,\nODA VENN\n\nsigned  M. VENN' });
    at('tag', -.34, DESK, .26); at('bill', .34, DESK, .22); at('receipt', -.1, DESK, .28);
    // a small figure at a lit window, high up
    card({ ids: ['archive'], always: '', w: .5, h: .62, px: 500, p: [2.0, 2.45, -2.62], glow: 1.3, draw: (g, w, h) => {
      g.fillStyle = '#ffc878'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#1a1008'; g.beginPath(); g.arc(w * .5, h * .5, w * .1, 0, 7); g.fill();
      g.beginPath(); g.moveTo(w * .28, h); g.quadraticCurveTo(w * .3, h * .56, w * .5, h * .58); g.quadraticCurveTo(w * .7, h * .56, w * .72, h); g.fill();
      g.strokeStyle = '#2a1a0c'; g.lineWidth = w * .05; g.strokeRect(0, 0, w, h); g.beginPath(); g.moveTo(w / 2, 0); g.lineTo(w / 2, h * .36); g.moveTo(0, h * .36); g.lineTo(w, h * .36); g.stroke();
    } });
    at('office-window', 2.0, 2.45, -2.62);

    // ---------- shelves: ours in front, the hill's behind green glass ----------
    kit.std('greenPane', { color: 0x3f9a70, roughness: .06, metalness: .3, transparent: true, opacity: .3, depthWrite: false, side: T.DoubleSide });
    prop(b => {
      b.add('greenPane', slab(1.5, 1.9, .012, .004), { p: [1.75, 1.0, -2.2] });
      for (const x of [1.0, 1.75, 2.5]) b.add('brass', slab(.035, 1.95, .04, .008), { p: [x, .98, -2.2] });
      for (const y of [.35, .9, 1.45]) { b.add('walnut', slab(1.5, .035, .3, .006), { p: [1.75, y, -2.45] }); for (let i = 0; i < 6; i++) handLantern(b, [1.15 + i * .24, y + .018, -2.45], .85); }
      b.add('walnut', slab(1.5, .035, .26, .006), { p: [-1.6, 1.0, -1.9] });
      for (let i = 0; i < 6; i++) handLantern(b, [-2.2 + i * .24, 1.018, -1.9], .85);
      for (const x of [-2.3, -.92]) rod(b, 'iron', [x, 0, -1.9], [x, 1.0, -1.9], .016);
    }, ['pump-draw', 'archive']);
    card({ match: /^SHELVES:/, text: () => 'HILL RESERVE', style: 'enamel', w: .5, h: .14, p: [1.75, 1.72, -2.18] });
    card({ match: /^SHELVES:/, text: () => 'HOBB · NESS · CALDER · ORLEY', w: 1.2, h: .09, p: [-1.6, .93, -1.755] });
    // the sorter: a crank, a drum of cards and a telephone beside it
    const SORT = [-.45, DESK, .12];
    prop(b => {
      b.add('iron', slab(.34, .09, .24, .025), { p: [SORT[0], DESK + .045, SORT[2]] });
      b.add('brass', cyl(.09, .09, .24, 30), { p: [SORT[0], DESK + .16, SORT[2]], r: [0, 0, PI / 2] });
      for (let i = 0; i < 16; i++) b.add('paper', slab(.2, .045, .002, .001), { p: [SORT[0], DESK + .16 + Math.cos(i * PI / 8) * .105, SORT[2] + Math.sin(i * PI / 8) * .105], r: [i * PI / 8, 0, 0] });
      rod(b, 'iron', [SORT[0] + .13, DESK + .16, SORT[2]], [SORT[0] + .19, DESK + .16, SORT[2]], .012);
      rod(b, 'iron', [SORT[0] + .19, DESK + .16, SORT[2]], [SORT[0] + .19, DESK + .09, SORT[2] + .07], .008);
      b.add('walnut', slab(.026, .05, .026, .012), { p: [SORT[0] + .19, DESK + .09, SORT[2] + .09] });
    }, ['pump-draw']);
    // the one line to every house: a microphone on the desk, for the call for lights (moments.js 'pump-names')
    prop(b => {
      b.add('iron', lathe([[0, 0], [.075, 0], [.06, .02], [.012, .032], [0, .032]]), { p: [.3, DESK, .14] });
      b.add('brass', cyl(.008, .008, .2, 10), { p: [.3, DESK + .12, .14] });
      b.add('brass', new T.TorusGeometry(.045, .006, 8, 28), { p: [.3, DESK + .25, .14] });
      b.add('iron', new T.SphereGeometry(.033, 16, 12), { p: [.3, DESK + .25, .14], s: [1, 1, .55] });
    }, ['pump-names']);
    at('microphone', .3, DESK + .24, .14, ['pump-names']);
    at('sorter', SORT[0], DESK + .14, SORT[2]); at('hooks', 1.5, 1.2, -.45); at('lanterns', -.2, 1.2, -3.4); at('lantern', -.45, DESK + .1, .15);

    // ---------- the street board, green dots stair by stair ----------
    stand(-.98, 1.34, -.42, .56, .42, has('STREET BOARD'), { match: /^STREET BOARD:/, glow: .5, draw: (g, w, h) => {
      g.fillStyle = '#0d1410'; g.fillRect(0, 0, w, h);
      words(g, 'THE STAIRS, BY STREET', w * .04, h * .01, w * .92, h * .13, { color: '#d8d0b4' });
      for (let row = 0; row < 6; row++) {
        words(g, ['HILL', 'GARDEN', 'MARKET', 'NET LOFTS', 'LOW BELL', 'DOCKS'][row], w * .03, h * (.18 + row * .13), w * .24, h * .09, { color: '#d8d0b4', align: 'left' });
        for (let i = 0; i < 9; i++) {
          const on = row > 2 && !(row === 4 && i === 6), x = w * (.33 + i * .072), y = h * (.225 + row * .13);
          g.shadowColor = '#48ff90'; g.shadowBlur = on ? 14 : 0;
          g.fillStyle = on ? '#6affa4' : '#24342a';
          g.beginPath(); g.arc(x, y, w * .022, 0, 7); g.fill();
        }
      }
      g.shadowBlur = 0; g.strokeStyle = '#8a2a1a'; g.lineWidth = 4; g.strokeRect(w * .73, h * .7, w * .07, h * .09);
    } });
    at('board', -.98, 1.34, -.42);

    // ---------- little lead weights and the drum ----------
    prop(b => {
      for (let i = 0; i < 9; i++) b.add('iron', lathe([[0, 0], [.018, 0], [.022, .03], [.008, .038], [0, .038]], 14), { p: [-.4 + (i % 5) * .055, DESK, .22 + Math.floor(i / 5) * .07] });
      b.add('brass', cyl(.085, .085, .14, 30), { p: [.34, DESK + .1, .2], r: [0, 0, PI / 2] });
      for (const s of [-.08, .08]) b.add('iron', new T.TorusGeometry(.088, .012, 8, 30), { p: [.34 + s, DESK + .1, .2], r: [0, PI / 2, 0] });
      for (let i = -3; i <= 3; i++) b.add('rope', new T.TorusGeometry(.089, .005, 6, 30), { p: [.34 + i * .012, DESK + .1, .2], r: [0, PI / 2, 0] });
      b.add('walnut', slab(.22, .02, .14, .006), { p: [.34, DESK + .01, .2] });
    }, ['pump-lot']);
    at('weights', -.3, DESK + .03, .25); at('drum', .34, DESK + .1, .2);

    // ---------- seven hooks, seven names, one boat ----------
    const rail = stand(.98, 1.34, -.48, .62, .34, has('TAGS ON SEVEN HOOKS'), { match: /^TAGS ON SEVEN HOOKS:/, draw: (g, w, h) => {
      g.fillStyle = '#2a1c10'; g.fillRect(0, 0, w, h);
      words(g, 'ONE BOAT', w * .04, h * .02, w * .92, h * .2, { color: '#e8dcc0' });
      ['Hobb', 'Ferrow', 'Ness', 'Calder', 'Orley', 'Quell', 'Venn'].forEach((n, i) => {
        const x = w * (.02 + i * .14);
        g.strokeStyle = '#c8a050'; g.lineWidth = 7; g.beginPath(); g.arc(x + w * .06, h * .34, w * .022, -PI / 2, PI * .85); g.stroke();
        g.fillStyle = '#e4d8b4'; g.fillRect(x, h * .46, w * .12, h * .46);
        g.save(); g.translate(x + w * .06, h * .69); g.rotate(-PI / 2);
        words(g, n, -h * .21, -w * .05, h * .42, w * .1);
        g.restore();
      });
    } });
    rail.userData.yaw = 0;
    at('hands', -.3, DESK + .05, .25); at('hands', .98, 1.34, -.48, ['pump-hooks']); at('gallery', -.2, 2.2, -5);

    // ---------- home again ----------
    prop(b => {
      b.add('bakelite', cyl(.12, .12, .007, 44), { p: [-.34, DESK + .005, .22] });
      b.add('brass', cyl(.026, .026, .009, 20), { p: [-.34, DESK + .006, .22] });
    }, ['spire-homecoming']);
    paper(/^DISC LABEL:/, -.34, .22, .09, .09, { y: DESK + .012, geometry: new T.CircleGeometry(.047, 32), text: () => '109\n✓ all' });
    at('disc', -.34, DESK, .22); at('steps', -.9, 1.4, 1.8);
    // chairs set out in the square, and the board that counts them
    prop(b => {
      for (let i = 0; i < 6; i++) {
        const x = -2.3 + (i % 3) * .55, z = 1.35 + Math.floor(i / 3) * .75;
        b.model(models.painted_wooden_chair_01, { p: [x, 0, z], r: [0, PI + (r() - .5) * .4, 0], s: .9 });
      }
    }, ['spire-paper']);
    stand(-1.0, 1.34, -.44, .52, .38, has('CHAIRS in the square'), { match: /^CHAIRS in the square/, style: 'slate', text: () => 'NUMBER 1\nsworn by two\nneighbours' });
    at('square', -1.75, .8, 1.7); at('hall', -1.0, 1.34, -.44);

    // ---------- the receipt wound round the clerk's arm; the public stair ----------
    const strip = [];
    for (let i = 0; i <= 60; i++) { const t = i / 60; strip.push([.42 - t * .75 + Math.sin(t * 17) * .02, DESK + .012 + (t < .25 ? Math.sin(t * 25) * .05 + .05 : .002), .3 - Math.sin(t * 9) * .1]); }
    prop(b => {
      for (let i = 0; i < strip.length - 1; i++) {
        const [a, c] = [strip[i], strip[i + 1]];
        b.add('paper', slab(Math.hypot(c[0] - a[0], c[2] - a[2]) + .006, .0016, .07, .0006), { p: [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2, (a[2] + c[2]) / 2], r: [0, -Math.atan2(c[2] - a[2], c[0] - a[0]), Math.atan2(c[1] - a[1], Math.hypot(c[0] - a[0], c[2] - a[2]))] });
      }
      for (let i = 0; i < 4; i++) b.add('paper', new T.TorusGeometry(.045, .006, 8, 30), { p: [.45, DESK + .05, .3 - i * .012], s: [1, 1, 3] });
    }, ['ferry-surety']);
    paper(/^RECEIPT a yard long/, -.12, .34, .26, .06, { y: DESK + .022, text: () => 'item · one piano · item · blankets · item' });
    stand(.98, 1.45, -.45, .46, .18, has('SIGN: PUBLIC STAIR'), { match: /^SIGN: PUBLIC STAIR/, text: () => 'PUBLIC STAIR', style: 'enamel' });
    at('register', .1, DESK + .03, .3); at('stair', .98, 1.45, -.45);

    // ---------- the first entry in the debt book ----------
    prop(b => {
      b.add('leather', slab(.48, .03, .34, .008), { p: [-.3, DESK + .015, .19], tint: 0x6a4030 });
      for (const s of [-1, 1]) b.add('paper', leaf(.225, .31, .01), { p: [-.3 + s * .114, DESK + .036, .19] });
    }, ['ferry-account']);
    paper(/^FIRST ENTRY/, -.3, .19, .44, .3, { y: DESK + .048, turn: false, draw: (g, w, h) => {
      g.fillStyle = '#d8ccaa'; g.fillRect(0, 0, w, h);
      g.fillStyle = 'rgba(60,40,20,.4)'; g.fillRect(w / 2 - 2, 0, 4, h);
      words(g, 'DEBTS\nentry the first', w * .04, h * .08, w * .42, h * .5);
      words(g, 'LIGHTS OF\nTHE DROWNED,\nthe night\nMum died', w * .54, h * .08, w * .43, h * .82, { font: HAND });
    } });
    at('book', -.3, DESK + .04, .19); at('notebook', .38, DESK + .03, .23, ['ferry-account']);

    const long = new T.Mesh(kit.own(new T.TorusGeometry(.055, .009, 8, 30).scale(1, 1, 4)), kit.materials.paper);
    long.geometry.setAttribute('color', new T.BufferAttribute(new Float32Array(long.geometry.attributes.position.count * 3).fill(1), 3));
    group.add(long);
    await Promise.all([
      walk('woman', 'townsfolk_4', [1.55, 0, -1.4], -.7, 'docs_hold', ['pump-draw', 'pump-hooks']),
      walk('clerk', 'townsfolk_5', [1.75, 0, .65], -1.7, 'docs_hold', ['ferry-surety'], { holding: long, grip: { pos: [-.07, 0, 0], rot: [0, PI / 2, 0], type: 'flat' } }),
      walk('keeper', 'townsfolk_6', [-1.6, 0, .2], 1.6, 'idle_2', ['ferry-account']),
    ]);
    return {};
  }

  async function ward() {
    // ---------- the lift cage with its chalked count ----------
    const CAGE = [-3.5, 0, 2.0];
    const cage = new T.Group();
    cage.position.set(.../** @type {[number, number, number]} */ (CAGE));
    cage.rotation.y = 1.15;
    group.add(cage);
    const lattice = L.createBatch(kit);
    for (let i = -6; i <= 6; i++) lattice.add('iron', cyl(.009, .009, 2.1, 8), { p: [i * .08, 1.05, 0] });
    for (const y of [.06, .75, 1.45, 2.1]) lattice.add('iron', slab(1.04, .045, .03, .008), { p: [0, y, 0] });
    for (const x of [-.54, .54]) lattice.add('girder', slab(.08, 2.3, .1, .015), { p: [x, 1.15, 0] });
    lattice.add('timber', slab(.62, .36, .025, .008), { p: [0, 1.4, .03] });
    lattice.build(cage);
    card({ match: /^COUNT CHALKED ON THE CAGE:/, text: () => '109', style: 'slate', w: .56, h: .3, p: [0, 1.4, .05], parent: cage });
    card({ match: /^CAGE DOOR:/, w: .56, h: .3, p: [0, 1.4, .05], parent: cage, draw: (g, w, h) => {
      g.fillStyle = '#1d211f'; g.fillRect(0, 0, w, h);
      words(g, '109', w * .08, h * .05, w * .84, h * .9, { color: '#e8eadf', font: HAND });
      g.strokeStyle = '#e8eadf'; g.lineWidth = h * .05; g.beginPath(); g.moveTo(w * .14, h * .56); g.lineTo(w * .66, h * .47); g.stroke(); // two thirds struck
    } });
    cage.updateMatrixWorld(true);
    const onCage = new T.Vector3(0, 1.4, .06).applyMatrix4(cage.matrixWorld).toArray();
    stage.at('cage', onCage, 1.15); stage.at('children', [-2.8, .4, 1.2]); stage.at('up', [-3.5, 2.2, 2.0]); stage.at('palms', onCage, 1.15);

    // ---------- the switch and the telephone ----------
    const post = prop(b => {
      rod(b, 'iron', [0, 0, -.04], [0, 1.15, -.04], .02);
      b.add('iron', lathe([[0, 0], [.14, 0], [.12, .022], [.03, .042], [0, .042]]), { p: [0, 0, -.04] });
      b.add('timber', slab(.3, .42, .04, .012), { p: [0, 1.3, -.03] });
      b.model(models.vintage_telephone_wall_clock, { p: [0, 1.13, 0], s: .75 });
    }, ['pump-sleepers', 'pump-first', 'pump-cage'], { turn: true });
    post.position.set(-2.2, 0, -.2);
    at('phone', -2.2, 1.32, -.2);
    const box = prop(b => {
      rod(b, 'iron', [0, 0, -.04], [0, 1.0, -.04], .02);
      b.add('iron', lathe([[0, 0], [.14, 0], [.12, .022], [.03, .042], [0, .042]]), { p: [0, 0, -.04] });
      b.add('bakelite', slab(.26, .3, .09, .03), { p: [0, 1.12, -.02] });
      rod(b, 'redEnamel', [0, 1.12, .03], [0, 1.22, .09], .016);
      b.add('redEnamel', new T.SphereGeometry(.032, 14, 10), { p: [0, 1.22, .09] });
      for (const x of [-.06, .06]) rod(b, 'brass', [x, 1.06, .03], [x, 1.26, .14], .006);
    }, ['pump-sleepers', 'pump-cage'], { turn: true });
    box.position.set(1.5, 0, -.35);
    at('switch', 1.5, 1.15, -.35);

    // ---------- on the bedside table ----------
    const TABLE = [.1, .742, .06];
    prop(b => { // a hand, palm up, under its bandage
      b.add('linen', slab(.075, .03, .1, .014), { p: [.14, .762, .2], tint: 0xf4efe4 });
      for (let i = 0; i < 4; i++) b.add('linen', slab(.015, .018, .07, .008), { p: [.112 + i * .019, .76, .28], tint: 0xc89a80 });
      b.add('linen', slab(.02, .018, .055, .008), { p: [.19, .758, .22], r: [0, .7, 0], tint: 0xc89a80 });
      for (const dz of [-.02, .01, .035]) b.add('linen', new T.TorusGeometry(.04, .009, 8, 22), { p: [.14, .762, .2 + dz], s: [1.05, .5, 1], tint: 0xffffff });
      b.add('tar', new T.CircleGeometry(.016, 16).rotateX(-PI / 2), { p: [.14, .781, .2], tint: 0x9a3028 });
    }, ['pump-palm']);
    paper(/^BANDAGE round her right palm/, -.06, .24, .09, .05, { y: .744, text: () => 'R. PALM' });
    at('hand', .14, .78, .22); at('hands', .14, .78, .22);
    paper(/^TWO-SIDED LIST/, .2, .15, .17, .23, { y: .746, draw: (g, w, h) => {
      g.fillStyle = '#e4ddc8'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#2a2a30'; g.fillRect(w / 2 - 2, h * .04, 4, h * .92);
      const ink = { font: HAND, color: '#202430' };
      words(g, 'CROSS NOW', w * .02, h * .03, w * .46, h * .1, ink); words(g, 'WAIT', w * .52, h * .03, w * .46, h * .1, ink);
      ['Ness', 'the baby', 'Hobb ×2', 'old Tane', 'bed 4'].forEach((n, i) => words(g, n, w * .04, h * (.17 + i * .14), w * .42, h * .1, ink));
      ['Calder', 'Orley', 'Mr Quell', 'myself'].forEach((n, i) => words(g, n, w * .54, h * (.17 + i * .14), w * .42, h * .1, ink));
    } });
    at('list', .2, .76, .15);
    paper(/^LETTER:/, .18, .16, .17, .23, { y: .748, text: () => 'PUMP HALL\n\nRELEASED\nFROM PUMP\nDUTY' });
    at('letter', .18, .76, .16); at('lantern', TABLE[0] + .2, .85, TABLE[2] + .1); at('bed', -1.55, .75, -1.4);
    prop(b => handLantern(b, [.3, .74, .16], .9), ['pump-palm', 'spire-seconds']);

    // ---------- tubs of little trees, and a boat's wheel ----------
    prop(b => {
      for (const [x, z] of [[-1.85, 2.6], [-.05, 2.75], [.55, 2.6]]) {
        b.add('planks', cyl(.17, .14, .3, 16), { p: [x, .15, z] });
        for (const y of [.07, .24]) b.add('iron', new T.TorusGeometry(y > .2 ? .17 : .15, .009, 6, 26), { p: [x, y, z], r: [PI / 2, 0, 0] });
        rod(b, 'bark', [x, .28, z], [x + .03, .72, z], .018);
        for (let i = 0; i < 60; i++) b.add('leafGreen', new T.SphereGeometry(.035, 8, 6).scale(1, .18, .6), { p: [x + (r() - .5) * .34, .66 + r() * .36, z + (r() - .5) * .34], r: [(r() - .5), r() * PI, (r() - .5)], tint: new T.Color().setScalar(.6 + r() * .8) });
      }
    }, ['spire-orchard']);
    card({ match: /^ROW OF TUBS/, text: () => 'PEAR', style: 'brass', w: .16, h: .07, p: [-.05, .17, 2.6], r: [0, PI, 0], px: 2000 });
    prop(b => {
      const [x, y, z] = [-1.75, .52, .55];
      b.add('walnut', new T.TorusGeometry(.27, .028, 12, 44), { p: [x, y, z], r: [0, .9, 0] });
      for (let i = 0; i < 8; i++) {
        const a = i * PI / 4, c = Math.cos(.9), s = Math.sin(.9);
        rod(b, 'walnut', [x, y, z], [x + Math.cos(a) * .37 * c, y + Math.sin(a) * .37, z - Math.cos(a) * .37 * s], .013);
      }
      b.add('brass', new T.SphereGeometry(.05, 16, 12), { p: [x, y, z] });
    }, ['spire-orchard']);
    at('people', -.4, 1.4, 2.4); at('stairs', -.4, .9, 2.4);

    // ---------- tally on the wall board; the clinic lamp; a winch; a shell ----------
    stand(-2.1, 1.35, -.9, .6, .44, has('CHALK on the gym wall'), { match: /^CHALK on the gym wall:/, draw: (g, w, h) => {
      g.fillStyle = '#2c322e'; g.fillRect(0, 0, w, h);
      g.strokeStyle = '#e8eadf'; g.lineWidth = 2.5;
      for (let n = 0; n < 60; n++) { // sixty bundles of five
        const x = w * (.03 + (n % 10) * .096), y = h * (.04 + Math.floor(n / 10) * .128);
        for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(x + i * w * .016 + r() * 2, y + r() * 3); g.lineTo(x + i * w * .016 + r() * 3, y + h * .09); g.stroke(); }
        g.beginPath(); g.moveTo(x - w * .008, y + h * .072); g.lineTo(x + w * .058, y + h * .02); g.stroke();
      }
      words(g, '= 300', w * .55, h * .82, w * .42, h * .16, { color: '#f4efc8', font: HAND });
    } });
    at('gym', -2.1, 1.35, -.9);
    kit.basic('oilFlame', { color: new T.Color(6, 3, 1) });
    prop(b => {
      const [x, y, z] = [-.22, 1.72, 2.95];
      b.add('brass', lathe([[0, -.13], [.07, -.11], [.085, -.09], [.06, -.075], [0, -.075]]), { p: [x, y, z] });
      b.add('oilFlame', lathe([[0, -.07], [.02, -.04], [.012, .01], [0, .03]], 10), { p: [x, y, z] });
      b.add('clear', lathe([[.055, -.075], [.085, 0], [.06, .08]], 20), { p: [x, y, z] });
      b.add('brass', lathe([[0, .13], [.03, .12], [.1, .085], [.06, .08], [0, .08]]), { p: [x, y, z] });
      rod(b, 'brass', [x, y + .13, z], [x, y + .2, z], .006);
      rod(b, 'iron', [x, y + .2, z], [-.38, y + .2, 3.24], .012);
    }, ['ferry-orchard']);
    card({ match: /^CLINIC DOOR LAMP/, text: () => 'CLINIC', style: 'enamel', w: .34, h: .12, p: [-.9, 2.22, 3.15], r: [0, PI, 0] });
    const winch = prop(b => {
      b.add('iron', cyl(.09, .09, .3, 22), { p: [0, .72, 0], r: [0, 0, PI / 2] });
      for (const s of [-.17, .17]) { b.add('plate', cyl(.14, .14, .025, 26), { p: [s, .72, 0], r: [0, 0, PI / 2] }); rod(b, 'iron', [s, 0, 0], [s, .72, 0], .022); }
      rod(b, 'iron', [.19, .72, 0], [.25, .72, 0], .014); rod(b, 'iron', [.25, .72, 0], [.25, .58, .08], .011);
      chain(b, [[0, .8, 0], [.02, 1.6, 0], [0, 2.6, 0]], .024);
    }, ['ferry-orchard'], { turn: true });
    winch.position.set(1.85, 0, 1.0);
    prop(b => {
      const g = lathe([[0, 0], [.02, .006], [.045, .025], [.062, .055], [.04, .05], [0, .02]], 22);
      b.add('paper', g, { p: [.3, .745, .14], r: [.2, 0, .1], tint: 0xf0c8b0 });
    }, ['ferry-orchard']);
    at('winch', 1.85, .8, 1.0); at('lamp', -.22, 1.7, 2.95); at('shell', .3, .78, .14); at('gallery', -.4, 2.0, -2.2); at('ward', -.6, 1.0, -1.2);

    const chalk = new T.Mesh(kit.own(cyl(.008, .008, .08, 10)), kit.materials.paper);
    chalk.geometry.setAttribute('color', new T.BufferAttribute(new Float32Array(chalk.geometry.attributes.position.count * 3).fill(1), 3));
    group.add(chalk);
    await Promise.all([
      walk('porter', 'townsfolk_3', [-2.75, 0, 1.35], -.9, 'point_right', ['pump-cage', 'pump-first'], { holding: chalk, grip: { pos: [.11, .015, .02], rot: [0, 0, PI / 2], type: 'small' } }),
      walk('porter2', 'townsfolk_3', [-1.95, 0, -.25], -1.4, 'idle_2', ['pump-sleepers', 'ferry-count'], { anchor: false }),
      walk('nurse', 'townsfolk_4', [-.85, 0, .5], 1.9, 'docs_hold', ['pump-palm', 'spire-triage']),
      walk('queue-1', 'townsfolk_6', [-.9, 0, 2.7], PI, 'wait_1', ['pump-palm'], { anchor: false }),
      walk('queue-2', 'townsfolk_1', [-.3, 0, 2.95], PI - .3, 'wait_2', ['pump-palm'], { anchor: false }),
    ]);
    stage.at('porter', [-2.2, 1.6, .5]);
    return {};
  }
}
