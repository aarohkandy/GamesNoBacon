// The people. Body clips from the file; on top of the mixer go breathing, weight shift,
// a head that eases round to whoever matters, and the face (kit/skin.js: skin, eyes, hair,
// blinks, darts, mood). Lips play the take's face curves (kit/lips.js) when the director passes
// `speech` = {track, time}; without it they follow the loudness passed as `mouth`.
import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { loadMotion, motionClips } from './kit/motion.js';
import { createFace } from './kit/skin.js';
import { createLips } from './kit/lips.js';
import { dress } from './acting/cloth.js';
import { wearHead, finishTeeth, headFiles } from './acting/head.js';
import { morpher, MOODS } from './acting/morphs.js';

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder); // compressed heads
const files = new Map();
const load = url => files.get(url) ?? files.set(url, loader.loadAsync(url)).get(url);
// captured idle and walk (kit/motion); without them a body keeps the clips in its own file
let captured;
const capture = () => captured ??= loadMotion(new URL('../../assets/motion/', import.meta.url), ['idle', 'walk', 'run'])
  .catch(error => (console.warn('Afterlight motion missing', error), {}));
const PACE = {walk:1.3, run:2.9}; // the m/s that film.js calls rate 1
const clamp = T.MathUtils.clamp, damp = T.MathUtils.damp;
// Resting eyelids. The mood's drooped lids come on top of every blink value: that droop is taken back
// (only a sad line keeps a little), and these two, narrower in the eye, are held a touch wider.
const OPEN = {teo:{blink:.07, wide:.12}, mara:{blink:.09, wide:.05}};
function restLids(name, mesh) {
  const d = mesh.morphTargetDictionary, v = mesh.morphTargetInfluences, own = OPEN[name];
  for (const side of ['Left', 'Right']) {
    const blink = d['eyeBlink' + side], squint = d['eyeSquint' + side], open = d['eyeWide' + side];
    let shut = 0;
    if (blink !== undefined) v[blink] = shut = Math.max(own?.blink ?? 0, (v[blink] - .2) / .8);
    if (squint !== undefined) v[squint] = own ? .05 : .04;
    if (open !== undefined) v[open] = (own?.wide ?? 0) * (1 - shut);
  }
}
const forward = new T.Vector3(), aim = new T.Vector3(), point = new T.Vector3(), gaze = new T.Vector3();
const delta = new T.Quaternion(), parent = new T.Quaternion(), turn = new T.Quaternion();
const euler = new T.Euler(0, 0, 0, 'YXZ');
const people = {mara:{seed:3, age:.15}, sil:{seed:7, age:.75}, teo:{seed:5, age:.1}, ines:{seed:9, age:.45}, oda:{seed:11, age:.6}};

/** Turn a bone by yaw/pitch/roll in the actor's own frame, whatever its local axes are. */
function swing(bone, facing, yaw, pitch, roll = 0) {
  if (!bone) return;
  euler.set(pitch, yaw, roll);
  delta.setFromEuler(euler);
  delta.premultiply(turn.setFromAxisAngle(T.Object3D.DEFAULT_UP, facing));
  delta.multiply(turn.invert());
  bone.parent.updateWorldMatrix(true, false);
  bone.parent.getWorldQuaternion(parent);
  turn.copy(parent).invert().multiply(delta).multiply(parent);
  bone.quaternion.premultiply(turn);
}

/** Fetch a scene's people ahead of time (during a choice); createActor then has nothing to wait for. */
export const preload = (names, lite = false) => Promise.all(names.flatMap(name =>
  [new URL(`../../assets/models/humans/${name}.glb`, import.meta.url).href, ...headFiles(name, lite)])
  .map(url => load(url).catch(() => null)));

export async function createActor(name, {silhouette = false, lite = false} = {}) {
  const url = new URL(`../../assets/models/humans/${name}.glb`, import.meta.url).href;
  const gltf = await load(url);
  const {clone} = await import('three/addons/utils/SkeletonUtils.js');
  const model = clone(gltf.scene);
  const root = new T.Group();
  root.name = name;
  root.add(model);
  const swapped = silhouette ? null : await wearHead(name, model, load, lite);
  const bones = {}, faces = [], owned = [], meshes = [];
  model.traverse((/** @type {any} */ o) => {
    if (o.isBone) {
      const key = o.name.toLowerCase().replace(/[^a-z0-9]/g, '');
      if (key === 'head') bones.head = o;
      else if (/^neck/.test(key)) bones.neck ??= o;
      else if (/^(eyel|lefteye|leye)/.test(key)) bones.eyeL = o;
      else if (/^(eyer|righteye|reye)/.test(key)) bones.eyeR = o;
      else if (/^(chest|spine0*[23]|upperchest)/.test(key)) bones.chest = o;
      else if (/^spine0*1?$/.test(key)) bones.waist = o;
      else if (/^(pelvis|hips)$/.test(key)) bones.hips = o;
      else if (/^claviclel/.test(key)) bones.shoulderL = o;
      else if (/^clavicler/.test(key)) bones.shoulderR = o;
      else if (/^thighl/.test(key)) bones.thighL = o;
      else if (/^thighr/.test(key)) bones.thighR = o;
      else if (/^upperarml/.test(key)) bones.armL = o;
      else if (/^upperarmr/.test(key)) bones.armR = o;
      else if (/^lowerarml/.test(key)) bones.foreL = o;
      else if (/^lowerarmr/.test(key)) bones.foreR = o;
      else if (/^(handr|righthand)/.test(key)) bones.hand = o;
    }
    if (o.isMesh) meshes.push(o);
  });
  for (const o of meshes) {
    o.castShadow = true;
    o.receiveShadow = !silhouette;
    o.frustumCulled = false;
    if (silhouette) { // same cut-outs, no light on the face
      o.material = o.material.clone();
      o.material.color.setScalar(.008);
      o.material.envMapIntensity = .1;
      owned.push(o.material);
    } else {
      const woven = dress(o);
      if (woven) owned.push(woven);
    }
  }
  const person = people[name] ?? {seed:1, age:.3};
  // a mesh with both spellings of a blink would be shut twice over: keep the ARKit one
  for (const {morphTargetDictionary:d} of meshes) if (d && 'eyeBlinkLeft' in d) { delete d.blinkL; delete d.blinkR; }
  let face = null;
  const catchlight = new T.Vector3();
  if (!silhouette) {
    try {
      // a path A head has its skin, age and colours in skin.js's own table, under its name
      face = createFace(model, swapped ? {who:name, base:swapped.hair} : {wet:.22, age:person.age, seed:person.seed, base:url});
      face.lamp(catchlight);
      if (swapped) finishTeeth(model);
    } catch (error) { console.warn('Afterlight face unavailable', name, error); }
  }
  model.traverse((/** @type {any} */ o) => { if (o.morphTargetDictionary) faces.push(o); });
  const morph = morpher(faces);
  const eyes = face ? [] : [bones.eyeL, bones.eyeR].filter(Boolean); // skin.js turns its own eyeballs
  const lips = createLips(model); // after the face, which adds morphs and brow strands
  let inhale = 0;

  const mixer = new T.AnimationMixer(model);
  const actions = {};
  for (let clip of gltf.animations) {
    // a path A head has moved the eye bones; the body's clips must not put them back
    if (swapped) clip = new T.AnimationClip(clip.name, clip.duration, clip.tracks.filter(t => !/^eye_[LR]\.position/.test(t.name)));
    actions[clip.name.toLowerCase().split('|').pop()] = mixer.clipAction(clip);
  }
  for (const clip of motionClips(model, await capture())) actions[clip.name] = mixer.clipAction(clip);
  const layered = [bones.head, bones.neck, bones.chest, bones.waist, bones.hips, bones.shoulderL, bones.shoulderR,
    bones.thighL, bones.thighR, bones.armL, bones.armR, bones.foreL, bones.foreR, ...eyes].filter(Boolean);
  const rest = layered.map(b => b.quaternion.clone());
  // everyone starts at their own point in every cycle, so two people never move together
  const phase = Math.random() * 100, breathRate = 1.35 + Math.random() * .4;
  // and stands a little differently: one elbow more bent, the head off true
  const habit = [Math.sin(person.seed * 2.1), Math.sin(person.seed * 3.7), Math.sin(person.seed * 5.3)];
  let current = null, time = phase;
  let aimYaw = 0, aimPitch = 0, headYaw = 0, headPitch = 0, jaw = 0, loud = 0, round = 0, stress = 0, standing = 1;
  let glance = 2 + Math.random() * 3, away = 0, awayX = 0, awayY = 0;
  let blink = 1 + Math.random() * 3, dart = 0, dartX = 0, dartY = 0;
  const weights = {};

  function play(clip, rate = 1) {
    const next = actions[clip] ?? actions.idle;
    if (!next) return;
    // a captured stride knows its own speed: play it so the feet keep up with the ground
    const own = next.getClip().userData.speed;
    next.timeScale = own && PACE[clip] ? rate * PACE[clip] / own : rate;
    if (next === current) return;
    next.reset().play();
    if (next !== actions.walk && next !== actions.run) next.time = (phase * .37) % next.getClip().duration;
    if (current) next.crossFadeFrom(current, .4, false);
    current = next;
  }

  /** Blinks, darts and mood for a head that skin.js does not drive. */
  function plainFace(dt, mood, open, still) {
    dart -= dt;
    if (dart < 0) { dart = .4 + Math.random() * 1.6; dartX = (Math.random() - .5) * .08; dartY = (Math.random() - .5) * .045; }
    blink -= dt;
    if (blink < -.16) blink = Math.random() < .18 ? .14 : 2 + Math.random() * 4;
    const lid = blink < 0 && !still ? Math.sin(-blink / .16 * Math.PI) : 0;
    morph('eyeBlinkLeft', lid);
    morph('eyeBlinkRight', lid);
    morph('jawOpen', open * .6);
    morph('mouthStretchLeft', open * .2 * (1 - round));
    const want = MOODS[mood] ?? {};
    for (const key of new Set([...Object.keys(weights), ...Object.keys(want)])) {
      weights[key] = damp(weights[key] || 0, want[key] || 0, 3, dt);
      if (key !== 'jawOpen') morph(key, weights[key]);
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
    /** Optional: the world vector (kept by reference) where the eyes catch the light. */
    lamp(vector) { face?.lamp(vector); },
    update(dt, {look = null, mouth = 0, mood = 'rain', still = false, speech = null} = {}) {
      time += dt;
      layered.forEach((b, i) => b.quaternion.copy(rest[i]));
      mixer.update(still ? 0 : dt);
      layered.forEach((b, i) => rest[i].copy(b.quaternion));
      // the take's own nods, drift, breath and glances (kit/lips); they replace the made-up ones
      const cue = lips.motion?.(speech, dt), directed = Boolean(speech && cue);
      const facing = root.rotation.y, speaking = Boolean(speech) || mouth > .02 || loud > .05;
      root.updateWorldMatrix(true, true);
      this.head(point);
      forward.set(Math.sin(facing), 0, Math.cos(facing));
      catchlight.set(point.x + forward.x + forward.z * .6, point.y + .45, point.z + forward.z - forward.x * .6);

      // gaze is held on the other face, with a look away now and then
      glance -= dt;
      away -= dt;
      if (glance < 0) {
        away = .35 + Math.random() * .7;
        glance = away + (speaking ? 1.6 : 3) + Math.random() * 3.5;
        awayX = (Math.random() < .5 ? -1 : 1) * (.12 + Math.random() * .22);
        awayY = mood === 'grief' || mood === 'hush' ? -.3 : -.14 + Math.random() * .18;
      }
      let yaw = 0, pitch = 0, target = null;
      if (look) {
        aim.subVectors(look, point);
        const reach = aim.length();
        aim.normalize();
        yaw = Math.atan2(forward.z * aim.x - forward.x * aim.z, forward.x * aim.x + forward.z * aim.z);
        pitch = -Math.asin(clamp(aim.y, -1, 1));
        if (Math.abs(yaw) > 2.1) yaw = pitch = 0; // behind the shoulder: do not owl round
        else {
          target = gaze.copy(look);
          if (cue) target.add(aim.set(forward.z * cue.gazeX, cue.gazeY, -forward.x * cue.gazeX).multiplyScalar(reach));
          if (away > 0 && !still && !directed) target.addScaledVector(forward, -.1).add(aim.set(forward.z * awayX, awayY, -forward.x * awayX).multiplyScalar(reach * .6));
        }
      }
      // eyes go first (skin.js aims them at once); the head eases after, in and out
      aimYaw = damp(aimYaw, clamp(yaw, -.85, .85), 5, dt);
      aimPitch = damp(aimPitch, clamp(pitch, -.35, .35), 5, dt);
      headYaw = still ? aimYaw : damp(headYaw, aimYaw, 4, dt);
      headPitch = still ? aimPitch : damp(headPitch, aimPitch, 4, dt);

      // breath (quicker in than out) and weight going from one leg to the other
      const b = time * breathRate, breath = Math.sin(b) + .25 * Math.sin(2 * b);
      // a captured idle shifts its own weight: the made-up one only covers a body without it
      standing = damp(standing, current === actions.idle && current.getClip().userData.speed === undefined ? 1 : 0, 3, dt);
      const shift = standing * clamp(Math.sin(time * .41 + phase) + .45 * Math.sin(time * .17 + phase * 2.3), -1, 1);
      swing(bones.hips, facing, shift * .02, 0, shift * .022);
      swing(bones.thighL, facing, 0, 0, -shift * .022);
      swing(bones.thighR, facing, 0, 0, -shift * .022);
      swing(bones.waist, facing, -shift * .02, 0, -shift * .028);
      swing(bones.chest, facing, 0, -breath * .018 - (cue ? cue.breath : inhale) * .03, 0);
      swing(bones.shoulderL, facing, 0, 0, breath * .022);
      swing(bones.shoulderR, facing, 0, 0, -breath * .022);
      // arms hang and follow the weight a beat behind, never as a mirrored pair
      const lag = standing * Math.sin(time * .41 + phase - .7);
      swing(bones.armL, facing, 0, lag * .03 + habit[0] * .03 * standing, breath * .008);
      swing(bones.armR, facing, 0, -lag * .022 - habit[1] * .03 * standing, -breath * .008);
      swing(bones.foreL, facing, 0, -Math.max(0, habit[1]) * .22 * standing);
      swing(bones.foreR, facing, 0, -Math.max(0, -habit[1]) * .22 * standing);

      const open = clamp((mouth - .07) / .8, 0, 1) ** .8;
      if (open - loud > .12) round = Math.random() < .4 ? 1 : 0; // a new syllable, a new shape
      loud = open;
      jaw = damp(jaw, open, open > jaw ? 40 : 20, dt);
      stress = damp(stress, open > .7 ? 1 : 0, 6, dt);

      const nod = directed ? 0 : stress * .03 + jaw * .012 * Math.sin(time * 7.3);
      const tilt = (speaking ? .012 : .035) * Math.sin(time * .29 + phase) + shift * .012 + habit[2] * .035;
      swing(bones.neck, facing, headYaw * .35, headPitch * .35 + breath * .006, tilt * .4);
      swing(bones.head, facing, headYaw * (bones.neck ? .5 : .85) + (cue?.yaw ?? 0), headPitch * .6 + nod + (cue?.pitch ?? 0), tilt * .6 + (cue?.roll ?? 0));

      for (const eye of eyes) swing(eye, facing, clamp(yaw - headYaw, -.22, .22) + dartX, clamp(pitch - headPitch, -.15, .15) + dartY);
      // a talking jaw, not a yawning one; a take's own curves replace it
      const talk = speech ? 0 : jaw * .65;
      if (face) {
        // tipped down past 8 degrees these three read as smirking: let the mouth corners down, unless she smiles
        const down = headPitch * .95 + nod + (cue?.pitch ?? 0), smiling = mood === 'warm' || mood === 'dawn';
        const droop = /^(mara|ines|oda)$/.test(name) && !smiling ? clamp((down * 180 / Math.PI - 8) / 12, 0, 1) * .83 : 0;
        face.update(dt, {mood, mouth:talk, look:target, still, nod:droop});
      } else plainFace(dt, mood, talk, still);
      if (!speech) {
        if (round && jaw > .02) morph('mouthPucker', jaw * .3, true);
        if (stress > .02) morph('browInnerUp', stress * .22, true);
      }
      inhale = lips.apply(speech, dt).breath; // reads what is on the face as what lies underneath
      // the eyes have the last word: rest is open, stacked squints shut them, wide-open reads as a doll
      if (face) for (const mesh of faces) restLids(name, mesh);
    },
    dispose() {
      mixer.stopAllAction();
      face?.dispose();
      root.removeFromParent();
      owned.forEach(m => m.dispose());
    },
  };
}
