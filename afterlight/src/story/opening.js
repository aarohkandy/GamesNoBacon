// The first half hour: one delivery, her own name, the water, her brother, ninety seconds.
// Speech only. What people do is in each scene's `stage` (see stage.js); words in the world are `writing`.
const go = (id, label, to, effect = {}) => ({ id, label, to, ...effect });
const step = (id, label, to, effect = {}) => [go(id, label, to, effect)];
const scene = (id, chapter, title, place, time, art, mood, lines, choices, options = {}) =>
  ({ id, chapter, title, place, time, art, mood, lines, choices, ...options });
const played = s => s.flags.light === 'played';

const POSTER = 'POSTER: DIRECTOR VOSS. STAY CALM.';
const PAPER = 'NEWSPAPER: SHE OPENED THE GATE. 611 DROWNED.';
const TAG = 'TAG: ODA VENN, with her photograph';
const BADGE = 'BADGE: M. VENN';
const reveal = [
  '0 | insert:tag | mara: turn-tag-over, think, >tag | cut: the photograph faces us, hold 3 s',
  '0 | cu:mara | mara: hold-tag, grief, >tag | cut: her breath stops; her own badge comes sharp behind',
  '1 | wide:wall | mara: look-up, grief, >newspaper | cut: her eyes lift to the wall; the player looks up, or after 6 s the camera does',
  '1 | cu:mara | mara: peel-newer-poster-over-newspaper, anger, >poster | cut: the paste flattens and Voss’s face is all that is left',
  '2 | insert:poster | mara: stare-at-poster, anger, >poster | cut: the face on the poster fills the frame as she names it',
  'choice | medium:mara | mara: hold-lantern-to-coat, tired, >lantern | hold one button: she buttons the coat over it',
];

export const opening = [
  scene('returns', 1, 'The last delivery', 'South Quay', '01:00', 'quince-arrival', 'rain', [
    ['Mara', 'It’s your wife. I’m sorry it took so long.'],
    ['Mara', 'Her afterlight. Ninety seconds, once. Whenever you’re ready.'],
    ['Old man', 'I missed her storage rent. I thought they’d burned her for power.'],
    ['Mara', 'One more left in the bag. Then I can go home.'],
  ], [
    go('seam', 'Pull the paper from the torn lining', 'notebook', { set: { ledger: true } }),
    go('brass', 'Lift out the last lantern', 'postage', { set: { ledger: false } }),
  ], {
    interaction: 'satchel', cue: 'horn', goal: 'Deliver your last two lanterns, then go home.',
    writing: ['COAT: RETURNS', 'TAG: the old woman’s name and photograph'],
    stage: [
      'open | insert:lantern | mara: carry-lantern, neutral, >door ; oldman: stand-with-hands-down, neutral, >door | cut: it swings against the yellow coat, then her back in the narrow lane; player walks 6 m to the one lit door',
      '0 | ots:oldman | mara: offer-tag-and-lantern, worry, >oldman ; oldman: stand-with-hands-down, grief, >lantern | cut: at his door, he sees what she carries',
      '1 | insert:hands | mara: guide-his-hands-to-shutter, warm, >oldman ; oldman: take-lantern-two-hands, grief, >lantern | player holds: open the shutter',
      '3 | pov:memory | kitchen by day, floury hands, the same man young and laughing, coming close; 10 s, a thin ring at the frame edge empties; player looks',
      '2 | cu:oldman | oldman: say-it-to-mara, grief, >mara | cut: his face, close, as he says what the rent was for',
      '2 | cu:mara | mara: hand-over-mouth@.5, grief, >oldman | cut: what he says reaches her',
      '2 | wide:lane | oldman: hold-lantern-to-coat, grief, >lantern ; mara: hand-on-shoulder@.8, grief, >oldman | the light goes out; he holds it to his chest',
      '3 | low:bag | mara: kneel-open-bag, tired, >bag ; oldman: sit-on-step-lantern-in-lap, grief, >lantern | cut: one lit lantern left, and a stiff paper showing in the torn lining',
    ],
  }),

  scene('notebook', 1, 'Her own name', 'South Quay', '01:02', 'light', 'hush', [
    ['Mara', '“Open the gate. By order of Director Voss.” Signed underneath. O. Venn.'],
    ['Mara', 'Mum.'],
    ['Mara', 'That’s Voss on the poster. She still runs the city.'],
  ], step('look', 'Button her lantern inside your coat', 'wick'), {
    cue: 'door', goal: 'Find out what your mother did the night of the flood.',
    writing: ['ORDER: OPEN THE SEA GATE. Signed VOSS. Countersigned O. VENN.', TAG, BADGE, PAPER, POSTER],
    stage: [
      '0 | insert:order | mara: unfold-order-and-red-notebook, think, >order | cut: the two signatures fill the frame',
      ...reveal.slice(0, 3),
      '1 | insert:lantern | cut: the last lantern, lit, its ODA VENN tag beside the headline SHE OPENED THE GATE; both held before the paste',
      '1 | cu:mara | mara: hand-over-mouth@.2, grief, >poster | cut: the paste flattens and Voss’s face is all that is left',
      '2 | insert:poster | mara: point-at-poster@.6, anger, >poster | cut: the face on the poster fills the frame as she names it',
      reveal.at(-1),
    ],
  }),

  scene('postage', 1, 'Her own name', 'South Quay', '01:02', 'light', 'hush', [
    ['Mara', 'Mum.'],
    ['Mara', 'They said she opened the gate on her own.'],
    ['Mara', 'That’s Voss on the poster. She still runs the city.'],
  ], step('turn', 'Button her lantern inside your coat', 'wick'), {
    cue: 'door', goal: 'Find out what your mother did the night of the flood.',
    writing: [TAG, BADGE, PAPER, POSTER],
    stage: [
      '0 | insert:lantern | mara: lift-lantern-turn-tag, neutral, >tag | cut: she reads the tag',
      ...reveal,
    ],
  }),

  scene('wick', 1, 'One hour', 'The Quince · wheelhouse', '01:04', 'light', 'warm', [
    ['Loudspeaker', 'The sea wall breaks at two. Get to high ground.'],
    ['Sil', 'Mara! We broke up, I know. Get on. I’ll take you uphill.'],
    ['Sil', 'One lantern, one start. And that was my last.'],
    ['Mara', 'Not this one.'],
    ['Teo', 'Mar? They want me to open the sea gate.'],
    ['Mara', 'You’re my little brother. You don’t touch that wheel.'],
    ['Teo', 'Voss signed it. Flood our street by half one, or lose the hill.'],
    ['Teo', 'Is this what Mum did?'],
    ['Sil', 'Play her afterlight and it won’t start my engine.'],
  ], [
    go('listen', 'Play it. See what Mum saw.', 'recording', { hint: 'You watch it once. Then only a trickle is left.', set: { light: 'played' } }),
    go('keep', 'Keep it sealed. Save it for the engine.', 'sealed', { hint: 'Full power for later. Nobody sees it tonight.', set: { light: 'sealed' } }),
  ], {
    prompt: 'Mum’s last ninety seconds', interaction: 'lantern', cue: 'horn', goal: 'Get to high ground. The sea wall breaks at two.',
    // line, goal: what she wants changes when her brother rings
    later: [4, 'Stop your brother Teo opening the sea gate.'],
    writing: ['CLOCK TOWER: a red wedge ending at 2:00, and a painted flood mark', 'PHOTO: two children at a toy ship’s wheel, a woman with a red pencil behind her ear', 'SWITCH: TEO in crayon, and a child’s drawing of the sea gate’s red wheel', 'ORDER on the gate rail: signed VOSS'],
    stage: [
      'open | cu:mara | mara: snap-head-up, fear, >sky | cut: a siren; every lamp in the lane flickers',
      '0 | crane:quay | mara: run-out-onto-quay, fear, >clocktower | player runs 10 m; the one big wide: tower at 1:00, black water over two steps',
      '0 | long:hillstairs | townsfolk: carry-bedding-and-children-up-stairs, fear, >hill | a wave takes a suitcase',
      '1 | medium:sil | sil: throw-mooring-line, worry, >mara ; mara: catch-line, fear, >sil | player holds: catch and tie the line',
      '2 | insert:engine | sil: take-lantern-from-rack-plug-into-engine, tired, >engine ; mara: help-plug-in, think, >engine | the engine turns over, that lantern goes dark, the rack is empty',
      '3 | two:sil:mara | sil: look-at-glow-in-coat, worry, >coat ; mara: cover-coat-with-both-hands, nervous, >sil | on: her hands close over it',
      '4 | cu:mara | mara: answer-radio-handset, worry, >radio | cut: the switch labelled TEO lights and rings',
      '4 | medium:teo | teo: hold-phone-at-red-wheel, nervous, >wheel | hard cut to the gate; water pouring past a grate, clock 1:04',
      '5 | insert:photo | mara: hold-photo-to-radio-light, worry, >photo | cut to Teo, same head tilt as the boy in the photo',
      '6 | ots:teo | teo: hold-up-order, fear, >order',
      '7 | cu:teo | teo: wipe-face-at-the-phone, grief, >radio | cut: held on him, silence 3 s',
      '8 | two:mara:sil | mara: set-lantern-on-console-between-socket-and-hands, grief, >lantern ; sil: reach-and-stop@.6, worry, >mara | choice: two places it can go; player holds one',
    ],
  }),

  scene('recording', 1, 'Ninety seconds', 'Gate room · nine years ago', '01:06', 'memory', 'hush', [
    ['Voss', 'Open it, Oda.'],
    ['Mum', 'My children are down there.'],
    ['Voss', 'So are six hundred people. Up there are fourteen thousand.'],
    ['Voss', 'Please.'],
    ['Mum', 'Teo. Mara. Wake up.'],
  ], step('return', 'Come back to Sil', 'wake'), {
    cue: 'lantern', goal: 'Nine years ago. You see through your mother’s eyes.',
    writing: ['BOARD by the wheel: OPEN = water goes to our street, not the hill', 'ARROW painted on the floor from the wheel toward the street window'],
    stage: [
      'open | pov:oda | match cut through the light; a ring of 90 marks starts to empty; Mum’s hands (red pencil in the fingers) are the player’s hands; player looks',
      'open | pov:oda | window: our street lit below, far up the lit hill with the red-cross hospital',
      '0 | pov:voss | voss: hold-up-signed-paper, tired, >oda | young Voss in the doorway, same mole as the poster, navy collar',
      '1 | pov:window | oda: let-go-of-wheel then point-at-window-with-paper-boat, grief, >street | player holds: let go of the wheel; the view shakes side to side',
      '2 | cu:voss | voss: hand-over-her-eyes, worry, >oda',
      '3 | two:wheel | oda: pull-alarm-rope, fear, >street | player holds: pull the rope; windows light one by one, theirs stays dark',
      '3 | two:wheel | voss: hand-on-shoulder@.4, worry, >oda ; oda: take-other-side, grief, >wheel | it will not move for one; player holds: turn the wheel together',
      '4 | pov:window | oda: pull-alarm-rope, grief, >window ; voss: hand-over-mouth@1, grief, >oda | water at her chin; the window lights as the ring empties; black, 3 s of nothing',
    ],
  }),

  scene('sealed', 1, 'Not yet', 'The Quince · wheelhouse', '01:06', 'mara', 'hush', [
    ['Teo', 'Did you find out?'],
    ['Mara', 'Not yet. Don’t touch that wheel. I’m coming.'],
  ], step('deck', 'Go up to Sil at the wheel', 'wake'), {
    goal: 'Get to your brother Teo before he opens the sea gate.',
    stage: [
      '0 | insert:engine | mara: plug-nothing-pull-lantern-back-into-coat, grief, >lantern | the socket stays empty; Mum’s tag swings on the sealed lantern',
      '0 | cu:teo | teo: wait-hand-on-wheel, worry, >radio',
      '1 | cu:mara | mara: shake-head-then-speak, tired, >radio | on: she buttons the coat over the lantern',
    ],
  }),

  scene('wake', 2, 'Turn back', 'South channel', '01:10', 'quince-wake', 'rain', [
    ['Mara', s => played(s) ? 'Teo, she rang to warn us. Voss turned that wheel too. Wait for me.' : 'Teo, we hear Mum together. Don’t touch it till I’m there.', 'quince-wake'],
    ['Voss', 'Teo. Open it.'],
    ['Teo', 'I’ll wait for my sister.'],
    ['Sil', 'Main channel’s for city boats. Sign mine over, or go my way.'],
  ], [
    go('ours', 'Take Sil’s hand. Go her way.', 'home', { bond: { sil: 1 }, hint: 'Back channels. You trust her with the crossing.' }),
    go('job', 'Sign her boat over to the city', 'uniform', { bond: { sil: -1 }, hint: 'The lit main channel. Her boat’s the city’s till morning.' }),
  ], {
    cue: 'horn', goal: 'Get to your brother Teo. The sea wall breaks at two.',
    writing: ['CLOCK TOWER behind her: 1:10', 'SLIP: CITY REQUISITION, M. VENN'],
    stage: [
      'open | cu:mara | mara: tuck-red-pencil-behind-ear, grief, >window | cut: the pencil settles behind her ear',
      '0 | medium:mara | mara: hold-radio-handset, anger, >radio ; sil: coil-rope, worry, >mara | behind her the clock tower reads 1:10',
      '1 | insert:radio | teo: lift-hand-off-wheel, nervous, >loudspeaker ; poster-face voice on his speaker',
      '2 | cu:teo | teo: put-both-hands-behind-back, worry, >radio',
      '3 | two:sil:mara | sil: wring-sleeve then hold-out-open-wet-palm, worry, >mara ; mara: reach-and-stop@1.8, think, >sil | two things: her hand, or the paper',
    ],
  }),

  scene('home', 2, 'Her way', 'The Quince · wheelhouse', '01:12', 'hands', 'warm', [
    ['Sil', 'You know you still get post at my place?'],
    ['Mara', 'I know. I put it there.', 'quince-home'],
    ['Sil', 'Radio’s yours, then. Wake the little boats.', 'quince-home'],
  ], step('band', 'Reach for the radio', 'call'), {
    goal: 'Get to your brother Teo. The sea wall breaks at two.',
    stage: [
      '0 | two:sil:mara | sil: steer-one-handed, warm, >mara ; mara: wring-sleeve, tired, >water',
      '1 | two:sil:mara | mara: grip-her-wrist@.6, warm, >sil',
      '2 | two:sil:mara | sil: hand-her-the-handset, warm, >mara ; mara: take-the-handset, warm, >sil | on: she looks away first',
    ],
  }),

  scene('uniform', 2, 'By the book', 'The Quince · wheelhouse', '01:12', 'sil-helm', 'rain', [
    ['Sil', 'First thing you’ve signed for me in two years.', 'sil-helm'],
    ['Mara', 'It’s only till morning.'],
    ['Sil', 'Go on, then. Call your fleet.', 'radio'],
  ], step('band', 'Reach for the radio', 'call'), {
    goal: 'Get to your brother Teo. The sea wall breaks at two.',
    writing: ['SLIP: CITY REQUISITION, M. VENN'],
    stage: [
      '0 | ots:sil:mara | mara: hand-over-slip, tired, >sil ; sil: take-slip, anger, >slip',
      '1 | two:sil:mara | sil: fold-slip-into-paper-boat, tired, >slip | she floats it in the drip tray; on: it spins',
      '2 | cu:sil | sil: point-at-radio-without-looking, anger, >wheel',
    ],
  }),

  scene('call', 2, 'The little boats', 'The Quince · wheelhouse', '01:13', 'radio', 'machine', [
    ['Sil', 'Six four two zero. That’s where the little boats talk.'],
    ['Mara', 'Will they come out in this?', 'mara'],
    ['Sil', 'Only if you catch them before the bridge.', 'sil-helm'],
  ], [
    go('signal', 'Call the little boats', 'answer', { set: { fleet: true } }),
    go('leave', 'Leave them with their families', 'quiet', { set: { fleet: false } }),
    go('miss', 'Lose the signal', 'static', { set: { fleet: false }, timeout: true }),
  ], {
    seconds: 22, interaction: 'tuner', cue: 'radio', goal: 'Get to your brother Teo. The sea wall breaks at two.',
    writing: ['DIAL: 6420 in grease pencil'],
    stage: [
      '0 | insert:radio | sil: point-at-dial, neutral, >radio',
      '1 | cu:mara | mara: hold-handset, nervous, >window | through the glass, small lamps on the water',
      '2 | two:sil:mara | sil: take-wheel, worry, >bridge ; mara: hold-radio-to-chest, worry, >sil | the bridge arch grows in the window; that is the clock',
    ],
  }),

  scene('answer', 2, 'Six boats', 'Pillar Bridge', '01:14', 'radio', 'warm', [
    ['Mara', 'This is Sil’s boat. We need anything that floats.', 'sil-helm'],
    ['Woman', 'I’ve got a bathtub and a paddle. Count me in.', 'sil'],
  ], step('moor', 'Steer for the market', 'passage'), {
    cue: 'radio', goal: 'Get to your brother Teo. The sea wall breaks at two.',
    stage: [
      '0 | cu:mara | mara: speak-into-handset, nervous, >window',
      '1 | wide:water | six lamps swing toward us one after another ; woman: paddle-bathtub, neutral, >boat',
      '1 | two:sil:mara | sil: hand-on-shoulder@.6, warm, >mara ; mara: cover-mouth@1.2, warm, >sil',
    ],
  }),

  scene('quiet', 2, 'Their families first', 'Pillar Bridge', '01:14', 'radio', 'hush', [
    ['Mara', 'Their kids are on board. I won’t ask them.'],
    ['Sil', 'Fair enough. Just you and me.', 'sil-helm'],
    ['Mara', 'Look. Every one of them’s heading up the hill.', 'ferry'],
  ], step('moor', 'Steer for the market', 'passage'), {
    goal: 'Get to your brother Teo. The sea wall breaks at two.',
    stage: [
      '0 | cu:mara | mara: hang-up-handset, tired, >radio',
      '1 | two:sil:mara | sil: nod-without-turning, neutral, >water',
      '2 | ots:mara | townsfolk: row-children-in-orange-vests-uphill, fear, >hill | on: the last boat turns away',
    ],
  }),

  scene('static', 2, 'Half a name', 'Pillar Bridge', '01:14', 'radio', 'tension', [
    ['Pilot station', 'We’re out by the... can anyone... our lamp’s going.'],
    ['Mara', 'Say again? Did anyone get that?'],
    ['Sil', 'Gone. Their lamps are going out.', 'ferry'],
  ], step('moor', 'Steer for the market', 'passage'), {
    cue: 'radio', goal: 'Get to your brother Teo. The sea wall breaks at two.',
    stage: [
      '0 | insert:radio | the bridge’s iron passes overhead and cuts the voice in two',
      '1 | cu:mara | mara: shout-into-handset, fear, >radio',
      '2 | ots:sil | sil: watch-lamps-die, grief, >water | one lamp, then another, goes dark',
    ],
  }),

  scene('passage', 2, 'Take the wheel', 'Pillar Bridge · west approach', '01:15', 'ferry', 'storm', [
    ['Sil', 'Your turn. Amber lamps in pairs, one each side.', 'sil-helm'],
    ['Sil', s => s.flags.fleet ? 'Stray outside them and I’ll have to turn the little boats back.' : 'Old tram wires down there. Catch one and we swim.', 'ferry'],
  ], [
    go('clear', 'Steer between the lamps', 'mooring'),
    go('ground', 'Cut across the wires', 'cables'),
  ], {
    interaction: 'harbor', goal: 'Get to your brother Teo. The sea wall breaks at two.',
    stage: [
      '0 | two:sil:mara | sil: step-back-from-wheel-offer-it, worry, >mara ; mara: take-wheel, nervous, >water',
      '1 | ots:mara | sil: point-ahead, worry, >lamps | player steers; turn = hold left or right',
    ],
  }),

  scene('mooring', 2, 'A clean tie', 'Our street · fish pier', '01:17', 'market', 'rain', [
    ['Sil', s => s.flags.fleet ? 'There they are. Every last little lamp.' : 'Well, that’s one boat they can count on.', 'sil'],
    ['Mara', 'Tie her up. The stairs are this way.'],
  ], step('quay', 'Step ashore', 'stairs'), {
    goal: 'Cross the market to Teo.',
    stage: [
      '0 | two:sil:mara | sil: point-at-lamps@.4, warm, >water ; mara: wring-sleeve, tired, >stairs',
      '1 | medium:mara | boy: catch-line-first-throw, neutral, >line ; mara: climb-ashore, tired, >stairs ; sil: coil-rope, tired, >mara',
    ],
  }),

  scene('cables', 2, 'Wire', 'Our street · fish pier', '01:17', 'ferry', 'storm', [
    ['Sil', 'Wire! We’re hung up. Grab that line!', 'sil'],
    ['Sil', s => s.flags.fleet ? 'Everyone behind us, turn back! There’s wire in the channel!' : 'Take the slack out. I’ll back us off.', 'sil'],
    ['Mara', 'My hands. Sil, I can’t feel my hands.', 'hands'],
  ], step('quay', 'Climb onto the pier', 'stairs', { set: { fleet: false } }), {
    cue: 'splash', goal: 'Cross the market to Teo.',
    stage: [
      'open | wide:boat | the boat stops dead with a hard note; everyone lurches',
      '0 | medium:sil | sil: wave-boats-off-or-work-throttle, fear, >wire ; mara: haul-line-bare-handed, fear, >sil',
      '1 | insert:hands | mara: open-raw-hands, fear, >hands | sil: wrap-them-in-her-scarf, warm, >hands',
    ],
  }),

  scene('stairs', 2, 'The bell', 'Our street · night market', '01:18', 'market', 'storm', [
    ['Watchman', 'Gates are locked. Six families still on the stairs.'],
    ['Sil', 'Ring that bell and the gates open. If they all run, the roof falls in.', 'sil'],
    ['Watchman', 'Give me one minute to walk them out first. Please.'],
    ['Loudspeaker', 'The water is in the street. The water is in the street.', 'bell'],
  ], [
    go('pull', 'Pull the bell rope', 'rush', { set: { evacuated: true } }),
    go('wait', 'Give the watchman his minute', 'line', { set: { evacuated: false } }),
    go('late', 'The rope slips', 'undertow', { set: { evacuated: false }, timeout: true }),
  ], {
    seconds: 14, interaction: 'bell', cue: 'splash', goal: 'Get the market off the ground floor. Then Teo.',
    writing: ['SIGN on the turnstiles: PULL BELL, GATES OPEN', 'CLOCK on the market wall: 1:18'],
    stage: [
      '0 | medium:watchman | watchman: count-coins-with-shaking-hands, nervous, >stairs ; townsfolk: queue-at-locked-turnstiles, fear, >gates | cut: a chain and padlock wound through the turnstiles',
      '1 | insert:roofpost | sil: grab-mara-arm, worry, >rope ; townsfolk: shove-at-locked-turnstiles, fear, >gates | cut: the cracked roof post shakes with every shove of the queue',
      '2 | two:watchman:mara | watchman: hold-both-hands-up, fear, >mara ; mara: hand-on-rope, think, >watchman | rope or wait: two things',
      '3 | low:boots | a crack in the floor, black water runs under her boots',
    ],
  }),

  scene('rush', 2, 'A street of shoes', 'The hill stairs', '01:20', 'market', 'tension', [
    ['Sil', 'Easy. Easy now. Take my arm.', 'sil'],
    ['Girl', 'That’s my dad under there. Why couldn’t you wait?'],
    ['Mara', 'Everyone’s up. Keep climbing. Don’t look down.'],
  ], step('phone', 'Answer the city telephone', 'little'), {
    cue: 'door', goal: 'Get to your brother Teo. The sea wall breaks at two.',
    stage: [
      '0 | wide:stairs | townsfolk: rush-up-stairs, fear, >top | gates fold back ; sil: steady-old-woman, warm, >woman',
      '1 | cu:girl | watchman: lie-with-broom-splint, grief, >roof ; girl: kneel-by-him, anger, >mara ; mara: stand-still, grief, >girl',
      '2 | medium:mara | mara: push-people-up, fear, >stairs | among the drowned shoes a man hunts for a pair that match',
    ],
  }),

  scene('line', 2, 'Two abreast', 'The hill stairs', '01:20', 'market', 'hush', [
    ['Watchman', 'That’s the first lot clear. Now the roof.'],
    ['Sil', 'Stall’s jammed the gate. We’ll fetch them with boats.', 'sil'],
    ['Watchman', 'Here. Supper. No, put your money away.'],
  ], step('phone', 'Answer the city telephone', 'little'), {
    goal: 'Get to your brother Teo. The sea wall breaks at two.',
    stage: [
      '0 | medium:watchman | families: file-up-two-abreast, worry, >stairs ; watchman: point-up-at-roof@.8, tired, >mara ; sil: wring-sleeve, tired, >watchman',
      '1 | two:sil:mara | a floating stall wedges in the turnstiles ; sil: climb-toward-roof, worry, >roof',
      '2 | insert:parcel | watchman: offer-wrapped-fish-over-rail, warm, >mara ; mara: take-it, warm, >watchman',
    ],
  }),

  scene('undertow', 2, 'An inch short', 'The hill stairs', '01:20', 'storm', 'storm', [
    ['Sil', 'Mara! Mara, take my hand!', 'sil'],
    ['Mara', 'I’m all right. The gate’s still locked.'],
    ['Sil', 'Everyone up on the roof. Up!', 'sil'],
  ], step('phone', 'Answer the city telephone', 'little'), {
    cue: 'splash', goal: 'Get to your brother Teo. The sea wall breaks at two.',
    stage: [
      'open | underwater | the rope snaps up into the rafters; a sheet of water rolls her under a stall',
      '0 | low:sil | sil: reach-down-into-water, fear, >mara ; mara: grab-hand, fear, >sil | player holds: take her hand',
      '1 | cu:mara | mara: cough-hold-rail, fear, >gate',
      '2 | wide:market | townsfolk: climb-onto-roof, fear, >water',
    ],
  }),

  scene('little', 3, 'Little brother', 'Pump house · sea gate', '01:22', 'teo', 'machine', [
    ['Teo', 'Tell me that water on the stairs is from a tap.'],
    ['Mara', s => s.flags.evacuated ? 'They’re clear. The stairs are full of people.' : 'People are stuck on the market roof.', 'mara'],
    ['Teo', 'The pumps have one start left. If it fails, Voss wants our street flooded.', 'teo'],
    ['Mara', s => played(s) ? 'I heard her, Teo. I heard what Voss said.' : 'I have Mum’s lantern. It’s still shut.', 'light'],
    ['Teo', 'Did you ever believe it? That she did it on her own?', 'teo'],
  ], [
    go('doubt', '“Yes. For a long time.”', 'truth', { bond: { teo: 1 }, hint: 'Tell him what you believed.' }),
    go('bury', '“There’s no time for this.”', 'silence', { bond: { teo: -1 }, hint: 'Keep him at his post.' }),
  ], {
    cue: 'phone', goal: 'Keep Teo’s hand off the gate wheel.',
    writing: ['CLOCK above the red wheel: 1:22', 'GAUGE: one start left, chalked'],
    stage: [
      'open | medium:teo | teo: hook-tea-mug-on-gauge, nervous, >gauge | the mug spills each time the needle jumps',
      '0 | cu:teo | teo: wipe-face-at-the-phone, nervous, >window',
      '1 | medium:mara | mara: phone-and-point-at-roof, worry, >stairs',
      '2 | ots:teo | teo: reach-to-red-wheel, fear, >order',
      '3 | medium:mara | mara: phone-hand-on-coat, grief, >lantern',
      '4 | cu:teo | teo: take-hand-back-from-red-wheel, grief, >phone | cut: held on his face until the player chooses',
    ],
  }),

  scene('truth', 3, 'The other side of the wall', 'Pump house · sea gate', '01:23', 'teo', 'hush', [
    ['Teo', 'Good. I thought it was just me.'],
    ['Mara', 'We slept with a wall between us. We could have knocked.', 'mara'],
    ['Teo', 'Voss is past the lantern store, Mar. Read the shelves on your way.', 'teo'],
  ], step('tunnel', 'Go into the lantern store', 'archive'), {
    goal: 'Make Voss explain Teo’s order.',
    stage: [
      '0 | cu:teo | teo: sit-on-crate-with-phone, grief, >floor',
      '1 | medium:mara | mara: phone-and-knock, warm, >wall | three knocks; then three small taps come back down the line',
      '2 | medium:teo | teo: sit-on-crate-and-point, warm, >tunnel',
    ],
  }),

  scene('silence', 3, 'Shift change', 'Pump house · sea gate', '01:23', 'teo', 'tension', [
    ['Teo', 'Right. I’ll see you at the end of my shift.'],
    ['Mara', 'When’s that?', 'mara'],
    ['Teo', 'Nine years ago.', 'teo'],
  ], step('tunnel', 'Take the old service passage', 'archive'), {
    goal: 'Make Voss explain Teo’s order.',
    writing: ['SHIFT BOARD: O. VENN, ON, never signed off, dated nine years ago; T. VENN chalked under it'],
    stage: [
      '0 | cu:teo | teo: turn-back-to-wheel, anger, >wheel',
      '1 | cu:mara | mara: grip-phone, grief, >phone',
      '2 | insert:shiftboard | teo: walk-away-leaving-phone-off-hook, grief, >wheel | cut: the shift board as his words land; he whistles through his teeth; the line stays open',
    ],
  }),

  scene('archive', 3, 'The long aisle', 'Lantern vault', '01:24', 'vault', 'hush', [
    ['Voss', 'Miss Venn? I can see you. My office is straight ahead.'],
    ['Mara', 'Ten thousand lanterns. The front shelves are all our street.'],
  ], [
    go('living', 'Take the tag with Teo’s name', 'advance-tag', { set: { archive: 'living' } }),
    go('rent', 'Take the fish woman’s bill', 'sixpence', { set: { archive: 'rent' } }),
    go('receipt', 'Take the receipt in your name', 'backhand', { set: { archive: 'receipt' } }),
    go('empty', 'Walk straight to her office', 'rent', { set: { archive: 'empty' } }),
  ], {
    interaction: 'vault', cue: 'door', goal: 'Find what Voss kept, then make her explain it.',
    writing: ['SHELF TAGS: names from our street, stamped OVERDUE', 'TAG: T. VENN, PUMPS. DUTY TONIGHT.', 'BILL: NELL, FISH, STORAGE, 8 YEARS', 'RECEIPT: RECEIVED, ODA VENN, signed M. VENN'],
    stage: [
      'open | wide:vault | mara: hold-key, nervous, >aisle | the post key still in her hand; warm air; brass tags tick together',
      '0 | wide:office-window | voss: stand-at-lit-window, neutral, >mara ; mara: hold-coat-closed, worry, >office-window | a small figure high up, the only other person',
      '1 | crane:vault | mara: reach-and-stop-at-tags, grief, >tags | player walks; four things catch the light',
    ],
  }),

  scene('advance-tag', 3, 'Already on the list', 'Director Voss’s desk', '01:25', 'order', 'tension', [
    ['Mara', 'My brother’s alive. Why is his name on a hook?'],
    ['Voss', 'Those are the ones we expect to lose tonight.'],
    ['Mara', 'Unhook him. Now.', 'mara'],
    ['Voss', 'Sign the back. I’ll sign the other eleven.', 'order'],
    ['Mara', 'No. Give me the pen. I’ll sign all twelve.', 'mara'],
  ], step('register', 'Read the duty list', 'rent'), {
    goal: 'Make Director Voss tell you why.',
    writing: ['TAGS: 12 names under DUTY TONIGHT', 'TAG BACK: RELEASED FROM DUTY. SIGNED ______'],
    stage: [
      '0 | insert:tags | mara: slam-tag-on-desk, anger, >voss',
      '1 | cu:voss | voss: turn-the-tag-over, tired, >tag',
      '2 | ots:mara | mara: lean-on-desk, anger, >voss',
      '3 | insert:hands | voss: uncap-pen-and-sign, worry, >tag ; mara: sign-after-her, anger, >tag | on: the back of the tag under the pen: RELEASED FROM DUTY. SIGNED ______',
    ],
  }),

  scene('sixpence', 3, 'Eight years of fish', 'Director Voss’s desk', '01:25', 'order', 'warm', [
    ['Mara', 'A woman fed your staff every Friday. Eight years. For one husband.'],
    ['Voss', 'Ten pounds. I’ll find the rest on Monday.', 'voss'],
    ['Mara', 'Give it here. I’ll take it to her myself.'],
    ['Voss', 'Put her name on the envelope. Nell.', 'voss'],
  ], step('count', 'Look for the other bills', 'rent'), {
    goal: 'Make Director Voss tell you why.',
    writing: ['ENVELOPE: NELL. TEN POUNDS.'],
    stage: [
      '0 | insert:bill | mara: lay-bill-on-desk, anger, >voss',
      '1 | cu:voss | voss: open-petty-cash-drawer-count-notes, tired, >money',
      '2 | two:voss:mara | mara: take-envelope, warm, >envelope ; voss: watch-her, worry, >mara',
    ],
  }),

  scene('backhand', 3, 'Your own signature', 'Director Voss’s desk', '01:25', 'order', 'tension', [
    ['Mara', 'Someone signed my name. It says I got Mum back.'],
    ['Voss', 'The courier before you. Every lost lantern came out of his pay.', 'voss'],
    ['Mara', 'So he passed the bill to me.', 'mara'],
    ['Voss', 'There. Void. Every slip in this drawer is void.', 'order'],
  ], step('slips', 'Turn over the other slips', 'rent'), {
    goal: 'Make Director Voss tell you why.',
    writing: ['RECEIPT: VOID, in red across it', 'a drawer of identical pink slips'],
    stage: [
      '0 | insert:receipt | mara: hold-receipt-beside-own-badge, anger, >receipt',
      '1 | cu:voss | voss: write-void-across-it, tired, >receipt',
      '2 | ots:mara | mara: hold-out-hand-for-the-drawer, anger, >voss',
    ],
  }),

  scene('rent', 3, 'Storage rent', 'Director Voss’s desk', '01:26', 'vault', 'machine', [
    ['Voss', 'Those are your dead, running the city. That row heats the maternity ward.'],
    ['Voss', s => s.flags.light === 'sealed' ? 'Your mother’s order, and tonight’s. I signed both. We turned that wheel together.'
      : s.flags.ledger ? 'Tonight’s order, and your mother’s. I signed them both.' : 'Nine years ago and tonight. I signed them both.', 'order'],
  ], [
    go('cost', 'Ask who Voss saved that night', 'number', { bond: { ines: 1 }, hint: 'Hear her side. She may trust you for it.' }),
    go('name', 'Make Voss say your mother’s name', 'name', { bond: { ines: -1 }, hint: 'Make her own it. She won’t forget you pushed.' }),
  ], {
    cue: 'door', goal: 'Make Director Voss tell you why.',
    writing: ['ORDER on her desk: tonight’s date, the same words, the same signature'],
    stage: [
      'open | wide:vault-from-window | mara: stand-at-office-window, grief, >lanterns',
      '0 | two:voss:mara | voss: thumb-over-her-shoulder, tired, >mara ; mara: cover-mouth, grief, >lanterns',
      '1 | insert:order | voss: turn-her-hand-over, worry, >order ; mara: hold-coat-closed, grief, >voss | two orders, nine years apart, side by side',
      '1 | medium:voss',
    ],
  }),

  scene('number', 3, 'The arithmetic', 'Director Voss’s desk', '01:27', 'order', 'hush', [
    ['Voss', 'Fourteen thousand on the hill. The hospital. Two schools.'],
    ['Mara', 'And how many of us did it cost?'],
    ['Voss', 'Six hundred and eleven. The plaque’s wrong. Two were born on the roof.', 'voss'],
  ], step('ask', 'Ask about tonight', 'authority'), {
    goal: 'Make Director Voss tell you why.',
    writing: ['PHOTO OF A PLAQUE: 609 LOST, the 9 scratched to 11 in pen'],
    stage: [
      '0 | medium:voss | voss: count-on-fingers, tired, >window ; mara: arms-folded, anger, >voss',
      '1 | medium:mara | mara: lean-on-desk, anger, >voss ; voss: hands-behind, tired, >mara',
      '2 | medium:voss | voss: hand-over-her-eyes, grief, >mara ; mara: hold-coat-closed, grief, >voss | cut: on her eyes reaching Mara',
    ],
  }),

  scene('name', 3, 'In her own words', 'Director Voss’s desk', '01:27', 'voss', 'tension', [
    ['Voss', 'Oda Venn. Pump fitter. Two children. A red pencil behind her ear.'],
    ['Mara', 'I didn’t ask you to read me her file.', 'mara'],
    ['Voss', 'She slept on my sofa after double shifts. She burnt the arm with her cigarette.', 'order'],
  ], step('ask', 'Ask about tonight', 'authority'), {
    goal: 'Make Director Voss tell you why.',
    stage: [
      '0 | cu:voss | voss: square-papers-on-desk, tired, >pencil | she looks at the pencil behind Mara’s ear',
      '1 | cu:mara | mara: stand, anger, >voss',
      '2 | cu:voss | voss: touch-scorch-mark-on-sofa-arm, grief, >sofa',
    ],
  }),

  scene('authority', 4, 'The key', 'Director Voss’s desk', '01:28', 'gate', 'tension', [
    ['Voss', 'At two the sea clears the wall. We can power one place. Pumps, tower or ferries.'],
    ['Mara', 'And if we do nothing?'],
    ['Voss', 'The gate drops under its own weight. Your street goes first.', 'order'],
    ['Voss', 'Take this key and your orders are law. The hill will blame you.'],
  ], [
    go('sign', 'Take the key and sign for it', 'signature', { set: { key: true }, hint: 'Every order you give is yours to answer for.' }),
    go('refuse', 'Leave it on her desk', 'refusal', { set: { key: false }, hint: 'Leave the city to answer for tonight.' }),
  ], {
    interaction: 'authority', goal: 'One place gets power. Choose by 1:30.',
    writing: ['WALL MAP: three lines lit, PUMPS, TOWER, FERRIES', 'KEY TAG: a blank space for a name', 'CLOCK: 1:28'],
    stage: [
      '0 | insert:map | voss: finger-along-map, worry, >map ; mara: arms-folded, worry, >voss',
      '0 | medium:voss',
      '1 | medium:mara | mara: lean-on-desk, worry, >voss',
      '2 | ots:ines | voss: drop-flat-hand, grief, >mara ; mara: hold-coat-closed, grief, >voss',
      '3 | ots:ines | voss: lay-key-and-keep-hold, tired, >mara ; mara: reach-and-stop-at-tag@1.2, worry, >tag | key or desk: two places it can end up',
    ],
  }),

  scene('signature', 4, 'Your name on it', 'Director Voss’s desk', '01:29', 'order', 'hush', [
    ['Mara', 'There. My name, on your key.'],
    ['Voss', s => s.bonds.ines > 0 ? 'Call me tonight. Even just to ask what I’d do.' : 'Give it back after. I’ll scratch your name off.'],
    ['Mara', s => s.bonds.ines > 0 ? 'I might. Keep your line open.' : 'No. Leave my name where it is.', 'mara'],
  ], step('board', 'Go to the switchboard', 'switch'), {
    goal: 'One place gets power. Choose by 1:30.',
    writing: ['KEY TAG: M. VENN'],
    stage: [
      '0 | insert:tag | mara: print-name-on-tag-off-the-wall, neutral, >tag ; voss: hands-behind, worry, >mara',
      '1 | two:voss:mara | voss: offer-hand, worry, >mara ; mara: hold-key, worry, >voss',
      '2 | two:voss:mara | mara: bring-key-to-coat, anger, >voss ; voss: let-offered-hand-fall, tired, >mara',
    ],
  }),

  scene('refusal', 4, 'A citizen', 'Director Voss’s desk', '01:29', 'order', 'machine', [
    ['Mara', 'Last time you gave a Venn a key, the city buried her with it.'],
    ['Voss', s => s.bonds.ines > 0 ? 'You can still call on me. I mean it.' : 'Then make people listen the way the rest of us do.', 'order'],
  ], step('board', 'Go to the switchboard', 'switch'), {
    goal: 'One place gets power. Choose by 1:30.',
    stage: [
      '0 | two:voss:mara | mara: slide-key-back-across-desk, anger, >voss',
      '1 | cu:voss | voss: clip-key-back-on-belt, tired, >mara',
    ],
  }),

  scene('switch', 4, 'One switch', 'Pump house · switchboard', '01:30', 'gate', 'storm', [
    ['Teo', s => s.bonds.teo > 0 ? 'Pumps are ready, Mar. Bring your good boots.' : 'Pump room standing by.', 'teo'],
    ['Sil', s => s.flags.fleet ? 'The little boats are here. Give me the power and we’ll lead them in.' : 'I’ve still got a boat. Give me the power and I’ll get people out.', 'sil'],
    ['Voss', 'Or give it to the tower. Your voice in every kitchen.', 'channel'],
    ['Mara', 'Half past, and that wheel never moved. One switch.', 'gate'],
  ], [
    go('engine', 'The pumps, with Teo', 'pump-entry', { hint: 'Turn the water back. Tower and boats go without.' }),
    go('air', 'The tower, with Voss', 'spire-entry', { hint: 'Speak to the whole city. Pumps and boats go without.' }),
    go('water', 'The ferries, with Sil', 'ferry-entry', { hint: 'Get people off the water. Pumps and tower go without.' }),
  ], {
    interaction: 'stations', cue: 'radio', goal: 'One place gets power. Choose now.',
    writing: ['SWITCHBOARD: three jacks labelled PUMPS, TOWER, FERRIES', 'CLOCK: 1:30, and Teo’s red wheel seen through the window'],
    stage: [
      '0 | medium:teo | teo: wipe-face-at-the-phone, worry, >window',
      '1 | insert:jack-ferries | mara: plug-at-ferries, nervous, >jack-ferries ; sil: idle-boat-engine, worry, >phone',
      '2 | insert:jack-tower | mara: plug-at-tower, nervous, >jack-tower ; voss: hold-microphone, tired, >mara',
      '3 | medium:mara | mara: plug-over-jacks, nervous, >board | through the window the red wheel is untouched, the order still on its rail; player drags the plug: one of three people',
      'choice | insert:jacks | on: the plug seats and the other two jack lamps go out',
    ],
  }),
];
