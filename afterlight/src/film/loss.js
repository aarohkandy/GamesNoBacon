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

// endings whose own words say everybody lived: a death after them would call the game a liar
// (pump-hem: everyone got across, and its one death is Sil's; ferry-installments: the whole street is up the hill)
const NOBODY = new Set(['pump-scales', 'pump-mattresses', 'pump-hem', 'spire-salt', 'spire-carillon', 'ferry-surety', 'ferry-installments',
  'ferry-clock', 'ferry-breach']);
// endings that say our street stayed dry: nothing there took the old man on his step. The watchman was on the
// stairs while the water was still in the market, whichever way the pumps went after.
const DRY = new Set(['pump-ninety', 'pump-palm', 'pump-mark', 'pump-ledge', 'pump-porter', 'pump-first', 'pump-ice', 'pump-bones',
  'pump-waltz', 'pump-socks', 'pump-almanac', 'pump-backward', 'pump-eighth', 'spire-injunction', 'spire-first-turn', 'spire-voice',
  'spire-lost-names', 'spire-lilies', 'spire-ninety', 'spire-seconds', 'spire-caucus', 'spire-office-hours', 'spire-successor']);

/** @returns {null|'nell'|'watchman'|'oldman'|'teo'} from the flags the story already keeps, and how this ending ends.
 * `teoAlive` is the ending's own row (endings.js). */
export function lossFor(node, flags, teoAlive = true) {
  if (NOBODY.has(node.id)) return null;
  if (!teoAlive) return 'teo';
  // She took the fish woman's money to carry it herself. Failing that: rung at once, the roof came down on the
  // watchman; the minute given, it was the old man, left on his step, she never went back to.
  // The sea sent through a full market takes somebody who was in it.
  const inMarket = flags.evacuated || node.id === 'spire-aprons' && flags.evacuated !== undefined;
  const met = DRY.has(node.id) ? ['watchman'] : inMarket ? ['watchman', 'oldman'] : ['oldman', 'watchman'];
  const order = [flags.archive === 'rent' && 'nell', ...met, 'nell'];
  return /** @type {any} */ (order.find(who => who && !node.lines.some(line => line[0] === VOICE_OF[who])));
}
