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
export const FOLK = [
  {id:'gate', body:'striker_1', size:1, coat:'slate', head:'hood', tone:'black', load:'roll',
    flood:{at:[-.62, -3.3], yaw:PI, cue:'nervous', reach:{left:[-.8, 1.2, -3.7], right:[-.45, 1.3, -3.7]}},
    wedged:{at:[-1.05, -2.56], yaw:2.5, cue:'nervous'},
    calm:{at:[-.2, -2.7], yaw:PI / 2, cue:'listen', reach:{left:[.12, .86, -2.82], right:[.12, .86, -2.6]}}},
  {id:'tall', body:'crew_3', size:1.07, coat:'rust', head:'cap', tone:'red', load:'sack',
    flood:{at:[1.22, -3.32], yaw:PI - .2, cue:'nervous'},
    calm:{at:[.82, -2.7], yaw:-PI / 2, cue:'talk', reach:{left:[.48, .86, -2.58], right:[.48, .86, -2.84]}}},
  // seen: three-quarter, under the lamp by the right-hand stall
  {id:'mother', body:'townsfolk_2', lod:'near', size:.98, coat:'cream', head:'shawl', tone:'plum', load:'child',
    flood:{at:[1.86, -2.93], yaw:-.95, cue:'nervous', look:[5, 1, -.5]},
    calm:{at:[1.5, -3.3], yaw:-.6, cue:'wait'}},
  {id:'old', body:'striker_4', size:.9, bent:.32, coat:'charcoal', head:'scarf', tone:'red', load:'basket',
    flood:{at:[-.2, -2.5], yaw:PI + .35, cue:'nervous'},
    wedged:{at:[-.2, -2.25], yaw:PI + .5, cue:'nervous'},
    calm:{at:[.3, -3.2], yaw:0, cue:'listen', reach:{left:[.42, .84, -2.9], right:[.18, .84, -2.9]}}},
  // the child goes up: she holds it over her head, he takes it from the crate
  {id:'lifts', body:'townsfolk_5', size:1, coat:'bottle', head:'cap', tone:'black', load:'none',
    flood:{at:[.45, -2.66], yaw:PI, cue:'wait', reach:{left:[.33, 1.62, -2.95], right:[.57, 1.62, -2.95]}, look:[.45, 1.9, -3.3]},
    wedged:{at:[.45, -1.85], yaw:PI, cue:'wait', reach:{left:[.33, 1.62, -2.14], right:[.57, 1.62, -2.14]}, look:[.45, 1.9, -2.5]},
    calm:{at:[-.75, -3.3], yaw:PI, cue:'wait'}},
  {id:'takes', body:'striker_3', size:.97, coat:'olive', head:'scarf', tone:'slate', load:'none',
    flood:{at:[.45, -3.32], y:.32, yaw:0, cue:'wait', reach:{left:[.57, 1.66, -3.02], right:[.33, 1.66, -3.02]}, look:[.45, 1.5, -2.7]},
    wedged:{at:[.45, -2.5], y:.32, yaw:0, cue:'wait', reach:{left:[.57, 1.66, -2.2], right:[.33, 1.66, -2.2]}, look:[.45, 1.5, -1.9]},
    calm:{at:[-2.72, -1.8], yaw:-PI / 2, cue:'talk'}},
  // stopped for somebody: turned back, hand out to the old man coming slowly behind
  {id:'waits', body:'townsfolk_6', size:.96, coat:'plum', head:'hood', tone:'stone', load:'lantern',
    flood:{at:[1.32, -2.22], yaw:.75, cue:'talk', hold:'left', reach:{left:[1.66, 1.02, -1.95]}, look:[1.95, 1.45, -1.85]},
    calm:{at:[-2.74, -.12], yaw:-2.1, cue:'talk'}},
  {id:'slow', body:'striker_2', size:.94, bent:.38, coat:'brown', head:'cap', tone:'stone', load:'cage',
    flood:{route:[[2.45, .3, 2.5, PI + .2], [2.36, -1.42, 0], [1.95, -1.82, 5, -2.1], [2.36, -1.42, 0]], speed:.55, cue:'nervous'},
    calm:{route:[[2.5, -.1, 9, PI], [2.3, -1.6, 0], [1.95, -1.95, 11, -2.2], [2.3, -1.6, 0]], speed:.5, cue:'wait'}},
  // past us toward the gate, and back again against the stream
  {id:'past', body:'crew_1', size:1.01, coat:'navy', head:'cap', tone:'teal', load:'case',
    flood:{route:[[2.42, 1.1, 2.5, PI - .5], [2.42, 4.6, 1.8, PI]], speed:.95, cue:'nervous'},
    calm:{route:[[2.42, 1.15, 8, -PI / 2], [2.42, 4.4, 6, PI]], speed:.6, cue:'wait'}},
  {id:'cross', body:'crew_2', size:1.03, coat:'bluegrey', head:'hat', tone:'black', load:'umbrella',
    flood:{route:[[-2.3, 3.25, 1.5, 2.6], [1.9, 3.25, 2.2, -2.6]], speed:1, cue:'nervous'},
    calm:{route:[[-2.3, 3.25, 6, 2.6], [1.9, 3.25, 7, -2.6]], speed:.6, cue:'wait'}},
  {id:'seeks', body:'crew_4', size:.95, coat:'oxblood', head:'shawl', tone:'brown', load:'roll',
    flood:{route:[[-2.4, -2.08, 2.5, .7], [-.78, -2.08, 3, PI - .5]], speed:.75, cue:'talk'},
    calm:{at:[2.12, .62], yaw:-1.86, cue:'listen', look:[.6, 1.55, .2]}},
  // seen in profile: at the right-hand stall, grabbing what can be saved
  {id:'saver', body:'townsfolk_3', lod:'near', size:1.02, coat:'tan', head:'hat', tone:'brown', load:'none',
    flood:{at:[2.6, -2.74], yaw:PI / 2 + .1, cue:'nervous', reach:{left:[2.98, .98, -2.94], right:[2.98, 1.02, -2.55]}},
    calm:{at:[2.62, -2.74], yaw:PI / 2, cue:'talk', reach:{right:[2.98, 1.05, -2.6]}}},
  // seen: looking back over the market toward the water, under the key lamp
  {id:'calls', body:'townsfolk_1', lod:'near', size:.99, coat:'teal', head:'shawl', tone:'stone', load:'basket',
    flood:{at:[-2.34, .98], yaw:1.15, cue:'talk', look:[6, 1.2, 1.4]},
    calm:{at:[-2.72, .76], yaw:-1.15, cue:'talk'}},
  // the boy on the slip who takes the line, in a pale apron (market.js hangs it)
  {id:'boy', body:'striker_1', size:.79, coat:'stone', head:'cap', tone:'black', load:'none',
    flood:{at:[4.2, .35], yaw:PI / 2 + .3, cue:'wait'}, calm:{at:[4.2, .35], yaw:PI / 2 + .3, cue:'wait'}},
];

// Children are carried: `on` is who has them. Flood: the first goes up from hand to hand.
export const CHILDREN = [
  {id:'babe', on:'mother', body:'townsfolk_1', size:.45, coat:'oxblood', head:'hood', tone:'red',
    flood:{seat:[.2, 1.02, .2]}, calm:{seat:[.2, 1.02, .2]}},
  {id:'handed', on:'lifts', body:'townsfolk_6', size:.43, coat:'cream', head:'cap', tone:'green',
    flood:{seat:[0, 1.56, .34]}, calm:{seat:[.2, 1.02, .2]}},
];

export const spotOf = (who, id) => {
  const mode = modeOf(id);
  return mode === 'flood' && WEDGED.has(id) && who.wedged ? who.wedged : who[mode];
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
