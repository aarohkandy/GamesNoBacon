// The few hand-set cameras that beat the rule (framing.js), and the face a choice cuts to. Pure data.
// A move stands in for one note of the script's staging, named by its `when` ('open', a line number, 'choice').
//   camera.position = lerp(m.from.p, m.to.p, smoothstep(t / m.secs)); lookAt(lerp(m.from.at, m.to.at, k)).
//   Extras: hand (1 = keep the handheld sway, absent = locked off); hide (actors to hide);
//   lantern (key/rim intensity 0, the lantern is the only light). Positions are set-local.
//   considerFor(node, choice, state) feeds film.consider().

const still = (p, at) => ({p, at});
const move = (from, to, fov, secs, extra) => ({from, to, fov, secs, ...extra});

/** node id -> when -> move */
export const moves = {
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
