// The hill stairs behind the market gate: a river of small lanterns climbing into one hard white light.
// One real lamp (the flood). Every lantern is a glow, and lights its own carrier by a term in their
// materials, so twenty-four of them cost no lamps. The climbers are the shared cast at distance detail,
// posed once; only legs, spine and one arm move, and each foot stays on its tread while it bears weight.
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import * as L from './lib.js';
import { outfit } from './crowd.js';
import { mixFor } from './crowd-plan.js';
import { createFlight } from './parts/flight.js';

// townsfolk_4 is the watchman's body
const FOLK = ['townsfolk_1', 'townsfolk_2', 'townsfolk_3', 'townsfolk_5', 'townsfolk_6', 'striker_1', 'striker_2', 'striker_3', 'striker_4', 'crew_1', 'crew_2', 'crew_3', 'crew_4'];
const COUNT = 24;
// lanes keep clear of the three handrails (x -1.72, .25, 2.22); treads per second, so nobody walks through a neighbour
const LANES = [
  { x: -1.2, rate: .85, both: false }, { x: -.5, rate: .5, both: true },
  { x: .92, rate: 1, both: false }, { x: 1.6, rate: .44, both: true },
];
const LOW = -1, SPAN = 20; // treads: from just behind the gate to the glare over the landing
const COLD = new T.Color(0xcfe0ff), FLAME = new T.Color(1, .5, .17);
const smooth = (a, b, x) => T.MathUtils.smoothstep(x, a, b);
const ease = u => u * u * (3 - 2 * u);
const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);

export async function createHill(kit, group, { foot, run, rise, steps, head, aim, time }) {
  const hill = new T.Group();
  hill.name = 'hill';
  group.add(hill);
  const flight = createFlight(kit, hill, { head, aim, time });
  const r = L.rng(77);
  const treadZ = n => foot + run / 2 - run * n;
  const treadY = n => rise * Math.min(steps, Math.max(0, n));

  const soft = kit.own(L.canvasTexture(64, 64, (g, w, h) => {
    const fall = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    for (const [at, a] of [[0, 1], [.15, .55], [.45, .14], [1, 0]]) fall.addColorStop(at, `rgba(255,255,255,${a})`);
    g.fillStyle = fall;
    g.fillRect(0, 0, w, h);
  }));

  // ---------- the light they climb into: air thick with rain around the flood, in front of the house wall
  const haze = { value: 1 };
  const glare = new T.Mesh(kit.own(new T.PlaneGeometry(4.2, 3.6)), kit.own(new T.ShaderMaterial({
    name: 'glare', transparent: true, depthWrite: false, uniforms: { on: haze, tone: { value: COLD.clone() } },
    vertexShader: 'varying vec2 vAt; void main(){ vAt = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: `varying vec2 vAt; uniform float on; uniform vec3 tone;
      void main(){ float d = length(vAt * vec2(1.15, 1.));
        float core = exp(-d * d * 5.);
        gl_FragColor = vec4(tone * (.08 + 2.2 * core) * on, (1. - smoothstep(.35, 1., d)) * (.55 + .45 * core));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })));
  glare.position.set(head[0], head[1] - .25, treadZ(20) - .06);
  hill.add(glare);
  // the same light in the wet air behind the sign, only for an eye low in the street looking up (update())
  const air = new T.Mesh(kit.own(new T.PlaneGeometry(4.6, 2.6)), kit.own(new T.ShaderMaterial({
    name: 'spill', transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { on: haze, tone: { value: COLD.clone() } },
    vertexShader: glare.material.vertexShader,
    fragmentShader: `varying vec2 vAt; uniform float on; uniform vec3 tone;
      void main(){ float d = length(vAt);
        gl_FragColor = vec4(tone * .2 * on * pow(max(0., 1. - d), 2.), 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })));
  air.position.set(head[0], 3.6, foot - .45);
  air.raycast = glare.raycast = () => {};
  hill.add(air);

  // ---------- the people ----------
  const api = await import('../../../../kit/people/people.js');
  await api.preload(FOLK, { lod: 'far' });
  const faded = tint => tint.copy(COLD).multiplyScalar(.9);
  const far = faded(new T.Color());

  function dim(person, lamp, gone, born) {
    const made = new Map();
    // body, face and everything outfit() put on them
    person.root.traverse(mesh => {
      if (!mesh.isMesh) return;
      mesh.castShadow = false;
      mesh.raycast = () => {};
      const one = m => {
        if (!m.isMeshStandardMaterial) return m;
        if (made.has(m)) return made.get(m);
        const c = m.clone(), before = m.onBeforeCompile, key = m.customProgramCacheKey;
        c.color?.multiplyScalar(.62);
        c.onBeforeCompile = (shader, renderer) => {
          before.call(c, shader, renderer);
          Object.assign(shader.uniforms, { hillLamp: lamp, hillGone: gone, hillBorn: born, hillFar: { value: far } });
          shader.vertexShader = 'varying vec3 vHill;\n' + shader.vertexShader.replace('#include <project_vertex>',
            '#include <project_vertex>\nvHill = (modelMatrix * vec4(transformed, 1.)).xyz;');
          shader.fragmentShader = 'varying vec3 vHill; uniform vec4 hillLamp; uniform float hillGone, hillBorn; uniform vec3 hillFar;\n'
            + shader.fragmentShader.replace('#include <opaque_fragment>', `
            if (fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(.0671, .00584)))) > hillBorn) discard;
            {
              vec3 to = hillLamp.xyz - vHill;
              float d = max(length(to), .001);
              float facing = .2 + .8 * max(dot(inverseTransformDirection(normal, viewMatrix), to / d), 0.);
              outgoingLight += diffuseColor.rgb * vec3(1., .5, .18) * hillLamp.w * facing / (d * d + .05) * (1. - smoothstep(.45, 1.15, d));
              outgoingLight = mix(outgoingLight, hillFar, hillGone);
            }
            #include <opaque_fragment>`);
        };
        c.customProgramCacheKey = () => key.call(m) + 'hill';
        kit.own(c);
        made.set(m, c);
        return c;
      };
      mesh.material = Array.isArray(mesh.material) ? mesh.material.map(one) : one(mesh.material);
    });
  }

  const scratch = V(), q = new T.Quaternion(), pq = new T.Quaternion(), wq = new T.Quaternion();
  const climbers = [];
  for (let i = 0; i < COUNT; i++) {
    const lane = LANES[i % LANES.length], rank = Math.floor(i / LANES.length);
    const person = api.createPerson(FOLK[(i * 5) % FOLK.length], { lod: 'far' });
    const root = person.root, small = i === 9 || i === 18, wide = .92 + r() * .18;
    root.name = 'climber';
    const size = small ? .7 : .95 + r() * .08;
    const lamp = { value: new T.Vector4() }, gone = { value: 0 }, born = { value: 1 };

    // pose once: idle somewhere in its take, one hand out with the lantern
    const side = r() < .5 ? -1 : 1; // +1 is their left
    const hand = side > 0 ? 'left' : 'right';
    const hold = [[.34, .86, .12], [.4, 1.14, .24], [.36, 1.5, .26]][[0, 1, 1, 0, 1, 2][i % 6]];
    root.position.set(0, 0, 0);
    hill.add(root);
    person.play('idle', { root: false, at: r() * 6 });
    person.reach(hand, /** @type {any} */ ({ position: V(side * hold[0], hold[1], hold[2]), curl: .85 }), 1);
    for (let k = 0; k < 40; k++) person.update(1 / 30);
    // coat, headwear, load: crowd.js. Two mattress rolls in the whole line, the others shoulder a sack.
    const mix = mixFor(i);
    outfit(kit, person, mix.load === 'roll' && i % 12 !== 1 ? { ...mix, load: 'sack' } : mix, { busy: hand, seed: i });
    dim(person, lamp, gone, born);
    root.scale.set(size * wide, size, size * wide);
    root.updateMatrixWorld(true);

    const bone = name => person.bones['Bip01 ' + name];
    const used = ['Spine', 'Spine1', 'Head', 'L Thigh', 'L Calf', 'L Foot', 'R Thigh', 'R Calf', 'R Foot', 'L UpperArm', 'R UpperArm']
      .map(name => [bone(name), bone(name).quaternion.clone()]);
    const legs = ['L', 'R'].map((s, k) => {
      const thigh = bone(s + ' Thigh'), calf = bone(s + ' Calf'), end = bone(s + ' Foot');
      const h = thigh.getWorldPosition(V()), knee = calf.getWorldPosition(V()), ankle = end.getWorldPosition(V());
      return { thigh, calf, end, sign: k ? -1 : 1, a: h.distanceTo(knee), b: knee.distanceTo(ankle), ankle: ankle.y, flat: end.getWorldQuaternion(new T.Quaternion()) };
    });
    climbers.push({
      i, person, root, lane, used, legs, side, hand: bone(side > 0 ? 'L Hand' : 'R Hand'),
      arm: bone(side > 0 ? 'R UpperArm' : 'L UpperArm'),
      lamp, gone, born, size,
      // spread along the lane, and never two on the same beat
      start: (rank + (i % LANES.length) * .29 + (r() - .5) * .35) / (COUNT / LANES.length) * SPAN,
      x: lane.x + (r() - .5) * .14, turn: (r() - .5) * .22, lean: .1 + r() * .14, wob: r() * 7,
      glance: r() < .3 ? (r() - .5) * 1.3 : 0, bright: .75 + r() * .5,
    });
  }

  // ---------- what they carry ----------
  const inst = (geometry, material, count, name) => {
    const mesh = new T.InstancedMesh(kit.own(geometry), kit.own(material), count);
    mesh.name = name;
    mesh.frustumCulled = false;
    mesh.raycast = () => {};
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    hill.add(mesh);
    return mesh;
  };
  const merge = parts => { const g = mergeGeometries(parts); parts.forEach(p => p.dispose()); return g; };
  const iron = new T.MeshStandardMaterial({ color: 0x1c160f, roughness: .45, metalness: .7 });
  const cageParts = [
    new T.CylinderGeometry(.03, .068, .045, 8).translate(0, .085, 0),
    new T.CylinderGeometry(.058, .064, .028, 8).translate(0, -.075, 0),
    new T.TorusGeometry(.04, .005, 4, 12).translate(0, .14, 0),
    ...[0, 1, 2, 3].map(k => new T.CylinderGeometry(.005, .005, .15, 4).translate(Math.cos(k * Math.PI / 2 + .6) * .055, 0, Math.sin(k * Math.PI / 2 + .6) * .055)),
  ];
  const cages = inst(merge(cageParts), iron, COUNT, 'cages');
  const flames = inst(new T.CylinderGeometry(.042, .048, .13, 8), new T.MeshBasicMaterial({ fog: true }), COUNT, 'flames');
  const flat = (name, count, blending) => inst(new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({ map: soft, transparent: true, depthWrite: false, blending, polygonOffset: true, polygonOffsetFactor: -2 }), count, name);
  const pools = flat('pools', COUNT, T.AdditiveBlending);
  const shade = flat('shade', COUNT * 2, T.NormalBlending);
  shade.material.color.set(0x000000);
  const glowAt = new T.BufferAttribute(new Float32Array(COUNT * 3), 3), glowTone = new T.BufferAttribute(new Float32Array(COUNT * 3), 3);
  const glowGeometry = kit.own(new T.BufferGeometry());
  glowGeometry.setAttribute('position', glowAt);
  glowGeometry.setAttribute('color', glowTone);
  const glow = new T.Points(glowGeometry, kit.own(new T.PointsMaterial({ map: soft, size: .55, vertexColors: true, transparent: true, depthWrite: false, blending: T.AdditiveBlending })));
  glow.name = 'glow';
  glow.frustumCulled = false;
  glow.raycast = () => {};
  hill.add(glow);

  // ---------- motion ----------
  /** turn a bone by a world rotation, carrying its children */
  const turnWorld = (bone, by) => {
    bone.parent.getWorldQuaternion(pq);
    wq.copy(pq).invert().multiply(by).multiply(pq);
    bone.quaternion.premultiply(wq);
    bone.updateMatrixWorld(true);
  };
  const H = V(), K = V(), A = V(), dir = V(), pole = V(), from = V(), to = V(), fwd = V(), across = V(), ankle = V();
  function reachFoot(leg, target) {
    leg.thigh.getWorldPosition(H);
    dir.subVectors(target, H);
    const a = leg.a, b = leg.b, d = T.MathUtils.clamp(dir.length(), Math.abs(a - b) + .02, a + b - .003);
    dir.normalize();
    pole.copy(fwd).addScaledVector(dir, -fwd.dot(dir)).normalize();
    const x = (a * a - b * b + d * d) / (2 * d);
    K.copy(H).addScaledVector(dir, x).addScaledVector(pole, Math.sqrt(Math.max(0, a * a - x * x)));
    A.copy(H).addScaledVector(dir, d);
    leg.calf.getWorldPosition(from).sub(H).normalize();
    turnWorld(leg.thigh, q.setFromUnitVectors(from, to.subVectors(K, H).normalize()));
    leg.end.getWorldPosition(from).sub(leg.calf.getWorldPosition(scratch)).normalize();
    turnWorld(leg.calf, q.setFromUnitVectors(from, to.subVectors(A, scratch).normalize()));
  }

  const m = new T.Matrix4(), one = V(1, 1, 1), size = V(), at = V(), quat = new T.Quaternion(), euler = new T.Euler(), tone = new T.Color();
  const feet = [{ z: 0, y: 0, lift: 0 }, { z: 0, y: 0, lift: 0 }];
  const put = (foot_, a, b, u) => {
    const e = ease(u);
    foot_.z = treadZ(a + (b - a) * e);
    foot_.y = treadY(a) + (treadY(b) - treadY(a)) * ease(Math.min(1, u * 1.35));
    foot_.lift = b > a ? Math.sin(Math.PI * e) * .1 : 0;
  };
  let lit = 1;

  const look = V();
  function update(t, camera) {
    let up = false;
    if (camera) {
      camera.getWorldDirection(look);
      up = look.z > 0;
      air.visible = camera.position.y < 1 && camera.position.z > -3;
    }
    for (const who of climbers) {
      const { i, root, lane, legs } = who;
      // each keeps their own time: a little faster, a little slower, never backwards
      const c = who.start * (lane.both ? 2 : 1) + lane.rate * (lane.both ? 2 : 1) * (t + .4 * Math.sin(t * .41 + who.wob));
      const k = Math.floor(c), u = c - k;
      let b, sway;
      if (lane.both) {
        // old legs and heavy loads: one foot up, then the other beside it
        const span = ((k % (SPAN * 2)) + SPAN * 2) % (SPAN * 2), n = LOW + Math.floor(span / 2), second = span % 2;
        put(feet[0], n, n + 1, second ? 1 : u);
        put(feet[1], n, n + 1, second ? u : 0);
        b = n + (second ? .4 + .6 * ease(u) : .4 * ease(u)) - .1;
        sway = (second ? -1 : 1) * Math.sin(Math.PI * u);
      } else {
        // step over step
        const span = ((k % SPAN) + SPAN) % SPAN, n = LOW + span, moving = span & 1 ? 0 : 1;
        put(feet[moving], n - 1, n + 1, u);
        put(feet[1 - moving], n, n, 0);
        b = n - .5 + u * .6 + ease(u) * .4 - .25;
        sway = (moving ? -1 : 1) * Math.sin(Math.PI * u);
      }
      const heading = Math.PI + who.turn;
      fwd.set(Math.sin(heading), 0, Math.cos(heading));
      across.set(fwd.z, 0, -fwd.x); // their left
      root.position.set(who.x + Math.sin(t * .23 + who.wob) * .03, treadY(b) - .045 * who.size, treadZ(b + .25));
      root.rotation.set(0, heading, sway * .035, 'YXZ');
      for (const [bone, rest] of who.used) bone.quaternion.copy(rest);
      root.updateMatrixWorld(true);

      // lean into the climb, deeper as the weight goes onto the upper foot
      const lean = who.lean + .06 * Math.sin(Math.PI * u);
      turnWorld(who.used[0][0], q.setFromAxisAngle(across, lean * .6));
      turnWorld(who.used[1][0], q.setFromAxisAngle(across, lean * .4));
      if (who.glance) turnWorld(who.used[2][0], q.setFromAxisAngle(T.Object3D.DEFAULT_UP, who.glance * smooth(.2, .9, Math.sin(t * .31 + who.wob))));
      turnWorld(who.arm, q.setFromAxisAngle(across, Math.sin(Math.PI * c * (lane.both ? .5 : 1) + who.wob) * .2));
      for (let s = 0; s < 2; s++) {
        const leg = legs[s], step = feet[s];
        ankle.set(root.position.x + across.x * leg.sign * .095, step.y + leg.ankle * who.size + step.lift, step.z);
        reachFoot(leg, ankle);
        // the sole stays level with the tread it stands on, toe down a little while it travels
        leg.end.parent.getWorldQuaternion(pq);
        wq.setFromAxisAngle(T.Object3D.DEFAULT_UP, heading).multiply(leg.flat);
        q.setFromAxisAngle(across, step.lift * 3);
        leg.end.quaternion.copy(pq.invert().multiply(q.multiply(wq)));
        leg.end.updateMatrixWorld(true);
        shade.setMatrixAt(i * 2 + s, m.compose(at.set(ankle.x + fwd.x * .05, step.y + .006, ankle.z + fwd.z * .05), quat.identity(), size.set(.34, 1, .42).multiplyScalar(root.visible ? step.lift > .02 ? .5 : 1 : 0)));
      }

      // nobody walks through the lens, or between it and whoever it looks back at
      const near = camera && (up
        ? root.position.z > camera.position.z - .5 && Math.abs(root.position.x - camera.position.x) < 1.4
        : Math.hypot(root.position.x - camera.position.x, root.position.z - camera.position.z) < .55);
      root.visible = !near;

      // gone into the glare at the top; come out of the dark at the foot
      const gone = smooth(LOW + SPAN - 4, LOW + SPAN - .3, b), born = near ? 0 : smooth(LOW - .4, LOW + .9, b);
      who.gone.value = gone;
      who.born.value = born;
      const flame = who.bright * (.9 + .1 * Math.sin(t * 11 + i * 2.3) * Math.sin(t * 6.7 + i)) * (1 - gone) * born;

      who.hand.getWorldPosition(at);
      const swing = Math.sin(t * 2.6 + who.wob) * .12 + sway * .15;
      at.addScaledVector(fwd, .04 - swing * .08).addScaledVector(across, who.side * .02);
      at.y -= .19;
      m.compose(at, quat.setFromEuler(euler.set(swing * .5, heading, swing, 'YXZ')), size.copy(one).multiplyScalar(born > .5 && gone < .9 ? 1 : 0));
      cages.setMatrixAt(i, m);
      flames.setMatrixAt(i, m);
      flames.setColorAt(i, tone.copy(FLAME).multiplyScalar(5 * flame * (.25 + .75 * lit)));
      glowAt.setXYZ(i, at.x, at.y, at.z);
      tone.copy(FLAME).multiplyScalar(.55 * flame * (.2 + .8 * lit));
      glowTone.setXYZ(i, tone.r, tone.g, tone.b);
      who.lamp.value.set(at.x, at.y, at.z, 1.5 * flame * (.3 + .7 * lit));
      const n = Math.round((foot + run / 2 - at.z) / run), above = at.y - treadY(n);
      pools.setMatrixAt(i, m.compose(scratch.set(at.x, treadY(n) + .008, treadZ(n)), quat.identity(), size.set(1.2, 1, run * .95)));
      pools.setColorAt(i, tone.copy(FLAME).multiplyScalar(.22 * flame / (1 + above * above * 1.5)));
    }
    for (const mesh of [cages, flames, pools, shade]) mesh.instanceMatrix.needsUpdate = true;
    flames.instanceColor.needsUpdate = pools.instanceColor.needsUpdate = true;
    glowAt.needsUpdate = glowTone.needsUpdate = true;
  }

  update(0);
  return {
    // the market keeps this out of the wet stone's mirror: a second draw of twenty-four people nobody sees
    group: hill,
    update,
    /** 1 at night, 0 by day: the flood goes out and the lanterns burn small */
    light(on) {
      lit = on;
      haze.value = on;
      flight.lamp.intensity = 60 * on;
      far.copy(COLD).multiplyScalar(.9 * on);
    },
    // for tests: where each climber stands
    climbers,
  };
}
