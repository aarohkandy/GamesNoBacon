// Third person on the quay: collision against the set's walk area, a few things
// to look at, and the gangway. Lines are second person, in the story's voice.
import { icon } from '../ui.js';

export function canStand({polygon, blocks = []}, x, z, radius = .28) {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [ax,az] = polygon[i], [bx,bz] = polygon[j];
    if ((az > z) !== (bz > z) && x < (bx - ax) * (z - az) / (bz - az) + ax) inside = !inside;
  }
  return inside && blocks.every(b => Math.hypot(x - b.x, z - b.z) >= b.r + radius);
}

/** Move and slide along whatever is in the way. */
export function slide(walk, x, z, dx, dz) {
  if (canStand(walk, x + dx, z + dz)) return [x + dx, z + dz];
  if (canStand(walk, x + dx, z)) return [x + dx, z];
  if (canStand(walk, x, z + dz)) return [x, z + dz];
  return [x, z];
}

export const places = [
  {anchor:'news', label:'Look', above:.55, reach:2.2, lines:[
    ['','611 DROWNED. Someone has scratched the woman’s eyes out, carefully, more than once.'],
  ]},
  {anchor:'calm', label:'Look', above:.6, reach:2.2, lines:[
    ['','STAY CALM. The paste on it is newer than anything else in the lane.'],
  ]},
  {anchor:'door', label:'Knock', above:1.25, reach:1.5, board:true},
];

export function walkUI(container, {onSkip, onUse}) {
  const root = document.createElement('section');
  root.className = 'walk-ui';
  root.innerHTML = `<p class="walk-goal"><span class="eyebrow">South Quay · 01:00</span><b>You are Mara Venn, a night courier.</b>
      <span>The lantern in your hand holds a dead woman’s last ninety seconds.</span>
      <strong>Take it to her husband: knock at the door under the lamp, at the end of the lane.</strong></p>
    <p class="walk-said" role="status" aria-live="polite"></p>
    <button class="walk-use" hidden><kbd>E</kbd><span></span></button>
    <p class="walk-keys">W A S D or arrows: walk &nbsp;·&nbsp; drag: look around &nbsp;·&nbsp; E: look or knock &nbsp;·&nbsp; Shift: hurry</p>
    <button class="walk-skip">Skip walk <kbd>Tab</kbd> ${icon('chevron')}</button>`;
  const marks = places.map(() => root.appendChild(Object.assign(document.createElement('i'), {className:'walk-mark', hidden:true})));
  container.append(root);
  const said = root.querySelector('.walk-said');
  const use = /** @type {HTMLButtonElement} */ (root.querySelector('.walk-use'));
  const word = use.querySelector('span');
  /** Where a light or a word of this size may stand: under the clock, the goal and the corner buttons, over the line. */
  function clear(at, w, h) {
    const base = root.getBoundingClientRect();
    let y = at.y;
    const hit = r => r.width && at.x + w / 2 > r.left - base.left - 8 && at.x - w / 2 < r.right - base.left + 8;
    for (const el of document.querySelectorAll('.walk-goal, #hud .stamp, #hud .goal, #hud .pause-mark, #hud .tool')) {
      const r = el.getBoundingClientRect();
      if (hit(r) && r.top - base.top < base.height / 2 && y - h / 2 < r.bottom - base.top + 8) y = r.bottom - base.top + 8 + h / 2;
    }
    const line = said.firstChild ? said.getBoundingClientRect() : null;
    if (line && hit(line) && y + h / 2 > line.top - base.top - 8) y = line.top - base.top - 8 - h / 2;
    return y;
  }
  use.addEventListener('click', onUse);
  root.querySelector('.walk-skip').addEventListener('click', onSkip);
  return {
    root,
    /** A small light over each thing not yet looked at. at = {x, y} in pixels, or null. */
    mark(i, at) {
      marks[i].hidden = !at || clear(at, 14, 14) !== at.y; // no light over the words in the corners
      if (at) marks[i].style.translate = `${at.x}px ${at.y}px`;
    },
    say(speaker, text) {
      said.innerHTML = text ? (speaker ? `<span class="speaker">${speaker}</span>` : '') + text : '';
    },
    /** at = where the thing is on screen; the word stands there until it is used */
    offer(label, at) {
      use.hidden = !label;
      if (!label) return;
      if (word.textContent !== label) word.textContent = label;
      use.classList.toggle('at', Boolean(at));
      use.style.translate = at ? `${at.x}px ${clear(at, use.offsetWidth, use.offsetHeight)}px` : '';
    },
    destroy() { root.remove(); },
  };
}
