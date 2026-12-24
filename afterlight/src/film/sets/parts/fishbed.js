// Silver fish on broken ice: two instanced draws for every tray in the market.
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng } from '../lib.js';

/** trays: [{matrix, w, d, fish}] with the tray's ice top at y = 0 in its own frame. */
export function createFishBeds(kit, group, trays) {
  const r = rng(43);
  const ice = kit.own(new T.MeshStandardMaterial({ color: 0xbccbd2, roughness: .4, metalness: 0, flatShading: true }));
  const silver = kit.own(new T.MeshStandardMaterial({ color: 0xaebcc2, roughness: .15, metalness: .62 }));
  // a flat ellipsoid, darker along the back, with a forked tail
  const body = new T.SphereGeometry(1, 14, 10).scale(.13, .019, .036).toNonIndexed();
  const tail = new T.BufferGeometry();
  tail.setAttribute('position', new T.Float32BufferAttribute([-.115, 0, 0, -.175, .002, -.035, -.15, .002, 0, -.115, 0, 0, -.15, .002, 0, -.175, .002, .035], 3));
  tail.computeVertexNormals();
  tail.setAttribute('uv', new T.Float32BufferAttribute(new Array(12).fill(0), 2));
  const shape = kit.own(mergeGeometries([body, tail]));
  const place = shape.attributes.position;
  const shade = new Float32Array(place.count * 3);
  for (let i = 0; i < place.count; i++) {
    const back = place.getZ(i) < -.008 ? .42 : place.getZ(i) < .006 ? .85 : 1;
    shade.set([back * .95, back, back * 1.02], i * 3);
  }
  shape.setAttribute('color', new T.BufferAttribute(shade, 3));
  silver.vertexColors = true;
  silver.side = T.DoubleSide;

  const lumps = trays.reduce((n, t) => n + Math.round(t.w * t.d * 190), 0);
  const count = trays.reduce((n, t) => n + t.fish, 0);
  const icing = new T.InstancedMesh(kit.own(new T.IcosahedronGeometry(1, 0)), ice, lumps);
  const catchOf = new T.InstancedMesh(shape, silver, count);
  const m = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler(), s = new T.Vector3(), p = new T.Vector3();
  const tone = new T.Color();
  let i = 0, f = 0;
  for (const tray of trays) {
    const n = Math.round(tray.w * tray.d * 190);
    for (let k = 0; k < n; k++) {
      p.set((r() - .5) * tray.w, -.02 + r() * .018, (r() - .5) * tray.d);
      const size = .022 + r() * .024;
      m.compose(p, q.setFromEuler(e.set(r() * 3, r() * 3, r() * 3)), s.set(size, size * .6, size)).premultiply(tray.matrix);
      icing.setMatrixAt(i++, m);
    }
    // laid head to tail in two rows, the way a fishwife sets them out
    const rows = tray.d > .5 ? 3 : 2, each = Math.ceil(tray.fish / rows);
    for (let k = 0; k < tray.fish; k++) {
      const row = Math.floor(k / each), col = k % each;
      const size = .85 + r() * .4;
      p.set((col + .5 + (r() - .5) * .35) / each * (tray.w - .08) - (tray.w - .08) / 2, .02 + r() * .012 + (col % 2) * .006, (row + .5) / rows * (tray.d - .06) - (tray.d - .06) / 2 + (r() - .5) * .03);
      m.compose(p, q.setFromEuler(e.set((r() - .5) * .5, Math.PI / 2 + (row % 2) * Math.PI + (r() - .5) * .45, (r() - .5) * .14)), s.setScalar(size)).premultiply(tray.matrix);
      catchOf.setMatrixAt(f, m);
      catchOf.setColorAt(f++, tone.setScalar(.7 + r() * .45));
    }
  }
  for (const o of [icing, catchOf]) {
    o.receiveShadow = true;
    o.raycast = () => {};
    o.frustumCulled = false;
    group.add(o);
  }
}
