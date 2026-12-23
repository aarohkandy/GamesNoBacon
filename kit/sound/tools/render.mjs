// Offline render of space.js: the numbers, and a before/after clip of the same quay. Silent, runs on the render box.
//   python3 kit/farm.py run crosswind -- node kit/sound/tools/render.mjs <outdir> <old space.js> <old assets/*.m4a>
import http from 'node:http';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { execFileSync, spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import path from 'node:path';

const here = path.dirname(new URL(import.meta.url).pathname), kit = path.join(here, '..');
const [outDir, oldJs, ...oldAssets] = process.argv.slice(2);
await mkdir(outDir, { recursive: true });
const require = createRequire(path.join(kit, '../../GamesNoBacon/crosswind/package.json'));
const { chromium } = require('playwright');
const server = http.createServer(async (req, res) => {
  const [, version, ...rest] = req.url.split('/'), name = rest.join('/');
  if (!version) return res.setHeader('content-type', 'text/html').end('<!doctype html>');
  const file = version === 'after' ? path.join(kit, name)
    : version === 'before' ? (name === 'space.js' ? oldJs : oldAssets.find(f => f.endsWith('/' + path.basename(name)))) : null;
  try {
    const body = await readFile(file);
    res.setHeader('content-type', name.endsWith('.js') ? 'text/javascript' : 'audio/mp4').end(body);
  } catch { res.writeHead(404).end(); }
}).listen(0);
const browser = await chromium.launch({ args: ['--mute-audio'] });
const page = await browser.newPage();
page.on('pageerror', e => console.log('pageerror', e.message));
await page.goto(`http://127.0.0.1:${server.address().port}/`);

async function render(version, seconds, script, seed = 11) {
  const b64 = await page.evaluate(async ([version, seconds, script, seed]) => {
    let n = seed;
    Math.random = () => (n = n * 48271 % 2147483647) / 2147483647;
    const { createSpace } = await import(`/${version}/space.js`);
    const SR = 48000, ctx = new OfflineAudioContext(2, SR * seconds, SR);
    // log every source so we can count how many sound at once
    const log = window.log = [], start = AudioBufferSourceNode.prototype.start;
    window.start0 ??= start;
    AudioBufferSourceNode.prototype.start = function (t = 0, off = 0, dur) {
      const entry = { t: Math.max(t, this.context.currentTime), off, dur: dur ?? Infinity, len: this.buffer.length, ch: this.buffer.numberOfChannels };
      log.push(entry);
      const stop = this.stop.bind(this);
      this.stop = at => { entry.dur = (at ?? this.context.currentTime) - entry.t; stop(at); };
      window.start0.call(this, t, off, ...(dur === undefined ? [] : [dur]));
    };
    const space = createSpace(ctx, ctx.destination, { base: new URL(`/${version}/assets/`, location.href) });
    space.listener({ matrixWorld: { elements: [1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1] } });
    await space.load();
    const events = new Map(), q = 128 / SR, snap = t => Math.round(t / q) * q;
    const at = (t, fn) => { const k = snap(t); if (!events.has(k)) events.set(k, []); events.get(k).push(fn); };
    for (let t = .25; t < seconds; t += .25) at(t, () => space.tick?.());
    let them;
    for (const [t, what, a] of script) {
      if (what === 'own') at(t, () => space.step('stone', { own: true, wet: .5 }));
      else if (what === 'walk') {
        at(t, () => { them = space.person({ surface: 'wood' }); });
        for (let i = 0; i <= a * 10; i++) at(t + .02 + i * .1, () => them.update([-6 + i * 12 / (a * 10), -1.6, -2.5], .1));
      } else if (what === 'play') at(t, () => space.play(a, { at: [4, 0, -5], gain: .4 }));
      else if (what === 'hold') at(t, () => space.hold(a));
    }
    for (const [t, fns] of events) {
      if (t >= seconds - .01) continue;
      ctx.suspend(t).then(async () => { for (const f of fns) await f(); await new Promise(r => setTimeout(r, 1)); ctx.resume(); });
    }
    space.scene('quay', 1);
    await new Promise(r => setTimeout(r, 200));
    const buf = await ctx.startRendering();
    space.dispose();
    const pcm = new Int16Array(buf.length * 2), L = buf.getChannelData(0), R = buf.getChannelData(1);
    for (let i = 0; i < buf.length; i++) { pcm[2 * i] = Math.max(-1, Math.min(1, L[i])) * 32767; pcm[2 * i + 1] = Math.max(-1, Math.min(1, R[i])) * 32767; }
    let bin = ''; const u = new Uint8Array(pcm.buffer);
    for (let i = 0; i < u.length; i += 32768) bin += String.fromCharCode(...u.subarray(i, i + 32768));
    return btoa(bin);
  }, [version, seconds, script, seed]);
  const log = await page.evaluate(() => window.log);
  const raw = Buffer.from(b64, 'base64'), pcm = new Int16Array(raw.buffer, raw.byteOffset, raw.length / 2);
  return { raw, pcm, log };
}

// ---- measures
const db = p => 10 * Math.log10(p + 1e-12);
function frames({ pcm }, from = 0, to = pcm.length / 96000, filter) {
  let a = Math.floor(from * 48000), b = Math.floor(to * 48000);
  const m = new Float64Array(b - a);
  for (let i = a; i < b; i++) m[i - a] = (pcm[2 * i] + pcm[2 * i + 1]) / 65536;
  if (filter) {   // ffmpeg does the band-split
    const inp = Buffer.from(Float32Array.from(m).buffer);
    const out = execFileSync('ffmpeg', ['-v', 'error', '-f', 'f32le', '-ar', '48000', '-ac', '1', '-i', '-', '-af', filter, '-f', 'f32le', '-'], { input: inp, maxBuffer: 1 << 28 });
    const f = new Float32Array(out.buffer, out.byteOffset, out.length / 4);
    for (let i = 0; i < m.length; i++) m[i] = f[i] ?? 0;
  }
  const v = [];
  for (let i = 0; i + 2400 <= m.length; i += 2400) { let e = 0; for (let j = i; j < i + 2400; j++) e += m[j] * m[j]; v.push(db(e / 2400)); }
  return v;
}
const pct = (v, p) => [...v].sort((x, y) => x - y)[Math.min(v.length - 1, Math.floor(v.length * p))];
const power = v => db(v.reduce((s, x) => s + 10 ** (x / 10), 0) / v.length);
const share = (r, from, to, filter) => 100 * 10 ** ((power(frames(r, from, to, filter)) - power(frames(r, from, to))) / 10);
function loud(raw) {
  const e = spawnSync('ffmpeg', ['-nostats', '-f', 's16le', '-ar', '48000', '-ac', '2', '-i', '-', '-af', 'ebur128=peak=true', '-f', 'null', '-'], { input: raw }).stderr.toString();
  const s = e.slice(e.indexOf('Summary:'));
  return { I: +/I:\s+(-?[\d.]+)/.exec(s)[1], peak: +/Peak:\s+(-?[\d.]+)/.exec(s)[1] };
}

// ---- the same 20 seconds on the quay
const script = [];
for (let t = 1.6; t < 8.4; t += .64) script.push([t, 'own']);
script.push([8.8, 'walk', 3.6], [12.6, 'play', 'creak'], [13.4, 'hold', true], [18.6, 'hold', false]);
const takes = {};
for (const v of ['before', 'after']) takes[v] = await render(v, 20, script);
const bedOnly = {};
for (const v of ['before', 'after']) bedOnly[v] = await render(v, 20, []);
const bedHeld = {};   // same takes with and without the hold, so the drop is the hold's alone
for (const v of ['before', 'after']) bedHeld[v] = await render(v, 20, [[13.4, 'hold', true]]);
const long = await render('after', 90, []);

const report = {};
for (const v of ['before', 'after']) {
  const r = takes[v], walk = frames(r, 2, 13), hold = frames(r, 15, 18.4), bed = frames(bedOnly[v], 3, 20);
  report[v] = {
    lufs: loud(r.raw).I, truePeak: loud(r.raw).peak,
    bedDb: +power(bed).toFixed(1), bed1to5kDb: +power(frames(bedOnly[v], 3, 20, 'highpass=f=1000,lowpass=f=5000')).toFixed(1),
    walkFloorDb: +pct(walk, .1).toFixed(1), walkPeakDb: +pct(walk, .98).toFixed(1), peakOverBedDb: +(pct(walk, .98) - pct(walk, .2)).toFixed(1),
    holdBedDb: +pct(hold, .5).toFixed(1), holdDropDb: +(power(frames(bedOnly[v], 15, 18.4)) - power(frames(bedHeld[v], 15, 18.4))).toFixed(1),
    below250inStepsPct: +share(r, 1.6, 8.4, 'lowpass=f=250,lowpass=f=250').toFixed(0),
  };
}
// sources alive at once, sampled every 50 ms of the walk
const alive = log => Array.from({ length: 360 }, (_, i) => i * .05 + 1).map(t => new Set(log.filter(e => e.t <= t && t < e.t + e.dur).map(e => e.len)).size);
report.after.soundsAtOnceMedian = pct(alive(takes.after.log), .5);
report.after.soundsAtOnce95 = pct(alive(takes.after.log), .95);
// same take twice running, per sprite file
const seen = {};
let repeats = 0;
for (const e of takes.after.log.filter(e => e.ch === 1 && e.dur < 4)) { if (seen[e.len] === e.off) repeats++; seen[e.len] = e.off; }
report.after.sameTakeTwice = repeats;
// breathing and loops over 90 s of bed alone
const seconds = [];
const f = frames(long, 4, 90);
for (let i = 0; i + 20 <= f.length; i += 20) seconds.push(power(f.slice(i, i + 20)));
const mean = seconds.reduce((a, b) => a + b) / seconds.length, d = seconds.map(x => x - mean);
const corr = lag => d.slice(lag).reduce((s, x, i) => s + x * d[i], 0) / d.reduce((s, x) => s + x * x, 0);
report.after.breath90s = { p10: +pct(seconds, .1).toFixed(1), p50: +pct(seconds, .5).toFixed(1), p90: +pct(seconds, .9).toFixed(1),
  quietSeconds: seconds.filter(x => x < pct(seconds, .5) - 3).length, quietest: +Math.min(...seconds).toFixed(1), loudest: +Math.max(...seconds).toFixed(1), repeatAt26s: +corr(26).toFixed(2) };
console.log(JSON.stringify(report, null, 1));
await writeFile(path.join(outDir, 'numbers.json'), JSON.stringify(report, null, 1));

// ---- the clip: both halves at one loudness, as loud as the peakier one allows
const target = Math.min(...['before', 'after'].map(v => report[v].lufs + (-1.5 - report[v].truePeak)), -26);
const parts = [];
for (const v of ['before', 'after']) {
  const file = path.join(outDir, v + '.pcm');
  await writeFile(file, takes[v].raw);
  parts.push('-f', 's16le', '-ar', '48000', '-ac', '2', '-i', file);
}
const gain = v => `volume=${(target - report[v].lufs).toFixed(2)}dB,afade=t=in:d=0.05,afade=t=out:st=19.7:d=0.3`;
execFileSync('ffmpeg', ['-v', 'error', '-y', ...parts, '-filter_complex', `[0]${gain('before')}[a];[1]${gain('after')}[b];[a][b]concat=n=2:v=0:a=1[o]`,
  '-map', '[o]', '-c:a', 'aac', '-b:a', '192k', path.join(outDir, 'sound-2.mp4')]);
execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', path.join(outDir, 'sound-2.mp4'), '-filter_complex',
  '[0:a]aformat=channel_layouts=mono,asplit[a][b];[a]showwavespic=s=1600x220:colors=white,format=rgb24[w];[b]showspectrumpic=s=1600x300:legend=0:drange=80,format=rgb24[s];[w][s]vstack',
  '-frames:v', '1', '-update', '1', path.join(outDir, 'sound-2.png')]);
console.log('matched at', target.toFixed(1), 'LUFS;', JSON.stringify(loud(execFileSync('ffmpeg', ['-v', 'error', '-i', path.join(outDir, 'sound-2.mp4'), '-f', 's16le', '-ac', '2', '-ar', '48000', '-'], { maxBuffer: 1 << 28 }))));
await browser.close();
server.close();
