// The few hand-set cameras that beat the rule (framing.js), and the face a choice cuts to. Pure data.
// A move stands in for one note of the script's staging, named by its `when` ('open', a line number, 'choice').
//   camera.position = lerp(m.from.p, m.to.p, smoothstep(t / m.secs)); lookAt(lerp(m.from.at, m.to.at, k)).
//   Extras: hand (1 = keep the handheld sway, absent = locked off); hide (actors to hide);
//   lantern (key/rim intensity 0, the lantern is the only light). Positions are set-local.
//   considerFor(node, choice, state) feeds film.consider().

const still = (p, at) => ({p, at});
const move = (from, to, fov, secs, extra) => ({from, to, fov, secs, ...extra});

// The baths ward (sets/baths.js). Low on the pool floor, people whole between the beds, the board against
// the panes and the depth mark whole; no talking head is ever cut by the frame. Every line has one of these.
const WARD_CAST = ['mara', 'sil', 'teo', 'ines'];
const ward = (from, to, fov, extra) => move(from, to, fov, 9, {through:true, in:'ward', ...extra});
// from the right and from the left of the shallow end, toward the board (checked: every head of every scene
// inside the frame, the depth mark whole and clear of them)
const W_A = () => ward(still([2, 1.25, 2.6], [.6, 2, -2.8]), still([1.93, 1.26, 2.45], [.6, 2, -2.8]), 46);
const W_B = () => ward(still([-1.6, 1.35, 3.1], [-1.4, 1.85, -2.6]), still([-1.59, 1.35, 2.98], [-1.4, 1.86, -2.6]), 44);
// turned round: from under the board to the steps and whoever looks down from them
const W_BACK = () => ward(still([-1.4, 1.35, -2.4], [.4, 1.6, 3.3]), still([-1.34, 1.35, -2.23], [.4, 1.6, 3.3]), 44, {hide:['ines']});
// the porter and their cage
const W_CAGE = () => ward(still([0, 1.15, 2], [-2.8, 1.6, -.6]), still([-.1, 1.16, 1.93], [-2.8, 1.6, -.6]), 46, {hide:['mara', 'teo']});
// the plan's two: straight down from the board's tip, and her hand under a patient's
const W_DOWN = () => ward(still([-.8, 5.2, .7], [-.85, 0, -.75]), still([-.8, 5, .55], [-.85, 0, -.8]), 38, {lantern:true});
const W_HANDS = () => ward(still([.55, 1.2, -.62], [.6, .69, -1.4]), still([.56, 1.17, -.67], [.6, .69, -1.4]), 14, {lantern:true, hide:WARD_CAST});

/** node id -> when -> move */
// South Quay: the boat across the water; Sil by her lantern; the laid table in the flood.
// passing the laid table, low over the water
const QUAY_TABLE = () => move(still([-2.7, 1.02, -9.9], [-.5, .8, -12.7]), still([-2.5, .98, -9.7], [-.45, .8, -12.7]), 17, 9, {through:true});
// Sil far off at the rail, the table's lamp large in the near left
const QUAY_SIL = () => move(still([.5, 1.2, -8.5], [-.5, 1.4, -27.7]), still([.4, 1.2, -9.2], [-.55, 1.42, -27.7]), 17, 9, {through:true});
// The Quince foredeck: the two of them.  The wheelhouse: through the rain on her glass.
// the two of them in profile on the boat, the jar lamp over Sil, the saloon front behind
const DECK_PAIR = () => move(still([.2, 1.5, -3.05], [0, 1.27, -.35]), still([.08, 1.48, -2.8], [.03, 1.29, -.35]), 30, 9, {through:true});
const WHEEL_GLASS = () => move(still([1.1, 1.72, -4.1], [.3, 1.45, .4]), still([.85, 1.7, -3.9], [.3, 1.45, .4]), 17, 9, {through:true});
// the wheel under their hands; her mouth at the radio
// The pump house: the wheel over a small dark back; his hand on her red iron; the telephone, lamp behind the ear.
const PUMP_WHEEL = () => move(still([-.3, .7, 4.2], [0, 2, -4]), still([-.28, .72, 3.7], [0, 2, -4]), 40, 11, {through:true, turn:{teo:Math.PI}});
const PUMP_HAND = () => move(still([-2.16, 1.42, .12], [-1.7, 1.17, -1.12]), still([-2.12, 1.4, .02], [-1.7, 1.17, -1.12]), 19, 9, {through:true});
const PUMP_PHONE = () => move(still([-.98, 1.6, 3], [-1.27, 1.58, -.55]), still([-1, 1.6, 2.75], [-1.27, 1.58, -.55]), 10, 9,
  {through:true, turn:{teo:Math.PI / 2}, wheel:{ear:[-1.62, 1.82, -1.05]}});
const TOWER = () => move(still([.55, 2.4, 2.1], [-.2, .5, -5]), still([.5, 2.34, 1.75], [-.2, .45, -5]), 46, 10, {through:true});
// The wheelhouse (PLACES.md 5): backs, hands and profiles against the storm sky. beam = seconds until the
// searchlight stands on beamAt. p, a drift to q, at, fov.
const WH = (p, q, at, fov, extra) => move(still(p, at), still(q, at), fov, 9, {through:true, in:'wheelhouse', ...extra});
const WH_ROOM = beam => WH([.98, 1.5, 1.62], [.9, 1.49, 1.48], [-.25, 1.33, -1.2], 42, {beam});
const WH_HANDS = beam => WH([-.95, 1.5, -1.4], [-.85, 1.46, -1.36], [.03, 1.06, -.86], 26, {beam, beamAt:[0, 1.1, -.9], hold:true}); // PLACES.md (b): hands, not a face
const WH_RADIO = beam => WH([1.52, 1.57, .02], [1.5, 1.57, .12], [.62, 1.52, .08], 30, {beam, beamAt:[.82, 1.55, .1]});
const WH_SIL = beam => WH([-1.45, 1.6, -.2], [-1.4, 1.6, -.28], [0, 1.53, -.62], 24, {beam, beamAt:[0, 1.55, -.6]});
const WH_HELM = beam => WH([.52, 1.66, .5], [.46, 1.64, .36], [-.22, 1.45, -1.3], 30, {beam});
const WH_ENGINE = () => WH([1.3, 1.5, .25], [1.22, 1.47, .15], [.42, .86, -.85], 30);
// from outside, through the wet glass: both faces from the front (the ferry route's lines)
const WH_OUT = () => WH([.8, 1.62, -3.6], [.72, 1.6, -3.35], [.25, 1.47, .1], 18);
const WH_MARA = beam => WH([1.5, 1.58, .5], [1.46, 1.58, .55], [.45, 1.53, 1.18], 20, {beam, beamAt:[.55, 1.55, 1.2]});
// Dock Nine: up her side from the skiff; the tin passed out of her hatch; Sil's face against the falling paper.
const DEBT_HULL = () => move(still([-2.2, 1, 3.2], [.7, 2.9, -8]), still([-2, 1.02, 2.75], [.75, 2.75, -8]), 42, 10);
const DEBT_HATCH = () => move(still([1.5, 1.35, -5.4], [3.0, 1.15, -7.85]), still([1.7, 1.3, -5.8], [3.02, 1.1, -7.85]), 26, 9, {through:true});
const DEBT_SIL = () => move(still([-1.05, 1.6, 2.35], [.6, 1.57, -.35]), still([-.9, 1.6, 2.4], [.6, 1.57, -.35]), 10, 9, {through:true});
// The boat road, always over whoever speaks: their three-quarter face at the left, the chain of lamps curving away to the moon.
const OVER_SIL = () => move(still([1.25, 1.68, 1.65], [.05, .72, -8]), still([1.15, 1.66, 1.45], [.05, .72, -8]), 24, 10, {hide:['mara', 'teo', 'ines'], turn:{sil:-.8}});
const OVER_TEO = () => move(still([-.85, 1.7, 1.4], [.1, .72, -8]), still([-.9, 1.68, 1.2], [.1, .72, -8]), 24, 10, {hide:['mara', 'sil', 'ines'], turn:{teo:-.7}});
const OVER_MARA = () => move(still([.05, 1.68, 1.8], [.3, .72, -8]), still([0, 1.66, 1.6], [.3, .72, -8]), 24, 10, {hide:['sil', 'teo', 'ines'], turn:{mara:-.7}});

export const moves = {
  // the ward: every line of every scene played in the drained bath
  'pump-sleepers':{0:W_B(), 1:W_A(), 2:W_HANDS(), 3:W_A(), choice:W_B()},
  'pump-cage':{0:W_CAGE(), 1:W_A(), 2:W_A(), choice:W_CAGE()},
  'pump-palm':{
    open:ward(still([.5, 1.3, .8], [.14, .77, .22]), still([.44, 1.22, .72], [.14, .77, .22]), 15, {hide:WARD_CAST}),
    0:W_A(), 1:W_BACK(), 2:W_B()},
  'pump-first':{open:W_DOWN(), 0:W_CAGE(), 1:W_CAGE(), 2:W_HANDS()},
  'spire-triage':{open:W_A(), 0:W_B(), 1:W_BACK(), 2:W_A(),
    3:ward(still([.5, 1.3, .75], [.2, .75, .15]), still([.44, 1.22, .68], [.2, .75, .15]), 16, {hide:WARD_CAST})},
  'spire-seconds':{open:W_DOWN(), 0:W_A(), 1:W_B(),
    2:ward(still([.75, 1.15, .85], [.28, .86, .14]), still([.68, 1.12, .78], [.28, .86, .14]), 18, {hide:WARD_CAST})},
  'ferry-orchard':{0:W_A(), 1:W_BACK()},
  'ferry-count':{2:W_B()},
  'pump-span':{0:OVER_SIL(), 2:OVER_SIL()}, 'pump-tow':{0:OVER_SIL(), 1:OVER_TEO(), 2:OVER_SIL()}, 'ferry-bridge':{open:OVER_SIL(), 2:OVER_MARA()},
  // the signal tower: from above her shoulder, the red lamp and the mic, the whole port in streets below
  'spire-entry':{open:TOWER()}, 'spire-bridge':{open:TOWER()}, 'spire-jack':{3:TOWER()},
  'spire-calls':{3:TOWER()}, 'spire-bells':{0:TOWER()},
  // down the aisle, dead centre
  archive:{open:move(still([-.2, 1.5, 1.7], [-.2, 1.5, -12]), still([-.2, 1.5, .9], [-.2, 1.5, -12]), 34, 9),
    // behind Mara's cheek: them against the flames
    1:move(still([.9, 1.56, 2.75], [.32, 1.5, .82]), still([.85, 1.56, 2.6], [.32, 1.5, .82]), 10, 9)},
  wick:{0:QUAY_TABLE(), 1:QUAY_SIL(), 2:WH_ENGINE(), 3:WH_ROOM(1.5), 4:WH_MARA(3), 8:WH_HANDS(2)},
  'ferry-entry':{open:DECK_PAIR()},
  little:{open:PUMP_WHEEL(), 0:PUMP_PHONE(), 2:PUMP_HAND(), 4:PUMP_HAND()},
  truth:{0:PUMP_WHEEL()}, silence:{0:PUMP_WHEEL()}, 'pump-wheel':{open:PUMP_WHEEL()},
  // the wheelhouse; wick's first two lines are on the quay (above, merged)
  sealed:{0:WH_ENGINE(), 1:WHEEL_GLASS()},
  home:{0:WH_HANDS(1.5), 1:WHEEL_GLASS(), 2:WH_SIL(2)},
  uniform:{1:WH_ROOM(1), 2:WH_SIL(1.5)},
  call:{1:WH_MARA(1), 2:WH_HANDS(1)},
  answer:{0:WH_MARA(1.5), 1:WH_HELM(1)},
  quiet:{0:WH_RADIO(1), 1:WH_ROOM(2), 2:WH_HELM(1.5)},
  static:{1:WH_RADIO(2.5), 2:WH_HELM(1)},
  passage:{0:WH_ROOM(2), 1:WH_HELM(2)},
  'ferry-promise':{0:WH_ROOM(1.5), 1:WH_OUT(), 2:WH_OUT(), 3:WH_OUT()},
  'ferry-nine':{0:DEBT_HULL()}, 'ferry-margin':{open:DEBT_HULL()}, 'ferry-deed':{open:DEBT_HULL()}, 'ferry-hatch':{open:DEBT_HATCH(), 0:DEBT_SIL()},
  // the night market (hill stairs cameras belong to the stairs builder: add lines inside these objects, not a second key)
  stairs:{
    // bulbs converging on the gate, the white stairs behind it
    open:move(still([.3, 1.1, 5.4], [.2, 1.75, -3.75]), still([.26, 1.1, 4.9], [.2, 1.78, -3.75]), 24, 9, {bare:true, hide:['mara', 'sil', 'watchman']}),
    // the bell rope, the queue soft behind
    2:move(still([-.15, 1.45, -1.25], [-1.05, 1.6, -3.02]), still([-.25, 1.47, -1.45], [-1.05, 1.6, -3.02]), 17, 8, {bare:true, hide:['sil', 'watchman']}),
    // "the water is in the street": low over it, a lantern adrift and the lamps standing in it
    // she and Sil come to the gate; seen from the stair side, the chain across in front of them
    3:move(still([.02, 1.3, -5.15], [0, 1.3, -2.85]), still([.02, 1.3, -4.95], [0, 1.32, -2.85]), 24, 9, {hold:true, hide:['watchman'], stand:{mara:[.36, -2.85, -1.25], sil:[-.36, -2.85, 1.25]}}),
  },
  // the girl, at a child's height
  rush:{
    // up the flight itself, from the open gate: backs and lanterns climbing into the flood
    0:move(still([.6, 1.5, -2.4], [.25, 2.2, -8]), still([.55, 1.52, -2.65], [.25, 2.22, -8]), 34, 9, {hold:true, hide:['mara', 'sil', 'watchman', 'girl', 'woman']}),
    // boots passing, from a step, the light above
    2:move(still([.45, .5, -3.55], [.25, 1.9, -8]), still([.42, .55, -3.75], [.25, 2, -8]), 34, 8, {bare:true, hide:['mara', 'sil', 'watchman', 'girl', 'woman']}),
    1:move(still([-.35, 1.05, -.45], [-1.45, .92, -2.6]), still([-.42, 1.05, -.6], [-1.47, .92, -2.6]), 17, 8, {bare:true, hide:['mara', 'sil']})},
  // up from her desk to every lantern she ever charged rent on, out of the window
  rent:{open:move(still([-.2, 1.35, 1.35], [-.15, .85, -.1]), still([-.2, 2.45, -.8], [-.2, 1.7, -12]), 40, 6, {hide:['mara', 'ines']})},
};

export function moveFor(nodeId, when) {
  return moves[nodeId]?.[when] ?? null;
}

/**
 * Who a choice or a big line is about, where no hand-set move says (framing.js 'about': that face at three quarters,
 * on 50 mm, nobody's back across it). Cast ids: Voss is 'ines'. A choice with no entry is about whoever spoke
 * last who is not Mara. {hold:true}: the one in the picture is not the speaker on purpose (Mara's own hands are
 * at work, or the thing decided over is shown); a speaker-in-picture rule leaves these lines alone.
 */
const not = on => ({on, hold:true});
export const about = {
  cables:{2:not('sil')},
  wake:{0:not('sil')},
  // the gate wheel and the water (acts.js, drowning.js), and Mum's last words heard in the black after it
  recording:{3:{hold:true}, 4:{hold:true}},
  'spire-needle':{0:not('ines'), choice:'ines'},
  'spire-case':{1:not('ines')},
  'spire-pledge':{1:not('ines')},
  signature:{0:not('ines')},
  'advance-tag':{4:not('ines')},
  little:{4:'teo'},
  'pump-breath':{1:not('teo'), 2:'teo', 3:not('teo'), choice:'teo'},
  'pump-blue':{0:'teo'},
};

/** Whom the picture of a line (or of 'choice') is about, of those who are there. -> a cast id, or undefined. */
export function whomOf(node, when, present) {
  const entry = about[node.id]?.[when];
  const said = when === 'choice' ? (node.lines ?? []).map(line => speakerId(line[0])).reverse() : [];
  return [typeof entry === 'string' ? entry : entry?.on, ...said].find(who => who && who !== 'mara' && present(who));
}

import { castId } from '../story/stage.js';
import { speakerId } from './shots.js';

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
