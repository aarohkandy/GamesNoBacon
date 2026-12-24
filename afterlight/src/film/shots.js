import { castId, stageFor, actors as STAGE_PEOPLE } from '../story/stage.js';
import { VOICES, MARA } from '../story/where.js';
import { endings } from './endings.js';
import { about } from './moves.js';

// The shot list: which set a scene plays on, who is in it, and which camera
// setup a line gets. Pure data and functions so it can be tested without WebGL.

// First match wins, on the scene's place.
/** @type {[string, RegExp][]} */
const rooms = [
  ['memory', /nine years ago/],
  ['wheelhouse', /wheelhouse|wireless/],
  ['market', /[Nn]ight market|fish pier|freight slip|hill stairs|Fish stairs|Market drain|salt pans/],
  ['tower', /^Signal tower/],
  ['vault', /vault|Records hall|Burial|bonded|counting room|gangway/],
  ['office', /Director Voss|Office|office|intake desk|court|canteen|reception|holding room|infant room|gymnasium|Customs|Dock Nine · pay/],
  ['ward', /sick bay|Fever ward|Palm house$|goods lift|upper floor|infirmary/],
  ['sump', /Pump house|Sump|Starter|Sorting|Rack lift|tide house|Wheel pit|Fitter|service landing|distribution|Pump gallery|Engine house|culvert|Intake yard/],
  ['heights', /Thread|bridge|viaduct|Reed|tiled roof|Palm house roof|chimney|The hill$|High road|bypass|Upper|reservoir|salt pans|Mud flats|Bridge Street|Garden/],
  ['deck', /Quince|Sil’s boat|Debt ship|Old baths · basin|channel|Tow basin|moorings|Mercy|Harbor|[Oo]ld basin|Salt pier|Off Bellweather|Outlet|Under the pier|Dock Nine|Hospital quay|crossing/],
];

/** Whose far end of a call this art is a picture of, or ''. */
const farEnd = (id, art) => {
  const who = castId(art.replace(/-phone$/, ''));
  return VOICES[id]?.[who]?.set ? who : '';
};

export function setFor({id = '', place = ''}, art = '') {
  const far = farEnd(id, art);
  if (far) return VOICES[id][far].set;
  if (MARA[id]) return MARA[id];
  if (/^(ines|mara)-office$/.test(art)) return 'office';
  // She boards at the end of the walk, so the rest of the scene is on the Quince.
  if (id === 'returns' || id === 'cables') return 'deck';
  if (id === 'ferry-customs') return 'quay'; // the parcel steps are outdoors // cables is aboard the Quince, snagged
  if (/^ferry-(baths|lift)$/.test(id)) return 'deck'; // they watch the Salt Baths from the water
  if (/^Pillar Bridge/.test(place)) return /^(radio|sil-helm|mara)/.test(art) ? 'wheelhouse' : 'deck';
  const set = rooms.find(([, pattern]) => pattern.test(place))?.[0] ?? 'quay';
  // Teo on the line from somewhere else: cut to where he is.
  if (art === 'teo-phone' || (art === 'teo' && /^(tower|wheelhouse)$/.test(set))) return 'sump';
  return set;
}

export const people = ['mara', 'sil', 'teo', 'ines', 'oda', 'old_man'];

/** Who stands in the picture: Mara and whoever the scene names, three at most. */
export function castFor(set, art = '', speakers = []) {
  if (set === 'memory') return /^(memory|oldgate)/.test(art) ? ['oda', 'ines'] : ['mara'];
  if (art === 'teo-phone' || (art === 'teo' && set === 'sump' && !speakers.includes('Mara'))) return ['teo'];
  if (art === 'mara-phone') return ['mara'];
  const named = [...art.split('-'), ...speakers.map(castId)];
  if (named.includes('siblings')) named.push('teo');
  // in the tower and the wheelhouse Teo is only ever a voice
  const here = named.filter(n => people.includes(n) && !(n === 'teo' && /^(tower|wheelhouse)$/.test(set)));
  return [...new Set(['mara', ...here])].slice(0, 3);
}

/** Seconds of the port's night as the light in the sky: night, first light, then overcast day. */
export function daylight(time = '') {
  const m = /^(\d\d):(\d\d)/.exec(time);
  if (!m) return 'day';
  const minutes = +m[1] * 60 + +m[2];
  return minutes < 270 ? 'night' : minutes <= 390 ? 'first' : 'day';
}

/** How far the water has risen, in metres: +0 at 01:00, +0.3 at 01:35, +0.9 from 02:00. */
export function tide(time = '') {
  const m = /^(\d\d):(\d\d)/.exec(time);
  const t = m ? +m[1] * 60 + +m[2] : 120;
  if (t <= 60) return 0;
  if (t <= 95) return (t - 60) / 35 * .3;
  return Math.min(.9, .3 + (t - 95) / 25 * .6);
}

/** A setup is {kind, on, key}. Never the same key twice in a row while someone talks. */
export function shotFor({set, art = '', speaker = '', line = 0, prev = '', choosing = false, cast = castFor(set, art, [speaker])}) {
  const who = castId(speaker);
  const lead = cast.includes('mara') ? 'mara' : cast[0];
  const make = (kind, on = lead) => ({kind, on, key:kind + ':' + on});
  if (set === 'memory' && cast.includes('oda')) {
    if (who === 'oda') return make(line % 2 ? 'profile' : 'ots','oda');
    if (who === 'ines') return make('ots','ines');
    if (/^mara/.test(art)) return make('wide','oda');
    return make('insert', line % 2 ? 'water' : 'wheel');
  }
  if (choosing) return make(cast.length > 1 && line % 2 ? 'ots' : 'cu');
  if (who && cast.includes(who)) {
    const first = make(line % 2 ? 'cu' : 'ots', who);
    if (first.key !== prev) return first;
    return make(first.kind === 'cu' ? 'ots' : 'cu', who);
  }
  if (who) { // a voice from somewhere else: hold on whoever is listening
    if (set === 'wheelhouse' && !prev.startsWith('insert')) return make('insert','radio');
    return make('cu');
  }
  if (/^(light|grief|inspect)/.test(art)) return make('insert','lantern');
  if (art === 'hands') return make('insert','hands');
  if (art === 'radio' && set === 'wheelhouse') return make('insert','radio');
  if (/^mara/.test(art)) return make('cu');
  if (/^sil/.test(art) && cast.includes('sil')) return make('cu','sil');
  if (!line || /^(storm|ferry|quince-arrival|dawn|market|gate)/.test(art)) return make('wide');
  return make(cast.length > 1 ? 'two' : 'profile');
}

// ---- the script's own shots (node.stage), line by line ----
/** speaker or stage word -> the person who has the body and the lips */
export const speakerId = name => ({fishwife:'woman', 'bram, market porter':'porter', 'hill keeper':'keeper'})[name.toLowerCase()] ?? castId(name);
const CROWD = new Set(['townsfolk', 'families', 'guests', 'householders']);
const PERSON = new Set([...STAGE_PEOPLE.filter(who => !CROWD.has(who)).map(castId), 'oda', 'ines', 'old_man']);
export const isPerson = id => PERSON.has(id);

/** One entry per stage note: {i, when, kind, on, second, people, note, secs}. `on` and `second` are cast ids. */
const lists = new WeakMap();
export function beatList(node) {
  let list = lists.get(node.stage ?? node);
  if (!list) lists.set(node.stage ?? node, list = stageFor(node).map((beat, i) => {
    const parts = node.stage[i].split(' | ')[1].split(':');
    const id = word => word && castId(word);
    return {...beat, i, on:id(beat.on) ?? '', second:id(parts[2]), secs:+(/(\d+) ?s\b/.exec(beat.note)?.[1] ?? 0)};
  }));
  return list;
}

/** Who is bodily there: who castFor (or an ending's row) puts there, whoever speaks, and whoever the script
 *  points a camera at; never a voice on a radio, a telephone or a jack (story/where.js). */
export function peopleIn(node, set, base, art = '') {
  if (set === 'kitchen') return [];
  const far = farEnd(node.id, art);
  if (far) return [far]; // their own place: they are alone in the picture
  const away = VOICES[node.id] ?? {};
  const cast = base.filter(who => !(who in away));
  if (set !== 'memory') {
    const beats = beatList(node);
    // walk-ons who speak or are given something to do, then anyone the script names a shot after
    const named = [...beats.flatMap(b => [b.on, b.second]), ...node.lines.map(l => speakerId(l[0])),
      ...beats.flatMap(b => b.people.map(p => castId(p.who))).filter(who => !people.includes(who))];
    for (const who of named) if (isPerson(who) && !cast.includes(who) && !(who in away)) cast.push(who);
  }
  return cast.slice(0, 4);
}

// The thing a voice comes out of, when there is no picture of who is speaking.
const THING = {radio:'radio', phone:'phone', jack:'jacks', tube:'phone', loudspeaker:'loudspeaker'};

/** The shots the script asks for while this line is said, in order. None: the picture holds. */
export function planShots(node, line, {set, cast, choosing = false}) {
  const beats = beatList(node);
  const when = choosing ? 'choice' : line;
  let now = beats.filter(b => b.when === when || (!choosing && line === 0 && b.when === 'open'));
  // his wife's ninety seconds play after his line (he has his face in the picture while he speaks), once the bag is open
  if (node.id === 'returns') {
    const memory = beats.find(b => b.on === 'memory');
    now = now.filter(b => b !== memory);
    if (memory && line === 3) now.push(memory);
  }
  const away = VOICES[node.id] ?? {};
  // at the first line of a call, a short cut to the caller in their own place
  const caller = speakerId(node.lines[line]?.[0] ?? '');
  if (!choosing && away[caller]?.set && node.lines.findIndex(l => speakerId(l[0]) === caller) === line && !now.some(b => b.on === caller)) {
    const i = beats.filter(b => b.when === 'open' || (typeof b.when === 'number' && b.when <= line)).at(-1)?.i ?? -1;
    now = [{i, when:line, kind:'medium', on:caller, second:undefined, people:[], note:'', secs:0}, ...now];
  }
  // the line's own picture is the far end: any other face is back where Mara is
  const there = cast.length === 1 && away[cast[0]]?.set === set ? cast[0] : '';
  const shots = now.map(beat => {
    let at = set, who = cast, {kind, on, second} = beat;
    if (node.id === 'returns' && line === 2 && beat.on !== 'memory') { at = 'lane'; who = ['mara', 'old_man']; }
    if (second && away[second]) { second = undefined; if (kind === 'two') kind = 'medium'; }
    if (on === 'memory') { at = 'kitchen'; who = []; }
    else if (away[on]) {
      if (away[on].set) { at = away[on].set; who = [on]; second = undefined; if (kind === 'two') kind = 'medium'; }
      else { kind = 'insert'; on = THING[away[on].by]; second = undefined; }
    } else if (isPerson(on)) {
      if (there) { at = setFor(node); who = [on]; }
      else if (!who.includes(on)) who = [...who, on];
    }
    return {...beat, kind, on, second, set:at, cast:who};
  });
  return choosing || about[node.id]?.[line]?.hold ? shots
    : speakerFirst(told(node.id + ':' + line, withSpeaker(shots, caller, {away, set, cast, line})), caller);
}

/** A caller looked at while the line is theirs for the taking (patch.js): [who, the line of theirs], in their own
    place, doing what that line has them do. */
export function peekShot(node, [who, line]) {
  const i = beatList(node).filter(b => b.when === 'open' || (typeof b.when === 'number' && b.when <= line)).at(-1)?.i ?? -1;
  const set = VOICES[node.id][who].set;
  return told(node.id + ':' + line, [{i, when:line, kind:'medium', on:who, second:undefined, people:[], note:'', secs:0, set, cast:[who]}]);
}

// ---- what a caller's words are about, shown from where they are (sets/bay.js) ----
const TELLS = {'spire-calls:0':'boat', 'spire-calls:3':'stairs', 'spire-jack:0':'boat'};
/** The thing, then their face with it still behind them, in place of the switchboard's own lamp for that line. */
function told(key, shots) {
  const thing = TELLS[key], face = shots.find(shot => shot.set === 'bay' && shot.on === 'sil');
  if (!thing || !face) return shots;
  // the lamps and plugs of the switchboard give way; the thing answers for the first such note (tests/shoot.test.mjs)
  const gone = shots.filter(shot => shot !== face && !shot.auto);
  return [{...face, kind:'insert', on:thing, i:gone[0]?.i ?? face.i, brief:true}, {...face, behind:thing}];
}

// ---- the speaker is in the picture ----
// A picture of a thing on a spoken line is a short one (`brief`: two seconds at most, film.js) and the picture
// after it is the speaker's (`auto`); over a telephone or a radio, the listener's with the set the voice comes out of.
const WHOLE = new Set(['two', 'wide', 'long', 'crane', 'dawn']);
const ofThing = shot => shot.on !== 'memory' && !WHOLE.has(shot.kind) && !isPerson(shot.on);
function withSpeaker(shots, who, {away, set, cast, line}) {
  if (!who || !isPerson(who) || !shots.some(ofThing)) return shots;
  const things = shots.filter(ofThing), others = shots.filter(shot => !ofThing(shot));
  const here = !away[who] || away[who].set === set;
  const listener = cast.find(id => id === 'mara' && id !== who) ?? cast.find(id => id !== who);
  const follow = shot => ({...shot, when:line, kind:here ? 'cu' : 'two', on:here ? who : THING[away[who].by] ?? listener ?? who,
    second:undefined, people:[], note:'', secs:0, set, cast:here && !cast.includes(who) ? [...cast, who] : cast, auto:true});
  const out = [];
  for (const thing of things) out.push({...thing, brief:true}, others.shift() ?? follow(thing));
  return [...out, ...others];
}

/** The first picture of a line is its speaker's, where one of the line's own shots has them (at a caller's own place
    too); whatever came before it follows as the reaction. A voice with no picture is left to camera.js. */
function speakerFirst(shots, who) {
  const k = shots.findIndex(shot => shot.on === who || shot.kind === 'two' && shot.second === who);
  // (the scene's own opening sight stays first: the flood from under, the crane, the dawn)
  if (k <= 0 || /^(underwater|crane|dawn)$/.test(shots[0].kind)) return shots;
  // moved to the front; where it was what a look at a thing gives way to, it stays there as well
  const out = [shots[k], ...shots[k - 1].brief ? shots : shots.filter((_, i) => i !== k)];
  // a short look at a thing still gives way to them again
  if (out.at(-1).brief) out.push({...shots[k], auto:true});
  return out;
}

// ---- the whole answer for one line: the place, and who is in it ----
const openingPlace = (node, line) => ['returns', 'notebook', 'postage'].includes(node.id) ? 'lane' : node.id === 'wick' && line < 2 ? 'quay' : null;
// some endings open where the scene heading says, before the ending's own set (first N lines)
const EARLY = {'pump-jam':3, 'spire-lost-names':3, 'pump-blue':2, 'pump-almanac':2, 'pump-seven':1,
  'pump-backward':1, 'pump-scales':2, 'pump-ice':2};
// single lines whose words are somewhere else
const MOVED = {'pump-terraces:0':'market', 'ferry-clock:0':'market', 'ferry-bridge:5':'market',
  'ferry-count:0':'deck', 'ferry-count:1':'deck', 'ferry-gap:0':'deck', 'ferry-gap:1':'deck', 'ferry-gap:2':'deck',
  'ferry-gap:3':'deck', 'ferry-gap:4':'deck', 'ferry-gap:5':'deck'};

/** {set, cast, row} for a line of a node. row: the ending's own staging (endings.js), when this line uses it. */
export function stageAt(node, line, art = '', {title = false, pov = false} = {}) {
  if (title) return {set:'quay', cast:['mara', 'sil'], row:undefined};
  const far = farEnd(node.id, art), moved = MOVED[node.id + ':' + line];
  // an ending is staged by its own row, not by the scene's place
  const row = !pov && !far && !(line < EARLY[node.id]) && !moved ? endings[node.id] : undefined;
  const set = moved ?? (row ? row.set : openingPlace(node, line) ?? setFor(node, art));
  const base = row ? row.who.slice(0, 3) : castFor(set, art, node.lines?.map(l => l[0]));
  // the kitchen is seen through her eyes
  return {set, cast:set === 'kitchen' ? [] : peopleIn(node, set, base, art), row, moved:Boolean(moved)};
}

const LEADS = new Set(['mara', 'sil', 'teo', 'voss', 'ines', 'oda', 'mum', 'old_man']);
/** A walk-on's name on a set marks where their head is looked for (sets/city-stage.js), not where they stand:
    stood on it they hang in the air over their own silent double, so they take the double's ground and place.
    `at` is the mark, `walkOns` the set's doubles. -> the height to stand at, and the doubles to put away. */
export function footing(who, at, walkOns, floor) {
  if (LEADS.has(who)) return {y:at.y, doubles:[]};
  const doubles = walkOns.filter(o => Math.hypot(o.position.x - at.x, o.position.z - at.z) < .6);
  const ground = doubles[0]?.position.y ?? floor;
  return at.y - ground > .8 ? {y:ground, doubles} : {y:at.y, doubles:[]};
}
