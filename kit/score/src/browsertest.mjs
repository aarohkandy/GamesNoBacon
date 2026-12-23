// Decodes every stem in real Chromium and drives score.js through an OfflineAudioContext.
// run on the server: node src/browsertest.mjs <path to playwright-core> (from ~/gamesnobacon/score, with score.js in out/)
import http from 'node:http';
import {readFile} from 'node:fs/promises';
const {chromium} = await import(process.argv[2]);
const server = http.createServer(async (req, res) => {
  if (req.url === '/') return res.end('<!doctype html>');
  try {
    res.setHeader('content-type', req.url.endsWith('js') ? 'text/javascript' : 'application/octet-stream');
    res.end(await readFile('out' + req.url));
  } catch { res.statusCode = 404; res.end(); }
}).listen(0);
const browser = await chromium.launch({args: ['--mute-audio']});
const page = await browser.newPage();
await page.goto(`http://127.0.0.1:${server.address().port}/`);
const report = await page.evaluate(async () => {
  const {createScore} = await import('/score.js');
  const out = [];
  for (const game of ['afterlight', 'crosswind', 'parallax']) {
    const base = new URL(game + '/', location.href);
    const man = await (await fetch(new URL('manifest.json', base))).json();
    const dec = new OfflineAudioContext(2, 44100, 44100);
    let worstSeam = 0, short = [], rough = [];
    for (const [name, s] of Object.entries(man.stems)) {
      const buf = await dec.decodeAudioData(await (await fetch(new URL(s.file, base))).arrayBuffer());
      const need = s.start + s.length;
      if (buf.duration < need - .001) short.push(name + ' ' + buf.duration.toFixed(3) + '<' + need);
      if (s.loop && name !== 'grief') {
        // what the player actually wraps: sample before loopEnd to sample at loopStart
        const x = buf.getChannelData(0), a = Math.round(s.start * buf.sampleRate),
          b = Math.min(x.length, Math.round(need * buf.sampleRate));
        let step = 0;
        for (let i = 1; i < 2205; i++) step = Math.max(step, Math.abs(x[a + i] - x[a + i - 1]), Math.abs(x[b - i] - x[b - i - 1]));
        const jump = Math.abs(x[a] - x[b - 1]), ratio = jump / (step + 1e-9);
        worstSeam = Math.max(worstSeam, ratio);
        if (ratio > 1) rough.push(`${name} x${ratio.toFixed(2)} jump ${(20 * Math.log10(jump + 1e-12)).toFixed(0)} dBFS`);
      }
    }
    // play: state changes every 6 s; no 100 ms hole allowed once the first stem is in
    const secs = 30, ctx = new OfflineAudioContext(2, secs * 44100, 44100);
    const score = createScore(ctx, base);
    await score.load();
    const plan = game === 'afterlight' ? [[0, 'storm'], [10, 'machine'], [20, 'tension']]
      : game === 'crosswind' ? [[0, 'menu'], [6, 'quiet'], [12, 'contact'], [18, 'last'], [24, 'sting:won']]
        : [[0, 'explore'], [4, 'charge'], [7, 'burst:0'], [9, 'charge'], [9.6, 'burst:.5'], [12, 'charge'],
          [15, 'burst:1'], [18, 'fight'], [20, 'charge'], [23, 'give'], [26, 'title']];
    const act = async (what) => {
      if (what === 'charge') await score.charge();
      else if (what.startsWith('burst')) await score.burst(+what.split(':')[1]);
      else if (what === 'give') await score.give();
      else if (what.startsWith('sting')) await score.sting(what.split(':')[1]);
      else await score.set(what);
    };
    await act(plan[0][1]);
    for (const [t, what] of plan.slice(1)) ctx.suspend(t).then(async () => { await act(what); ctx.resume(); });
    const r = (await ctx.startRendering()).getChannelData(0);
    let peak = 0, hole = 0, run = 0;
    for (let i = 0; i < r.length; i += 4410) {
      let e = 0;
      for (let j = i; j < i + 4410 && j < r.length; j++) { e += r[j] * r[j]; peak = Math.max(peak, Math.abs(r[j])); }
      run = e / 4410 < 1e-9 && i > 44100 ? run + 1 : 0;
      hole = Math.max(hole, run);
    }
    out.push({game, stems: Object.keys(man.stems).length, short, worstSeam: +worstSeam.toFixed(2), rough,
      played: secs, peakDb: +(20 * Math.log10(peak)).toFixed(1), longestHoleS: hole / 10});
  }
  return out;
});
console.log(JSON.stringify(report, null, 1));
await browser.close();
server.close();
