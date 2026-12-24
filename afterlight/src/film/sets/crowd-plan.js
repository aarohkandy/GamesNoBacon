// Who is in the market crowd, where they stand and what they do. Pure data and arithmetic: crowd.js draws it,
// tests/crowd.test.mjs walks it. Coordinates are the market set's (camera side +Z, gates at z -3.75).
// A person is a body (kit/people), a coat, something on the head and something carried; no two alike.

// wet working clothes: nothing brighter than sacking
export const COATS = {rust:0x3d2e28, slate:0x2b3137, cream:0x565249, bottle:0x28312b, plum:0x332c31, charcoal:0x242527,
  brown:0x352b21, bluegrey:0x3d454a, oxblood:0x352420, olive:0x34332b, navy:0x1f242f, tan:0x4b4032, stone:0x47453f, teal:0x253335};
export const HOODS = {slate:0x1d2227, black:0x131417, red:0x2b1e1b, plum:0x241e23, teal:0x18292b, stone:0x3b3934, brown:0x271e15, green:0x1c251d};

/** Scenes where the market is at work (or cleaning up after); everywhere else in this set the water is coming. */
export const CALM = new Set(['mooring', 'pump-terraces', 'pump-scales', 'pump-ice', 'spire-salt', 'spire-aprons', 'ferry-carts']);
/** Scenes with a floating stall wedged in the gates: whoever stood there stands clear of it. */
export const WEDGED = new Set(['line', 'undertow']);
export const modeOf = id => CALM.has(id) ? 'calm' : 'flood';

const PI = Math.PI;

// A place is either {at, yaw} or {route:[[x, z, wait, face?]...], speed}. face: the way they turn while waiting.
// reach: {left|right: [x, y, z]} in the set, or {carry:...} handled by crowd.js. cue: a gesture of the shared cast.
// Few people, most of them left in the dark (shade: how much light falls on them); the three nearest at work
// (job: 'push' at the gate, 'lift' a child out of the water, 'haul' the bedding). Heads are their own: no hoods.
export const FOLK = [
  {id:'gate', body:'striker_1', lod:'near', size:1, coat:'slate', head:'none', load:'none', job:'push', shade:.8,
    flood:{at:[-.62, -2.98], yaw:PI, cue:'nervous', reach:{left:[-.82, 1.3, -3.69], right:[-.42, 1.34, -3.69]}},
    open:{at:[-1.05, -2.9], yaw:PI - .3, cue:'nervous'},
    wedged:{at:[-1.05, -2.56], yaw:2.5, cue:'nervous'},
    calm:{at:[-.2, -2.7], yaw:PI / 2, cue:'listen', reach:{left:[.12, .86, -2.82], right:[.12, .86, -2.6]}}},
  {id:'tall', body:'crew_3', size:1.07, coat:'charcoal', head:'none', load:'sack', shade:.3,
    flood:{at:[1.22, -3.32], yaw:PI - .2, cue:'nervous'},
    calm:{at:[.82, -2.7], yaw:-PI / 2, cue:'talk', reach:{left:[.48, .86, -2.58], right:[.48, .86, -2.84]}}},
  // the child is swung up out of the water onto her chest
  {id:'lifts', body:'townsfolk_6', lod:'near', size:1, coat:'bottle', head:'none', load:'none', job:'lift', shade:.85,
    flood:{at:[.1, -2.6], yaw:.5, cue:'wait', rise:.3},
    wedged:{at:[.45, -1.85], yaw:.5, cue:'wait', rise:.3},
    calm:{at:[-.75, -3.3], yaw:PI, cue:'wait'}},
  {id:'old', body:'striker_4', size:.9, bent:.32, coat:'brown', head:'none', load:'basket', shade:.4,
    flood:{at:[-1.5, -2.15], yaw:PI + .35, cue:'nervous'},
    wedged:{at:[-1.7, -2.25], yaw:PI + .5, cue:'nervous'},
    calm:{at:[.3, -3.2], yaw:0, cue:'listen', reach:{left:[.42, .84, -2.9], right:[.18, .84, -2.9]}}},
  {id:'slow', body:'striker_2', size:.94, bent:.3, coat:'stone', head:'cap', tone:'black', load:'cage', shade:.4,
    flood:{route:[[2.45, .3, 2.5, PI + .2], [2.36, -1.42, 0], [1.95, -1.82, 5, -2.1], [2.36, -1.42, 0]], speed:.55, cue:'nervous'},
    calm:{route:[[2.5, -.1, 9, PI], [2.3, -1.6, 0], [1.95, -1.95, 11, -2.2], [2.3, -1.6, 0]], speed:.5, cue:'wait'}},
  // hauling the bedding toward the stairs and back for more
  {id:'past', body:'townsfolk_5', lod:'near', size:1, bent:.14, coat:'navy', head:'none', load:'none', job:'haul', shade:.85,
    flood:{route:[[-1.9, -1.2, 1.5], [-.4, -2.0, 1.2]], speed:.5, cue:'nervous'},
    calm:{route:[[2.42, 1.15, 8, -PI / 2], [2.42, 4.4, 6, PI]], speed:.6, cue:'wait'}},
  // seen at the edge: looking back over the market toward the water
  {id:'calls', body:'townsfolk_2', lod:'near', size:.99, coat:'teal', head:'none', load:'basket', shade:.45,
    flood:{at:[-2.34, .98], yaw:1.15, cue:'talk', look:[6, 1.2, 1.4]},
    calm:{at:[-2.72, .76], yaw:-1.15, cue:'talk'}},
  // the boy on the slip who takes the line, in a pale apron (market.js hangs it)
  {id:'boy', body:'striker_1', size:.79, coat:'stone', head:'cap', tone:'slate', load:'none', shade:.6,
    flood:{at:[4.2, .35], yaw:PI / 2 + .3, cue:'wait'}, calm:{at:[4.2, .35], yaw:PI / 2 + .3, cue:'wait'}},
];

// Children are carried: `on` is who has them.
export const CHILDREN = [
  {id:'handed', on:'lifts', body:'townsfolk_1', size:.5, coat:'tan', head:'none', load:'none', shade:.8,
    flood:{seat:[0, 1.08, .36]}, calm:{seat:[.2, 1.02, .2]}},
];

/** Scenes where the watchman has folded the gates back: nobody can push at them. */
const OPEN = new Set(['rush', 'line']);
export const spotOf = (who, id) => {
  const mode = modeOf(id);
  if (mode !== 'flood') return who.calm;
  return WEDGED.has(id) && who.wedged ? who.wedged : OPEN.has(id) && who.open ? who.open : who.flood;
};

const ease = u => u * u * (3 - 2 * u);
const turnTo = (a, b, u) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * ease(Math.max(0, Math.min(1, u)));

/** Where somebody is `t` seconds into the scene: {x, y, z, yaw, walking}. Loops, never jumps. */
export function poseAt(spot, t) {
  if (!spot.route) return {x:spot.at[0], y:spot.y ?? 0, z:spot.at[1], yaw:spot.yaw, walking:false};
  const stops = spot.route, n = stops.length;
  const legs = stops.map(([x, z, wait], i) => {
    const [bx, bz] = stops[(i + 1) % n], far = Math.hypot(bx - x, bz - z);
    return {x, z, bx, bz, wait, walk:far / spot.speed, way:Math.atan2(bx - x, bz - z)};
  });
  let left = ((t % legs.reduce((s, l) => s + l.wait + l.walk, 0)) + 1e6) % legs.reduce((s, l) => s + l.wait + l.walk, 0);
  for (let i = 0; i < n; i++) {
    const leg = legs[i], before = legs[(i + n - 1) % n].way, face = stops[i][3];
    if (left < leg.wait) {
      // turn to what they stopped for, then toward the way on
      const T = Math.min(.8, leg.wait / 2);
      let yaw = face === undefined ? turnTo(before, leg.way, left / Math.max(T, 1e-3)) : turnTo(before, face, left / T);
      if (face !== undefined && left > leg.wait - T) yaw = turnTo(face, leg.way, (left - leg.wait + T) / T);
      return {x:leg.x, y:0, z:leg.z, yaw, walking:false};
    }
    left -= leg.wait;
    if (left < leg.walk) {
      const u = left / leg.walk;
      const yaw = leg.wait ? leg.way : turnTo(before, leg.way, left / .5);
      return {x:leg.x + (leg.bx - leg.x) * u, y:0, z:leg.z + (leg.bz - leg.z) * u, yaw, walking:true};
    }
    left -= leg.walk;
  }
  return {x:stops[0][0], y:0, z:stops[0][1], yaw:legs[0].way, walking:false};
}

// Far-off climbers (hill.js) and other extras: index -> a mix of coat, head and load that no near neighbour has.
const EXTRA_COATS = Object.keys(COATS), EXTRA_TONES = Object.keys(HOODS);
const EXTRA_HEADS = ['hood', 'scarf', 'hat', 'shawl', 'cap'];
const EXTRA_LOADS = ['none', 'roll', 'none', 'sack', 'case', 'none'];
export const mixFor = i => ({
  coat:EXTRA_COATS[(i * 5 + 3) % EXTRA_COATS.length],
  head:EXTRA_HEADS[i % EXTRA_HEADS.length],
  tone:EXTRA_TONES[(i * 3 + 1) % EXTRA_TONES.length],
  load:EXTRA_LOADS[(i + Math.floor(i / 6)) % EXTRA_LOADS.length],
  over:i % 3 === 1 ? 'cape' : 'none', // a blanket or short cape over the shoulders: another outline
});
