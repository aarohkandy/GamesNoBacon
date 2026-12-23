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

/** A person's head, groom and far groom. lite (1 MB, 16k triangles) is for someone far off, never in a dialogue shot. */
const files = (name, lite) => lite ? [`head_${name}_lite.glb`, `hair_${name}_far.glb`]
  : [`head_${name}.glb`, `hair_${name}.glb`, `hair_${name}_far.glb`];

/** Addresses of those files, so they can be fetched ahead of a scene. */
export const headFiles = (name, lite = false) => heads.has(name)
  ? files(name, lite).map(file => new URL(`../../../assets/models/humans/${file}`, import.meta.url).href) : [];

/**
 * Put the new head on a freshly cloned, unposed body, before anything else touches its meshes.
 * Returns {hair} (the groom's URL, where skin.js finds its maps), or null when this person keeps their own.
 */
export async function wearHead(name, model, load, lite = false) {
  if (!heads.has(name)) return null;
  const at = file => new URL(`../../../assets/models/humans/${file}`, import.meta.url).href;
  const hair = at(`hair_${name}.glb`);
  const [headFile, groomFile, farFile] = await Promise.all(files(name, lite).map(
    (file, i) => i ? load(at(file)).catch(() => null) : load(at(file))))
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

  // every head is authored on sil's skeleton: carry it up or down to this body's head bone
  model.updateMatrixWorld(true);
  const top = model.getObjectByName('head');
  const d = top.getWorldPosition(new T.Vector3()).sub(new T.Vector3(0, 1.5984, .0494));
  head.position.add(d); // moves its eye and jaw bones; the meshes get the same shift when bound
  head.updateMatrixWorld(true);
  const shift = new T.Matrix4().makeTranslation(d.x, d.y, d.z);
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
  const jaw = head.getObjectByName('jaw');
  if (jaw) top.attach(jaw);
  // the headscarf covers the ear, and the pencil tucked behind it showed through as a red dot
  if (meshes.some(mesh => mesh.name === 'headscarf')) model.traverse(o => { if (/^pencil_/.test(o.name)) o.visible = false; });
  for (const mesh of meshes) {
    if (mesh.name === 'hair' && groomFile) continue; // export-time cards, only a fallback without a groom
    const bones = mesh.skeleton.bones.map(b => model.getObjectByName(b.name) ?? b);
    model.add(mesh);
    mesh.bind(new T.Skeleton(bones), shift.clone().multiply(mesh.bindMatrix));
  }
  if (groomFile) {
    // three swaps the levels itself at render. 6 m: past every dialogue shot (two-shots 2.9 m, wides about 5 m),
    // because the light groom shows its faults close (wiry ends, a notch in the hairline)
    const groom = new T.LOD();
    groom.addLevel(groomFile.scene.clone(), 0);
    if (farFile) groom.addLevel(farFile.scene.clone(), 6);
    groom.position.set(0, 1.5963, .0557).add(d);
    model.add(groom);
    model.updateMatrixWorld(true);
    top.attach(groom);
    const cap = model.getObjectByName('headscarf');
    if (cap) tuck(groom, cap);
  }
  return {hair};
}

/** Grey strands poked through the headscarf: draw every one that the cloth covers in under it. */
function tuck(groom, cap) {
  cap.updateWorldMatrix(true, false);
  const points = Array.from({length:cap.geometry.attributes.position.count},
    (_, i) => cap.getVertexPosition(i, new T.Vector3()).applyMatrix4(cap.matrixWorld));
  // the cloth as one radius per direction from the middle of the skull, five degrees to a cell
  const centre = new T.Box3().setFromPoints(points).getCenter(new T.Vector3());
  const COLS = 72, ROWS = 36, radius = new Float32Array(COLS * ROWS), p = new T.Vector3();
  const cell = v => {
    const col = Math.floor((Math.atan2(v.x, v.z) / (2 * Math.PI) + .5) * COLS) % COLS;
    return [col, Math.min(ROWS - 1, Math.floor(Math.acos(T.MathUtils.clamp(v.y / (v.length() || 1), -1, 1)) / Math.PI * ROWS))];
  };
  for (const point of points) {
    p.copy(point).sub(centre);
    const [c, r] = cell(p), k = r * COLS + c;
    radius[k] = radius[k] ? Math.min(radius[k], p.length()) : p.length();
  }
  const inside = v => { // the cloth's radius that way, or 0 where the head is bare
    const [c, r] = cell(v);
    let least = 0, covered = 0;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      const found = radius[T.MathUtils.clamp(r + j, 0, ROWS - 1) * COLS + (c + i + COLS) % COLS];
      if (!found) continue;
      covered++;
      least = least ? Math.min(least, found) : found;
    }
    return covered >= 4 ? least : 0;
  };
  groom.traverse((/** @type {any} */ o) => {
    if (!o.isMesh) return;
    o.updateWorldMatrix(true, false);
    const from = o.geometry.attributes.position, back = o.matrixWorld.clone().invert(), out = new Float32Array(from.count * 3);
    for (let i = 0; i < from.count; i++) {
      p.fromBufferAttribute(from, i).applyMatrix4(o.matrixWorld).sub(centre);
      const limit = inside(p);
      if (limit && p.length() > limit - .005) p.setLength(limit - .005);
      p.add(centre).applyMatrix4(back).toArray(out, i * 3);
    }
    o.geometry = o.geometry.clone();
    o.geometry.setAttribute('position', new T.BufferAttribute(out, 3));
    o.geometry.computeBoundingSphere();
  });
}

/** After skin.js: dim inside the mouth, the front upper teeth read, the tongue a dull red. */
export function finishTeeth(model) {
  model.traverse((/** @type {any} */ o) => {
    if (!o.isMesh) return;
    if (/^tongue_/.test(o.material.name)) { o.material.color.setRGB(.11, .035, .033); o.material.roughness = .55; }
    if (/^headscarf_/.test(o.material.name)) o.material.normalScale.setScalar(2); // folds and weave vanish in the soft face light
    // the lining behind the lips picks up the cool fill and reads blue: dark red-brown, no shine (once per material)
    if (/^mouth_/.test(o.material.name) && !o.material.userData.dim) {
      o.material.userData.dim = true;
      o.material.color.multiply(new T.Color(.8, .45, .4));
      Object.assign(o.material, {roughness:.9, envMapIntensity:.03});
      if ('specularIntensity' in o.material) o.material.specularIntensity = 0;
    }
    if (!/^teeth_/.test(o.material.name)) return;
    const g = o.geometry = o.geometry.clone(), p = g.attributes.position;
    const box = new T.Box3().setFromBufferAttribute(p), mid = (box.min.y + box.max.y) / 2, colour = [];
    const centre = (box.min.x + box.max.x) / 2, half = (box.max.x - box.min.x) / 2;
    for (let i = 0; i < p.count; i++) {
      const k = (p.getY(i) > mid ? 1 : .35) * (.06 + .94 * T.MathUtils.smoothstep(p.getZ(i), box.max.z - .022, box.max.z));
      // never paper white: dimmed, warm, and falling off into the mouth corners
      const lit = .5 * k * (1 - .75 * T.MathUtils.smoothstep(Math.abs(p.getX(i) - centre) / half, .3, .7));
      colour.push(lit, lit * .94, lit * .84);
    }
    g.setAttribute('color', new T.Float32BufferAttribute(colour, 3));
    Object.assign(o.material, {vertexColors:true, roughness:.4, envMapIntensity:.15, needsUpdate:true});
    o.material.color.setScalar(1);
  });
}
