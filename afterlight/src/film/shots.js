// The shot list: which set an art key plays on, who is in it, and which camera
// setup a line gets. Pure data and functions so it can be tested without WebGL.

// The opening is staged scene by scene. Everything later follows its art key.
const staged = {
  returns:'deck', notebook:'deck', postage:'deck', wick:'wheelhouse', recording:'memory', sealed:'deck',
  wake:'deck', home:'wheelhouse', uniform:'wheelhouse', call:'wheelhouse', answer:'wheelhouse',
  quiet:'wheelhouse', static:'wheelhouse', passage:'deck',
};
/** @type {[RegExp, string][]} */
const byArt = [
  [/^(memory|oldgate|pump|ep-pump|echo-pump)/,'memory'],
  [/^(title|market|bell|storm|dawn|gate|ines-morning)/,'quay'],
  [/^(quince-home|sil-helm|radio|mara-phone|mara-office|teo|order|spire|ep-spire|echo-spire)/,'wheelhouse'],
  [/^(quince|crossing|hands|sil|mara|ferry|light|grief|inspect|siblings|ep-ferry|echo-ferry)/,'deck'],
];

/** null means there is no set for this picture: play it on a plain black card. */
export function setFor(id, art) {
  const home = staged[id];
  if (home && !(home === 'wheelhouse' && /^(ferry|storm)$/.test(art))) return home;
  return byArt.find(([pattern]) => pattern.test(art))?.[1] ?? null;
}

export function castFor(set, art) {
  if (set === 'memory') return /^(memory|oldgate)/.test(art) ? ['oda','ines'] : ['mara'];
  if (set === 'wheelhouse' && /^(mara-|teo|spire|order)/.test(art)) return ['mara'];
  return ['mara','sil'];
}

/** A setup is {kind, on, key}. Never the same key twice in a row while someone talks. */
export function shotFor({set, art = '', speaker = '', line = 0, prev = '', choosing = false}) {
  const cast = castFor(set, art);
  const who = speaker.toLowerCase();
  const make = (kind, on = cast[0]) => ({kind, on, key:kind + ':' + on});
  if (set === 'memory' && cast.includes('oda')) {
    if (who === 'oda') return make(line % 2 ? 'profile' : 'ots','oda');
    if (who === 'ines') return make('ots','ines');
    if (/^mara/.test(art)) return make('wide','oda');
    return make('insert', line % 2 ? 'water' : 'wheel');
  }
  if (choosing) return make(cast.includes('sil') && line % 2 ? 'ots' : 'cu','mara');
  if (who && cast.includes(who)) {
    const first = make(line % 2 ? 'cu' : 'ots', who);
    if (first.key !== prev) return first;
    return make(first.kind === 'cu' ? 'ots' : 'cu', who);
  }
  if (who) { // a voice from somewhere else: hold on whoever is listening
    if (set === 'wheelhouse' && !prev.startsWith('insert')) return make('insert','radio');
    return make('cu','mara');
  }
  if (/^(light|grief|inspect)/.test(art)) return make('insert','lantern');
  if (art === 'hands') return make('insert','hands');
  if (art === 'radio') return make('insert','radio');
  if (/^mara/.test(art)) return make('cu','mara');
  if (/^sil/.test(art) && cast.includes('sil')) return make('cu','sil');
  if (!line || /^(storm|ferry|quince-arrival|dawn|market|gate)/.test(art)) return make('wide','mara');
  return make(cast.includes('sil') ? 'two' : 'profile','mara');
}
