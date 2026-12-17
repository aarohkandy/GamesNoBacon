const meterTicks = Array.from({ length: 31 }, (_, i) => {
  const major = i % 5 === 0;
  return `<path transform="rotate(${(i - 15) * 3.8} 75 84)" d="M75 17v${major ? 9 : 4}" stroke-width="${major ? 1.8 : .8}"/>`;
}).join('');

function hardware() {
  return `<div class="as-feed" aria-hidden="true"><i></i><span>Mains</span></div>
    <div class="as-meter" aria-hidden="true">
      <svg viewBox="0 0 150 90">
        <path d="M18 47A68 68 0 0 1 132 47" stroke-width="1.3"/>
        ${meterTicks}
        <path class="as-limit" d="M112 27A68 68 0 0 1 132 47"/>
        <text x="75" y="54">V</text>
        <path class="as-needle" d="M75 84V13"/>
        <path class="as-meter-axis" d="M58 90a17 17 0 1 1 34 0"/>
      </svg>
    </div>
    <svg class="as-cord" aria-hidden="true">
      <path class="as-cord-shade"/><path class="as-cord-edge"/>
      <path class="as-cord-insulation"/><path class="as-cord-ridge"/><path class="as-cord-sheen"/>
    </svg>
    <button type="button" class="as-plug" aria-label="Patch cable. Drag to a socket or press to cycle stations.">
      <i class="as-stem"></i><i class="as-collar"></i><i class="as-grip"></i>
    </button>`;
}

function layout(choices) {
  return `<div class="as-assembly">
    <h2>One live circuit</h2>
    <p class="as-guide">Drag the plug to a socket, or choose a line with <span>1–3</span>.</p>
    <div class="as-panel">
      <div class="as-trim" aria-hidden="true"><i></i><i></i><i></i><i></i></div>
      <div class="as-bank" role="group" aria-label="Outgoing lines">
        ${choices.map((choice, i) => `<button type="button" class="as-port" data-choice="${choice.id}"
          aria-keyshortcuts="${i + 1}" aria-pressed="false" aria-label="${choice.label}. ${choice.hint}">
          <span class="as-plate"><span class="as-bulb"></span><b>0${i + 1}</b>${choice.label}</span>
          <span class="as-socket"><i></i></span>
        </button>`).join('')}
      </div>
      ${hardware()}
    </div>
    <div class="as-action">
      <p class="as-route" aria-live="polite"><span>Line open</span><strong>Choose one station to power.</strong></p>
      <button class="as-confirm" type="button" disabled>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2v9M6.7 5.4a9 9 0 1 0 10.6 0"/></svg>
        Send power
      </button>
    </div>
  </div>`;
}

function center(element, box) {
  const bounds = element.getBoundingClientRect();
  return { x: bounds.left + bounds.width / 2 - box.left, y: bounds.top + bounds.height / 2 - box.top };
}

/** A patch is reversible until the player closes the main circuit. */
export function mountSwitchboard(container, { sound, onChoice, choices }) {
  const root = document.createElement('section');
  root.className = 'as-root';
  root.setAttribute('aria-label', 'Works distribution switchboard');
  root.innerHTML = layout(choices);
  container.append(root);
  const part = name => /** @type {HTMLElement} */ (root.querySelector('.as-' + name));
  const panel = part('panel');
  const plug = part('plug');
  const feed = part('feed');
  const ports = [...root.querySelectorAll('button.as-port')];
  const sockets = ports.map(port => port.querySelector('.as-socket'));
  const cord = root.querySelectorAll('.as-cord path');
  const confirm = /** @type {HTMLButtonElement} */ (part('confirm'));
  const label = part('route span');
  const hint = part('route strong');
  const events = new AbortController();
  const listen = (el, name, fn) => el.addEventListener(name, fn, { signal: events.signal });
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let paused = false;
  let done = false;
  let selected = -1;
  let drag = null;
  let pointer = null;
  let animation = 0;
  let metrics;

  function destination() {
    return selected < 0 ? metrics.rest : metrics.sockets[selected];
  }

  function draw(position) {
    pointer = position;
    const { x, y } = position;
    const { source, box } = metrics;
    const dx = x - source.x;
    const slack = Math.min(box.height * .22, 82);
    // Gravity bends the patch cord below its clamps. Pull in a little slack
    // when the far socket stretches the cable across the board.
    const bottom = Math.min(box.height * .943, Math.max(source.y, y) + slack);
    const midX = source.x + dx * .52;
    const span = dx * .48;
    const d = `M${source.x} ${source.y}
      C${source.x} ${bottom} ${midX - span} ${bottom} ${midX} ${bottom}
      S${x} ${bottom} ${x} ${y}`;
    cord.forEach(path => path.setAttribute('d', d));
    plug.style.left = x + 'px';
    plug.style.top = y + 'px';
  }

  function measure() {
    cancelAnimationFrame(animation);
    const box = panel.getBoundingClientRect();
    metrics = {
      box,
      source: center(feed, box),
      rest: { x: box.width * .49, y: box.height * .725 },
      sockets: sockets.map(socket => center(socket, box)),
    };
    draw(destination());
  }

  function settle() {
    cancelAnimationFrame(animation);
    const from = pointer;
    const to = destination();
    if (reduced || paused) return draw(to);
    const start = performance.now();
    function step(now) {
      const t = Math.min(1, Math.max(0, (now - start) / 225));
      const ease = t * (2 - t);
      draw({
        x: from.x + ease * (to.x - from.x),
        y: from.y + ease * (to.y - from.y) - Math.sin(Math.PI * t) * 13,
      });
      if (t < 1) animation = requestAnimationFrame(step);
    }
    animation = requestAnimationFrame(step);
  }

  function preview(index) {
    ports.forEach((port, i) => port.classList.toggle('as-over', i === index));
  }

  function patch(index) {
    if (done || paused || index < 0 || index >= choices.length) return;
    selected = index;
    const choice = choices[index];
    ports.forEach((port, i) => port.setAttribute('aria-pressed', String(i === index)));
    root.classList.add('as-connected');
    confirm.disabled = false;
    confirm.setAttribute('aria-label', 'Send power to ' + choice.label);
    label.textContent = 'Line 0' + (index + 1) + ' · ' + choice.label;
    hint.textContent = choice.hint;
    sound.cue('select');
    settle();
  }

  function drop(commit) {
    if (!drag) return;
    const { id, target, moved } = drag;
    drag = null;
    if (plug.hasPointerCapture(id)) plug.releasePointerCapture(id);
    root.classList.remove('as-dragging');
    preview(-1);
    if (commit && moved && target >= 0) patch(target);
    else if (commit && !moved) patch((selected + 1) % ports.length);
    else settle();
  }

  const observer = new ResizeObserver(measure);
  observer.observe(panel);
  measure();
  listen(window, 'resize', measure);
  listen(window, 'keydown', event => {
    if (done || paused || drag || event.altKey || event.metaKey || event.ctrlKey) return;
    const digit = ['1', '2', '3'].indexOf(event.key);
    const shift = { ArrowLeft: -1, ArrowDown: 1, ArrowRight: 1, ArrowUp: -1 }[event.key];
    if (digit < 0 && !shift) return;
    event.preventDefault();
    event.stopPropagation();
    if (event.repeat) return;
    const index = digit >= 0 ? digit : selected < 0 ? (shift > 0 ? 0 : ports.length - 1)
      : (selected + shift + ports.length) % ports.length;
    patch(index);
    confirm.focus({ preventScroll: true });
  });

  ports.forEach((port, i) => {
    listen(port, 'click', () => {
      patch(i);
      if (!paused && !done) confirm.focus({ preventScroll: true });
    });
    listen(port, 'pointerenter', () => {
      if (!drag && !paused && !done) sound.cue('hover');
    });
  });

  listen(plug, 'pointerdown', event => {
    if (done || paused || drag || event.button !== 0) return;
    measure();
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY, moved: false, target: -1 };
    plug.setPointerCapture(event.pointerId);
  });
  listen(plug, 'pointermove', event => {
    if (event.pointerId !== drag?.id) return;
    if (!drag.moved && Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < 5) return;
    drag.moved = true;
    root.classList.add('as-dragging');
    const { box } = metrics;
    const x = Math.min(box.width - 16, Math.max(16, event.clientX - box.left));
    const y = Math.min(box.height - 40, Math.max(25, event.clientY - box.top));
    draw({ x, y });
    const closest = metrics.sockets.findIndex(socket =>
      Math.abs(x - socket.x) < box.width * .15 && y < socket.y + box.height * .2);
    if (closest === drag.target) return;
    drag.target = closest;
    preview(closest);
    if (closest >= 0) sound.cue('hover');
  });
  listen(plug, 'pointerup', event => { if (event.pointerId === drag?.id) drop(true); });
  listen(plug, 'lostpointercapture', () => drop(false));
  listen(plug, 'pointercancel', () => drop(false));
  listen(plug, 'click', event => {
    // Native keyboard activation has no preceding pointer gesture.
    if (!event.detail) patch((selected + 1) % ports.length);
  });
  listen(confirm, 'click', () => {
    if (paused || done || drag || selected < 0) return;
    destroy();
    sound.cue('reveal');
    onChoice(choices[selected].id);
  });

  function setPaused(value) {
    if (done || value === paused) return;
    paused = value;
    root.inert = paused;
    drop(false);
    measure();
  }

  function destroy() {
    if (done) return;
    done = true;
    observer.disconnect();
    events.abort();
    cancelAnimationFrame(animation);
    root.remove();
  }
  return { destroy, setPaused };
}
