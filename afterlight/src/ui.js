const paths = {
  map: '<path d="M4 5h5l5 7h6M4 19h5l5-7M4 5v14"/><circle cx="4" cy="5" r="2"/><circle cx="4" cy="19" r="2"/><circle cx="20" cy="12" r="2"/>',
  notes: '<path d="M5 3h14v18H5zM8 3v18m3-13h5m-5 4h5"/>',
  voice: '<path d="M4 10v4m4-8v12M12 3v18m4-15v12m4-8v4"/>',
  silent: '<path d="M4 10v4m4-5v9m4-5v8m4-15v7m4-3v4M3 3l18 18"/>',
  pause: '<path d="M8 5v14m8-14v14" stroke-width="2.7"/>',
  sound: '<path d="M3 9h4l5-4v14l-5-4H3zm13-1a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14"/>',
  mute: '<path d="M3 9h4l5-4v14l-5-4H3zm13 0 6 6m-6 0 6-6"/>',
  full: '<path d="M4 10V4h6m4 0h6v6m0 4v6h-6m-4 0H4v-6"/>',
  exit: '<path d="M10 4v6H4m16 0h-6V4m0 16v-6h6M4 14h6v6"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  back: '<path d="M20 12H4m7 7-7-7 7-7"/>',
  chevron: '<path d="m8 5 7 7-7 7"/>',
  arrow: '<path d="M3 12h17m-7-7 7 7-7 7"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>',
  check: '<path d="m4 12 5 5L20 6"/>',
  up: '<path d="M12 21V4M6 10l6-6 6 6"/>',
  down: '<path d="M12 3v17M6 14l6 6 6-6"/>',
  loop: '<path d="M4 11a8 8 0 1 1 1.5 6M4 4v7h7"/>',
  play: '<path d="M7 4v16l12-8z"/>',
  lantern: '<path d="M4 19h16m-14 0L8 8h8l2 11M6 8l6-5 6 5m-6 3v5M3 12h1m16 0h1"/>',
};
export const icon = name => `<svg class="glyph" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name]}</svg>`;
export const tool = (id, name, label) => `<button class="tool" data-do="${id}" title="${label}" aria-label="${label}">${icon(name)}</button>`;
export const num = n => String(n).padStart(2, '0');
export const dynamic = (value, state) => typeof value === 'function' ? value(state) : value;
export const mark = `<svg class="mark" viewBox="0 0 96 76" fill="none" stroke="currentColor" stroke-width="1.3" aria-hidden="true">
  <path d="M48 1v18m-4-3h8m-10 7 6-5 6 5M41 25h14m-12 1-3 31m13-31 3 31m-18 0h20m-12-2 2-22 2 22M48 62v11"/>
  <path d="M3 39l36-11L9 33m84 6L57 28l30 5M18 50l19-6m-14 9 14-5m41 2-19-6m14 9-14-5M19 58h14m30 0h14M27 62h16m10 0h16M36 66h7m10 0h7"/>
  <path opacity=".65" d="M21 29a28 28 0 0 1 54 0M17 40v5m62-5v5m-70-2h8m62 0h8M36 8 33 2m27 6 3-6M26 15l-6-6m50 6 6-6M18 24l-8-4m68 4 8-4"/>
  <path fill="currentColor" d="m48 23 2 4-2 4-2-4z"/>
</svg>`;

// Time limits: only where a story node has `seconds`. When one runs out, the story's own default happens.
export const timeLimit = (node, setting) => setting === 'off' ? 0 : (node.seconds || 0) * (setting === 'long' ? 2 : 1);
export const storyDefault = choices => choices.find(c => c.timeout);
export const offered = choices => choices.filter(c => !c.timeout);
export const choiceForKey = (key, choices) => /^[1-9]$/.test(key) ? offered(choices)[Number(key) - 1] : undefined;

// Each person's name has its own quiet colour; everyone else is plain paper.
const voices = {Mara:'#d8b47a', Sil:'#9dc0b6', Teo:'#a3bbd4', Ines:'#cda79c', Oda:'#d9d3a6'};
export const speakerColour = name => voices[String(name).split(/[^A-Za-z]/)[0]] ?? '#c9c5b8';
/** Seconds a subtitle stays: as long as its voice, and never shorter than it takes to read. */
export const lineSeconds = (text, voiceSeconds = 0) =>
  Math.round(Math.max(3.05, 1 + text.split(/\s+/).length * .365, voiceSeconds + .9) * 100 + 60) / 100;

const overlap = (a, b, gap = 0) => a.x < b.x + b.w + gap && b.x < a.x + a.w + gap && a.y < b.y + b.h + gap && b.y < a.y + a.h + gap;
/** Does the box cover a face? face = {x, y, r}: the centre of the head and half its height. */
export function coversFace(box, face, pad = 1.25) {
  const x = Math.max(box.x, Math.min(face.x, box.x + box.w)), y = Math.max(box.y, Math.min(face.y, box.y + box.h));
  return Math.hypot(face.x - x, face.y - y) < face.r * pad;
}
/** Does it cover any of a person: the head, or from the shoulders (half = their half width) on down? */
export const coversPerson = (box, face) => coversFace(box, face) ||
  overlap(box, {x:face.x - (face.half ?? face.r * 2), y:face.y + face.r * 1.2, w:(face.half ?? face.r * 2) * 2, h:1e5});

/**
 * Where each choice goes: clear space left and right of the people. 1 stands on the left and 2 on the right,
 * later ones go under them (3 left, 4 right, unless that side is full), so the picture reads like the keys. In CSS px:
 * area = the picture, screen = everything a choice may use, boxes = [{w, h, narrow:{w, h}}],
 * faces = [{x, y, r, half}]. Returns [{x, y, w, h, narrow}].
 */
export function placeChoices({area, screen = area, boxes, faces = [], blocked = []}) {
  const placed = [], width = screen.right - screen.left, rows = Math.ceil(boxes.length / 2);
  // the third at each side first; then nearer the middle, then the black above and below the picture
  const tries = [[area, 1 / 3], [area, .45], [screen, .45]];
  return boxes.map((box, i) => {
    const row = Math.floor(i / 2);
    let best = null;
    let score = Infinity;
    const search = (space, share, narrow, clear, left = i % 2 === 0) => {
      const above = placed.filter(p => (p.x + p.w / 2 < screen.left + width / 2) === left).at(-1);
      const size = narrow && box.narrow ? box.narrow : box;
      const x0 = left ? screen.left : screen.right - width * share, x1 = left ? screen.left + width * share : screen.right;
      const want = {x:left ? screen.left + width / 6 : screen.right - width / 6,
        y:area.top + (area.bottom - area.top) * .56 + (row - (rows - 1) / 2) * (size.h + 28)};
      for (let y = above ? Math.max(space.top, above.y + above.h + 12) : space.top; y <= space.bottom - size.h; y += 6) {
        for (let x = x0; x <= x1 - size.w; x += 8) {
          // wrapping the words narrower is better than standing a long way off level
          let d = Math.hypot(x + size.w / 2 - want.x, (y + size.h / 2 - want.y) * 1.3) + (narrow ? 90 : 0);
          if (d >= score) continue;
          const here = {x, y, w:size.w, h:size.h, narrow};
          if (blocked.some(b => overlap(here, b, 16)) || placed.some(p => overlap(here, p, 12))) continue;
          if (!clear(here)) continue;
          // the lower of a column leaves the height for the ones under it
          d += faces.some(f => coversFace(here, f, 1.7)) ? 60 : 0;
          if (d < score) { score = d; best = here; }
        }
      }
      return best;
    };
    const free = here => !faces.some(f => coversPerson(here, f));
    const clearOfPeople = left => tries.some(([space, share]) => {
      for (const narrow of [false, true]) search(space, share, narrow, free, left);
      return best;
    });
    clearOfPeople(i % 2 === 0);
    // a third or fourth may cross to the other column rather than stand on somebody
    if (!best && i > 1) clearOfPeople(i % 2 === 1);
    // two heads fill the picture: a shoulder may pass behind the words, a face never
    best ?? search(screen, .5, true, here => !faces.some(f => coversFace(here, f, 1)));
    const size = box.narrow ?? box;
    best ??= {x:i % 2 ? screen.right - size.w : screen.left, y:screen.bottom - (rows - row) * (size.h + 8), w:size.w, h:size.h, narrow:true};
    placed.push(best);
    return best;
  });
}

/**
 * Put the .answer buttons of `root` into the clear parts of the picture and keep them off people as the
 * camera moves. `film.faces()` says where the people are.
 */
export function layoutChoices(root, film) {
  const answers = [...root.querySelectorAll('.answer')];
  let size = '', timer = 0, frame = 0;
  const rect = el => { const r = el.getBoundingClientRect(); return {x:r.left, y:r.top, w:r.width, h:r.height}; };
  function place() {
    if (!root.isConnected || root.classList.contains('decided')) { clearInterval(timer); return; }
    const game = root.closest('#game').getBoundingClientRect();
    const faces = film.faces?.() ?? [];
    const edge = Math.max(16, Math.min(game.width, game.height) * .03);
    const picture = root.ownerDocument.querySelector('canvas.film')?.getBoundingClientRect();
    const screen = {left:edge, right:game.width - edge, top:edge, bottom:game.height - edge};
    const area = picture?.height ? {...screen, top:Math.max(edge, picture.top), bottom:Math.min(screen.bottom, picture.bottom)} : screen;
    const now = game.width + 'x' + game.height;
    // stay put unless the window changed or the camera brought somebody under a choice
    if (size === now && !answers.some(el => faces.some(f => coversFace(rect(el), f, 1)))) return;
    size = now;
    const measure = narrow => answers.map(el => { el.classList.toggle('narrow', narrow); const r = rect(el); return {w:r.w, h:r.h}; });
    const slim = measure(true), boxes = measure(false).map((box, i) => ({...box, narrow:slim[i]}));
    root.dataset.faces = JSON.stringify(faces.map(f => [f.who, Math.round(f.x), Math.round(f.y), Math.round(f.r), Math.round(f.half ?? 0)]));
    const blocked = [...root.querySelectorAll('.decision-line'), ...root.ownerDocument.querySelectorAll('.pause-mark, .decision-timer')].map(rect);
    placeChoices({area, screen, boxes, faces, blocked}).forEach((at, i) => {
      answers[i].classList.toggle('narrow', Boolean(at.narrow));
      answers[i].style.left = Math.round(at.x) + 'px';
      answers[i].style.top = Math.round(at.y) + 'px';
    });
    if (root.classList.contains('placed')) root.classList.add('settled');
    root.classList.add('placed');
  }
  const start = () => {
    frame++;
    if (frame < 3) { requestAnimationFrame(start); return; }
    size = ''; // stand everyone afresh: an early placing may have used the last shot
    place();
    timer = window.setInterval(place, 250);
  };
  // the set must be on screen before anyone can be stood beside
  const late = window.setTimeout(() => { if (root.isConnected) place(); }, 2500);
  Promise.resolve(film.loading).then(() => { clearTimeout(late); requestAnimationFrame(start); });
}

/**
 * A controller drives the same buttons and keys as the keyboard: stick or d-pad moves, A acts
 * (held for hold choices), B goes back, Start pauses. On the quay the stick walks.
 */
export function bindPad(doc = document) {
  let down = {}, running = false;
  const send = (type, key, target = doc.body) =>
    target.dispatchEvent(new KeyboardEvent(type, {key, code:key === ' ' ? 'Space' : key, bubbles:true, cancelable:true}));
  const layer = () => /** @type {any} */ (doc.querySelector('#confirm[open]') ?? doc.querySelector('#overlay:not([hidden])') ?? doc.querySelector('#screen'));
  const stops = root => [...root.querySelectorAll('button, input')].filter(el => !el.disabled && !el.matches('.dialogue') && el.getClientRects().length);
  const walking = () => doc.querySelector('#screen .walk-ui') && layer().id === 'screen';
  function press(name) {
    doc.querySelector('#game').classList.add('pad');
    const root = layer(), list = stops(root);
    const at = list.indexOf(doc.activeElement);
    if (walking()) {
      const key = {up:'w', down:'s', left:'a', right:'d', a:'e'}[name];
      if (key) { send('keydown', key); return () => send('keyup', key); }
    }
    if (name === 'start' || name === 'b') {
      if (root.id === 'confirm') root.close('cancel');
      else if (name === 'start' || root.id === 'overlay') send('keydown', 'Escape');
      return;
    }
    if (name === 'a') {
      const el = at >= 0 ? list[at] : null;
      if (!el) {
        // never choose for the player: the first press only shows where they are
        const first = root.querySelector('.answer, .menu-item');
        if (first) /** @type {HTMLElement} */ (first).focus({preventScroll:true});
        else send('keydown', ' ');
        return;
      }
      if (send('keydown', ' ', el)) el.click();
      return () => send('keyup', ' ', el.isConnected ? el : doc.body);
    }
    const step = name === 'right' || name === 'down' ? 1 : -1;
    const el = at >= 0 ? list[at] : null;
    if (el?.type === 'range' && (name === 'left' || name === 'right')) {
      el[step > 0 ? 'stepUp' : 'stepDown'](5);
      el.dispatchEvent(new Event('input', {bubbles:true}));
      return;
    }
    if (root.id === 'screen' && !root.querySelector('.answer, .menu-item')) {
      const key = 'Arrow' + name[0].toUpperCase() + name.slice(1);
      send('keydown', key);
      return () => send('keyup', key);
    }
    if (list.length) list[at < 0 ? 0 : (at + step + list.length) % list.length].focus({preventScroll:true});
  }
  function poll() {
    const pad = [...navigator.getGamepads()].find(Boolean);
    if (!pad) { running = false; return; }
    const [x = 0, y = 0] = pad.axes;
    const held = {a:pad.buttons[0]?.pressed, b:pad.buttons[1]?.pressed, start:pad.buttons[9]?.pressed,
      up:pad.buttons[12]?.pressed || y < -.6, down:pad.buttons[13]?.pressed || y > .6,
      left:pad.buttons[14]?.pressed || x < -.6, right:pad.buttons[15]?.pressed || x > .6};
    for (const [name, on] of Object.entries(held)) {
      if (on && !(name in down)) down[name] = press(name) ?? null;
      else if (!on && name in down) { down[name]?.(); delete down[name]; }
    }
    requestAnimationFrame(poll);
  }
  window.addEventListener('gamepadconnected', () => { if (!running) { running = true; down = {}; requestAnimationFrame(poll); } });
  window.addEventListener('pointerdown', () => doc.querySelector('#game').classList.remove('pad'));
}
