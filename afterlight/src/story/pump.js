import { archiveBeat, archiveFrame } from './archive.js';

// The pump house, with Teo. The two edges of a wager are mutually exclusive. They
// share their button text so the moment of decision never spoils the result.
const id = slug => 'pump-' + slug
const action = (slug, label, options = {}) => ({ id: slug, label, to: id(slug), ...options })
const wager = (yes, no, label, test, hint, extra) => [
  action(yes, label, { hint, when: test, ...extra }),
  action(no, label, { hint, when: s => !test(s), ...extra }),
]
const scene = (slug, title, time, place, art, mood, lines, choices, opts = {}) => ({
  id: id(slug), title, chapter: time < '01:52' ? 5 : 6, time, place, art, mood, lines, choices, ...opts,
})
const end = (slug, title, time, place, art, mood, lines, opts = {}) => ({
  id: id(slug), title, time, place, art, mood, lines, chapter: 7, ending: true, choices: [], ...opts,
})

const station = 'Pump house · sea gate'
const store = 'Lantern vault'
const hill = 'Garden reservoir'
const drum = 'Old tide house'
const sealed = s => s.flags.light === 'sealed'
const teoWill = s => s.bonds.teo >= 1
const silWill = s => s.bonds.sil >= 1
const inesWill = s => s.bonds.ines >= 1
const plan = [
  action('draw', 'Burn the vault lanterns for power', { hint: 'Thousands of last memories, gone.' }),
  action('garden', 'Open the hill’s flood pipe', { hint: 'Send the water into the garden on the hill.' }),
  action('wheel', 'Turn the old tide wheel', { hint: 'Let the sea drive the pump. Someone has to go in.' }),
]

const arrival = [
  scene('entry', 'Side by side', '01:33', station, 'pump', 'machine', [
    ['Teo', 'One start. If you’re telling me what to do, stand where I stand.', 'teo'],
    ['Teo', s => archiveBeat('pump-entry', s), s => archiveFrame('pump-entry', s)],
    ['Teo', s => sealed(s) ? 'Can I hold her? I won’t break the seal.' : 'You got to see her. Can I at least hold her lantern?', 'teo'],
  ], [
    action('hands', 'Put the lantern in his hands', { bond: { teo: 1 }, set: { teoCarries: true }, hint: 'Share her. He will trust you more.' }),
    action('strap', 'Keep it buttoned in your coat', { bond: { teo: -1 }, set: { teoCarries: false }, hint: 'Keep her safe. He will feel shut out.' }),
  ], { stage: [
    'open | medium:teo | teo: hang-mug-on-gauge, nervous, >gauge | tea spills each time the needle jumps',
    '1 | wide:gate | teo: hold-gate-open-with-boot, tired, >stairs',
    '2 | two:teo:mara | teo: wipe-hands-on-collar-then-hold-them-out, grief, >coat ; mara: hand-on-buttons, worry, >teo | two things: his hands, her coat',
  ] }),

  scene('hands', 'Two letters', '01:35', station, 'pump-brass', 'hush', [
    ['Teo', 'Your M. My T. We scratched it on every bit of brass she brought home.'],
    ['Mara', 'I thought it would stop her taking things back to work.', 'mara'],
    ['Teo', 'God, you were an optimist.', 'teo'],
  ], [action('ways', 'Take his place at the controls')], {
    writing: ['BRASS FOOT OF THE LANTERN: a crooked M and T scratched in'],
    stage: [
      '0 | insert:lantern | teo: turn-lantern-foot-to-light, warm, >lantern | player holds: turn the foot until the M and T catch the light',
      '1 | cu:mara | mara: touch-scratch, warm, >lantern',
      '2 | two:teo:mara | teo: clip-lantern-to-belt, warm, >mara | the water line outside has climbed a floor',
    ],
  }),

  scene('strap', 'Held close', '01:35', station, 'mara', 'hush', [
    ['Mara', 'If anything happens to her, they can come for my flat.'],
    ['Teo', 'You know what she’d call you, saying that?', 'teo'],
    ['Mara', 'Employed.'],
  ], [action('ways', 'Share the last of his tea')], { stage: [
    '0 | cu:mara | mara: hold-coat-closed, anger, >teo',
    '1 | cu:teo | teo: half-smile-one-corner, warm, >mara',
    '2 | two:teo:mara | teo: set-mug-between-them-handle-toward-her, warm, >mug ; mara: take-mug, tired, >teo',
  ] }),

  scene('ways', 'Three ways to move water', '01:36', station, 'pump-control', 'tension', [
    ['Teo', 'Burn the vault and the pumps will keep up. Those are people’s last lights.'],
    ['Mara', 'Or open the flood pipe. Give the sea a nice garden to sit in.', 'mara'],
    ['Teo', 'People live up there now. Or there’s Mum’s wheel.'],
    ['Teo', 'She drove the little pump off the tide. Catch it right, lift half the bay.'],
    ['Voss', 'Pick one. I can hold pressure for only one.'],
  ], plan, {
    writing: ['THREE VALVES: VAULT, GARDEN, a wheel drawn in red pencil'],
    stage: [
      '0 | insert:dial-vault | teo: tap-first-valve, worry, >mara | player looks: at the valve dials',
      '1 | insert:dial-garden | mara: hand-on-second-valve, anger, >teo',
      '2 | cu:teo | teo: point-out-window-at-hill-lights, worry, >window',
      '3 | insert:dial-wheel | teo: rub-steam-off-glass-red-wheel, warm, >dial | player looks: at the wheel dial',
      '4 | wide:station | voss: stand-at-pressure-valves, tired, >mara | three valves, one pair of hands',
    ],
  }),
]

const draw = [
  scene('draw', 'Whose lights', '01:39', store, 'vault', 'machine', [
    ['Teo', 'Six thousand for a full start. The machine takes the nearest ones first.', 'teo'],
    ['Mara', 'The nearest are all ours. The hill’s are at the back.', 'mara'],
    ['Teo', 'We can ring every stairwell and ask. Or let the sorting drum draw lots.'],
    ['Woman', 'You’re not burning my husband. I’ve paid his rent since Easter.'],
  ], [
    action('names', 'Ask the families to give one'),
    action('lot', 'Draw lots from every house'),
    action('hooks', 'Hear the woman at the gate'),
  ], {
    writing: ['SHELVES: names from our street in front; the hill behind green glass'],
    stage: [
      'open | crane:vault | a mile of small lights comes on row by row',
      '0 | two:teo:mara | teo: roll-back-door, worry, >lanterns',
      '1 | cu:mara | mara: walk-along-front-shelf, grief, >tags',
      '2 | insert:sorter | teo: tap-telephone-then-sorter-crank, think, >mara',
      '3 | ots:woman | woman: rattle-empty-brass-hooks-through-mesh, anger, >mara',
    ],
  }),

  scene('names', 'The ones who say yes', '01:45', store, 'spire', 'warm', [
    ['Mara', 'If you want to give a light, lift your phone and leave it off.', 'mara'],
    ['Teo', 'Six thousand and twelve. Wait. Someone put theirs back.', 'teo'],
    ['Mara', 'Then take them off the list.'],
    ['Teo', 'Every one of these is down by the docks. Not one from the hill.', 'vault'],
  ], [
    action('pilot', 'Connect the willing houses'),
    action('lot', 'Make the hill take its chances too', { hint: 'Cancel the gifts. Draw lots from every house.' }),
  ], {
    writing: ['STREET BOARD: green dots light stair by stair, all by the docks'],
    stage: [
      '0 | cu:mara | mara: speak-into-microphone, worry, >board',
      '1 | insert:board | teo: count-dots-with-finger, warm, >board | a flight of stairs brightens; then one dot goes dark',
      '2 | cu:mara | mara: strike-the-name, grief, >board',
      '3 | two:teo:mara | teo: kiss-fingertips-and-touch-the-dark-square, grief, >board',
    ],
  }),

  scene('lot', 'Tickets', '01:46', store, 'vault', 'tension', [
    ['Teo', 'I used to rig this sorter. A shilling and your husband came out last.'],
    ['Mara', 'What did you spend it on?', 'mara'],
    ['Teo', 'Lunch. Mostly.'],
    ['Teo', 'I want you here when I take the weights off.', 'teo'],
  ], [action('lottery', 'Stand and watch him do it')], { stage: [
    '0 | cu:teo | teo: open-fist-on-little-lead-weights, nervous, >weights',
    '1 | cu:mara | mara: raise-eyebrow, warm, >teo',
    '2 | cu:teo | teo: shrug, warm, >mara',
    '3 | insert:hands | teo: unscrew-first-weight, worry, >mara ; mara: hold-his-wrist-steady, warm, >drum',
  ] }),

  scene('hooks', 'The fish woman', '01:45', store, 'gate', 'rain', [
    ['Fishwife', 'Seven lights. The men off the salt boat. Paid up on Friday.'],
    ['Teo', 'They told you those were out for cleaning, didn’t they?', 'teo'],
    ['Fishwife', 'They were very civil about it.'],
    ['Teo', 'Keep her talking. I know where they are.', 'vault'],
  ], [action('lift', 'Go after him down the gallery')], {
    writing: ['TAGS ON SEVEN HOOKS: seven names, one boat'],
    stage: [
      '0 | medium:woman | woman: hold-up-seven-brass-hooks, tired, >mara',
      '1 | cu:teo | teo: look-away, worry, >shelves',
      '2 | cu:woman | woman: fold-hands, grief, >mara',
      '3 | wide:gallery | teo: climb-into-rack-lift, nervous, >mara | the chain pulls tight before she can follow',
    ],
  }),

  scene('pilot', 'One more light', '01:58', 'Starter room', 'light', 'tension', [
    ['Teo', 'Six thousand in. Needs one more to fire. One nobody’s played.'],
    ['Mara', 'There’s one in lost property. A child’s laundry mark. Nobody to ask.'],
    ['Mara', s => sealed(s) ? 'Or Mum’s. We never opened her.' : 'Mum’s only trickles now. I could wind the starter by hand.', 'mara'],
    ['Teo', s => sealed(s) ? 'I wanted to know what happened. But I won’t stop you.' : 'Then you’re standing inside it when it goes.', 'teo'],
  ], [
    ...wager('ninety', 'palm', 'Put Mum’s lantern in the cup', sealed, 'Supply any missing power by hand.'),
    action('mark', 'Use the unclaimed light'),
  ], {
    writing: ['CUP: empty, one brass socket', 'TAG: LOST PROPERTY, a child’s laundry mark'],
    stage: [
      '0 | insert:cup | teo: point-at-empty-cup, worry, >cup',
      '1 | insert:drawer | mara: lift-small-lantern-from-drawer, grief, >tag',
      '2 | two:teo:mara | mara: step-back-from-bench, nervous, >teo | Mum’s lantern stands on the bench between them, beside the child’s light; neither holds it',
      '3 | cu:teo | teo: step-back-from-cup, grief, >mara',
    ],
  }),

  scene('lottery', 'Lots from every house', '01:58', 'Sorting floor', 'pump', 'machine', [
    ['Teo', 'Drum runs true. The hill doors only open for the director.'],
    ['Voss', 'A fair draw is an order against the hill. They’ll know whose key.', 'ines'],
    ['Teo', s => s.flags.key ? 'You’ve got her key. Let it take her share too?' : 'No key. I could jam the doors with lead. It might catch fire.'],
    ['Voss', 'Or burn our street’s shelf alone. It’s the quickest.', 'vault'],
  ], [
    ...wager('lots', 'jam', 'Force a draw from the whole city', s => s.flags.key, 'Use her key, or Teo’s lead weights.'),
    action('street', 'Burn our street’s lights alone'),
  ], {
    writing: ['GREEN DOORS: HILL — DIRECTOR ONLY'],
    stage: [
      '0 | wide:floor | teo: slap-green-door, anger, >door',
      '1 | cu:voss | voss: look-at-key-round-maras-neck-or-own-belt, worry, >key',
      '2 | insert:key | teo: hold-up-lead-wedge-or-nod-at-key, nervous, >mara',
      '3 | insert:trays | lamps slide forward in their trays',
    ],
  }),

  scene('lift', 'The rack lift', '01:55', 'Rack lift', 'pump-lift', 'storm', [
    ['Teo', 'Still here! I’ve got all seven!'],
    ['Mara', 'Drop through the hatch. I can see the ledge from here.', 'mara'],
    ['Teo', s => teoWill(s) ? 'I can’t see it. But if you can, I’ll jump. Count me in, Mar.' : 'I can’t see it. Take your word for it? I can’t. Get me out.'],
    ['Fishwife', 'Pull the lever, love. Never mind your pumps.'],
  ], [
    ...wager('ledge', 'seven', 'Tell him to jump blind', teoWill, 'The pumps keep running.'),
    action('stew', 'Stop the pump and haul him out'),
  ], {
    writing: ['LEVER: STOPS PUMP AND LIFT'],
    stage: [
      'open | low:lift | the chain slips; the cage drops; seven notes as lanterns hit the floor',
      '0 | cu:teo | teo: clutch-seven-lanterns-under-shirt, fear, >up',
      '1 | ots:mara | mara: point-down-at-hatch, fear, >teo',
      '2 | cu:teo | teo: grip-mesh-knuckles-white, fear, >mara',
      '3 | insert:lever | mara: hand-on-lever, fear, >teo | jump or lever; the furnace mouth draws the cage closer',
    ],
  }),
]

const garden = [
  scene('garden', 'The garden on the hill', '01:39', hill, 'gate', 'rain', [
    ['Voss', 'There’s a roof over that garden now. We put beds under it.', 'pump-garden'],
    ['Mara', 'You put people in a flood tank?'],
    ['Voss', 'I got them through the winter.'],
    ['Teo', 'Drain it by the fish market, or swing the floating bridge out.', 'teo'],
  ], [
    action('sleepers', 'Get the sleepers out of the garden'),
    action('arcade', 'Check the drain through the market'),
    action('span', 'Swing the floating bridge aside'),
  ], {
    writing: ['SIGN: WINTER SHELTER, 109 BEDS'],
    stage: [
      '0 | insert:valve | the needle climbs; through the listening tube the hill’s stone lions spit water',
      '1 | cu:mara | mara: hold-listening-tube, anger, >voss',
      '2 | cu:voss | voss: close-eyes, tired, >tube',
      '3 | two:teo:voss | teo: trace-two-pipes-on-the-map, worry, >map',
    ],
  }),

  scene('sleepers', 'The night porter', '01:45', 'Palm house', 'pump-garden', 'hush', [
    ['Porter', 'They took our stairs out. We go up in the cage. I need all three.'],
    ['Voss', 'I can run them on emergency power. It darkens the hospital laundry.', 'ines'],
    ['Mara', 'And the council sees who did it.'],
    ['Voss', 'I’ve had nine years to think about what they see.'],
  ], [action('cage', 'Ask the porter to count the beds')], { stage: [
    '0 | medium:porter | porter: whisper-into-phone-over-sleeping-children, worry, >phone',
    '1 | cu:voss | voss: hand-on-red-switch, worry, >mara',
    '2 | cu:mara | mara: wait, worry, >voss',
    '3 | cu:voss | voss: flip-switch-guard-up, tired, >switch | through the tube, a broom handle taps rising water',
  ] }),

  scene('arcade', 'The fish stairs', '01:44', 'Market drain', 'market', 'tension', [
    ['Teo', 'See the tin fish over the door? Dad said it swam, just very slowly.', 'teo'],
    ['Mara', 'He used to tell you that.'],
    ['Teo', 'Out past the docks. Or through the burial steps. Half our family’s up there.'],
    ['Sil', 'Or send me to the bridge. There’s still time.', 'sil'],
  ], [
    action('terraces', 'Check the drain through the market'),
    action('span', 'Send Sil to the floating bridge', { hint: 'Close the market drain. Flood the reeds instead.' }),
  ], {
    writing: ['ARROWS: DOCKS / BURIAL STEPS'],
    stage: [
      '0 | insert:screen | teo: point-at-tin-fish-on-inspection-screen, warm, >screen',
      '1 | cu:mara | mara: smile-without-looking, warm, >screen',
      '2 | insert:screen | teo: finger-splits-two-routes, worry, >mara',
      '3 | insert:radio | sil: throw-off-mooring, worry, >bridge',
    ],
  }),

  scene('span', 'The wedding on the bridge', '01:47', 'Floating bridge', 'ferry', 'storm', [
    ['Sil', 'There’s a wedding halfway over. The old ones can’t manage steps.', 'sil'],
    ['Teo', 'We need it turned side on. Tow it, or it swings into the houses.', 'teo'],
    ['Sil', 'It’s a quarter mile of wet timber, love. Let me count my engines.'],
  ], [action('tow', 'Unpin the near end')], { stage: [
    '0 | wide:bridge | guests: hold-white-hem-up-over-gaps, nervous, >hill',
    '1 | cu:teo | teo: swing-hand-ninety-degrees, worry, >window',
    '2 | cu:sil | sil: count-boats-on-fingers, tired, >bridge',
  ] }),

  scene('cage', 'A hundred and nine', '01:56', 'Palm house', 'pump-garden', 'tension', [
    ['Porter', 'Hundred and nine with me. Little ones in the first cage.'],
    ['Voss', s => inesWill(s) ? 'Stay on the line with me if I do this.' : 'And if my phones die, you let the water in?', 'ines'],
    ['Teo', 'Or I shut the garden off. We take all of it down here.', 'teo'],
  ], [
    ...wager('porter', 'first', 'Let Voss run the lifts', inesWill, 'The garden floods as the lifts rise.'),
    action('cellar', 'Keep the garden dry. Flood our side.'),
  ], {
    writing: ['COUNT CHALKED ON THE CAGE: 109'],
    stage: [
      '0 | medium:porter | porter: chalk-count-on-cage, worry, >children | a child clicks two coins, one two, one two',
      '1 | cu:voss | voss: hand-hovers-over-exchange-switch, worry, >mara',
      '2 | two:teo:mara | teo: grip-garden-valve, grief, >mara',
    ],
  }),

  scene('terraces', 'Houses of the dead', '01:55', 'Market drain', 'market', 'hush', [
    ['Teo', s => s.flags.evacuated ? 'Market’s empty. One fish still flapping by the scales.' : 'They’re all up on the stall counters. Kids up on the ice.'],
    ['Teo', 'If we take the burial steps, you know whose row goes first?', 'teo'],
    ['Mara', 'Yes.'],
  ], [
    ...wager('scales', 'ice', 'Drain it down the fish stairs', s => s.flags.evacuated, 'Spare the burial steps.'),
    action('bones', 'Open the burial steps'),
  ], {
    writing: ['HEADSTONE: VENN, letters worn under moss'],
    stage: [
      '0 | insert:screen | teo: watch-market-screen, worry, >screen',
      '1 | two:teo:mara | teo: point-at-terraces, grief, >mara',
      '2 | insert:hands | mara: rub-moss-off-own-thumb, grief, >screen',
    ],
  }),

  scene('tow', 'An inch of slack', '01:58', 'Floating bridge', 'storm', 'tension', [
    ['Sil', s => s.flags.fleet ? 'Little boats on both sides. Say when.' : 'Just me. If it swings wide it drags me under.', 'sil'],
    ['Teo', 'Or we let it hit the houses. A whole street of them.'],
    ['Sil', 'Mara. My rope’s going tight.'],
  ], [
    ...wager('waltz', 'hem', 'Have Sil tow the bridge clear', s => s.flags.fleet, 'Trust the boats on the water.'),
    action('mattresses', 'Let the houses take the blow'),
  ], { stage: [
    '0 | medium:sil | sil: wrap-rope-round-post, fear, >bridge | guests wait on the bridge',
    '1 | insert:window | householders: open-doors-carry-mattresses-out, fear, >bridge',
    '2 | insert:rope | the rope lifts out of the water, taut and dripping',
  ] }),
]

const wheel = [
  scene('wheel', 'The fourth tooth', '01:39', drum, 'pump-wheel', 'machine', [
    ['Teo', 'She’d count under her breath. One, two, three, kick. Four always stuck.', 'teo'],
    ['Mara', 'You used to say it in your sleep.'],
    ['Teo', 'Stuck again. Someone goes under, or we find her marks, or Sil pulls.'],
  ], [
    action('pit', 'Go below with Teo', { hint: 'Quickest. You both go into the water.' }),
    action('marks', 'Look for Mum’s timing marks', { hint: 'Stays dry, if you read her right.' }),
    action('hawser', 'Ask Sil to tow it free', { hint: 'Keeps Teo dry. It may cost Sil her boat.' }),
  ], {
    writing: ['FLYWHEEL: red pencil marks under old paint'],
    stage: [
      'open | crane:wheel | the old iron wheel lifts out of its pit, salt on its teeth',
      '0 | cu:teo | teo: count-on-fingers, warm, >wheel',
      '1 | two:teo:mara | teo: take-off-boots, worry, >mara ; mara: crack-the-inlet, worry, >wheel | one two three, the wheel stops dead on four; the sea keeps coming',
      '2 | insert:wheel | teo: point-at-stuck-spoke, worry, >wheel | on: the fourth tooth jams; the whole wheel shudders and stays',
    ],
  }),

  scene('pit', 'Under the wheel', '01:45', 'Wheel pit', 'pump', 'tension', [
    ['Mara', 'These were yours.', 'mara'],
    ['Teo', 'She sat me on that beam while she worked. I hated wet socks.'],
    ['Mara', 'Mum always said an awful swimmer lives longer.'],
    ['Teo', 'I know. The city never lets a good swimmer leave the pumps.', 'teo'],
  ], [action('breath', 'Climb out along the beam')], { stage: [
    '0 | insert:sandals | mara: lift-tiny-blue-sandals-buckled, grief, >sandals',
    '1 | cu:teo | teo: sit-on-beam-feet-tucked, warm, >sandals',
    '2 | cu:mara | mara: hold-sandal-to-chest, grief, >teo',
    '3 | two:teo:mara | teo: laugh-and-wipe-face, grief, >mara',
  ] }),

  scene('marks', 'Her marks', '01:45', 'Fitter’s bench', 'light', 'hush', [
    ['Teo', 'Two arrows, pointing opposite ways. One’s winter. One’s summer.', 'teo'],
    ['Mara', 'And tonight’s the last night of winter.'],
    ['Teo', s => s.flags.ledger ? 'Her notebook’s soaked. The tide pages are stuck.' : 'Her tide book sat here. There’s the clean square in the dust.'],
    ['Voss', 'I can give you the city setting. Nobody’s tried it since her.', 'ines'],
  ], [
    action('arrows', 'Read the arrows on the wall'),
    action('hawser', 'Stop guessing. Call Sil.', { hint: 'Tow the wheel free with her boat.' }),
  ], {
    writing: ['FLYWHEEL: two red arrows, one marked W, one S', 'CLOCK: nine minutes fast'],
    stage: [
      '0 | insert:arrows | teo: scrape-paint-off-flywheel, think, >marks',
      '1 | cu:mara | mara: look-at-wall-calendar, worry, >calendar',
      '2 | insert:bench | mara: hold-red-notebook-or-touch-dust, grief, >bench',
      '3 | cu:voss | voss: hold-up-city-tide-card, worry, >mara',
    ],
  }),

  scene('hawser', 'The last tree aboard', '01:47', 'Tow basin', 'ferry', 'rain', [
    ['Sil', 'Line’s through the wheel. I had to put the trees ashore.', 'sil'],
    ['Mara', 'You kept the pear.'],
    ['Sil', 'You said eight years till it fruits. It’s been seven.'],
  ], [action('pull', 'Signal the first pull')], { stage: [
    '0 | wide:quay | seven small trees in cork tubs bend in the wind; the eighth still tied on deck',
    '1 | cu:mara | mara: touch-pear-leaf, warm, >tree',
    '2 | two:sil:mara | sil: tie-off-cable, tired, >mara | the cable rises dripping across the basin',
  ] }),

  scene('breath', 'An awful swimmer', '01:56', 'Wheel pit', 'pump-grip', 'tension', [
    ['Teo', 'It’s turning! Don’t come in! I’ve got a grip!'],
    ['Mara', 'Teo. Look at me.', 'mara'],
    ['Teo', s => teoWill(s) ? 'I’m looking. Say when and I’ll let go.' : 'No. I’m tying myself on. I’m not letting go.'],
    ['Voss', 'There’s a brake. Pull it and the wheel is finished.'],
  ], [
    ...wager('socks', 'blue', 'Tell him to let go', teoWill, 'Trust him to follow your voice.', { hold: { mode: 'let', seconds: 2 } }),
    action('brake', 'Brake the wheel and dive in'),
    action('still', 'Too late', { timeout: true, to: id('blue') }),
  ], { seconds: 14,
    writing: ['BRAKE LEVER, painted red'],
    stage: [
      'open | wide:pit | a loose plank knocks him off the beam; the wheel starts to turn',
      '0 | cu:teo | teo: cling-to-beam-in-current, fear, >mara',
      '1 | cu:mara | mara: reach-out-from-ledge, fear, >teo',
      '2 | cu:teo | teo: one-hand-opens-or-ties-sleeve-round-beam, fear, >mara',
      '3 | insert:lever | mara: hand-on-brake, fear, >spoke | the next spoke comes round',
    ],
  }),

  scene('arrows', 'Nine minutes fast', '01:58', 'Fitter’s bench', 'pump', 'tension', [
    ['Teo', 'Her clock’s nine minutes fast. She liked a head start.'],
    ['Voss', 'Use the winter arrow. The only other record is in her hand.', 'ines'],
    ['Mara', s => s.flags.ledger ? 'Her hand’s right here. I can steam the pages open.' : 'This mark’s deeper. She went over it every day.', 'light'],
  ], [
    ...wager('almanac', 'backward', 'Trust Mum’s own reckoning', s => s.flags.ledger, 'Her tide table, or her deepest mark.'),
    action('winter', 'Set the wheel to city time'),
  ], {
    writing: ['CLOCK reads 2:07; her wrist says 1:58'],
    stage: [
      '0 | insert:clock | teo: compare-clock-and-watch, warm, >clock',
      '1 | cu:voss | voss: tap-city-tide-card, worry, >mara',
      '2 | insert:marks | mara: open-notebook-over-steam-or-run-thumb-down-groove, think, >marks',
    ],
  }),

  scene('pull', 'Pear wood', '01:55', 'Tow basin', 'ferry', 'storm', [
    ['Sil', 'One more pull and I lose the back of my boat.'],
    ['Mara', 'Can you get off?', 'mara'],
    ['Sil', 'If I leave her running. It’s a long jump.'],
  ], [
    ...wager('eighth', 'refusal', 'Ask Sil to jump and leave her running', silWill, 'Her boat for one more pull.'),
    action('grove', 'Cut the line and save her boat'),
  ], { stage: [
    'open | medium:boat | the fourth tooth lifts half an inch; the boat’s iron post tears up a square of deck',
    '0 | cu:sil | sil: kneel-by-tearing-bollard, fear, >deck',
    '1 | two:sil:mara | mara: shout-across-water, fear, >sil',
    '2 | cu:sil | sil: look-at-pear-tree-sliding-into-gap, grief, >tree',
  ] }),
]

const vaultEndings = [
  end('ninety', 'Ninety seconds of daylight', '02:00', 'Starter room', 'light', 'hush', [
    ['Teo', 'She lit every pump. Our street’s dry, and so’s the hill.'],
    ['Teo', 'I thought we might get one word.', 'teo'],
    ['Mara', s => s.flags.ledger ? 'We have her name on paper. We start there.' : 'When she was cross she’d get our names the wrong way round.'],
  ], {
    writing: ['BOARD AT THE PUMPS: ALL STREETS DRY'],
    stage: [
      'open | wide:room | the cup takes her light; 90 s of white light on every screw',
      '0 | two:teo:mara | teo: watch-gauges-rise, warm, >gauges ; mara: unstrap-empty-brass, grief, >brass',
      '1 | cu:teo | teo: hand-over-mouth, grief, >brass',
      '2 | dawn:street | both walk dry streets at daybreak ; mara: hold-his-arm, warm, >teo',
    ],
  }),

  end('palm', 'A print in brass', '05:32', 'City infirmary', 'mara', 'grief', [
    ['Teo', 'Street’s dry, hill’s dry. They all want your hand. I said April.', 'teo'],
    ['Mara', 'It’s my winding hand. I’ll learn the left.'],
    ['Mum', 'My children are down there.', 'light'],
  ], {
    writing: ['BANDAGE round her right palm', 'A queue of people in dry slippers at the door'],
    stage: [
      'open | insert:hand | the crank took the skin of her right palm; nurse winds the bandage',
      '0 | two:teo:mara | teo: peek-round-ward-door-at-the-queue, warm, >mara',
      '1 | cu:mara | mara: wind-mums-lantern-left-handed, tired, >lantern',
      '2 | wide:ward | the whole room of witnesses leans in to hear',
    ],
  }),

  end('mark', 'Lost property', '07:20', 'Returns office', 'vault', 'grief', [
    ['Girl', 'He used to do my buttons up wrong. I want to see him do it.'],
    ['Mara', 'I knew someone would come. I did it anyway.', 'mara'],
    ['Girl', 'Then tell me what it lit.'],
    ['Mara', 'Your school. It stopped at the steps. Street and hill stayed dry.'],
  ], {
    writing: ['CUFF: the same laundry mark as the tag'],
    stage: [
      'open | medium:counter | girl: lift-cuff-to-the-glass, neutral, >mara | the laundry mark from the drawer',
      '0 | cu:girl | girl: do-up-own-top-button-wrong, grief, >button',
      '1 | cu:mara | mara: close-hatch-then-open-it, grief, >girl',
      '2 | two:girl:mara | mara: carry-stool-round-to-her-side, grief, >girl',
      '3 | wide:office | they sit side by side',
    ],
  }),

  end('lots', 'Every sixth window', '05:48', 'The hill', 'dawn', 'warm', [
    ['Mara', 'Street and hill both dry. Black cloth in every sixth window.', 'mara'],
    ['Voss', 'They’ve taken my office. I’ll want my key for the walk down.', 'ines'],
    ['Old man', 'Who gave the order for my wife’s light?'],
    ['Mara', 'I did. Get a chair. She’ll tell you about the first one.', 'mara'],
  ], {
    writing: ['NEWSPAPER: EVERY SIXTH LIGHT, HILL AND DOCKS'],
    stage: [
      'open | crane:hill | strips of black cloth in every sixth window',
      '1 | two:voss:mara | voss: hold-out-hand-for-key, tired, >mara',
      '2 | medium:oldman | oldman: open-door-in-slippers, grief, >mara',
      '3 | two:voss:mara | oldman: drag-out-chair, grief, >voss ; voss: sit, grief, >oldman',
    ],
  }),

  end('jam', 'A pennyweight', '03:16', 'Sorting floor', 'pump', 'grief', [
    ['Teo', 'It caught. The vault burned. Our street’s under. The hill’s fine.'],
    ['Teo', 'There was a boy on Temple Street. I took his coin this morning.'],
    ['Mara', 'Then we’ll row there. Every street, till we find him.'],
  ], {
    writing: ['VAULT DOOR black with soot'],
    stage: [
      'open | insert:drum | the green doors shear the weights; a sliver drops; sparks',
      '0 | wide:vault | the vault burns for an hour; the lower city goes black, then under',
      '1 | cu:teo | teo: turn-coin-in-fingers, grief, >coin',
      '2 | wide:water | mara: row-salvage-boat, grief, >roofs ; teo: take-off-boots, grief, >water | the boat circles and waits',
    ],
  }),

  end('street', 'Street of empty hooks', '06:40', 'Our street', 'market', 'hush', [
    ['Teo', 'Hill’s dry, so’s our street. And you’re delivering hooks.', 'teo'],
    ['Teo', 'You could let somebody else do it.'],
    ['Mara', 'Somebody else would push them through the letterbox.'],
    ['Old man', 'Come in, love. Leave your coat on the peg.'],
  ], {
    writing: ['SACK of empty brass hooks, labelled by house'],
    stage: [
      'open | low:sack | mara: carry-sack-of-hooks, tired, >door',
      '0 | two:teo:mara | teo: sit-on-step, worry, >sack',
      '2 | cu:mara | mara: knock-and-wait, grief, >door',
      '3 | medium:kitchen | oldman: pour-tea, warm, >mara',
    ],
  }),

  end('ledge', 'Seven places set', '04:02', 'Salt pier', 'ferry', 'warm', [
    ['Fishwife', 'Street’s dry, hill’s dry. Supper’s only for seven. You’ll share.'],
    ['Teo', 'I shut my eyes when you said jump. Don’t know why that helped.', 'teo'],
    ['Mara', 'You always did. On the high board too.'],
  ], {
    writing: ['SEVEN TAGS hung over seven plates'],
    stage: [
      'open | wide:pier | the water has dropped to her ankles',
      '0 | medium:table | woman: light-seven-lamps-one-by-one, warm, >lamps | each man gets his last look at the sea',
      '1 | two:teo:mara | teo: rub-bruised-heel, tired, >mara',
      '2 | cu:mara | mara: nudge-him, warm, >teo',
    ],
  }),

  end('seven', 'Eight plates', '05:10', 'Salt pier', 'grief', 'grief', [
    ['Mara', 'They spelled his name wrong on the list. Twice.'],
    ['Fishwife', 'Street and hill dry, thanks to him. Eight plates. Your spoon.'],
    ['Fishwife', 'Sit as long as you like. Nobody’s taking this table.'],
  ], {
    writing: ['PUBLIC LIST OF THE DEAD: one name, T. VENN, the spelling crossed out'],
    stage: [
      'open | insert:list | mara: strike-and-rewrite-name, grief, >list',
      '0 | cu:mara | the pumps held; the city is dry behind her',
      '1 | medium:table | woman: set-eighth-plate-and-spoon, grief, >mara',
      '2 | wide:pier | mara: sit-with-lantern-on-knees, grief, >sea | if he carried it, the foot with M and T, out of the ash',
    ],
  }),

  end('stew', 'A very large pot', '06:05', 'Salt pier', 'storm', 'rain', [
    ['Teo', 'You stopped the pumps. For me.', 'teo'],
    ['Mara', 'Our street went under at two. I smelled the bakery flour go.'],
    ['Fishwife', 'Hill’s dry, lot of good to us. I’ve got a very large pot.'],
  ], {
    writing: ['CHALKBOARD: SECOND SITTING'],
    stage: [
      'open | insert:winch | mara: wind-brother-up-by-hand, fear, >rope | water climbs outside the wall',
      '0 | two:teo:mara | teo: sit-wet-seven-lanterns-in-lap, grief, >mara',
      '1 | cu:mara | mara: watch-flood, grief, >street',
      '2 | wide:roof | woman: stir-pot, warm, >people ; mara: take-orders, tired, >people | relief boats arrive at dawn',
    ],
  }),
]

const gardenEndings = [
  end('porter', 'One hundred and ten', '02:35', 'Palm house roof', 'pump-garden', 'warm', [
    ['Porter', 'Hundred and ten. Counted twice. One more than I started with.'],
    ['Voss', 'Their street’s dry. The hill garden took all of it.', 'ines'],
    ['Voss', 'Put the little one on the phone, love.', 'ines'],
    ['Girl', 'I didn’t have a bed ticket. I came in under his coat.'],
  ], {
    writing: ['CHALK: 109 struck out, 110'],
    stage: [
      'open | crane:palms | three cages rise through the palms as the sea lays the trees flat; our street stays dry',
      '0 | medium:porter | porter: chalk-count-again, tired, >children',
      '1 | insert:phone | voss: hold-phone-close, grief, >phone',
      '2 | insert:phone | voss: hold-phone-close, grief, >phone',
      '3 | cu:girl | porter: give-her-one-coin, warm, >girl ; girl: hold-coin, warm, >porter',
    ],
  }),

  end('first', 'The first cage', '03:04', 'Palm house', 'pump-garden', 'grief', [
    ['Porter', 'Street’s dry. Up on the hill, only the children’s cage got out.'],
    ['Porter', 'I can see them up there. Tell them I went home, will you?'],
    ['Mara', 'I know your name. I’m going to tell them your name.', 'mara'],
  ], {
    writing: ['CAGE DOOR: 109 chalked, two thirds struck through'],
    stage: [
      'open | wide:palms | the first cage climbs alone; the garden takes the whole surge',
      '0 | medium:porter | porter: hold-phone-water-at-chest, grief, >up',
      '2 | cu:mara | mara: keep-phone-to-ear, grief, >phone | down the hill, windows open; our street cheers, not knowing',
    ],
  }),

  end('cellar', 'The high road home', '05:58', 'Hill houses', 'dawn', 'grief', [
    ['Teo', 'Our street’s full, the hill’s dry. So this is that pipe.', 'teo'],
    ['Boy', 'You came out from under my bed. You can have half my blanket.'],
    ['Porter', 'A thousand new lodgers. Who’s on the night door?'],
    ['Mara', 'Me. Yes, you can keep the dog. Bring him in.', 'mara'],
  ], {
    writing: ['PAPER SIGN: BEDS, ASK AT THE DOOR'],
    stage: [
      'open | wide:valley | our valley fills to the eaves',
      '0 | low:pipe | teo: crawl-out-of-hot-pipe, tired, >mara',
      '1 | medium:bedroom | boy: pull-them-through-floor, neutral, >mara',
      '3 | medium:door | mara: hold-door-for-family-and-dog, warm, >family',
    ],
  }),

  end('scales', 'The green eye', '05:23', 'Fish stairs', 'market', 'dawn', [
    ['Teo', 'Found something you’ll want.', 'teo'],
    ['Mara', 'The fish’s eye. Dad’s slow swimmer.'],
    ['Teo', 'Street and hill dry. Nobody drowned. We’ve just no winter food.'],
  ], {
    writing: ['SIGN: RATION OFFICE, a green glass eye set in the door at a child’s height'],
    stage: [
      'open | wide:arcade | empty stalls fold like paper boats and sail out between the piers',
      '0 | insert:eye | teo: open-wet-hand, warm, >mara',
      '1 | cu:mara | mara: fit-glass-into-office-door, warm, >eye',
      '2 | low:door | children peer through the eye at her, all spring',
    ],
  }),

  end('ice', 'The men on the ice', '04:43', 'Fish stairs', 'storm', 'grief', [
    ['Teo', 'Street drained, hill’s dry. Six kids safe. The men under them aren’t.'],
    ['Teo', 'Ask the council who opens the market tomorrow.', 'teo'],
    ['Mara', 'I’ll read the names until the clerk runs out of paper.'],
  ], {
    writing: ['NOTICE: EVACUATION SUCCESSFUL, pinned on a wrecked stall', 'MINUTES: a long column of names'],
    stage: [
      'open | insert:screen | men in white aprons pass children hand to hand; then the screen fills with salt',
      '0 | two:teo:mara | teo: sit-on-stairs, grief, >aprons',
      '2 | cu:mara | mara: read-names-aloud, grief, >list',
    ],
  }),

  end('bones', 'Kin to everyone', '07:12', 'Burial steps', 'grief', 'hush', [
    ['Mara', 'Street’s dry. So’s the hill. The sea took the graves instead.'],
    ['Teo', 'How will we know which bits are ours?'],
    ['Mara', 'We won’t.'],
    ['Teo', 'One long grave, then. Everyone’s.', 'teo'],
  ], {
    writing: ['NEW STONE: ALL OUR PEOPLE'],
    stage: [
      'open | wide:hill | the stone steps split along the mortar; a hundred years pour into the harbour; market and garden spared',
      '0 | wide:hill | mara: kneel-and-sift, grief, >mud',
      '1 | two:teo:mara | families: carry-sieves-and-pillowcases, grief, >mud',
      '2 | cu:mara | mara: kneel-and-sift, grief, >mud',
      '3 | crane:hill | they dig one long grave on the bare hill',
    ],
  }),

  end('waltz', 'The long way to the altar', '03:30', 'Reed beds', 'ferry', 'warm', [
    ['Sil', 'Reeds took the lot. Street’s dry, hill’s dry.', 'sil'],
    ['Sil', 'They’re asking if we’ll keep going. His mother’s on the other side.', 'sil'],
    ['Teo', 'Bakery by the bridge wants me. Four in the morning. Dry feet.'],
    ['Mara', 'You said yes?'],
    ['Teo', 'I said yes.'],
  ], {
    writing: ['BAKERY CARD: HELP WANTED, struck through: TAKEN'],
    stage: [
      'open | crane:bridge | little boats turn the bridge so gently the wedding dances round with it; sea spreads over the reeds',
      '0 | medium:sil | sil: point-at-the-reeds, warm, >mara',
      '1 | medium:sil | sil: cast-off-again, warm, >bride',
      '2 | two:teo:mara | teo: eat-bread-roll, warm, >mara',
      '3 | cu:mara | mara: laugh, warm, >teo',
    ],
  }),

  end('hem', 'The white hem', '05:46', 'Tow basin', 'storm', 'grief', [
    ['Bride', 'I carried what we found of her in my dress.'],
    ['Bride', 'I’m sorry. I couldn’t get the mud out of it.'],
    ['Mara', 'Sil. You daft thing.'],
    ['Bride', 'Everyone got across. Your street’s dry, and the hill. She did that.'],
  ], {
    writing: ['THE BOAT’S NAMEBOARD floating by the reeds'],
    stage: [
      'open | wide:basin | the boat went under the bridge with the rope still tight; the last walker made the bank',
      '0 | two:bride:mara | bride: offer-cut-silk-bundle, grief, >mara ; mara: take-it, grief, >silk',
      '2 | insert:basin | mara: wash-silk-long-after-water-runs-clear, grief, >water',
    ],
  }),

  end('mattresses', 'Soft landings', '04:20', 'Bridge Street', 'gate', 'rain', [
    ['Sil', 'Look. You can see straight into everyone’s life.', 'sil'],
    ['Teo', 'Hill’s dry. Our street lost nineteen house fronts. Not one person.'],
    ['Old man', 'Eggs for the wedding party. Who wants eggs?'],
  ], {
    writing: ['HOUSE NUMBERS on mattresses hung out to dry'],
    stage: [
      'open | wide:street | the bridge peels nineteen house fronts; mattresses catch everyone; water drains to the marsh',
      '0 | medium:sil | sil: point-up-into-open-house, warm, >house',
      '1 | two:teo:sil | teo: count-on-fingers, warm, >people',
      '2 | wide:house | oldman: fry-eggs-six-feet-up, warm, >street ; mara: hang-bedsheet-wall-with-sil, warm, >sil',
    ],
  }),
]

const wheelEndings = [
  end('socks', 'Two dry socks', '05:00', 'Outlet beach', 'dawn', 'warm', [
    ['Teo', 'Have you got my shoes?', 'teo'],
    ['Mara', 'Have my socks. Dry ones.'],
    ['Teo', 'Street and hill dry, not one light burned. Mum’d be smug.'],
    ['Mara', 'I’ll tell them you sank like a stone.', 'mara'],
  ], {
    writing: ['STREET CLOCK: 5:00, dry pavement'],
    stage: [
      'open | wide:beach | one spoke came down through clear water; the fourth tooth clicked home',
      '0 | two:teo:mara | teo: sit-on-groyne-feet-tucked, tired, >mara',
      '1 | insert:socks | mara: peel-off-own-socks, warm, >teo',
      '3 | cu:mara | mara: put-arm-round-him, warm, >sea',
    ],
  }),

  end('blue', 'A vacancy at the pumps', '04:50', 'Wheel pit', 'pump', 'grief', [
    ['Teo', 'Don’t let go of me. Don’t...'],
    ['Voss', 'Street and hill are dry. Any other strong swimmers in your family?'],
    ['Mara', 'That was the last one.', 'mara'],
  ], {
    writing: ['TWO LITTLE BLUE SANDALS on the inquest table, buckled'],
    stage: [
      'open | wide:pit | the spoke sweeps the beam clean; above, the pump catches and our street drains',
      '0 | cu:teo | teo: hands-slip-from-beam, fear, >mara',
      '1 | medium:table | voss: stand-with-papers, grief, >mara',
      '2 | insert:sandals | mara: set-sandals-on-table, grief, >voss',
    ],
  }),

  end('brake', 'Under one roof', '06:15', 'Upper station', 'storm', 'rain', [
    ['Teo', 'Street’s two floors under. Hill’s dry. That wheel cost a fortune.'],
    ['Mara', 'So did you.'],
    ['Teo', 'Give us the dry side of your coat.', 'teo'],
  ], {
    writing: ['NINE STREET NAMES chalked over nine blankets'],
    stage: [
      'open | wide:station | the brake bites; water climbs two floors; nine streets shelter upstairs',
      '0 | two:teo:mara | teo: shiver-laugh, tired, >mara',
      '1 | cu:mara | mara: open-her-coat, warm, >teo',
      '2 | cu:teo | teo: sleep-standing-forehead-on-her-ear, tired, >none',
    ],
  }),

  end('almanac', 'The missing page', '06:23', 'Fitter’s bench', 'light', 'hush', [
    ['Voss', 'Dry street, dry hill. But the ink ran. The court won’t take it.', 'ines'],
    ['Teo', s => sealed(s) ? 'They didn’t even break the seal.' : 'Played it three times. They all knew who it was.', 'teo'],
    ['Mara', 'The city keeps its lights all winter. And Mum keeps the blame.'],
  ], {
    writing: ['OPEN PAGES: a whole extra tide pencilled between winter and spring', 'STAMP: INADMISSIBLE'],
    stage: [
      'open | wide:city | the wheel turns in one long even pull; the city wakes to dry floors',
      '0 | two:voss:mara | voss: hand-back-wrapped-light, grief, >mara',
      '1 | cu:teo | teo: sit-at-kitchen-table, anger, >lantern',
      '2 | insert:lantern | mara: set-light-on-kitchen-table, grief, >lantern',
    ],
  }),

  end('backward', 'Salt in the taps', '03:50', 'Old tide house', 'pump', 'grief', [
    ['Teo', 'Wheel’s going backwards. It’s pushing sea into the drinking pipes.'],
    ['Teo', 'Street and hill dry. And I’m queueing with a mug to drink.', 'market'],
    ['Mara', 'Two buckets a house. I know which doors need an extra knock.'],
  ], {
    writing: ['SIGN: WATER, ONE MUG PER PERSON'],
    stage: [
      'open | insert:wheel | the deeper arrow was wrong; the wheel runs back',
      '0 | cu:teo | teo: grab-wheel, fear, >mara',
      '1 | medium:queue | teo: pour-water-into-mug, tired, >queue',
      '2 | medium:street | mara: carry-two-pails-and-knock-twice, tired, >door',
    ],
  }),

  end('winter', 'A borrowed winter', '05:33', 'Hospital quay', 'ferry', 'rain', [
    ['Voss', 'Every patient got across. Then your street went under. Not the hill.', 'ines'],
    ['Mara', 'And the ones down here?'],
    ['Voss', 'I’ll stay on the line while you count them.'],
  ], {
    writing: ['HOSPITAL CLOCK stopped at 2:09'],
    stage: [
      'open | wide:quay | the new tide hits the wheel from the other side and tears it loose; the empty ward floats out, beds still made',
      '0 | two:voss:mara | voss: hold-phone-on-bridge, grief, >beds',
      '1 | cu:mara | mara: watch-beds-pass-under-bridge, grief, >beds',
      '2 | insert:phone | mara: keep-phone-off-hook, grief, >water',
    ],
  }),

  end('eighth', 'The eighth year', '05:19', 'Tow basin', 'dawn', 'warm', [
    ['Mara', 'Street’s dry. Hill’s dry. Sorry about your boat.'],
    ['Sil', 'I’m going to need a patch of dirt. Above the waterline.', 'sil'],
    ['Mara', 'I’ve got a roof.'],
    ['Sil', 'A roof. With a pear on it. God help me.'],
  ], {
    writing: ['CORK TUB with the pear tree, on a roof between chimneys'],
    stage: [
      'open | wide:basin | Sil jumps; her boat tears itself apart; the wheel takes its first full turn in nine years',
      '0 | two:mara:sil | mara: look-at-the-wreck, warm, >sil',
      '1 | two:sil:mara | mara: fish-roots-out-of-water, warm, >sil',
      '2 | cu:mara | mara: almost-smile, warm, >sil',
      '3 | wide:roof | next winter: one hard pear; they pass it back and forth standing up',
    ],
  }),

  end('refusal', 'Her own captain', '05:25', 'South moorings', 'ferry', 'grief', [
    ['Sil', 'You don’t get to spend my boat for me.', 'sil'],
    ['Sil', 'Street’s under, hill’s dry. Eleven trips. Last fitters off at five.', 'sil'],
    ['Sil', 'Keep your ticket. Free ride back when the water goes.'],
  ], {
    writing: ['TICKET STUB: ONE PASSENGER'],
    stage: [
      'open | insert:rope | sil: cut-the-line, anger, >mara | the wheel rolls back; the harbour comes through the floor',
      '0 | cu:sil | sil: cut-rope, anger, >mara',
      '1 | wide:boat | sil ferries fitters off roofs; mara waits on the quay',
      '2 | two:sil:mara | sil: tear-ticket-hand-blanket, tired, >mara',
    ],
  }),

  end('grove', 'An orchard adrift', '06:30', 'Above the pump house', 'ferry', 'hush', [
    ['Teo', 'Where are we taking them all?'],
    ['Mara', 'Our street’s under. The hill’s full. Anywhere with room for trees.'],
    ['Sil', 'Up river. Kids already call it after the old city.', 'sil'],
  ], {
    writing: ['HAND-PAINTED SIGN on the new bank: the old city’s name'],
    stage: [
      'open | wide:flood | the wheel stands dead still in flooded streets',
      '0 | medium:boat | sil: bring-boat-alongside, warm, >mara ; teo: hand-tree-across, tired, >mara',
      '2 | wide:river | seven trees and as many neighbours as the deck holds, going upriver',
    ],
  }),
]

export const pump = [
  ...arrival, ...draw, ...garden, ...wheel,
  ...vaultEndings, ...gardenEndings, ...wheelEndings,
]
