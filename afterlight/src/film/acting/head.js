// A better head on an MPFB body: assets/models/humans/head_<name>.glb hung on the head bone.
// Either authored in body space (feet at origin, +Z front) or with its origin at the head bone.
import * as T from 'three';
import { heads } from './heads.js';

const HIDE = /^(head_|eye|hair|brows|lashes|teeth|tongue)/i;

/** Drop the triangles of a skinned mesh that mostly follow the head or eyes. */
function behead(mesh) {
  const bones = mesh.skeleton.bones, g = mesh.geometry.clone(), joint = g.attributes.skinIndex, weight = g.attributes.skinWeight;
  const onHead = v => {
    let sum = 0;
    for (let k = 0; k < 4; k++) if (/^(head|eye_?[lr])$/i.test(bones[joint.getComponent(v, k)]?.name)) sum += weight.getComponent(v, k);
    return sum > .5;
  };
  const src = g.index.array, keep = [];
  for (let t = 0; t < src.length; t += 3) if (!(onHead(src[t]) && onHead(src[t + 1]) && onHead(src[t + 2]))) keep.push(src[t], src[t + 1], src[t + 2]);
  g.setIndex(keep);
  mesh.geometry = g;
}

/** Returns the new head's root, or null when this person keeps their own. */
export async function wearHead(name, model, load) {
  if (!heads.has(name)) return null;
  let gltf;
  try { gltf = await load(new URL(`../../../assets/models/humans/head_${name}.glb`, import.meta.url).href); }
  catch (error) { console.warn('Afterlight head missing', name, error); return null; }
  const {clone} = await import('three/addons/utils/SkeletonUtils.js');
  const head = clone(gltf.scene);
  const skinned = [];
  model.traverse((/** @type {any} */ o) => { if (o.isSkinnedMesh) skinned.push(o); });
  const bone = skinned[0]?.skeleton.bones.find(b => /^head$/i.test(b.name));
  if (!bone) return null;
  const own = skinned.filter(m => HIDE.test(m.name));
  own.forEach(m => { m.visible = false; });
  if (!own.some(m => /^head_/i.test(m.name))) {
    for (const m of skinned) if (/^skin_/.test(m.material.name)) behead(m);
  }
  const mesh = skinned[0], i = mesh.skeleton.bones.indexOf(bone);
  const toBone = new T.Matrix4().multiplyMatrices(mesh.skeleton.boneInverses[i], mesh.bindMatrix);
  head.updateMatrixWorld(true);
  if (new T.Box3().setFromObject(head).getCenter(new T.Vector3()).y < 1) { // origin already at the head bone
    const at = new T.Vector3().setFromMatrixPosition(toBone.clone().invert());
    toBone.multiply(new T.Matrix4().makeTranslation(at.x, at.y, at.z));
  }
  const holder = new T.Group();
  toBone.decompose(holder.position, holder.quaternion, holder.scale);
  holder.add(head);
  bone.add(holder);
  head.traverse((/** @type {any} */ o) => {
    if (!o.isMesh) return;
    o.castShadow = o.receiveShadow = true;
    o.frustumCulled = false;
    o.morphTargetInfluences?.fill(0); // some exports ship every morph at full weight
  });
  return head;
}
