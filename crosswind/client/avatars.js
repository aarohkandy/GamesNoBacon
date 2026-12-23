import * as THREE from 'three';
import { createFlash } from './taggers.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Players are the shared cast (kit/people): strikers against company men. The kit acts
// (gait, aim, reload, hits, falls); here it is driven from the server's state and fitted
// to the hit zones in shared/physics.js (eye 1.55 standing, 1.02 crouched).
export const layers = { near: 1, mirror: 2, shadow: 3 };
const farRange = 18;
const cast = { a: [1, 2, 3, 4].map(i => 'striker_' + i), b: [1, 2, 3, 4].map(i => 'company_' + i) };
// The kit is imported when first wanted, so the server and the tests need not resolve it.
let kit, loading;
/** @param {{ headless?: boolean, renderer?: any }} [options] */
export function loadHumans({ headless = typeof window === 'undefined', renderer } = {}) {
  if (headless && !renderer) return Promise.resolve();
  loading ??= import('../../kit/people/people.js').then(async module => {
    if (renderer) module.setRenderer(renderer);
    const names = [...cast.a, ...cast.b];
    await Promise.all(/** @type {const} */ (['near', 'far']).map(lod => module.preload(names, { lod })));
    kit = module;
  }).catch(error => { loading = null; console.error('Players failed to load', error); });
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
// Another player's gun is two or three draws; its shadow and reflection need one.
const gunShapes = new Map()
function standIn(tagger, name) {
  const meshes = [];
  tagger.updateMatrixWorld(true);
  tagger.traverse(node => { if (node instanceof THREE.Mesh) meshes.push(node); });
  if (!meshes.length) return null;
  if (!gunShapes.has(name)) {
    const inverse = tagger.matrixWorld.clone().invert();
    gunShapes.set(name, mergeGeometries(meshes.map(mesh => {
      const part = new THREE.BufferGeometry();
      for (const key of ['position', 'normal', 'uv', 'color']) if (mesh.geometry.hasAttribute(key)) part.setAttribute(key, mesh.geometry.getAttribute(key));
      part.setIndex(mesh.geometry.index);
      return part.clone().applyMatrix4(inverse.clone().multiply(mesh.matrixWorld));
    })));
  }
  const shape = gunShapes.get(name);
  if (!shape) return null;
  const proxy = new THREE.Mesh(shape, meshes[0].material);
  proxy.name = 'Tagger stand-in';
  proxy.castShadow = true;
  for (const mesh of meshes) {
    mesh.castShadow = false;
    mesh.layers.set(layers.near);
  }
  tagger.add(proxy);
  return proxy;
}

const clamp = THREE.MathUtils.clamp;
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

// Metres a second each captured gait covers at full size, and its cycle in seconds.
const gaits = {
  f: { walk: [1.22, 1.2], walk_fast: [1.54, 1.033], run: [2.93, 0.767] },
  m: { walk: [1.01, 1.2], walk_fast: [1.5, 1.067], run: [3.07, 0.733] },
};
// Where the period guns are held, in their own space (muzzle -z, see weapon-guns.js).
const holds = {
  rifle: { type: 'rifle', grip: [0, -0.05, 0.12], fore: [0, -0.035, -0.16], mag: [0, -0.09, -0.02], bolt: [0.03, 0.04, 0.05], forward: [0, 0, -1] },
  pistol: { type: 'pistol', grip: [0, -0.05, 0.12], forward: [0, 0, -1] },
};

const bandGeometry = new THREE.CylinderGeometry(1, 1, 1, 20, 1, true);
const bands = {
  a: new THREE.MeshStandardMaterial({ color: 0xc4561f, roughness: 0.92, side: THREE.DoubleSide }),
  b: new THREE.MeshStandardMaterial({ color: 0x3f9c94, roughness: 0.92, side: THREE.DoubleSide }),
};
const up = new THREE.Vector3(0, 1, 0);
// The team armband, on the left sleeve. Bones are in centimetres.
function armband(person, team) {
  const arm = person.bones['Bip01 L UpperArm'], fore = person.bones['Bip01 L Forearm'];
  const band = new THREE.Mesh(bandGeometry, bands[team]);
  band.name = 'armband';
  const wide = team === 'b' ? 6.4 : 5.9;
  band.scale.set(wide, 7, wide);
  band.position.copy(fore.position).multiplyScalar(0.5);
  band.quaternion.setFromUnitVectors(up, fore.position.clone().normalize());
  band.layers.set(layers.near);
  arm.add(band);
  return band;
}

// One person at two levels of detail. The near one acts; the far one copies its bones and
// is also what casts the shadow and shows in the puddles.
function createBody(team, variant) {
  const name = cast[team][variant];
  const near = kit.createPerson(name, { lod: 'near' }), far = kit.createPerson(name, { lod: 'far' });
  near.root.updateMatrixWorld(true);
  // Head bone at 1.52 m puts the crown inside the server's head zone.
  const scale = 1.52 / near.bones['Bip01 Head'].getWorldPosition(new THREE.Vector3()).y;
  for (const person of [near, far]) {
    person.root.scale.setScalar(scale);
    person.root.rotation.y = Math.PI;
  }
  const band = armband(near, team);
  const copies = Object.entries(far.bones).filter(([key]) => near.bones[key]).map(([key, bone]) => [bone, near.bones[key]]);
  const caps = [];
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
    band.visible = !away;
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
    near, far, scale, range, mirror, caps, sex: near.spec.sex === 'm' ? 'm' : 'f',
    dispose() {
      band.removeFromParent();
      near.dispose();
      far.dispose();
    },
  };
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
  for (const [i, [thigh, calf, foot]] of legs.entries()) {
    thigh.getWorldPosition(_a);
    calf.getWorldPosition(_b);
    foot.getWorldPosition(_c);
    const l1 = _a.distanceTo(_b), l2 = _b.distanceTo(_c);
    const way = footWas[i].clone().sub(_a);
    const distance = clamp(way.length(), Math.abs(l1 - l2) + 0.01, (l1 + l2) * 0.998);
    way.normalize();
    // Knees go forward.
    const out = _forward.clone().addScaledVector(way, -_forward.dot(way)).normalize();
    const along = (l1 * l1 - l2 * l2 + distance * distance) / (2 * distance);
    const knee = _a.clone().addScaledVector(way, along).addScaledVector(out, Math.sqrt(Math.max(0, l1 * l1 - along * along)));
    swingTo(thigh, calf, knee);
    swingTo(calf, foot, footWas[i]);
    foot.parent.getWorldQuaternion(_r);
    foot.quaternion.copy(_r.invert().multiply(footTurn[i]));
    foot.updateWorldMatrix(false, true);
  }
  return clavicles[0].getWorldPosition(_p).sub(_shoulder);
}

export function createAthlete(team, createTagger) {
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
  const proxies = [];
  const flashes = new Map();
  // Aimed at, never drawn: where the server says this player is looking.
  const sight = new THREE.Object3D(), hand = new THREE.Object3D(), other = new THREE.Object3D();
  const dropped = { at: new THREE.Vector3(), turn: new THREE.Quaternion() };
  const rest = new THREE.Vector3(0.45, 0.05, -0.15), flat = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0.7, Math.PI / 2));
  let body, gun, current, held, range = 0, elapsed = 0, crouch = 0, deploy = 0, fall = 0;
  let prevAlive = true, variant = 0, rhythm = 0, seeded = false, health = null;
  let facing = null, key = '', gait = '', phase = 0, rate = 1, staggered = 0, lastFire = 10, reloading = false, planting = false;

  function spawn() {
    body = createBody(team, variant);
    group.add(body.near.root, body.far.root);
    held = facing = null;
    key = gait = '';
    phase = rhythm;
    body.near.act('idle');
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
      // A fresh body: the kit has no way to stand a ragdoll up at once.
      body?.dispose();
      body = null;
      crouch = state.crouch ? 1 : 0;
      deploy = fall = staggered = 0;
      health = null;
      reloading = false;
      lastFire = 10;
    }
    const died = !alive && prevAlive;
    prevAlive = alive;
    // The person depends on the player id, so wait for a real state.
    if (!body && kit && (state.id != null || dt > 0)) spawn();
    const time = state.time ?? elapsed;
    const speed = alive ? clamp(state.speed ?? 0, 0, 6) : 0;
    const fireAge = state.fireAge ?? 10;
    if (state.gun && state.gun !== gun) {
      gun = state.gun;
      if (current) current.visible = false;
      if (!rack.has(gun)) {
        const tagger = createTagger(gun, true);
        const proxy = standIn(tagger, gun);
        if (proxy) proxies.push(proxy);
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
    for (const proxy of proxies) {
      // A gun past 10 m is not missed in a puddle.
      proxy.layers.set(layers.shadow);
      if (range <= 10) proxy.layers.enable(layers.mirror);
    }
    shadow.visible = state.grounded !== false;
    if (!body) return;
    const { near } = body;
    const yaw = state.yaw ?? group.rotation.y;
    const pitch = clamp(state.pitch ?? 0, -1.18, 1.18);
    fall = alive ? 0 : Math.min(1, fall + step * 1.7);
    crouch = THREE.MathUtils.damp(crouch, state.crouch ? 1 : 0, 14, step);
    deploy = THREE.MathUtils.damp(deploy, alive && state.interact > 0 ? 1 : 0, 9, step);
    group.updateWorldMatrix(true, false);
    // The game owns where a player is; the kit's own shoves last one frame.
    if (alive) {
      near.root.position.set(0, 0, 0);
      legs(state, speed, step, yaw);
      near.root.rotation.y = Math.PI + wrap(facing - group.rotation.y);
    }
    if (state.hp != null) {
      if (health != null && state.hp < health && alive) {
        const blow = state.blow, heavy = health - state.hp >= 45;
        _a.set(blow?.dx ?? Math.sin(yaw), 0, blow?.dz ?? Math.cos(yaw));
        const stumble = heavy && speed < 0.25;
        near.hit(_a, stumble ? 1.1 : clamp((health - state.hp) / 50, 0.4, 0.9));
        if (stumble) {
          staggered = 0.8;
          key = gait = '';
        }
      }
      health = state.hp;
    }
    const wanted = current && alive && !(deploy > 0.5) ? gun : null;
    if (wanted !== held) {
      if (wanted) near.hold(socket, 'right', gun === 'pulse' ? holds.pistol : holds.rifle);
      else near.hold(null, 'right');
      held = wanted;
      reloading = false;
    }
    if (died) {
      const blow = state.blow;
      // Without a direction he goes over backwards, away from where he faced.
      near.fall(_a.set(blow?.dx ?? Math.sin(yaw), 0, blow?.dz ?? Math.cos(yaw)).clone());
      near.hold(null, 'right');
      held = null;
      dropped.at.copy(socket.position);
      dropped.turn.copy(socket.quaternion);
    }
    // The game drops the dead man's cap on the street: never show two.
    for (const mesh of body.caps) mesh.visible = alive && (range <= farRange || body.far.meshes.includes(mesh));
    if (alive) {
      sight.position.set(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch))
        .multiplyScalar(30).add(group.getWorldPosition(_b));
      sight.position.y += state.crouch ? 1.02 : 1.55;
      if (held) near.aim(sight);
      const reload = state.reload > 0;
      if (reload && !reloading && held) near.reload();
      reloading = reload;
      if (fireAge < lastFire && fireAge < 0.1) near.fire();
      lastFire = fireAge;
      // Both hands go to the wire set in front of him.
      const busy = deploy > 0.5;
      if (busy) {
        const wobble = Math.sin(time * 9 + rhythm) * 0.025;
        hand.position.set(0.1, 0.72 - 0.35 * crouch + wobble, -0.42);
        other.position.set(-0.11, 0.72 - 0.35 * crouch - wobble, -0.4);
        group.localToWorld(hand.position);
        group.localToWorld(other.position);
      }
      if (busy !== planting) {
        near.reach('right', busy ? hand : null);
        near.reach('left', busy ? other : null);
        planting = busy;
      }
    }
    near.update(step);
    // The kit keeps the trunk on the floor but not the toes.
    if (!alive) near.root.position.y = 0.05 * fall;
    if (alive) {
      const drop = 0.4 * crouch + 0.07 * deploy, lean = 0.6 * crouch + 0.22 * deploy;
      if (drop > 0.001) {
        const moved = stoop(body, drop, lean, facing);
        if (held) socket.position.add(moved.applyQuaternion(group.getWorldQuaternion(_q).invert()));
      }
      socket.visible = deploy <= 0.5;
    } else {
      // The gun leaves the hands and settles flat beside the body.
      const k = fall * fall;
      socket.position.copy(dropped.at).lerp(rest, k);
      socket.quaternion.copy(dropped.turn).slerp(flat, k);
      socket.visible = true;
    }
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
      projectShadow(shadow.geometry, 0, 0, 0, .52 + .72 * drop, .46 + .14 * Math.min(1, speed / 4.8) + .2 * drop,
        (near.root.rotation.y - Math.PI) * (1 - drop), .72 + .1 * crouch + .16 * drop);
      shadow.geometry.attributes.position.needsUpdate = true;
      shadow.geometry.attributes.color.needsUpdate = true;
    }
  }

  update({ alive: true }, 0);
  function dispose() {
    body?.dispose();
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
