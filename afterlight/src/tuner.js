const LOW = 6000;
const HIGH = 6600;
const TARGET = 6420;
const LOCK = 0.85;
const SWEEP = 264;

const clamp = (n, a, b) => Math.min(b, Math.max(a, n));
const angle = hz => SWEEP * ((hz - LOW) / (HIGH - LOW) - .5);
const dialText = hz => String(hz).replace(/^(\d)/, '$1,');

// Time advances only while the set is live. One second of lock is valuable
// even when a frame was dropped, but cannot be awarded after the deadline.
export class Receiver {
  frequency = 6120;
  held = 0;
  result = null;
  assisted = false;

  constructor(seconds) {
    if (!Number.isFinite(seconds) || seconds < 0) throw new RangeError('Invalid tuning time');
    this.left = seconds === 0 ? Infinity : seconds;
  }

  get offset() { return TARGET - this.frequency; }
  get tuned() { return Math.abs(this.offset) <= 6; }
  get strength() { return 1 / (1 + (this.offset / 72) ** 2); }
  get step() {
    const distance = Math.abs(this.offset);
    return distance > 64 ? 25 : distance > 18 ? 10 : 3;
  }

  tune(frequency) {
    if (this.result) return;
    this.assisted = false;
    this.frequency = clamp(Math.round(frequency), LOW, HIGH);
    if (!this.tuned) this.held = 0;
  }

  tick(dt) {
    if (this.result) return this.result;
    const elapsed = Math.min(this.left, Math.max(0, dt));
    let stableTime = elapsed;
    if (this.assisted) {
      // Ease to the exact carrier before counting assisted lock time.
      const distance = Math.abs(this.offset);
      const rate = 340;
      this.frequency += Math.sign(this.offset) * Math.min(distance, elapsed * rate);
      stableTime = Math.max(0, elapsed - distance / rate);
    }
    if (this.tuned) this.held += stableTime;
    this.left -= elapsed;
    if (this.held >= LOCK) this.result = 'signal';
    else if (this.left <= 0) this.result = 'miss';
    return this.result;
  }
}

function dialMarkup() {
  const ticks = [];
  for (let i = 0; i <= 60; i++) {
    const rotate = angle(LOW + i * 10);
    const major = i % 10 === 0;
    ticks.push(`<path transform="rotate(${rotate})" d="M0 -87V-${major ? 101 : i % 5 ? 91 : 95}" stroke-width="${major ? 1.6 : .8}"/>`);
    if (major) {
      ticks.push(`<text transform="rotate(${rotate}) translate(0 -114) rotate(${-rotate})" y="4">${(6 + i / 100).toFixed(1)}</text>`);
    }
  }
  return `<svg class="at-scale" viewBox="-128 -128 256 256" aria-hidden="true">
    <g class="at-graduations">${ticks.join('')}</g>
    <path class="at-target" transform="rotate(${angle(TARGET)})" d="M-4 -103H4L0 -94Z M0 -91V-83"/>
    <circle r="82" class="at-track"/>
    <circle r="82" class="at-acquired" transform="rotate(-90)" pathLength="1" stroke-dasharray="1" stroke-dashoffset="1"/>
  </svg>
  <div class="at-knob"><div class="at-bezel"><div class="at-brass"></div></div></div>
  <div class="at-spindle"><i></i></div>`;
}

function tunerMarkup(timed) {
  return `<div class="at-instrument">
    <header>
      <div><div class="at-label">Sil’s boat &nbsp; / &nbsp; Shortwave</div><h2>Call the fleet</h2></div>
      ${timed ? `<div class="at-clock" role="timer" aria-label="Seconds remaining"><svg viewBox="0 0 46 46" aria-hidden="true">
        <circle cx="23" cy="23" r="21"/><circle class="at-countdown" cx="23" cy="23" r="21" pathLength="1" stroke-dasharray="1"/>
        </svg><span></span></div>` : ''}
    </header>
    <p class="at-goal">Find the volunteer boats on <strong>6,420 kHz</strong>.</p>
    <div class="at-receiver">
      <div class="at-display">
        <div class="at-band"><span></span> <small>kHz</small></div>
        <div class="at-signal" role="status" aria-live="polite"></div>
      </div>
      <svg class="at-scope" viewBox="0 0 172 60" preserveAspectRatio="none" aria-hidden="true">
        <path class="at-grid" d="M0 30H172 M0 15H172 M0 45H172 M43 0V60 M86 0V60 M129 0V60"/>
        <path class="at-wave"/>
      </svg>
    </div>
    <div class="at-controls">
      <button class="at-down" type="button" aria-label="Lower frequency"><span></span></button>
      <div class="at-dial" tabindex="0" role="slider" aria-label="Tuning dial. Find 6,420 kilohertz" aria-valuemin="${LOW}" aria-valuemax="${HIGH}">
        ${dialMarkup()}
      </div>
      <button class="at-up" type="button" aria-label="Raise frequency"><span></span></button>
    </div>
    <p class="at-instructions"><span>Drag the dial or use ← →</span> &nbsp;·&nbsp; Hold the signal steady</p>
    <div class="at-actions">
      <button class="at-leave" type="button">Leave the radio</button>
      <button class="at-auto" type="button"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M1 12h4l3-7 4 14 4-14 3 7h4"/></svg>Auto-tune</button>
    </div>
  </div>`;
}

function waveform(t, strength) {
  let path = '';
  for (let x = 0; x <= 172; x += 2) {
    const noise = Math.sin(x * 1.1 + t * 27) * Math.cos(x * 2.3 - t * 13) * 15
      + Math.sin(x * .91 - t * 8) * 4;
    const signal = Math.sin(x * .19 - t * 5) * 19 + Math.sin(x * .38 - t * 10) * 4;
    const y = 30 + noise * (1 - strength) + signal * strength;
    path += (x === 0 ? 'M' : 'L') + x + ' ' + y.toFixed(1);
  }
  return path;
}

/** Mount over the wheelhouse still. The host owns pause menus and navigation. */
export function mountTuner(container, { sound, seconds = 18, onChoice }) {
  const radio = new Receiver(seconds);
  const root = document.createElement('section');
  root.className = 'at-root';
  root.setAttribute('aria-label', 'Shortwave radio');
  root.innerHTML = tunerMarkup(Boolean(seconds));
  container.append(root);
  const part = selector => root.querySelector('.at-' + selector);
  const dial = /** @type {HTMLElement} */ (part('dial'));
  const band = part('band span');
  const status = part('signal');
  const clock = part('clock span');
  const arc = part('countdown');
  const wave = part('wave');
  const progress = part('acquired');
  const auto = part('auto');
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const events = new AbortController();
  const listen = (element, name, handler) => element.addEventListener(name, handler, { signal: events.signal });
  let paused = false;
  let done = false;
  let drag = null;
  let previous = performance.now();
  let elapsed = 0;
  let nextDraw = 0;
  let request = 0;
  let warned = false;
  let tuned = false;
  let lastFrequency = -1;
  let lastTick = -1;

  function destroy() {
    done = true;
    cancelAnimationFrame(request);
    events.abort();
    root.remove();
  }

  function finish(outcome) {
    if (done || paused) return;
    destroy();
    sound.cue(outcome === 'signal' ? 'reveal' : outcome === 'miss' ? 'timeout' : 'close');
    onChoice(outcome);
  }

  function render() {
    const frequency = Math.round(radio.frequency);
    if (frequency !== lastFrequency) {
      band.textContent = dialText(frequency);
      dial.setAttribute('aria-valuenow', String(frequency));
      dial.setAttribute('aria-valuetext', dialText(frequency) + ' kilohertz');
      dial.style.setProperty('--at-angle', angle(frequency) + 'deg');
      root.style.setProperty('--at-strength', String(.62 + .38 * radio.strength));
      if (lastFrequency >= 0 && elapsed - lastTick > .11) {
        sound.cue('hover');
        lastTick = elapsed;
      }
      lastFrequency = frequency;
    }
    const state = radio.tuned ? 'Signal found' : radio.assisted ? 'Scanning…'
      : radio.offset > 0 ? 'Tune higher ↗' : 'Tune lower ↙';
    if (status.textContent !== state) status.textContent = state;
    if (tuned !== radio.tuned) {
      tuned = radio.tuned;
      root.classList.toggle('at-tuned', tuned);
      if (tuned) sound.cue('select');
    }
    progress.setAttribute('stroke-dashoffset', String(1 - Math.min(1, radio.held / LOCK)));
    if (clock) {
      const count = String(Math.ceil(radio.left)).padStart(2, '0');
      if (clock.textContent !== count) clock.textContent = count;
      arc.setAttribute('stroke-dashoffset', String(1 - radio.left / seconds));
      if (radio.left <= 5 && !warned) {
        warned = true;
        root.classList.add('at-urgent');
        sound.cue('warning');
      }
    }
    wave.setAttribute('d', waveform(reduced ? 0 : elapsed, radio.strength));
  }

  function update() {
    const now = performance.now();
    const dt = (now - previous) / 1000;
    previous = now;
    elapsed += dt;
    const outcome = radio.tick(dt);
    if (outcome) finish(outcome);
    return !outcome;
  }

  function frame() {
    if (done || paused || !update()) return;
    if (elapsed >= nextDraw) {
      render();
      nextDraw = elapsed + 1 / 30;
    }
    request = requestAnimationFrame(frame);
  }

  function setPaused(value) {
    if (done || paused === value) return;
    paused = value;
    // The host has already suspended story input. Accrue the last live
    // fraction of a frame, then deliver any pending result after resuming.
    if (paused) update();
    root.inert = paused;
    drag = null;
    cancelAnimationFrame(request);
    if (!paused) {
      previous = performance.now();
      request = requestAnimationFrame(frame);
    }
  }

  function move(frequency) {
    if (done || paused || !update()) return;
    radio.tune(frequency);
    auto.removeAttribute('aria-pressed');
    render();
  }

  function nudge(direction) {
    move(radio.frequency + direction * radio.step);
  }

  listen(window, 'keydown', event => {
    if (paused || done || event.altKey || event.ctrlKey || event.metaKey) return;
    const direction = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[event.key];
    if (!direction) return;
    event.preventDefault();
    event.stopPropagation();
    if (!event.repeat || !radio.tuned) nudge(direction);
  });
  listen(dial, 'pointerdown', event => {
    if (paused || done || drag || event.button !== 0) return;
    const box = dial.getBoundingClientRect();
    const x = event.clientX - box.left - box.width / 2;
    const y = event.clientY - box.top - box.height / 2;
    const outer = Math.hypot(x, y) > box.width * .32;
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY, box, outer, moved: false, fine: radio.frequency };
    dial.setPointerCapture(event.pointerId);
    dial.focus({ preventScroll: true });
    if (outer) point(event);
  });

  function point(event) {
    const { box } = drag;
    const x = event.clientX - box.left - box.width / 2;
    const y = event.clientY - box.top - box.height / 2;
    const degrees = Math.atan2(x, -y) * 180 / Math.PI;
    if (Math.abs(degrees) <= SWEEP / 2 + 8) move(LOW + (degrees / SWEEP + .5) * (HIGH - LOW));
  }

  listen(dial, 'pointermove', event => {
    if (drag?.id !== event.pointerId) return;
    if (drag.outer) return point(event);
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) < 3) return;
    drag.moved = true;
    drag.x = event.clientX;
    drag.y = event.clientY;
    const sensitivity = .3 + .7 * (1 - radio.strength);
    drag.fine = clamp(drag.fine + (dx - dy) * 580 / drag.box.width * sensitivity, LOW, HIGH);
    move(drag.fine);
  });
  listen(dial, 'pointerup', event => {
    if (drag?.id !== event.pointerId) return;
    if (!drag.outer && !drag.moved) nudge(event.clientX < drag.box.left + drag.box.width / 2 ? -1 : 1);
    drag = null;
  });
  listen(dial, 'lostpointercapture', () => { drag = null; });
  listen(part('down'), 'click', () => nudge(-1));
  listen(part('up'), 'click', () => nudge(1));
  listen(part('leave'), 'click', () => { if (!paused && !done && update()) finish('leave'); });
  listen(auto, 'click', () => {
    if (paused || done || radio.assisted || !update()) return;
    radio.assisted = true;
    auto.setAttribute('aria-pressed', 'true');
    sound.cue('radio');
    render();
  });

  sound.cue('radio');
  render();
  request = requestAnimationFrame(frame);
  return { destroy, setPaused };
}
