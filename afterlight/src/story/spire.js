import { archiveBeat, archiveFrame } from './archive.js';

// The spire has three live circuits. A missed cue hands the desk to another
// speaker, who can take the story onto a different circuit.
const wire = (id, label, to, extra = {}) => ({ id, label, to: 'spire-' + to, ...extra });

function split(id, label, test, yes, no, hint) {
  return [
    wire(id + '-yes', label, yes, { when: test, hint }),
    wire(id + '-no', label, no, { when: s => !test(s), hint }),
  ];
}

function scene(id, title, time, art, mood, lines, choices, seconds = 0) {
  return {
    id: 'spire-' + id, chapter: 5, title, place: 'Signal tower', time, art, mood, lines, choices,
    ...(seconds ? { seconds } : {}),
  };
}

function decision(id, title, time, art, mood, lines, choices) {
  return { ...scene(id, title, time, art, mood, lines, choices), chapter: 6 };
}

function end(id, title, place, time, art, mood, lines) {
  return { id: 'spire-' + id, chapter: 7, title, place, time, art, mood, lines, ending: true, choices: [] };
}

const onRecord = s => s.flags.spireRecord;
const wasSigned = s => s.flags.spireSigned;
const directorTookMic = s => s.flags.spirePatch === 'director';
const nurseAboard = s => s.flags.spirePassenger === 'nurse';
const pilotAboard = s => s.flags.spirePassenger === 'pilot';
const emergency = s => s.flags.spirePatch === 'exchange';

export const spire = [
  scene('entry', 'Every kitchen in the city', '01:52', 'spire', 'machine', [
    ['', s => archiveBeat('spire-entry', s), s => archiveFrame('spire-entry', s)],
    ['Ines', 'Black cord for the gate crews. Green for incoming calls. Red goes out to every kitchen in Bellweather.', 'channel'],
    ['Mara', 'How long do I have?', 'mara'],
    ['Ines', 'Until two thirteen. Then we’re a room with a view.', 'spire-witness'],
    ['', 'The order to flood Low Bell lies under her wrist. There’s an empty line for a witness.', 'spire-witness'],
  ], [
    wire('red', 'Tell the city about Oda', 'needle', { hint: 'Challenge the order on the air.' }),
    wire('green', 'Answer the switchboard', 'jack', { hint: 'Let the people below direct the rescue.' }),
    wire('black', 'Take the gate crews’ line', 'pledge', { hint: 'Decide where the water goes.' }),
  ]),

  scene('needle', 'A permanent copy', '01:55', 'spire-needle', 'hush', [
    ['Mara', 'Nine years ago, this office said my mother opened the sea gate on her own.', 'spire-live'],
    ['Mara', 'They’re going to open it again tonight. Same desk. Same hand.', 'spire-live'],
    ['', 'A steel point hovers above a disc of soft wax. The city clerk is waiting to cut a public record.'],
    ['Teo', 'Mara, I’ll talk to them. Just don’t put us in a cabinet where anyone can come and take us out.', 'teo'],
    ['Clerk', 'Ten seconds to the top of the disc, Miss Venn.'],
  ], [
    wire('cut', 'Lower the needle', 'case', { set: { spireRecord: true }, bond: { teo: -1 }, hint: 'Give the city a permanent record.' }),
    wire('private', 'Promise Teo there’ll be no copy', 'case', { set: { spireRecord: false }, bond: { teo: 1 } }),
    wire('slip', 'Ines takes the microphone', 'orders', { timeout: true, set: { spirePatch: 'director' } }),
  ], 10),

  scene('jack', 'A place on the Quince', '01:55', 'spire', 'rain', [
    ['', 'A green lamp winks. You push the plug home. Water slaps the other end of the line.'],
    ['Sil', 'I can take one more. A nurse with a case of dry dressings, or the boy who knows these channels.', 'sil'],
    ['Sil', 'Last time we did this run I had a chart. The chart’s under four feet of water.', 'ferry'],
    ['Nurse', 'I know the way to the fever ward. Thirty people in there and all their beds are on wheels.', 'spire-stairs'],
    ['Sil', 'You can see the whole bay, Mara. Pick for me.', 'sil'],
  ], [
    wire('pilot', 'Put the young pilot aboard', 'calls', { set: { spirePassenger: 'pilot' }, bond: { sil: 1 }, hint: 'Give Sil a guide through the shallows.' }),
    wire('nurse', 'Put the nurse aboard', 'calls', { set: { spirePassenger: 'nurse' }, bond: { sil: -1 }, hint: 'Reach the fever ward before the water.' }),
    wire('crossed', 'The exchange cuts across you', 'case', { timeout: true, set: { spirePatch: 'exchange', spireRecord: false } }),
  ], 13),

  scene('pledge', 'In the presence of', '01:55', 'spire-witness', 'tension', [
    ['Ines', 'There’s no time for a council. Two signatures will get a new order down to the gates. Mine and a witness.', 'channel'],
    ['Mara', 'The only thing on this paper is an order to drown my street.'],
    ['Ines', 'If you sign, I can amend it. You have my word.'],
    ['', 'The pen leaks on your glove. At the far end of the line a man is counting down to the next roll call.', 'spire'],
  ], [
    wire('witness', 'Sign beside Ines', 'orders', { set: { spireSigned: true }, bond: { ines: 1 }, hint: 'Trust her to change the order.' }),
    wire('refuse', 'Tear off the witness line', 'orders', { set: { spireSigned: false }, bond: { ines: -1 }, hint: 'Keep your name off the flood order.' }),
    wire('miss', 'Lose the gate crews’ line', 'calls', { timeout: true, set: { spirePatch: 'calls' } }),
  ], 14),

  scene('case', 'The city is listening', '02:02', 'spire', 'hush', [
    ['', s => emergency(s)
      ? 'The line jumps. Sil is gone. A woman at the exchange has put your name out to the city.'
      : onRecord(s) ? 'A tiny shaving of wax curls on the clerk’s cuff. Your brother hears the scrape and goes quiet.'
        : 'The clerk lifts both hands where you can see them. Teo takes a breath.', s => onRecord(s) ? 'spire-needle' : 'spire'],
    ['Clerk', s => emergency(s)
      ? 'You’re live, Miss Venn. Our disc has run out. What do you know about the last flood?'
      : 'For those just joining us, Mara Venn is speaking from the tower.'],
    ['Mara', 'I know who gave the order. She’s sitting here beside me.', 'spire-live'],
    ['Ines', 'Every hand on every wheel has stopped to listen to you. Use that.', 'spire-witness'],
    ['', 'The clerk mouths three names. The court. The pump room. The families at the vault.'],
  ], [
    wire('court', 'Ask the night court to intervene', 'stay'),
    wire('fitters', 'Give the floor to Teo', 'brother'),
    wire('families', 'Call the owners of the lights', 'claims'),
  ]),

  scene('calls', 'People who can see', '02:02', 'ferry', 'rain', [
    ['', s => s.flags.spirePatch === 'calls'
      ? 'The roll call ends without you. Ines pulls the black plug and hands you a fistful of green cords.'
      : nurseAboard(s) ? 'On the Quince, the nurse keeps a hand on Sil’s shoulder, talking her through the long channel to the ward.'
        : 'The young pilot gives Sil a heading in inches. You hear her laugh for the first time tonight.', s => s.flags.spirePatch === 'calls' ? 'spire' : 'ferry'],
    ['Mara', 'This is Mara at the tower. Tell me what you can see. One at a time.', 'spire-live'],
    ['Pilot station', 'Nothing. Every light on the crossing just went out.'],
    ['Market porter', 'The tide’s backing up behind the market shutters.', 'market'],
    ['Sil', 'Mara. I can see people on the hospital stairs. More every time I look.', 'spire-stairs'],
  ], [
    wire('channel', 'Mark a way across the bay', 'bells'),
    wire('market', 'Get the water out of the streets', 'shutters'),
    wire('stairs', 'Bring the patients down', 'bridge'),
  ]),

  scene('orders', 'A question of command', '02:02', 'spire', 'machine', [
    ['', s => directorTookMic(s)
      ? 'Your ten seconds go by. Ines draws the microphone to her and asks every gate crew to stand by.'
      : wasSigned(s) ? 'Ines folds your signature safely inside the order. The ink has left a mirror image of your name on hers.'
        : 'Ines puts the torn edge in her pocket. For a moment you think she might be smiling.', s => directorTookMic(s) ? 'channel' : 'spire'],
    ['Gatekeeper', 'We need a course for the water. Once it hits the fork, there’s no calling it back.', 'gate'],
    ['Ines', 'The reservoir would take the crest. But the hill has its own locks, its own officials.', 'channel'],
    ['Teo', 'Or put us through to the crews. We can divide the flow by hand if we can keep talking past the cut.', 'teo'],
    ['Mara', 'And if we tell the crews who gave the last order?'],
    ['Ines', 'Then I doubt they’ll take another one from me.', 'spire-witness'],
  ], [
    wire('hill', 'Order the hill to take the crest', 'seal'),
    wire('link', 'Keep the gate crews talking', 'reserve'),
    wire('office', 'Ask Ines to surrender command', 'office'),
  ]),

  // A challenge before the night court needs two contemporary originals.
  decision('stay', 'A second hand', '02:08', 'spire', 'tension', [
    ['Magistrate', 'I have the director’s dispatch. Show me the fitter’s copy of that old order and I can send tonight’s crest into the hill reservoir.'],
    ['Mara', 'The fitter was my mother. She kept a book. Red boards. A thumbprint in grease on every page.', 'spire-live'],
    ['', s => s.flags.ledger
      ? 'You open Oda’s notebook under the desk lamp. The last sheet has dried in little waves.'
      : 'You can see the page in your head. You know exactly how little that will count for.'],
    ['Ines', 'Or let me put a correction on the air. I’ll clear her name if you let the crews get on with their work.', 'spire-witness'],
    ['Magistrate', 'If you petition and fail, the director’s order goes through at once. Decide.'],
  ], [
    ...split('file', 'Petition to stop the flood order', s => s.flags.ledger, 'injunction', 'dismissed', 'The court needs the fitter’s original book.'),
    wire('name', 'Trade the challenge for a correction', 'correction'),
  ]),

  decision('brother', 'Your brother’s good name', '02:09', 'pump', 'tension', [
    ['Teo', 'I’ve got six fitters here with their hands on the hill bypass. Nobody wants to be the first to turn.', 'teo'],
    ['Mara', 'What if the whole city could hear you give the word?', 'spire-live'],
    ['Teo', 'Then they could follow me. And the court would only need one name.'],
    ['', s => {
      const desk = onRecord(s) ? 'The groove in the wax is two fingers from the middle.' : 'The clerk takes his fingers off the keys.';
      return desk + (s.flags.key ? ' The ink on your key tag comes off on your thumb.' : ' The authority key hangs from Ines’s belt.');
    }, s => onRecord(s) ? 'spire-needle' : 'spire'],
    ['Teo', 'You used to tell them it was you who broke the window. Every single time.', 'teo'],
  ], [
    ...split('lead', 'Ask Teo to lead them on air', s => s.bonds.teo >= 1, 'first-turn', 'window', 'He would have to put his name to it.'),
    wire('mine', 'Give the order in your own name', 'voice'),
  ]),

  decision('claims', 'Proof of kinship', '02:10', 'vault', 'hush', [
    ['Clerk', 'The sump’s short a hundred and nine lights. That’s the last rack. Every family on it is at the vault asking for theirs back.'],
    ['Mara', 'Take their claims over the wire. A name and a next of kin. I can witness.', 'spire-live'],
    ['Clerk', 'If we can keep a copy. The second the current goes, every disputed light becomes fuel.'],
    ['', s => onRecord(s)
      ? 'You turn the disc. There’s just room on the other side.'
      : 'The last blank went into the clerk’s locked drawer. The key has gone home in a waistcoat.', s => onRecord(s) ? 'spire-needle' : 'spire'],
    ['Ines', 'If they take those lights home, the sump stalls. Ask for volunteers. Tell them exactly what a light will buy.', 'channel'],
  ], [
    ...split('claims', 'Invite the families to make claims', onRecord, 'homecoming', 'lost-names', 'The claims must survive the power cut.'),
    wire('ask', 'Ask for lights to run the sump', 'donors'),
  ]),

  decision('bells', 'Soundings', '02:08', 'ferry', 'rain', [
    ['Pilot station', 'The crossing’s full of little boats. They’re going round and round by the sound of their own engines.'],
    ['Mara', 'Post a boat at every turn. Have them ring their bells one after the other.', 'spire-live'],
    ['', s => s.flags.fleet
      ? 'All along the quay you see running lights. The volunteers have kept steam up.'
      : 'The volunteer berths are dark. Only the two pilot boats answer you.'],
    ['Pilot station', 'Or we tow the old chain boom across and let them grab on. It’ll close the port for months.', 'gate'],
  ], [
    ...split('guide', 'Set a line of bells', s => s.flags.fleet, 'carillon', 'missing-bell', 'Every bend needs a boat.'),
    wire('chain', 'Haul the boom across the harbor', 'chain'),
  ]),

  decision('shutters', 'The arcade', '02:09', 'market', 'storm', [
    ['Market porter', 'If I lift both shutters the tide’ll go straight through the arcade and out to the old salt pans.'],
    ['Mara', 'Can you walk it first? See if anyone’s inside?', 'spire-live'],
    ['Market porter', 'It’s half a mile of stalls, love. I’ve got three minutes.'],
    ['', s => s.flags.evacuated
      ? 'You find the chalk tick beside the market on the evacuation board. It’s clear.'
      : 'The market’s square on the evacuation board is blank. You can still hear somebody calling the price of eggs.'],
    ['Ines', 'The other way out is through the records hall. Your office, Mara. Every deed in Low Bell.', 'vault'],
  ], [
    ...split('arcade', 'Send the water through the market', s => s.flags.evacuated, 'salt', 'aprons', 'The arcade will fill to the rafters.'),
    wire('office', 'Open the doors of the records hall', 'paper'),
  ]),

  decision('bridge', 'The last landing', '02:11', 'spire-stairs', 'storm', [
    ['', 'The hospital stairs end ten yards from the high road. In the gap, the tide tears the tops off the parking meters.'],
    ['Sil', s => nurseAboard(s)
      ? 'Your nurse has the whole ward on the steps. We’ve got them down this far.'
      : 'They’re bringing them out on mattresses. Even the ones who can walk are shaking too hard.', 'sil'],
    ['Mara', 'The Quince is eleven yards long. If you put her across the gap, they could walk straight over.', 'spire-live'],
    ['Sil', 'The minute she goes broadside she’s scrap. That’s my house, Mara. My trees.', 'sil'],
    ['', 'Her other way in is bow first. She can take one load, then the stairs will be gone.', 'ferry'],
  ], [
    ...split('beach', 'Ask Sil to make a bridge of her boat', s => s.bonds.sil >= 1, 'orchard', 'eleven-yards', 'She would have to give up her home.'),
    wire('load', 'Send her in for one load', 'triage'),
  ]),

  decision('seal', 'The hill’s private water', '02:09', 'gate', 'machine', [
    ['Hill keeper', 'I won’t open the reservoir on a voice. Send the director’s seal down the wire.'],
    ['', 'Under the desk is a brass lock. One turn sends the office call sign to every gate on the hill.', 'spire'],
    ['', s => s.flags.key
      ? 'You feel the teeth of the authority key through your coat.'
      : 'The hook for the authority key is bare. You could try tapping out the call sign by hand.', s => s.flags.key ? 'order' : 'spire'],
    ['Ines', 'There’s a public way in. Ask the gardeners to cut the banks. Salt water will take the whole orchard.', 'channel'],
  ], [
    ...split('signal', 'Send the director’s call sign', s => s.flags.key, 'lilies', 'impostor', 'The hill knows the sound of the lock.'),
    wire('banks', 'Ask the gardeners to cut the banks', 'pears'),
  ]),

  decision('reserve', 'The small hours', '02:11', 'light', 'hush', [
    ['Teo', 'When the power goes I need another ninety seconds of voice. Three crews, opening in turn.', 'teo'],
    ['', 'The reserve socket by the desk is the size and shape of a lantern foot. You take out your mother’s light.'],
    ['', s => s.flags.light === 'sealed'
      ? 'The seal is whole. Enough charge for the job. You will never hear her last words.'
      : 'The seal is broken. After a replay a light gives only a trickle. The needle might move.'],
    ['Ines', 'We can fall back on the hand clocks. If one runs slow, the lower crew will be caught between gates.', 'ines'],
    ['Teo', 'I’m on the lower crew. Just so you know.', 'teo'],
  ], [
    ...split('burn', 'Put Oda’s light in the socket', s => s.flags.light === 'sealed', 'ninety', 'trickle', 'Only an unplayed light can hold the circuit.'),
    wire('clock', 'Keep her light and set the clocks', 'seconds'),
  ]),

  decision('office', 'An empty chair', '02:10', 'ines', 'hush', [
    ['Mara', 'Tell them whose order it was. Ask the gate crews to elect someone. You have three minutes.', 'spire-witness'],
    ['Ines', 'You know what I remember about your mother? She’d split a sandwich down to the last currant. Two equal halves.'],
    ['Ines', 'I could never do it. I always knew which half was mine.'],
    ['', s => wasSigned(s)
      ? 'Your two signatures are dry now. The order is good for as long as Ines holds office.'
      : 'An unsigned order. If the crews can’t choose a chief, each gate will act alone.', 'spire'],
    ['Mara', 'There’s another way. You could just hand the office to me.', 'spire-witness'],
    ['Ines', 'I can name you acting director. There’s one channel you could open alone. The depot. It’ll save Low Bell and sink the whole ferry fleet.', 'channel'],
  ], [
    ...split('confess', 'Leave Ines alone at the microphone', s => s.bonds.ines >= 1, 'caucus', 'office-hours', 'Trust her to give up command.'),
    wire('appoint', 'Take the chair yourself', 'successor', { hint: 'Send the tide through the ferry depot.' }),
  ]),

  // The night court
  end('injunction', 'A thumb in red ink', 'Night court', '06:20', 'dawn', 'dawn', [
    ['', 'The magistrate holds the two pages up to the light. Oda has copied even the mistake in the date.'],
    ['Magistrate', 'Stay granted. Open the reservoir. Bring me the director.', 'spire-crest'],
    ['', 'At dawn the hill is a lake with chimneys. In Low Bell they’re putting the doors back on the shops.', 'market'],
    ['', 'The clerk offers you a pad of red ink. The first witness in the case against Works has to leave a print.'],
    ['', 'You put yours beside your mother’s.', 'light'],
  ]),

  end('dismissed', 'Inadmissible', 'South viaduct', '04:16', 'spire-refuge', 'grief', [
    ['Magistrate', 'A memory of a page is not a page, Miss Venn. Proceed.', 'spire'],
    ['', 'The sea gate opens. By the time you get down the tower stairs, your street ends at the fourth floor.', 'gate'],
    ['', 'Under the viaduct a line of people wait to describe the rooms they’ve lost. The clerk has no forms for this.'],
    ['Mara', 'I’ve got the backs of some envelopes.'],
    ['', 'By morning you’ve drawn the neighborhood from memory, down to which doors stuck.'],
  ]),

  end('correction', 'For the avoidance of doubt', 'Low Bell ferry stop', '07:40', 'ferry', 'grief', [
    ['Ines', 'Oda Venn acted under my express direction. The finding against her is withdrawn.', 'channel'],
    ['', 'The crews finish opening Low Bell while she’s still speaking. At dawn the power comes back. The correction runs every fifteen minutes.'],
    ['', 'At the ferry stop Teo passes you a bundle of dry clothes. His good trousers. A shirt with his name in the collar.', 'teo'],
    ['Teo', 'There. We got what we came for.'],
    ['', 'Across the water a loudspeaker at the top of a lamppost clears your mother’s name again.'],
  ]),

  // The fitters
  end('first-turn', 'Six pairs of hands', 'Hill bypass', '05:35', 'pump', 'dawn', [
    ['Teo', 'This is Teo Venn. On my count. One. Two.'],
    ['', 'On three the bypass wheel moves for the first time in forty years. Water bursts through the marble floor of the hill baths.', 'gate'],
    ['', 'The fitters keep Low Bell dry. At dawn the constable comes down for the one who gave the order.'],
    ['', 'Six people step out of the engine house with both hands up.'],
    ['Teo', 'She’s just gone back to get a bigger car.', 'teo'],
  ]),

  end('window', 'The sound of a window', 'Engine house', '03:05', 'teo', 'grief', [
    ['Teo', 'You picked a hell of a time to stop taking the blame.'],
    ['', 'Over the air you hear glass break. Teo has put the handset through the window. The fitters leave the bypass shut.', 'pump'],
    ['', 'Low Bell fills. The workers climb out through the broken pane and pull the people on the roof after them.'],
    ['', 'You find him tying a strip of red sleeve around a stranger’s palm. He moves along the ledge to let you sit.'],
    ['Teo', 'Hold this end.'],
  ]),

  end('voice', 'The woman who gave the order', 'East holding room', '08:12', 'mara', 'hush', [
    ['Mara', 'My name is Mara Venn. Open the hill bypass. Anyone asks, I told you to.', 'spire-live'],
    ['', 'The fitters turn. Seawater pours into the private gardens above Low Bell. Down below, the tram is running by six.', 'spire-crest'],
    ['', s => s.flags.key
      ? 'You show your signed key tag. The constable lets all six fitters go. You stay to give evidence. The woman taking your coat reads the name on your bag.'
      : 'They arrest you for assuming an office you do not hold. The woman taking your coat looks at the name on your bag.'],
    ['Attendant', 'You’re the second Venn we’ve had in this room.'],
    ['', 'You ask her to get a pencil. You have questions about the first.'],
  ]),

  // The registry
  end('homecoming', 'The hundred and ninth name', 'Vault steps', '06:04', 'vault', 'warm', [
    ['', 'The last claim runs into the paper label at the center of the disc. A hundred and nine lights are untouchable.', 'spire-needle'],
    ['', 'Without them, the sump stalls. The water comes up to the station clock. Everyone spends the night on the hill.', 'storm'],
    ['', 'In the morning the families come down the steps with their lights. The last one is an old man with a lamp in a string bag.'],
    ['Old man', 'I’d forgotten how little my father weighed.', 'light'],
    ['', 'You carry his groceries to the boat.'],
  ]),

  end('lost-names', 'The blank side', 'Office of Returns', '09:00', 'light', 'grief', [
    ['', 'For two minutes you hold an entire family tree in your head. Then the power goes and the clerk asks for the disc.'],
    ['', 'The disputed lights go into the sump. Low Bell wakes to dry floors and a block of empty brass cases.', 'vault'],
    ['', 'At nine, the first bill for another year of storage slides out of the office printer.'],
    ['', 'You carry the machine downstairs and leave it in the middle of the road. By lunch somebody has planted mint in it.', 'market'],
  ]),

  end('donors', 'Gifts in kind', 'Intake yard', '05:50', 'light', 'warm', [
    ['Mara', 'One unplayed light gives the sump a turn. It won’t come back. Please only bring your own.', 'spire-live'],
    ['', 'The first woman asks if she can have the handle afterward. The next man wants the little door.'],
    ['', 'There are enough turns to drain the tenements. The workshops by the wall are lost, along with three hundred winter jobs.', 'pump'],
    ['', 'You spend the morning with a screwdriver, making good on every promise.'],
    ['', 'By noon the yard sounds like a hundred different people trying out their keys.'],
  ]),

  // The crossing
  end('carillon', 'A harbor you can hear', 'East crossing', '04:32', 'ferry', 'dawn', [
    ['', 'First a little brass ping. Then the deep voice of a lighter. Then a cracked bell that sounds like a pan falling down stairs.'],
    ['', 'One boat for every bend. The volunteers bring the last families through the black water without losing a hull.', 'dawn'],
    ['Sil', s => nurseAboard(s)
      ? 'We got the nurse to the ward. You should see the knots she ties with one hand.'
      : pilotAboard(s) ? 'I’m going to pay that kid a proper wage.' : 'That awful one at the end? That’s us. That’s the Quince.', 'sil'],
    ['', 'Low Bell will have to be rebuilt. Before the sun comes up, someone on the quay is teaching the children the tune.'],
  ]),

  end('missing-bell', 'A space in the music', 'Mud flats', '05:17', 'storm', 'grief', [
    ['', 'Two bells ring. Out beyond the second bend there should be a third. The little boats keep turning toward the last sound they heard.'],
    ['', 'By dawn eleven are piled on the mud flats. Two are upside down.', 'ferry'],
    ['Sil', s => nurseAboard(s)
      ? 'Your nurse is out on the mud with a bag of dressings. I need every pair of hands.'
      : pilotAboard(s) ? 'The boy’s marked a path across the mud. Step where he stepped.' : 'I’ve tied a rope to the pier. Hold on to it. The mud’s deep.', 'sil'],
    ['', 'You leave your shoes in the first ten yards. In the next ten you find a hand, alive and furious, gripping your ankle.'],
  ]),

  end('chain', 'Port closed until spring', 'Harbor mouth', '11:26', 'gate', 'warm', [
    ['', 'The boom catches every drifting boat in the bay. People come ashore hand over hand, palms black with grease.'],
    ['', 'At low tide the chain settles eight feet deep in the channel. No freight will pass it for a season.', 'ferry'],
    ['', 'By eleven the bakers have counted the flour. Twenty days. In the crowd somebody calls for the woman who gave the order.'],
    ['Mara', 'I know where the hill keeps its winter wheat.', 'mara'],
    ['', 'It’s the first meeting of the bread committee. You spend the next four months chairing it.'],
  ]),

  // The market
  end('salt', 'A white line on the tile', 'Night market', '07:10', 'market', 'dawn', [
    ['', 'Both shutters go up. The sea runs the length of the empty arcade and spreads across the salt pans, thin as milk.'],
    ['', 'All twelve streets behind it are spared. The market loses a winter’s stock and every stitch of its striped awnings.', 'dawn'],
    ['', 'The porter hands you the front key and goes home to bed. You find a broom behind a pillar.'],
    ['Sil', 'Start at the high end. Otherwise, love, you’re going to be here forever.', 'sil'],
  ]),

  end('aprons', 'Blue aprons', 'Old salt pans', '06:55', 'grief', 'grief', [
    ['', 'For a second the arcade is bright from end to end. You see people climbing the stalls. Then the shutters disappear.'],
    ['', 'Twelve streets drain. The porter and seven traders go out with the water.', 'market'],
    ['', 'At the pans a woman in a blue apron takes the list from you. She crosses off two names. They got out by the butcher’s stair.'],
    ['Trader', 'Now you go and tell those two families. Then you come back and do the others with me.'],
    ['', 'You go.'],
  ]),

  end('paper', 'Householders', 'Records hall', '08:25', 'vault', 'hush', [
    ['', 'A wave of loose paper comes out the back of the hall. The street drains so fast the gutters whistle.'],
    ['', 'By breakfast the hill’s solicitors have arrived. They have excellent copies of the leases. Nobody has a copy of a deed.', 'market'],
    ['', 'You take the chairs out of the ruined office and line them up in the square.'],
    ['Mara', 'We’ll start at the water and work uphill. Who knows who lived at number one?', 'spire-refuge'],
    ['', 'It takes eleven months of neighbors swearing for neighbors to put Low Bell back in its own hands.'],
  ]),

  // The hospital steps
  end('orchard', 'An orchard on dry land', 'Hospital stairs', '05:22', 'ferry', 'warm', [
    ['Sil', 'Get the trees off first. They’re in tubs. Anyone can lift one.', 'spire-stairs'],
    ['', 'She puts the Quince across the gap. The hull folds around the railings. Every patient makes the crossing.', 'storm'],
    ['', 'At dawn a row of small trees stands outside the ward on the high road. Sil has the wheel of her boat under one arm.', 'sil'],
    ['Mara', 'I’ve got a spare room.'],
    ['Sil', 'I know. I painted it.'],
  ]),

  end('eleven-yards', 'What the boat measures', 'High road', '06:40', 'sil', 'grief', [
    ['Sil', 'You remember the length of my boat. Do you remember where I sleep?'],
    ['', 'The Quince backs out. By the time a barge comes up, the bottom flight is gone. Nine patients have gone with it.', 'storm'],
    ['', 'Sil spends the night ferrying survivors to the hill. At sunrise she leaves a small iron key with the porter for you.'],
    ['', 'It opens a locker on the quay. Inside, every last thing of yours that was still on the boat.'],
  ]),

  end('triage', 'One crossing', 'Fever ward', '04:07', 'ferry', 'hush', [
    ['', s => nurseAboard(s)
      ? 'The nurse makes the list. The people who need air first. The ones who can hold on to the rail, last.'
      : 'A young orderly makes the list. He puts the people who can walk at the top so he can get the boat away in time.', 'spire-stairs'],
    ['', 'One crossing. The stairs go down as the Quince pulls clear. The people left upstairs spend two nights without heat.', 'storm'],
    ['', s => nurseAboard(s)
      ? 'All the breathing machines make it across. The nurse stays behind and loses three toes to the cold.'
      : 'Sil brings twenty people to the high road. In the morning four breathing machines upstairs fall silent.'],
    ['Sil', 'I want you to keep that list, Mara. Both sides of it.', 'sil'],
  ]),

  // The hill
  end('lilies', 'Water lilies', 'Upper reservoir', '06:16', 'gate', 'dawn', [
    ['', 'You turn the key. Three clean notes. Every lock on the hill lifts at once.'],
    ['', 'The reservoir takes the crest and the ballroom of the Winter Hotel. Down in Low Bell the water hardly reaches the curbs.', 'spire-crest'],
    ['', 'By six, families from the hotel are queuing in the market for blankets. A girl has a water lily caught in her hair.', 'market'],
    ['Mara', 'I used to climb the wall just to see those.', 'mara'],
    ['Girl', 'You can have it. I know where there’s hundreds.', 'dawn'],
  ]),

  end('impostor', 'A poor imitation', 'South gate', '03:38', 'spire', 'grief', [
    ['', 'You tap the three notes with the heel of a spoon. The keeper lets you do it twice.'],
    ['Hill keeper', 'The real one rings at both ends, miss.'],
    ['', 'He closes the hill locks. The crest spends itself on Low Bell. In the tower you can feel each row of houses give.', 'storm'],
    ['', 'At the inquiry he brings the spoon in a handkerchief. It is the only thing the court will let you keep from that room.'],
  ]),

  end('pears', 'Winter stock', 'Municipal orchard', '08:30', 'dawn', 'warm', [
    ['', 'The gardeners are already out with spades. A man in carpet slippers shows them where the bank is thinnest.'],
    ['', 'A thousand pear trees take the sea in their roots. By morning both wards are dry. By spring only six trees will put out a leaf.'],
    ['', 'Two hundred pickers lose a season’s wages. All over Low Bell, the cheap winter fruit comes off the school menus.', 'market'],
    ['', 'Sil comes up the hill with a box of cuttings. The gardeners have saved the names of the varieties on little zinc tags.', 'sil'],
    ['Sil', 'Here. Your mother used to buy this one.'],
    ['', 'It will be seven years before you eat another.'],
  ]),

  // The reserve circuit
  end('ninety', 'What ninety seconds buy', 'Lower gate', '05:00', 'light', 'hush', [
    ['', 'For a heartbeat the entire tower smells of warm brass. The seal curls up like a little black tongue.'],
    ['Teo', 'Upper crew, hold. Middle, now. Lower, with me.', 'pump'],
    ['', 'Three even streams carry the crest out to the pans. The last thing the light gives you is the sound of your brother breathing.'],
    ['', 'He comes to find you with two cups of tea. Between you, on the step, the glass is perfectly clear.', 'teo'],
    ['Teo', 'Tell me one about her I haven’t heard.'],
  ]),

  end('trickle', 'The lower crew', 'Pump gallery', '06:30', 'pump', 'grief', [
    ['', 'The needle moves the width of a hair. Teo says “Upper crew” and the voice goes out of the wire.'],
    ['', 'Two gates open together. The crest misses the houses and folds the lower gallery flat against the wall.', 'gate'],
    ['', 'At six they give you a canvas sack with your brother’s things. There’s a red pencil in the pocket of his good coat.'],
    ['', 'A clerk at the next desk is filling out papers for a new light.', 'light'],
    ['Mara', 'No. Give him to me as he is.'],
  ]),

  end('seconds', 'A slow watch', 'Works infirmary', '07:02', 'teo', 'warm', [
    ['', 'The middle crew’s clock is twelve seconds slow. The wash catches Teo at the knee before the last gate clears.'],
    ['', 'The water divides cleanly. For the first time in his working life your brother can see the floor of the lower gallery.', 'pump'],
    ['', 'He wakes up in the infirmary with a leg in plaster and a letter releasing him from pump duty.'],
    ['Teo', 'Turns out I’m an awful swimmer.'],
    ['', 'You put your mother’s light by the bed, where he can reach it.'],
  ]),

  // The chair
  end('caucus', 'A show of hands', 'Workers’ canteen', '09:15', 'ines', 'dawn', [
    ['Ines', 'Oda told me her children lived down there. I told her I knew their names. I resign as of this minute.', 'channel'],
    ['', 'The crews elect a woman from the upper lock. She sends the crest into the reservoir and the hill’s carriage tunnels.', 'spire-crest'],
    ['', 'At nine she calls a second vote in the canteen. This one is on whether the gates should ever answer to one person again.'],
    ['', 'Ines is at the back, waiting to speak. For the first time in thirty years she has to put her hand up.', 'dawn'],
  ]),

  end('office-hours', 'The director will see you now', 'Works reception', '08:59', 'ines', 'grief', [
    ['Ines', 'This office will remain open throughout the emergency. All crews are to hold their posts.', 'channel'],
    ['', s => wasSigned(s)
      ? 'She unfolds your joint order. Low Bell is full to the tram wires by the time she reads out your name.'
      : directorTookMic(s)
        ? 'She orders the sump fed from the vault. The clerks carry the lights down in laundry baskets, six at a time.'
        : 'Ines reaches into her pocket. On the back of the witness line you tore off, she writes an order to feed the sump from the vault.', s => wasSigned(s) ? 'storm' : 'vault'],
    ['', s => wasSigned(s)
      ? 'At nine the dispossessed come up the hill with the mud still on their hands.'
      : directorTookMic(s)
        ? 'At nine, three hundred families queue with their keys. Someone’s painted your words on a bedsheet in boot polish. Same desk. Same hand.'
        : 'At nine, three hundred families arrive to ask for the final moments of their dead.', s => wasSigned(s) ? 'grief' : 'ep-spire-returns'],
    ['', 'You take a numbered ticket and sit down. Through the glass you can see Ines taking off her coat.'],
    ['', 'You have never seen her look so rested.'],
  ]),

  end('successor', 'The next hand', 'Signal tower · One year later', '01:52', 'spire', 'hush', [
    ['', 'The night Ines named you acting director, you sent the tide through the municipal depot. Low Bell lived. Its ferries went to the bottom.', 'ferry'],
    ['', 'It’s the last night of winter again. You’re back in the tower. They’ve taken the word “acting” off the door.'],
    ['', 'The new estimates lie open on your desk. Enough money for a breakwater or a fleet. The spoon in your tea keeps time.'],
    ['', 'A courier in a wet coat comes in without knocking.', 'mara'],
    ['Courier', 'My children live down there.'],
  ]),
];
