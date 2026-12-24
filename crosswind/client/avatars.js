import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createFlash } from './taggers.js';
import { dressWorker, rain } from './worker-kit.js';
import { nearLamps } from './lamp-grid.js';
import { clearPath } from '../shared/physics.js';

// Players are the shared cast (kit/people): strikers against company men. The kit acts
// (gait, aim, reload, hits, falls); here it is driven from the server's state and fitted
// to the hit zones in shared/physics.js (eye 1.55 standing, 1.02 crouched).
export const layers = { near: 1, mirror: 2, shadow: 3 };
const farRange = 18;
// Strikers are dockers and tram men in work clothes; the Company watch wear long coats. A side
// is not a team letter: on a hold night the player, a striker, spawns as team b.
// The boy in the balloon's basket (rider(), below): one of the company's soldiers, bare-headed.
const RIDER = 3;
const cast = { strikers: ['striker_1', 'striker_2', 'townsfolk_5', 'crew_2'], company: [1, 2, 3, 4].map(i => 'company_' + i) };
/** 'strikers' or 'company' from either spelling; without one, the old rule by team letter. */
export const sideOf = (team, side) => side ? (String(side).toLowerCase() === 'company' ? 'company' : 'strikers') : team === 'b' ? 'company' : 'strikers';

// A model file that fails once is fetched again. This is done at the fetch itself, because the
// kit keeps a failed load for good.
export function retrying(fetch, base, pause = 300) {
  return async (input, init) => {
    const url = String(input?.url ?? input);
    if (!url.includes(base)) return fetch(input, init);
    for (let attempt = 1; ; attempt++) {
      try {
        const response = await fetch(input, init);
        if (!response.ok) throw new Error(url + ' answered ' + response.status);
        return new Response(await response.arrayBuffer(), { status: 200, headers: response.headers });
      } catch (error) {
        if (attempt >= 4) throw new Error(url.slice(url.lastIndexOf('/') + 1) + ' did not load: ' + error.message, { cause: error });
        await new Promise(done => setTimeout(done, pause * attempt * attempt));
      }
    }
  };
}
// The kit is imported when first wanted, so the server and the tests need not resolve it.
let kit, loading;
/**
 * Rejects when a person cannot be loaded, after retries: a match must never start without bodies.
 * @param {{ headless?: boolean, renderer?: any }} [options]
 */
export function loadHumans({ headless = typeof window === 'undefined', renderer } = {}) {
  if (headless && !renderer) return Promise.resolve();
  if (loading) return loading;
  loading = import('../../kit/people/people.js').then(async module => {
    if (renderer) module.setRenderer(renderer);
    const names = [...cast.strikers, ...cast.company];
    const fetch = globalThis.fetch;
    globalThis.fetch = retrying(fetch, module.assetBase());
    try {
      await Promise.all(/** @type {const} */ (['near', 'far']).map(lod => module.preload(names, { lod })));
    } finally {
      globalThis.fetch = fetch;
    }
    kit = module;
  }).catch(error => {
    loading = null;
    throw new Error('The players could not be loaded (' + error.message + '). Reload the page to try again.', { cause: error });
  });
  // Whoever awaits it hears of a failure; a call that only starts the load must not throw unheard.
  loading.catch(error => console.error(error));
  return loading;
}

const groundMat = new THREE.MeshBasicMaterial({
  vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1,
});

// One translucent draw for the body's diffuse shadow and two independently
// planted soles. Keep the projection in actor space so yaw does not pull a
// supporting foot's shadow around while the opposite foot steps.
const rim = Array.from({ length: 16 }, (_, i) => {
  const a = i * Math.PI / 8;
  return [Math.cos(a), Math.sin(a)];
});
const fanSize = rim.length + 1;
function contactGeometry() {
  const geometry = new THREE.BufferGeometry();
  const position = new THREE.Float32BufferAttribute(new Float32Array(3 * fanSize * 3), 3);
  const color = new THREE.Float32BufferAttribute(new Float32Array(3 * fanSize * 4), 4);
  const indices = [];
  for (let id = 0; id < 3; id++) {
    const center = id * fanSize;
    for (let i = 0; i < rim.length; i++) {
      indices.push(center, center + 1 + (i + 1) % rim.length, center + 1 + i);
    }
    for (let i = 0; i < fanSize; i++) color.setXYZW(center+i, .012, .018, .032, 0);
  }
  geometry.setAttribute('position', position.setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute('color', color.setUsage(THREE.DynamicDrawUsage));
  geometry.setIndex(indices);
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1.45);
  return geometry;
}

function projectShadow(geometry, id, x, z, rx, rz, yaw, alpha) {
  const center = id * fanSize;
  const { position, color } = geometry.attributes;
  const c = Math.cos(yaw), s = Math.sin(yaw);
  position.setXYZ(center, x, 0, z);
  color.setW(center, alpha);
  for (let i = 0; i < rim.length; i++) {
    const dx = rx * rim[i][0], dz = rz * rim[i][1];
    position.setXYZ(center + i + 1, x + c * dx + s * dz, 0, z + c * dz - s * dx);
  }
}
const clamp = THREE.MathUtils.clamp;
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

// Metres a second each captured gait covers at full size, and its cycle in seconds.
const gaits = {
  f: { walk: [1.22, 1.2], walk_fast: [1.54, 1.033], run: [2.93, 0.767] },
  m: { walk: [1.01, 1.2], walk_fast: [1.5, 1.067], run: [3.07, 0.733] },
};
// Where each period gun is held, in its own space (muzzle -z): the palm on the grip, the
// palm under the fore-end, and where the magazine and bolt are worked (public/fp/guns-world.glb).
const hold = (grip, fore, mag, bolt) => ({ type: 'rifle', grip, fore, mag, bolt, forward: [0, 0, -1] });
const holds = {
  pulse: { type: 'pistol', grip: [0, -0.055, 0.085], forward: [0, 0, -1] },
  gust: hold([0, -0.07, 0.108], [0, -0.075, -0.15], [0, -0.1, -0.025], [0.02, 0.065, 0.05]),
  vector: hold([0, -0.06, 0.112], [0, -0.03, -0.2], [0, -0.085, -0.035], [0.028, 0.02, -0.02]),
  prism: hold([0, -0.055, 0.12], [0, -0.028, -0.23], [0, -0.09, -0.02], [0.04, 0, 0.05]),
  // The coach gun breaks open: both "magazine" and "bolt" are at the breech.
  coach: hold([0, -0.05, 0.12], [0, -0.02, -0.19], [0, 0.01, 0.01], [0.02, 0.03, 0.02]),
};

// The watch's lanterns burn on the man (worker-kit.js). Each lights its own bearer through the
// bodies' shader (lamp-grid.js, nearLamps) and lays a faint pool at his feet. The one nearest the eye
// also lights the street: one light for all of them, in the scene before its materials are compiled,
// and only moved and dimmed after.
const lanterns = new Set(), lamped = new WeakSet();
const LAMP = 1.4;
// What every man on his feet looks up at, while `on`: the boy going up (nights/Wednesday.js).
export const skyward = { on: false, at: new THREE.Vector3() };
// Where the player's own eye is, so that a mate waiting beside him can look round at him.
const viewer = new THREE.Vector3(1e9, 0, 0);
// The pools are one draw for all of them: a disc, bright in the middle and nothing at its edge.
function lanternPools() {
  const radius = 0.95, disc = new THREE.RingGeometry(0, radius, 24, 4).rotateX(-Math.PI / 2);
  const place = disc.getAttribute('position'), warm = new THREE.Color(1, 0.46, 0.13);
  const shade = Array.from({ length: place.count }, (_, i) => {
    const out = 1 - (place.getX(i) ** 2 + place.getZ(i) ** 2) / radius ** 2;
    return warm.clone().multiplyScalar(0.07 * Math.max(0, out) ** 2).toArray();
  });
  disc.setAttribute('color', new THREE.Float32BufferAttribute(shade.flat(), 3));
  const pools = new THREE.InstancedMesh(disc, new THREE.MeshBasicMaterial({
    vertexColors: true, transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending,
    polygonOffset: true, polygonOffsetFactor: -2 }), nearLamps.value.length);
  pools.name = 'Lantern pools';
  pools.frustumCulled = false;
  pools.count = 0;
  return pools;
}
function lampFor(scene) {
  if (lamped.has(scene)) return;
  lamped.add(scene);
  const light = new THREE.PointLight(0xff9c4a, 0, 6, 2);
  light.name = 'Lantern light';
  const pools = lanternPools(), under = new THREE.Matrix4();
  scene.add(light, pools);
  const before = scene.onBeforeRender;
  scene.onBeforeRender = function (renderer, drawn, camera, target) {
    before.call(this, renderer, drawn, camera, target);
    // The road's mirror looks from below: it keeps the choice made for the eye.
    if (/reflected/i.test(camera.name)) return;
    viewer.copy(camera.position);
    let best = null, near = Infinity, count = 0;
    for (const flame of lanterns) {
      const lit = flame(scene);
      if (!lit) continue;
      const [at, street] = lit;
      if (count < nearLamps.value.length) {
        nearLamps.value[count].set(at.x, at.y, at.z, 1);
        pools.setMatrixAt(count++, under.makeTranslation(at.x, street + 0.015, at.z));
      }
      const d = camera.position.distanceToSquared(at);
      if (d < near) { near = d; best = at; }
    }
    for (let i = count; i < nearLamps.value.length; i++) nearLamps.value[i].w = 0;
    pools.count = count;
    pools.instanceMatrix.needsUpdate = true;
    if (best) light.position.copy(best);
    light.intensity = best ? LAMP : 0;
    light.updateMatrixWorld();
  };
}

// How far a kneeling man bends over his work, in radians.
const KNEEL_LEAN = 0.55;

const up = new THREE.Vector3(0, 1, 0);

// One person at two levels of detail. The near one acts; the far one copies its bones and
// is also what casts the shadow and shows in the puddles.
function createBody(side, variant) {
  const name = cast[side][variant];
  const near = kit.createPerson(name, { lod: 'near' }), far = kit.createPerson(name, { lod: 'far' });
  near.root.updateMatrixWorld(true);
  // Head bone at 1.52 m puts the crown inside the server's head zone.
  const scale = 1.52 / near.bones['Bip01 Head'].getWorldPosition(new THREE.Vector3()).y;
  for (const person of [near, far]) {
    person.root.scale.setScalar(scale);
    person.root.rotation.y = Math.PI;
  }
  // A striker's flat cap takes the place of any knitted one, and nobody hides his face.
  if (side === 'strikers') for (const mesh of [...near.meshes, ...far.meshes]) if (['knit', 'scarf'].includes(mesh.material.name)) mesh.removeFromParent();
  near.root.updateMatrixWorld(true);
  const ankle = ['L', 'R'].map(s => near.bones[`Bip01 ${s} Foot`].getWorldPosition(new THREE.Vector3()).y);
  const worn = dressWorker(near);
  const copies = Object.entries(far.bones).filter(([key]) => near.bones[key]).map(([key, bone]) => [bone, near.bones[key]]);
  const caps = worn?.cap ? [worn.cap] : [];
  for (const mesh of [...near.meshes, ...far.meshes]) {
    if (mesh.material.name === 'cap') caps.push(mesh);
  }
  for (const mesh of near.meshes) mesh.castShadow = false;
  let away;
  function range(distance) {
    const next = distance > farRange;
    if (next === away) return;
    away = next;
    for (const mesh of near.meshes) mesh.visible = !away;
    // Close up his cap and bag are for the camera alone: two draws fewer in shadow and puddle.
    for (const mesh of [worn?.cap, worn?.kit]) mesh?.layers.set(away ? 0 : layers.near);
    for (const mesh of near.meshes) mesh.layers.set(layers.near);
    for (const mesh of far.meshes) {
      if (away) mesh.layers.set(0);
      else {
        mesh.layers.set(layers.shadow);
        mesh.layers.enable(layers.mirror);
      }
    }
  }
  range(0);
  function mirror() {
    far.root.position.copy(near.root.position);
    far.root.quaternion.copy(near.root.quaternion);
    for (const [to, from] of copies) {
      to.position.copy(from.position);
      to.quaternion.copy(from.quaternion);
    }
  }
  return {
    near, far, scale, ankle, range, mirror, caps, cap: worn?.cap, band: worn?.band, sex: near.spec.sex === 'm' ? 'm' : 'f', lantern: worn?.lantern, skirt: worn?.kit?.morphTargetInfluences,
    dispose() {
      // The person frees the skeletons it was made with, not those of what was put on him.
      worn?.cap?.skeleton.dispose();
      worn?.kit.skeleton.dispose();
      near.dispose();
      far.dispose();
    },
  };
}

// Stand the same body up again. Building a new one is work of its own, and at a round's start
// all ten would be built in one frame. The kit cannot yet reset a person, so its own getting up
// is run to the end at once, unseen.
function revive({ near }) {
  near.hold(null, 'right');
  near.reach('right', null);
  near.reach('left', null);
  near.getUp('idle');
  near.root.position.set(0, 0, 0);
  near.root.rotation.set(0, Math.PI, 0);
  // Fourteen of the kit's longest steps carry the ragdoll's pose and the clip fade out.
  for (let i = 0; i < 14; i++) near.update(0.05);
  near.root.position.set(0, 0, 0);
}

// Crouching, on top of whatever the kit is doing: the hips drop and the legs fold under
// them, the chest leans while arms and head keep their direction, so the gun still points
// where the server says and the hands stay on it.
const _p = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3();
const _d = new THREE.Vector3(), _e = new THREE.Vector3(), _q = new THREE.Quaternion(), _r = new THREE.Quaternion();
const _right = new THREE.Vector3(), _forward = new THREE.Vector3(), _shoulder = new THREE.Vector3();
const footWas = [new THREE.Vector3(), new THREE.Vector3()], footTurn = [new THREE.Quaternion(), new THREE.Quaternion()];
function turnBone(bone, rotation) {
  bone.parent.getWorldQuaternion(_r);
  bone.quaternion.premultiply(_q.copy(_r).invert().multiply(rotation).multiply(_r));
  bone.updateWorldMatrix(false, true);
}
const swing = new THREE.Quaternion();
function swingTo(bone, child, target) {
  bone.getWorldPosition(_d);
  child.getWorldPosition(_e).sub(_d).normalize();
  turnBone(bone, swing.setFromUnitVectors(_e, _c.copy(target).sub(_d).normalize()));
}
// The kit holds a gun with the elbows winged out. Turn each arm about the line from shoulder to
// wrist until the elbow hangs lower: the hands stay where they are, on the gun.
const swivel = new THREE.Quaternion(), wrist = new THREE.Quaternion(), TUCK = 0.5;
function tuck(near) {
  near.root.updateWorldMatrix(true, true);
  for (const side of ['R', 'L']) {
    const upper = near.bones[`Bip01 ${side} UpperArm`], fore = near.bones[`Bip01 ${side} Forearm`], hand = near.bones[`Bip01 ${side} Hand`];
    upper.getWorldPosition(_a);
    fore.getWorldPosition(_b).sub(_a);
    hand.getWorldPosition(_c).sub(_a).normalize();
    _b.addScaledVector(_c, -_b.dot(_c));
    _d.copy(_c).multiplyScalar(_c.y).setY(_d.y - 1);
    const angle = Math.atan2(_e.crossVectors(_b, _d).dot(_c), _b.dot(_d));
    hand.getWorldQuaternion(wrist);
    turnBone(upper, swivel.setFromAxisAngle(_c, angle * TUCK));
    hand.parent.getWorldQuaternion(hand.quaternion).invert().multiply(wrist);
    hand.updateWorldMatrix(false, true);
  }
}
/** Returns how far the shoulders moved, in world metres. */
function stoop(body, drop, lean, facing) {
  const { bones, root } = body.near;
  root.updateWorldMatrix(true, true);
  _forward.set(-Math.sin(facing), 0, -Math.cos(facing));
  _right.set(Math.cos(facing), 0, -Math.sin(facing));
  const clavicles = [bones['Bip01 L Clavicle'], bones['Bip01 R Clavicle']];
  clavicles[0].getWorldPosition(_shoulder);
  const legs = ['L', 'R'].map(s => [bones[`Bip01 ${s} Thigh`], bones[`Bip01 ${s} Calf`], bones[`Bip01 ${s} Foot`]]);
  for (const [i, [, , foot]] of legs.entries()) {
    foot.getWorldPosition(footWas[i]);
    foot.getWorldQuaternion(footTurn[i]);
  }
  const pelvis = bones['Bip01 Pelvis'];
  pelvis.getWorldPosition(_p).addScaledVector(_forward, -0.3 * drop);
  _p.y -= drop;
  pelvis.position.copy(pelvis.parent.worldToLocal(_p));
  pelvis.updateWorldMatrix(false, true);
  const bend = new THREE.Quaternion().setFromAxisAngle(_right, -lean / 2);
  turnBone(bones['Bip01 Spine'], bend);
  turnBone(bones['Bip01 Spine1'], bend);
  bend.setFromAxisAngle(_right, lean);
  // The arms and head hang from the neck: turning it back keeps the gun level.
  turnBone(bones['Bip01 Neck'], bend);
  for (const [i, leg] of legs.entries()) stand(leg, footWas[i], footTurn[i]);
  return clavicles[0].getWorldPosition(_p).sub(_shoulder);
}
/** Folds one leg (thigh, calf, foot) so that its ankle is at `ankle`, the foot turned as `turn`;
 * knees go along _forward. */
function stand(leg, ankle, turn) {
  const [thigh, calf, foot] = leg;
  thigh.getWorldPosition(_a);
  calf.getWorldPosition(_b);
  foot.getWorldPosition(_c);
  const l1 = _a.distanceTo(_b), l2 = _b.distanceTo(_c);
  const way = ankle.clone().sub(_a);
  const distance = clamp(way.length(), Math.abs(l1 - l2) + 0.01, (l1 + l2) * 0.998);
  way.normalize();
  const out = _forward.clone().addScaledVector(way, -_forward.dot(way)).normalize();
  const along = (l1 * l1 - l2 * l2 + distance * distance) / (2 * distance);
  const knee = _a.clone().addScaledVector(way, along).addScaledVector(out, Math.sqrt(Math.max(0, l1 * l1 - along * along)));
  swingTo(thigh, calf, knee);
  swingTo(calf, foot, ankle);
  foot.parent.getWorldQuaternion(_r);
  foot.quaternion.copy(_r.invert().multiply(turn));
  foot.updateWorldMatrix(false, true);
}

// A foot on the road stays where it landed while the body goes on over it. The kit has one walk:
// sideways the legs only turn so far towards the way he goes, and backwards it is played in reverse.
const STANCE = 0.035, REACH = 0.34;
function holdFeet(body, locks, ground, moving, step, facing) {
  const { bones, root } = body.near;
  root.updateWorldMatrix(true, true);
  _forward.set(-Math.sin(facing), 0, -Math.cos(facing));
  for (const [i, s] of ['L', 'R'].entries()) {
    const leg = [bones[`Bip01 ${s} Thigh`], bones[`Bip01 ${s} Calf`], bones[`Bip01 ${s} Foot`]];
    const lock = locks[i], foot = leg[2];
    foot.getWorldPosition(footWas[i]);
    if (moving && footWas[i].y - ground < body.ankle[i] + STANCE) {
      if (!lock.held) lock.at.copy(footWas[i]).add(lock.off);
      lock.held = true;
      lock.off.subVectors(lock.at, footWas[i]).setY(0);
      // Dragged too far it lets go; a jump across the map leaves nothing behind.
      if (lock.off.length() > REACH) {
        lock.held = false;
        if (lock.off.length() > 1) lock.off.set(0, 0, 0);
        else lock.off.setLength(REACH);
      }
    } else lock.held = false;
    if (!lock.held) lock.off.multiplyScalar(Math.exp(-16 * step));
    if (lock.off.lengthSq() < 1e-5) continue;
    foot.getWorldQuaternion(footTurn[i]);
    stand(leg, footWas[i].add(lock.off), footTurn[i]);
  }
}

// A round that lands knocks him: the hips go back and down, one shoulder is thrown round, the head
// snaps and the fore hand comes off the gun. Laid over whatever the kit does, then gone.
const FLINCH = 0.45;
const flinchAt = t => t < 0.05 ? t / 0.05 : Math.max(0, 1 - (t - 0.05) / (FLINCH - 0.05)) ** 1.6;
const rock = new THREE.Vector3(), turn = new THREE.Quaternion(), handAt = new THREE.Vector3(), handTurn = new THREE.Quaternion();
const gunAt = new THREE.Vector3(), gunTurn = new THREE.Quaternion();
/** `push` is the world way the round drives; `way` which shoulder goes; `gun` rides the right hand. */
function knock(near, push, way, a, gun) {
  const { bones, root } = near;
  root.updateWorldMatrix(true, true);
  const hand = bones['Bip01 R Hand'];
  if (gun) hand.getWorldPosition(handAt), hand.getWorldQuaternion(handTurn).invert();
  rock.crossVectors(up, push).normalize();
  const bend = (bone, axis, angle) => turnBone(bones[bone], turn.setFromAxisAngle(axis, angle * a));
  bend('Bip01 Spine', rock, 0.3);
  bend('Bip01 Spine', push, 0.24 * way);
  bend('Bip01 Spine1', up, 0.7 * way);
  bend('Bip01 Head', rock, 0.55);
  bend('Bip01 Head', push, 0.3 * way);
  bend('Bip01 L UpperArm', push, -1.1);
  bend('Bip01 R UpperArm', push, 0.3);
  if (!gun) return;
  // The gun goes where the hand that holds it went.
  gun.parent.updateWorldMatrix(true, false);
  hand.getWorldQuaternion(turn).multiply(handTurn);
  gun.getWorldPosition(gunAt).sub(handAt).applyQuaternion(turn).add(hand.getWorldPosition(rock));
  gun.getWorldQuaternion(gunTurn).premultiply(turn);
  gun.position.copy(gun.parent.worldToLocal(gunAt));
  gun.quaternion.copy(gun.parent.getWorldQuaternion(turn).invert().multiply(gunTurn));
}
/** Alive only: the hips are driven back and sink while the feet stay where they stand. */
function buckle(body, push, a, facing) {
  const { bones, root } = body.near;
  root.updateWorldMatrix(true, true);
  _forward.set(-Math.sin(facing), 0, -Math.cos(facing));
  const legs = ['L', 'R'].map(s => [bones[`Bip01 ${s} Thigh`], bones[`Bip01 ${s} Calf`], bones[`Bip01 ${s} Foot`]]);
  for (const [i, [, , foot]] of legs.entries()) foot.getWorldPosition(footWas[i]), foot.getWorldQuaternion(footTurn[i]);
  const pelvis = bones['Bip01 Pelvis'];
  pelvis.getWorldPosition(_p).addScaledVector(push, 0.17 * a);
  _p.y -= 0.13 * a;
  pelvis.position.copy(pelvis.parent.worldToLocal(_p));
  pelvis.updateWorldMatrix(false, true);
  for (const [i, leg] of legs.entries()) stand(leg, footWas[i], footTurn[i]);
}

export const poses = ['parapet', 'beam', 'smoke', 'lean'];
/**
 * A full-quality figure with no game logic and no gun, for a place to use: `side` is 'company' or
 * 'strikers', `pose` one of `poses`, `rail` the height of the parapet his hands rest on. He faces -z,
 * feet at the group's origin. Make it at load. He holds the pose if never updated; `update(dt)`
 * makes him breathe (and draw on his cigarette).
 */
export function standing(side, pose = 'parapet', { variant = 0, rail = 1.05 } = {}) {
  if (!poses.includes(pose)) throw new Error('No standing pose ' + pose);
  const group = new THREE.Group();
  group.name = 'Standing ' + sideOf(null, side) + ' ' + pose;
  // Where each hand goes: [x, y, z], the way the fingers point and the way the palm faces.
  const hands = {
    parapet: { right: [[0.23, rail, -0.33], [-0.2, -0.1, -1], [0, -1, 0]], left: [[-0.23, rail, -0.33], [0.2, -0.1, -1], [0, -1, 0]] },
    lean: { right: [[0.05, rail + 0.01, -0.42], [-1, 0, -0.4], [0, -1, 0]], left: [[-0.05, rail + 0.04, -0.43], [1, 0, -0.4], [0, -1, 0]] },
    // a hand shading the eyes, the other on the rail
    beam: { right: [[0.1, 1.63, -0.19], [-1, 0.1, -0.25], [0, -1, 0]], left: [[-0.24, rail, -0.3], [0.2, -0.1, -1], [0, -1, 0]] },
    smoke: { right: [[0.07, 1.45, -0.19], [-0.6, 0.7, -0.2], [0, 0, 1]] },
  }[pose];
  const lean = { parapet: 0.14, lean: 0.55, beam: 0.3, smoke: 0 }[pose];
  const targets = Object.fromEntries(Object.keys(hands).map(name => [name,
    { position: new THREE.Vector3(), along: new THREE.Vector3(), palm: new THREE.Vector3() }]));
  const gaze = new THREE.Vector3(), turn = new THREE.Quaternion();
  let body, ember, clock = variant * 1.7, drawing = null;
  function step(dt) {
    const { near } = body;
    group.updateWorldMatrix(true, false);
    group.getWorldQuaternion(turn);
    // Smoking: up to the mouth for two seconds in seven.
    const up = pose !== 'smoke' || (clock += dt) % 7 < 2.2;
    for (const [name, [at, along, palm]] of Object.entries(hands)) {
      const to = targets[name];
      group.localToWorld(to.position.fromArray(at));
      to.along.fromArray(along).normalize().applyQuaternion(turn);
      to.palm.fromArray(palm).applyQuaternion(turn);
    }
    if (up !== drawing) {
      for (const name of Object.keys(hands)) near.reach(name, up ? targets[name] : null);
      drawing = up;
    }
    near.look(group.localToWorld(gaze.set(0, pose === 'beam' ? 0 : 1, pose === 'lean' ? -4 : -14)), 0.8);
    near.update(dt);
    if (lean) {
      const yaw = new THREE.Euler().setFromQuaternion(turn, 'YXZ').y;
      stoop(body, 0.02 + 0.05 * lean, lean, yaw);
    }
    if (ember) ember.visible = up;
  }
  function build() {
    body = createBody(sideOf(null, side), variant % 4);
    const { near } = body;
    // One copy is enough for a figure who stays where he is: it casts its own shadow.
    group.add(near.root);
    for (const mesh of near.meshes) mesh.castShadow = true;
    for (const mesh of [body.cap, ...near.root.children.filter(c => c.name === 'worker-kit')]) mesh?.layers.set(0);
    group.traverse(object => { if (object !== group) object.layers.enable(0); });
    near.act('idle');
    if (pose === 'smoke') {
      ember = new THREE.Mesh(new THREE.CylinderGeometry(0.0045, 0.0045, 0.07, 6).rotateX(Math.PI / 2 - 0.25),
        new THREE.MeshStandardMaterial({ color: 0xe8e2d4, roughness: 0.8, emissive: 0xff6a20, emissiveIntensity: 0.15 }));
      ember.name = 'cigarette';
      ember.position.set(0.035, 1.505, -0.16);
      group.add(ember);
    }
    for (let i = 0; i < 40; i++) step(0.05);
  }
  if (kit) build();
  else loadHumans().then(() => kit && build(), () => {});
  return {
    group,
    update(dt) { if (body) step(Math.min(dt, 0.05)); },
    dispose() {
      body?.dispose();
      ember?.geometry.dispose();
      ember?.material.dispose();
      group.removeFromParent();
    },
  };
}

// His hair: the skin of his head above the hairline, stood a little off it and roughened. The crop
// every guard has stops where his cap would hide the rest.
function thatch(head, meshes, top, middle, ahead, material) {
  const position = [], a = new THREE.Vector3(), b = new THREE.Vector3(), n = new THREE.Vector3();
  const corners = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  // How far down from the crown it grows: a forehead's worth in front, the nape behind.
  const grows = p => {
    a.copy(p).sub(middle).setY(0);
    const front = a.lengthSq() ? a.normalize().dot(ahead) : 0;
    const down = front > 0 ? THREE.MathUtils.lerp(.108, .052, THREE.MathUtils.smoothstep(front, .1, .8)) : THREE.MathUtils.lerp(.108, .165, -front);
    return p.y > top - down;
  };
  for (const mesh of meshes) {
    if (mesh.material.name !== 'head') continue;
    const index = mesh.geometry.index, count = index ? index.count : mesh.geometry.attributes.position.count;
    for (let i = 0; i < count; i += 3) {
      corners.forEach((p, k) => mesh.getVertexPosition(index ? index.getX(i + k) : i + k, p).applyMatrix4(mesh.matrixWorld));
      if (corners[0].y < middle.y - .07 || !corners.every(grows)) continue;
      n.copy(corners[1]).sub(corners[0]).cross(b.copy(corners[2]).sub(corners[0])).normalize();
      for (const p of corners) {
        // Off the skull outwards from its middle, so that neighbours stay joined; tufted by place.
        const lift = .007 + .006 * Math.abs(Math.sin(p.x * 310) * Math.sin(p.z * 270 + p.y * 190));
        b.copy(p).sub(middle).normalize().multiplyScalar(lift).add(p);
        position.push(b.x, b.y, b.z);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.computeVertexNormals();
  geometry.applyMatrix4(head.matrixWorld.clone().invert());
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  return mesh;
}

// Locks torn loose over his forehead, all blown one way, and the greatcoat's collar turned up
// against the weather. Both are made once, where his head and neck are, and ride on those bones.
function windblown(near, meshes) {
  near.root.updateMatrixWorld(true);
  const head = near.bones['Bip01 Head'], neck = near.bones['Bip01 Neck'];
  const skull = new THREE.Box3(), point = new THREE.Vector3();
  const at = head.getWorldPosition(new THREE.Vector3());
  for (const mesh of meshes) {
    if (!['head', 'hair'].includes(mesh.material.name)) continue;
    const position = mesh.geometry.attributes.position;
    for (let i = 0; i < position.count; i++) {
      mesh.getVertexPosition(i, point).applyMatrix4(mesh.matrixWorld);
      if (point.y > at.y) skull.expandByPoint(point);
    }
  }
  const size = skull.getSize(new THREE.Vector3()), middle = skull.getCenter(new THREE.Vector3());
  middle.y = skull.max.y - size.y * .55;
  // The body faces -z before it is turned, so his own forward is read from where he stands.
  const ahead = new THREE.Vector3(0, 0, -1).applyQuaternion(near.root.getWorldQuaternion(new THREE.Quaternion())).setY(0).normalize();
  const side = new THREE.Vector3(0, 1, 0).cross(ahead).normalize(), radius = new THREE.Vector3(size.x * .5, size.y * .55, size.z * .5);
  let seed = 31;
  const rand = () => (seed = seed * 48271 % 2147483647) / 2147483647;
  const groups = [0, 1, 2].map(() => []);
  for (let i = 0; i < 90; i++) {
    // From the hairline over the crown, thickest at the front.
    const round = (rand() - .5) * 2.2, up = .66 + .6 * rand();
    const out = new THREE.Vector3().addScaledVector(side, Math.sin(round) * Math.cos(up)).addScaledVector(ahead, Math.cos(round) * Math.cos(up)).add(new THREE.Vector3(0, Math.sin(up), 0));
    const root = new THREE.Vector3(middle.x + out.x * radius.x, middle.y + out.y * radius.y, middle.z + out.z * radius.z);
    const long = .03 + .045 * rand();
    const blown = side.clone().multiplyScalar(long).addScaledVector(out, long * .2).addScaledVector(ahead, long * (.15 + .35 * rand()));
    blown.y -= long * (.05 + .4 * rand());
    const curve = new THREE.QuadraticBezierCurve3(root, root.clone().addScaledVector(out, long * .55).addScaledVector(blown, .35), root.clone().add(blown));
    const lock = new THREE.TubeGeometry(curve, 6, .0032, 3);
    // Drawn to a point.
    const position = lock.attributes.position;
    for (let k = 0; k < position.count; k++) {
      const t = Math.floor(k / 4) / 6, on = curve.getPointAt(t);
      position.setXYZ(k, ...point.fromBufferAttribute(position, k).sub(on).multiplyScalar(1 - .85 * t).add(on).toArray());
    }
    groups[i % 3].push(lock);
  }
  const hair = new THREE.MeshStandardMaterial({ color: 0x33200f, roughness: .62, side: THREE.DoubleSide });
  head.add(thatch(head, meshes, skull.max.y, middle, ahead, hair));
  const locks = groups.map(parts => {
    const geometry = mergeGeometries(parts);
    geometry.applyMatrix4(head.matrixWorld.clone().invert());
    const mesh = new THREE.Mesh(geometry, hair);
    mesh.frustumCulled = false;
    head.add(mesh);
    return mesh;
  });
  // The collar stands open at the throat and higher behind.
  const nape = neck.getWorldPosition(new THREE.Vector3()), around = 24;
  const cloth = new THREE.MeshStandardMaterial({ color: 0x2c3242, roughness: .95, side: THREE.DoubleSide });
  const position = [], index = [];
  for (let j = 0; j < 3; j++) for (let i = 0; i <= around; i++) {
    const turn = .5 + i / around * (Math.PI * 2 - 1), back = (1 - Math.cos(turn)) / 2;
    const r = [.095, .083, .122][j], y = [-.035, .03 + .035 * back, .012 + .03 * back][j];
    const out = ahead.clone().multiplyScalar(Math.cos(turn)).addScaledVector(side, Math.sin(turn));
    position.push(nape.x + out.x * r, nape.y + y, nape.z + out.z * r);
  }
  for (let j = 0; j < 2; j++) for (let i = 0; i < around; i++) {
    const a = j * (around + 1) + i, b = a + around + 1;
    index.push(a, b, a + 1, a + 1, b, b + 1);
  }
  const collar = new THREE.BufferGeometry();
  collar.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  collar.setIndex(index);
  collar.computeVertexNormals();
  collar.applyMatrix4(neck.matrixWorld.clone().invert());
  const mesh = new THREE.Mesh(collar, cloth);
  mesh.frustumCulled = false;
  neck.add(mesh);
  let time = 0;
  return dt => {
    time += dt;
    locks.forEach((lock, i) => lock.rotation.set(0, .02 * Math.sin(time * (9 + 2 * i) + i * 2), .025 * Math.sin(time * (7 + 3 * i) + i)));
  };
}

/**
 * The young soldier in the balloon's basket (nights/Wednesday.js): a company guard in his greatcoat,
 * his cap gone and the wind in his hair, no game logic. The group's origin is the basket floor under
 * him and he faces +z; `rim` is the top of the basket's edge and `front` how far before him it lies.
 * Make it after loadHumans(). `update(dt, state)`: stand 0 (crouched under the rim) or 1, look (world
 * point), grab (hands on the rim), open (right hand lifted, empty), shake (seconds into a shake of the
 * head, or -1), hold (left hand out with the lantern).
 */
export function rider({ rim = 1, front = .5 } = {}) {
  if (!kit) return null;
  const group = new THREE.Group(), turned = new THREE.Group();
  group.name = 'Balloon boy';
  turned.rotation.y = Math.PI;   // the kit's body faces -z
  group.add(turned);
  // A body of the company's, dressed as every guard is, of which only the close one is kept.
  const body = createBody('company', RIDER), { near } = body;
  turned.add(near.root);
  // His cap has gone over the side, and its band with it.
  for (const mesh of body.caps) mesh.removeFromParent();
  body.band?.scale.setScalar(0);
  const meshes = [];
  near.root.traverse(object => { if (/** @type {any} */ (object).isMesh) meshes.push(object); });
  for (const mesh of meshes) mesh.frustumCulled = false, mesh.castShadow = false, mesh.layers.set(0);
  turned.traverse(object => object.layers.enable(0));
  // And the pale band off his arm, which stands clear of it once the arm is lifted. His own copy: the
  // kit's shapes are shared by every guard.
  for (const mesh of meshes) {
    if (mesh.name !== 'worker-kit') continue
    const geometry = mesh.geometry = mesh.geometry.clone();
    const { position, lit } = geometry.attributes;
    for (let i = 0; i < position.count; i++) if (lit.getY(i) < -2.5) position.setXYZ(i, 0, 1, 0);
  }
  const wind = windblown(near, meshes);
  near.act('idle');
  const target = curl => ({ position: new THREE.Vector3(), along: new THREE.Vector3(), palm: new THREE.Vector3(), curl });
  const hands = { right: target(.7), left: target(.7) };
  const shift = new THREE.Vector3(), turn = new THREE.Quaternion(), nod = new THREE.Quaternion(), gaze = new THREE.Vector3();
  const held = { right: false, left: false };
  let risen = 0, felt = 0;
  // [position], fingers, palm, curl: all in the group's space.
  const RIM = { right: [[-.27, rim + .02, front], [.1, -.35, 1], [0, -1, -.35], .75], left: [[.27, rim + .02, front], [-.1, -.35, 1], [0, -1, -.35], .75] };
  const OPEN = [[-.27, rim + .63, front + .22], [-.08, 1, .08], [0, 0, 1], .04];
  const HOLD = [[.4, rim + .34, front + .3], [-.1, 0, 1], [-1, 0, 0], .8];
  function hand(name, spec, dt) {
    if (!spec) {
      if (held[name]) near.reach(name, null);
      held[name] = false;
      return;
    }
    const to = hands[name], [at, along, palm, curl] = spec;
    const want = group.localToWorld(gaze.fromArray(at)).sub(shift);
    if (held[name]) to.position.lerp(want, 1 - Math.exp(-9 * dt));
    else to.position.copy(want);
    to.along.fromArray(along).normalize().applyQuaternion(turn);
    to.palm.fromArray(palm).normalize().applyQuaternion(turn);
    to.curl = curl;
    if (!held[name]) near.reach(name, to);
    held[name] = true;
  }
  return {
    group,
    head: near.bones['Bip01 Head'],
    leftHand: near.bones['Bip01 L Hand'],
    update(dt, state) {
      dt = Math.min(dt, .05);
      risen += (state.stand - risen) * (1 - Math.exp(-7 * dt));
      group.updateWorldMatrix(true, true);
      group.getWorldQuaternion(turn);
      hand('right', state.open ? OPEN : state.grab ? RIM.right : null, dt);
      hand('left', state.hold ? HOLD : state.grab ? RIM.left : null, dt);
      near.look(state.look, .95);
      if ((felt -= dt) < 0) { near.feel(state.stand ? 'fear' : 'grief', state.open || state.shake >= 0 ? .45 : .7, 1.4); felt = .7; }
      near.update(dt);
      wind(dt);
      // Chin down: it is the man below the rim he is looking at.
      if (state.stand) turnBone(near.bones['Bip01 Head'], nod.setFromAxisAngle(gaze.set(1, 0, 0).applyQuaternion(turn), .12 * risen));
      const yaw = Math.atan2(2 * (turn.w * turn.y + turn.x * turn.z), 1 - 2 * (turn.y * turn.y + turn.x * turn.x));
      // The kit's body is turned half round inside the group, so its own heading is the group's and a half.
      shift.copy(stoop(body, THREE.MathUtils.lerp(.8, .05, risen), THREE.MathUtils.lerp(.7, state.grab && !state.open ? .34 : .16, risen), yaw + Math.PI));
      if (state.shake >= 0 && state.shake < 1.7) {
        const angle = .5 * Math.sin(state.shake * Math.PI * 2 / .72) * Math.min(1, state.shake * 5, (1.7 - state.shake) * 2.5);
        turnBone(near.bones["Bip01 Head"], nod.setFromAxisAngle(up, angle));
      }
    },
  };
}

/** `side` is whose clothes are worn; `state.side` in update overrides it. */
export function createAthlete(team, createTagger, side) {
  const group = new THREE.Group();
  group.name = 'Crosswind athlete ' + team;
  const shadow = new THREE.Mesh(contactGeometry(), groundMat);
  shadow.name = 'Foot contact';
  shadow.position.y = 0.013;
  shadow.renderOrder = 1;
  // A flat decal has no reflection worth a draw.
  shadow.layers.set(layers.near);
  const socket = new THREE.Group();
  socket.name = 'Tagger mount';
  group.add(shadow, socket);
  loadHumans();

  const rack = new Map();
  const flashes = new Map();
  // Aimed at, never drawn: where the server says this player is looking.
  const sight = new THREE.Object3D(), hand = new THREE.Object3D(), other = new THREE.Object3D(), gaze = new THREE.Object3D();
  // How the hands lie on the wire: fingers forward and in, palms down, half closed.
  const along = [new THREE.Vector3(), new THREE.Vector3()], palm = [new THREE.Vector3(), new THREE.Vector3()];
  Object.assign(hand, { along: along[0], palm: palm[0], curl: 0.55 });
  Object.assign(other, { along: along[1], palm: palm[1], curl: 0.75 });
  let aloft = 0;
  const muzzle = new THREE.Vector3(0, 0, -1);
  // Where his eyes are: on the road going home, on the wire while planting, or wherever he likes.
  let watching = '', knelt = false;
  // Before the round: whether he was waiting last frame, and the round of his habit already begun.
  let waited = false, checked = -1;
  const locks = [0, 1].map(() => ({ at: new THREE.Vector3(), off: new THREE.Vector3(), held: false }));
  const flat = new THREE.Quaternion(), tumble = new THREE.Quaternion();
  // The last round that landed (which way it drove, how long ago), where the killing one threw him,
  // and the gun on its own way to the road. All in world directions but `slide` and `loose`.
  const push = new THREE.Vector3(), slide = new THREE.Vector3(), loose = new THREE.Vector3(), over = new THREE.Vector3();
  let flinch = FLINCH, way = -1, far = 0, dead = 0, stood = 0, whirl = 0;

  // He is thrown off the shot and a little to one side, and his gun flies to the other.
  function thrown(blow, yaw) {
    push.set(blow?.dx ?? Math.sin(yaw), 0, blow?.dz ?? Math.cos(yaw)).normalize();
    const at = group.position, clear = (dir, d) => clearPath(at.x, at.z, at.x + dir.x * d, at.z + dir.z * d, 0.35);
    slide.copy(push).applyAxisAngle(up, 0.55 * way);
    far = [1.15, 0.8, 0.45].find(d => clear(slide, d + 0.5)) ?? 0;
    loose.crossVectors(up, push).multiplyScalar(way * 1.6);
    if (!clear(over.copy(loose).normalize(), 1.6)) loose.multiplyScalar(0.25);
    // A little back towards whoever shot him, so that it lands in front of him, in sight.
    loose.addScaledVector(push, -0.9);
    // From here on in the group's own space, which no longer turns.
    loose.applyAxisAngle(up, -group.rotation.y).y = 2.2;
    over.set(loose.z, 0, -loose.x).normalize();
    whirl = 8;
    dead = flinch = 0;
    flat.setFromEuler(new THREE.Euler(0, Math.atan2(loose.x, loose.z) + 1.3, Math.PI / 2));
    return slide.clone();
  }
  function fly(step) {
    if (!whirl) return void socket.quaternion.slerp(flat, 1 - Math.exp(-18 * step));
    loose.y -= 9.8 * step;
    socket.position.addScaledVector(loose, step);
    socket.quaternion.premultiply(tumble.setFromAxisAngle(over, whirl * step));
    if (socket.position.y > 0.06) return;
    socket.position.y = 0.06;
    // One hard bounce, then it lies.
    if (loose.y < -1.6) loose.set(loose.x * 0.45, loose.y * -0.3, loose.z * 0.45), whirl *= 0.4;
    else whirl = 0;
  }
  let body, gun, current, held, range = 0, elapsed = 0, crouch = 0, deploy = 0, fall = 0;
  let worn = sideOf(team, side);
  // His body on either side, both made at once so that a change of side builds nothing.
  const bodies = {};
  let prevAlive = true, variant = 0, rhythm = 0, seeded = false, health = null;
  let facing = null, key = '', gait = '', phase = 0, rate = 1, staggered = 0, lastFire = 10, reloading = false, planting = false;

  function make(which) {
    const made = createBody(which, variant);
    group.add(made.near.root, made.far.root);
    show(made, false);
    return made;
  }
  // The body that is not worn stays in the scene, unseen and unposed, so the warm-up draws it once.
  function show(of, visible) {
    for (const { root } of [of.near, of.far]) {
      root.visible = visible;
      root.matrixWorldAutoUpdate = visible;
    }
  }
  function don() {
    body = bodies[worn] ??= make(worn);
    show(body, true);
    held = facing = null;
    key = gait = '';
    phase = rhythm;
    for (const lock of locks) lock.off.set(0, 0, 0), lock.held = false;
    planting = reloading = false;
    body.near.look(null);
    watching = '';
    knelt = false;
    body.near.act('idle');
  }
  function spawn() {
    for (const which of Object.keys(cast)) bodies[which] ??= make(which);
    don();
  }

  // Which clip the legs run, how fast, and which way the body turns to run it.
  function legs(state, speed, step, yaw) {
    let offset = 0, backwards = false;
    if (speed > 0.25) {
      offset = -Math.atan2(state.strafe ?? 0, state.forward ?? 1);
      if (Math.abs(offset) > 1.9) {
        offset = wrap(offset - Math.PI);
        backwards = true;
      }
      offset = clamp(offset, -1, 1);
    }
    const want = yaw + offset;
    facing = facing == null || Math.abs(wrap(want - facing)) > 2.4 ? want : facing + wrap(want - facing) * (1 - Math.exp(-14 * step));
    facing = yaw + clamp(wrap(facing - yaw), -1.1, 1.1);
    staggered = Math.max(0, staggered - step);
    if (staggered) return;
    const next = speed < 0.25 ? 'idle' : speed < 1.9 ? 'walk' : speed < 2.7 ? 'walk_fast' : 'run';
    let pace = 1;
    if (next !== 'idle') {
      const [ground] = gaits[body.sex][next];
      // A touch of their own, so a squad does not march in step.
      pace = Math.round(clamp(speed / (ground * body.scale), 0.6, 2.2) / 0.15) * 0.15 * (backwards ? -1 : 1);
      pace *= 0.97 + 0.06 * (rhythm % 1);
    }
    const nextKey = next + pace.toFixed(2);
    if (nextKey !== key) {
      const length = next === 'idle' ? 1 : gaits[body.sex][next][1];
      if (next !== 'idle') {
        const old = gaits[body.sex][gait]?.[1];
        phase = old ? phase / old * length : rhythm % length;
        body.near.play(next, { fade: gait === next ? 0.1 : 0.22, speed: pace, at: phase });
      } else if (gait !== 'idle') body.near.play('idle', { fade: 0.25 });
      key = nextKey;
      gait = next;
      rate = pace;
    }
    if (gait !== 'idle') {
      const length = gaits[body.sex][gait][1];
      phase = ((phase + step * rate) % length + length) % length;
    }
  }

  // A turn of the back about his own left-to-right line.
  const bow = new THREE.Quaternion();
  function lay(angle, yaw) {
    return bow.setFromAxisAngle(_right.set(Math.cos(yaw), 0, -Math.sin(yaw)), angle);
  }
  // The way ahead of a man at `angle`, in the space of the group that holds him.
  const within = angle => angle - group.rotation.y;
  // Where his eyes go. `gaze` is in world space: the kit turns his head after it.
  function gazeAt(eyes, habit, beat, time, yaw) {
    const at = group.getWorldPosition(gaze.position);
    let turn = 0, far = 8, height = 1.5;
    if (eyes === 'road') far = 2.5, height = 0;
    else if (eyes === 'wire') {
      // Head down to the work, with a look up now and then for whoever is coming.
      const up = (time + rhythm) % 3.6 > 2.9;
      far = up ? 8 : 0.55, height = up ? 1.3 : 0.25;
    } else if (habit === 0) {
      // down at the gun while his hands are busy with it
      if (beat > 1 && beat < 3.6) far = 0.7, height = 0.85;
      else turn = 0.4 * Math.sin(time * 0.5 + rhythm);
    } else if (habit === 1) {
      const east = viewer.x - at.x, south = viewer.z - at.z, away = Math.hypot(east, south);
      const round = wrap(Math.atan2(-east, -south) - yaw);
      if (beat > 2 && beat < 4.8 && away < 9 && Math.abs(round) < 1.9) {
        // round to the man beside him, and two nods
        turn = clamp(round, -1.2, 1.2), far = away;
        height = viewer.y - at.y - ((beat > 3 && beat < 3.3) || (beat > 3.55 && beat < 3.85) ? 0.35 * away : 0);
      } else turn = beat < 2 ? 0.1 : -0.7;
    } else if (habit === 2) turn = 0.55 * Math.sin(time * 0.55 + rhythm), height = 1.15;
    else if (beat < 3.2) far = 0.45, height = 1.2;
    else turn = 0.6 * Math.sin(time * 0.4 + rhythm);
    at.x -= Math.sin(yaw + turn) * far;
    at.y += height;
    at.z -= Math.cos(yaw + turn) * far;
  }
  // Both hands cupped before his mouth, rubbing one on the other.
  function cupped(beat, yaw) {
    const head = body.near.bones['Bip01 Head'].getWorldPosition(_b);
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw), rx = -fz, rz = fx;
    const rub = 0.012 * Math.sin(beat * 13);
    for (const [i, target] of [hand, other].entries()) {
      const side = i ? -1 : 1;
      target.position.set(head.x + fx * 0.15 + rx * 0.035 * side, head.y - 0.03 + rub * side, head.z + fz * 0.15 + rz * 0.035 * side);
      along[i].set(-rx * 0.35 * side + fx * 0.15, 0.9, -rz * 0.35 * side + fz * 0.15).normalize();
      palm[i].set(-rx * side - fx * 0.3, 0.1, -rz * side - fz * 0.3).normalize();
    }
  }
  // The gun on its sling behind his right shoulder, muzzle up. A pistol goes in the pocket.
  function sling() {
    if (gun === 'pulse' || !current) { socket.visible = false; return; }
    group.updateWorldMatrix(false, true);
    group.worldToLocal(body.near.bones['Bip01 Spine2'].getWorldPosition(socket.position));
    const f = within(facing);
    socket.position.x += Math.sin(f) * 0.17 + Math.cos(f) * 0.13;
    socket.position.z += Math.cos(f) * 0.17 - Math.sin(f) * 0.13;
    socket.quaternion.setFromUnitVectors(muzzle, _a.set(Math.cos(f) * 0.12, 1, -Math.sin(f) * 0.12).normalize());
  }
  function hang() {
    group.updateWorldMatrix(false, true);
    group.worldToLocal(body.near.bones['Bip01 R Hand'].getWorldPosition(socket.position));
    socket.quaternion.setFromUnitVectors(muzzle, _a.set(-Math.sin(within(facing)) * 0.25, -1, -Math.cos(within(facing)) * 0.25).normalize());
    socket.position.sub(_b.fromArray(holds[gun].grip).applyQuaternion(socket.quaternion));
    socket.position.y -= 0.07;
  }

  function update(state, dt) {
    const step = clamp(dt, 0, 0.05);
    elapsed += step;
    const alive = state.alive !== false;
    if (!seeded && state.id != null) {
      // Stable timing and face per player.
      let hash = 0;
      for (const letter of String(state.id)) hash = (hash * 31 + letter.charCodeAt(0)) >>> 0;
      rhythm = (hash % 89) * 0.39996;
      variant = hash % 4;
      seeded = true;
    }
    if (alive && !prevAlive) {
      if (body) revive(body);
      key = gait = '';
      held = facing = null;
      planting = false;
      crouch = state.crouch ? 1 : 0;
      deploy = fall = staggered = 0;
      flinch = FLINCH;
      health = null;
      reloading = false;
      lastFire = 10;
      watching = '';
      knelt = false;
      body?.near.look(null);
    }
    const died = !alive && prevAlive;
    prevAlive = alive;
    const next = sideOf(team, state.side ?? side);
    if (next !== worn) {
      if (body) {
        body.near.hold(null, 'right');
        show(body, false);
        // Left fallen, he would lie there when this side's clothes are next worn.
        if (fall > 0) revive(body);
      }
      worn = next;
      if (body) don();
    }
    // The person depends on the player id, so wait for a real state.
    if (!body && kit && (state.id != null || dt > 0)) spawn();
    if (state.mapId) {
      rain.value = state.mapId === 'storm' ? 1 : 0;
      if (group.parent?.parent) lampFor(group.parent.parent);
    }
    const time = state.time ?? elapsed;
    const speed = alive ? clamp(state.speed ?? 0, 0, 6) : 0;
    const fireAge = state.fireAge ?? 10;
    if (state.gun && state.gun !== gun) {
      gun = state.gun;
      if (current) current.visible = false;
      if (!rack.has(gun)) {
        const tagger = createTagger(gun, true);
        const flash = createFlash(gun);
        tagger.add(flash);
        flashes.set(gun, flash);
        rack.set(gun, tagger);
        socket.add(tagger);
      }
      current = rack.get(gun);
      current.visible = true;
    }
    if (gun) {
      const flash = flashes.get(gun);
      flash.visible = alive && fireAge >= 0 && fireAge < 0.061;
      if (flash.visible) {
        flash.scale.setScalar(1.1 - fireAge * 8);
        flash.rotation.z = fireAge * 46;
      }
    }
    // No range given (loading screen, tests): leave everything in view.
    if (state.range != null) range = state.range;
    current?.userData.range?.(range, farRange);
    shadow.visible = state.grounded !== false;
    if (!body) return;
    const { near } = body;
    const yaw = state.yaw ?? group.rotation.y;
    const pitch = clamp(state.pitch ?? 0, -1.18, 1.18);
    fall = alive ? 0 : Math.min(1, fall + step * 1.7);
    // While the stores are open nobody can shoot. Each man waits his own way, so that no two side by
    // side match: 0 looks to his magazine, 1 looks round and nods, 2 crouches and peers ahead,
    // 3 slings his gun and blows into his hands. Looks only.
    const lowered = alive && state.phase === 'buy';
    const habit = lowered && speed < 0.2 ? (Number(state.id) || variant) % 4 : -1;
    const own = time + rhythm * 3, beat = own % 7;
    const blowing = habit === 3 && beat < 3.2;
    // the round starts: hold the gun afresh, whatever he was doing with it
    if (waited && !lowered) held = undefined;
    waited = lowered;
    crouch = THREE.MathUtils.damp(crouch, state.crouch || habit === 2 ? 1 : 0, habit === 2 ? 4 : 14, step);
    deploy = THREE.MathUtils.damp(deploy, alive && state.interact > 0 ? 1 : 0, 9, step);
    group.updateWorldMatrix(true, false);
    // He goes down on one knee at the wire. The kit drops the pose at the next clip played, so the
    // gait stays quiet meanwhile and starts afresh when he gets up.
    const kneeling = alive && deploy > 0.5;
    if (kneeling !== knelt) {
      if (kneeling) near.play('kneel');
      else key = gait = '';
      knelt = kneeling;
    }
    // The game owns where a player is; the kit's own shoves last one frame.
    if (alive) {
      near.root.position.set(0, 0, 0);
      if (kneeling) facing = yaw;
      else legs(state, speed, step, yaw);
      near.root.rotation.y = Math.PI + wrap(facing - group.rotation.y);
    }
    if (state.hp != null) {
      if (health != null && state.hp < health && alive) {
        const blow = state.blow, heavy = health - state.hp >= 45;
        _a.set(blow?.dx ?? Math.sin(yaw), 0, blow?.dz ?? Math.cos(yaw));
        push.copy(_a).normalize();
        flinch = 0;
        way = -way;
        const stumble = heavy && speed < 0.25;
        near.hit(_a, stumble ? 1.1 : clamp((health - state.hp) / 50, 0.4, 0.9));
        if (stumble) {
          staggered = 0.8;
          key = gait = '';
        }
      }
      health = state.hp;
    }
    // Going home: the gun hangs from one hand, muzzle down, and he looks at the road.
    const leaving = alive && state.action === 'Going home';
    const wanted = current && alive && !leaving && !(deploy > 0.5) && habit !== 3 ? gun : null;
    if (wanted !== held) {
      if (wanted) near.hold(socket, 'right', holds[gun]);
      else near.hold(null, 'right');
      held = wanted;
      reloading = false;
    }
    if (died) {
      way = -way;
      stood = near.root.rotation.y;
      // Without a direction he goes over backwards, away from where he faced.
      near.fall(thrown(state.blow, yaw));
      near.hold(null, 'right');
      held = null;
    }
    // A man keeps his cap when he falls, unless it was shot off him and lies on the street.
    for (const mesh of body.caps) mesh.visible = !state.bared && (mesh === body.cap || range <= farRange || body.far.meshes.includes(mesh));
    body.band?.scale.setScalar(state.bared ? 0 : 1);
    if (alive) {
      sight.position.set(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch))
        .multiplyScalar(30).add(group.getWorldPosition(_b));
      sight.position.y += state.crouch ? 1.02 : 1.55;
      // No aim before the round: the kit then carries the gun low across the body.
      if (held) near.aim(lowered ? null : sight);
      // Not all in one instant: each takes his own moment to hear it.
      aloft = skyward.on && !(fireAge < 1) ? aloft + step : 0;
      const eyes = leaving ? 'road' : kneeling ? 'wire' : aloft > (rhythm % 1) * 0.9 ? 'sky' : habit >= 0 ? 'wait' : '';
      if (eyes === 'sky' && held) near.aim(null);
      if (eyes !== watching) {
        near.look(eyes ? gaze : null, 0.95);
        watching = eyes;
      }
      if (eyes === 'sky') gaze.position.copy(skyward.at);
      else if (eyes) gazeAt(eyes, habit, beat, time, yaw);
      const reload = state.reload > 0;
      if (reload && !reloading && held) near.reload();
      reloading = reload;
      // out comes the magazine, a look at it, home again and the bolt closed
      const cycle = Math.floor(own / 7);
      if (habit === 0 && held && beat > 1 && cycle !== checked) { near.reload(); checked = cycle; }
      if (fireAge < lastFire && fireAge < 0.1) near.fire();
      lastFire = fireAge;
      // Both hands work at the wire set on the ground before his right knee: one twists, one holds.
      if (kneeling) {
        const twist = time * 11 + rhythm, pull = Math.sin(time * 2.3 + rhythm) * 0.025;
        hand.position.set(0.17 + Math.cos(twist) * 0.022, 0.43 + Math.sin(twist) * 0.022, -0.43 + pull);
        other.position.set(0, 0.46 + Math.max(0, -pull), -0.47 - pull);
        // His back is bent over after the arms are placed, so aim each hand where the bend starts.
        near.bones['Bip01 Spine'].getWorldPosition(_b);
        lay(-KNEEL_LEAN * deploy, facing).invert();
        for (const [i, target] of [hand, other].entries()) {
          group.localToWorld(target.position).sub(_b).applyQuaternion(bow).add(_b);
          const inward = i ? 1 : -1;
          group.getWorldQuaternion(_q);
          along[i].set(inward * 0.45, -0.25, -0.86).applyQuaternion(_q).applyQuaternion(bow);
          palm[i].set(inward * 0.45, -0.88, 0.1).applyQuaternion(_q).applyQuaternion(bow);
        }
      }
      if (blowing) cupped(beat, yaw);
      const working = kneeling || blowing;
      if (working !== planting) {
        near.reach('right', working ? hand : null);
        near.reach('left', working ? other : null);
        planting = working;
      }
    }
    // Off his feet and along the road, turning as he goes.
    if (!alive) {
      dead += step;
      const gone = 1 - (1 - Math.min(1, dead / 0.5)) ** 2;
      _a.copy(slide).applyAxisAngle(up, -group.rotation.y).multiplyScalar(far * gone);
      near.root.position.x = _a.x;
      near.root.position.z = _a.z;
      near.root.rotation.y = stood + 0.85 * way * THREE.MathUtils.smoothstep(dead, 0, 0.55);
    }
    near.update(step);
    if (held && alive) tuck(near);
    if (kneeling) {
      near.root.updateWorldMatrix(true, true);
      lay(-KNEEL_LEAN * deploy / 2, facing);
      turnBone(near.bones['Bip01 Spine'], bow);
      turnBone(near.bones['Bip01 Spine1'], bow);
    }
    if (leaving && current) hang();
    // The kit keeps the trunk on the floor but not the toes. A short lift: the round takes him off his feet.
    if (!alive) near.root.position.y = 0.05 * fall + 0.2 * Math.sin(Math.PI * Math.min(1, dead / 0.42));
    if (alive && !kneeling) {
      // A docker carries his back a little forward; the watch stand straight.
      const set = body === bodies.strikers ? 1 - crouch : 0;
      // Sideways he sinks a little, so the held leg can reach.
      const sideways = speed > 0.25 && Math.abs(state.strafe ?? 0) > 0.4;
      const drop = 0.4 * crouch + 0.07 * deploy + 0.012 * set + (sideways ? 0.045 : 0), lean = 0.6 * crouch + 0.22 * deploy + 0.16 * set;
      if (drop > 0.001) {
        const moved = stoop(body, drop, lean, facing);
        if (held) socket.position.add(moved.applyQuaternion(group.getWorldQuaternion(_q).invert()));
      }
      socket.visible = true;
      if (habit === 3) sling();
      // Straight ahead and straight back the kit's walk already keeps a foot still.
      holdFeet(body, locks, group.getWorldPosition(_a).y, speed > 0.25 && !staggered && (sideways || crouch > 0.5), step, facing);
    } else if (kneeling) {
      socket.visible = false;
    } else {
      // The gun leaves his hands, turns over in the air and clatters down clear of him.
      fly(step);
      socket.visible = true;
    }
    flinch += step;
    if (flinch < FLINCH) {
      const a = flinchAt(flinch);
      if (alive && !kneeling) buckle(body, push, a, facing);
      knock(near, push, way, alive ? a : 1.4 * a, alive && held ? socket : null);
    }
    // Down, his coat lies flat over him.
    if (body.skirt) body.skirt[0] = fall;
    body.range(range);
    body.mirror();
    if (shadow.visible) {
      const drop = THREE.MathUtils.smoothstep(fall, 0, 1);
      group.updateWorldMatrix(false, true);
      for (const [i, side] of ['L', 'R'].entries()) {
        group.worldToLocal(near.bones[`Bip01 ${side} Foot`].getWorldPosition(_b));
        const height = Math.max(0, _b.y - 0.1);
        const turn = near.root.rotation.y - Math.PI;
        projectShadow(shadow.geometry, 1 + i, _b.x - 0.055 * Math.sin(turn), _b.z - 0.055 * Math.cos(turn),
          .17 + .34 * height, .28 + .22 * height, turn, .96 * Math.exp(-9 * height) * (1 - drop));
      }
      shadow.position.y = state.mapId === 'storm' ? .013 : .023;
      projectShadow(shadow.geometry, 0, alive ? 0 : near.root.position.x, alive ? 0 : near.root.position.z, .52 + .72 * drop, .46 + .14 * Math.min(1, speed / 4.8) + .2 * drop,
        (near.root.rotation.y - Math.PI) * (1 - drop), .72 + .1 * crouch + .16 * drop);
      shadow.geometry.attributes.position.needsUpdate = true;
      shadow.geometry.attributes.color.needsUpdate = true;
    }
  }

  update({ alive: true }, 0);
  // Where this man's lantern would light from: a little before and beside it, so that the glass at
  // his hip does not burn a hole in his own coat.
  const spot = new THREE.Vector3();
  function flame(scene) {
    // A dead man's lantern is out: he must not read as one still standing watch.
    if (!body?.lantern || !group.visible || !prevAlive || group.parent?.parent !== scene) return null;
    body.lantern.bone.localToWorld(spot.copy(body.lantern.at));
    const yaw = facing ?? 0;
    spot.x += -Math.sin(yaw) * 0.32 - Math.cos(yaw) * 0.16;
    spot.z += -Math.cos(yaw) * 0.32 + Math.sin(yaw) * 0.16;
    return [spot, group.position.y];
  }
  lanterns.add(flame);
  function dispose() {
    lanterns.delete(flame);
    for (const of of Object.values(bodies)) of.dispose();
    shadow.geometry.dispose();
    // Guns and people are shared. Flashes belong only to this rig,
    // with one material shared between each flash's two elements.
    for (const flash of flashes.values()) {
      const materials = new Set();
      for (const child of flash.children) {
        child.geometry.dispose();
        materials.add(child.material);
      }
      for (const material of materials) material.dispose();
    }
    flashes.clear();
    rack.clear();
  }
  return { group, update, dispose, setWet: value => kit?.setWet(value) };
}
