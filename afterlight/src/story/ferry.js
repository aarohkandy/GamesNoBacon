import { archiveBeat, archiveFrame } from './archive.js';

// Sil's boat can answer one call before the sea wall goes. Each landing has its own
// last decision. The two sides of a conditional choice are separate graph edges.
const route = id => 'ferry-' + id;
const go = (id, label, to, options = {}) => ({ id, label, to: route(to), ...options });
const fork = (test, yes, no) => [
  { ...yes, when: test },
  { ...no, when: s => !test(s) },
];

const scene = (id, chapter, title, place, time, art, mood, lines, choices = [], extra = {}) => ({
  id: route(id), chapter, title, place, time, art, mood, lines, choices, ...extra,
});
const crisis = (id, title, place, time, art, mood, lines, choices, extra) =>
  scene(id, 6, title, place, time, art, mood, lines, choices, extra);
const end = (id, title, place, time, art, mood, lines, extra) =>
  scene(id, 7, title, place, time, art, mood, lines, [], { ending: true, ...extra });

const hasRaft = s => s.flags.ferryLoad === 'raft';
const hasSeats = s => s.flags.ferryLoad === 'seats';
const keepGoing = s => s.flags.ferryPromise === 'go';
const trustsSil = s => s.bonds.sil >= 1;
const trustsTeo = s => s.bonds.teo >= 1;
const trustsInes = s => s.bonds.ines >= 1;

const castOff = [
  scene('entry', 5, 'The trees', 'Sil’s boat · back deck', '01:33', 'ferry-orchard', 'rain', [
    ['Sil', 'Thought we’d get these in the ground this spring.', 'sil'],
    ['Sil', s => archiveBeat('ferry-entry', s), s => archiveFrame('ferry-entry', s)],
    ['Sil', 'Tip the trees for twenty more people. Or lash the tubs into a raft.'],
    ['Mara', 'We’ve got one minute. Here comes the pull.', 'ferry-orchard'],
  ], [
    go('raft', 'Lash the tubs into a raft', 'promise', { set: { ferryLoad: 'raft' }, hint: 'Something that floats in the shallows.' }),
    go('seats', 'Tip the trees over the side', 'promise', { set: { ferryLoad: 'seats' }, hint: 'Twenty more places on deck.' }),
    go('lost', 'The current takes the trees', 'promise', { set: { ferryLoad: 'adrift' }, timeout: true }),
  ], { seconds: 16,
    writing: ['EIGHT TREES in cork tubs, one with a single fruit'],
    stage: [
      'open | wide:deck | mara: jump-onto-boat, nervous, >sil',
      '0 | medium:sil | sil: touch-quince-fruit, warm, >tree',
      '1 | insert:quay | echo-ferry-receipt: the porter’s wrists are tied, a pink slip pinned to his coat. ; echo-ferry-living: the three fitters on the crane wear the tags Mara signed.',
      '2 | two:sil:mara | sil: hold-rope-and-look-at-the-rail, worry, >mara ; mara: hand-on-tub, grief, >sil | raft or places: two things for one deck',
      '3 | wide:water | mara: brace-against-the-tubs, fear, >water ; sil: look-upstream, fear, >water | the undertow takes the deck',
      'choice | wide:water | the undertow rocks the deck',
    ],
  }),

  scene('promise', 5, 'Both hands', 'Sil’s boat · wheelhouse', '01:36', 'crossing', 'warm', [
    ['Sil', s => hasRaft(s) ? 'Look at them. Eight little green heads bobbing behind us.' : hasSeats(s) ? 'Last fruit. Put it in your pocket. Don’t argue.' : 'Trees, rail and half the seats. You pulled me in by the belt.'],
    ['Sil', 'Water’ll be up to here. Once people are aboard, we don’t turn back.', 'sil'],
    ['Mara', 'You used to turn round if I lost a glove.', 'hands'],
    ['Sil', 'I still have it. Little red birds. I need you to say it, Mar.', 'hands'],
  ], [
    go('go', '“Keep going. Even if it’s me.”', 'landings', { set: { ferryPromise: 'go' }, bond: { sil: 1 } }),
    go('return', '“I’d turn for you. I always will.”', 'landings', { set: { ferryPromise: 'return' }, bond: { sil: -1 } }),
  ], {
    writing: ['GREASE-PENCIL LINE on the glass, level with the highest lamp'],
    stage: [
      '0 | cu:sil | sil: small-smile, warm, >mara',
      '1 | insert:glass | sil: draw-line-on-window, worry, >glass',
      '2 | cu:mara | mara: small-smile, warm, >sil',
      '3 | two:sil:mara | sil: hold-out-both-hands-palm-up, grief, >mara | two promises in two hands',
    ],
  }),

  scene('landings', 5, 'Three calls', 'South channel', '01:39', 'ferry', 'tension', [
    ['Sil', s => keepGoing(s) ? 'Good. Both hands on the wheel, then.' : 'That’s why I never let you steer at night.', 'sil'],
    ['Teo', 'Old baths calling. Footbridge is short of the hill. People are jumping.', 'teo'],
    ['Voss', 'The debt ship at Dock Nine is still full. Her tug’s gone.', 'spire'],
    ['Sil', s => s.flags.fleet ? 'Your little boats are behind the pier. They’ll follow our lamp.' : 'No one else out. Seventeen minutes, just us.', 'ferry'],
  ], [
    go('baths', 'Go to the old baths', 'baths', { hint: 'Patients trapped above the water.' }),
    go('bridge', 'Go to the broken footbridge', 'bridge', { hint: 'Four hundred people, no way up the hill.' }),
    go('nine', 'Go to the debt ship', 'nine', { hint: 'A hundred and six chained to the quay.' }),
  ], {
    writing: ['THREE BRASS TAGS rattle: BATHS, BRIDGE, DOCK 9'],
    stage: [
      '1 | insert:radio | teo: speak-from-pump-house, fear, >radio',
      '2 | insert:radio | voss: hold-microphone-in-tower, tired, >radio',
      '3 | two:sil:mara | mara: hand-over-three-tags, nervous, >tags | one boat, three tags: she takes one',
    ],
  }),

  scene('baths', 5, 'The floating ward', 'Old baths · infirmary', '01:45', 'ferry-baths', 'rain', [
    ['Sil', 'Listen. Someone’s singing scales.', 'sil'],
    ['Porter', 'Twelve beds in the lift, halfway down the wall. Can you get under us?'],
    ['Teo', 'We laid Mum out on that ward. I remember the floor moving.', 'teo'],
    ['Sil', 'Lift, roof or the floating ward. Which lot?', 'crossing'],
  ], [
    go('lift', 'Get under the stuck lift', 'lift', { hint: 'Twelve beds now. The roof and ward wait.' }),
    go('roof', 'Reach the people on the roof', 'roof', { hint: 'Children and patients. The lift waits.' }),
    go('ward', 'Tow the whole floating ward', 'ward', { hint: 'Everyone on it. The lift and roof wait.' }),
  ], { stage: [
    '1 | medium:porter | porter: sing-scale-to-make-patients-laugh, warm, >patients',
    '2 | cu:mara | mara: hold-radio-to-chest, grief, >ward',
    '3 | wide:baths | roof patients wave white sheets; the ward barge tugs its chain',
  ] }),

  scene('bridge', 5, 'Six yards of water', 'The boat bridge', '01:45', 'ferry-thread', 'tension', [
    ['Sil', 'Last two skiffs are gone. Four hundred people with nowhere to step.', 'sil'],
    ['Sil', 'We could put the boat in that hole. Walk them over to the hill.'],
    ['Mara', 'Or take them in at Customs. The parcel steps reach the water.'],
    ['Sil', s => s.flags.evacuated ? 'Or swing the whole bridge to the empty market.' : 'Or swing it to the market. Still full, mind.', 'market'],
  ], [
    go('gap', 'Put the boat in the gap', 'gap'),
    go('customs', 'Take them in through Customs', 'customs'),
    go('arcade', 'Swing the bridge to the market', 'arcade'),
  ], { stage: [
    'open | wide:bridge | four hundred people crowd the chain of skiffs',
    '1 | cu:sil | sil: mime-the-gap-with-both-hands, worry, >gap',
    '2 | insert:steps | mara: point-at-grille-steps, think, >steps',
    '3 | two:sil:mara | sil: squint-toward-market, worry, >market',
  ] }),

  scene('nine', 5, 'Room and board', 'Dock Nine · debt ship', '01:45', 'ferry-mercy', 'hush', [
    ['Sil', 'My dad did two winters on her. Oranges through the laundry hatch.', 'sil'],
    ['Woman', 'A hundred and six of us, working off rent on our own family’s lights.', 'vault'],
    ['Keeper', 'Let them walk and their families get the debt. Plus interest.'],
    ['Mara', 'Even if the ship goes down?', 'mara'],
    ['Keeper', 'In that case the account is closed.', 'ferry'],
  ], [
    go('account', 'Challenge the debts in person', 'account'),
    go('order', 'Get Voss to cancel the order', 'order'),
    go('hatch', 'Take Sil to the laundry hatch', 'hatch'),
  ], {
    writing: ['BOARD: DOCK NINE · PERSONS IN DEBT 106', 'WHITE GLOVES on every hand at the windows'],
    stage: [
      '0 | medium:sil | sil: hold-orange-shaped-hand, grief, >hatch',
      '1 | insert:window | hands in white polishing gloves press the glass',
      '2 | medium:keeper | keeper: tap-debt-book-with-pencil, neutral, >mara',
      '3 | two:keeper:mara | mara: put-hand-on-book, anger, >keeper',
    ],
  }),
];

const baths = [
  crisis('lift', 'The long note', 'Old baths · goods lift', '01:55', 'ferry-baths', 'machine', [
    ['Teo', 'I can lower the cage from here. It kills the lamps in my tunnel.', 'teo'],
    ['Mara', 'Then you’d have to feel your way out. Twenty flights.', 'pump'],
    ['Teo', s => trustsTeo(s) ? 'Tell me where to put my feet. Stay on the line.' : 'You’ve left me in the dark once tonight. Not on your word.'],
    ['Sil', 'Or boost me through that hatch. The narrow beds come out first.', 'sil'],
  ], [
    ...fork(trustsTeo,
      go('guide', 'Talk Teo down the dark stairs', 'count', { hold: { mode: 'taps', taps: 4 } }),
      go('plead', 'Ask Teo to trust you again', 'note')),
    go('floor', 'Boost Sil through the floor hatch', 'beds'),
  ], { stage: [
    'open | wide:lift | the porter holds his top note; the cage hangs on the wall',
    '0 | insert:radio | teo: hand-on-cable-brake, worry, >radio',
    '1 | cu:mara | mara: hold-radio, worry, >lift',
    '3 | two:sil:mara | sil: hold-hands-up-to-be-lifted, warm, >mara',
  ] }),

  end('count', 'Three hundred steps', 'Hill school · gymnasium', '05:11', 'dawn', 'warm', [
    ['Porter', 'Street’s under, hill held. He counted, and all twelve beds sang back.', 'ferry-landing'],
    ['Teo', 'Last flight’s sixteen steps, not fifteen. Got a bruise like a pear.', 'teo'],
    ['Teo', 'Budge up.'],
  ], {
    writing: ['CHALK on the gym wall: tally marks to 300'],
    stage: [
      'open | wide:gym | the city sleeps on gym mats',
      '0 | two:porter:mara | porter: count-on-fingers, warm, >mara',
      '2 | two:teo:mara | teo: climb-into-bed-beside-her, tired, >mara | first time in nine years',
    ],
  }),
  end('note', 'The porter’s song', 'Old baths · chimney', '06:08', 'grief', 'grief', [
    ['Teo', 'Street’s under, hill’s dry. Forty fitters down here. I’m taking them out.', 'teo'],
    ['Woman', 'Did you hear him singing? My husband, in the lift.'],
    ['Mara', 'This was his last note.', 'storm'],
    ['Woman', 'Here’s the rest of the song.'],
  ], {
    writing: ['EMPTY LIFT CAGE under brown water'],
    stage: [
      'open | insert:cage | the lift never moves; the surge drives the boat out; the singing stops',
      '1 | two:woman:mara | woman: hold-mara-by-arms, grief, >mara',
      '2 | cu:mara | mara: hum-one-note, grief, >woman',
      '3 | cu:woman | woman: sing-quietly, grief, >mara',
    ],
  }),
  end('beds', 'The width of a door', 'North landing', '04:24', 'ferry', 'grief', [
    ['Porter', 'Your street’s under. The hill stayed dry.', 'ferry-baths'],
    ['Porter', s => keepGoing(s)
      ? 'Seven beds through. The eighth jammed. She stayed to turn it.'
      : 'You turned for her. She’s safe. The seventh bed went over.', 'ferry-baths'],
    ['Porter', s => keepGoing(s)
      ? 'She showed you both palms. You kept going. Here’s her coat.'
      : 'She went back in the dinghy for it. Brought back an empty bed.', 'grief'],
    ['Mara', s => keepGoing(s) ? 'There’s a glove in the pocket. Little red birds.' : 'Come with me. We’ll tell the family together.'],
  ], {
    writing: ['SEVEN BEDS on the landing, the eighth place empty'],
    stage: [
      'open | insert:hatch | seven narrow beds come through; the eighth jams; Sil stays in the cage',
      '0 | medium:porter | porter: take-off-cap, grief, >mara',
      '1 | medium:porter | porter: count-beds, worry, >beds',
      '2 | two:porter:mara | porter: hand-over-coat-or-point-at-dinghy, grief, >mara',
      '3 | cu:mara | mara: find-glove-or-take-sils-hand, grief, >glove',
    ],
  }),

  crisis('roof', 'Two white flags', 'Old baths · tiled roof', '01:52', 'storm', 'tension', [
    ['Woman', 'Two roofs! Kids from the nursery this side. Patients that side!'],
    ['Sil', s => hasSeats(s) ? 'Deck’s clear and it’s still not enough. Little ones in the cabin?' : 'One lot. Just. Little ones in the cabin if we take theirs.', 'sil'],
    ['Mara', s => s.flags.fleet ? 'The volunteers can take the far side. Across the wash.' : 'There’s a harbour launch. I could signal her. No one at her wheel.', 'ferry'],
  ], [
    ...fork(s => s.flags.fleet,
      go('share', 'Send the volunteers across', 'tea'),
      go('signal', 'Signal the launch for the nursery', 'empty')),
    go('nursery', 'Take the nursery yourself', 'roll'),
  ], { stage: [
    'open | wide:roofs | a glass skylight well between two roofs; a sheet waves on each',
    '0 | two:woman:mara | woman: wave-sheet, fear, >mara',
    '1 | cu:sil | sil: hold-wheel-hard, worry, >mara',
    '2 | cu:mara | mara: raise-lamp-to-signal-or-point-at-boats, worry, >far-side',
  ] }),

  end('tea', 'The first contract', 'North landing · canteen', '05:40', 'dawn', 'dawn', [
    ['Woman', 'All but one boat came up. I swam in with her line round me.'],
    ['Woman', 'Your street’s a lake now. Hill’s dry as a biscuit.', 'ferry-landing'],
    ['Woman', 'I want a receipt for that boat, mind.', 'ferry-landing'],
    ['Sil', 'Sign for her. Put me down for the second.', 'sil'],
  ], {
    writing: ['BACK OF A MENU: FERRY CONTRACT, two roofs’ worth of signatures'],
    stage: [
      'open | wide:wash | little boats go over the wash one by one; one does not come up',
      '0 | medium:woman | woman: drop-coil-of-line, tired, >mara',
      '1 | medium:woman | woman: point-at-the-hill, tired, >mara',
      '3 | two:sil:mara | sil: sign-menu, warm, >mara',
    ],
  }),
  end('empty', 'A light left on', 'Harbour launch · downstream', '03:01', 'ferry', 'hush', [
    ['Woman', 'Street’s under. The launch crew got called up the dry hill.', 'ferry-landing'],
    ['Woman', 'Two cooks got one child out. Here are the ones we didn’t.', 'grief'],
    ['Mara', 'Read them again. I’m writing them on the glass.'],
  ], {
    writing: ['BRASS TAG on the launch switch: CREW CALLED TO HILL', 'NAMES in grease pencil covering the wheelhouse glass'],
    stage: [
      'open | insert:launch | a green lamp burning on an empty boat that never leaves the wall',
      '1 | medium:woman | woman: hand-mara-the-names, grief, >mara',
      '2 | cu:mara | mara: write-names-on-glass-leaving-one-patch, grief, >glass',
    ],
  }),
  end('roll', 'The names they answer to', 'Hill school · infant room', '07:30', 'dawn', 'hush', [
    ['Clerk', 'Your street’s under, the hill’s dry. Names, please. These labels are string.'],
    ['Sil', 'That’s Pip. Both in blue are Cricket. Don’t you know anybody?', 'sil'],
    ['Mara', 'Forty on the other roof. I watched it fold up.', 'storm'],
    ['Clerk', 'Here. You keep the book, then.'],
  ], {
    writing: ['FLOUR-SACK LABELS on children’s feet', 'REGISTER BOOK passed to Sil'],
    stage: [
      'open | wide:room | children play in flour sacks, warm feet sticking out',
      '1 | medium:sil | sil: point-at-children, warm, >children',
      '2 | cu:mara | mara: look-out-at-the-bare-roof, grief, >window',
      '3 | two:clerk:sil | clerk: give-book, tired, >sil',
    ],
  }),

  crisis('ward', 'The harbour chain', 'Old baths · basin', '01:56', 'gate', 'machine', [
    ['Sil', 'The winch on that chain takes a sealed light. Ours are all played.', 'sil'],
    ['Mara', s => s.flags.light === 'sealed' ? 'Mine isn’t. It’d lift the chain. Then nobody ever hears her.' : 'I’ve played Mum’s. Trickle left. A few links, if we’re lucky.', 'light'],
    ['Teo', 'Or cut the ward loose. Take who you can. The old hull might ride it.', 'teo'],
  ], [
    ...fork(s => s.flags.light === 'sealed',
      go('spend', 'Spend Mum’s light on the chain', 'orchard'),
      go('trickle', 'Try the last of Mum’s current', 'bell')),
    go('release', 'Cut the ward loose', 'island'),
  ], {
    writing: ['WINCH: FIT ONE SEALED LIGHT'],
    stage: [
      '0 | medium:sil | sil: slap-winch-housing, worry, >mara | the ward barge comes free in black mud; the chain still bars the basin',
      '1 | insert:lantern | mara: hold-mums-lantern-to-winch, grief, >winch',
      '2 | insert:radio | teo: grip-radio, worry, >radio',
    ],
  }),

  end('orchard', 'What a minute buys', 'Hill school · sick bay', '08:17', 'light', 'dawn', [
    ['Teo', 'I was going to ask if she sounded scared.', 'teo'],
    ['Teo', 'Street’s under, hill’s dry. Thirty-one patients sailed out in their beds.', 'ferry-landing'],
    ['Teo', 'I’ll make her shell a lamp for the clinic door. Fish oil. Nobody dies for it.'],
  ], {
    writing: ['CLINIC DOOR LAMP: brass, burning fish oil'],
    stage: [
      'open | insert:winch | the winch grinds for ninety seconds; the chain goes up',
      '0 | two:teo:mara | teo: take-empty-shell-from-her-hands, grief, >shell',
      '2 | insert:lamp | teo: hang-lamp-by-door, warm, >lamp',
    ],
  }),
  end('bell', 'An inch of chain', 'Old basin · east wall', '03:32', 'storm', 'grief', [
    ['Nurse', 'One link, and it stopped. Our street’s gone. The hill’s dry.'],
    ['Nurse', 'I rang this every time somebody came out of surgery alive.'],
    ['Mara', 'Then ring it. We’ll walk the wall till they answer.', 'grief'],
  ], {
    writing: ['A LITTLE HAND BELL in a nurse’s fist'],
    stage: [
      'open | wide:basin | the ward swings broadside into the chain; windows burst; five nurses fished out',
      '1 | medium:nurse | nurse: hold-up-little-bell, grief, >mara',
      '2 | two:nurse:mara | nurse: ring-and-listen, grief, >water ; mara: hold-lamp, grief, >water',
    ],
  }),
  end('island', 'Visiting hours', 'Old baths · upper floor', '10:00', 'dawn', 'warm', [
    ['Nurse', s => hasSeats(s) ? 'You filled every place the trees left. The worst went uphill.' : 'You took the four worst. The rest of us watched you go.'],
    ['Nurse', 'We’re crooked on two roofs. Street’s under, hill’s dry. Tea’s on.'],
    ['Sil', 'Shopping list. Bread, candles, a midwife, six hundred feet of stairs.', 'sil'],
  ], {
    writing: ['SHOPPING LIST on the back of a chart: BREAD, CANDLES, MIDWIFE, STAIRS'],
    stage: [
      'open | wide:roofs | the barge sits crooked across two roofs, chimney smoking',
      '1 | medium:nurse | nurse: pour-tea, warm, >window',
      '2 | two:sil:mara | sil: read-list, warm, >mara',
    ],
  }),
];

const bridge = [
  crisis('gap', 'All astern', 'The boat bridge · missing span', '01:56', 'ferry-thread', 'tension', [
    ['Sil', 'Current’s swinging us out. The back needs to be against that post.', 'sil'],
    ['Mara', 'Give me the throttle. I’ll put you close enough to loop it.', 'ferry-stern'],
    ['Sil', s => trustsSil(s) ? 'Once I’m over the rail, keep her pulling back. Whatever you hear.' : 'I know you. One yelp from me and you’ll ease off.'],
    ['Sil', 'Or pull the plugs. Sink my home in the gap. They walk on the roof.', 'ferry-stern'],
  ], [
    ...fork(trustsSil,
      go('astern', 'Hold the throttle for Sil', 'glove', { hold: { mode: 'keep', seconds: 3.5 } }),
      go('convince', 'Swear you’ll hold the throttle', 'following', { hold: { mode: 'keep', seconds: 3.5 } })),
    go('sink', 'Sink the boat in the gap', 'keel'),
  ], { stage: [
    'open | wide:bridge | the two broken ends grind against the boat; people begin to cross',
    '0 | cu:sil | sil: coil-line-over-shoulder, worry, >post',
    '1 | insert:throttle | mara: take-throttle, nervous, >sil',
    '2 | two:sil:mara | sil: grip-her-wrist, worry, >mara',
    '3 | insert:plugs | sil: rest-hand-on-bilge-plug, grief, >mara',
  ] }),

  end('glove', 'A hand on the post', 'The boat bridge · east post', '04:42', 'ferry-stern', 'warm', [
    ['Sil', 'Street’s gone, hill’s dry. You heard me yell and kept pulling.', 'sil'],
    ['Mara', 'Your sleeve’s frozen to the iron. I’ve nothing to cut you out with.', 'hands'],
    ['Sil', 'Then put your hand up here with mine.'],
  ], {
    writing: ['CHIPPED ICE on the post, a glove with little red birds'],
    stage: [
      'open | insert:throttle | she cries out once; mara’s hand shakes on the lever; feet cross above',
      '0 | medium:sil | sil: hang-from-post-laughing, warm, >mara',
      '2 | insert:hands | mara: lay-hand-over-hers, warm, >sil',
    ],
  }),
  end('following', 'The turn', 'South channel · mudflats', '05:06', 'storm', 'grief', [
    ['Mara', 'Our street’s under, and the hill’s dry. The hearing’s up there.'],
    ['Sil', 'No. You throw, I’ll hold. ... You missed, love.'],
    ['Mara', s => keepGoing(s) ? 'You made me promise. Then you turned round.' : 'I said I’d turn for you. You did it first.'],
    ['Sil', 'I know.', 'sil'],
  ], {
    writing: ['TWO FERRY PAPERS surrendered on the hearing table'],
    stage: [
      'open | wide:channel | under water the engine changes pitch; Sil is turning the boat; the bridge comes apart behind',
      '0 | cu:mara | mara: hold-the-papers, grief, >sil',
      '1 | cu:sil | sil: swing-the-wheel-hard, fear, >mara',
      '2 | two:sil:mara | sil: carry-mara-on-her-back, grief, >courthouse ; mara: cling, grief, >sil',
    ],
  }),
  end('keel', 'A permanent address', 'The boat bridge · number one', '06:45', 'dawn', 'hush', [
    ['Woman', 'Last one over. Your street’s gone, not the hill. Coin for your roof.'],
    ['Sil', 'That was the only place I ever wanted to live.', 'sil'],
    ['Mara', 'Planks and railings, then. Look at all these coins.'],
  ], {
    writing: ['LETTERBOX on the wheelhouse roof: S. ADER, NUMBER ONE'],
    stage: [
      'open | insert:galley | water climbs the galley stairs; a tea tin floats out',
      '0 | medium:woman | woman: kneel-and-lay-coin, warm, >roof',
      '1 | cu:sil | sil: watch-her-door-go-under, grief, >boat',
      '2 | two:sil:mara | mara: hold-handful-of-coins, warm, >sil',
    ],
  }),

  crisis('customs', 'Goods to declare', 'Customs · parcel steps', '01:53', 'vault', 'hush', [
    ['Clerk', 'Bring them through on the city’s bond. One name answers for losses.'],
    ['Mara', s => s.flags.key ? 'I’ve got the director’s key. Put the city’s name down.' : 'No key. Just my own stamp. Little brass M.', 'mara'],
    ['Sil', 'Or bow first through the packing-hall glass. She’ll never come out.', 'ferry'],
  ], [
    ...fork(s => s.flags.key,
      go('city', 'Put the bond on the city', 'surety'),
      go('mine', 'Sign for the crowd yourself', 'installments')),
    go('glass', 'Ram the packing-hall glass', 'cargo'),
  ], {
    writing: ['REGISTER: BOND SIGNATORY ______'],
    stage: [
      '0 | medium:clerk | clerk: turn-register-toward-her, neutral, >mara',
      '1 | insert:key | mara: press-key-or-stamp-into-palm, nervous, >register',
      '2 | two:sil:mara | sil: point-at-the-hall-glass, worry, >glass',
    ],
  }),

  end('surety', 'On the city’s account', 'Customs · store', '06:17', 'vault', 'dawn', [
    ['Voss', 'Your street’s under. The hill took everyone in.', 'ines'],
    ['Voss', 'Someone’s taken a grand piano.', 'ines'],
    ['Mara', 'I know. It’s holding the public stair open.'],
  ], {
    writing: ['RECEIPT a yard long wound round the clerk’s arm', 'SIGN: PUBLIC STAIR'],
    stage: [
      'open | insert:register | the clerk tears a strip of paper so long he winds it round his arm',
      '0 | medium:voss | voss: watch-the-water, tired, >stair',
      '1 | medium:voss | voss: watch-blankets-boots-and-pear-jars-go-up, warm, >stair',
      '2 | two:voss:mara | mara: lean-on-piano, warm, >voss',
    ],
  }),
  end('installments', 'Paid off by the year', 'Dock Nine · office', '07:05', 'light', 'grief', [
    ['Clerk', 'Street’s under, all up the dry hill. Twenty-six years at the tables.'],
    ['Sil', 'Got your bunk by the water. There’s a hatch there.', 'sil'],
    ['Woman', 'One orange and coins, every Friday. Your name on the envelope.'],
  ], {
    writing: ['ENVELOPE with four hundred hands’ worth of signatures: MARA'],
    stage: [
      'open | insert:sheet | mara: press-brass-stamp-on-clean-sheet, tired, >sheet',
      '1 | medium:sil | sil: show-her-the-hatch, grief, >mara',
      '2 | insert:hatch | a hand passes an orange and envelope through',
    ],
  }),
  end('cargo', 'Undeliverable', 'Customs · packing hall', '04:49', 'gate', 'machine', [
    ['Mara', 'Lights! Hundreds, out of the export chests. I’m reading the labels.'],
    ['Old man', 'Our street drowned, the hill didn’t. They’re coming down for their dead.'],
    ['Sil', 'You got any more room in that bag of yours?', 'sil'],
  ], {
    writing: ['TEA CHESTS stencilled EXPORT, lanterns spilling out'],
    stage: [
      'open | wide:hall | the boat crashes through the glass; people pour over her bow; the water lifts chest lids',
      '0 | cu:mara | mara: read-labels-into-loudspeaker, anger, >lights',
      '2 | two:sil:mara | sil: hold-up-two-lanterns, warm, >mara',
    ],
  }),

  crisis('arcade', 'The turntable', 'Night market · freight slip', '01:58', 'market', 'tension', [
    ['Mara', 'Straight through the arcade. The railway’s at the top.'],
    ['Sil', s => s.flags.evacuated ? 'Good thing you cleared it. Clear to the clock. Let them run.' : 'Traders are coming out this way with barrows. They’ll meet head on.', 'sil'],
    ['Watchman', 'Or the fish crane. Hook, net and a pedal. Ten a time.', 'gate'],
  ], [
    ...fork(s => s.flags.evacuated,
      go('run', 'Open the way through the arcade', 'clock'),
      go('divide', 'Split the crowd into two lanes', 'carts')),
    go('net', 'Work the fish crane, ten a time', 'catch'),
  ], { stage: [
    'open | wide:slip | the bridge swings; a hundred knees bend together as the first skiff touches',
    '0 | cu:mara | mara: point-through-arcade, worry, >arcade',
    '1 | two:sil:mara | sil: look-down-aisle, worry, >aisle',
    '2 | insert:crane | watchman: set-foot-on-pedal, nervous, >net',
  ] }),

  end('clock', 'An early train', 'Market viaduct', '03:16', 'dawn', 'dawn', [
    ['Sil', 'Ever ridden out past the orchards?', 'sil'],
    ['Mara', 'I’ve never ridden out past anything.'],
    ['Watchman', 'Street’s under, hill’s full. Milk train’s waiting. Come on.', 'market'],
  ], {
    writing: ['DEPARTURE BOARD: INLAND, FIRST TRAIN'],
    stage: [
      'open | wide:arcade | people run the empty arcade; pigeons clap up under the iron roof; the last skiff tears loose',
      '0 | two:sil:mara | sil: hold-train-door, warm, >mara',
      '2 | medium:watchman | watchman: wave-them-aboard, warm, >train',
    ],
  }),
  end('carts', 'The price of a barrow', 'Night market · arcade', '05:59', 'market', 'grief', [
    ['Watchman', 'They kept to the chalk line. Till the first barrow turned across.'],
    ['Sil', 'Street’s under. Nine went up the dry hill on barrows, faces covered.', 'grief'],
    ['Mara', 'Then we shut this market one morning every winter. For them.'],
  ], {
    writing: ['NINE WHITE LINES painted down the aisle'],
    stage: [
      'open | wide:aisle | the roof lifts off its posts; two crowds pressed together, a clock ticking',
      '0 | medium:watchman | watchman: kneel-by-chalk-line, grief, >line',
      '1 | medium:sil | sil: push-covered-barrow, grief, >mara',
    ],
  }),
  end('catch', 'Ten at a time', 'Market viaduct · railhead', '04:23', 'gate', 'warm', [
    ['Watchman', 'Eighth lift the pedal jammed. They hauled by hand, kids overhead.'],
    ['Sil', s => s.flags.fleet ? 'Little boats found the last three sat in a bathtub.' : 'Bridge broke before we were done. Trawled till light for the rest.', 'ferry'],
    ['Sil', 'Street’s under, hill’s dry. We’ll need this thing again tomorrow.', 'sil'],
  ], {
    writing: ['NET on the crane, patched; sign: LIFT, NO CHARGE'],
    stage: [
      'open | wide:crane | ten swing up, shoes through the mesh, spilling onto the platform',
      '0 | medium:watchman | watchman: show-rope-burns, warm, >mara',
      '2 | two:sil:mara | mara: mend-net, warm, >net',
    ],
  }),
];

const mercy = [
  crisis('account', 'The first entry', 'Debt ship · counting room', '01:53', 'vault', 'hush', [
    ['Keeper', 'There’s an old clause. Losses caused by city order come off.'],
    ['Mara', s => s.flags.ledger ? 'Mum’s red notebook. The order, in her own hand.' : 'I’ve nothing on paper. Would you sign for what you saw?', 'light'],
    ['Sil', 'Or he takes my boat at book value. Buys out the smallest debts.', 'sil'],
    ['Keeper', 'Sixty-three. You can check the addition.'],
  ], [
    ...fork(s => s.flags.ledger,
      go('proof', 'Lay Mum’s notebook on the desk', 'margin'),
      go('witness', 'Ask the keeper to sign as witness', 'stay')),
    go('sell', 'Buy sixty-three free with the boat', 'deed'),
  ], {
    writing: ['FIRST ENTRY in the debt book: LIGHTS OF THE DROWNED, the night Mum died'],
    stage: [
      'open | insert:book | keeper: open-book-to-first-page, neutral, >mara',
      '1 | insert:notebook | mara: lay-notebook-or-empty-hands-on-desk, anger, >keeper',
      '2 | two:sil:mara | sil: put-boat-key-on-desk, grief, >mara | notebook, pen or key: what goes on the desk',
    ],
  }),

  end('margin', 'A line in red', 'Debt ship · gangway', '04:34', 'light', 'warm', [
    ['Keeper', 'Countersigned by the city. That’s her mark. One line through the lot.'],
    ['Teo', 'Street’s gone, hill’s dry. Did you see what she wrote in the margin?', 'teo'],
    ['Mara', 'Our shoe sizes. One foot much bigger than the other.', 'ferry-mercy'],
    ['Teo', 'Make them print that bit too.'],
  ], {
    writing: ['NOTEBOOK MARGIN: TEO 3, MARA 1, two little traced feet'],
    stage: [
      'open | wide:gangway | a hundred and six white gloves on the rail wave to families',
      '0 | insert:pencil | keeper: draw-red-line-through-column, neutral, >book',
      '1 | two:teo:mara | teo: point-at-margin, grief, >notebook',
    ],
  }),
  end('stay', 'Until morning', 'Dock Nine · pay window', '06:01', 'dawn', 'hush', [
    ['Keeper', 'Street’s under, hill’s dry. You have until six. That’s my name.', 'ferry-landing'],
    ['Sil', 'At six their families stop paying. Every one of them.', 'sil'],
    ['Mara', 'I’ll go first. Take my glove.', 'vault'],
  ], {
    writing: ['ROW OF WHITE GLOVES hung on the rail by the pay window'],
    stage: [
      'open | insert:gangway | keeper: lower-gangway, worry, >quay',
      '1 | medium:sil | sil: hang-glove-on-rail, warm, >mara',
      '2 | two:sil:mara | mara: hang-own-glove, warm, >window | nobody behind the glass to take money',
    ],
  }),
  end('deed', 'Sixty-three fares', 'Dock Nine · ferry berth', '05:55', 'grief', 'grief', [
    ['Woman', 'Your street’s under. The hill’s dry.', 'ferry-mercy'],
    ['Woman', 'He was short by a stamp. There’s twenty of us on the keel.', 'ferry-mercy'],
    ['Sil', 'Put him ashore with the rest. Quick, before he misses his boat.', 'sil'],
    ['Mara', 'You stole your own boat.'],
    ['Sil', 'Under a new name, for good. Get on.'],
  ], {
    writing: ['NOTICE: STOLEN, FERRY QUINCE'],
    stage: [
      'open | wide:hull | the ship rolls against the quay; twenty reach the upturned keel',
      '0 | medium:woman | woman: point-at-the-street, grief, >mara',
      '1 | medium:woman | woman: count-heads, fear, >water',
      '2 | medium:sil | sil: throw-line-grinning, warm, >mara',
      '3 | two:sil:mara | mara: catch-line, warm, >sil',
    ],
  }),

  crisis('order', 'All stations', 'Debt ship · radio room', '01:55', 'radio', 'tension', [
    ['Voss', 'The mooring order has my seal. Revoke it here and every ship goes.', 'ines'],
    ['Mara', 'How many ships?'],
    ['Voss', s => trustsInes(s) ? 'Eleven. I can live with that. You’ll answer for me after.' : 'Eleven. I can’t put eleven ships on your conscience.'],
    ['Sil', 'Or borrow her call sign. Free just this one. Your voice on tape.', 'sil'],
  ], [
    ...fork(trustsInes,
      go('seal', 'Stand surety for Voss on air', 'eleven'),
      go('demand', 'Demand she free all eleven', 'spoon', { hint: 'Push her too hard and she may hang up.' })),
    go('impostor', 'Fake her clearance for this ship', 'forgery'),
  ], {
    writing: ['TALK SWITCH wedged down with a teaspoon'],
    stage: [
      'open | insert:spoon | operator: wedge-switch-with-teaspoon, nervous, >mara',
      '0 | insert:radio | voss: hold-microphone, worry, >mara',
      '3 | two:sil:mara | sil: offer-handset, worry, >mara',
    ],
  }),

  end('eleven', 'The white fleet', 'Off the city', '07:16', 'dawn', 'dawn', [
    ['Mara', 'Our street’s under. The hill’s dry. Listen to her now.'],
    ['Voss', 'I release you from your moorings. I release you from your debts.', 'ines'],
    ['Voss', 'I wish I’d known, the first time, how little breath it takes.'],
    ['Mara', 'They’re calling Mum’s name. Stand up with me.'],
  ], {
    writing: ['ELEVEN SHIPS ringing off; crowd holding white gloves'],
    stage: [
      'open | wide:harbour | ship after ship rings off; decks heavy with survivors',
      '0 | cu:mara | mara: listen, grief, >voss',
      '1 | medium:voss | voss: speak-into-microphone, grief, >mara',
      '3 | two:voss:mara | voss: stand, grief, >mara ; mara: stand, grief, >voss | at two tables, both rise',
    ],
  }),
  end('spoon', 'Dead air', 'Debt ship · boat deck', '03:20', 'storm', 'grief', [
    ['Sil', 'She cut the line. I heard the spoon drop.', 'ferry-mercy'],
    ['Sil', 'Our street went under at two. The hill’s dry.', 'grief'],
    ['Keeper', 'Gangway was locked. The ship’s gone through the pay office window.', 'vault'],
    ['Sil', 'Nobody from below made the stairs. Nobody.', 'grief'],
  ], {
    writing: ['NEWSPAPER: DIRECTOR RESIGNS BY RADIO', 'the ship’s bow through a third-floor window'],
    stage: [
      'open | insert:spoon | the teaspoon drops; the carrier is cut',
      '1 | cu:sil | sil: look-down, grief, >water',
      '2 | wide:wreck | the surge carries the ship clean over the quay into the office',
      '3 | cu:sil | sil: close-eyes, grief, >radio | every night for a month someone opens the channel to the sea',
    ],
  }),
  end('forgery', 'In another woman’s voice', 'Debt ship · open channel', '05:32', 'spire', 'hush', [
    ['Mara', 'Our street’s under. The hill’s dry. Now Dock Nine.'],
    ['Mara', 'Director Voss to Dock Nine. You’re clear to go. Accounts settled.'],
    ['Keeper', 'Yes, ma’am. Yes, Director.', 'ferry-mercy'],
    ['Voss', 'You flatten your vowels when you’re frightened. I do it too.', 'ines'],
  ], {
    writing: ['RECORDING TAPE labelled RELEASE, copied at every port', 'WANTED: M. VENN, IMPERSONATION'],
    stage: [
      'open | insert:radio | mara: give-call-sign-twice, nervous, >radio',
      '0 | cu:mara | mara: take-the-handset, nervous, >radio',
      '2 | medium:keeper | keeper: salute-empty-chair, worry, >none',
      '3 | two:voss:mara | voss: almost-smile, warm, >mara ; mara: pick-up-bag, grief, >door | she never goes back',
    ],
  }),

  crisis('hatch', 'The orange hatch', 'Debt ship · waterline', '01:56', 'ferry-mercy', 'storm', [
    ['Sil', 'Under the pier there’s a stair up the hill. Too shallow for us.', 'sil'],
    ['Mara', s => hasRaft(s) ? 'Our tubs will fit. Run a line, they pull themselves over.' : 'We lost the tubs. I swim a line across, they follow it.'],
    ['Sil', 'Or cut the ship loose. The tide swings her into the pier. Ends Dock Nine.', 'gate'],
  ], [
    ...fork(hasRaft,
      go('raft', 'Float the trees in through the hatch', 'roots'),
      go('swim', 'Swim the first line across', 'current')),
    go('swing', 'Let the ship take the pier', 'breach'),
  ], { stage: [
    'open | insert:hatch | white gloves pass wet linen up from below',
    '0 | medium:sil | sil: hold-lamp-under-pier, worry, >stair',
    '1 | cu:mara | mara: tie-line-to-tub-or-round-own-waist, fear, >stair',
    '2 | two:sil:mara | sil: hand-on-mooring-pin, worry, >mara',
  ] }),

  end('roots', 'An orchard on the hill', 'Upper steps · old pier', '07:21', 'dawn', 'warm', [
    ['Woman', 'Your street’s drowned, so eight trees go on our hill? Who pays?', 'ferry-orchard'],
    ['Sil', s => trustsSil(s) ? 'I found a room big enough for two. Two rooms if you’d rather.' : 'I found a place up here. I think I want a door of my own.', 'sil'],
    ['Mara', s => trustsSil(s) ? 'Just the one. A window on the trees.' : 'I’ll leave your letters in the box, then.'],
  ], {
    writing: ['EIGHT TREES planted on a lawn; sign: KEEP OFF THE GRASS, knocked over'],
    stage: [
      'open | insert:line | three at a time lie flat on tubs under branches; the ship sinks with the book on the desk',
      '0 | medium:woman | woman: dig-with-shovel, warm, >mara',
      '1 | two:sil:mara | sil: hold-out-key, warm, >mara',
    ],
  }),
  end('current', 'The distance across', 'Under the pier', '04:07', 'storm', 'grief', [
    ['Woman', 'She followed your line. I cried halfway and kept going.', 'ferry-mercy'],
    ['Sil', s => hasSeats(s) ? 'Twenty more out of the water. One for every tree we tipped.' : 'Six over the rail. Then you, on my own door.', 'ferry'],
    ['Mara', s => hasSeats(s) ? 'Twenty-two of a hundred and six.' : 'Eight of a hundred and six.', 'ferry-mercy'],
    ['Woman', 'Street’s gone. We’ll open baths up on the dry hill. No names.', 'dawn'],
  ], {
    writing: ['SIGN: BATHS, NO NAME NEEDED'],
    stage: [
      'open | wide:pier | the pier lamps die; the line jerks free; the sea comes through her hands',
      '1 | medium:sil | sil: haul-woman-onto-door, fear, >water',
      '2 | cu:mara | mara: look-at-raw-hands, grief, >hands',
    ],
  }),
  end('breach', 'The inland harbour', 'Dock Nine · new inlet', '09:12', 'gate', 'dawn', [
    ['Keeper', 'My book’s coming apart. Let them walk, then.', 'ferry-landing'],
    ['Sil', 'Dad said you’d have to take the place down round their ears.', 'sil'],
    ['Sil', 'Street’s under, hill’s dry, and no ship docks here again.'],
    ['Mara', 'Who’s your next fare, then?'],
  ], {
    writing: ['A BOARD on a cart: REMOVALS, NEW HARBOUR 30 MILES'],
    stage: [
      'open | wide:dock | the ship swings through the pier like a finger through icing; the stone stair falls across her deck',
      '0 | medium:keeper | keeper: clutch-falling-book, tired, >people',
      '2 | two:sil:mara | sil: coil-line, tired, >mara | a family’s furniture waits on the quay',
    ],
  }),
];

export const ferry = [...castOff, ...baths, ...bridge, ...mercy];
