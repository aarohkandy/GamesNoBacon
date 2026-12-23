// Renders space.js offline in headless Chromium and measures it. Silent: nothing reaches a speaker.
//   python3 kit/farm.py shot crosswind --no-build -- node /abs/path/kit/sound/test.mjs
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import assert from 'node:assert';

const here = new URL('.', import.meta.url);
const require = createRequire(new URL('../../GamesNoBacon/crosswind/package.json', here));
const { chromium } = require('playwright');
const server = http.createServer(async (req, res) => {
  const path = req.url.split('?')[0].slice(1);
  if (!path) return res.setHeader('content-type', 'text/html').end('<!doctype html>');
  try {
    const body = await readFile(new URL(path, here));
    res.setHeader('content-type', path.endsWith('.js') ? 'text/javascript' : 'audio/mp4').end(body);
  } catch { res.statusCode = 404; res.end(); }
}).listen(0);
const browser = await chromium.launch({ args: ['--mute-audio'] });
try {
  const page = await browser.newPage();
  const warnings = [];
  page.on('console', m => m.type() !== 'log' && warnings.push(m.text()));
  page.on('pageerror', e => warnings.push(e.message));
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  const r = await page.evaluate(async () => {
    const { createSpace } = await import('/space.js');
    const SR = 48000, cam = { matrixWorld: { elements: [1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1] } };
    const db = v => +(20 * Math.log10(v + 1e-9)).toFixed(1);
    const rms = d => Math.sqrt(d.reduce((s, v) => s + v * v, 0) / d.length);
    const peak = d => d.reduce((s, v) => Math.max(s, Math.abs(v)), 0);
    // share of energy above ~2.5 kHz, from the first difference
    const bright = d => { let h = 0, e = 0; for (let i = 1; i < d.length; i++) { h += (d[i] - d[i-1]) ** 2; e += d[i] ** 2; } return h / (e + 1e-12); };
    async function render(seconds, names, act) {
      const ctx = new OfflineAudioContext(2, SR * seconds, SR);
      const space = createSpace(ctx);
      space.listener(cam);
      await Promise.all(names.map(n => space.load(n)));
      await act(space);
      await new Promise(r => setTimeout(r, 300));
      const buf = await ctx.startRendering();
      space.dispose();
      const L = buf.getChannelData(0), R = buf.getChannelData(1);
      const M = L.map((v, i) => (v + R[i]) / 2);
      return { L, R, M, l: db(rms(L)), r: db(rms(R)), peak: db(Math.max(peak(L), peak(R))), bright: +bright(M).toFixed(3) };
    }
    const strip = ({ L, R, M, ...rest }) => rest;
    const out = {};
    // HRTF tables load on first use
    await render(1, ['quay'], s => s.play('creak', { at: [1, 0, 0] }));
    await new Promise(r => setTimeout(r, 1000));
    const eight = fn => async s => { for (let i = 0; i < 8; i++) await fn(s, i); };
    for (const surface of ['stone', 'wood', 'metal', 'puddle']) {
      out[surface] = strip(await render(1, ['quay'], s => s.step(surface, {})));
      for (const [side, x] of [['left', -3], ['right', 3]]) {
        out[surface + '_' + side] = strip(await render(1, ['quay'], s => s.step(surface, { at: [x, -1.6, -1] })));
      }
    }
    out.wall0 = strip(await render(1, ['quay'], s => s.step('stone', { at: [0, -1.6, -4] })));
    out.wall1 = strip(await render(1, ['quay'], s => s.step('stone', { at: [0, -1.6, -4], wall: 1 })));
    for (const name of ['quay', 'deck', 'wheelhouse', 'sump', 'blackwater', 'ridge', 'blackout']) {
      const a = await render(6, [name], s => s.scene(name, .1));
      out['scene_' + name] = strip(a);
    }
    for (const x of [0, 1]) {
      out['rain_indoors_' + x] = strip(await render(4, ['quay'], async s => { s.indoors(x, .05); await s.bed('rain_open', .34, .05); }));
    }
    // 60 s crosses the loop point at least twice: a click would show as one outsized sample jump
    for (const bed of ['rain_roof', 'water_lap', 'wind_gust']) {
      const a = await render(60, [], s => s.bed(bed, .5, .05));
      const d = [];
      for (let i = SR; i < a.M.length; i++) d.push(Math.abs(a.M[i] - a.M[i - 1]));
      d.sort((p, q) => p - q);
      out['seam_' + bed] = +(d.at(-1) / d[Math.floor(d.length * .999)]).toFixed(2);
    }
    // a person walking from the left to the right, 3 m ahead
    const walk = await render(1, ['quay'], s => {
      const p = s.person({ surface: 'wood' });
      p.update([-6, -1.6, -3], .1); p.update([-4, -1.6, -3], 1);
    });
    out.person_left = strip(walk);
    return out;
  });
  console.log(Object.entries(r).map(([k, v]) => k.padEnd(18) + JSON.stringify(v)).join('\n'));
  console.log('warnings:', warnings);
  for (const s of ['stone', 'wood', 'metal', 'puddle']) {
    assert(r[s + '_left'].l - r[s + '_left'].r > 4, s + ' from the left is not louder on the left');
    assert(r[s + '_right'].r - r[s + '_right'].l > 4, s + ' from the right is not louder on the right');
  }
  assert(r.wall1.l < r.wall0.l - 6 && r.wall1.bright < r.wall0.bright, 'a wall does not muffle');
  assert(r.rain_indoors_1.l < r.rain_indoors_0.l - 8, 'rain does not drop indoors');
  for (const [k, v] of Object.entries(r)) if (k.startsWith('scene_')) assert(v.peak < -3 && Math.abs(v.l - v.r) < 3, k + ' ' + JSON.stringify(v));
  assert(r.person_left.l - r.person_left.r > 3, 'walker on the left is not heard on the left');
  assert.equal(warnings.length, 0);
  console.log('PASS');
} finally {
  await browser.close();
  server.close();
}
