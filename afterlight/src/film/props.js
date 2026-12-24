// The one object each ending leaves in frame.
// makeProp(kind, color, count) -> THREE.Group. Metres, standing on y = 0, centred on x/z,
// front towards +z. group.userData: {kind, radius, height, dispose()}. Parts are merged to
// one mesh per material; materials and their grain maps are shared and made once (no DOM).
// `color` tints the main body; fittings keep their own colours. `count` repeats it.
import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { createBatch, rng, tube, cyl } from './sets/lib.js';

// Grain: blotches (wear), fine speckle, and optionally a weave, grain or scratches.
function grain(seed, { mottle, speck, weave = 0, fibre = 0, scratch = 0, base }, color) {
  const n = 128, r = rng(seed), data = new Uint8Array(n * n * 4);
  const cell = Array.from({ length: 17 * 17 }, () => r());
  const at = (i, j) => cell[(j % 16) * 17 + (i % 16)];
  const smooth = (x, y, f) => {
    const u = x / n * f, v = y / n * f, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j;
    return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b;
  };
  const streak = Array.from({ length: n }, () => r());
  const marks = new Float32Array(n * n);
  for (let k = 0; k < (scratch ? 60 : 0); k++) {
    let x = r() * n, y = r() * n;
    const a = r() * Math.PI;
    for (let i = 0; i < 4 + r() * 26; i++, x += Math.cos(a), y += Math.sin(a)) marks[(((y | 0) % n + n) % n) * n + (((x | 0) % n) + n) % n] = 1;
  }
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const blot = smooth(x, y, 4) * .65 + smooth(x, y, 16) * .35 - .5;
    let v = base + blot * mottle + (r() - .5) * speck + marks[y * n + x] * scratch;
    if (weave) v += (((x >> 1) + (y >> 1)) % 2 ? 1 : -1) * weave + (streak[x] - .5) * weave;
    if (fibre) v += (streak[y] - .5) * fibre + Math.sin((y + smooth(x, y, 4) * 30) * .7) * fibre * .4;
    const c = Math.max(0, Math.min(255, v * 255)), i = (y * n + x) * 4;
    data[i] = data[i + 1] = data[i + 2] = c;
    data[i + 3] = 255;
  }
  const t = new T.DataTexture(data, n, n);
  t.wrapS = t.wrapT = T.RepeatWrapping;
  t.magFilter = T.LinearFilter;
  t.minFilter = T.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  if (color) t.colorSpace = T.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

// [colour grain, roughness grain (times roughness), metalness, bump, tile in metres]
/** @type {Record<string, [any, any, number, number, number]>} [colour grain, roughness grain, metalness, bump, tile] */
const SURFACES = {
  cloth: [{ base: .84, mottle: .3, speck: .1, weave: .07 }, { base: .94, mottle: .2, speck: .12 }, 0, 1.4, .12],
  leather: [{ base: .8, mottle: .5, speck: .12, scratch: .16 }, { base: .66, mottle: .55, speck: .2, scratch: .3 }, 0, 1, .16],
  brass: [{ base: .82, mottle: .55, speck: .08, scratch: .15 }, { base: .42, mottle: .5, speck: .1, scratch: .25 }, .85, .35, .2],
  iron: [{ base: .72, mottle: .6, speck: .25, scratch: .25 }, { base: .6, mottle: .6, speck: .2 }, .6, .8, .25],
  wood: [{ base: .8, mottle: .3, speck: .1, fibre: .24 }, { base: .72, mottle: .35, speck: .15, fibre: .2 }, 0, 1, .35],
  glaze: [{ base: .92, mottle: .14, speck: .04, scratch: -.18 }, { base: .34, mottle: .35, speck: .06, scratch: .4 }, 0, .2, .2],
  paper: [{ base: .9, mottle: .22, speck: .08, fibre: .03 }, { base: .95, mottle: .1, speck: .08 }, 0, .7, .2],
  glass: [{ base: .9, mottle: .2, speck: .02, scratch: .1 }, { base: .14, mottle: .2, speck: .04, scratch: .5 }, .1, .1, .2],
  wax: [{ base: .86, mottle: .25, speck: .05, scratch: .14 }, { base: .36, mottle: .4, speck: .1, scratch: .3 }, 0, .4, .1],
  skin: [{ base: .86, mottle: .28, speck: .12 }, { base: .62, mottle: .3, speck: .2 }, 0, .7, .05],
};
const materials = {};
function kitMaterials() {
  if (materials.cloth) return materials;
  Object.entries(SURFACES).forEach(([name, [c, rough, metalness, bump, tile]], i) => {
    const r = grain(91 + i, rough, false);
    const m = new T.MeshStandardMaterial({
      name, map: grain(7 + i, c, true), roughnessMap: r, bumpMap: r, bumpScale: bump * .6,
      roughness: 1, metalness, vertexColors: true, side: T.DoubleSide,
    });
    if (name === 'glass') Object.assign(m, { transparent: true, opacity: .62 });
    m.userData.tile = tile;
    materials[name] = m;
  });
  return materials;
}

const PI = Math.PI;
// A box with rounded arrises; `bevel` in metres.
const rbox = (w, h, d, bevel = .006) => new RoundedBoxGeometry(w, h, d, 2, Math.min(bevel, w / 2.2, h / 2.2, d / 2.2));
const lathe = (profile, seg = 24) => new T.LatheGeometry(profile.map(([x, y]) => new T.Vector2(x, y)), seg);
const ball = (r, w = 14, h = 10) => new T.SphereGeometry(r, w, h);
const ring = (r, thick, seg = 24, arc = PI * 2) => new T.TorusGeometry(r, thick, 8, seg, arc);
const disc = (r, h, bevel = Math.min(h * .35, .006), seg = 28) =>
  lathe([[0, 0], [r - bevel, 0], [r, bevel], [r, h - bevel], [r - bevel, h], [0, h]], seg);
// A sheet of cloth or paper: `shape(u, v)` -> [x, y, z].
function sheet(shape, nu = 16, nv = 16) {
  const g = new T.PlaneGeometry(1, 1, nu, nv), p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = shape(uv.getX(i), uv.getY(i));
    p.setXYZ(i, x, y, z);
  }
  g.computeVertexNormals();
  return g;
}
// Cloth hung over a line along x at height y: falls front and back in folds.
const drape = (w, front, back, y, gap = .025) => sheet((u, v) => {
  const t = v * (front + back) - back, fold = Math.sin(u * 23 + Math.sin(u * 7) * 2) * .018;
  const fall = Math.min(1, Math.abs(t) / .06);
  return [(u - .5) * w * (1 - .06 * fall) + fold * .4 * fall, y - Math.abs(t) + (t > 0 ? Math.sin(u * 5) * .012 * fall : 0), Math.sign(t) * gap * fall + fold * fall * Math.min(1, Math.abs(t) * 4)];
}, 40, 24);
// A folded, rumpled cloth lying flat.
const folded = (w, d, y, lift = .012) => sheet((u, v) => {
  const x = (u - .5) * w, z = (.5 - v) * d;
  return [x + Math.sin(v * 9) * w * .015, y + lift * (Math.sin(u * 11 + v * 3) * .5 + Math.sin(v * 17 - u * 5) * .35) + lift, z + Math.sin(u * 7) * d * .02];
}, 22, 22);

// Each maker draws one item at the origin. c is the item's colour, i its index.
const INK = 0x2a2622, IRON = 0x4a4540, BRASS = 0xb08a48, WOOD = 0x77583c, PALE = 0xd8cfbc, ROPE = 0x9a8260, LEATHER = 0x6a4a34;

function boot(add, c, x, ry) {
  const o = (g, p, r = [0, 0, 0]) => [g, { p: [x + p[0] * Math.cos(ry) + p[2] * Math.sin(ry), p[1], -p[0] * Math.sin(ry) + p[2] * Math.cos(ry)], r: [r[0], ry, r[2]] }];
  const put = (m, tint, g, p, extra = {}) => { const [geo, at] = o(g, p); add(m, geo, { ...at, ...extra, tint }); };
  put('leather', INK, rbox(.1, .022, .25, .01), [0, .011, .01]);
  put('leather', c, rbox(.095, .055, .15, .027), [0, .048, .055]);
  put('leather', c, rbox(.094, .085, .11, .03), [0, .06, -.055]);
  put('leather', c, lathe([[.047, 0], [.045, .05], [.05, .11], [.053, .116], [.044, .114], [.04, .06]], 18), [0, .085, -.055]);
  put('iron', INK, new T.CircleGeometry(.042, 18).rotateX(-PI / 2), [0, .17, -.055]);
  for (let i = 0; i < 3; i++) put('cloth', ROPE, tube([[-.026, 0, 0], [0, .006, .004], [.026, 0, 0]], .003, 8, 5), [0, .1 - i * .008, .012 + i * .03]);
}
function spoon(add, c, x, y, z) {
  add('brass', ball(.026, 20, 12), { p: [x - .055, y + .008, z], s: [1.35, .3, 1], tint: c });
  add('brass', tube([[-.025, .01, 0], [.02, .006, 0], [.075, .005, 0]], .0048, 20, 8), { p: [x, y, z], tint: c });
  add('brass', ball(.01), { p: [x + .082, y + .005, z], s: [1.6, .45, 1], tint: c });
}
const bellShape = r => lathe([[r, 0], [r * .93, r * .12], [r * .74, r * .38], [r * .62, r * .95], [r * .5, r * 1.22], [r * .2, r * 1.38], [0, r * 1.4]], 24);
function lampBody(add, c, glow) {
  add('brass', disc(.072, .028), { tint: c });
  add('brass', ring(.064, .007), { p: [0, .03, 0], r: [PI / 2, 0, 0], tint: c });
  add('glass', lathe([[.045, .03], [.062, .075], [.06, .12], [.038, .165]]), { tint: 0xd9d2bd });
  add('wax', ball(.013), { p: [0, .082, 0], s: [1, 1.9, 1], tint: glow });
  add('iron', cyl(.008, .01, .05, 8), { p: [0, .052, 0], tint: IRON });
  for (let i = 0; i < 4; i++) {
    const a = i * PI / 2 + .5, x = Math.cos(a), z = Math.sin(a);
    add('brass', tube([[x * .06, .028, z * .06], [x * .074, .1, z * .074], [x * .045, .172, z * .045]], .0042, 10, 5), { tint: c });
  }
  add('brass', lathe([[.052, 0], [.048, .012], [.018, .035], [.012, .048], [0, .05]]), { p: [0, .165, 0], tint: c });
  add('brass', ring(.038, .0045, 20, PI), { p: [0, .205, 0], tint: c });
}
function mug(add, c, chip) {
  add('glaze', lathe([[0, 0], [.038, 0], [.043, .006], [.043, .096], [.04, .1], [.037, .096], [.036, .012], [0, .01]]), { tint: c });
  add('glaze', ring(.027, .0075, 16, PI * 1.15), { p: [.043, .052, 0], r: [0, 0, -PI * .575], tint: c });
  add('glaze', ring(.0405, .002), { p: [0, .099, 0], r: [PI / 2, 0, 0], tint: chip });
  add('wax', new T.CircleGeometry(.036, 20).rotateX(-PI / 2), { p: [0, .07, 0], tint: 0x5a3820 });
}
function book(add, c, open) {
  if (!open) {
    add('leather', rbox(.17, .008, .23, .003), { p: [0, .004, 0], tint: c });
    add('paper', rbox(.158, .032, .218, .002), { p: [.004, .024, 0], tint: PALE });
    add('leather', rbox(.17, .008, .23, .003), { p: [0, .044, 0], tint: c });
    add('leather', rbox(.014, .048, .23, .006), { p: [-.084, .024, 0], tint: c });
    add('cloth', rbox(.012, .052, .236, .002), { p: [.045, .024, 0], tint: 0x7d2f24 });
    return;
  }
  add('leather', rbox(.36, .008, .25, .003), { p: [0, .004, 0], tint: c });
  for (const s of [-1, 1]) {
    add('paper', sheet((u, v) => [s * u * .165, .012 + Math.sin(u * PI * .8) * .026 + Math.sin(v * 25 + u * 9) * .0015, (.5 - v) * .232], 10, 12), { tint: PALE });
    add('paper', rbox(.158, .011, .228, .003), { p: [s * .083, .012, 0], tint: 0xbdb096 });
    for (let i = 0; i < 8; i++) add('paper', rbox(.11 - (i % 3) * .018, .0008, .0032, .0004), { p: [s * .082 - (i % 3) * .009, .04 - (i % 2) * .0004, -.08 + i * .022], tint: 0x3b332b });
  }
}

// For a thing modelled hanging up: laid on its back instead, its top towards -z, `middle` the height that
// ends up over the origin. Flat and short, it goes on the table and not on the floor in front of someone.
const laid = (add, middle, lift, size = 1) => (name, geometry, /** @type {{p?:number[], r?:number[], tint?:any}} */ { p = [0, 0, 0], r = null, ...rest } = {}) => {
  if (r) geometry.applyMatrix4(new T.Matrix4().makeRotationFromEuler(new T.Euler(r[0], r[1], r[2])));
  add(name, geometry.translate(p[0], p[1], p[2]).rotateX(-PI / 2).translate(0, 0, middle).scale(size, size, size).translate(0, lift, 0), rest);
};

const KINDS = {
  lamp: (add, c) => lampBody(add, c, 0xffd9a0),
  cup(add, c) { // the lantern seated in the starter cup
    add('iron', lathe([[0, 0], [.15, 0], [.155, .02], [.085, .03], [.095, .085], [.112, .095], [.108, .106], [.088, .1], [.078, .046], [0, .044]], 32), { tint: IRON });
    for (let k = 0; k < 6; k++) add('brass', disc(.011, .012, .004, 10), { p: [Math.cos(k * PI / 3) * .128, .018, Math.sin(k * PI / 3) * .128], tint: BRASS });
    add('cloth', tube([[-.11, .06, -.02], [-.2, .02, -.03], [-.25, .013, .07], [-.34, .013, .09]], .011, 24, 8), { tint: INK });
    lampBody((name, g, o = {}) => add(name, g, { ...o, p: [o.p?.[0] ?? 0, (o.p?.[1] ?? 0) + .045, o.p?.[2] ?? 0] }), c, 0xfff0cc);
  },
  bandage(add, c) { // gauze off a burnt hand, the roll beside it
    add('cloth', sheet((u, v) => [(u - .5) * .36 + Math.sin(v * 3) * .01, .006 + Math.max(0, Math.sin(u * 14)) * .012 * (1 - u), (v - .5) * .062 + Math.sin(u * 6) * .035], 40, 4), { tint: c });
    add('cloth', cyl(.034, .034, .066, 24), { p: [.2, .034, -.01], r: [PI / 2, 0, -.1], tint: c });
    for (const z of [-.044, .024]) for (const r of [.012, .024]) add('cloth', ring(r, .0016, 20), { p: [.2, .034, z], tint: 0x9a8f7c });
    for (const [x, dz, r] of [[-.07, 0, .021], [-.035, .008, .012], [-.105, -.01, .008]]) add('cloth', disc(r, .0015, .0005, 14), { p: [x, .018, Math.sin((x / .36 + .5) * 6) * .035 + dz], s: [1.4, 1, .85], tint: 0x6e2a1e });
    add('glaze', disc(.026, .042, .008), { p: [-.02, 0, -.11], tint: 0x6b4a2c });
    add('iron', disc(.028, .008, .003), { p: [.05, 0, -.12], tint: IRON });
  },
  cloth(add, c) { // a length hung from a short pole
    add('wood', cyl(.014, .014, .62, 10), { p: [0, .62, 0], r: [0, 0, PI / 2], tint: WOOD });
    add('cloth', drape(.5, .55, .22, .636), { tint: c });
    for (const x of [-.3, .3]) add('wood', rbox(.035, .64, .035), { p: [x, .32, -.01], tint: WOOD });
  },
  coat(add, c) { // thrown over a stool
    for (let i = 0; i < 3; i++) {
      const a = i * PI * 2 / 3;
      add('wood', cyl(.018, .022, .46, 10), { p: [Math.cos(a) * .11, .22, Math.sin(a) * .11], r: [Math.sin(a) * .16, 0, -Math.cos(a) * .16], tint: WOOD });
    }
    add('wood', disc(.165, .045, .012), { p: [0, .43, 0], tint: WOOD });
    add('cloth', drape(.3, .3, .34, .5, .17), { tint: c });
    add('cloth', rbox(.27, .03, .2, .014), { p: [0, .49, 0], tint: c });
    for (const s of [-1, 1]) {
      add('cloth', tube([[s * .12, .49, 0], [s * .2, .4, .1], [s * .2, .22, .15], [s * .18, .12, .17]], .034, 16, 10), { tint: c });
      add('cloth', ring(.033, .006, 14), { p: [s * .18, .12, .17], r: [PI / 2, 0, 0], tint: c });
    }
    add('cloth', ring(.06, .016, 18), { p: [0, .51, -.02], r: [PI / 2, 0, 0], tint: c });
    for (let i = 0; i < 3; i++) add('brass', ball(.011), { p: [.03, .44 - i * .07, .185], tint: BRASS });
    add('cloth', rbox(.05, .03, .004, .001), { p: [.19, .15, .2], tint: PALE });
  },
  shoes(add, c) { boot(add, c, -.075, .12); boot(add, c, .08, -.3); },
  sandals(add, c) {
    for (const [x, ry] of [[-.045, .08], [.047, -.14]]) {
      add('leather', rbox(.064, .016, .145, .007), { p: [x, .008, 0], r: [0, ry, 0], tint: c });
      for (const z of [-.012, .036]) add('leather', ring(.029, .0058, 14, PI), { p: [x + Math.sin(ry) * z, .016, z], r: [0, ry, 0], tint: c });
      add('leather', ring(.027, .004, 18), { p: [x - Math.sin(ry) * .048, .034, -.048], r: [PI / 2, 0, 0], tint: c });
      add('leather', rbox(.012, .03, .006), { p: [x - Math.sin(ry) * .07, .028, -.07], tint: c });
      add('brass', ring(.007, .002, 10), { p: [x + .03, .036, -.045], r: [0, PI / 2, 0], tint: BRASS });
    }
  },
  hook(add, c) {
    add('brass', ring(.022, .006, 16), { p: [0, .3, 0], tint: c });
    add('brass', tube([[0, .278, 0], [0, .17, 0], [0, .08, 0], [.012, .025, 0], [.05, .012, 0], [.078, .045, 0], [.074, .09, 0]], .0085, 30, 8), { tint: c });
    add('brass', ball(.011), { p: [.074, .093, 0], tint: c });
    add('paper', rbox(.035, .05, .003, .001), { p: [-.016, .235, .012], r: [0, 0, .3], tint: PALE });
  },
  plate(add, c, i) {
    add('glaze', lathe([[0, .004], [.07, .002], [.078, 0], [.105, .014], [.122, .021], [.121, .026], [.104, .022], [.078, .009], [0, .011]], 32), { tint: c });
    add('glaze', ring(.11, .0018, 36), { p: [0, .0245, 0], r: [PI / 2, 0, 0], tint: 0x34506a });
    if (i % 3 === 0) add('glaze', ball(.02, 10, 6), { p: [.03, .012, -.02], s: [1.4, .25, 1], tint: 0x8a5a30 });
    if (i === 0) spoon(add, 0xb7b2a4, .015, .026, .03);
  },
  pot(add, c) {
    add('iron', lathe([[0, 0], [.14, 0], [.19, .035], [.205, .13], [.19, .24], [.198, .265], [.21, .272], [.2, .282], [.18, .268], [.17, .2], [0, .19]], 32), { tint: c });
    for (const s of [-1, 1]) add('iron', ring(.045, .011, 14, PI), { p: [s * .2, .21, 0], r: [0, 0, -s * PI / 2], tint: c });
    add('iron', disc(.185, .018, .008), { p: [.06, .292, 0], r: [0, 0, -.2], tint: c });
    add('wood', ball(.028), { p: [.064, .325, 0], tint: WOOD });
    add('wood', cyl(.012, .012, .26, 8), { p: [-.17, .33, .02], r: [0, 0, .6], tint: WOOD });
  },
  coin(add, c) {
    add('brass', disc(.019, .0042, .0012, 24), { tint: c });
    add('brass', ring(.0145, .0009, 20), { p: [0, .0044, 0], r: [PI / 2, 0, 0], tint: c });
    add('brass', rbox(.004, .0012, .018, .0004), { p: [0, .0046, 0], tint: c });
  },
  receiver(hung, c) { // off its hook, lying where it was left
    const add = laid(hung, .33, .085, .62);
    add('wax', tube([[0, .34, 0], [.035, .22, 0], [.04, .14, 0], [0, .075, 0]], .019, 24, 10), { tint: c });
    for (const [y, rz] of [[.34, -.9], [.075, .9]]) add('wax', disc(.042, .042, .01), { p: [rz > 0 ? -.01 : -.012, y, 0], r: [0, 0, PI / 2 + rz * .5], tint: c });
    const coil = Array.from({ length: 90 }, (_, i) => [-.02 - i * .0012 + Math.cos(i * 1.4) * .016, .36 + i * .0022 + Math.sin(i / 90 * PI) * -.03, Math.sin(i * 1.4) * .016]);
    add('wax', tube(coil, .0035, 360, 5), { tint: INK });
    add('wood', rbox(.15, .2, .05, .01), { p: [-.15, .55, -.03], tint: WOOD });
    add('brass', ring(.025, .007, 14, PI), { p: [-.14, .58, .01], r: [PI, 0, 0], tint: BRASS });
  },
  blanket(add, c) { // half a blanket, and a bowl
    add('cloth', rbox(.42, .05, .3, .024), { p: [-.05, .025, 0], tint: c });
    add('cloth', folded(.41, .29, .048, .01), { p: [-.05, 0, 0], tint: c });
    add('cloth', rbox(.425, .008, .025, .003), { p: [-.05, .066, .09], tint: PALE });
    add('glaze', lathe([[0, 0], [.035, 0], [.072, .05], [.078, .055], [.068, .055], [.036, .012], [0, .012]]), { p: [.24, 0, .08], tint: 0x8d9a92 });
  },
  eye(add, c) {
    add('cloth', folded(.14, .12, 0, .004), { tint: 0x55504a });
    add('glass', ball(.028, 24, 18), { p: [0, .036, 0], tint: c });
    add('glaze', ball(.012), { p: [.004, .041, .022], s: [1, 1, .5], tint: 0x0c2418 });
    add('brass', ring(.0285, .0032, 24), { p: [0, .036, 0], r: [.5, 0, 0], tint: BRASS });
  },
  apron(hung, c) { // folded down on whatever is there
    const add = laid(hung, .5, .03);
    add('iron', ring(.018, .004, 12, PI * 1.5), { p: [0, .83, 0], tint: IRON });
    const w = v => (v > .68 ? .2 : .42 - v * .1);
    add('cloth', sheet((u, v) => [(u - .5) * w(v), .18 + v * .58, Math.sin(u * 19 + v * 2) * .022 * (1 - v) + .02], 30, 24), { tint: c });
    add('cloth', sheet((u, v) => [(u - .5) * .22, .36 + v * .13, .048 + Math.sin(u * 9) * .006], 12, 4), { tint: c });
    for (const s of [-1, 1]) {
      add('cloth', tube([[s * .095, .76, .025], [s * .05, .81, .01], [0, .835, 0]], .006, 10, 5), { tint: c });
      add('cloth', tube([[s * .17, .57, .02], [s * .22, .42, .03], [s * .2, .26, .05]], .006, 14, 5), { tint: c });
    }
  },
  sieve(add, c) {
    add('wood', lathe([[.15, 0], [.162, .004], [.162, .07], [.156, .076], [.148, .07], [.148, .012]], 36), { tint: c });
    for (let i = -6; i <= 6; i++) {
      const x = i * .022, l = 2 * Math.sqrt(.148 ** 2 - x * x);
      add('iron', cyl(.0016, .0016, l, 5), { p: [x, .016, 0], r: [PI / 2, 0, 0], tint: IRON });
      add('iron', cyl(.0016, .0016, l, 5), { p: [0, .018, x], r: [0, 0, PI / 2], tint: IRON });
    }
    for (const [x, z, s] of [[.03, .02, 1], [-.05, -.03, .7], [-.01, .06, .5]]) add('paper', ball(.018, 7, 5), { p: [x, .028, z], s: [s * 1.6, s * .6, s], tint: 0xc9bfa6 });
  },
  rail(add, c) { // a boat rail; in pale gauze it carries a veil
    for (const x of [-.45, 0, .45]) add('brass', cyl(.016, .02, .7, 10), { p: [x, .35, 0], tint: BRASS });
    add('wood', cyl(.032, .032, 1.04, 14), { p: [0, .72, 0], r: [0, 0, PI / 2], tint: WOOD });
    add('brass', cyl(.01, .01, .94, 8), { p: [0, .4, 0], r: [0, 0, PI / 2], tint: BRASS });
    add('cloth', drape(.36, .5, .25, .758, .042), { p: [.16, 0, 0], tint: c });
  },
  basin(add, c) {
    add('glaze', lathe([[0, 0], [.13, 0], [.185, .085], [.205, .095], [.2, .104], [.176, .095], [.124, .012], [0, .012]], 36), { tint: 0xbfc4bd });
    add('glass', new T.CircleGeometry(.162, 32).rotateX(-PI / 2), { p: [0, .064, 0], tint: 0x8b8a78 });
    add('cloth', folded(.2, .13, .056, .016), { r: [0, .5, 0], tint: c });
    add('cloth', tube([[.08, .07, .04], [.17, .11, .08], [.215, .07, .1], [.23, .005, .11]], .016, 20, 8), { tint: c });
  },
  stove(add, c) {
    for (const x of [-.19, .19]) for (const z of [-.12, .12]) add('iron', cyl(.014, .022, .22, 8), { p: [x, .11, z], tint: IRON });
    add('iron', rbox(.46, .26, .32, .018), { p: [0, .35, 0], tint: c });
    add('iron', rbox(.5, .025, .36, .008), { p: [0, .492, 0], tint: c });
    add('iron', rbox(.17, .14, .012, .004), { p: [-.09, .34, .166], tint: IRON });
    add('brass', cyl(.008, .008, .09, 8), { p: [-.09, .38, .18], r: [0, 0, PI / 2], tint: BRASS });
    add('iron', cyl(.045, .045, .5, 14), { p: [.14, .75, -.08], tint: c });
    add('iron', disc(.11, .02, .006), { p: [-.08, .505, .03], tint: INK });
    add('iron', rbox(.17, .012, .022), { p: [.09, .52, .08], r: [0, -.45, 0], tint: INK });
    for (const [x, z] of [[-.11, .02], [-.05, .06]]) {
      add('glaze', ball(.036, 14, 8), { p: [x, .528, z], s: [1.1, .12, 1], tint: 0xe8e2d2 });
      add('wax', ball(.014), { p: [x, .534, z], s: [1, .6, 1], tint: 0xd99a2b });
    }
  },
  socks(add, c) { // a pair wrung out over a groyne post, one hanging lower
    add('wood', cyl(.085, .1, .42, 14), { p: [0, .21, 0], tint: 0x5c4a38 });
    add('wood', disc(.087, .02, .006), { p: [0, .415, 0], tint: 0x756049 });
    const flat = .4; // knit pressed flat: squash z, stretching the path to match
    for (const s of [-1, 1]) {
      const x = s * .04, drop = s < 0 ? 0 : .07;
      const path = [[x, .31, -.11], [x, .43, -.095], [x, .458, 0], [x * 1.1, .43, .1], [x * 1.4, .31 - drop, .116], [x * 1.8, .255 - drop, .12], [x * 2.8, .235 - drop, .122], [x * 3.9, .228 - drop, .122]];
      add('cloth', tube(path.map(([a, b, z]) => [a, b, z / flat]), .031, 40, 14), { s: [1, 1, flat], tint: c });
      for (let k = 0; k < 4; k++) add('cloth', ring(.0315, .0028, 18), { p: [x, .312 + k * .011, -.11 + k * .0014], r: [PI / 2, 0, 0], s: [1, flat, 1], tint: 0x7a3d30 });
      add('cloth', ball(.032), { p: [x * 1.65, .27 - drop, .119], s: [1, 1, flat], tint: 0x6a5f50 });
      add('cloth', ball(.032), { p: [x * 3.9, .228 - drop, .122], s: [1.2, 1, flat], tint: 0x6a5f50 });
    }
  },
  bed(add, c, i) { // iron frame, made up
    for (const x of [-.4, .4]) {
      for (const [z, h] of [[-.93, .9], [.93, .66]]) add('iron', cyl(.022, .022, h, 10), { p: [x, h / 2, z], tint: IRON });
      add('iron', rbox(.03, .06, 1.86), { p: [x, .34, 0], tint: IRON });
    }
    for (const [z, h] of [[-.93, .88], [-.93, .62], [.93, .64]]) add('iron', cyl(.016, .016, .8, 8), { p: [0, h, z], r: [0, 0, PI / 2], tint: IRON });
    add('cloth', rbox(.78, .14, 1.82, .05), { p: [0, .43, 0], tint: 0xbab09a });
    add('cloth', rbox(.8, .05, 1.34, .022), { p: [0, .515, .23], tint: c });
    add('cloth', folded(.79, 1.32, .535, .006), { p: [0, 0, .23], tint: c });
    add('cloth', rbox(.8, .025, .2, .01), { p: [0, .56, -.4], tint: PALE });
    add('cloth', rbox(.52, .11, .3, .05), { p: [i ? .03 : 0, .55, -.68], r: [0, .06, 0], tint: PALE });
  },
  pail(add, c, i) {
    add('iron', lathe([[0, 0], [.095, 0], [.1, .008], [.13, .25], [.138, .258], [.128, .264], [.122, .25], [.094, .016], [0, .016]], 28), { tint: c });
    for (const y of [.06, .19]) add('iron', ring(.102 + y * .12, .004, 32), { p: [0, y, 0], r: [PI / 2, 0, 0], tint: IRON });
    add('iron', ring(.13, .005, 24, PI), { p: [0, .255, 0], r: [i ? -1.1 : -.35, 0, 0], tint: IRON });
    add('glass', new T.CircleGeometry(.116, 24).rotateX(-PI / 2), { p: [0, .2, 0], tint: 0x6d7d78 });
  },
  book: (add, c) => book(add, c, false),
  ledger: (add, c) => book(add, c, true),
  paper(add, c, i) {
    add('paper', sheet((u, v) => [(u - .5) * .21, .004 + Math.sin(u * 5 + i) * .002 + Math.max(0, u + v - 1.6) * .06, (.5 - v) * .29], 12, 14), { tint: c });
    for (let k = 0; k < 9; k++) add('paper', rbox(.15 - (k * 37 % 5) * .012, .001, .0038, .0004), { p: [-.008, .0075, -.095 + k * .021], tint: 0x453c32 });
    add('wax', disc(.017, .004, .0015, 14), { p: [.055, .006, .105], s: [.85, 1, 1.15], tint: 0x8c2a20 });
  },
  margin(add, c) { // one red line down the column, and the pencil
    KINDS.paper(add, c, 0);
    add('wax', rbox(.0042, .0012, .23, .0005), { p: [.045, .009, -.01], r: [0, .03, 0], tint: 0xb02a1e });
    add('wood', cyl(.0055, .0055, .15, 6), { p: [.13, .0055, .03], r: [PI / 2, 0, .25], tint: 0xa53426 });
    add('wood', cyl(0, .0055, .022, 6), { p: [.151, .0055, -.054], r: [-PI / 2, 0, .25], tint: 0xc9a06a });
  },
  tag(add, c, i) {
    add('paper', rbox(.055, .0035, .095, .0016), { p: [0, .002, 0], tint: c });
    add('brass', ring(.006, .002, 12), { p: [0, .004, -.035], r: [PI / 2, 0, 0], tint: BRASS });
    add('cloth', tube([[0, .005, -.038], [.02, .006, -.075], [-.012 + (i % 3) * .01, .004, -.1]], .0016, 12, 4), { tint: ROPE });
    for (let k = 0; k < 3; k++) add('paper', rbox(.036 - k * .006, .0008, .004, .0003), { p: [0, .0042, -.008 + k * .014], tint: INK });
  },
  treetub(add, c, i) {
    add('wood', lathe([[0, 0], [.14, 0], [.175, .25], [.182, .265], [.162, .268], [.158, .23], [0, .23]], 18), { tint: WOOD });
    for (const y of [.05, .2]) add('iron', ring(.147 + y * .14, .007, 28), { p: [0, y, 0], r: [PI / 2, 0, 0], tint: IRON });
    add('cloth', disc(.158, .015), { p: [0, .22, 0], tint: 0x2e2015 });
    const r = rng(11 + i * 7), top = .62 + r() * .14;
    add('wood', tube([[0, .22, 0], [.015, .38, .008], [-.012, .52, -.008], [.004, top, 0]], .016, 16, 7), { tint: 0x5d4a37 });
    for (let k = 0; k < 7; k++) {
      const a = k * 2.4 + i, y = .4 + k * .037, x = Math.cos(a) * .15, z = Math.sin(a) * .15;
      add('wood', tube([[0, y, 0], [x * .55, y + .08, z * .55], [x, y + .12, z]], .006, 10, 5), { tint: 0x5d4a37 });
      for (let j = 0; j < 14; j++) add('leather', ball(.024, 6, 4), { p: [x + (r() - .5) * .13, y + .12 + (r() - .5) * .12, z + (r() - .5) * .13], r: [r() * 2, r() * 6, r()], s: [1.2, .16, .7], tint: j % 9 ? c : 0x8a7a34 });
    }
  },
  wheel(add, c) {
    add('iron', ring(.23, .022, 40), { p: [0, .72, 0], tint: c });
    add('iron', cyl(.05, .05, .06, 16), { p: [0, .72, 0], r: [PI / 2, 0, 0], tint: c });
    for (let i = 0; i < 5; i++) {
      const a = i * PI * .4;
      add('iron', cyl(.013, .016, .23, 8), { p: [-Math.sin(a) * .115, .72 + Math.cos(a) * .115, 0], r: [0, 0, a], tint: c });
    }
    add('iron', cyl(.028, .028, .16, 10), { p: [0, .72, -.1], r: [PI / 2, 0, 0], tint: IRON });
    add('iron', cyl(.07, .09, .72, 16), { p: [0, .36, -.2], tint: IRON });
    add('iron', disc(.13, .03, .01), { p: [0, 0, -.2], tint: IRON });
    add('cloth', ring(.024, .012, 14), { p: [.2, .83, 0], r: [PI / 2, 0, -.9], tint: 0x8c3b2c });
  },
  pane(add, c) { // a window frame with the pane knocked through
    for (const [w, h, x, y] of [[.6, .05, 0, .025], [.6, .05, 0, .675], [.05, .7, -.3, .35], [.05, .7, .3, .35], [.025, .65, 0, .35]]) add('wood', rbox(w, h, .05), { p: [x, y, 0], tint: c });
    const shard = pts => new T.ShapeGeometry(new T.Shape(pts.map(([x, y]) => new T.Vector2(x, y))));
    for (const pts of [[[-.27, .05], [-.02, .05], [-.2, .24]], [[-.27, .65], [-.27, .42], [-.14, .56], [-.02, .65]], [[-.27, .2], [-.18, .34], [-.27, .4]],
      [[.02, .05], [.27, .05], [.27, .65], [.02, .65], [.02, .5], [.14, .41], [.07, .3], [.18, .19]]]) add('glass', shard(pts), { tint: 0x9fb4b4 });
    for (const [x, z, a] of [[-.14, .1, 1], [-.02, .15, 3], [.08, .09, 4.4]]) add('glass', shard([[0, 0], [.07, .015], [.02, .055]]), { p: [x, .004, z], r: [-PI / 2, 0, a], tint: 0xbcd0d0 });
  },
  disc(add, c, i) { // a voice disc; `color` is its paper label
    add('wax', disc(.15, .006, .002, 48), { tint: 0x17120f });
    for (let k = 0; k < 9; k++) add('wax', ring(.062 + k * .0095, .0007, 48), { p: [0, .0062, 0], r: [PI / 2, 0, 0], tint: 0x3a302a });
    add('paper', disc(.05, .0014, .0004), { p: [0, .0062, 0], tint: c });
    add('iron', cyl(.004, .004, .006, 10), { p: [0, .009, 0], tint: IRON });
    for (let k = 0; k < i + 2; k++) add('paper', rbox(.035, .0006, .0035, .0002), { p: [0, .0078, -.03 + k * .009], tint: c === 0xe4dccb ? c : INK });
  },
  bell(add, c, i) { // hand bell
    add('brass', bellShape(.062 - (i % 3) * .008), { tint: c });
    const h = (.062 - (i % 3) * .008) * 1.4;
    add('brass', ring((.062 - (i % 3) * .008) * .99, .0035), { p: [0, .004, 0], r: [PI / 2, 0, 0], tint: c });
    add('wood', lathe([[0, 0], [.012, .004], [.009, .03], [.017, .06], [.015, .075], [0, .08]], 14), { p: [0, h - .004, 0], tint: WOOD });
  },
  deskbell(add, c) {
    add('wood', disc(.075, .022, .007), { tint: WOOD });
    add('brass', lathe([[.064, 0], [.062, .012], [.05, .04], [.03, .054], [0, .058]]), { p: [0, .026, 0], tint: c });
    add('iron', cyl(.006, .006, .03, 8), { p: [0, .09, 0], tint: IRON });
    add('brass', ball(.012), { p: [0, .108, 0], tint: c });
  },
  post(add, c) { // a mooring post with an empty bracket
    add('wood', cyl(.075, .095, 1, 14), { p: [0, .5, 0], tint: c });
    add('wood', disc(.082, .035, .012), { p: [0, .995, 0], tint: c });
    for (const y of [.14, .86]) add('iron', ring(.094 - y * .019, .009, 24), { p: [0, y, 0], r: [PI / 2, 0, 0], tint: IRON });
    add('iron', rbox(.24, .022, .022), { p: [.18, .9, 0], tint: IRON });
    add('iron', ring(.026, .006, 14, PI * 1.6), { p: [.29, .865, 0], tint: IRON });
  },
  sleeve(add, c) { // a torn sleeve frozen to the post
    KINDS.post(add, 0x59483a);
    add('cloth', tube([[.02, .72, .09], [.08, .66, .12], [.11, .52, .11], [.09, .4, .12]], .036, 20, 10), { tint: c });
    add('cloth', ring(.094, .02, 24), { p: [0, .72, 0], r: [PI / 2, 0, 0], tint: c });
    for (const [x, h] of [[.07, .07], [.095, .1], [.12, .05]]) add('glass', cyl(.007, .001, h, 7), { p: [x, .37 - h / 2, .12], tint: 0xdcecf2 });
  },
  chain(add, c) {
    for (let i = 0; i < 17; i++) {
      const x = (i - 8) * .062, y = .06 + (i - 8) ** 2 * .0042;
      add('iron', ring(.032, .011, 14), { p: [x, y, Math.sin(i * .7) * .012], r: [i % 2 ? PI / 2 : .15, 0, Math.atan((i - 8) * .12)], s: [1.35, 1, 1], tint: c });
    }
    for (const x of [-.56, .56]) {
      add('iron', cyl(.045, .06, .4, 12), { p: [x, .2, 0], tint: IRON });
      add('iron', disc(.06, .035, .012), { p: [x, .39, 0], tint: IRON });
    }
  },
  tideline(add, c) { // the salt line on a tiled wall
    for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++) {
      add('glaze', rbox(.148, .098, .016, .005), { p: [-.375 + i * .15, .05 + j * .1, 0], r: [0, 0, (i * 7 + j * 3) % 5 * .004 - .008], tint: j < 2 ? 0x46625a : 0x9da397 });
    }
    add('paper', sheet((u, v) => [(u - .5) * .9, .198 + (v - .5) * (.014 + .012 * Math.abs(Math.sin(u * 31) * Math.sin(u * 13))) + Math.sin(u * 17) * .004, .0095], 60, 1), { tint: c });
  },
  lines(add, c, i) { // one chalk line on the boards
    add('wood', rbox(.62, .025, .062, .004), { p: [0, .012, 0], tint: 0x55402c });
    add('paper', sheet((u, v) => [(u - .5) * .54, .0255, (v - .5) * (.008 + .004 * Math.sin(u * 40 + i)) + Math.sin(u * 7 + i) * .004], 40, 1), { tint: c });
  },
  lilypad(add, c, i) {
    add('glass', disc(.13, .003, .001), { p: [0, 0, 0], tint: 0x3d5258 });
    add('leather', new T.CircleGeometry(.11, 28, .35, PI * 2 - .7).rotateX(-PI / 2), { p: [0, .006, 0], r: [0, i * 1.9, 0], tint: c });
    for (let k = 0; k < (i % 2 ? 0 : 14); k++) {
      const a = k * PI / 3.5, low = k > 6;
      add('wax', ball(.018, 8, 6), { p: [Math.cos(a) * (low ? .016 : .032), low ? .034 : .02, Math.sin(a) * (low ? .016 : .032)], r: [0, -a, low ? 1 : .45], s: [1.9, .28, .75], tint: 0xe3dac8 });
    }
    if (!(i % 2)) add('wax', ball(.012), { p: [0, .032, 0], tint: 0xd9a52e });
  },
  headset(add, c) {
    add('iron', ring(.095, .008, 28, PI), { p: [0, .06, 0], r: [-1.25, 0, 0], tint: IRON });
    for (const s of [-1, 1]) {
      add('wax', disc(.047, .034, .01), { p: [s * .095 - .017, .047, .02], r: [0, 0, -PI / 2], tint: c });
      add('leather', ring(.035, .012, 20), { p: [s * .073, .047, .02], r: [0, PI / 2, 0], tint: INK });
    }
    add('iron', tube([[-.095, .045, .04], [-.1, .02, .12], [-.03, .014, .15]], .0045, 16, 6), { tint: IRON });
    add('wax', ball(.016), { p: [-.025, .016, .15], tint: INK });
    add('cloth', tube([[.095, .03, .01], [.16, .006, .03], [.13, .006, .13], [.22, .006, .17]], .0045, 30, 6), { tint: ROPE });
  },
  pears(add, c) {
    add('leather', lathe([[0, 0], [.022, .002], [.04, .022], [.036, .048], [.021, .072], [.015, .09], [0, .097]], 22), { tint: c });
    add('wood', tube([[0, .094, 0], [.003, .11, 0], [.012, .122, .002]], .0026, 8, 5), { tint: WOOD });
    add('leather', ball(.018, 8, 5), { p: [.024, .112, 0], r: [.3, .4, .5], s: [1.3, .1, .65], tint: 0x55702f });
  },
  crate(add, c, i) { // slatted, holding pears
    add('wood', rbox(.4, .022, .28, .004), { p: [0, .011, 0], tint: c });
    for (const x of [-.19, .19]) for (const z of [-.13, .13]) add('wood', rbox(.025, .19, .025), { p: [x, .095, z], tint: c });
    for (const y of [.045, .1, .157]) {
      for (const z of [-.147, .147]) add('wood', rbox(.405, .045, .014, .003), { p: [0, y, z], r: [0, 0, y === .1 ? .008 : 0], tint: c });
      for (const x of [-.207, .207]) add('wood', rbox(.014, .045, .28, .003), { p: [x, y, 0], tint: c });
    }
    for (let k = 0; k < 8; k++) add('leather', lathe([[0, 0], [.03, .006], [.042, .035], [.026, .065], [.016, .086], [0, .092]], 14), {
      p: [-.13 + (k % 4) * .087, .12, -.055 + (k >> 2) * .11], r: [(k * 5 % 3 - 1) * .4, k, (k * 3 % 4 - 1.5) * .3], tint: (k + i) % 3 ? 0x8f8a3a : 0xa8742c,
    });
  },
  teachest(add, c) {
    add('wood', rbox(.28, .3, .28, .006), { p: [0, .15, 0], tint: c });
    for (const x of [-.14, .14]) for (const z of [-.14, .14]) add('iron', rbox(.022, .305, .022, .003), { p: [x, .151, z], tint: IRON });
    add('paper', rbox(.15, .09, .004, .001), { p: [0, .16, .142], r: [0, 0, -.06], tint: PALE });
    for (let k = 0; k < 3; k++) add('paper', rbox(.11 - k * .02, .008, .002, .0005), { p: [0, .185 - k * .024, .145], r: [0, 0, -.06], tint: INK });
    add('wood', rbox(.29, .018, .29, .004), { p: [.035, .318, 0], r: [0, .12, -.09], tint: c });
  },
  crank(add, c) {
    add('iron', rbox(.2, .16, .12, .016), { p: [0, .08, -.03], tint: IRON });
    add('iron', cyl(.028, .028, .07, 12), { p: [0, .1, .06], r: [PI / 2, 0, 0], tint: IRON });
    add('iron', tube([[0, .1, .095], [.02, .13, .1], [.11, .21, .1], [.13, .23, .105]], .012, 20, 8), { tint: c });
    add('wood', cyl(.022, .022, .09, 12), { p: [.13, .23, .15], r: [PI / 2, 0, 0], tint: WOOD });
    for (const x of [-.07, .07]) add('brass', ball(.012), { p: [x, .13, .03], tint: BRASS });
  },
  watch(add, c) {
    add('brass', disc(.026, .014, .005, 30), { tint: c });
    add('glaze', disc(.0215, .0015, .0004), { p: [0, .0135, 0], tint: 0xe4dcc4 });
    for (let k = 0; k < 12; k++) add('iron', rbox(.0012, .0006, .004, .0002), { p: [Math.sin(k * PI / 6) * .0175, .0154, Math.cos(k * PI / 6) * .0175], r: [0, k * PI / 6, 0], tint: INK });
    add('iron', rbox(.0016, .0006, .014, .0002), { p: [.004, .016, -.004], r: [0, -.8, 0], tint: INK });
    add('iron', rbox(.0022, .0006, .01, .0002), { p: [-.003, .0165, -.003], r: [0, .8, 0], tint: INK });
    add('brass', ring(.006, .002, 12), { p: [0, .007, -.031], r: [PI / 2, 0, 0], tint: c });
    for (const [z, l, s] of [[-.03, .085, -1], [.026, .1, 1]]) add('leather', sheet((u, v) => [(u - .5) * .022, .003 + Math.sin(v * PI) * .004, z + s * v * l], 3, 10), { tint: LEATHER });
  },
  mugs(add, c, i) { mug(add, [c, 0xb8b09c, 0x7b4034, 0x52685c][i % 4], INK); },
  plug(add, c) { // the patch cord of the tower board
    add('brass', cyl(.009, .009, .07, 12), { p: [0, .035, 0], tint: BRASS });
    add('brass', ball(.0095), { p: [0, .002, 0], tint: BRASS });
    add('wax', lathe([[.012, 0], [.024, .008], [.022, .075], [.012, .09], [0, .092]], 18), { p: [0, .062, 0], tint: c });
    add('cloth', tube([[0, .152, 0], [.01, .2, 0], [.09, .17, .02], [.11, .04, .08], [.2, .009, .06], [.27, .008, -.06]], .0075, 40, 8), { tint: c });
  },
  mat(add, c, i) { // school gym mat, one blanket left on it
    add('cloth', rbox(.56, .085, .9, .034), { p: [0, .043, 0], r: [0, (i % 2 ? .05 : -.03), 0], tint: c });
    add('cloth', rbox(.566, .008, .906, .003), { p: [0, .043, 0], r: [0, (i % 2 ? .05 : -.03), 0], tint: 0x1f2830 });
    for (const x of [-.2, .2]) add('leather', tube([[x - .05, .06, .45], [x, .03, .49], [x + .05, .06, .45]], .007, 10, 6), { tint: LEATHER });
    if (i !== 1) add('cloth', folded(.34, .38, .09, .014), { p: [.04, 0, .12], r: [0, .25 - i * .3, 0], tint: 0x8c6a52 });
  },
  ladder(add, c) {
    for (const x of [-.18, .18]) add('iron', tube([[x, 0, .3], [x, 1.5, -.12], [x, 1.66, -.2], [x, 1.62, -.34]], .019, 24, 8), { tint: c });
    for (let k = 1; k < 7; k++) add('iron', cyl(.012, .012, .36, 8), { p: [0, k * .22, .3 - k * .0616], r: [0, 0, PI / 2], tint: c });
  },
  glove(add, c, i) { // `color` is the glove; a red bird is stitched on the knitted ones
    const dark = c > 0xaaaaaa;
    add('cloth', rbox(.09, .026, .1, .013), { p: [0, .013, 0], tint: c });
    for (let k = 0; k < 4; k++) add('cloth', tube([[-.031 + k * .0207, .013, -.04], [-.034 + k * .0227, .014, -.09], [-.037 + k * .025, .012, -.115 + (k === 0 || k === 3 ? .02 : 0)]], .0108, 12, 8), { tint: c });
    for (let k = 0; k < 4; k++) add('cloth', ball(.011), { p: [-.037 + k * .025, .012, -.115 + (k === 0 || k === 3 ? .02 : 0)], tint: c });
    add('cloth', tube([[-.035, .012, .02], [-.07, .012, -.005], [-.082, .012, -.04]], .0125, 12, 8), { tint: c });
    add('cloth', rbox(.084, .03, .045, .012), { p: [0, .015, .065], tint: dark ? 0xb9b4a6 : 0x6c4f42 });
    if (!dark && !i) for (const [x, z, s] of [[-.012, -.008, 1], [.018, .022, .8]]) {
      add('cloth', ball(.009), { p: [x, .027, z], s: [1.3 * s, .3, s], tint: 0xc0392b });
      add('cloth', ball(.008), { p: [x, .028, z - .006 * s], s: [2 * s, .2, .45 * s], r: [0, .5, 0], tint: 0xc0392b });
    }
  },
  shell(add, c) { // the empty brass shell made into a lamp
    add('brass', disc(.045, .014), { tint: c });
    add('brass', lathe([[.034, .012], [.036, .075], [.026, .1], [.022, .105]]), { tint: c });
    add('glass', ball(.025), { p: [0, .12, 0], s: [1, 1.25, 1], tint: 0xe8d8b0 });
    add('wax', ball(.009), { p: [0, .118, 0], s: [1, 1.9, 1], tint: 0xffc878 });
    add('brass', ring(.045, .004, 20, PI), { p: [0, .12, 0], tint: c });
  },
  kettle(add, c) {
    add('iron', lathe([[0, 0], [.095, 0], [.125, .03], [.128, .09], [.098, .145], [.05, .165], [0, .168]], 30), { tint: c });
    add('brass', ball(.018), { p: [0, .182, 0], tint: BRASS });
    add('iron', tube([[.11, .06, 0], [.17, .09, 0], [.19, .15, 0], [.225, .17, 0]], .016, 16, 8), { tint: c });
    add('iron', tube([[-.085, .14, 0], [-.07, .235, 0], [0, .262, 0], [.07, .235, 0], [.085, .14, 0]], .007, 24, 8), { tint: IRON });
    add('wood', cyl(.017, .017, .075, 10), { p: [0, .262, 0], r: [0, 0, PI / 2], tint: WOOD });
  },
  jar(add, c, i) { // preserved pears
    add('glass', lathe([[0, 0], [.045, 0], [.053, .012], [.053, .12], [.038, .14], [.038, .155]]), { tint: 0xc8d8cc });
    add('wax', lathe([[0, .006], [.046, .012], [.046, .11], [0, .112]]), { tint: c });
    for (let k = 0; k < 3; k++) add('wax', ball(.026), { p: [Math.cos(k * 2.1 + i) * .026, .035 + k * .032, Math.sin(k * 2.1 + i) * .026], s: [1, 1.25, 1], tint: 0xd2a84e });
    add('iron', disc(.042, .018, .004), { p: [0, .153, 0], tint: IRON });
    add('paper', new T.CylinderGeometry(.054, .054, .045, 20, 1, true, -.8, 1.6), { p: [0, .066, 0], tint: PALE });
  },
  orange(add, c, i) { // one orange and the envelope of coins
    add('leather', ball(.038, 24, 18), { p: [-.07, .036, 0], s: [1, .93, 1], tint: c });
    add('wood', cyl(.004, .006, .008, 6), { p: [-.07, .073, 0], tint: 0x55602c });
    add('paper', rbox(.14, .014, .095, .005), { p: [.055, .007, .01 + i * .01], r: [0, -.25, 0], tint: 0xc4b28c });
    for (let k = 0; k < 4; k++) add('paper', rbox(.085 - k * .013, .0007, .003, .0003), { p: [.055, .0146, -.012 + k * .012], r: [0, -.25, 0], tint: INK });
    for (const [x, z] of [[.1, .08], [.13, .065]]) add('brass', disc(.016, .004, .001), { p: [x, 0, z], tint: BRASS });
  },
  clock(add, c) { // the station clock on its bracket
    add('iron', cyl(.035, .05, .9, 12), { p: [0, .45, -.04], tint: IRON });
    add('iron', disc(.12, .035, .012), { p: [0, 0, -.04], tint: IRON });
    add('iron', disc(.25, .1, .02, 40), { p: [0, 1.13, -.05], r: [PI / 2, 0, 0], tint: c });
    add('glaze', new T.CircleGeometry(.212, 40), { p: [0, 1.13, .052], tint: 0xe2d8ba });
    add('brass', ring(.22, .012, 44), { p: [0, 1.13, .052], tint: BRASS });
    for (let k = 0; k < 12; k++) add('iron', rbox(.01, k % 3 ? .024 : .044, .003, .001), { p: [Math.sin(k * PI / 6) * .178, 1.13 + Math.cos(k * PI / 6) * .178, .055], r: [0, 0, -k * PI / 6], tint: INK });
    for (const [a, l, w] of [[1.66, .1, .016], [.55, .16, .01]]) add('iron', rbox(w, l, .004, .001), { p: [Math.sin(a) * l * .42, 1.13 + Math.cos(a) * l * .42, .059], r: [0, 0, -a], tint: INK });
    add('brass', ball(.014), { p: [0, 1.13, .062], tint: BRASS });
  },
  net(add, c) { // cargo net on a pulley
    const sag = (u, v) => [(u - .5) * .6 * (.35 + .65 * v ** .4), .78 - v * .66 + Math.sin(u * PI) * -.07 * v, Math.sin(u * PI) * .16 * v];
    for (let i = 0; i <= 8; i++) {
      add('cloth', tube(Array.from({ length: 9 }, (_, k) => sag(i / 8, k / 8)), .006, 20, 5), { tint: c });
      add('cloth', tube(Array.from({ length: 9 }, (_, k) => sag(k / 8, i / 8)), .006, 20, 5), { tint: c });
    }
    add('wood', disc(.075, .035, .012), { p: [0, .92, -.018], r: [PI / 2, 0, 0], tint: WOOD });
    add('iron', ring(.085, .012, 24), { p: [0, .92, 0], tint: IRON });
    add('cloth', tube([[0, .78, 0], [-.07, .9, 0], [0, 1, 0], [.075, .9, 0], [.3, .02, .05]], .011, 40, 8), { tint: c });
  },
  stamp(add, c) {
    add('iron', rbox(.11, .028, .07, .006), { p: [-.05, .016, 0], tint: c });
    add('wood', lathe([[0, 0], [.026, 0], [.012, .03], [.014, .06], [.03, .085], [.026, .105], [0, .11]], 18), { p: [-.05, .028, 0], tint: WOOD });
    add('paper', rbox(.16, .002, .12, .0008), { p: [.11, .001, .02], r: [0, -.2, 0], tint: PALE });
    add('wax', ring(.03, .003, 26), { p: [.12, .0028, .025], r: [PI / 2, 0, 0], tint: 0x7c2a22 });
    add('wax', rbox(.04, .0008, .008, .0003), { p: [.12, .0028, .025], r: [0, -.5, 0], tint: 0x7c2a22 });
  },
  seal(add, c) { // the brass seal of office
    add('brass', disc(.042, .022, .006), { tint: c });
    add('brass', ring(.03, .003, 24), { p: [0, .022, 0], r: [PI / 2, 0, 0], tint: c });
    add('brass', lathe([[.02, 0], [.01, .025], [.012, .05], [.022, .068], [.016, .084], [0, .088]], 18), { p: [0, .022, 0], tint: c });
    add('wax', disc(.034, .008, .003), { p: [.105, 0, .02], s: [1, 1, .88], tint: 0x8e2b20 });
    add('cloth', tube([[.02, .045, 0], [.07, .01, -.03], [.1, .004, .015], [.16, .004, .06]], .0055, 24, 6), { tint: 0x7c2a22 });
  },
  spoon: (add, c) => spoon(add, c, 0, 0, 0),
  mic(add, c) {
    add('iron', disc(.07, .022, .008), { tint: IRON });
    add('iron', cyl(.008, .008, .2, 10), { p: [0, .12, 0], tint: IRON });
    add('brass', disc(.052, .044, .012), { p: [0, .265, -.022], r: [PI / 2, 0, 0], tint: c });
    for (let k = -3; k <= 3; k++) add('iron', rbox(.072 - Math.abs(k) * .008, .0042, .003, .001), { p: [0, .265 + k * .011, .025], tint: INK });
    add('brass', ring(.064, .0048, 28, PI), { p: [0, .265, 0], r: [PI, 0, 0], tint: c });
    add('cloth', tube([[0, .02, -.06], [.04, .006, -.1], [.14, .006, -.05], [.2, .006, -.1]], .005, 26, 6), { tint: INK });
  },
  rope(add, c) { // a coil made off to a stair ring
    for (let t = 0; t < 4; t++) add('cloth', ring(.14 - (t % 2) * .012, .019, 36), { p: [t * .006 - .01, .019 + t * .027, (t % 2) * .01], r: [PI / 2 + (t % 2 ? .05 : -.04), 0, t * 2], tint: c });
    add('cloth', tube([[.13, .1, 0], [.2, .05, .08], [.3, .02, .06], [.36, .14, -.02], [.36, .3, -.06]], .019, 40, 8), { tint: c });
    add('iron', ring(.045, .012, 18), { p: [.36, .34, -.07], tint: IRON });
  },
  doorway(add, c) { // foreground frame for the 'door' framing; opening 1.1 x 2.1 m
    for (const x of [-.63, .63]) {
      add('wood', rbox(.16, 2.24, .2, .012), { p: [x, 1.12, 0], tint: c });
      add('wood', rbox(.04, 2.14, .03), { p: [x * .9, 1.07, .09], tint: c });
    }
    add('wood', rbox(1.42, .16, .22, .012), { p: [0, 2.2, 0], tint: c });
    for (const y of [.35, 1.75]) add('iron', rbox(.035, .1, .012), { p: [-.545, y, .1], tint: IRON });
  },
};

export const kinds = Object.keys(KINDS);

// Where the k-th copy goes: [x, y, z, yaw], given one item's footprint.
function places(kind, count, w, d) {
  const r = rng(count * 31 + kind.length);
  if (count === 1) return [[0, 0, 0, 0]];
  if (kind === 'coin' && count > 2) return Array.from({ length: count }, () => {
    const a = r() * 7, q = Math.sqrt(r()) * w * 1.6 * Math.sqrt(count / 12);
    return [Math.cos(a) * q, Math.floor(r() * 2) * .0045, Math.sin(a) * q, r() * 7];
  });
  if (kind === 'lines') return Array.from({ length: count }, (_, k) => [(r() - .5) * .03, 0, (k - (count - 1) / 2) * d * 1.7, 0]);
  const cols = count <= 3 ? count : Math.ceil(Math.sqrt(count));
  const rows = Math.ceil(count / cols);
  return Array.from({ length: count }, (_, k) => {
    const row = Math.floor(k / cols), inRow = Math.min(cols, count - row * cols);
    return [(k % cols - (inRow - 1) / 2) * w * 1.12 + (r() - .5) * w * .1, 0,
      ((rows - 1) / 2 - row) * d * 1.1 + (r() - .5) * d * .08, (r() - .5) * (kind === 'coin' ? 7 : .45)];
  });
}

export function makeProp(kind, color, count = 1) {
  const make = KINDS[kind];
  if (!make) throw new Error('Unknown prop ' + kind);
  const batch = createBatch({ materials: kitMaterials(), own: x => x });
  const base = batch.base;
  // Measure one item first, so copies sit beside each other and not through each other.
  const bounds = new T.Box3(), v = new T.Vector3();
  make((name, g, o = {}) => {
    if (!kitMaterials()[name]) throw new Error('Unknown surface ' + name);
    const q = new T.Quaternion().setFromEuler(new T.Euler(...(o.r ?? [0, 0, 0])));
    const s = Array.isArray(o.s) ? o.s : [o.s ?? 1, o.s ?? 1, o.s ?? 1];
    const m = new T.Matrix4().compose(new T.Vector3(...(o.p ?? [0, 0, 0])), q, new T.Vector3(...s));
    g.computeBoundingBox();
    bounds.union(g.boundingBox.clone().applyMatrix4(m));
    g.dispose();
  }, color, 0);
  bounds.getSize(v);
  places(kind, count, v.x, v.z).forEach(([x, y, z, yaw], i) => {
    base.compose(new T.Vector3(x, y - Math.min(0, bounds.min.y), z), new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), yaw), new T.Vector3(1, 1, 1));
    make((name, g, o) => { batch.add(name, g, o); g.dispose(); }, color, i);
  });
  const group = new T.Group();
  group.name = 'prop-' + kind;
  batch.build(group);
  const all = new T.Box3();
  const meshes = /** @type {T.Mesh[]} */ (group.children);
  meshes.forEach(mesh => { mesh.geometry.computeBoundingBox(); all.union(mesh.geometry.boundingBox); mesh.userData.prop = kind; });
  group.userData = {
    kind,
    radius: Math.max(all.max.x, -all.min.x, all.max.z, -all.min.z, all.max.y * .65),
    height: all.max.y,
    dispose: () => meshes.forEach(mesh => mesh.geometry.dispose()),
  };
  return group;
}
