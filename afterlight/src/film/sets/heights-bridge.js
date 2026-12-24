// The boat bridge: a road made of boats roped together, a lamp on each, going to the moon.
// createBridge(kit, group, water) -> { lights, tick(t), level(metres), look(mode), hide, ready }.
// One hull is built once and instanced; decks, ropes, lamps and their reflections are stretched between the
// bobbing hulls every frame, so nothing ever comes apart.
import * as T from 'three';
import * as L from './lib.js';
import { skiff } from './heights.js';
import { createActor } from '../cast.js';

const { box, cyl, rod, rng, V } = L;
const PI = Math.PI, UP = V(0, 1, 0);
const HULLS = 14, BACK = 8, ALL = HULLS + BACK, SPANS = ALL - 2, STEP = 3.2, DECK = .5, POST = .95, HALF = .5;
// the S, from just off the eaves out to the open water under the moon
const PATH = [[.1, -8.2], [-1.6, -11.6], [-1.9, -16], [.1, -20.5], [2.7, -24.6], [3.5, -30], [2.2, -35.5], [1.9, -41], [3.4, -47], [5.4, -53]];
// and the way they came: the same road running back behind the roof into the drowned city
const CAME = [[1.9, 8.4], [.1, 11.6], [-1.5, 16], [-1, 21], [1.4, 25.6], [2.6, 31]];
/** where the moon hangs from anywhere: bearing and height in radians */
const MOON = { night: [.105, .056], first: [.2, .042] };
export const toward = (/** @type {number[]} */ [yaw, up]) =>V(Math.sin(yaw) * Math.cos(up), Math.sin(up), -Math.cos(yaw) * Math.cos(up));

const NOISE = `float h1(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
    return mix(mix(h1(i), h1(i + vec2(1., 0.)), f.x), mix(h1(i + vec2(0., 1.)), h1(i + 1.), f.x), f.y); }`;
// three takes an #include only at the start of a line, and OUT is written after the last statement: hence the first \n
const OUT = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';

function cards(kit, group, count, attributes, material) {
  const g = kit.own(new T.InstancedBufferGeometry());
  g.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  for (const [name, attribute] of Object.entries(attributes)) g.setAttribute(name, attribute);
  g.instanceCount = count;
  const mesh = new T.Mesh(g, kit.own(new T.ShaderMaterial({ transparent: true, depthWrite: false, ...material })));
  mesh.frustumCulled = false;
  mesh.raycast = () => {};
  mesh.renderOrder = 4;
  group.add(mesh);
  return mesh;
}

export function createBridge(kit, group, water) {
  const r = rng(29);
  const arm = (path, count) => {
    const curve = new T.CatmullRomCurve3(path.map(([x, z]) => V(x, 0, z))), length = curve.getLength();
    return Array.from({ length: count }, (_, i) => {
      const u = Math.min(1, i * STEP / length), at = curve.getPointAt(u), ahead = curve.getTangentAt(u);
      return { at, yaw: Math.atan2(ahead.x, ahead.z), phase: r() * 6.3, side: i % 2 ? 1 : -1, matrix: new T.Matrix4() };
    });
  };
  // the road first (0..HULLS-1), then the way back; a span joins neighbours of the same arm
  const hulls = [...arm(PATH, HULLS), ...arm(CAME, BACK)];
  const spans = Array.from({ length: ALL }, (_, i) => i).filter(i => i !== HULLS - 1 && i !== ALL - 1);

  /** a batch, built once, drawn `count` times */
  function many(count, build) {
    const batch = L.createBatch(kit), made = new T.Group();
    build(batch);
    batch.build(made, { shadows: false });
    return made.children.map(mesh => {
      const own = new T.InstancedMesh(/** @type {any} */ (mesh).geometry, /** @type {any} */ (mesh).material, count);
      own.instanceMatrix.setUsage(T.DynamicDrawUsage);
      own.frustumCulled = false;
      own.receiveShadow = !(/** @type {any} */ (mesh).material.isMeshBasicMaterial);
      own.raycast = () => {};
      group.add(own);
      return own;
    });
  }
  const set = (meshes, i, matrix) => { for (const m of meshes) m.setMatrixAt(i, matrix); };
  const touched = meshes => { for (const m of meshes) m.instanceMatrix.needsUpdate = true; };

  // one boat: the hull lying across the road, a cross deck, two posts with rope wound on them
  const boat = many(ALL, b => {
    skiff(b, rng(5), new T.Matrix4().makeScale(1.12, 1.15, 1.12), 0x8a8a84);
    b.add('planks', box(1.3, .06, .55), { p: [0, DECK - .09, 0], tint: 0x9a8c7a });
    for (const s of [-.42, .42]) b.add('timber', box(.08, .2, .08), { p: [s, DECK - .2, 0], tint: 0x807060 });
    for (const s of [-HALF - .06, HALF + .06]) {
      b.add('timber', cyl(.038, .048, POST + .16, 8), { p: [s, DECK + POST / 2 - .08, 0], tint: 0x8a7866 });
      for (let k = 0; k < 4; k++) b.add('rope', new T.TorusGeometry(.052, .014, 6, 14), { p: [s, DECK + POST - .14 + k * .026, 0], r: [PI / 2 + (k % 2) * .09, 0, 0] });
    }
  });
  // the road between two boats, one metre long and stretched to fit
  const planks = many(SPANS * 5, b => b.add('planks', box(.19, .045, 1), { tint: 0xb4a692 }));
  const battens = many(SPANS * 5, b => b.add('timber', box(1.08, .026, .07), { tint: 0x8a7866 }));
  const SAG = 6; // pieces per rope
  const ropes = many(SPANS * SAG * 3 + 14, b => b.add('rope', cyl(1, 1, 1, 6, true).rotateX(PI / 2), { tint: 0xd8ccb0 }));
  const lamps = many(ALL, b => {
    b.add('bulb', new T.SphereGeometry(.065, 8, 6), { p: [0, -.2, 0], s: [1, 1.35, 1] });
    b.add('iron', cyl(.05, .13, .08, 10), { p: [0, -.09, 0] });
    b.add('iron', cyl(.085, .07, .035, 8), { p: [0, -.31, 0] });
    rod(b, 'iron', [0, -.07, 0], [0, 0, 0], .008);
    for (let i = 0; i < 4; i++) { const a = i * PI / 2 + PI / 4; rod(b, 'iron', [Math.cos(a) * .08, -.3, Math.sin(a) * .08], [Math.cos(a) * .08, -.1, Math.sin(a) * .08], .007, { seg: 4 }); }
  });

  // three of the lamps really light; the rest glow and lie on the water
  const lights = [0, 3, 7].map(i => {
    const light = new T.PointLight(L.WARM, 4.5, 8, 2);
    group.add(light);
    return { i, light, p: [hulls[i].at.x, water + 1.3, hulls[i].at.z], power: 7, glow: { material: {} } };
  });

  // ---------- glows, reflections, mist, moon ----------
  const time = { value: 0 }, glow = { value: 1 };
  const lampAt = new T.InstancedBufferAttribute(new Float32Array(ALL * 3), 3).setUsage(T.DynamicDrawUsage);
  const halo = cards(kit, group, ALL, { at: lampAt }, {
    uniforms: { glow }, blending: T.AdditiveBlending,
    vertexShader: `attribute vec3 at; varying vec2 q;
      void main(){ q = position.xy; vec4 v = viewMatrix * vec4(at, 1.); float s = .2 - v.z * .006; v.xy += position.xy * s; v.z += .12; gl_Position = projectionMatrix * v; }`,
    fragmentShader: `uniform float glow; varying vec2 q;
      void main(){ float d = length(q); float a = (exp(-d * d * 9.) * .9 + exp(-d * 4.) * .25) * smoothstep(1., .6, d); gl_FragColor = vec4(vec3(1.5, .72, .26) * a * glow, 1.); ${OUT} }`,
  });
  const level = { value: water };
  const reflect = cards(kit, group, ALL, { at: lampAt }, {
    uniforms: { glow, time, level }, blending: T.AdditiveBlending,
    vertexShader: `attribute vec3 at; uniform float level; varying vec2 q; varying vec3 w;
      void main(){ q = position.xy;
        float h = max(.05, at.y - level), H = max(.3, cameraPosition.y - level);
        vec2 to = cameraPosition.xz - at.xz; float d = max(.001, length(to)); vec2 f = to / d, side = vec2(-f.y, f.x);
        float mid = d * h / (h + H), half_ = .35 + d * .07;
        vec2 p = at.xz + f * (mid + position.y * half_) + side * position.x * (.1 + d * .004);
        w = vec3(p.x, level + .03, p.y); gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.); }`,
    fragmentShader: `uniform float glow, time; varying vec2 q; varying vec3 w; ${NOISE}
      void main(){
        float n = noise(vec2(w.x * 2.5 + time * .4, w.z * 7. - time * 1.6)), m = noise(w.xz * 5. + time * vec2(-.9, .7));
        float a = smoothstep(.42, .8, n * .65 + m * .35) * (1. - q.y * q.y) * (1. - smoothstep(.2, 1., abs(q.x + (m - .5))));
        gl_FragColor = vec4(vec3(1.5, .7, .22) * a * glow, 1.); ${OUT} }`,
  });

  // the moon's road on the water
  const moonDir = { value: toward(MOON.night) }, moonTint = { value: new T.Color() };
  const track = cards(kit, group, 1, {}, {
    uniforms: { time, level, moonDir, moonTint }, blending: T.AdditiveBlending,
    vertexShader: `uniform float level; uniform vec3 moonDir; varying vec2 q; varying vec3 w;
      void main(){ q = vec2(position.x, position.y * .5 + .5);
        vec2 f = normalize(moonDir.xz), side = vec2(-f.y, f.x); float d = mix(5., 150., q.y * q.y);
        vec2 p = cameraPosition.xz + f * d + side * position.x * (.25 + d * .07);
        w = vec3(p.x, level + .015, p.y); gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.); }`,
    fragmentShader: `uniform float time; uniform vec3 moonTint; varying vec2 q; varying vec3 w; ${NOISE}
      void main(){
        float n = noise(vec2(w.x * 1.6 + time * .3, w.z * 4.5 - time * 1.1)), m = noise(w.xz * 3.7 + time * vec2(-.6, .9));
        float edge = 1. - smoothstep(0., 1., abs(q.x) + (n - .5) * .7);
        float a = smoothstep(.56, .84, n * .55 + m * .45) * edge * smoothstep(0., .12, q.y) * (1. - smoothstep(.85, 1., q.y));
        gl_FragColor = vec4(moonTint * a, 1.); ${OUT} }`,
  });

  const MIST = 56;
  const where = new Float32Array(MIST * 4);
  for (let i = 0; i < MIST; i++) {
    const h = hulls[i % ALL];
    where.set([h.at.x + (r() - .5) * 14, h.at.z + (r() - .5) * 5 - 1, 2 + r() * 3.5, r() * 9], i * 4);
  }
  const mistTint = { value: new T.Color() };
  const mist = cards(kit, group, MIST, { where: new T.InstancedBufferAttribute(where, 4) }, {
    uniforms: { time, level, mistTint },
    vertexShader: `attribute vec4 where; uniform float time, level; varying vec2 q; varying float seed; varying float near;
      void main(){ q = position.xy; seed = where.w;
        vec3 c = vec3(where.x + sin(time * .07 + seed) * 1.4, level + .2, where.y);
        vec3 side = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
        near = smoothstep(2., 8., distance(cameraPosition, c));
        vec3 p = c + side * position.x * where.z + vec3(0., position.y * .42, 0.);
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`,
    fragmentShader: `uniform float time; uniform vec3 mistTint; varying vec2 q; varying float seed; varying float near; ${NOISE}
      void main(){
        float n = noise(q * vec2(3., 1.6) + vec2(time * .11 + seed, seed));
        float a = (1. - smoothstep(.1, 1., length(q))) * (.35 + n) * .2 * near;
        gl_FragColor = vec4(mistTint, a); ${OUT} }`,
  });

  const face = L.canvasTexture(256, 256, (g, W, H) => {
    g.fillStyle = '#f4f6fb'; g.fillRect(0, 0, W, H);
    const q = rng(11);
    for (let i = 0; i < 60; i++) {
      const x = W * (.1 + q() * .8), y = H * (.1 + q() * .8), s = 4 + q() ** 2 * 44;
      const shade = g.createRadialGradient(x, y, 0, x, y, s);
      shade.addColorStop(0, `rgba(116,128,150,${.1 + q() * .2})`); shade.addColorStop(1, 'rgba(116,128,150,0)');
      g.fillStyle = shade; g.beginPath(); g.arc(x, y, s, 0, PI * 2); g.fill();
    }
  });
  const R = 300 * Math.tan(.05);
  const moon = new T.Mesh(kit.own(new T.CircleGeometry(R, 48)), kit.own(new T.MeshBasicMaterial({ map: kit.own(face), fog: false, depthWrite: false })));
  moon.renderOrder = -9;
  const aura = new T.Mesh(kit.own(new T.PlaneGeometry(R * 9, R * 9)), kit.own(new T.ShaderMaterial({
    transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { moonTint },
    vertexShader: `varying vec2 q; void main(){ q = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
    fragmentShader: `uniform vec3 moonTint; varying vec2 q;
      void main(){ float d = length(q); float a = exp(-max(0., d - .2) * 5.) * .2 * smoothstep(1., .6, d) * smoothstep(.2, .24, d); gl_FragColor = vec4(moonTint * a, 1.); ${OUT} }`,
  })));
  for (const m of [moon, aura]) {
    m.frustumCulled = false;
    m.raycast = () => {};
    m.onBeforeRender = (renderer, scene, camera) => {
      m.position.copy(camera.position).addScaledVector(moonDir.value, 300);
      m.lookAt(camera.position);
      m.updateMatrixWorld();
      m.modelViewMatrix.multiplyMatrices(camera.matrixWorldInverse, m.matrixWorld);
    };
    group.add(m);
  }

  // ---------- the frame ----------
  let lift = 0;
  const p = V(), q = new T.Quaternion(), e = new T.Euler(), one = V(1, 1, 1), m4 = new T.Matrix4(), look = new T.Matrix4();
  const a = V(), b = V(), c = V(), d = V();
  /** a thing one metre long along z, laid from `from` to `to` */
  const lay = (meshes, i, from, to, thick = 1) => {
    look.lookAt(to, from, UP);
    q.setFromRotationMatrix(look);
    d.copy(from).add(to).multiplyScalar(.5);
    set(meshes, i, m4.compose(d, q, p.set(thick, thick, from.distanceTo(to) + (thick === 1 ? .06 : thick * .5))));
  };
  const on = (h, x, y, z, out) => out.set(x, y, z).applyMatrix4(h.matrix);
  /** where the road is, `s` boats along it */
  function road(s, out, x = 0) {
    const i = Math.max(0, Math.min(s >= HULLS ? ALL - 2 : HULLS - 2, Math.floor(s))), k = s - i;
    on(hulls[i], x, DECK, 0, a);
    on(hulls[i + 1], x, DECK, 0, b);
    return out.lerpVectors(a, b, k);
  }
  const walkers = [];
  const from = V(), to = V();

  function tick(t) {
    time.value = t;
    level.value = water + lift;
    hulls.forEach((h, i) => {
      const s = t + h.phase;
      e.set(Math.sin(s * .83) * .016, h.yaw + Math.sin(s * .31) * .03, Math.sin(s * 1.07 + 1) * .022, 'YXZ');
      h.matrix.compose(c.set(h.at.x, water + lift + .06 + Math.sin(s * 1.2) * .045, h.at.z), q.setFromEuler(e), one);
      set(boat, i, h.matrix);
      // the lamp hangs from the top of one post and swings in the wind
      on(h, h.side * (HALF + .06), DECK + POST + .1, 0, c);
      e.set(Math.sin(s * 1.9) * .16, h.yaw, Math.sin(s * 1.4 + 2) * .2, 'YXZ');
      m4.compose(c, q.setFromEuler(e), one);
      set(lamps, i, m4);
      from.set(0, -.2, 0).applyMatrix4(m4);
      lampAt.setXYZ(i, from.x, from.y, from.z);
    });
    let rope = 0;
    spans.forEach((i, j) => {
      const h = hulls[i], n = hulls[i + 1];
      for (let k = 0; k < 5; k++) {
        on(h, (k - 2) * .205, DECK - .03 + (k % 2) * .006, -.05, from);
        on(n, (k - 2) * .205, DECK - .03 - (k % 2) * .006, .05, to);
        lay(planks, j * 5 + k, from, to);
        road(i + (k + .5) / 5, c);
        look.lookAt(b, a, UP);
        set(battens, j * 5 + k, m4.compose(c.setY(c.y - .004), q.setFromRotationMatrix(look), one));
      }
      // a rail each side and the hawser that holds hull to hull, each sagging and creaking
      for (const [x, y, sag, thick] of [[-HALF - .06, DECK + POST - .08, .17, .017], [HALF + .06, DECK + POST - .08, .17, .017], [(i % 2 ? .9 : -.9), .3, .26, .03]]) {
        const give = sag * (1 + .12 * Math.sin(t * 1.5 + h.phase));
        for (let k = 0; k < SAG; k++) {
          const at = (j, out) => { on(h, x, y, 0, a); on(n, x, y, 0, b); out.lerpVectors(a, b, j / SAG); out.y -= give * 4 * (j / SAG) * (1 - j / SAG); };
          at(k, from);
          at(k + 1, to);
          lay(ropes, rope++, from, to, thick);
        }
      }
    });
    // the tow line off the first boat, bar tight and trembling
    on(hulls[0], HALF + .06, DECK + POST - .2, 0, b);
    c.set(-11, water + lift + .55, -6.2);
    for (let k = 0; k < 14; k++) {
      const at = (j, out) => { out.lerpVectors(b, c, j / 14); out.y += Math.sin(PI * j / 14) * (.006 * Math.sin(t * 31) - .05); };
      at(k, from);
      at(k + 1, to);
      lay(ropes, rope++, from, to, .028);
    }
    for (const { i, light } of lights) light.position.fromBufferAttribute(lampAt, i);
    for (const m of [boat, planks, battens, ropes, lamps]) touched(m);
    lampAt.needsUpdate = true;
    for (const w of walkers) {
      const s = !w.speed ? w.start : w.start >= HULLS
        ? HULLS + BACK - 1.01 - ((HULLS + BACK - 1.01 - w.start + t * w.speed) % (BACK - 1.01)) // coming towards us
        : (w.start + t * w.speed) % (HULLS - 1.01);
      road(s, w.root.position, w.x);
      if (!w.speed) continue;
      const way = w.start >= HULLS ? -1 : 1;
      w.root.rotation.y = Math.atan2(way * (b.x - a.x), way * (b.z - a.z));
    }
  }

  // ---------- who is crossing: black shapes with a silver edge ----------
  const edge = { value: new T.Color(.5, .66, .95) };
  const shade = old => {
    const m = new T.MeshLambertMaterial({ color: 0x06080b, side: old.side, alphaTest: old.alphaTest || (old.transparent ? .4 : 0), alphaMap: old.alphaMap ?? null,
      map: old.alphaTest || old.transparent ? old.map : null });
    m.onBeforeCompile = shader => {
      shader.uniforms.edge = edge;
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 edge;')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += edge * pow(1. - abs(dot(normal, normalize(vViewPosition))), 3.);');
    };
    m.customProgramCacheKey = () => 'bridge-figure';
    return kit.own(m);
  };
  // the one who stands still is the one seen against the moon
  /** @type {[string, number, number, number][]} */
  const crossing = [['sil', 4.45, 0, 0],['spare', 6.4, .18, .14], ['ines', 8.3, .15, -.14], ['teo', 9.9, .17, .1], ['oda', 11.6, .13, -.1], ['teo', HULLS + 1.5, 0, .12], ['ines', HULLS + 5.2, .14, -.1], ['spare', HULLS + 3.4, .14, .14]];
  const ready = Promise.all(crossing.map(([who, start, speed, x]) => createActor(/** @type {string} */ (who), { silhouette: true }).then(actor => {
    for (const mesh of actor.person.meshes) mesh.material = Array.isArray(mesh.material) ? mesh.material.map(shade) : shade(mesh.material);
    actor.root.name = 'walk-on';
    actor.root.rotation.y = start >= HULLS ? .2 : PI - .1;
    actor.root.traverse(o => { o.raycast = () => {}; });
    group.add(actor.root);
    walkers.push({ root: actor.root, start, speed, x });
    kit.own(actor);
  }).catch(error => console.warn('Afterlight bridge figure', error))));

  tick(0);
  return {
    lights,
    ready,
    tick,
    hide: [halo, reflect, track, mist, moon, aura],
    level(metres) { lift = metres; },
    /** 'night' the moon; 'first' the same road runs to a low sun; 'day' neither */
    look(mode) {
      const first = mode === 'first', day = mode === 'day';
      moonDir.value.copy(toward(first ? MOON.first : MOON.night));
      moon.material.color.setRGB(...(/** @type {[number,number,number]} */ (first ? [3.2, 1.75, .95] : [1.25, 1.42, 1.75])));
      moon.scale.setScalar(day ? 0 : first ? .7 : 1);
      aura.scale.setScalar(day ? 0 : first ? 1.3 : 1);
      moonTint.value.setRGB(...(/** @type {[number,number,number]} */ (day ? [.05, .055, .06] : first ? [1.1, .55, .28] : [.45, .6, .9])));
      mistTint.value.set(day ? 0x8f9aa0 : first ? 0xa08078 : 0x55708f);
      glow.value = day ? 0 : first ? .25 : 1;
      edge.value.setRGB(...(/** @type {[number,number,number]} */ (day ? [.12, .13, .14] : first ? [1.1, .6, .34] : [.5, .66, .95])));
    },
    road(s) { return road(s, V()); },
  };
}
