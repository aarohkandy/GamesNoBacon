// One picture of every distinct set + light + water + cast, and of every hands-on scene. Server only:
//   python3 kit/farm.py shot afterlight --timeout 1000 -- node scripts/shot-scenes.mjs
// ONLY=regex narrows it (against "set light water cast node"), WORKERS=n, BUDGET=seconds before it stops and reports.
// A picture fails on: the wrong set, a hidden canvas, a console error, a failed request, or 60% or more "lost"
// (kit/light.py). Frames, contact sheets and results.json land in test-results/scenes/.
import { execFileSync } from 'node:child_process';
import { once } from 'node:events';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { Game } from '../src/engine.js';
import { nodes } from '../src/story/index.js';
import { createGameServer } from './server.mjs';

const root = resolve(import.meta.dirname, '..');
const out = resolve(root, 'test-results/scenes');
const {chromium} = createRequire(resolve(root, 'package.json'))('playwright'); // require, so farm.py can redirect it
const only = process.env.ONLY ? new RegExp(process.env.ONLY) : null;
const workers = +(process.env.WORKERS || 6);
const deadline = Date.now() + 1000 * (process.env.BUDGET || 840);
rmSync(out, {recursive:true, force:true});
mkdirSync(out, {recursive:true});
execFileSync('node', [resolve(root, 'scripts/build.mjs')]);

const list = resolve(out, 'combos.json');
try { execFileSync('node', [resolve(root, 'scripts/check-scenes.mjs'), '--json', list], {stdio:'pipe'}); }
catch (error) { if (!existsSync(list)) throw error; /* faults part 1 found are reported by part 1 */ }
const combos = [{combo:'title', set:'quay', node:'returns', title:true, cast:['mara', 'sil']},
  ...JSON.parse(readFileSync(list, 'utf8'))].filter(c => !only || only.test(`${c.combo} ${c.node}`));
const hands = nodes.filter(n => n.interaction && (!only || only.test(n.interaction + ' ' + n.id)));

const server = createGameServer(resolve(root, 'dist'));
server.listen(0, '127.0.0.1');
await once(server, 'listening');
const url = 'http://127.0.0.1:' + server.address().port;
const results = [];
const save = () => writeFileSync(resolve(out, 'results.json'), JSON.stringify(results, null, 1));
const soon = (promise, ms, what) => new Promise((done, fail) => {
  const timer = setTimeout(() => fail(new Error('timed out: ' + what)), ms);
  promise.then(v => { clearTimeout(timer); done(v); }, e => { clearTimeout(timer); fail(e); });
});

async function open(size) {
  const browser = await chromium.launch({args:['--mute-audio']});
  const page = await browser.newPage({viewport:size});
  page.setDefaultTimeout(150000);
  const trouble = [];
  // a set with no baked light asks for bake.json first: a 404 by design, counted apart
  const unbaked = u => { const set = u.match(/assets\/bake\/([\w-]+)\/bake\.json/)?.[1]; return set && !existsSync(resolve(root, 'assets/bake', set)); };
  page.on('pageerror', e => trouble.push('page error: ' + e.message.slice(0, 200)));
  page.on('console', m => {
    const text = m.text(), from = m.location().url || '';
    if (/no baked light/.test(text) && unbaked(text)) return;
    if (m.type() === 'error' && !unbaked(from)) trouble.push('console: ' + text.slice(0, 200) + (/Failed to load/.test(text) ? ' ' + from.replace(url, '') : ''));
    if (m.type() === 'warning' && /Afterlight|no baked light/.test(text)) trouble.push('warning: ' + text.slice(0, 200));
  });
  page.on('response', r => { if (r.status() >= 400 && !unbaked(r.url())) trouble.push(`failed request ${r.status()} ${r.url().replace(url, '')}`); });
  page.on('requestfailed', r => { if (!/ERR_ABORTED/.test(r.failure()?.errorText)) trouble.push(`failed request ${r.failure()?.errorText} ${r.url().replace(url, '')}`); });
  return {browser, page, trouble};
}

function record(entry, trouble) {
  entry.trouble = [...new Set(trouble.splice(0))];
  results.push(entry);
  save();
  console.log(entry.file || entry.name, entry.wrong || '', entry.trouble.join(' ; '));
}

const box = (page, selector) => page.locator(selector).first().boundingBox();
async function shot(page, file, selector) {
  const clip = selector && await box(page, selector);
  await page.screenshot({path:resolve(out, file), type:'jpeg', quality:80, ...(clip && {clip})});
}

// ---- the film alone, one moment after another, with the clock in our hands ----
const HARNESS = () => {
  const importmap = readFileSync(resolve(root, 'index.html'), 'utf8').match(/<script type="importmap">.*?<\/script>/s)[0];
  return `<!doctype html><meta charset="utf-8">${importmap}<link rel="icon" href="data:,">
    <style>body{margin:0;background:#000}#stage{position:fixed;inset:0}#stage canvas{position:absolute;left:0;width:100%}</style><div id="stage"></div>`;
};
async function films(queue) {
  const {browser, page, trouble} = await open({width:960, height:540});
  try {
    await page.route('**/__harness', route => route.fulfill({contentType:'text/html', body:HARNESS()}));
    await page.goto(url + '/__harness');
    await page.evaluate(async () => {
      const frames = [];
      window.requestAnimationFrame = f => frames.push(f);
      window.cancelAnimationFrame = () => {};
      let now = performance.now();
      window.step = n => { for (let i = 0; i < n; i++) { now += 50; frames.splice(0).forEach(f => f(now)); } };
      const {createFilm} = await import('/src/film/film.js');
      const {nodes} = await import('/src/story/index.js');
      window.film = createFilm(document.getElementById('stage'), {quality:'high'});
      window.scenes = new Map(nodes.map(n => [n.id, n]));
    });
    for (const c of queue) {
      if (Date.now() > deadline) break;
      const file = `${String(c.index).padStart(3, '0')}-${c.set}-${c.node}.jpg`;
      try {
        const seen = await soon(page.evaluate(async c => {
          const node = window.scenes.get(c.node);
          window.film.motion = true;
          window.film.show(c.title ? {title:true, art:'title', mood:'title', node} :
            {node, state:c.state, art:c.art, line:c.line, speaker:c.speaker, text:c.text, mood:node.mood, choosing:c.choosing});
          await window.film.loading;
          window.step(4);
          document.getAnimations().forEach(a => a.finish());
          const canvas = document.querySelector('canvas.film');
          return canvas ? {ready:canvas.dataset.ready, cast:canvas.dataset.cast, hidden:canvas.style.visibility === 'hidden', move:window.film.shotKey}
            : {ready:'no canvas', hidden:true};
        }, c), 200000, c.combo);
        const wrong = seen.hidden ? 'BLACK: canvas hidden' : seen.ready !== c.set ? `WRONG SET: shows ${seen.ready}, wants ${c.set}` : '';
        await shot(page, file, 'canvas.film').catch(() => shot(page, file));
        const entry = {file, combo:c.combo, node:c.node, set:c.set, line:c.line, uses:c.uses, wrong};
        // a moving camera: also the picture it comes to rest on
        if (c.ending || seen.move === 'move') {
          await page.evaluate(() => { window.film.motion = false; window.step(1); });
          entry.end = file.replace('.jpg', '-end.jpg');
          await shot(page, entry.end, 'canvas.film');
        }
        record(entry, trouble);
      } catch (error) {
        record({name:c.combo + ' ' + c.node, combo:c.combo, node:c.node, set:c.set, wrong:'BROKEN: ' + error.message.slice(0, 200)}, trouble);
      }
    }
  } finally { await browser.close(); }
}

// ---- the real game, at every hands-on scene: its lines, then the change into the thing you do ----
function savedAt(id, line = 0) {
  const queue = [['returns', {flags:{}, bonds:{sil:0, teo:0, ines:0}}, []]], seen = new Set();
  const byId = new Map(nodes.map(n => [n.id, n]));
  for (const [at, state, path] of queue) {
    if (at === id) {
      const game = new Game(nodes);
      for (const choice of path) { while (game.line < game.node.lines.length) game.advance(); game.choose(choice); }
      for (let i = 0; i < line; i++) game.advance();
      return {...game.serialize(), edition:2};
    }
    for (const c of byId.get(at).choices) {
      if (c.when && !c.when(state)) continue;
      const bonds = {...state.bonds};
      for (const [who, d] of Object.entries(c.bond ?? {})) bonds[who] += d;
      const next = {flags:{...state.flags, ...c.set}, bonds};
      const key = c.to + JSON.stringify(next);
      if (!seen.has(key)) { seen.add(key); queue.push([c.to, next, [...path, c.id]]); }
    }
  }
  throw new Error('no path to ' + id);
}

async function play(node) {
  const {browser, page, trouble} = await open({width:960, height:540});
  const view = () => page.evaluate(() => document.getElementById('game').dataset.view);
  const settled = () => page.waitForFunction(() => {
    const game = document.getElementById('game'), canvas = document.querySelector('canvas.film');
    return game.dataset.staging === undefined && (game.dataset.film === 'black' || canvas?.dataset.ready);
  });
  const picture = async (stage, selector) => {
    const file = `hands-${node.id}-${stage}.jpg`;
    await page.evaluate(() => document.getAnimations().forEach(a => { try { a.finish(); } catch { /* looping */ } }));
    const black = stage === 'lines' && await page.evaluate(() => document.getElementById('game').dataset.film === 'black');
    await shot(page, file, selector).catch(() => shot(page, file));
    record({file, node:node.id, set:stage, wrong:black ? 'BLACK: no film behind the line' : ''}, trouble);
  };
  try {
    const stored = node.id === 'returns' ? null : savedAt(node.id);
    await page.addInitScript(save => {
      localStorage.setItem('afterlight.settings.v1', JSON.stringify({muted:true, timers:'off'}));
      if (save) localStorage.setItem('afterlight.game.v1', JSON.stringify(save));
    }, stored);
    await page.goto(url + '/');
    if (stored) await page.locator('[data-do=resume]').click();
    else {
      // the walk on the quay, as a new player meets it
      await page.locator('[data-do=new]').click();
      await page.waitForSelector('canvas.film[data-ready=walk]');
      await page.waitForTimeout(2000);
      await picture('walk', 'canvas.film');
      await page.keyboard.press('Tab');
    }
    await page.waitForSelector('.dialogue', {state:'attached'});
    await settled();
    await page.waitForTimeout(1200);
    await picture('lines', 'canvas.film');
    for (let i = 0; i < 40 && await view() === 'line'; i++) {
      await settled();
      await page.keyboard.press('Space');
      await page.waitForTimeout(500);
    }
    const now = await view();
    if (await page.evaluate(() => document.querySelector('.live-world') !== null)) {
      await page.waitForSelector('.live-world.ready');
      await page.waitForTimeout(3000);
      await picture('hands-on', 'canvas.viewfinder');
    } else {
      await settled();
      await page.waitForTimeout(3000);
      await picture('hands-on');
      if (now !== node.interaction) results.at(-1).wrong = `expected the ${node.interaction} view, got ${now}`;
      else if (['lantern', 'harbor', 'vault', 'manifold', 'broadcast', 'searchlight', 'authority'].includes(now)) {
        results.at(-1).wrong = `BROKEN: the 3D ${now} scene is not there`;
      }
      save();
    }
  } catch (error) {
    const file = `hands-${node.id}-broken.jpg`;
    await shot(page, file).catch(() => {});
    record({file, node:node.id, set:'hands-on', wrong:'BROKEN: ' + error.message.split('\n')[0].slice(0, 200)}, trouble);
  } finally { await browser.close(); }
}

// Whole sets stay on one worker, so each is built once.
const bySet = Map.groupBy(combos.map((c, index) => ({...c, index})), c => c.set);
const lanes = Array.from({length:Math.max(1, workers - 1)}, () => []);
for (const group of [...bySet.values()].sort((a, b) => b.length - a.length)) {
  lanes.sort((a, b) => a.length - b.length)[0].push(...group);
}
const handsQueue = [...hands];
await Promise.all([
  ...lanes.filter(l => l.length).map(l => films(l).catch(e => console.log('worker died:', e.message))),
  (async () => { while (handsQueue.length && Date.now() < deadline) await play(handsQueue.shift()); })(),
]);
server.close();

// ---- how dark each one is, and a few sheets to look through ----
const frames = results.flatMap(r => [r.file, r.end].filter(f => f && existsSync(resolve(out, f))));
const light = execFileSync('python3', [resolve(root, '../../kit/light.py'), ...frames.map(f => resolve(out, f))], {encoding:'utf8'});
const lost = new Map(light.trim().split('\n').map(l => [l.split(' ').pop(), +l.match(/lost\s+(\d+)%/)[1]]));
for (const r of results) {
  r.lost = lost.get(r.file);
  if (r.end) r.lostEnd = lost.get(r.end);
}
save();

{
  const {browser, page} = await open({width:1920, height:1080});
  const tiles = results.flatMap(r => [r.file && [r.file, r.lost], r.end && [r.end, r.lostEnd]].filter(Boolean))
    .filter(([f]) => existsSync(resolve(out, f))).sort();
  for (let i = 0; i < tiles.length; i += 48) {
    await page.setContent('<style>body{margin:0;background:#400;display:grid;grid-template-columns:repeat(6,320px);gap:2px;font:11px monospace;color:#fff}' +
      'img{width:320px;height:180px;object-fit:contain;background:#000;display:block}</style>' +
      tiles.slice(i, i + 48).map(([f, l]) => `<div><img src="data:image/jpeg;base64,${readFileSync(resolve(out, f)).toString('base64')}">${f} lost ${l}%</div>`).join(''));
    await page.screenshot({path:resolve(out, `sheet-${i / 48 + 1}.jpg`), type:'jpeg', quality:82, fullPage:true});
  }
  await browser.close();
}

const bad = results.filter(r => r.wrong || r.trouble.length || r.lost >= 60 || r.lostEnd >= 60);
console.log('\n==== FAILURES ====');
for (const r of bad) {
  console.log([r.combo ?? r.set, r.node, r.file, r.wrong, r.lost >= 60 ? `lost ${r.lost}%` : '', r.lostEnd >= 60 ? `lost ${r.lostEnd}% at rest` : '',
    r.trouble.join(' ; ')].filter(Boolean).join(' | '));
}
const done = results.filter(r => r.combo).length;
console.log(`\n${done}/${combos.length} combinations pictured, ${results.length - done} hands-on pictures, ${frames.length} frames, ${bad.length} failing.`);
process.exit(bad.length || done < combos.length ? 1 : 0);
