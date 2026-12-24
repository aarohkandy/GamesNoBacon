import { icon } from './ui.js';
import { mountBellRope } from './bell-rope.js';

const objects = [
  {
    id: 'pencil', x: 33, y: 38, name: 'Red pencil', title: 'The carpenter’s mark',
    note: 'Mum shaved her pencils flat on one side so they wouldn’t roll off the pipes. There’s a book stitched into the lining beneath this one.',
    action: 'Take the notebook', choice: 'seam',
  },
  {
    id: 'key', x: 69, y: 58, name: 'Post key', title: 'Number fourteen',
    note: 'Your own key to the night bag. It stuck in the lock again. One more winter of salt and it will break off in your hand.',
  },
  {
    id: 'lamp', x: 30, y: 45, name: 'Lantern', title: 'Oda Venn',
    note: 'Your mother’s name is pressed into the brass. Take her now and the bag goes back, lining and all.',
    action: 'Take her. Send the bag back', choice: 'brass',
  },
  {
    id: 'letters', x: 56, y: 60, name: 'Letters', title: 'Past due',
    note: 'Rent notices for your own street. You wrote them left-handed, turning the paper so the ink wouldn’t smudge. Venn first, then Mara. Always.',
  },
  {
    id: 'photo', x: 43, y: 59, name: 'Photograph', title: 'The ferry quay',
    note: 'Mum, you and Teo, the summer before the water. He would not let go of that wheel long enough to be photographed without it.',
  },
];

export function mountSatchel(container, { sound, onChoice, onInspect }) {
  const root = document.createElement('section');
  root.className = 'satchel';
  root.innerHTML = `<div class="bag-frame">${objects.map((o,i) => `
    <button class="object" style="left:${o.x}%;top:${o.y}%" data-object="${o.id}" aria-label="Inspect ${o.name}" aria-keyshortcuts="${i+1}" aria-pressed="false">
      <span class="point"><i></i></span><span class="tag"><b>${i+1}</b> ${o.name}</span>
    </button>`).join('')}</div>
    <div class="inspect-copy" aria-live="polite"></div>`;
  container.append(root);
  const copy = root.querySelector('.inspect-copy');
  const pins = /** @type {HTMLButtonElement[]} */ ([...root.querySelectorAll('button.object')]);
  let paused = false;
  let taking = 0;
  let active = -1;
  function putBack() {
    const previous = active;
    inspect(-1);
    pins[previous]?.focus({ preventScroll:true });
  }
  /** What is taken is seen going into the bag, and only then does the story go on. */
  function take(choice) {
    if (paused || taking) return;
    inspect(-1);
    root.dataset.taking = choice;
    root.classList.add('taking');
    copy.innerHTML = '';
    const still = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    let left = still ? 0 : 1700; // a moment for the wide picture, then the thing itself
    let last = performance.now();
    taking = window.setInterval(() => {
      const now = performance.now();
      if (!paused) left -= now - last;
      last = now;
      if (left > 0) return;
      clearInterval(taking);
      onChoice(choice);
    }, 50);
  }
  function inspect(i) {
    if (paused || taking) return;
    active = i;
    for (const [index, el] of pins.entries()) el.setAttribute('aria-pressed', String(i === index));
    const o = objects[i];
    root.classList.toggle('examining',Boolean(o));
    onInspect(o ? 'inspect-' + o.id : 'light');
    if (!o) {
      copy.innerHTML = '<span class="eyebrow">Your night bag</span><h2>Look in the bag</h2><p>Click a thing, or press 1–5, to look at it. To go on, take one: press 1 and then Enter to take the notebook from the torn lining, or press 3 and then Enter to take the last lantern.</p>';
      return;
    }
    sound.cue(o.choice ? 'reveal' : 'open');
    pins[i].classList.add('seen');
    copy.innerHTML = `<span class="eyebrow">${o.name}</span><h2>${o.title}</h2><p>${o.note}</p>
      <div class="inspection-actions">
        ${o.choice ? `<button class="action" data-take="${o.choice}">${o.action} ${icon('arrow')}</button>` : ''}
        <button class="text-link" data-search>Keep looking</button>
      </div>`;
    const action = /** @type {HTMLButtonElement} */ (copy.querySelector('[data-take]'));
    const search = /** @type {HTMLButtonElement} */ (copy.querySelector('[data-search]'));
    if (action) action.addEventListener('click', () => take(o.choice));
    search.addEventListener('click', putBack);
    (action || search).focus({ preventScroll:true });
  }
  pins.forEach((pin,i) => pin.addEventListener('click', () => inspect(active === i ? -1 : i)));
  inspect(-1);
  return {
    setPaused(value) { paused = value; },
    key(event) {
      if (event.key === 'Backspace' && active >= 0) {
        event.preventDefault();
        putBack();
        return;
      }
      if (/^[1-5]$/.test(event.key)) { event.preventDefault(); inspect(Number(event.key) - 1); }
      if (event.key === 'Enter' && !event.target.closest('button')) {
        event.preventDefault();
        if (active < 0) inspect(0);
        else copy.querySelector('button')?.click();
      }
    },
    destroy() { clearInterval(taking); root.remove(); },
  };
}

export function mountBell(container, { onChoice }) {
  const root = document.createElement('section');
  root.className = 'bell-action';
  root.innerHTML = `<button class="rope" aria-label="Pull the bell rope" aria-keyshortcuts="Space"><span class="grip">${icon('down')}</span></button>
    <div class="ring-instruction"><span class="eyebrow">The market gates</span>
    <h2>Pull down to ring the bell</h2><p>Drag the loop or hold Space to open the gates.</p>
    <button class="text-link" data-wait aria-keyshortcuts="W"><kbd aria-hidden="true">W</kbd> Give the watchman time ${icon('chevron')}</button></div>`;
  container.append(root);
  const dropHands = mountBellRope(root, () => Number(root.style.getPropertyValue('--pull')) || 0);
  const rope = /** @type {HTMLButtonElement} */ (root.querySelector('button.rope'));
  let start = null;
  let held = 0;
  let frame = 0;
  let paused = false;
  function pull(fraction) {
    if (paused) return;
    root.style.setProperty('--pull',String(Math.min(1, Math.max(0, fraction))));
    if (fraction >= 1) {
      paused = true;
      onChoice('pull');
    }
  }
  function cancel() {
    start = null;
    held = 0;
    cancelAnimationFrame(frame);
    root.style.setProperty('--pull','0');
  }
  function tick() {
    if (paused || !held) return;
    pull((performance.now() - held)/850);
    if (!paused) frame = requestAnimationFrame(tick);
  }
  function begin() {
    if (paused || held) return;
    held = performance.now();
    tick();
  }
  rope.addEventListener('pointerdown', e => {
    e.preventDefault();
    rope.setPointerCapture(e.pointerId);
    start = e.clientY;
    begin();
  });
  rope.addEventListener('pointermove', e => {
    if (start === null || e.clientY < start + 6) return;
    held = 0;
    pull((e.clientY - start) / Math.max(46,innerHeight * .125));
  });
  for (const name of ['pointercancel','pointerup','lostpointercapture']) rope.addEventListener(name, cancel);
  rope.addEventListener('click', e => { if (!e.detail) pull(1); });
  const wait = () => { if (!paused) onChoice('wait'); };
  root.querySelector('[data-wait]').addEventListener('click', wait);
  const release = e => { if (e.code === 'Space') cancel(); };
  window.addEventListener('keyup', release);
  window.addEventListener('blur', cancel);
  return {
    key(event) {
      if (event.code === 'Space' && !event.target.closest('[data-wait]')) {
        event.preventDefault(); begin();
      }
      if (event.key.toLowerCase() === 'w' && !event.repeat) { event.preventDefault(); wait(); }
    },
    setPaused(value) { paused = value; cancel(); },
    destroy() {
      paused = true;
      cancel();
      window.removeEventListener('keyup', release);
      window.removeEventListener('blur', cancel);
      dropHands();
      root.remove();
    },
  };
}
