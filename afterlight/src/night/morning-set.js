// Morning's own place: a painted door frame, a window behind a gauze curtain, and the marks in red pencil.
// Everything is built here and hung in a set's scene by morning.js; the only light is the window.
import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { redPencil } from '../film/sets/signs.js';

const TEXTURES = new URL('../../assets/textures/', import.meta.url).href;
export const CASING = {x:0, width:.18, front:.03};
export const WINDOW = {x0:.62, x1:1.5, y0:.78, y1:2.3};

/** Heights of the marks in metres, and what is written by them. The first five are from memory. */
export const MARKS = [
  {id:'t1', y:.889, label:'T 2′11″'},
  {id:'m1', y:1.270, label:'M 4′2″'},
  {id:'t2', y:1.118, label:'T 3′8″'},
  {id:'m2', y:1.651, label:'M 5′5″'},
  {id:'t3', y:1.473, label:'T 4′10″'},
  {id:'mara', y:1.712, label:'M 5′7″'},
  {id:'teo', y:1.854, label:'T 6′1″'},
];

function seeded(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

// a hand's letters: strokes in a unit box, y down
const GLYPHS = {
  T:[[[0, .02], [1, 0]], [[.52, .02], [.48, 1]]],
  M:[[[0, 1], [.06, 0], [.5, .62], [.94, 0], [1, 1]]],
  1:[[[.18, .22], [.58, 0], [.54, 1]]],
  2:[[[.08, .24], [.34, .01], [.76, .03], [.94, .26], [.78, .52], [.04, 1], [1, .97]]],
  3:[[[.1, .1], [.52, 0], [.9, .2], [.46, .48], [.94, .7], [.6, 1], [.06, .9]]],
  4:[[[.74, 1], [.7, 0], [.02, .7], [1, .66]]],
  5:[[[.9, .02], [.16, .02], [.1, .46], [.6, .4], [.96, .66], [.72, .98], [.06, .93]]],
  6:[[[.84, .04], [.36, .22], [.08, .66], [.3, .99], [.74, .97], [.93, .72], [.64, .52], [.12, .64]]],
  7:[[[.04, .03], [.96, 0], [.36, 1]]],
  8:[[[.52, .46], [.14, .24], [.5, 0], [.86, .22], [.14, .72], [.48, 1], [.88, .76], [.52, .46]]],
  9:[[[.9, .3], [.46, .52], [.08, .3], [.34, .01], [.8, .05], [.9, .3], [.72, 1]]],
  0:[[[.5, 0], [.12, .25], [.08, .7], [.46, 1], [.86, .76], [.9, .3], [.52, 0]]],
  '′':[[[.55, 0], [.4, .3]]],
  '″':[[[.3, 0], [.18, .3]], [[.8, 0], [.68, .3]]],
};
const ADVANCE = {T:.86, M:1.04, '′':.36, '″':.62, ' ':.5, 1:.6};

const W = 720, H = 320, PPM = W / CASING.width, BASE = 262;

/** One mark: the line across the casing and its label, drawn as far as the pencil has got. */
function createMark({id, y, label}, seed, own) {
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const g = canvas.getContext('2d');
  const rand = seeded(seed);
  const strokes = [[[26 + rand() * 20, BASE + rand() * 6], [690 - rand() * 30, BASE - 8 + rand() * 12]]];
  const size = 112, width = size * .5;
  let x = 150 + rand() * 40;
  for (const ch of label) {
    for (const stroke of GLYPHS[ch] ?? []) {
      const lean = (rand() - .5) * .05, narrow = ch === '′' || ch === '″' ? .55 : 1;
      strokes.push(stroke.map(([u, v]) => [x + (u + (1 - v) * .12) * width * narrow, BASE - 36 - size + v * size + lean * u * size]));
    }
    x += width * (ADVANCE[ch] ?? .9) + 17;
  }
  // cut into short pieces, each a little unsteady, so it can be written progressively
  const bits = [];
  for (const stroke of strokes) {
    let last = stroke[0];
    for (let i = 1; i < stroke.length; i++) {
      const [ax, ay] = stroke[i - 1], [bx, by] = stroke[i];
      const length = Math.hypot(bx - ax, by - ay), n = Math.max(1, Math.round(length / 9));
      for (let k = 1; k <= n; k++) {
        const next = [ax + (bx - ax) * k / n + (rand() - .5) * 2.4, ay + (by - ay) * k / n + (rand() - .5) * 2.4];
        bits.push({a:last, b:next, length:length / n, width:8.5 + rand() * 3.5, alpha:.82 + rand() * .18, line:strokes.indexOf(stroke) === 0});
        last = next;
      }
    }
  }
  const total = bits.reduce((sum, b) => sum + b.length, 0);
  const lineShare = bits.filter(b => b.line).reduce((sum, b) => sum + b.length, 0) / total;
  const texture = own(new T.CanvasTexture(canvas));
  texture.colorSpace = T.SRGBColorSpace;
  texture.anisotropy = 8;
  const material = own(new T.MeshStandardMaterial({map:texture, transparent:true, roughness:.45, metalness:0, depthWrite:false,
    polygonOffset:true, polygonOffsetFactor:-2}));
  const mesh = new T.Mesh(own(new T.PlaneGeometry(CASING.width, H / PPM)), material);
  mesh.position.set(CASING.x, y + (BASE - H / 2) / PPM, CASING.front + .0012);
  mesh.receiveShadow = true;
  mesh.name = 'mark-' + id;
  let done = 0, drawn = 0;
  const point = (px, py) => new T.Vector3(CASING.x + (px / W - .5) * CASING.width, y + (BASE - py) / PPM, CASING.front + .002);
  const tip = point(...strokes[0][0]);
  function draw(bit) {
    g.strokeStyle = `rgba(150,28,20,${bit.alpha})`;
    g.lineWidth = bit.width;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(.../** @type {[number, number]} */ (bit.a));
    g.lineTo(.../** @type {[number, number]} */ (bit.b));
    g.stroke();
    // the grain of the paint shows through the lead
    g.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 5; i++) {
      g.fillStyle = `rgba(0,0,0,${.3 + rand() * .5})`;
      g.fillRect(bit.a[0] + (bit.b[0] - bit.a[0]) * rand() + (rand() - .5) * bit.width, bit.a[1] + (bit.b[1] - bit.a[1]) * rand() + (rand() - .5) * bit.width, 2, 2);
    }
    g.globalCompositeOperation = 'source-over';
  }
  return {
    id, y, mesh, lineShare, tip,
    get done() { return done; },
    /** write as far as `p` (0 to 1); returns where the pencil is */
    progress(p) {
      done = Math.max(done, Math.min(1, p));
      let sum = 0, i = 0;
      for (; i < bits.length; i++) {
        sum += bits[i].length;
        if (sum > done * total + .01) break;
        if (i >= drawn) { draw(bits[i]); texture.needsUpdate = true; tip.copy(point(...bits[i].b)); }
      }
      drawn = Math.max(drawn, i);
      return tip;
    },
  };
}

/** Old cream paint over wood: brush strokes, chips at the corners, the grey of hands where a child holds on. */
function paint(own, seed, base = [224, 213, 190]) {
  const rand = seeded(seed);
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 1024;
  const g = canvas.getContext('2d');
  g.fillStyle = `rgb(${base})`;
  g.fillRect(0, 0, 256, 1024);
  for (let i = 0; i < 2600; i++) {
    const light = rand() > .5 ? 14 : -16;
    g.strokeStyle = `rgba(${base.map(v => v + light)},${.1 + rand() * .2})`;
    g.lineWidth = .6 + rand() * 2.6;
    const x = rand() * 256, y = rand() * 1024;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + (rand() - .5) * 3, y + 30 + rand() * 120);
    g.stroke();
  }
  for (let i = 0; i < 500; i++) {
    g.fillStyle = `rgba(96,74,52,${rand() * .16})`;
    g.beginPath();
    g.arc(rand() * 256, rand() * 1024, rand() * rand() * 4, 0, 7);
    g.fill();
  }
  for (const [cx, cy, r, a] of [[40, 640, 90, .08], [220, 600, 70, .06], [128, 990, 180, .16]]) {
    const smudge = g.createRadialGradient(cx, cy, 0, cx, cy, r);
    smudge.addColorStop(0, `rgba(90,72,54,${a})`);
    smudge.addColorStop(1, 'rgba(90,72,54,0)');
    g.fillStyle = smudge;
    g.fillRect(0, 0, 256, 1024);
  }
  const texture = own(new T.CanvasTexture(canvas));
  texture.colorSpace = T.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

/** The soft window shape the sun throws: two panes across, three down, through gauze. */
function cookie(own) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const g = canvas.getContext('2d');
  g.fillStyle = '#000';
  g.fillRect(0, 0, 256, 256);
  g.filter = 'blur(9px)';
  g.fillStyle = '#fff';
  for (let i = 0; i < 2; i++) for (let j = 0; j < 3; j++) g.fillRect(36 + i * 96, 16 + j * 78, 84, 66);
  g.filter = 'blur(3px)';
  for (let i = 0; i < 9; i++) {
    g.fillStyle = `rgba(0,0,0,${i % 2 ? .22 : .08})`;
    g.fillRect(30 + i * 23, 0, 9, 256);
  }
  return own(new T.CanvasTexture(canvas));
}

/**
 * The room: group (add it to a scene), marks by id, tick(t) moves the curtain, pencil() makes her mother's red
 * pencil, handset the telephone's. exposure: what the film will multiply the picture by.
 */
export function buildMorning({exposure = 1} = {}) {
  const owned = [];
  const own = x => (owned.push(x), x);
  const group = new T.Group();
  group.name = 'morning';
  const loader = new T.TextureLoader();
  const tile = (name, sx, sy, color) => {
    const t = own(loader.load(TEXTURES + name + '.jpg'));
    t.wrapS = t.wrapT = T.RepeatWrapping;
    t.repeat.set(sx, sy);
    t.anisotropy = 8;
    if (color) t.colorSpace = T.SRGBColorSpace;
    return t;
  };
  const std = params => own(new T.MeshStandardMaterial(params));
  const add = (geometry, material, x, y, z, {cast = true} = {}) => {
    const mesh = new T.Mesh(own(geometry), material);
    mesh.position.set(x, y, z);
    mesh.castShadow = cast;
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  };
  const box = (w, h, d, material, x, y, z, r = .006) => add(new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 3, h / 3, d / 3)), material, x, y, z);

  // ---- wall: plaster limewashed a dusty blue-grey, with the doorway and the window left out ----
  const wallPiece = (x0, x1, y0, y1) => {
    const w = x1 - x0, h = y1 - y0;
    const material = std({color:0xa7a9a4, roughness:.94, map:tile('plastered_wall_04_diff', w / 1.6, h / 1.6, true),
      normalMap:tile('plastered_wall_04_nor', w / 1.6, h / 1.6, false)});
    material.map.offset.set(x0 / 1.6, y0 / 1.6);
    material.normalMap.offset.set(x0 / 1.6, y0 / 1.6);
    add(new T.PlaneGeometry(w, h), material, (x0 + x1) / 2, (y0 + y1) / 2, 0);
  };
  wallPiece(-3.6, -1.1, 0, 3.2);
  wallPiece(-1.1, 0, 2.18, 3.2);
  wallPiece(0, WINDOW.x0, 0, 3.2);
  wallPiece(WINDOW.x0, WINDOW.x1, 0, WINDOW.y0);
  wallPiece(WINDOW.x0, WINDOW.x1, WINDOW.y1, 3.2);
  wallPiece(WINDOW.x1, 3.6, 0, 3.2);

  // ---- floor ----
  const floor = std({color:0x8a7b6a, roughness:.62, map:tile('weathered_brown_planks_diff', 4, 3, true),
    normalMap:tile('weathered_brown_planks_nor', 4, 3, false), roughnessMap:tile('weathered_brown_planks_rough', 4, 3, false)});
  add(new T.PlaneGeometry(7.2, 5.4), floor, 0, 0, 1.6, {cast:false}).rotation.x = -Math.PI / 2;

  // ---- the door frame: the casing she writes on, its bead, the reveal behind it, the head and the far side ----
  const cream = (seed, base) => std({map:paint(own, seed, base), roughness:.5, bumpMap:paint(own, seed, base), bumpScale:1.4});
  const main = cream(7), side = cream(19, [212, 201, 180]), dim = cream(31, [196, 188, 170]);
  box(CASING.width, 2.21, CASING.front, main, CASING.x, 1.105, CASING.front / 2, .004);
  box(.014, 2.2, .014, side, CASING.width / 2 - .012, 1.1, CASING.front + .005, .006);
  box(.014, 2.2, .014, side, -CASING.width / 2 - .004, 1.1, CASING.front - .004, .006);
  box(.035, 2.12, .2, dim, -CASING.width / 2 - .0175, 1.06, -.09);
  box(CASING.width, 2.21, CASING.front, side, -1.14, 1.105, CASING.front / 2, .004);
  box(1.14 + CASING.width, .17, CASING.front + .004, side, -.57, 2.205, CASING.front / 2);
  box(1.14 + CASING.width + .06, .03, .06, main, -.57, 2.3, .03);
  // skirting
  box(.53, .14, .022, dim, .355, .07, .011);
  box(2.4, .14, .022, dim, -2.43, .07, .011);
  box(1.9, .14, .022, dim, 1.56, .07, .011);

  // ---- the window: the sky behind it is the light ----
  const wx = (WINDOW.x0 + WINDOW.x1) / 2, ww = WINDOW.x1 - WINDOW.x0, wy = (WINDOW.y0 + WINDOW.y1) / 2, wh = WINDOW.y1 - WINDOW.y0;
  const sky = document.createElement('canvas');
  sky.width = 64;
  sky.height = 256;
  const sg = sky.getContext('2d');
  const dawn = sg.createLinearGradient(0, 0, 0, 256);
  dawn.addColorStop(0, '#dfe6ee');
  dawn.addColorStop(.45, '#fff2e0');
  dawn.addColorStop(.75, '#ffd2a6');
  dawn.addColorStop(1, '#c98f74');
  sg.fillStyle = dawn;
  sg.fillRect(0, 0, 64, 256);
  const skyTexture = own(new T.CanvasTexture(sky));
  skyTexture.colorSpace = T.SRGBColorSpace;
  const glow = own(new T.MeshBasicMaterial({map:skyTexture, fog:false}));
  glow.color.setScalar(1.15 / exposure);
  add(new T.PlaneGeometry(ww + .1, wh + .1), glow, wx, wy, -.13, {cast:false});
  for (const x of [WINDOW.x0 + .02, wx, WINDOW.x1 - .02]) box(.035, wh, .035, side, x, wy, -.07).castShadow = false;
  for (const y of [WINDOW.y0 + .02, WINDOW.y0 + wh / 3, WINDOW.y0 + 2 * wh / 3, WINDOW.y1 - .02]) box(ww, .03, .03, side, wx, y, -.07).castShadow = false;
  box(ww + .14, .05, .2, main, wx, WINDOW.y0 - .025, .03);
  // the gauze: narrow strips that each lean on the air a little differently
  const weave = document.createElement('canvas');
  weave.width = 64;
  weave.height = 8;
  const wg = weave.getContext('2d');
  const fold = wg.createLinearGradient(0, 0, 64, 0);
  for (const [at, a] of [[0, .24], [.3, .66], [.5, .4], [.74, .7], [1, .24]]) fold.addColorStop(at, `rgba(255,236,214,${a})`);
  wg.fillStyle = fold;
  wg.fillRect(0, 0, 64, 8);
  const gauze = own(new T.CanvasTexture(weave));
  gauze.colorSpace = T.SRGBColorSpace;
  const curtain = own(new T.MeshBasicMaterial({map:gauze, transparent:true, depthWrite:false, side:T.DoubleSide}));
  curtain.color.setScalar(.82 / exposure);
  const strips = [];
  const count = 11, width = (ww + .22) / count;
  for (let i = 0; i < count; i++) {
    const geometry = new T.PlaneGeometry(width * 1.06, wh + .3, 1, 14);
    const mesh = add(geometry, curtain, WINDOW.x0 - .11 + width * (i + .5), wy - .05, .148 + (i % 2) * .014, {cast:false});
    mesh.receiveShadow = false;
    strips.push({mesh, rest:geometry.attributes.position.array.slice(), phase:i * .83});
  }
  box(ww + .34, .022, .022, std({color:0x4a3c2c, roughness:.4, metalness:.6}), wx, WINDOW.y1 + .1, .17);

  // a mug left on the sill, still half full
  const enamel = std({color:0x2f4a63, roughness:.28, metalness:.05});
  const cup = [[0, 0], [.038, 0], [.042, .01], [.043, .095], [.047, .1], [.04, .1], [.037, .02], [0, .016]].map(p => new T.Vector2(...p));
  add(new T.LatheGeometry(cup, 24), enamel, WINDOW.x0 + .16, WINDOW.y0, .07);
  add(new T.TorusGeometry(.028, .0075, 8, 20, Math.PI * 1.2), enamel, WINDOW.x0 + .118, WINDOW.y0 + .052, .07).rotation.z = Math.PI * .4;

  // ---- light: the window, and what the pale wall and floor give back ----
  const sun = new T.SpotLight(0xffd0a4, 17 / exposure, 9, .72, .75, 2);
  sun.position.set(1.55, 2.05, 1.05);
  sun.target.position.set(-.25, 1.05, 0);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.bias = -.0002;
  sun.shadow.normalBias = .012;
  sun.shadow.camera.near = .3;
  sun.shadow.radius = 4;
  sun.map = cookie(own);
  group.add(sun, sun.target);
  const spill = new T.PointLight(0xffc99a, 1.5 / exposure, 3.4, 2);
  spill.position.set(wx - .15, 1.5, .38);
  // the cold side of the room, very low: her back never goes to a hole
  const cold = new T.PointLight(0x6f88ad, .4 / exposure, 5, 2);
  cold.position.set(-.9, 1.7, 2.2);
  // the same sun, low through the panes onto the boards behind her feet: heels are read against it
  const pool = new T.SpotLight(0xffc791, 9 / exposure, 6, .36, .8, 2);
  pool.position.set(1.15, 1.45, .9);
  pool.target.position.set(-.34, 0, .24);
  pool.castShadow = true;
  pool.shadow.mapSize.set(512, 512);
  pool.shadow.bias = -.0003;
  pool.map = sun.map;
  group.add(spill, cold, pool, pool.target);

  const marks = {};
  MARKS.forEach((mark, i) => {
    const made = createMark(mark, 101 + i * 37, own);
    marks[mark.id] = made;
    group.add(made.mesh);
  });

  // the telephone's handset, in her hand once it has rung
  const bakelite = std({color:0x17130f, roughness:.24, metalness:.1});
  const handset = new T.Group();
  const bar = new T.CatmullRomCurve3([new T.Vector3(0, -.085, .012), new T.Vector3(0, -.045, -.018), new T.Vector3(0, .045, -.018), new T.Vector3(0, .085, .012)]);
  handset.add(new T.Mesh(own(new T.TubeGeometry(bar, 16, .013, 10)), bakelite));
  for (const y of [-.085, .085]) {
    const cap = new T.Mesh(own(new T.CylinderGeometry(.029, .023, .026, 20)), bakelite);
    cap.position.set(0, y, .016);
    cap.rotation.x = Math.PI / 2;
    handset.add(cap);
  }
  handset.visible = false;
  group.add(handset);

  return {
    group, marks, handset,
    /** her mother's red pencil: lead at local +x .08 */
    pencil() { const p = redPencil(own); group.add(p); return p; },
    tick(t) {
      for (const {mesh, rest, phase} of strips) {
        const at = mesh.geometry.attributes.position;
        for (let i = 0; i < at.count; i++) {
          const hang = .5 - rest[i * 3 + 1] / (wh + .3); // still at the rod, free at the hem
          at.setZ(i, hang * hang * (.05 * Math.sin(t * .9 + phase + hang * 2.4) + .022 * Math.sin(t * 1.7 + phase * 2.1)));
        }
        at.needsUpdate = true;
      }
    },
    dispose() {
      group.removeFromParent();
      sun.shadow.dispose();
      pool.shadow.dispose();
      for (const x of owned) x.dispose?.();
    },
  };
}
