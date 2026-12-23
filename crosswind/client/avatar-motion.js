// @ts-nocheck
// Retargeting of captured clips onto the human skeleton, copied from the shared
// kit/motion/motion.js (the clip files are in public/humans/motion).
import * as T from 'three'

const v = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z)


// One loaded clip file, ready to retarget onto any human body.
export function motionFrom(name, gltf) {
  gltf.scene.updateMatrixWorld(true)
  const nodes = {}, tracks = {}
  gltf.scene.traverse(o => { if (o.name) nodes[o.name] = o })
  for (const t of gltf.animations[0].tracks) tracks[t.name] = t.values
  const info = gltf.parser.json.asset.extras
  return { name, info, nodes, tracks, root: gltf.scene, frames: Math.round(info.duration * 30) + 1 }
}

/** Bind pose of a model, in the model's own space. Read from the skin, so it is right even mid-animation. */
export function restPose(model) {
  if (model.userData.motionRest) return model.userData.motionRest;
  const world = {};
  model.traverse(o => {
    if (!o.isSkinnedMesh) return;
    o.skeleton.bones.forEach((b, i) => {
      world[b.name] ??= { bone: b, m: o.skeleton.boneInverses[i].clone().invert() };
    });
  });
  for (const r of Object.values(world)) {
    r.q = new T.Quaternion(); r.p = v();
    r.m.decompose(r.p, r.q, v());
    const parent = world[r.bone.parent?.name];
    r.pq = parent ? new T.Quaternion().setFromRotationMatrix(parent.m) : new T.Quaternion();
    r.local = r.pq.clone().invert().multiply(r.q);
  }
  return (model.userData.motionRest = world);
}

/** Degrees to hold the upper arms out so sleeves and hands clear a narrower body and its coat. */
function armOut(rest, model) {
  const half = Math.abs(rest.upperarm_l?.p.x ?? .2);
  let coat = false;
  model.traverse(o => { if (/coat_skirt/.test(o.name)) coat = true; });
  return Math.max(0, (.2 - half) * 110) + (coat ? 5 : 0);
}

const cache = new WeakMap();
/** One captured clip turned into a THREE.AnimationClip that fits this body. */
export function retarget(model, motion, { out = null } = {}) {
  let per = cache.get(model);
  if (!per) cache.set(model, (per = {}));
  if (per[motion.name] && out === null) return per[motion.name];
  const rest = restPose(model), spread = out ?? armOut(rest, model);
  const { nodes, tracks, frames } = motion;
  const order = [];
  motion.root.traverse(o => { if (rest[o.name] && nodes[o.name]) order.push(o.name); });
  const srcRest = {}, srcWorld = {}, dstWorld = {}, values = {};
  for (const n of order) {
    srcRest[n] = nodes[n].getWorldQuaternion(new T.Quaternion()).invert();
    srcWorld[n] = new T.Quaternion(); dstWorld[n] = new T.Quaternion();
    values[n] = new Float32Array(frames * 4);
  }
  const srcPelvisRest = nodes.pelvis.getWorldPosition(v());
  const k = rest.pelvis.p.y / srcPelvisRest.y;
  const parentNode = nodes.pelvis.parent, parentRest = rest[rest.pelvis.bone.parent.name];
  const toDst = parentRest ? parentRest.m.clone().invert() : new T.Matrix4();
  const positions = new Float32Array(frames * 3), q = new T.Quaternion(), p = v(), spreadQ = new T.Quaternion();
  const srcParentQ = new T.Quaternion(), times = Float32Array.from({ length: frames }, (_, i) => i / 30);
  for (let f = 0; f < frames; f++) {
    for (const n of order) {
      const track = tracks[`${n}.quaternion`], node = nodes[n];
      if (track) q.fromArray(track, Math.min(f * 4, track.length - 4));
      else q.copy(node.quaternion);
      const up = srcWorld[node.parent.name] && order.includes(node.parent.name) ? srcWorld[node.parent.name] : node.parent.getWorldQuaternion(srcParentQ);
      srcWorld[n].multiplyQuaternions(up, q);
      const r = rest[n], parent = r.bone.parent.name;
      const dstUp = order.includes(parent) ? dstWorld[parent] : r.pq;
      if (track) {
        dstWorld[n].multiplyQuaternions(srcWorld[n], srcRest[n]).multiply(r.q);
        if (/^upperarm/.test(n) && spread) {
          p.set(0, 0, 1).applyQuaternion(q.multiplyQuaternions(srcWorld.spine_03, srcRest.spine_03));
          dstWorld[n].premultiply(spreadQ.setFromAxisAngle(p, T.MathUtils.degToRad(n.endsWith('_l') ? spread : -spread)));
        }
      } else dstWorld[n].multiplyQuaternions(dstUp, r.local);
      q.copy(dstUp).invert().multiply(dstWorld[n]).toArray(values[n], f * 4);
    }
    const t = tracks['pelvis.position'];
    p.fromArray(t, Math.min(f * 3, t.length - 3)).applyMatrix4(parentNode.matrixWorld);
    p.sub(srcPelvisRest).multiplyScalar(k).add(rest.pelvis.p).applyMatrix4(toDst).toArray(positions, f * 3);
  }
  const out_ = [new T.VectorKeyframeTrack('pelvis.position', times, positions)];
  for (const n of order) {
    if (tracks[`${n}.quaternion`]) out_.push(new T.QuaternionKeyframeTrack(`${n}.quaternion`, times, values[n]));
  }
  const clip = new T.AnimationClip(motion.name, (frames - 1) / 30, out_);
  clip.userData = { ...motion.info, speed: motion.info.speed * k };
  if (out === null) per[motion.name] = clip;
  return clip;
}
