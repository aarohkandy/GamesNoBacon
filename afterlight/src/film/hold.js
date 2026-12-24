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
  // start, drop and stop: a hand that comes from somewhere else than the button (patch.js, the plug dragged onto it)
  return {start:() => press('drag'), drop:() => release('drag'), stop:cancel, dispose() { cancel(); done = true; abort.abort(); }};
}

// Playing inside the picture (moments.js says where and on what). The prompt always stands at the bottom
// centre, in the dark under the picture; the thing itself answers in the picture (acts.js).
//   hold   press and keep pressing          let    hold, then let go
//   turn   draw a circle, or hold an arrow  knock  three presses
//   catch  one press, as the thing arrives: too early or too late and it goes in the water
//   haul   pull while the wave falls; pull against it and it runs through your glove
//   heavy  turn it round; let go and it turns back (with `steady`: a wheel that cannot fail, and stops)
// Nothing finishes by itself while you play. After NUDGE seconds without a hand the people react and the
// hint comes back; after GIVE_UP the story goes on without you, and the picture shows who did it.
export { MOMENTS } from './moments.js';
export const NUDGE = 12, GIVE_UP = 25;
/** One throw: how long it flies, how early and late a press still catches it, when the next one comes.
    Calm is slower and wider. */
export const CATCH = {fly:1.5, early:.4, late:.3, again:2.2, misses:4};
export const CALM_CATCH = {fly:2.4, early:.9, late:.8, again:2.2, misses:4};
/** The swell: the first half rises (wait), the second falls (pull). */
export const SWELL = {period:2.6, calm:3.8, grace:.4, slips:3};
const HOW = {look:'Press E or click', hold:'Hold the mouse or Space', let:'Hold, then let go',
  turn:'Drag in a circle, or hold an arrow', knock:'Press Space or click, three times', catch:'Press Space or click as it reaches you',
  haul:'Hold while the wave falls. Let go as it rises', heavy:'Circle it, or hold an arrow. Let go and it turns back'};
const TOUCH = {look:'Tap', hold:'Press and hold', let:'Hold, then let go', turn:'Draw a circle', knock:'Tap three times',
  catch:'Tap as it reaches you', haul:'Hold while the wave falls. Let go as it rises', heavy:'Draw circles. Let go and it turns back'};
const STEADY = {how:'Hold the mouse or Space, or circle it', touch:'Press and hold, or draw circles'};
const touching = () => typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;

/**
 * One action on screen. onProgress(p, done, {down, flight, swell}) on every frame; onEvent(name) for what
 * happens to it: press, release, throw, miss, slip, slam, help, lost, nudge, giveup. onDone({by, slips})
 * once: by 'hand' when the player did it, 'story' when somebody else had to.
 */
export function mountAct(screen, {kind, verb:short, what = '', steady = 0, slow = 0, stay = false, reducedMotion = false,
  onProgress = /** @type {(p:number, done:boolean, state:{down:boolean, flight:number, swell:number}) => void} */ (() => {}),
  onEvent = /** @type {(name:string) => void} */ (() => {}),
  onDone = /** @type {(result:{by:'hand'|'story', slips:number}) => void} */ (() => {})}) {
  const verb = what ? `${short} ${what}` : short;
  const root = document.createElement('button');
  root.type = 'button';
  root.className = 'act';
  root.dataset.kind = kind;
  const how = steady ? (touching() ? STEADY.touch : STEADY.how) : (touching() ? TOUCH : HOW)[kind];
  root.innerHTML = `<svg viewBox="0 0 44 44" aria-hidden="true"><circle cx="22" cy="22" r="19"/><circle class="fill" cx="22" cy="22" r="19" pathLength="1"/></svg>
    <span class="verb">${verb}</span><small>${how}</small>`;
  const picture = onProgress; // a picture that throws does not hold the story
  onProgress = (...args) => { try { picture(...args); } catch (error) { console.warn('Afterlight action picture', error); } };
  screen.append(root);
  const word = root.querySelector('.verb'), hint = root.querySelector('small'), abort = new AbortController();
  const signal = abort.signal;
  const seconds = {look:2.2, hold:1.8, let:1.4}[kind] ?? 1.8;
  const calm = Boolean(reducedMotion), toss = calm ? CALM_CATCH : CATCH, period = calm ? SWELL.calm : SWELL.period;
  let p = 0, down = false, keys = 0, angle = null, turned = 0, started = false, ready = false, done = false, paused = false;
  let idle = 0, nudged = false, story = -1, slips = 0, peak = 0, against = 0, helped = false, lost = false;
  let t = 0, thrown = 0, resting = 0, spent = false, knocked = -1;
  let last = performance.now(), frame = 0;
  const falling = () => (t % period) / period >= .5;
  const finish = by => {
    if (done) return;
    done = true;
    onProgress(1, true, {down:false, flight:1, swell:0});
    root.classList.add('done');
    abort.abort();
    onDone({by, slips});
  };
  const giveUp = () => {
    if (story >= 0 || done) return;
    story = 0;
    down = false;
    keys = 0;
    root.classList.add('story');
    onEvent('giveup');
  };
  const wrong = name => {
    slips++;
    onEvent(name);
    if (slips >= (name === 'slip' ? SWELL.slips : name === 'miss' ? toss.misses : Infinity)) giveUp();
  };
  const full = add => {
    p = Math.min(1, p + add);
    if (p > .999) finish('hand');
  };
  const start = () => {
    if (done || story >= 0) return;
    idle = 0;
    nudged = false;
    root.classList.remove('nudge');
    if (!down) onEvent('press');
    down = true;
    if (kind === 'knock') {
      if (t - knocked < .12) return;
      knocked = t;
      onEvent('knock');
      full(1 / 3 + .001);
    } else if (kind === 'catch') {
      if (resting > 0 || spent) return; // nothing in the air, or the hand is already out
      spent = true;
      const off = thrown - toss.fly;
      if (off >= -toss.early && off <= toss.late) finish('hand');
    } else if (kind === 'haul' && calm) { // one press is one pull
      if (falling()) full(.34);
      else { p = Math.max(0, p - .2); wrong('slip'); }
    } else if (kind === 'heavy' && calm && !steady) full(.26);
    else if (calm) finish('hand');
    else if (kind === 'look') started = true;
  };
  const stop = () => {
    const was = down;
    down = false;
    angle = null;
    against = 0;
    if (was) onEvent('release');
    if (ready) finish('hand'); // let go
  };
  function step(dt, real) {
    t += dt;
    if (story >= 0) { // somebody else does it, and we watch
      story += real;
      p = Math.min(1, p + real / 2);
      if (kind === 'catch') thrown = Math.min(toss.fly, thrown + real);
      if (steady && !lost && p >= steady) { lost = true; onEvent('lost'); }
      onProgress(p, false, {down:false, flight:thrown / toss.fly, swell:0});
      root.style.setProperty('--p', String(p));
      if (story >= 2.2) finish('story');
      return;
    }
    const pressed = down || keys > 0;
    if (!pressed) idle += real;
    if (!nudged && idle > NUDGE) {
      nudged = true;
      root.classList.add('nudge');
      hint.hidden = false;
      onEvent('nudge');
    }
    if (!stay && idle > GIVE_UP) return giveUp(); // `stay`: nobody else can do this one
    let flight = 0, swell = 0, go = true;
    if (kind === 'look') p += started ? dt / seconds : 0;
    else if (kind === 'turn') p += keys ? dt * .55 : 0;
    else if (kind === 'hold' || kind === 'let') { if (!ready) p = Math.max(0, p + (down ? dt / seconds : -dt / .6)); }
    else if (kind === 'catch') {
      if (resting > 0) {
        resting -= dt;
        flight = 1 + Math.min(1, 1 - resting / toss.again); // 1..2: into the water and back to her
        if (resting <= 0) { thrown = 0; spent = false; onEvent('throw'); }
        go = false;
      } else {
        thrown += dt;
        flight = thrown / toss.fly;
        const off = thrown - toss.fly;
        go = off >= -toss.early && off <= toss.late;
        if (off > toss.late) { resting = toss.again; wrong('miss'); }
      }
    } else if (kind === 'haul') {
      go = falling();
      swell = Math.sin(t / period * Math.PI * 2);
      if (pressed && !calm) {
        if (go) { against = 0; p += dt * .34; }
        else if ((against += dt) > SWELL.grace) { // it runs through the glove
          down = false;
          keys = 0;
          against = 0;
          p = Math.max(0, p - .22);
          wrong('slip');
        }
      } else if (!calm) p = Math.max(0, p - dt * .04);
    } else if (kind === 'heavy' && steady) { // it goes while both of you pull, and then it will not
      // `slow`: that many seconds of holding, all the way; circling adds little, so nobody spins past it
      if (pressed) p += slow ? dt / slow : dt * (p < steady ? .22 : .13);
      p += slow ? turned * .06 : turned;
      turned = 0;
      if (!lost && p >= steady) { lost = true; onEvent('lost'); }
    } else if (kind === 'heavy') {
      if (keys) p += dt * (helped ? .5 : .34);
      else if (!down && !calm) p -= dt * (helped ? .1 : .24);
      p += turned * (helped ? 1.5 : 1);
      turned = 0;
      p = Math.max(0, Math.min(1, p));
      peak = Math.max(peak, p);
      if (p === 0 && peak > .3) { // all the way back, and it slams
        peak = 0;
        wrong('slam');
        if (slips >= 2 && !helped) { helped = true; onEvent('help'); }
      }
    }
    p = Math.max(0, Math.min(1, p));
    if (done) return;
    if (kind === 'catch' || kind === 'haul') {
      const say = kind === 'catch' ? (go ? 'Now' : verb) : (go ? verb : 'Wait');
      if (word.textContent !== say) word.textContent = say;
      root.dataset.beat = go ? 'go' : 'wait';
    }
    if (kind === 'let' && p === 1 && !ready) { ready = true; word.textContent = 'Release'; }
    if (ready && idle > GIVE_UP) return finish('story');
    root.classList.toggle('down', down || keys > 0);
    onProgress(p, false, {down:down || keys > 0, flight, swell});
    root.style.setProperty('--p', String(p));
    if (p > .999 && kind !== 'let' && kind !== 'catch') finish('hand');
  }
  const tick = now => {
    if (done || !root.isConnected) return;
    // waiting is counted in real seconds, however few frames are drawn; the hand's own work is not
    const real = Math.min(2, (now - last) / 1000);
    last = now;
    frame = requestAnimationFrame(tick); // first, so that nothing thrown below stops the loop
    if (!paused) step(Math.min(.1, real), real);
    if (done) cancelAnimationFrame(frame);
  };
  frame = requestAnimationFrame(tick);
  // the whole picture is the button, so nobody has to aim; menus and other buttons keep working
  const mine = target => root.contains(target) || Boolean(target.closest?.('#screen .dialogue'));
  const on = (type, fn) => window.addEventListener(type, fn, {capture:true, signal});
  // a long press on a touch screen holds the thing, not the words under the finger
  on('contextmenu', e => { if (mine(e.target)) e.preventDefault(); });
  on('selectstart', e => { if (down) e.preventDefault(); });
  const words = screen.querySelector?.('.dialogue');
  if (words) {
    words.style.touchAction = 'none';
    signal.addEventListener('abort', () => { words.style.touchAction = ''; });
  }
  const circling = kind === 'turn' || kind === 'heavy';
  on('pointerdown', e => {
    if (paused || e.button !== 0 || !mine(e.target)) return;
    e.preventDefault();
    angle = null;
    start();
  });
  on('pointermove', e => {
    if (!down || paused || !circling) return;
    // round the middle of the picture, which is where the thing is
    const next = Math.atan2(e.clientY - innerHeight / 2, e.clientX - innerWidth / 2);
    if (angle !== null) {
      const by = Math.abs(Math.atan2(Math.sin(next - angle), Math.cos(next - angle))) / (Math.PI * (kind === 'heavy' ? 3.5 : 2.5));
      if (kind === 'heavy') turned += by; else p = Math.min(1, p + by);
      idle = 0;
    }
    angle = next;
  });
  on('pointerup', () => { if (down) stop(); });
  on('pointercancel', () => { down = false; angle = null; });
  root.addEventListener('click', e => {
    e.preventDefault();
    e.stopPropagation();
    if (e.detail === 0) finish('hand'); // a screen reader's press
  }, {signal});
  const holds = key => key === 'e' || key === ' ' || key === 'enter' || (circling && key.startsWith('arrow'));
  on('keydown', e => {
    const key = e.key.toLowerCase();
    if (paused || e.metaKey || e.ctrlKey || e.altKey || !holds(key)) return;
    e.preventDefault();
    e.stopPropagation();
    if (e.repeat) return;
    start();
    // a wheel that fights goes round on the arrows; Space only holds it where it is
    if (kind === 'turn' || (kind === 'heavy' && key.startsWith('arrow'))) keys++;
  });
  on('keyup', e => {
    if (!holds(e.key.toLowerCase())) return;
    e.preventDefault();
    if (kind === 'turn' || (kind === 'heavy' && e.key.toLowerCase().startsWith('arrow'))) keys = Math.max(0, keys - 1);
    stop();
  });
  window.addEventListener('blur', () => { down = false; keys = 0; }, {signal});
  return {
    get done() { return done; },
    setPaused(value) { paused = value; if (value) { down = false; keys = 0; } last = performance.now(); },
    dispose() { done = true; cancelAnimationFrame(frame); abort.abort(); root.remove(); },
  };
}
