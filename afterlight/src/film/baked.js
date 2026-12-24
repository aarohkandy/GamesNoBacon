// Path-traced light for a set, baked by kit/bake. One line in sets/index.js, just before `return set`:
//   await applyBake(set, ASSETS + 'bake/' + name + '/', renderer);
// Loads lamp.webp, sky.webp, ao.webp, uv.bin, bake.json; lights the set's standard materials from them (mesh id = name + count),
// swaps the hemisphere fill for a path-traced probe for moving people, and recaptures set.environment.
// Night is baked. set.light('first'|'day') switches the bake off and you get the old live lighting.
// Lamp colour and brightness follow set.practicals (dim, flicker, retune: no rebake); shadow lights stay live.
import * as T from 'three';
import { precompile, prefilter, slice } from './sets/lib.js';
import { nextFrame } from './ready.js';
import { steady } from './stand-ins.js';

// Which places wear their bake: only those a blind judge found better with it. false = no maps in assets/bake.
export const BAKED = {
  quay: false, lane: false, kitchen: true, stairs: false, deck: false, wheelhouse: false, memory: false,
  sump: false, office: false, vault: true, ward: false, heights: false, tower: false, market: false,
};

const MARK = 2.001; // light.decay that tells the shader "my diffuse is already in the lightmap"

// three's own light loop, except baked lamps add specular only to lightmapped surfaces. The point lamps come either
// written out one by one (three) or, after film/lamp-loop.js, as shadow lamps written out and one loop for the rest.
export function lightLoop(source = T.ShaderChunk.lights_fragment_begin) {
  // a miss would light the baked lamps twice and say nothing
  const must = (chunk, pattern, text) => {
    const out = chunk.replace(pattern, text);
    if (out === chunk) throw new Error('bake: a light loop of three is not where it was: ' + pattern.source);
    return out;
  };
  const restore = (from, loop, after) => chunk => must(chunk,
    new RegExp(`(for \\( int i = ${from}; i < ${loop}; i \\+\\+ \\) \\{[\\s\\S]*?)(RE_Direct\\( directLight[^;]*;)`),
    `$1bakeKeep = reflectedLight.directDiffuse;\n$2\n${after}`);
  const written = (count, test) => `#if !( UNROLLED_LOOP_INDEX < ${count} )\nif ( ${test} ) reflectedLight.directDiffuse = bakeKeep;\n#endif`;
  const lamps = 'bakeOn > .5 && pointLight.decay > 2.0005';
  return 'vec3 bakeKeep;\n' + [
    source.includes('int i = NUM_POINT_LIGHT_SHADOWS;')
      ? restore('NUM_POINT_LIGHT_SHADOWS', 'NUM_POINT_LIGHTS', `if ( ${lamps} ) reflectedLight.directDiffuse = bakeKeep;`)
      : restore('0', 'NUM_POINT_LIGHTS', written('NUM_POINT_LIGHT_SHADOWS', lamps)),
    restore('0', 'NUM_SPOT_LIGHTS', written('NUM_SPOT_LIGHT_SHADOWS', 'bakeOn > .5 && spotLight.decay > 2.0005')),
    restore('0', 'NUM_DIR_LIGHTS', written('NUM_DIR_LIGHT_SHADOWS', 'bakeOn > .5')),
  ].reduce((chunk, f) => f(chunk), source);
}

// A copy of a material (models share them between sets) that still follows the game's colour changes:
// Crosswind blacks out lamp glass by editing the colour of the material it built.
function copy(source) {
  const material = source.clone();
  material.color = source.color;
  if (source.emissive) material.emissive = source.emissive;
  return material;
}

function patch(source, uniforms) {
  const material = copy(source);
  const compile = source.onBeforeCompile, key = source.customProgramCacheKey();
  material.defines = { ...source.defines };
  material.userData = source.userData;
  material.onBeforeCompile = (shader, renderer) => {
    compile.call(material, shader, renderer);
    Object.assign(shader.uniforms, uniforms);
    shader.fragmentShader = 'uniform sampler2D bakeSky, bakeAO;\nuniform float bakeSkyScale, bakeOn;\nuniform vec3 bakeLamp, bakeFill;\n' + shader.fragmentShader
      .replace('#include <lights_fragment_begin>', lightLoop())
      .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
        if ( bakeOn > .5 ) {
          irradiance = texture2D( lightMap, vLightMapUv ).rgb * bakeLamp + texture2D( bakeSky, vLightMapUv ).rgb * bakeSkyScale
            + bakeFill * texture2D( bakeAO, vLightMapUv ).r;
          iblIrradiance = vec3( 0. );
        } else irradiance -= lightMapIrradiance;`);
  };
  material.customProgramCacheKey = () => key + '|bake';
  return material;
}

// same as export.mjs
const shapeHash = (a) => { let h = 0; for (let i = 0; i < a.count; i++) h = (Math.imul(h, 31) + Math.round(a.getX(i) * 500) + Math.imul(Math.round(a.getY(i) * 500), 7) + Math.imul(Math.round(a.getZ(i) * 500), 13)) | 0; return h; };

// Wet ground keeps its live light and reflections; the bake only shades it (multiplies, never adds).
// config.shadeOnly: regex of material or mesh names, config.shade: how much of the baked occlusion to apply.
function shadeOnly(source, uniforms) {
  const material = copy(source);
  const compile = source.onBeforeCompile, key = source.customProgramCacheKey();
  material.defines = { ...source.defines };
  material.userData = source.userData;
  material.onBeforeCompile = (shader, renderer) => {
    compile.call(material, shader, renderer);
    Object.assign(shader.uniforms, uniforms);
    shader.fragmentShader = 'uniform sampler2D bakeAO;\nuniform float bakeShade, bakeOn;\nuniform vec3 bakeAmbient;\n' + shader.fragmentShader
      .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
        irradiance -= lightMapIrradiance;
        if ( bakeOn > .5 ) irradiance = ( irradiance + bakeAmbient ) * mix( 1., texture2D( bakeAO, vLightMapUv ).r, bakeShade );`);
  };
  material.customProgramCacheKey = () => key + '|shade';
  return material;
}

// config.aoOnly: keep all of the game's light and only occlude its indirect part. For sets whose live lighting already
// carries the mood (Crosswind): one small map, no per-frame work. Its own sampler and uv attribute, because textured
// materials already use aoMap for their grain. A mesh that shares a patched material but was never baked has no bakeUv
// and reads the white corner of the map. set.inPlace (a scene that is the only user of its materials) patches the
// material itself, so no extra shader program is compiled; otherwise a copy is patched.
const patched = new WeakMap(); // material -> its uniforms, so a rebuilt scene that reuses it is not patched twice
function occlude(material, ao, strength) {
  const known = patched.get(material);
  if (known) { known.bakeAO.value = ao; known.bakeShade.value = strength; return; }
  const uniforms = { bakeAO: { value: ao }, bakeShade: { value: strength } };
  patched.set(material, uniforms);
  const compile = material.onBeforeCompile, key = material.customProgramCacheKey();
  material.onBeforeCompile = (shader, renderer) => {
    compile.call(material, shader, renderer);
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = 'attribute vec2 bakeUv;\nvarying vec2 vBakeUv;\n' + shader.vertexShader
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvBakeUv = bakeUv;');
    shader.fragmentShader = 'uniform sampler2D bakeAO;\nuniform float bakeShade;\nvarying vec2 vBakeUv;\n' + shader.fragmentShader
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>
        float bakeOpen = mix( 1., texture2D( bakeAO, vBakeUv ).r, bakeShade );
        reflectedLight.indirectDiffuse *= bakeOpen;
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

// The files can be asked for early, while the set is still being built: pass the promise on to applyBake.
export async function loadBake(url) {
  const get = async file => {
    const r = await fetch(url + file);
    if (!r.ok) throw new Error(url + file + ' ' + r.status);
    return r;
  };
  try {
    const loader = new T.TextureLoader();
    const bake = await (await get('bake.json')).json();
    const names = bake.config.aoOnly ? ['ao'] : ['ao', 'lamp', 'sky'];
    const [packed, ao, lamp, sky] = await Promise.all([get('uv.bin').then(inflate), ...names.map(n => loader.loadAsync(url + n + '.webp'))]);
    return { bake, packed, ao, lamp, sky };
  } catch (error) {
    console.warn('no baked light', error);
    return null;
  }
}

export async function applyBake(set, url, renderer, files) {
  if (!BAKED[url.split('/').filter(Boolean).pop()]) return null;
  const loaded = await (files ?? loadBake(url));
  if (!loaded) return null; // the set keeps its live lighting
  const { bake, packed, ao, lamp, sky } = loaded;
  const maps = [ao, lamp, sky].filter(Boolean);
  for (const t of maps) {
    t.colorSpace = T.SRGBColorSpace;
    t.channel = 1;
    t.generateMipmaps = false; // mips would bleed unrelated islands into each other
    t.minFilter = T.LinearFilter;
  }
  const uniforms = bake.config.aoOnly ? null : { bakeSky: { value: sky }, bakeLamp: { value: new T.Vector3() }, bakeSkyScale: { value: bake.scale.sky },
    bakeAO: { value: ao }, bakeShade: { value: bake.config.shade ?? .5 }, bakeAmbient: { value: new T.Color(0) }, bakeFill: { value: new T.Vector3(...(bake.config.fill ?? [0, 0, 0])) }, bakeOn: { value: 1 } };

  const wanted = new Map();
  let at = 0;
  for (const m of bake.meshes) {
    wanted.set(m.id, { count: m.count, h: m.h, at });
    at += m.count * 2;
  }
  const seen = {}, materials = new Map(), made = [], swapped = [], used = new Set();
  const shade = bake.config.shadeOnly && new RegExp(bake.config.shadeOnly);
  const stale = [], matched = [];
  set.group.updateMatrixWorld(true);
  set.group.traverse(o => {
    if (!o.isMesh) return;
    const n = seen[o.name] = (seen[o.name] ?? -1) + 1;
    const entry = wanted.get(`${o.name}#${n}`);
    if (!entry) return;
    let geometry = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry;
    const P = geometry.attributes.position;
    if (P.count !== entry.count || (entry.h !== undefined && shapeHash(P) !== entry.h)) return void stale.push(`${o.name}#${n}`);
    matched.push([o, geometry, entry]);
  });
  // A set half from old maps and half live looks wrong, so a changed set stays wholly live until it is re-baked.
  // Occlusion alone (aoOnly) adds no light, so there a partial match is safe.
  // A few odd meshes (a sign redrawn, a prop moved since) keep live light; more than that and the whole set does.
  if (stale.length || matched.length !== bake.meshes.length) {
    console.warn(`baked light is stale for ${bake.set}: ${matched.length}/${bake.meshes.length} meshes match. Re-run kit/bake/bake.py. ${stale.join(', ')}`);
    if (!bake.config.aoOnly && matched.length < .85 * bake.meshes.length) return null;
  }
  // one 2048 map a frame: left to the recapture, all of them went to the card inside one render (200 ms)
  for (const t of maps) { renderer.initTexture?.(t); await nextFrame(); }
  for (let [o, geometry, entry] of matched) {
    await slice();
    if (used.has(geometry)) geometry = geometry.clone();
    used.add(geometry);
    if (geometry !== o.geometry) made.push(geometry);
    const uv = new Uint16Array(entry.count * 2);
    for (let k = 0; k < 2; k++) for (let i = 0, v = 0; i < entry.count; i++) uv[i * 2 + k] = v = (v + packed[entry.at + i * 2 + k]) & 65535;
    geometry.setAttribute(bake.config.aoOnly ? 'bakeUv' : 'uv1', new T.BufferAttribute(uv, 2, true));
    let material = materials.get(o.material);
    if (!material && bake.config.aoOnly) {
      material = o.material;
      if (!set.inPlace) {
        material = copy(o.material);
        material.onBeforeCompile = o.material.onBeforeCompile;
        material.customProgramCacheKey = o.material.customProgramCacheKey;
        material.defines = { ...o.material.defines };
        material.userData = o.material.userData;
        made.push(material);
      }
      occlude(material, ao, bake.config.shade ?? .9);
      materials.set(o.material, material);
    } else if (!material) {
      const ground = shade && (shade.test(o.material.name) || shade.test(o.name));
      (material = (ground ? shadeOnly : patch)(o.material, uniforms)).lightMap = lamp;
      materials.set(o.material, material);
      made.push(material);
    }
    swapped.push(o);
    o.geometry = geometry;
    o.material = material;
  }

  if (bake.config.aoOnly) {
    // The scene's other lit materials take the same patch and read white: materials that shared a shader program still do.
    if (set.inPlace) set.group.traverse(o => { for (const m of [o.material].flat()) if (m?.isMeshStandardMaterial) occlude(m, ao, bake.config.shade ?? .9); });
    const release = set.dispose;
    set.dispose = () => { [ao, ...made].forEach(x => x.dispose()); release?.(); };
    return (set.bake = { meshes: swapped.length });
  }

  // Which live lights the map already holds, and what the lamps were worth when it was baked.
  const hemis = [], fills = [];
  const here = new T.Vector3();
  set.group.traverse(o => {
    if (o.isHemisphereLight) return void hemis.push(o);
    if (o.isDirectionalLight) fills.push([o, o.intensity]);
    if (!(o.isPointLight || o.isSpotLight) || o.castShadow) return;
    o.getWorldPosition(here);
    if (bake.lights.some(p => here.distanceToSquared(new T.Vector3(...p)) < 1e-4)) o.decay = MARK;
  });
  // The lamp map is colourless: tint it with the lamps' colour and power as they are now (flicker, lamps out, retunes).
  const flames = set.practicals.map(p => p.light).filter(l => l && !l.userData.live);
  const tint = new T.Vector3();
  function lampLight() {
    // no live lamps handed in (Crosswind): as baked, scaled by gain.lamp alone (0 is the blackout)
    if (!flames.length || !bake.ref.power) return tint.fromArray(bake.ref.color).multiplyScalar(gain.lamp);
    tint.set(0, 0, 0);
    for (const { color: c, intensity: i } of flames) tint.set(tint.x + c.r * i, tint.y + c.g * i, tint.z + c.b * i);
    return tint.multiplyScalar(gain.lamp / bake.ref.power);
  }

  // Live lamps that stand in for baked ones (Crosswind's two nearest): no second helping of diffuse.
  for (const l of set.muted ?? []) l.decay = MARK;

  // Probe for moving people: trilinear in the baked grid, at whatever the camera is looking at.
  const probe = new T.LightProbe();
  probe.name = 'bake probe';
  if (bake.probes) set.group.add(probe); // else the game lights people itself
  const { min, max, res, sh } = bake.probes ?? { min: [0, 0, 0], max: [1, 1, 1], res: [2, 2, 2], sh: '' };
  const grid = new Float32Array(Uint8Array.from(atob(sh), c => c.charCodeAt(0)).buffer);
  // strength of each part, per set (sets.json "lamp"/"sky"/"people") and adjustable live: set.bake.gain.sky = 2
  const gain = { lamp: bake.config.lamp ?? 1, sky: bake.config.sky ?? 1, people: bake.config.people ?? 1 };
  const ahead = new T.Vector3();
  const cell = [0, 0, 0], frac = [0, 0, 0];
  function fill(point, lamp, skyLevel) {
    for (let k = 0; k < 3; k++) {
      const s = Math.min(res[k] - 1.001, Math.max(0, (point.getComponent(k) - min[k]) / (max[k] - min[k] || 1) * (res[k] - 1)));
      cell[k] = Math.floor(s);
      frac[k] = s - cell[k];
    }
    const c = probe.sh.coefficients;
    for (const v of c) v.set(0, 0, 0);
    for (let corner = 0; corner < 8; corner++) {
      let weight = gain.people, index = [0, 0, 0];
      for (let k = 0; k < 3; k++) {
        const up = corner >> k & 1;
        index[k] = cell[k] + up;
        weight *= up ? frac[k] : 1 - frac[k];
      }
      // layout: [y][z][x][group][coefficient][rgb]
      const base = ((index[1] * res[2] + index[2]) * res[0] + index[0]) * 54;
      for (let i = 0; i < 9; i++) {
        c[i].x += weight * (grid[base + i * 3] * lamp.x + grid[base + 27 + i * 3] * skyLevel);
        c[i].y += weight * (grid[base + i * 3 + 1] * lamp.y + grid[base + 28 + i * 3] * skyLevel);
        c[i].z += weight * (grid[base + i * 3 + 2] * lamp.z + grid[base + 29 + i * 3] * skyLevel);
      }
    }
    c[0].addScaledVector(uniforms.bakeFill.value, gain.people * .15 / .886227); // only a touch on faces: the film keys them
  }

  let on = true;
  const hemiWas = hemis.map(h => h.intensity);
  // wet ground faces up, so the hemisphere it loses at night is just its sky colour
  // Without probes the hemisphere stays live, so there is nothing to give back.
  if (bake.probes) for (const h of hemis) uniforms.bakeAmbient.value.add(h.color.clone().multiplyScalar(h.intensity));
  function night(yes) {
    on = yes;
    uniforms.bakeOn.value = yes ? 1 : 0;
    hemis.forEach((h, i) => { if (yes && bake.probes) { hemiWas[i] = h.intensity; h.intensity = 0; } });
    probe.intensity = yes ? 1 : 0;
  }
  const light = set.light;
  set.light = mode => {
    hemis.forEach((h, i) => { h.intensity = hemiWas[i]; });
    light?.(mode);
    night(!mode || mode === 'night');
  };
  function update(focus) {
    const lamp = lampLight();
    uniforms.bakeLamp.value.copy(lamp).multiplyScalar(bake.scale.lamp);
    uniforms.bakeSkyScale.value = bake.scale.sky * gain.sky;
    if (on && bake.probes) fill(focus, lamp, gain.sky);
  }
  const tick = set.update;
  set.update = (t, dt, camera) => {
    tick?.(t, dt, camera);
    camera.getWorldDirection(ahead).multiplyScalar(2).add(camera.position);
    update(ahead);
  };
  night(true);
  update(new T.Vector3((min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2));

  const dispose = set.dispose;
  set.dispose = () => {
    [...maps, ...made].forEach(x => x.dispose());
    dispose?.();
  };
  set.bake = { uniforms, gain, fill: uniforms.bakeFill.value, night, probe, meshes: swapped.length };
  if (!bake.probes || bake.config.keepEnv) return set.bake;

  // Reflections and the faces' fill now come from the lit set.
  const scene = new T.Scene();
  scene.background = new T.Color(set.background ?? 0);
  const parent = set.group.parent;
  scene.add(set.group);
  set.hide?.forEach(o => { o.visible = false; });
  steady(scene);
  await precompile(renderer, scene);
  const target = prefilter(renderer).fromScene(scene, .02, .1, 420, { position: new T.Vector3(...(set.envAt ?? [0, 1.7, 0])), size: 128 });
  set.hide?.forEach(o => { o.visible = true; });
  scene.remove(set.group);
  parent?.add(set.group);
  set.environment = target.texture;
  set.envIntensity = (set.envIntensity ?? .2) * (bake.config.env ?? 1);

  const release = set.dispose;
  set.dispose = () => { target.dispose(); release(); };
  return set.bake;
}
