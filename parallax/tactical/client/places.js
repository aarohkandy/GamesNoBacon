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
      [['prybar', -2.2, 12.6, 0], ['prybar', -5.2, 14.3, 1.5]]),
    stop(-11.7, 16.4, -21.5, 16.4, iri('That tape is off the tram depot. Those are our neighbours.'),
      [['prybar', -21.5, 14.7, 0], ['thrower', -23.7, 16.4, 2]]),
    stop(-19, 8.5, -17.6, -1, iri('Someone left washing out. Three little shirts, getting rained on.'),
      [['thrower', -18, 2.6, 0], ['prybar', -20.4, 0.6, 1.5], ['prybar', -18, 2.6, 5]]),
  ], end: say('Pia', "I'll keep it in the tin. I won't waste any.") },

  { id: 'orchid-row', map: 'ridge', name: 'Orchid Row to the Tea House', spawn: { x: -17, z: 28, yaw: 1.17 }, stops: [
    stop(-27, 23.8, -36.4, 20.4, iri("Orchid Row. Mrs Han's orchids will be freezing by now."),
      [['prybar', -34.8, 19.3, 0], ['prybar', -35, 23.8, 0.8], ['prybar', -34.8, 19.3, 6]]),
    stop(-31.5, 13, -31.5, 3, iri('The mask is welding glass. Hold on to the light longer.'),
      [['visor', -29.8, 3.6, 0], ['prybar', -34.9, 3.6, 4]]),
    stop(-21.8, 12, -13.1, 17, iri("Someone small, no tape. They're hiding. Open your hand slowly."),
      [['frightened', -17.9, 16.6, 0], ['visor', -13.1, 17, 2], ['thrower', -11.8, 12, 5]]),
  ], end: say('Aurel', "She wound that clock every night. I'm only learning.") },

  { id: 'needle-lane', map: 'ridge', name: 'Needle Lane to the Foundry', spawn: { x: -19, z: 15.5, yaw: -1.06 }, stops: [
    stop(-10, 10.5, -.6, 13.9, iri('Needle Lane. You can still smell the wet wool.'),
      [['prybar', -2.3, 16.9, 0], ['prybar', 0.8, 14.4, 1], ['visor', -2.3, 16.9, 4]]),
    stop(-10, -4, -11.7, -13.8, iri('Listen. That one pulled his tape off. Keep your light low.'),
      [['stripped', -10, -14, 0], ['visor', -11.8, -13.8, 1], ['stripped', -12.7, -11.5, 7]]),
    stop(-23, -10, -32.4, -13.4, iri("The Foundry's cold. I've never once seen it cold."),
      [['stripped', -30.7, -16.4, 0], ['frightened', -30.5, -12.7, 0], ['stripped', -31.8, -17.4, 2.5], ['visor', -30.7, -16.4, 6]]),
  ], end: say('Toma', "Sold every candle by ten. Didn't think to keep one.") },

  { id: 'north-quay', map: 'ridge', name: 'Bathhouse to North Quay', spawn: { x: -31, z: -25, yaw: -1.33 }, stops: [
    stop(-19, -28, -9.6, -24.6, iri("The Bathhouse steam's gone. People were still in there at nine."),
      [['prybar', -11.3, -21.6, 0], ['visor', -9, -28, 1], ['frightened', -13.3, -29.8, 2], ['stripped', -11.3, -21.6, 8]]),
    stop(-8, -23, -1.6, -30.7, iri('Three under one tarp. One hand won\'t do it. Join both.'),
      [['line', -2.2, -29.9, 0], ['stripped', -4.6, -32.4, 6]]),
    stop(4, -28, 13.8, -26.3, iri("That bell buoy. Somebody out there's steering by ear."),
      [['stripped', 12.7, -23, 0], ['visor', 13.8, -29.7, 1], ['thrower', 14.8, -24.1, 3], ['stripped', 12.7, -23, 8]]),
  ], end: say('Sena', "That's the tram crew. Their children are burning up on my ward.") },

  { id: 'concourse', map: 'ridge', name: 'Monument to the Concourse', spawn: { x: -4.6, z: -23.2, yaw: -1.23 }, stops: [
    stop(6, -27, 15.8, -25.3, iri("I didn't know about the ward. Nobody told the radio."),
      [['thrower', 14.7, -22, 0], ['thrower', 16.8, -23.1, 1.6], ['frightened', 12, -27, 1]]),
    stop(18, -21, 26.7, -16, iri("The hood and the mask. Hold longer."),
      [['snuffer', 26.5, -17.9, 0], ['visor', 27.8, -19.3, 0.8], ['thrower', 24.6, -18.6, 3], ['prybar', 26.5, -17.9, 7]]),
    stop(18, -14.2, 11.6, -6.5, iri("All those names under the clock. Just names."),
      [['line', 12.2, -7.3, 0], ['thrower', 15.3, -6.7, 3], ['stripped', 10.6, -5.4, 6], ['stripped', 15.3, -6.7, 7]]),
  ], end: say('Neri', 'Roster says Osei signed out nine lamps. For the fever ward.') },

  { id: 'relay-club', map: 'ridge', name: 'Night Market to the Relay Club', spawn: { x: 22, z: 26.8, yaw: .3 }, stops: [
    stop(18.5, 15.5, 18.5, 5.5, say('Pia', 'This way. I saved some. Follow the tin.'),
      [['prybar', 18.5, 5.5, 0], ['stripped', 21.9, 6.1, 1], ['prybar', 18.5, 5.5, 5]]),
    stop(20.8, 1.8, 11, .1, iri('They\'re all here. Fists together, and hold, and hold.'),
      [['line', 11.8, 1.8, 0], ['thrower', 11, 3.5, 1.5], ['visor', 9.3, 1.8, 5]]),
    stop(32, -4, 33.7, 5.8, iri("That's Osei. He isn't swinging. He's only standing there."),
      [['visor', 32, 5.5, 0], ['visor', 30.3, 5.8, 1], ['stripped', 32, 6, 4], ['thrower', 30.3, 5.8, 5]]),
  ], end: say('Osei', 'I had nine lamps for sixty children. Will you light mine?'), choice: 'osei' },

  { id: 'turbine', map: 'cape', name: 'Aphelion turbine', card: 'III. Aphelion', spawn: { x: -24, z: 26, yaw: .57 }, stops: [
    stop(-33, 12, -31.3, 2.2, iri('Aphelion. Her turbine fed the great lamp. Listen. Nothing.'),
      [['thrower', -28, 3.3, 0], ['visor', -29.1, 1.2, 0.5], ['thrower', -28, 3.3, 6]]),
    stop(-28.5, -4.7, -26.8, -14.5, iri('Watch your feet. The whole hull is sweating.'),
      [['stripped', -28.5, -14.7, 0], ['stripped', -30.2, -14.5, 0.6], ['visor', -28.5, -14.2, 2], ['snuffer', -30.2, -14.5, 6], ['stripped', -28.5, -14.7, 9]]),
    stop(-25, -11, -15.6, -7.6, iri('I used to eat chips on this deck. Stupid thing to remember.'),
      [['snuffer', -16.3, -6, 0], ['line', -16.5, -7.9, 2], ['thrower', -14.2, -7.1, 5], ['thrower', -16.3, -6, 9]]),
  ], end: say('Marek', "Turbine's not broken. It just needs somebody to stay.") },

  // Nothing here fights until the last stop: the no-tape sleepers are for giving to.
  { id: 'flight-deck', map: 'cape', name: 'Aphelion flight deck', spawn: { x: 0, z: 17.25, yaw: -.26 }, stops: [
    stop(3.5, 4.2, 5.2, -5.6, iri("They're asleep. Don't wake them. Leave each one a little."),
      [['frightened', 5.1, -4.7, 0], ['frightened', 1.8, -5.6, 0]]),
    stop(-2, -5, -2, -15, iri('She gets seasick. The passengers, I mean. Some of them.'),
      [['frightened', -2, -15, 0], ['frightened', 1.4, -14.4, 0], ['frightened', -0.4, -15.4, 0]]),
    stop(0, -17.5, -8.7, -22.5, iri("Someone under the stairs has no tape. They're not sleeping."),
      [['stripped', -9.8, -19.2, 4], ['stripped', -9.4, -20.9, 9]]),
  ], end: say('Lio', 'I thought it was morning. Can you stay a minute?') },

  { id: 'port-meridian', map: 'cape', name: 'Port Meridian lamp', spawn: { x: 6, z: 12, yaw: -1.06 }, stops: [
    stop(18.4, 5, 23.4, -3.7, iri("The great lamp's just up there. We're nearly home."),
      [['stripped', 22.4, -1.9, 0], ['thrower', 26.1, -1.4, 1], ['stripped', 22.4, -1.9, 3], ['visor', 26.1, -1.4, 5], ['thrower', 22.4, -1.9, 7]]),
    stop(28, -4, 23, -12.7, iri("They're coming again. All of them. I'm so sorry."),
      [['visor', 23, -12.7, 0], ['line', 26.4, -12.9, 2], ['snuffer', 20.3, -10.4, 5], ['thrower', 23, -12.7, 7], ['stripped', 20.3, -10.4, 9]]),
    { ...stop(22, -10, 12.2, -11.7, iri('Wait. Look. They stopped. They only want to watch.'),
      [['prybar', 13.1, -11.6, 0], ['visor', 13.3, -15, 1], ['thrower', 13.1, -8.4, 2]]), calm: 8 },
  ], end: say('Osei', 'Bring her in. Then come and meet the children.') },
]

// The one you turned away last has something to say once you stand over them: place id, then stop by stop.
const AFTER = {
  'south-quay': [say('Tram man', 'I could not see your face. I thought you were them.'), say('Woman', 'That is my street you are lighting. I had forgotten it.'), say('Old hand', 'My washing. I left it out. Would you look at that.')],
  'orchid-row': [say('Porter', 'Six hours in the dark. You get to hate a lamp.'), say('Night shift', 'I shut my eyes. It got in anyway.'), say('Baker', 'There was a child. Tell me I did not frighten her.')],
  'needle-lane': [say('Dyer', 'I only wanted the lamp for the looms.'), say('Thin man', 'I did not want anyone to see it was me.'), say('Stoker', 'It was never out before. Not once in thirty years.')],
  'north-quay': [say('Orderly', 'The ward is so cold. We only wanted it for them.'), say('Ward man', 'Is that warm? Hold it there. Just a moment.'), say('Docker', 'I heard the bell and could not find the water.')],
  concourse: [say('Clerk', 'I was taking it to the fever ward. Ask anyone.'), say('Night man', 'If they see no lamps they stay indoors. Safer.'), say('Reader', 'I had got as far as the M names.')],
  'relay-club': [say('Dancer', 'He told us light first, ask after.'), say('Tram crew', 'We have not slept since it went.'), say('Young one', 'Do not let him take the helmet off for me.')],
  turbine: [say('Fitter', 'She stopped at nine. I have been listening ever since.'), say('Deckhand', 'My boots are full of her. She is sweating cold.'), say('Lookout', 'I ate chips here too.')],
  'flight-deck': [null, null, say('Stowaway', 'Is it morning? I thought it was morning.')],
  'port-meridian': [say('Harbour man', 'Is that the Morrow you are going for?'), say('Osei crew', 'Go up. We will not stop you again.'), null],
}
// What each place wants done with your light before you leave it: campaign.js beginDeed(). No two alike.
// What to do is worded by the verb (hand-help.js ACTS, campaign.js). after = the stop it follows (default the last).
const deed = (verb, line, answer, after = undefined) => ({ verb, line, answer, after })
const DEEDS = {
  'south-quay': deed('far',
    iri('The ferry lamp, way down there. Hold on longer.'), say('Pia', 'I can see the ferry road!')),
  'orchid-row': deed('shield',
    iri("Mrs Han's lamp. It is drowning. Keep the rain off."), say('Mrs Han', 'There. Look at my orchids. Look at them.')),
  'needle-lane': deed('hold',
    iri('The foundry pilot. Do not throw it. Just hold.'), say('Stoker', 'She has caught. I can feel it from here.')),
  'north-quay': deed('thrice',
    iri('Somebody out there is steering by ear. Show them.'), say('Boatman', 'Seen you. Coming in on your mark.')),
  concourse: deed('big',
    iri('Under the clock. All of it at once.'), say('Neri', 'Windows. All round the square. Read me the names again.')),
  // Before Osei: Pia lobs you the lamps she saved.
  'relay-club': deed('relay',
    say('Pia', "Catch! Don't let them break."), say('Pia', 'You got all of them!'), 1),
  turbine: deed('wind',
    iri('She wants winding. Little ones, one after another.'), say('Marek', 'Hear that? She is turning over.')),
  'flight-deck': deed('give',
    iri('Leave one burning for when they wake. Gently.'), say('Lio', 'You left one. I can see the ladder.')),
  'port-meridian': deed('carry',
    iri('Now carry it. Lamp to lamp. Do not let go.'), say('Osei', "That's her road lit. Bring it up.")),
}
const GOALS = {
  'south-quay': 'Light the way along.', 'orchid-row': 'On to the Tea House.',
  'needle-lane': 'Down to the cold foundry.', 'north-quay': 'Reach the harbour lamp.',
  concourse: 'Make for the clock.', 'relay-club': 'On to the Relay Club.',
  turbine: 'Find why the turbine stopped.', 'flight-deck': 'Cross the deck quietly.',
  'port-meridian': 'Up to the great lamp.',
}
// Each place presses a little harder than the last: how quickly its crew move and swing (under 1 is quicker),
// and how near they step out of the dark (under 1 is nearer). The flight deck is the breath before the end.
// Tuned with thousands of headless nights: a newcomer finishes, a good player still gets hit.
const PACE = [1.02, .92, .87, .85, .8, .78, .76, .88, .74]
const RUSH = [1, .9, .75, .85, .8, .75, .75, 1, .75]
for (const [n, place] of PLACES.entries()) {
  place.pace = PACE[n]
  place.rush = RUSH[n]
  place.goal = GOALS[place.id]
  place.deed = DEEDS[place.id]
  place.stops.forEach((s, i) => { s.after = AFTER[place.id][i] })
}

// Where the director takes a place in another order than written, so that the place's own idea is the job as you
// arrive. The stops stay as written: the lamps, the walls and the light bake are built from them.
// stops = which are played, in turn. from = where you step in. say = whose walking line you hear on the way in.
// fight = stop -> who is there instead of its waves.
const WAYS = {
  // Answer the light in the fog first; then the three under the tarp, for both fists.
  'north-quay': { stops: [2, 1], from: at(-8, -23), fight: { 1: [['line', -2.2, -29.9, 0]] } },
  // Bring the hidden in.
  concourse: { stops: [2], from: at(25.5, -17) },
  // Empty hands first; at the door there is nobody to fight, only Osei.
  'relay-club': { stops: [1, 2], from: at(19.3, 12.5), say: 0, fight: { 2: [] } },
  // Wind her.
  turbine: { stops: [2], from: at(-28.5, -4.7), say: 0 },
}
for (const place of PLACES) place.way = WAYS[place.id]

// Relay Club: Osei takes his helmet off. Light his lamp (give) or the boat's (pass).
export const OSEI = Object.freeze({
  wait: say('Osei', 'Take your time. Which lamp?'),
  give: say('Osei', "I'll carry it up myself. I won't drop it."),
  pass: say('Osei', 'Right. Go on, then. Get your boat in.'),
  epilogue: {
    give: 'The fourth floor stayed lit all night. Sixty children slept.',
    pass: 'The fourth floor waited for dawn. Osei sat with them.',
  },
})

// What the situations say (plays/<kind>.js), each by its person: `say(LINES.c1)`. Keys are the depth plan's.
export const LINES = Object.freeze({
  b1: iri("He's asking if anyone's here. Say it back."),
  b2: say('Boatman', 'Is that somebody? Do that again.'),
  b3: say('Boatman', "I've got you. One more, so I'm sure."),
  b4: say('Sena', "He'll bring them in. I'll come down for that."),
  t2: iri('Little ones. One hand, then the other.'),
  t3: say('Marek', "Keep her moving. I'll hold the brake."),
  t4: say('Marek', "She doesn't need you now. I'll stay with her."),
  c1: say('Neri', "Abel. Ada. These are the ones we couldn't find."),
  c2: say('Neri', "Anton Neri. That's my dad."),
  c3: iri("Keep reading. We're here."),
  c4: iri("Don't throw. Just hold it where they can see."),
  c5: say('Neri', "I was reading their names. I couldn't see them."),
  c6: say('Neri', 'Three I can cross off. Thank you.'),
  f1: iri("You've got three to give. You choose."),
  f2: iri('One left. Think about it.'),
  f3: iri("That's all of it. Walk soft."),
  f4: say('Lio', 'I was on the ladder when it all went out.'),
  f5: iri("Her horn's going. It's your choice, not mine."),
  f6: say('Lio', "I didn't dare move. Six hours."),
  f7: say('Lio', "Don't say anything. Just be here a bit."),
  f8: say('Lio', "Off you go, then. I've got a lamp now."),
  f9: say('Lio', 'All right. I think I can stand now.'),
  f10: say('Lio', "I'll follow you down. Go and get her in."),
  p1: iri("This one's going to her. Don't let go."),
  p2: say('Osei', "Left side's ours. Go on."),
  p3: iri("It's all right. Close it again. I'll wait."),
  r1: iri("You've got nothing left. Use what they throw you."),
  r2: say('Pia', 'Here! My last one!'),
  r3: say('Pia', 'You can have mine too. For the sixty.'),
  r4: say('Pia', "Aren't we giving him any?"),
  n1: iri("The lamps are out. Shut your hand. It'll show you."),
  n2: iri('There. You saw him before you threw. Good.'),
  n3: iri("Wait. She's small. Don't throw. Open your hand slowly."),
  n4: say('Toma', "That's my youngest. That's Bee."),
  n5: iri("She's gone home, I think. I hope so."),
  o1: say('Mrs Han', "Not the glass. Please. That's thirty years in there."),
  o2: iri("Palm to the lamp. Don't waste your light on them."),
  o3: iri('Their tins are empty. Now.'),
  o4: say('Mrs Han', 'Take my lamp for your mum. Aurel will carry it.'),
  o5: say('Mrs Han', 'Well. Glass is glass. Are you hurt?'),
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
