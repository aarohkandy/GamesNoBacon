// Before/after stills and frame time for a baked set, through the film's own lens, with a person standing in it.
//   node view.mjs afterlight <set> <outdir> [--perf] [--before]      (cwd = the game folder; serves source files, no build)
// Stills: <outdir>/<set>-<shot>-{before,after}.jpg. --perf prints GPU frame time at 1440x810, before and after.
import { createRequire } from 'node:module';
import { createReadStream, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const [game, name, out] = process.argv.slice(2);
const perf = process.argv.includes('--perf');
const opt = key => { const i = process.argv.indexOf(key); return i < 0 ? null : process.argv[i + 1]; };
// --tune '[{"fill":[1,1,2]},{...}]': one "after" set of stills per run-time override, tagged t0, t1...
const tune = JSON.parse(opt('--tune') ?? 'null');
let override = null;
const root = process.cwd();
const { chromium } = createRequire(join(root, 'package.json'))('playwright');
const views = JSON.parse(readFileSync(join(here, 'views.json')))[game]?.[name] ?? null; // null: cameras from the set's anchors

const html = `<!doctype html><body style="margin:0;background:#000">
<script type="importmap">{"imports":{"three":"/assets/vendor/three/three.module.min.js","three/addons/":"/assets/vendor/three/addons/"}}</script>
<script type="module">
import * as T from 'three';
import { createSet } from '/src/film/sets/index.js';
import { createLens } from '/src/film/kit/lens.js';
import { createActor } from '/src/film/cast.js';
import { applyBake } from '/__kit/apply.js';

window.run = async (name, views, baked, perf) => {
  const renderer = new T.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
  renderer.autoClear = false;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  const [width, height] = perf ? [1192, 670] : [1280, 720]; // the film caps medium at 800k pixels
  renderer.setSize(width, height, false);
  renderer.domElement.style.width = '100vw';
  document.body.append(renderer.domElement);
  const lens = createLens(renderer, { tonemap: 'aces', grade: { saturation: .9 }, ao: { intensity: 1, radius: .5 },
    bloom: { strength: .08, threshold: 1.1 }, grain: .035, vignette: .34 });
  lens.setQuality('medium');
  const set = await createSet(name, { renderer, quality: 'medium' });
  if (baked) await applyBake(set, '/__bake/', renderer);
  const scene = new T.Scene();
  scene.background = set.background ?? new T.Color(0x04090c);
  scene.fog = set.fog ?? null;
  scene.environment = set.environment ?? null;
  scene.environmentIntensity = set.envIntensity ?? .2;
  scene.add(set.group);
  const people = [];
  if (!views) { // a person on the first mark: a three-quarter view, a wide, and one from behind
    const at = Object.keys(set.anchors)[0], a = set.anchors[at];
    const f = [Math.sin(a.yaw ?? 0), Math.cos(a.yaw ?? 0)];
    const rel = (ahead, side, up) => [a.p[0] + f[0] * ahead + f[1] * side, a.p[1] + up, a.p[2] + f[1] * ahead - f[0] * side];
    views = { cast: [], shots: { // no people until the new heads land
      near: { from: rel(2.2, 1.4, 1.6), to: rel(0, 0, 1.15), fov: 40 },
      wide: { from: rel(3.5, -3, 2.6), to: rel(-.5, 0, .8), fov: 55 },
      behind: { from: rel(-3, 1.2, 2), to: rel(2, -.3, 1), fov: 55 } } };
  }
  for (const { who, at } of views.cast ?? []) {
    const actor = await createActor(who);
    const a = set.anchors[at];
    actor.place(new T.Vector3(...a.p), a.yaw);
    scene.add(actor.root);
    people.push(actor);
  }
  const camera = new T.PerspectiveCamera(35, width / height, .08, 600);
  const spot = (color, shadow) => {
    const light = new T.SpotLight(color, 0, 12, .75, .8, 2);
    light.castShadow = shadow;
    light.shadow.mapSize.set(1024, 1024);
    light.shadow.bias = -.0004;
    light.shadow.normalBias = .02;
    scene.add(light, light.target);
    return light;
  };
  const key = spot(0xffb775, true), rim = spot(0x8db6dd, false);
  renderer.toneMappingExposure = set.exposure ?? 1;
  const shots = [], times = [];
  for (const [label, view] of Object.entries(views.shots)) {
    camera.position.set(...view.from);
    camera.lookAt(new T.Vector3(...view.to));
    camera.fov = view.fov;
    camera.updateProjectionMatrix();
    key.intensity = rim.intensity = 0;
    if (view.face && people.length) { // the film's close-up rig, the same before and after
      const who = people[0], head = who.head(new T.Vector3());
      const face = new T.Vector3(Math.sin(who.root.rotation.y), 0, Math.cos(who.root.rotation.y));
      const side = new T.Vector3(face.z, 0, -face.x);
      key.position.copy(head).addScaledVector(face, .9).addScaledVector(side, -1.05).add(new T.Vector3(0, .55, 0));
      key.target.position.copy(head).y -= .15;
      key.intensity = 5;
      rim.position.copy(head).addScaledVector(face, -1).addScaledVector(side, -.55).add(new T.Vector3(0, .65, 0));
      rim.target.position.copy(head).y -= .2;
      rim.intensity = 13;
    }
    let time = 3;
    const frame = () => {
      time += 1 / 60;
      for (const a of people) a.update(1 / 60, { look: camera.position, mouth: 0, mood: 'rain' });
      set.update(time, 1 / 60, camera);
      lens.render(scene, camera, null, null, 1 / 60);
    };
    for (let i = 0; i < 12; i++) { frame(); await new Promise(requestAnimationFrame); }
    if (perf) {
      const gl = renderer.getContext(), pixel = new Uint8Array(4), run = [];
      for (let i = 0; i < 200; i++) {
        const t = performance.now();
        frame();
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel); // wait for the GPU
        run.push(performance.now() - t);
        await new Promise(requestAnimationFrame);
      }
      run.sort((a, b) => a - b);
      times.push([label, run[100], run[190]]);
    } else {
      frame();
      shots.push([label, renderer.domElement.toDataURL('image/jpeg', .93)]);
    }
  }
  return { shots, times, meshes: set.bake?.meshes ?? 0 };
};
</script>`;

const types = { '.js': 'text/javascript', '.json': 'application/json', '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp' };
const server = createServer((req, res) => {
  const path = decodeURIComponent(req.url.split('?')[0]);
  if (path === '/__view') return res.writeHead(200, { 'Content-Type': 'text/html' }).end(html);
  if (override && path === '/__bake/bake.json') {
    const bake = JSON.parse(readFileSync(join(here, 'maps', game, name, 'bake.json')));
    Object.assign(bake.config, override);
    return res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(bake));
  }
  const file = path === '/__kit/apply.js' ? join(here, 'apply.js')
    : path.startsWith('/__bake/') ? join(here, 'maps', game, name, path.slice(8)) : join(root, path);
  if (!existsSync(file) || !statSync(file).isFile()) return res.writeHead(404).end();
  res.writeHead(200, { 'Content-Type': types[extname(file)] ?? 'application/octet-stream' });
  createReadStream(file).pipe(res);
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const browser = await chromium.launch({
  channel: process.platform === 'darwin' ? 'chrome' : undefined,
  executablePath: process.env.FARM_CHROME,
  args: ['--mute-audio', '--disable-frame-rate-limit', '--disable-gpu-vsync', ...(process.platform === 'darwin' ? ['--use-angle=metal', '--enable-gpu'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'])],
});
mkdirSync(out, { recursive: true });
const runs = process.argv.includes('--before') ? [['before', false]] : [['before', false], ['after', true]];
for (const [tag, baked, change] of tune ? tune.map((t, i) => ['t' + i, true, t]) : runs) {
  override = change;
  const page = await browser.newPage({ viewport: perf ? { width: 1440, height: 810 } : { width: 1280, height: 720 } });
  page.on('pageerror', e => console.error('page error:', e.message));
  page.on('console', m => ['error', 'warning'].includes(m.type()) && console.error('console:', m.text().slice(0, 400)));
  page.setDefaultTimeout(450000);
  await page.goto(`http://127.0.0.1:${server.address().port}/__view`);
  await page.waitForFunction(() => window.run);
  const r = await page.evaluate(a => window.run(...a), [name, views, baked, perf]);
  for (const [label, url] of r.shots) writeFileSync(join(out, `${name}-${label}-${tag}.jpg`), Buffer.from(url.split(',')[1], 'base64'));
  for (const [label, median, p95] of r.times) console.log(`${name} ${label} ${tag}: median ${median.toFixed(2)} ms, p95 ${p95.toFixed(2)} ms`);
  console.log(`${tag}: ${r.meshes} baked meshes`);
  await page.close();
}
await browser.close();
server.close();
