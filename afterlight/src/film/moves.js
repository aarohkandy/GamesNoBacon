// The few hand-set cameras that beat the rule (framing.js), and the face a choice cuts to. Pure data.
// A move stands in for one note of the script's staging, named by its `when` ('open', a line number, 'choice').
//   camera.position = lerp(m.from.p, m.to.p, smoothstep(t / m.secs)); lookAt(lerp(m.from.at, m.to.at, k)).
//   Extras: hand (1 = keep the handheld sway, absent = locked off); hide (actors to hide);
//   lantern (key/rim intensity 0, the lantern is the only light). Positions are set-local.
//   considerFor(node, choice, state) feeds film.consider().

const still = (p, at) => ({p, at});
const move = (from, to, fov, secs, extra) => ({from, to, fov, secs, ...extra});

/** node id -> when -> move */
// South Quay: the boat across the water; Sil by her lantern; back up the empty street from the flood.
const QUAY_BOAT = () => move(still([.4, .9, 2], [.4, 1.6, -25]), still([.4, .95, -.5], [.3, 1.7, -27]), 30, 9);
const QUAY_SIL = () => move(still([.6, 1.5, -22], [-.6, 2.3, -27.7]), still([.5, 1.55, -22.3], [-.62, 2.33, -27.7]), 10, 9);
const QUAY_BACK = () => move(still([.5, .36, -15.5], [-.5, 1.15, 4]), still([.4, .42, -14.6], [-.5, 1.25, 4]), 30, 10);
// The Quince foredeck: the orchard from the bow.  The wheelhouse: through the rain on her glass.
const DECK_ORCHARD = () => move(still([0, .8, -3.3], [0, 1.2, 1]), still([.15, .85, -3.1], [0, 1.2, 1]), 26, 10);
const WHEEL_GLASS = () => move(still([1.1, 1.72, -4.1], [.3, 1.45, .4]), still([.85, 1.7, -3.9], [.3, 1.45, .4]), 17, 9, {through:true});
const DEBT_HULL = () => move(still([-.6, .6, 2.8], [.2, 1.6, -9]), still([-.4, .6, 2.2], [.2, 1.6, -9]), 34, 9);

export const moves = {
  wick:{0:QUAY_BOAT(), 1:QUAY_SIL()},
  'pump-winter':{open:QUAY_BACK()}, 'ferry-current':{open:QUAY_BACK()}, 'ferry-breach':{open:QUAY_BACK()},
  'ferry-entry':{open:DECK_ORCHARD()},
  sealed:{1:WHEEL_GLASS()}, home:{1:WHEEL_GLASS()},
  'ferry-nine':{0:DEBT_HULL()}, 'ferry-margin':{open:DEBT_HULL()}, 'ferry-deed':{open:DEBT_HULL()}, 'ferry-hatch':{open:DEBT_HULL()},
  // up from her desk to every lantern she ever charged rent on, out of the window
  rent:{open:move(still([-.2, 1.35, 1.35], [-.15, .85, -.1]), still([-.2, 2.45, -.8], [-.2, 1.7, -12]), 40, 6, {hide:['mara', 'ines']})},
};

export function moveFor(nodeId, when) {
  return moves[nodeId]?.[when] ?? null;
}

import { castId } from '../story/stage.js';

const cap = name => name[0].toUpperCase() + name.slice(1);

/** Who the player looks at while weighing `choice`, and how that face takes it. */
export function considerFor(node, choice, state) {
  const [bond, delta = 0] = Object.entries(choice.bond || {}).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))[0] || [];
  const label = choice.label || '';
  const named = ['sil', 'teo', 'voss', 'mum'].map(cap).find(n => new RegExp('\\b' + n + '\\b').test(label));
  const lantern = /lantern/i.test(label) || (choice.set && 'light' in choice.set);
  const on = bond || (named && castId(named)) || (lantern ? 'lantern' : 'mara');
  // a choice that moves nothing still meets the face that the story so far has made
  const feel = delta || Math.sign(state?.bonds?.[on] ?? 0) * .4;
  const up = Math.max(0, Math.min(1, feel)), down = Math.max(0, Math.min(1, -feel));
  return {on, brow:.35 * up - .3 * down, smile:.15 * up, frown:.3 * down, eyesDown:delta < 0};
}
