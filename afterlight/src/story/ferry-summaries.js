export const ferrySummaries = {
  'ferry-count': 'Teo gave up his lamps to lower twelve beds onto the deck. Mara counted him up the dark stairs, and all twelve patients sang along.',
  'ferry-note': 'Teo kept his tunnel lit for forty fitters. Sil took the roof patients at dawn, and the porter and his lift stayed under the water.',
  'ferry-beds': s => s.flags.ferryPromise === 'go'
    ? 'Mara kept her promise and held course. Seven patients reached land alive, and Sil never came up out of the lift.'
    : 'Mara turned back for Sil and lost a patient over the rail. Six reached land, and the two of them faced the family together.',

  'ferry-tea': 'The little boats cleared both roofs at the cost of one of them. Its owner got the first ferry contract, signed on the back of a menu.',
  'ferry-empty': 'Forty patients were saved. The harbour launch Mara counted on never moved, and the missing children’s names filled the window.',
  'ferry-roll': 'Mara took the children aboard. Forty patients went down with the other roof, and Sil kept the children’s names for years.',

  'ferry-orchard': 'Mara spent Mum’s last ninety seconds lifting the harbour chain for thirty-one patients. Neither child ever heard her voice.',
  'ferry-bell': 'Mum’s spent light raised one link of the chain. The ward broke against it, and five nurses were pulled from the wreck.',
  'ferry-island': s => s.flags.ferryLoad === 'seats'
    ? 'Patients filled every space where the trees had stood. The ward rode the surge onto two roofs, and Mara ferried visitors up all year.'
    : 'Four patients went uphill and the ward drifted. It came to rest across two roofs, where Mara brought visitors for a year.',

  'ferry-glove': 'Mara held the throttle while Sil tied on. Four hundred people walked across the boat before she could free Sil from the frozen post.',
  'ferry-following': s => s.flags.ferryPromise === 'go'
    ? 'Sil broke the promise she had asked for. She turned back for Mara, the bridge broke after a hundred crossed, and both lost their papers.'
    : 'Sil made the turn Mara had promised to make for her. Only a hundred crossed before the bridge broke, and both lost their papers.',
  'ferry-keel': 'Sil sank her own home to close the gap. The people who crossed left coins enough to build her a walkway and a new door.',

  'ferry-surety': 'Voss’s key put the cost of the rescue on the city. Everyone reached the hill, and the customs stair stayed open to all.',
  'ferry-installments': 'Mara signed for four hundred people and got them upstairs in minutes. She owes twenty-six years of work for what they carried.',
  'ferry-cargo': 'Sil drove her boat through the customs glass. The flood turned up hundreds of lights packed for sale, and Mara read out their names.',

  'ferry-clock': 'The empty arcade got everyone to the milk train in time. Mara and Sil left the boat behind and rode inland to start again.',
  'ferry-carts': 'Mara split the crowd in a market still full of barrows. Nine people died where the two streams met.',
  'ferry-catch': s => s.flags.fleet
    ? 'Little boats found the last three after the bridge broke. The fish crane that lifted the crowd became the city’s first free lift.'
    : 'The bridge gave way before everyone was up. After a night searching the water, Mara and Sil kept the fish crane running as a free lift.',

  'ferry-margin': 'Mum’s notebook proved the city ordered the flood. The keeper struck out all hundred and six debts, and the paper printed her notes.',
  'ferry-stay': 'The keeper signed a delay until six. All the debtors got ashore, and Mara joined their families in refusing to pay.',
  'ferry-deed': 'Sil traded her boat for sixty-three debts, then stole it back to save twenty more. She lived under another name ever after.',

  'ferry-eleven': 'Mara backed Voss as she freed eleven ships from debt. Three joined the rescue, and Voss gave up her seal to answer for Mum’s death.',
  'ferry-spoon': 'Voss cut the line and the debt ship stayed tied. The surge killed everyone on the lowest deck, and Voss resigned at noon.',
  'ferry-forgery': 'Mara spoke as Voss and cleared the ship’s debts. A hundred and six people got new homes, and she could never go back.',

  'ferry-roots': s => s.bonds.sil >= 1
    ? 'The tree raft carried all hundred and six debtors to the hill. Mara and Sil took one room together, with a window on the trees.'
    : 'The tree raft carried all hundred and six debtors to the hill. Sil took a place of her own, and Mara delivered her letters.',
  'ferry-current': s => s.flags.ferryLoad === 'seats'
    ? 'Two women made it over before the line slipped. The space left by the trees saved twenty more, and eighty-four went down.'
    : 'Two women reached the stairs before the line slipped. Sil pulled six more onto the broken deck, and ninety-eight went down.',
  'ferry-breach': 'Sil swung the debt ship through the pier and everyone walked ashore. Six hundred jobs went with the dock, and half the street moved away.',
};
