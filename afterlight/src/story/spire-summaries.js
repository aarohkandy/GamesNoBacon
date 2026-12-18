export const spireSummaries = {
  'spire-injunction': 'You proved Oda acted under orders. The court flooded the hill reservoir instead, and Low Bell kept its streets.',
  'spire-dismissed': 'You petitioned without Oda’s book. The court opened Low Bell, and you rebuilt its drowned streets from memory.',
  'spire-correction': 'You traded the challenge for Oda’s exoneration. Her name was cleared as Low Bell disappeared beneath the flood.',
  'spire-first-turn': 'You trusted Teo with the order. His six fitters flooded the hill baths, kept Low Bell dry, and surrendered together.',
  'spire-window': 'You asked Teo to lead without his trust. The bypass stayed shut, Low Bell filled, and the fitters pulled neighbors onto the roof.',
  'spire-voice': state => state.flags.key
    ? 'Your order flooded the hill gardens and saved Low Bell. The signed key tag sent six fitters home. You gave evidence in Oda’s old holding room.'
    : 'You gave the bypass order yourself. Private gardens flooded, Low Bell survived, and you were arrested in Oda’s old holding room.',
  'spire-homecoming': 'You recorded 109 family claims. Their lights came home, the sump stalled, and Low Bell spent the night on the hill.',
  'spire-lost-names': 'You invited claims with nowhere to preserve them. The names vanished at blackout, and the disputed lights fueled a dry morning.',
  'spire-donors': 'You asked families to donate their dead. The gifts drained the tenements, while the flooded workshops cost 300 winter jobs.',
  'spire-carillon': 'You used the volunteer fleet as a chain of bells. Every boat cleared the black crossing, though Low Bell still needed rebuilding.',
  'spire-missing-bell': 'You tried to guide the crossing with too few boats. Eleven grounded on the mud flats, two capsized, and survivors dug one another out.',
  'spire-chain': 'You closed the harbor with its chain boom. Every drifting boat survived, but freight stopped and the city faced a hungry winter.',
  'spire-salt': 'You flooded an empty market to drain twelve streets. Everyone lived, while the city lost its awnings and a winter’s food.',
  'spire-aprons': 'You sent the surge through an occupied market. Twelve streets drained, while the porter and seven traders went out with the water.',
  'spire-paper': 'You sacrificed the records hall to drain Low Bell. Its deeds vanished, and neighbors spent eleven months restoring each other’s homes.',
  'spire-orchard': 'You asked Sil to make the Quince a bridge. Every patient crossed, her home became scrap, and its orchard took root beside the ward.',
  'spire-eleven-yards': 'You asked without having earned Sil’s trust. She saved her home, nine patients were lost, and she returned every possession you left aboard.',
  'spire-triage': state => state.flags.spirePassenger === 'nurse'
    ? 'You sent the nurse with Sil. Every breathing machine crossed, while the nurse stayed behind and lost three toes to the cold.'
    : state.flags.spirePassenger === 'pilot'
      ? 'You sent the pilot with Sil. Twenty people crossed, while four breathing machines fell silent upstairs before help returned.'
      : 'An orderly put the walking patients first. Sil got twenty people across. Upstairs, four breathing machines fell silent.',
  'spire-lilies': 'You used the authority key to open the hill reservoir. Low Bell stayed shallow, while the Winter Hotel filled and its families fled.',
  'spire-impostor': 'You copied the director’s call sign without her key. The keeper refused, Low Bell broke apart, and your spoon became the evidence.',
  'spire-pears': 'You asked the gardeners to cut the orchard banks. A thousand pear trees took the sea, both wards stayed dry, and only six trees survived.',
  'spire-ninety': 'You spent Oda’s sealed light on the gate crews. Three channels divided the crest, Teo came home, and her last words stayed unheard.',
  'spire-trickle': 'You offered Oda’s exhausted light to the circuit. The voice failed after one order, and the mistimed gates crushed Teo in the lower gallery.',
  'spire-seconds': 'You kept Oda’s light and trusted three hand clocks. The crest divided, but a slow watch broke Teo’s leg and ended his pump duty.',
  'spire-caucus': 'You trusted Ines to surrender command. The crews elected their own chief, flooded the hill tunnels, and voted to end one-person rule.',
  'spire-office-hours': state => state.flags.spireSigned
    ? 'You had signed Ines’s flood order. She read your name on air as Low Bell filled, and its dispossessed climbed the hill to confront you.'
    : state.flags.spirePatch === 'director'
      ? 'Ines took the microphone when your ten seconds ran out. She burned the vault lights to feed the sump. Three hundred families carried your words to her door.'
      : 'You tore off the witness line. On the back, Ines ordered the vault lights burned to feed the sump. Three hundred families came to reclaim memories that were gone.',
  'spire-successor': 'You took Ines’s chair and drowned the depot and ferry fleet to save Low Bell. A year later, another parent brought you the same plea.',
};
