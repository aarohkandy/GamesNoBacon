// Each document changes a small, independent rescue. No document can certify
// who opened the sea gate. That proof still lives in Oda's original ledger.
// The first beat is on the way into the station. The second reaches the
// courier's field record once the city has lived through the breach.
const cases = {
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

export function archiveBeat(entry, state, aftermath = false) {
  const pair = cases[entry]?.[state.flags.archive];
  if (!pair) throw new Error('Unknown vault route at ' + entry);
  return pair[aftermath ? 1 : 0];
}

export function archiveFrame(entry, state) {
  const document = state.flags.archive;
  if (!Object.hasOwn(cases[entry],document)) throw new Error('Unknown vault document at ' + entry);
  return 'echo-' + entry.split('-')[0] + '-' + document;
}
