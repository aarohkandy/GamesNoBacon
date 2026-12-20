import * as THREE from 'three';
import { createFlash, peerWrist } from './taggers.js';
import { followPulse, strike, wristBounce, localShotAge } from './finger-pulse.js';
import { localFingers } from './operator-fingers.js';
import { neckMotion } from './operator-neck.js';
import { stepRhythm, footTravel } from './operator-stride.js';
import { createBalance, adjustStance } from './operator-balance.js';
import { mirroredArm, seatCoil, crossing, armSwing } from './operator-mirror.js';
import { waveLift, raisePalm } from './operator-wave.js';
import { bendSeams } from './operator-joints.js';
import { buildKit } from './operator-kit.js';
import { uniform, coatKit } from './operator-mesh.js';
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
      side, mirror: mirroredArm(side),
      plant: { held: false, x: 0, z: 0, dx: 0, dz: 0 },
      thigh: joint('Thigh.' + label, root), shin: joint('Shin.' + label, root),
      foot: joint('Shoe.' + label, root), upper: joint('Sleeve.' + label, torso),
      lower: joint('Forearm.' + label, torso), hand: joint('Glove.' + label, torso),
      ankle: joint('Ankle.' + label, root), knee: joint('Knee.' + label, root),
      shoulder: joint('Shoulder.' + label, torso), elbow: joint('Elbow.' + label, torso),
    };
  });
  return { bones, root, torso, head, pack, limbs };
}

const down = new THREE.Vector3(0, -1, 0);
const direction = new THREE.Vector3(), segment = new THREE.Vector3(), bend = new THREE.Vector3();
const origin = new THREE.Vector3(), target = new THREE.Vector3(), middle = new THREE.Vector3();
const { clamp, damp, smoothstep } = THREE.MathUtils;
const turn = Math.PI * 2;

// Correct small differences between the interpolated character transform and
// the velocity reported by the server. Release the correction during toe-off.
function holdFoot(plant, position, c, s, airbornePhase, canPlant) {
  if (!canPlant) {
    plant.held = false;
    plant.dx = plant.dz = 0;
    return;
  }
  if (airbornePhase > 0) {
    plant.held = false;
    const fade = 1 - smoothstep(airbornePhase, 0, .36);
    target.x += plant.dx * fade;
    target.z += plant.dz * fade;
    return;
  }
  const x = position.x + target.x * c + target.z * s;
  const z = position.z + target.z * c - target.x * s;
  const dx = plant.x - x, dz = plant.z - z;
  // The 30 Hz simulation can advance by .193 m between samples during
  // a sprint. Allow one full tick of correction during a cadence change.
  if (!plant.held || dx * dx + dz * dz > .0441) {
    // A fresh contact, teleport or abrupt turn starts a new support point.
    plant.x = x;
    plant.z = z;
    plant.held = true;
    plant.dx = plant.dz = 0;
  } else {
    plant.dx = c * dx - s * dz;
    plant.dz = s * dx + c * dz;
    target.x += plant.dx;
    target.z += plant.dz;
  }
}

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

function profile(team, rig, id, wrist = false) {
  // Neighbouring spawn slots have different lead legs and breathing cycles.
  // Geometry is still pooled into three field kits per team.
  const seed = id >>> 0;
  const variant = seed % 3;
  const phase = seed * 2.3999632297 % (2 * Math.PI);
  const pace = 1 + .063 * Math.sin(phase * 1.618);
  const stance = Math.cos(phase);
  const weight = Math.sin(phase);
  const key = team + variant + (wrist ? '/wrist' : '');
  if (!geometryCache.has(key)) geometryCache.set(key, buildKit(team, rig, variant, wrist));
  const shoulder = variant === 2 ? .196 : .213;
  return { seed, phase, pace, stance, weight, wrist, shoulder, geometry: geometryCache.get(key) };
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
  const balance = createBalance();
  const rhythm = stepRhythm();
  const neck = neckMotion();
  const fingers = localFingers();
  const shotAge = localShotAge();
  let bounce;

  const rack = new Map();
  const flashes = new Map();
  const socket = new THREE.Group();
  socket.name = 'Tagger mount';
  torso.add(socket);
  let gun, current, elapsed = 0, stride = kit.phase, crouch = 0, moving = 0, fall = 0, prevAlive = true;
  const fallSign = team === 'a' ? -1 : 1;
  const carry = new THREE.Vector3();
  const inverseRoll = new THREE.Quaternion();
  const inverseSpine = new THREE.Quaternion();
  head.scale.set(.838, 1, .865);
  let airborne = 0, focus = 0, deploying = 0;
  let gaitX = 0, gaitZ = 0, lastX = 0, lastZ = 0, lastTravel = -1;
  let hipYaw = 0, lead = 1;

  function update(state, dt) {
    // The renderer reuses a slot across LAN reconnects and bot substitutions.
    const wrist = state.wrist === true;
    if ((state.id != null && (state.id >>> 0) !== kit.seed) || wrist !== kit.wrist) {
      kit = profile(team, rig, state.id ?? kit.seed, wrist);
      body.geometry = kit.geometry;
      if (wrist && !bounce) bounce = wristBounce(team, uniform, coatKit);
      body.material = wrist ? bounce.material : uniform;
      body.updateMorphTargets();
      group.name = 'Operator ' + team + '/' + kit.seed;
      balance.reset();
      rhythm.reset();
      neck.reset();
      stride = kit.phase;
      gaitX = gaitZ = hipYaw = 0;
      lead = 1;
      lastTravel = -1;
      for (const leg of limbs) {
        leg.plant.held = false;
        leg.mirror.reset();
      }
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
    const reloadProgress = state.reload > 0 && state.reloadTime > 0
      ? clamp(1 - state.reload / state.reloadTime, 0, 1) : 0;
    const reload = Math.sin(Math.PI * reloadProgress);
    // Tracking loss cancels the flash without interrupting an accepted shot's recoil.
    const fireAge = state.fireAge ?? 10;
    const pulseAge = shotAge(wrist ? state.motion : null, fireAge, step);
    const wave = waveLift(state);
    const trigger = state.motion?.leftHanded ? state.motion.left : state.motion?.right;
    const trackedFire = state.motion?.webcam && state.motion.firing && trigger?.pinch;
    const mirror = wrist && alive && !state.aim && !state.interact && !state.reload &&
      (trackedFire || !state.trigger && !state.fire) && (fireAge > .22 || state.motion?.webcam) && !wave;
    const motion = mirror && state.motion?.webcam ? state.motion : null;
    const spacing = crossing(motion);
    const triggerSide = state.motion?.leftHanded ? -1 : 1;
    const kick = fireAge >= 0 && fireAge < .18 ? Math.sin(17.45 * fireAge) * Math.exp(-16 * fireAge) : 0;
    const equipmentKey = wrist ? state.gun + '/wrist' : state.gun;
    if (state.gun && equipmentKey !== gun) {
      gun = equipmentKey;
      if (current) current.visible = false;
      if (!rack.has(gun)) {
        const tagger = wrist ? peerWrist(state.gun) : createTagger(state.gun, true);
        const flash = wrist ? followPulse(team) : createFlash(state.gun);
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
      if (flash.children[0].isSprite) {
        strike(flash.children[0], team, alive ? pulseAge : 10);
        flash.visible = flash.children[0].visible;
      } else {
        flash.visible = alive && fireAge >= 0 && fireAge < 0.061;
        if (flash.visible) {
          flash.scale.setScalar(1.1 - fireAge * 8);
          flash.rotation.z = fireAge * 46;
        }
      }
    }
    if (alive && !prevAlive) {
      crouch = state.crouch ? 1 : 0;
      moving = gaitX = gaitZ = hipYaw = 0;
      lead = 1;
    }
    prevAlive = alive;
    fall = alive ? 0 : Math.min(1, fall + step * 2.15);
    const drop = THREE.MathUtils.smoothstep(fall, 0, 1);
    const requested = state.crouch ? 1 : 0;
    airborne = THREE.MathUtils.damp(airborne, alive && state.grounded === false ? 1 : 0, 22, step);
    shadow.begin(state.grounded !== false, state.exposure);
    crouch = THREE.MathUtils.damp(crouch, requested, 20, step);
    moving = THREE.MathUtils.damp(moving, Math.min(1, speed / 4.8), 13, step);
    // Set cadence from horizontal velocity. While a foot supports the body
    // its local speed must be exactly opposite the operator's travel speed.
    gaitX = damp(gaitX, speed * clamp(state.strafe ?? 0, -1, 1), 23, step);
    gaitZ = damp(gaitZ, -speed * clamp(state.forward ?? 1, -1, 1), 23, step);
    const gaitSpeed = Math.hypot(gaitX, gaitZ);
    const rate = (.91 + .215 * gaitSpeed) * pace * Math.min(1, gaitSpeed);
    const stepping = wrist && alive && state.motion?.webcam && state.grounded !== false && !state.crouch && !state.interact;
    if (!stepping) rhythm.reset();
    rhythm.update(stepping ? state.motion.step : null, stride, rate, gaitSpeed, step);
    const { cadence } = rhythm;
    const cycleTime = cadence > .001 ? 1 / cadence : 0;
    const length = gaitSpeed * cycleTime;
    const support = Math.min(.56, (.59 - .135 * crouch) / Math.max(.01, length));
    stride = (rhythm.stride + step * turn * cadence) % turn;
    const walking = smoothstep(gaitSpeed, .05, 1.25);
    balance.update(step, group.rotation.y, state, walking);
    const landing = balance.impact * (1 - .85 * crouch);
    const sprint = smoothstep(gaitSpeed, 2.8, 5.8) * (1 - crouch) * (1 - airborne);
    const lateral = gaitX / Math.max(1, gaitSpeed);
    const forward = -gaitZ / Math.max(1, gaitSpeed);
    // Reverse the lead leg on a diagonal retreat. Keep it through a pure
    // sidestep so small direction changes cannot flip the pelvis each frame.
    if (Math.abs(forward) > .2) lead = Math.sign(forward);
    hipYaw = damp(hipYaw, -lead * lateral * (.56 + .36 * sprint), 18, step);
    const sway = Math.sin(stride) * moving;
    const load = Math.cos(stride) * moving * (1 - airborne);
    const relaxed = state.aim ? 0 : (1 - focus) * (1 - deploying) * (1 - airborne)
      * (1 - drop) * (motion ? 1 : smoothstep(fireAge, .15, .56));
    const rest = relaxed * (1 - moving) * (1 - reload);
    const tuck = relaxed * sprint * (1 - reload);
    const clock = time * pace + phase;
    const breath = Math.sin(clock * 2.26) * .004 * (1 - moving);
    const shift = rest * (.035 * weight + .021 * Math.sin(clock * .79));
    const planted = (1 - crouch) * (1 - moving) * (1 - airborne) * (1 - drop);
    // Sit into the planted leg and bring the chest forward over the lead
    // knee. The opposing shifts keep the visor over the server's hit volume.
    const settle = planted * (.044 + .009 * stance + .012 * focus);
    const hipHeight = 0.898 - crouch * 0.4814 - .42 * settle - .069 * landing
      - moving * (1 - 0.63 * crouch) * (0.036 + 0.025 * Math.cos(stride * 2)) + breath;
    const heldKnee = rhythm.lift * (1 - walking);
    const transfer = -.085 * heldKnee + (.038 + .015 * Math.abs(lateral)) * load + shift + balance.shift - .029 * planted * (1 - rest)
      - (.067 + .017 * stance) * crouch * (1 - .55 * moving) * (1 - drop);
    root.position.set(transfer, THREE.MathUtils.lerp(hipHeight, 0.248, drop), .063 * crouch + settle);
    root.rotation.set(0.089 * drop, hipYaw + balance.hip - .135 * sway * forward + .079 * stance * rest, fallSign * drop * 1.533);
    inverseRoll.copy(root.quaternion).invert();
    const lean = .05 * planted + .077 * landing + 1.4 * settle;
    torso.position.y = .54 * settle;
    // Stagger the shoulders to seat the stock in the right shoulder pocket.
    // Open up while sprinting and draw the leading elbow in when sighting.
    const pistol = wrist || gun === 'pulse';
    const brace = (.235 + .078 * focus + .072 * stance - (pistol ? .091 : 0))
      * (1 - .44 * moving) * (1 - drop);
    const drive = sprint * (.061 + .018 * weight);
    torso.rotation.set(-lean - .31 * crouch - .117 * moving * (1 - .75 * crouch) - drive * forward
      - .14 * deploying + .132 * pitch + .035 * kick,
      -.91 * balance.hip - .86 * hipYaw + (.15 + .083 * relaxed) * sway * forward - brace,
      .063 * load - .065 * lateral + .035 * reload + shift * .88 - .033 * focus, 'YXZ');
    // The harness follows the spine, but the pack lags each foot strike.
    pack.position.set(-.007 * sway, .024 * (balance.impact - balance.pack) - .011 * moving * Math.cos(2 * stride - .65), .006 * moving);
    pack.rotation.set(-.07 * balance.pack + .025 * moving * Math.sin(2 * stride - .38), .17 * balance.hip + .029 * sway, .017 * sway);
    // Stabilize the head and weapon against the compound lean of the hips
    // and shoulders. Let the eyes lead a lateral step when out of combat.
    inverseSpine.copy(torso.quaternion).invert().multiply(inverseRoll);
    head.position.set(.007 + .014 * focus, .652, -.042);
    const glance = rest * (.21 * Math.sin(clock * .91) + .084 * Math.sin(clock * 1.78 + phase))
      - .165 * lateral * relaxed;
    head.rotation.set(.78 * pitch - .41 * deploying - .23 * reload - .043 * rest * Math.sin(clock * 1.26),
      glance, -.18 * fallSign * drop + .046 * rest * Math.cos(clock * .57)
        - (pistol ? .026 : .078) * focus * (1 + .52 * stance), 'YXZ');
    if (wrist && alive) neck.pose(head, state.motion?.webcam ? state.motion.head : null, step, focus);
    else neck.reset();
    if (!drop) head.quaternion.premultiply(inverseSpine);

    // Pitch around the shoulder, with a slight right offset in an open stance.
    // Cradle the fore-end diagonally across the ribs on a run. Aiming or a
    // shot restores the true sightline immediately, even mid-stride.
    const dropBarrel = tuck * (.51 + .068 * weight + .057 * Math.cos(2 * stride - .8));
    const aimAngle = pitch - .38 * reload - .77 * deploying - dropBarrel
      - rest * (.23 + .113 * weight + .018 * Math.sin(clock * 1.65));
    socket.rotation.set(aimAngle, -.22 * reload + tuck * (.47 + .076 * sway + .06 * stance),
      .51 * reload - .055 * moving - .43 * deploying - .108 * rest - .16 * tuck + .16 * kick + .064 * focus * weight, 'YXZ');
    if (!drop) socket.quaternion.premultiply(inverseSpine);
    // Rifles are seated at the shoulder. A pistol can extend much farther
    // from the rib cage, with the support hand cupped under the firing hand.
    const extension = pistol ? (.09 + .135 * Math.max(focus, 1 - smoothstep(fireAge, .15, .56)) + .012 * weight)
      * (1 - .65 * tuck) * (1 - deploying) * (1 - reload) : 0;
    carry.set(0, -.017, -.347 - extension + .033 * tuck + .046 * reload + .074 * kick).applyQuaternion(socket.quaternion);
    socket.position.set(.103 - .043 * focus + .041 * tuck, .504 + .054 * focus - .095 * deploying
      - tuck * (.044 + .015 * load), -.012).add(carry);
    socket.visible = drop < 0.74;

    const c = Math.cos(group.rotation.y), s = Math.sin(group.rotation.y);
    const displaced = (group.position.x - lastX) ** 2 + (group.position.z - lastZ) ** 2;
    // A 60 Hz renderer can see the same 30 Hz server position twice.
    if (displaced > 1e-9) lastTravel = displaced < .36 ? elapsed : -1;
    const canPlant = alive && state.grounded !== false && walking > .5 && elapsed - lastTravel < .05;
    lastX = group.position.x;
    lastZ = group.position.z;
    const spread = .107 + .04 * Math.abs(lateral) + .055 * crouch;
    const width = THREE.MathUtils.lerp(.157 + .074 * crouch + .022 * stance + .021 * planted,
      spread * Math.cos(hipYaw), walking);
    const stagger = THREE.MathUtils.lerp(.112 + .079 * crouch + .043 * weight,
      .012 + .037 * crouch - spread * Math.sin(hipYaw), walking);
    for (const { side, thigh, shin, foot, upper, lower, hand, plant, mirror: arm } of limbs) {
      const cycle = (stride / turn + .5 * support + (side < 0 ? .5 : 0)) % 1;
      const swing = Math.max(0, (cycle - support) / (1 - support));
      // Cubic recovery joins the constant-speed ground stroke at both ends.
      // The heel comes up early and rolls forward under the advancing knee.
      const travel = footTravel(cycle, swing, support, cycleTime, gaitSpeed) * walking;
      // Lift a parked foot directly. During travel, bend the measured leg
      // only as it swings. The weight-bearing sole stays on the surface.
      const held = Math.max(0, side * heldKnee);
      const effort = Math.max(0, side * rhythm.lift);
      const recovery = Math.sin(Math.PI * swing) * walking;
      const lift = recovery + held;
      const heel = Math.cos(Math.PI * swing);
      const clearance = recovery * (.108 - .045 * crouch + sprint * (.089 + .058 * heel) + .103 * effort) + .27 * held;
      origin.set(0.093 * side, -0.007, 0);
      target.set(
        side * width + travel * gaitX,
        .093 - hipHeight + clearance,
        side * stagger + travel * gaitZ - .017 * crouch - .095 * held,
      );
      const pivotStep = side < 0 ? balance.left : balance.right;
      adjustStance(target, pivotStep);
      holdFoot(plant, group.position, c, s, clearance > .002 ? swing : 0, canPlant);
      target.x -= transfer;
      target.z -= root.position.z;
      if (state.grounded === false) {
        target.y += airborne * (0.145 - 0.082 * side);
        target.z += airborne * (0.214 * side - 0.024 * clamp(state.vy ?? 0, -4, 4));
      }
      if (drop > 0) {
        // Let the legs slide sideways on landing, keeping both shoes above
        // the floor while the pelvis rolls onto one side.
        target.x = THREE.MathUtils.lerp(target.x, 0.677 * fallSign + 0.055 * side, drop);
        target.y = 0.105 - root.position.y + 0.073 * drop + lift * 0.141 * (1 - drop);
        target.z = THREE.MathUtils.lerp(target.z, -0.17 + side * 0.206, THREE.MathUtils.smoothstep(drop, 0, 0.44));
      }
      target.applyQuaternion(inverseRoll);
      const toeYaw = hipYaw + pivotStep.yaw - root.rotation.y - .16 * side;
      shadow.foot(root, target, side, lift, drop, toeYaw);
      // At a quick cadence change the body can outrun the trailing leg.
      // Rock onto the toe 186 mm in front of the ankle, preserving that
      // world-space point while the shoe clears the floor.
      const tip = stepping && target.z > .18 ? clamp((target.distanceTo(origin) - .838) * 5.6, 0, .50) : 0;
      if (tip) target.y += .091 * (Math.cos(tip) - 1) + .186 * Math.sin(tip);
      const roll = -tip - .28 * held + recovery * (-.21 - .26 * sprint - (.27 + .17 * sprint) * heel) * forward;
      // The contact patch is centred 54 mm ahead of the ankle and 91 mm
      // below it. Retract the ankle as the boot rolls over this point.
      const pivot = .091 * Math.sin(roll) + .054 * (Math.cos(roll) - 1) + .132 * (Math.cos(tip) - 1);
      target.x += Math.sin(toeYaw) * pivot;
      target.z += Math.cos(toeYaw) * pivot;
      jointBetween(thigh, shin, 0.418, 0.407, (.23 + .24 * planted) * side + 0.75 * drop * fallSign, Math.sin(drop * Math.PI) * 0.66, -1);
      foot.position.copy(target);
      foot.rotation.set(roll - (state.grounded === false ? .19 * airborne : 0), toeYaw, .055 * side * drop, 'YXZ');

      const right = side > 0;
      origin.set(side * (kit.shoulder - .031 * drop), .475, 0);
      if (right) target.set(.012, -.105, .12);
      else if (wrist) target.set(-.205 + .086 * focus, -.207 + .073 * focus, .127 + .04 * tuck);
      else if (pistol) target.set(-.045, -.129, .091);
      else target.set(-0.019, -0.075, -0.2);
      // Keep the coil and its flash in the same hand frame as the rig.
      const wristRoll = wrist ? (right ? .97 : -.74) : !right && pistol ? -.46 : side * .19;
      target.applyQuaternion(socket.quaternion).add(socket.position);
      if (!right && reloadProgress > 0) {
        // The support palm drops to the belt, pushes the cell into the
        // socket under the receiver, then wraps around the fore-end again.
        const belt = smoothstep(reloadProgress, .02, .31) * (1 - smoothstep(reloadProgress, .35, .68));
        const cell = smoothstep(reloadProgress, .35, .68) * (1 - smoothstep(reloadProgress, .78, .98));
        if (wrist) carry.set(-.048, -.035, .21);
        else carry.set(-.025, pistol ? -.105 : -.151, -.048);
        carry.applyQuaternion(socket.quaternion).add(socket.position);
        target.lerp(carry, cell);
        target.lerp(carry.set(-.185, .113, -.194), belt);
      }
      if (!right) {
        target.x -= .123 * deploying;
        target.y -= .083 * deploying;
      }
      hand.position.copy(target);
      hand.quaternion.copy(socket.quaternion);
      hand.rotateZ(wristRoll);
      if (!right) hand.rotateX(pistol ? .13 : -.44);
      if (!right && wave > 0) raisePalm(hand, state.wave, wave, inverseSpine);
      const swingArm = motion ? armSwing(hand, side, stride, moving, sprint, (1 - airborne) * (1 - crouch)) : 0;
      if (!mirror) arm.reset();
      else if (motion || arm.amount) arm.pose(right ? motion?.right : motion?.left, origin, hand, inverseSpine, step, spacing);
      const index = right ? 1 : 0;
      const greeting = !right && wave ? smoothstep(wave,.15,.87) : 0;
      body.morphTargetInfluences[index] = greeting || arm.amount * arm.spread;
      if (wrist) {
        // The trigger index rests half-curled when its wrist leaves the
        // image during a run. A tracked hand always gets full control.
        const curl = right ? .55 * swingArm * (1 - arm.amount) : 0;
        const touch = arm.amount * arm.touch + curl;
        body.morphTargetInfluences[index+2] = greeting || arm.amount * (1-arm.touch) * arm.pair;
        body.morphTargetInfluences[index+4] = touch;
        if (side === triggerSide && current) seatCoil(current,socket,hand,side,flashes.get(gun),touch);
      }
      // Solve to the wrist in the rotated glove frame, including reload cant.
      target.set(side * .032, -.022, .038).applyQuaternion(hand.quaternion).add(hand.position);
      const liftArm = right ? 0 : wave;
      const poleX = side * (.45 - .38 * drop - .13 * focus - .12 * tuck + .47 * liftArm);
      bend.set(poleX,-1,.47 - .66 * liftArm).multiplyScalar(.28).lerp(arm.bend,arm.amount);
      jointBetween(upper, lower, .305, .291, bend.x, bend.y, bend.z);
    }
    bendSeams(limbs);
    fingers.pose(body, kit.geometry, limbs, state.motion?.webcam && state.motion.leftHanded, flashes.get(gun));
    if (wrist) bounce.light(body, flashes.get(gun));
    shadow.end(drop, moving);
  }

  update({ alive: true }, 0);
  function dispose() {
    fingers.dispose();
    body.skeleton.dispose();
    bounce?.material.dispose();
    shadow.dispose();
    // The taggers and athlete geometry are shared. Flashes belong only to
    // this rig, with one material shared between each flash's two elements.
    for (const flash of flashes.values()) {
      const materials = new Set();
      for (const child of flash.children) {
        if (!child.isSprite) child.geometry.dispose();
        materials.add(child.material);
      }
      for (const material of materials) material.dispose();
    }
    flashes.clear();
    rack.clear();
  }
  return { group, update, dispose, get muzzle() { return flashes.get(gun); } };
}
