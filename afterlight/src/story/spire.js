import { archiveBeat, archiveFrame } from './archive.js';

// The tower, with Voss. Three lines. A missed cue hands the desk to someone
// else, who can take the story onto a different line.
const wire = (id, label, to, extra = {}) => ({ id, label, to: 'spire-' + to, ...extra });

function split(id, label, test, yes, no, hint) {
  return [
    wire(id + '-yes', label, yes, { when: test, hint }),
    wire(id + '-no', label, no, { when: s => !test(s), hint }),
  ];
}

function scene(id, title, time, art, mood, lines, choices, opts = {}) {
  return {
    id: 'spire-' + id, chapter: 5, title, place: 'Signal tower', time, art, mood, lines, choices, ...opts,
  };
}

function decision(id, title, time, art, mood, lines, choices, opts) {
  return { ...scene(id, title, time, art, mood, lines, choices, opts), chapter: 6 };
}

function end(id, title, place, time, art, mood, lines, opts = {}) {
  return { id: 'spire-' + id, chapter: 7, title, place, time, art, mood, lines, ending: true, choices: [], ...opts };
}

// The tower's line goes to one caller (patch.js): `caller` is who the socket says, and whose picture plugging
// it in shows ([cast id, the line of theirs it is taken from]). Held, like any line you have to keep open.
const caller = (name, who, line) => ({caller:{name, see:[who, line]}, hold:{mode:'keep', seconds:2.2}});

const onRecord = s => s.flags.spireRecord;
const wasSigned = s => s.flags.spireSigned;
const nurseAboard = s => s.flags.spirePassenger === 'nurse';
const pilotAboard = s => s.flags.spirePassenger === 'pilot';
const emergency = s => s.flags.spirePatch === 'exchange';

export const spire = [
  scene('entry', 'Every kitchen in the city', '01:33', 'spire', 'machine', [
    ['Voss', s => archiveBeat('spire-entry', s), s => archiveFrame('spire-entry', s)],
    ['Voss', 'Red wire goes to every kitchen. Green takes calls. Black runs to the gate crews.', 'channel'],
    ['Mara', 'How long have I got?', 'mara'],
    ['Voss', 'Till two. Then the gate drops, and your street goes under.', 'spire-witness'],
  ], [
    wire('red', 'Tell the whole city about Mum', 'needle', { hint: 'Challenge the order on air.' }),
    wire('green', 'Answer the calls', 'jack', { hint: 'Let people on the water lead the way.' }),
    wire('black', 'Take the gate crews’ line', 'pledge', { hint: 'Decide where the water goes.' }),
  ], {
    writing: ['THREE JACKS: RED KITCHENS, GREEN CALLS, BLACK GATES', 'ORDER under her wrist: the witness line is empty', 'CLOCK: 1:33',
      'WITH THE PINK RECEIPT ONLY: posted notice headed LIGHT THIEVES, three family names'],
    stage: [
      '0 | medium:voss | voss: strike-names-off-the-wall-list, tired, >order ; mara: cover-mouth, warm, >voss | with the pink receipt: cut to the posted LIGHT THIEVES notice; a night clerk, pink slip in his hand, tears it down',
      '1 | insert:jacks | voss: touch-each-jack, worry, >jacks ; mara: hold-coat-closed, worry, >jacks',
      '1 | two:voss:mara',
      '2 | medium:mara | mara: hold-coat-closed, nervous, >clock ; voss: hands-behind, tired, >mara',
      '3 | two:voss:mara | voss: drop-flat-hand, tired, >mara ; mara: reach-and-stop-at-jacks, fear, >jacks | three wires: three things',
    ],
  }),

  scene('needle', 'A record that lasts', '01:36', 'spire-needle', 'hush', [
    ['Mara', 'Nine years ago this office said my mother opened the gate on her own.', 'spire-live'],
    ['Mara', 'Tonight they’ll open it again. Same desk. Same hand.', 'spire-live'],
    ['Teo', 'I’ll talk to them, Mar. Just don’t cut a record anyone can take out.', 'teo'],
    ['Clerk', 'Ten seconds left on the disc, Miss Venn.'],
  ], [
    wire('cut', 'Lower the needle', 'case', { hold: { mode: 'keep', seconds: 2 }, set: { spireRecord: true }, bond: { teo: -1 }, hint: 'The city keeps it forever.' }),
    wire('private', 'Promise Teo there’ll be no record', 'case', { set: { spireRecord: false }, bond: { teo: 1 } }),
    wire('slip', 'Voss takes the microphone', 'orders', { timeout: true, set: { spirePatch: 'director' } }),
  ], { seconds: 10,
    writing: ['RECORDING DISC, a needle held above it'],
    stage: [
      '0 | cu:mara | mara: grip-microphone, anger, >voss',
      '1 | two:voss:mara | voss: stare-at-desk, grief, >desk',
      '2 | insert:phone | teo: hold-phone-both-hands, worry, >wheel',
      '3 | insert:needle | clerk: hold-needle-above-wax, nervous, >mara | a needle and a promise: two things',
    ],
  }),

  scene('jack', 'One seat on the boat', '01:36', 'spire', 'rain', [
    ['Sil', 'Room for one. A nurse with dressings, or a boy who knows these channels.', 'sil'],
    ['Sil', 'I had a chart. It’s under four feet of water.', 'ferry'],
    ['Nurse', 'Thirty on the fever ward. Every bed’s on wheels. I know the way.', 'spire-stairs'],
    ['Sil', 'You can see the whole bay from there. You pick.', 'sil'],
  ], [
    wire('pilot', 'Put the young pilot aboard', 'calls', { ...caller('The young pilot', 'sil', 0), set: { spirePassenger: 'pilot' }, bond: { sil: 1 }, hint: 'A guide through the shallows for Sil.' }),
    wire('nurse', 'Put the nurse aboard', 'calls', { ...caller('The nurse', 'nurse', 2), set: { spirePassenger: 'nurse' }, bond: { sil: -1 }, hint: 'Reach the ward before the water.' }),
    wire('crossed', 'The city cuts across your line', 'case', { timeout: true, set: { spirePatch: 'exchange', spireRecord: false } }),
  ], { seconds: 13, patch: true,
    writing: ['FEVER WARD lamp across the bay'],
    stage: [
      'open | insert:jack | mara: push-plug-home, neutral, >lamp | water slaps the other end of the line',
      '0 | insert:jetty | sil: haul-mooring-line, worry, >mara',
      '1 | medium:sil | sil: wring-sleeve, tired, >mara',
      '2 | medium:nurse | nurse: hug-dressing-case, worry, >boat',
      '3 | wide:window | mara: palm-to-the-glass, worry, >window | one seat: two people on the jetty',
      '3 | medium:sil | sil: hold-out-hand, warm, >mara',
    ],
  }),

  scene('pledge', 'With a witness', '01:36', 'spire-witness', 'tension', [
    ['Voss', 'No time for a council. A new gate order needs my name and a witness.', 'channel'],
    ['Mara', 'All that’s on this paper is an order to drown my street.'],
    ['Voss', 'Sign it and I can change it. You have my word.'],
  ], [
    wire('witness', 'Sign beside her', 'orders', { set: { spireSigned: true }, bond: { ines: 1 }, hint: 'Trust her to change the order.' }),
    wire('refuse', 'Tear off the witness line', 'orders', { set: { spireSigned: false }, bond: { ines: -1 }, hint: 'Keep your name off the flood.' }),
    wire('miss', 'Lose the gate crews’ line', 'calls', { timeout: true, set: { spirePatch: 'calls' } }),
  ], { seconds: 14,
    writing: ['ORDER: OPEN THE SEA GATE. WITNESS: ______'],
    stage: [
      '0 | two:voss:mara | voss: uncap-pen, worry, >mara',
      '1 | cu:mara | mara: hold-paper-up, anger, >voss',
      '2 | insert:pen | voss: hold-out-leaking-pen, worry, >mara | sign or tear: two things to do with one paper',
    ],
  }),

  scene('case', 'The city is listening', '01:45', 'spire', 'hush', [
    ['Clerk', s => emergency(s)
      ? 'You’re on every line, Miss Venn. Our disc ran out. What do you know about the flood?'
      : 'For those just joining, Mara Venn is speaking from the tower.', s => onRecord(s) ? 'spire-needle' : 'spire'],
    ['Mara', 'I know who gave the order. She’s sitting right here beside me.', 'spire-live'],
    ['Voss', 'Every hand on every wheel has stopped to listen. Use that.', 'spire-witness'],
  ], [
    wire('court', 'Call the night court', 'stay'),
    wire('fitters', 'Give the microphone to Teo', 'brother'),
    wire('families', 'Call the families about their lights', 'claims'),
  ], {
    writing: ['BOARD: COURT · PUMP ROOM · VAULT'],
    stage: [
      '0 | cu:clerk | clerk: lean-to-microphone, nervous, >mara',
      '1 | cu:mara | mara: look-at-voss-while-speaking, anger, >voss',
      '2 | cu:voss | voss: fold-hands, tired, >window',
    ],
  }),

  scene('calls', 'People who can see', '01:45', 'ferry', 'rain', [
    ['Sil', s => s.flags.spirePatch === 'calls'
      ? 'You missed the roll call. Fine. Listen to us instead.'
      : nurseAboard(s) ? 'Nurse has her hand on my shoulder, talking me down the long channel.' : 'The lad’s giving me headings in inches. I could kiss him.', s => s.flags.spirePatch === 'calls' ? 'spire' : 'ferry'],
    ['Pilot station', 'Nothing. Every light on the crossing just went out.'],
    ['Market porter', 'Tide’s backing up behind the market shutters.', 'market'],
    ['Sil', 'Mara. There’s people on the hospital stairs. More every time I look.', 'spire-stairs'],
  ], [
    wire('channel', 'Mark a way across the bay', 'bells', { ...caller('Sil, on the bay', 'sil', 0), hint: 'Boats need a way across in the dark.' }),
    wire('market', 'Get the water out of the streets', 'shutters', { ...caller('The market porter', 'porter', 2), hint: 'Open the market shutters to the tide.' }),
    wire('stairs', 'Bring the patients down', 'bridge', { ...caller('The hospital stairs', 'sil', 3), hint: 'Get the ward off the hospital stairs.' }),
  ], { patch: true, stage: [
    '0 | insert:boat | sil: hold-wheel-phone-wedged, worry, >water',
    '0 | medium:sil',
    '1 | medium:mara | mara: write-and-stop, worry, >window',
    '2 | insert:market | porter: brace-shutter-with-back, fear, >water',
    '2 | medium:porter',
    '3 | medium:sil | sil: point-up-and-cover-mouth, fear, >stairs | patients crowd the stairs',
  ] }),

  scene('orders', 'Who gives the order', '01:45', 'spire', 'machine', [
    ['Voss', s => s.flags.spirePatch === 'director'
      ? 'Your time’s gone. All gate crews, stand by.'
      : wasSigned(s) ? 'Your name’s on it now, under mine.' : 'You kept the witness line. Good for you.', s => s.flags.spirePatch === 'director' ? 'channel' : 'spire'],
    ['Gatekeeper', 'I need a course for the water. Past the fork there’s no calling it back.', 'gate'],
    ['Voss', 'The hill reservoir would take it. The hill has its own locks.', 'channel'],
    ['Teo', 'Or put me through. We split it by hand, if we can keep talking.', 'teo'],
    ['Mara', 'And if we tell the crews who gave the last order?'],
    ['Voss', 'Then I doubt they’ll take another from me.', 'spire-witness'],
  ], [
    wire('hill', 'Make the hill take the water', 'seal'),
    wire('link', 'Keep the gate crews talking', 'reserve'),
    wire('office', 'Ask Voss to give up command', 'office'),
  ], { stage: [
    '0 | two:voss:mara | voss: draw-microphone-to-herself, tired, >mara',
    '1 | insert:radio | gatekeeper: hands-on-gate-wheel, worry, >phone',
    '2 | insert:map | voss: finger-to-reservoir, worry, >map',
    '3 | insert:phone | teo: hold-phone-at-gate, nervous, >wheel',
    '5 | cu:voss | voss: look-at-mara, grief, >mara',
  ] }),

  // A challenge before the night court needs two contemporary originals.
  decision('stay', 'A second copy', '01:52', 'spire', 'tension', [
    ['Magistrate', 'I have the director’s copy. Show me the fitter’s, and I’ll stop tonight’s water.'],
    ['Mara', 'The fitter was my mother. She kept a book with red boards.', 'spire-live'],
    ['Mara', s => s.flags.ledger ? 'It’s here. Under the lamp. Her thumbprint on every page.' : 'I can see the page in my head. I know what that’s worth.'],
    ['Voss', 'Or let me put a correction on air. I’ll clear her name if you let them work.', 'spire-witness'],
    ['Magistrate', 'Petition and fail, and the order goes through at once. Decide.'],
  ], [
    ...split('file', 'Ask the court to stop the flood', s => s.flags.ledger, 'injunction', 'dismissed', 'The court needs her own book.'),
    wire('name', 'Take her correction instead', 'correction'),
  ], {
    writing: ['ORDER, director’s copy, pinned to the desk'],
    stage: [
      '0 | insert:phone | mara: listen, nervous, >phone',
      '2 | insert:notebook | mara: open-red-notebook-or-empty-hands, worry, >desk',
      '3 | two:voss:mara | voss: offer-microphone, grief, >mara | court or correction: two things',
    ],
  }),

  decision('brother', 'Your brother’s good name', '01:54', 'pump', 'tension', [
    ['Teo', 'Six fitters, hands on the hill bypass. Nobody wants to turn first.', 'teo'],
    ['Mara', 'What if the whole city heard you give the word?', 'spire-live'],
    ['Teo', 'Then they’d follow. And the court would only need one name.'],
    ['Teo', 'You used to say you broke the window. Every single time.', 'teo'],
  ], [
    ...split('lead', 'Ask Teo to lead them on air', s => s.bonds.teo >= 1, 'first-turn', 'window', 'He’d have to put his name to it.'),
    wire('mine', 'Give the order in your own name', 'voice'),
  ], {
    writing: ['WHEEL: HILL BYPASS'],
    stage: [
      '0 | medium:teo | teo: hands-on-bypass-wheel, nervous, >fitters',
      '1 | cu:mara | mara: hold-out-microphone-to-phone, worry, >phone',
      '2 | cu:teo | teo: look-at-own-hands, grief, >phone',
    ],
  }),

  decision('claims', 'Whose light is whose', '01:55', 'vault', 'hush', [
    ['Clerk', 'The pumps are a hundred and nine lights short. That’s the last rack.'],
    ['Mara', 'Take claims over the wire. A name and next of kin. I’ll witness.', 'spire-live'],
    ['Clerk', 'Only if we keep a copy. When the power drops, anything disputed burns.'],
    ['Voss', 'Or ask for gifts. Tell them exactly what one light buys.', 'channel'],
  ], [
    ...split('claims', 'Invite the families to claim', onRecord, 'homecoming', 'lost-names', 'Claims must survive the power cut.'),
    wire('ask', 'Ask for lights to run the pumps', 'donors'),
  ], {
    writing: ['RACK TAG: 109 FAMILIES WAITING'],
    stage: [
      '0 | insert:rack | clerk: finger-along-last-rack, worry, >lanterns',
      '1 | cu:mara | mara: hold-pencil-ready, worry, >clerk',
      '3 | two:voss:mara | voss: nod-at-microphone, tired, >mara',
    ],
  }),

  decision('bells', 'Bells in the dark', '01:52', 'ferry', 'rain', [
    ['Pilot station', 'The crossing’s full of little boats, going round by the sound of engines.'],
    ['Mara', 'Could a boat at every turn ring them in?', 'spire-live'],
    ['Pilot station', s => s.flags.fleet ? 'Your volunteers kept steam up. I can see their lamps.' : 'No volunteers. It’s just our two boats out here.'],
    ['Pilot station', 'Or we drag the old harbour chain across for them to grab.', 'gate'],
  ], [
    ...split('guide', 'Ring them home with bells', s => s.flags.fleet, 'carillon', 'missing-bell', 'Every bend needs a boat.'),
    wire('chain', 'Drag the chain across the harbour', 'chain'),
  ], {
    writing: ['WINDOW: bends of the channel drawn in grease pencil'],
    stage: [
      '0 | wide:window | boats circle in the dark',
      '1 | cu:mara | mara: ring-the-desk-handbell-into-microphone, worry, >window',
      '3 | insert:chain | the harbour chain sags on its winch',
    ],
  }),

  decision('shutters', 'The arcade', '01:54', 'market', 'storm', [
    ['Market porter', 'Lift both shutters and the tide goes through the arcade to the salt pans.'],
    ['Mara', 'Can you walk it first? See who’s inside?', 'spire-live'],
    ['Market porter', s => s.flags.evacuated ? 'No need. It’s chalked clear. You did that.' : 'Half a mile in three minutes? I can hear someone still selling eggs.'],
    ['Voss', 'Or open the records hall. Your office. Every deed on your street is in it.', 'vault'],
  ], [
    ...split('arcade', 'Send the water through the market', s => s.flags.evacuated, 'salt', 'aprons', 'The arcade fills to the roof.'),
    wire('office', 'Open the records hall doors', 'paper'),
  ], {
    writing: ['EVACUATION BOARD: a market square, ticked or blank'],
    stage: [
      '0 | insert:shutter | porter: hand-up-for-the-word, worry, >phone',
      '0 | medium:porter',
      '1 | medium:mara | mara: phone-and-open-hand, worry, >board',
      '2 | medium:porter | porter: listen-at-shutter, worry, >phone',
      '3 | two:voss:mara | voss: dangle-records-key, grief, >mara ; mara: phone-hand-on-coat, grief, >voss',
    ],
  }),

  decision('bridge', 'The last landing', '01:57', 'spire-stairs', 'storm', [
    ['Sil', s => nurseAboard(s) ? 'Your nurse has the whole ward on the steps. Ten yards to the road.' : 'They’re on mattresses. Ten yards from the road, shaking too hard.', 'sil'],
    ['Mara', 'Your boat’s eleven yards. Turn her across and they walk over.', 'spire-live'],
    ['Sil', 'Broadside, she’s scrap. That’s my house, Mara. My trees.', 'sil'],
    ['Sil', 'Or bow first. One load, and then the stairs are gone.', 'ferry'],
  ], [
    ...split('beach', 'Ask Sil to make a bridge of her boat', s => s.bonds.sil >= 1, 'orchard', 'eleven-yards', 'She gives up her home.'),
    wire('load', 'Send her in for one load', 'triage'),
  ], {
    writing: ['ROAD SIGN: HIGH ROAD, ten yards past the last stair'],
    stage: [
      'open | wide:stairs | the tide tears the tops off the parking meters in the gap',
      '0 | insert:boat | sil: hold-boat-off-stairs, fear, >patients',
      '2 | cu:sil | sil: hand-on-pear-tree, grief, >phone',
    ],
  }),

  decision('seal', 'The hill’s own water', '01:54', 'gate', 'machine', [
    ['Hill keeper', 'I don’t open for a voice. Send the director’s call sign.'],
    ['Voss', 'Under the desk. One turn of the key and every hill gate hears it.', 'spire'],
    ['Mara', s => s.flags.key ? 'I’ve got the key. I can feel its teeth in my pocket.' : 'No key. I could tap out the call by hand.', s => s.flags.key ? 'order' : 'spire'],
    ['Voss', 'Or ask the gardeners to cut the banks. The sea takes the orchard.', 'channel'],
  ], [
    ...split('signal', 'Send the director’s call sign', s => s.flags.key, 'lilies', 'impostor', 'The hill knows the sound of the lock.'),
    wire('banks', 'Ask the gardeners to cut the banks', 'pears'),
  ], {
    writing: ['BRASS LOCK marked CALL SIGN'],
    stage: [
      '0 | insert:phone | keeper: arms-folded, anger, >phone',
      '1 | insert:lock | voss: point-under-desk, worry, >lock',
      '2 | insert:key | mara: hold-key-or-spoon, nervous, >lock',
    ],
  }),

  decision('reserve', 'Ninety more seconds', '01:56', 'light', 'hush', [
    ['Teo', 'When power drops I need ninety seconds of voice. Three crews, in turn.', 'teo'],
    ['Mara', s => s.flags.light === 'sealed' ? 'Mum’s still sealed. That’s enough for the job. I’d never hear her.' : 'I’ve played her. She’s only a trickle now.'],
    ['Voss', 'Or set three hand clocks. If one runs slow, a crew’s caught between gates.', 'ines'],
    ['Teo', 'I’m on the lower crew. And I’m an awful swimmer.', 'teo'],
  ], [
    ...split('burn', 'Put Mum’s light in the socket', s => s.flags.light === 'sealed', 'ninety', 'trickle', 'Only an unplayed light holds the line.'),
    wire('clock', 'Keep her light and set the clocks', 'seconds'),
  ], {
    writing: ['SOCKET by the desk, the shape of a lantern foot'],
    stage: [
      '0 | insert:phone | teo: hold-phone-at-lower-gate, nervous, >gate',
      '1 | insert:lantern | mara: hold-mums-lantern-over-socket, grief, >socket',
      '2 | cu:voss | voss: lay-three-watches-on-desk, worry, >watches',
    ],
  }),

  decision('office', 'An empty chair', '01:55', 'ines', 'hush', [
    ['Mara', 'Tell them whose order it was. Let them choose someone else.', 'spire-witness'],
    ['Voss', 'Your mother split a sandwich down to the last currant. Two halves.'],
    ['Voss', 'I never could. I always knew which half was mine.'],
    ['Voss', s => wasSigned(s) ? 'Our order stands as long as I sit here.' : 'With no order, each gate acts alone.', 'spire'],
    ['Voss', 'Or take my chair. One channel is yours. It drowns the ferry yard.', 'channel'],
  ], [
    ...split('confess', 'Leave Voss alone with the microphone', s => s.bonds.ines >= 1, 'caucus', 'office-hours', 'Trust her to give it up.'),
    wire('appoint', 'Take the chair yourself', 'successor', { hint: 'Send the water through the ferry yard.' }),
  ], {
    writing: ['CHAIR PLATE: DIRECTOR'],
    stage: [
      '0 | two:voss:mara | mara: point-at-microphone, anger, >voss',
      '1 | cu:voss | voss: sit-slowly, grief, >window',
      '4 | insert:chair | voss: stand-and-push-chair-toward-mara, tired, >mara',
    ],
  }),

  // The night court
  end('injunction', 'A thumb in red ink', 'Night court', '06:20', 'dawn', 'dawn', [
    ['Magistrate', 'Same wrong date on both. Let the hill take it. Your street’s dry.'],
    ['Clerk', 'First witness against the city leaves a print. Red ink, miss.'],
    ['Mara', 'Put mine next to hers.', 'mara'],
  ], {
    writing: ['COURT PAGE: two red thumbprints side by side', 'NEWSPAPER: DIRECTOR ARRESTED'],
    stage: [
      'open | insert:pages | magistrate: hold-two-pages-to-light, neutral, >pages',
      '0 | cu:magistrate | magistrate: hold-two-pages-to-light, neutral, >mara | cut: the judge by his face, as he rules',
      '1 | insert:ink | clerk: slide-red-pad, warm, >mara',
      '2 | insert:print | mara: press-thumb, grief, >page',
    ],
  }),

  end('dismissed', 'Not admitted', 'South viaduct', '04:16', 'spire-refuge', 'grief', [
    ['Magistrate', 'A page you remember is not a page, Miss Venn.', 'spire'],
    ['Old man', 'Hill’s dry. Our street’s under to the fourth floor. Who do I tell?'],
    ['Mara', 'Tell me. I’ve got the backs of some envelopes.'],
  ], {
    writing: ['ENVELOPES covered in a hand-drawn map of the street, doors marked STICKS'],
    stage: [
      'open | insert:gate | the sea gate opens',
      '1 | wide:viaduct | a queue under the viaduct waits to describe lost rooms',
      '2 | insert:envelope | mara: draw-street-from-memory, grief, >envelope',
    ],
  }),

  end('correction', 'For the avoidance of doubt', 'Ferry stop', '07:40', 'ferry', 'grief', [
    ['Voss', 'Oda Venn acted on my express order. The finding against her is withdrawn.', 'channel'],
    ['Teo', 'Street’s under, hill’s dry. These have my name in. Put them on.', 'teo'],
  ], {
    writing: ['LAMPPOST SPEAKER; POSTER of Voss torn down'],
    stage: [
      'open | wide:stop | the crews open our street while she still speaks; dawn; power returns',
      '1 | two:teo:mara | teo: hold-out-dry-clothes, warm, >mara',
      '1 | low:lamppost | the loudspeaker says it again ; mara: stand-in-teo-shirt, grief, >speaker',
    ],
  }),

  // The fitters
  end('first-turn', 'Six pairs of hands', 'Hill bypass', '05:35', 'pump', 'dawn', [
    ['Teo', 'This is Teo Venn. On my count. One. Two.'],
    ['Teo', 'First turn in forty years. Our street’s dry. The hill baths aren’t.'],
    ['Teo', 'Constable wants who gave the word. All six of us put our hands up.', 'teo'],
  ], {
    writing: ['BYPASS WHEEL: six grease handprints'],
    stage: [
      'open | insert:wheel | six pairs of hands; on three the wheel moves',
      '1 | wide:baths | water bursts through the marble floor',
      '2 | two:teo:mara | teo: hands-up-with-five-others, warm, >constable',
    ],
  }),

  end('window', 'The sound of a window', 'Engine house', '03:05', 'teo', 'grief', [
    ['Teo', 'You picked a hell of a night to stop taking the blame.'],
    ['Teo', 'Nobody turned it. Street’s full, hill’s dry. We all got out that window.', 'pump'],
    ['Teo', 'Hold this end. He’s cut his hand.'],
  ], {
    writing: ['SHATTERED PANE; the handset through it'],
    stage: [
      'open | insert:handset | teo: throw-handset-through-window, anger, >window',
      '1 | wide:roof | workers climb out through the broken pane and pull others up',
      '2 | two:teo:mara | teo: tie-red-sleeve-round-strangers-palm, tired, >hand ; mara: hold-the-end, grief, >teo | he moves along the ledge to let her sit',
    ],
  }),

  end('voice', 'The woman who gave the order', 'East holding room', '08:12', 'mara', 'hush', [
    ['Mara', 'My name is Mara Venn. Open the hill bypass. Say I told you to.', 'spire-live'],
    ['Attendant', 'Your street’s dry. The hill gardens are drowned. You’re under arrest.'],
    ['Attendant', 'You’re the second Venn we’ve had in this room.'],
    ['Mara', 'Get a pencil. I’ve got questions about the first.'],
  ], {
    writing: ['BOOKING LEDGER: VENN, and above it, nine years back, VENN'],
    stage: [
      'open | insert:microphone | the fitters turn; seawater pours into the hill gardens',
      '1 | medium:room | attendant: take-coat, neutral, >mara',
      '2 | cu:attendant | attendant: read-name-on-bag, worry, >mara',
      '3 | cu:mara | mara: take-red-pencil-from-behind-ear, anger, >attendant',
    ],
  }),

  // The registry
  end('homecoming', 'The hundred and ninth name', 'Vault steps', '06:04', 'vault', 'warm', [
    ['Clerk', 'All hundred and nine claimed. Your street flooded. We slept up the hill.', 'spire-needle'],
    ['Old man', 'I’d forgotten how little my father weighed.', 'light'],
  ], {
    writing: ['DISC LABEL: 109, every name ticked'],
    stage: [
      'open | wide:steps | the water reached the station clock; families come down with their lights',
      '1 | medium:oldman | oldman: lift-lantern-from-string-bag, grief, >lantern',
      '1 | two:oldman:mara | mara: take-groceries, warm, >oldman',
    ],
  }),

  end('lost-names', 'The blank side', 'Returns office', '09:00', 'light', 'grief', [
    ['Clerk', 'No copy. The disputed ones ran the pumps. Street and hill stayed dry.'],
    ['Clerk', 'And here’s the first bill. Storage, one more year.', 'vault'],
    ['Mara', 'Then the printer’s going in the middle of the road.'],
  ], {
    writing: ['BILL: STORAGE RENT, YEAR 9', 'MINT planted in the dead printer'],
    stage: [
      'open | insert:disc | mara: hold-disc-blank-side, grief, >disc',
      '1 | insert:printer | the bill slides out',
      '2 | low:road | mara: carry-printer-and-drop-it, anger, >road | by noon someone has planted mint in it',
    ],
  }),

  end('donors', 'Gifts', 'Intake yard', '05:50', 'light', 'warm', [
    ['Mara', 'One unplayed light turns the pumps once. It won’t come back. Only your own.', 'spire-live'],
    ['Woman', 'Can I have the handle after?'],
    ['Old man', 'And I’ll have the little door.'],
    ['Teo', 'Street and hill dry. The wall workshops are gone. Three hundred jobs.', 'pump'],
  ], {
    writing: ['TRAY of brass handles and little doors, each tied with a name'],
    stage: [
      'open | wide:yard | people queue with lanterns',
      '0 | cu:mara | mara: speak-into-microphone, grief, >queue',
      '1 | two:woman:mara | mara: unscrew-handle-with-screwdriver, grief, >woman',
      '3 | wide:yard | by noon the yard sounds like people trying out their keys',
    ],
  }),

  // The crossing
  end('carillon', 'A harbor you can hear', 'East crossing', '04:32', 'ferry', 'dawn', [
    ['Sil', s => nurseAboard(s)
      ? 'Got the nurse to the ward. You should see the knots she ties one-handed.'
      : pilotAboard(s) ? 'I’m going to pay that lad a proper wage.' : 'That awful cracked bell at the end? That’s us.', 'sil'],
    ['Teo', 'Every family off the water. Not one hull lost.', 'teo'],
    ['Teo', 'Our street went under at two, empty. The hill’s dry.', 'teo'],
    ['Mara', 'There’s a kid on the quay teaching the others the tune.'],
  ], {
    writing: ['A SHIP’S BELL with a crack in it, hung on the quay'],
    stage: [
      'open | wide:harbour | one boat at every bend; bells ring one after another',
      '0 | two:sil:mara | sil: ring-cracked-bell, warm, >mara',
      '2 | cu:teo | teo: count-on-fingers, warm, >mara',
      '3 | low:quay | children tap the tune on a railing',
    ],
  }),

  end('missing-bell', 'A space in the music', 'Mud flats', '05:17', 'storm', 'grief', [
    ['Mara', 'Our street’s under now. The hill’s dry. Count the bells.'],
    ['Pilot station', 'Two bells. There should be three. They’re turning toward the last one.'],
    ['Sil', s => nurseAboard(s)
      ? 'Your nurse is out on the mud. I need every pair of hands.'
      : pilotAboard(s) ? 'The lad’s marked a path. Step where he stepped.' : 'Rope’s on the pier. Hold it. That mud’s deep.', 'sil'],
    ['Mara', 'There’s a hand on my ankle. Alive. Furious.'],
  ], {
    writing: ['ELEVEN HULLS numbered in chalk on the mud'],
    stage: [
      'open | wide:flats | little boats piled on the mud at dawn, two upside down',
      '0 | cu:mara | mara: count-on-fingers, worry, >water',
      '2 | medium:sil | sil: throw-rope, fear, >mud',
      '3 | low:mud | mara: take-off-shoes-pull-hand, fear, >mud',
    ],
  }),

  end('chain', 'Port closed until spring', 'Harbor mouth', '11:26', 'gate', 'warm', [
    ['Old man', 'Our street’s under, but the chain caught every boat. No freight till spring.', 'ferry'],
    ['Woman', 'Twenty days of flour. Who gave the order?'],
    ['Mara', 'I did. And the hill’s dry. I know where their wheat is.', 'mara'],
  ], {
    writing: ['PORT CLOSED board', 'BREAD COMMITTEE, chalked, chair: M. VENN'],
    stage: [
      'open | wide:mouth | people come ashore hand over hand along the chain, palms black with grease',
      '1 | medium:crowd | woman: hold-empty-flour-sack, anger, >mara',
      '2 | cu:mara | mara: step-up-on-crate, tired, >crowd',
    ],
  }),

  // The market
  end('salt', 'A white line on the tile', 'Night market', '07:10', 'market', 'dawn', [
    ['Market porter', 'Out on the pans it went. Twelve streets dry, and the hill.'],
    ['Market porter', 'Every awning gone. Here’s the front key. I’m off to bed.', 'dawn'],
    ['Sil', 'Start at the high end, love. Or you’ll be here forever.', 'sil'],
  ], {
    writing: ['WHITE SALT LINE along the tiles'],
    stage: [
      'open | wide:arcade | both shutters up; the sea runs the empty arcade, thin as milk',
      '1 | two:porter:mara | porter: hand-over-key, tired, >mara',
      '2 | medium:sil | sil: lean-on-broom, warm, >mara ; mara: sweep, warm, >floor',
    ],
  }),

  end('aprons', 'Blue aprons', 'Old salt pans', '06:55', 'grief', 'grief', [
    ['Trader', 'Twelve streets drained, hill’s dry. The porter and seven of us went under.'],
    ['Trader', 'Two of those got out by the butcher’s stair. Cross them off.', 'market'],
    ['Trader', 'Now go and tell the other families. Then come back and do the rest with me.'],
    ['Mara', 'I’m going.'],
  ], {
    writing: ['LIST OF NAMES, two crossed out'],
    stage: [
      'open | insert:arcade | people climb the stalls; then the shutters are gone',
      '0 | two:trader:mara | trader: hold-list-in-blue-apron, grief, >mara ; mara: cover-mouth, grief, >trader',
      '1 | insert:list | trader: cross-two-names-on-the-wall-list, grief, >list ; mara: hand-on-shoulder, grief, >trader',
      '1 | two:trader:mara',
      '2 | two:trader:mara | trader: offer-the-list, warm, >mara ; mara: take-envelope, grief, >trader',
      '3 | wide:pans | mara: walk-toward-houses, grief, >houses ; trader: sit-down-on-crate, tired, >mara',
    ],
  }),

  end('paper', 'Householders', 'Records hall', '08:25', 'vault', 'hush', [
    ['Teo', 'Our street drained. Now the hill’s lawyers hold every lease.', 'market'],
    ['Mara', 'Then start at the water and work up. Who lived at number one?', 'spire-refuge'],
    ['Old man', 'I did. And her, next door. I’ll swear for her if she swears for me.'],
  ], {
    writing: ['CHAIRS in the square; a chalk board: NUMBER 1 — sworn by two neighbours'],
    stage: [
      'open | wide:hall | loose paper pours out of the back of the hall; the street drains so fast the gutters whistle',
      '1 | medium:square | mara: set-out-chairs, warm, >square',
      '2 | two:oldman:woman | oldman: take-womans-hand, warm, >mara',
    ],
  }),

  // The hospital steps
  end('orchard', 'An orchard on dry land', 'Hospital stairs', '05:22', 'ferry', 'warm', [
    ['Sil', 'Street’s under, hill’s dry. Get the trees off. Anyone can lift one.', 'spire-stairs'],
    ['Mara', 'I’ve got a spare room.', 'storm'],
    ['Sil', 'I know. I painted it.', 'sil'],
  ], {
    writing: ['ROW OF TUBS outside the ward; one ship’s wheel under Sil’s arm'],
    stage: [
      'open | wide:stairs | the boat folds round the railings; every patient crosses over her',
      '0 | medium:sil | sil: hand-down-trees, warm, >people',
      '1 | two:sil:mara | sil: hold-the-boats-wheel-under-arm, warm, >mara ; mara: offer-hand, warm, >sil',
    ],
  }),

  end('eleven-yards', 'What the boat measures', 'High road', '06:40', 'sil', 'grief', [
    ['Sil', 'You remember how long my boat is. Do you remember where I sleep?'],
    ['Porter', 'Your street’s under now. The hill’s dry.', 'storm'],
    ['Porter', 'Bottom flight went. Nine patients with it. She ferried all night.', 'storm'],
    ['Porter', 'She left this key for you. It’s for a locker on the quay.'],
  ], {
    writing: ['LOCKER: M. VENN, her things inside'],
    stage: [
      'open | insert:boat | the boat backs out; the barge comes too late',
      '0 | cu:sil | sil: back-away-from-rail, grief, >mara',
      '1 | medium:porter | porter: take-off-cap, grief, >mara',
      '3 | insert:key | porter: give-small-iron-key, grief, >mara',
    ],
  }),

  end('triage', 'One crossing', 'Fever ward', '04:07', 'ferry', 'hush', [
    ['Nurse', s => nurseAboard(s)
      ? 'Those who need air first. Those who can hold a rail, last.'
      : 'We put the walkers at the top of the list, so the boat could get away.', 'spire-stairs'],
    ['Nurse', s => nurseAboard(s)
      ? 'Every breathing machine got across. I stayed. I lost three toes.'
      : 'Twenty made the road. Four machines upstairs went quiet by morning.', 'storm'],
    ['Sil', 'Your street went under at two. The hill never got wet.', 'sil'],
    ['Sil', 'You keep that list, Mara. Both sides of it.', 'sil'],
  ], {
    writing: ['TWO-SIDED LIST in the nurse’s writing'],
    stage: [
      'open | wide:ward | one crossing; the stairs go down as the boat pulls away',
      '0 | two:nurse:mara | nurse: write-names, tired, >list',
      '2 | cu:sil | sil: look-away-over-water, grief, >water',
      '3 | insert:list | sil: fold-list-into-maras-hand, grief, >mara',
    ],
  }),

  // The hill
  end('lilies', 'Water lilies', 'Upper reservoir', '06:16', 'gate', 'dawn', [
    ['Hill keeper', 'Every lock on the hill opened. Your street’s barely ankle deep.'],
    ['Mara', 'I used to climb the wall just to see those lilies.', 'spire-crest'],
    ['Girl', 'You can have this one. I know where there’s hundreds.', 'market'],
  ], {
    writing: ['WINTER HOTEL sign over a queue for blankets in our market'],
    stage: [
      'open | insert:key | mara: turn-key, neutral, >lock | the ballroom of the hill hotel floods',
      '1 | medium:market | hill families queue for blankets',
      '2 | two:girl:mara | girl: take-lily-from-own-hair, warm, >mara ; mara: kneel, warm, >girl',
    ],
  }),

  end('impostor', 'A poor copy', 'South gate', '03:38', 'spire', 'grief', [
    ['Hill keeper', 'Do it again. Slower.'],
    ['Hill keeper', 'The real one rings at both ends. The hill stays shut and dry.'],
    ['Mara', 'Every house in our street. I can hear them go.', 'storm'],
  ], {
    writing: ['A SPOON in a handkerchief on the inquiry table'],
    stage: [
      'open | insert:spoon | mara: tap-call-sign-with-spoon, nervous, >lock',
      '1 | insert:phone | keeper: close-hill-locks, anger, >lock',
      '2 | wide:window | mara: hand-on-glass, grief, >window',
    ],
  }),

  end('pears', 'Winter stock', 'City orchard', '08:30', 'dawn', 'warm', [
    ['Old man', 'Thinnest just here. Put your spade in.'],
    ['Sil', 'Street and hill dry. Six trees lived. The pickers aren’t paid.', 'market'],
    ['Sil', 'I saved cuttings. Your mother used to buy this one.', 'sil'],
    ['Mara', 'Seven years till I eat another.'],
  ], {
    writing: ['ZINC TAG: a pear variety’s name'],
    stage: [
      'open | wide:orchard | gardeners with spades; a thousand pear trees take the sea in their roots; both wards dry',
      '1 | medium:sil | sil: kneel-by-dead-tree, grief, >tree',
      '2 | two:sil:mara | sil: hand-over-box-of-cuttings, warm, >mara',
    ],
  }),

  // The reserve circuit
  end('ninety', 'What ninety seconds buy', 'Lower gate', '05:00', 'light', 'hush', [
    ['Teo', 'Upper crew, hold. Middle, now. Lower, with me.', 'pump'],
    ['Teo', 'All clean. Street and hill dry. You never heard her, did you?', 'teo'],
    ['Teo', 'Tell me one about her I haven’t heard.'],
  ], {
    writing: ['EMPTY LANTERN, the glass clear, on the step between them'],
    stage: [
      'open | insert:socket | the seal curls like a black tongue; warm brass light',
      '0 | wide:gates | three even streams carry the water out to the pans',
      '1 | two:teo:mara | teo: bring-two-mugs-of-tea, warm, >mara ; mara: take-mug, grief, >teo',
    ],
  }),

  end('trickle', 'The lower crew', 'Pump house', '06:30', 'pump', 'grief', [
    ['Teo', 'Upper crew... can you... I can’t hear the...'],
    ['Clerk', 'Street’s under, miss, hill’s dry. Here’s his red pencil.', 'gate'],
    ['Clerk', 'Shall we put him in for a new light?', 'light'],
    ['Mara', 'No. Give him to me as he is.'],
  ], {
    writing: ['CANVAS SACK tagged T. VENN'],
    stage: [
      'open | insert:needle | the needle moves a hair; two gates open together',
      '1 | medium:desk | clerk: slide-canvas-sack, neutral, >mara ; mara: take-red-pencil, grief, >pencil',
      '2 | cu:clerk | clerk: hold-empty-lantern, neutral, >mara',
    ],
  }),

  end('seconds', 'A slow watch', 'City infirmary', '07:02', 'teo', 'warm', [
    ['Teo', 'Middle watch was twelve seconds slow. Took me off at the knee.', 'pump'],
    ['Teo', 'Street and hill stayed dry. I saw the gallery floor. Then they sacked me.'],
    ['Teo', 'Turns out I’m an awful swimmer.'],
  ], {
    writing: ['LETTER: RELEASED FROM PUMP DUTY'],
    stage: [
      'open | wide:gallery | the water divides cleanly',
      '0 | medium:bed | teo: lift-plaster-leg, tired, >mara',
      '2 | insert:lantern | mara: set-mums-lantern-by-his-bed, grief, >teo',
    ],
  }),

  // The chair
  end('caucus', 'A show of hands', 'Workers’ canteen', '09:15', 'ines', 'dawn', [
    ['Voss', 'Oda told me her children lived down there. I said I knew. I resign.', 'channel'],
    ['Woman', 'Street and hill stayed dry. Nobody runs those gates alone again. Hands.', 'spire-crest'],
    ['Voss', 'Am I allowed to vote?', 'dawn'],
  ], {
    writing: ['CANTEEN BOARD: CHAIR — nine names, none of them VOSS'],
    stage: [
      'open | wide:canteen | the crews elect a woman from the upper lock; the water goes to the reservoir',
      '1 | medium:crowd | hands go up all round the room',
      '2 | cu:voss | voss: raise-her-own-hand-from-the-back, tired, >room | first time in thirty years',
    ],
  }),

  end('office-hours', 'The director will see you now', 'City reception', '08:59', 'ines', 'grief', [
    ['Voss', 'This office stays open. All crews hold your posts.', 'channel'],
    ['Clerk', s => wasSigned(s)
      ? 'She read your name out. Our street flooded. The hill didn’t.'
      : 'She burned the vault to pump. Street and hill stayed dry.', s => wasSigned(s) ? 'storm' : 'vault'],
    ['Clerk', s => wasSigned(s)
      ? 'They’re coming up the hill with mud on their hands. Take a number.'
      : 'Three hundred families are asking for their lights. Take a number.', 'grief'],
  ], {
    writing: ['TICKET DISPENSER: NUMBER 301', 'DOOR: DIRECTOR VOSS'],
    stage: [
      'open | medium:reception | mara: take-numbered-ticket-and-sit, tired, >glass',
      '1 | two:clerk:mara | clerk: unfold-order-or-lift-basket, neutral, >mara',
      '2 | insert:glass | voss: take-off-coat, warm, >none | she has never looked so rested',
    ],
  }),

  end('successor', 'The next hand', 'Signal tower · one year later', '01:52', 'spire', 'hush', [
    ['Mara', 'That night I drowned the ferry yard. Street and hill held.'],
    ['Mara', 'Enough for a sea wall or a fleet. Not both.', 'ferry'],
    ['Courier', 'My children live down there.', 'mara'],
    ['Mara', 'I know their names.'],
  ], {
    writing: ['DOOR: DIRECTOR, the word ACTING scraped off', 'FRAMED PHOTO: a sunken ferry yard', 'DESK: two budgets, SEA WALL / FLEET'],
    stage: [
      'open | wide:tower | a year on ; mara: stir-tea-at-the-desk, tired, >papers',
      '0 | cu:mara | mara: look-at-photograph, grief, >papers',
      '1 | insert:papers | mara: hand-on-budgets, worry, >papers',
      '2 | medium:door | courier: walk-in-without-knocking-in-a-wet-coat, anger, >mara',
      '3 | cu:mara | mara: uncap-red-pencil, grief, >courier | the last line is the one Voss said to Mum',
    ],
  }),
];
