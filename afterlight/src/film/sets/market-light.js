// The night market's lamps and air: lantern fixtures, the light of the lamps that are not real
// lights (baked per vertex), their streaks on wet stone, and steam and breath in the cold.
import * as T from 'three';
import * as L from './lib.js';

const { cyl, rod, V } = L;
const PI = Math.PI;
const WARM = new T.Color().setRGB(1, .62, .32);

export const lampGlass = () => ({ color: 0x5a4632, emissive: L.WARM, emissiveIntensity: .12, roughness: .06, metalness: .2, transparent: true, opacity: .34, depthWrite: false });

/** A bulb inside a glass globe under a tin shade. @param {number} size 0..1 */
export function lantern(batch, [x, y, z], size, cord = .46) {
  const glass = .045 + .035 * size, wide = .1 + .12 * size;
  // a filament, not a ball of light: two posts and the hot wire between them
  const wire = .02 + .016 * size;
  batch.add('bulb', cyl(.004 + .003 * size, .004 + .003 * size, wire * 1.8, 6), { p: [x, y, z] });
  for (const s of [-1, 1]) batch.add('brass', cyl(.0025, .0025, wire * 2, 4), { p: [x + s * wire * .35, y - wire * .9, z] });
  batch.add('lampGlass', new T.SphereGeometry(glass, 16, 12), { p: [x, y, z], s: [1, 1.2, 1] });
  batch.add('iron', cyl(.028, wide, .09, 18, true), { p: [x, y + glass + .05, z] });
  batch.add('shadeIn', cyl(.026, wide * .96, .086, 18, true), { p: [x, y + glass + .048, z] });
  batch.add('brass', cyl(.02, .032, .035, 10), { p: [x, y + glass + .11, z] });
  rod(batch, 'iron', [x, y + glass + .11, z], [x, y + glass + .11 + cord, z], .006);
}

// Cut long triangles near the lamps, so a pool of light has vertices to live on.
async function refine(geometry, lamps, edge = .42) {
  const flat = geometry.index ? geometry.toNonIndexed() : geometry;
  const names = Object.keys(flat.attributes), size = names.map(n => flat.attributes[n].itemSize);
  const out = names.map(() => []);
  const read = i => names.map((n, k) => Array.from({ length: size[k] }, (_, c) => flat.attributes[n].getComponent(i, c)));
  const at = names.indexOf('position');
  const mid = (a, b) => a.map((values, k) => values.map((x, c) => (x + b[k][c]) / 2));
  const long = (a, b) => Math.hypot(a[at][0] - b[at][0], a[at][1] - b[at][1], a[at][2] - b[at][2]);
  const near = (a, b, c) => lamps.some(({ p, reach }) => [0, 1, 2].every(i => Math.min(a[at][i], b[at][i], c[at][i]) - reach < p[i] && p[i] < Math.max(a[at][i], b[at][i], c[at][i]) + reach));
  let added = false;
  for (let i = 0; i < flat.attributes.position.count; i += 3) {
    if (i % 96 === 0) await L.slice(); // one task held the page for 2.5 s: the card and the page go on between slices
    const stack = [[read(i), read(i + 1), read(i + 2)]];
    while (stack.length) {
      const [a, b, c] = stack.pop();
      const ab = long(a, b), bc = long(b, c), ca = long(c, a), top = Math.max(ab, bc, ca);
      if (top <= edge || !near(a, b, c)) {
        for (const vertex of [a, b, c]) vertex.forEach((values, k) => out[k].push(...values));
        continue;
      }
      added = true;
      if (top === ab) { const m = mid(a, b); stack.push([a, m, c], [m, b, c]); }
      else if (top === bc) { const m = mid(b, c); stack.push([a, b, m], [a, m, c]); }
      else { const m = mid(c, a); stack.push([a, b, m], [m, b, c]); }
    }
  }
  if (!added) return geometry;
  const next = new T.BufferGeometry();
  names.forEach((n, k) => next.setAttribute(n, new T.Float32BufferAttribute(out[k], size[k])));
  return next;
}

// How much of the sky a point sees: less under the awnings and the arcade roof.
function open(x, y, z) {
  if (y < 2.3 && Math.abs(x) > 2.7 && Math.abs(x) < 4.4 && z > -4.6 && z < 1.6) return .42;
  if (y < 4.6 && x > -2.2 && x < 2.7 && z < -4) return .55;
  return 1;
}

function teach(material, fill) {
  if (material.userData.pooled) return;
  material.userData.pooled = true;
  const before = material.onBeforeCompile, key = material.customProgramCacheKey;
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer);
    Object.assign(shader.uniforms, fill);
    shader.vertexShader = 'attribute vec4 pool; varying vec4 vPool;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvPool = pool;');
    shader.fragmentShader = 'varying vec4 vPool; uniform vec3 uSky; uniform float uLamps;\n' + shader.fragmentShader
      .replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>\n irradiance += vPool.rgb * uLamps + uSky * vPool.a;');
  };
  material.customProgramCacheKey = () => key.call(material) + 'pool';
}

/** Give every lit surface under `group` the cold of the sky and the warmth of the lamps that are not real lights. */
export async function bakePools(kit, group, lamps, fill) {
  group.updateMatrixWorld(true);
  const p = V(), n = V(), to = V(), normal = new T.Matrix3();
  const meshes = [];
  group.traverse((/** @type {any} */ o) => { if (o.isMesh && !o.isInstancedMesh && o.material.isMeshStandardMaterial) meshes.push(o); });
  for (const o of meshes) {
    await L.slice();
    teach(o.material, fill);
    if (!o.isSkinnedMesh) {
      // world-space boxes: the batched meshes sit at the origin, the people are too fine to need cutting
      if (o.name !== 'crowd') o.geometry = kit.own(await refine(o.geometry, lamps));
    } else o.skeleton.update();
    const { position, normal: normals } = o.geometry.attributes;
    const pool = new Float32Array(position.count * 4), both = o.material.side === T.DoubleSide;
    normal.getNormalMatrix(o.matrixWorld);
    for (let i = 0; i < position.count; i++) {
      if (i % 256 === 0) await L.slice();
      if (o.isSkinnedMesh) o.getVertexPosition(i, p);
      else p.fromBufferAttribute(position, i);
      p.applyMatrix4(o.matrixWorld);
      n.fromBufferAttribute(normals, i).applyMatrix3(normal).normalize();
      let e = 0;
      for (const lamp of lamps) {
        to.fromArray(lamp.p).sub(p);
        const d = to.length();
        if (d >= lamp.reach) continue;
        const facing = to.dot(n) / Math.max(d, 1e-4);
        const window = (1 - (d / lamp.reach) ** 4) ** 2;
        e += lamp.power * window * (.12 + .88 * Math.max(0, both ? Math.abs(facing) : facing)) / (d * d + .18);
      }
      pool.set([WARM.r * e, WARM.g * e, WARM.b * e, (.55 + .45 * (both ? Math.abs(n.y) : n.y)) * open(p.x, p.y, p.z)], i * 4);
    }
    o.geometry.setAttribute('pool', new T.BufferAttribute(pool, 4));
  }
}

/** Long streaks on wet stone under each lamp, running toward the eye. Call after L.wet. */
export function catchLamps(material, lamps, fill) {
  const before = material.onBeforeCompile, key = material.customProgramCacheKey;
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer);
    Object.assign(shader.uniforms, lamps, { uLamps: fill.uLamps });
    shader.fragmentShader = 'uniform vec3 lampPos[8], lampCol[8];\n' + shader.fragmentShader.replace('#include <opaque_fragment>', `
      {
        vec3 eye = normalize(cameraPosition - wetPos);
        vec3 lie = inverseTransformDirection(normal, viewMatrix);
        vec3 back = reflect(-eye, normalize(vec3(lie.x * .16, 1., lie.z * .16)));
        vec2 ahead = normalize(back.xz);
        vec3 streak = vec3(0.);
        for (int i = 0; i < 8; i++) {
          vec3 l = lampPos[i] - wetPos;
          float reach = length(l);
          l /= reach;
          vec2 flat2 = normalize(l.xz);
          float side = ahead.x * flat2.y - ahead.y * flat2.x, rise = back.y - l.y;
          streak += lampCol[i] * step(0., dot(ahead, flat2))
            * exp(-side * side / mix(.014, .0045, pool) - rise * rise / mix(.16, .08, pool)) / (1. + reach * reach * .025);
        }
        float graze = .05 + .95 * pow(1. - max(eye.y, 0.), 4.);
        outgoingLight += streak * vec3(1., .74, .48) * (graze * 4.2 + .36) * mix(.6, 1., pool) * uLamps;
      }
      #include <opaque_fragment>`);
  };
  material.customProgramCacheKey = () => key.call(material) + 'streak';
}

/** Steam off the fish ice and breath at each mouth: one draw of soft cards turned to the camera. */
export function puffs(kit, group, { steam, mouths }) {
  const map = kit.own(L.canvasTexture(64, 64, (g, w, h) => {
    for (let i = 0; i < 26; i++) {
      const x = w / 2 + Math.sin(i * 2.4) * i * .55, y = h / 2 + Math.cos(i * 2.4) * i * .55, r = 15 - i * .3;
      const soft = g.createRadialGradient(x, y, 0, x, y, r);
      soft.addColorStop(0, 'rgba(255,255,255,.16)');
      soft.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = soft;
      g.fillRect(0, 0, w, h);
    }
  }));
  const EACH = 5, BREATH = 3, count = steam.length * EACH + 8 * BREATH;
  const geometry = kit.own(new T.BufferGeometry());
  const position = new T.BufferAttribute(new Float32Array(count * 12), 3), color = new T.BufferAttribute(new Float32Array(count * 16), 4);
  position.setUsage(T.DynamicDrawUsage);
  color.setUsage(T.DynamicDrawUsage);
  geometry.setAttribute('position', position);
  geometry.setAttribute('color', color);
  geometry.setAttribute('uv', new T.Float32BufferAttribute(Array.from({ length: count }, () => [0, 0, 1, 0, 1, 1, 0, 1]).flat(), 2));
  geometry.setIndex(Array.from({ length: count }, (_, i) => [0, 1, 2, 0, 2, 3].map(k => i * 4 + k)).flat());
  const mesh = new T.Mesh(geometry, kit.own(new T.MeshBasicMaterial({ map, vertexColors: true, transparent: true, depthWrite: false })));
  mesh.name = 'puffs';
  mesh.frustumCulled = false;
  mesh.raycast = () => {};
  group.add(mesh);
  const right = V(), up = V(), at = V(), corner = V();
  const card = (i, size, tone, alpha) => {
    [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([x, y], k) => {
      corner.copy(at).addScaledVector(right, x * size).addScaledVector(up, y * size);
      position.setXYZ(i * 4 + k, corner.x, corner.y, corner.z);
      color.setXYZW(i * 4 + k, tone[0], tone[1], tone[2], alpha);
    });
  };
  return {
    tick(t, camera) {
      right.setFromMatrixColumn(camera.matrixWorld, 0);
      up.setFromMatrixColumn(camera.matrixWorld, 1);
      let i = 0;
      steam.forEach(([x, y, z], s) => {
        for (let k = 0; k < EACH; k++) {
          const life = (t * .26 + k / EACH + s * .37) % 1;
          at.set(x + Math.sin(t * .7 + k * 2.1) * .14 * life - .16 * life * life, y + .04 + life * .95, z + Math.cos(t * .6 + k) * .1 * life);
          // orange where the flame under the pan has it, going to wet grey as it climbs
          const warm = 1 - life;
          card(i++, .11 + life * .26, [.34 + .7 * warm * warm, .27 + .24 * warm * warm, .24 + .02 * warm], .5 * Math.sin(Math.min(1, life * 1.15) * PI) * (1 - life * .45));
        }
      });
      for (let m = 0; m < 8; m++) {
        const mouth = mouths[m];
        for (let k = 0; k < BREATH; k++) {
          const age = mouth ? ((t + m * 1.31) % 3.8) - k * .16 : -1, life = age / 1.3;
          if (life <= 0 || life >= 1) { at.set(0, -50, 0); card(i++, .001, [0, 0, 0], 0); continue; }
          mouth.head.getWorldPosition(at);
          const yaw = mouth.person.rotation.y, out = .15 + life * .2;
          at.x += Math.sin(yaw) * out;
          at.z += Math.cos(yaw) * out;
          at.y += -.035 + life * .05;
          card(i++, .018 + life * .055, [.26, .32, .42], .24 * Math.sin(life * PI) * (1 - life * .4));
        }
      }
      position.needsUpdate = color.needsUpdate = true;
    },
  };
}
