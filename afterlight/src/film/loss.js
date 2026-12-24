// Who the ending took: somebody the player met and did something for. Told in three held pictures
// (mourn.js): their place with nobody in it, the thing given or taken, Mara seeing it. Pure.
// The two lines are Mara's, in her own voice; scripts/voice/install.mjs keeps their recordings.
export const LOSSES = {
  nell: ['Nell died before her stall opened.', 'I said I’d take it to her myself.'],
  watchman: ['The watchman died on the stairs.', 'He asked me for one minute.'],
  oldman: ['The old man died on his step.', 'He was still holding her lantern.'],
  teo: ['Teo didn’t come up.', 'I told him not to touch the wheel.'],
};
export const LOSS_LINES = Object.values(LOSSES).flatMap(lines => lines.map(text => ['Mara', text]));
// somebody who speaks in the ending is alive in it
const VOICE_OF = {nell:'Fishwife', watchman:'Watchman', oldman:'Old man'};

/** @returns {'nell'|'watchman'|'oldman'|'teo'} from the flags the story already keeps, and how this ending ends.
 * `teoAlive` is the ending's own row (endings.js). */
export function lossFor(node, flags, teoAlive = true) {
  if (!teoAlive) return 'teo';
  // She took the fish woman's money to carry it herself. Failing that: rung at once, the roof came down on the
  // watchman; the minute given, it was the old man, left on his step, she never went back to.
  const order = [flags.archive === 'rent' && 'nell', ...flags.evacuated ? ['watchman', 'oldman'] : ['oldman', 'watchman'], 'nell'];
  return /** @type {any} */ (order.find(who => who && !node.lines.some(line => line[0] === VOICE_OF[who])));
}
