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
  {anchor:'poster', label:'Look', above:.6, reach:2.2, lines:[
    ['','STAY CALM. The paste on it is newer than anything else in the lane.'],
  ]},
  {anchor:'door', label:'Knock', above:1.25, reach:1.5, board:true},
];

export function walkUI(container, {onSkip, onUse}) {
  const root = document.createElement('section');
  root.className = 'walk-ui';
  root.innerHTML = `<p class="walk-goal"><span class="eyebrow">South Quay · 01:00</span>Take him her lantern</p>
    <p class="walk-said" role="status" aria-live="polite"></p>
    <button class="walk-use" hidden><kbd>E</kbd><span></span></button>
    <p class="walk-keys">W A S D or arrows to walk &nbsp;·&nbsp; drag to look &nbsp;·&nbsp; Shift to hurry</p>
    <button class="walk-skip">Skip walk <kbd>Tab</kbd> ${icon('chevron')}</button>`;
  const marks = places.map(() => root.appendChild(Object.assign(document.createElement('i'), {className:'walk-mark', hidden:true})));
  container.append(root);
  const said = root.querySelector('.walk-said');
  const use = /** @type {HTMLButtonElement} */ (root.querySelector('.walk-use'));
  use.addEventListener('click', onUse);
  root.querySelector('.walk-skip').addEventListener('click', onSkip);
  return {
    root,
    /** A small light over each thing not yet looked at. at = {x, y} in pixels, or null. */
    mark(i, at) {
      marks[i].hidden = !at;
      if (at) marks[i].style.translate = `${at.x}px ${at.y}px`;
    },
    say(speaker, text) {
      said.innerHTML = text ? (speaker ? `<span class="speaker">${speaker}</span>` : '') + text : '';
    },
    /** at = where the thing is on screen; the word stands there until it is used */
    offer(label, at) {
      use.hidden = !label;
      if (!label) return;
      use.querySelector('span').textContent = label;
      use.classList.toggle('at', Boolean(at));
      use.style.translate = at ? `${at.x}px ${at.y}px` : '';
    },
    destroy() { root.remove(); },
  };
}
