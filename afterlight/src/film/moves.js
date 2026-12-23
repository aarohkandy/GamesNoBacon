// Hand-set cameras for the eight moments and the night market, and the face a choice cuts to. Pure data.
// WIRING (film.js): m = moveFor(node.id, line) after place(); if set, it replaces shotFor/frame's camera.
//   k = smoothstep(shotTime / m.secs); camera.position = lerp(m.from.p, m.to.p, k); lookAt(lerp(m.from.at, m.to.at, k)).
//   camera.fov = m.fov; DOF focus = distance to that lerped `at` every frame (that is the rack focus). No push-in.
//   Extras: hand (1 = keep the handheld sway, absent = locked off); hide (actors to hide, POV);
//   lantern (key/rim intensity 0, flame x3 with distance 5: the lantern is the only light);
//   light the `to.at` point as usual otherwise (memory set: rim 30 behind it, as gate marks do).
//   Positions are set-local and assume the cast castFor() gives that line.
//   considerFor(node, choice, state) feeds film.consider(); it replaces main.js faceFor().

const still = (p, at) => ({p, at});
const move = (from, to, fov, secs, extra) => ({from, to, fov, secs, ...extra});

const upStairs = move(still([1.7, 1.5, 2.8], [0, 1.75, -4.5]), still([1.55, 1.48, 2.5], [0, 1.85, -4.8]), 40, 9);
const upLeft = move(still([-1.7, 1.45, 2.4], [.4, 1.85, -5]), still([-1.55, 1.45, 2.2], [.4, 1.95, -5]), 38, 9);
const atSil = move(still([1.35, 1.62, 1.6], [-.45, 1.55, -1]), still([1.25, 1.62, 1.5], [-.45, 1.56, -1]), 36, 8);
const home = move(still([-1.42, 1.5, 1.3], [.3, 1.36, .25]), still([-1.42, 1.5, 1.3], [.3, 1.36, .25]), 38, 12);
const eyes = move(still([.6, 1.56, 1.45], [-1.2, 1.55, -.55]), still([.45, 1.57, 1.3], [-1.2, 1.57, -.55]), 26, 5);

/** node id -> line index -> move */
export const moves = {
  // the night bag, then up and out to Sil
  returns:{2:move(still([-2.05, 1.15, 1.9], [-1.93, .68, .78]), still([-2.02, 1.25, 1.75], [.3, 1.45, -.25]), 30, 6, {hand:1})},
  // two faces over the lantern
  wick:{2:move(still([-1.45, 1.56, .8], [.28, 1.52, .33]), still([-1.4, 1.54, .76], [.28, 1.52, .33]), 38, 10, {lantern:true})},
  // as Oda: the water over her boots, then Ines
  recording:{3:move(still([.72, 1.38, -.45], [.9, .05, -1.5]), still([.72, 1.32, -.45], [2, 1.55, -2.96]), 46, 8, {hand:1, hide:['oda']})},
  home:{0:home, 1:home, 2:home},
  // up from the desk to every lantern she ever charged rent on
  rent:{0:move(still([-.2, 1.35, 1.35], [-.15, .85, -.1]), still([-.2, 2.45, -.8], [-.2, 1.7, -12]), 40, 6, {hide:['mara', 'ines']})},
  // straight down on the tag and the pencil
  authority:{3:move(still([-.1, 1.85, .34], [-.09, .78, .2]), still([-.1, 1.6, .33], [-.09, .78, .2]), 30, 6)},
  'pump-breath':{3:eyes, 4:move(still([.3, 1.3, 1.05], [-1.05, .95, -.45]), still([.15, 1.2, .9], [-1.05, .92, -.45]), 24, 5)},
  // from the water (+0.9 m by 02:11, so surface -1.15; the moored skiff starts at z 4.55), up over the roof edge at Sil's hand
  'ferry-gap':{1:move(still([2, -.9, 4.35], [.8, -.5, 2.6]), still([1.85, -.82, 4.15], [.55, 1, .05]), 24, 7)},
  // the night market: the default shots cannot see the watchman or the slip
  stairs:{
    0:move(still([1.4, 2.1, 4.3], [0, 1.2, -2.6]), still([1.1, 1.95, 3.7], [0, 1.2, -2.9]), 36, 8),
    // held back: the watchman's face does not survive a close shot
    2:move(still([-.9, 1.85, 1], [-1.75, 1.8, -3.2]), still([-1, 1.82, .6], [-1.75, 1.8, -3.2]), 32, 6),
  },
  // the hill stairs are what these lines are about: every one of them looks up the flight
  rush:{0:upStairs, 1:atSil, 2:upLeft, 3:upStairs},
  line:{0:upLeft, 1:atSil, 2:upStairs},
  undertow:{0:upStairs, 1:upLeft, 2:atSil},
  mooring:{0:move(still([1.3, 1.75, 3], [4.3, .85, 0]), still([1.65, 1.6, 2.55], [4.3, .85, .1]), 36, 7)},
};

export function moveFor(nodeId, line) {
  return moves[nodeId]?.[line] ?? null;
}

const cap = name => name[0].toUpperCase() + name.slice(1);

/** Who the player looks at while weighing `choice`, and how that face takes it. */
export function considerFor(node, choice, state) {
  const [bond, delta = 0] = Object.entries(choice.bond || {}).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))[0] || [];
  const label = choice.label || '';
  const named = ['sil', 'teo', 'ines', 'oda'].find(n => new RegExp('\\b' + cap(n) + '\\b').test(label));
  const lantern = /lantern/i.test(label) || (choice.set && 'light' in choice.set);
  const on = bond || named || (lantern ? 'lantern' : 'mara');
  // a choice that moves nothing still meets the face that the story so far has made
  const feel = delta || Math.sign(state?.bonds?.[on] ?? 0) * .4;
  const up = Math.max(0, Math.min(1, feel)), down = Math.max(0, Math.min(1, -feel));
  return {on, brow:.35 * up - .3 * down, smile:.15 * up, frown:.3 * down, eyesDown:delta < 0};
}
