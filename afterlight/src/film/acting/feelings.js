// What each line does to the faces: the one who says it, then the one who hears it, written per line of each scene.
// n neutral, w worry, g grief, a anger, f fear, h warm, t tired; the digit is the strength (0.1 steps).
//   feelingFor(node, line, speaking) -> [feeling, weight] | null
import { LINES } from '../../night/lines.js';
const NAME = {n:'neutral', w:'worry', g:'grief', a:'anger', f:'fear', h:'warm', t:'tired'};
const TABLE = {
  // ---- the opening
  returns:'g5/g5 h3/g6 g6/g5 t4/w4', notebook:'w5/w4 g7/w5 a5/w5', postage:'g6/w5 g5/w5 a5/w5',
  wick:'f6/f5 w6/w6 w5/w6 w4/h3 w6/w6 a6/w6 w7/w6 w7/g6 w5/w5',
  recording:'a4/g6 g8/w6 w7/g7 g7/g7 f7/f5', sealed:'w6/w4 w6/w6', wake:'w7/f5 a5/f5 w6/w5 w5/w5',
  home:'h5/h4 h4/h5 h5/h4', uniform:'h4/w4 w3/h4 h5/h3', call:'w4/w5 w5/w4 w6/w6', answer:'w6/w4 h6/h5',
  quiet:'g5/w4 w4/g4 h5/h5', static:'f7/f6 w7/w6 g7/g6', passage:'w5/w5 w6/w5', mooring:'h5/h6 w4/h3',
  cables:'f8/f7 w6/f6 f7/f8', stairs:'w6/w5 w7/w6 w8/w6 f6/f6', rush:'w4/f6 a6/g5 w6/f5', line:'t4/h3 w5/w5 h6/h4',
  undertow:'f9/f7 w5/f6 f7/f6', little:'f6/w6 w5/w6 w7/f6 w7/g6 g6/g5', truth:'h3/g5 g6/g6 w6/w5',
  silence:'t5/w4 w4/t4 g7/g6', archive:'w5/w6 g7/w4', 'advance-tag':'f6/n3 n3/f7 a7/w4 w4/a6 a6/w4',
  sixpence:'w5/w4 g4/w4 h4/g4 g6/g5', backhand:'a6/w4 w4/a6 a5/g4 n3/w4',
  rent:'w5/f5 g5/a5', number:'w5/w5 a5/g5 g7/g6', name:'g5/w5 a7/w5 g7/g5',
  authority:'w5/w5 f5/w6 w6/f6 w6/w6', signature:'w5/w4 g4/w4 h3/w5', refusal:'a6/g5 g5/a4',
  switch:'h5/w5 w7/w5 w5/w5 t4/w6',
  // ---- the pump house
  'pump-entry':'w5/w5 w5/w5 g5/g4', 'pump-hands':'h5/g4 g4/h4 h6/h5', 'pump-strap':'w5/w5 a4/w4 h3/a3',
  'pump-ways':'w6/w5 w5/w5 w6/w6 h3/g5 a4/w6', 'pump-draw':'w5/w5 w6/w5 w6/w6 a7/w5',
  'pump-names':'g5/g4 w5/w5 w5/w5 g6/g5', 'pump-lot':'h4/h3 w3/h4 h5/h4 w5/w6',
  'pump-hooks':'w4/w5 w5/g4 g4/w4 w6/w5', 'pump-pilot':'w6/w5 g5/w5 w6/g6 f6/g5',
  'pump-lottery':'w5/w5 w6/w6 w6/a3 w5/f4', 'pump-lift':'f6/w6 w7/f7 f7/f6 f6/w5',
  'pump-garden':'w3/w4 a6/g4 g5/a4 w5/w4', 'pump-sleepers':'w5/w5 w5/w5 w5/w5 g5/w4',
  'pump-arcade':'h5/h4 h4/g4 w5/g5 w6/w5', 'pump-span':'w5/w5 w6/w5 a4/w5', 'pump-cage':'w5/w5 f5/w5 w6/w5',
  'pump-terraces':'w5/w5 g6/w6 g5/g5', 'pump-tow':'w6/w6 w6/f5 f7/f6', 'pump-wheel':'h4/g4 h4/g5 w6/w5',
  'pump-pit':'g6/g4 g4/g5 h4/h3 g4/w4', 'pump-marks':'w4/w5 w6/w5 w6/w5 w5/w6', 'pump-hawser':'t4/h4 h4/t3 h4/h5',
  'pump-breath':'f8/f7 w6/f6 f6/g5 w6/f6', 'pump-arrows':'h3/g4 w5/w5 w5/w4', 'pump-pull':'w6/f5 w6/w6 w5/f6',
  // endings of the pump house
  'pump-ninety':'h4/g5 g5/g5 h3/g4', 'pump-palm':'g5/g6 g4/g6 g7/g7', 'pump-mark':'g5/g6 g5/g6 g5/g5 w4/g6',
  'pump-lots':'w4/w4 t4/w4 g6/g4 g4/g6', 'pump-jam':'g7/g6 g6/g7 w5/g6', 'pump-street':'w3/t4 w4/w3 h4/w3 h5/g3',
  'pump-ledge':'h4/h3 h4/h4 h5/h5', 'pump-seven':'g6/g5 g4/g6 h3/g6', 'pump-stew':'g5/g5 g6/g5 t4/g4',
  'pump-porter':'h4/h3 g4/h3 h4/h4 h3/h4', 'pump-first':'g6/g6 g8/g7 g6/g6', 'pump-cellar':'g5/g5 h5/g4 t4/t3 h4/g4',
  'pump-scales':'h3/w3 h5/h5 w4/g4', 'pump-ice':'g5/g6 a4/g5 a5/g5', 'pump-bones':'g5/g5 g6/g5 g5/g5 g5/g6',
  'pump-waltz':'w4/w4 h3/g4 h5/h4 w4/h4 h5/g3', 'pump-hem':'g6/g6 g8/g6 g8/g6 g5/g7', 'pump-mattresses':'h5/h4 w3/h4 h6/h5',
  'pump-socks':'w3/h4 h5/h5 h6/h5 h6/h6', 'pump-blue':'f8/f8 g3/g8 g9/g5', 'pump-brake':'w4/g4 h4/h3 h5/h5',
  'pump-almanac':'w5/w5 w4/g5 g5/g5', 'pump-backward':'f5/w5 t4/w4 w4/t4', 'pump-winter':'t4/w5 w5/g4 g5/w5',
  'pump-eighth':'h3/h3 h4/h4 h5/h4 h6/h6', 'pump-refusal':'a6/g5 t5/g5 h3/g4', 'pump-grove':'t4/g4 g5/g4 h4/g3',
  // ---- the tower
  'spire-entry':'w5/w5 w5/w4 n3/w6 w6/w6', 'spire-needle':'g6/g4 w6/g5 w5/w5 w5/w5',
  'spire-jack':'w5/w5 w4/w4 w4/w5 w5/w5', 'spire-pledge':'w5/w5 a6/w4 w5/a4', 'spire-case':'w4/w5 g6/w6 w5/w5',
  'spire-calls':'h5/w4 h4/w4 h3/w5 f7/f6', 'spire-orders':'w6/w5 g4/w5 h3/w5 w6/w6 w5/w5 w6/w5',
  'spire-stay':'w4/w5 g6/w4 w5/w4 w5/w5 w5/w5', 'spire-brother':'w5/w5 w5/w5 g5/w5 h3/g5',
  'spire-claims':'w5/w5 w5/w5 w5/w5 w4/w5', 'spire-bells':'h4/w4 w5/w5 h4/w5 w5/w5',
  'spire-shutters':'w5/w5 w6/w5 w4/w5 w5/w5', 'spire-bridge':'f6/w6 w6/f5 a5/g5 w5/w6',
  'spire-seal':'a4/w5 w5/w5 w5/w5 w5/w5', 'spire-reserve':'w5/w5 g6/g4 w5/w5 h3/w5',
  'spire-office':'a4/w5 h3/g4 g6/g4 w5/w5 w6/w6',
  'spire-injunction':'w3/w5 w4/g4 g5/g4', 'spire-dismissed':'n4/g5 g6/g5 g5/g6', 'spire-correction':'g4/g5 g6/g5',
  'spire-first-turn':'w5/w4 h5/h4 h4/w3', 'spire-window':'g3/g5 g6/g5 w6/w5', 'spire-voice':'w4/w5 w4/w4 n3/w3 a3/n3',
  'spire-homecoming':'h4/g3 g5/g4', 'spire-lost-names':'t4/g4 w3/a4 a6/w4', 'spire-donors':'w5/g4 h4/w4 h4/h4 g4/g5',
  'spire-carillon':'h6/h5 h4/g4 h4/h4 h5/h5', 'spire-missing-bell':'g6/g5 f6/w6 w7/f6 f4/h4',
  'spire-chain':'w4/g4 a5/w5 t4/a4', 'spire-salt':'h3/w3 t4/h4 h5/h4', 'spire-aprons':'g5/g5 g4/g6 g5/g6 g5/g4',
  'spire-paper':'w4/w4 w4/w5 h3/h4', 'spire-orchard':'w4/g4 h4/h3 h5/h5', 'spire-eleven-yards':'a5/g5 g4/g6 g7/g7 g6/g6',
  'spire-triage':'t4/g4 g5/g6 g4/w4 h4/g5', 'spire-lilies':'h4/h5 h5/h5 h6/h5', 'spire-impostor':'w5/w5 w4/f5 g8/g5',
  'spire-pears':'h4/h3 g3/h4 h4/g4 h3/h4', 'spire-ninety':'w5/w4 h4/g4 h4/g4', 'spire-trickle':'f6/f6 g5/g7 w5/g7 g6/g5',
  'spire-seconds':'t4/w4 g4/g4 h4/h3', 'spire-caucus':'g6/w4 h3/g4 w4/h4', 'spire-office-hours':'w4/w4 g4/g4 a4/g5',
  'spire-successor':'g6/g4 w5/w4 f5/g5 g6/g5',
  // ---- the ferries
  'ferry-entry':'g4/g4 w6/w5 w4/w5 w7/w7', 'ferry-promise':'h6/h5 w5/w5 h4/g4 g5/w5',
  'ferry-landings':'h4/w4 f6/w6 w7/w6 w5/w5', 'ferry-baths':'h4/h3 w7/w6 g5/g4 w5/w5',
  'ferry-bridge':'f6/w6 w6/w6 w5/w5 w5/w5', 'ferry-nine':'g4/w4 t5/g5 w3/a5 w5/w4 n3/a6',
  'ferry-lift':'w5/w5 f5/w5 w5/w5 a4/g5', 'ferry-count':'g4/h4 h5/h4 h5/h4', 'ferry-note':'w4/w5 g6/g5 g6/g6 g5/g6',
  'ferry-beds':'g4/g5 g7/g6 g6/g8 g6/g7', 'ferry-roof':'f7/f6 w6/w6 w6/w5', 'ferry-tea':'t4/h3 w4/h3 h4/h4 h4/w3',
  'ferry-empty':'g5/g5 g6/g6 g6/g5', 'ferry-roll':'w4/g4 g6/w5 g6/g5 g4/g4', 'ferry-ward':'w5/w5 g6/w4 w6/w5',
  'ferry-orchard':'g6/g4 h4/g4 h5/h4', 'ferry-bell':'g6/g5 g6/g6 h4/g4', 'ferry-island':'t4/w4 h4/h4 h4/h4',
  'ferry-gap':'w6/w5 w6/w6 a4/w6 w7/f5', 'ferry-glove':'h3/h4 f6/g4 h6/h6', 'ferry-following':'g5/g4 g4/g6 g6/g4 h4/g5',
  'ferry-keel':'w3/g5 g7/g5 h4/g4', 'ferry-customs':'w4/w5 w5/w5 w5/g5', 'ferry-surety':'g3/g4 h3/w3 h4/h3',
  'ferry-installments':'t4/w4 h4/g3 h4/g3', 'ferry-cargo':'h5/h4 g5/g5 h4/h4', 'ferry-arcade':'w5/w5 w5/f5 w5/w5',
  'ferry-clock':'h5/h4 h4/h5 w4/h3', 'ferry-carts':'g6/g5 g7/g6 g6/g6', 'ferry-catch':'w4/h3 h4/h4 h4/h3',
  'ferry-account':'w4/w5 w5/w4 w5/w5 g4/w4', 'ferry-margin':'h3/h4 h5/h4 h5/g4 h6/h5', 'ferry-stay':'w5/g4 w6/w5 h4/g5',
  'ferry-deed':'g4/g5 g6/g5 w5/g5 h4/g4 h5/h4', 'ferry-order':'w4/w5 w4/w5 g5/w5 w5/w5',
  'ferry-eleven':'g4/h4 g5/g5 g6/g6 h4/g4', 'ferry-spoon':'g7/g6 g5/g6 g5/g5 g8/g6',
  'ferry-forgery':'g5/w4 w6/w6 f4/h3 h3/g5', 'ferry-hatch':'w5/w5 w6/w5 w5/w6', 'ferry-roots':'a4/w3 h4/h3 h4/g5',
  'ferry-current':'h3/g4 g4/g5 g5/g5 g6/g6', 'ferry-breach':'t4/h3 h3/g4 h5/h4 h5/h4',
};

// ---- the night's pieces (src/night): the same codes, by the key of the line in night/lines.js
const NIGHT = `
s1 w5/w4 s2 h4/g4 s3 w6/w4 s4 g7/g6 s5 g4/g6 s6 g8/g6 s7 h4/g5 s8 h4/h4 s9 h4/g4 s10 h4/h4 s11 w3/w3 s12 g4/w4 s13 h5/g6 s14 g5/h4 s15 g5/g5 s16 w6/g4 s17 h3/w4 s18 h4/g4
c1 w5/w5 c2 a4/g6 c3 f6/w6 c4 g5/f5 c4s g5/g5 c5 f5/w5 c6 h5/w4 c7 h5/h5 c8 w6/f5 c9 f7/w7 c10 a4/f6 c11 w7/f6 c12 w7/f6 c13 h5/f4 c14 w5/g4 cT w5/w5
q1 a5/g5 q2 w6/w5 q3 w4/h4 q4 t4/h4 q5 t5/g5 q6 w6/w5 q7 f7/w7 q8 f7/w7 q9 w5/f6 q10 f6/w6
k1 h5/h4 k2 h4/h4 k3 h5/h4 k4 h4/h4 k5 w4/h4 k6 h4/h4 k7 h4/h4 k8 w4/w4
n1 h4/h4 n2 t4/w5 n3 h4/w4 n4 h4/h4 n5 t4/w4 w1 f6/w5 w2 w5/f6 w3 h5/h4 w4 w6/f4 w5 g6/w4 w6 a5/g4 w7 w5/w5 w8 f7/w6 w9 w6/f6 w10 f5/w5 w11 w5/f4
e1 n3/w4 e2 w4/w3 e3 g4/w4 e4 w4/w4 e5 g5/w4 e6 g4/g5
d1 n3/w4 d2 w5/w4 d3 a4/w5 d4 a6/w3 d5 n3/a5 d6a n3/a5 d6 a4/a6 d7 n3/a5 d8 a7/w4 d9 a8/w4 d10 a6/w5 d11 a7/w5 d12 a6/g5 d13 g6/g5 d14 w4/g4 d15 w4/g6 d16 g5/g6
x1 g5/g6 x2 w5/g5 x3 g6/g6 x4 g5/g5
p1 h4/h4 p2 w4/w4 p3 h4/h4 p4 h5/h4 p5 h4/h4 p6 h6/g4 p7 w6/f5 p8 w5/f5 p9 h5/h4 p10 g5/g5 p11 g5/g5 p12 w4/g5 p13 g6/g6
r1 f7/w7 r2 n3/a5 r3 w5/w4 r4 t4/w4 r5 g4/a4 t1 a5/w4 t2 t5/w5 t3 a5/w4 t4 w4/a5 t5 w3/w6 t6 w6/w5 t7 w7/f5 t8 g6/g5 t9 g5/g5 t11 w5/w6 t12 f7/f7 v1 w4/w6 v2 w3/w5
h1 h5/h4 h2 h5/h4 h3 t5/w4 f1 g5/w4 f2 g4/g4 f3 h4/g4 f4 g4/g4 f5 w5/w5 f6 w4/w4 f7 w7/f5 f8 w5/f4 f9 f6/w6 f10 t6/w5 f11 w6/f5 f12 g5/g5 g1 w6/w6 g2 w5/w5
m1 h6/h4 m2 h5/h5 m3 w4/g5 m4 g5/h5
`;
// the kit's smile is strong (its mouthSmile gain is 1.9): at .4 it is already a grin, so warmth is worn at half
const worn = (name, weight) => [name, name === 'warm' ? Math.round(weight * 55) / 100 : weight];
const pair = text => text.split('/').map(code => worn(NAME[code[0]], +code.slice(1) / 10));
const table = new Map(Object.entries(TABLE).map(([id, text]) => [id, text.split(' ').map(pair)]));
const night = new Map();
const words = NIGHT.trim().split(/\s+/);
for (let i = 0; i < words.length; i += 2) {
  const line = LINES[words[i]];
  if (line) night.set(line[0] + '|' + line[1], pair(words[i + 1]));
}

/** The feeling on a face while this line is up (`speaking`: it is theirs). Past the last line, while a choice is
 *  weighed, everyone keeps what the last line left them with. */
export function feelingFor(node, line, speaking, said = '') {
  // a night piece's line is known by its words; one nobody wrote down yet still finds the listener awake
  const own = night.get(said);
  if (own) return own[speaking ? 0 : 1];
  const rows = table.get(node?.id);
  if (!rows?.length || line === undefined) return null;
  const row = rows[Math.min(line, rows.length - 1)];
  return row[speaking && line < node.lines.length ? 0 : 1] ?? null;
}
export const feelingIds = [...table.keys()];
export const feelingLines = id => table.get(id)?.length ?? 0;
export const nightFeeling = key => LINES[key] ? night.get(LINES[key][0] + '|' + LINES[key][1]) ?? null : null;
