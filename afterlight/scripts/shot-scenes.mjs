// One picture of every distinct set + light + water + cast, and of every hands-on scene. Server only:
//   python3 kit/farm.py shot afterlight --timeout 1000 -- node scripts/shot-scenes.mjs
// ONLY=regex narrows it (against "set light water cast node"), WORKERS=n, BUDGET=seconds before it stops and reports.
// RAYS=1 instead tries every camera of the story without drawing, casts rays for what is in the way, then pictures
// only the moments it flags (RENDER=0: none). Results in rays.json.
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
    if (now !== node.interaction) {
      await picture('hands-on');
      results.at(-1).wrong = `expected the ${node.interaction} view, got ${now}`;
      save();
    } else if (['lantern', 'harbor', 'vault', 'manifold', 'broadcast', 'searchlight', 'authority'].includes(now)) {
      // the scene's module loads after the view changes, so wait for it rather than look once
      await page.waitForSelector('.live-world.ready');
      await page.waitForTimeout(3000);
      await picture('hands-on', 'canvas.viewfinder');
    } else {
      await settled();
      await page.waitForTimeout(3000);
      await picture('hands-on');
    }
  } catch (error) {
    const file = `hands-${node.id}-broken.jpg`;
    await shot(page, file).catch(() => {});
    record({file, node:node.id, set:'hands-on', wrong:'BROKEN: ' + error.message.split('\n')[0].slice(0, 200)}, trouble);
  } finally { await browser.close(); }
}

// ---- every camera of the story, undrawn: what stands between the lens and the person ----
async function rayPage() {
  const opened = await open({width:960, height:540});
  const {page} = opened;
  await page.route('**/__harness', route => route.fulfill({contentType:'text/html', body:HARNESS()}));
  // film.js as it is, with drawing switchable and its camera and set readable
  await page.route('**/src/film/film.js', route => {
    const source = readFileSync(resolve(root, 'src/film/film.js'), 'utf8');
    for (const hook of ['const api = {', 'lens.render(']) {
      if (!source.includes(hook)) throw new Error('shot-scenes: film.js no longer has ' + hook);
    }
    return route.fulfill({contentType:'text/javascript', body:source
      .replace('const api = {', 'const api = {probe:() => ({camera, set:current, shot}),')
      .replaceAll('lens.render(', 'window.__dry || lens.render(')});
  });
  await page.goto(url + '/__harness');
  await page.evaluate(async () => {
    const frames = [];
    window.requestAnimationFrame = f => frames.push(f);
    window.cancelAnimationFrame = () => {};
    let now = performance.now();
    window.step = n => { for (let i = 0; i < n; i++) { now += 50; frames.splice(0).forEach(f => f(now)); } };
    window.__dry = true;
    const {createFilm} = await import('/src/film/film.js');
    const {nodes} = await import('/src/story/index.js');
    window.film = createFilm(document.getElementById('stage'), {quality:'high'});
    window.scenes = new Map(nodes.map(n => [n.id, n]));
    window.present = async m => {
      const node = window.scenes.get(m.node);
      window.film.black(); // so the same moment with another shot before it is staged again
      window.film.motion = true;
      window.film.shotKey = m.prev;
      window.film.show({node, state:m.state, art:m.art, line:m.line, speaker:m.speaker, text:m.text, mood:node.mood,
        choosing:m.choosing, insert:m.insert});
      await window.film.loading;
    };
  });
  await page.addScriptTag({content:`(${RAYS})()`});
  return opened;
}

// runs in the page
const RAYS = async () => {
  const T = await import('three');
  const ray = new T.Raycaster(), UP = new T.Vector3(0, 1, 0);
  const v = new T.Vector3(), box = new T.Box3(), tri = new T.Triangle(), near = new T.Vector3();
  const shown = o => { for (; o; o = o.parent) if (!o.visible) return false; return true; };
  // metres tall, lowest and highest believable, by the kind of ending object (props.js)
  const HEIGHT = {cup:[.06, .3], bandage:[.02, .12], coat:[.8, 1.25], cloth:[.3, 1.2], shoes:[.08, .35], hook:[.12, .45], lamp:[.18, .5],
    plate:[.01, .08], pot:[.15, .5], coin:[.002, .03], receiver:[.08, .7], blanket:[.03, .3], eye:[.01, .08], apron:[.5, 1.2], sieve:[.05, .15],
    rail:[.7, 1.2], basin:[.08, .25], stove:[.5, 1.2], socks:[.15, .6], sandals:[.03, .12], ledger:[.02, .1], pail:[.25, .45], bed:[.4, 1.2],
    pears:[.06, .2], tag:[.002, .03], treetub:[.5, 2], paper:[.002, .05], book:[.02, .1], wheel:[.5, 1.5], pane:[.4, 1.5], disc:[.002, .05],
    bell:[.1, .4], post:[.8, 1.6], chain:[.1, .6], tideline:[.05, .6], lilypad:[.01, .1], headset:[.05, .25], crate:[.15, .6], crank:[.1, .4],
    watch:[.01, .05], mugs:[.08, .15], deskbell:[.07, .15], plug:[.03, .25], mat:[.01, .15], ladder:[1.2, 3], glove:[.01, .06],
    shell:[.05, .25], kettle:[.15, .35], sleeve:[.3, 1.2], jar:[.1, .35], orange:[.06, .1], teachest:[.3, .7], clock:[.8, 2.2],
    lines:[.002, .05], net:[.5, 1.5], margin:[.002, .05], stamp:[.06, .18], seal:[.05, .15], spoon:[.005, .04], mic:[.2, .4], rope:[.1, .5]};
  const FLOOR = ['coat', 'bed', 'ladder', 'stove', 'post', 'pane', 'wheel', 'rail', 'treetub', 'clock']; // never on a table
  const solid = m => [].concat(m.material).some(a => a && a.visible !== false && !(a.transparent && a.opacity < .95) &&
    a.depthWrite !== false && a.colorWrite !== false && a.side !== T.BackSide && a.blending !== T.AdditiveBlending);
  const label = m => {
    const names = [];
    for (let o = m; o && names.length < 2; o = o.parent) if (o.name) names.push(o.name);
    const mat = [].concat(m.material)[0];
    const size = box.setFromObject(m).getSize(v).toArray().map(n => n.toFixed(1)).join('x');
    const at = box.getCenter(v).toArray().map(n => n.toFixed(1)).join(',');
    return `${names.join('<') || mat.name || m.geometry.type} ${size} at ${at}${mat.color ? ' #' + mat.color.getHexString() : ''}`;
  };
  /** A posed person as world triangles, once per moment (three would pose them again for every ray). */
  const bake = actor => {
    const parts = [];
    actor.root.traverse(m => {
      if (!m.isMesh || !shown(m) || !solid(m)) return;
      const {position} = m.geometry.attributes, index = m.geometry.index;
      const at = new Float32Array(position.count * 3), bounds = new T.Box3();
      for (let i = 0; i < position.count; i++) {
        m.getVertexPosition(i, v).applyMatrix4(m.matrixWorld);
        bounds.expandByPoint(v);
        v.toArray(at, i * 3);
      }
      parts.push({at, index:index ? index.array : null, count:index ? index.count : position.count, bounds, name:actor.name});
    });
    return parts;
  };
  const corner = (p, i, out) => out.fromArray(p.at, (p.index ? p.index[i] : i) * 3);
  const personHit = (p, far) => {
    if (!ray.ray.intersectsBox(p.bounds)) return Infinity;
    let best = Infinity;
    for (let i = 0; i < p.count; i += 3) {
      corner(p, i, tri.a); corner(p, i + 1, tri.b); corner(p, i + 2, tri.c);
      if (ray.ray.intersectTriangle(tri.a, tri.b, tri.c, false, near)) {
        const d = near.distanceTo(ray.ray.origin);
        if (d > .08 && d < best && d < far) best = d;
      }
    }
    return best;
  };

  window.measure = async m => {
    await window.present(m);
    window.step(30); // a second and a half into the shot, the pose settled
    let {camera, set, shot} = window.film.probe();
    if (!set || !shot) return {error:'no picture'};
    if (m.cam) { // try another camera on the same staging
      camera.position.fromArray(m.cam.p);
      camera.lookAt(new T.Vector3(...m.cam.at));
      camera.fov = m.cam.fov;
      camera.updateProjectionMatrix();
      shot = {kind:'cu', target:new T.Vector3(...m.cam.at)};
    }
    const out = {kind:shot.move ? 'move' : shot.kind || (m.ending ? 'ending' : 'fixed'), flags:[]};
    const ends = shot.move && !m.ending ? [false, true] : [false];
    for (const atRest of ends) {
      if (atRest) { window.film.motion = false; window.step(1); window.film.motion = true; }
      camera.updateMatrixWorld(true);
      set.scene.updateMatrixWorld(true);
      const eye = camera.getWorldPosition(new T.Vector3());
      const people = Object.values(set.actors).filter(a => a.root.visible);
      const baked = new Map(people.map(a => [a.name, bake(a)]));
      const bodies = new Set(Object.values(set.actors).map(a => a.root));
      const things = [];
      (function walk(o) {
        if (!o.visible || bodies.has(o)) return;
        if (o.isMesh && !o.isSkinnedMesh && solid(o)) things.push(o);
        o.children.forEach(walk);
      })(set.scene);
      const tag = atRest ? ' at the end of the move' : '';
      const flag = f => out.flags.push(f + tag);
      const blockers = new Map();
      /** Share of nine rays to a patch round \`at\` that something else stops first. */
      const blocked = (at, half, own) => {
        const right = new T.Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
        const up = new T.Vector3().setFromMatrixColumn(camera.matrixWorld, 1);
        let n = 0;
        for (const x of [-1, 0, 1]) for (const y of [-1, 0, 1]) {
          const to = at.clone().addScaledVector(right, x * half).addScaledVector(up, y * half);
          const far = eye.distanceTo(to) - .16;
          ray.set(eye, to.sub(eye).normalize());
          ray.near = .08; ray.far = far; ray.camera = camera;
          let first = Infinity, name = null;
          const hit = ray.intersectObjects(things, false)[0];
          if (hit) { first = hit.distance; name = hit.object; }
          for (const [who, parts] of baked) {
            if (who === own) continue;
            for (const p of parts) { const d = personHit(p, far); if (d < first) { first = d; name = who; } }
          }
          if (name) { n++; blockers.set(name, (blockers.get(name) ?? 0) + 1); }
        }
        return n / 9;
      };
      /** Where a head sits in the picture: centre and half sizes in -1..1. */
      const place = head => {
        const p = head.clone().project(camera);
        const depth = -head.clone().applyMatrix4(camera.matrixWorldInverse).z;
        const ry = .13 / (Math.max(.05, depth) * Math.tan(camera.fov * Math.PI / 360));
        return {x:p.x, y:p.y, rx:ry / camera.aspect, ry, front:depth > .08};
      };
      // every object placed for this picture: its size, and whether it stands where such a thing can
      for (const prop of set.scene.children.filter(o => o.userData.kind && o.userData.height !== undefined && o.visible)) {
        const {kind, height} = prop.userData, range = HEIGHT[kind];
        if (range && (height < range[0] || height > range[1])) flag(`prop ${kind} is ${height.toFixed(2)} m tall, not ${range.join(' to ')}`);
        if (FLOOR.includes(kind) && prop.position.y - set.floor > .3) flag(`prop ${kind} stands ${(prop.position.y - set.floor).toFixed(2)} m above the floor`);
      }
      // nobody in the picture without their head in it (4% in from the edge)
      if (!m.insert && !/insert|bag/.test(out.kind)) for (const person of people) {
        let inFrame = 0, total = 0;
        for (const part of baked.get(person.name)) for (let i = 0; i < part.at.length; i += 48) {
          v.fromArray(part.at, i).applyMatrix4(camera.matrixWorldInverse);
          total++;
          if (v.z > -.08) continue;
          v.applyMatrix4(camera.projectionMatrix);
          if (Math.abs(v.x) < 1 && Math.abs(v.y) < 1) inFrame++;
        }
        if (inFrame < total * .08) continue;
        const head = person.head(new T.Vector3()), q = head.clone().project(camera);
        const behind = head.applyMatrix4(camera.matrixWorldInverse).z > -.08;
        if (behind || Math.abs(q.x) > .92 || Math.abs(q.y) > .92) flag(`${person.name} in frame without a head${out.kind === 'ots' && person.name !== m.speaker.toLowerCase() ? ' (over the shoulder)' : ''}`);
      }
      const speaker = set.actors[m.speaker.toLowerCase()];
      const object = m.insert || /insert|bag/.test(out.kind);
      let aimed = shot.target ?? new T.Vector3(...shot.move.to.at); // what the picture is of, to judge what is "in front of it"
      let self = null;
      if (m.ending) { // the object is the subject
        const prop = set.scene.children.find(o => o.userData.radius && o.visible);
        if (prop) {
          const at = prop.position.clone().add(new T.Vector3(0, prop.userData.height / 2, 0));
          const index = things.filter(t => { for (let o = t; o; o = o.parent) if (o === prop) return true; return false; });
          for (const t of index) things.splice(things.indexOf(t), 1);
          aimed = at;
          out.blocked = blocked(at, Math.min(.12, prop.userData.radius * .5));
          if (out.blocked >= .34) flag('ending object blocked');
        }
      } else if (object) {
        const at = shot.target.clone();
        const distance = eye.distanceTo(at);
        out.blocked = blocked(at, .05);
        // the thing looked at may stop its own rays: only what stands well short of it counts
        const short = [...blockers.keys()].some(b => typeof b === 'string') ||
          (ray.set(eye, at.clone().sub(eye).normalize()), ray.far = distance * .6, ray.intersectObjects(things, false).length > 0);
        if (out.blocked >= .34 && short) flag('object close-up blocked');
      } else {
        const who = speaker?.root.visible ? speaker : set.actors[m.cast.includes('mara') ? 'mara' : m.cast[0]];
        const subject = who?.root.visible ? who : people[0];
        if (!subject) { flag('nobody in the picture'); }
        else {
          const head = subject.head(new T.Vector3()), p = place(head);
          aimed = head; self = subject.name;
          out.subject = subject.name;
          out.head = +p.ry.toFixed(3); // half height in -1..1 is the whole head as a share of picture height
          out.blocked = +blocked(head, .07, subject.name).toFixed(2);
          out.chest = +blocked(head.clone().addScaledVector(UP, -.38), .11, subject.name).toFixed(2);
          const spoken = Boolean(speaker?.root.visible);
          if (out.blocked >= .34) flag((spoken ? 'speaker' : subject.name) + ' head blocked');
          else if (out.chest >= .67 && out.kind !== 'ots') flag('chest blocked');
          if (spoken && (!p.front || Math.abs(p.x) > 1 || Math.abs(p.y) > 1)) flag((spoken ? 'speaker' : subject.name) + ' head outside the frame');
          else if (Math.abs(p.x) + p.rx * .7 > 1 || Math.abs(p.y) + p.ry * .7 > 1) flag('face cut by the frame edge');
          if (spoken && ['cu', 'ots', 'tight', 'choose', 'profile'].includes(out.kind) && p.ry < .09) flag('head tiny in a close shot');
          if (p.ry > .8) flag('head fills the picture');
          if (speaker && !speaker.root.visible && m.cast.includes(speaker.name)) flag('speaker is hidden');
          if (['two', 'wide', 'fixed', 'move'].includes(out.kind)) for (const other of people) {
            if (other === subject) continue;
            const h = other.head(new T.Vector3()), q = place(h);
            if (q.front && Math.abs(q.x) < 1 && Math.abs(q.y) < 1 && blocked(h, .07, other.name) >= .67) flag(other.name + ' head blocked');
          }
        }
      }
      if (m.choosing) for (const a of people) {
        const q = place(a.head(new T.Vector3()));
        if (!q.front || Math.abs(q.y) - q.ry > 1) continue;
        const in3 = (lo, hi) => q.x + q.rx > lo && q.x - q.rx < hi;
        if (in3(-1, -1 / 3)) flag(a.name + ' face in the left third while choosing');
        if (in3(1 / 3, 1)) flag(a.name + ' face in the right third while choosing');
      }
      // how much of the picture is something standing well in front of what it is a picture of
      {
        const far = eye.distanceTo(aimed) * .6;
        let n = 0;
        const fill = new Map();
        for (let i = 0; i < 9; i++) for (let j = 0; j < 5; j++) {
          ray.setFromCamera(new T.Vector2((i - 4) * .22, (j - 2) * .4), camera);
          ray.near = .08; ray.far = far; ray.camera = camera;
          const hit = ray.intersectObjects(things, false)[0];
          let first = hit ? hit.distance : Infinity, name = hit?.object ?? null;
          // over a shoulder, the listener in front is the point
          if (out.kind !== 'ots') for (const [who, parts] of baked) {
            if (who === self) continue;
            for (const part of parts) { const d = personHit(part, far); if (d < first) { first = d; name = who; } }
          }
          if (name) { n++; fill.set(name, (fill.get(name) ?? 0) + 1); }
        }
        out.foreground = +(n / 45).toFixed(2);
        if (out.foreground >= .3 && !object) {
          flag(`foreground covers ${Math.round(out.foreground * 100)}% of the frame`);
          for (const [b, k] of fill) blockers.set(b, (blockers.get(b) ?? 0) + k);
        }
      }
      // is the lens inside something, or nearly touching it
      let closest = .15, touching = null;
      const all = [...things.map(o => ({mesh:o})), ...[...baked.values()].flat().map(p => ({part:p}))];
      for (const {mesh, part} of all) {
        if (mesh?.isInstancedMesh) continue; // ponytail: instanced dressing is only checked by the sight rays
        const bounds = part ? part.bounds : box.setFromObject(mesh);
        if (bounds.distanceToPoint(eye) >= closest) continue;
        const p = part ?? {at:null, index:mesh.geometry.index?.array ?? null,
          count:mesh.geometry.index?.count ?? mesh.geometry.attributes.position.count};
        const read = part ? (i, o) => corner(p, i, o) : (i, o) => o.fromBufferAttribute(mesh.geometry.attributes.position, p.index ? p.index[i] : i).applyMatrix4(mesh.matrixWorld);
        for (let i = 0; i < p.count; i += 3) {
          read(i, tri.a); read(i + 1, tri.b); read(i + 2, tri.c);
          const d = tri.closestPointToPoint(eye, near).distanceTo(eye);
          if (d < closest) {
            const seen = near.clone().project(camera);
            const inView = Math.abs(seen.x) < 1 && Math.abs(seen.y) < 1 && near.clone().applyMatrix4(camera.matrixWorldInverse).z < -.08;
            if (inView) { closest = d; touching = part ? part.name : mesh; } else out.beside = Math.min(out.beside ?? 1, +d.toFixed(3));
          }
        }
      }
      if (touching) { out.near = +closest.toFixed(3); blockers.set(touching, (blockers.get(touching) ?? 0)); flag(`surface ${Math.round(closest * 100)} cm from the lens`); }
      for (const mesh of things) {
        if (mesh.isInstancedMesh || !box.setFromObject(mesh).containsPoint(eye)) continue;
        const sides = [].concat(mesh.material).map(a => a.side);
        [].concat(mesh.material).forEach(a => { a.side = T.DoubleSide; });
        const inside = [[.31, .93, .2], [-.8, .1, .59], [.45, -.2, -.87]].every(d => {
          ray.set(eye, new T.Vector3(...d).normalize()); ray.near = 0; ray.far = 60;
          const hits = ray.intersectObject(mesh, false).filter((h, i, list) => !i || h.distance - list[i - 1].distance > 1e-4);
          return hits.length % 2 === 1 && hits[0].face.normal.clone().transformDirection(mesh.matrixWorld).dot(ray.ray.direction) > 0;
        });
        [].concat(mesh.material).forEach((a, i) => { a.side = sides[i]; });
        if (inside) { flag('lens inside ' + label(mesh)); break; }
      }
      if (blockers.size && out.flags.some(f => f.endsWith(tag))) {
        out.by = [...blockers].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([b, n]) => (typeof b === 'string' ? b : label(b)) + ' x' + n);
      }
    }
    return out;
  };
};

// Other cameras for a moment whose speaker is covered: the mirrored side of the shot, then closer singles.
const OTHERS = async m => {
  const T = await import('three');
  await window.present(m);
  window.step(30);
  const {camera, set, shot} = window.film.probe();
  const who = set.actors[m.speaker.toLowerCase()]?.root.visible ? set.actors[m.speaker.toLowerCase()]
    : set.actors[m.cast.includes('mara') ? 'mara' : m.cast[0]];
  const A = who.head(new T.Vector3()), up = new T.Vector3(0, 1, 0);
  const other = Object.values(set.actors).find(a => a !== who && a.root.visible);
  const face = other ? other.head(new T.Vector3()).sub(A).setY(0).normalize()
    : new T.Vector3(Math.sin(who.root.rotation.y), 0, Math.cos(who.root.rotation.y));
  const side = new T.Vector3().crossVectors(up, face).normalize();
  if (side.dot(camera.position.clone().sub(A)) < 0) side.negate(); // the side the camera is on now
  const list = [];
  const add = (name, p, at, fov) => list.push({name, p:p.toArray().map(n => +n.toFixed(2)), at:at.toArray().map(n => +n.toFixed(2)), fov});
  const mirrored = camera.position.clone().sub(A);
  mirrored.addScaledVector(side, -2 * mirrored.dot(side)).add(A);
  if (shot.target) add('mirrored', mirrored, shot.target.clone().sub(A).reflect(side).add(A), camera.fov);
  for (const [angle, far, fov] of [[1.08, 2.35, 24], [.8, 1.7, 26], [.5, 1.5, 28], [1.35, 1.7, 26], [.2, 1.4, 30]]) {
    for (const s of [1, -1]) {
      const p = A.clone().addScaledVector(face, Math.cos(angle) * far).addScaledVector(side, Math.sin(angle) * far * s).addScaledVector(up, .06);
      add(`single ${angle} ${far}${s < 0 ? ' other side' : ''}`, p, A.clone().addScaledVector(face, .2 * far / 2.35).addScaledVector(up, -.12), fov);
    }
  }
  // film.js refuses a move whose line from the head to the lens meets the set, back faces and all
  const ray = new T.Raycaster();
  ray.camera = camera;
  return list.filter(({p}) => {
    const from = new T.Vector3(...p), far = A.distanceTo(from);
    ray.set(A, from.sub(A).normalize());
    ray.far = far;
    return !ray.intersectObject(set.data.group, true).some(h => h.object.isMesh && h.distance > .12 && !h.object.material?.transparent && h.object.visible && h.distance < far - .2);
  });
};

async function cure() {
  const file = resolve(out, 'moments.json');
  try { execFileSync('node', [resolve(root, 'scripts/check-scenes.mjs'), '--moments', file], {stdio:'pipe'}); }
  catch (error) { if (!existsSync(file)) throw error; }
  const all = JSON.parse(readFileSync(file, 'utf8'));
  const {browser, page} = await rayPage();
  try {
    for (const key of process.env.CURE.split(',')) {
      const variants = all.filter(m => `${m.node}:${m.line}` === key && !m.insert);
      if (!variants.length) { console.log('CURE', key, 'no such moment'); continue; }
      const cams = await page.evaluate(`(${OTHERS})(${JSON.stringify(variants[0])})`);
      let best = null;
      for (const cam of cams) {
        let worst = 0;
        const wrong = new Set();
        for (const m of variants) {
          const got = await page.evaluate(m => window.measure(m), {...m, cam});
          worst = Math.max(worst, got.blocked ?? 0);
          for (const f of got.flags) if (!/while choosing|over the shoulder/.test(f)) wrong.add(f);
        }
        if (!best || wrong.size < best.wrong.size || (wrong.size === best.wrong.size && worst < best.worst)) best = {cam, worst, wrong};
        if (!wrong.size && worst <= .22) break;
      }
      const {p, at, fov, name} = best.cam;
      const to = p.map((n, i) => +(n + (at[i] - n) * .05).toFixed(2)); // a slow step in, like the other shots
      console.log(`CURE ${key} | ${name} | covered ${best.worst.toFixed(2)} of ${variants.length} ways | ${[...best.wrong].join(', ') || 'clean'}`);
      console.log(`MOVE ${key} | move(still([${p}], [${at}]), still([${to}], [${at}]), ${fov}, 8)`);
    }
  } finally { await browser.close(); }
}

// Pictures of named moments as the film itself plays them, moves.js and all: SHOOT=node:line,...
async function shoot() {
  const file = resolve(out, 'moments.json');
  try { execFileSync('node', [resolve(root, 'scripts/check-scenes.mjs'), '--moments', file], {stdio:'pipe'}); }
  catch (error) { if (!existsSync(file)) throw error; }
  const all = JSON.parse(readFileSync(file, 'utf8'));
  const {browser, page} = await rayPage();
  try {
    await page.evaluate(() => { window.__dry = false; });
    for (const key of process.env.SHOOT.split(',')) {
      const m = all.find(m => `${m.node}:${m.line}` === key && !m.insert);
      if (!m) { console.log('SHOOT', key, 'no such moment'); continue; }
      await page.evaluate(async m => { await window.present(m); window.step(30); document.getAnimations().forEach(a => a.finish()); }, m);
      await shot(page, `${key.replace(':', '-')}.jpg`, 'canvas.film');
      console.log('SHOOT', key, await page.evaluate(() => {
        const {camera, shot} = window.film.probe();
        const round = v => v.toArray().map(n => +n.toFixed(2));
        const heads = Object.entries(window.film.probe().set.actors).filter(([, a]) => a.root.visible)
          .map(([name, a]) => [name, round(a.head(camera.position.clone())), round(a.head(camera.position.clone()).project(camera))]);
        return JSON.stringify({camera:round(camera.position), aim:shot.target && round(shot.target), fov:+camera.fov.toFixed(1), heads});
      }));
    }
  } finally { await browser.close(); }
}

// What is at a point of the picture: PROBE='node:line@x,y;x,y ...' (x and y in picture fractions; line 'end' for an ending).
async function probe() {
  const file = resolve(out, 'moments.json');
  try { execFileSync('node', [resolve(root, 'scripts/check-scenes.mjs'), '--moments', file], {stdio:'pipe'}); }
  catch (error) { if (!existsSync(file)) throw error; }
  const all = JSON.parse(readFileSync(file, 'utf8'));
  const {browser, page} = await rayPage();
  try {
    for (const spec of process.env.PROBE.split(' ')) {
      const [key, points] = spec.split('@'), [node, line] = key.split(':');
      const m = all.find(m => m.node === node && !m.insert && (line === 'end' ? m.ending : `${m.line}` === line));
      if (!m) { console.log('PROBE', key, 'no such moment'); continue; }
      console.log('PROBE', key, await page.evaluate(async ([m, points]) => {
        const T = await import('three');
        await window.present(m);
        window.step(30);
        const {camera, set} = window.film.probe();
        const scene = set.scene;
        scene.traverse(o => { if (o.name === 'city') o.raycast = T.Mesh.prototype.raycast; });
        const ray = new T.Raycaster();
        ray.camera = camera;
        const n = v => v.toArray().map(x => +x.toFixed(2));
        return points.split(';').map(p => {
          const [x, y] = p.split(',').map(Number);
          ray.setFromCamera(new T.Vector2(x * 2 - 1, 1 - y * 2), camera);
          const hit = ray.intersectObject(scene, true).find(h => h.object.isMesh && h.object.visible);
          if (!hit) return p + ' nothing';
          const g = hit.object.geometry, box = new T.Box3();
          for (const i of [hit.face.a, hit.face.b, hit.face.c]) box.expandByPoint(new T.Vector3().fromBufferAttribute(g.attributes.position, i).applyMatrix4(hit.object.matrixWorld));
          return `${p} ${hit.object.name || hit.object.material.name || hit.object.type} at [${n(hit.point)}] ${hit.distance.toFixed(1)} m, face [${n(box.min)}]..[${n(box.max)}]`;
        }).join(' | ') + ` | camera [${n(camera.position)}] | anchors ${Object.entries(set.data.anchors ?? {}).map(([k, a]) => k + ':' + (a?.p ? n(new T.Vector3(...(a.p.toArray?.() ?? a.p))) : '?')).join(' ')} | actors ${Object.entries(set.actors).filter(([, a]) => a.root.visible).map(([k, a]) => k + ' [' + n(a.root.position) + '] yaw ' + a.root.rotation.y.toFixed(2)).join(' ')}`;
      }, [m, points]));
    }
  } finally { await browser.close(); }
}

async function rays() {
  const file = resolve(out, 'moments.json');
  try { execFileSync('node', [resolve(root, 'scripts/check-scenes.mjs'), '--moments', file], {stdio:'pipe'}); }
  catch (error) { if (!existsSync(file)) throw error; }
  const all = JSON.parse(readFileSync(file, 'utf8')).map((m, index) => ({...m, index}))
    .filter(m => !only || only.test(`${m.set} ${m.node}:${m.line}${m.ending ? ' ending' : ''}`));
  const groups = [...Map.groupBy(all, m => m.set).values()].sort((a, b) => b.length - a.length);
  const lanes = Array.from({length:workers}, () => []);
  for (const group of groups) lanes.sort((a, b) => a.length - b.length)[0].push(...group);
  const measured = [];
  const started = Date.now();
  await Promise.all(lanes.filter(l => l.length).map(async lane => {
    const {browser, page, trouble} = await rayPage();
    try {
      for (const m of lane) {
        if (Date.now() > deadline) break;
        let got;
        try { got = await soon(page.evaluate(m => window.measure(m), m), 120000, m.node + ':' + m.line); }
        catch (error) { got = {error:error.message.split('\n')[0].slice(0, 160), flags:[]}; }
        if (got.error) got.flags = ['BROKEN: ' + got.error];
        measured.push({node:m.node, line:m.line, set:m.set, art:m.art, speaker:m.speaker, choosing:m.choosing, insert:m.insert, prev:m.prev, index:m.index, ...got});
        writeFileSync(resolve(out, 'rays.json'), JSON.stringify(measured));
      }
    } finally { await browser.close(); }
    if (trouble.length) console.log([...new Set(trouble)].slice(0, 5).join('\n'));
  }));
  measured.sort((a, b) => a.index - b.index);
  writeFileSync(resolve(out, 'rays.json'), JSON.stringify(measured));
  const flagged = measured.filter(m => m.flags.length);
  const kinds = {};
  for (const m of flagged) for (const f of new Set(m.flags.map(f => f.replace(/^(mara|sil|teo|ines|oda|speaker) /, '').replace(/ \d+ cm/, '').replace(/inside .*/, 'inside a mesh')))) kinds[f] = (kinds[f] ?? 0) + 1;
  console.log('\n==== RAY PASS ====');
  const lines = new Map();
  for (const m of flagged) {
    const key = [m.node, m.line, m.set, m.kind, m.subject, m.choosing, m.insert, m.flags.map(f => f.replace(/\d+/g, '')).join()].join('|');
    const had = lines.get(key);
    if (!had) lines.set(key, {...m, times:1});
    else lines.set(key, {...((m.blocked ?? 0) + (m.foreground ?? 0) > (had.blocked ?? 0) + (had.foreground ?? 0) ? m : had), times:had.times + 1});
  }
  for (const m of lines.values()) {
    console.log(`RAY | ${m.node}:${m.line} | ${m.set} | ${m.kind} ${m.subject ?? ''}${m.choosing ? ' choosing' : ''}${m.insert ? ' ' + m.insert : ''} | ${m.flags.join(', ')}` +
      ` | blocked ${m.blocked ?? '-'} head ${m.head ?? '-'} x${m.times}${m.by ? ' | by ' + m.by.join('; ') : ''}`);
  }
  console.log(JSON.stringify(kinds));
  console.log(`${measured.length}/${all.length} cameras measured in ${Math.round((Date.now() - started) / 1000)} s, ${flagged.length} flagged, ` +
    `${new Set(flagged.map(m => m.node + ':' + m.line + ':' + m.set)).size} of ${new Set(measured.map(m => m.node + ':' + m.line + ':' + m.set)).size} moments` +
    ` (${new Set(flagged.filter(m => m.flags.some(f => !/while choosing/.test(f))).map(m => m.node + ':' + m.line + ':' + m.set)).size} leaving out faces in a side third while choosing).`);

  if (process.env.RENDER === '0') return flagged.length;
  // picture only what was flagged: one per scene, shot and complaint
  const seen = new Set(), pick = flagged.filter(m => {
    const key = [m.node, m.set, m.kind, m.subject, m.flags[0]].join('|');
    return !seen.has(key) && seen.add(key);
  });
  const moments = JSON.parse(readFileSync(file, 'utf8'));
  const {browser, page} = await rayPage();
  await page.evaluate(() => { window.__dry = false; });
  const files = [];
  try {
    for (const m of pick.sort((a, b) => a.set.localeCompare(b.set))) {
      if (Date.now() > deadline) break;
      const name = `ray-${String(m.index).padStart(4, '0')}-${m.node}-${m.line}.jpg`;
      try {
        await soon(page.evaluate(async m => { await window.present(m); window.step(4); document.getAnimations().forEach(a => a.finish()); }, moments[m.index]), 150000, name);
        await shot(page, name, 'canvas.film');
        files.push([name, `${m.node}:${m.line} ${m.flags[0]}`]);
        console.log(name);
      } catch (error) { console.log(name, 'not pictured:', error.message.split('\n')[0]); }
    }
    await page.setViewportSize({width:1920, height:1080});
    for (let i = 0; i < files.length; i += 24) {
      await page.setContent('<style>body{margin:0;background:#400;display:grid;grid-template-columns:repeat(4,480px);gap:2px;font:12px monospace;color:#fff}' +
        'img{width:480px;height:202px;object-fit:contain;background:#000;display:block}</style>' +
        files.slice(i, i + 24).map(([f, l]) => `<div><img src="data:image/jpeg;base64,${readFileSync(resolve(out, f)).toString('base64')}">${l}</div>`).join(''));
      await page.screenshot({path:resolve(out, `sheet-${i / 24 + 1}.jpg`), type:'jpeg', quality:82, fullPage:true});
    }
  } finally { await browser.close(); }
  console.log(`${files.length}/${pick.length} flagged pictures.`);
  return flagged.length;
}

if (process.env.CURE) {
  await cure();
  server.close();
  process.exit(0);
}

if (process.env.PROBE) {
  await probe();
  server.close();
  process.exit(0);
}

if (process.env.SHOOT) {
  await shoot();
  server.close();
  process.exit(0);
}

if (process.env.RAYS) {
  await rays();
  server.close();
  process.exit(0);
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
