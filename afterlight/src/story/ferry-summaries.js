export const ferrySummaries = {
  'ferry-count': 'Teo gave up the tunnel lights to lower twelve patients onto your deck. You counted him up twenty flights in the dark, with all twelve singing along.',
  'ferry-note': 'Teo kept the tunnel lit for forty fitters. You took the rooftop patients aboard at dawn, with the porter and his lift still underwater.',
  'ferry-beds': s => s.flags.ferryPromise === 'go'
    ? 'You kept your promise and held course. Seven patients reached the landing alive, and the porters brought Sil home under a sheet.'
    : 'You turned back for Sil and lost a patient over the rail. Six reached the landing, and the two of you faced the seventh patient’s family together.',

  'ferry-tea': 'Your volunteers cleared both roofs at the cost of one boat. The people they rescued gave its skipper Low Bell’s first public ferry contract.',
  'ferry-empty': 'You saved forty patients. The hill had taken the crew of the launch you counted on for the nursery, and the missing names filled your windshield.',
  'ferry-roll': 'You took the nursery aboard. Forty patients went down with the other roof, and Sil kept the children’s rescue records for eleven years.',

  'ferry-orchard': 'You spent Oda’s last ninety seconds to lift the boom for thirty-one patients and the night staff. Neither you nor Teo got to hear her voice.',
  'ferry-bell': 'Oda’s played light lifted just one link. The ward broke against the boom, and you pulled five nurses from the wreckage.',
  'ferry-island': s => s.flags.ferryLoad === 'seats'
    ? 'Patients filled every place you cleared on deck. The ward rode the surge onto two rooftops, and you spent a year ferrying visitors up.'
    : 'You took four patients uphill and let the ward drift. It landed across two roofs, where you brought visitors for a year.',

  'ferry-glove': 'You held the throttle while Sil secured the line. Four hundred people crossed the Quince before you could free her from the frozen post.',
  'ferry-following': s => s.flags.ferryPromise === 'go'
    ? 'Sil broke the promise she asked you to make. She turned for you, the bridge broke after a hundred crossed, and you both lost your ferry papers.'
    : 'Sil made the same turn you would have made for her. Only a hundred people crossed before the bridge broke, and you both lost your ferry papers.',
  'ferry-keel': 'You sank Sil’s home to close the gap. The people who crossed left enough money to build a permanent walkway over the Quince.',

  'ferry-surety': 'With Ines’s key you put the cost of the evacuation on the city. Everyone reached the hill, and the Customs stair stayed open to the public.',
  'ferry-installments': 'Your signature got four hundred people through Customs in four minutes. The clerk charged you twenty-six years of work for what they carried out.',
  'ferry-cargo': 'You drove the Quince through Customs. The flood exposed hundreds of lights marked for export, and you left the Office to return them.',

  'ferry-clock': 'The arcade you cleared got everyone to the milk train in time. You and Sil left the Quince behind to help settle a second Low Bell inland.',
  'ferry-carts': 'You sent the bridge crowd into the oncoming market traffic. Nine people died where the two crowds met.',
  'ferry-catch': s => s.flags.fleet
    ? 'Your volunteers found the last three people after the bridge broke. The fish crane you used to raise the crowd became Low Bell’s first free lift.'
    : 'The bridge gave way before you could lift everyone out. After a night searching the channel, you turned the fish crane into a free lift.',

  'ferry-margin': 'You proved the city ordered the flood. The keeper struck out all 106 debts, and the paper printed the order beside Oda’s notes.',
  'ferry-stay': 'The keeper signed a stay until six. All 106 workers got ashore, and you joined their families in a rent strike that emptied the pay office.',
  'ferry-deed': 'Sil traded the Quince for 63 releases, then stole her back to take twenty of you off the capsized Mercy. She spent her life under another name.',

  'ferry-eleven': 'You backed Ines as she freed eleven crews from debt. Three ships joined the rescue, and Ines gave up her seal to face you in court over Oda’s death.',
  'ferry-spoon': 'Ines cut your call and the Mercy stayed moored. The surge killed everyone on the polishing floor, and Ines resigned at noon.',
  'ferry-forgery': 'You forged a clearance in Ines’s name. A recording of your voice got 106 people a new home, and you never returned to Bellweather.',

  'ferry-roots': s => s.bonds.sil >= 1
    ? 'Your orchard raft carried all 106 workers to the hill. You and Sil took a room together overlooking the trees.'
    : 'Your orchard raft carried all 106 workers to the hill. Sil took a place of her own, and you delivered her letters with the morning post.',
  'ferry-current': s => s.flags.ferryLoad === 'seats'
    ? 'Two women made it across before your line slipped. The space you cleared on deck saved twenty more, and 84 went down with the Mercy.'
    : 'Two women reached the stairs before your line slipped. Sil pulled six more onto the broken deck, and 98 went down with the Mercy.',
  'ferry-breach': 'You swung the Mercy through the pier and her crew walked ashore. Six hundred jobs disappeared with Dock Nine, and half the street moved away.',
};
