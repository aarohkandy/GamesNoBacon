// compress.mjs: ship versions of the head GLBs. The full files in kit/humans/out stay as the masters.
//   node compress.mjs <out-dir> sil mara ...        (meshoptimizer comes from the game's node_modules)
// head_<who>.glb       meshopt-compressed, only the shapes lips and acting drive, sparse deltas
// head_<who>_lite.glb  about 17k triangles, the main shapes only, for anything beyond 2.5 m
// Load with loader.setMeshoptDecoder(MeshoptDecoder).
import { readFileSync, writeFileSync, mkdirSync, unlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url));
const lib = new URL('../../../GamesNoBacon/afterlight/node_modules/meshoptimizer/', import.meta.url);
const { MeshoptEncoder } = await import(new URL('meshopt_encoder.js', lib));
const { MeshoptSimplifier } = await import(new URL('meshopt_simplifier.js', lib));
await Promise.all([MeshoptEncoder.ready, MeshoptSimplifier.ready]);
MeshoptSimplifier.useExperimentalFeatures = true;

const sides = n => [n + 'Left', n + 'Right'];
// every channel in kit/lips/data, plus what moods, blinks and gaze write
const DRIVEN = new Set([...['browDown', 'browOuterUp', 'cheekSquint', 'eyeBlink', 'eyeLookDown', 'eyeLookIn', 'eyeLookOut', 'eyeLookUp',
  'eyeSquint', 'eyeWide', 'mouthFrown', 'mouthLowerDown', 'mouthPress', 'mouthSmile', 'mouthStretch', 'mouthUpperUp', 'noseSneer'].flatMap(sides),
  'browInnerUp', 'cheekPuff', 'jawOpen', 'mouthClose', 'mouthFunnel', 'mouthPucker', 'mouthRollLower', 'mouthRollUpper', 'mouthShrugLower', 'tongueOut']);
const MAIN = new Set([...['mouthSmile', 'mouthFrown', 'mouthStretch', 'browDown', 'browOuterUp', 'eyeBlink', 'eyeWide', 'eyeSquint'].flatMap(sides),
  'jawOpen', 'mouthFunnel', 'mouthPucker', 'mouthShrugLower', 'browInnerUp']);
// triangles kept in the light head
const LITE = { head: 8000, mouth: 700, teeth: 900, tongue: 500, eye_L_mesh: 320, eye_R_mesh: 320, brows: 2600, lashes: 690, scarf: 784 };

// shrink an embedded map to at most `cap` pixels (through a file: a pipe to python can stall)
function shrink(bytes, cap) {
  const file = join(tmpdir(), `shrink-${process.pid}`);
  writeFileSync(file, bytes);
  execFileSync('python3', ['-c', 'import sys\nfrom PIL import Image\nim=Image.open(sys.argv[1])\nf=im.format\ncap=int(sys.argv[2])\nif max(im.size)>cap: im.resize((cap,cap),Image.LANCZOS).save(sys.argv[1],f,quality=92)', file, String(cap)], { stdio: 'ignore', timeout: 60000 });
  const out = readFileSync(file);
  unlinkSync(file);
  return out;
}

const SIZE = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
const TYPE = { 5121: Uint8Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };

function read(path) {
  const file = readFileSync(path), n = file.readUInt32LE(12);
  const json = JSON.parse(file.subarray(20, 20 + n)), bin = file.subarray(28 + n);
  const view = i => { const v = json.bufferViews[i]; return bin.subarray(v.byteOffset ?? 0, (v.byteOffset ?? 0) + v.byteLength); };
  const array = (i, off, type, count) => new type(new Uint8Array(view(i).subarray(off, off + count * type.BYTES_PER_ELEMENT)).buffer);
  const accessor = i => {
    const a = json.accessors[i], type = TYPE[a.componentType], size = SIZE[a.type];
    if (a.bufferView !== undefined && json.bufferViews[a.bufferView].byteStride) {
      if (json.bufferViews[a.bufferView].byteStride !== size * type.BYTES_PER_ELEMENT) throw new Error('interleaved input');
    }
    const out = a.bufferView === undefined ? new type(a.count * size) : array(a.bufferView, a.byteOffset ?? 0, type, a.count * size);
    if (a.sparse) {
      const s = a.sparse;
      const at = array(s.indices.bufferView, s.indices.byteOffset ?? 0, TYPE[s.indices.componentType], s.count);
      const val = array(s.values.bufferView, s.values.byteOffset ?? 0, type, s.count * size);
      for (let k = 0; k < s.count; k++) out.set(val.subarray(k * size, (k + 1) * size), at[k] * size);
    }
    return out;
  };
  return { json, view, accessor };
}

function writer() {
  const chunks = [], views = [], accessors = [];
  let packed = 0, raw = 0;
  const append = bytes => { const at = packed; chunks.push(bytes, new Uint8Array((4 - bytes.length % 4) % 4)); packed += bytes.length + (4 - bytes.length % 4) % 4; return at; };
  const plain = bytes => views.push({ buffer: 0, byteOffset: append(bytes), byteLength: bytes.length }) - 1;
  // one EXT_meshopt_compression view: bytes in buffer 0, the layout they decode to in the fallback buffer 1
  const squeeze = (source, count, stride, mode, filter) => {
    const data = MeshoptEncoder.encodeGltfBuffer(source, count, stride, mode, 0);
    const length = count * stride;
    const view = { buffer: 1, byteOffset: raw, byteLength: length,
      extensions: { EXT_meshopt_compression: { buffer: 0, byteOffset: append(data), byteLength: data.length, byteStride: stride, count, mode, ...(filter && { filter }) } } };
    if (mode === 'ATTRIBUTES') view.byteStride = stride;
    raw += length + (4 - length % 4) % 4;
    return views.push(view) - 1;
  };
  const add = a => accessors.push(a) - 1;
  const floats = (data, type, bits) => {
    const size = SIZE[type], count = data.length / size;
    return MeshoptEncoder.encodeFilterExp(data, count, size * 4, bits, 'Separate');
  };
  return {
    views, accessors, chunks, plain, squeeze, add,
    float(data, type, bits, extra) {
      const size = SIZE[type], count = data.length / size;
      return add({ bufferView: squeeze(floats(data, type, bits), count, size * 4, 'ATTRIBUTES', 'EXPONENTIAL'), componentType: 5126, count, type, ...extra });
    },
    normals(data) {
      const count = data.length / 3, four = new Float32Array(count * 4);
      for (let i = 0; i < count; i++) four.set(data.subarray(i * 3, i * 3 + 3), i * 4);
      return add({ bufferView: squeeze(MeshoptEncoder.encodeFilterOct(four, count, 8, 12), count, 8, 'ATTRIBUTES', 'OCTAHEDRAL'), componentType: 5122, normalized: true, count, type: 'VEC3' });
    },
    bytes(data, type, componentType, normalized) {
      const size = SIZE[type], count = data.length / size, stride = size * data.BYTES_PER_ELEMENT;
      return add({ bufferView: squeeze(new Uint8Array(data.buffer), count, stride, 'ATTRIBUTES'), componentType, count, type, ...(normalized && { normalized }) });
    },
    indices(data, vertices) {
      const out = vertices > 65535 ? Uint32Array.from(data) : Uint16Array.from(data);
      return add({ bufferView: squeeze(new Uint8Array(out.buffer), out.length, out.BYTES_PER_ELEMENT, 'TRIANGLES'), componentType: vertices > 65535 ? 5125 : 5123, count: out.length, type: 'SCALAR' });
    },
    // a morph target that only stores the vertices it moves
    sparse(delta, vertices) {
      const moved = [];
      for (let i = 0; i < vertices; i++) if (Math.abs(delta[i * 3]) > 2e-5 || Math.abs(delta[i * 3 + 1]) > 2e-5 || Math.abs(delta[i * 3 + 2]) > 2e-5) moved.push(i);
      if (!moved.length) moved.push(0);
      const values = new Float32Array(moved.length * 3), min = [0, 0, 0], max = [0, 0, 0];
      moved.forEach((v, k) => { for (let c = 0; c < 3; c++) { const x = delta[v * 3 + c]; values[k * 3 + c] = x; min[c] = Math.min(min[c], x); max[c] = Math.max(max[c], x); } });
      // sparse indices go through the vertex codec, padded to a 4-byte stride
      const wide = Uint32Array.from(moved);
      return add({ componentType: 5126, count: vertices, type: 'VEC3', min, max, sparse: { count: moved.length,
        indices: { bufferView: squeeze(new Uint8Array(wide.buffer), moved.length, 4, 'ATTRIBUTES'), componentType: 5125 },
        values: { bufferView: squeeze(floats(values, 'VEC3', 15), moved.length, 12, 'ATTRIBUTES', 'EXPONENTIAL') } } });
    },
    finish(json, path) {
      json.accessors = accessors; json.bufferViews = views;
      json.buffers = [{ byteLength: packed }, { byteLength: raw, extensions: { EXT_meshopt_compression: { fallback: true } } }];
      for (const key of ['extensionsUsed', 'extensionsRequired']) json[key] = [...new Set([...(json[key] ?? []), 'EXT_meshopt_compression', 'KHR_mesh_quantization'])];
      let text = Buffer.from(JSON.stringify(json));
      text = Buffer.concat([text, Buffer.alloc((4 - text.length % 4) % 4, 32)]);
      const bin = Buffer.concat(chunks), head = Buffer.alloc(12), j = Buffer.alloc(8), b = Buffer.alloc(8);
      head.write('glTF'); head.writeUInt32LE(2, 4); head.writeUInt32LE(28 + text.length + bin.length, 8);
      j.writeUInt32LE(text.length, 0); j.write('JSON', 4); b.writeUInt32LE(bin.length, 0); b.writeUInt32LE(0x004e4942, 4);
      const file = Buffer.concat([head, j, text, b, bin]);
      writeFileSync(path, file);
      return file.length;
    },
  };
}

/** Fewer triangles over a subset of the same vertices, so every shape still applies. */
function simplify(indices, positions, uv, deltas, triangles) {
  if (indices.length <= triangles * 3) return indices;
  const n = positions.length / 3, keep = 2 + 3 * deltas.length, attr = new Float32Array(n * keep);
  for (let i = 0; i < n; i++) {
    attr.set(uv.subarray(i * 2, i * 2 + 2), i * keep);
    deltas.forEach((d, k) => attr.set(d.subarray(i * 3, i * 3 + 3), i * keep + 2 + 3 * k));
  }
  const weights = [.4, .4, ...deltas.flatMap(() => [25, 25, 25])];
  return MeshoptSimplifier.simplifyWithAttributes(indices, positions, 3, attr, keep, weights, null, triangles * 3, .05, [])[0];
}

function pack(path, out, { shapes, lite }) {
  const src = read(path), json = JSON.parse(JSON.stringify(src.json)), w = writer();
  // the export-time hair cards are only a fallback for a missing groom
  const nodes = json.nodes;
  const gone = nodes.findIndex(n => n.name === 'hair' && n.mesh !== undefined);
  if (gone >= 0) { delete nodes[gone].mesh; delete nodes[gone].skin; }
  let triangles = 0;
  json.meshes.forEach((mesh, m) => {
    if (!nodes.some(n => n.mesh === m)) return;
    const names = mesh.extras?.targetNames ?? [];
    const kept = names.map((n, i) => [n, i]).filter(([n]) => shapes.has(n));
    const whole = mesh.primitives.reduce((s, p) => s + src.json.accessors[p.indices].count / 3, 0);
    for (const prim of mesh.primitives) {
      const get = k => src.accessor(prim.attributes[k]);
      const attr = Object.fromEntries(Object.keys(prim.attributes).map(k => [k, get(k)]));
      const count = attr.POSITION.length / 3;
      const deltas = kept.map(([, i]) => src.accessor(prim.targets[i].POSITION));
      let indices = Uint32Array.from(src.accessor(prim.indices));
      if (lite && LITE[mesh.name]) {
        const weigh = ['jawOpen', 'eyeBlinkLeft', 'eyeBlinkRight'].map(n => kept.findIndex(k => k[0] === n)).filter(k => k >= 0).map(k => deltas[k]);
        const share = src.json.accessors[prim.indices].count / 3 / whole;
        indices = simplify(indices, attr.POSITION, attr.TEXCOORD_0, weigh, Math.round(LITE[mesh.name] * share));
      }
      const [remap, unique] = MeshoptEncoder.reorderMesh(indices, true, true); // renumbers `indices` in place
      const move = (data, size) => {
        const to = new data.constructor(unique * size);
        for (let i = 0; i < count; i++) if (remap[i] !== 0xffffffff) to.set(data.subarray(i * size, (i + 1) * size), remap[i] * size);
        return to;
      };
      const made = {};
      for (const [key, data] of Object.entries(attr)) {
        const a = src.json.accessors[prim.attributes[key]], v = move(data, SIZE[a.type]);
        if (key === 'POSITION') {
          const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
          for (let i = 0; i < unique; i++) for (let c = 0; c < 3; c++) { min[c] = Math.min(min[c], v[i * 3 + c]); max[c] = Math.max(max[c], v[i * 3 + c]); }
          made[key] = w.float(v, 'VEC3', 18, { min, max });
        } else if (key === 'NORMAL') made[key] = w.normals(v);
        else if (key === 'WEIGHTS_0') {
          const q = new Uint8Array(v.length);
          for (let i = 0; i < unique; i++) {
            let sum = 0, big = i * 4;
            for (let c = i * 4; c < i * 4 + 4; c++) { q[c] = Math.round(v[c] * 255); sum += q[c]; if (q[c] > q[big]) big = c; }
            q[big] += 255 - sum;
          }
          made[key] = w.bytes(q, 'VEC4', 5121, true);
        } else if (v instanceof Float32Array) made[key] = w.float(v, a.type, 17);
        else made[key] = w.bytes(v, a.type, a.componentType, a.normalized);
      }
      prim.attributes = made;
      prim.indices = w.indices(indices, unique);
      prim.targets = kept.length ? deltas.map(d => ({ POSITION: w.sparse(move(d, 3), unique) })) : undefined;
      triangles += indices.length / 3;
    }
    if (mesh.extras) mesh.extras.targetNames = kept.map(k => k[0]);
    mesh.weights = kept.length ? kept.map(() => 0) : undefined;
  });
  // drop meshes, materials, textures and images nothing uses any more
  const meshIds = [...new Set(nodes.filter(n => n.mesh !== undefined).map(n => n.mesh))].sort((a, b) => a - b);
  for (const n of nodes) if (n.mesh !== undefined) n.mesh = meshIds.indexOf(n.mesh);
  json.meshes = meshIds.map(i => json.meshes[i]);
  for (const skin of json.skins ?? []) if (skin.inverseBindMatrices !== undefined) {
    const data = src.accessor(skin.inverseBindMatrices);
    skin.inverseBindMatrices = w.add({ bufferView: w.plain(new Uint8Array(data.buffer)), componentType: 5126, count: data.length / 16, type: 'MAT4' });
  }
  const mats = [], texs = [], imgs = [];
  const take = (list, i, make) => { let k = list.findIndex(e => e.from === i); if (k < 0) k = list.push({ from: i, to: make() }) - 1; return k; };
  const image = i => take(imgs, i, () => {
    const img = { ...src.json.images[i] };
    let bytes = src.view(img.bufferView);
    // 2K for the face, 1K for the back of the head; the light head has half of each
    const cap = (img.name === 'face_col' ? 2048 : 1024) / (lite ? 2 : 1);
    if (/^(face|head)_/.test(img.name)) bytes = shrink(bytes, cap);
    img.bufferView = w.plain(new Uint8Array(bytes));
    return img;
  });
  const texture = info => { if (info) info.index = take(texs, info.index, () => ({ ...src.json.textures[info.index], source: image(src.json.textures[info.index].source) })); };
  for (const mesh of json.meshes) for (const prim of mesh.primitives) {
    prim.material = take(mats, prim.material, () => {
      const mat = JSON.parse(JSON.stringify(src.json.materials[prim.material]));
      const pbr = mat.pbrMetallicRoughness ?? {};
      for (const info of [pbr.baseColorTexture, pbr.metallicRoughnessTexture, mat.normalTexture, mat.occlusionTexture, mat.emissiveTexture]) texture(info);
      for (const ext of Object.values(mat.extensions ?? {})) for (const [k, v] of Object.entries(ext)) if (k.endsWith('Texture')) texture(v);
      return mat;
    });
  }
  json.materials = mats.map(e => e.to); json.textures = texs.map(e => e.to); json.images = imgs.map(e => e.to);
  const size = w.finish(json, out);
  return { size, triangles };
}

const [dir, ...roles] = process.argv.slice(2);
if (!dir || !roles.length) { console.error('usage: node compress.mjs <out-dir> <who>...'); process.exit(1); }
mkdirSync(dir, { recursive: true });
const src = `${here}../out`;
for (const who of roles) {
  const full = pack(`${src}/head_${who}.glb`, `${dir}/head_${who}.glb`, { shapes: DRIVEN, lite: false });
  const lite = pack(`${src}/head_${who}.glb`, `${dir}/head_${who}_lite.glb`, { shapes: MAIN, lite: true });
  // maps beside the GLB, same names: face 1K, the back of the head 512 (graphics memory)
  execFileSync('python3', ['-c', `
from PIL import Image
for part, size in (('face', 1024), ('head', 512)):
    for kind, ext in (('height', 'png'), ('spec', 'jpg')):
        Image.open('${src}/head_${who}_' + part + '_' + kind + '.' + ext).resize((size, size), Image.LANCZOS).save('${dir}/head_${who}_' + part + '_' + kind + '.' + ext, quality=92, optimize=True)
`], { stdio: 'ignore', timeout: 60000 });
  console.log(who, 'full', (full.size / 1e6).toFixed(2), 'MB', full.triangles, 'tris | lite', (lite.size / 1e6).toFixed(2), 'MB', lite.triangles, 'tris');
}
