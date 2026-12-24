// acting.js: how the shared people move. Captured clips (Microsoft Rocketbox, MIT; CMU mocap, free to use) on the one
// Rocketbox skeleton, layered and crossfaded, then: eyes-head-chest look, breathing, hands on real props, foot lock.
// The library is assets/clips/{f,m}.bin + clips.json: per bone, rotation measured from the Rocketbox rest pose in the
// parent's frame (Y up, faces +Z), so it fits any of the bodies whatever their bone axes are.
//
//   await preload(names, { base })          called by people.js
//   const actor = createActing(person)      person.{root,model,bones,morphs,spec}; see round2/PEOPLE-API.md
//   actor.update(dt, camera)                once a frame; allocates nothing
import * as THREE from 'three';
import { createFace } from './face.js';

const { Vector3: V3, Quaternion: Qt, Matrix4: M4 } = THREE;
const Y = new V3(0, 1, 0), clamp = THREE.MathUtils.clamp;
const smooth = x => x * x * (3 - 2 * x);
const damp = (from, to, rate, dt) => from + (to - from) * (1 - Math.exp(-rate * dt));

// ---------------------------------------------------------------- the library
let index = null, BONES, PARENT, ID, N = 0, KIDS, loading = null;
const banks = { f: new Map(), m: new Map() };

export async function preload(names, { base } = {}) {
  await (loading ??= load(base ?? new URL(/* @vite-ignore */ 'assets/', import.meta.url).href));
}
export const preloadActing = base => preload([], { base });
export const clipNames = () => Object.keys(index?.clips ?? {});

async function load(base) {
  const get = async name => {
    const r = await fetch(base + 'clips/' + name);
    if (!r.ok) throw new Error(`acting: ${r.url} ${r.status}`);
    return r;
  };
  const [json, f, m] = await Promise.all([get('clips.json').then(r => r.json()),
    get('f.bin').then(r => r.arrayBuffer()), get('m.bin').then(r => r.arrayBuffer())]);
  install(json, { f, m });
}

/** Decode once, at load: dense frames, so playing costs two reads per bone. */
export function install(json, buffers) {
  index = json;
  BONES = json.bones; PARENT = Int8Array.from(json.parents); N = BONES.length;
  ID = Object.fromEntries(BONES.map((n, i) => [n, i]));
  KIDS = BONES.map((_, i) => {
    const under = [];
    for (let j = 0; j < N; j++) for (let p = j; p >= 0; p = PARENT[p]) if (p === i) { under.push(j); break; }
    return Int8Array.from(under);
  });
  for (const sex of ['f', 'm']) {
    const buf = buffers[sex];
    for (const [name, both] of Object.entries(json.clips)) {
      const c = both[sex];
      if (!c) continue;
      const d = c.data, frames = d.frames;
      const counts = new Uint16Array(buf, d.counts, N), times = new Uint16Array(buf, d.times, d.keys);
      const quats = new Int16Array(buf, d.quats, d.keys * 4), pos16 = new Int16Array(buf, d.pos, frames * 3);
      const q = new Int16Array(frames * N * 4);
      let k = 0;
      for (let j = 0; j < N; j++) {
        const n = counts[j];
        for (let fr = 0, i = 0; fr < frames; fr++) {
          while (i < n - 1 && times[k + i + 1] <= fr) i++;
          const a = k + i, b = k + Math.min(i + 1, n - 1), u = a === b ? 0 : (fr - times[a]) / (times[b] - times[a]);
          const o = (fr * N + j) * 4;
          for (let m = 0; m < 4; m++) q[o + m] = quats[a * 4 + m] + (quats[b * 4 + m] - quats[a * 4 + m]) * u;
        }
        k += n;
      }
      const pos = Float32Array.from(pos16, v => v / 2048);
      const root = d.root == null ? null : Float32Array.from(new Int16Array(buf, d.root, frames * 3), v => v / 2048);
      const contact = new Uint8Array(frames);
      for (const [bit, list] of [[1, c.contacts.left], [2, c.contacts.right]]) for (const [a, b] of list) for (let i = a; i <= b; i++) contact[i] |= bit;
      banks[sex].set(name, { name, q, pos, root, contact, frames, length: (frames - 1) / 30, loop: c.loop, kind: c.kind, speed: c.speed });
    }
  }
}

// ---------------------------------------------------------------- pose buffers
const makePose = () => ({ q: new Float32Array(N * 4), p: new V3() });

function sample(clip, time, out) {
  const x = clamp(time * 30, 0, clip.frames - 1), i = Math.min(clip.frames - 2, x | 0), u = x - i;
  const a = i * N * 4, b = a + N * 4, src = clip.q, dst = out.q;
  for (let j = 0; j < N * 4; j += 4) {
    const x0 = src[a + j], y0 = src[a + j + 1], z0 = src[a + j + 2], w0 = src[a + j + 3];
    const x1 = src[b + j], y1 = src[b + j + 1], z1 = src[b + j + 2], w1 = src[b + j + 3];
    const qx = x0 + (x1 - x0) * u, qy = y0 + (y1 - y0) * u, qz = z0 + (z1 - z0) * u, qw = w0 + (w1 - w0) * u;
    const l = 1 / Math.hypot(qx, qy, qz, qw);
    dst[j] = qx * l; dst[j + 1] = qy * l; dst[j + 2] = qz * l; dst[j + 3] = qw * l;
  }
  const p = clip.pos, k = i * 3;
  out.p.set(p[k] + (p[k + 3] - p[k]) * u, p[k + 1] + (p[k + 4] - p[k + 1]) * u, p[k + 2] + (p[k + 5] - p[k + 2]) * u);
}

function blendBone(dst, src, j, w) {
  const o = j * 4, s = dst[o] * src[o] + dst[o + 1] * src[o + 1] + dst[o + 2] * src[o + 2] + dst[o + 3] * src[o + 3] < 0 ? -w : w;
  const k = 1 - w;
  const x = dst[o] * k + src[o] * s, y = dst[o + 1] * k + src[o + 1] * s, z = dst[o + 2] * k + src[o + 2] * s, q = dst[o + 3] * k + src[o + 3] * s;
  const l = 1 / Math.hypot(x, y, z, q);
  dst[o] = x * l; dst[o + 1] = y * l; dst[o + 2] = z * l; dst[o + 3] = q * l;
}
function blend(dst, src, w, mask) {
  if (w <= 0) return;
  for (let j = 0; j < N; j++) { const k = mask ? w * mask[j] : w; if (k > 0) blendBone(dst.q, src.q, j, Math.min(1, k)); }
  dst.p.lerp(src.p, Math.min(1, mask ? w * mask[0] : w));
}

// ---------------------------------------------------------------- what act() draws from
const POOLS = {
  idle: ['idle_1', 'idle_2', 'idle_3', 'idle_4', 'idle_breathe'],
  talk: ['talk_neutral_1', 'talk_neutral_2', 'talk_neutral_3', 'talk_neutral_4', 'talk_neutral_5', 'talk_relaxed_1', 'talk_relaxed_2'],
  'talk-sad': ['talk_sad_1', 'talk_neutral_2', 'talk_neutral_4'],
  'talk-firm': ['talk_firm_1', 'talk_firm_2', 'talk_angry_1'],
  listen: ['listen_neutral_1', 'listen_neutral_2', 'listen_neutral_3', 'listen_accept_1', 'listen_accept_2', 'listen_relaxed_1'],
  'listen-sad': ['listen_sad_1', 'listen_neutral_2', 'listen_neutral_1'],
  think: ['think', 'idle_look_1', 'idle_4'],
  wait: ['wait_1', 'wait_2', 'idle_look_2', 'idle_1', 'idle_3'],
  nervous: ['nervous_1', 'nervous_2', 'nervous_3', 'listen_nervous_1'],
  sit: ['sit_1', 'sit_2', 'sit_relaxed', 'sit_wait'],
  'sit-busy': ['sit_think', 'sit_1', 'sit_wait'],
};
// how much of each gesture's arms is given back to a quiet stance: hands stay alive, nothing windmills
const CALM = { talk: .1, 'talk-sad': .25, 'talk-firm': .04, listen: .18, 'listen-sad': .28, think: .1, wait: .12, nervous: .1, idle: 0 };
// what a one-shot turns into when it ends; unlisted ones return to standing idle
const THEN = { sit_down: 'sit', crouch_in: 'crouch', walk_start: 'walk', run_start: 'run', lean_rail: null, kneel: null };
const STAY = new Set(['fall_front', 'fall_back', 'fall_crumple']);

const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
function random(seed) {
  return () => {
    seed = seed + 0x6D2B79F5 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
let made = 0;

// scratch: nothing below allocates per frame
const _q = new Qt(), _q2 = new Qt(), _q3 = new Qt(), _a = new V3(), _b = new V3(), _c = new V3(), _d = new V3(), _e = new V3(), _m = new M4();
const _t = new V3(), _n = new V3(), _u = new V3(), _f = new V3(), _g = new V3();

export function createActing(person) {
  if (!index) throw new Error('acting: preload() first');
  const sex = person.spec?.sex === 'm' ? 'm' : 'f';
  const other = sex === 'm' ? 'f' : 'm';
  const find = name => banks[sex].get(name) ?? banks[other].get(name);
  const rand = random(hash(person.name ?? 'x') + 977 * made++);
  const { root } = person;
  const face = createFace(person, rand);
  const pace = .94 + rand() * .12;   // nobody keeps the same time as anybody else

  // ---- the body's own rest pose, in root space
  const bones = BONES.map(n => person.bones['Bip01 ' + n]);
  root.updateMatrixWorld(true);
  const inv = new M4().copy(root.matrixWorld).invert();
  const R = bones.map(() => new Qt()), RP = bones.map(() => new V3());
  bones.forEach((b, i) => { if (b) _m.multiplyMatrices(inv, b.matrixWorld).decompose(RP[i], R[i], _a); else RP[i].copy(RP[Math.max(0, PARENT[i])]); });
  const OFF = RP.map((p, i) => PARENT[i] < 0 ? new V3() : p.clone().sub(RP[PARENT[i]]));
  const pre = R.map((q, i) => PARENT[i] < 0 ? new Qt() : R[PARENT[i]].clone().invert());
  const holder = bones[0].parent, holderM = new M4().multiplyMatrices(inv, holder.matrixWorld), holderInv = holderM.clone().invert();
  holderM.decompose(_a, _q, _b);
  pre[0].copy(_q).invert();
  const floor = Math.min(RP[ID['L Toe0']].y, RP[ID['R Toe0']].y) - .02;
  const HIP = RP[0].y - floor, ANKLE = RP[ID['L Foot']].y;

  // ---- hands: rest frames and the axis each finger joint curls about
  const hands = {};
  for (const [side, s] of [['left', 'L'], ['right', 'R']]) {
    const x = s === 'L' ? 1 : -1, wrist = RP[ID[s + ' Hand']];
    const along = RP[ID[s + ' Finger2']].clone().sub(wrist).normalize();
    const across = RP[ID[s + ' Finger1']].clone().sub(RP[ID[s + ' Finger4']]).normalize();
    const palm = new V3().crossVectors(along, across).normalize();
    if (palm.dot(_a.set(-x, -.5, 0)) < 0) palm.negate();
    const fingers = [];
    for (let f = 0; f < 5; f++) {
      const j = [ID[`${s} Finger${f}`], ID[`${s} Finger${f}1`], ID[`${s} Finger${f}2`]];
      const dir = RP[j[1]].clone().sub(RP[j[0]]).normalize();
      const toward = f ? palm.clone() : palm.clone().addScaledVector(across, -.4).addScaledVector(along, .2).normalize();
      fingers.push({ j, axis: new V3().crossVectors(dir, toward).normalize() });
    }
    hands[side] = {
      s, x, side, upper: ID[s + ' UpperArm'], fore: ID[s + ' Forearm'], hand: ID[s + ' Hand'], along, palm, fingers,
      frameInv: basis(new Qt(), along, palm).invert(),
      // smoothed goal
      w: 0, goal: new V3(), from: new V3(), rot: new Qt(), rotW: 0, pole: new V3(),
      curl: [0, 0, 0, 0, 0], curlW: 0, reach: null, reachW: 1, speed: 4, prop: null, grip: null,
    };
  }
  const legs = [['L', 1], ['R', 2]].map(([s, bit]) => ({
    bit, thigh: ID[s + ' Thigh'], calf: ID[s + ' Calf'], foot: ID[s + ' Foot'], toe: ID[s + ' Toe0'],
    locked: false, anchor: new V3(), at: new V3(), w: 0, step: -1, from: new V3(), anim: new V3(),
  }));
  const eyes = ['LEye', 'REye'].map(n => person.bones['Bip01 ' + n]).filter(Boolean).map(b => {
    const rest = new Qt(), pos = new V3();
    _m.multiplyMatrices(inv, b.matrixWorld).decompose(pos, rest, _a);
    return { bone: b, rest, pos };
  });
  const HEAD = ID.Head, SPINE = ID.Spine, SPINE1 = ID.Spine1, SPINE2 = ID.Spine2, NECK = ID.Neck;
  const eyeOff = eyes.length ? eyes.reduce((v, e) => v.add(e.pos), new V3()).divideScalar(eyes.length).sub(RP[HEAD]) : new V3(0, .07, .09);
  const headInvRest = R[HEAD].clone().invert();

  // ---- pose state
  const pose = makePose(), tmp = makePose(), acc = makePose(), quiet = makePose();
  sample(find('idle_1'), 0, quiet);
  const D = BONES.map(() => new Qt()), P = BONES.map(() => new V3());
  const SMALL = BONES.map(n => /Finger|Toe/.test(n));
  const UPPER = new Float32Array(N), ARMS = new Float32Array(N);
  BONES.forEach((n, i) => {
    const arm = /Clavicle|UpperArm|Forearm|Hand|Finger/.test(n);
    UPPER[i] = n === 'Spine' ? .35 : n === 'Spine1' ? .6 : n === 'Spine2' ? .8 : arm || n === 'Neck' || n === 'Head' ? 1 : 0;
    ARMS[i] = arm ? 1 : 0;
  });

  // ---- layers of crossfading clips. base: the whole body. act: gestures over it. top: play(.., {layer:'upper'})
  const voice = () => ({ clip: null, t: 0, speed: 1, loop: false, w: 0, rate: 3, pool: null, done: null, rootT: 0, auto: true, mask: null });
  const layer = () => ({ v: [voice(), voice(), voice(), voice(), voice()], n: 0, w: 0, want: 0, rate: 3, mask: null, calm: 0 });
  const base = layer(), act = layer(), top = layer();
  act.mask = null; top.mask = UPPER;
  const recent = [];
  let cue = 'idle', sitting = false, standing = true;

  function push(L, clip, { fade = .4, loop = clip.loop, speed = 1, at = 0, pool = null, auto = true } = {}) {
    let v;
    if (L.n === L.v.length) { v = L.v.shift(); L.v.push(v); finish(v); }
    else v = L.v[L.n++];
    v.clip = clip; v.t = at; v.rootT = at; v.root = true; v.speed = speed; v.loop = loop; v.pool = pool; v.auto = auto;
    v.w = L.n === 1 || fade <= 0 ? 1 : 0; v.rate = 1 / Math.max(.02, fade); v.done = null;
    return v;
  }
  function finish(v) { if (v.done) { const d = v.done; v.done = null; d(); } }
  const newest = L => L.n ? L.v[L.n - 1] : null;

  function pick(poolName) {
    const pool = POOLS[poolName].filter(n => find(n));
    let options = pool.filter(n => !recent.includes(n));
    if (!options.length) options = pool.filter(n => n !== recent[recent.length - 1]);
    const name = options[rand() * options.length | 0] ?? pool[0];
    recent.push(name);
    if (recent.length > 3) recent.shift();
    return find(name);
  }
  function fromPool(L, poolName, fade) {
    const clip = pick(poolName);
    // somewhere different in the take each time
    const at = rand() * Math.max(0, clip.length - 9);
    return push(L, clip, { fade, at, pool: poolName, loop: false, speed: pace });
  }
  fromPool(base, 'idle', 0);
  base.v[0].t = rand() * Math.max(0, base.v[0].clip.length - 2);

  // ---- outside state
  const lookState = { target: null, weight: 0, w: 0, yaw: 0, pitch: 0, ey: 0, ep: 0, point: new V3() };
  const jolt = { r: new V3(), v: new V3(), p: new V3(), pv: new V3(), strain: 0 };
  const darts = { t: 0, next: .4, y: 0, p: 0 };
  let dead = false, deadT = 0, breathT = rand() * 6, nodT = -1, heard = 0, quietFor = 0, time = 0;
  let turnLeft = 0, turnRate = 0, push_ = 0, pushT = 0;
  const pushDir = new V3();
  let walk = null;                       // walkTo()
  const lastRoot = new V3().copy(root.position);
  let rootSpeed = 0, first = true;
  let gun = null, shield = 0, shieldW = 0, cup = 0, kneel = 0, kneelW = 0;
  const gazeOut = { yaw: 0, pitch: 0 };

  // ---------------------------------------------------------------- clip control
  function play(name, { fade = .4, loop, speed, at = 0, layer: where = 'full', root: moveRoot = true } = {}) {
    let done;
    const promise = new Promise(r => { done = r; });
    if (name === 'kneel') { kneel = 1; const v = fromPool(base, 'idle', fade); done(); return { done: promise, duration: v.clip.length }; }
    kneel = 0;
    const pool = POOLS[name];
    const clip = pool ? null : find(name);
    if (!clip && !pool) { done(); console.warn('acting: no clip', name); return { done: promise, duration: 0 }; }
    const L = where === 'upper' ? top : base;
    if (name !== 'fall_front' && dead && !name.startsWith('get_up') && !STAY.has(name)) dead = false;
    let v;
    if (pool) v = fromPool(L, name, fade);
    else v = push(L, clip, { fade, loop: loop ?? clip.loop, speed: speed ?? 1, at, auto: speed === undefined });
    v.done = done;
    v.root = moveRoot;
    if (where === 'upper') { top.want = 1; top.rate = 1 / Math.max(.02, fade); }
    else {
      sitting = name.startsWith('sit') && name !== 'sit_down' || name === 'sit_down';
      standing = POOLS.idle.includes(v.clip.name) || pool === POOLS.idle;
      // a whole-body action takes over from whatever gesture was playing
      if (act.n) { act.want = 0; act.rate = 1 / Math.max(.02, fade); }
    }
    if (pool || v.loop) { v.done = null; done(); }
    return { done: promise, duration: v.clip.length / Math.abs(v.speed || 1) };
  }

  function actCue(name, { fade = .45 } = {}) {
    if (dead) return;
    if (!POOLS[name]) name = name.startsWith('talk') ? 'talk' : name.startsWith('listen') ? 'listen' : 'wait';
    cue = name;
    if (sitting) { fromPool(base, name.startsWith('talk') || name === 'think' || name === 'nervous' ? 'sit-busy' : 'sit', fade); return; }
    if (!act.n || act.w <= 0) { act.n = 0; act.w = 0; }
    fromPool(act, name, fade);
    act.want = 1; act.rate = 1 / fade;
  }

  function stopAct(fade = .5) { act.want = 0; act.rate = 1 / fade; cue = 'idle'; }

  function advance(L, dt) {
    if (!L.n) return;
    let drop = 0;
    for (let i = 0; i < L.n; i++) {
      const v = L.v[i], c = v.clip;
      let speed = v.speed;
      // walking and running keep step with however fast the game is really moving the body
      if (c.kind === 'loco' && v.auto && !walk && rootSpeed > .15 && i === L.n - 1) speed = clamp(rootSpeed / Math.max(.3, c.speed), .55, 1.6);
      v.t += dt * speed;
      if (v.loop) v.t = ((v.t % c.length) + c.length) % c.length;
      else v.t = clamp(v.t, 0, c.length);
      v.w = Math.min(1, v.w + dt * v.rate);
      if (v.w >= 1 && i > drop) drop = i;
    }
    while (drop-- > 0) { const v = L.v.shift(); finish(v); L.v.push(v); L.n--; }
    const v = L.v[L.n - 1], c = v.clip, left = v.speed >= 0 ? c.length - v.t : v.t;
    if (!v.loop && v.pool && left < .7) fromPool(L, v.pool, .7);
    else if (!v.loop && !v.pool && left < .001 && v.done) finish(v);
    if (!v.loop && !v.pool && L === base && left < .25 && !STAY.has(c.name) && !(c.name in THEN && THEN[c.name] === null)) {
      finish(v);
      const then = THEN[c.name];
      if (then === 'sit') fromPool(base, 'sit', .4);
      else if (then) push(base, find(then), { fade: .25 });
      else { fromPool(base, 'idle', .4); sitting = false; standing = true; }
    } else if (!v.loop && !v.pool && L === top && left < .35) { finish(v); top.want = 0; top.rate = 3; }
  }

  function composite(L, out) {
    sample(L.v[0].clip, L.v[0].t, out);
    for (let i = 1; i < L.n; i++) { sample(L.v[i].clip, L.v[i].t, tmp); blend(out, tmp, smooth(L.v[i].w)); }
  }

  // ---------------------------------------------------------------- kinematics, all in root space
  const local = (j, q) => q.set(pose.q[j * 4], pose.q[j * 4 + 1], pose.q[j * 4 + 2], pose.q[j * 4 + 3]);
  const store = (j, q) => { pose.q[j * 4] = q.x; pose.q[j * 4 + 1] = q.y; pose.q[j * 4 + 2] = q.z; pose.q[j * 4 + 3] = q.w; };
  function solve(j) {
    const p = PARENT[j];
    local(j, D[j]);
    if (p < 0) { P[j].set(pose.p.x * HIP, pose.p.y * HIP + floor, pose.p.z * HIP); return; }
    D[j].premultiply(D[p]);
    P[j].copy(OFF[j]).applyQuaternion(D[p]).add(P[p]);
  }
  const fk = () => { for (let j = 0; j < N; j++) solve(j); };
  const fkFrom = j => { const k = KIDS[j]; for (let i = 0; i < k.length; i++) solve(k[i]); };
  /** turn bone j by a root-space rotation, carrying its children */
  function turn(j, q) {
    const p = PARENT[j];
    const want = _q2.copy(q).multiply(D[j]);
    if (p >= 0) want.premultiply(_q3.copy(D[p]).invert());
    store(j, want);
    fkFrom(j);
  }
  function setWorld(j, q) {
    const p = PARENT[j];
    _q2.copy(q);
    if (p >= 0) _q2.premultiply(_q3.copy(D[p]).invert());
    store(j, _q2);
    fkFrom(j);
  }
  const _axis = new V3(), _r = new Qt(), _h = new V3(), _k = new V3(), _w = new V3(), _tg = new V3(), _bend = new V3(), _dn = new V3();
  /** two bones: put the end joint on target, bending towards pole (a root-space direction) or as the clip has it */
  function twoBone(upper, lower, end, target, pole) {
    _h.copy(P[upper]); _k.copy(P[lower]); _w.copy(P[end]);
    const a = _k.distanceTo(_h), b = _w.distanceTo(_k);
    _dn.subVectors(target, _h);
    const dist = clamp(_dn.length(), Math.abs(a - b) + .01, (a + b) * .998);
    _dn.normalize();
    if (pole) _bend.copy(pole); else _bend.subVectors(_k, _h);
    _bend.addScaledVector(_dn, -_bend.dot(_dn));
    if (_bend.lengthSq() < 1e-8) _bend.set(0, 0, 1).addScaledVector(_dn, -_dn.z);
    _bend.normalize();
    const x = (a * a - b * b + dist * dist) / (2 * dist), h = Math.sqrt(Math.max(0, a * a - x * x));
    _tg.copy(_h).addScaledVector(_dn, x).addScaledVector(_bend, h);      // where the middle joint goes
    _r.setFromUnitVectors(_a.subVectors(_k, _h).normalize(), _b.subVectors(_tg, _h).normalize());
    turn(upper, _r);
    _tg.copy(_h).addScaledVector(_dn, dist);
    _r.setFromUnitVectors(_a.subVectors(P[end], P[lower]).normalize(), _b.subVectors(_tg, P[lower]).normalize());
    turn(lower, _r);
  }

  const toRoot = (world, out) => out.copy(world).applyMatrix4(inv);
  const toWorld = (p, out) => out.copy(p).applyMatrix4(root.matrixWorld);
  const worldPosition = (target, out) => {
    if (target.isVector3) return out.copy(target);
    const head = target.userData?.headBone;
    return (head ?? target).getWorldPosition(out);
  };

  // ---------------------------------------------------------------- arms
  function handGoal(h, pos, along, palm, curl, speed = 6, pole = null) {
    h.want = 1; h.goal.copy(pos); h.speed = speed;
    if (along) { h.rot.copy(basis(_q, along, palm)).multiply(h.frameInv); h.hasRot = true; } else h.hasRot = false;
    if (curl !== null) setCurl(h, curl);
    if (pole) h.pole.copy(pole); else h.pole.set(h.x * .55, -.75, -.35);
  }
  function setCurl(h, curl) {
    for (let i = 0; i < 5; i++) h.curlWant[i] = Array.isArray(curl) ? curl[i] : i === 0 ? curl * .8 : curl;
    h.curlOn = 1;
  }
  for (const h of Object.values(hands)) { h.curlWant = [0, 0, 0, 0, 0]; h.curlOn = 0; h.want = 0; h.hasRot = false; h.sw = 0; h.cur = new V3(); }

  function applyArm(h, dt) {
    h.w = clamp(h.w + (h.want ? dt * h.speed * .5 : -dt * 2.6), 0, 1);
    if (h.w > 0) {
      if (h.want) { if (h.sw <= 0) h.cur.copy(h.goal); else h.cur.lerp(h.goal, 1 - Math.exp(-Math.max(14, h.speed * 3) * dt)); }
      h.sw = smooth(h.w);
      const w = h.sw;
      // swing from where the clip holds the hand, lifting a little on the way so it never cuts through the body
      _t.copy(P[h.hand]).lerp(h.cur, w);
      _t.z += Math.sin(Math.PI * w) * .06;
      _t.x += Math.sin(Math.PI * w) * .05 * h.x;
      _g.copy(P[h.fore]).sub(P[h.upper]).lerp(h.pole, w);
      twoBone(h.upper, h.fore, h.hand, _t, _g);
      if (h.hasRot) {
        _q.copy(D[h.hand]).slerp(h.rot, w);
        // share the wrist's twist with the forearm so the sleeve does not wring
        _n.subVectors(P[h.hand], P[h.fore]).normalize();
        _r.copy(_q).multiply(_q2.copy(D[h.hand]).invert());
        const along = _r.x * _n.x + _r.y * _n.y + _r.z * _n.z;
        if (_r.w < 0) _r.set(-_r.x, -_r.y, -_r.z, -_r.w);
        const twist = 2 * Math.atan2(_r.w < 0 ? -along : along, _r.w);
        _r.setFromAxisAngle(_n, clamp(twist, -2.2, 2.2) * .5);
        const keep = _q3.copy(_q);
        const kx = keep.x, ky = keep.y, kz = keep.z, kw = keep.w;
        turn(h.fore, _r);
        setWorld(h.hand, _q.set(kx, ky, kz, kw));
      }
    } else h.sw = 0;
    h.curlW = damp(h.curlW, h.curlOn, 9, dt);
    if (h.curlW > .01) {
      for (let f = 0; f < 5; f++) {
        const F = h.fingers[f];
        h.curl[f] = damp(h.curl[f], h.curlWant[f], 12, dt);
        for (let s = 0; s < 3; s++) {
          const angle = h.curl[f] * (f === 0 ? [.25, .55, .75][s] : [1.25, 1.55, 1.05][s]);
          _q.setFromAxisAngle(F.axis, angle);
          const j = F.j[s], o = j * 4, k = h.curlW;
          const sign = pose.q[o] * _q.x + pose.q[o + 1] * _q.y + pose.q[o + 2] * _q.z + pose.q[o + 3] * _q.w < 0 ? -k : k;
          local(j, _q2);
          _q2.set(_q2.x * (1 - k) + _q.x * sign, _q2.y * (1 - k) + _q.y * sign, _q2.z * (1 - k) + _q.z * sign, _q2.w * (1 - k) + _q.w * sign).normalize();
          store(j, _q2);
        }
      }
      fkFrom(h.hand);
    }
  }

  // ---------------------------------------------------------------- props
  const propQ = new Qt(), propP = new V3();
  /** place an object, given its root-space position and rotation, whatever it hangs from */
  function placeProp(object, position, rotation) {
    _m.compose(position, rotation, _a.set(1, 1, 1));
    _m.premultiply(root.matrixWorld);
    if (object.parent) { object.parent.updateWorldMatrix(true, false); _m.premultiply(propInv.copy(object.parent.matrixWorld).invert()); }
    _m.decompose(object.position, object.quaternion, _a);
    object.updateMatrixWorld(true);
  }
  const propInv = new M4();

  function holdProp(object, hand = 'right', grip = {}) {
    const h = hands[hand] ?? hands.right;
    if (!object) {
      if (gun && gun.hand === h) { gun = null; hands.left.want = hands.right.want = 0; hands.left.curlOn = hands.right.curlOn = 0; }
      h.prop = null; h.curlOn = 0; return;
    }
    const g = typeof grip === 'string' ? { type: grip } : grip ?? {};
    const v = a => new V3().fromArray(a);
    if (g.type === 'rifle' || g.type === 'pistol') {
      const rifle = g.type === 'rifle';
      gun = {
        object, hand: h, rifle, aim: null, w: 0, target: new V3(), dir: new V3(0, 0, 1), kick: 0, kv: 0, reload: -1, done: null,
        grip: v(g.grip ?? [0, 0, 0]), fore: v(g.fore ?? [0, rifle ? .02 : -.02, rifle ? .3 : 0]),
        mag: v(g.mag ?? [0, -.08, rifle ? .1 : 0]), bolt: v(g.bolt ?? [-.03, .05, rifle ? .05 : .02]),
        turn: new Qt().setFromUnitVectors(v(g.forward ?? [0, 0, 1]).normalize(), new V3(0, 0, 1)), dirSet: false,
      };
      return;
    }
    h.prop = object;
    h.grip = {
      // palm frame: x along the fingers, y out of the palm, z across
      pos: v(g.pos ?? [.075, .028, 0]),
      rot: new Qt().setFromEuler(new THREE.Euler().fromArray(g.rot ?? [0, 0, 0])),
    };
    setCurl(h, g.curl ?? (g.type === 'flat' ? [.15, 0, .02, .06, .1] : g.type === 'cup' ? .38 : g.type === 'small' ? [.5, .55, .7, .8, .85] : .72));
  }

  function carryProps() {
    for (let i = 0; i < 2; i++) {
      const h = i ? hands.right : hands.left;
      if (!h.prop) continue;
      _q.copy(D[h.hand]).multiply(_q2.copy(h.frameInv).invert());     // palm frame: x along, y palm
      _t.copy(h.grip.pos).applyQuaternion(_q).add(P[h.hand]);
      propQ.copy(_q).multiply(h.grip.rot);
      placeProp(h.prop, _t, propQ);
    }
  }

  // ---------------------------------------------------------------- guns
  const RELOAD = 2.3;
  const belt = new V3(), magAt = new V3(), boltAt = new V3(), foreAt = new V3(), gripAt = new V3(), lh = new V3();
  const gRight = new V3(), gUp = new V3(), gq = new Qt(), gpos = new V3(), palmV = new V3(), alongV = new V3(), poleV = new V3();
  function gunPose(dt) {
    const G = gun, aiming = !!G.aim && G.reload < 0 && !(rootSpeed > 2.3);
    G.w = damp(G.w, aiming ? 1 : 0, 9, dt);
    G.kv += (-260 * G.kick - 22 * G.kv) * dt; G.kick += G.kv * dt;
    const w = smooth(clamp(G.w, 0, 1));
    // where it points: at the target, or carried low across the body
    if (G.aim) toRoot(worldPosition(G.aim, _d), G.target);
    const shoulder = P[hands.right.upper];
    _f.set(.38, -.55, .75).normalize();
    if (!G.rifle) _f.set(.05, -.8, .6).normalize();
    if (G.aim) { _e.subVectors(G.target, shoulder).normalize(); _f.lerp(_e, w).normalize(); }
    if (!G.dirSet) { G.dir.copy(_f); G.dirSet = true; } else G.dir.lerp(_f, 1 - Math.exp(-16 * dt)).normalize();
    const dir = G.dir;
    const reload = G.reload;
    // the torso turns into the aim, left shoulder leading a long gun
    const yaw = clamp(Math.atan2(dir.x, dir.z), -1.25, 1.25), pitch = Math.asin(clamp(dir.y, -.9, .9));
    const blade = (G.rifle ? -.36 : -.08) * w;
    _r.setFromAxisAngle(Y, (yaw * w + blade) / 3);
    turn(SPINE, _r); turn(SPINE1, _r); turn(SPINE2, _r);
    gRight.set(-Math.cos(yaw), 0, Math.sin(yaw));
    _r.setFromAxisAngle(gRight, (pitch * .55 * w - .05 * G.kick * 8) / 2);
    turn(SPINE1, _r); turn(SPINE2, _r);
    // head stays on the sights: undo the blade and drop the cheek
    _r.setFromAxisAngle(Y, -blade * .9);
    turn(NECK, _r);
    if (G.rifle) { _r.setFromAxisAngle(dir, .16 * w); turn(HEAD, _r); _r.setFromAxisAngle(gRight, -.08 * w); turn(HEAD, _r); }

    gRight.crossVectors(dir, Y).normalize();
    gUp.crossVectors(gRight, dir).normalize();
    // gun frame: its forward along dir, up up
    _a.crossVectors(gUp, dir);
    gq.setFromRotationMatrix(_m.makeBasis(_a, gUp, dir)).multiply(G.turn);
    gripAt.copy(P[hands.right.upper]);
    if (G.rifle) gripAt.addScaledVector(gRight, -.075 + .015 * (1 - w)).addScaledVector(gUp, -.085 * w).addScaledVector(dir, .2 * w);
    else gripAt.copy(P[NECK]).addScaledVector(gRight, .045).addScaledVector(gUp, -.03 * w).addScaledVector(dir, .44 * w);
    // carried: below the chest and well in front of the coat
    _u.set(Math.sin(yaw), 0, Math.cos(yaw));
    if (G.rifle) gripAt.addScaledVector(_u, .25 * (1 - w)).addScaledVector(Y, -.27 * (1 - w));
    else gripAt.addScaledVector(_u, .28 * (1 - w)).addScaledVector(Y, -.37 * (1 - w));
    gripAt.addScaledVector(dir, -G.kick).addScaledVector(gUp, G.kick * .25);
    if (reload >= 0) {   // bring it up and roll it to show the magazine
      const k = smooth(clamp(reload / .3, 0, 1) * clamp((RELOAD - reload) / .35, 0, 1));
      gripAt.addScaledVector(gUp, .16 * k).addScaledVector(_u, .04 * k).addScaledVector(gRight, -.05 * k);
      gq.premultiply(_q.setFromAxisAngle(dir, -.55 * k));
      gq.premultiply(_q.setFromAxisAngle(gRight, .25 * k));
    }
    if (G.kick > .001) gq.premultiply(_q.setFromAxisAngle(gRight, G.kick * 2.2));
    gpos.copy(G.grip).applyQuaternion(gq).multiplyScalar(-1).add(gripAt);
    placeProp(G.object, gpos, gq);

    // right hand round the grip, finger on the trigger
    alongV.copy(dir).addScaledVector(gRight, -.28).addScaledVector(gUp, -.3).normalize();
    palmV.copy(gRight).negate().addScaledVector(gUp, -.05).normalize();
    _t.copy(gripAt).addScaledVector(alongV, -.07).addScaledVector(palmV, -.03);
    poleV.copy(gRight).multiplyScalar(.75).addScaledVector(gUp, -.65).addScaledVector(dir, -.1);
    handGoal(hands.right, _t, alongV, palmV, [.5, reload >= 0 ? .5 : .38, .92, .95, .95], 9, poleV);

    // left hand under the fore-end, or wrapped over the right for a pistol
    foreAt.copy(G.fore).applyQuaternion(gq).add(gpos);
    if (G.rifle) { alongV.copy(dir).multiplyScalar(.55).addScaledVector(gRight, .8).addScaledVector(gUp, .12).normalize(); palmV.copy(gUp).addScaledVector(gRight, .3).normalize(); }
    else { alongV.copy(dir).addScaledVector(gRight, .55).addScaledVector(gUp, -.1).normalize(); palmV.copy(gRight).addScaledVector(gUp, .25).normalize(); foreAt.copy(gripAt).addScaledVector(gUp, -.025).addScaledVector(gRight, -.02); }
    lh.copy(foreAt).addScaledVector(alongV, -.075).addScaledVector(palmV, -.03);
    let curl = G.rifle ? .55 : .8;
    if (reload >= 0) {
      magAt.copy(G.mag).applyQuaternion(gq).add(gpos).addScaledVector(gUp, -.07);
      boltAt.copy(G.bolt).applyQuaternion(gq).add(gpos).addScaledVector(gRight, -.04);
      belt.copy(P[0]).addScaledVector(gRight, -.17); belt.z += .14; belt.y += .02;
      // grab the old one, pull it down, to the belt, up with the new one, slap, rack
      const keys = [[0, lh], [.35, magAt], [.55, _b.copy(magAt).addScaledVector(gUp, -.1)], [.95, belt], [1.15, belt],
        [1.5, _c.copy(magAt).addScaledVector(gUp, -.08)], [1.66, magAt], [1.95, boltAt], [2.07, _d.copy(boltAt).addScaledVector(dir, -.07)], [RELOAD, lh]];
      let i = 0;
      while (i < keys.length - 2 && reload > keys[i + 1][0]) i++;
      const u = smooth(clamp((reload - keys[i][0]) / (keys[i + 1][0] - keys[i][0]), 0, 1));
      _e.copy(keys[i][1]).lerp(keys[i + 1][1], u);
      lh.copy(_e);
      curl = reload < .25 || reload > 2.15 ? curl : .7;
      G.reload += dt;
      if (G.reload >= RELOAD) { G.reload = -1; if (G.done) { const d = G.done; G.done = null; d(); } }
    }
    poleV.copy(gRight).multiplyScalar(-.35).addScaledVector(gUp, -.9).addScaledVector(dir, -.15);
    handGoal(hands.left, lh, alongV, palmV, curl, 12, poleV);
  }

  // ---------------------------------------------------------------- look, breath, jolts
  function lookAround(dt) {
    const L = lookState;
    const on = !!L.target && !dead;
    L.w = damp(L.w, on ? L.weight : 0, 3.5, dt);
    const m = face.out.motion;
    // small jumps of the eyes: nobody stares without moving
    darts.next -= dt;
    if (darts.next <= 0) {
      darts.next = .35 + rand() * 1.5;
      darts.y = (rand() - .5) * .07; darts.p = (rand() - .5) * .045;
      if (rand() < .1) { darts.y *= 4; darts.p = -.09; darts.next = .5; }
    }
    // how the clip is holding the head
    _f.set(0, 0, 1).applyQuaternion(D[HEAD]);
    const clipYaw = Math.atan2(_f.x, _f.z), clipPitch = Math.asin(clamp(_f.y, -1, 1));
    let yaw = clipYaw, pitch = clipPitch, has = false;
    if (L.target) {
      worldPosition(L.target, _d); toRoot(_d, L.point);
      _e.copy(eyeOff).applyQuaternion(D[HEAD]).add(P[HEAD]);
      _e.subVectors(L.point, _e).normalize();
      const y = Math.atan2(_e.x, _e.z);
      if (Math.abs(y) < 2.1) { yaw = y; pitch = Math.asin(clamp(_e.y, -1, 1)); has = true; }
    }
    const dy = has ? clamp(Math.atan2(Math.sin(yaw - clipYaw), Math.cos(yaw - clipYaw)), -1.25, 1.25) * L.w : 0;
    const dp = has ? clamp(pitch - clipPitch, -.55, .5) * L.w : 0;
    L.yaw = damp(L.yaw, dy * .95, 4.2, dt);          // head after eyes, chest after head
    L.pitch = damp(L.pitch, dp * .9, 4.2, dt);
    let nod = 0;
    if (nodT >= 0) { nodT += dt; nod = Math.sin(Math.PI * Math.min(1, nodT / .55)) * .09; if (nodT > .55) nodT = -1; }
    const addPitch = m.pitch * .7 + nod, addYaw = m.yaw * .7;
    if (!dead) {
      _r.setFromAxisAngle(Y, L.yaw * .14); turn(SPINE2, _r);
      _r.setFromAxisAngle(Y, L.yaw * .36 + addYaw * .4); turn(NECK, _r);
      _r.setFromAxisAngle(Y, L.yaw * .5 + addYaw * .6); turn(HEAD, _r);
      _n.set(1, 0, 0).applyQuaternion(D[HEAD]);      // the head's left; turning about it tips the chin down
      _r.setFromAxisAngle(_n, -L.pitch * .65 + addPitch); turn(HEAD, _r);
      _r.setFromAxisAngle(_n, -L.pitch * .35); turn(NECK, _r);
      if (m.roll) { _n.set(0, 0, 1).applyQuaternion(D[HEAD]); _r.setFromAxisAngle(_n, m.roll * .6); turn(HEAD, _r); }
    }
    // eyes go where the target is, at once
    let ey = darts.y + m.gazeX, ep = darts.p + m.gazeY;
    if (has) {
      _e.copy(eyeOff).applyQuaternion(D[HEAD]).add(P[HEAD]);
      _e.subVectors(L.point, _e).normalize().applyQuaternion(_q.copy(D[HEAD]).invert());
      ey += Math.atan2(_e.x, _e.z) * Math.min(1, L.weight);
      ep += Math.asin(clamp(_e.y, -1, 1)) * Math.min(1, L.weight);
    }
    ey = clamp(ey, -.42, .42); ep = clamp(ep, -.3, .24);
    if (Math.abs(ey - L.ey) > .25 && face.out.blink < .1 && rand() < .5) face.blinkNow();
    L.ey = damp(L.ey, ey, 38, dt); L.ep = damp(L.ep, ep, 38, dt);
    gazeOut.yaw = L.ey; gazeOut.pitch = L.ep;
  }

  function breathe(dt, extra) {
    breathT += dt * (1 + jolt.strain);
    const s = Math.sin(breathT * 1.45) * .5 + Math.sin(breathT * .53) * .12 + extra * 1.6;
    _n.set(1, 0, 0).applyQuaternion(D[SPINE1]);
    _r.setFromAxisAngle(_n, -.016 * s); turn(SPINE1, _r);
    _r.setFromAxisAngle(_n, .011 * s); turn(NECK, _r);
    for (let i = 0; i < 2; i++) {
      const h = i ? hands.right : hands.left;
      _n.set(0, 0, 1).applyQuaternion(D[SPINE2]);
      _r.setFromAxisAngle(_n, .014 * s * h.x); turn(PARENT[h.upper], _r);
      _r.setFromAxisAngle(_n, -.012 * s * h.x); turn(h.upper, _r);
    }
  }

  function jolts(dt) {
    const sub = dt > .02 ? 2 : 1, step = dt / sub;
    for (let i = 0; i < sub; i++) {
      jolt.v.addScaledVector(jolt.r, -95 * step).multiplyScalar(Math.exp(-10 * step));
      jolt.r.addScaledVector(jolt.v, step);
      jolt.pv.addScaledVector(jolt.p, -70 * step).multiplyScalar(Math.exp(-9 * step));
      jolt.p.addScaledVector(jolt.pv, step);
    }
    jolt.strain = Math.max(0, jolt.strain - dt * 1.4);
    const a = jolt.r.length();
    if (a < 1e-4) return;
    _n.copy(jolt.r).divideScalar(a);
    _r.setFromAxisAngle(_n, a * .3); turn(SPINE, _r);
    _r.setFromAxisAngle(_n, a * .38); turn(SPINE2, _r);
    _r.setFromAxisAngle(_n, a * .22); turn(NECK, _r);
    _r.setFromAxisAngle(_n, a * .3); turn(HEAD, _r);
    for (let i = 0; i < 2; i++) {
      const h = i ? hands.right : hands.left;
      _r.setFromAxisAngle(_n, -a * .5); turn(h.upper, _r);
      _r.setFromAxisAngle(_u.set(0, 0, 1), a * .35 * h.x); turn(h.upper, _r);
    }
  }

  // ---------------------------------------------------------------- feet
  function plant(dt) {
    const v = newest(base);
    const bits = v.clip.contact[Math.min(v.clip.frames - 1, v.t * 30 + .5 | 0)];
    const off = dead || kneelW > .02 || STAY.has(v.clip.name) || v.clip.kind === 'move' && v.clip.name.startsWith('get_up');
    for (let i = 0; i < 2; i++) {
      const F = legs[i];
      toWorld(P[F.foot], F.anim);
      const low = P[F.foot].y - floor < (ANKLE - floor) + .09;
      const contact = !off && low && (bits & F.bit) !== 0;
      if (first) { F.locked = false; F.w = 0; }
      if (contact && !F.locked && F.step < 0) {
        F.locked = true;
        if (F.w > .01) F.anchor.copy(F.at); else F.anchor.copy(F.anim);
        F.w = 1;
      } else if (F.locked && !contact) F.locked = false;
      if (F.locked) {
        const err = F.anim.distanceTo(F.anchor);
        const moving = rootSpeed > .25 || v.clip.kind === 'loco' || v.clip.kind === 'move';
        if (err > .5) { F.locked = false; F.w = 0; }                       // moved by the game: never stretch
        else if (moving && err > .24) F.locked = false;
        else if (!moving && err > .11 && legs[1 - i].step < 0 && legs[1 - i].locked) {   // a small step, not a slide
          F.step = 0; F.from.copy(F.anchor); F.locked = false;
        }
      }
      if (F.step >= 0) {
        F.step = Math.min(1, F.step + dt / .34);
        const s = smooth(F.step);
        F.at.copy(F.from).lerp(F.anim, s);
        F.at.y += Math.sin(Math.PI * s) * .05;
        if (F.step >= 1) { F.step = -1; F.locked = contact; F.anchor.copy(F.anim); F.w = contact ? 1 : 0; }
      } else if (F.locked) F.at.copy(F.anchor);
      else {
        F.w = Math.max(0, F.w - dt / .18);
        if (F.w <= 0) continue;
        F.at.copy(F.anim).lerp(F.anchor, smooth(F.w));
      }
      toRoot(F.at, _t);
      if (_t.distanceToSquared(P[F.foot]) < 1e-7) continue;
      const fx = D[F.foot].x, fy = D[F.foot].y, fz = D[F.foot].z, fw = D[F.foot].w;
      _g.set(0, 0, 0);
      twoBone(F.thigh, F.calf, F.foot, _t, null);
      setWorld(F.foot, _q.set(fx, fy, fz, fw));
    }
  }

  function kneeling(dt) {
    kneelW = damp(kneelW, kneel, 3.2, dt);
    if (kneelW < .01) return;
    // one knee on the ground: right shin lies back along the floor, left foot stays planted ahead
    const w = smooth(Math.min(1, kneelW * 1.02));
    const R_ = legs[1], L_ = legs[0];
    const thigh = OFF[R_.calf].length(), shin = OFF[R_.foot].length();
    pose.p.y += ((floor + .07 + thigh * .97) - (floor + pose.p.y * HIP)) / HIP * w;
    fk();
    _t.copy(P[R_.thigh]); _t.y = floor + .09; _t.z -= shin * .93; _t.lerp(P[R_.foot], 1 - w);
    _g.set(0, -1, .6);
    twoBone(R_.thigh, R_.calf, R_.foot, _t, _g);
    _n.set(1, 0, 0); _r.setFromAxisAngle(_n, 1.0 * w); turn(R_.foot, _r);
    _t.copy(P[L_.thigh]); _t.y = ANKLE; _t.z += thigh * .92; _t.x += .02;
    _t.lerp(P[L_.foot], 1 - w);
    const fx = D[L_.foot].x, fy = D[L_.foot].y, fz = D[L_.foot].z, fw = D[L_.foot].w;
    _g.set(.12, .5, 1);
    twoBone(L_.thigh, L_.calf, L_.foot, _t, _g);
    setWorld(L_.foot, _q.set(fx, fy, fz, fw));
    _n.set(1, 0, 0); _r.setFromAxisAngle(_n, .14 * w); turn(SPINE1, _r);
  }

  // ---------------------------------------------------------------- walking to a place
  function walkTo(target, { speed, run = false, fade = .35, face: faceAt = null } = {}) {
    let done;
    const promise = new Promise(r => { done = r; });
    const gait = find(run ? 'run' : 'walk');
    walk = { to: target.clone(), done, stage: 'go', gait, speed: speed ?? gait.speed, faceAt, fade };
    const v = push(base, gait, { fade, speed: walk.speed / gait.speed, auto: false });
    v.done = null; standing = false; sitting = false; act.want = 0;
    return { done: promise, duration: root.position.distanceTo(target) / walk.speed };
  }
  function steer(dt) {
    if (!walk) return;
    const to = walk.to;
    _a.set(to.x - root.position.x, 0, to.z - root.position.z);
    const left = _a.length();
    if (walk.stage === 'go') {
      const want = Math.atan2(_a.x, _a.z);
      turnTo(want, dt, 7);
      const stop = find(walk.speed > 2 ? 'run_stop' : 'walk_stop');
      const n = stop.frames - 1, far = stop.root ? Math.hypot(stop.root[n * 3], stop.root[n * 3 + 1]) * HIP : 0;
      if (left <= Math.max(.12, far)) {
        walk.stage = 'stop';
        walk.scale = far > .05 ? clamp(left / far, .25, 1.3) : 0;
        const v = push(base, stop, { fade: .22, loop: false }); v.done = null; v.root = false;
        walk.voice = v; walk.from = root.position.clone(); walk.stop = stop;
      } else {
        const step = Math.min(left, walk.speed * dt);
        root.position.x += _a.x / left * step; root.position.z += _a.z / left * step;
      }
    } else {
      const v = walk.voice, s = walk.stop;
      const k = v.clip === s ? clamp(v.t / s.length, 0, 1) : 1;
      const i = Math.min(s.frames - 1, k * (s.frames - 1) | 0), n = s.frames - 1;
      const total = Math.hypot(s.root[n * 3], s.root[n * 3 + 1]) || 1;
      const part = Math.hypot(s.root[i * 3], s.root[i * 3 + 1]) / total;
      root.position.x = walk.from.x + (to.x - walk.from.x) * part;
      root.position.z = walk.from.z + (to.z - walk.from.z) * part;
      if (k >= .96 || v.clip !== s) {
        const w = walk; walk = null;
        if (v.clip === s) { fromPool(base, 'idle', .45); standing = true; }
        if (w.faceAt) { worldPosition(w.faceAt, _b); turnBy(Math.atan2(_b.x - root.position.x, _b.z - root.position.z)); }
        w.done();
      }
    }
  }
  const yawOf = () => { _d.set(0, 0, 1).applyQuaternion(root.quaternion); return Math.atan2(_d.x, _d.z); };
  function turnTo(want, dt, rate) {
    const d = Math.atan2(Math.sin(want - yawOf()), Math.cos(want - yawOf()));
    root.rotateY(d * (1 - Math.exp(-rate * dt)));
  }
  /** turn on the spot with a captured turn when it is far enough to need the feet */
  function turnBy(want) {
    const d = Math.atan2(Math.sin(want - yawOf()), Math.cos(want - yawOf()));
    const deg = Math.abs(d) * 180 / Math.PI;
    if (deg < 40) { turnLeft = d; turnRate = 3; return; }
    const size = deg > 135 ? 180 : 90;
    const clip = find(`turn_${d > 0 ? 'left' : 'right'}_${size}`);
    if (!clip) { turnLeft = d; turnRate = 3; return; }
    const v = push(base, clip, { fade: .25, loop: false }); v.done = null; v.root = true;
    turnLeft = d - Math.sign(d) * size * Math.PI / 180; turnRate = 2;
  }

  function rootMotion(dt) {
    const v = newest(base);
    if (!v?.clip.root || v.root === false) return;
    const c = v.clip, a = Math.min(c.frames - 1, v.rootT * 30 | 0), b = Math.min(c.frames - 1, v.t * 30 | 0);
    const fa = v.rootT * 30 - a, fb = v.t * 30 - b;
    const at = (i, f, k) => c.root[i * 3 + k] + (c.root[Math.min(c.frames - 1, i + 1) * 3 + k] - c.root[i * 3 + k]) * f;
    const yaw0 = at(a, fa, 2);
    _a.set((at(b, fb, 0) - at(a, fa, 0)) * HIP, 0, (at(b, fb, 1) - at(a, fa, 1)) * HIP).applyAxisAngle(Y, -yaw0);
    const dyaw = at(b, fb, 2) - yaw0;
    v.rootT = v.t;
    const w = smooth(v.w);
    _a.applyQuaternion(root.quaternion);
    root.position.addScaledVector(_a, w);
    root.rotateY(dyaw * w);
  }

  // ---------------------------------------------------------------- being hit
  function hit(direction, strength = 1) {
    if (dead) return;
    _a.copy(direction).setY(0).normalize();                     // world: the way the blow pushes
    _b.copy(_a).applyQuaternion(_q.copy(root.quaternion).invert());
    _c.crossVectors(Y, _b).normalize();
    jolt.v.addScaledVector(_c, 4.2 * strength);
    jolt.pv.addScaledVector(_b, .9 * strength);
    jolt.strain = Math.min(1, jolt.strain + .8 * strength);
    face.blinkNow();
    if (strength >= 1 && !sitting && !walk) {          // a stagger: real steps, backwards if it came from the front
      pushDir.copy(_a); push_ = .75 * Math.min(1.6, strength); pushT = 0;
      const back = _b.z < 0;
      const v = push(base, find('walk'), { fade: .14, speed: back ? -1.05 : 1.05, at: rand() * .8, auto: false });
      v.done = null;
    }
  }
  function fall(direction, { clip } = {}) {
    if (dead) return { done: Promise.resolve(), duration: 0 };
    _a.copy(direction ?? _d.set(0, 0, -1).applyQuaternion(root.quaternion)).setY(0).normalize();
    _e.copy(_a).applyQuaternion(_q.copy(root.quaternion).invert());
    push_ = 0; walk = null; turnLeft = 0; gunDrop();
    act.want = 0; top.want = 0; kneel = 0;
    dead = true; deadT = 0;
    for (const h of Object.values(hands)) { h.want = 0; h.curlOn = 0; h.w = 0; h.curlW = 0; }
    // a named clip is for staged deaths; otherwise the body goes down under its own weight
    if (clip) return play(clip, { fade: .16 });
    for (let i = 0; i < base.n; i++) base.v[i].speed = 0;
    ragStart(_e);
    return { done: new Promise(r => setTimeout(r, 1800)), duration: 1.8 };
  }
  function gunDrop() { if (gun) { gun = null; } }
  function getUp(name = 'get_up') {
    dead = false;
    if (rag.on) {   // stand up where the body came to rest
      rag.on = false; rag.pose.q.set(pose.q); rag.pose.p.copy(pose.p);
      _a.set(pose.p.x * HIP, 0, pose.p.z * HIP).applyQuaternion(root.quaternion);
      root.position.add(_a); rag.pose.p.x = 0; rag.pose.p.z = 0;
    }
    const r = play(name, { fade: .5 });
    return r;
  }

  function shove(dt) {
    if (turnLeft) {
      const step = turnLeft * (1 - Math.exp(-turnRate * dt));
      root.rotateY(step); turnLeft -= step;
      if (Math.abs(turnLeft) < .002) turnLeft = 0;
    }
    if (push_ > 0) {
      pushT += dt;
      const speed = push_ * 2.4 * Math.max(0, 1 - pushT / .8);
      root.position.addScaledVector(pushDir, speed * dt);
      if (pushT > .72) { push_ = 0; fromPool(base, 'idle', .35); standing = true; }
    }
  }

  // keep whatever is lying down on the floor, not through it or over it
  function ground(dt) {
    if (!dead) { deadT = 0; return; }
    deadT += dt;
    let low = 10;
    for (let j = 0; j < N; j++) {
      if (SMALL[j]) continue;
      const radius = j === 0 ? .1 : j === HEAD ? .1 : j <= SPINE2 ? .11 : .045;
      low = Math.min(low, P[j].y - floor - radius);
    }
    // no one holds an arm up once they are gone
    const slack = smooth(clamp((deadT - 1.1) / 1.4, 0, 1));
    if (slack > 0) for (let i = 0; i < 2; i++) {
      const h = i ? hands.right : hands.left;
      if (P[h.hand].y - floor < .1) continue;
      _t.copy(P[h.hand]); _t.y += (floor + .055 - _t.y) * slack;
      _g.subVectors(P[h.fore], P[h.upper]); _g.y -= .25 * slack;
      twoBone(h.upper, h.fore, h.hand, _t, _g);
    }
    const settled = smooth(clamp((deadT - 1) / 1, 0, 1));
    const fix = low < 0 ? -low : -low * settled;
    if (Math.abs(fix) > .001) { for (let j = 0; j < N; j++) P[j].y += fix; pose.p.y += fix / HIP; }
  }

  // ---------------------------------------------------------------- death: the weight is simulated, not played
  // Sixteen points joined by the body's own lengths. It starts as the pose and speed the person had,
  // takes the blow, and the bones are then turned to follow the points.
  const RJ = ['pelvis', 'chest', 'neck', 'head', 'sL', 'eL', 'wL', 'sR', 'eR', 'wR', 'hL', 'kL', 'aL', 'hR', 'kR', 'aR'];
  const RB = [0, SPINE2, NECK, HEAD, ...['L', 'R'].flatMap(s => ['UpperArm', 'Forearm', 'Hand'].map(n => ID[`${s} ${n}`])),
    ...['L', 'R'].flatMap(s => ['Thigh', 'Calf', 'Foot'].map(n => ID[`${s} ${n}`]))];
  const RAD = [.12, .13, .08, .11, .09, .055, .045, .09, .055, .045, .11, .07, .065, .11, .07, .065];
  const R_ID = Object.fromEntries(RJ.map((n, i) => [n, i]));
  // [a, b, stiffness, floor of the distance as a share of it (0 = exact)]
  const LINKS = [['pelvis', 'hL'], ['pelvis', 'hR'], ['hL', 'hR'], ['pelvis', 'chest'], ['hL', 'chest', .6], ['hR', 'chest', .6],
    ['chest', 'neck'], ['chest', 'sL'], ['chest', 'sR'], ['sL', 'sR', .8], ['neck', 'sL'], ['neck', 'sR'], ['pelvis', 'sL', .25], ['pelvis', 'sR', .25], ['pelvis', 'neck', .5],
    ['neck', 'head'], ['chest', 'head', .12], ['sL', 'head', .06], ['sR', 'head', .06],
    ['sL', 'eL'], ['eL', 'wL'], ['sR', 'eR'], ['eR', 'wR'], ['hL', 'kL'], ['kL', 'aL'], ['hR', 'kR'], ['kR', 'aR'],
    ['sL', 'wL', 1, .45], ['sR', 'wR', 1, .45], ['hL', 'aL', 1, .42], ['hR', 'aR', 1, .42], ['kL', 'chest', 1, .65], ['kR', 'chest', 1, .65],
    ['kL', 'kR', 1, .8], ['aL', 'aR', 1, .8], ['eL', 'pelvis', 1, .55], ['eR', 'pelvis', 1, .55]]
    .map(([a, b, k = 1, min = 0]) => ({ a: R_ID[a], b: R_ID[b], k, min, len: 0 }));
  const rag = { on: false, w: 0, t: 0, acc: 0, x: RJ.map(() => new V3()), old: RJ.map(() => new V3()), was: RJ.map(() => new V3()), had: false, lastDt: 1 / 60, pose: makePose(), still: 0 };
  function remember(dt) { for (let i = 0; i < RB.length; i++) rag.was[i].copy(P[RB[i]]); rag.had = true; rag.lastDt = dt; }
  function ragStart(dir) {   // dir: root space, flat, the way the blow drives
    const h = 1 / 90;
    fk();
    for (let i = 0; i < RB.length; i++) {
      const x = rag.x[i].copy(P[RB[i]]);
      _a.set(0, 0, 0);
      if (rag.had) _a.subVectors(x, rag.was[i]).divideScalar(rag.lastDt).clampLength(0, 3);
      const high = clamp((x.y - floor) / 1.6, 0, 1);
      _a.addScaledVector(dir, (.35 + 2.3 * high * high) * (.85 + rand() * .3));
      _a.x += (rand() - .5) * .35; _a.z += (rand() - .5) * .35;
      rag.old[i].copy(x).addScaledVector(_a, -h);
    }
    // the legs give way first: knees go forward, hips drop
    _b.set(0, 0, 1).applyQuaternion(D[0]).setY(0).normalize();
    for (const k of [R_ID.kL, R_ID.kR]) rag.old[k].addScaledVector(_b, -h * (1.1 + rand() * .8));
    rag.old[R_ID.pelvis].y += h * .7;
    for (const l of LINKS) l.len = rag.x[l.a].distanceTo(rag.x[l.b]) * (l.min || 1);
    rag.pose.q.set(pose.q); rag.pose.p.copy(pose.p);
    rag.on = true; rag.w = 1; rag.t = 0; rag.acc = 0; rag.still = 0;
  }
  function ragStep(h) {
    let moving = 0;
    for (let i = 0; i < RB.length; i++) {
      const x = rag.x[i], o = rag.old[i];
      _a.subVectors(x, o).multiplyScalar(.992);
      moving = Math.max(moving, _a.lengthSq());
      o.copy(x); x.add(_a); x.y -= 9.81 * h * h;
    }
    for (let it = 0; it < 6; it++) {
      for (let c = 0; c < LINKS.length; c++) {
        const l = LINKS[c], a = rag.x[l.a], b = rag.x[l.b];
        _a.subVectors(b, a);
        const d = _a.length();
        if (d < 1e-5 || l.min && d >= l.len) continue;
        _a.multiplyScalar((d - l.len) / d * .5 * l.k);
        a.add(_a); b.sub(_a);
      }
      // knees only fold one way
      _b.subVectors(rag.x[R_ID.hL], rag.x[R_ID.hR]);
      _c.subVectors(rag.x[R_ID.chest], rag.x[R_ID.pelvis]);
      _b.cross(_c).normalize();                                 // the way the belly faces
      for (let s = 0; s < 2; s++) {
        const hip = rag.x[s ? R_ID.hR : R_ID.hL], knee = rag.x[s ? R_ID.kR : R_ID.kL], ankle = rag.x[s ? R_ID.aR : R_ID.aL];
        _d.addVectors(hip, ankle).multiplyScalar(.5);
        const out = _e.subVectors(knee, _d).dot(_b);
        if (out < .01) { knee.addScaledVector(_b, (.01 - out) * .6); ankle.addScaledVector(_b, -(.01 - out) * .15); }
      }
      for (let i = 0; i < RB.length; i++) {
        const x = rag.x[i], low = floor + RAD[i];
        if (x.y < low) {
          x.y = low;
          const o = rag.old[i];                                 // cloth on ground grips
          o.x += (x.x - o.x) * .22; o.z += (x.z - o.z) * .22; o.y += (x.y - o.y) * .5;
        }
      }
    }
    rag.still = moving < 2e-5 ? rag.still + h : 0;
  }
  const rq1 = new Qt(), rq2 = new Qt(), ex = new V3(), ey = new V3(), ez = new V3(), fx = new V3(), fy = new V3(), fz = new V3(), rm = new M4(), ro = new V3();
  function frameQ(out, up, side) {
    ey.copy(up).normalize(); ex.copy(side).addScaledVector(ey, -side.dot(ey)).normalize(); ez.crossVectors(ex, ey);
    return out.setFromRotationMatrix(rm.makeBasis(ex, ey, ez));
  }
  /** turn `j` so the body frame it has now (up: a to b, side: r to l) matches the points */
  function follow(j, a, b, l, r, share = 1) {
    frameQ(rq1, fy.subVectors(P[RB[b]], P[RB[a]]), fx.subVectors(P[RB[l]], P[RB[r]])).invert();
    frameQ(rq2, fz.subVectors(rag.x[b], rag.x[a]), ro.subVectors(rag.x[l], rag.x[r])).multiply(rq1);
    if (share < 1) rq2.slerp(rq1.identity(), 1 - share);
    turn(j, rq2);
  }
  function aimBone(j, child, from, to) {
    _a.subVectors(P[child], P[j]).normalize(); _b.subVectors(rag.x[to], rag.x[from]).normalize();
    _r.setFromUnitVectors(_a, _b); turn(j, _r);
  }
  function ragPose(dt) {
    rag.t += dt;
    if (rag.still < .5 && rag.t < 8) for (rag.acc += dt; rag.acc >= 1 / 90; rag.acc -= 1 / 90) ragStep(1 / 90);
    pose.q.set(rag.pose.q); pose.p.copy(rag.pose.p);
    fk();
    follow(0, R_ID.pelvis, R_ID.chest, R_ID.hL, R_ID.hR);
    pose.p.set(rag.x[0].x / HIP, (rag.x[0].y - floor) / HIP, rag.x[0].z / HIP); fk();
    follow(SPINE1, R_ID.chest, R_ID.neck, R_ID.sL, R_ID.sR);
    aimBone(SPINE1, NECK, R_ID.chest, R_ID.neck);
    aimBone(NECK, HEAD, R_ID.neck, R_ID.head);
    for (const [s, sh, el, wr, hp, kn, an] of SIDES) {
      aimBone(RB[sh], RB[el], sh, el); aimBone(RB[el], RB[wr], el, wr);
      aimBone(RB[hp], RB[kn], hp, kn); aimBone(RB[kn], RB[an], kn, an);
    }
  }
  const SIDES = [['L', 4, 5, 6, 10, 11, 12], ['R', 7, 8, 9, 13, 14, 15]];

  // ---------------------------------------------------------------- write it to the skeleton
  function write() {
    for (let j = 0; j < N; j++) {
      const b = bones[j];
      if (!b) continue;
      local(j, b.quaternion).premultiply(pre[j]).multiply(R[j]);
    }
    bones[0].position.copy(P[0]).applyMatrix4(holderInv);
    for (let i = 0; i < eyes.length; i++) {
      // eyes hang from the head bone: their rest turn inside it, then the gaze
      _q.setFromAxisAngle(Y, lookState.ey);
      _q2.setFromAxisAngle(_a.set(1, 0, 0), -lookState.ep);
      eyes[i].bone.quaternion.copy(headInvRest).multiply(_q).multiply(_q2).multiply(eyes[i].rest);
    }
  }

  // ---------------------------------------------------------------- one frame
  function update(dt, camera) {
    dt = Math.min(.05, Math.max(1e-4, dt || 1 / 60));
    time += dt;
    // how fast the game moved us since last time
    const moved = Math.hypot(root.position.x - lastRoot.x, root.position.z - lastRoot.z);
    rootSpeed = first || moved > 1 ? 0 : damp(rootSpeed, moved / dt, 10, dt);

    shove(dt);
    steer(dt);
    advance(base, dt); advance(act, dt); advance(top, dt);
    root.updateMatrixWorld();
    rootMotion(dt);
    root.updateMatrixWorld();
    inv.copy(root.matrixWorld).invert();
    lastRoot.copy(root.position);

    composite(base, pose);
    act.w = clamp(act.w + (act.want ? dt : -dt) * act.rate, 0, 1);
    if (act.w > 0 && act.n) {
      composite(act, acc);
      blend(acc, quiet, CALM[cue] ?? .2, ARMS);
      // over walking or anything that is not plain standing, only the top half gestures
      const v = newest(base), full = !walk && POOLS.idle.includes(v.clip.name);
      act.full = damp(act.full ?? (full ? 1 : 0), full ? 1 : 0, 5, dt);
      const w = smooth(act.w);
      for (let j = 0; j < N; j++) {
        const k = w * (UPPER[j] + (1 - UPPER[j]) * act.full);
        if (k > 0) blendBone(pose.q, acc.q, j, k);
      }
      pose.p.lerp(acc.p, w * act.full);
    } else if (!act.want) act.n = 0;
    top.w = clamp(top.w + (top.want ? dt : -dt) * top.rate, 0, 1);
    if (top.w > 0 && top.n) { composite(top, acc); blend(pose, acc, smooth(top.w), UPPER); }
    else if (!top.want) top.n = 0;

    if (rag.on) {
      ragPose(dt);
      lookState.ey = damp(lookState.ey, 0, 2, dt); lookState.ep = damp(lookState.ep, -.1, 2, dt);
      carryProps(); write();
      face.update(dt, gazeOut, true, 0);
      root.userData.speaking = 0;
      return;
    }
    if (rag.w > 0) { rag.w = Math.max(0, rag.w - dt * 1.6); blend(pose, rag.pose, smooth(rag.w)); }

    // hips keep the weight of a blow
    pose.p.x += jolt.p.x * .35 / HIP; pose.p.z += jolt.p.z * .35 / HIP; pose.p.y -= jolt.p.length() * .25 / HIP;
    fk();
    kneeling(dt);

    listen(dt);
    jolts(dt);
    if (!dead) breathe(dt, face.out.motion.breath);
    lookAround(dt);

    hands.left.want = hands.right.want = 0;
    hands.left.curlOn = hands.left.prop ? 1 : 0; hands.right.curlOn = hands.right.prop ? 1 : 0;
    if (!dead) {
      gestureGoals(dt);
      if (gun) gunPose(dt);
    }
    applyArm(hands.left, dt);
    applyArm(hands.right, dt);
    plant(dt);
    ground(dt);
    carryProps();
    write();
    face.update(dt, gazeOut, dead, jolt.strain);
    root.userData.speaking = face.out.speaking;
    remember(dt);
    first = false;
  }

  // reach(), shield(), cup(): where the hands are asked to be this frame
  const rq = new Qt(), along = new V3(), palm = new V3(), at_ = new V3(), pole_ = new V3();
  function gestureGoals(dt) {
    shieldW = damp(shieldW, shield, 7, dt);
    if (shield > 0) {
      at_.set(.05, .09, .2).applyQuaternion(D[HEAD]).add(P[HEAD]);
      along.set(-1, .28, .05).normalize(); palm.set(0, -.35, 1).normalize();
      handGoal(hands.left, at_, along, palm, .12, 9, pole_.set(.7, -.45, .2));
      _r.setFromAxisAngle(Y, -.28 * shieldW); turn(HEAD, _r);
      _n.set(1, 0, 0).applyQuaternion(D[HEAD]); _r.setFromAxisAngle(_n, .16 * shieldW); turn(HEAD, _r);
      _r.setFromAxisAngle(_n, .07 * shieldW); turn(SPINE2, _r);
    }
    if (cup > 0) for (let i = 0; i < 2; i++) {
      const h = i ? hands.right : hands.left;
      at_.copy(P[NECK]); at_.x = h.x * .075; at_.y -= .27; at_.z += .22;
      along.set(-h.x * .38, .06, .92).normalize(); palm.set(-h.x * .25, 1, -.08).normalize();
      handGoal(h, at_, along, palm, [.2, .3, .38, .44, .5], 5);
      if (i) { _n.set(1, 0, 0).applyQuaternion(D[HEAD]); _r.setFromAxisAngle(_n, .12); turn(NECK, _r); }
    }
    for (let i = 0; i < 2; i++) {
      const h = i ? hands.right : hands.left, t = h.reach;
      if (!t) continue;
      const pos = t.isVector3 ? t : t.isObject3D ? t.getWorldPosition(_d) : t.position;
      toRoot(pos, at_);
      _q3.copy(root.quaternion).invert();
      // how a hand arrives when nobody says: fingers along the reach, thumb up, palm a little skyward
      if (t.along) along.copy(t.along).applyQuaternion(_q3).normalize();
      else { along.subVectors(at_, P[h.upper]); along.y *= .35; along.normalize(); }
      if (t.palm) palm.copy(t.palm).applyQuaternion(_q3).normalize();
      else palm.set(-h.x * .65, .75, 0).normalize();
      at_.addScaledVector(along, -.075).addScaledVector(palm, -.02);     // the wrist stops short of what the palm touches
      handGoal(h, at_, along, palm, null, 4);
      if (t.quaternion && !t.isVector3) {
        const q = t.isObject3D ? t.getWorldQuaternion(rq) : rq.copy(t.quaternion);
        h.rot.copy(_q3.copy(root.quaternion).invert().multiply(q)).multiply(h.frameInv);
      }
      h.want = h.reachW;
      if (t.curl !== undefined) setCurl(h, t.curl);
    }
  }

  // a listener takes in what they hear: a small nod when the speaker finishes a phrase
  function listen(dt) {
    const speaker = lookState.target?.userData?.speaking;
    if (speaker === undefined || !cue.startsWith('listen')) { heard = 0; return; }
    if (speaker > .08) { heard += dt; quietFor = 0; }
    else {
      quietFor += dt;
      if (quietFor > .28 && heard > .5) { if (rand() < .65) nodT = 0; heard = 0; }
    }
  }

  root.userData.headBone = person.bones['Bip01 Head'];

  const api = {
    play,
    act: actCue,
    stop: stopAct,
    feel: (name, weight = 1, seconds = 1.2) => face.feel(name, weight, seconds),
    look(target, weight = 1) {
      if (target) lookState.target = target.isVector3 ? (lookState.own ??= new V3()).copy(target) : target;
      else lookState.target = null;
      lookState.weight = target ? weight : 0;
    },
    say: (curves, time, how) => face.say(curves, time, how),
    reach(hand, target, weight = 1) {
      const h = hands[hand] ?? hands.right;
      h.reach = target ?? null; h.reachW = weight;
    },
    hold: holdProp,
    hit,
    fall,
    getUp,
    walkTo,
    face(target) { worldPosition(target, _b); turnBy(Math.atan2(_b.x - root.position.x, _b.z - root.position.z)); },
    aim(target) { if (gun) gun.aim = target ? (target.isVector3 ? target.clone() : target) : null; },
    fire(strength = 1) { if (gun && gun.reload < 0) { gun.kv += (gun.rifle ? 1.9 : 2.4) * strength; jolt.strain = Math.min(.45, jolt.strain + .25); } },
    reload() {
      let done;
      const promise = new Promise(r => { done = r; });
      if (gun && gun.reload < 0) { gun.reload = 0; gun.done = done; } else done();
      return { done: promise, duration: RELOAD };
    },
    shield(on = true) { shield = on ? 1 : 0; },
    cup(on = true) { cup = on ? 1 : 0; },
    update,
    dispose() { base.n = act.n = top.n = 0; },
    get dead() { return dead; },
    get state() { return { clip: newest(base)?.clip.name, act: act.want ? newest(act)?.clip.name : null, dead, rootSpeed }; },
    /** for tools: where a joint is now, in world metres */
    joint: (name, out) => toWorld(P[ID[name]], out),
  };
  // the calls the contract does not list yet, straight onto the person
  for (const key of ['walkTo', 'face', 'aim', 'fire', 'reload', 'shield', 'cup', 'getUp', 'stop']) person[key] ??= api[key];
  return api;
}

function basis(out, along, side) {
  const x = _bx.copy(along).normalize();
  const y = _by.copy(side).addScaledVector(x, -side.dot(x)).normalize();
  return out.setFromRotationMatrix(_bm.makeBasis(x, y, _bz.crossVectors(x, y)));
}
const _bx = new V3(), _by = new V3(), _bz = new V3(), _bm = new M4();
