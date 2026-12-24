// Voss's desk lamp: a curved shade of cased glass (green outside, white inside, a real lip between), on a
// brass stem with a pull chain. Uses materials the office already has: greenGlass, shadeLit, enamel, brass.
import * as T from 'three';

const PI = Math.PI;
const HALF = .17, WIDE = .086, HIGH = .082, WALL = .0055;

// the shade: u runs -1..1 along it, v 0..1 over it from the back lip to the front one
function skin(u, v, inset) {
  const end = Math.max(0, 1 - Math.abs(u) ** 5) ** .32, a = v * PI;
  const flare = 1 + .12 * Math.max(0, 1 - Math.sin(a) / .35);
  return new T.Vector3(u * (HALF - inset), Math.sin(a) ** .85 * (HIGH * (.3 + .7 * end) - inset) - .012 * (1 - end),
    -Math.cos(a) * (WIDE * (.45 + .55 * end) * flare - inset));
}

function sheet(u0, u1, nu, nv, inset, inward) {
  const g = new T.PlaneGeometry(1, 1, nu, nv), p = g.attributes.position, uv = g.attributes.uv;
  for (let j = 0, i = 0; j <= nv; j++) for (let k = 0; k <= nu; k++, i++) {
    const u = u0 + (u1 - u0) * k / nu, v = inward ? 1 - j / nv : j / nv;
    const at = skin(u, v, inset);
    p.setXYZ(i, at.x, at.y, at.z);
    uv.setXY(i, (u + 1) / 2, v);
  }
  g.computeVertexNormals();
  return g;
}

const strip = (from, to, n) => {
  const pos = [], uv = [];
  for (let i = 0; i < n; i++) {
    const a = from(i / n), b = from((i + 1) / n), c = to((i + 1) / n), d = to(i / n);
    for (const q of [a, b, c, a, c, d, a, c, b, a, d, c]) { pos.push(q.x, q.y, q.z); uv.push(0, 0); } // seen from either side
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
};

/** @param {any} batch the set's batch; @param {number[]} at the middle of the foot, on the desk */
export function deskLamp(batch, [x, desk, z]) {
  const shade = [x, desk + .34, z + .04];
  batch.add('greenGlass', sheet(-1, 1, 40, 18, 0), { p: shade, keepUV: true });
  // white inside, brightest where the bulb sits
  for (let i = 0; i < 10; i++) {
    const u0 = -1 + i * .2, mid = u0 + .1, k = .22 + .55 * Math.exp(-mid * mid * 3);
    batch.add('shadeLit', sheet(u0, u0 + .2, 4, 12, WALL, true), { p: shade, tint: new T.Color(k, k, k * 1.05) });
  }
  // the lip: the glass has a thickness
  for (const v of [0, 1]) batch.add('enamel', strip(t => skin(v ? t * 2 - 1 : 1 - t * 2, v, 0), t => skin(v ? t * 2 - 1 : 1 - t * 2, v, WALL), 36), { p: shade, tint: 0xe8f0d8 });
  for (const u of [-1, 1]) batch.add('enamel', strip(t => skin(u, u > 0 ? 1 - t : t, 0), t => skin(u, u > 0 ? 1 - t : t, WALL), 18), { p: shade, tint: 0xe8f0d8 });
  batch.add('shadeLit', new T.CapsuleGeometry(.014, .07, 3, 10).rotateZ(PI / 2), { p: [x, desk + .362, z + .04], tint: new T.Color(2.6, 2.4, 2.2) });

  // brass: a stepped foot, a turned column, and the yoke that carries the shade by its two ends
  const turn = points => new T.LatheGeometry(points.map(([r, y]) => new T.Vector2(r, y)), 32);
  batch.add('brass', turn([[0, 0], [.108, 0], [.114, .005], [.112, .012], [.1, .016], [.096, .024], [.07, .03], [.03, .036], [.022, .048], [0, .05]]), { p: [x, desk, z] });
  batch.add('brass', turn([[.019, .045], [.013, .06], [.009, .07], [.009, .2], [.015, .206], [.015, .216], [.009, .222], [.009, .27], [.014, .278], [0, .286]]), { p: [x, desk, z] });
  const bar = (points, r, seg = 24) => new T.TubeGeometry(new T.CatmullRomCurve3(points.map(q => new T.Vector3(...q))), seg, r, 8);
  for (const s of [-1, 1]) {
    batch.add('brass', bar([[x, desk + .27, z], [x + s * .07, desk + .285, z - .012], [x + s * .15, desk + .29, z + .002], [x + s * .178, desk + .315, z + .03], [x + s * .176, desk + .338, z + .04]], .0055), {});
    batch.add('brass', new T.SphereGeometry(.012, 14, 10), { p: [x + s * .176, desk + .338, z + .04] });
    batch.add('brass', new T.CylinderGeometry(.007, .007, .016, 10).rotateZ(PI / 2), { p: [x + s * .188, desk + .338, z + .04] });
  }
  batch.add('brass', new T.CylinderGeometry(.012, .016, .03, 14), { p: [x, desk + .405, z + .04] });
  batch.add('brass', new T.SphereGeometry(.009, 12, 8), { p: [x, desk + .428, z + .04] });
  // the pull chain, bead by bead, with its little bell
  for (let i = 0; i < 15; i++) batch.add('brass', new T.SphereGeometry(.0026, 6, 4), { p: [x + .082 + .0012 * Math.sin(i * .7), desk + .344 - i * .0062, z + .088 + i * .0004] });
  batch.add('brass', turn([[0, .022], [.003, .02], [.008, .004], [.007, 0], [0, 0]]), { p: [x + .082, desk + .23, z + .094] });
}
