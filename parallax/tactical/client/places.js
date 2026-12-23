// BLACKOUT's nine places and their words. Data only; campaign.js (director) reads it.
// Coordinates are tactical/shared map metres (ridge or cape, y=0 ground, -z north);
// yaw 0 faces -z. tactical/tests/places.test.js proves every walk and wave is clear.
// stop = { at, look, line, waves }: `line` plays on the walk TO `at`; waves start on arrival,
// each [type, x, z, delaySeconds]. `end` plays once the last stop is quiet.
// Optional extras the director may use: `card` (title card before the place loads),
// `choice` (after the last stop: Osei, and light given or not),
// `calm` on a stop (crew stops by itself after that many seconds and only watches).

const at = (x, z) => ({ x, z })
const say = (who, text) => ({ who, text })
const stop = (x, z, lx, lz, line, waves) => ({ at: at(x, z), look: at(lx, lz), line, waves })
const iri = text => say('Iri', text)

export const PLACES = [
  // 1. Played by intro.js the first time; these stops are the replay.
  { id: 'south-quay', map: 'ridge', name: 'South Quay', spawn: { x: -3, z: 29, yaw: -.54 }, stops: [
    stop(1.2, 22, -2.2, 12.6, iri('The ferry horn used to wake me, right about here.'),
      [['prybar', -2.2, 12.6, 0], ['prybar', -5.2, 14.3, 2.5]]),
    stop(-11.7, 16.4, -21.5, 16.4, iri('That tape is off the tram depot. Those are our neighbours.'),
      [['prybar', -21.5, 14.7, 0], ['thrower', -23.7, 16.4, 2]]),
    stop(-19, 8.5, -17.6, -1, iri('Someone left washing out. Three little shirts, getting rained on.'),
      [['thrower', -18, 2.6, 0], ['prybar', -20.4, .6, 2]]),
  ], end: say('Pia', "I'll keep it in the tin. I won't waste any.") },

  { id: 'orchid-row', map: 'ridge', name: 'Orchid Row to the Tea House', spawn: { x: -17, z: 28, yaw: 1.17 }, stops: [
    stop(-27, 23.8, -36.4, 20.4, iri("Orchid Row. Mrs Han's orchids will be freezing by now."),
      [['prybar', -34.8, 19.3, 0], ['prybar', -35, 23.8, 3]]),
    stop(-31.5, 13, -31.5, 3, iri('The mask is welding glass. Hold on to the light longer.'),
      [['visor', -29.8, 3.6, 0], ['prybar', -34.9, 3.6, 4]]),
    stop(-21.8, 12, -13.1, 17, iri("Someone small, no tape. They're hiding. Open your hand slowly."),
      [['frightened', -17.9, 16.6, 0], ['visor', -13.1, 17, 2], ['thrower', -11.8, 12, 5]]),
  ], end: say('Aurel', "She wound that clock every night. I'm only learning.") },

  { id: 'needle-lane', map: 'ridge', name: 'Needle Lane to the Foundry', spawn: { x: -19, z: 15.5, yaw: -1.06 }, stops: [
    stop(-10, 10.5, -.6, 13.9, iri('Needle Lane. You can still smell the wet wool.'),
      [['prybar', -2.3, 16.9, 0], ['thrower', 0.8, 14.4, 3]]),
    stop(-10, -4, -11.7, -13.8, iri('Listen. That one pulled his tape off. Keep your light low.'),
      [['stripped', -10, -14, 0], ['prybar', -11.8, -13.8, 3], ['visor', -12.7, -11.5, 6]]),
    stop(-23, -10, -32.4, -13.4, iri("The Foundry's cold. I've never once seen it cold."),
      [['stripped', -30.7, -16.4, 0], ['frightened', -30.5, -12.7, 1], ['thrower', -31.8, -17.4, 4]]),
  ], end: say('Toma', "Sold every candle by ten. Didn't think to keep one.") },

  { id: 'north-quay', map: 'ridge', name: 'Bathhouse to North Quay', spawn: { x: -31, z: -25, yaw: -1.33 }, stops: [
    stop(-19, -28, -9.6, -24.6, iri("The Bathhouse steam's gone. People were still in there at nine."),
      [['prybar', -11.3, -21.6, 0], ['visor', -9, -28, 2], ['frightened', -13.1, -27, 4]]),
    stop(-8, -23, -1.6, -30.7, iri('Three under one tarp. One hand won\'t do it. Join both.'),
      [['line', -2.2, -29.9, 0], ['thrower', -4.6, -32.4, 5]]),
    stop(4, -28, 13.8, -26.3, iri("Hear the bell buoy? Somebody out there's steering by ear."),
      [['stripped', 12.7, -23, 0], ['visor', 13.8, -29.7, 2], ['thrower', 14.8, -24.1, 5]]),
  ], end: say('Sena', "That's the tram crew. Their children are burning up on my ward.") },

  { id: 'concourse', map: 'ridge', name: 'Monument to the Concourse', spawn: { x: -4.6, z: -23.2, yaw: -1.23 }, stops: [
    stop(6, -27, 15.8, -25.3, iri("I didn't know about the ward. Nobody told the radio."),
      [['prybar', 14.7, -22, 0], ['frightened', 12, -27, 1], ['thrower', 16.8, -23.1, 4]]),
    stop(18, -21, 26.7, -16, iri("The hooded one's putting the street lamps out. Him first."),
      [['snuffer', 26.5, -17.9, 0], ['visor', 27.8, -19.3, 3], ['prybar', 24.6, -18.6, 6]]),
    stop(18, -14.2, 11.6, -6.5, iri("Somebody's reading names under the clock. Just names."),
      [['line', 12.2, -7.3, 0], ['stripped', 15.3, -6.7, 4], ['thrower', 10.6, -5.4, 7]]),
  ], end: say('Neri', 'Roster says Osei signed out nine lamps. For the fever ward.') },

  { id: 'relay-club', map: 'ridge', name: 'Night Market to the Relay Club', spawn: { x: 22, z: 26.8, yaw: .3 }, stops: [
    stop(18.5, 15.5, 18.5, 5.5, say('Pia', 'This way. I saved some. Follow the tin.'),
      [['prybar', 18.5, 5.5, 0], ['prybar', 21.9, 6.1, 2]]),
    stop(20.8, 1.8, 11, .1, iri('They\'re all here. Fists together, and hold, and hold.'),
      [['line', 11.8, 1.8, 0], ['visor', 11, 3.5, 3], ['thrower', 9.3, 1.8, 6]]),
    stop(32, -4, 33.7, 5.8, iri("That's Osei. He isn't swinging. He's only standing there."),
      [['prybar', 30.3, 5.8, 0], ['visor', 32, 5.5, 2], ['stripped', 32, 6, 6]]),
  ], end: say('Osei', 'Fourth floor has sixty children. I had nine lamps.'), choice: 'osei' },

  { id: 'turbine', map: 'cape', name: 'Aphelion turbine', card: 'III. Aphelion', spawn: { x: -24, z: 26, yaw: .57 }, stops: [
    stop(-33, 12, -31.3, 2.2, iri('Aphelion. Her turbine fed the great lamp. Listen. Nothing.'),
      [['prybar', -28, 3.3, 0], ['thrower', -29.1, 1.2, 3]]),
    stop(-28.5, -4.7, -26.8, -14.5, iri('Watch your feet. The whole hull is sweating.'),
      [['stripped', -28.5, -14.7, 0], ['visor', -28.5, -14.2, 3], ['prybar', -30.2, -14.5, 6]]),
    stop(-25, -11, -15.6, -7.6, iri('I used to eat chips on this deck. Stupid thing to remember.'),
      [['snuffer', -16.3, -6, 0], ['line', -16.5, -7.9, 3], ['thrower', -14.2, -7.1, 7]]),
  ], end: say('Marek', "Turbine's not broken. It just needs somebody to stay.") },

  // Nothing here fights until the last stop: the no-tape sleepers are for giving to.
  { id: 'flight-deck', map: 'cape', name: 'Aphelion flight deck', spawn: { x: 0, z: 17.25, yaw: -.26 }, stops: [
    stop(3.5, 4.2, 5.2, -5.6, iri("They're asleep. Don't wake them. Leave each one a little."),
      [['frightened', 5.1, -4.7, 0], ['frightened', 1.8, -5.6, 0]]),
    stop(-2, -5, -2, -15, iri('She gets seasick. The passengers, I mean. Some of them.'),
      [['frightened', -2, -15, 0], ['frightened', 1.4, -14.4, 0]]),
    stop(0, -17.5, -8.7, -22.5, iri("Someone under the stairs has no tape. They're not sleeping."),
      [['stripped', -9.8, -19.2, 4], ['stripped', -9.4, -20.9, 9]]),
  ], end: say('Lio', 'I thought it was morning. Can you stay a minute?') },

  { id: 'port-meridian', map: 'cape', name: 'Port Meridian lamp', spawn: { x: 6, z: 12, yaw: -1.06 }, stops: [
    stop(18.4, 5, 23.4, -3.7, iri("The great lamp's just up there. We're nearly home."),
      [['prybar', 22.4, -1.9, 0], ['thrower', 26.1, -1.4, 3]]),
    stop(28, -4, 23, -12.7, iri("They're coming again. All of them. I'm so sorry."),
      [['visor', 23, -12.7, 0], ['line', 26.4, -12.9, 3], ['stripped', 20.3, -10.4, 6]]),
    { ...stop(22, -10, 12.2, -11.7, iri('Wait. Look. They stopped. They only want to watch.'),
      [['prybar', 13.1, -11.6, 0], ['visor', 13.3, -15, 1], ['thrower', 13.1, -8.4, 2]]), calm: 8 },
  ], end: say('Osei', 'Bring her in. Then come and meet the children.') },
]

// The one you turned away last has something to say once you stand over them: place id, then stop by stop.
const AFTER = {
  'south-quay': [say('Tram man', 'I could not see your face. I thought you were them.'), say('Woman', 'That is my street you are lighting. I had forgotten it.'), say('Old hand', 'My washing. I left it out. Would you look at that.')],
  'orchid-row': [say('Porter', 'Six hours in the dark. You get to hate a lamp.'), say('Welder', 'The glass did no good. It got in round the sides.'), say('Baker', 'There was a child. Tell me I did not frighten her.')],
  'needle-lane': [say('Dyer', 'I only wanted the lamp for the looms.'), say('Barefoot man', 'I took the tape off so they would not see it was me.'), say('Stoker', 'It was never out before. Not once in thirty years.')],
  'north-quay': [say('Orderly', 'The ward is so cold. We only wanted it for them.'), say('Three of them', 'Is that warm? Hold it there. Just a moment.'), say('Docker', 'I heard the bell and could not find the water.')],
  concourse: [say('Clerk', 'I was taking it to the fever ward. Ask anyone.'), say('Hooded man', 'If they see no lamps they stay indoors. Safer.'), say('Reader', 'I had got as far as the M names.')],
  'relay-club': [say('Dancer', 'He told us light first, ask after.'), say('Tram crew', 'We have not slept since it went.'), say('Young one', 'Do not let him take the helmet off for me.')],
  turbine: [say('Fitter', 'She stopped at nine. I have been listening ever since.'), say('Deckhand', 'My boots are full of her. She is sweating cold.'), say('Lookout', 'I ate chips here too.')],
  'flight-deck': [null, null, say('Stowaway', 'Is it morning? I thought it was morning.')],
  'port-meridian': [say('Harbour man', 'Is that the Morrow you are going for?'), say('Osei crew', 'Go up. We will not stop you again.'), null],
}
// What each place wants done with your light before you leave it: campaign.js DEEDS.
const DEEDS = {
  'orchid-row': { verb: 'shield', goal: "Hold your palm up to the lamp. Keep the rain off it.", line: iri("Mrs Han's lamp. It is drowning. Keep the rain off."), answer: say('Mrs Han', 'There. Look at my orchids. Look at them.') },
  'needle-lane': { verb: 'hold', goal: 'Close your hand on the cold lamp and hold it there.', line: iri('The foundry pilot. Do not throw it. Just hold.'), answer: say('Stoker', 'She has caught. I can feel it from here.') },
  'north-quay': { verb: 'thrice', goal: 'Three short throws at the harbour lamp.', line: iri('Somebody out there is steering by ear. Show them. Three short ones.'), answer: say('Boatman', 'Seen you. Coming in on your mark.') },
  concourse: { verb: 'big', goal: 'Both fists together, then open. Wake the square.', line: iri('Under the clock. All of it at once. Both hands.'), answer: say('Neri', 'Windows. All round the square. Read me the names again.') },
  turbine: { verb: 'wind', goal: 'Short throws into the lamp, one after another, to spin her up.', line: iri('She wants winding. Little ones, one after another.'), answer: say('Marek', 'Hear that? She is turning over.') },
  'flight-deck': { verb: 'give', goal: 'Open your hand slowly to the lamp at the ladder.', line: iri('Leave one burning for when they wake. Gently.'), answer: say('Lio', 'You left one. I can see the ladder.') },
}
const GOALS = {
  'south-quay': 'South Quay. Take the light to the end of it.', 'orchid-row': "To the tea house. Mrs Han's lamp is out.",
  'needle-lane': 'Down to the foundry. It has gone cold.', 'north-quay': 'Along the North Quay to the harbour lamp.',
  concourse: 'To the clock. Somebody is taking the lamps.', 'relay-club': 'Follow Pia to the Relay Club.',
  turbine: 'Aboard Aphelion. Find why the turbine stopped.', 'flight-deck': 'Across the flight deck. Let them sleep.',
  'port-meridian': 'Up to the great lamp. The boat is coming.',
}
for (const place of PLACES) {
  place.goal = GOALS[place.id]
  place.deed = DEEDS[place.id]
  place.stops.forEach((s, i) => { s.after = AFTER[place.id][i] })
}

// Relay Club: Osei takes his helmet off. Give him light (GIVE) or walk past.
export const OSEI = Object.freeze({
  ask: iri('Give him yours, slowly. Or walk on.'),
  give: say('Osei', "I'll carry it up myself. I won't drop it."),
  pass: say('Osei', 'Right. Go on, then. Get your boat in.'),
  epilogue: {
    give: 'The fourth floor stayed lit all night. Sixty children slept.',
    pass: 'The fourth floor waited for dawn. Osei sat with them.',
  },
})

// The great lamp (lamp-set.js). `before` as the player arrives, one of wide/narrow
// while the Morrow comes in, `after` on her deck.
export const ENDING = Object.freeze({
  before: iri('My mum is on that boat.'),
  ask: iri('Both hands. Hold it. Then open them slowly, for her.'),
  wide: iri('Look. Every window. The whole town is waking up.'),
  narrow: iri("She's coming straight in. Don't move. Don't you move."),
  after: say('Mum', 'Oh, love. Your hands are freezing.'),
})
