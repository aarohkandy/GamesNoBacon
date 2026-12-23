// People going up the stairs, far off: the cast's silhouette bodies with bundles and cases.
// The shared people kit replaces them (createPerson 'townsfolk_n' at lod 'far', same path()).
import * as T from 'three';
import { createActor } from '../cast.js';

export async function createCrowd(kit, group, { count, models, path }) {
  const people = [];
  const cloth = kit.pbr('bundle', 'hessian_230', .4, { color: 0x6a5c4a, roughness: 1 });
  const roll = kit.own(new T.CapsuleGeometry(.17, .42, 4, 12).rotateZ(Math.PI / 2));
  roll.setAttribute('color', new T.BufferAttribute(new Float32Array(roll.attributes.position.count * 3).fill(1), 3));
  for (let i = 0; i < count; i++) {
    try {
      const actor = await createActor(['spare', 'sil', 'ines', 'teo', 'mara', 'oda'][i % 6], { silhouette: true });
      const root = new T.Group();
      root.name = 'crowd';
      root.add(actor.root);
      actor.place(new T.Vector3(), 0);
      actor.update(.001, { still: true });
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
