// Your own hand in the picture: her right hand and sleeve, cut from the shared person, reaching to
// the thing from the lower right. Fingers close as `curl` goes to 1. Mara's, or her mother's with the
// red pencil in its fingers when the lantern puts you inside her.
import * as T from 'three';
import { grip, redPencil } from './signs.js';

let ready = null;
const people = () => ready ??= (async () => {
  const kit = await import('../../../../kit/people/people.js');
  return kit;
})();
const KEEP = /^Bip01 R (Forearm|Hand|Finger)/;

export async function createHand(renderer, who = 'mara') {
  const kit = await people();
  kit.setRenderer(renderer);
  await kit.preload([who], {lod:'near'});
  const person = kit.createPerson(who, {lod:'near'});
  const root = person.root, owned = [];
  root.name = 'hand';
  for (const mesh of [...person.meshes]) {
    const {geometry, skeleton} = mesh;
    const index = geometry.index, skin = geometry.attributes.skinIndex, weight = geometry.attributes.skinWeight;
    if (!index || !skin) { mesh.visible = false; continue; }
    const kept = skeleton.bones.map(b => KEEP.test(b.userData.name ?? b.name.replaceAll('_', ' ')));
    const mine = i => {
      let sum = 0;
      for (let k = 0; k < 4; k++) if (kept[skin.getComponent(i, k)]) sum += weight.getComponent(i, k);
      return sum > .5;
    };
    const faces = [];
    for (let i = 0; i < index.count; i += 3) {
      const a = index.getX(i), b = index.getX(i + 1), c = index.getX(i + 2);
      if (mine(a) && mine(b) && mine(c)) faces.push(a, b, c);
    }
    if (!faces.length) { mesh.removeFromParent(); continue; }
    const cut = geometry.clone();
    cut.setIndex(faces);
    cut.clearGroups();
    mesh.geometry = cut;
    mesh.frustumCulled = false;
    mesh.castShadow = false;
    // a little of its own colour, so it never goes black where the scene's lamps do not reach
    const source = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
    const material = source.clone();
    material.onBeforeCompile = source.onBeforeCompile;
    material.customProgramCacheKey = source.customProgramCacheKey;
    if (material.emissive) { material.emissive.set(0xffffff); material.emissiveMap = material.map; material.emissiveIntensity = .06; }
    mesh.material = material;
    owned.push(cut, material);
  }
  root.updateMatrixWorld(true);
  const bone = name => person.bones['Bip01 R ' + name];
  const at = name => bone(name).getWorldPosition(new T.Vector3());
  const wrist = at('Hand'), middle = at('Finger2');
  const forward = middle.clone().sub(wrist).normalize();
  const across = at('Finger1').sub(at('Finger4')).addScaledVector(forward, -at('Finger1').sub(at('Finger4')).dot(forward)).normalize();
  const back = new T.Vector3().crossVectors(forward, across);
  const rest = new T.Matrix4().makeBasis(across, back, forward).invert();
  const tip = wrist.clone().addScaledVector(forward, middle.distanceTo(wrist) * 1.7);
  const fingers = [];
  for (const [n, amount] of [['0', .25], ['01', .45], ['02', .5], ['1', .95], ['11', 1.1], ['12', .9], ['2', 1.05], ['21', 1.2], ['22', .9],
    ['3', 1.1], ['31', 1.2], ['32', .9], ['4', 1.15], ['41', 1.2], ['42', .9]]) {
    const b = bone('Finger' + n);
    if (!b) continue;
    const axis = across.clone().applyQuaternion(b.getWorldQuaternion(new T.Quaternion()).invert()).normalize();
    fingers.push({b, axis, amount, rest:b.quaternion.clone()});
  }
  if (who === 'oda') {
    const short = {};
    for (const [name, b] of Object.entries(person.bones)) if (name.startsWith('Bip01 R ')) short[name.slice(8)] = b;
    grip(redPencil(o => (owned.push(o), o)), short);
  }
  const q = new T.Quaternion(), m = new T.Matrix4(), f = new T.Vector3(), u = new T.Vector3(), s = new T.Vector3(), v = new T.Vector3();
  root.visible = false;
  return {
    root,
    /** Reach to `point` as seen by `camera`; twist turns the wrist (radians). */
    pose(camera, point, curl = 0, twist = 0) {
      const right = s.setFromMatrixColumn(camera.matrixWorld, 0), up = u.setFromMatrixColumn(camera.matrixWorld, 1);
      const out = v.setFromMatrixColumn(camera.matrixWorld, 2); // toward the eye
      const forward2 = f.copy(out).multiplyScalar(-.55).addScaledVector(up, .62).addScaledVector(right, -.55).normalize();
      const back2 = out.multiplyScalar(.75).addScaledVector(up, .25).addScaledVector(right, .6);
      back2.addScaledVector(forward2, -back2.dot(forward2)).normalize();
      back2.applyAxisAngle(forward2, twist);
      const across2 = new T.Vector3().crossVectors(back2, forward2);
      q.setFromRotationMatrix(m.makeBasis(across2, back2, forward2).multiply(rest));
      root.quaternion.copy(q);
      root.position.copy(point).sub(v.copy(tip).applyQuaternion(q));
      for (const x of fingers) x.b.quaternion.copy(x.rest).multiply(q.setFromAxisAngle(x.axis, x.amount * (.25 + .75 * curl)));
      root.updateMatrixWorld(true);
    },
    dispose() { root.removeFromParent(); owned.forEach(o => o.dispose()); person.dispose(); },
  };
}

/**
 * A gloved right hand as still geometry: wrist at the origin, fingers up +y, palm toward +z, at its
 * real size. Cut from a person, so it is a hand and not a mitten.
 */
export async function gloveGeometry(renderer) {
  const kit = await people();
  kit.setRenderer(renderer);
  await kit.preload(['townsfolk_3'], {lod:'near'});
  const person = kit.createPerson('townsfolk_3', {lod:'near'});
  person.root.updateMatrixWorld(true);
  const bone = name => person.bones['Bip01 R ' + name].getWorldPosition(new T.Vector3());
  const wrist = bone('Hand'), forward = bone('Finger2').sub(wrist).normalize();
  const across = bone('Finger1').sub(bone('Finger4'));
  across.addScaledVector(forward, -across.dot(forward)).normalize();
  const back = new T.Vector3().crossVectors(forward, across);
  const palm = back.clone().negate(), right = new T.Vector3().crossVectors(forward, palm);
  const upright = new T.Matrix4().makeBasis(right, forward, palm).invert();
  const at = [], v = new T.Vector3();
  for (const mesh of person.meshes) {
    const {index, attributes:{position, skinIndex, skinWeight}} = mesh.geometry;
    if (!index || !skinIndex) continue;
    const kept = mesh.skeleton.bones.map(b => /^Bip01 R (Hand|Finger)/.test(b.userData.name ?? b.name.replaceAll('_', ' ')));
    const mine = i => {
      let sum = 0;
      for (let k = 0; k < 4; k++) if (kept[skinIndex.getComponent(i, k)]) sum += skinWeight.getComponent(i, k);
      return sum > .35;
    };
    for (let i = 0; i < index.count; i += 3) {
      const tri = [index.getX(i), index.getX(i + 1), index.getX(i + 2)];
      if (!tri.every(mine)) continue;
      for (const n of tri) {
        mesh.applyBoneTransform(n, v.fromBufferAttribute(position, n));
        v.applyMatrix4(mesh.matrixWorld).sub(wrist).applyMatrix4(upright);
        at.push(v.x, v.y, v.z);
      }
    }
  }
  person.dispose();
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(at, 3));
  geometry.computeVertexNormals();
  return geometry;
}
