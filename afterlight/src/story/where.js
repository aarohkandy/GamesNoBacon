// Where people are, for the scenes whose heading does not say it. Written down here once: film/shots.js
// stages the film by it and tests/there.test.mjs holds every scene to it.
// Names are cast ids (Voss is 'ines'). by: what the voice comes out of. set: their own place, cut to when the
// picture looks at them; null: only the voice, over the lamp and the set it comes out of.
const radio = (set = null) => ({by:'radio', set});
const phone = (set = null) => ({by:'phone', set});
const jack = (set = null) => ({by:'jack', set});
const tube = (set = null) => ({by:'tube', set});
const hailer = (set = null) => ({by:'loudspeaker', set});

/** Scene -> the people in it who are not in the room. */
export const VOICES = {
  // ---- before the routes: Teo is at the sea gate, whoever hears him ----
  wick:{teo:phone('sump')},
  sealed:{teo:radio('sump')},
  wake:{teo:radio('sump'), ines:radio()},
  answer:{woman:radio()},
  little:{teo:phone('sump')},
  truth:{teo:phone('sump')},
  silence:{teo:phone('sump')},
  archive:{ines:hailer()}, // a figure in a lit window at the far end
  switch:{teo:jack('sump'), sil:jack(), ines:jack()},
  // ---- the pumps: Voss stays at the pumps when Mara goes up to the gardens ----
  'pump-garden':{ines:tube('sump')},
  'pump-arcade':{sil:radio('deck')},
  'pump-sleepers':{porter:phone('ward')},
  'pump-cage':{porter:phone('ward')},
  'pump-porter':{ines:phone('sump')},
  'pump-first':{porter:phone('ward')},
  'pump-winter':{ines:phone('heights')},
  // ---- the tower: everyone who is not up there is a voice ----
  'spire-needle':{teo:phone('sump')},
  'spire-jack':{sil:jack('deck'), nurse:jack('deck')},
  'spire-calls':{sil:phone('deck'), porter:phone('market')},
  'spire-orders':{gatekeeper:radio(), teo:phone('sump')},
  'spire-stay':{magistrate:phone('office')},
  'spire-brother':{teo:phone('sump')},
  'spire-shutters':{porter:phone('market')},
  'spire-bridge':{sil:phone('deck')},
  'spire-seal':{keeper:phone('heights')},
  'spire-reserve':{teo:phone('sump')},
  'spire-impostor':{keeper:phone('heights')},
  'spire-trickle':{teo:phone()}, // at the lower gate, and going
  'spire-dismissed':{magistrate:radio('office')},
  'spire-correction':{ines:hailer()},
  // ---- the ferries: Mara is on the water with Sil ----
  'ferry-landings':{teo:radio('sump'), ines:radio('tower')},
  'ferry-baths':{teo:radio('sump')},
  'ferry-lift':{teo:radio('sump')},
  'ferry-ward':{teo:radio('sump')},
  'ferry-order':{ines:radio('tower')},
  'ferry-spoon':{keeper:radio()},
  'ferry-forgery':{keeper:radio('office')},
};

/** Scene -> where Mara is, when the heading names somewhere else. */
export const MARA = {
  // the city telephone, answered on the hill stairs
  little:'market', truth:'market', silence:'market',
  // the porter rings the pumps from the palm house
  'pump-sleepers':'sump', 'pump-cage':'sump', 'pump-first':'sump',
  // the night court sits in the signal tower (sets/tower-stage.js)
  'spire-injunction':'tower',
};
