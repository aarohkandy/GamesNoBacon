// Each document changes a small, independent rescue. No document can certify
// who opened the sea gate. That proof still lives in Oda's original ledger.
// The first beat is on the way into the station. The second reaches the
// courier's field record once the city has lived through the breach.
const withoutKey = {
  'pump-entry': {
    living: [
      'Your signatures got the duty gate unlocked. Len, the youngest fitter, is carrying his father up the iron stairs. Teo has propped the gate open with his boot.',
      'Len came back for the man in the next bed. By his fourth trip he’d worked out how to carry the mattress.',
    ],
    rent: [
      'Nell is selling tea at the pump gate. You give her the ten pounds. She buys the coalman’s handcart on the spot and eases the old watchman into it.',
      'Nell got the watchman to the infirmary. On his kitchen wall there’s a receipt for one ride, paid in full.',
    ],
    receipt: [
      'At the cage a woman shows you a pink slip. Her dead son couldn’t write. You lay the canceled forgery beside his signature. The clerk lifts the bar and lets her take his light.',
      'The clerk gave seven more lights back before his supervisor arrived. Every family kept its pink slip.',
    ],
    empty: [
      'The fitters are passing their coats through the duty gate to the people on the stairs. Without signed tags they have to stay on the other side.',
      'The fitters got out when the gate came off its hinges. By then the men had given away every dry coat.',
    ],
  },
  'spire-entry': {
    living: [
      'The tower’s death roll is already on the music stand. With your twelve signed tags, Ines strikes out the pump crew before the clerk can read their names to their families.',
      'The clerk telephoned all twelve households before the breach. Len’s father had already covered the mirrors.',
    ],
    rent: [
      'Nell Ward is at the tower steps. You give her the ten pounds. She feeds the first sixpence into the public phone, calls her street and leaves the receiver off the hook.',
      'By passing the call from window to window, Nell got the whole street out of its cellars before the surge.',
    ],
    receipt: [
      'The tower clerk sees the pink slip that Voss canceled for you. He finds three more in the broadcast file with the same signature and pulls the notice accusing those families of theft.',
      'Three families kept their rooms. The clerk had to give evidence in his stocking feet. His shoes were still drying on the tower stove.',
    ],
    empty: [
      'In the tower corridor a clerk is reading the names of the dead. Teo’s is the twelfth. You make him lean out of the window and listen to your brother shouting up from the sump.',
      'The correction went out after the first eleven households had already been told to come and collect their sons.',
    ],
  },
  'ferry-entry': {
    living: [
      'The twelve tags you signed have released the relief shift. Len and two other fitters lower the yard’s cradle over the quay. The first passenger is a man in a bath chair.',
      'The cradle kept moving after we cast off. Len counted thirty-four rides up to the quay before the motor went under.',
    ],
    rent: [
      'Nell Ward is knee-deep at the gangway. You give her the ten pounds. She buys a fish float from the man beside her and starts loading it with the children on the steps.',
      'Nell took six children to the wool exchange on her float. By morning they could all tie a bowline.',
    ],
    receipt: [
      'A porter is barred from the quay for stealing an undelivered light. You show the guard how the signature on your pink slip was forged. He cuts the porter’s wrists free.',
      'The porter went back down the steps with his handbarrow. The two women he carried out signed their own names at the inquiry.',
    ],
    empty: [
      'A guard at the gangway is turning a porter away. His pink receipt says he collected a light he swears he never saw. You have nothing to show the guard.',
      'The porter spent the night behind the customs grille. At dawn his neighbors took the grille off with a jack.',
    ],
  },
};

// The same people are waiting in each cutaway. With the key, Mara can
// give an order on their behalf and has to answer for what follows.
const withKey = {
  'pump-entry': {
    living: [
      'Your tags let Len carry his father out. When the foreman stops his pay at the gate, you show the key. Rescue work counts as a shift.',
      'Len came back for the man in the next bed. The pay clerk wanted to know how many minutes that took. I put down the whole night.',
    ],
    rent: [
      'Nell spends her ten pounds on the coalman’s cart. You show him the key. He takes the handles while she eases the watchman aboard.',
      'They got the watchman to the infirmary. The coalman sent me a bill for his time. Nell sent me back to Works for the last eight shillings.',
    ],
    receipt: [
      'The same hand signed for your mother and this woman’s son. You lay the key across both pink slips and order the clerk to open the cage.',
      'She held her boy’s light while the clerk handed out seven more. Works charged all eight against my wages.',
    ],
    empty: [
      'A fitter passes his red coat through the locked gate. You hold up the key and order the chain cut. The watchman writes your name on his cuff.',
      'By the time the chain parted, the woman in the red coat had gone under twice. She walked out on her own feet.',
    ],
  },
  'spire-entry': {
    living: [
      'Ines strikes twelve men off the death roll. You lay the key on their duty tags and order the clerk to put the pump room on the air.',
      'Len asked his father to pick up the phone in the hall. Every kitchen in Bellweather heard the old man tell him to put his scarf on.',
    ],
    rent: [
      'Nell feeds sixpence into the tower phone. You show the operator your key and tell her to ring every house on Nell’s street at once.',
      'Nell got the whole street out. A midwife across the canal waited nine minutes for a line. She sent a boy running for the doctor.',
    ],
    receipt: [
      'Three more pink slips in the tower file. All in the hand that signed for you. You show the key and order the clerk to read the forgeries on air.',
      'The three families kept their rooms. I made the clerk read the apology as loud as he’d read the charges. He moved his chair closer to the microphone.',
    ],
    empty: [
      'The clerk sees your key and stops to let you check the death roll. Teo is on it. You take the clerk to the window and point down at your brother.',
      'We caught the list before it went out. I kept the page. The time they’d put down for Teo’s death was still twenty minutes away.',
    ],
  },
  'ferry-entry': {
    living: [
      'Your tags freed Len’s crew. The yard crane is for freight only. You show the key and ask the man in the bath chair how he is with heights.',
      'Thirty-four people came up in the cradle. The yard clerk wrote my name beside every one of theirs.',
    ],
    rent: [
      'Nell buys a fish float with her ten pounds. Six children on the steps. You show the seller your key and order him to take the oars.',
      'He got all six to the wool exchange. His own little girl was there, asleep in a basket. Nell rowed the next trip alone.',
    ],
    receipt: [
      'The guard sees the forgery on your pink slip and cuts the porter free. You hold out the key and order him to open the rest of the cells.',
      'The guard named me at the inquiry. The porter named the two women he’d carried out. They’d saved him a seat between them.',
    ],
    empty: [
      'The guard holds up a porter’s pink slip. You have no proof it’s a forgery. You show the key and take the man into your own custody.',
      'The porter spent the night carrying people up the steps in his barrow. At six he came back to turn himself in.',
    ],
  },
};

function rescueAt(entry, state) {
  const cases = state.flags.key ? withKey : withoutKey;
  const pair = cases[entry]?.[state.flags.archive];
  if (!Array.isArray(pair)) throw new Error('Unknown vault route at ' + entry);
  return pair;
}

export function archiveBeat(entry, state, aftermath = false) {
  return rescueAt(entry, state)[aftermath ? 1 : 0];
}

export function archiveFrame(entry, state) {
  rescueAt(entry, state);
  return 'echo-' + entry.split('-')[0] + '-' + state.flags.archive;
}
