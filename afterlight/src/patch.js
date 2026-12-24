// The tower's line: one live cord, a jack to each caller. Who gets the line is the choice. A click on a jack or
// its number picks, as everywhere (main.js take); so does dropping the dragged plug on one.
// The board is a thing on the radio desk (film/sets/board.js). The buttons are unseen and lie over its jacks;
// the one name and sentence stand on the dark strip under the picture.
import { createBoard, AT } from './film/sets/board.js';

const TAG = {channel:'BAY', market:'MARKET', stairs:'STAIRS', pilot:'PILOT', nurse:'NURSE'};
const EYE = [AT.x + .015, 1.225, .085], LOOK = [AT.x + .015, .884, -.55], FOV = 34;

export function patchBoard(choices, hintFor) {
  return `<div class="answers">${choices.map((c, i) => `<button class="answer" data-choice="${c.id}">
      <span class="option"><strong>${c.caller.name}</strong><em>${c.label}</em><small>${hintFor(c)}</small></span>
      <span class="number">${i + 1}</span><i class="socket" aria-hidden="true"></i></button>`).join('')}</div>
    <p class="patch-say" aria-live="polite"><strong></strong><span></span><i aria-hidden="true"></i></p>
    <i class="patch-plug" aria-hidden="true"></i>`;
}

export function mountPatch(root, choices, {node, film, reducedMotion = false, onPlug, onCommit}) {
  const plug = root.querySelector('.patch-plug'), say = root.querySelector('.patch-say');
  const buttons = choices.map(c => root.querySelector(`[data-choice="${c.id}"]`));
  const events = new AbortController(), signal = events.signal;
  let seated = -1, drag = null, over = -1, hover = -1, frame = 0, last = performance.now();
  let board = null, desk = false, gone = false;

  function words() {
    const i = seated >= 0 ? seated : drag ? over : hover;
    say.querySelector('strong').textContent = i >= 0 ? choices[i].caller.name : '';
    say.querySelector('span').textContent = i >= 0 ? buttons[i].querySelector('small').textContent : '';
    say.style.setProperty('--held', seated >= 0 ? '1' : '0');
    board?.light(i, seated, seated >= 0 ? 1 : 0);
  }
  function aim() {
    plug.classList.toggle('in', seated >= 0);
    board?.aim({seated, hand:drag?.point ?? null});
    words();
  }

  // the picture while nobody has the line: the board on the desk
  const flat = () => root.classList.add('flat'); // no 3D: the jacks are plain buttons under the black picture
  async function showDesk() {
    if (gone) return;
    try {
      const set = await film.direct('tower', [], {node});
      if (gone || seated >= 0) return;
      board ??= createBoard(choices.map((c, i) => `${i + 1}  ${TAG[c.id] ?? c.id.toUpperCase()}`));
      set.data.group.add(board.group);
      set.lamp = {p:AT.clone().add({x:-.16, y:.36, z:.27}), power:.4, distance:1.3};
      film.cam(EYE, LOOK, FOV);
      desk = true;
      root.classList.add('desk', 'ready');
      aim();
    } catch (error) {
      // another picture took over (a jack was plugged while the desk was coming up): nothing to do
      if (!gone && !desk && seated < 0) { console.warn('Afterlight switchboard', error); flat(); }
    }
  }
  // the time limit (main.js startClock) waits for film.loading, so it starts when the board can be seen
  if (film?.ok && film.direct) film.loading = Promise.resolve(film.loading).then(() => seated < 0 ? showDesk() : undefined);
  else flat();

  /** The plug goes into this caller's jack and we see them. Once: the line has one owner. False: taken already. */
  function seat(id) {
    const i = choices.findIndex(c => c.id === id);
    if (seated >= 0) return seated === i;
    if (i < 0) return true; // the time ran out: no jack
    seated = i;
    drag = null;
    desk = false;
    root.classList.remove('desk');
    buttons[i].style.setProperty('--held', '1');
    aim();
    onPlug(choices[i]);
    return true;
  }

  buttons.forEach((button, i) => {
    const point = on => () => { hover = on ? i : hover === i ? -1 : hover; words(); };
    button.addEventListener('pointerenter', point(true), {signal});
    button.addEventListener('pointerleave', point(false), {signal});
    button.addEventListener('focus', point(true), {signal});
    button.addEventListener('blur', point(false), {signal});
  });
  const socketUnder = e => buttons.findIndex(button => {
    const r = button.getBoundingClientRect();
    return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
  });
  const handAt = e => desk && board ? film.pick(e, [board.sheet])?.point ?? null : null;
  plug.addEventListener('pointerdown', e => {
    if (e.button !== 0 || seated >= 0 || root.closest('[inert]')) return;
    e.preventDefault();
    drag = {id:e.pointerId, point:handAt(e)};
    over = -1;
    aim();
  }, {signal});
  window.addEventListener('pointermove', e => {
    if (e.pointerId !== drag?.id) return;
    drag.point = handAt(e) ?? drag.point;
    over = socketUnder(e);
    aim();
  }, {signal});
  const end = commit => e => {
    if (e.pointerId !== drag?.id) return;
    drag = null;
    const c = commit ? choices[over] : null;
    over = -1;
    aim();
    if (c) onCommit(c.id);
  };
  window.addEventListener('pointerup', end(true), {signal});
  window.addEventListener('pointercancel', end(false), {signal});

  // the unseen buttons stay on their jacks; on a caller's picture they stay where the board was
  function place(el, at, width, height) {
    if (!at) return;
    el.style.left = at.x + 'px';
    el.style.top = at.y + 'px';
    if (width) { el.style.width = width + 'px'; el.style.height = height + 'px'; }
  }
  function tick(now) {
    frame = requestAnimationFrame(tick);
    const dt = Math.min(.1, Math.max(0, (now - last) / 1000));
    last = now;
    if (!board) return;
    board.tick(reducedMotion ? 1 : dt);
    if (!desk) return;
    board.group.updateMatrixWorld(true);
    buttons.forEach((button, i) => {
      const at = film.screen(board.jack(i)), side = film.screen(board.jack(i, .065)), top = film.screen(board.jack(i, 0, .065));
      if (at && side && top) place(button, at, Math.abs(side.x - at.x) * 2, Math.abs(at.y - top.y) * 2);
    });
    if (seated < 0) place(plug, film.screen(board.end()));
  }
  frame = requestAnimationFrame(tick);

  return {seat, dispose() {
    gone = true;
    cancelAnimationFrame(frame);
    events.abort();
    board?.dispose();
  }};
}
