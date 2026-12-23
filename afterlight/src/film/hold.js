// Hold on, let go, tap. choice.hold = {mode:'keep'|'let', seconds} or {mode:'taps', taps}.
// Director wiring (main.js):
//  1. After decision() builds the buttons, for each offered choice with choice.hold:
//       holds.push(bindHold(screen.querySelector(`[data-choice="${c.id}"]`), c, {reducedMotion:reduced(),
//         onCommit:() => take(c.id), onProgress:(p, down) => { held = down; /* show p in the world */ }}));
//  2. clearView(): holds.splice(0).forEach(h => h.dispose()); held = false;
//  3. Timer pause: hold.js never touches the clock. In startClock's tick, subtract only while not held:
//       if (!held) clock.remaining -= (now - clock.now) / 1000;   clock.now = now;
// The existing click and keydown handlers need no change: the button's click is swallowed here and
// its keys are preventDefault-ed before main.js sees them. Nothing is drawn: show p on the hand, wax
// or throttle (existing sounds that fit: sound.voyage(p) then voyage(null), sound.cue('ink'), 'rotate').
// Keys: the button's own number at any time; Space or Enter while the button has focus.
// keep commits when full. let fills, then commits on release. Releasing early cancels. taps count
// presses at any pace. reducedMotion, or a click with no pointer (screen reader): one press commits.

export function bindHold(button, choice, {
  onProgress = /** @type {(p:number, down:boolean) => void} */ (() => {}), onCommit, reducedMotion = false,
}) {
  const {mode, seconds, taps} = choice.hold;
  const abort = new AbortController();
  let source = null, start = 0, frame = 0, count = 0, done = false;
  const gone = () => done || !button.isConnected || Boolean(button.closest('[inert]'));
  const filled = () => Math.min(1, (performance.now() - start) / (seconds * 1000));
  const listen = (target, type, fn, capture = true) =>
    target.addEventListener(type, fn, {capture, signal:abort.signal});

  function stop() { source = null; cancelAnimationFrame(frame); }
  function commit() { stop(); done = true; onProgress(1, false); onCommit(); }
  function cancel() { if (source) { stop(); onProgress(0, false); } }
  function tick() {
    if (!source) return;
    if (gone()) return cancel();
    const p = filled();
    if (p === 1 && mode === 'keep') return commit();
    onProgress(p, true);
    frame = requestAnimationFrame(tick);
  }
  function press(by) {
    if (source || gone()) return;
    if (reducedMotion) return commit();
    if (mode === 'taps') return ++count >= taps ? commit() : onProgress(count / taps, false);
    source = by;
    start = performance.now();
    onProgress(0, true);
    frame = requestAnimationFrame(tick);
  }
  function release(by) {
    if (source !== by) return;
    // a full hold released before the next frame still counts
    if (!gone() && filled() === 1) commit(); else cancel();
  }

  listen(button, 'pointerdown', e => { if (e.button === 0 && !reducedMotion) press('pointer'); });
  listen(window, 'pointerup', () => release('pointer'));
  listen(window, 'pointercancel', () => { if (source === 'pointer') cancel(); });
  listen(button, 'contextmenu', e => e.preventDefault());
  listen(button, 'click', e => {
    e.preventDefault();
    e.stopPropagation();
    if ((reducedMotion || e.detail === 0) && !gone()) commit();
  });
  listen(window, 'keydown', e => {
    if (e.metaKey || e.ctrlKey || e.altKey || gone()) return;
    const number = button.querySelector('.number')?.textContent.trim();
    if (e.key !== number && !((e.key === ' ' || e.key === 'Enter') && e.target === button)) return;
    e.preventDefault();
    if (!e.repeat) press(e.code);
  });
  listen(window, 'keyup', e => {
    if (e.key === ' ' && e.target === button) e.preventDefault();
    release(e.code);
  });
  // not capture: only the window losing focus, not focus moving between elements
  listen(window, 'blur', cancel, false);

  button.style.touchAction = 'none';
  button.style.userSelect = 'none';
  if (!reducedMotion) {
    button.setAttribute('aria-description',
      mode === 'taps' ? `Press ${taps} times` : mode === 'let' ? 'Hold, then release' : 'Press and hold');
  }
  return {dispose() { cancel(); done = true; abort.abort(); }};
}

// Playing inside the picture. Four actions, taught once each: LOOK (press), WALK (walk.js),
// HOLD (press and hold), TURN (draw a circle, or hold the arrows). One verb stands beside the thing.
// scene:line -> the things done there. target is what film.js points the hand at; world what it moves;
// paper a sheet taken into the hand.
export const MOMENTS = {
  'returns:1':[{kind:'hold', verb:'Open', target:'lantern', world:'shutter'}],
  'notebook:0':[{kind:'look', verb:'Look', paper:'order'}],
  'notebook:1':[{kind:'hold', verb:'Peel', target:'poster', world:'peel'}],
  'postage:0':[{kind:'look', verb:'Look', paper:'tag'}],
  'postage:1':[{kind:'hold', verb:'Peel', target:'poster', world:'peel'}],
  'wick:1':[{kind:'hold', verb:'Catch', target:'line', world:'line'}],
  'wick:2':[{kind:'turn', verb:'Plug in', target:'engine', world:'plug'}],
  'wick:5':[{kind:'look', verb:'Look', paper:'photo'}],
  'wick:6':[{kind:'look', verb:'Look', paper:'order'}],
  'recording:1':[{kind:'let', verb:'Hold on', target:'wheel', world:'release'}],
  'recording:3':[{kind:'hold', verb:'Pull', target:'rope', world:'bell'}, {kind:'turn', verb:'Turn', target:'wheel', world:'together'}],
};
const HOW = {look:'Press E or click', hold:'Hold the mouse or Space', let:'Hold, then let go', turn:'Drag in a circle, or hold an arrow'};
const taught = kind => { try { return localStorage.getItem('afterlight.taught.' + kind) === '1'; } catch { return false; } };
const learn = kind => { try { localStorage.setItem('afterlight.taught.' + kind, '1'); } catch { /* private window */ } };

/** One action on screen. at() = {x, y} of the thing in the screen's pixels, or null. With offer:true it is
    only there to be taken: it blocks nothing and answers only to E or its own button. */
export function mountAct(screen, {kind, verb, at = () => null, offer = false, reducedMotion = false,
  onProgress = /** @type {(p:number, done:boolean) => void} */ (() => {}), onDone = () => {}}) {
  const root = document.createElement('button');
  root.type = 'button';
  root.className = 'act';
  root.dataset.kind = kind;
  root.innerHTML = `<svg viewBox="0 0 44 44" aria-hidden="true"><circle cx="22" cy="22" r="19"/><circle class="fill" cx="22" cy="22" r="19" pathLength="1"/></svg>
    <span class="verb">${verb}</span>${taught(kind) ? '' : `<small>${HOW[kind]}</small>`}`;
  screen.append(root);
  const word = root.querySelector('.verb'), abort = new AbortController();
  const signal = abort.signal;
  const seconds = {look:2.2, hold:1.8, let:1.4, turn:1}[kind];
  let p = 0, down = false, keys = 0, angle = null, started = false, ready = false, done = false, paused = false;
  let idle = 0, last = performance.now(), frame = 0;
  const finish = () => {
    if (done) return;
    done = true;
    learn(kind);
    onProgress(1, true);
    root.classList.add('done');
    abort.abort();
    onDone();
  };
  const start = () => {
    idle = 0;
    if (kind === 'look') started = true;
    down = true;
    if (reducedMotion) finish();
  };
  const stop = () => {
    down = false;
    angle = null;
    if (ready) finish(); // let go
  };
  const tick = now => {
    if (done || !root.isConnected) return;
    const dt = Math.min(.1, (now - last) / 1000);
    last = now;
    const point = at();
    if (point) root.style.translate = `${point.x}px ${point.y}px`;
    if (!paused) {
      idle += dt;
      // nobody is kept waiting: the story does it itself in the end
      if (!offer && idle > 14) { started = down = true; if (kind === 'turn') keys = 1; }
      if (kind === 'look') p += started ? dt / seconds : 0;
      else if (kind === 'turn') p += keys ? dt * .55 : 0;
      else if (!ready) p = Math.max(0, p + (down ? dt / seconds : -dt / .6));
      p = Math.min(1, p);
      if (kind === 'let' && p === 1 && !ready) { ready = true; word.textContent = 'Let go'; }
      if (ready && idle > 14) finish();
      onProgress(p, false);
      root.style.setProperty('--p', String(p));
      if (p === 1 && kind !== 'let') { finish(); return; }
    }
    frame = requestAnimationFrame(tick);
  };
  frame = requestAnimationFrame(tick);
  // the whole picture is the button, so nobody has to aim; menus and other buttons keep working
  const mine = target => offer ? root.contains(target) : root.contains(target) || Boolean(target.closest?.('#screen .dialogue'));
  const on = (type, fn) => window.addEventListener(type, fn, {capture:true, signal});
  on('pointerdown', e => {
    if (paused || e.button !== 0 || !mine(e.target)) return;
    e.preventDefault();
    angle = null;
    start();
  });
  on('pointermove', e => {
    if (!down || kind !== 'turn' || paused) return;
    const box = root.getBoundingClientRect();
    const next = Math.atan2(e.clientY - box.y - box.height / 2, e.clientX - box.x - box.width / 2);
    if (angle !== null) {
      p = Math.min(1, p + Math.abs(Math.atan2(Math.sin(next - angle), Math.cos(next - angle))) / (Math.PI * 2.5));
      idle = 0;
    }
    angle = next;
  });
  on('pointerup', () => { if (down) stop(); });
  on('pointercancel', () => { down = false; angle = null; });
  root.addEventListener('click', e => {
    e.preventDefault();
    e.stopPropagation();
    if (e.detail === 0) finish(); // a screen reader's press
    else if (offer) started = true;
  }, {signal});
  const holds = key => key === 'e' || (!offer && (key === ' ' || key === 'enter' || (kind === 'turn' && key.startsWith('arrow'))));
  on('keydown', e => {
    const key = e.key.toLowerCase();
    if (paused || e.metaKey || e.ctrlKey || e.altKey || !holds(key)) return;
    e.preventDefault();
    e.stopPropagation();
    if (e.repeat) return;
    if (kind === 'turn') keys++;
    start();
  });
  on('keyup', e => {
    if (!holds(e.key.toLowerCase())) return;
    e.preventDefault();
    keys = Math.max(0, keys - 1);
    stop();
  });
  window.addEventListener('blur', () => { down = false; keys = 0; }, {signal});
  return {
    offer,
    get done() { return done; },
    setPaused(value) { paused = value; if (value) { down = false; keys = 0; } last = performance.now(); },
    dispose() { done = true; cancelAnimationFrame(frame); abort.abort(); root.remove(); },
  };
}
