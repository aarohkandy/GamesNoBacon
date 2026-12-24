// Shared set dressing: PBR materials, a merging batcher with true-scale UVs, wet ground,
// water, planar mirrors, rain, splashes, sky, distant city and lamps.
import * as T from 'three';
import { ready, settled, nextFrame as frame } from '../ready.js';
import { steady } from '../stand-ins.js';
import { dryGLSL } from './dry.js';
import { stormLamp, stormMaterials } from './parts/stormlamp.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const ASSETS = new URL('../../../assets/', import.meta.url).href;
export const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
export const WARM = 0xffc084;

// Building behind a running picture may cost it a few ms of each frame. `await slice()` returns at once while this
// frame still has time for building, else waits for the next one; film.js says how much that is (budget).
let since = 0, turn = null, allow = () => 6;
export const budget = fn => { allow = fn; };
export async function slice() {
  while (performance.now() - since > allow()) await (turn ??= frame().then(() => { turn = null; since = performance.now(); }));
}

// Every map under `root` goes to the card before anything is drawn with it, two per frame (more behind a curtain):
// left to the first draw, a whole place was sent in one. The card's work is not ours to time, so it is counted.
export async function upload(renderer, root) {
  const maps = new Set();
  root.traverse(o => {
    for (const material of [].concat(o.material ?? [])) {
      for (const value of Object.values(material)) if (value?.isTexture) maps.add(value);
      for (const u of Object.values(material.uniforms ?? {})) if (u?.value?.isTexture) maps.add(u.value);
    }
  });
  let sent = 0;
  for (const map of maps) {
    if (map.isRenderTargetTexture || !map.version || !map.image || map.image.complete === false) continue;
    if (renderer.properties.get(map).__version === map.version) continue; // there already
    renderer.initTexture(map);
    if (++sent % (allow() > 6 ? 6 : 2) === 0) await frame();
  }
}

export function rng(seed = 1) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

export function canvasTexture(width, height, draw, { color = true, repeat = false } = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext('2d'), width, height);
  const texture = new T.CanvasTexture(canvas);
  if (color) texture.colorSpace = T.SRGBColorSpace;
  if (repeat) texture.wrapS = texture.wrapT = T.RepeatWrapping;
  texture.anisotropy = 4;
  return texture;
}

// Sets share decoded scans and models, so preloading four of them uploads each file once.
// Disposing one only frees GPU memory; three.js uploads again if another set still draws it.
const textureCache = new Map(), modelCache = new Map();

async function regrade(image, mean) {
  const canvas = document.createElement('canvas');
  canvas.width = image.width;
  canvas.height = image.height;
  const g = canvas.getContext('2d', { willReadFrequently: true });
  g.drawImage(image, 0, 0);
  const data = g.getImageData(0, 0, canvas.width, canvas.height), p = data.data;
  const linear = Float32Array.from({ length: 256 }, (_, i) => new T.Color().setRGB(i / 255, 0, 0, T.SRGBColorSpace).r);
  const srgb = Uint8ClampedArray.from({ length: 4097 }, (_, i) => Math.round(255 * new T.Color(i / 4096, 0, 0).getRGB(/** @type {any} */ ({}), T.SRGBColorSpace).r));
  // a 1k scan is tens of ms of this: in bands of 64k pixels, so it never takes a frame whole
  const bands = async each => {
    for (let from = 0; from < p.length; from += 262144) {
      await slice();
      each(from, Math.min(p.length, from + 262144));
    }
  };
  const sum = [0, 0, 0];
  await bands((from, to) => { for (let i = from; i < to; i += 4) for (let k = 0; k < 3; k++) sum[k] += linear[p[i + k]]; });
  const average = sum.map(v => Math.max(v / (p.length / 4), 1e-4));
  const luma = (r, g, b) => .2126 * r + .7152 * g + .0722 * b;
  const flat = luma(.../** @type {[number, number, number]} */ (average));
  await bands((from, to) => {
    for (let i = from; i < to; i += 4) {
      const shade = luma(linear[p[i]], linear[p[i + 1]], linear[p[i + 2]]) / flat;
      for (let k = 0; k < 3; k++) {
        const value = mean[k] * (1 + (shade - 1) * .45 + (linear[p[i + k]] / average[k] - shade) * .2);
        p[i + k] = srgb[Math.min(4096, value * 4096 | 0)];
      }
    }
  });
  g.putImageData(data, 0, 0);
  return canvas;
}

// One kit per set, so dispose() can free everything that set created.
export function createKit(renderer, quality = 'medium') {
  const owned = new Set();
  const own = x => (owned.add(x), x);
  const loader = new T.TextureLoader();
  const pending = [];
  const materials = {};
  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());

  function map(file, color) {
    let entry = textureCache.get(file);
    if (!entry) {
      entry = {};
      entry.ready = new Promise((resolve, reject) => {
        entry.texture = loader.load(ASSETS + 'textures/' + file + '.jpg', resolve, undefined, reject);
      // decoded here, off the main thread, not at the first upload or getImageData
      }).then(texture => texture?.image?.decode?.().catch(() => {}));
      const t = entry.texture;
      t.wrapS = t.wrapT = T.RepeatWrapping;
      t.anisotropy = aniso;
      if (color) t.colorSpace = T.SRGBColorSpace;
      textureCache.set(file, entry);
    }
    pending.push(entry.ready);
    return own(entry.texture);
  }

  // The same scan regraded to a measured mean linear reflectance, grain and a little hue variation kept.
  // Several scans are far darker and redder than the real surface (dark wood averaged 0.1, 0.02, 0.008),
  // and light cannot bounce off that. The regraded map is what the game draws and what the bake measures.
  function toned(file, mean) {
    const key = file + '@' + mean.join();
    let entry = textureCache.get(key);
    if (!entry) {
      map(file, true);
      const source = textureCache.get(file);
      const texture = new T.Texture();
      texture.wrapS = texture.wrapT = T.RepeatWrapping;
      texture.anisotropy = aniso;
      texture.colorSpace = T.SRGBColorSpace;
      entry = { texture, ready: source.ready.then(async () => { texture.image = await regrade(source.texture.image, mean); texture.needsUpdate = true; }) };
      textureCache.set(key, entry);
    }
    pending.push(entry.ready);
    return own(entry.texture);
  }

  // PBR scan. `tile` is the size in metres of one texture repeat. `mean` sets its average reflectance.
  function pbr(name, id, tile, options = {}) {
    const { normal = 1, mean, ...rest } = options;
    const material = own(new T.MeshStandardMaterial({
      name, map: mean ? toned(id + '_diff', mean) : map(id + '_diff', true), normalMap: map(id + '_nor'), roughnessMap: map(id + '_rough'),
      vertexColors: true, roughness: 1, metalness: 0, ...rest,
    }));
    material.normalScale.setScalar(normal);
    material.userData.tile = tile;
    return (materials[name] = material);
  }

  function std(name, params) {
    return (materials[name] = own(new T.MeshStandardMaterial({ name, vertexColors: true, ...params })));
  }

  function basic(name, params) {
    return (materials[name] = own(new T.MeshBasicMaterial({ name, vertexColors: true, ...params })));
  }

  async function models(ids) {
    const gltf = new GLTFLoader();
    const out = {};
    await Promise.all(ids.map(async id => {
      if (!modelCache.has(id)) modelCache.set(id, gltf.loadAsync(`${ASSETS}models/sets/${id}/${id}.gltf`));
      const { scene } = await modelCache.get(id);
      scene.updateMatrixWorld(true);
      scene.traverse(o => {
        if (!o.isMesh) return;
        own(o.geometry);
        own(o.material);
        for (const value of Object.values(o.material)) if (value?.isTexture) own(value);
      });
      out[id] = scene;
    }));
    return out;
  }

  return {
    renderer, quality, materials, own, pbr, std, basic, map, models,
    ready: () => Promise.all(pending),
    dispose() {
      owned.forEach(x => x.dispose?.());
      owned.clear();
    },
  };
}

// Collects geometry by material and merges it, so a whole set is a few dozen draws.
export function createBatch(kit) {
  const bins = new Map();
  const base = new T.Matrix4();
  const q = new T.Quaternion(), e = new T.Euler(), m = new T.Matrix4();
  const n = V(), a = V(), b = V(), c = V();
  const tintColor = new T.Color();

  /** @param {any} name @param {any} geometry @param {any} [options] */
  function add(name, geometry, { p, r, s, tint = 0xffffff, grime = 0, keepUV = false, matrix } = {}) {
    const material = typeof name === 'string' ? kit.materials[name] : name;
    let g = geometry.index ? geometry.toNonIndexed() : geometry.clone();
    for (const key of Object.keys(g.attributes)) {
      if (key !== 'position' && key !== 'normal' && key !== 'uv') g.deleteAttribute(key);
    }
    g.morphAttributes = {};
    if (matrix) g.applyMatrix4(matrix);
    else {
      q.setFromEuler(e.set(r?.[0] ?? 0, r?.[1] ?? 0, r?.[2] ?? 0));
      g.applyMatrix4(m.compose(V(...(p ?? [0, 0, 0])), q, Array.isArray(s) ? V(...s) : V(1, 1, 1).multiplyScalar(s ?? 1)));
    }
    g.applyMatrix4(base);
    const position = g.attributes.position;
    const count = position.count;
    const tile = material.userData.tile;
    if (!g.attributes.uv) g.setAttribute('uv', new T.BufferAttribute(new Float32Array(count * 2), 2));
    if (tile && !keepUV) {
      // Box projection at true scale, so a 20 cm brick stays 20 cm on every surface.
      const uv = g.attributes.uv;
      // Wood (userData.grain): the scan's streaks run along u, so u follows the longer side of each piece:
      // up a post or a table leg, along a rail.
      let size;
      if (material.userData.grain) {
        g.computeBoundingBox();
        size = g.boundingBox.getSize(V());
      }
      const put = (j, axisU, axisV, v) => {
        if (size && size.getComponent(axisV) > size.getComponent(axisU)) [axisU, axisV] = [axisV, axisU];
        uv.setXY(j, v.getComponent(axisU) / tile, v.getComponent(axisV) / tile);
      };
      for (let i = 0; i < count; i += 3) {
        a.fromBufferAttribute(position, i);
        b.fromBufferAttribute(position, i + 1);
        c.fromBufferAttribute(position, i + 2);
        n.copy(c).sub(b).cross(a.clone().sub(b));
        const ax = Math.abs(n.x), ay = Math.abs(n.y), az = Math.abs(n.z);
        for (let k = 0; k < 3; k++) {
          const v = k === 0 ? a : k === 1 ? b : c;
          if (ay >= ax && ay >= az) put(i + k, 0, 2, v);
          else if (ax >= az) put(i + k, 2, 1, v);
          else put(i + k, 0, 1, v);
        }
      }
    }
    // Vertex colour carries the tint plus damp and dirt gathering near the ground.
    tintColor.set(tint);
    const color = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const y = position.getY(i);
      const k = grime ? 1 - grime * Math.max(0, 1 - y / 1.6) : 1;
      color[i * 3] = tintColor.r * k;
      color[i * 3 + 1] = tintColor.g * k;
      color[i * 3 + 2] = tintColor.b * k;
    }
    g.setAttribute('color', new T.BufferAttribute(color, 3));
    if (!bins.has(material)) bins.set(material, []);
    bins.get(material).push(g);
  }

  // Place a loaded glTF, keeping its own maps and UVs.
  /** @param {any} scene @param {any} [options] */
  function model(scene, { p = [0, 0, 0], r = [0, 0, 0], s = 1, tint } = {}) {
    const place = new T.Matrix4().compose(V(...p), new T.Quaternion().setFromEuler(new T.Euler(...r)), V(s, s, s));
    scene.traverse(o => {
      if (!o.isMesh) return;
      o.material.vertexColors = true;
      add(o.material, o.geometry, { matrix: place.clone().multiply(o.matrixWorld), keepUV: true, tint });
    });
  }

  function build(group, { shadows = true } = {}) {
    for (const [material, list] of bins) {
      const merged = kit.own(mergeGeometries(list, false));
      list.forEach(g => g.dispose());
      const mesh = new T.Mesh(merged, material);
      mesh.name = material.name;
      const lit = !material.isMeshBasicMaterial;
      mesh.castShadow = shadows && lit && !material.userData.noShadow;
      mesh.receiveShadow = lit;
      mesh.matrixAutoUpdate = false;
      // Callers raycast the set for camera collision every frame; testing merged detail
      // triangle by triangle would cost milliseconds. They hit the blocker boxes instead.
      mesh.raycast = () => {};
      group.add(mesh);
    }
    bins.clear();
  }

  return { add, model, build, base, kit };
}

export const box = (w, h, d) => new T.BoxGeometry(w, h, d);
export const cyl = (r1, r2, h, seg = 10, open = false) => new T.CylinderGeometry(r1, r2, h, seg, 1, open);
export const tube = (points, radius, seg = 24, radial = 6, closed = false) =>
  new T.TubeGeometry(new T.CatmullRomCurve3(points.map(p => V(...p)), closed), seg, radius, radial, closed);

// A rod between two points.
export function rod(batch, name, from, to, radius, options = {}) {
  const a = V(...from), b = V(...to), d = b.clone().sub(a);
  const g = cyl(radius, radius, d.length(), options.seg ?? 6, true);
  g.applyQuaternion(new T.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize()));
  const mid = a.add(b).multiplyScalar(.5);
  batch.add(name, g, { ...options, p: [mid.x, mid.y, mid.z] });
}

// A wall slab (front face at z = 0, body behind it) pierced with real window openings.
export function pierced(width, height, depth, holes) {
  const shape = new T.Shape();
  shape.moveTo(0, 0);
  shape.lineTo(width, 0);
  shape.lineTo(width, height);
  shape.lineTo(0, height);
  for (const [x, y, w, h] of holes) {
    const hole = new T.Path();
    hole.moveTo(x, y);
    hole.lineTo(x, y + h);
    hole.lineTo(x + w, y + h);
    hole.lineTo(x + w, y);
    shape.holes.push(hole);
  }
  const g = new T.ExtrudeGeometry(shape, { depth, bevelEnabled: false });
  g.translate(-width / 2, 0, -depth);
  return g;
}

// Window infill: recessed pane, timber frame and glazing bars. `lit` 0 = dark glass.
export function windowUnit(batch, /** @type {{x:any, y:any, w:any, h:any, z:any, lit?:number, frame?:string, tint?:number, bars?:number[], matrix?:any}} */ { x, y, w, h, z, lit = 0, frame = 'timber', tint = 0x6a6258, bars = [1, 1], matrix }) {
  const put = (name, g, p, extra = {}) => {
    const local = new T.Matrix4().makeTranslation(p[0], p[1], p[2]);
    batch.add(name, g, { ...extra, matrix: matrix ? matrix.clone().multiply(local) : local });
  };
  const cx = x + w / 2, cy = y + h / 2;
  if (lit) put('glassLit', new T.PlaneGeometry(w, h), [cx, cy, z], { tint: new T.Color(0xffffff).multiplyScalar(lit), keepUV: true });
  else put('glassDark', new T.PlaneGeometry(w, h), [cx, cy, z]);
  const f = .065;
  put(frame, box(w, f, .08), [cx, y + f / 2, z + .03], { tint });
  put(frame, box(w, f, .08), [cx, y + h - f / 2, z + .03], { tint });
  put(frame, box(f, h, .08), [x + f / 2, cy, z + .03], { tint });
  put(frame, box(f, h, .08), [x + w - f / 2, cy, z + .03], { tint });
  for (let i = 1; i <= bars[0]; i++) put(frame, box(.035, h, .04), [x + w * i / (bars[0] + 1), cy, z + .02], { tint });
  for (let i = 1; i <= bars[1]; i++) put(frame, box(w, .035, .04), [cx, y + h * i / (bars[1] + 1), z + .02], { tint });
}

// Invisible boxes [w, h, d, x, y, z] that stand in for walls when a camera is placed.
export function blockers(kit, group, boxes) {
  const none = kit.own(new T.MeshBasicMaterial({ visible: false }));
  for (const [w, h, d, x, y, z] of boxes) {
    const mesh = new T.Mesh(kit.own(new T.BoxGeometry(w, h, d)), none);
    mesh.position.set(x, y, z);
    mesh.name = 'blocker';
    group.add(mesh);
  }
}

// Old marine paint: a pale ground with a scan's rust showing only faintly through it.
let painted;
function paint(kit, material, base, rust) {
  if (painted) {
    material.map = kit.own(painted);
    return;
  }
  const source = material.map;
  const texture = painted = kit.own(new T.Texture());
  texture.wrapS = texture.wrapT = T.RepeatWrapping;
  texture.colorSpace = T.SRGBColorSpace;
  texture.anisotropy = source.anisotropy;
  material.map = texture;
  kit.ready().then(() => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 1024;
    const g = canvas.getContext('2d');
    g.fillStyle = base;
    g.fillRect(0, 0, 1024, 1024);
    g.globalAlpha = rust;
    g.drawImage(source.image, 0, 0, 1024, 1024);
    texture.image = canvas;
    texture.needsUpdate = true;
  });
}

// The materials every exterior set shares.
export function commonMaterials(kit) {
  kit.pbr('brick', 'brick_wall_006', 2.4, { mean: [.17, .085, .06], roughness: .9, normal: 1.3 });
  kit.pbr('plaster', 'plastered_wall_04', 2.6, { mean: [.24, .23, .195], roughness: .97 });
  kit.pbr('slate', 'roof_slates_02', 2.2, { color: 0x565c64, roughness: .42 });
  kit.pbr('stone', 'rustic_stone_wall_02', 2.0, { mean: [.13, .118, .1], roughness: .82, normal: 1.5 });
  kit.pbr('planks', 'weathered_brown_planks', 1.9, { mean: [.105, .08, .058], roughness: .68 });
  kit.pbr('timber', 'dark_wood', 1.1, { mean: [.11, .074, .05], roughness: .78 });
  paint(kit, kit.pbr('whitePaint', 'rusty_metal_02', 3.4, { color: 0xc4c6bc, roughness: .5 }), '#d8d6c8', .34);
  kit.pbr('redPaint', 'rusty_painted_metal', 2.4, { color: 0x9a6a60, roughness: .5 });
  kit.pbr('iron', 'rusty_metal_02', 1.2, { mean: [.06, .05, .042], roughness: .5, metalness: .55 });
  kit.pbr('burlap', 'hessian_230', .55, { color: 0xd6cbb4, roughness: 1, normal: 1.6 });
  for (const name of ['brick', 'plaster', 'slate', 'stone']) kit.materials[name].userData.noShadow = true;
  kit.std('tar', { color: 0x27292b, roughness: .45 });
  kit.std('rope', { color: 0x6b5a3e, roughness: .9 });
  kit.std('rubber', { color: 0x3a3c3e, roughness: .55 });
  kit.std('brass', { color: 0x9a7436, roughness: .32, metalness: .9 });
  kit.std('glassDark', { color: 0x05090b, roughness: .06, metalness: .4 });
  stormMaterials(kit);
  // Lamp-lit rooms behind glass. The map only gives the shader its uv; the room is traced.
  const white = kit.own(canvasTexture(4, 4, (g, w, h) => { g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); }));
  room(kit.basic('glassLit', { map: white, color: new T.Color(1.5, 1.4, 1.3) }));
  kit.basic('bulb', { color: new T.Color(9, 4.8, 2), toneMapped: true });
}

const NOISE = /* glsl */`
  float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
    return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + 1.), f.x), f.y); }
  // Rings from drops striking standing water, as an xz slope: each strike its own place, size, strength and
  // moment, most of them faint, on two grids turned against one another so that no pattern shows.
  vec2 drops(vec2 p, float t){
    vec2 sum = vec2(0.);
    for (int k = 0; k < 2; k++) {
      vec2 q = (k == 0 ? p * 2.3 : mat2(.8, -.6, .6, .8) * p * 3.9) + float(k) * 7.3, cell = floor(q);
      float beat = t * (.6 + .9 * h21(cell)) + h21(cell + 3.1), phase = fract(beat);
      vec2 c = cell + mod(floor(beat), 53.) * vec2(.37, .71);
      float big = h21(c + 4.4), hard = h21(c + 2.2);
      float reach = .1 + .24 * big;
      vec2 d = fract(q) - .5 - (vec2(h21(c + 1.7), h21(c + 9.2)) - .5) * (.9 - 2. * reach);
      float r = length(d), x = r - reach * (1. - (1. - phase) * (1. - phase));
      float amp = (1. - phase) * (1. - phase) * smoothstep(.05, 0., abs(x)) * (.12 + 2.6 * hard * hard * hard);
      sum += d / max(r, .02) * sin(x * (50. + 40. * h21(c + 6.))) * amp;
    }
    return sum;
  }
`;

// The capture below draws with its own lights and no sky light, so it has programs of its own. Build them
// side by side first: left to the first draw they were linked one after another, seconds per place.
export function precompile(renderer, scene) {
  return ready(renderer, scene, new T.PerspectiveCamera(90, 1, .1, 420));
}

// Planar mirror across y = height, rendered into a mip-chained HDR target.
export function createMirror(kit, height, width = 720, tall = 405) {
  const target = kit.own(new T.WebGLRenderTarget(width, tall, {
    type: T.HalfFloatType, minFilter: T.LinearMipmapLinearFilter, generateMipmaps: true,
  }));
  const lens = new T.PerspectiveCamera();
  const uniforms = { mirrorMap: { value: target.texture }, mirrorVP: { value: new T.Matrix4() } };
  const bias = new T.Matrix4().set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1);
  const plane = new T.Plane(), clip = new T.Vector4(), corner = new T.Vector4();
  const forward = V(), up = V();

  const api = { uniforms, height, render };

  function render(scene, camera, hidden) {
    const height = api.height;
    camera.updateWorldMatrix(true, false);
    lens.position.setFromMatrixPosition(camera.matrixWorld);
    if (lens.position.y <= height + .05) return;
    camera.getWorldDirection(forward);
    up.setFromMatrixColumn(camera.matrixWorld, 1);
    lens.position.y = 2 * height - lens.position.y;
    forward.y *= -1;
    up.y *= -1;
    lens.up.copy(up);
    lens.lookAt(forward.add(lens.position));
    lens.updateMatrixWorld();
    lens.projectionMatrix.copy(camera.projectionMatrix);
    uniforms.mirrorVP.value.multiplyMatrices(bias, lens.projectionMatrix).multiply(lens.matrixWorldInverse);
    // Oblique near plane: nothing below the mirror leaks into the reflection.
    plane.setFromNormalAndCoplanarPoint(V(0, 1, 0), V(0, height - .02, 0)).applyMatrix4(lens.matrixWorldInverse);
    clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
    const p = lens.projectionMatrix.elements;
    corner.set((Math.sign(clip.x) + p[8]) / p[0], (Math.sign(clip.y) + p[9]) / p[5], -1, (1 + p[10]) / p[14]);
    clip.multiplyScalar(2 / clip.dot(corner));
    p[2] = clip.x; p[6] = clip.y; p[10] = clip.z + 1; p[14] = clip.w;

    const renderer = kit.renderer;
    const old = renderer.getRenderTarget();
    const shadows = renderer.shadowMap.autoUpdate;
    const xr = renderer.xr.enabled;
    hidden.forEach(o => { o.visible = false; });
    renderer.shadowMap.autoUpdate = false;
    renderer.xr.enabled = false;
    renderer.setRenderTarget(target);
    renderer.clear();
    renderer.render(scene, lens);
    renderer.setRenderTarget(old);
    renderer.shadowMap.autoUpdate = shadows;
    renderer.xr.enabled = xr;
    hidden.forEach(o => { o.visible = true; });
  }

  return api;
}

// Turns a PBR ground material into wet stone or planking with standing puddles.
export function wet(material, { time }, mirror, { puddles = 1, rain = 1 } = {}) {
  material.defines = { ...(mirror ? { MIRROR: 1 } : {}) };
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, mirror?.uniforms, { wetTime: time, puddleAmount: { value: puddles }, rainAmount: { value: rain } });
    shader.vertexShader = 'varying vec3 wetPos;\n' + shader.vertexShader.replace('#include <worldpos_vertex>',
      '#include <worldpos_vertex>\n wetPos = (modelMatrix * vec4(transformed, 1.)).xyz;');
    shader.fragmentShader = `varying vec3 wetPos;
      uniform float wetTime, puddleAmount, rainAmount;
      #ifdef MIRROR
        uniform sampler2D mirrorMap; uniform mat4 mirrorVP;
      #endif
      ${NOISE}\n` + shader.fragmentShader
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        float pool = vnoise(wetPos.xz * .42) * .62 + vnoise(wetPos.xz * 1.7) * .28 + vnoise(wetPos.xz * 7.) * .1;
        pool = smoothstep(.51, .61, pool + (puddleAmount - 1.) * .3);
        roughnessFactor = max(mix(roughnessFactor * .75, .2, pool), .2);
        diffuseColor.rgb *= mix(.7, .36, pool);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        vec2 ring = drops(wetPos.xz, wetTime) * pool * rainAmount;
        vec3 flatN = normalize((viewMatrix * vec4(-ring.x * .5, 1., -ring.y * .5, 0.)).xyz);
        vec3 stoneN = normal;
        normal = normalize(mix(normal, flatN, pool * .93));`)
      .replace('#include <opaque_fragment>', `
        #ifdef MIRROR
          vec4 m = mirrorVP * vec4(wetPos, 1.);
          vec3 bumpW = inverseTransformDirection(stoneN, viewMatrix);
          // never a mirror: wind and grit shiver the image and drag it down the wet stone
          vec2 shiver = vec2(vnoise(wetPos.xz * 6.3 + wetTime * .6), vnoise(wetPos.zx * 5.1 - wetTime * .5)) - .5;
          vec2 uvw = m.xy / m.w + ring * .03 + bumpW.xz * mix(.08, .022, pool) + shiver * mix(.02, .012, pool);
          float lod = mix(3.8, 1.5, pool), drag = mix(.03, .013, pool);
          vec3 seen = textureLod(mirrorMap, uvw, lod).rgb * .4
            + textureLod(mirrorMap, uvw + vec2(0., drag), lod + .5).rgb * .3
            + textureLod(mirrorMap, uvw - vec2(0., drag), lod + .5).rgb * .3;
          float fres = .03 + .97 * pow(1. - clamp(dot(normal, normalize(vViewPosition)), 0., 1.), 4.);
          outgoingLight += seen * fres * mix(.4, .95, pool);
        #endif
        #include <opaque_fragment>`);
  };
  material.customProgramCacheKey = () => 'wet' + !!mirror;
  material.userData.noShadow = true;
  return material;
}

// A lit window is a room, not a sticker: the pane is traced into a box behind it with a lamp in it,
// so walls, ceiling, a cabinet and the curtain shift as the camera moves. Works on any unlit material
// with a map; uv 0..1 is one pane, and the pane's size is read from the screen derivatives.
export function room(material) {
  material.onBeforeCompile = shader => {
    shader.vertexShader = 'varying vec3 roomAt;\n' + shader.vertexShader.replace('#include <project_vertex>',
      '#include <project_vertex>\n roomAt = (modelMatrix * vec4(transformed, 1.)).xyz;');
    shader.fragmentShader = `varying vec3 roomAt;
      float roomHash(vec3 p){ return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
      ` + shader.fragmentShader.replace('#include <map_fragment>', `
      {
        vec3 ray = roomAt - cameraPosition;
        vec3 px = dFdx(roomAt), py = dFdy(roomAt);
        vec2 ux = dFdx(vMapUv), uy = dFdy(vMapUv);
        float det = ux.x * uy.y - uy.x * ux.y;
        det = abs(det) < 1e-12 ? 1e-12 : det;
        vec3 tu = (px * uy.y - py * ux.y) / det, tv = (py * ux.x - px * uy.x) / det;
        vec3 n = normalize(cross(tu, tv));
        if (dot(n, ray) > 0.) n = -n;
        float wide = max(length(tu), .05), tall = max(length(tv), .05), deep = 1.6;
        vec3 o = vec3(fract(vMapUv * .9999), 0.);
        vec3 d = vec3(dot(ray, tu) / (wide * wide), dot(ray, tv) / (tall * tall), -dot(ray, n) / deep);
        d = mix(d, vec3(1e-5), vec3(lessThan(abs(d), vec3(1e-5))));
        vec3 lo = vec3(-.6, -.85, 0.), hi = vec3(1.6, 1.3, 1.);
        vec3 tt = (mix(lo, hi, step(0., d)) - o) / d;
        float t = max(0., min(min(tt.x, tt.y), tt.z));
        vec3 p = o + d * t;
        vec3 origin = floor((roomAt - tu * o.x - tv * o.y) * 4. + .5);
        float h = roomHash(origin), h2 = roomHash(origin + 7.), h3 = roomHash(origin + 19.);
        vec3 size = vec3(wide, tall, deep);
        vec3 lamp = vec3(.15 + .9 * h, .42 + .2 * h2, .62);
        vec3 wall = h3 < .33 ? vec3(.5, .36, .22) : h3 < .66 ? vec3(.33, .34, .26) : vec3(.46, .25, .2);
        vec3 c = wall * (.82 + .18 * step(.5, fract(p.x * wide * 5.))); // papered
        if (tt.y <= t + 1e-4) c = d.y < 0. ? vec3(.09, .055, .03) : vec3(.4, .33, .24);
        else if (tt.z > t + 1e-4) c *= .8;
        vec3 away = (p - lamp) * size;
        c *= .1 + 1.5 / (1. + 2.2 * dot(away, away));
        // a cabinet or a dresser against the far half, and a picture on the back wall
        float tf = .66 / max(d.z, 1e-4);
        vec3 q = o + d * tf;
        float left = h2 < .5 ? -.45 : .72;
        if (d.z > 0. && tf < t && q.x > left && q.x < left + .62 && q.y < .08 + .3 * h3) c = vec3(.035, .022, .014) * (1. + 2. * smoothstep(.02, 0., abs(q.y - .06 - .3 * h3)));
        if (p.z > .99 && abs(p.x - .25 - .5 * h3) < .14 && abs(p.y - .66) < .13) c *= .35;
        // the lamp itself, shaded, seen when the eye finds it
        float tl = lamp.z / max(d.z, 1e-4);
        vec3 l = o + d * tl;
        vec2 off = (l.xy - lamp.xy) * size.xy;
        if (d.z > 0. && tl < t + .01 && abs(off.x) < .1 + (.06 - off.y) * .3 && off.y < .06 && off.y > -.11) c = vec3(2.6, 1.55, .66);
        // a curtain drawn part way, lit through its folds
        float fold = .5 + .5 * sin(o.x * wide * 62. + sin(o.y * 7.) * 1.6);
        float draw = h < .5 ? .14 + .24 * h2 : .08;
        float side = h3 < .5 ? o.x : 1. - o.x;
        if (side < draw + .05 * sin(o.y * 3.1 + h * 6.) * (1. - o.y)) c = wall * (.24 + .3 * fold) * (1.35 - .6 * o.y);
        diffuseColor.rgb *= c * vec3(1.15, .9, .62);
        // the night on the glass
        diffuseColor.rgb += vec3(.004, .009, .016) * (.4 + .6 * o.y);
      }`);
  };
  material.customProgramCacheKey = () => 'room';
  material.needsUpdate = true;
  return material;
}

// Water on a window, for a pane's fragment shader: beads that sit, a few that run and leave beads behind, and
// no streaks. Each is a small strong lens that shows what is behind it the wrong way up: the sky at its foot,
// a lamp on the far side from where the lamp is. `m` is metres on the pane. rgb: what the water shows; a: cover.
export const PANE = /* glsl */`
  float pn(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  vec4 bead(vec2 m, float size, float keep, float px){
    vec2 q = m / size, c = floor(q);
    if (pn(c + 5.) > keep) return vec4(0.);
    float n = pn(c), r = .09 + .28 * pn(c + 3.) * pn(c + 13.);
    vec2 d = (fract(q) - .5 - (vec2(pn(c + 1.), pn(c + 7.)) - .5) * (.9 - 2. * r)) / r;
    d.x *= 1.1 + .22 * sin(d.y * 2.3 + n * 6.); d.y *= .85 + .25 * n;
    float soft = clamp(px / (size * r), .1, .9);
    return vec4(d, smoothstep(1. + soft, 1. - soft, length(d)) * clamp(1.5 * size * r / px, 0., 1.), n);
  }
  vec4 paneWater(vec2 m, vec3 at, float t, vec3 skyTone, vec3 lampA, vec3 colA, vec3 lampB, vec3 colB){
    float px = length(fwidth(m)) * .7;
    vec4 drop = bead(m, .036, .36, px), small = bead(m + 3.7, .015, .28, px);
    if (small.z > drop.z) drop = small;
    float lane = floor(m.x / .11), n = pn(vec2(lane, 3.));
    if (n < .3) {
      float x = (fract(m.x / .11) - .5) * .11 - (pn(vec2(lane, 8.)) - .5) * .05 + .004 * sin(m.y * 37. + n * 40.) + .002 * sin(m.y * 113.);
      float tt = t + n * 90., period = .8 + 1.5 * pn(vec2(lane, 4.));
      // it hangs, then slips
      float up = mod(m.y + (.025 + .09 * pn(vec2(lane, 6.))) * (tt + .75 * sin(tt * 1.3 + n * 7.)), period);
      if (up < .3 && abs(x) < .007) drop.z = 0.;
      vec2 head = vec2(x, up - .01) / vec2(.0068, .0095 + .003 * n);
      if (length(head) < 1.15) drop = vec4(head, smoothstep(1.15, .85, length(head)), n);
      else if (up < .34) {
        float c = floor(m.y / .017), r = (.0032 - .007 * up) * (.3 + pn(vec2(c, lane)));
        vec2 b = vec2(x - (pn(vec2(lane, c)) - .5) * .006, (fract(m.y / .017) - .5) * .017) / max(r, .0006);
        if (length(b) < 1.2 && pn(vec2(c, lane + 9.)) > .35) drop = vec4(b, smoothstep(1.2, .8, length(b)), n);
      }
    }
    if (drop.z <= .002) return vec4(0.);
    vec2 d = drop.xy;
    float l2 = min(dot(d, d), 1.), rim = smoothstep(.35, 1., l2);
    vec3 ray = normalize(at - cameraPosition), tx = normalize(cross(ray, vec3(0., 1., 0.))), ty = cross(tx, ray);
    vec3 bent = normalize(ray - (tx * d.x + ty * d.y) * .8);
    vec3 seen = skyTone * smoothstep(-.12, .5, bent.y)
      + colA * pow(max(dot(bent, normalize(lampA - at)), 0.), 90.) + colB * pow(max(dot(bent, normalize(lampB - at)), 0.), 90.);
    vec3 col = seen * (1. - .85 * rim);
    float a = drop.z * clamp(.22 + .48 * rim + dot(col, vec3(.7)), 0., .92);
    return vec4(col, a);
  }
`;

// Uniform block shared by water and rain: the lamps they should catch.
export function lampUniforms(practicals) {
  const pos = Array.from({ length: 8 }, () => V(0, -100, 0));
  const col = Array.from({ length: 8 }, () => V());
  practicals.slice(0, 8).forEach(({ p, color = WARM, power = 1 }, i) => {
    pos[i].set(p[0], p[1], p[2]);
    const c = new T.Color(color);
    col[i].set(c.r, c.g, c.b).multiplyScalar(power);
  });
  return { lampPos: { value: pos }, lampCol: { value: col } };
}

// glints: up to 24 small lights ({p, color, power}) standing over water that has no mirror. Each lies on it as a
// broken column toward the eye; wind also leaves slicks and rough patches, so the sheet is not one tone.
export function createWater(kit, { y, size = 900, time, lamps, mirror = undefined, fog, sky = [0x0a1b21, 0x02080b], swell = 1, rain = 1, glints = null }) {
  const lit = glints?.slice(0, 24) ?? [];
  const glint = lit.length ? { glintPos: { value: lit.map(g => V(...g.p)) }, glintOn: { value: 1 },
    glintCol: { value: lit.map(g => new T.Color(g.color ?? WARM).multiplyScalar(g.power ?? 1)) } } : {};
  const material = kit.own(new T.ShaderMaterial({
    name: 'water',
    uniforms: {
      ...lamps, ...glint, ...(mirror?.uniforms ?? {}), wetTime: time, swell: { value: swell }, rainOn: { value: rain },
      fogColor: { value: fog.color }, fogDensity: { value: fog.density },
      skyLow: { value: new T.Color(sky[0]) }, skyHigh: { value: new T.Color(sky[1]) },
    },
    defines: { ...(mirror ? { MIRROR: 1 } : {}), ...(lit.length ? { GLINTS: lit.length } : {}) },
    vertexShader: `varying vec3 wPos; void main(){ wPos = (modelMatrix * vec4(position,1.)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(wPos,1.); }`,
    fragmentShader: `
      uniform float wetTime, swell, rainOn, fogDensity; uniform vec3 fogColor, skyLow, skyHigh;
      uniform vec3 lampPos[8], lampCol[8];
      #ifdef GLINTS
        uniform vec3 glintPos[GLINTS], glintCol[GLINTS]; uniform float glintOn;
      #endif
      #ifdef MIRROR
        uniform sampler2D mirrorMap; uniform mat4 mirrorVP;
      #endif
      varying vec3 wPos;
      ${NOISE}
      float height(vec2 p){
        float t = wetTime;
        return vnoise(p * .55 + vec2(t * .21, t * .33)) * .55 + vnoise(mat2(.8,-.6,.6,.8) * p * 1.37 - vec2(t * .5, t * .12)) * .3
             + vnoise(mat2(.28,.96,-.96,.28) * p * 3.4 + vec2(t * .7, -t * .6)) * .1;
      }
      void main(){
        vec2 p = wPos.xz;
        float range = distance(cameraPosition, wPos), e = .12;
        float h = height(p);
        vec2 slope = vec2(height(p + vec2(e, 0.)) - h, height(p + vec2(0., e)) - h) / e * .34 * swell;
        slope *= 1. / (1. + range * .022);
        #ifdef GLINTS
          float wind = smoothstep(.3, .72, vnoise(p * vec2(.055, .13) + vec2(wetTime * .03, 0.)) * .7 + vnoise(p * .31 - wetTime * .05) * .3);
          slope *= mix(.3, 2.1, wind);
        #endif
        slope += drops(p, wetTime) * .09 * rainOn * smoothstep(22., 4., range);
        vec3 N = normalize(vec3(-slope.x, 1., -slope.y));
        vec3 view = normalize(cameraPosition - wPos);
        float fres = .03 + .97 * pow(1. - clamp(dot(N, view), 0., 1.), 4.);
        vec3 R = reflect(-view, N);
        vec3 refl = mix(skyLow, skyHigh, smoothstep(0., .5, R.y));
        #ifdef MIRROR
          vec4 m = mirrorVP * vec4(wPos, 1.);
          vec2 uv = m.xy / m.w + vec2(slope.x * .09, slope.y * .2);
          refl = textureLod(mirrorMap, uv, 1.).rgb * .6 + textureLod(mirrorMap, uv + vec2(0., .025 + slope.y * .12), 2.5).rgb * .4 + refl * .25;
        #endif
        vec3 color = mix(vec3(.0015, .006, .008), refl, fres);
        for (int i = 0; i < 8; i++) {
          vec3 L = lampPos[i] - wPos; float d2 = dot(L, L);
          vec3 H = normalize(view + L * inversesqrt(d2));
          float spec = pow(max(dot(N, H), 0.), 260.);
          color += lampCol[i] * spec * 90. / (14. + d2);
        }
        #ifdef GLINTS
          // slicks show the sky, ruffled water swallows it
          color *= mix(1.5, .5, wind);
          vec2 ahead = -view.xz / max(length(view.xz), 1e-4);
          float fall = -view.y / max(length(view.xz), 1e-4);
          float along = dot(p, ahead), across = dot(p, vec2(-ahead.y, ahead.x));
          float ripple = smoothstep(.3, .72, vnoise(vec2(across * 1.6, along * 3.2 - wetTime * 1.1)) * .65 + vnoise(vec2(across * 5., along * 8. + wetTime)) * .35);
          for (int i = 0; i < GLINTS; i++) {
            vec3 to = vec3(glintPos[i].x, 2. * wPos.y - glintPos[i].y, glintPos[i].z) - cameraPosition;
            float flat_ = max(length(to.xz), 1e-4);
            vec2 aim = to.xz / flat_;
            if (dot(aim, ahead) < .8) continue;
            float side = ahead.x * aim.y - ahead.y * aim.x + slope.x * .05;
            float drop_ = fall + to.y / flat_ + slope.y * .22;
            float wide = .16 / flat_ + .0035, tall = .012 + .055 * wind + .2 / flat_;
            color += glintCol[i] * glintOn * exp(-side * side / (wide * wide) - drop_ * drop_ / (tall * tall)) * (.12 + 1.6 * ripple) * .3;
          }
        #endif
        vec3 moon = normalize(vec3(-.45, .35, -1.));
        color += vec3(.05, .11, .14) * pow(max(dot(N, normalize(moon + view)), 0.), 120.);
        float f = 1. - exp(-pow(range * fogDensity, 2.));
        gl_FragColor = vec4(mix(color, fogColor, f), 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  const mesh = new T.Mesh(kit.own(new T.PlaneGeometry(size, size).rotateX(-Math.PI / 2)), material);
  mesh.position.y = y;
  mesh.name = 'water';
  return mesh;
}

// Particle geometry whose real vertices all sit at the origin: override materials used by
// post passes then draw nothing, and only our vertex shader spreads them out.
function particles(kit, count, seed) {
  const r = rng(seed);
  const g = kit.own(new T.InstancedBufferGeometry());
  g.setAttribute('position', new T.BufferAttribute(new Float32Array(12), 3));
  g.setAttribute('corner', new T.BufferAttribute(new Float32Array([-1, 0, 1, 0, 1, 1, -1, 1]), 2));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  g.setAttribute('seed', new T.InstancedBufferAttribute(Float32Array.from({ length: count * 4 }, r), 4));
  g.instanceCount = count;
  return g;
}

function sprayMesh(kit, geometry, uniforms, vertexShader, fragmentShader, name) {
  const mesh = new T.Mesh(geometry, kit.own(new T.ShaderMaterial({
    name, uniforms, vertexShader, fragmentShader, transparent: true, depthWrite: false, blending: T.AdditiveBlending,
  })));
  mesh.frustumCulled = false;
  mesh.raycast = () => {};
  mesh.renderOrder = 5;
  mesh.name = name;
  return mesh;
}

// What a falling drop shows: almost nothing against the dark; lit by the lamps near it, and many times more
// when the lamp is behind it than when the eye and the lamp are on the same side (forward scatter).
const LIT = /* glsl */`
  uniform vec3 lampPos[8], lampCol[8];
  vec3 lampLight(vec3 p){
    vec3 sum = vec3(0.), eye = normalize(p - cameraPosition);
    for (int i = 0; i < 8; i++) {
      vec3 d = lampPos[i] - p; float d2 = dot(d, d);
      float g = 1.49 - 1.4 * dot(eye, d) * inversesqrt(max(d2, 1e-4));
      sum += lampCol[i] * (.035 + .06 / (g * sqrt(g))) / (1. + d2 * .6);
    }
    // a knee: a sodium mast is many times a hand lantern, and its drops must not burn to white bars
    return sum / (1. + .7 * max(sum.r, max(sum.g, sum.b)));
  }
`;

// `dry` is one of dry.js: boxes the rain cannot enter. Two drops in five fall close round the lamps near the
// stage, which is where rain is seen at all; the rest are a thin veil round the camera.
export function createRain(kit, { time, lamps, count = 2600, area = 26, height = 11, floor = -1.4, dry = undefined }) {
  const near = lamps.lampPos.value.flatMap((p, i) => p.y > floor + .6 && Math.hypot(p.x, p.z) < 22 ? [i] : []);
  const uniforms = {
    ...lamps, wetTime: time, nearCount: { value: near.length },
    nearLamps: { value: Array.from({ length: 8 }, (_, i) => near[i] ?? 0) },
  };
  return sprayMesh(kit, particles(kit, count, 77), uniforms, `
    attribute vec2 corner; attribute vec4 seed; uniform float wetTime, nearCount; uniform int nearLamps[8];
    varying vec3 vColor; varying vec2 vUv;
    ${LIT}
    void main(){
      vec4 h = fract(seed.wzyx * vec4(17.31, 43.77, 29.13, 53.91) + seed.yxwz * vec4(7.7, 3.3, 11.9, 5.1));
      float t = wetTime, speed = 6.5 + 5.5 * seed.w;
      // gusts: the slant swings slowly, no two drops quite alike
      vec2 slant = vec2(.08 + .075 * sin(t * .23) + .035 * sin(t * .61), .03 + .05 * sin(t * .31 + 2.)) + (h.xy - .5) * .035;
      bool close = nearCount > 0. && h.z < .4;
      vec3 p;
      if (close) {
        vec3 L = lampPos[nearLamps[int(min(fract(h.w * 7.31) * nearCount, nearCount - 1.))]];
        float a = seed.x * 6.2832, r = .1 + 2.1 * seed.z, fall = mod(seed.y * 4.4 - t * speed, 4.4);
        p = vec3(L.x + cos(a) * r, L.y - 2.8 + fall, L.z + sin(a) * r);
        p.xz += slant * (fall - 2.8);
      } else {
        vec3 fwd = -vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]);
        vec3 centre = cameraPosition + fwd * ${(area * .38).toFixed(2)};
        vec2 wind = vec2(.7, .25) * t + vec2(1.4 * sin(t * .23), 1.1 * sin(t * .31));
        p.xz = centre.xz + mod(seed.xz * ${area.toFixed(1)} + wind - centre.xz, ${area.toFixed(1)}) - ${(area / 2).toFixed(2)};
        p.y = ${floor.toFixed(2)} + mod(seed.y * ${height.toFixed(1)} - t * speed, ${height.toFixed(1)});
      }
      vec3 dir = normalize(vec3(slant.x, 1., slant.y));
      vec3 side = normalize(cross(dir, cameraPosition - p));
      float dist = distance(cameraPosition, p);
      // near the lens: long, wide, blurred and very faint; far off, thinner than a pixel and faint again
      float blur = smoothstep(4.5, .9, dist);
      float len = (.05 + .3 * h.x * h.x + .1 * seed.w) * (1. + 1.3 * blur);
      float thick = .0006 + .0016 * h.y * h.y;
      float width = max(thick * (1. + 4. * blur), dist * .0006);
      float alpha = clamp(thick * 1.8 / width, .14, 1.) * mix(1., .45, blur);
      // many faint ones, few bright ones, and the density comes in sheets
      float b = fract(h.w * 13.7 + seed.x * 5.3);
      float sheet = .5 + .5 * sin(p.x * .46 + p.z * .31 - t * 1.2) * sin(p.x * .17 - p.z * .41 + t * .7);
      float bright = (.12 + 3.2 * b * b * b * b) * (.25 + 1.5 * sheet * sheet);
      vec3 lit = lampLight(p) + vec3(.0022, .0042, .006);
      float fade = smoothstep(.45, 1.3, dist) * (close ? smoothstep(34., 14., dist) : smoothstep(${area.toFixed(1)}, 5., dist));
      vColor = lit * bright * alpha * fade * 1.9; vUv = corner;
      vec3 w = p + dir * len * corner.y + side * corner.x * width;
      __DRY__
      if (hidden || p.y < ${floor.toFixed(2)}) w = vec3(0., -999., 0.);
      gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.);
    }`.replace('__DRY__', dryGLSL(dry)), `
    varying vec3 vColor; varying vec2 vUv;
    void main(){
      float across = 1. - vUv.x * vUv.x;
      float a = across * across * smoothstep(0., .3, vUv.y) * smoothstep(1., .42, vUv.y);
      gl_FragColor = vec4(vColor * a, 1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`, 'rain');
}

// Tiny crowns thrown up where drops land, brief, seen only near a lamp. `rects` = [x0, x1, z0, z1, y].
export function createSplashes(kit, { time, lamps, rect, count = 500, dry = undefined }) {
  const [x0, x1, z0, z1, y] = rect;
  const uniforms = { ...lamps, wetTime: time, origin: { value: V(x0, y, z0) }, extent: { value: new T.Vector2(x1 - x0, z1 - z0) } };
  return sprayMesh(kit, particles(kit, count, 191), uniforms, `
    attribute vec2 corner; attribute vec4 seed; uniform float wetTime; uniform vec3 origin; uniform vec2 extent;
    varying vec3 vColor; varying vec2 vUv; varying float vAge, vSeed;
    ${LIT}
    void main(){
      float t = wetTime * (1.3 + 1.6 * seed.w) + seed.y * 9., nth = mod(floor(t), 61.);
      vAge = fract(t) * 2.6; // a third of the time there, the rest nothing
      vSeed = fract(seed.w * 37.1 + nth * .137);
      vec2 jump = fract(seed.xz + nth * vec2(.618, .414));
      vec3 p = origin + vec3(jump.x * extent.x, 0., jump.y * extent.y);
      vec3 side = normalize(vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]));
      float s = .014 + .04 * vSeed * vSeed;
      vec3 w = p + side * corner.x * s + vec3(0., (corner.y - .12) * s * 1.1, 0.);
      vColor = lampLight(p) * max(0., 1. - vAge) * (.3 + 1.2 * fract(vSeed * 7.3)); vUv = corner;
      float len = 0.;
      __DRY__
      if (hidden || vAge >= 1.) w = vec3(0., -999., 0.);
      gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.);
    }`.replace('__DRY__', dryGLSL(dry)), `
    varying vec3 vColor; varying vec2 vUv; varying float vAge, vSeed;
    void main(){
      // a few specks thrown out and falling back
      float a = 0.;
      for (int j = 0; j < 4; j++) {
        float u = fract(vSeed * (13.1 + float(j) * 7.7)), v = fract(u * 31.7);
        vec2 at = vec2((u - .5) * 1.7 * (.25 + vAge), .12 + (.6 + 1.9 * v) * vAge * (1. - .85 * vAge));
        a += smoothstep(.2, .02, length((vUv - at) * vec2(1., 1.3))) * (.4 + v);
      }
      // and the flat flash of the strike
      a += smoothstep(.35, 0., vAge) * smoothstep(1., .2, length((vUv - vec2(0., .12)) * vec2(1.4, 9.)));
      gl_FragColor = vec4(vColor * a * 1.4, 1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`, 'splashes');
}

export function createSky(kit, { low = 0x34465a, high = 0x060b12, glow = 0x3a2a20 } = {}) {
  const material = kit.own(new T.ShaderMaterial({
    name: 'sky', side: T.BackSide, depthWrite: false,
    uniforms: { low: { value: new T.Color(low) }, high: { value: new T.Color(high) }, glow: { value: new T.Color(glow) } },
    vertexShader: `varying vec3 dir; void main(){ dir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }`,
    fragmentShader: `uniform vec3 low, high, glow; varying vec3 dir; ${NOISE}
      void main(){
        vec3 d = normalize(dir);
        vec2 uv = d.xz / (max(d.y, 0.) + .16);
        float cloud = vnoise(uv * 1.1) * .55 + vnoise(uv * 2.7) * .3 + vnoise(uv * 6.3) * .15;
        vec3 c = mix(low, high, smoothstep(0., .42, d.y));
        c *= .45 + 1.15 * cloud * cloud;
        c += glow * exp(-abs(d.y) * 11.) * (.4 + cloud);
        gl_FragColor = vec4(c, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  const mesh = new T.Mesh(kit.own(new T.SphereGeometry(400, 24, 14)), material);
  mesh.name = 'sky';
  mesh.renderOrder = -10;
  mesh.onBeforeRender = (r, s, camera) => { mesh.position.copy(camera.position); mesh.updateMatrixWorld(); };
  mesh.frustumCulled = false;
  return mesh;
}

// The city across the water: stepped roofs, chimneys, cranes and a few lit panes.
export function createCity(kit, group, { waterY, arcs, seed = 5, pane = 1, haze = false }) {
  const r = rng(seed);
  const near = createBatch(kit);
  if (!kit.materials.far) {
    kit.basic('far', { color: 0x03090c, fog: true });
    kit.basic('farLight', { color: 0xffffff, fog: false });
  }
  // haze: each row back sits in more lit mist than the one before it
  if (haze && !kit.materials.farMid) {
    kit.basic('farMid', { color: 0x101c2c, fog: true });
    kit.basic('farBack', { color: 0x1a2a40, fog: true });
  }
  for (const [cx, cz, length, angle, rows = 3] of arcs) {
    const along = V(Math.cos(angle), 0, -Math.sin(angle)), back = V(-Math.sin(angle), 0, -Math.cos(angle));
    for (let row = 0; row < rows; row++) {
      for (let s = -length / 2; s < length / 2;) {
        const w = 3 + r() * 6, h = 2.5 + r() * 5 + row * 4.2, d = 5;
        const at = V(cx, waterY, cz).addScaledVector(along, s + w / 2).addScaledVector(back, row * 9 + r() * 3);
        const wall = haze ? ['far', 'farMid', 'farBack'][Math.min(row, 2)] : 'far';
        near.add(wall, box(w, h, d), { p: [at.x, at.y + h / 2, at.z], r: [0, angle, 0] });
        if (r() < .7) {
          const roof = cyl(.01, w * .72, 1 + r() * 2, 4);
          roof.rotateY(Math.PI / 4);
          near.add(wall, roof, { p: [at.x, at.y + h + .7, at.z], r: [0, angle, 0], s: [1, 1, .6] });
        }
        if (r() < .4) near.add(wall, box(.6, 2.2, .6), { p: [at.x + w * .25, at.y + h + 1, at.z], r: [0, angle, 0] });
        for (let i = r() * 7 - 3.2; i > 0; i--) {
          const lx = (r() - .5) * (w - 1), ly = .8 + Math.floor(r() * (h / 1.5)) * 1.3;
          const lp = at.clone().addScaledVector(along, lx).addScaledVector(back, -d / 2 - .05);
          const warm = .3 + r() * 1.2;
          near.add('farLight', new T.PlaneGeometry(.19 * pane, .3 * pane), { p: [lp.x, lp.y + ly, lp.z], r: [0, angle, 0], tint: new T.Color(warm, warm * .5, warm * .17) });
        }
        s += w + (r() < .15 ? 3 : .2);
      }
    }
    for (let i = 0; i < 2; i++) {
      const at = V(cx, waterY, cz).addScaledVector(along, (r() - .5) * length).addScaledVector(back, 6);
      const top = 17 + r() * 8;
      for (const off of [-1.6, 1.6]) rod(near, 'far', [at.x + off, waterY, at.z], [at.x, waterY + top, at.z], .22);
      const jib = [at.x + (r() - .5) * 18, waterY + top + 2 + r() * 5, at.z];
      rod(near, 'far', [at.x, waterY + top, at.z], jib, .18);
      rod(near, 'far', [at.x, waterY + top + 3, at.z], jib, .07);
      rod(near, 'far', [at.x, waterY + top, at.z], [at.x, waterY + top + 3, at.z], .12);
      near.add('farLight', box(.2, .2, .2), { p: [at.x, waterY + top + 3.2, at.z], tint: new T.Color(2.5, .12, .05) });
    }
  }
  near.build(group, { shadows: false });
}

export function lantern(kit, batch, group, p, { power = 14, distance = 16, light = true, size = 1 } = {}) {
  const [x, y, z] = p;
  // a storm lantern whose flame sits where the light is; hung ones keep their handle up (parts/stormlamp.js)
  stormLamp(kit, batch, [x, y - .155 * size, z], { unit: .155 * size, hung: y > 1.5 });
  // No halo sprite: it read as an orange disc pasted behind the lamp. The stub keeps callers that tune it working.
  const glow = { material: {}, scale: V(), visible: false };
  const world = V(x, y, z).applyMatrix4(batch.base);
  let point = null;
  if (light) {
    point = new T.PointLight(WARM, power, distance, 2);
    point.position.copy(world).y -= .05;
    group.add(point);
  }
  return { p: [world.x, world.y, world.z], light: point, glow, power: power / 14 };
}

export function createSpotKey({ color = WARM, intensity = 60, distance = 18, angle = 1.15, size = 1024 } = {}) {
  const key = new T.SpotLight(color, intensity, distance, angle, .7, 2);
  key.castShadow = true;
  key.shadow.mapSize.set(size, size);
  key.shadow.camera.near = .2;
  key.shadow.camera.far = distance;
  key.shadow.bias = -.0006;
  key.shadow.normalBias = .03;
  key.shadow.radius = 5;
  return key;
}

// one per renderer, never disposed: disposing one deletes its programs, and the next bake compiles them again
const generators = new WeakMap();
export const prefilter = renderer => generators.get(renderer) ?? generators.set(renderer, new T.PMREMGenerator(renderer)).get(renderer);

// The capture's first draw of each program also builds its pipeline on the card, all inside the one fromScene() call:
// 0.9 to 1.7 s for a set on an M3 Pro. The same draws go first, a few meshes per frame, into a target of the same kind.
async function pipelines(renderer, scene, at) {
  const gl = renderer.getContext(), info = gl.getExtension('WEBGL_debug_renderer_info');
  if (info && /swiftshader|llvmpipe|software/i.test(gl.getParameter(info.UNMASKED_RENDERER_WEBGL))) return;
  const meshes = [], lamps = [];
  const camera = new T.PerspectiveCamera(90, 1, .1, 420), target = new T.WebGLRenderTarget(4, 4, {type:T.HalfFloatType});
  camera.position.copy(at);
  camera.layers.set(30); // only what is named below is drawn; a layer, unlike visible, is not passed on to children
  scene.traverseVisible(o => {
    if (o.isLight) { if (o.layers.mask & 1) { o.layers.enable(30); lamps.push(o); } }
    else if (o.isMesh || o.isPoints || o.isLine || o.isSprite) meshes.push(o);
  });
  let size = 1, spare = 2500; // the wait for the card has one budget a set, as in warmDraw (film.js)
  for (let i = 0; i < meshes.length && !gl.isContextLost();) {
    const began = performance.now(), group = meshes.slice(i, i += size), culled = group.map(o => o.frustumCulled);
    const before = renderer.getRenderTarget();
    for (const o of group) { o.layers.enable(30); o.frustumCulled = false; }
    for (const lamp of lamps) if (lamp.shadow) lamp.shadow.needsUpdate = true;
    renderer.setRenderTarget(target);
    renderer.render(scene, camera);
    renderer.setRenderTarget(before);
    group.forEach((o, k) => { o.layers.disable(30); o.frustumCulled = culled[k]; });
    const asked = performance.now();
    await (spare > 0 ? settled(renderer, spare) : frame());
    spare -= performance.now() - asked;
    const took = performance.now() - began;
    size = took < 24 ? size * 2 : took > 40 ? Math.max(1, size >> 1) : size;
  }
  for (const lamp of lamps) { lamp.layers.disable(30); if (lamp.shadow) lamp.shadow.needsUpdate = true; }
  target.dispose();
}

// Capture the finished set into a PMREM so wet and metal surfaces reflect it.
export async function bakeEnvironment(kit, group, fogColor, at = [0, 1.7, 0]) {
  const scene = new T.Scene();
  scene.background = new T.Color(fogColor);
  scene.add(group);
  steady(scene); // the capture's programs are then the same from set to set
  await upload(kit.renderer, scene);
  await precompile(kit.renderer, scene);
  await pipelines(kit.renderer, scene, V(...at));
  const target = kit.own(prefilter(kit.renderer).fromScene(scene, .02, .1, 420, { position: V(...at), size: 128 }));
  scene.remove(group);
  return target.texture;
}
