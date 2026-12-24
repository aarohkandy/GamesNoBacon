import { castId, stageFor, actors as STAGE_PEOPLE } from '../story/stage.js';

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

export function setFor({id = '', place = ''}, art = '') {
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
export const speakerId = name => ({fishwife:'woman', 'market porter':'porter', 'hill keeper':'keeper'})[name.toLowerCase()] ?? castId(name);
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

/** A call: the two ends are in two places, so a face never has the other one beside it. */
const calls = new WeakMap();
const isCall = node => {
  let call = calls.get(node);
  if (call === undefined) calls.set(node, call = node.lines.some(line => /-phone$/.test(line[2] || node.art)));
  return call;
};
// before the night splits into its three routes Teo is at the sea gate, whoever hears him
const teoAway = (node, set) => !/^(sump|kitchen)$/.test(set) && (/^(tower|wheelhouse)$/.test(set) || node.chapter <= 4);

/** Who is bodily there: who castFor (or an ending's row) puts there, and who the script points a camera at;
 *  not the voices on a radio, a telephone or a jack. */
export function peopleIn(node, set, base) {
  if (set === 'kitchen') return [];
  const beats = beatList(node);
  const subjects = beats.flatMap(b => [b.on, b.second]).filter(isPerson);
  const onAir = beats.filter(b => /^(radio|phone|jack-\w+|loudspeaker)$/.test(b.on)).flatMap(b => b.people.map(p => castId(p.who)));
  const remote = who => who !== 'mara' && (who === 'teo' && teoAway(node, set) || onAir.includes(who) && !subjects.includes(who));
  const cast = base.filter(who => !remote(who));
  if (set !== 'memory' && !isCall(node)) {
    // walk-ons the script gives something to do, then anyone it names a shot after
    const named = [...subjects, ...beats.flatMap(b => b.people.map(p => castId(p.who))).filter(who => isPerson(who) && !people.includes(who))];
    for (const who of named) if (!cast.includes(who) && !remote(who) && !(who === 'woman' && node.id === 'answer')) cast.push(who);
  }
  return cast.slice(0, 4);
}

/** The shots the script asks for while this line is said, in order. None: the picture holds. */
export function planShots(node, line, {set, cast, choosing = false}) {
  const beats = beatList(node);
  const when = choosing ? 'choice' : line;
  let now = beats.filter(b => b.when === when || (!choosing && line === 0 && b.when === 'open'));
  // his wife's ninety seconds play when the shutter is open, which is the line after the note
  if (node.id === 'returns') {
    const memory = beats.find(b => b.on === 'memory');
    now = now.filter(b => b !== memory);
    if (memory && line === 2) now.unshift(memory);
  }
  return now.map(beat => {
    let at = set, who = cast;
    if (node.id === 'returns' && line === 2 && beat.on !== 'memory') { at = 'lane'; who = ['mara', 'old_man']; }
    if (beat.on === 'memory') { at = 'kitchen'; who = []; }
    else if (isPerson(beat.on)) {
      if (beat.on === 'teo' && !cast.includes('teo') && teoAway(node, at)) { at = 'sump'; who = ['teo']; }
      else if (isCall(node)) who = [beat.on];
      else if (!who.includes(beat.on)) who = [...who, beat.on];
    }
    return {...beat, set:at, cast:who};
  });
}
