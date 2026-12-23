// Motion capture on kit/humans bodies. three.js r18x + GLTFLoader. Full how-to: README.md beside this file.
//   const lib = await loadMotion(new URL('./clips/', import.meta.url), ['idle','walk']);
//   A) own mixer:  for (const clip of motionClips(model, lib)) actions[clip.name] = mixer.clipAction(clip);
//   B) do it all:  const m = new Motion(model, lib); m.play('idle'); ... m.update(dt) every frame.
// `model` is a (SkeletonUtils) clone of a humans GLB scene: faces +Z, left is +X. Eyes, jaw, morphs are untouched.
import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const Y = new T.Vector3(0, 1, 0);
const v = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);

export async function loadMotion(base, names) {
  const loader = new GLTFLoader(), lib = {};
  await Promise.all(names.map(async name => {
    const gltf = await loader.loadAsync(new URL(`${name}.glb`, base).href);
    gltf.scene.updateMatrixWorld(true);
    const nodes = {}, tracks = {};
    gltf.scene.traverse(o => { if (o.name) nodes[o.name] = o; });
    for (const t of gltf.animations[0].tracks) tracks[t.name] = t.values;
    const info = gltf.parser.json.asset.extras;
    lib[name] = { name, info, nodes, tracks, root: gltf.scene, frames: Math.round(info.duration * 30) + 1 };
  }));
  return lib;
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
  return Math.max(0, (.2 - half) * 110) + (coat ? 9 : 0);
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

export const motionClips = (model, lib) => Object.values(lib).map(m => retarget(model, m));

// ---------------------------------------------------------------- IK
const _a = v(), _b = v(), _c = v(), _d = v(), _axis = v(), _q = new T.Quaternion(), _p = new T.Quaternion();

/** Rotate a bone by a world-space quaternion. Parents' world matrices must be current. */
export function turnBone(bone, q) {
  bone.parent.getWorldQuaternion(_p);
  const local = _p.clone().invert().multiply(q).multiply(_p);
  bone.quaternion.premultiply(local);
  bone.updateWorldMatrix(false, true);
}

export function setWorldQuaternion(bone, q, weight = 1) {
  bone.parent.getWorldQuaternion(_p);
  bone.quaternion.slerp(_p.invert().multiply(q), weight);
  bone.updateWorldMatrix(false, true);
}

/** Two bone IK (arm or leg): put `end` on `target`, bend towards the `pole` point. weight 0..1. */
export function twoBone(upper, lower, end, target, pole = null, weight = 1) {
  if (weight <= 0) return;
  upper.updateWorldMatrix(true, true);
  const a = upper.getWorldPosition(v()), b = lower.getWorldPosition(v()), c = end.getWorldPosition(v());
  const t = c.clone().lerp(target, weight);
  const l1 = a.distanceTo(b), l2 = b.distanceTo(c);
  const d = T.MathUtils.clamp(a.distanceTo(t), Math.abs(l1 - l2) + 1e-3, (l1 + l2) * .999);
  const axis = _a.subVectors(b, a).cross(_b.subVectors(c, b));
  if (axis.lengthSq() < 1e-8) axis.set(1, 0, 0).applyQuaternion(upper.getWorldQuaternion(_q));
  axis.normalize();
  const cur = _c.subVectors(a, b).angleTo(_d.subVectors(c, b));
  const want = Math.acos(T.MathUtils.clamp((l1 * l1 + l2 * l2 - d * d) / (2 * l1 * l2), -1, 1));
  turnBone(lower, new T.Quaternion().setFromAxisAngle(axis, cur - want));
  const reach = end.getWorldPosition(v()).sub(a).normalize(), to = t.sub(a).normalize();
  turnBone(upper, new T.Quaternion().setFromUnitVectors(reach, to));
  if (pole) {
    const n = to;
    const elbow = lower.getWorldPosition(v()).sub(a), aim = pole.clone().sub(a);
    elbow.addScaledVector(n, -elbow.dot(n)).normalize();
    aim.addScaledVector(n, -aim.dot(n)).normalize();
    const ang = Math.atan2(n.dot(_axis.crossVectors(elbow, aim)), elbow.dot(aim));
    turnBone(upper, new T.Quaternion().setFromAxisAngle(n, ang * weight));
  }
}

function basis(along, across) {
  const a = along.clone().normalize();
  const c = across.clone().addScaledVector(a, -across.dot(a)).normalize();
  return new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(a, c, a.clone().cross(c)));
}

const UPPER = /^(spine|neck|head|clavicle|upperarm|lowerarm|hand|thumb|index|middle|ring|pinky)/;
const LOCO = ['walk', 'walk_slow', 'run', 'run_back', 'walk_back', 'strafe_l', 'strafe_r', 'run_l', 'run_r', 'crouch_walk', 'dark_walk', 'walk_sad', 'carry_walk', 'careful_walk', 'grope_walk'];

export class Motion {
  constructor(model, lib) {
    this.model = model;
    this.rest = restPose(model);
    this.bones = Object.fromEntries(Object.entries(this.rest).map(([n, r]) => [n, r.bone]));
    this.mixer = new T.AnimationMixer(model);
    this.clips = {};
    for (const clip of motionClips(model, lib)) this.add(clip);
    this.base = {};     // name -> {cur, want}
    this.upper = {};
    this.upperAmount = 0;
    this.phase = Math.random();
    this.fade = .3;
    this.rate = 1;
    this.look = { at: null, w: 0, cur: v(0, 0, 1) };
    this.arms = { l: { at: null, w: 0, cur: v() }, r: { at: null, w: 0, cur: v() } };
    this.gun = null;
    this.cover = 0;
    this.covering = 0;
    this.jolts = [];
    this.time = 0;
  }

  add(clip) {
    const part = keep => new T.AnimationClip(`${clip.name}:${keep}`, clip.duration,
      clip.tracks.filter(t => UPPER.test(t.name) === (keep === 'up')));
    const make = c => {
      const a = this.mixer.clipAction(c);
      a.setEffectiveWeight(0); a.play();
      return a;
    };
    this.clips[clip.name] = { clip, lo: make(part('lo')), up: make(part('up')), time: 0, info: clip.userData };
  }

  /** Looping clip on the whole body, or layer:'upper' to put arms and torso on top of what the legs do. */
  play(name, { fade = .35, layer = 'all', speed = 1 } = {}) {
    if (!this.clips[name]) return this;
    this.fade = fade;
    this.rate = speed;
    const set = layer === 'upper' ? this.upper : this.base;
    for (const s of Object.values(set)) s.want = 0;
    if (!set[name]?.cur) this.clips[name].time = this.clips[name].info.loop ? Math.random() * this.clips[name].clip.duration : 0;
    set[name] = { cur: set[name]?.cur ?? 0, want: 1 };
    this.done = null;
    return this;
  }

  stopUpper() { for (const s of Object.values(this.upper)) s.want = 0; return this; }

  /** Play once and hold the last frame. Resolves at the end. */
  once(name, opts = {}) {
    this.play(name, opts);
    this.clips[name].time = 0;
    return new Promise(resolve => { this.done = { name, resolve }; });
  }

  /** Locomotion from velocity in the character's own frame (m/s, +z forward, +x its left). */
  move(vx, vz, { crouch = false, dark = false } = {}) {
    const speed = Math.hypot(vx, vz), c = this.clips, want = {};
    let rate = 1;
    if (speed < .12) want[crouch && c.crouch_idle ? 'crouch_idle' : dark && c.dark_idle ? 'dark_idle' : 'idle'] = 1;
    else {
      const x = vx / speed, z = vz / speed;
      const fast = !crouch && !dark && speed > 2.4;
      const sets = [
        [z, crouch ? 'crouch_walk' : dark ? 'dark_walk' : fast ? 'run' : 'walk'],
        [-z, fast && c.run_back ? 'run_back' : 'walk_back'],
        [x, fast && c.run_l ? 'run_l' : 'strafe_l'],
        [-x, fast && c.run_r ? 'run_r' : 'strafe_r'],
      ];
      let sum = 0, natural = 0;
      for (const [w, n] of sets) {
        if (w <= .05 || !c[n]) continue;
        want[n] = w * w; sum += w * w; natural += w * w * c[n].info.speed;
      }
      if (!sum) { want.walk = 1; sum = 1; natural = c.walk?.info.speed ?? 1; }
      for (const n in want) want[n] /= sum;
      rate = T.MathUtils.clamp(speed / Math.max(.2, natural / sum), .5, 1.8);
    }
    for (const s of Object.values(this.base)) s.want = 0;
    for (const n in want) if (c[n]) this.base[n] = { cur: this.base[n]?.cur ?? 0, want: want[n] };
    this.rate = rate;
    this.fade = .18;
    return this;
  }

  lookAt(point, weight = 1) { this.look.at = point; this.look.goal = point ? weight : 0; return this; }
  /** Put a hand on a world point; null lets go. Palm follows the clip. */
  reach(side, point) { this.arms[side].at = point; return this; }
  /** Raise the left forearm to shield the eyes. amount 0..1. */
  shield(amount = 1) { this.cover = amount; return this; }
  /**
   * Hold a weapon in both hands (IK). opts: {type:'rifle'|'pistol', grip:Vector3, fore:Vector3 (weapon local),
   * forward:Vector3 (barrel axis, weapon local), aim:Vector3 (world direction, kept by reference)}. null = drop.
   * The weapon stays where it is in your scene graph; it is moved every update().
   */
  hold(weapon, opts = {}) {
    this.gun = weapon ? { weapon, type: 'rifle', grip: v(), fore: v(0, 0, .28), forward: v(0, 0, 1), aim: null, kick: 0, ...opts } : null;
    return this;
  }
  recoil(k = 1) { if (this.gun) this.gun.kick = Math.min(1.5, this.gun.kick + k); return this; }
  /** Startle away from a light or a shot at world point `from`. */
  flinch(from, strength = 1) { this.jolts.push({ from: from.clone(), s: strength, t: 0, guard: true }); return this; }
  /** Bullet impact travelling along world direction `dir`. */
  hit(dir, strength = 1) { this.jolts.push({ dir: dir.clone().normalize(), s: strength, t: 0 }); return this; }

  update(dt) {
    this.time += dt;
    this.#blend(dt);
    this.mixer.update(0);
    this.model.updateWorldMatrix(true, true);
    const facing = this.model.getWorldQuaternion(new T.Quaternion());
    this.#jolt(dt, facing);
    if (this.gun) this.#gun(dt, facing);
    this.#arms(dt, facing);
    this.#look(dt, facing);
  }

  #blend(dt) {
    const step = dt / Math.max(.01, this.fade);
    const ease = set => {
      let sum = 0;
      for (const [n, s] of Object.entries(set)) {
        s.cur += T.MathUtils.clamp(s.want - s.cur, -step, step);
        if (s.cur <= 0 && !s.want) delete set[n];
        else sum += s.cur;
      }
      return sum;
    };
    const baseSum = ease(this.base) || 1, upSum = ease(this.upper);
    this.upperAmount = Math.min(1, upSum);
    // walking clips share one phase so feet agree while blending
    let cycle = 0, weight = 0;
    for (const [n, s] of Object.entries(this.base)) {
      if (LOCO.includes(n)) { cycle += s.cur * this.clips[n].clip.duration; weight += s.cur; }
    }
    if (weight) this.phase = (this.phase + dt * this.rate / (cycle / weight)) % 1;
    for (const [n, c] of Object.entries(this.clips)) {
      const b = this.base[n]?.cur ?? 0, u = this.upper[n]?.cur ?? 0;
      if (b || u) {
        const d = c.clip.duration;
        if (LOCO.includes(n)) c.time = this.phase * d;
        else if (c.info.loop) c.time = (c.time + dt) % d;
        else {
          c.time = Math.min(d, c.time + dt * this.rate);
          if (c.time >= d && this.done?.name === n) { this.done.resolve(); this.done = null; }
        }
        c.lo.time = c.up.time = c.time;
      }
      c.lo.setEffectiveWeight(b / baseSum);
      c.up.setEffectiveWeight((b / baseSum) * (1 - this.upperAmount) + (upSum ? (u / upSum) * this.upperAmount : 0));
    }
  }

  #dir(facing, x, y, z) { return v(x, y, z).applyQuaternion(facing); }
  #pos(name) { return this.bones[name].getWorldPosition(v()); }

  /** Aim a hand: along = wrist to knuckles, across = little finger to index, both world space. */
  #hand(side, along, across, facing, weight) {
    const r = this.rest, s = `_${side}`;
    const restBasis = basis(r[`middle_01${s}`].p.clone().sub(r[`hand${s}`].p), r[`index_01${s}`].p.clone().sub(r[`pinky_01${s}`].p));
    const q = basis(along, across).multiply(restBasis.invert()).multiply(r[`hand${s}`].q);
    setWorldQuaternion(this.bones[`hand${s}`], q, weight);
  }

  #curl(side, amount, trigger = amount) {
    const axis = v(1, 0, 0);
    for (const f of ['index', 'middle', 'ring', 'pinky', 'thumb']) {
      [f === 'thumb' ? 8 : 55, f === 'thumb' ? 25 : 70, f === 'thumb' ? 35 : 45].forEach((deg, i) => {
        const n = `${f}_0${i + 1}_${side}`;
        if (!this.rest[n]) return;
        this.bones[n].quaternion.copy(this.rest[n].local)
          .multiply(_q.setFromAxisAngle(axis, T.MathUtils.degToRad(deg * (f === 'index' ? trigger : amount))));
      });
    }
  }

  #limb(side, target, weight, pole) {
    twoBone(this.bones[`upperarm_${side}`], this.bones[`lowerarm_${side}`], this.bones[`hand_${side}`], target, pole, weight);
  }

  #gun(dt, facing) {
    const g = this.gun, rifle = g.type === 'rifle';
    g.kick = Math.max(0, g.kick - dt * 9 * Math.max(.2, g.kick));
    const aim = g.aim ? g.aim.clone().normalize() : this.#dir(facing, 0, 0, 1);
    const flat = this.#dir(facing, 0, 0, 1);
    const pitch = Math.asin(T.MathUtils.clamp(aim.y, -.95, .95));
    const yaw = Math.atan2(flat.z * aim.x - flat.x * aim.z, flat.x * aim.x + flat.z * aim.z);
    // torso: turn with the aim, and blade the left shoulder forward for a long gun
    const share = q => { for (const n of ['spine_01', 'spine_02', 'spine_03']) turnBone(this.bones[n], q); };
    share(new T.Quaternion().setFromAxisAngle(Y, (yaw + (rifle ? -.38 : -.05)) / 3));
    const right = this.#dir(facing, -1, 0, 0).applyAxisAngle(Y, yaw);
    share(new T.Quaternion().setFromAxisAngle(right, pitch * .6 / 3));
    turnBone(this.bones.neck_01, new T.Quaternion().setFromAxisAngle(Y, rifle ? .3 : 0));
    const look = new T.Quaternion().setFromUnitVectors(v(0, 0, 1), aim);
    const left = v(1, 0, 0).applyQuaternion(look), up = v(0, 1, 0).applyQuaternion(look);
    const chest = this.#pos('upperarm_r');
    const grip = rifle ? chest.addScaledVector(left, .09).addScaledVector(up, -.07).addScaledVector(aim, .21)
      : this.#pos('neck_01').addScaledVector(left, -.02).addScaledVector(up, -.02).addScaledVector(aim, .44);
    grip.addScaledVector(aim, -.035 * g.kick).addScaledVector(up, .008 * g.kick);
    const turn = new T.Quaternion().setFromUnitVectors(g.forward.clone().normalize(), v(0, 0, 1)).premultiply(look);
    turn.premultiply(_q.setFromAxisAngle(left, .06 * g.kick));
    const w = g.weapon;
    const gripLocal = g.grip.clone().multiply(w.scale).applyQuaternion(turn);
    w.parent?.updateWorldMatrix(true, false);
    const world = new T.Matrix4().compose(grip.clone().sub(gripLocal), turn, w.getWorldScale(v()));
    if (w.parent) world.premultiply(w.parent.matrixWorld.clone().invert());
    world.decompose(w.position, w.quaternion, w.scale);
    w.updateWorldMatrix(false, true);
    const fore = w.localToWorld(g.fore.clone());
    // wrists sit behind and beside what the palms touch
    const rAlong = aim.clone().addScaledVector(up, -.25).addScaledVector(left, .35).normalize();
    const lAlong = rifle ? aim.clone().multiplyScalar(.65).addScaledVector(left, -.75) : aim.clone().addScaledVector(left, -.6).addScaledVector(up, -.1);
    lAlong.normalize();
    const rWrist = grip.clone().addScaledVector(rAlong, -.075).addScaledVector(left, -.028);
    const lWrist = fore.clone().addScaledVector(lAlong, -.07).addScaledVector(rifle ? up : left, rifle ? -.035 : .035);
    const pole = (side, out, down) => this.#pos(`upperarm_${side}`).addScaledVector(left, out).addScaledVector(up, -down).addScaledVector(aim, -.1);
    this.#limb('r', rWrist, 1, pole('r', -.35, .5));
    this.#limb('l', lWrist, 1, pole('l', rifle ? .15 : .3, .6));
    this.#hand('r', rAlong, up, facing, 1);
    this.#hand('l', lAlong, rifle ? aim : up, facing, 1);
    this.#curl('r', .85, .35);
    this.#curl('l', rifle ? .6 : .75);
  }

  #arms(dt, facing) {
    this.covering = T.MathUtils.damp(this.covering, this.cover, 9, dt);
    const guard = this.jolts.reduce((m, j) => Math.max(m, j.guard ? j.env * .85 : 0), 0);
    const c = Math.min(1, Math.max(this.covering, guard));
    for (const side of ['l', 'r']) {
      const a = this.arms[side], sign = side === 'l' ? 1 : -1;
      if (a.at) { if (a.w < .01) a.cur.copy(a.at); else a.cur.lerp(a.at, 1 - Math.exp(-10 * dt)); }
      a.w = T.MathUtils.damp(a.w, a.at ? 1 : 0, 5, dt);
      const s = a.w * a.w * (3 - 2 * a.w);
      if (s > .005) this.#limb(side, a.cur, s, this.#pos(`upperarm_${side}`).add(this.#dir(facing, .4 * sign, -.6, -.3)));
    }
    if (c > .01 && !this.gun) {
      const head = this.#pos('head').add(this.#dir(facing, .085, .045, .17));
      const s = c * c * (3 - 2 * c);
      this.#limb('l', head, s, this.#pos('upperarm_l').add(this.#dir(facing, .45, -.25, .25)));
      this.#hand('l', this.#dir(facing, -1, .35, .05), this.#dir(facing, 0, -1, 0), facing, s);
      this.#curl('l', .2);
      turnBone(this.bones.head, new T.Quaternion().setFromAxisAngle(Y, -.3 * s));
      turnBone(this.bones.head, new T.Quaternion().setFromAxisAngle(this.#dir(facing, 1, 0, 0), .12 * s));
    }
  }

  #jolt(dt, facing) {
    this.jolts = this.jolts.filter(j => {
      j.t += dt;
      j.env = j.t < .07 ? j.t / .07 : Math.exp(-(j.t - .07) / (j.guard ? .4 : .22));
      const dir = j.dir ?? this.#pos('pelvis').sub(j.from).setY(0).normalize();
      const axis = v().crossVectors(Y, dir).normalize();
      const k = j.env * j.s;
      const big = j.guard ? 1 : 1.7;   // a bullet throws the body harder than a startle
      turnBone(this.bones.spine_01, new T.Quaternion().setFromAxisAngle(axis, .12 * big * k));
      turnBone(this.bones.spine_03, new T.Quaternion().setFromAxisAngle(axis, .2 * big * k));
      turnBone(this.bones.head, new T.Quaternion().setFromAxisAngle(axis, .2 * big * k));
      if (!j.guard) for (const [n, side] of [['upperarm_l', 1], ['upperarm_r', -1]])   // arms fly out
        turnBone(this.bones[n], new T.Quaternion().setFromAxisAngle(this.#dir(facing, 0, 0, 1), .5 * side * k));
      if (j.guard) turnBone(this.bones.head, new T.Quaternion().setFromAxisAngle(Y, .25 * k));
      return j.t < .07 || j.env > .01;
    });
  }

  #look(dt, facing) {
    const l = this.look;
    l.w = T.MathUtils.damp(l.w, l.goal ?? 0, 4, dt);
    if (l.w < .005) return;
    const fwd = this.#dir(facing, 0, 0, 1);
    const want = l.at ? l.at.clone().sub(this.#pos('head').addScaledVector(Y, .08)).normalize() : fwd.clone();
    if (want.angleTo(fwd) > 1.9) want.copy(fwd); // behind the shoulder: do not owl round
    l.cur.lerp(want, 1 - Math.exp(-5 * dt)).normalize();
    const yaw = T.MathUtils.clamp(Math.atan2(fwd.z * l.cur.x - fwd.x * l.cur.z, fwd.x * l.cur.x + fwd.z * l.cur.z), -1.2, 1.2) * l.w;
    const pitch = T.MathUtils.clamp(Math.asin(T.MathUtils.clamp(l.cur.y, -1, 1)), -.6, .5) * l.w;
    const right = this.#dir(facing, -1, 0, 0).applyAxisAngle(Y, yaw);
    for (const [n, share] of [['spine_03', .15], ['neck_01', .35], ['head', .5]]) {
      turnBone(this.bones[n], new T.Quaternion().setFromAxisAngle(Y, yaw * share));
      turnBone(this.bones[n], new T.Quaternion().setFromAxisAngle(right, pitch * share));
    }
  }
}
