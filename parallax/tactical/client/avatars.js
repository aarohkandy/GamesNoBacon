import * as THREE from 'three';
import { createFlash } from './taggers.js';
import { buildKit } from './operator-kit.js';
import { uniform } from './operator-mesh.js';
import { operatorContact } from './operator-contact.js';

// The bind pose for every joint is identity. Vertices are authored in joint
// space, so the whole athlete can share a single draw call and shadow pass.
const sides = [-1, 1];
const geometryCache = new Map();

function makeRig() {
  const bones = [];
  function joint(name, parent) {
    const bone = new THREE.Bone();
    bone.name = name;
    bone.userData.paletteIndex = bones.length;
    bones.push(bone);
    if (parent) parent.add(bone);
    return bone;
  }
  const root = joint('Pelvis');
  const torso = joint('Spine', root);
  const head = joint('Helmet', torso);
  const pack = joint('Power pack', torso);
  const limbs = sides.map(side => {
    const label = side < 0 ? 'L' : 'R';
    return {
      side,
      thigh: joint('Thigh.' + label, root), shin: joint('Shin.' + label, root),
      foot: joint('Shoe.' + label, root), upper: joint('Sleeve.' + label, torso),
      lower: joint('Forearm.' + label, torso), hand: joint('Glove.' + label, torso),
    };
  });
  return { bones, root, torso, head, pack, limbs };
}

const down = new THREE.Vector3(0, -1, 0);
const direction = new THREE.Vector3(), segment = new THREE.Vector3(), bend = new THREE.Vector3();
const origin = new THREE.Vector3(), target = new THREE.Vector3(), middle = new THREE.Vector3();
const clamp = THREE.MathUtils.clamp;

function poseSegment(bone, from, to, length) {
  segment.subVectors(to, from);
  bone.position.copy(from);
  bone.scale.y = Math.max(0.001, segment.length() / length);
  bone.quaternion.setFromUnitVectors(down, segment.normalize());
}

// Solve a knee or elbow on the plane between the two endpoints and the pole.
// The grip and soles stay attached as the jacket leans and shoulders sway.
function jointBetween(first, second, upper, lower, poleX, poleY, poleZ) {
  direction.subVectors(target, origin);
  const distance = Math.max(0.001, direction.length());
  direction.divideScalar(distance);
  const along = (distance * distance + upper * upper - lower * lower) / (2 * distance);
  const height = Math.sqrt(Math.max(0, upper * upper - along * along));
  bend.set(poleX, poleY, poleZ);
  bend.addScaledVector(direction, -direction.dot(bend)).normalize();
  middle.copy(origin).addScaledVector(direction, along).addScaledVector(bend, height);
  poseSegment(first, origin, middle, upper);
  poseSegment(second, middle, target, lower);
}

function profile(team, rig, id) {
  // Neighbouring spawn slots have different lead legs and breathing cycles.
  // Geometry is still pooled into three field kits per team.
  const seed = id >>> 0;
  const variant = seed % 3;
  const phase = seed * 2.3999632297 % (2 * Math.PI);
  const pace = 1 + .063 * Math.sin(phase * 1.618);
  const stance = Math.cos(phase);
  const weight = Math.sin(phase);
  const key = team + variant;
  if (!geometryCache.has(key)) geometryCache.set(key, buildKit(team, rig, variant));
  return { seed, phase, pace, stance, weight, geometry: geometryCache.get(key) };
}

export function createAthlete(team, createTagger, id = 0) {
  const rig = makeRig();
  const { root, torso, head, pack, limbs } = rig;
  const group = new THREE.Group();
  let kit = profile(team, rig, id);
  group.name = 'Operator ' + team + '/' + kit.seed;
  const body = new THREE.SkinnedMesh(kit.geometry, uniform);
  body.name = 'Athlete';
  body.castShadow = true;
  body.receiveShadow = true;
  body.add(root);
  body.bind(new THREE.Skeleton(rig.bones));
  body.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.81, 0), 1.43);
  group.add(body);
  const shadow = operatorContact(group);

  const rack = new Map();
  const flashes = new Map();
  const socket = new THREE.Group();
  socket.name = 'Tagger mount';
  torso.add(socket);
  let gun, current, elapsed = 0, stride = kit.phase, crouch = 0, moving = 0, fall = 0, prevAlive = true;
  const fallSign = team === 'a' ? -1 : 1;
  const carry = new THREE.Vector3();
  const inverseRoll = new THREE.Quaternion();
  let airborne = 0, focus = 0, deploying = 0;

  function update(state, dt) {
    // The renderer reuses a slot across LAN reconnects and bot substitutions.
    if (state.id != null && state.id !== kit.seed) {
      kit = profile(team, rig, state.id);
      body.geometry = kit.geometry;
      group.name = 'Operator ' + team + '/' + kit.seed;
      stride = kit.phase;
    }
    const { phase, pace, stance, weight } = kit;
    const step = clamp(dt, 0, 0.1);
    elapsed += step;
    const alive = state.alive !== false;
    const time = state.time ?? elapsed;
    const speed = alive ? clamp(state.speed ?? 0, 0, 6) : 0;
    const pitch = clamp(state.pitch ?? 0, -1.18, 1.18);
    focus = THREE.MathUtils.damp(focus, state.aim ? 1 : 0, 18, step);
    deploying = THREE.MathUtils.damp(deploying, state.interact > 0 ? 1 : 0, 16, step);
    const reload = state.reload > 0 && state.reloadTime > 0
      ? Math.sin(Math.PI * clamp(state.reload / state.reloadTime, 0, 1)) : 0;
    const fireAge = state.fireAge ?? 10;
    const kick = fireAge < 0.18 ? Math.sin(17.45 * fireAge) * Math.exp(-16 * fireAge) : 0;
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
    if (alive && !prevAlive) { crouch = state.crouch ? 1 : 0; moving = 0; }
    prevAlive = alive;
    fall = alive ? 0 : Math.min(1, fall + step * 2.15);
    const drop = THREE.MathUtils.smoothstep(fall, 0, 1);
    const requested = state.crouch ? 1 : 0;
    airborne = THREE.MathUtils.damp(airborne, alive && state.grounded === false ? 1 : 0, 22, step);
    shadow.begin(state.grounded !== false);
    crouch = THREE.MathUtils.damp(crouch, requested, 20, step);
    moving = THREE.MathUtils.damp(moving, Math.min(1, speed / 4.8), 13, step);
    stride += step * (5.6 + speed * 1.45) * Math.min(1, speed * 2) * pace;
    const sway = Math.sin(stride) * moving;
    const rest = (1 - drop) * (1 - focus) * (1 - moving) * (1 - deploying) * (1 - airborne)
      * THREE.MathUtils.smoothstep(fireAge, .13, .6);
    const clock = time * pace + phase;
    const breath = Math.sin(clock * 2.26) * .004 * (1 - moving);
    const shift = rest * (.022 * weight + .012 * Math.sin(clock * .79));
    const hipHeight = 0.898 - crouch * 0.4814
      - moving * (1 - 0.63 * crouch) * (0.036 + 0.025 * Math.cos(stride * 2)) + breath;
    root.position.set(0.026 * sway + shift, THREE.MathUtils.lerp(hipHeight, 0.248, drop), 0.085 * crouch);
    root.rotation.set(0.089 * drop, 0.103 * sway + .079 * stance * rest, fallSign * drop * 1.533);
    inverseRoll.copy(root.quaternion).invert();
    const lean = (0.054 + 0.021 * focus) * (1 - crouch) * (1 - moving) * (1 - drop);
    torso.rotation.set(-lean - 0.31 * crouch - 0.134 * moving * (1 - 0.75 * crouch) - 0.14 * deploying + 0.132 * pitch + 0.035 * kick,
      -0.107 * sway - 0.041 - .031 * stance * rest, -0.049 * sway + 0.035 * reload + shift * .88);
    // The harness follows the spine, but the pack lags each foot strike.
    pack.position.set(-.007 * sway, -.011 * moving * Math.cos(2 * stride - .65), .006 * moving);
    pack.rotation.set(.025 * moving * Math.sin(2 * stride - .38), .029 * sway, .017 * sway);
    head.position.set(0.012, 0.652, -0.058);
    head.rotation.set(0.78 * pitch - torso.rotation.x - 0.41 * deploying - 0.23 * reload,
      -root.rotation.y - torso.rotation.y + .125 * rest * Math.sin(clock * .91),
      -0.18 * fallSign * drop + .027 * rest * Math.cos(clock * .57));

    // Pitch around the shoulder, with a slight right offset in an open stance.
    const aim = focus;
    const aimAngle = pitch - torso.rotation.x - 0.46 * reload - 0.77 * deploying + 0.13 * kick
      - rest * (.16 + .086 * weight + .018 * Math.sin(clock * 1.65));
    socket.rotation.set(aimAngle, 0.041 - 0.3 * reload, 0.51 * reload - 0.055 * moving - 0.43 * deploying, 'YXZ');
    carry.set(0, -0.017, -0.347 + 0.046 * reload + 0.074 * kick).applyQuaternion(socket.quaternion);
    socket.position.set(0.103 - 0.043 * aim, 0.504 + 0.054 * aim - 0.095 * deploying, -0.012).add(carry);
    socket.visible = drop < 0.74;

    const strafe = clamp(state.strafe ?? 0, -1, 1);
    const forward = clamp(state.forward ?? 1, -1, 1);
    for (const { side, thigh, shin, foot, upper, lower, hand } of limbs) {
      const swing = side * Math.sin(stride);
      const lift = Math.max(0, Math.cos(stride) * side) * moving;
      const travel = swing * moving * (0.276 - 0.123 * crouch);
      origin.set(0.093 * side, -0.007, 0);
      target.set(
        side * (0.157 + 0.074 * crouch + .022 * stance * rest) + travel * strafe - 0.026 * sway - shift,
        0.093 - hipHeight + lift * (0.141 - 0.057 * crouch),
        side * (0.112 - 0.044 * moving + 0.079 * crouch + .068 * weight * rest) - travel * forward - 0.102 * crouch,
      );
      target.y += airborne * (0.145 - 0.082 * side);
      target.z += airborne * (0.214 * side - 0.024 * clamp(state.vy ?? 0, -4, 4));
      if (drop > 0) {
        // Let the legs slide sideways on landing, keeping both shoes above
        // the floor while the pelvis rolls onto one side.
        target.x = THREE.MathUtils.lerp(target.x, 0.677 * fallSign + 0.055 * side, drop);
        target.y = 0.105 - root.position.y + 0.073 * drop + lift * 0.141 * (1 - drop);
        target.z = THREE.MathUtils.lerp(target.z, -0.17 + side * 0.206, THREE.MathUtils.smoothstep(drop, 0, 0.44));
        target.applyQuaternion(inverseRoll);
      }
      shadow.foot(root, target, side, lift, drop);
      jointBetween(thigh, shin, 0.418, 0.407, 0.23 * side + 0.75 * drop * fallSign, Math.sin(drop * Math.PI) * 0.66, -1);
      foot.position.copy(target);
      foot.rotation.set(-0.35 * lift - 0.19 * airborne, -0.16 * side, 0.055 * side * drop);

      const right = side > 0;
      origin.set(side * (0.213 - 0.031 * drop), 0.475, 0);
      if (right) target.set(0.014, -0.105, 0.11);
      else if (gun === 'pulse') target.set(-0.043, -0.096, 0.063);
      else target.set(-0.019, -0.075, -0.2);
      target.applyQuaternion(socket.quaternion).add(socket.position);
      if (!right) {
        target.x -= 0.143 * reload + 0.123 * deploying;
        target.y -= 0.128 * reload + 0.083 * deploying;
        target.z += 0.247 * reload;
      }
      hand.position.copy(target);
      hand.quaternion.copy(socket.quaternion);
      hand.rotateZ(side * 0.19);
      if (!right) hand.rotateX(-0.44 * (gun !== 'pulse' ? 1 : 0));
      target.x += side * 0.032;
      target.y -= 0.022;
      target.z += 0.032;
      jointBetween(upper, lower, 0.305, 0.291, side * (0.56 - 0.49 * drop), -1, 0.47);
    }
    shadow.end(drop, moving);
  }

  update({ alive: true }, 0);
  function dispose() {
    body.skeleton.dispose();
    shadow.dispose();
    // The taggers and athlete geometry are shared. Flashes belong only to
    // this rig, with one material shared between each flash's two elements.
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
  return { group, update, dispose };
}
