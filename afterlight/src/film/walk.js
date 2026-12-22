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
  {anchor:'look_bags', label:'Look at the sandbags', lines:[['','Sandbags, three high. Someone has chalked your street on one and struck it through.']]},
  {anchor:'look_board', label:'Read the tide board', lines:[['','The night’s figure is still wet. Someone wrote it, wiped it, and wrote a higher one.']]},
  {anchor:'look_water', label:'Look over the edge', lines:[['','Last week you could count seven steps down to the water. You count two.']]},
  {anchor:'sil', label:'Speak to Sil', reach:3.4, lines:[
    ['','Sil watches you the length of the quay. Two years, and she still doesn’t wave.'],
    ['Sil','You’re late. Come aboard. There’s something on my deck with your name on it.'],
  ]},
  {anchor:'gangway', label:'Board the Quince', reach:1.6, board:true},
];

export function walkUI(container, {onSkip, onUse}) {
  const root = document.createElement('section');
  root.className = 'walk-ui';
  root.innerHTML = `<p class="walk-goal"><span class="eyebrow">South Quay</span>Board the Quince</p>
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
    offer(label) {
      use.hidden = !label;
      if (label) use.querySelector('span').textContent = label;
    },
    destroy() { root.remove(); },
  };
}
