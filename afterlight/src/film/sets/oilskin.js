// A heavy oilskin hung by its collar loop: draped body with folds, two sleeves, collar, front overlap,
// pocket flaps and buttons. About 1.05 m tall, origin at its middle, front towards -z, back flat at z = .12.
// Plain static geometry, so it batches and bakes: batch.add('oilskin', oilskinGeometry(), { p: [x, y, z] }).
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const BACK = .12;
// height, half width, how far the front stands out
const PROFILE = [[.5, .035, .03], [.455, .085, .05], [.405, .2, .075], [.34, .235, .085], [.15, .195, .09],
  [-.05, .205, .095], [-.3, .24, .11], [-.52, .27, .115]];

function profile(y) {
  let i = 1;
  while (i < PROFILE.length - 1 && y < PROFILE[i][0]) i++;
  const [y0, w0, d0] = PROFILE[i - 1], [y1, w1, d1] = PROFILE[i];
  const t = T.MathUtils.clamp((y0 - y) / (y0 - y1), 0, 1);
  return [w0 + (w1 - w0) * t, d0 + (d1 - d0) * t];
}

// a point of the body: a runs round it (0..2PI), the front being sin(a) < 0
function skin(a, y) {
  const [w, d] = profile(y), c = Math.cos(a), s = Math.sin(a);
  let x = w * Math.sign(c) * Math.abs(c) ** .7;
  if (s >= 0) return new T.Vector3(x, y, BACK + .006 * s);
  const front = Math.abs(s) ** .55;
  let z = BACK - (.03 + d * 1.7) * front;
  const deep = .006 + .044 * T.MathUtils.smoothstep(-y, -.3, .5);
  const fold = .65 * Math.sin(a * 9 + 2.5 * Math.sin(y * 4)) + .35 * Math.sin(a * 17 + y * 9);
  z += deep * fold * front;
  z += .007 * Math.sin(y * 70 + a * 3) * Math.exp(-(((y + .03) / .06) ** 2)) * front; // gathered at the waist
  if (y < .4) z -= .011 * T.MathUtils.smoothstep(x, .004, .014) * (1 - T.MathUtils.smoothstep(x, .02, .06)); // overlap
  x += deep * .3 * Math.sin(a * 7 + y * 5) * front;
  return new T.Vector3(x, y, z);
}

// rows of points joined into a surface; closed rows wrap round
function sheet(rows, closed = false) {
  const n = rows[0].length, position = [], index = [];
  for (const row of rows) for (const p of row) position.push(p.x, p.y, p.z);
  for (let j = 0; j + 1 < rows.length; j++) for (let i = 0; i < (closed ? n : n - 1); i++) {
    const a = j * n + i, b = j * n + (i + 1) % n, c = a + n, d = b + n;
    index.push(a, c, b, b, c, d);
  }
  const g = new T.BufferGeometry();
  g.setIndex(index);
  g.setAttribute('position', new T.Float32BufferAttribute(position, 3));
  g.computeVertexNormals();
  return g;
}

// turn a surface inside out if most of it faces away from where it should
function facing(g, want) {
  const p = g.attributes.position, n = g.attributes.normal, at = new T.Vector3(), out = new T.Vector3();
  let sum = 0;
  for (let i = 0; i < p.count; i++) sum += out.fromBufferAttribute(n, i).dot(want(at.fromBufferAttribute(p, i)));
  if (sum < 0) {
    g.index.array.reverse();
    g.computeVertexNormals();
  }
  return g;
}

const span = (n, f) => Array.from({ length: n }, (_, i) => f(i / (n - 1)));
const round = (n, f) => Array.from({ length: n }, (_, i) => f(i / n * Math.PI * 2));
const forward = () => new T.Vector3(0, 0, -1);

function body() {
  const rows = span(44, t => round(72, a => {
    const y = .5 - 1.02 * t, hem = t ** 8 * (.009 * Math.sin(a * 5) + .005 * Math.sin(a * 13));
    const p = skin(a, y);
    p.y += hem;
    return p;
  }));
  const top = round(72, () => new T.Vector3(0, .505, .08));
  const under = round(72, () => new T.Vector3(0, -.47, .07)); // the hem turns up inside
  return facing(sheet([top, ...rows, under], true), p => new T.Vector3(p.x, 0, p.z - .07));
}

function sleeve(side) {
  const path = new T.CatmullRomCurve3([[.135, .385, .06], [.215, .29, .035], [.262, .05, 0], [.25, -.1, -.012],
    [.232, -.2, -.02]].map(([x, y, z]) => new T.Vector3(x * side, y, z)));
  const rows = span(30, t => {
    const at = path.getPoint(t), dir = path.getTangent(t);
    const u = new T.Vector3(1, 0, 0).addScaledVector(dir, -dir.x).normalize(), v = new T.Vector3().crossVectors(dir, u);
    const creases = .13 * Math.sin(t * 46) * Math.exp(-(((t - .52) / .13) ** 2)) + .06 * Math.sin(t * 23 + side);
    const r = (.044 + .018 * T.MathUtils.smoothstep(t, 0, .22) - .018 * t + .006 * T.MathUtils.smoothstep(t, .9, 1)) * (1 + creases);
    return round(18, a => at.clone().addScaledVector(u, Math.cos(a) * r).addScaledVector(v, Math.sin(a) * r * .7));
  });
  const end = path.getPoint(.9), cap = path.getPoint(.02);
  const g = sheet([round(18, () => cap), ...rows, round(18, () => end)], true); // cuff turns in: a dark mouth
  return facing(g, p => new T.Vector3(p.x - .24 * side, 0, p.z));
}

// a raised panel lying on the body between two heights and two angles
function panel(a0, a1, y0, y1, lift, point = 0) {
  const rows = span(8, t => span(10, s => {
    const y = y0 + (y1 - y0) * t - point * t * (1 - Math.abs(s - .5) * 2);
    const p = skin(a0 + (a1 - a0) * s, y);
    const edge = Math.min(1, Math.min(s, 1 - s, t, 1 - t) * 9);
    p.z -= lift * (.25 + .75 * edge);
    return p;
  }));
  return facing(sheet(rows), forward);
}

function collar(side) {
  const rows = span(10, t => {
    const y = .485 - .15 * t, x = side * (.028 + .085 * t), wide = .075 * Math.sin(Math.PI * (.2 + .72 * t));
    return span(6, s => {
      const px = x + side * wide * (s - .25), py = y - .02 * s;
      const [w] = profile(py), c = Math.min(1, Math.abs(px) / w) ** (1 / .7);
      const front = skin(-Math.acos(c * Math.sign(px)), py);
      return new T.Vector3(px, py, front.z - .012 - .014 * s);
    });
  });
  return facing(sheet(rows), forward);
}

function button(y) {
  const p = skin(-Math.PI / 2 - .12, y);
  const g = new T.CylinderGeometry(.015, .017, .01, 12);
  g.rotateX(-Math.PI / 2);
  g.translate(p.x, y, p.z - .012);
  return g;
}

export function oilskinGeometry() {
  const loop = new T.TorusGeometry(.024, .006, 6, 14);
  loop.translate(0, .522, .085);
  const parts = [body(), sleeve(1), sleeve(-1), collar(1), collar(-1), loop,
    panel(-1.2, -.62, -.17, -.225, .011, .025), panel(-2.52, -1.94, -.17, -.225, .011, .025),
    ...[.27, .12, -.03, -.18].map(button)];
  const flat = parts.map(g => {
    const out = g.index ? g.toNonIndexed() : g.clone();
    for (const key of Object.keys(out.attributes)) if (key !== 'position' && key !== 'normal') out.deleteAttribute(key);
    g.dispose();
    return out;
  });
  const merged = mergeGeometries(flat, false);
  flat.forEach(g => g.dispose());
  return merged;
}
