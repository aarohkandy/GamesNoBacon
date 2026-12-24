// Path-traced contact shade for a place, baked by kit/bake (occlusion only: bake.json, uv.bin, ao.webp).
// The game keeps all its own light; the bake only takes light away where little arrives. A scene mesh is found
// again as name + count and checked by its shape, so a changed mesh keeps its live light and says STALE BAKE.
// The scene's own materials are patched in place, so no extra shader program is compiled.
import * as T from 'three';

// Its own sampler and uv attribute, because textured materials already use aoMap for their grain. A mesh that
// shares a patched material but was never baked has no bakeUv and reads the white corner of the map.
// shade: how much of the occlusion the indirect light takes, direct: how much the lamps' and key's own diffuse takes
// (a little of it is what sits things on the ground where nearly all light is direct). Both shared by all materials.
const patched = new WeakMap(); // material -> its uniforms, so a rebuilt scene that reuses it is not patched twice
function occlude(material, ao, strength) {
  const known = patched.get(material);
  if (known) { known.bakeAO.value = ao; return; }
  const uniforms = { bakeAO: { value: ao }, bakeShade: strength.shade, bakeDirect: strength.direct };
  patched.set(material, uniforms);
  const compile = material.onBeforeCompile, key = material.customProgramCacheKey();
  material.onBeforeCompile = (shader, renderer) => {
    compile.call(material, shader, renderer);
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = 'attribute vec2 bakeUv;\nvarying vec2 vBakeUv;\n' + shader.vertexShader
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvBakeUv = bakeUv;');
    shader.fragmentShader = 'uniform sampler2D bakeAO;\nuniform float bakeShade, bakeDirect;\nvarying vec2 vBakeUv;\n' + shader.fragmentShader
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>
        float bakeOpen = mix( 1., texture2D( bakeAO, vBakeUv ).r, bakeShade );
        reflectedLight.indirectDiffuse *= bakeOpen;
        reflectedLight.directDiffuse *= mix( 1., texture2D( bakeAO, vBakeUv ).r, bakeDirect );
        #if defined( USE_ENVMAP ) && defined( STANDARD )
          reflectedLight.indirectSpecular *= computeSpecularOcclusion( saturate( dot( geometryNormal, geometryViewDir ) ), bakeOpen, material.roughness );
        #endif`);
  };
  material.customProgramCacheKey = () => key + '|occ';
  material.needsUpdate = true;
}

async function inflate(response) {
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (bytes[0] !== 0x1f || bytes[1] !== 0x8b) return new Uint16Array(bytes.buffer);
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Uint16Array(await new Response(stream).arrayBuffer());
}

// same as export.mjs
const shapeHash = (a) => { let h = 0; for (let i = 0; i < a.count; i++) h = (Math.imul(h, 31) + Math.round(a.getX(i) * 500) + Math.imul(Math.round(a.getY(i) * 500), 7) + Math.imul(Math.round(a.getZ(i) * 500), 13)) | 0; return h; };

// Ask early: the files arrive while the place is built. url ends with a slash.
export async function loadBake(url) {
  const get = async file => {
    const r = await fetch(url + file);
    if (!r.ok) throw new Error(url + file + ' ' + r.status);
    return r;
  };
  try {
    const [bake, packed, ao] = await Promise.all([get('bake.json').then(r => r.json()), get('uv.bin').then(inflate),
      new T.TextureLoader().loadAsync(url + 'ao.webp')]);
    return { bake, packed, ao };
  } catch (error) {
    console.warn('no baked light', error);
    return null;
  }
}

// After the materials are ready and before anything is compiled.
export async function applyBake(scene, files, shade, direct) {
  const loaded = await files;
  if (!loaded) return; // the place keeps its live lighting
  const { bake, packed, ao } = loaded;
  ao.colorSpace = T.SRGBColorSpace;
  ao.channel = 1;
  ao.generateMipmaps = false; // mips would bleed unrelated islands into each other
  ao.minFilter = T.LinearFilter;

  const wanted = new Map();
  let at = 0;
  for (const m of bake.meshes) {
    wanted.set(m.id, { id: m.id, count: m.count, h: m.h, at });
    at += m.count * 2;
  }
  const seen = {}, stale = [], matched = [];
  scene.updateMatrixWorld(true);
  scene.traverse(o => {
    if (!o.isMesh) return;
    const n = seen[o.name] = (seen[o.name] ?? -1) + 1;
    const entry = wanted.get(`${o.name}#${n}`);
    if (!entry) return;
    const geometry = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry;
    const P = geometry.attributes.position;
    if (P.count !== entry.count || (entry.h !== undefined && shapeHash(P) !== entry.h)) return void stale.push(`${o.name}#${n}`);
    matched.push([o, geometry, entry]);
  });
  // Occlusion adds no light, so a partial match is safe.
  if (stale.length || matched.length !== bake.meshes.length) {
    const found = new Set([...stale, ...matched.map(([, , e]) => e.id)]);
    const gone = bake.meshes.map(m => m.id).filter(id => !found.has(id));
    console.error(`STALE BAKE ${bake.game}/${bake.set}: ${matched.length}/${bake.meshes.length} meshes match, `
      + `the rest keep live light. Re-run kit/bake/bake.py. changed: ${stale.join(', ') || 'none'}; gone: ${gone.join(', ') || 'none'}`);
  }
  const strength = { shade: { value: shade }, direct: { value: direct } };
  const used = new Set();
  for (let [o, geometry, entry] of matched) {
    if (used.has(geometry)) geometry = geometry.clone();
    used.add(geometry);
    const uv = new Uint16Array(entry.count * 2);
    for (let k = 0; k < 2; k++) for (let i = 0, v = 0; i < entry.count; i++) uv[i * 2 + k] = v = (v + packed[entry.at + i * 2 + k]) & 65535;
    geometry.setAttribute('bakeUv', new T.BufferAttribute(uv, 2, true));
    o.geometry = geometry;
    occlude(o.material, ao, strength);
  }
  // The scene's other lit materials take the same patch and read white: materials that shared a shader program still do.
  scene.traverse(o => { for (const m of [o.material].flat()) if (m?.isMeshStandardMaterial) occlude(m, ao, strength); });
}
