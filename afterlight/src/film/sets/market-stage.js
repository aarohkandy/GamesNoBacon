// The night market's part in the story: what is written there, the things the notes point at,
// and the walk-ons who stand in it for a scene.
import * as T from 'three';
import * as L from './lib.js';
import { slab, lathe, words, chain, leaf, propMaterials } from './city-stage.js';
import { makeClockFace } from './clock.js';

const { cyl, rod, rng, V } = L;
const PI = Math.PI;

export async function stageMarket(kit, group, stage, models, { hoistX }) {
  propMaterials(kit);
  const r = rng(91);
  const card = o => stage.card(o);

  // ---------- where the camera can be sent ----------
  for (const [name, p, yaw = 0, view] of /** @type {[string, number[], number?, number[]?][]} */ ([
    ['market', [0, 1.5, -3]], ['arcade', [.25, 3.1, -6.5]], ['aisle', [0, .1, -1.1], 0, [1.2, 1.3, 1.6]], ['floor', [0, 0, -.7]],
    ['gates', [.25, .95, -3.75]], ['gate', [.25, 1.1, -3.75]], ['turnstiles', [.4, .8, -3.3], 0, [.55, .35, 1.6]], ['roofpost', [1.66, 1.62, -3.3], 0, [-.5, .05, 1.15]],
    ['rope', [-1.06, 1.5, -3.02], 0, [.45, .1, .9]], ['boots', [.6, .08, .3], 0, [.55, .55, .75]], ['water', [6.2, -1.2, 0]], ['line', [4.2, .2, 1.3], -PI / 2],
    ['roof', [-2.3, 2.4, -3.3]], ['top', [.25, 3.6, -9.2]], ['houses', [-6.3, 2.4, -2.5], PI / 2], ['bridge', [8, .2, -6]],
    ['pans', [3.2, .98, -.55], -PI / 2], ['slip', [4.5, .1, 1.7], -PI / 2], ['crane', [hoistX - .02, 1.1, -2.72], -PI / 2], ['net', [hoistX + 1.45, 1, -2.7], -PI / 2],
    ['hands', [.7, 1.05, .2]], ['aprons', [1.95, 1.3, -1.2], -.35], ['screen', [1.95, 1.3, -1.2], -.35, [-.2, .1, .8]],
  ])) stage.at(name, p, yaw, view);
  stage.at('line', [0, .05, -.9], 0, [.9, 1.1, 1.3], ['ferry-carts']);

  stage.at('woman', [-.95, 1.5, -2.6]);
  stage.at('train', [.95, 2.5, -3.72]);

  // ---------- the turnstiles: the sign, a chain and padlock ----------
  const shut = node => node.id !== 'rush' && node.id !== 'line';
  const pull = card({ match: /^SIGN on the turnstiles:/, always: 'PULL BELL,\nGATES OPEN', text: () => 'PULL BELL,\nGATES OPEN', style: 'enamel', w: .62, h: .24, p: [.3, 2.08, -3.68] }); // above the heads of the queue
  stage.show(pull, shut);
  stage.show(stage.prop(b => {
    b.add('iron', slab(.66, .28, .022), { p: [.3, 2.08, -3.695] });
    for (const x of [.04, .56]) chain(b, [[x, 2.22, -3.7], [x, 2.5, -3.74]], .018);
    chain(b, [[.02, 1.06, -3.71], [.14, .9, -3.66], [.3, .98, -3.69], [.52, .86, -3.65], [.62, 1.04, -3.71]], .036);
    b.add('brass', slab(.12, .11, .045, .02), { p: [.52, .79, -3.63] });
    b.add('iron', new T.TorusGeometry(.036, .011, 8, 20, PI), { p: [.52, .845, -3.63] });
    b.add('tar', new T.CircleGeometry(.012, 10), { p: [.52, .79, -3.605] });
  }), shut);

  // ---------- the roof post the queue shakes ----------
  stage.prop(b => {
    b.add('timber', slab(.17, 2.9, .17, .03), { p: [0, 1.45, 0], tint: 0x8a7a66 });
    b.add('timber', slab(.5, .14, .2, .03), { p: [0, 2.94, 0], tint: 0x6a5c4c });
    rod(b, 'timber', [0, 3.03, 0], [.89, 3.03, -.53], .06);
    for (const s of [-1, 1]) rod(b, 'timber', [s * .06, 2.45, 0], [s * .32, 2.9, 0], .032);
    // the split: a splinter standing off the grain, an iron band that has given way
    b.add('timber', new T.ConeGeometry(.03, .5, 4), { p: [.085, 1.72, .07], r: [.12, .4, -.16], tint: 0xf0dcc0 });
    b.add('iron', new T.TorusGeometry(.12, .012, 5, 4), { p: [0, 1.18, 0], r: [PI / 2, 0, PI / 4] });
  }, { p: [1.66, 0, -3.42] });
  card({ always: '', clear: true, w: .17, h: 1.1, p: [1.66, 1.62, -3.332], draw: (g, W, H) => {
    const s = rng(17);
    const run = (x, y, end, width) => {
      g.strokeStyle = '#0d0805'; g.lineWidth = width; g.beginPath(); g.moveTo(x, y);
      while (y < end) { y += H * .05; x += (s() - .5) * W * .26; g.lineTo(x, y); }
      g.stroke();
      g.strokeStyle = '#c59a68'; g.lineWidth = width * .3; g.stroke();
    };
    run(W * .5, H * .04, H * .96, W * .12);
    run(W * .5, H * .4, H * .72, W * .06);
  } });

  // ---------- the wall clock ----------
  const face = makeClockFace(kit, .3);
  face.mesh.position.set(-.55, 2.86, -3.7);
  group.add(face.mesh);
  stage.at('clock', [-.55, 2.86, -3.7], 0, [.1, -.1, 1.3]);
  stage.prop(b => {
    b.add('iron', new T.TorusGeometry(.31, .035, 10, 40), { p: [-.55, 2.86, -3.7] });
    b.add('iron', cyl(.33, .33, .08, 32), { p: [-.55, 2.86, -3.748], r: [PI / 2, 0, 0] });
    rod(b, 'iron', [-.55, 3.17, -3.74], [-.55, 4.24, -3.9], .018);
  });
  stage.on((node, entries) => {
    const at = entries.map(e => /^CLOCK on the market wall: (\d+):(\d+)/.exec(e)).find(Boolean);
    if (at) face.set(+at[1] + at[2] / 60);
  });

  // ---------- the departure board, over the gates ----------
  card({ match: /^DEPARTURE BOARD:/, text: () => 'DEPARTURES\nINLAND · FIRST TRAIN\n04:00', style: 'slate', font: 'ui-monospace, Menlo, monospace', color: '#e9d9a6', glow: .12, w: .66, h: .36, p: [.95, 2.5, -3.72] });
  stage.show(stage.prop(b => {
    b.add('timber', slab(.72, .42, .05, .015), { p: [.95, 2.5, -3.755] });
    for (const x of [.68, 1.22]) chain(b, [[x, 2.86, -3.76], [x, 4.2, -3.9]], .02);
  }), (node, entries) => entries.some(e => e.startsWith('DEPARTURE')));

  // ---------- the fingerpost ----------
  const arrows = (node, entries) => entries.some(e => e.startsWith('ARROWS'));
  stage.show(stage.prop(b => {
    b.add('timber', slab(.1, 1.75, .1, .02), { p: [-1.95, .875, -1.85] });
    b.add('brass', new T.SphereGeometry(.065, 14, 10), { p: [-1.95, 1.8, -1.85] });
  }), arrows);
  const arrow = (label, y, left) => {
    const w = .62, h = .17, tip = .11;
    const points = left ? [[-w / 2 - tip, 0], [-w / 2, h / 2], [w / 2, h / 2], [w / 2, -h / 2], [-w / 2, -h / 2]]
      : [[w / 2 + tip, 0], [w / 2, -h / 2], [-w / 2, -h / 2], [-w / 2, h / 2], [w / 2, h / 2]];
    const shape = new T.Shape(points.map(p => new T.Vector2(...p)));
    const x = -1.95 + (left ? -.22 : .22);
    stage.show(stage.prop(b => b.add('timber', new T.ExtrudeGeometry(shape, { depth: .03, bevelEnabled: true, bevelSize: .006, bevelThickness: .006 }), { p: [x, y, -1.79] })), arrows);
    card({ match: /^ARROWS:/, text: () => label, style: 'wood', w: w - .04, h: h - .04, p: [x, y, -1.752] });
  };
  arrow('◀  DOCKS', 1.62, true);
  arrow('BURIAL STEPS  ▶', 1.4, false);

  // ---------- the ration office door, its green glass eye at a child's height ----------
  const DOOR = [2.66, 0, 1.12], facing = -PI / 2 + .35;
  const door = new T.Group();
  door.position.set(.../** @type {[number, number, number]} */ (DOOR));
  door.rotation.y = facing;
  group.add(door);
  const office = (node, entries) => entries.some(e => e.startsWith('SIGN: RATION OFFICE')) || node.id === 'pump-scales';
  stage.show(door, office);
  const build = L.createBatch(kit);
  build.add('planks', slab(.98, 2.05, .07, .012), { p: [0, 1.025, 0], tint: 0xa0b0a0 });
  for (const x of [-.55, .55]) build.add('timber', slab(.13, 2.3, .16, .02), { p: [x, 1.15, 0] });
  build.add('timber', slab(1.3, .14, .18, .02), { p: [0, 2.3, 0] });
  for (const y of [.35, 1.75]) build.add('iron', slab(.86, .07, .012), { p: [0, y, .042] });
  build.add('brass', new T.TorusGeometry(.075, .018, 10, 32), { p: [0, .98, .045] });
  build.add('brass', new T.SphereGeometry(.026, 12, 8), { p: [.34, 1.02, .07] });
  build.build(door);
  kit.std('greenEye', { color: 0x1d6a48, roughness: .04, metalness: .3, emissive: 0x1f8a58, emissiveIntensity: .9 });
  const eye = new T.Mesh(kit.own(new T.SphereGeometry(.062, 24, 16, 0, PI * 2, 0, PI / 2).rotateX(PI / 2).scale(1, 1, .55)), kit.materials.greenEye);
  eye.geometry.setAttribute('color', new T.BufferAttribute(new Float32Array(eye.geometry.attributes.position.count * 3).fill(1), 3));
  eye.position.set(0, .98, .045);
  door.add(eye);
  card({ match: /^SIGN: RATION OFFICE/, text: () => 'RATION OFFICE', style: 'enamel', w: .62, h: .2, p: [0, 1.72, .06], parent: door });
  door.updateMatrixWorld(true);
  const onDoor = (x, y, z) => V(x, y, z).applyMatrix4(door.matrixWorld).toArray();
  stage.at('eye', onDoor(0, .98, .08), facing, [-.62, .12, -.1]);
  stage.at('door', onDoor(0, 1.35, .05), facing, [-1.5, .1, -.3]);

  // ---------- a wrecked stall, with the notice and the minutes pinned to it ----------
  const wrecked = (node, entries) => entries.some(e => /^(NOTICE|MINUTES)/.test(e));
  stage.show(stage.prop(b => {
    for (let i = 0; i < 5; i++) b.add('planks', slab(.19, 1.55 - i * .09 + r() * .2, .035, .01), { p: [-.42 + i * .21, .7 - i * .03, -.02 - r() * .02], r: [-.1, 0, (r() - .5) * .14], tint: new T.Color(0xffffff).multiplyScalar(.7 + r() * .4) });
    rod(b, 'timber', [-.6, .1, .05], [.66, 1.2, .02], .035);
    rod(b, 'timber', [-.55, 0, -.1], [-.4, 1.62, -.12], .045);
  }, { p: [-1.75, 0, 1.15], r: [0, .4, 0] }), wrecked);
  const pinned = new T.Group();
  pinned.position.set(-1.75, 0, 1.15);
  pinned.rotation.y = .4;
  group.add(pinned);
  card({ match: /^NOTICE:/, text: () => 'NOTICE\nEVACUATION\nSUCCESSFUL\nby order of the Office of Works', w: .34, h: .44, p: [-.2, 1.02, .07], r: [-.1, 0, .05], parent: pinned });
  card({ match: /^MINUTES:/, w: .24, h: .62, p: [.22, .9, .075], r: [-.1, 0, -.04], parent: pinned, draw: (g, W, H) => {
    words(g, 'MINUTES', W * .1, H * .01, W * .8, H * .08);
    const names = ['A. Hobb', 'M. Hobb', 'L. Ferrow', 'T. Ness', 'J. Ness', 'R. Calder', 'P. Calder', 'S. Orley', 'E. Orley', 'D. Vaizey', 'N. Barlow', 'K. Barlow', 'B. Quell', 'I. Marsh', 'O. Marsh', 'W. Tane', 'C. Tane', 'F. Lisle', 'G. Lisle', 'H. Pryor'];
    names.forEach((name, i) => words(g, name, W * .1, H * (.1 + i * .044), W * .8, H * .042, { align: 'left', weight: '400' }));
  } });
  pinned.updateMatrixWorld(true);
  stage.at('list', V(.02, .98, .08).applyMatrix4(pinned.matrixWorld).toArray(), .4, [.3, .1, .6], ['pump-ice']);

  // ---------- the list on the crates, two names struck through ----------
  card({ match: /^LIST OF NAMES/, w: .26, h: .34, p: [-1.86, .625, -.58], r: [-PI / 2, .25, 0], draw: (g, W, H) => {
    words(g, 'TO GO UP', W * .08, H * .02, W * .84, H * .13);
    ['Hobb, two', 'Ferrow', 'Old Ness', 'Calder, five', 'Orley', 'Barlow'].forEach((name, i) => {
      const y = H * (.19 + i * .128);
      words(g, name, W * .1, y, W * .8, H * .11, { align: 'left', font: HANDFONT, weight: '600' });
      if (i === 2 || i === 4) { g.fillStyle = '#7a1c14'; g.fillRect(W * .08, y + H * .052, W * .66, H * .016); }
    });
  } });
  stage.at('list', [-1.86, .63, -.58], .25, [.12, .5, .36]);

  // ---------- painted on the setts ----------
  const paint = (name, g, W, H, seed, draw) => draw(g, W, H, rng(seed));
  card({ match: /^WHITE SALT LINE/, clear: true, w: 5.6, h: .24, px: 180, p: [-.1, .012, -1.35], r: [-PI / 2, 0, 0], draw: (g, W, H) => paint('salt', g, W, H, 3, (g2, w, h, s) => {
    for (let i = 0; i < 5200; i++) {
      const x = s() * w, y = h / 2 + (s() - .5) * h * .55 * (s() + .3) + Math.sin(x * .03) * h * .1;
      g2.fillStyle = `rgba(230,236,238,${.5 + s() * .5})`;
      g2.beginPath(); g2.arc(x, y, .5 + s() * 2.2, 0, 7); g2.fill();
    }
  }) });
  card({ match: /^NINE WHITE LINES/, clear: true, w: 4.6, h: 3.4, px: 220, p: [.05, .011, -.6], r: [-PI / 2, 0, 0], draw: (g, W, H) => paint('lines', g, W, H, 5, (g2, w, h, s) => {
    for (let n = 0; n < 9; n++) {
      const x = w * (.05 + n * .1125);
      for (let i = 0; i < 900; i++) {
        g2.fillStyle = `rgba(222,224,216,${.35 + s() * .6})`;
        g2.fillRect(x + (s() - .5) * 17, s() * h, 3 + s() * 4, 3 + s() * 7);
      }
      g2.fillStyle = 'rgba(222,224,216,.9)';
      g2.font = '700 46px Georgia'; g2.textAlign = 'center'; g2.fillText(String(n + 1), x, h - 30);
    }
  }) });

  // ---------- the floor splitting, black water coming through ----------
  const split = ['stairs', 'rush'];
  kit.std('blackwater', { color: 0x4a6068, roughness: .06, metalness: .92, envMapIntensity: 2.2 });
  const pool = new T.Shape();
  for (let i = 0; i <= 22; i++) {
    const a = i / 22 * PI * 2, q = .28 * (.6 + .5 * r() + .25 * Math.sin(a * 3));
    pool[i ? 'lineTo' : 'moveTo'](Math.cos(a) * q * 1.35, Math.sin(a) * q * .75);
  }
  const water = new T.Mesh(kit.own(new T.ShapeGeometry(pool).rotateX(-PI / 2)), kit.materials.blackwater);
  water.geometry.setAttribute('color', new T.BufferAttribute(new Float32Array(water.geometry.attributes.position.count * 3).fill(1), 3));
  water.position.set(.55, .006, .28);
  water.receiveShadow = true;
  group.add(water);
  stage.show(water, split);
  stage.prop(b => {
    for (let i = 0; i < 17; i++) {
      const a = i / 17 * PI * 2 + r() * .3, x = .55 + Math.cos(a) * (.34 + r() * .12), z = .28 + Math.sin(a) * (.19 + r() * .1);
      b.add('coping', slab(.09 + r() * .09, .05, .08 + r() * .07, .018), { p: [x, .012 + r() * .02, z], r: [(r() - .5) * .7, r() * PI, (r() - .5) * .7], tint: new T.Color().setScalar(.55 + r() * .5) });
    }
  }, { ids: split });
  card({ ids: split, always: '', clear: true, w: 2.6, h: 1.3, px: 320, p: [.55, .009, .28], r: [-PI / 2, .35, 0], draw: (g, W, H) => paint('crack', g, W, H, 11, (g2, w, h, s) => {
    const run = (x, y, dx, dy, steps, width) => {
      g2.lineCap = 'round';
      for (let i = 0; i < steps; i++) {
        const nx = x + dx + (s() - .5) * 34, ny = y + dy + (s() - .5) * 34;
        g2.strokeStyle = '#010203'; g2.lineWidth = width * (1 - i / steps) + 1.5;
        g2.beginPath(); g2.moveTo(x, y); g2.lineTo(nx, ny); g2.stroke();
        if (s() < .18 && width > 6) run(nx, ny, dx * .6 - dy * .7, dy * .6 + dx * .7, 4, width * .4);
        x = nx; y = ny;
      }
    };
    run(w / 2, h / 2, 34, 6, 11, 11);
    run(w / 2, h / 2, -34, -5, 11, 11);
  }) });

  // ---------- a parcel of fish on the watchman's sill ----------
  stage.show(stage.prop(b => {
    b.add('paper', slab(.3, .09, .17, .04), { p: [0, .045, 0], r: [0, .2, 0] });
    for (const s of [-.07, .08]) b.add('rope', new T.TorusGeometry(.078, .0055, 6, 22), { p: [s, .047, -s * .2], r: [0, PI / 2 + .2, 0], s: [1.18, .68, 1] });
    b.add('rope', new T.TorusGeometry(.018, .0045, 6, 14), { p: [.08, .098, 0], r: [PI / 2, 0, 0] });
  }, { p: [-2.2, 1.14, -2.72] }), ['line']);
  stage.at('parcel', [-2.2, 1.19, -2.72], .32, [.3, .22, .66]);

  // ---------- a stall that floated into the turnstiles ----------
  stage.show(stage.prop(b => {
    for (const [x, z, a] of [[-.5, 0, .5], [.45, .1, -.35], [.05, -.1, .12]]) rod(b, 'timber', [x, .06, z], [x + a, 1.35, z - .25], .05);
    for (let i = 0; i < 6; i++) b.add('planks', slab(1.25, .05, .14, .01), { p: [(r() - .5) * .2, .42 + i * .09, -i * .07], r: [.55, (r() - .5) * .25, .38 + (r() - .5) * .1], tint: 0xb8b0a0 });
    const sail = new T.PlaneGeometry(1.5, 1, 14, 8);
    const p = sail.attributes.position;
    for (let i = 0; i < p.count; i++) p.setZ(i, .12 * Math.sin(p.getX(i) * 7) * (p.getY(i) + .5) + .07 * Math.sin(p.getY(i) * 11));
    sail.computeVertexNormals();
    b.add('awningWreck', sail, { p: [.2, .92, .12], r: [-.7, .2, .42] });
  }, { p: [-.25, 0, -3.15] }), ['line', 'undertow']);

  // ---------- the inspection screen: a fitter's glass in a brass case on its own stand ----------
  const glass = card({ always: 'market', w: .46, h: .34, px: 1400, p: [1.95, 1.3, -1.165], r: [0, -.35, 0], glow: .85, style: 'slate', draw: (g, W, H, value) => screen(g, W, H, value) });
  stage.on((node, entries) => {
    // the same canvas redraws for what the scene looks at
    const want = node.id === 'pump-arcade' ? 'fish' : node.id === 'pump-terraces' ? 'grave' : node.id === 'pump-ice' ? 'aprons' : 'market';
    const texture = glass.material.map, canvas = texture.image;
    /** @type {(...args:any[]) => void} */ (screen)(canvas.getContext('2d'), canvas.width, canvas.height, want, entries);
    texture.needsUpdate = true;
  });
  const SCREENS = ['pump-arcade', 'pump-terraces', 'pump-ice'];
  stage.show(glass, SCREENS);
  stage.prop(b => {
    const m = new T.Matrix4().makeRotationY(-.35).setPosition(1.95, 1.3, -1.2);
    const put = (name, g, x, y, z) => b.add(name, g, { matrix: m.clone().multiply(new T.Matrix4().makeTranslation(x, y, z)) });
    put('iron', slab(.56, .44, .12, .035), 0, 0, -.035);
    for (const [w, h, x, y] of [[.52, .035, 0, .192], [.52, .035, 0, -.192], [.035, .36, .243, 0], [.035, .36, -.243, 0]]) put('brass', slab(w, h, .03, .012), x, y, .038);
    for (const x of [-.14, -.05, .04]) put('brass', cyl(.022, .022, .025, 14).rotateX(PI / 2), x + .14, -.232, .02);
    put('iron', cyl(.028, .045, 1.05, 12), 0, -.74, -.04);
    put('iron', lathe([[0, 0], [.2, 0], [.19, .03], [.05, .06], [0, .06]]), 0, -1.3, -.04);
  }, { ids: SCREENS });

  // ---------- a set on the crates, pans on the stall ----------
  batchModel(kit, group, models.vintage_radio_transceiver, { p: [-2.3, .615, -.95], r: [0, .9, 0], s: .72 });
  stage.at('radio', [-2.28, .77, -.92], .9, [.6, .25, .45]);
  for (const [x, y, z, turn] of [[2.98, .93, -.3, 1.9], [3.08, .96, -.92, 1.1]]) batchModel(kit, group, models.brass_pan_01, { p: [x, y, z], r: [0, turn, 0], s: 1.2 });

  // ---------- walk-ons ----------
  const sheet = w => {
    const mesh = new T.Mesh(kit.own(leaf(w, w * 1.35, .01)), kit.materials.paper);
    mesh.geometry.setAttribute('color', new T.BufferAttribute(new Float32Array(mesh.geometry.attributes.position.count * 3).fill(1), 3));
    group.add(mesh);
    return mesh;
  };
  await Promise.all([
    stage.person('girl', 'townsfolk_1', { p: [-1.62, -.38, -2.62], yaw: .5, clip: 'crouch', size: .68, ids: ['rush'] }), // the crouch stands on its toes .38 up
    stage.person('porter', 'townsfolk_3', { p: [.95, 0, -1.55], yaw: -.45, clip: 'docs_hold', ids: ['spire-salt'] }),
    stage.person('trader', 'townsfolk_2', { p: [-1.3, 0, -1.45], yaw: .55, clip: 'docs_hold', ids: ['spire-aprons'], holding: sheet(.19), grip: { pos: [.06, .03, 0], type: 'flat' } }),
  ]);
  stage.at('girl', [-1.62, .62, -2.62], .5);
  // the porter's broom and Sil's sweeping need something to lean on
  stage.show(stage.prop(b => {
    rod(b, 'timber', [0, .25, 0], [.06, 1.45, -.2], .018);
    for (let i = 0; i < 44; i++) rod(b, 'root', [(r() - .5) * .06, .26, (r() - .5) * .04], [(r() - .5) * .3, .02, .03 + (r() - .5) * .14], .004);
    b.add('rope', new T.TorusGeometry(.028, .007, 6, 14), { p: [0, .25, 0], r: [PI / 2, 0, 0] });
  }, { p: [-.95, 0, -.55] }), ['spire-salt']);
}

const HANDFONT = '"Bradley Hand", "Segoe Print", cursive';

/** What the inspection glass shows: green phosphor over the thing itself. */
function screen(g, W, H, mode) {
  const s = rng(mode.length * 7 + 1);
  g.fillStyle = '#04120c'; g.fillRect(0, 0, W, H);
  g.strokeStyle = g.fillStyle = '#7fe8a8';
  g.lineWidth = W * .006; g.lineCap = 'round';
  const line = (...p) => { g.beginPath(); p.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x * W, y * H)); g.stroke(); };
  const say = (text, y, h = .11) => words(g, text, W * .06, H * y, W * .88, H * h, { color: '#b8ffd4', font: 'ui-monospace, Menlo, monospace' });
  if (mode === 'fish') {
    say('DRAIN CHART · LOW BELL', .03, .1);
    line([.5, .95], [.5, .66], [.2, .34], [.2, .2]); line([.5, .66], [.8, .34], [.8, .2]);
    line([.15, .27], [.2, .18], [.25, .27]); line([.75, .27], [.8, .18], [.85, .27]);
    g.beginPath(); g.ellipse(W * .5, H * .77, W * .075, H * .055, 0, 0, 7); g.fill();
    line([.43, .77], [.37, .72], [.37, .82], [.43, .77]);
    say('◀ DOCKS        ', .4); say('      BURIAL STEPS ▶', .52);
  } else if (mode === 'grave') {
    say('CAMERA 4 · TERRACES', .03, .09);
    g.beginPath(); g.moveTo(W * .3, H * .9); g.lineTo(W * .3, H * .38); g.quadraticCurveTo(W * .5, H * .1, W * .7, H * .38); g.lineTo(W * .7, H * .9); g.closePath(); g.stroke();
    words(g, 'VENN', W * .33, H * .4, W * .34, H * .18, { color: '#b8ffd4' });
    for (let i = 0; i < 900; i++) { // moss over the letters
      const x = W * (.3 + s() * .4), y = H * (.45 + s() * s() * .45);
      g.fillStyle = `rgba(30,${120 + s() * 90},70,${.25 + s() * .5})`;
      g.beginPath(); g.arc(x, H * 1.35 - y, 1 + s() * 4, 0, 7); g.fill();
    }
  } else if (mode === 'aprons') {
    say('CAMERA 2 · NINE YEARS', .03, .09);
    for (let i = 0; i < 4; i++) {
      const x = .16 + i * .23, small = i % 2;
      g.beginPath(); g.arc(W * x, H * .36, W * .034, 0, 7); g.fill();
      line([x, .43], [x, .68], [x - .045, .9]); line([x, .68], [x + .045, .9]);
      g.fillStyle = '#e8fff0'; g.fillRect(W * (x - .04), H * .5, W * .08, H * .24); g.fillStyle = '#7fe8a8';
      if (small) { g.beginPath(); g.arc(W * (x - .1), H * .4, W * .022, 0, 7); g.fill(); line([x - .1, .44], [x - .02, .52]); line([x - .1, .52], [x - .21, .5]); }
    }
    for (let i = 0; i < 1600; i++) { g.fillStyle = `rgba(230,255,240,${s() * .5})`; g.fillRect(s() * W, H * (1 - s() * s() * .6), 3, 3); }
  } else {
    say('CAMERA 1 · FISH PIER', .03, .09);
    for (let i = 0; i < 5; i++) line([.08 + i * .2, .9], [.08 + i * .2, .45], [.02 + i * .2, .36], [.2 + i * .2, .36]);
    for (let i = 0; i < 26; i++) { const x = .06 + s() * .9, y = .55 + s() * .3; g.beginPath(); g.arc(W * x, H * y, W * .012, 0, 7); g.fill(); line([x, y + .02], [x, y + .12]); }
  }
  for (let y = 0; y < H; y += 5) { g.fillStyle = 'rgba(0,0,0,.3)'; g.fillRect(0, y, W, 2); }
}

// a model standing on its own, so it can sit anywhere in the set
function batchModel(kit, group, scene, where) {
  const batch = L.createBatch(kit);
  batch.model(scene, where);
  batch.build(group);
}
