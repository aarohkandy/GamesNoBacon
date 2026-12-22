// The people. Body clips from the file; blinks, eyes, head, breathing and mouth
// are layered on top after the mixer, so any rig with these names works.
import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const loader = new GLTFLoader();
const files = new Map();
const load = url => files.get(url) ?? files.set(url, loader.loadAsync(url)).get(url);
const clamp = T.MathUtils.clamp, damp = T.MathUtils.damp;
const forward = new T.Vector3(), aim = new T.Vector3(), point = new T.Vector3();
const delta = new T.Quaternion(), parent = new T.Quaternion(), turn = new T.Quaternion();
const euler = new T.Euler(0, 0, 0, 'YXZ');

const moods = {
  storm:{browDown:.3, frown:.15}, tension:{browDown:.4, frown:.1}, machine:{browDown:.2},
  grief:{browUp:.35, frown:.4}, hush:{browUp:.2, frown:.15}, warm:{smile:.28, browUp:.1},
  dawn:{smile:.18}, rain:{browDown:.12},
};

/** Turn a bone so the actor's facing swings toward yaw/pitch, whatever its local axes are. */
function swing(bone, facing, yaw, pitch) {
  euler.set(pitch, yaw, 0);
  delta.setFromEuler(euler);
  delta.premultiply(turn.setFromAxisAngle(T.Object3D.DEFAULT_UP, facing));
  delta.multiply(turn.invert());
  bone.parent.updateWorldMatrix(true, false);
  bone.parent.getWorldQuaternion(parent);
  turn.copy(parent).invert().multiply(delta).multiply(parent);
  bone.quaternion.premultiply(turn);
}

export async function createActor(name, {silhouette = false} = {}) {
  const url = new URL(`../../assets/models/humans/${name}.glb`, import.meta.url).href;
  const gltf = await load(url);
  const {clone} = await import('three/addons/utils/SkeletonUtils.js');
  const model = clone(gltf.scene);
  const root = new T.Group();
  root.name = name;
  root.add(model);
  const bones = {}, faces = [], owned = [];
  model.traverse((/** @type {any} */ o) => {
    if (o.isBone) {
      const key = o.name.toLowerCase().replace(/[^a-z0-9]/g, '');
      if (key === 'head') bones.head = o;
      else if (/^neck/.test(key)) bones.neck ??= o;
      else if (/^(eyel|lefteye|leye)/.test(key)) bones.eyeL = o;
      else if (/^(eyer|righteye|reye)/.test(key)) bones.eyeR = o;
      else if (/^(chest|spine0*[23]|upperchest)/.test(key)) bones.chest = o;
      else if (/^(handr|righthand)/.test(key)) bones.hand = o;
    }
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = !silhouette;
      o.frustumCulled = false;
      if (silhouette) { // same cut-outs, no light on the face
        o.material = o.material.clone();
        o.material.color.setScalar(.008);
        o.material.envMapIntensity = .1;
        owned.push(o.material);
      }
      if (o.morphTargetDictionary) faces.push(o);
    }
  });
  const mixer = new T.AnimationMixer(model);
  const actions = {};
  for (const clip of gltf.animations) actions[clip.name.toLowerCase().split('|').pop()] = mixer.clipAction(clip);
  const layered = [bones.head, bones.neck, bones.eyeL, bones.eyeR, bones.chest].filter(Boolean);
  const rest = layered.map(b => b.quaternion.clone());
  let current = null, blink = 1 + Math.random() * 3, dart = 0, dartX = 0, dartY = 0;
  let headYaw = 0, headPitch = 0, jaw = 0, time = Math.random() * 10;
  const weights = {};

  function play(clip, rate = 1) {
    const next = actions[clip] ?? actions.idle;
    if (!next) return;
    next.timeScale = rate;
    if (next === current) return;
    next.reset().fadeIn(current ? .25 : 0).play();
    current?.fadeOut(.25);
    current = next;
  }
  function morph(key, value) {
    for (const mesh of faces) {
      const i = mesh.morphTargetDictionary[key];
      if (i !== undefined) mesh.morphTargetInfluences[i] = value;
    }
  }
  play('idle');

  return {
    root, name, play,
    head(target) {
      if (!bones.head) return target.copy(root.position).setY(root.position.y + 1.6);
      bones.head.getWorldPosition(target);
      target.y += .075; // bone sits at the top of the neck; frame on the eyes
      return target;
    },
    hand(target) { return bones.hand ? bones.hand.getWorldPosition(target) : target.copy(root.position).setY(root.position.y + .95); },
    place(position, yaw) { root.position.copy(position); root.rotation.y = yaw; },
    update(dt, {look = null, mouth = 0, mood = 'rain', still = false} = {}) {
      time += dt;
      layered.forEach((b, i) => b.quaternion.copy(rest[i]));
      mixer.update(still ? 0 : dt);
      layered.forEach((b, i) => rest[i].copy(b.quaternion));
      // head and eyes toward whoever is speaking
      let yaw = 0, pitch = 0;
      if (look && bones.head) {
        root.updateWorldMatrix(true, true);
        this.head(point);
        aim.subVectors(look, point).normalize();
        forward.set(Math.sin(root.rotation.y), 0, Math.cos(root.rotation.y));
        yaw = Math.atan2(forward.z * aim.x - forward.x * aim.z, forward.x * aim.x + forward.z * aim.z);
        pitch = -Math.asin(clamp(aim.y, -1, 1));
        if (Math.abs(yaw) > 2.1) yaw = pitch = 0; // behind the shoulder: do not owl round
      }
      headYaw = damp(headYaw, clamp(yaw, -.85, .85), 4, dt);
      headPitch = damp(headPitch, clamp(pitch, -.35, .35), 4, dt);
      dart -= dt;
      if (dart < 0) { dart = .4 + Math.random() * 1.6; dartX = (Math.random() - .5) * .09; dartY = (Math.random() - .5) * .05; }
      const nod = jaw * .035 * Math.sin(time * 7.3);
      if (bones.neck) swing(bones.neck, root.rotation.y, headYaw * .35, headPitch * .35);
      if (bones.head) swing(bones.head, root.rotation.y, headYaw * (bones.neck ? .5 : .85), headPitch * .6 + nod);
      for (const eye of [bones.eyeL, bones.eyeR]) {
        if (eye) swing(eye, root.rotation.y, clamp(yaw - headYaw, -.22, .22) + dartX, clamp(pitch - headPitch, -.15, .15) + dartY);
      }
      if (bones.chest) bones.chest.rotateX(Math.sin(time * 1.55) * .012);
      blink -= dt;
      if (blink < -.16) blink = Math.random() < .18 ? .14 : 2 + Math.random() * 4;
      const lid = blink < 0 ? Math.sin(-blink / .16 * Math.PI) : 0;
      morph('blinkL', lid);
      morph('blinkR', lid);
      jaw = damp(jaw, mouth, 28, dt);
      morph('jawOpen', jaw * .62);
      morph('mouthWide', jaw * .22 * (.5 + .5 * Math.sin(time * 11)));
      morph('mouthClose', jaw > .04 ? clamp(.25 - jaw, 0, .25) : 0);
      for (const key of ['browUp', 'browDown', 'smile', 'frown']) {
        weights[key] = damp(weights[key] || 0, moods[mood]?.[key] || 0, 3, dt);
        morph(key, weights[key]);
      }
    },
    dispose() {
      mixer.stopAllAction();
      root.removeFromParent();
      owned.forEach(m => m.dispose());
    },
  };
}
