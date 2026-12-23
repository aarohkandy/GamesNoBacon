// Each thing Mara took from the shelves changes one small rescue. The first
// line of the pair is spoken on the way into the station (pump-entry by Teo,
// spire-entry by Voss, ferry-entry by Sil). The second is what the notebook
// records once the night is over. None of them proves who opened the gate.
const cases = {
  'pump-entry': {
    living: [
      'Your signature freed the lads. The youngest is carrying his dad up the stairs.',
      'The youngest fitter went back for the man in the next bed, and then went back three more times.',
    ],
    rent: [
      'The fish woman bought a handcart with that ten pounds. Our old watchman’s in it.',
      'The watchman reached the infirmary. A receipt for one cart ride, paid in full, hangs on his kitchen wall.',
    ],
    receipt: [
      'That pink slip of yours. They’ve just given a woman her son’s light back.',
      'The clerk handed back seven more lights before anyone stopped him. Every family kept its pink slip.',
    ],
    empty: [
      'No signed tags, so the lads can’t leave. They’re passing their coats up the stairs.',
      'The fitters got out when the gate came off its hinges. By then they had given away every dry coat.',
    ],
  },
  'spire-entry': {
    living: [
      'You signed them out. That’s twelve names I can strike off tonight’s death list.',
      'The clerk telephoned all twelve homes before the sea came in. One father had already covered the mirrors.',
    ],
    rent: [
      'Your fish woman’s on the public telephone. She’s left it off the hook for her whole street.',
      'The call passed from window to window. The whole street was out of its cellars before the surge.',
    ],
    receipt: [
      'The night clerk saw your pink slip. He’s pulled the notice calling those families thieves.',
      'Three families kept their rooms. The clerk gave his evidence in his stocking feet.',
    ],
    empty: [
      'They’re reading out the dead in my corridor. Your brother’s twelfth. Somebody tell that clerk he’s alive.',
      'The correction went out after eleven other homes had already been told to come and collect their sons.',
    ],
  },
  'ferry-entry': {
    living: [
      'Those tags you signed. Three fitters are swinging the sickbed crane over the quay.',
      'The crane kept going after the boat left. It made thirty-four trips before the motor drowned.',
    ],
    rent: [
      'Your fish woman’s knee deep by the ramp, loading children onto a float.',
      'The fish woman floated six children to the wool hall. By morning every one of them could tie a knot.',
    ],
    receipt: [
      'Look. Your pink slip. The guard’s cutting that porter’s hands free.',
      'The porter went back down the steps with his barrow. The two women he carried out spoke for him at the inquiry.',
    ],
    empty: [
      'They’re turning a porter back at the gate, and we’ve nothing to show them.',
      'The porter spent the night behind the bars. At dawn his neighbours took the gate off with a car jack.',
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
