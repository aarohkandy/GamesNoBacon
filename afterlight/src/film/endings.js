// How each of the 81 endings is staged. Pure data and maths (no three, no DOM).
// Wiring, for film.js, when a node with `ending` shows its last line:
//   const e = endings[node.id];
//   loadSet(e.set); data.light?.(e.light); raise the water e.water metres (as tide()).
//   Cast e.who only. e.teoAlive feeds the knock-back (design item 8).
//   const prop = makeProp(e.prop.kind, e.prop.color, e.prop.count);   // ./props.js
//   prop.position = P, a surface or floor spot from the set's anchors, front to +z;
//   prop.userData.dispose() when the scene changes.
//   const f = framing(e.framing, P, prop.userData.radius);
//   ease camera position f.from.p -> f.to.p and target f.from.at -> f.to.at over f.secs, fov f.fov.
//   'door' also returns f.door {p, s}: add makeProp('doorway', 0x3a2c20) at p, scale s.
// Offsets are world axes: +z is the viewer's side, -z the far view (the port for 'crane').
// Clamp the camera against the set's blockers; 'crane' rises 2 m and needs headroom.
// Mood (node.mood) still decides score, fade and who moves; dawn and warm endings are the cranes.

// id: [set, light, water m, framing, prop kind, colour, count, who, teoAlive]
/** @type {Record<string, any[]>} */
const rows = {
  'pump-ninety': ['sump', 'first', 0, 'push', 'cup', 0xb08a48, 1, 'mara teo', true],
  'pump-palm': ['ward', 'first', .2, 'top', 'bandage', 0xd8d0c0, 1, 'mara teo', true],
  'pump-mark': ['office', 'day', .4, 'push', 'book', 0x6e3f3a, 1, 'mara', true],
  'pump-lots': ['heights', 'first', .5, 'crane', 'cloth', 0x1a1719, 1, 'mara ines', true],
  'pump-jam': ['deck', 'day', 1.2, 'top', 'shoes', 0x4a3526, 1, 'mara teo', true],
  'pump-street': ['quay', 'day', 0, 'door', 'hook', 0xb08a48, 6, 'mara', true],
  'pump-ledge': ['quay', 'night', .1, 'crane', 'lamp', 0x9a7a40, 7, 'mara teo', true],
  'pump-seven': ['quay', 'day', .3, 'top', 'plate', 0xcfc8b6, 8, 'mara', false],
  'pump-stew': ['heights', 'first', 1.2, 'push', 'pot', 0x3d3a37, 1, 'mara teo', true],
  'pump-porter': ['heights', 'night', .9, 'crane', 'coin', 0xb08a48, 2, 'mara ines', true],
  'pump-first': ['sump', 'night', .9, 'top', 'receiver', 0x1d1b1a, 1, 'mara', true],
  'pump-cellar': ['heights', 'first', .2, 'door', 'blanket', 0x6d5a48, 1, 'mara teo', true],
  'pump-scales': ['office', 'day', .3, 'crane', 'eye', 0x3f9a62, 1, 'mara teo', true],
  'pump-ice': ['office', 'day', .8, 'push', 'paper', 0xe2ddcc, 3, 'mara teo', true],
  'pump-bones': ['heights', 'day', .9, 'top', 'sieve', 0x8d6c46, 3, 'mara teo', true],
  'pump-waltz': ['heights', 'first', .3, 'crane', 'rail', 0xe6e0d2, 1, 'mara teo sil', true],
  'pump-hem': ['quay', 'first', .4, 'top', 'basin', 0xe4ded0, 1, 'mara', true],
  'pump-mattresses': ['heights', 'night', .1, 'low', 'stove', 0x35322f, 1, 'mara sil', true],
  'pump-socks': ['quay', 'first', 0, 'crane', 'socks', 0x8d8676, 1, 'mara teo', true],
  'pump-blue': ['office', 'day', 0, 'top', 'sandals', 0x3f6794, 1, 'mara', false],
  'pump-brake': ['sump', 'first', .9, 'door', 'blanket', 0x3d4650, 1, 'mara teo', true],
  'pump-almanac': ['office', 'night', 0, 'top', 'ledger', 0x4a3a2c, 1, 'mara teo', true],
  'pump-backward': ['quay', 'day', .3, 'push', 'pail', 0x8b918e, 2, 'mara teo', true],
  'pump-winter': ['quay', 'first', 1.2, 'low', 'bed', 0x8d9690, 1, 'mara ines', true],
  'pump-eighth': ['heights', 'day', .1, 'crane', 'pears', 0x9a8c3a, 1, 'mara sil', true],
  'pump-refusal': ['deck', 'first', 1.2, 'top', 'tag', 0xc9b98e, 1, 'mara sil', true],
  'pump-grove': ['deck', 'day', .9, 'push', 'treetub', 0x5d7040, 7, 'mara sil teo', true],

  'spire-injunction': ['tower', 'first', 0, 'crane', 'paper', 0xd9ceb0, 1, 'mara', true],
  'spire-dismissed': ['heights', 'first', 1.2, 'low', 'book', 0x2f3a33, 1, 'mara', true],
  'spire-correction': ['quay', 'day', 0, 'push', 'paper', 0xe2ddcc, 1, 'mara teo', true],
  'spire-first-turn': ['sump', 'first', 0, 'crane', 'wheel', 0x7a3a2c, 1, 'mara teo', true],
  'spire-window': ['sump', 'night', .9, 'push', 'pane', 0x5e5348, 1, 'mara teo', true],
  'spire-voice': ['office', 'day', 0, 'top', 'disc', 0x8c3528, 1, 'mara', true],
  'spire-homecoming': ['vault', 'first', .9, 'crane', 'lamp', 0xb08a48, 5, 'mara', true],
  'spire-lost-names': ['quay', 'day', 0, 'low', 'disc', 0xe4dccb, 1, 'mara', true],
  'spire-donors': ['sump', 'day', .2, 'crane', 'lamp', 0x8c7b56, 14, 'mara', true],
  'spire-carillon': ['quay', 'night', .9, 'crane', 'bell', 0xb08a48, 7, 'mara sil', true],
  'spire-missing-bell': ['quay', 'first', .3, 'push', 'post', 0x59483a, 1, 'mara sil', true],
  'spire-chain': ['quay', 'day', .2, 'crane', 'chain', 0x4b4038, 1, 'mara', true],
  'spire-salt': ['market', 'day', .2, 'crane', 'tideline', 0xf1efe6, 1, 'mara sil', true],
  'spire-aprons': ['market', 'first', .4, 'door', 'apron', 0x35577c, 1, 'mara', true],
  'spire-paper': ['vault', 'day', 0, 'top', 'paper', 0xcdbf98, 9, 'mara', true],
  'spire-orchard': ['ward', 'first', .9, 'crane', 'treetub', 0x6a7a44, 4, 'mara sil', true],
  'spire-eleven-yards': ['deck', 'first', .9, 'push', 'rail', 0x6b665c, 1, 'mara', true],
  'spire-triage': ['ward', 'night', .9, 'push', 'bed', 0x87766a, 1, 'mara sil', true],
  'spire-lilies': ['quay', 'first', 0, 'crane', 'lilypad', 0x55703c, 3, 'mara', true],
  'spire-impostor': ['office', 'night', 1.2, 'push', 'headset', 0x2a2624, 1, 'mara', true],
  'spire-pears': ['heights', 'day', .1, 'crane', 'crate', 0x8a6b45, 3, 'mara sil', true],
  'spire-ninety': ['sump', 'first', 0, 'low', 'cup', 0xc09a55, 1, 'mara teo', true],
  'spire-trickle': ['sump', 'first', .4, 'push', 'crank', 0x6c3b2e, 1, 'mara', false],
  'spire-seconds': ['ward', 'first', 0, 'crane', 'watch', 0xa9a49a, 1, 'mara teo', true],
  'spire-caucus': ['office', 'day', 0, 'crane', 'mugs', 0x3f566a, 6, 'mara ines', true],
  'spire-office-hours': ['office', 'day', 1.2, 'low', 'deskbell', 0xb08a48, 1, 'mara ines', true],
  'spire-successor': ['tower', 'night', 0, 'push', 'plug', 0x9c2f24, 1, 'mara', true],

  'ferry-count': ['ward', 'first', .9, 'crane', 'mat', 0x4c6076, 3, 'mara teo', true],
  'ferry-note': ['heights', 'first', 1.2, 'low', 'ladder', 0x5a453a, 1, 'mara', true],
  'ferry-beds': ['deck', 'day', .9, 'push', 'glove', 0x3c4652, 1, 'mara', true],
  'ferry-tea': ['quay', 'first', .3, 'crane', 'paper', 0xd6c49a, 1, 'mara sil', true],
  'ferry-empty': ['deck', 'first', .9, 'push', 'lamp', 0x3f8a5c, 1, 'mara', true],
  'ferry-roll': ['office', 'day', .9, 'top', 'tag', 0xd5c9a6, 12, 'mara sil', true],
  'ferry-orchard': ['ward', 'day', .9, 'crane', 'shell', 0xb08a48, 1, 'mara teo', true],
  'ferry-bell': ['quay', 'first', .9, 'low', 'bell', 0x9a8a5c, 1, 'mara', true],
  'ferry-island': ['heights', 'day', 1.2, 'crane', 'kettle', 0x41504c, 1, 'mara sil', true],
  'ferry-glove': ['heights', 'first', .3, 'crane', 'sleeve', 0x7a3b30, 1, 'mara sil', true],
  'ferry-following': ['office', 'day', .9, 'top', 'paper', 0xcfc6a8, 2, 'mara sil', true],
  'ferry-keel': ['heights', 'day', .9, 'top', 'coin', 0xa98c58, 45, 'mara sil', true],
  'ferry-surety': ['vault', 'first', .4, 'crane', 'jar', 0xb99a4c, 5, 'mara ines', true],
  'ferry-installments': ['office', 'day', 0, 'push', 'orange', 0xd9771f, 1, 'mara sil', true],
  'ferry-cargo': ['office', 'first', .9, 'low', 'teachest', 0x8a6e4a, 4, 'mara sil', true],
  'ferry-clock': ['heights', 'first', .9, 'crane', 'clock', 0x2f3b36, 1, 'mara sil', true],
  'ferry-carts': ['market', 'day', .9, 'top', 'lines', 0xf0ede2, 9, 'mara', true],
  'ferry-catch': ['heights', 'first', .9, 'crane', 'net', 0x8c7654, 1, 'mara sil', true],
  'ferry-margin': ['deck', 'first', .2, 'crane', 'margin', 0xddd3b6, 1, 'mara teo', true],
  'ferry-stay': ['office', 'first', .1, 'door', 'glove', 0xe4e0d4, 7, 'mara sil', true],
  'ferry-deed': ['deck', 'first', .9, 'push', 'stamp', 0x3a3734, 1, 'mara sil', true],
  'ferry-eleven': ['office', 'day', .2, 'crane', 'seal', 0xb08a48, 1, 'mara ines', true],
  'ferry-spoon': ['deck', 'day', .9, 'top', 'spoon', 0xb7b2a4, 1, 'mara', true],
  'ferry-forgery': ['wheelhouse', 'first', .1, 'push', 'mic', 0x8d8a80, 1, 'mara ines', true],
  'ferry-roots': ['heights', 'first', .3, 'crane', 'treetub', 0x7d8c4c, 8, 'mara sil', true],
  'ferry-current': ['quay', 'night', 1.2, 'push', 'rope', 0x9a8260, 1, 'mara sil', true],
  'ferry-breach': ['quay', 'day', .4, 'crane', 'ledger', 0x3c2a24, 1, 'mara sil', true],
};

/** @type {Record<string, any>} */
export const endings = Object.fromEntries(Object.entries(rows).map(([id, [set, light, water, shot, kind, color, count, who, teoAlive]]) =>
  [id, { set, light, water, framing: shot, prop: { kind, color, count }, who: who.split(' '), teoAlive }]));

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
// pictures of the thing alone: whoever stood by it was cut off by the frame, and so were the market's crowd
for (const id of ['pump-lots', 'pump-waltz', 'pump-socks', 'spire-lilies', 'spire-salt']) endings[id].alone = true;
endings['ferry-count'].whole = true;
endings['spire-salt'].noCrowd = true;
export const framings = ['push', 'crane', 'top', 'low', 'door'];

/** Camera move for one ending. `anchorP` (Vector3 or [x, y, z]) is where the prop stands, `size` its radius. */
export function framing(name, anchorP, size = .3) {
  const [x, y, z] = Array.isArray(anchorP) ? anchorP : [anchorP.x, anchorP.y, anchorP.z];
  const d = clamp(size * 5, .25, 3.8), mid = Math.min(size * .65, .9);
  // A point `r` metres from the object, `el` radians up, `az` radians round from the front.
  const orbit = (r, el, az = 0) => [x + Math.sin(az) * Math.cos(el) * r, y + mid + Math.sin(el) * r, z + Math.cos(az) * Math.cos(el) * r];
  const on = [x, y + mid, z];
  const move = (from, to, fov, secs, at = on, toAt = at) => ({ from: { p: from, at }, to: { p: to, at: toAt }, fov, secs });
  if (name === 'push') return move(orbit(d * 1.6, .36, .25), orbit(d, .3, .12), 30, 10);
  if (name === 'top') return move(orbit(d * 1.7, 1.38, .2), orbit(d * 1.2, 1.42), 30, 9);
  if (name === 'low') return move(orbit(d * 1.4, .08, -.75), orbit(d * 1.05, .07, -.42), 34, 10);
  if (name === 'crane') {
    const from = orbit(d * 1.3, .24, -.2);
    return move(from, [from[0] + .2, from[1] + 2, from[2] + .5], 36, 12, on, [x, y + .4, z - 6]);
  }
  if (name === 'door') {
    const from = orbit(d * 1.9, .14, .06), to = orbit(d * 1.45, .14);
    const s = to[2] - z > 0 ? (to[2] - z) * .5 * .93 : 1;
    return { ...move(from, to, 30, 11), door: { p: [x, to[1] - 1.1 * s, z + (to[2] - z) * .5], s } };
  }
  throw new Error('Unknown framing ' + name);
}
