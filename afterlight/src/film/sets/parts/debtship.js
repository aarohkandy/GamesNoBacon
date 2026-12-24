// Off Dock Nine: the debt ship is a black wall of riveted iron with one sodium-lit hatch at the
// waterline, and the unpaid notices floating under it. Everything but the lamp is hidden until
// a scene plays there; the lamp stays in the scene at zero so no shader is rebuilt mid-play.
import * as T from 'three';
import * as L from '../lib.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const Z = -9;

export function debtShip(kit, parent, water, r) {
  const ship = new T.Group();
  ship.name = 'debt ship';
  ship.visible = false;
  const plate = kit.pbr('debtPlate', 'rusty_painted_metal', 2.6, { color: 0x2a2624, roughness: .5, metalness: .4 });
  const inside = kit.basic('hatchGlow', { color: new T.Color(0xff8a20).multiplyScalar(2.2) });
  const batch = L.createBatch(kit);
  // strakes of plate, each lapped a little proud of the one below, with a ragged run of rivets
  for (let i = 0; i < 9; i++) {
    const y = water - .5 + i * 1.45 + .72, z = Z - 1 + (i % 2) * .05;
    for (const [x0, x1] of i < 2 ? [[-15, -.55], [.95, 15]] : [[-15, 15]]) {
      batch.add(plate, L.box(x1 - x0, 1.47, 2), { p: [(x0 + x1) / 2, y, z], tint: i < 1 ? 0x6a5a48 : i % 3 ? 0xffffff : 0xc4bcb4 });
    }
  }
  const rivet = new T.SphereGeometry(.035, 6, 4);
  for (let i = 0; i < 9; i++) for (let x = -10; x < 10; x += .24) {
    const y = water - .5 + i * 1.45 + .09;
    if (!(y < 1.75 && x > -.65 && x < 1.05)) batch.add('iron', rivet, { p: [x + r() * .02, y, Z + (i % 2) * .05 + .01] });
  }
  for (let x = -10; x <= 10; x += 2.6) for (let y = water + .1; y < 9; y += .24) {
    if (!(y < 1.9 && x > -.8 && x < 1.2)) batch.add('iron', rivet, { p: [x + .08, y, Z + .08] });
  }
  // the hatch: a frame, the glow behind, and the shape of whoever takes the tins
  const hx = .2, hy = water + .2;
  batch.add(inside, new T.PlaneGeometry(1.5, 1.9), { p: [hx, hy + .95, Z - .5], keepUV: true });
  for (const [w, h, x, y] of [[1.74, .14, 0, 1.97], [1.74, .14, 0, -.05], [.14, 2.0, -.8, .95], [.14, 2.0, .8, .95]]) {
    batch.add('iron', new RoundedBoxGeometry(w, h, .24, 2, .03), { p: [hx + x, hy + y, Z + .06] });
  }
  batch.add('tar', new T.SphereGeometry(.15, 14, 10), { p: [hx - .12, hy + 1.33, Z - .3] });
  batch.add('tar', new T.CapsuleGeometry(.26, .6, 4, 12), { p: [hx - .12, hy + .7, Z - .3], s: [1.15, 1, .6] });
  batch.add('tar', L.tube([[hx, hy + .95, Z - .3], [hx + .3, hy + .82, Z - .05], [hx + .52, hy + .9, Z + .25]], .055, 12), {});
  // an open plate door swung out to starboard
  batch.add(plate, L.box(.09, 1.9, 1.4), { p: [hx + 1.02, hy + .95, Z + .7], r: [0, .25, 0] });
  batch.build(ship, { shadows: false });

  // thirty white envelopes turning on the water
  const paper = kit.own(new T.MeshStandardMaterial({ color: 0xe8e2d2, roughness: .55, side: T.DoubleSide }));
  const letters = new T.InstancedMesh(kit.own(new T.PlaneGeometry(.26, .17).rotateX(-Math.PI / 2)), paper, 30);
  const where = Array.from({ length: 30 }, () => [(r() - .5) * 7, Z + 1.2 + r() * r() * 7.5, r() * 6, r() * 6]);
  const m = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler(), at = L.V(), one = L.V(1, 1, 1);
  const turn = t => {
    where.forEach(([x, z, a, p], i) => letters.setMatrixAt(i, m.compose(at.set(x + .12 * Math.sin(t * .11 + p), water + .03 + .015 * Math.sin(t * 1.3 + p), z),
      q.setFromEuler(e.set(.05 * Math.sin(t + p), a + t * .05 * (i % 2 ? 1 : -1), 0)), one)));
    letters.instanceMatrix.needsUpdate = true;
  };
  turn(0);
  letters.frustumCulled = false;
  letters.raycast = () => {};
  ship.add(letters);

  const lamp = new T.PointLight(0xff8a20, 0, 26, 2);
  lamp.position.set(hx, hy + 1.2, Z + .45);
  parent.add(ship, lamp);

  return {
    ship, lamp,
    tick(t) {
      if (!ship.visible) return;
      turn(t);
      // the hatch lamp swings on its hook
      lamp.position.x = hx + .3 * Math.sin(t * 1.1);
      lamp.intensity = 38 * (1 + .05 * Math.sin(t * 8.3));
    },
    show(yes) {
      ship.visible = yes;
      if (!yes) lamp.intensity = 0;
    },
  };
}
