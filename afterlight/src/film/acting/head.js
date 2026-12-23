// A better head on an MPFB body (kit/humans path A, ported from kit/humans/face-a/page.js assemble()).
// Files in assets/models/humans/: head_<name>.glb with its own spine_03>neck_01>head>jaw,eye_L,eye_R in body space,
// head_<name>_{face,head}_{spec.jpg,height.png}, and the groom hair_<name>.glb with its *_aux.png.
import * as T from 'three';
import { heads } from './heads.js';

const OLD = /^(head_|eye_[LR]_mesh|hair|brows|lashes|teeth|tongue)/;
const textures = new T.TextureLoader(), maps = new Map();
const map = url => maps.get(url) ?? maps.set(url, textures.loadAsync(url)
  .then(t => { t.flipY = false; t.anisotropy = 8; return t; }, () => null)).get(url); // a missing map only costs detail

/** Drop the triangles of the old body skin that follow the neck, head or eyes. Hands stay. */
function behead(mesh) {
  const bones = mesh.skeleton.bones, g = mesh.geometry.clone(), joint = g.attributes.skinIndex, weight = g.attributes.skinWeight;
  const above = v => {
    let sum = 0;
    for (let k = 0; k < 4; k++) if (/^(neck_01|head|eye_?[lr])$/i.test(bones[joint.getComponent(v, k)]?.name)) sum += weight.getComponent(v, k);
    return sum > .5;
  };
  const src = g.index.array, keep = [];
  for (let t = 0; t < src.length; t += 3) if (!(above(src[t]) && above(src[t + 1]) && above(src[t + 2]))) keep.push(src[t], src[t + 1], src[t + 2]);
  g.setIndex(keep);
  mesh.geometry = g;
}

/**
 * Put the new head on a freshly cloned, unposed body, before anything else touches its meshes.
 * Returns {hair} (the groom's URL, where skin.js finds its maps), or null when this person keeps their own.
 */
export async function wearHead(name, model, load) {
  if (!heads.has(name)) return null;
  const at = file => new URL(`../../../assets/models/humans/${file}`, import.meta.url).href;
  const hair = at(`hair_${name}.glb`);
  const [headFile, groomFile] = await Promise.all([load(at(`head_${name}.glb`)), load(hair).catch(() => null)])
    .catch(error => { console.warn('Afterlight head missing', name, error); return []; });
  if (!headFile) return null;
  const {clone} = await import('three/addons/utils/SkeletonUtils.js');
  const head = clone(headFile.scene);
  const meshes = /** @type {any[]} */ (head.getObjectsByProperty('isMesh', true));
  for (const mesh of meshes) {
    const m = mesh.material, part = m.name.match(/^skin_\w+?_(face|head)$/)?.[1];
    if (part) { // the material is shared between clones; this runs the same every time
      m.userData = {specMap:await map(at(`head_${name}_${part}_spec.jpg`)),
        heightMap:await map(at(`head_${name}_${part}_height.png`)), heightDepth:.0016};
      m.roughness = .68;
      m.name = 'skin_' + part;
    }
    m.name = m.name.replace(/^(brows|lashes)_/, 'my$1_'); // its own ribbons: skin.js must not regrow them
  }

  model.updateMatrixWorld(true);
  head.updateMatrixWorld(true);
  for (const o of model.getObjectsByProperty('isMesh', true)) {
    if (OLD.test(o.name) || /^(hair|brows|lashes|eyes|teeth|tongue)_/.test(o.material.name)) o.removeFromParent();
    else if (/^skin_/.test(o.material.name)) behead(o);
  }
  // the eye bones move to this head's eyeballs, or the eyes would turn about the wrong centre
  for (const side of ['eye_L', 'eye_R']) {
    const to = head.getObjectByName(side), bone = model.getObjectByName(side);
    if (!to || !bone) continue;
    bone.position.copy(bone.parent.worldToLocal(to.getWorldPosition(new T.Vector3())));
    bone.updateMatrixWorld(true);
  }
  const top = model.getObjectByName('head'), jaw = head.getObjectByName('jaw');
  if (jaw) top.attach(jaw);
  for (const mesh of meshes) {
    if (mesh.name === 'hair' && groomFile) continue; // export-time cards, only a fallback without a groom
    const bones = mesh.skeleton.bones.map(b => model.getObjectByName(b.name) ?? b);
    model.add(mesh);
    mesh.bind(new T.Skeleton(bones), mesh.bindMatrix);
  }
  if (groomFile) {
    const groom = groomFile.scene.clone();
    groom.position.set(0, 1.5963, .0557);
    model.add(groom);
    model.updateMatrixWorld(true);
    top.attach(groom);
  }
  return {hair};
}

/** After skin.js: the mouth falls to black, only the front upper teeth catch a soft hint. */
export function finishTeeth(model) {
  model.traverse((/** @type {any} */ o) => {
    if (!o.isMesh || !/^teeth_/.test(o.material.name)) return;
    const g = o.geometry = o.geometry.clone(), p = g.attributes.position;
    const box = new T.Box3().setFromBufferAttribute(p), mid = (box.min.y + box.max.y) / 2, colour = [];
    for (let i = 0; i < p.count; i++) {
      const k = (p.getY(i) > mid ? .75 : .2) * (.06 + .94 * T.MathUtils.smoothstep(p.getZ(i), box.max.z - .022, box.max.z));
      colour.push(k, k * .96, k * .9);
    }
    g.setAttribute('color', new T.Float32BufferAttribute(colour, 3));
    Object.assign(o.material, {vertexColors:true, roughness:.4, envMapIntensity:.15, needsUpdate:true});
    o.material.color.setScalar(1);
  });
}
