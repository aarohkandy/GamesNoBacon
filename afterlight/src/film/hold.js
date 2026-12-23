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
