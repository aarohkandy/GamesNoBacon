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
      return createSet(name, { renderer, quality: 'medium' });
    };`,
};
const html = `<!doctype html><script type="importmap">{"imports":{"three":"/assets/vendor/three/three.module.min.js","three/addons/":"/assets/vendor/three/addons/"}}</script>
<script type="module">${loaders[game]}</script>`;

const types = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.jpg': 'image/jpeg', '.png': 'image/png' };
const server = createServer((req, res) => {
  const path = decodeURIComponent(req.url.split('?')[0]);
  if (path === '/__bake') return res.writeHead(200, { 'Content-Type': 'text/html' }).end(html);
  const file = join(root, path);
  if (!file.startsWith(root) || !existsSync(file) || !statSync(file).isFile()) return res.writeHead(404).end();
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
    if (!averages.has(map)) {
      g.clearRect(0, 0, 16, 16);
      g.drawImage(map.image, 0, 0, 16, 16);
      const d = g.getImageData(0, 0, 16, 16).data, sum = [0, 0, 0];
      for (let i = 0; i < d.length; i += 4) for (let k = 0; k < 3; k++) sum[k] += linear(d[i + k] / 255) / 256;
      averages.set(map, sum);
    }
    return averages.get(map);
  }
  const chunks = [], meshes = [], lights = [], seen = {};
  const lamps = new Set(set.practicals.map(p => p.light).filter(Boolean));
  const shown = o => { for (; o; o = o.parent) if (!o.visible) return false; return true; };
  set.group.traverse(o => {
    if (o.isLight) {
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
    if (o.isInstancedMesh || o.isSkinnedMesh || !m.isMeshStandardMaterial || m.transparent || m.visible === false || !shown(o)) return;
    const geo = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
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
    meshes.push({ id: `${o.name}#${n}`, count: P.count });
    chunks.push(data);
  });
  const blob = new Blob(chunks);
  const b64 = await new Promise(r => { const f = new FileReader(); f.onload = () => r(f.result.split(',')[1]); f.readAsDataURL(blob); });
  const xs = set.walk?.polygon?.map(p => p[0]), zs = set.walk?.polygon?.map(p => p[1]);
  const anchors = Object.values(set.anchors ?? {}).map(a => a.p);
  return { b64, meshes, lights, anchors, floor: set.walk?.floorY ?? 0,
    walk: xs ? [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)] : null };
}, name);

mkdirSync(out, { recursive: true });
writeFileSync(join(out, 'dump.bin'), Buffer.from(dump.b64, 'base64'));
delete dump.b64;
writeFileSync(join(out, 'dump.json'), JSON.stringify({ game, set: name, ...dump }));
console.log(`export ${name}: ${dump.meshes.length} meshes, ${dump.meshes.reduce((a, m) => a + m.count / 3, 0)} tris, ${dump.lights.length} lights`);
await browser.close();
server.close();
