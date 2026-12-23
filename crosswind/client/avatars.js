import * as THREE from 'three';
import { createFlash } from './taggers.js';
import { captured, createHuman, humansReady, layers, loadHumans, ranged, scales, variants } from './avatar-humans.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createPoser } from './avatar-pose.js';

// Players are posed procedurally on the human skeleton, matched to the server
// hit zones in shared/physics.js (eye 1.55 standing, 1.02 crouched).
export { loadHumans };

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

// Work in continuous world yaw. Each stance foot keeps its own heading until
// lifted, even when the camera or a network snapshot crosses the +/-PI seam.
function createPivot() {
  const shoes = [{ yaw: 0, lift: 0 }, { yaw: 0, lift: 0 }];
  let previous, lastTime, facing = 0, hips = 0, velocity = 0;
  let active = -1, phase = 0, from = 0, to = 0, turning = false;

  function advance(yaw, time, step, reset, walking, moving, crouch) {
    if (previous == null || reset || time - lastTime > 0.45 || time < lastTime) {
      facing = hips = yaw;
      velocity = 0;
      active = -1;
      turning = false;
      for (const shoe of shoes) { shoe.yaw = yaw; shoe.lift = 0; }
    } else {
      facing += Math.atan2(Math.sin(yaw - previous), Math.cos(yaw - previous));
    }
    previous = yaw;
    lastTime = time;

    // Exact critically damped response for this frame's aim sample.
    const error = hips - facing;
    const rate = 15 + 8 * moving + 11 * THREE.MathUtils.smoothstep(Math.abs(error), 0.86, 2.4);
    const decay = Math.exp(-rate * step);
    const impulse = velocity + rate * error;
    hips = facing + (error + impulse * step) * decay;
    velocity = (velocity - rate * impulse * step) * decay;

    if (walking) {
      active = -1;
      turning = false;
      for (const shoe of shoes) {
        shoe.yaw = THREE.MathUtils.damp(shoe.yaw, hips, 22, step);
        shoe.lift = THREE.MathUtils.damp(shoe.lift, 0, 24, step);
      }
    } else {
      const left = Math.abs(facing - shoes[0].yaw), right = Math.abs(facing - shoes[1].yaw);
      if (active < 0) {
        // Ignore small aim corrections. Once moving, gather the trailing foot.
        turning = Math.max(left, right) > (turning ? 0.035 : 0.21);
        if (turning) {
          active = left === right ? Number(facing < shoes[0].yaw) : Number(right > left);
          from = to = shoes[active].yaw;
          phase = 0;
        }
      }
      if (active >= 0) {
        const foot = shoes[active], anchor = shoes[1 - active];
        const span = 1.04;
        if (phase < 0.55) to = clamp(facing, anchor.yaw - span, anchor.yaw + span);
        const hurry = THREE.MathUtils.smoothstep(Math.max(left, right), 1.1, 2.2);
        phase = Math.min(1, phase + step / (0.137 + 0.024 * crouch - 0.058 * hurry));
        foot.yaw = THREE.MathUtils.lerp(from, to, THREE.MathUtils.smoothstep(phase, 0, 1));
        foot.lift = (0.05 - 0.012 * crouch) * Math.sin(Math.PI * phase) ** 2 * clamp(Math.abs(to - from) * 2, 0.4, 1);
        if (phase === 1) { foot.lift = 0; active = -1; }
      }
      for (let i = 0; i < 2; i++) {
        if (i !== active) shoes[i].lift = THREE.MathUtils.damp(shoes[i].lift, 0, 24, step);
      }
    }
    // A sustained spin can outrun even the quicker steps. Release both
    // anchors together at the leg's twist limit so the knees never reverse.
    const release = clamp(0, hips - 1.2 - Math.min(shoes[0].yaw, shoes[1].yaw),
      hips + 1.2 - Math.max(shoes[0].yaw, shoes[1].yaw));
    if (release) {
      shoes[0].yaw += release;
      shoes[1].yaw += release;
      from += release;
      to += release;
    }
    return hips - facing;
  }
  return { advance, shoes, offset: i => shoes[i].yaw - facing };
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
  let range = 0, setRange;
  const flashes = new Map();
  let poser, gun, current, distance = 0, elapsed = 0, stride = 0, crouch = 0, moving = 0, fall = 0, prevAlive = true;
  let airborne = 0, rhythm = 0, variant = 0, flinch = 0, health = null, fallSign = team === 'a' ? -1 : 1, female = false, hasRhythm = false;
  const pivot = createPivot();

  function update(state, dt) {
    const step = clamp(dt, 0, 0.1);
    elapsed += step;
    const alive = state.alive !== false;
    if (!hasRhythm && state.id != null) {
      // Stable timing per player keeps a squad from marching in lockstep.
      let hash = 0;
      for (const letter of String(state.id)) hash = (hash * 31 + letter.charCodeAt(0)) >>> 0;
      rhythm = (hash % 89) * 2.39996;
      stride = rhythm;
      female = hash % 4 === 3;
      variant = hash % variants;
      fallSign = hash % 2 ? 1 : -1;
      hasRhythm = true;
    }
    // The build depends on the player id, so wait for a real state.
    if (!poser && humansReady() && (state.id != null || dt > 0)) {
      const sex = female ? 'female' : 'male';
      const human = createHuman(team, sex, variant);
      poser = createPoser(group, human, scales[sex], captured(sex));
      setRange = ranged(human);
    }
    const time = state.time ?? elapsed;
    const speed = alive ? clamp(state.speed ?? 0, 0, 6) : 0;
    const fireAge = state.fireAge ?? 10;
    // Captured steps are driven by ground covered, backwards when retreating.
    distance += speed * step * ((state.forward ?? 1) < -0.3 ? -1 : 1);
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
    const respawn = alive && !prevAlive;
    if (respawn) { crouch = state.crouch ? 1 : 0; moving = airborne = flinch = 0; health = null; }
    prevAlive = alive;
    if (state.hp != null) {
      if (health != null && state.hp < health) flinch = 1;
      health = state.hp;
    }
    flinch = THREE.MathUtils.damp(flinch, 0, 9, step);
    fall = alive ? 0 : Math.min(1, fall + step * 1.7);
    airborne = THREE.MathUtils.damp(airborne, alive && state.grounded === false ? 1 : 0, 22, step);
    crouch = THREE.MathUtils.damp(crouch, state.crouch ? 1 : 0, 20, step);
    moving = THREE.MathUtils.damp(moving, Math.min(1, speed / 4.8), 13, step);
    const walking = speed > 0.35 || state.grounded === false || !alive;
    const turn = step || state.yaw != null ? (1 - fall) * pivot.advance(state.yaw ?? group.rotation.y,
      time, step, respawn, walking, moving, crouch) : 0;
    stride += step * (5.7 + speed * 1.31 + 0.29 * Math.sin(rhythm)) * Math.min(1, speed * 2) * (1 - 0.74 * airborne);
    shadow.visible = state.grounded !== false;
    const soles = poser?.pose(socket, {
      time, speed, stride, distance, variant, crouch, moving, airborne, fall, fallSign, turn, pivot, rhythm, flinch, gun,
      pitch: clamp(state.pitch ?? 0, -1.18, 1.18), aim: state.aim ? 1 : 0, deploying: state.interact > 0 ? 1 : 0,
      reload: state.reload > 0 && state.reloadTime > 0 ? Math.sin(Math.PI * clamp(state.reload / state.reloadTime, 0, 1)) : 0,
      kick: fireAge < 0.18 ? Math.sin(17.45 * fireAge) * Math.exp(-16 * fireAge) : 0,
      lateral: clamp(state.strafe ?? 0, -1, 1), longitudinal: clamp(state.forward ?? 1, -1, 1), vy: state.vy ?? 0,
    });
    // No range given (loading screen, tests): leave everything in view.
    if (state.range != null) {
      range = state.range;
      setRange?.(range);
    }
    for (const proxy of proxies) {
      // A gun past 10 m is not missed in a puddle.
      proxy.layers.set(layers.shadow);
      if (range <= 10) proxy.layers.enable(layers.mirror);
    }
    if (soles && shadow.visible) {
      const drop = THREE.MathUtils.smoothstep(fall, 0, 1);
      for (const [i, sole] of soles.entries()) {
        const height = Math.max(0, sole.y);
        projectShadow(shadow.geometry, 1 + i, sole.x, sole.z, .17 + .34 * height, .28 + .22 * height,
          sole.yaw, .96 * Math.exp(-9 * height) * (1 - drop));
      }
      shadow.position.y = state.mapId === 'storm' ? .013 : .023;
      projectShadow(shadow.geometry, 0, 0, 0, .52 + .72 * drop, .46 + .14 * moving + .2 * drop,
        turn * (1 - drop), .72 + .1 * crouch + .16 * drop);
      shadow.geometry.attributes.position.needsUpdate = true;
      shadow.geometry.attributes.color.needsUpdate = true;
    }
  }

  update({ alive: true }, 0);
  function dispose() {
    poser?.dispose();
    shadow.geometry.dispose();
    // Guns and human geometry are shared. Flashes belong only to this rig,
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
  return { group, update, dispose };
}
