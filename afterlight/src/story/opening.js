// The overnight shift. These decisions stay live across all three stations.
const go = (id, label, to, effect = {}) => ({ id, label, to, ...effect });
const step = (id, label, to, effect = {}) => [go(id, label, to, effect)];
const scene = (id, chapter, title, place, time, art, mood, lines, choices, options = {}) =>
  ({ id, chapter, title, place, time, art, mood, lines, choices, ...options });
const hasVoice = s => s.flags.light === 'played';

export const opening = [
  scene('returns', 1, 'The last post', 'Bellweather · South Quay', '01:06', 'quince-arrival', 'rain', [
    ['', 'The dead go home on the last ferry. Tonight, one of them is addressed to you.'],
    ['Sil', 'Mara Venn. Nine years I’ve been running this boat. First time I’ve had a parcel for the postwoman.', 'crossing'],
    ['', 'Sil sets the light back in the open night bag. Something inside knocks three times.', 'light'],
    ['Mara', 'That’s how my mother used to come in.', 'mara'],
  ], [
    go('seam', 'Take the hidden notebook', 'notebook', { set: { ledger: true } }),
    go('brass', 'Lift out the lantern', 'postage', { set: { ledger: false } }),
  ], { interaction: 'satchel', cue: 'horn' }),

  scene('notebook', 1, 'Under the lining', 'The Quince · foredeck', '01:08', 'light', 'hush', [
    ['', 'The red pencil catches on a loose stitch. You pull a little book from the lining. Your mother’s shift ledger.'],
    ['Mara', '“Low Bell sea gate. Open on the order of Director Voss.” There’s her signature. And Mum’s underneath.', 'mara'],
    ['Sil', 'The inquest said your mother did it alone. My father went to his grave believing that.', 'crossing'],
    ['', 'Between the last two pages, a receipt for one afterlight. Oda Venn. Returned eight years late.', 'light'],
  ], step('look', 'Read the tag on the lantern', 'wick'), { cue: 'door' }),

  scene('postage', 1, 'A family debt', 'The Quince · foredeck', '01:08', 'light', 'hush', [
    ['', 'You lift the light clear. The night bag goes back down the chute before you see the slash in the lining.'],
    ['Mara', 'Eight years’ storage, payable on delivery. Sil, I buried my mother nine years ago.', 'mara'],
    ['Sil', 'I remember. You wore my good shoes.', 'hands'],
    ['', 'She has the grace to look away while you work out what you owe.', 'crossing'],
  ], step('turn', 'Turn the lantern over', 'wick'), { cue: 'door' }),

  scene('wick', 1, 'Ninety seconds', 'The Quince · wheelhouse', '01:10', 'light', 'warm', [
    ['', 'Every afterlight holds the last ninety seconds of a life. By law the city may borrow its charge for one year.'],
    ['Sil', 'You can play her as often as you like. But the first time spends the charge. Right now she could start a ferry.', 'sil-helm'],
    ['Mara', 'Teo was eighteen when she died. We said we’d listen together.', 'mara'],
    ['Sil', 'And if this is the last quiet minute you get?', 'sil-helm'],
  ], [
    go('listen', 'Break the seal', 'recording', { hint: 'Listen to Oda now.', set: { light: 'played' } }),
    go('keep', 'Keep your promise to Teo', 'sealed', { hint: 'Leave the full charge intact.', set: { light: 'sealed' } }),
  ], { prompt: 'Your mother’s last ninety seconds', interaction: 'lantern' }),

  scene('recording', 1, 'The good swimmer', 'Low Bell · nine years ago', '01:11', 'memory', 'hush', [
    ['', 'You release the catch. The deck falls away. You taste a pencil stub and the cold metal of a whistle.'],
    ['Oda', 'My children live down there.'],
    ['Ines', 'I know their names. Open Low Bell.', 'oldgate'],
    ['', 'A wheel turns. Water comes up over the boots you can feel on your own feet.'],
    ['Oda', 'Teo. If you get the chance, be an awful swimmer.', 'memory'],
    ['', 'Her old joke. The city never lets a good swimmer leave the pumps.', 'mara'],
  ], step('return', 'Find Sil’s hand', 'wake'), { cue: 'lantern' }),

  scene('sealed', 1, 'The best china', 'The Quince · foredeck', '01:11', 'mara', 'hush', [
    ['Mara', 'When we were little we had these two cups. White china, gold rims. For special occasions.'],
    ['Sil', 'I remember those. You could see the light through them.', 'hands'],
    ['Mara', 'Teo and I smashed them the week after the flood. We’d never had a drink out of either one.'],
    ['', 'You wrap Oda in your scarf. For once you want your brother there when you open something.', 'light'],
  ], step('deck', 'Join Sil at the rail', 'wake')),

  scene('wake', 2, 'An old address', 'South channel', '01:14', 'quince-wake', 'rain', [
    ['Sil', 'Listen to the harbor.'],
    ['', 'Three long blasts. A voice on the ferry band gives the breakwater sixty minutes, then corrects itself.', 'storm'],
    ['Harbor master', 'Breach expected at two thirteen. Emergency berth for Works crews only.', 'radio'],
    ['Sil', 'Your office wants you up on the hill. I can take you. Or we do what we used to do.', 'hands'],
    ['Mara', 'Get each other into trouble?'],
  ], [
    go('ours', '“Let’s go home, Sil.”', 'home', { bond: { sil: 1 }, hint: 'Trust her with the crossing to Low Bell.' }),
    go('job', '“I’m still on the clock.”', 'uniform', { bond: { sil: -1 }, hint: 'Requisition the ferry for Works.' }),
  ], { cue: 'horn' }),

  scene('home', 2, 'Half the bed', 'The Quince · wheelhouse', '01:16', 'hands', 'warm', [
    ['Sil', 'You know you still get post at my place?'],
    ['Mara', 'I know. I put it there.', 'quince-home'],
    ['', 'For one second she looks exactly as she did that first morning, astonished at how little bed you’d left her.', 'quince-home'],
    ['Sil', 'My wheelhouse is yours. Wake the boats up.', 'radio'],
  ], step('band', 'Switch on the shortwave', 'call')),

  scene('uniform', 2, 'The paper boat', 'The Quince · wheelhouse', '01:16', 'sil-helm', 'rain', [
    ['', 'Sil holds out a wet palm. You give her a requisition slip with your own name on the bottom.'],
    ['Sil', 'Well. There’s the first thing you’ve signed for me in two years.', 'sil-helm'],
    ['', 'She folds the slip into a paper boat and sets it afloat in the drip tray.', 'hands'],
    ['Sil', 'Go on, then. Call up your fleet.', 'radio'],
  ], step('band', 'Switch on the shortwave', 'call')),

  scene('call', 2, 'The volunteer band', 'The Quince · wheelhouse', '01:18', 'radio', 'machine', [
    ['Sil', 'Six four two zero. That’s where the little boats talk to each other.'],
    ['Mara', 'Will they come out in this?', 'mara'],
    ['Sil', 'If you can catch them before we go under the bridge.', 'sil-helm'],
  ], [
    go('signal', 'Reach the volunteer boats', 'answer', { set: { fleet: true } }),
    go('leave', 'Leave the band quiet', 'quiet', { set: { fleet: false } }),
    go('miss', 'Lose the signal', 'static', { set: { fleet: false }, timeout: true }),
  ], { seconds: 22, interaction: 'tuner', cue: 'radio' }),

  scene('answer', 2, 'Six names', 'Pillar Bridge', '01:19', 'radio', 'warm', [
    ['Mara', 'This is the Quince. We’re looking for anyone who can float a door.'],
    ['', 'A cough. Another. Six skippers give you six names. The seventh is a woman in a bathtub with a paddle.', 'ferry'],
    ['Sil', 'Tell her we’ll keep her in reserve.', 'sil-helm'],
  ], step('moor', 'Make for the market', 'passage'), { cue: 'radio' }),

  scene('quiet', 2, 'The families on board', 'Pillar Bridge', '01:19', 'radio', 'hush', [
    ['Mara', 'Half those people live on their boats. I won’t ask them to bring their kids out in this.'],
    ['Sil', 'Fair enough. Just you and me, then.', 'sil-helm'],
    ['', 'Across the channel, the little boats take their families uphill. You count eight children in orange life vests.', 'ferry'],
  ], step('moor', 'Make for the market', 'passage')),

  scene('static', 2, 'A name half heard', 'Pillar Bridge', '01:19', 'radio', 'tension', [
    ['', 'Someone is saying their name. The iron belly of the bridge cuts it in two.'],
    ['Mara', 'Quince calling. Did anyone get that?'],
    ['', 'No answer. The lights of the small boats are already going out.', 'ferry'],
  ], step('moor', 'Make for the market', 'passage'), { cue: 'radio' }),

  scene('passage', 2, 'A narrow channel', 'Pillar Bridge · west approach', '01:20', 'ferry', 'storm', [
    ['Sil', 'Your turn at the wheel. Keep the amber lights in pairs, one either side of us.', 'sil-helm'],
    ['', 'The bridge was a tram line once. Just under the water, the old cables stretch from bank to bank.', 'storm'],
    ['Sil', s => s.flags.fleet ? 'If we run outside the markers, I’ll have to turn the little boats back.' : 'Catch a cable and we’ll have a long swim to the market.', 'ferry'],
  ], [
    go('clear', 'Follow the marked channel', 'mooring'),
    go('ground', 'Stray into the cables', 'cables'),
  ], { interaction: 'harbor' }),

  scene('mooring', 2, 'A clean wake', 'Low Bell · fish pier', '01:22', 'market', 'rain', [
    ['', 'The last pair of lights slips past your elbows. A boy in an apron catches the line on the first throw.'],
    ['Sil', s => s.flags.fleet ? 'There they are. Every last little light.' : 'Well, that’s one boat they can count on.', 'sil'],
  ], step('quay', 'Step ashore', 'stairs')),

  scene('cables', 2, 'The sound of wire', 'Low Bell · fish pier', '01:22', 'ferry', 'storm', [
    ['', 'A hard note under your feet, like a bass string drawn across the keel. The Quince shudders to a stop.'],
    ['Sil', s => s.flags.fleet ? 'Everyone behind us, turn back. There’s wire in the channel.' : 'Take the slack out of that line. I’ll get us off.', 'sil'],
    ['', 'Sil works the screw astern until the cable slips free. By the time you reach the market your hands are raw.', 'hands'],
  ], step('quay', 'Climb onto the pier', 'stairs', { set: { fleet: false } }), {cue:'splash'}),

  scene('stairs', 2, 'The brass bell', 'Low Bell · night market', '01:23', 'market', 'storm', [
    ['', 'A hundred people are queuing for the hill stairs. The turnstiles are locked. A night watchman is counting coins.'],
    ['Sil', 'Pull that bell and the turnstiles spring open. The roof comes down if the crowd runs.', 'sil'],
    ['Watchman', 'I’ve got six families on the stairs already. Let me get them clear first.', 'bell'],
    ['', 'A crack runs under your boots. The first wave is in the street.', 'bell'],
  ], [
    go('pull', 'Ring the evacuation bell', 'rush', { set: { evacuated: true } }),
    go('wait', 'Give the watchman time', 'line', { set: { evacuated: false } }),
    go('late', 'The pull slips away', 'undertow', { set: { evacuated: false }, timeout: true }),
  ], { seconds: 14, interaction: 'bell', cue: 'splash' }),

  scene('rush', 2, 'A street of shoes', 'The hill stairs', '01:25', 'market', 'tension', [
    ['', 'One pull. The gates fold back. A crowd moves through the turnstiles like water through a comb.'],
    ['Sil', 'Easy now. Easy. Take my arm.', 'sil'],
    ['', 'Everyone makes the steps. Under the buckled roof a man is trying to find a pair of shoes that match.', 'market'],
    ['', 'The watchman is carried uphill with one leg splinted to a broom. His daughter asks you why you couldn’t wait.'],
  ], step('phone', 'Answer the Works telephone', 'little'), { cue: 'door' }),

  scene('line', 2, 'Two abreast', 'The hill stairs', '01:25', 'market', 'hush', [
    ['', 'The watchman clears the first families. The roof holds. Then a stall drifts into the turnstiles and wedges there.'],
    ['Sil', 'They can get on the arcade roof. We’ll have to come back with boats.', 'sil'],
    ['', 'A fishmonger hands you a dry parcel over the rail. Your supper, apparently. He won’t take any money.', 'market'],
  ], step('phone', 'Answer the Works telephone', 'little')),

  scene('undertow', 2, 'An inch short', 'The hill stairs', '01:25', 'storm', 'storm', [
    ['', 'The rope snaps taut and goes up through the rafters. A sheet of water rolls you under a stall.'],
    ['', 'Sil comes after you. The two of you break the surface beside the locked rail.', 'hands'],
    ['Sil', 'The whole market’s stranded. Up on the roof, everyone. Up!', 'sil'],
  ], step('phone', 'Answer the Works telephone', 'little'), { cue: 'splash' }),

  scene('little', 3, 'Little brother', 'Works · service landing', '01:29', 'teo', 'machine', [
    ['Teo', 'Please tell me the water on the stairs is coming from a tap.'],
    ['Mara', s => s.flags.evacuated ? 'They’re clear. The stairs are full of people.' : 'I’m looking for boats. We’ve still got people on the market roof.', 'mara'],
    ['Teo', 'We’re down to one start on the sump. Voss wants me to open Low Bell if it fails. Just like Mum.', 'teo'],
    ['Mara', s => hasVoice(s) ? 'I have her light, Teo. I heard what Voss said to her.' : 'I have Mum’s light. Seal’s still on it.', 'light'],
    ['Teo', 'Did you ever think she did it? Opened the gate on her own, I mean.', 'teo'],
  ], [
    go('doubt', '“Yes. For a long time.”', 'truth', { bond: { teo: 1 }, hint: 'Tell him what you believed.' }),
    go('bury', '“We don’t have time for this.”', 'silence', { bond: { teo: -1 }, hint: 'Ask him to stay at his post.' }),
  ], { cue: 'phone' }),

  scene('truth', 3, 'His side of the wall', 'Works · service landing', '01:31', 'teo', 'hush', [
    ['Teo', 'Good. I thought it was just me.'],
    ['Mara', 'We slept with a wall between us for seven years. We could have knocked.', 'mara'],
    ['', 'Three small taps come down the line.', 'teo'],
    ['Teo', 'Go through the returns tunnel. Look at the dates, Mara. All the way to the back.', 'vault'],
  ], step('tunnel', 'Enter the returns tunnel', 'archive')),

  scene('silence', 3, 'Shift change', 'Works · service landing', '01:31', 'teo', 'tension', [
    ['Teo', 'Right. I’ll see you at the end of my shift.'],
    ['Mara', 'When’s that?', 'mara'],
    ['Teo', 'Nine years ago.'],
    ['', 'He leaves the line open. You can hear him walking away, whistling through his teeth.', 'pump'],
  ], step('tunnel', 'Take the old service passage', 'archive')),

  scene('archive', 3, 'The long aisle', 'Municipal vault', '01:32', 'vault', 'hush', [
    ['', 'Your post key fits the service door. On the other side the air is warm and smells of hot pennies.'],
    ['Ines', 'Miss Venn? I can see you from my window. My office is straight ahead.'],
    ['', 'Brass shelf tags rattle against one another. You have a minute or two to look around.'],
  ], [
    go('living', 'Take Teo’s intake tag', 'advance-tag', { set: { archive: 'living' } }),
    go('rent', 'Take Nell’s account', 'sixpence', { set: { archive: 'rent' } }),
    go('receipt', 'Take the forged receipt', 'backhand', { set: { archive: 'receipt' } }),
    go('empty', 'Go straight to the office', 'rent', { set: { archive: 'empty' } }),
  ], {interaction:'vault',cue:'door'}),

  scene('advance-tag', 3, 'Before his time', 'Works · intake desk', '01:34', 'order', 'tension', [
    ['Mara', 'My brother’s alive. I just spoke to him. What’s he doing on a hook?'],
    ['Ines', 'Those are for the men we expect to lose tonight. They have to stay at the pumps until someone signs them out.'],
    ['Mara', 'Show me where.', 'mara'],
    ['', 'Ines turns over the tag. You sign the backs of eleven of them. Then you go back for the twelfth.', 'order'],
  ], step('register', 'Read the duty register', 'rent')),

  scene('sixpence', 3, 'Payment in kind', 'Works · intake desk', '01:34', 'order', 'warm', [
    ['Mara', 'Nell Ward has been feeding your staff every Friday for eight years. How many fish does it take to get a husband back?'],
    ['', 'Ines reads the last column, then opens the drawer marked petty cash.'],
    ['Ines', 'Ten pounds. I can find the eight shillings on Monday.', 'ines'],
    ['', 'You seal the money in an envelope for Nell. For the first time tonight you have a delivery you want to make.', 'order'],
  ], step('count', 'Look for the other accounts', 'rent')),

  scene('backhand', 3, 'The wrong hand', 'Works · intake desk', '01:34', 'order', 'tension', [
    ['Mara', 'Someone signed my name to say I got my mother back. Eight years ago.'],
    ['Ines', 'Your predecessor. Each undelivered light came out of his wages.', 'ines'],
    ['Mara', 'So he passed the bill to me.', 'mara'],
    ['', 'Ines writes “void” across the receipt. She opens a drawer stacked with identical pink slips. You hold out your hand.'],
  ], step('slips', 'Turn the bundle over', 'rent')),

  scene('rent', 3, 'Storage rent', 'Municipal vault', '01:35', 'vault', 'machine', [
    ['', 'From the office window you see the full vault. Ten thousand lanterns from Low Bell. Names you’ve written on envelopes marked overdue.'],
    ['Ines', 'I can tell you what every one of those lights is running. This row here keeps the maternity ward warm.', 'order'],
    ['Mara', 'I’ve taken storage money from women who wash my clothes for a living.', 'mara'],
    ['Ines', 'I know. I signed the order. Both orders.', 'ines'],
    ['', s => s.flags.ledger ? 'You lay the little book open on her desk. Her finger goes straight to the line in red.' : 'She lets you read a carbon copy of the order to open Low Bell, signed in her own hand. Then she locks it away.', 'order'],
  ], [
    go('cost', 'Ask who she saved that night', 'number', { bond: { ines: 1 } }),
    go('name', 'Make her say your mother’s name', 'name', { bond: { ines: -1 } }),
  ], { cue: 'door' }),

  scene('number', 3, 'The arithmetic', 'Office of Works', '01:39', 'order', 'hush', [
    ['Ines', 'Fourteen thousand on the hill. The hospital. Two schools on winter terms.'],
    ['Mara', 'And how many of us did it cost you?'],
    ['Ines', 'Six hundred and eleven. The figure on the plaque is wrong. Two sisters were born on the roof.', 'ines'],
    ['', 'For the first time since you came in she looks you in the face.'],
  ], step('ask', 'Ask about tonight', 'authority')),

  scene('name', 3, 'In her own words', 'Office of Works', '01:39', 'ines', 'tension', [
    ['Ines', 'Oda Venn. Fitter first class. Two children. She wore a pencil behind her ear.'],
    ['Mara', 'I didn’t ask you to read the file.', 'mara'],
    ['Ines', 'She used to sleep on my sofa after a double. There’s a burn on the arm where she dropped her cigarette.', 'order'],
    ['', 'Ines straightens the papers on her desk until the corners are square.'],
  ], step('ask', 'Ask about tonight', 'authority')),

  scene('authority', 4, 'The authority key', 'Office of Works', '01:43', 'gate', 'tension', [
    ['Ines', 'At two thirteen the sea clears the wall. By then we can power one station. Pump, tower or ferry berth.'],
    ['Mara', 'And if we do nothing?'],
    ['Ines', 'The gates open under their own weight. Low Bell goes first.', 'ines'],
    ['', 'Between you lies a flat brass key. On its ring is a little white tag with a space for a name.', 'order'],
    ['Ines', 'Take it and every order you give is legal. They’ll still come for you in the morning.'],
  ], [
    go('sign', 'Sign for the key', 'signature', { set: { key: true }, hint: 'Accept responsibility for the orders.' }),
    go('refuse', 'Leave it on her desk', 'refusal', { set: { key: false }, hint: 'Leave Works to answer for tonight.' }),
  ], { interaction:'authority' }),

  scene('signature', 4, 'The second signature', 'Office of Works', '01:45', 'order', 'hush', [
    ['', 'Your name fits on the tag with one letter to spare.'],
    ['Ines', s => s.bonds.ines > 0 ? 'I’ll answer if you call. Even if it’s to ask what I’d do.' : 'Give it back to me when we’re through. I’ll see that your name comes off.'],
    ['Mara', 'No. Leave my name where it is.', 'mara'],
  ], step('board', 'Go to the switchboard', 'switch')),

  scene('refusal', 4, 'A citizen', 'Office of Works', '01:45', 'order', 'machine', [
    ['Mara', 'The last time you gave a Venn a key, you let the city bury her with it.'],
    ['', 'Ines clips it back on her belt.'],
    ['Ines', s => s.bonds.ines > 0 ? 'You can still call on me. I mean it.' : 'Then you’ll have to get people to listen the way the rest of us do.', 'ines'],
  ], step('board', 'Go to the switchboard', 'switch')),

  scene('switch', 4, 'One live circuit', 'Works · distribution gallery', '01:48', 'gate', 'storm', [
    ['', 'The switchboard hums against your palms. Three lines out. Enough power for one.'],
    ['Teo', s => s.bonds.teo > 0 ? 'I’ve got the sump ready, Mar. Bring your good boots.' : 'Pump room standing by. Awaiting instructions.', 'teo'],
    ['Sil', s => s.flags.fleet ? 'The little boats are here. Light the berth and we’ll lead them in.' : 'I’ve still got a ferry, Mara. Give me the berth and I’ll get people out.', 'sil'],
    ['Ines', 'Or give me the signal tower. We can put your voice in every home in the city.', 'channel'],
    ['', 'The minute hand slips past the mark. Which circuit gets the current?', 'gate'],
  ], [
    go('engine', 'South Sump', 'pump-entry', { hint: 'Join Teo. Turn back the water.' }),
    go('air', 'Signal tower', 'spire-entry', { hint: 'Join Ines. Take the city’s airwaves.' }),
    go('water', 'Ferry berth', 'ferry-entry', { hint: 'Join Sil. Lead the evacuation.' }),
  ], { interaction: 'stations', cue: 'radio' }),
];
