export const spireSummaries = {
  'spire-injunction': 'Mum’s own notebook proved she acted under orders. The court flooded the hill instead, and the street stayed dry.',
  'spire-dismissed': 'Mara went to court without Mum’s notebook. The sea gate opened on her street, and she drew its houses from memory.',
  'spire-correction': 'Mara traded the court case for one sentence from Voss. Mum’s name was cleared as her street went under.',
  'spire-first-turn': 'Teo gave the order on air. Six fitters flooded the hill baths, kept the street dry, and gave themselves up together.',
  'spire-window': 'Mara asked Teo to lead before he trusted her. The wheel never turned, and the fitters pulled neighbours up onto the roof.',
  'spire-voice': 'Mara gave the gate order in her own name. The street stayed dry, and she was arrested in the room where they once held Mum.',
  'spire-homecoming': 'Mara took down a hundred and nine family claims. Every light went home, the pumps stalled, and the street slept on the hill.',
  'spire-lost-names': 'Mara invited claims with nowhere to keep them. The power failed, the names were lost, and those lights fed the pumps.',
  'spire-donors': 'Mara asked families to give up their dead. The gifts drained the streets, and the flooded workshops cost three hundred jobs.',
  'spire-carillon': 'Mara turned the little boats into a line of bells. Every boat crossed in the dark, though the street still needed rebuilding.',
  'spire-missing-bell': 'Mara tried to guide the crossing with too few boats. Eleven stuck in the mud, two rolled over, and survivors dug each other out.',
  'spire-chain': 'Mara raised the harbour chain. Every drifting boat was saved, but no ships could dock and the city faced a hungry winter.',
  'spire-salt': 'Mara flooded an empty market to drain twelve streets. Everyone lived, and the city lost its awnings and its winter food.',
  'spire-aprons': 'Mara sent the sea through a full market. Twelve streets drained, and Bram the porter and seven traders went out with the water.',
  'spire-paper': 'Mara gave up the records hall to drain her street. Every deed was lost, and neighbours swore one another’s homes back.',
  'spire-orchard': 'Sil made her boat into a bridge. Every patient walked across, her home became scrap, and her trees took root beside the ward.',
  'spire-eleven-yards': 'Mara asked for Sil’s boat before earning her trust. Sil kept her home, nine patients were lost, and she returned Mara’s things.',
  'spire-triage': state => state.flags.spirePassenger === 'nurse'
    ? 'The nurse went with Sil. Every breathing machine crossed, and the nurse stayed behind and lost three toes to the cold.'
    : state.flags.spirePassenger === 'pilot'
      ? 'The young pilot went with Sil. Twenty people crossed, and four breathing machines fell silent upstairs before help returned.'
      : 'An orderly put the walking patients first. Twenty crossed, and four breathing machines fell silent upstairs.',
  'spire-lilies': 'Voss’s key opened the hill reservoir. The street stayed shallow, while the grand hotel filled and its families fled downhill.',
  'spire-impostor': 'Mara tapped out the director’s call sign with a spoon. The keeper refused it, and her whole street broke apart.',
  'spire-pears': 'The gardeners cut their banks on Mara’s word. A thousand pear trees took the sea, both wards stayed dry, and six trees lived.',
  'spire-ninety': 'Mara spent Mum’s sealed light on the gate crews. Teo came home, and their mother’s last words were never heard.',
  'spire-trickle': 'Mum’s spent light failed after one order. The gates opened out of turn, and Teo was crushed in the lower gallery.',
  'spire-seconds': 'Mara kept Mum’s light and trusted three watches. The water divided, but one slow watch broke Teo’s leg and ended his job.',
  'spire-caucus': 'Voss gave up command when Mara trusted her to. The crews elected their own chief and voted that nobody rules the gates alone.',
  'spire-office-hours': state => state.flags.spireSigned
    ? 'Mara had signed beside Voss. Voss read her name on air as the street filled, and the people who lost their homes came looking.'
    : 'Mara never signed. Voss burned the vault to feed the pumps, and three hundred families came to ask for lights that were gone.',
  'spire-successor': 'Mara took the director’s chair and drowned the ferry yard to save her street. A year later a parent asked her for the same mercy.',
};
