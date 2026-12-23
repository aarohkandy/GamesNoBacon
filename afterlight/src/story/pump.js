import { archiveBeat, archiveFrame } from './archive.js';

// The pump house. The two edges of a wager are mutually exclusive. They
// share their button text so the moment of decision never spoils the result.
const id = slug => 'pump-' + slug
const action = (slug, label, options = {}) => ({ id: slug, label, to: id(slug), ...options })
const wager = (yes, no, label, test, hint, extra) => [
  action(yes, label, { hint, when: test, ...extra }),
  action(no, label, { hint, when: s => !test(s), ...extra }),
]
const scene = (slug, title, time, place, art, mood, lines, choices, seconds = 0) => ({
  id: id(slug), title, chapter: time < '02:08' ? 5 : 6, time, place, art, mood, lines, choices,
  ...(seconds ? { seconds } : {}),
})
const end = (slug, title, time, place, art, mood, lines) => ({
  id: id(slug), title, time, place, art, mood, lines, chapter: 7, ending: true, choices: [],
})

const station = 'South Sump'
const store = 'Municipal vault'
const hill = 'Garden reservoir'
const drum = 'Old tide house'
const sealed = s => s.flags.light === 'sealed'
const teoWill = s => s.bonds.teo >= 1
const silWill = s => s.bonds.sil >= 1
const inesWill = s => s.bonds.ines >= 1
const plan = [
  action('draw', 'Draw power from the vault', { hint: 'The pump will erase thousands of last memories.' }),
  action('garden', 'Open the hill spillway', { hint: 'Send the surge into the garden district.' }),
  action('wheel', 'Try the old tide wheel', { hint: 'Let the sea drive the pump. It has to get in first.' }),
]

const arrival = [
  scene('entry', 'Two of a kind', '01:52', station, 'pump', 'machine', [
    ['', 'Teo has hooked his tea mug over the pressure gauge. Every time the needle jumps, a little tea spills onto the iron floor.'],
    ['Teo', 'We get one start. If you’re going to tell me what to do, come stand where I stand.', 'teo'],
    ['', s => archiveBeat('pump-entry', s), s => archiveFrame('pump-entry', s)],
    ['Teo', s => sealed(s) ? 'Can I hold her? I won’t break the seal.' : 'You got to hear her first. Can I at least hold her?', 'teo'],
    ['', 'He wipes both hands on the clean side of his collar.', 'light'],
  ], [
    action('hands', 'Put the lantern in his hands', { bond: { teo: 1 }, set: { teoCarries: true } }),
    action('strap', 'Keep it strapped to your chest', { bond: { teo: -1 }, set: { teoCarries: false } }),
  ]),

  scene('hands', 'The family trade', '01:54', station, 'pump-brass', 'hush', [
    ['', 'He turns the brass foot up to the light. There are two crooked V’s scratched into the rim.', 'siblings'],
    ['Teo', 'Your V. My V. We did this to every bit of brass she brought home.'],
    ['Mara', 'I thought it would stop her taking things back to work.', 'mara'],
    ['Teo', 'God, you were an optimist.', 'teo'],
    ['', 'He fastens the lantern to his belt. Below you, the white line has climbed another floor.', 'pump'],
  ], [action('ways', 'Take his place at the controls')]),

  scene('strap', 'Cargo', '01:54', station, 'mara', 'hush', [
    ['Mara', 'I’ve got a receipt for her. If anything happens, they can come for the flat.'],
    ['Teo', 'Do you know what she’d call you if she could hear that?', 'teo'],
    ['Mara', 'Employed.'],
    ['', 'A smile starts in one corner of his mouth. He puts his mug down between you and turns the handle your way.'],
  ], [action('ways', 'Share the last of his tea')]),

  scene('ways', 'Three ways to lift water', '01:55', station, 'pump-control', 'tension', [
    ['Teo', 'The sump can keep up if we empty the vault into it. You know what that means for the families.'],
    ['Mara', 'Or we open the hill. Give the sea a nice garden to sit in.', 'mara'],
    ['Teo', 'You’ve seen how many people live up there now.'],
    ['', 'He rubs steam from the glass over a third dial. A hand has drawn a wheel on it in red pencil.'],
    ['Teo', 'Mum used to run the little pump off the tide. Catch it just right, you could lift half the bay.'],
    ['Ines', 'Whichever you pick, I need the other two branches shut. I can hold the pressure for one.'],
  ], plan),
]

const draw = [
  scene('draw', 'Loan office', '01:58', store, 'vault', 'machine', [
    ['', 'You roll back a door. A mile of little lights comes on, row by row, like a train passing at night.'],
    ['Teo', 'Six thousand for a full start. The machine takes the nearest ones first.', 'teo'],
    ['', 'Nearest the furnace, all the addresses begin with Low Bell. At the far end, behind green glass, the hill.'],
    ['Mara', 'Could we ask? Tell people what one light buys?', 'mara'],
    ['Teo', 'We’ve got a phone in every stairwell. Or we take our chances with the sorter.'],
    ['', 'Outside the iron mesh a woman in a blue housecoat rattles a ring of empty brass hooks.'],
  ], [
    action('names', 'Ask the families for donations'),
    action('lot', 'Give every house an equal chance'),
    action('hooks', 'Hear the woman at the gate'),
  ]),

  scene('names', 'The ones who say yes', '02:03', store, 'spire', 'warm', [
    ['Mara', 'If you want to give a light, lift the receiver off its hook. Leave it off. That’s all.'],
    ['', 'A green dot appears on the street board. Another. A whole flight of stairs brightens at once.'],
    ['Teo', 'Six thousand and twelve. Wait. Someone put the phone back.', 'teo'],
    ['Mara', 'Then take them off the list.'],
    ['', 'He leans in and kisses the square where their light went out. You notice almost every green dot is down by the docks.', 'vault'],
  ], [
    action('pilot', 'Connect the willing houses'),
    action('lot', 'Make the hill take its chances too', { hint: 'Cancel the gifts. Try an equal draw instead.' }),
  ]),

  scene('lot', 'Tickets', '02:04', store, 'vault', 'tension', [
    ['Teo', 'I used to rig this sorter. You’d give me a shilling and your husband would come out with the hill. Last in line.'],
    ['Mara', 'What did you spend it on?', 'mara'],
    ['Teo', 'Lunch. Mostly.'],
    ['', 'He opens his fist. You see the little lead weights it takes to change the odds.', 'teo'],
    ['Teo', 'I want you here when I take them off.'],
  ], [action('lottery', 'Stand witness')]),

  scene('hooks', 'The fetcher', '02:03', store, 'gate', 'rain', [
    ['Mrs Pike', 'I’ve come for the men off the salt boat. Seven lights. Paid the rent on Friday.'],
    ['', 'You recognize the hooks. Every winter she walks them to the pier and hangs them over seven plates of stew.'],
    ['Teo', 'They told you those lights were out for cleaning, didn’t they?', 'teo'],
    ['Mrs Pike', 'They were very civil.'],
    ['', 'Teo steps into the rack lift. Before you can join him, the chain pulls tight.'],
    ['Teo', 'Keep her talking. I know where they are.', 'vault'],
  ], [action('lift', 'Follow the lift down the gallery')]),

  scene('pilot', 'The first spark', '02:10', 'Starter gallery', 'light', 'tension', [
    ['', 'Six thousand lights wait in their sockets. The small cup that fires the entire bank stands empty.'],
    ['Teo', 'Needs one more. One that hasn’t been played.'],
    ['', 'In the lost property drawer you find an unopened light. A laundry mark in a child’s hand. Nobody to ask.'],
    ['Mara', s => sealed(s) ? 'Ours would do it. We could give ours.' : 'Mum’s will only trickle now. What if I wind the starter by hand?', 'mara'],
    ['Teo', s => sealed(s) ? 'I want to know what happened to her. But I won’t stop you.' : 'Then you have to stand inside it when it goes.', 'teo'],
  ], [
    ...wager('ninety', 'palm', 'Use Oda’s lantern', sealed, 'Supply any missing charge by hand.'),
    action('mark', 'Take the unclaimed light'),
  ]),

  scene('lottery', 'Where the weights fall', '02:11', 'Sorting floor', 'pump', 'machine', [
    ['', 'The drum runs true now. But the green doors will only open for the director.'],
    ['Ines', 'An order to level the draw is an order against the hill. They’ll know whose key you used.', 'ines'],
    ['Teo', s => s.flags.key ? 'You’ve got her key. Are you going to let her take the whole charge?' : 'No key. I could wedge the doors with lead. If it gets in the contacts, we could lose the whole vault.'],
    ['', 'The lamps of Low Bell slide forward in their trays. You can still take just the first six thousand.', 'vault'],
  ], [
    ...wager('lots', 'jam', 'Force a citywide draw', s => s.flags.key, 'Use the director’s key or Teo’s lead weights.'),
    action('street', 'Burn the Low Bell bank alone'),
  ]),

  scene('lift', 'A hand on the mesh', '02:09', 'Rack lift', 'pump-lift', 'storm', [
    ['', 'The chain slips. The lift drops. You hear seven separate notes as the lights hit the cage floor.'],
    ['Teo', 'Still here! I’ve got them!'],
    ['', 'The rack is coming alive. In seconds it will pull the cage into the furnace. There’s a hatch below his boots.'],
    ['Mara', 'Drop through. I can see the ledge from here.', 'mara'],
    ['Teo', s => teoWill(s) ? 'I can’t see it. But if you can, I’ll jump. Count me in, Mare.' : 'I can’t see it. You want me to take your word for it? I can’t. Get me out.'],
    ['', 'You could cut the drive and haul him up. The water would have a clear run at the old street.'],
  ], [
    ...wager('ledge', 'seven', 'Tell him to jump blind', teoWill, 'Keep the sump running.'),
    action('stew', 'Stop the drive and pull him out'),
  ]),
]

const garden = [
  scene('garden', 'The upper garden', '01:58', hill, 'gate', 'rain', [
    ['', 'You open the return pipe. The pressure needle rises. In a listening tube you hear the stone lions on the hill begin to spit.'],
    ['Ines', 'There’s a roof over the garden now. We put beds under it last winter.', 'pump-garden'],
    ['Mara', 'You put people in a spillway?'],
    ['Ines', 'I got them through the winter. There’s an overflow down the fish arcade. Or the floating bridge can come out.'],
    ['Teo', 'If we pull that bridge, the surge goes straight to the reed beds. So does anybody still on it.', 'teo'],
  ], [
    action('sleepers', 'Get the sleepers out of the garden'),
    action('arcade', 'Inspect the overflow to the market'),
    action('span', 'Try to move the floating bridge'),
  ]),

  scene('sleepers', 'The night porter', '02:03', 'Palm house', 'pump-garden', 'hush', [
    ['', 'An old man picks up the garden phone. He whispers so as not to wake the children.'],
    ['Porter', 'They took our stairs away. We go up in the cage now. I’d need all three lifts.'],
    ['Ines', 'I can put the hill on emergency current. It means cutting the hospital laundry and the whole of the exchange.', 'ines'],
    ['Mara', 'And the council can see who did it.'],
    ['Ines', 'Yes. I’ve had a long time to think about what they can see.'],
    ['', 'Through the tube you hear a wooden broom handle tap the rising water.'],
  ], [action('cage', 'Ask the porter to count the beds')]),

  scene('arcade', 'The old fish stairs', '02:02', 'Market culvert', 'market', 'tension', [
    ['', 'On the inspection screen you see the tiled fish above the market entrance. Brass scales, a green bottle for an eye.'],
    ['Teo', 'Dad used to tell us it was real. Just very slow.', 'teo'],
    ['Mara', 'He used to tell you that.'],
    ['', 'The route forks here. Down the fish stairs and out by the docks, or through the burial terraces.'],
    ['Teo', 'Both get it away from the beds. One puts half our grandparents in the sea.'],
    ['Sil', 'You still have time to get me to the bridge. Say the word.', 'sil'],
  ], [
    action('terraces', 'Check the night market line'),
    action('span', 'Send Sil to the floating bridge', { hint: 'Close the overflow. Try for the reed beds.' }),
  ]),

  scene('span', 'The wedding bridge', '02:04', 'Floating bridge', 'ferry', 'storm', [
    ['Sil', 'Wedding party halfway across. It’s the only stretch their old people can do without steps.', 'sil'],
    ['', 'Against the white water you make out a white dress. A dozen hands keep the hem out of the gaps.'],
    ['Teo', 'We need that bridge ninety degrees round. Tow it, or let it swing up against the houses.', 'teo'],
    ['Sil', 'It’s a quarter mile of wet timber, love. Let me count how many engines I’ve got.'],
  ], [action('tow', 'Unpin the inshore end')]),

  scene('cage', 'One hundred and nine', '02:10', 'Palm house', 'pump-garden', 'tension', [
    ['Porter', 'One hundred and nine with me. I’ve put the little ones in the first lift.'],
    ['Ines', s => inesWill(s) ? 'Stay on the line with me if I do this.' : 'How do I know you won’t let the water in as soon as my phones go dead?', 'ines'],
    ['Teo', 'Or I can shut the garden off again. We send it back down here. All of it.', 'teo'],
    ['', 'A child in the cage strikes two coins together. One, two. One, two.'],
  ], [
    ...wager('porter', 'first', 'Rely on Ines to run the lifts', inesWill, 'Flood the garden as the lifts rise.'),
    action('cellar', 'Keep the garden dry at our expense'),
  ]),

  scene('terraces', 'Houses of the dead', '02:09', 'Market culvert', 'market', 'hush', [
    ['', s => s.flags.evacuated ? 'The arcade stands empty. One last fish lies beside the scales, working its mouth.' : 'People crowd the counters. They’ve got the smallest children up on the ice.'],
    ['Teo', 'If we take the terraces, do you know which row goes first?', 'teo'],
    ['Mara', 'Yes.'],
    ['', 'Nine years of scrubbing moss off the stone. Each winter more of the letters come away under your thumb.', 'grief'],
  ], [
    ...wager('scales', 'ice', 'Send the surge down the fish stairs', s => s.flags.evacuated, 'Spare the burial ground.'),
    action('bones', 'Open the burial terraces'),
  ]),

  scene('tow', 'An inch of slack', '02:11', 'Floating bridge', 'storm', 'tension', [
    ['Sil', s => s.flags.fleet ? 'Volunteer boats on both sides. Say when.' : 'Just the Quince. If it swings broadside, it’ll drag me under with it.', 'sil'],
    ['Teo', 'The other way, we let it hit the houses. A whole street of them.'],
    ['', 'Along the bank, front doors open one after another. People come out with mattresses to catch the bridge.'],
    ['Sil', 'Mara. My rope’s going tight.'],
  ], [
    ...wager('waltz', 'hem', 'Have Sil tow the bridge clear', s => s.flags.fleet, 'Trust the boats on the water.'),
    action('mattresses', 'Let the houses take the impact'),
  ]),
]

const wheel = [
  scene('wheel', 'The fourth tooth', '01:58', drum, 'pump-wheel', 'machine', [
    ['', 'The old wheel rises out of its pit like the ribs of a ship. Salt has grown little teeth of its own between the iron ones.'],
    ['Teo', 'She’d count under her breath. One, two, three, kick. On four it always stuck.', 'teo'],
    ['Mara', 'You used to do it in your sleep.'],
    ['', 'You crack the inlet. One. Two. Three. The wheel stops dead and the sea keeps coming.'],
    ['Teo', 'Somebody has to go in. Unless we find her timing marks, or get a boat to pull us through the bad tooth.'],
  ], [
    action('pit', 'Go below with Teo'),
    action('marks', 'Look for Oda’s timing marks'),
    action('hawser', 'Ask Sil for a tow'),
  ]),

  scene('pit', 'The diving bell', '02:03', 'Wheel pit', 'pump', 'tension', [
    ['', 'You crawl through the bell under the wheel. At the end of the pipe you find a tiny pair of blue sandals, neatly buckled.'],
    ['Mara', 'These were yours.', 'mara'],
    ['Teo', 'She used to make me sit up on that beam while she worked. I was terrified of getting my socks wet.'],
    ['Mara', s => sealed(s) ? 'She always said you’d have a happier life if you couldn’t swim.' : 'She left you a message. “Teo. If you get the chance, be an awful swimmer.”'],
    ['Teo', 'I know. The city never lets a good one leave.', 'teo'],
  ], [action('breath', 'Climb out along the beam')]),

  scene('marks', 'The little red book', '02:03', 'Fitter’s bench', 'light', 'hush', [
    ['', 'Under the paint on the flywheel you find two arrows in red carpenter’s pencil. They point in opposite directions.'],
    ['Teo', 'One for winter. One for summer. They moved the tide clock when they built the wall.', 'teo'],
    ['Mara', 'And tonight’s the last night of winter.'],
    ['', s => s.flags.ledger ? 'Oda’s notebook is damp inside your coat. The pages of tide tables are stuck together.' : 'In the dust on the bench you see the pale rectangle where she kept her book of tides.'],
    ['Ines', 'I can give you the official setting. It’s been nine years since anyone’s tried it.', 'ines'],
  ], [
    action('arrows', 'Take a reading off the wall'),
    action('hawser', 'Stop guessing and call Sil', { hint: 'Have the Quince pull the wheel free.' }),
  ]),

  scene('hawser', 'Last tree aboard', '02:04', 'Tow basin', 'ferry', 'rain', [
    ['Sil', 'I’ve got a line through the wheel. Had to move the orchard.', 'sil'],
    ['', 'On the quay, seven little trees in cork tubs bend double in the wind. The eighth is still tied to the deck.'],
    ['Mara', 'You kept the pear.'],
    ['Sil', 'You said it takes eight years for fruit. It’s been seven.'],
    ['', 'The Quince edges out. The cable rises behind her, dripping a straight line across the basin.'],
  ], [action('pull', 'Signal the first pull')]),

  scene('breath', 'An awful swimmer', '02:10', 'Wheel pit', 'pump-grip', 'tension', [
    ['', 'The fourth tooth is free. A loose plank knocks your brother off the beam. The wheel begins to turn.'],
    ['Teo', 'Don’t come in! I’ve got a grip!'],
    ['', 'He has to let go before the next spoke comes round. The current under his boots leads out to daylight.'],
    ['Mara', 'Teo, look at me.', 'mara'],
    ['', s => teoWill(s) ? 'He meets your eyes. One hand opens, ready to push off on your word.' : 'He shakes his head at you. He’s winding his sleeves round the beam, tying himself to it.'],
    ['', 'There’s time to throw the brake, if you’re willing to lose the wheel.'],
  ], [
    ...wager('socks', 'blue', 'Tell him to let go', teoWill, 'Trust him to follow your voice.', { hold: { mode: 'let', seconds: 2 } }),
    action('brake', 'Brake the wheel and dive in'),
    action('still', 'Miss the turn', { timeout: true, to: id('blue') }),
  ], 14),

  scene('arrows', 'Nine minutes fast', '02:11', 'Fitter’s bench', 'pump', 'tension', [
    ['', 'The clock on the wall reads two twenty. The one on your wrist says eleven past.'],
    ['Teo', 'Mum set that clock herself. She always liked a head start.'],
    ['Ines', 'Use the winter arrow. The only other record is in her hand.', 'ines'],
    ['', s => s.flags.ledger ? 'You can steam the book open. It will cost you both signatures on the order. A voice alone can’t prove who gave it.' : 'You could follow the marks by eye. One is a little deeper, as if she went over it every day.', 'light'],
  ], [
    ...wager('almanac', 'backward', 'Follow Oda’s own reckoning', s => s.flags.ledger, 'Use her tide table if you have it.'),
    action('winter', 'Set the wheel to city time'),
  ]),

  scene('pull', 'Pear wood', '02:09', 'Tow basin', 'ferry', 'storm', [
    ['', 'The fourth tooth rises half an inch. On the Quince the iron bollard tilts, taking a square of deck with it.'],
    ['Sil', 'One more pull and I lose the stern.'],
    ['Mara', 'Can you get off?', 'mara'],
    ['Sil', 'I’d have to leave her running. It’s a long jump.'],
    ['', 'The pear tree slides into the gap. Its roots come up clutching the shape of the tub.', 'storm'],
  ], [
    ...wager('eighth', 'refusal', 'Ask Sil to leave her boat running', silWill, 'Risk the Quince on one last pull.'),
    action('grove', 'Release the rope and save the boat'),
  ]),
]

const vaultEndings = [
  end('ninety', 'Ninety seconds of daylight', '02:13', 'Starter gallery', 'light', 'hush', [
    ['', s => s.flags.teoCarries ? 'Teo unhooks the lamp from his belt. You have to help him get his fingers off it.' : 'You undo the strap. The warm brass has left a perfect circle in your coat.'],
    ['', 'The cup takes her. For ninety seconds you can see every screw in the ceiling. All along the river the pumps answer.'],
    ['Teo', 'I thought there’d be a sound. I thought we might get one word.', 'teo'],
    ['', 'At daybreak you walk the dry streets together, trying to remember the exact way she said your names.', 'dawn'],
    ['Mara', s => s.flags.ledger ? 'We’ve got the order in her writing. We can start there.' : 'When she was cross with us, she used to get us the wrong way round.'],
  ]),

  end('palm', 'A print in brass', '05:32', 'Works infirmary', 'mara', 'grief', [
    ['', 'The starter takes the weak charge, then the skin of your right palm. The pump makes speed just as Teo drags you clear.'],
    ['', 'At dawn the ward fills with people in dry slippers who have walked here from Low Bell.', 'dawn'],
    ['Teo', 'They want to shake your hand. I told them to come back in April.', 'teo'],
    ['', 'The first thing you learn to do with your left is wind Oda’s light for a roomful of witnesses.'],
    ['Oda', 'My children live down there.', 'light'],
  ]),

  end('mark', 'Lost property', '07:20', 'Office of Returns', 'vault', 'grief', [
    ['', 'The little light fires the whole bank. The water stops just short of the school, leaving a fringe of weed across the steps.'],
    ['', 'A girl comes to your counter at opening time. On the cuff of her coat is the laundry mark you saw in the drawer.', 'light'],
    ['Girl', 'He used to do the buttons up wrong. That’s how I want to see him.'],
    ['', 'You close the hatch. Then you open it, take the stool round to her side and tell her how you spent her father.'],
    ['Mara', 'I knew someone would come. I did it anyway.', 'mara'],
  ]),

  end('lots', 'Every sixth window', '05:48', 'The hill', 'dawn', 'warm', [
    ['', 'The key turns. Hill and harbor lights tumble into the same chute. The sea gets as far as the first tram stop.'],
    ['', 'In the morning every sixth window in Bellweather wears a strip of mourning cloth. The mayor’s is one of them.'],
    ['Ines', 'They’ve taken my office. I’d like my key back for the walk down.', 'ines'],
    ['', 'You walk beside her. At the first house a man asks who gave the order.'],
    ['Mara', 'I did. Get a chair. She’s going to tell you about the last one.', 'mara'],
  ]),

  end('jam', 'A pennyweight', '03:16', 'Sorting floor', 'pump', 'grief', [
    ['', 'The green doors shear the lead weights in two. A sliver falls between the contacts. The sorter catches fire.'],
    ['', 'The vault burns for an hour without turning the pump once. The lower city goes black, then under.', 'storm'],
    ['Teo', 'There was a boy in Temple Street. I took his coin this morning.'],
    ['', 'You spend the next month with him on a salvage boat, calling out addresses over the water.', 'ferry'],
    ['', 'At Temple Street he takes off his boots. You put the boat in a slow circle and wait.'],
  ]),

  end('street', 'Street of empty hooks', '06:40', 'Low Bell', 'market', 'hush', [
    ['', 'The front bank goes white. The sump lifts the sea clean over the wall. Every address on your round survives.'],
    ['', 'You deliver six thousand brass hooks in place of lights. The office pays you by the piece.'],
    ['Teo', 'You could let them send somebody else.', 'teo'],
    ['Mara', 'Somebody else would put them through the slot.'],
    ['', 'In the last house on the street they keep you for tea. Nobody takes your coat.', 'grief'],
  ]),

  end('ledge', 'Seven places set', '04:02', 'Salt pier', 'ferry', 'warm', [
    ['', 'Teo drops. His heels hit stone. The cage folds up behind him with a sound like cutlery falling down stairs.'],
    ['', 'The full bank starts. By four, you can cross the pier without getting your ankles wet.'],
    ['Mrs Pike', 'There’s only enough for seven. You’ll have to share.'],
    ['', 'She lights the seven lamps he carried under his shirt. One by one the men get their last look at the sea.', 'light'],
    ['Teo', 'I shut my eyes when you said to jump. I don’t know why that helped.', 'teo'],
  ]),

  end('seven', 'Eight plates', '05:10', 'Rack lift', 'grief', 'grief', [
    ['', 'He can’t make himself let go. The last thing you see is the white of his knuckles on the mesh.'],
    ['', 'The sump holds. There is one name on the public list of the dead. You have to correct the spelling twice.', 'pump'],
    ['', s => s.flags.teoCarries ? 'They find the foot of Oda’s lamp in the ash, the two V’s still legible.' : 'You sleep with Oda’s lantern strapped to your chest. It makes a bruise that never quite goes away.'],
    ['', 'Come winter, Mrs Pike brings eight plates to the pier. She hands you a spoon.'],
    ['Mrs Pike', 'You can sit here as long as you like, love. Nobody’s taking this table.'],
  ]),

  end('stew', 'A room above the tide', '06:05', 'Salt pier', 'storm', 'rain', [
    ['', 'The drive cuts out. You wind your brother up by hand. Behind you, water is climbing the outside of the building.'],
    ['', 'The old street goes first. You know when the bakery goes because the air fills with the smell of wet flour.', 'market'],
    ['', 'On the roof Mrs Pike counts seven lamps, two Venns and a hundred people with no kitchens.'],
    ['Mrs Pike', 'What I have is a very large pot.'],
    ['', 'By the time the relief boats arrive you are taking orders for the second sitting.', 'dawn'],
  ]),
]

const gardenEndings = [
  end('porter', 'One hundred and ten', '02:35', 'Palm house roof', 'pump-garden', 'warm', [
    ['', 'Ines cuts the exchange. Three cages climb through the palms as the sea lays the trees flat. Low Bell stays dry.'],
    ['Porter', 'One hundred and ten. I’ve done it twice. It comes to one more than I started with.'],
    ['', 'From her desk at Works, Ines asks the porter to put the smallest boy on the line.', 'ines'],
    ['Ines', 'Is she up there with you, love? You can tell him about her now.'],
    ['', 'A girl with no bed ticket climbs out from under his coat. He gives her one of his two coins.', 'pump-garden'],
  ]),

  end('first', 'The first cage', '03:04', 'Palm house', 'pump-garden', 'grief', [
    ['', 'Ines waits for a guarantee you can’t give her. The children get up on the ordinary current. The other two lifts don’t move.'],
    ['', 'The garden takes the whole surge. All through Low Bell people come to their windows and cheer.', 'market'],
    ['Porter', 'I can see them up there. Tell them I went home, will you?'],
    ['', 'You stay on the phone until the last of the air goes out of the line.'],
    ['Mara', 'I know your name. I’m going to tell them your name.', 'mara'],
  ]),

  end('cellar', 'The high road home', '05:58', 'Garden district', 'dawn', 'grief', [
    ['', 'You seal the garden. The valley fills up to the eaves. The two of you get out by the hot pipe that runs up the hill.'],
    ['Teo', 'I always wanted to see where this went.', 'teo'],
    ['', 'It comes out under a bed. A boy pulls you through the floor and gives you half his blanket.'],
    ['', 'By morning the porter has a thousand new tenants. You take the night shift on the door.'],
    ['Mara', 'Yes, you can keep the dog. Bring him in.', 'mara'],
  ]),

  end('scales', 'The green eye', '05:23', 'Fish stairs', 'market', 'dawn', [
    ['', 'The empty arcade takes the overflow. The stalls fold like paper boats and sail out between the piers.'],
    ['', 'Nobody dies on the hill or below it. The city loses its winter stores in eleven minutes.'],
    ['Teo', 'Found something you’ll want.', 'teo'],
    ['', 'In his hand is the green glass eye. You fit it into the door of the new ration office, at the height of a child.', 'light'],
    ['', 'All that hungry spring, the children play at watching you through it.'],
  ]),

  end('ice', 'The men on the ice', '04:43', 'Fish stairs', 'storm', 'grief', [
    ['', 'The first stall breaks loose with six children on it. The fish sellers go in after them, still in their white aprons.'],
    ['', 'From the control room you can see the men passing children hand to hand. Then the screen fills with salt.', 'pump'],
    ['', 'All six are brought up the hill. At the inquiry the council calls it a successful evacuation.'],
    ['Teo', 'Ask them who’ll open the market tomorrow.', 'teo'],
    ['', 'You read the names of the missing into the minutes until the clerk runs out of paper.'],
  ]),

  end('bones', 'Kin to everyone', '07:12', 'Burial terraces', 'grief', 'hush', [
    ['', 'The stone steps break neatly along the mortar. A hundred years of Bellweather pours into the harbor.'],
    ['', 'The market and the garden are spared. The families come down together with sieves and clean pillowcases.', 'dawn'],
    ['Teo', 'How will we know which bits are ours?'],
    ['Mara', 'We won’t.'],
    ['', 'On the bare hill you dig one long grave. It takes all summer to agree on the words for it.'],
  ]),

  end('waltz', 'The long way to the altar', '03:30', 'Reed beds', 'ferry', 'warm', [
    ['', 'The volunteer boats turn the bridge so gently that the wedding party turns with it. The sea spreads thin over the reeds.'],
    ['Sil', 'They’ve asked if we could keep going. Apparently his mother’s on the other side.', 'sil'],
    ['', 'The road stays out on the marsh for a month. Half the hill walks through Low Bell to get to work.'],
    ['', 'By the time the bridge goes back, the bakery has picked up enough trade to hire your brother.', 'market'],
    ['Teo', 'Four in the morning. Dry feet. I said yes.'],
  ]),

  end('hem', 'The white hem', '05:46', 'Tow basin', 'storm', 'grief', [
    ['', 'The Quince swings broadside under the bridge. She goes down with the rope still tight.'],
    ['', 'The weight of the hull pulls the bridge round. Water runs out into the reeds. The last walker makes the bank.'],
    ['', 'At dawn the bride comes to find you. She has cut the silk off her dress to carry what they found of Sil.', 'grief'],
    ['Bride', 'I’m sorry. I couldn’t get the mud out of it.'],
    ['', 'You wash the silk in the basin. You keep washing long after the water runs clear.'],
  ]),

  end('mattresses', 'Soft landings', '04:20', 'Bridge Street', 'gate', 'rain', [
    ['', 'The bridge takes the fronts off nineteen houses. The mattresses keep the people on it from going through the windows.'],
    ['', 'Behind the wreck the spillway opens wide to the marsh. The water drops. Nobody is missing.', 'dawn'],
    ['Sil', 'Come look at this. You can see straight into everybody’s life.', 'sil'],
    ['', 'A man in a blue nightshirt is making eggs for the wedding party on a stove six feet above the street.'],
    ['', 'You and Sil take opposite ends of a bedsheet and hang him a wall.'],
  ]),
]

const wheelEndings = [
  end('socks', 'Two dry socks', '05:00', 'Outlet beach', 'dawn', 'warm', [
    ['', 'He lets go. The next spoke comes down through clear water. The fourth tooth clicks softly into place.'],
    ['', 'By dawn the tide wheel has emptied Low Bell without spending a single light. You are still walking the outlet beach.'],
    ['Teo', 'Have you got my shoes?', 'teo'],
    ['', 'He’s sitting on a groyne with his feet tucked under him. You take off your boots and peel off your socks.'],
    ['Mara', 'I’ll tell them you sank like a stone.', 'mara'],
  ]),

  end('blue', 'A vacancy at Works', '04:50', 'Wheel pit', 'pump', 'grief', [
    ['', 'He holds on a second too long. The spoke sweeps the beam clean. Somewhere above you the pump catches.'],
    ['', 'The water drains out of Low Bell. It takes them until morning to get the wheel to give up your brother.', 'grief'],
    ['', 'At his inquest the foreman asks if you know another strong swimmer in the family.'],
    ['', 'You set the little blue sandals on the table between you, buckles fastened.'],
    ['Mara', 'That was the last one.', 'mara'],
  ]),

  end('brake', 'Under one roof', '06:15', 'Upper station', 'storm', 'rain', [
    ['', 'The brake bites through the rim. You go in after Teo. He has enough breath for both of you on the way up.'],
    ['', 'With the wheel in pieces, water climbs to the second floor. Nine streets take shelter in the upper station.', 'pump'],
    ['Teo', 'That thing cost the city a fortune.'],
    ['Mara', 'So did you.'],
    ['', 'You give him the dry half of your coat. He falls asleep standing up, his forehead on your ear.', 'teo'],
  ]),

  end('almanac', 'The missing page', '06:23', 'Fitter’s bench', 'light', 'hush', [
    ['', 'The pages peel apart. The ink on the order runs to a blue thumbprint. Beneath it, a whole extra tide between winter and spring.'],
    ['', 'You set the wheel between the arrows. It turns in a long even pull. The city wakes to dry floors and full lamps.', 'dawn'],
    ['', 'The inquiry returns the light in its wrapping. Without the signatures, the voice on the wire could be anyone’s.', 'light'],
    ['Teo', s => sealed(s) ? 'They didn’t even break the seal.' : 'They made us play it three times. They all knew who it was.', 'teo'],
    ['', 'You set the light on your kitchen table. All winter the city keeps its lamps. Your mother keeps the blame.', 'grief'],
  ]),

  end('backward', 'Salt in the taps', '03:50', 'Old tide house', 'pump', 'grief', [
    ['', 'The deeper arrow is the wrong one. The wheel runs backward, driving the sea into the drinking mains.'],
    ['', 'For three weeks Bellweather queues for fresh water at the railway siding. Your brother measures it out in a tea mug.', 'market'],
    ['Teo', 'You should see the inside of a pipe. Little white trees, all along the seam.'],
    ['', 'The city offers you a new round. House to house, two pails at a time. You take it.'],
    ['', 'You have always known which doors need an extra knock.', 'dawn'],
  ]),

  end('winter', 'A borrowed winter', '05:33', 'Hospital quay', 'ferry', 'rain', [
    ['', 'The city setting buys nine minutes. Then the new tide strikes the wheel from the other side and tears it loose.'],
    ['', 'In those nine minutes the night staff get every patient across the hospital footbridge. The ward goes out to sea empty.'],
    ['Ines', 'I can get you the names of the ones who made it.', 'ines'],
    ['Mara', 'And the ones down here?'],
    ['', 'You watch the empty beds pass under the bridge, still neatly made. She stays on the line.', 'grief'],
  ]),

  end('eighth', 'The eighth year', '05:19', 'Tow basin', 'dawn', 'warm', [
    ['', 'Sil jumps. The Quince pulls herself apart, and the great wheel takes its first full turn in nine years.'],
    ['', 'The cellar walls sweat a little. That’s as far as the sea gets. You fish a tangle of roots out of the basin.', 'ferry'],
    ['Sil', 'I’m going to need a patch of dirt. Somewhere above the waterline.', 'sil'],
    ['Mara', 'I’ve got a roof.'],
    ['', 'The next winter a single hard pear grows between the chimney pots. You eat it standing up, passing it back and forth.'],
  ]),

  end('refusal', 'Her own captain', '05:25', 'South moorings', 'ferry', 'grief', [
    ['Sil', 'You don’t get to spend my boat for me.', 'sil'],
    ['', 'She cuts loose. The wheel rolls back. In the space of a breath the harbor comes up through the floor.'],
    ['', 'The Quince makes eleven trips that night. Sil takes the last of the stranded fitters off the roof at five.', 'dawn'],
    ['', 'You step aboard. She gives you a blanket and tears you a ticket, exactly as she would for a stranger.'],
    ['Sil', 'Keep the stub. There’s a free ride back when the water goes.'],
  ]),

  end('grove', 'An orchard adrift', '06:30', 'South Sump', 'ferry', 'hush', [
    ['', 'You let the cable run free. The water fills the low streets. The tide wheel stands dead still in the middle of it.'],
    ['', 'Sil brings the Quince alongside. You load seven trees and as many neighbors as the deck will hold.', 'sil'],
    ['Teo', 'Where are we taking them?'],
    ['Mara', 'Anywhere that’ll let us put down the trees.'],
    ['', 'By spring you have a little settlement upriver. The children call it Bellweather. Nobody has the heart to stop them.', 'dawn'],
  ]),
]

export const pump = [
  ...arrival, ...draw, ...garden, ...wheel,
  ...vaultEndings, ...gardenEndings, ...wheelEndings,
]
