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
/** How far a box is from a face centre: negative room means it covers the face. */
export function coversFace(box, face, pad = 1.35) {
  const x = Math.max(box.x, Math.min(face.x, box.x + box.w)), y = Math.max(box.y, Math.min(face.y, box.y + box.h));
  return Math.hypot(face.x - x, face.y - y) < face.r * pad;
}
/**
 * Where each choice goes: beside the person or thing it is about, inside `area`, never on a face, never on
 * another choice or anything in `blocked`. All in CSS px. boxes = [{w, h, about}], faces = [{who, x, y, r}],
 * things = {lantern:{x, y}}. Returns [{x, y, anchor}] in the order given.
 */
export function placeChoices({area, boxes, faces = [], things = {}, blocked = []}) {
  const placed = [];
  const midX = (area.left + area.right) / 2, lowY = area.top + (area.bottom - area.top) * .72;
  const used = {};
  // a little further is better than standing on somebody else
  const onBody = (here, anchor) => faces.some(f => f !== anchor && overlap(here, {x:f.x - f.r * 1.8, y:f.y + f.r, w:f.r * 3.6, h:f.r * 7}));
  return boxes.map((box, i) => {
    const anchor = faces.find(f => f.who === box.about) ?? things[box.about] ?? null;
    let want;
    if (anchor) {
      // two choices about one person stand either side of them, in reading order
      const nth = used[box.about] = (used[box.about] ?? -1) + 1;
      const side = boxes.filter(b => b.about === box.about).length > 1 ? (nth % 2 ? 1 : -1) : (anchor.x < midX ? 1 : -1);
      const r = anchor.r ?? 30;
      want = {x:anchor.x + side * (r * 1.6 + box.w / 2 + 12), y:anchor.y + r * 2 + Math.floor(nth / 2) * (box.h + 14)};
    } else want = {x:area.left + (area.right - area.left) * (i + 1) / (boxes.length + 1), y:lowY};
    let best = null;
    let score = Infinity;
    for (let y = area.top; y <= area.bottom - box.h; y += 8) {
      for (let x = area.left; x <= area.right - box.w; x += 8) {
        let d = Math.hypot(x + box.w / 2 - want.x, (y + box.h / 2 - want.y) * 1.35);
        if (d >= score) continue;
        const here = {x, y, w:box.w, h:box.h};
        if (faces.some(f => coversFace(here, f, 1.05)) || blocked.some(b => overlap(here, b, 22)) ||
          placed.some(p => overlap(here, p, 14))) continue;
        // room round a face is wanted, but not so much that a tight shot sends a choice across the screen
        if (faces.some(f => coversFace(here, f, 1.5))) d += 110;
        if (onBody(here, anchor)) d += 180;
        if (d >= score) continue;
        score = d;
        best = here;
      }
    }
    // nowhere is free: stack from the bottom, still inside the screen
    best ??= {x:Math.max(area.left, midX - box.w / 2), y:Math.max(area.top, area.bottom - (boxes.length - i) * (box.h + 8)), w:box.w, h:box.h};
    placed.push(best);
    return {x:best.x, y:best.y, anchor};
  });
}

/**
 * Put the .answer buttons of `root` into the picture and keep them clear of faces as the camera moves.
 * `film` gives faces() and thing(); `about` names what each choice concerns, in button order.
 */
export function layoutChoices(root, film, about) {
  const answers = [...root.querySelectorAll('.answer')];
  let size = '', timer = 0, frame = 0;
  const rect = el => { const r = el.getBoundingClientRect(); return {x:r.left, y:r.top, w:r.width, h:r.height}; };
  function place() {
    if (!root.isConnected || root.classList.contains('decided')) { clearInterval(timer); return; }
    const game = root.closest('#game').getBoundingClientRect();
    const faces = film.faces?.() ?? [];
    const edge = Math.max(16, Math.min(game.width, game.height) * .03);
    const picture = root.ownerDocument.querySelector('canvas.film')?.getBoundingClientRect();
    const area = {left:edge, right:game.width - edge,
      top:Math.max(edge, picture?.height ? picture.top : 0), bottom:Math.min(game.height - edge, picture?.height ? picture.bottom : game.height)};
    const boxes = answers.map((el, i) => ({...rect(el), about:about[i]}));
    const now = game.width + 'x' + game.height;
    // stay put unless the window changed or the camera brought a face under a choice
    if (size === now && !boxes.some(b => faces.some(f => coversFace(b, f, 1)))) return;
    size = now;
    root.dataset.faces = JSON.stringify(faces.map(f => [f.who, Math.round(f.x), Math.round(f.y), Math.round(f.r)]));
    answers.forEach((el, i) => { el.dataset.about = about[i]; });
    const blocked = [...root.querySelectorAll('.decision-line'), ...root.ownerDocument.querySelectorAll('.pause-mark, .decision-timer')].map(rect);
    const things = {lantern:film.thing?.('lamp')};
    placeChoices({area, boxes, faces, things, blocked}).forEach((at, i) => {
      const el = answers[i];
      el.style.left = Math.round(at.x) + 'px';
      el.style.top = Math.round(at.y) + 'px';
      // a hairline on the side that faces who it is about
      el.dataset.toward = !at.anchor ? '' : at.anchor.x < at.x ? 'left' : at.anchor.x > at.x + boxes[i].w ? 'right' : 'up';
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
