// Renders space.js offline in headless Chromium and measures it. Silent: nothing reaches a speaker.
//   python3 kit/farm.py run crosswind -- node /abs/path/kit/sound/test.mjs
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import assert from 'node:assert';

const here = new URL('.', import.meta.url);
const require = createRequire(new URL('../../GamesNoBacon/crosswind/package.json', here));
const { chromium } = require('playwright');
const server = http.createServer(async (req, res) => {
  const path = req.url.split('?')[0].slice(1);
  if (path === 'favicon.ico') return res.writeHead(204).end();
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
    let seed = 1;                                   // same takes on every run
    Math.random = () => (seed = seed * 48271 % 2147483647) / 2147483647;
    const { createSpace } = await import('/space.js');
    const SR = 48000, cam = { matrixWorld: { elements: [1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1] } };
    const db = v => +(20 * Math.log10(v + 1e-9)).toFixed(1);
    const rms = d => Math.sqrt(d.reduce((s, v) => s + v * v, 0) / d.length);
    const peak = d => d.reduce((s, v) => Math.max(s, Math.abs(v)), 0);
    // share of energy above ~2.5 kHz, from the first difference
    const bright = d => { let h = 0, e = 0; for (let i = 1; i < d.length; i++) { h += (d[i] - d[i-1]) ** 2; e += d[i] ** 2; } return h / (e + 1e-12); };
    async function render(seconds, names, act) {
      const ctx = new OfflineAudioContext(2, SR * seconds, SR);
      seed = 7;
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
    // the jump at each loop point, against the biggest jumps inside the same file
    const dec = new OfflineAudioContext(2, 1, SR);
    for (const [bed, seconds] of Object.entries({ rain_open: 26, rain_roof: 26, rain_window: 26, water_lap: 26, water_hull: 24, wind_gust: 26, wind_howl: 24, gutter: 20 })) {
      const b = await dec.decodeAudioData(await (await fetch('/assets/' + bed + '.m4a')).arrayBuffer());
      let worst = 0;
      for (let c = 0; c < b.numberOfChannels; c++) {
        const d = b.getChannelData(c), a = SR / 2, z = a + seconds * SR, steps = [];
        for (let i = a + 1; i < z; i++) steps.push(Math.abs(d[i] - d[i - 1]));
        steps.sort((p, q) => p - q);
        worst = Math.max(worst, Math.abs(d[a] - d[z - 1]) / steps[Math.floor(steps.length * .999)]);
      }
      out['seam_' + bed] = +worst.toFixed(2);
    }
    // a change made after things have settled must still ramp, not jump
    {
      const ctx = new OfflineAudioContext(2, SR * 6, SR), space = createSpace(ctx);
      await space.load('quay');
      space.bed('rain_open', .3, .05);
      ctx.suspend(4).then(() => { space.indoors(1, 1); ctx.resume(); });
      await new Promise(r => setTimeout(r, 300));
      const d = (await ctx.startRendering()).getChannelData(0);
      const at = s => db(rms(d.subarray(s * SR, (s + .1) * SR)));
      out.ramp = { before: at(3.8), just_after: at(4), after: at(5.5) };
    }
    // the hold takes the bed right down; the ambience slider takes it away; effects stay
    {
      const ctx = new OfflineAudioContext(2, SR * 6, SR), space = createSpace(ctx);
      await space.load('quay');
      await space.bed('rain_open', .3, .05);
      ctx.suspend(2).then(() => { space.hold(true); ctx.resume(); });
      await new Promise(r => setTimeout(r, 300));
      const d = (await ctx.startRendering()).getChannelData(0);
      space.dispose();
      const at = (a, b) => db(rms(d.subarray(a * SR, b * SR)));
      out.hold = { before: at(1, 2), held: at(3.5, 5.5) };
    }
    const gone = await render(2, ['quay'], async s => { s.level('ambience', 0); await s.bed('rain_open', .3, .05); });
    out.slider_bed = { peak: db(peak(gone.L.subarray(SR / 2))) };
    out.slider_step = strip(await render(1, ['quay'], s => { s.level('ambience', 0); return s.step('stone', {}); }));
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
  assert(r.wall1.l < r.wall0.l - 6 && r.wall1.l > r.wall0.l - 20, 'a wall should dull and drop, not erase');
  for (const [k, v] of Object.entries(r)) if (k.startsWith('seam_')) assert(v < 1, k + ' clicks: ' + v);
  assert(r.rain_indoors_1.l < r.rain_indoors_0.l - 8, 'rain does not drop indoors');
  for (const [k, v] of Object.entries(r)) if (k.startsWith('scene_')) assert(v.peak < -3 && Math.abs(v.l - v.r) < 6, k + ' ' + JSON.stringify(v));
  assert(r.person_left.l - r.person_left.r > 3, 'walker on the left is not heard on the left');
  assert(r.hold.before - r.hold.held >= 15, 'hold is not quiet enough ' + JSON.stringify(r.hold));
  assert(r.slider_bed.peak < -60 && r.slider_step.peak > -40, 'ambience slider ' + JSON.stringify([r.slider_bed, r.slider_step]));
  assert.equal(warnings.length, 0);
  assert(r.ramp.before - r.ramp.just_after < 5 && r.ramp.before - r.ramp.after > 10, 'indoors jumps ' + JSON.stringify(r.ramp));
  console.log('PASS');
} finally {
  await browser.close();
  server.close();
}
