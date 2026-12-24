// Runs the pieces of the night (index.js) between story lines, and gives each one its ctx.
// The game shows every story line itself; a piece never redraws, skips or replays one.
import { PIECES, due, key, OPEN } from './index.js';
import { LINES } from './lines.js';
import { bindHold, mountAct } from '../film/hold.js';
import { dialogueId } from '../dialogue-id.js';
import { lineSeconds, speakerColour } from '../ui.js';

/**
 * @typedef {{node?:string, line?:number|'commit'}} Moment
 * @typedef {{id:string, at:Moment[]|'ending', stub?:boolean, if?:(state:any, node:any) => boolean,
 *   run:(ctx:any) => Promise<{marks?:string[]}|void>}} Piece
 */

const STORE = 'afterlight.night', SEEN = 'afterlight.night.seen';
const IDLE = 14; // nobody is kept waiting: a required action does itself
const MARK = /^[a-z]+$/;

const read = (name, fallback) => {
  try { return JSON.parse(localStorage.getItem(name)) ?? fallback; } catch { return fallback; }
};
const write = (name, value) => {
  try { localStorage.setItem(name, JSON.stringify(value)); } catch { /* private window: this page's memory only */ }
};

/**
 * What this path has already played and the marks still to be written onto the next choice.
 * getPath: the choices taken so far. A new path starts clean.
 */
export function createLedger(getPath) {
  let data = null;
  const current = () => {
    const path = JSON.stringify(getPath());
    if (data?.path !== path) {
      const stored = read(STORE, null);
      data = stored?.path === path ? stored : {path, done:[], marks:[]};
    }
    return data;
  };
  return {
    done:() => current().done,
    marks:() => [...current().marks],
    finish(id, marks = []) {
      const now = current();
      now.done = [...new Set([...now.done, id])];
      now.marks = [...new Set([...now.marks, ...marks.filter(m => MARK.test(m))])];
      write(STORE, now);
    },
    reset() {
      data = null;
      try { localStorage.removeItem(STORE); } catch { /* nothing stored then */ }
    },
  };
}

const aborted = () => new DOMException('The piece was stopped', 'AbortError');

/**
 * Runs one piece with its ctx. Always resolves: {marks} when it ends by itself or fails, {marks:[], stopped:true}
 * when `signal` aborts. Everything ctx starts is taken away again before it resolves.
 *   env: {root, film, voice, sound, prefs:{}, voiced, node, line, choice, state, history, forced, show()}
 */
export async function runPiece(piece, env, signal) {
  const {root, film, voice, sound, prefs = {}, node, line} = env;
  const reducedMotion = !prefs.motion;
  const frames = new Set(), cleanups = new Set(), pauses = new Set();
  let paused = Boolean(env.paused?.()), raf = 0, last = 0, time = 0, blocked = false, world = null;

  const tick = now => {
    raf = requestAnimationFrame(tick);
    const real = last ? Math.min(2, (now - last) / 1000) : 0, dt = Math.min(.25, real); // waits are real seconds
    last = now;
    if (paused || document.hidden) return;
    time += dt;
    for (const fn of [...frames]) {
      try { fn(dt, time, real); } catch (error) { console.warn('Afterlight night frame', piece.id, error); frames.delete(fn); }
    }
  };
  if (typeof requestAnimationFrame === 'function') raf = requestAnimationFrame(tick);

  /** A promise of the piece's: it dies (rejects) when the piece is stopped, so nothing after its await runs. */
  const during = executor => new Promise((resolve, reject) => {
    if (signal.aborted) { reject(aborted()); return; }
    const stop = () => reject(aborted());
    signal.addEventListener('abort', stop, {once:true});
    executor(value => { signal.removeEventListener('abort', stop); resolve(value); }, reject);
  });
  const onFrame = fn => { frames.add(fn); return () => frames.delete(fn); };
  const element = (tag, className, html = '', into = root) => {
    const el = document.createElement(tag);
    el.className = className;
    el.innerHTML = html;
    into.append(el);
    return el;
  };
  const listen = (target, type, fn, options) => {
    target.addEventListener(type, fn, options);
    const off = () => target.removeEventListener(type, fn, options);
    cleanups.add(off);
    return off;
  };
  const wait = seconds => during(done => {
    let left = seconds;
    const off = onFrame((dt, _, real) => { left -= real; if (left <= 0) { off(); done(); } });
  });

  // ---- words ----
  let saying = null;
  const quiet = () => { saying?.(); };
  // stopped from outside: the voice goes at once, before whatever comes next starts its own
  signal.addEventListener('abort', () => { if (saying) voice?.stop(); saying = null; }, {once:true});
  function say(name, {mood = node?.mood, gap = .25} = {}) {
    // a key from LINES, or a [speaker, text] pair for a line already recorded in the story
    const pair = typeof name === 'string' ? LINES[name] : name;
    if (!pair) return Promise.reject(new Error('No night line: ' + name));
    const [speaker, text] = pair;
    quiet();
    if (signal.aborted) return Promise.reject(aborted());
    const recorded = env.catalog?.[dialogueId(speaker, text)] || 0;
    const heard = Boolean(recorded && env.voiced && prefs.voices && !prefs.muted && prefs.volume && prefs.voiceVolume);
    env.screen?.toggleAttribute('data-unvoiced', !heard);
    root.querySelector('.night-said')?.remove();
    const said = element('div', 'night-said subtitle', `<span class="speaker" style="color:${speakerColour(speaker)}">${speaker}</span><span class="spoken">${text}</span>`);
    said.setAttribute('aria-live', 'polite');
    said.classList.toggle('blocked', blocked);
    film.speak?.(speaker, text, mood); // before the audio starts, so the mouth and the lip track find it
    if (env.voiced && prefs.voices) voice?.start(speaker, text);
    const length = recorded ? recorded + gap : lineSeconds(text);
    return during(done => {
      let age = 0, off = () => {};
      const finish = () => {
        if (saying !== cut) return;
        saying = null;
        off();
        said.remove();
        done();
      };
      const cut = () => { voice?.stop(); finish(); };
      saying = cut;
      off = onFrame((dt, _, real) => { age += real; if (age >= length && !voice?.speaking) finish(); });
      // already read: a click on the words, or Enter, goes on
      said.addEventListener('click', () => { if (!paused && !blocked) cut(); });
    });
  }
  /** The other end cannot be heard (the talk key is down): voice off, words as dashes. */
  function block(on) {
    blocked = Boolean(on);
    voice?.setVolume(blocked ? 0 : env.volume?.() ?? 0);
    root.querySelector('.night-said')?.classList.toggle('blocked', blocked);
  }
  let tipLine = null;
  function tip(text) {
    tipLine?.remove();
    tipLine = text ? element('p', 'night-tip', text) : null;
    tipLine?.setAttribute('role', 'status');
  }
  /** Writing, in the story's hand: never a speaker's subtitle. Returns the card; .remove() puts it away. */
  function writing(text, by = '') {
    return element('div', 'night-writing', `<p>${text}</p>${by ? `<small>${by}</small>` : ''}`);
  }

  // ---- hands ----
  /** One button: resolves on press. idle: seconds after which it presses itself (0: never). */
  function button(label, {idle = IDLE, className = '', into = root} = {}) {
    return during(done => {
      const el = element('button', 'night-btn ' + className, label, into);
      el.type = 'button';
      let age = 0, off = () => {};
      const press = () => { if (paused) return; off(); el.remove(); sound?.cue('select'); done(); };
      el.addEventListener('click', press);
      if (idle) off = onFrame((dt, _, real) => { age += real; if (age >= idle) press(); });
    });
  }
  /** A tray of cards, keys 1 to 9. Resolves with the index. After `idle` seconds the first one is taken (0: never). */
  function cards(list, {idle = IDLE} = {}) {
    return during(done => {
      const tray = element('div', 'night-cards');
      let age = 0, off = () => {}, unkey = () => {};
      const take = i => { if (paused) return; off(); unkey(); tray.remove(); sound?.cue('select'); done(i); };
      list.forEach((card, i) => {
        const {label, hint = ''} = typeof card === 'string' ? {label:card} : card;
        const el = element('button', 'night-card', `<span class="number">${i + 1}</span><span><strong>${label}</strong>${hint ? `<small>${hint}</small>` : ''}</span>`, tray);
        el.type = 'button';
        el.addEventListener('click', () => take(i));
      });
      unkey = listen(window, 'keydown', e => {
        const i = Number(e.key) - 1;
        if (!e.repeat && i >= 0 && i < list.length) { e.preventDefault(); take(i); }
      });
      if (idle) off = onFrame((dt, _, real) => { age += real; if (age >= idle) take(0); });
    });
  }
  /** Hold (or let go, or tap) a button, as choices do (bindHold). Resolves when done; after `idle` seconds it does itself. */
  function hold(el, {mode = 'keep', seconds = 1.2, taps = 3, onProgress = /** @type {(p:number, down:boolean) => void} */ (() => {}), idle = IDLE} = {}) {
    return during(done => {
      let age = 0, down = false, off = () => {};
      el.setAttribute('data-hold', mode);
      const finish = () => { off(); bound.dispose(); el.removeAttribute('data-hold'); el.style.removeProperty('--held'); done(); };
      const bound = bindHold(el, {hold:{mode, seconds, taps}}, {
        reducedMotion,
        onProgress:(p, isDown) => { down = isDown; age = 0; el.style.setProperty('--held', String(p)); onProgress(p, isDown); },
        onCommit:finish,
      });
      cleanups.add(() => bound.dispose());
      if (idle) off = onFrame((dt, _, real) => { if (!down) age += real; if (age >= idle) { onProgress(1, false); finish(); } });
    });
  }
  const putDown = () => { world?.ui.dispose(); world?.thing?.end(); world = null; };
  /** A verb in the picture: want = a MOMENTS entry {kind, verb, target|paper}; target may be a Vector3. */
  function act(want) {
    putDown();
    return during(done => {
      const thing = film.act?.(want);
      const ui = mountAct(root, {...want, at:thing?.at ?? (() => ({x:root.clientWidth / 2, y:root.clientHeight * .62})), reducedMotion,
        onProgress:(p, finished) => thing?.progress(p, finished),
        onDone:() => {
          sound?.cue(want.kind === 'turn' ? 'rotate' : 'select');
          wait(want.kind === 'look' ? 1.2 : .7).then(() => { ui.dispose(); done(); }, () => {});
        }});
      ui.setPaused(paused);
      world = {ui, thing};
    });
  }

  // ---- the picture ----
  const added = [];
  async function direct(name, cast) {
    putDown();
    const set = await during((done, fail) => film.direct(name, cast, {node, state:env.state}).then(done, fail));
    if (signal.aborted) throw aborted();
    return set;
  }
  /** Add a mesh of the piece's own; it leaves with the piece (ctx.keep: at the next scene instead). */
  function add(object, into) {
    into.add(object);
    added.push(object);
    return object;
  }

  const seen = read(SEEN, []);
  const ctx = {
    node, line, choice:env.choice, state:env.state, history:env.history, prefs, reducedMotion, signal, root,
    timers:{off:0, long:2}[prefs.timers] ?? 1,
    marks:env.marks ?? [],
    seen:seen.includes(piece.id),
    renderer:film.renderer,
    say, quiet, block, tip, writing, button, cards, hold, act, direct, add, wait,
    show:() => during(done => { putDown(); Promise.resolve(env.show?.()).then(done, done); }),
    cam:(pos, look, fov = 35, seconds = 0) => { film.cam?.(pos, look, fov, seconds); },
    screen:point => film.screen?.(point) ?? null,
    pick:(event, objects) => film.pick?.(event, objects) ?? null,
    keep:object => { const i = added.indexOf(object); if (i >= 0) added.splice(i, 1); film.keep?.(object, node?.id); },
    cue:name => sound?.cue(name),
    sound,
    frame:onFrame,
    listen,
    get paused() { return paused; },
    onPause:fn => { pauses.add(fn); return () => pauses.delete(fn); },
    /** finish now, as Skip does: no marks */
    skip:() => env.skip?.(),
  };
  env.controls?.({
    setPaused(value) {
      paused = Boolean(value);
      world?.ui.setPaused(paused);
      for (const fn of pauses) fn(paused);
    },
    key(event) {
      // Enter goes past a line already read; on a button it presses the button instead
      if (!saying || blocked || paused || event.defaultPrevented || event.repeat) return;
      if (!['Enter', 'ArrowRight', ' '].includes(event.key) || /** @type {Element} */ (event.target).closest?.('button')) return;
      event.preventDefault();
      quiet();
    },
  });
  if (ctx.seen && env.skip) {
    const skip = element('button', 'night-skip', 'Skip');
    skip.type = 'button';
    skip.setAttribute('data-skip', '');
    skip.addEventListener('click', () => env.skip());
  }

  try {
    const result = await during((done, fail) => piece.run(ctx).then(done, fail));
    if (!seen.includes(piece.id)) write(SEEN, [...seen, piece.id]);
    return {marks:result?.marks ?? []};
  } catch (error) {
    if (signal.aborted) return {marks:[], stopped:true};
    console.warn('Afterlight night piece failed', piece.id, error);
    return {marks:[]};
  } finally {
    if (raf) cancelAnimationFrame(raf);
    frames.clear();
    for (const off of cleanups) off();
    putDown();
    quiet();
    if (blocked) block(false);
    for (const object of added) object.removeFromParent();
    film.release?.();
  }
}

/**
 * The night, as main.js sees it.
 *   game(): the Game now. show(): stages the node's own picture for the line. The rest are main.js's own things.
 */
export function createNight({game, film, voice, sound, catalog, voiced, prefs, screen, app, show, volume, warn = console.warn}) {
  const ledger = createLedger(() => game().serialize().path);
  let forced = '', all = false; // all: a local test plays pieces that are not open yet
  const state = () => {
    const now = game().state;
    return {bonds:now.bonds, flags:{...now.flags, ...Object.fromEntries(ledger.marks().map(mark => [mark, true]))}};
  };
  const api = {
    /** The piece that runs before this line is shown (or at 'commit' / 'ending'), or null. */
    due:line => due({node:game().node, line, state:state(), done:ledger.done(), forced, open:all ? null : OPEN}),
    marks:ledger.marks,
    reset:ledger.reset,
    /**
     * Run it in the screen. Returns main.js's `interaction` ({key, setPaused, destroy}); done() is called when the
     * story goes on. destroy() (menu, another scene) stops it and records nothing: it starts again next time.
     */
    start(piece, {line, choice, done}) {
      const node = game().node, id = key(piece, node.id, line);
      const root = document.createElement('div');
      root.className = 'night';
      root.dataset.piece = piece.id;
      screen.append(root);
      app.dataset.night = piece.id;
      const stop = new AbortController();
      let controls = null, paused = false, gone = false;
      // a prompt of the piece's own that nobody answers: nothing pressed and nothing new on screen for 35 s ends it
      let since = performance.now();
      const stir = () => { since = performance.now(); };
      const ears = new AbortController();
      const watch = new MutationObserver(stir);
      watch.observe(root, {childList:true, subtree:true, characterData:true});
      for (const type of ['pointerdown', 'pointermove', 'keydown', 'keyup']) window.addEventListener(type, stir, {capture:true, signal:ears.signal});
      const idler = setInterval(() => {
        if (paused || document.hidden || voice?.speaking) stir();
        else if (performance.now() - since > 35000) stop.abort();
      }, 1000);
      const rest = () => { clearInterval(idler); watch.disconnect(); ears.abort(); };
      runPiece(piece, {
        root, film, voice, sound, catalog, voiced, prefs, screen, node, line, choice, volume,
        state:state(), marks:ledger.marks(), history:game().history, show,
        paused:() => paused,
        controls:value => { controls = value; },
        skip:() => stop.abort(),
      }, stop.signal).then(result => {
        if (gone) return;
        gone = true;
        rest();
        ledger.finish(id, result.marks);
        if (piece.id === forced) forced = '';
        root.remove();
        delete app.dataset.night;
        done();
      }).catch(error => warn('Afterlight night could not finish', error));
      return {
        key:event => controls?.key(event),
        setPaused(value) { paused = value; controls?.setPaused(value); },
        destroy() {
          if (gone) return;
          gone = true;
          rest();
          stop.abort();
          root.remove();
          delete app.dataset.night;
        },
      };
    },
    /**
     * Local testing: ?piece=seven&flags=ledger,played[&node=…&line=…] is a save standing where that piece begins,
     * reached by real choices. Flags no choice gives are kept as marks. Returns the save, or null.
     */
    jump(search, Game, nodes) {
      const params = new URLSearchParams(search), name = params.get('piece') ?? '';
      const piece = PIECES.find(p => p.id === name);
      all = Boolean(piece) || params.has('node') || params.get('night') === 'all';
      if (!piece && !params.get('node')) return null;
      const save = findSave(Game, nodes, piece, {node:params.get('node'), line:params.get('line'),
        flags:(params.get('flags') ?? '').split(',').filter(Boolean)});
      if (!save) { warn('Afterlight night: nowhere to jump to for ' + search); return null; }
      forced = piece?.id ?? '';
      ledger.reset();
      if (save.marks.length) write(STORE, {path:JSON.stringify(save.save.path), done:[], marks:save.marks});
      return save.save;
    },
  };
  return api;
}

/** Breadth-first through the story for a path to the piece's node whose state has the flags (as many as choices give). */
export function findSave(Game, nodes, piece, {node = null, line = null, flags = []} = {}) {
  const first = piece && piece.at !== 'ending' ? piece.at[0] : null;
  const target = node ?? first?.node;
  const byId = new Map(nodes.map(n => [n.id, n]));
  const has = (state, flag) => Boolean(state.flags[flag]) || Object.values(state.flags).includes(flag);
  // walked on flags and bonds alone, as the engine applies a choice; the engine checks the path at the end
  const start = new Game(nodes);
  const queue = [{id:start.node.id, state:start.state, path:[]}], seen = new Set();
  let best = null, bestScore = -1;
  for (let i = 0; i < queue.length; i++) {
    const {id, state, path} = queue[i], scene = byId.get(id);
    if (target ? id === target : scene.ending) {
      const score = flags.filter(flag => has(state, flag)).length;
      if (score > bestScore) { best = {path, state, scene}; bestScore = score; }
      if (score === flags.length) break;
    }
    for (const choice of scene.choices) {
      if (choice.when && !choice.when(state)) continue;
      const bonds = {...state.bonds};
      for (const [name, delta] of Object.entries(choice.bond ?? {})) bonds[name] += delta;
      const next = {id:choice.to, state:{flags:{...state.flags, ...choice.set}, bonds}, path:[...path, choice.id]};
      const same = next.id + JSON.stringify(next.state);
      if (!seen.has(same)) { seen.add(same); queue.push(next); }
    }
  }
  if (!best) return null;
  const {path, state, scene} = best, length = scene.lines.length;
  const wanted = line ?? (piece?.at === 'ending' ? length - 1 : first?.line === 'commit' ? length : first?.line ?? 0);
  return {
    save:{version:1, path, line:Math.min(length, Number(wanted)), discoveries:[path], endings:[], endingPaths:{}, edition:2},
    marks:flags.filter(flag => MARK.test(flag) && !has(state, flag)),
  };
}
