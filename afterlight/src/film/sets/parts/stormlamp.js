// One family of real storm lanterns, in the shapes of src/lantern-model.js, cheap enough to stand anywhere:
// brass, dented tin, painted red or green, each of its own age. All the lamps of one batch are three draws
// (metal, what the flame lights, sooted glass). No lamp of its own: the flame only glows.
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const PI = Math.PI;
const FLAME = -.6;   // height of the flame's heart, in the lantern model's units
const BASE = -1.199; // its foot
// linear reflectances: body, worn edge, and what eats it
const KINDS = {
  brass: { body: [.5, .31, .1], edge: [.95, .68, .3], rot: [.09, .16, .12], grip: [.05, .028, .016] },
  tin: { body: [.25, .26, .26], edge: [.62, .62, .58], rot: [.2, .075, .025], grip: null },
  red: { body: [.23, .025, .016], edge: [.42, .36, .3], rot: [.1, .045, .02], grip: [.045, .03, .02] },
  green: { body: [.028, .1, .065], edge: [.38, .36, .28], rot: [.14, .07, .028], grip: [.05, .028, .016] },
};
const MIX = ['brass', 'tin', 'brass', 'red', 'tin', 'brass', 'green'];

export function stormMaterials(kit) {
  const m = kit.materials;
  m.lampMetal ?? kit.pbr('lampMetal', 'rusty_metal_02', .4, { mean: [.55, .55, .55], roughness: .62, metalness: .72, normal: .45 });
  m.lampGlow ?? kit.basic('lampGlow', { color: 0xffffff });
  m.stormGlass ?? kit.basic('stormGlass', { color: 0xffffff, transparent: true, opacity: .5, depthWrite: false });
}

/** @type {[string, number][]} */
const ATTRIBUTES = [['position', 3], ['normal', 3], ['uv', 2], ['color', 3]];
const clamp = x => Math.max(0, Math.min(1, x));
const ramp = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
const noise = (x, y, z) => .5 + .25 * (Math.sin(x * 11.3 + y * 7.1) * Math.sin(z * 13.7 - y * 5.3) + Math.sin(x * 27 - z * 19 + y * 31));

/** The geometry of one lantern in model units, sorted into the three bins. @param {any} options */
function lantern({ kind, seed, lit, hung, lean, foot }) {
  let s = seed >>> 0 || 1;
  const rand = () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296;
  const K = KINDS[kind], age = .72 + rand() * .36;
  const bins = { lampMetal: [], lampGlow: [], stormGlass: [] };
  const dents = Array.from({ length: kind === 'tin' ? 6 : 2 }, () => {
    const a = rand() * 2 * PI;
    return { p: new T.Vector3(.39 * Math.sin(a), rand() < .55 ? -1.06 + rand() * .14 : rand() * .5, .39 * Math.cos(a)), r: .09 + rand() * .13, d: .07 + rand() * .11 };
  });
  const v = new T.Vector3(), a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3(), n = new T.Vector3();

  // wear, tarnish and soot, by where the metal is
  const metal = (base, edges = []) => (x, y, z) => {
    let col = mix(base, K.rot, ramp(.6, .86, noise(x * 1.7 + seed % 7, y * 2.3, z * 1.7)) * (.45 + .55 * ramp(-.7, -1.19, y)));
    const rub = edges.reduce((most, e) => Math.max(most, 1 - clamp(Math.abs(y - e) / .022)), 0);
    col = mix(col, K.edge, rub * (.35 + .65 * noise(x * 4, y, z * 4)));
    const soot = ramp(.2, .66, y) * (.35 + .5 * noise(x * 3, y * 3, z * 3)) * (y < .7 ? 1 : 0);
    return col.map(q => q * age * (1 - .7 * soot));
  };

  function push(bin, geometry, colour, dent = false) {
    if (dent) {
      const p = geometry.attributes.position;
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i);
        for (const q of dents) {
          const k = v.distanceTo(q.p) / q.r;
          if (k < 1) { const f = 1 - q.d * (1 - k * k) ** 2; p.setXYZ(i, p.getX(i) * f, p.getY(i), p.getZ(i) * f); }
        }
      }
      geometry.computeVertexNormals();
    }
    const g = geometry.index ? geometry.toNonIndexed() : geometry;
    const p = g.attributes.position, col = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) col.set(colour(p.getX(i), p.getY(i), p.getZ(i)), i * 3);
    g.setAttribute('color', new T.BufferAttribute(col, 3));
    if (bin !== 'lampMetal' || !lit) return void bins[bin].push(g);
    // what faces the flame from close by is lit by it: drawn as light, not left to a lamp the set may not have
    const nor = g.attributes.normal, dull = [], warm = [];
    for (let i = 0; i < p.count; i += 3) {
      a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2);
      n.fromBufferAttribute(nor, i).add(v.fromBufferAttribute(nor, i + 1)).add(v.fromBufferAttribute(nor, i + 2)).normalize();
      v.set(0, FLAME, 0).sub(a.add(b).add(c).multiplyScalar(1 / 3));
      const d = v.length(), facing = n.dot(v) / d;
      if (facing > .28 && d < .8) warm.push([i, facing / (1 + (d / .3) ** 2)]);
      else dull.push(i);
    }
    const take = (list, shade) => {
      const out = new T.BufferGeometry();
      for (const [name, size] of ATTRIBUTES) {
        const from = g.attributes[name], to = new Float32Array(list.length * 3 * size);
        list.forEach((t, j) => {
          const i = shade ? t[0] : t;
          for (let k = 0; k < 3 * size; k++) to[j * 3 * size + k] = from.array[i * size + k] * (shade && name === 'color' ? [3.2, 1.45, .42][k % 3] * t[1] + .012 : 1);
        });
        out.setAttribute(name, new T.BufferAttribute(to, size));
      }
      return out;
    };
    if (dull.length) bins.lampMetal.push(take(dull, false));
    if (warm.length) bins.lampGlow.push(take(warm, true));
  }

  const turn = (points, sides) => new T.LatheGeometry(points.map(([r, y]) => new T.Vector2(r, y)), sides);
  const pipe = (points, radius, seg, radial) => new T.TubeGeometry(new T.CatmullRomCurve3(points.map(q => new T.Vector3(...q))), seg, radius, radial);
  const hoop = (radius, thick, y, seg = 28) => new T.TorusGeometry(radius, thick, 5, seg).rotateX(PI / 2).translate(0, y, 0);

  // the oil font, its seams rubbed bright
  push('lampMetal', turn([[.001, -1.168], [.245, -1.168], [.314, -1.187], [.375, -1.199], [.399, -1.185], [.393, -1.165], [.372, -1.146], [.373, -1.12], [.386, -1.084], [.386, -1.026], [.375, -1.002], [.397, -.98], [.396, -.962], [.358, -.949], [.31, -.926], [.208, -.902], [.172, -.888], [.001, -.887]], 28),
    metal(K.body, [-1.185, -1.026, -.968]), true);
  if (foot) push('lampMetal', turn([[.001, -1.2], [foot, -1.2], [foot, -1.17], [.38, -1.14]], 28), metal(K.body, [-1.18]));
  push('lampMetal', turn([[.19, -.902], [.19, -.89], [.139, -.861], [.094, -.836], [.094, -.8], [.111, -.785], [.067, -.757], [.045, -.748], [.001, -.746]], 14), metal(KINDS.brass.body, [-.79]));
  const wheel = rand() * 2 * PI;
  push('lampMetal', new T.CylinderGeometry(.052, .052, .03, 12).rotateZ(PI / 2).translate(.43, -.92, 0).rotateY(wheel), metal(KINDS.brass.edge));
  push('lampMetal', new T.CylinderGeometry(.016, .016, .14, 6).rotateZ(PI / 2).translate(.35, -.92, 0).rotateY(wheel), metal(KINDS.brass.body));
  // guard: two hoops, four wires, the two air tubes
  push('lampMetal', hoop(.421, .012, -.455), metal(K.body, [-.455]), true);
  push('lampMetal', hoop(.39, .012, -.847), metal(K.body));
  for (let i = 0; i < 4; i++) {
    const ang = i * PI / 2 + PI / 4 + (rand() - .5) * .08;
    push('lampMetal', pipe([[.355, .009], [.405, -.136], [.421, -.455], [.407, -.762], [.374, -.902]].map(([r, y]) => [r * Math.sin(ang), y, r * Math.cos(ang)]), .0125, 10, 5), metal(K.body), true);
  }
  for (const side of [-1, 1]) {
    push('lampMetal', pipe([[.322, .122], [.421, .037], [.461, -.389], [.459, -.667], [.415, -.878], [.367, -.929]].map(([r, y]) => [side * r, y, 0]), .03, 18, 7), metal(K.body, [.03, -.9]), true);
    push('lampMetal', new T.CylinderGeometry(.045, .045, .05, 10).rotateZ(PI / 2).translate(side * .36, .33, 0), metal(K.body));
  }
  // crown: collar, gallery with its vents, chimney cap, finial
  push('lampMetal', turn([[.13, -.023], [.306, -.024], [.371, -.015], [.382, .008], [.362, .024], [.352, .105], [.33, .167], [.278, .211], [.246, .228], [.244, .246], [.204, .252], [.13, .24]], 28), metal(K.body, [.004, .11, .23]), true);
  push('lampMetal', turn([[.222, .24], [.222, .41]], 28), metal(K.body));
  for (let i = 0; i < 10; i++) push('lampMetal', new T.PlaneGeometry(.052, .1).translate(0, .33, .2245).rotateY(i * PI / 5 + .2), () => [.004, .003, .002]);
  push('lampMetal', turn([[.05, .406], [.282, .408], [.314, .416], [.316, .426], [.292, .442], [.237, .47], [.199, .495], [.146, .517], [.07, .536], [.052, .547]], 28), metal(K.body, [.422]), true);
  push('lampMetal', turn([[.05, .545], [.094, .545], [.05, .555], [.043, .58], [.066, .609], [.056, .639], [.019, .657], [.001, .658]], 14), metal(K.body, [.61]));
  // the wire handle, fallen a little to one side
  const tip = hung ? (rand() - .5) * .1 : lean ?? (rand() < .5 ? -1 : 1) * (.18 + rand() * .65);
  const bail = g => g.translate(0, -.34, 0).rotateX(tip).translate(0, .34, 0);
  push('lampMetal', bail(pipe([[-.362, .33], [-.349, .6], [-.3, .98], [-.17, 1.135], [0, 1.168], [.17, 1.135], [.3, .98], [.349, .6], [.362, .33]].map(([x, y]) => [x, y, 0]), .02, 30, 6)), metal(kind === 'brass' ? [.12, .08, .05] : [.09, .085, .08]));
  if (K.grip) push('lampMetal', bail(pipe([[-.13, 1.149, 0], [0, 1.17, 0], [.13, 1.149, 0]], .036, 10, 7)), () => K.grip);

  // glass: the glow falls off with height, soot gathers above the flame, smears where a thumb wiped it
  const clouds = rand() * 9;
  push('stormGlass', turn([[.292, -.925], [.342, -.872], [.373, -.78], [.388, -.66], [.389, -.55], [.385, -.42], [.375, -.27], [.36, -.14], [.338, -.05], [.311, .013]], 28), (x, y, z) => {
    if (!lit) return mix([.05, .065, .075], [.012, .009, .007], ramp(-.45, -.05, y));
    const up = y - FLAME, heat = Math.exp(-((up / .19) ** 2)) * .8 + Math.exp(-((up / .55) ** 2)) * .24;
    // two cold glints where the curve of the glass catches the night
    const at = Math.atan2(x, z), glint = (Math.max(0, 1 - Math.abs(at - 1.1) / .24) + .6 * Math.max(0, 1 - Math.abs(at + 2.2) / .24)) * (1 - ramp(-.2, 0, y));
    const smear = .74 + .5 * noise(x * 2.4 + clouds, y * 1.6, z * 2.4);
    const soot = ramp(-.42, -.04, y) * (.75 + .25 * noise(x * 5, y * 2, z * 5));
    const col = mix([1.7, .66, .13].map((q, i) => q * heat * smear + [.035, .016, .006][i]), [.02, .012, .007], soot);
    return col.map((q, i) => q + glint * [.1, .15, .2][i]);
  });
  if (lit) {
    const sway = (rand() - .5) * .03;
    push('lampGlow', turn([[.001, -.732], [.042, -.705], [.066, -.655], [.062, -.595], [.042, -.53], [.02, -.47], [.001, -.405]], 10).translate(sway, 0, 0), (x, y) =>
      y < -.69 ? [.9, .9, 1.6] : y < -.55 ? [19, 11.5, 4.5] : y < -.46 ? [11, 4.2, .7] : [4, 1, .12]);
  }
  return bins;
}

const hash = (x, y, z) => Math.abs(Math.round(x * 997) * 73856093 ^ Math.round(y * 991) * 19349663 ^ Math.round(z * 983) * 83492791) >>> 0;

/** Geometry scaled to the set, its foot at `p`, the scans laid on at true size. */
function place(kit, bins, [x, y, z], unit, yaw, base) {
  const m = new T.Matrix4().makeRotationY(yaw).scale(new T.Vector3(unit, unit, unit)).setPosition(x, y - BASE * unit, z);
  if (base) m.premultiply(base);
  const tile = kit.materials.lampMetal.userData.tile;
  for (const list of Object.values(bins)) for (const g of list) {
    g.applyMatrix4(m);
    for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'color'].includes(name)) g.deleteAttribute(name);
    const p = g.attributes.position, nor = g.attributes.normal, uv = new Float32Array(p.count * 2);
    for (let i = 0; i < p.count; i++) {
      const ax = Math.abs(nor.getX(i)), ay = Math.abs(nor.getY(i)), az = Math.abs(nor.getZ(i));
      uv[i * 2] = (ay >= ax && ay >= az ? p.getX(i) : ax >= az ? p.getZ(i) : p.getX(i)) / tile;
      uv[i * 2 + 1] = (ay >= ax && ay >= az ? p.getZ(i) : p.getY(i)) / tile;
    }
    g.setAttribute('uv', new T.BufferAttribute(uv, 2));
  }
}

function meshes(kit, bins, group, shadows = true) {
  for (const [name, list] of Object.entries(bins)) {
    if (!list.length) continue;
    const merged = kit.own(mergeGeometries(list, false));
    list.forEach(g => g.dispose());
    const mesh = new T.Mesh(merged, kit.materials[name]);
    mesh.name = name;
    mesh.castShadow = shadows && name === 'lampMetal';
    mesh.receiveShadow = name === 'lampMetal';
    mesh.matrixAutoUpdate = false;
    mesh.raycast = () => {};
    group.add(mesh);
  }
}

const waiting = new WeakMap();

/** A lantern merged into a set's batch, standing with its foot at `p`; `unit` 0.105 is a lamp 25 cm to its handle. @param {any} kit @param {any} batch @param {number[]} p @param {any} [options] */
export function stormLamp(kit, batch, p, { unit = .105, kind, lit = true, hung = false, lean, foot } = {}) {
  stormMaterials(kit);
  let held = waiting.get(batch);
  if (!held) {
    waiting.set(batch, held = { lampMetal: [], lampGlow: [], stormGlass: [] });
    const build = batch.build;
    batch.build = (group, options) => {
      build(group, options);
      meshes(kit, held, group, options?.shadows);
      waiting.delete(batch);
      batch.build = build;
    };
  }
  const seed = hash(.../** @type {[number, number, number]} */ (p));
  const bins = lantern({ kind: kind ?? MIX[seed % MIX.length], seed, lit, hung, lean, foot: foot && foot / unit });
  place(kit, bins, /** @type {[number, number, number]} */ (p), unit, (seed % 628) / 100, batch.base);
  for (const name of Object.keys(held)) held[name].push(...bins[name]);
}

/** A lantern on its own, to be moved or swung: the origin is the flame. @param {any} kit @param {any} [options] */
export function stormGroup(kit, { unit = .105, kind = 'brass', seed = 1, lit = true, hung = false, lean, yaw = 0 } = {}) {
  stormMaterials(kit);
  const bins = lantern({ kind, seed, lit, hung, lean });
  place(kit, bins, [0, (BASE - FLAME) * unit, 0], unit, yaw);
  const group = new T.Group();
  meshes(kit, bins, group);
  return group;
}
