// People going up the stairs, far off: the cast's silhouette bodies with bundles and cases.
// The shared people kit replaces them (createPerson 'townsfolk_n' at lod 'far', same path()).
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createActor } from '../cast.js';

// A thin mattress rolled up and tied: the spiral shows at the ends, two cords bite into it, striped ticking.
function mattress() {
  const parts = [];
  const add = (g, tone) => {
    const flat = g.index ? g.toNonIndexed() : g;
    const p = flat.attributes.position, color = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) color.set(typeof tone === 'function' ? tone(p.getX(i), p.getY(i), p.getZ(i)) : tone, i * 3);
    flat.setAttribute('color', new T.BufferAttribute(color, 3));
    parts.push(flat);
  };
  // the roll, pinched where it is tied, its ticking stripes running round it
  const body = new T.CylinderGeometry(.115, .115, .6, 18, 30, true).rotateZ(Math.PI / 2);
  const p = body.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), pinch = 1 - .17 * Math.exp(-(((Math.abs(x) - .17) / .025) ** 2));
    const lump = 1 + .05 * Math.sin(x * 37 + p.getY(i) * 41) * Math.sin(p.getZ(i) * 29);
    p.setXYZ(i, x, p.getY(i) * pinch * lump, p.getZ(i) * pinch * lump * .92);
  }
  body.computeVertexNormals();
  add(body, (x, y, z) => (Math.floor((Math.atan2(y, z) + 3.15) * 3.4) % 2 ? [1.1, 1.05, .95] : [.55, .58, .66]));
  for (const s of [-1, 1]) {
    for (let k = 0; k < 3; k++) add(new T.TorusGeometry(.032 + k * .032, .017, 6, 18).rotateY(Math.PI / 2).translate(s * (.3 - k * .004), 0, 0), k % 2 ? [.9, .86, .78] : [.6, .6, .62]);
    add(new T.TorusGeometry(.1, .008, 5, 22).rotateY(Math.PI / 2).translate(s * .17, 0, 0), [.2, .15, .1]);
  }
  return mergeGeometries(parts);
}

export async function createCrowd(kit, group, { count, models, path, shade = 1 }) {
  const people = [];
  const cloth = kit.pbr('bundle', 'hessian_230', .4, { color: 0x6a5c4a, roughness: 1 });
  const roll = kit.own(mattress());
  for (let i = 0; i < count; i++) {
    try {
      const actor = await createActor(['spare', 'sil', 'ines', 'teo', 'mara', 'oda'][i % 6], { silhouette: true });
      const root = new T.Group();
      root.name = 'crowd';
      root.add(actor.root);
      actor.place(new T.Vector3(), 0);
      actor.update(.001, { still: true });
      if (shade !== 1) actor.root.traverse(o => { if (o.isMesh) for (const m of [o.material].flat()) m.color?.multiplyScalar(shade); });
      const small = i % 5 === 3;
      root.scale.setScalar(small ? .66 : .96 + (i % 3) * .03);
      if (i % 3 === 0) {
        const load = new T.Mesh(roll, cloth);
        load.position.set(0, 1.5, -.16);
        root.add(load);
      } else if (i % 3 === 1 && models.vintage_suitcase) {
        const bag = models.vintage_suitcase.clone();
        bag.position.set(.34, .5, 0);
        bag.rotation.y = Math.PI / 2;
        bag.scale.setScalar(.34);
        root.add(bag);
      }
      root.traverse(o => { o.raycast = () => {}; });
      group.add(root);
      people.push({ root, actor, i });
    } catch (error) {
      console.warn('Afterlight crowd figure', error);
    }
  }
  return {
    update(t) {
      for (const { root, i } of people) {
        const [x, y, z, turn] = path(i, t);
        // a plod: up and down once a step, leaning into the climb
        root.position.set(x, y + Math.abs(Math.sin(t * 4.2 + i * 2)) * .03, z);
        root.rotation.set(.09, turn, Math.sin(t * 4.2 + i * 2) * .025, 'YXZ');
      }
    },
  };
}
