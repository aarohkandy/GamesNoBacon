// Drives the real player (score.js) in headless Chromium through an OfflineAudioContext, so what is recorded
// is what a game would play. Run on the render server from ~/gamesnobacon/score-parallax:
//   node src/demo.mjs <path to playwright-core>
// Writes out/demo/hands.wav (the hands playing Carry It Home over the growing loop) and tries every call.
import http from 'node:http';
import {readFile, writeFile, mkdir} from 'node:fs/promises';
const {chromium} = await import(process.argv[2] + '/index.mjs');
const server = http.createServer(async (req, res) => {
  if (req.url === '/') return res.end('<!doctype html>');
  try {
    const file = req.url === '/score.js' ? 'src/score.js' : 'out' + req.url;
    res.setHeader('content-type', file.endsWith('js') ? 'text/javascript' : 'application/octet-stream');
    res.end(await readFile(file));
  } catch { res.statusCode = 404; res.end(); }
}).listen(0);
const browser = await chromium.launch({args: ['--mute-audio']});
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
await page.goto(`http://127.0.0.1:${server.address().port}/`);

const result = await page.evaluate(async () => {
  const {createScore} = await import('/score.js');
  const base = new URL('parallax/', location.href);
  const man = await (await fetch(new URL('manifest.json', base))).json();

  async function render(secs, events) {
    const ctx = new OfflineAudioContext(2, Math.ceil(secs * 44100), 44100);
    const score = createScore(ctx, base);
    await score.load();
    // every piece decoded before the clock starts, so set() starts exactly where it is asked to
    for (const name of Object.keys(man.pieces)) await score.preload(name);
    events.sort((a, b) => a[0] - b[0]);
    const groups = new Map();
    for (const [t, f] of events) {
      const q = Math.max(1, Math.round(t * 44100 / 128)) * 128 / 44100;
      if (!groups.has(q)) groups.set(q, []);
      groups.get(q).push(f);
    }
    for (const [q, fs] of groups) ctx.suspend(q).then(async () => { for (const f of fs) await f(score); ctx.resume(); });
    const out = await ctx.startRendering();
    return [out.getChannelData(0), out.getChannelData(1)];
  }
  const level = ([l, r]) => {
    let peak = 0, sum = 0;
    for (let i = 0; i < l.length; i++) { peak = Math.max(peak, Math.abs(l[i]), Math.abs(r[i])); sum += l[i] * l[i]; }
    return {peakDb: +(20 * Math.log10(peak)).toFixed(1), rmsDb: +(10 * Math.log10(sum / l.length)).toFixed(1)};
  };

  // ---- a drop-in for ../score.js: the game chains .catch on these, and never calls load()
  const bare = new OfflineAudioContext(2, 44100, 44100), dropIn = createScore(bare, base);
  await dropIn.set('explore');
  const notPromises = ['charge', 'burst', 'give', 'miss', 'big', 'load'].filter((f) => typeof dropIn[f]()?.then !== 'function');
  if (notPromises.length) throw new Error('no promise from ' + notPromises);

  // ---- what Chromium actually decodes: long enough, and no step where a loop comes round
  const seams = [], probe = new OfflineAudioContext(2, 128, 44100);
  for (const [name, s] of Object.entries(man.stems)) {
    if (!s.loop) continue;
    const audio = await probe.decodeAudioData(await (await fetch(new URL(s.file, base))).arrayBuffer());
    const a = Math.round(s.start * 44100), b = a + Math.round(s.length * 44100);
    const x = audio.getChannelData(0);
    let step = 0;
    for (let i = -2205; i < 2205; i++) step = Math.max(step, Math.abs(x[b + i] - x[b + i - 1]), Math.abs(x[a + i + 1] - x[a + i]));
    const jump = Math.abs(x[b - 1] - x[a]);
    // the two sides of the loop point are copies of one another in the source, so any difference is the codec's
    let noise = 0, level = 0;
    for (let i = -220; i < 220; i++) { noise += (x[b + i] - x[a + i]) ** 2; level += x[a + i] ** 2; }
    const db = (v) => +(10 * Math.log10(v / 440 + 1e-12)).toFixed(0);
    seams.push({name, short: audio.length < b, jump: +(jump / (step + 1e-9)).toFixed(2), jumpAbs: +jump.toFixed(4),
      step: +step.toFixed(4), levelDb: db(level), differsByDb: db(noise)});
  }

  // ---- the performance: a player throwing light in the rhythm of the tune
  const beat = 60 / 84, t0 = 2.03;
  const at = (bar, b) => t0 + ((bar - 1) * 4 + b) * beat;
  const THEME = [
    [[0, .9], [1.5, .6], [3, .2], [3.5, .2]], [[0, .6], [1, .2], [1.5, .2], [2, .9]],
    [[0, .9], [1.5, .6], [3, .2], [3.5, .2]], [[0, .6], [1.5, .2], [2, .9]],
    [[0, .9], [1.5, .2], [2, .6], [3, .6]], [[0, .9], [1.5, .2], [2, .9]],
    [[0, .6], [.75, .2], [1.5, .2], [2, .6], [3, .6]], [[0, 1]],
  ];
  const events = [[.05, (s) => s.charge()], [t0 - .03, async (s) => { await s.set('main'); }]];
  for (let bar = 1; bar <= 16; bar++) {
    for (const [b, power] of THEME[(bar - 1) % 8]) {
      // a careful first street, a confident last one
      const held = bar <= 4 ? Math.min(power, .5) * (power > .5 ? 1 : .6) : bar <= 8 ? Math.min(power, .6) : power;
      events.push([Math.max(t0 - .02, at(bar, b) - .09), (s) => s.burst(held)]);
    }
  }
  const lights = [[3, 2], [5, 3], [7, 4], [9, 5], [11, 6], [13, 7]];
  for (const [bar, n] of lights) events.push([at(bar, 0) - .5, (s) => s.lights(n)]);
  for (const [bar, b] of [[2, 2.4], [4, 2.6], [8, 2.2]]) events.push([at(bar, b), (s) => s.charge()]);
  // a throw at nothing
  events.push([at(8, 1) - .09, (s) => s.burst(.3)], [at(8, 1) + .08, (s) => s.miss()]);
  // both fists
  events.push([at(12, .9), (s) => s.charge()], [at(12, 2.5) - .09, (s) => s.big()]);
  events.push([at(16, 3) - .09, (s) => s.give()], [at(17, 0), (s) => s.stop(2.5)]);
  const hands = await render(at(17, 0) + 4, events);

  // ---- every other call, in every place, so a mistake shows up here
  const tour = [];
  let t = 0;
  for (const name of ['title', 'rain', 'aphelion', 'port', 'ending']) {
    const s0 = t;
    tour.push([s0 + .01, (s) => s.set(name)], [s0 + .5, (s) => s.charge()], [s0 + 1.6, (s) => s.burst(1)],
      [s0 + 2, (s) => s.layer('danger')], [s0 + 2.5, (s) => s.burst(.1)], [s0 + 2.9, (s) => s.burst(.5)],
      [s0 + 3.3, (s) => s.burst(.5)], [s0 + 3.7, (s) => s.miss()], [s0 + 4, (s) => s.layer('fight')],
      [s0 + 4.5, (s) => s.charge()], [s0 + 5.5, (s) => s.fizzle()], [s0 + 6, (s) => s.big()],
      [s0 + 8.5, (s) => s.give()], [s0 + 9.5, (s) => s.layer('walk')]);
    t += 11;
  }
  tour.push([t + .01, (s) => s.set('explore')], [t + 1, (s) => s.set('fight')], [t + 3, (s) => s.set(null)]);
  const all = await render(t + 6, tour);

  // ---- a game calling set() every frame must reach the same layers as one call
  const frames = [[.01, (s) => s.set('rain')]], once = [[.01, (s) => s.set('rain')], [4, (s) => s.layer('fight')]];
  for (let k = 1; k < 240; k++) frames.push([k * .05, (s) => { s.set(k * .05 < 4 ? 'explore' : 'fight'); }]);
  const tail = async (events) => level((await render(12, events)).map((c) => c.subarray(8 * 44100)));
  const layering = {everyFrame: (await tail(frames)).rmsDb, oneCall: (await tail(once)).rmsDb,
    walkOnly: (await tail([[.01, (s) => s.set('rain')]])).rmsDb};

  const n = hands[0].length, pcm = new Int16Array(n * 2);
  for (let i = 0; i < n; i++) for (let c = 0; c < 2; c++) pcm[i * 2 + c] = Math.max(-1, Math.min(1, hands[c][i])) * 32767;
  const bytes = new Uint8Array(pcm.buffer);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 32768) bin += String.fromCharCode(...bytes.subarray(i, i + 32768));
  return {layering, hands: level(hands), secs: +(n / 44100).toFixed(1), tour: level(all), tourSecs: t + 6,
    files: Object.keys(man.stems).length, loops: seams.length, short: seams.filter((q) => q.short).map((q) => q.name),
    worstSeam: seams.sort((p, q) => q.jump - p.jump)[0], pcm: btoa(bin)};
});
await mkdir('out/demo', {recursive: true});
const pcm = Buffer.from(result.pcm, 'base64');
delete result.pcm;
const head = Buffer.alloc(44);
head.write('RIFF'); head.writeUInt32LE(36 + pcm.length, 4); head.write('WAVEfmt ', 8); head.writeUInt32LE(16, 16);
head.writeUInt16LE(1, 20); head.writeUInt16LE(2, 22); head.writeUInt32LE(44100, 24); head.writeUInt32LE(176400, 28);
head.writeUInt16LE(4, 32); head.writeUInt16LE(16, 34); head.write('data', 36); head.writeUInt32LE(pcm.length, 40);
await writeFile('out/demo/hands.wav', Buffer.concat([head, pcm]));
console.log(JSON.stringify({...result, errors: errors.slice(0, 8)}, null, 1));
await browser.close();
server.close();
