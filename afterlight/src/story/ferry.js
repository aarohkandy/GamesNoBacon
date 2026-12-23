import { archiveBeat, archiveFrame } from './archive.js';

// The Quince can make a single call before the surge. Each landing has its own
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
const crisis = (id, title, place, time, art, mood, lines, choices) =>
  scene(id, 6, title, place, time, art, mood, lines, choices);
const end = (id, title, place, time, art, mood, lines) =>
  scene(id, 7, title, place, time, art, mood, lines, [], { ending: true });

const hasRaft = s => s.flags.ferryLoad === 'raft';
const hasSeats = s => s.flags.ferryLoad === 'seats';
const keepGoing = s => s.flags.ferryPromise === 'go';
const trustsSil = s => s.bonds.sil >= 1;
const trustsTeo = s => s.bonds.teo >= 1;
const trustsInes = s => s.bonds.ines >= 1;

const castOff = [
  scene('entry', 5, 'The orchard', 'Quince · aft deck', '01:52', 'ferry-orchard', 'rain', [
    ['', 'You jump onto the Quince. Eight stubborn little trees in cork tubs crowd her stern. One still has a fruit on it.'],
    ['Sil', 'Thought we’d get them in the ground this spring.', 'sil'],
    ['', s => archiveBeat('ferry-entry', s), s => archiveFrame('ferry-entry', s)],
    ['Sil', 'Tip the trees and we can take twenty more on deck. Or give me a minute to lash those tubs into a raft.'],
    ['Mara', 'A minute’s about what we’ve got. Here comes the undertow.', 'ferry-orchard'],
  ], [
    go('raft', 'Help Sil lash the tubs together', 'promise', { set: { ferryLoad: 'raft' }, hint: 'Tow a small raft for the shallows.' }),
    go('seats', 'Clear the deck for passengers', 'promise', { set: { ferryLoad: 'seats' }, hint: 'Trade the orchard for twenty places.' }),
    go('lost', 'The current takes the trees', 'promise', { set: { ferryLoad: 'adrift' }, timeout: true }),
  ], { seconds: 16 }),

  scene('promise', 5, 'Both hands', 'Quince · wheelhouse', '01:54', 'crossing', 'warm', [
    ['', s => hasRaft(s)
      ? 'You lash the tubs in pairs. The little orchard takes its first swim, eight green heads bobbing in your wake.'
      : hasSeats(s)
        ? 'Over they go. Sil shakes the last half-ripe quince out of a branch and slips it in your pocket.'
        : 'The current takes the trees, the rail and half the seats. You haul Sil in by the belt of her coat.'],
    ['', 'Sil draws a grease pencil line across the wheelhouse glass. It runs level with the highest lamp on shore.'],
    ['Sil', 'That’s where the water will be. Once we have people aboard, no turning back. Even if one of us goes over.', 'sil'],
    ['Mara', 'You used to turn that thing around if I lost a glove.', 'hands'],
    ['Sil', 'I still have the one with the little red birds. I need you to say it, Mara.', 'hands'],
  ], [
    go('go', '“Keep going. Even if it’s me.”', 'landings', { set: { ferryPromise: 'go' }, bond: { sil: 1 } }),
    go('return', '“I’d turn for you. I always will.”', 'landings', { set: { ferryPromise: 'return' }, bond: { sil: -1 } }),
  ]),

  scene('landings', 5, 'One call', 'South channel', '01:56', 'ferry', 'tension', [
    ['Sil', s => keepGoing(s) ? 'Good. Keep both hands on the wheel, then.' : 'That’s why I never let you take the wheel on a night crossing.', 'sil'],
    ['', 'Three distress bells. Three brass tags rattle on their hooks. You can reach one landing before the breakwater goes.', 'radio'],
    ['Teo', 'Salt Baths is calling for a hospital boat. The footbridge is six yards short of the hill. People are jumping.', 'teo'],
    ['Ines', 'Dock Nine has lost its tug. The debt ship is still full. I can give you the channel, Mara. Pick one.', 'spire'],
    ['', s => s.flags.fleet
      ? 'Your volunteers wait in the lee of the pier. Little engines, coughing in the dark. They’ll follow your light.'
      : 'The other berths are empty. For the next seventeen minutes, the Quince is on her own.', 'ferry'],
  ], [
    go('baths', 'Answer the hospital bell', 'baths', { hint: 'Reach the patients at the Salt Baths.' }),
    go('bridge', 'Make for the broken footbridge', 'bridge', { hint: 'Open a way up to the hill.' }),
    go('nine', 'Go to Dock Nine', 'nine', { hint: 'Free the people on the debt ship.' }),
  ]),

  scene('baths', 5, 'The floating ward', 'Salt Baths · infirmary', '02:02', 'ferry-baths', 'rain', [
    ['', 'The Salt Baths stand on two old barges. One was sunk for a foundation. The other still knocks at its posts.'],
    ['Sil', 'Listen. Someone’s doing scales.', 'sil'],
    ['', 'A porter sings to twelve patients in a stretcher lift. It hangs by the brick wall, halfway down to the water.'],
    ['', 'Above him the walking patients carry white sheets out onto the roof. Across the dock, the floating ward lists against a chain.'],
    ['Teo', 'We laid Mum out on that ward. I remember the floor moving under my feet.', 'teo'],
    ['Sil', 'Which lot are we going in for?', 'crossing'],
  ], [
    go('lift', 'Get under the stretcher lift', 'lift'),
    go('roof', 'Reach the people on the roof', 'roof'),
    go('ward', 'Tow the whole floating ward', 'ward'),
  ]),

  scene('bridge', 5, 'Six yards of water', 'The Thread · west bank', '02:03', 'ferry-thread', 'tension', [
    ['', 'The Thread is an old fleet of skiffs tied gunwale to gunwale. Every morning you walk across them to work.'],
    ['', 'The last two skiffs are gone. You count four hundred people on the bridge before you lose count.'],
    ['Sil', 'We could put the Quince in that hole. Get them up to the hill.', 'sil'],
    ['Mara', 'Or take them in at Customs. The parcel steps come right down to the water.'],
    ['Sil', 'There’s the freight line, too. Tow the whole bridge round to the market viaduct.', 'crossing'],
    ['', s => s.flags.evacuated
      ? 'You picture the empty arcade, its bare hooks swinging.'
      : 'The night market is still full. Not everyone there can walk.', 'market'],
  ], [
    go('gap', 'Put the Quince in the gap', 'gap'),
    go('customs', 'Take them in through Customs', 'customs'),
    go('arcade', 'Swing the bridge to the market', 'arcade'),
  ]),

  scene('nine', 5, 'Room and board', 'Dock Nine · debt ship', '02:01', 'ferry-mercy', 'hush', [
    ['', 'The Mercy used to carry day trippers. Now a hundred and six people on her work off unpaid rent on family lights.'],
    ['', 'In the windows you see men and women still wearing their white polishing gloves.', 'vault'],
    ['Sil', 'My dad did two winters there. I used to pass him oranges through the laundry hatch.', 'sil'],
    ['Keeper', 'We have a standing order to stay moored. If I let them walk ashore, their families inherit the debt. Plus interest.'],
    ['Mara', 'Even if the ship goes down?', 'mara'],
    ['Keeper', 'In that case the account is closed.', 'ferry'],
  ], [
    go('account', 'Challenge the debts in person', 'account'),
    go('order', 'Get Ines to cancel the order', 'order'),
    go('hatch', 'Take Sil to the laundry hatch', 'hatch'),
  ]),
];

const baths = [
  crisis('lift', 'The long note', 'Salt Baths · goods lift', '02:09', 'ferry-baths', 'machine', [
    ['', 'You stop beneath the lift. The porter reaches the top of his scale. He holds the note to make the patients laugh.'],
    ['Teo', 'I can bring the cage down on the service line. But that kills the lights in my tunnel.', 'teo'],
    ['Mara', 'You’d have to feel your way out. Twenty flights.', 'pump'],
    ['Teo', s => trustsTeo(s)
      ? 'Tell me where to put my feet, like you did on the breakwater. Stay on the line.'
      : 'You’ve left me in the dark once tonight. I can’t go down those stairs on your word.'],
    ['Sil', 'Or lift me up there. We can get some out through the floor. The narrow beds first.', 'sil'],
  ], [
    ...fork(trustsTeo,
      go('guide', 'Talk Teo down the dark stairs', 'count', { hold: { mode: 'taps', taps: 4 } }),
      go('plead', 'Ask Teo to trust you again', 'note')),
    go('floor', 'Lift Sil to the floor hatch', 'beds'),
  ]),

  end('count', 'Three hundred steps', 'Hill school · gymnasium', '05:11', 'dawn', 'warm', [
    ['', 'You count the first two flights to Teo. The porter takes up the count as the lift settles on the deck.', 'ferry-baths'],
    ['', 'By the tenth flight every bed on the Quince has a number singing from it. All twelve rise and fall with your brother’s feet.', 'ferry-landing'],
    ['', 'At the school, where Low Bell sleeps on gym mats, someone shakes you awake.'],
    ['Teo', 'The last flight’s got sixteen steps, not fifteen. I’ve got a bruise like a pear.', 'teo'],
    ['', 'You sit up. For the first time in nine years, you let him get into bed beside you.'],
  ]),
  end('note', 'The porter’s song', 'Salt Baths · chimney', '06:08', 'grief', 'grief', [
    ['Teo', 'I’ve got forty fitters in this tunnel, Mara. I have to take them out.', 'teo'],
    ['', 'You wait for a lift that never moves. The surge drives the Quince out from under it. The singing stops.', 'ferry-baths'],
    ['', 'At first light the roof patients come down the chimney ladder to your boat. The cage is still under water.', 'storm'],
    ['', 'One woman asks if you heard her husband singing. You give her the last note. She gives you the rest of the song.'],
  ]),
  end('beds', 'The width of a door', 'North landing', '04:24', 'ferry', 'grief', [
    ['', 'Seven narrow beds come through the hatch. The eighth jams. Sil stays in the cage to turn it sideways.', 'ferry-baths'],
    ['', s => keepGoing(s)
      ? 'She shows you both palms. You keep going, as you promised. The empty place by the wheel fills with spray.'
      : 'You turn for her. Sil catches the rail. The seventh bed rolls across the wet deck and goes over the side.'],
    ['', s => keepGoing(s)
      ? 'All seven patients reach the north landing. At noon they bring Sil ashore under a sheet. A porter hands you her coat.'
      : 'Six patients reach the north landing. Sil goes back in the dinghy for the seventh. She brings back an empty bed.', 'grief'],
    ['', s => keepGoing(s)
      ? 'In the pocket, the glove with the little red birds. You wear it home.'
      : 'You meet the family together. Halfway through the telling Sil takes your hand. You have never wanted it less.'],
  ]),

  crisis('roof', 'Two white flags', 'Salt Baths · tiled roof', '02:08', 'storm', 'tension', [
    ['', 'The roof is two roofs. Between them a glass skylight opens into a blue well six floors deep. A sheet waves from either side.', 'ferry-baths'],
    ['', 'On the near slope, forty patients in flannel. Across the glass, the kitchen shift with the children from the night nursery.'],
    ['Sil', s => hasSeats(s)
      ? 'Even with that deck clear I can’t take both lots. Get the little ones in the cabin, we could do the far side alone.'
      : 'I can take one side. Just. We’d have to put the little ones in the cabin if we take the far side.', 'sil'],
    ['Mara', s => s.flags.fleet
      ? 'The volunteers can take the far side. But they’ll have to cross the wash from the breach.'
      : 'There’s a harbor launch on the far bank. I could signal her to take the nursery. I don’t see anyone at the wheel.', 'ferry'],
  ], [
    ...fork(s => s.flags.fleet,
      go('share', 'Send the volunteers across the wash', 'tea'),
      go('signal', 'Signal the launch to take the nursery', 'empty')),
    go('nursery', 'Take the nursery on the Quince', 'roll'),
  ]),

  end('tea', 'The first contract', 'North landing · canteen', '05:40', 'dawn', 'dawn', [
    ['', 'The boats go over the wash like spoons dropped one by one into a sink. All but one come up.'],
    ['', 'The last skipper swims in with a coil of line around her chest. She wants a receipt for the boat.', 'ferry-landing'],
    ['', 'Two roofs’ worth of people sign the back of a menu. By breakfast she has the first public ferry contract in Low Bell.'],
    ['Sil', 'Put me down for the second. She can have my boat till then.', 'sil'],
  ]),
  end('empty', 'A light left on', 'Harbor launch · downstream', '03:01', 'ferry', 'hush', [
    ['', 'You bring the forty patients ashore. The harbor launch keeps a brave green light through every gust. It never leaves the wall.', 'ferry-landing'],
    ['', 'You go aboard alone. Three cups of cold broth. A brass tag on the switch that says the crew were called up to the hill.'],
    ['', 'Two cooks reach the bank with a child between them. They give you the names of the missing.', 'grief'],
    ['', 'By morning the names cover the wheelhouse glass. You leave one clear patch, just big enough to steer.'],
  ]),
  end('roll', 'The names they answer to', 'Hill school · infant room', '07:30', 'dawn', 'hush', [
    ['', 'The nursery comes aboard in flour sacks, two warm feet sticking out of each. The cooks have tied labels to the string.'],
    ['', 'You watch the near slope fold up like a tent. Forty people in flannel go with it.', 'storm'],
    ['', 'In the schoolhouse a clerk reads out the names on the labels. The children keep playing.'],
    ['Sil', 'That one’s Pip. The two in blue are both called Cricket. Don’t you know anybody?', 'sil'],
    ['', 'The clerk gives her the book. For the next eleven years, children come to the Quince to find out who brought them home.'],
  ]),

  crisis('ward', 'The chain boom', 'Salt Baths · old basin', '02:10', 'gate', 'machine', [
    ['', 'The ward comes free with a cough of black mud. Your towline draws tight. An iron boom still guards the mouth of the basin.', 'ferry-baths'],
    ['Sil', 'The boom winch takes a sealed light. All the ones in the ward have been played.', 'sil'],
    ['', s => s.flags.light === 'sealed'
      ? 'Warm against your ribs, the last minute and a half of your mother’s life. Enough to lift the boom. It would leave nothing to hear.'
      : 'You have already heard your mother’s voice. Her light has only a trickle left. A few links of chain, if you’re lucky.', 'light'],
    ['Teo', 'Or turn the ward loose in the basin. Take who you can. The old hull might ride it out.', 'teo'],
  ], [
    ...fork(s => s.flags.light === 'sealed',
      go('spend', 'Spend Oda’s light on the boom', 'orchard'),
      go('trickle', 'Try the last of Oda’s current', 'bell')),
    go('release', 'Let the ward ride out the surge', 'island'),
  ]),

  end('orchard', 'What a minute buys', 'Hill school · sick bay', '08:17', 'light', 'dawn', [
    ['', 'For ninety seconds the winch sounds like somebody grinding coffee. You try to hear a voice in it. The boom goes up.'],
    ['', 'Thirty-one patients and the night staff sail out of Low Bell in their own beds.', 'ferry-landing'],
    ['Teo', 'I was going to ask if she sounded scared.', 'teo'],
    ['', 'He takes the empty brass shell from your hands. By spring he has made it into a little lamp for the door of the free clinic.'],
    ['', 'It burns fish oil. Nobody has to die to keep it lit.'],
  ]),
  end('bell', 'An inch of chain', 'Old basin · east wall', '03:32', 'storm', 'grief', [
    ['', 'The winch takes up one link and stops. Oda’s light glows on, patient and useless.'],
    ['', 'The ward comes against the boom broadside. Windows burst down its length. You fish five nurses out of the water.', 'ferry-baths'],
    ['', 'One of them has a little bell in her fist. She rang it every time a patient came out of surgery alive.'],
    ['', 'You go back along the wall with her, ringing and listening. By morning all of Low Bell knows that sound.', 'grief'],
  ]),
  end('island', 'Visiting hours', 'Salt Baths · upper floor', '10:00', 'dawn', 'warm', [
    ['', s => hasSeats(s)
      ? 'You fill every place the trees left and take the worst cases uphill. The ward swings away, high in the water.'
      : 'You take the four most urgent cases uphill. The ward swings away, every face at its windows watching you.'],
    ['', 'At daybreak the barge sits crooked across two roofs. Its kitchen stove still draws. The patients have tea on.'],
    ['Sil', 'They’ve sent us a shopping list. Bread, candles, a midwife. And six hundred feet of stairs.', 'sil'],
    ['', 'For the year it takes to drain Low Bell, the Quince runs a visiting service to the second floor. Your first trip is free.'],
  ]),
];

const bridge = [
  crisis('gap', 'All astern', 'The Thread · missing span', '02:11', 'ferry-thread', 'tension', [
    ['', 'Both ends of the broken bridge grind against the Quince. The crowd begins to cross. Every shoe sounds a different note on the deck.', 'ferry'],
    ['Sil', 'Current’s twisting us out. I need the stern against that post.', 'sil'],
    ['Mara', 'Give me the throttle. I’ll put you close enough to throw a loop.', 'ferry-stern'],
    ['Sil', s => trustsSil(s)
      ? 'I’ll be out of sight. Once I’m over the rail you keep her hard astern. Whatever you hear.'
      : 'I know you. One sound from me and you’ll ease off. We’ll take the whole bridge with us.'],
    ['', 'You can also pull the bilge plugs. Sink your old home in the gap and let the crowd walk over her roof.', 'ferry-stern'],
  ], [
    ...fork(trustsSil,
      go('astern', 'Hold her hard astern for Sil', 'glove', { hold: { mode: 'keep', seconds: 3.5 } }),
      go('convince', 'Swear you’ll hold the throttle', 'following', { hold: { mode: 'keep', seconds: 3.5 } })),
    go('sink', 'Sink the Quince in the gap', 'keel'),
  ]),

  end('glove', 'A hand on the post', 'The Thread · east post', '04:42', 'ferry-stern', 'warm', [
    ['', 'Sil cries out once. Your hand goes on shaking long after the line takes. Four hundred pairs of feet pass over you.'],
    ['', 'When the water falls she is still hanging from the post, laughing and swearing. Her sleeve has frozen to the iron.', 'sil'],
    ['Mara', 'I haven’t got anything to cut you out with.', 'hands'],
    ['Sil', 'Then you’ll have to put your hand up here with mine.'],
    ['', 'That winter, every morning, somebody clears the ice off the Thread before the two of you wake up.', 'dawn'],
  ]),
  end('following', 'The turn', 'South channel · mudflats', '05:06', 'storm', 'grief', [
    ['Sil', 'No. You throw. I’ll hold.'],
    ['', 'You miss the post. Under water, you hear the engine change pitch. Sil is turning the boat for you.'],
    ['', 'A hundred people reach the hill before the Thread comes apart. All morning the tide brings skiffs in upside down.', 'grief'],
    ['Mara', s => keepGoing(s) ? 'You made me promise.' : 'You said you wouldn’t.'],
    ['Sil', 'I know.', 'sil'],
    ['', 'She carries you to the hearing on her back. You both surrender your ferry papers.'],
  ]),
  end('keel', 'A permanent address', 'The Thread · number one', '06:45', 'dawn', 'hush', [
    ['', 'Water climbs the galley stairs. A tin of tea floats out the door. The Quince settles in the gap with a sigh.'],
    ['', 'The last woman across kneels to put a coin on the wheelhouse roof. By morning you could buy a little boat with what’s lying there.'],
    ['Sil', 'That was the only place I ever wanted to live.', 'sil'],
    ['', 'You spend the coins on planks and railings. The postman still brings Sil’s letters out to the middle of the bridge.'],
  ]),

  crisis('customs', 'Goods to declare', 'Customs · parcel steps', '02:08', 'vault', 'hush', [
    ['', 'You run a line from the first skiff to the parcel steps. Through the grille you can see a carpeted stair up to the hill.', 'ferry-thread'],
    ['Clerk', 'You can bring them through on a Works bond. I’ll need one name to answer for everything that goes missing tonight.'],
    ['', s => s.flags.key
      ? 'The teeth of Ines’s key press into your palm. Turn it in the register and the city itself stands surety.'
      : 'You check your pockets by habit. No Works key. The only stamp you have is your own, the little brass M.', 'mara'],
    ['Sil', 'Or the packing hall. We could go straight through that glass with the bow. You’ll never get her back out.', 'ferry'],
  ], [
    ...fork(s => s.flags.key,
      go('city', 'Put the bond on the city', 'surety'),
      go('mine', 'Sign for the crowd in your own name', 'installments')),
    go('glass', 'Take the bow through the packing hall', 'cargo'),
  ]),

  end('surety', 'On the city’s account', 'Customs · bonded store', '06:17', 'vault', 'dawn', [
    ['', 'You turn the key. The clerk tears a strip of paper from the register so long he has to wind it around his arm.'],
    ['', 'Every last walker gets upstairs. On the way they help themselves to blankets, boots and five hundred jars of preserved pears.'],
    ['Ines', 'Someone’s taken a grand piano.', 'ines'],
    ['Mara', 'I know. We’re using it to keep the door open.'],
    ['', 'For the first time since the hill was settled, the stair stays open to the public.', 'dawn'],
  ]),
  end('installments', 'Payable in salt', 'Dock Nine · office', '07:05', 'light', 'grief', [
    ['', 'You put your M on a clean sheet. The Thread empties up the stairs in four minutes. The clerk spends the next three hours filling in the sheet.'],
    ['', 'Twenty-six years at the polishing tables. You are the first debtor in the new book.'],
    ['Sil', 'I got them to put your bunk by the water. There’s a hatch there.', 'sil'],
    ['', 'Every Friday, through it, comes one orange and an envelope of coins. On the envelope, in four hundred different hands, your name.'],
  ]),
  end('cargo', 'Undeliverable', 'Customs · packing hall', '04:49', 'gate', 'machine', [
    ['', 'The Quince lands among the parcels, trailing a perfect row of brass window catches. People pour across her bow into the hall.'],
    ['', 'The water comes too. It lifts the lids off tea chests marked for export. Out roll hundreds of family lights.', 'light'],
    ['', 'You spend the night reading labels into the Customs loudspeaker. By dawn people are coming back down from the hill to claim their dead.'],
    ['Sil', 'You got any more room in that bag of yours?', 'sil'],
    ['', 'The Office of Returns never gets the cargo back. Or you.'],
  ]),

  crisis('arcade', 'The turntable', 'Night market · freight slip', '02:10', 'market', 'tension', [
    ['', 'The bridge swings on the freight cable. Hundreds of people bend at the knees together as the first skiff touches the market slip.', 'ferry-thread'],
    ['Mara', 'Straight through the arcade. The viaduct’s at the top.'],
    ['Sil', s => s.flags.evacuated
      ? 'Good thing you cleared it. I can see all the way up to the clock. Let them run.'
      : 'Look at those barrows. The traders are trying to get out this way. They’ll meet head on.', 'sil'],
    ['', 'Beside the slip a crane hoists fish up to the railway. A hook, a net and a pedal. Ten people a lift, if they hold on.', 'gate'],
  ], [
    ...fork(s => s.flags.evacuated,
      go('run', 'Open the way through the empty arcade', 'clock'),
      go('divide', 'Try to split the crowd into two lanes', 'carts')),
    go('net', 'Work the fish crane in small loads', 'catch'),
  ]),

  end('clock', 'An early train', 'Market viaduct', '03:16', 'dawn', 'dawn', [
    ['', 'People run the length of the empty arcade. Their feet startle the pigeons into one great clap under the iron roof.', 'market'],
    ['', 'The last skiff tears loose as the last two walkers reach the station clock. Up on the line, a milk train waits with its doors open.'],
    ['Sil', 'Ever ridden out past the orchards?', 'sil'],
    ['Mara', 'I’ve never ridden out past anything.'],
    ['', 'You leave the Quince tied to the clock and go with them. By summer there is a second Low Bell, sixty miles inland.'],
  ]),
  end('carts', 'The price of a barrow', 'Night market · arcade', '05:59', 'market', 'grief', [
    ['', 'You draw a chalk line down the aisle. People keep to it until the first barrow turns across both lanes.'],
    ['', 'The iron roof lifts off its posts. When the water runs out it leaves two crowds pressed together, so still you can hear the clock.', 'grief'],
    ['', 'Sil and the porters spend six hours carrying people to the viaduct on barrows. Nine go up with their faces covered.'],
    ['', 'Every winter after that the market closes for one morning. Down the middle of the aisle, nine white lines.'],
  ]),
  end('catch', 'Ten at a time', 'Market viaduct · railhead', '04:23', 'gate', 'warm', [
    ['', 'The first ten swing up, shoes sticking through the mesh. At the top they spill onto the platform in a great shining heap.'],
    ['', 'By the eighth lift the pedal jams. The people up top take the rope in their hands and haul. The ones below pass children overhead.'],
    ['', s => s.flags.fleet
      ? 'Your volunteer boats sweep behind the broken bridge. They find the last three stragglers sitting in a bathtub.'
      : 'The bridge breaks up before you finish. You spend the rest of the dark trawling the channel for the ones the net missed.', 'ferry'],
    ['Sil', 'We’re going to need this thing again tomorrow.', 'sil'],
    ['', 'You stay to mend the net. It becomes the first lift in Low Bell that costs nothing to ride.'],
  ]),
];

const mercy = [
  crisis('account', 'The first entry', 'Mercy · counting room', '02:08', 'vault', 'hush', [
    ['', 'The first entry in the debt book is a charge for the lights of the drowned, the night your mother died. All the interest runs from there.', 'ferry-mercy'],
    ['Keeper', 'There’s an old exemption for losses by order of Works. Prove the gate was opened on orders and the whole column comes out.'],
    ['', s => s.flags.ledger
      ? 'In Oda’s red notebook, under a sketch of a leaky washer, the order in her own hand. The countermark of Works beside it.'
      : 'You have no signed record. A spoken account could earn a stay until morning, if the keeper puts his own name to it.', 'light'],
    ['Sil', 'There’s another way. He’ll take the Quince at book value. It’ll buy out the people with the smallest debts.', 'sil'],
    ['Keeper', 'Sixty-three. You can check the addition.'],
  ], [
    ...fork(s => s.flags.ledger,
      go('proof', 'Lay Oda’s notebook on the desk', 'margin'),
      go('witness', 'Ask the keeper to stand witness', 'stay')),
    go('sell', 'Buy sixty-three freedoms with the boat', 'deed'),
  ]),

  end('margin', 'A line in red', 'Mercy · gangway', '04:34', 'light', 'warm', [
    ['', 'The keeper checks the countermark against the one on his watch. Then he takes up a red pencil, the kind Oda wore behind her ear.'],
    ['', 'One line through the column. A hundred and six white gloves on the rail, waving to their families as the Mercy slips her chain.', 'ferry-mercy'],
    ['Teo', 'Did you see what she wrote in the margin? By the washer?', 'teo'],
    ['', 'Two measurements for school shoes. One foot much bigger than the other.'],
    ['', 'When the city prints the order in the paper, you make them print that part too.'],
  ]),
  end('stay', 'Until morning', 'Dock Nine · pay window', '06:01', 'dawn', 'hush', [
    ['', 'The keeper listens. He signs a stay until six and pulls the gangway onto the quay. A hundred and six people walk up the hill.', 'ferry-landing'],
    ['', 'At six the debt comes due again. By then every polishing glove in Bellweather hangs from the rail outside the pay window.', 'vault'],
    ['Sil', 'They’re asking their families to stop paying rent. All at once.', 'sil'],
    ['', 'You go first. By the time Works comes to post the seizure notices, there is no one left behind the glass to take the money.'],
  ]),
  end('deed', 'Sixty-three fares', 'Dock Nine · ferry berth', '05:55', 'grief', 'grief', [
    ['', 'Sil signs over the Quince. The keeper lets her steer him and his sixty-three passengers to the hill.'],
    ['', 'You stay aboard the Mercy with the other forty-three. A man turns out his pockets. He was short by the price of a stamp.', 'ferry-mercy'],
    ['', 'The Mercy rolls against the quay. Twenty of you reach the upturned keel. You count and count. Twenty.', 'storm'],
    ['', 'A familiar bow nudges your foot. Sil throws you a line. Behind the wheel, alone, she is grinning like a thief.', 'ferry'],
    ['Sil', 'I put him ashore with the rest of them. Quick, before he gets round to missing his boat.', 'sil'],
    ['', 'Twenty climb aboard. The Quince is listed as stolen. For the rest of her life Sil sails under a borrowed name.'],
  ]),

  crisis('order', 'All stations', 'Mercy · ship’s wireless', '02:09', 'radio', 'tension', [
    ['', 'The wireless operator has wedged the talk switch down with a teaspoon. Every debt berth on the coast can hear you breathing.'],
    ['Ines', 'The mooring order bears my seal. If I revoke it on this frequency, every ship on the list goes free. Even the ones in dry dock.', 'ines'],
    ['Mara', 'How many ships?'],
    ['Ines', s => trustsInes(s)
      ? 'Eleven. I can live with eleven. You’ll have to answer for me when they come for the seal.'
      : 'Eleven. I can’t put eleven ships on your conscience. I don’t know what that’s worth to you.'],
    ['Sil', 'I know her call sign. You could pass yourself off as Ines, clear just the Mercy. They’ll have your voice on wax.', 'sil'],
  ], [
    ...fork(trustsInes,
      go('seal', 'Stand surety for Ines on the air', 'eleven'),
      go('demand', 'Demand she free all eleven ships', 'spoon')),
    go('impostor', 'Forge a clearance in Ines’s name', 'forgery'),
  ]),

  end('eleven', 'The white fleet', 'Off Bellweather', '07:16', 'dawn', 'dawn', [
    ['Ines', 'By the authority vested in me, I release you from your moorings. I release you from your debts.', 'ines'],
    ['', 'One after another, eleven ships ring off. The first three to reach Low Bell take on so many survivors the water laps their painted names.', 'ferry'],
    ['', 'You go with Ines to surrender the seal. Outside the court a crowd stands with one white glove on every raised hand.'],
    ['Ines', 'I wish I’d known, the first time, how little breath it takes.'],
    ['', 'You sit at opposite tables. When they call Oda Venn’s name, both of you stand.'],
  ]),
  end('spoon', 'Dead air', 'Mercy · boat deck', '03:20', 'storm', 'grief', [
    ['', 'Ines cuts the carrier. You hear a teaspoon drop. The keeper locks the gangway in the upright position.', 'ferry-mercy'],
    ['', 'The surge carries the Mercy clean over the quay. She stops with her bow in the third floor of the Office of Returns.', 'vault'],
    ['', 'Everyone above deck walks out through the payroll department. Nobody on the polishing floor makes it up the stairs.'],
    ['', 'Ines resigns by wireless at noon. Every night for a month somebody opens the same channel and lets the whole city listen to the sea.', 'grief'],
  ]),
  end('forgery', 'In another woman’s voice', 'Mercy · open channel', '05:32', 'spire', 'hush', [
    ['Mara', 'Works to Dock Nine. Mercy, you are clear to go. Your accounts are settled. Repeat, settled.'],
    ['', 'You give the call sign twice. The keeper salutes an empty chair. Under tow from the Quince, the Mercy clears the breakwater.', 'ferry-mercy'],
    ['', 'A hundred and six people take your voice as their release paper. They play it at every port until somebody lets them settle.'],
    ['Ines', 'You flatten your vowels when you’re frightened. I do it too.', 'ines'],
    ['', 'She never quite denies the order. You never go back to Bellweather.'],
  ]),

  crisis('hatch', 'The orange hole', 'Mercy · waterline', '02:10', 'ferry-mercy', 'storm', [
    ['', 'Sil finds the laundry hatch by touch. Beyond it, a row of white gloves passes wet linen up from the polishing floor.'],
    ['Sil', 'Under the pier there’s a stair straight up to the hill. Half a yard of water over the stone. Too shallow for us.', 'sil'],
    ['Mara', s => hasRaft(s)
      ? 'Our tubs will fit. Rig a line through the hatch, they can pull themselves across.'
      : 'We lost the tubs. We’d have to swim a line across and get them to pull themselves along it.'],
    ['Sil', 'Or we take the whole ship off her post. Let the tide swing her into the pier. If the pier goes, that’s the end of Dock Nine.', 'gate'],
  ], [
    ...fork(hasRaft,
      go('raft', 'Pass the orchard in through the hatch', 'roots'),
      go('swim', 'Swim the first line across', 'current')),
    go('swing', 'Let the Mercy take the pier', 'breach'),
  ]),

  end('roots', 'An orchard on the hill', 'Upper steps · old pier', '07:21', 'dawn', 'warm', [
    ['', 'Back and forth on the laundry line go the little trees. Three people at a time, lying flat under the branches.', 'ferry-orchard'],
    ['', 'By dawn all the white gloves are brown with earth. The Mercy sinks at her mooring with the debt book still on the desk.', 'dawn'],
    ['', 'Nobody on the hill can make a hundred and six people move. By the second week someone has dug eight holes in the public lawn.'],
    ['Sil', s => trustsSil(s)
      ? 'I found a place with a room big enough for both of us. Two rooms, if you’d rather.'
      : 'I found a place up here. I think I’d like to have a door that only opens for me.', 'sil'],
    ['Mara', s => trustsSil(s)
      ? 'Just the one. I’d like a window on the trees.'
      : 'I’ll leave your letters in the box, then. Same as the rest of the street.'],
  ]),
  end('current', 'The distance across', 'Under the pier', '04:07', 'storm', 'grief', [
    ['', 'You swim the line across. The first woman follows hand over hand. The second cries halfway and keeps going.', 'ferry-mercy'],
    ['', 'When the pier lights go out, the line jerks free of the stair. The whole sea seems to come through your hands at once.'],
    ['', s => hasSeats(s)
      ? 'Sil hauls twenty more out of the water, one for each place the trees left. For years you can tell her where each person sat.'
      : 'Sil hauls six more over the broken rail. She comes back for you and the women on a door torn from the wheelhouse.', 'ferry'],
    ['', s => hasSeats(s)
      ? 'Twenty-two people from the Mercy survive. The other eighty-four go down with her behind the lit squares of glass.'
      : 'Eight people from the Mercy survive. The other ninety-eight go down with her behind the lit squares of glass.', 'ferry-mercy'],
    ['', 'The women on the stair go on to open a swimming bath on the hill. Nobody has to give a name to come in.', 'dawn'],
  ]),
  end('breach', 'The inland harbor', 'Dock Nine · new inlet', '09:12', 'gate', 'dawn', [
    ['', 'The Mercy swings through the pier as easily as a finger through icing. The old stone stair falls neatly across her deck.'],
    ['', 'The debtors walk up it. So does the keeper, carrying a book that comes apart under his arm. Dock Nine opens to the sea.', 'ferry-landing'],
    ['', 'No ship will ever tie up there again. Six hundred people lose their work in the time it takes Sil to let out the line.'],
    ['Sil', 'Dad used to say you’d have to take the place down around their ears.', 'sil'],
    ['', 'The new harbor goes thirty miles east. By spring half the street is empty. Your last paying cargo is a family’s furniture.'],
  ]),
];

export const ferry = [...castOff, ...baths, ...bridge, ...mercy];
