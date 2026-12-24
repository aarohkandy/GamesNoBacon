// What the story writes and leaves on South Quay: the tower's red wedge, and the last pictures of the
// long nights (a list of the dead, seven tags over seven plates, a cracked bell, hand-made signs).
// The endings stage their object at the quay head (P, looking toward the ferry), so these stand just
// behind and beside it, low enough to be in that picture.
import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import * as L from './lib.js';
import { makeClockFace } from './clock.js';
import { FONT, text, at, group, mesh, paper, enamel, board, marks, brassTag, createWriting } from './signs.js';

const { box, cyl, tube, rng } = L;
const PI = Math.PI;
const PX = -.1, PZ = -23.6; // where film.js stands an ending's object on this quay

export function quayWriting(kit, parent, { water, tower, sack }) {
  const writing = createWriting(parent);
  const r = rng(58);
  const onNode = [];
  const only = (ids, ...parts) => {
    const g = group(...parts);
    g.visible = false;
    parent.add(g);
    onNode.push([ids, g]);
    return g;
  };
  const build = fill => {
    const g = new T.Group(), batch = L.createBatch(kit);
    fill(batch);
    batch.build(g);
    return g;
  };
  const timber = kit.own(kit.materials.timber.clone());
  timber.vertexColors = false;
  const brass = kit.own(kit.materials.brass.clone());
  brass.vertexColors = false;
  const post = (x, z, h) => mesh(kit, new T.CylinderGeometry(.035, .045, h, 10), timber, [x, h / 2, z]);
  /** a painted board on two legs, its middle at height y, facing +z (turn) */
  const standing = (x, y, z, w, h, paint, options, turn = 0) => {
    const g = group(at(board(kit, w, h, paint, options), [0, y, 0]), post(-w * .38, -.04, y), post(w * .38, -.04, y));
    return at(g, [x, 0, z], [0, turn, 0]);
  };
  const lines = (g, W, H, rows) => rows.forEach(([words, y, size, options = {}]) => text(g, words, W / 2, H * y, H * size, { max: W * .9, ...options }));

  // the tower's face: what is left of the night, painted red to two o'clock
  const wedgePaint = kit.own(new T.MeshBasicMaterial({ color: new T.Color(1.3, .06, .04), transparent: true, opacity: .62, depthWrite: false }));
  const normal = new T.Vector3(Math.sin(-.42), 0, Math.cos(-.42));
  writing.add(/^CLOCK TOWER: a red wedge/, mesh(kit, new T.CircleGeometry(1.14, 40, PI / 6, PI / 3), wedgePaint,
    tower.clone().addScaledVector(normal, -.045).toArray(), [0, -.42, 0]));

  // ---- pump endings ----
  const hooks = group(build(b => {
    b.add('burlap', sack(r), { p: [-.85, .24, PZ - .35], r: [0, .5, .06], s: [.3, .27, .3] });
    b.add('rope', new T.TorusGeometry(.1, .016, 6, 18), { p: [-.85, .46, PZ - .35], r: [PI / 2, 0, 0] });
    for (let i = 0; i < 9; i++) {
      const x = -.62 + r() * .38, z = PZ - .12 + r() * .24, a = r() * 6;
      b.add('brass', tube([[0, 0, 0], [.07, 0, 0], [.095, 0, .02], [.085, 0, .05], [.062, 0, .045]].map(([px, , pz]) => [x + px * Math.cos(a) - pz * Math.sin(a), .012, z + px * Math.sin(a) + pz * Math.cos(a)]), .006, 14));
    }
  }), ...['3 COOPER’S', '7 COOPER’S', '12 NET LANE', '2 LOW BELL'].map((house, i) => at(brassTag(kit, .13, .08, [house]), [-.98 + i * .19, .22 + (i % 2) * .05, PZ - .04 + (i % 2) * .02], [-.25, (1.5 - i) * .16, (i - 1.5) * .1])));
  writing.add(/^SACK of empty brass hooks/, hooks);

  const table = build(b => {
    b.add('planks', new RoundedBoxGeometry(1.9, .05, .5, 2, .012), { p: [-.35, .52, PZ - .75] });
    for (const x of [-1.2, .5]) for (const z of [-.18, .18]) b.add('timber', cyl(.03, .036, .5, 8), { p: [x, .25, PZ - .75 + z] });
    for (const x of [-1.25, .55]) b.add('timber', cyl(.022, .022, .62, 8), { p: [x, .85, PZ - .9] });
    b.add('rope', tube([[-1.25, 1.14, PZ - .9], [-.35, 1.07, PZ - .9], [.55, 1.14, PZ - .9]], .006, 24));
    for (let i = 0; i < 7; i++) {
      const x = -1.1 + i * .25;
      b.add('whitePaint', new T.LatheGeometry([[0, 0], [.07, 0], [.105, .02], [.11, .022], [.075, .008], [0, .006]].map(([a, c]) => new T.Vector2(a, c)), 24), { p: [x, .546, PZ - .72] });
      b.add('rope', cyl(.002, .002, .07, 4), { p: [x, 1.05 + Math.abs(i - 3) * .016, PZ - .9] });
    }
  });
  const names = ['A. PIKE', 'J. MARSH', 'S. OSEI', 'H. COLE', 'L. QUAYLE', 'M. ORTA', 'N. DARBY'];
  const seven = group(table, ...names.map((name, i) => at(brassTag(kit, .1, .125, name.split(' ')), [-1.1 + i * .25, .94 + Math.abs(i - 3) * .016, PZ - .89], [0, 0, (r() - .5) * .14])));
  writing.add(/^SEVEN TAGS/, seven);
  // seven small lamps behind the plates, each with its pool of light on the board
  const pool = kit.own(new T.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, color: 0xffa64a,
    map: kit.own(L.canvasTexture(64, 64, (g, W, H) => {
      const fade = g.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, W / 2);
      fade.addColorStop(0, '#6a6a6a'); fade.addColorStop(1, '#000000');
      g.fillStyle = fade; g.fillRect(0, 0, W, H);
    })) }));
  const flame = kit.own(new T.MeshBasicMaterial({ color: new T.Color(3, 1.7, .6) }));
  const glass = kit.own(new T.MeshStandardMaterial({ color: 0xffe2b0, transparent: true, opacity: .25, roughness: .1, depthWrite: false }));
  const lamps = group(...Array.from({ length: 7 }, (_, i) => {
    const x = -1.1 + i * .25, z = PZ - .86;
    return group(mesh(kit, new T.CylinderGeometry(.028, .036, .022, 16), brass, [x, .557, z]),
      mesh(kit, new T.CylinderGeometry(.024, .028, .075, 16, 1, true), glass, [x, .606, z]),
      mesh(kit, new T.SphereGeometry(.009, 10, 8).scale(1, 2, 1), flame, [x, .595, z]),
      mesh(kit, new T.CircleGeometry(.14, 24), pool, [x, .547, z + .08], [-PI / 2, 0, 0]));
  }));
  only(['pump-ledge'], lamps);
  // the eighth plate and its spoon
  only(['pump-seven'], table.clone(true), build(b => {
    b.add('whitePaint', new T.LatheGeometry([[0, 0], [.07, 0], [.105, .02], [.11, .022], [.075, .008], [0, .006]].map(([a, c]) => new T.Vector2(a, c)), 24), { p: [-.35, .546, PZ - .56] });
    b.add('brass', tube([[-.2, .552, PZ - .5], [-.13, .555, PZ - .54], [-.09, .552, PZ - .56]], .005, 10));
    b.add('brass', new T.SphereGeometry(.022, 12, 8), { p: [-.215, .553, PZ - .49], s: [1.3, .3, 1] });
  }));

  // the list, pasted round a notice post so it reads from wherever it is looked at
  const column = new T.Group();
  const list = paper(kit, 1.38, .56, (g, W, H) => {
    g.fillStyle = '#17120c';
    for (let k = 0; k < 3; k++) {
      const x = W * (k + .5) / 3, max = W * .3;
      text(g, 'PUBLIC LIST', x, H * .1, H * .085, { weight: '900', max });
      text(g, 'OF THE DEAD', x, H * .2, H * .085, { weight: '900', max });
      g.fillRect(x - max / 2, H * .27, max, 4);
      text(g, 'T. VENM', x, H * .44, H * .13, { font: FONT.type, weight: '700', max });
      g.strokeStyle = '#9a1c14'; g.lineWidth = 7;
      g.beginPath(); g.moveTo(x - max * .4, H * .45); g.lineTo(x + max * .4, H * .43); g.stroke();
      text(g, 'T. VENN', x, H * .63, H * .14, { font: FONT.hand, color: '#9a1c14', max });
      for (let i = 0; i < 4; i++) g.fillRect(x - max / 2, H * (.77 + i * .05), max * (i === 3 ? .5 : 1), 2);
    }
  }, { torn: false, curl: 0, wave: 0, ppm: 740 });
  const wrap = new T.CylinderGeometry(.222, .222, .56, 48, 1, true);
  kit.own(wrap);
  list.geometry = wrap;
  list.material.side = T.FrontSide;
  column.add(at(list, [0, .78, 0]), mesh(kit, new T.CylinderGeometry(.215, .215, 1.1, 32), timber, [0, .55, 0]),
    mesh(kit, new T.ConeGeometry(.29, .14, 32), timber, [0, 1.17, 0]));
  writing.add(/^PUBLIC LIST OF THE DEAD/, at(column, [.9, 0, PZ - .8]));

  // the boat's nameboard, adrift among the reeds by the water stair
  const reeds = build(b => {
    for (let i = 0; i < 150; i++) {
      const x = 4.35 + r() * 1.1, z = -19.9 + r() * 1.6, h = .45 + r() * .65, lean = (r() - .5) * .3;
      b.add('rope', tube([[x, water - .1, z], [x + lean * .3, water + h * .6, z], [x + lean, water + h, z + (r() - .5) * .2]], .006, 5, 3), { tint: r() < .4 ? 0xc8b070 : 0x8a9a60 });
    }
  });
  writing.add(/NAMEBOARD floating/, reeds, at(board(kit, 1.3, .34, (g, W, H) => text(g, 'QUINCE', W / 2, H * .54, H * .66, { weight: '900', max: W * .9 }), { coat: '#e4dcc0', ink: '#7c1c14' }), [4.55, water + .05, -18.6], [-PI / 2 + .12, -.5, 0]));

  const clockOnPost = (x, z, hours, plate) => {
    const face = makeClockFace(kit, .24);
    face.set(hours);
    face.mesh.position.set(0, 1.0, .05);
    return at(group(face.mesh, mesh(kit, new T.TorusGeometry(.25, .025, 10, 36), brass, [0, 1.0, .05]), mesh(kit, new T.CylinderGeometry(.04, .06, .76, 12), timber, [0, .38, -.02]),
      mesh(kit, new T.CylinderGeometry(.27, .27, .07, 36), timber, [0, 1.0, 0], [PI / 2, 0, 0]),
      at(enamel(kit, .46, .1, (g, W, H) => text(g, plate, W / 2, H / 2 + 2, H * .56, { font: FONT.plate, weight: '800', max: W * .82 })), [0, .62, .07])), [x, 0, z], [0, .12, 0]);
  };
  writing.add(/^STREET CLOCK: 5:00/, clockOnPost(-1.0, PZ - .7, 5, 'NET LANE'));
  writing.add(/^HOSPITAL CLOCK/, clockOnPost(.85, PZ - .9, 2 + 9 / 60, 'HOSPITAL'));

  writing.add(/^SIGN: WATER, ONE MUG/, group(post(-.95, PZ - .6, .9), at(enamel(kit, .62, .38, (g, W, H) => lines(g, W, H, [['WATER', .3, .28, { font: FONT.plate, weight: '900' }], ['ONE MUG', .6, .2, { font: FONT.plate, weight: '800' }], ['PER PERSON', .82, .17, { font: FONT.plate, weight: '800' }]])), [-.95, .82, PZ - .55], [0, .15, 0])));

  // ---- spire endings ----
  const poster = group(
    at(paper(kit, .42, .5, (g, W, H) => {
      g.fillStyle = '#1d2740'; g.fillRect(W * .05, H * .05, W * .9, H * .9);
      g.fillStyle = '#e9e0c6';
      lines(g, W, H, [['DIRECTOR', .24, .11, { weight: '700' }], ['VOSS', .42, .17, { weight: '900' }], ['STAY CA', .72, .13, { weight: '700' }]]);
      g.globalCompositeOperation = 'destination-out';
      g.beginPath(); g.moveTo(W, H * .3); for (let y = .36, i = 0; y <= 1.02; y += .06, i++) g.lineTo(W * (.62 + (i % 2) * .12 - y * .1), H * y); g.lineTo(W, H); g.fill();
    }), [-.62, .014, PZ - .4], [-PI / 2, 0, .5]),
    // the hailer on the post by the gangway
    mesh(kit, new T.LatheGeometry([[.03, 0], [.05, .1], [.09, .2], [.17, .28], [.19, .29]].map(([x, y]) => new T.Vector2(x, y)), 24), kit.own(new T.MeshStandardMaterial({ color: 0x55605c, metalness: .5, roughness: .45, side: T.DoubleSide })), [.62, 1.35, PZ - .9], [PI / 2 - .1, 0, .5]),
    post(.62, PZ - .95, 1.36));
  writing.add(/^LAMPPOST SPEAKER/, poster);

  const bell = group(build(b => {
    for (const x of [-.34, .34]) b.add('timber', box(.07, 1.12, .07), { p: [x, .56, 0] });
    b.add('timber', box(.86, .09, .1), { p: [0, 1.14, 0] });
    b.add('brass', new T.LatheGeometry([[0, .4], [.09, .38], [.14, .29], [.16, .12], [.24, .03], [.25, 0], [.22, .02], [.14, .12], [.12, .28], [0, .34]].map(([x, y]) => new T.Vector2(x, y)), 36), { p: [0, .66, 0] });
    b.add('iron', cyl(.02, .02, .08, 8), { p: [0, 1.08, 0] });
    b.add('rope', tube([[0, .7, 0], [.02, .5, .05], [-.03, .34, .08]], .012, 10));
    b.add('tar', tube([[.02, .665, .252], [.045, .74, .2], [.025, .8, .178], [.06, .88, .166]], .005, 16));
  }));
  writing.add(/SHIP.S BELL/, at(bell, [-.95, 0, PZ - .8], [0, .2, 0]));

  const chalkMarks = (w, h, paint) => marks(kit, w, h, paint, { color: '#eceade', grain: .7 });
  const hulls = group(...Array.from({ length: 11 }, (_, i) => at(chalkMarks(.2, .24, (g, W, H) => text(g, String(i + 1), W / 2, H / 2, H * .8, { font: FONT.chalk, max: W * .94 })),
    [-1.1 + (i % 6) * .34 + (i > 5 ? .17 : 0), .006, PZ - .42 - (i > 5 ? .4 : 0)], [-PI / 2, 0, (r() - .5) * .2])));
  writing.add(/^ELEVEN HULLS/, hulls);

  writing.add(/^PORT CLOSED/, standing(-.98, .78, PZ - .7, .72, .34, (g, W, H) => lines(g, W, H, [['PORT CLOSED', .52, .4, { font: FONT.plate, weight: '900' }]]), { coat: '#c8bd9c', ink: '#7c1c14' }, .22));
  writing.add(/^BREAD COMMITTEE/, standing(.78, .76, PZ - .75, .76, .52, (g, W, H) => {
    g.fillStyle = '#eceade';
    lines(g, W, H, [['BREAD', .24, .22, { font: FONT.chalk }], ['COMMITTEE', .48, .18, { font: FONT.chalk }], ['chair: M. VENN', .78, .15, { font: FONT.chalk }]]);
  }, { coat: '#1c2422', ink: '#eceade' }, -.2));
  writing.add(/^WINTER HOTEL/, standing(-.7, 1.02, PZ - 1.1, 1.3, .36, (g, W, H) => lines(g, W, H, [['WINTER HOTEL', .54, .5, { weight: '700' }]]), { coat: '#26443a', ink: '#e7d9a8' }, .1));

  // ---- ferry endings ----
  writing.add(/^BACK OF A MENU/, group(build(b => b.add('planks', new RoundedBoxGeometry(.42, .34, .36, 2, .02), { p: [-.68, .17, PZ - .3] })),
    at(paper(kit, .28, .36, (g, W, H) => {
      g.fillStyle = '#1b1610';
      lines(g, W, H, [['FERRY CONTRACT', .12, .075, { font: FONT.hand }]]);
      g.fillRect(W * .1, H * .18, W * .8, 3);
      const signers = ['S. Quayle', 'M. Venn', 'A. Osei', 'J. Marsh', 'Ena', 'R. Cole', 'the Rowes', 'Ben (9)', 'H. Pike', 'N. Darby', 'L. Orta', 'Lin'];
      signers.forEach((n, i) => text(g, n, W * (i % 2 ? .72 : .3) + (i % 3) * 6, H * (.28 + Math.floor(i / 2) * .11), H * .06, { font: i % 3 ? FONT.script : FONT.hand, max: W * .4, color: i % 2 ? '#1b2750' : '#221a12' }));
    }, { tint: '#e2d6b4', torn: false }), [-.68, .346, PZ - .3], [-PI / 2, 0, -.1])));
  writing.add(/^SIGN: BATHS/, standing(-.95, .74, PZ - .65, .74, .4, (g, W, H) => lines(g, W, H, [['BATHS', .34, .34, { font: FONT.plate, weight: '900' }], ['NO NAME NEEDED', .72, .17, { font: FONT.plate, weight: '800' }]]), { coat: '#d8d0b4' }, .2));
  writing.add(/BOARD on a cart: REMOVALS/, group(build(b => {
    for (const x of [-1.32, -.62]) b.add('rubber', new T.TorusGeometry(.2, .025, 8, 28), { p: [x, .22, PZ - .62] });
    b.add('planks', box(1.0, .06, .5), { p: [-.97, .34, PZ - .85] });
    b.add('burlap', new RoundedBoxGeometry(.8, .2, .34, 3, .08), { p: [-.97, .47, PZ - .9] });
    for (const x of [-1.2, -.95]) b.add('timber', box(.04, .5, .04), { p: [x, .8, PZ - 1.0] });
    b.add('timber', box(.3, .04, .04), { p: [-1.07, 1.05, PZ - 1.0] });
  }), at(board(kit, .9, .4, (g, W, H) => lines(g, W, H, [['REMOVALS', .34, .34, { font: FONT.plate, weight: '900' }], ['NEW HARBOUR 30 MILES', .73, .16, { font: FONT.plate, weight: '800' }]])), [-.97, .62, PZ - .58], [-.08, .06, .02])));
  // the bond register, open on the clerk's desk
  writing.add(/^REGISTER: BOND/, group(build(b => {
    b.add('timber', box(.08, .86, .08), { p: [-.85, .43, PZ - .35] });
    b.add('timber', box(.34, .04, .28), { p: [-.85, .03, PZ - .35] });
    b.add('planks', new RoundedBoxGeometry(.56, .05, .4, 2, .012), { p: [-.85, .88, PZ - .35], r: [.4, 0, 0] });
  }), at(paper(kit, .5, .34, (g, W, H) => {
    g.fillStyle = '#2a2015';
    g.fillRect(W / 2 - 2, 0, 4, H);
    for (let i = 0; i < 9; i++) g.fillRect(W * .06, H * (.16 + i * .09), W * .38, 2);
    text(g, 'REGISTER', W * .25, H * .09, H * .08, { weight: '900', max: W * .4 });
    text(g, 'BOND', W * .75, H * .22, H * .12, { weight: '900', max: W * .42 });
    text(g, 'SIGNATORY', W * .75, H * .38, H * .1, { weight: '700', max: W * .42 });
    g.fillRect(W * .56, H * .68, W * .38, 6);
    text(g, '\u2715', W * .575, H * .62, H * .09, { color: '#8a1a14' });
  }, { tint: '#ddd3b4', torn: false, curl: 0 }), [-.85, .916, PZ - .338], [-PI / 2 + .4, 0, 0])));

  const spot = (x, y, z, yaw = 0) => ({ p: [x, y, z], yaw });
  const anchors = {
    clocktower: spot(...tower.toArray()), sky: spot(tower.x, tower.y + 6, tower.z), hill: spot(30, 9, -80), hillstairs: spot(-4.4, 1.2, -13, PI / 2),
    door: spot(-5.1, 1.2, .2 - 1.6, PI / 2), sea: spot(9, water, -22), water: spot(5.5, water, -20), harbour: spot(9, water + .3, -16), mouth: spot(7, water, -24), flood: spot(3.85, 1.2, -17, -PI / 2),
    basin: spot(4.55, water + .08, -18.6), reeds: spot(4.8, water + .4, -19.2), sack: spot(-.82, .3, PZ - .2), table: spot(-.35, .9, PZ - .8), lamps: spot(-.35, .7, PZ - .75),
    list: spot(.9, .78, PZ - .8), street: spot(-1.0, .9, PZ - .65), phone: spot(PX, .2, PZ), queue: spot(-.95, .82, PZ - .55), pail: spot(-.95, .2, PZ - .5),
    stop: spot(.6, 1.2, PZ - .9), lamppost: spot(.62, 1.4, PZ - .85), speaker: spot(.62, 1.4, PZ - .75), bell: spot(-.95, .85, PZ - .75), quay: spot(-.95, .85, PZ - .75),
    flats: spot(-.3, .02, PZ - .6), mud: spot(-.3, .02, PZ - .6), crowd: spot(-.1, .95, -24), market: spot(-.7, 1.02, PZ - 1.05), lock: spot(-5.0, 1.1, -7.4, PI / 2),
    wash: spot(1.5, .05, -22), dock: spot(-.97, .62, PZ - .58), beds: spot(9, water + .5, -12), beach: spot(3.5, 0, -18), groyne: spot(3.52, .2, -18), socks: spot(PX, .4, PZ),
    register: spot(-.85, .92, PZ - .34), glass: spot(-5.0, 2.2, -14.6, PI / 2), pier: spot(2.9, .6, -22), kitchen: spot(-5.1, 1.5, .2, PI / 2), silk: spot(PX, .2, PZ), chain: spot(3.6, .1, -20), hands: spot(PX, .5, PZ), people: spot(-.1, .95, -24),
  };

  return {
    anchors,
    write(list, node) {
      writing.write(list);
      for (const [ids, g] of onNode) g.visible = ids.includes(node?.id);
    },
  };
}
