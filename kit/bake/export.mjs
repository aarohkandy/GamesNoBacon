// Runs on the render box (bake.py calls it through farm.py shot). Loads one set in headless Chromium and writes
// dump.bin (world-space position, normal, bounce albedo per vertex) + dump.json (meshes, lights, walk box).
//   node export.mjs <game> <set> <outdir>        cwd = the game folder (serves source files)
import { createRequire } from 'node:module';
import { createReadStream, existsSync, mkdirSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join } from 'node:path';

const [game, name, out] = process.argv.slice(2);
const root = process.cwd();
const { chromium } = createRequire(join(process.cwd(), 'package.json'))('playwright');

// What each game calls "load a set": must define build() -> {group, practicals, walk, anchors, background}
const loaders = {
  afterlight: `
    import * as T from 'three';
    import { createSet } from '/src/film/sets/index.js';
    window.build = async name => {
      const renderer = new T.WebGLRenderer();
      return createSet(name, { renderer, quality: 'medium', bake: false }); // never dump a set that already wears a bake
    };`,
  // Parallax: a set is a campaign place (places.js). The scenery as render.js builds it with that place's lamps up.
  // Lamps light the bake by their bounce only (direct stays live); the sky is plain white, so sky.webp is how much
  // of it each surface sees. Only the scenery root is baked: baked.js walks the same tree.
  parallax: `
    import * as T from 'three';
    import { setNight, emergency } from '/tactical/client/night.js';
    import { createScenery } from '/tactical/client/scenery.js';
    import { setLampMask, lamps } from '/tactical/client/blackout-light.js';
    import { MOODS } from '/tactical/client/blackout-moods.js';
    import { PLACES } from '/tactical/client/places.js';
    import { activateMap } from '/tactical/shared/arena.js';
    import { unbakeable } from '/tactical/client/baked.js';
    window.build = async name => {
      const place = PLACES.find(p => p.id === name), city = place.map === 'ridge';
      activateMap(place.map);
      const renderer = new T.WebGLRenderer(), scene = new T.Scene(), camera = new T.PerspectiveCamera();
      camera.position.set(place.spawn.x, 1.55, place.spawn.z);
      setNight(scene, renderer, city);
      const scenery = createScenery(scene, place.map, 'medium');
      scenery.update(0, camera, false);
      setLampMask(place);
      scene.userData.deck?.show(place.id, false);
      for (let i = 1; i < 4; i++) scenery.update(i / 30, camera, false);
      await new Promise(done => setTimeout(done, 8000)); // canvas and image textures, props
      scenery.update(1, camera, false);
      scene.updateMatrixWorld(true);
      const group = scene.getObjectByName('Arena scenery');
      group.traverse(o => { if (o.isMesh && unbakeable(o)) o.visible = false; });
      const mood = MOODS[place.id], linear = c => new T.Color(c).toArray();
      const point = (p, color, intensity) => ({ type: 'PointLight', color, intensity, distance: 0, p, to: null, shadow: true, group: 'lamp' });
      const lights = lamps.filter(l => l.lit).map(l => point([l.x, l.y - .1, l.z], l.color.toArray(), 200 * l.power));
      if (!city) lights.push(...emergency.map(([x, y, z, warm]) => point([x, y - .3, z], linear(warm ? 0xffd3a0 : 0xffc084), 100 * (mood.dim ?? 1))));
      if (mood.key) lights.push(point([mood.key.at[0], mood.key.at[1] - .3, mood.key.at[2]], linear(mood.key.colour), mood.key.power));
      if (mood.spot) lights.push({ type: 'SpotLight', color: linear(mood.spot.colour), intensity: mood.spot.intensity, distance: 0,
        p: mood.spot.at, to: mood.spot.to, angle: mood.spot.angle ?? 1.1, penumbra: mood.spot.penumbra ?? .6, shadow: true, group: 'lamp' });
      lights.push({ type: 'HemisphereLight', color: [1, 1, 1], ground: [.25, .25, .25], intensity: Math.PI, p: [0, 10, 0], to: null });
      const at = [place.spawn, ...place.stops.flatMap(s => [s.at, s.look, ...s.waves.map(w => ({ x: w[1], z: w[2] }))])];
      const xs = at.map(p => p.x), zs = at.map(p => p.z), m = 3;
      return { group, lights, practicals: [], anchors: {}, walk: { floorY: 0, polygon:
        [[Math.min(...xs) - m, Math.min(...zs) - m], [Math.max(...xs) + m, Math.max(...zs) + m]] } };
    };`,
  // Blackwater as storm-scene.js stages it, minus fires, weather and anything that moves or changes.
  // Avenue lamps are the switchable map ("lamp"); everything else is "sky". Keep pendants in step with storm-scene.js.
  crosswind: `
    import * as T from 'three';
    import { setScanQuality, materialsReady } from '/client/materials.js';
    import { buildRainStreet } from '/client/rainstreet.js';
    import { buildSkyline } from '/client/skyline.js';
    import { buildCity } from '/client/city.js';
    import { buildStreetProps } from '/client/streetprops.js';
    import { buildWrecks } from '/client/wrecks.js';
    import { buildRailControls } from '/client/rail-controls.js';
    import { buildLamps } from '/client/lamps.js';
    import { bounds } from '/shared/storm.js';
    window.build = async name => {
      setScanQuality('medium');
      const scene = new T.Scene();
      if (name !== 'blackwater') { // Cape Solis and Frostline: occlusion only, so just what stands still, as render.js builds it
        const { activateMap, bounds } = await import('/shared/arena.js');
        activateMap(name);
        if (name === 'cape') {
          (await import('/client/arena.js')).buildArena(scene, 'medium');
          (await import('/client/scenery.js')).buildScenery(scene, 'medium');
        } else {
          (await import('/client/ridge.js')).buildRidge(scene, 'medium');
          (await import('/client/alpine.js')).buildAlpine(scene, 'medium');
        }
        await materialsReady();
        // painted marks and lettering are cut-out sheets lying on the ground: as solid occluders they print black squares
        scene.traverse(o => { if (o.isMesh && o.material.alphaTest) o.visible = false; });
        const { minX, maxX, minZ, maxZ } = bounds;
        return { group: scene, lights: [], practicals: [], exclude: 'gondola|Cableway|^Change /',
          walk: { floorY: 0, polygon: [[minX, minZ], [maxX, maxZ]] }, anchors: {} };
      }
      for (const make of [buildRainStreet, buildSkyline, buildCity, buildStreetProps, buildWrecks, buildRailControls]) make(scene, 'medium');
      const lamps = buildLamps(scene, 'medium');
      await materialsReady();
      const linear = hex => new T.Color(hex).toArray();
      // Avenue lamps bake their bounce only ("shadow"): storm-scene's pools() already adds them as direct light.
      const point = (x, y, z, hex, power, avenue) => ({ type: 'PointLight', color: linear(hex), intensity: power, distance: 0,
        p: [x, y, z], to: null, shadow: !!avenue, lamp: !!avenue, group: avenue ? 'lamp' : 'sky' });
      const pendants = [
        ...[-17.55, -11.95].flatMap(x => [12.6, 19.1].map(z => [x, 2.72, z, 0xffc98e, 18])),
        ...[18.86, 25.14].flatMap(x => [-17, -11, -5].map(z => [x, 2.72, z, 0xffdfb0, 18])),
        ...[11.95, 17.55].flatMap(x => [8, 11, 14].map(z => [x, 2.86, z, 0xc4d4c0, 11]))];
      const lights = [
        ...pendants.map(p => point(...p)),
        ...lamps.bulbs.map(b => point(b.at.x, b.at.y - .34, b.at.z, 0xffc486, 66 * b.strength * b.scale, b.avenue)),
        { type: 'HemisphereLight', color: linear(0x9db8e6), ground: linear(0x4a4038), intensity: .36, p: [0, 10, 0], to: null },
        { type: 'DirectionalLight', color: linear(0xc8dbff), intensity: 1.15, p: [-20, 50, -38], to: [0, 0, 0], shadow: true, group: 'sky' }];
      const { minX, maxX, minZ, maxZ } = bounds;
      return { group: scene, lights, practicals: [], exclude: 'tram|signal|^Change /',
        walk: { floorY: 0, polygon: [[minX, minZ], [maxX, maxZ]] }, anchors: {} };
    };`,
};
const three = game === 'afterlight' ? ['/assets/vendor/three/three.module.min.js', '/assets/vendor/three/addons/']
  : ['/node_modules/three/build/three.module.js', '/node_modules/three/examples/jsm/'];
const html = `<!doctype html><script type="importmap">{"imports":{"three":"${three[0]}","three/addons/":"${three[1]}"}}</script>
<script type="module">${loaders[game]}</script>`;

const types = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.jpg': 'image/jpeg', '.png': 'image/png' };
const server = createServer((req, res) => {
  const path = decodeURIComponent(req.url.split('?')[0]);
  if (path === '/__bake') return res.writeHead(200, { 'Content-Type': 'text/html' }).end(html);
  let file = join(root, path);
  if (!existsSync(file)) file = join(root, 'public', path); // vite games keep assets there
  if (path.startsWith('/kit/')) file = join(root, '..', path); // the cast every game shares (market, stairs)
  if (!(file.startsWith(root) || file.startsWith(join(root, '..', 'kit'))) || !existsSync(file) || !statSync(file).isFile()) return res.writeHead(404).end();
  res.writeHead(200, { 'Content-Type': types[extname(file)] ?? 'application/octet-stream' });
  createReadStream(file).pipe(res);
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const browser = await chromium.launch({ executablePath: process.env.FARM_CHROME, args: ['--mute-audio', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage();
page.on('pageerror', e => console.error('page error:', e.message));
page.on('console', m => m.type() === 'error' && console.error('console:', m.text()));
page.setDefaultTimeout(300000);
await page.goto(`http://127.0.0.1:${server.address().port}/__bake`);
await page.waitForFunction(() => window.build);

const dump = await page.evaluate(async name => {
  const set = await window.build(name);
  set.group.updateMatrixWorld(true);
  const linear = v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 16;
  const g = canvas.getContext('2d', { willReadFrequently: true });
  const averages = new Map();
  function average(map) { // mean linear colour of a texture: all a bounce needs
    if (!map?.image) return [1, 1, 1];
    if (map.image.data) return [1, 1, 1]; // data textures: not used for colour in these sets
    if (map.image.length || !map.image.width) return [1, 1, 1];
    if (!averages.has(map)) {
      g.clearRect(0, 0, 16, 16);
      g.drawImage(map.image, 0, 0, 16, 16);
      const d = g.getImageData(0, 0, 16, 16).data, sum = [0, 0, 0];
      for (let i = 0; i < d.length; i += 4) for (let k = 0; k < 3; k++) sum[k] += linear(d[i + k] / 255) / 256;
      averages.set(map, sum);
    }
    return averages.get(map);
  }
  // order-sensitive shape check, same as apply.js: a same-count edit must not reuse old lightmap coordinates
  const shapeHash = (a) => { let h = 0; for (let i = 0; i < a.count; i++) h = (Math.imul(h, 31) + Math.round(a.getX(i) * 500) + Math.imul(Math.round(a.getY(i) * 500), 7) + Math.imul(Math.round(a.getZ(i) * 500), 13)) | 0; return h; };
  const chunks = [], meshes = [], lights = [], seen = {};
  const lamps = new Set(set.practicals.map(p => p.light).filter(Boolean));
  const shown = o => { for (; o; o = o.parent) if (!o.visible) return false; return true; };
  const skip = set.exclude && new RegExp(set.exclude, 'i');
  const skipped = o => { for (; o && skip; o = o.parent) if (skip.test(o.name)) return true; return false; };
  set.group.traverse(o => {
    if (o.isLight) {
      if (set.lights || o.userData.live) return; // a lamp the game switches stays out of the bake
      const e = o.matrixWorld.elements;
      const to = o.target ? [o.target.matrixWorld.elements[12], o.target.matrixWorld.elements[13], o.target.matrixWorld.elements[14]] : null;
      lights.push({
        type: o.type, color: o.color.toArray(), ground: o.groundColor?.toArray(), intensity: o.intensity, distance: o.distance,
        decay: o.decay, angle: o.angle, penumbra: o.penumbra, p: [e[12], e[13], e[14]], to, shadow: o.castShadow, lamp: lamps.has(o),
      });
      return;
    }
    // same walk and same test as apply.js, so ids match
    if (!o.isMesh) return;
    const n = seen[o.name] = (seen[o.name] ?? -1) + 1;
    const m = o.material;
    if (o.isInstancedMesh || o.isSkinnedMesh || !m.isMeshStandardMaterial || m.transparent || m.visible === false || !shown(o) || skipped(o)) return;
    const geo = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    const h = shapeHash(geo.attributes.position);
    geo.applyMatrix4(o.matrixWorld);
    const P = geo.attributes.position, N = geo.attributes.normal, C = m.vertexColors ? geo.attributes.color : null;
    const avg = average(m.map), data = new Float32Array(P.count * 9);
    for (let i = 0; i < P.count; i++) {
      data.set([P.getX(i), P.getY(i), P.getZ(i), N.getX(i), N.getY(i), N.getZ(i)], i * 9);
      for (let k = 0; k < 3; k++) {
        const tint = C ? C.getComponent(i, k) : 1;
        data[i * 9 + 6 + k] = Math.min(.9, m.color.toArray()[k] * avg[k] * tint);
      }
    }
    const mean = [0, 1, 2].map(k => { let s = 0; for (let i = 0; i < P.count; i++) s += data[i * 9 + 6 + k]; return +(s / P.count).toFixed(3); });
    meshes.push({ id: `${o.name}#${n}`, count: P.count, h, albedo: mean });
    chunks.push(data);
  });
  const blob = new Blob(chunks);
  const b64 = await new Promise(r => { const f = new FileReader(); f.onload = () => r(f.result.split(',')[1]); f.readAsDataURL(blob); });
  const xs = set.walk?.polygon?.map(p => p[0]), zs = set.walk?.polygon?.map(p => p[1]);
  const anchors = Object.values(set.anchors ?? {}).map(a => a.p);
  return { b64, meshes, lights: set.lights ?? lights, anchors, floor: set.walk?.floorY ?? 0,
    walk: xs ? [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)] : null };
}, name);

mkdirSync(out, { recursive: true });
writeFileSync(join(out, 'dump.bin'), Buffer.from(dump.b64, 'base64'));
delete dump.b64;
writeFileSync(join(out, 'dump.json'), JSON.stringify({ game, set: name, ...dump }));
console.log('albedo ' + name + ': ' + dump.meshes.map(m => `${m.id}=${m.albedo}`).join('  '));
console.log(`export ${name}: ${dump.meshes.length} meshes, ${dump.meshes.reduce((a, m) => a + m.count / 3, 0)} tris, ${dump.lights.length} lights`);
await browser.close();
server.close();
