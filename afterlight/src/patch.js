// The tower's line: one live cord, a socket to each caller. Who gets the line is the choice. Plug it in and keep
// hold (drag the plug onto a caller, press on their socket, or hold their number); let go early and it falls out.
// The sockets are the choice buttons themselves, held by film/hold.js.
import { bindHold } from './film/hold.js';

export function patchBoard(choices, hintFor) {
  return `<div class="answers">${choices.map((c, i) => `<button class="answer" data-choice="${c.id}">
      <span class="option"><strong>${c.caller.name}</strong><em>${c.label}</em>${hintFor(c) ? `<small>${hintFor(c)}</small>` : ''}</span>
      <span class="number">${i + 1}</span><i class="socket" aria-hidden="true"></i></button>`).join('')}</div>
    <svg class="patch-cord" aria-hidden="true"><path class="rubber"/><path class="sheen"/></svg>
    <i class="patch-plug" aria-hidden="true"></i>`;
}

export function mountPatch(root, choices, {reducedMotion = false, onPlug, onProgress, onCommit}) {
  const paths = root.querySelectorAll('.patch-cord path'), plug = root.querySelector('.patch-plug');
  const buttons = choices.map(c => root.querySelector(`[data-choice="${c.id}"]`));
  const events = new AbortController(), signal = events.signal;
  let seated = -1, drag = null, over = -1, peek = 0;

  function draw() {
    const box = root.getBoundingClientRect();
    const from = {x:box.width / 2, y:box.height + 40};
    let to = {x:box.width / 2, y:box.height - 34};
    if (seated >= 0) {
      const socket = buttons[seated].querySelector('.socket').getBoundingClientRect();
      to = {x:socket.left + socket.width / 2 - box.left, y:socket.top + socket.height / 2 - box.top};
    } else if (drag) to = {x:drag.x - box.left, y:drag.y - box.top};
    const d = `M${from.x} ${from.y}C${from.x} ${box.height - 50} ${to.x} ${box.height + 10} ${to.x} ${to.y}`;
    paths.forEach(path => path.setAttribute('d', d));
    plug.style.left = to.x + 'px';
    plug.style.top = to.y + 'px';
    plug.classList.toggle('in', seated >= 0);
  }

  const holds = choices.map((c, i) => bindHold(buttons[i], c, {
    reducedMotion,
    onCommit:() => { seated = i; draw(); onCommit(c.id); },
    onProgress:(p, down) => {
      if (down && seated !== i) { // one line only: whoever had it loses it
        const was = seated;
        seated = i;
        holds[was]?.stop();
        clearTimeout(peek); // a plug dragged across the board does not cut to everybody on the way
        peek = window.setTimeout(() => onPlug(c), 180);
        draw();
      } else if (!down && p < 1 && seated === i) { seated = -1; clearTimeout(peek); draw(); }
      buttons[i].style.setProperty('--held', String(p));
      onProgress(p, down);
    },
  }));

  const socketUnder = e => buttons.findIndex(button => {
    const r = button.getBoundingClientRect();
    return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
  });
  plug.addEventListener('pointerdown', e => {
    if (e.button !== 0 || root.closest('[inert]')) return;
    e.preventDefault();
    drag = {id:e.pointerId, x:e.clientX, y:e.clientY};
    over = -1;
    holds[seated]?.stop(); // pulled out
    draw();
  }, {signal});
  window.addEventListener('pointermove', e => {
    if (e.pointerId !== drag?.id) return;
    drag.x = e.clientX;
    drag.y = e.clientY;
    const now = socketUnder(e);
    if (now !== over) {
      holds[over]?.stop();
      over = now;
      if (!reducedMotion) holds[over]?.start();
    }
    draw();
  }, {signal});
  const end = commit => e => {
    if (e.pointerId !== drag?.id) return;
    drag = null;
    if (!commit) holds[over]?.stop();
    else if (reducedMotion) holds[over]?.start();
    else holds[over]?.drop();
    over = -1;
    draw();
  };
  window.addEventListener('pointerup', end(true), {signal});
  window.addEventListener('pointercancel', end(false), {signal});
  window.addEventListener('resize', draw, {signal});
  draw();
  requestAnimationFrame(draw);
  return {dispose() { clearTimeout(peek); events.abort(); holds.forEach(h => h.dispose()); }};
}
