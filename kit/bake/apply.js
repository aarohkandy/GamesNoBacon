// Path-traced light for a set, baked by kit/bake. One line in sets/index.js, just before `return set`:
//   await applyBake(set, ASSETS + 'bake/' + name + '/', renderer);
// Loads lamp.webp, sky.webp, ao.webp, uv.bin, bake.json; lights the set's standard materials from them (mesh id = name + count),
// swaps the hemisphere fill for a path-traced probe for moving people, and recaptures set.environment.
// Night is baked. set.light('first'|'day') switches the bake off and you get the old live lighting.
// Lamps still dim and flicker (the lamp map follows set.practicals); shadow-casting lights stay fully live.
import * as T from 'three';

const MARK = 2.001; // light.decay that tells the shader "my diffuse is already in the lightmap"
const lum = c => .2126 * c.r + .7152 * c.g + .0722 * c.b;

// three's own light loop, except baked lamps add specular only to lightmapped surfaces
function lightLoop() {
  const restore = (loop, count, test) => chunk => chunk.replace(
    new RegExp(`(for \\( int i = 0; i < ${loop}; i \\+\\+ \\) \\{[\\s\\S]*?)(RE_Direct\\( directLight[^;]*;)`),
    `$1bakeKeep = reflectedLight.directDiffuse;\n$2\n#if !( UNROLLED_LOOP_INDEX < ${count} )\nif ( ${test} ) reflectedLight.directDiffuse = bakeKeep;\n#endif`);
  return 'vec3 bakeKeep;\n' + [
    restore('NUM_POINT_LIGHTS', 'NUM_POINT_LIGHT_SHADOWS', 'bakeOn > .5 && pointLight.decay > 2.0005'),
    restore('NUM_SPOT_LIGHTS', 'NUM_SPOT_LIGHT_SHADOWS', 'bakeOn > .5 && spotLight.decay > 2.0005'),
    restore('NUM_DIR_LIGHTS', 'NUM_DIR_LIGHT_SHADOWS', 'bakeOn > .5'),
  ].reduce((chunk, f) => f(chunk), T.ShaderChunk.lights_fragment_begin);
}

function patch(source, uniforms) {
  const material = source.clone(); // models share materials between sets
  const compile = source.onBeforeCompile, key = source.customProgramCacheKey();
  material.defines = { ...source.defines };
  material.userData = source.userData;
  material.onBeforeCompile = (shader, renderer) => {
    compile.call(material, shader, renderer);
    Object.assign(shader.uniforms, uniforms);
    shader.fragmentShader = 'uniform sampler2D bakeSky, bakeAO;\nuniform float bakeLamp, bakeSkyScale, bakeOn;\nuniform vec3 bakeFill;\n' + shader.fragmentShader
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

async function inflate(response) {
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (bytes[0] !== 0x1f || bytes[1] !== 0x8b) return new Uint16Array(bytes.buffer);
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Uint16Array(await new Response(stream).arrayBuffer());
}

export async function applyBake(set, url, renderer) {
  const get = async file => {
    const r = await fetch(url + file);
    if (!r.ok) throw new Error(url + file + ' ' + r.status);
    return r;
  };
  let bake, packed, lamp, sky, ao;
  try {
    const loader = new T.TextureLoader();
    bake = await (await get('bake.json')).json();
    [packed, lamp, sky, ao] = await Promise.all([get('uv.bin').then(inflate), ...['lamp', 'sky', 'ao'].map(n => loader.loadAsync(url + n + '.webp'))]);
  } catch (error) {
    console.warn('no baked light', error);
    return null; // the set keeps its live lighting
  }
  for (const t of [lamp, sky, ao]) {
    t.colorSpace = T.SRGBColorSpace;
    t.channel = 1;
    t.generateMipmaps = false; // mips would bleed unrelated islands into each other
    t.minFilter = T.LinearFilter;
  }
  const uniforms = { bakeSky: { value: sky }, bakeLamp: { value: bake.scale.lamp }, bakeSkyScale: { value: bake.scale.sky },
    bakeAO: { value: ao }, bakeFill: { value: new T.Vector3(...(bake.config.fill ?? [0, 0, 0])) }, bakeOn: { value: 1 } };

  const wanted = new Map();
  let at = 0;
  for (const m of bake.meshes) {
    wanted.set(m.id, { count: m.count, at });
    at += m.count * 2;
  }
  const seen = {}, materials = new Map(), made = [], swapped = [], used = new Set();
  let missed = 0;
  set.group.updateMatrixWorld(true);
  set.group.traverse(o => {
    if (!o.isMesh) return;
    const n = seen[o.name] = (seen[o.name] ?? -1) + 1;
    const entry = wanted.get(`${o.name}#${n}`);
    if (!entry) return;
    let geometry = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry;
    if (geometry.attributes.position.count !== entry.count) return void missed++;
    if (used.has(geometry)) geometry = geometry.clone();
    used.add(geometry);
    if (geometry !== o.geometry) made.push(geometry);
    const uv = new Uint16Array(entry.count * 2);
    for (let k = 0; k < 2; k++) for (let i = 0, v = 0; i < entry.count; i++) uv[i * 2 + k] = v = (v + packed[entry.at + i * 2 + k]) & 65535;
    geometry.setAttribute('uv1', new T.BufferAttribute(uv, 2, true));
    let material = materials.get(o.material);
    if (!material) {
      material = patch(o.material, uniforms);
      material.lightMap = lamp;
      materials.set(o.material, material);
      made.push(material);
    }
    swapped.push(o);
    o.geometry = geometry;
    o.material = material;
  });
  if (missed || swapped.length !== bake.meshes.length) {
    console.warn(`baked light is stale for ${bake.set}: ${swapped.length}/${bake.meshes.length} meshes match. Re-run kit/bake/bake.py.`);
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
  const flames = set.practicals.filter(p => p.light).map(p => ({ light: p.light, base: p.light.intensity * lum(p.light.color) }));
  const total = flames.reduce((a, f) => a + f.base, 0);

  // Probe for moving people: trilinear in the baked grid, at whatever the camera is looking at.
  const probe = new T.LightProbe();
  probe.name = 'bake probe';
  set.group.add(probe);
  const { min, max, res, sh } = bake.probes;
  const grid = new Float32Array(Uint8Array.from(atob(sh), c => c.charCodeAt(0)).buffer);
  // strength of each part, per set (sets.json "lamp"/"sky"/"people") and adjustable live: set.bake.gain.sky = 2
  const gain = { lamp: bake.config.lamp ?? 1, sky: bake.config.sky ?? 1, people: bake.config.people ?? 1 };
  const ahead = new T.Vector3();
  const cell = [0, 0, 0], frac = [0, 0, 0];
  function fill(point, lampLevel, skyLevel) {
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
        c[i].x += weight * (grid[base + i * 3] * lampLevel + grid[base + 27 + i * 3] * skyLevel);
        c[i].y += weight * (grid[base + i * 3 + 1] * lampLevel + grid[base + 28 + i * 3] * skyLevel);
        c[i].z += weight * (grid[base + i * 3 + 2] * lampLevel + grid[base + 29 + i * 3] * skyLevel);
      }
    }
    c[0].addScaledVector(uniforms.bakeFill.value, gain.people * .15 / .886227); // only a touch on faces: the film keys them
  }

  let on = true;
  const hemiWas = hemis.map(h => h.intensity);
  function night(yes) {
    on = yes;
    uniforms.bakeOn.value = yes ? 1 : 0;
    hemis.forEach((h, i) => { if (yes) { hemiWas[i] = h.intensity; h.intensity = 0; } });
    probe.intensity = yes ? 1 : 0;
  }
  const light = set.light;
  set.light = mode => {
    hemis.forEach((h, i) => { h.intensity = hemiWas[i]; });
    light?.(mode);
    night(!mode || mode === 'night');
  };
  function update(focus) {
    const level = total ? flames.reduce((a, f) => a + f.light.intensity * lum(f.light.color), 0) / total : 1;
    uniforms.bakeLamp.value = bake.scale.lamp * gain.lamp * level;
    uniforms.bakeSkyScale.value = bake.scale.sky * gain.sky;
    if (on) fill(focus, level * gain.lamp, gain.sky);
  }
  const tick = set.update;
  set.update = (t, dt, camera) => {
    tick?.(t, dt, camera);
    camera.getWorldDirection(ahead).multiplyScalar(2).add(camera.position);
    update(ahead);
  };
  night(true);
  update(new T.Vector3((min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2));

  // Reflections and the faces' fill now come from the lit set.
  const scene = new T.Scene();
  scene.background = new T.Color(set.background ?? 0);
  const parent = set.group.parent;
  scene.add(set.group);
  set.hide?.forEach(o => { o.visible = false; });
  const pmrem = new T.PMREMGenerator(renderer);
  const target = pmrem.fromScene(scene, .02, .1, 420, { position: new T.Vector3(...(set.envAt ?? [0, 1.7, 0])), size: 128 });
  pmrem.dispose();
  set.hide?.forEach(o => { o.visible = true; });
  scene.remove(set.group);
  parent?.add(set.group);
  set.environment = target.texture;
  set.envIntensity = (set.envIntensity ?? .2) * (bake.config.env ?? 1);

  const dispose = set.dispose;
  set.dispose = () => {
    [lamp, sky, ao, target, ...made].forEach(x => x.dispose());
    dispose?.();
  };
  set.bake = { uniforms, gain, fill: uniforms.bakeFill.value, night, probe, meshes: swapped.length };
  return set.bake;
}
