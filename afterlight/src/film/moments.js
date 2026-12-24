// Where your own hand comes in, by scene and line. An action is a ring only where it is the thing the
// scene is about: at most three a chapter on any path, never two of the same kind in a row, and every
// ending has one on its last line. `shown(...)` is two seconds of the thing itself, with no ring and no
// hand. A `prop` lies under a lamp and is worked there (things.js; 'clasp' is another person's hand); the
// others work on the set itself (acts.js). An arm is drawn only where its hand touches something real: the
// gate wheel, the rope, another hand. `without`/`hurt`: what the story says if somebody else had to
// do it, or if it went wrong. `steady`: a wheel that cannot fail, and stops moving at that share.

/** Something of your own to work on. */
// `anchor` names the real one in the set: the hand goes to that, and the prop is only for a set without it.
const own = (kind, verb, prop, opts, more) => ({kind, verb, target:'hand', prop, ...(opts && {opts}), ...more});
const hold = (verb, prop, opts, more) => own('hold', verb, prop, opts, more);
const let_ = (verb, prop, opts) => own('let', verb, prop, opts);
const turn = (verb, prop, opts) => own('turn', verb, prop, opts);
const sheet = (verb, words, opts, kind = 'hold') => own(kind, verb, 'sheet', {words, ...opts});
const read = (verb, ...words) => own('look', verb, 'sheet', {words, mark:'read'});
const sign = (verb, ...words) => own('hold', verb, 'sheet', {words, mark:'sign'});
const write = (verb, ...words) => own('hold', verb, 'sheet', {words, mark:'write', wide:true});
const shown = (...list) => ({...list[0], auto:true});
/** Their hand and yours. */
const clasp = (verb, who = 'sil', opts) => own('hold', verb, 'clasp', {who, ...opts});
const peel = {kind:'hold', verb:'Peel', target:'poster', world:'peel'};
const paper = sheetKind => ({kind:'look', verb:'Look', paper:sheetKind});

export const MOMENTS = {
  // ---- the lane and the quay ----
  // the old man stays in the picture: it is his arms the lantern is in
  'returns:1':[{kind:'hold', verb:'Open', target:'lantern', world:'shutter', keep:true, what:'the shutter'}],
  'notebook:0':[shown(paper('order'))],
  'notebook:1':[shown(peel)],
  'notebook:2':[shown(hold('Button', 'coat'))],
  'postage:0':[shown(paper('tag'))],
  'postage:1':[shown(peel)],
  'postage:2':[shown(hold('Button', 'coat'))],
  'wick:0':[shown({kind:'hold', verb:'Run', target:'gangway', world:'walk'})],
  'wick:1':[{kind:'catch', verb:'Catch', target:'line', world:'line', helper:'sil',
    hurt:'It hit the water. Sil threw again.', without:'Sil hooks the line to you herself.', what:'Sil’s line'}],
  'wick:2':[shown({kind:'turn', verb:'Plug', target:'engine', world:'plug'})],
  // ---- the wheelhouse, and inside her mother ----
  'wick:5':[shown(paper('photo'))],
  'wick:6':[shown(paper('order'))],
  'recording:0':[shown({kind:'look', verb:'Look', target:'board'})],
  'recording:1':[shown({kind:'let', verb:'Hold', target:'wheel', world:'release'})],
  'recording:3':[{kind:'heavy', verb:'Turn', target:'wheel', world:'together', steady:.75, what:'the wheel'}],
  // ---- the crossing ----
  'uniform:0':[shown(sheet('Give', ['CITY REQUISITION', 'One launch, one night', 'M. VENN'], {move:'give'}))],
  'cables:0':[{kind:'haul', verb:'Haul', target:'line', world:'line', helper:'sil',
    hurt:'The wire ran through your glove. Your palm is burnt.', without:'Sil takes the line and hauls it in herself.'}],
  // ---- the market stairs ----
  'undertow:0':[clasp('Take', 'sil', {from:[-.5, 1.9]})],
  // ---- the pump room ----
  'little:1':[shown(hold('Speak', 'handset', undefined, {anchor:'radio'}))],
  'truth:1':[{...hold('Knock', 'hand', {move:'knock', wall:true, grip:'fist'}), kind:'knock'}],
  // ---- the store ----
  'archive:0':[shown(turn('Unlock', 'key', {move:'turn'}))],
  'advance-tag:0':[shown(sheet('Unhook', ['T. VENN', 'PUMPS', 'DUTY TONIGHT'], {move:'take'}))],
  'advance-tag:2':[shown(sheet('Slam', ['T. VENN', 'PUMPS', 'DUTY TONIGHT'], {move:'slam'}))],
  'advance-tag:4':[sign('Sign', 'RELEASED FROM DUTY', 'T. VENN', 'and eleven others', 'signed:')],
  'sixpence:0':[shown(sheet('Lay', ['NELL, FISH', 'STORAGE', '8 YEARS', 'OVERDUE'], {move:'lay'}))],
  'sixpence:2':[sheet('Take', ['NELL', 'TEN POUNDS'], {move:'take', wide:true})],
  'backhand:0':[shown(read('Read', 'RECEIPT', 'RECEIVED', 'ODA VENN', 'signed M. VENN'))],
  'backhand:3':[shown(sheet('Turn', ['PINK SLIP', 'one lantern', 'charged to courier'], {move:'turn', back:['VOID', 'VOID']}))],
  'rent:1':[shown(read('Read', 'ORDER', 'OPEN THE SEA GATE', 'tonight', 'VOSS'))],
  'number:2':[{...sheet('Correct', ['LOST', '609', '611'], {mark:'strike', row:0}), kind:'let'}],
  'name:1':[{...hold('Close', 'book', {shut:true}), kind:'let'}],
  'authority:1':[shown(read('Read', 'POWER', 'PUMPS', 'TOWER', 'FERRIES'))],
  // Voss asks, and it is your own hand that takes it, before anything is chosen
  'authority:3':[{...hold('Take', 'key', {move:'take'}), what:'the key', hands:true, stay:true}],
  'signature:0':[shown(sign('Sign', 'KEY TAG', 'Holder of the key'))],
  'signature:2':[hold('Hang', 'key', {move:'hang'})],
  'refusal:0':[hold('Push', 'key', {move:'give'})],

  // ---- the pumps ----
  'pump-hands:0':[turn('Turn', 'lantern', {move:'turn', foot:true})],
  'pump-names:0':[shown(hold('Speak', 'mic', undefined, {anchor:'microphone'}))],
  'pump-names:2':[{...sheet('Strike', ['LIGHTS GIVEN', 'Lin, stair 4', 'Oke, stair 2', 'Sefa, stair 7'], {mark:'strike', row:1}), kind:'let'}],
  'pump-lot:3':[clasp('Steady', 'teo')],
  'pump-pilot:2':[turn('Wind', 'crank')],
  'pump-lottery:1':[{...hold('Weigh', 'key', {move:'take'}), kind:'let'}],
  'pump-lift:3':[{...hold('Grip', 'lever', {part:.2}), kind:'let'}],
  'pump-sleepers:2':[hold('Flip', 'switch', {guard:true})],
  'pump-arcade:2':[shown(read('Trace', 'TWO ARROWS', 'DOCKS', 'BURIAL STEPS'))],
  'pump-cage:0':[{...write('Chalk', 'THE CAGE', '109'), kind:'let'}],
  'pump-terraces:1':[shown(read('Read', 'BURIAL STEPS', 'row 1   VENN', 'row 2   LIN', 'row 3   OKE'))],
  'pump-tow:2':[{...hold('Haul', 'rope', {coil:true}), kind:'let'}],
  'pump-wheel:1':[turn('Crank', 'wheel')],
  'pump-pit:2':[{...hold('Hold', 'sandals'), kind:'let'}],
  'pump-breath:3':[{...hold('Grip', 'lever', {part:.2}), kind:'turn'}],
  'pump-arrows:2':[{...sheet('Trace', ['TIDE MARKS', 'W   winter', 'S   summer'], {mark:'circle', row:0}), kind:'let'}],
  'pump-pull:1':[{...hold('Haul', 'rope', {coil:true}), kind:'let'}],
  // ---- the tower ----
  'spire-jack:1':[shown(sheet('Mark', ['THE BAY', 'fever ward', 'the channel'], {mark:'circle', row:0}))],
  'spire-pledge:1':[shown(sheet('Lift', ['ORDER', 'OPEN THE SEA GATE', '', 'WITNESS: ______'], {move:'lift'}, 'look'))],
  'spire-case:1':[shown(hold('Speak', 'mic', undefined, {anchor:'microphone'}))],
  'spire-calls:1':[{...own('hold', 'Write', 'glass', {words:['CROSSING', 'lights out', 'market shutters']}), kind:'let'}],
  'spire-orders:2':[shown(read('Trace', 'THE FORK', 'HILL RESERVOIR', 'OUR STREET'))],
  'spire-stay:0':[shown(read('Read', 'DIRECTOR’S COPY', 'OPEN THE GATE', 'tonight', 'VOSS'))],
  'spire-stay:2':[{...write('Copy', 'THE RED BOOK', 'from memory', 'two arrows', 'W and S'), kind:'turn'}],
  'spire-brother:1':[{...hold('Offer', 'mic', {move:'slide'}), kind:'let'}],
  'spire-claims:1':[{...write('Write', 'CLAIMS', 'name', 'next of kin', 'witness: M. VENN'), kind:'turn'}],
  'spire-bells:1':[{...hold('Ring', 'bell'), world:'bell', kind:'turn'}],
  'spire-shutters:1':[shown(read('Look', 'EVACUATION', 'MARKET SQUARE', 'ARCADE', 'SALT PANS'))],
  'spire-bridge:2':[{...clasp('Steady', 'sil'), kind:'turn'}],
  'spire-seal:2':[{...hold('Tap', 'spoon', {lock:true}), kind:'knock'}],
  'spire-reserve:1':[{...hold('Hold', 'lantern', {move:'set', to:.3}), kind:'let'}],
  'spire-office:0':[{...hold('Offer', 'mic', {move:'slide'}), kind:'let'}],
  'spire-office:3':[shown(read('Look', 'GATE BOARD', 'HILL', 'PUMPS', 'FERRY YARD'))],
  // ---- the ferries ----
  'ferry-promise:3':[hold('Take', 'glove')],
  'ferry-bridge:2':[shown(read('Look', 'FOOTBRIDGE', 'the hole', 'customs steps', 'market'))],
  'ferry-nine:1':[shown(read('Read', 'DOCK NINE', 'PERSONS IN DEBT', '106'))],
  'ferry-nine:4':[{...hold('Shut', 'book', {shut:true}), kind:'let'}],
  'ferry-lift:1':[shown(hold('Speak', 'handset', undefined, {anchor:'radio'}))],
  'ferry-roof:2':[{...hold('Signal', 'lantern', {move:'raise', lit:.8}), kind:'let'}],
  'ferry-ward:1':[{...hold('Hold', 'lantern', {move:'set', to:.3}), kind:'let'}],
  'ferry-gap:1':[{...hold('Take', 'lever', {brass:true, part:.55}), kind:'let'}],
  'ferry-customs:1':[{...sheet('Stamp', ['CITY BOND', 'bring them through', '', 'SIGNATORY'], {mark:'stamp'}), kind:'let'}],
  'ferry-arcade:1':[shown(read('Look', 'THE ARCADE', 'barrows', 'fish crane', 'railway'))],
  'ferry-account:0':[{...hold('Open', 'book'), kind:'turn'}],
  'ferry-order:2':[shown(read('Count', 'MOORING ORDER', '11 SHIPS', 'sealed: VOSS'))],
  'ferry-hatch:1':[{...hold('Tie', 'rope', {coil:true}), kind:'turn'}],

  // ---- endings: the last thing your own hand does ----
  'pump-ninety:2':[hold('Hold', 'lantern', {move:'dark', lit:.9})],
  'pump-palm:2':[{...turn('Wind', 'crank'), kind:'hold'}],
  'pump-mark:3':[hold('Button', 'coat', {color:0x8d877a})],
  'pump-lots:3':[hold('Light', 'lantern', {lit:0})],
  'pump-jam:2':[turn('Row', 'oar')],
  'pump-street:3':[hold('Hang', 'cloth', {move:'hang', line:true, color:0xb07a24, rough:.45})],
  'pump-ledge:2':[hold('Light', 'lantern', {lit:0})],
  'pump-seven:2':[hold('Take', 'spoon')],
  'pump-stew:2':[turn('Stir', 'pot')],
  'pump-porter:3':[hold('Cover', 'coat', {color:0x3a3f46})],
  'pump-first:2':[hold('Hold', 'handset')],
  'pump-cellar:3':[clasp('Take', 'teo', {from:[-1.2, -.9]})],
  'pump-scales:2':[hold('Set', 'eye')],
  'pump-ice:2':[hold('Keep', 'sheet', {words:['THE MEN BELOW', 'Aron Lin', 'Sami Oke', 'Pieter Sefa', 'Joss Amari']})],
  'pump-bones:3':[turn('Sift', 'sieve')],
  'pump-waltz:4':[hold('Break', 'bread')],
  'pump-hem:3':[hold('Take', 'cloth', {move:'unfold'})],
  'pump-mattresses:2':[hold('Hang', 'cloth', {move:'hang', line:true, color:0xbfb6a2})],
  'pump-socks:3':[hold('Give', 'socks')],
  'pump-blue:2':[{...let_('Hold', 'sandals'), kind:'hold'}],
  'pump-brake:2':[hold('Open', 'coat')],
  'pump-almanac:2':[hold('Set', 'lantern', {move:'set', lit:.8})],
  'pump-backward:2':[hold('Knock', 'hand', {move:'knock', wall:true, grip:'fist'})],
  'pump-winter:2':[hold('Hold', 'handset')],
  'pump-eighth:3':[hold('Give', 'fruit', {move:'give'})],
  'pump-refusal:2':[sheet('Keep', ['FERRY', 'one passage back', 'when the water goes'], {move:'take', wide:true})],
  'pump-grove:2':[hold('Lift', 'plant', {tub:true})],
  'spire-injunction:2':[sheet('Press', ['WITNESS', 'against the city', '', 'mark here'], {mark:'thumb'})],
  'spire-dismissed:2':[write('Write', '', 'Hill: dry.', 'Our street: under,', 'to the fourth floor.')],
  'spire-correction:1':[hold('Button', 'coat', {color:0x54606a})],
  'spire-first-turn:2':[write('Write', 'WHO GAVE THE WORD', 'Teo Venn', 'and all of us')],
  'spire-window:2':[hold('Hold', 'cloth', {move:'unfold', color:0x7d2019, width:.3, height:.08})],
  'spire-voice:3':[write('Write', 'QUESTIONS', '1. Who was first?', '2. Who signed?')],
  'spire-homecoming:1':[hold('Take', 'bag', {lamp:true})],
  'spire-lost-names:2':[let_('Lift', 'printer')],
  'spire-donors:3':[{...turn('Unscrew', 'crank'), kind:'hold'}],
  'spire-carillon:3':[hold('Tap', 'spoon')],
  'spire-missing-bell:3':[clasp('Pull', 'sil', {from:[-.6, -1.9]})],
  'spire-chain:2':[hold('Grip', 'chain')],
  'spire-salt:2':[turn('Sweep', 'broom')],
  'spire-aprons:3':[sheet('Take', ['FAMILIES', 'to tell tonight', 'porter', 'and seven'], {move:'take'})],
  'spire-paper:2':[write('Write', 'No. 1', 'sworn for', 'by a neighbour')],
  'spire-orchard:2':[clasp('Take', 'sil')],
  'spire-eleven-yards:3':[hold('Take', 'key', {move:'take'})],
  'spire-triage:3':[sheet('Keep', ['THE LIST', '20 made the road', '4 machines'], {move:'take'})],
  'spire-lilies:2':[hold('Take', 'plant', {lily:true})],
  'spire-impostor:2':[hold('Hold', 'lantern', {move:'set', to:.3})],
  'spire-pears:3':[hold('Plant', 'plant', {tub:true})],
  'spire-ninety:2':[hold('Take', 'cup')],
  'spire-trickle:3':[hold('Take', 'lantern', {move:'raise', to:.35})],
  'spire-seconds:2':[hold('Set', 'lantern', {move:'set', lit:.8})],
  'spire-caucus:2':[sheet('Press', ['ONE VOTE', 'no one runs', 'the gates alone', 'mark here'], {mark:'thumb'})],
  'spire-office-hours:2':[sheet('Take', ['301', 'please wait'], {move:'take', wide:true})],
  'spire-successor:3':[write('Write', 'THE FERRY YARD', 'every name', 'every one')],
  'ferry-count:2':[hold('Set', 'lantern', {move:'set', to:.3})],
  'ferry-note:3':[clasp('Take', 'ines')],
  'ferry-beds:3':[clasp('Take', 'sil')],
  'ferry-tea:3':[sign('Sign', 'RECEIPT', 'one boat, lost', 'for her')],
  'ferry-empty:2':[own('hold', 'Write', 'glass', {words:['NOT BROUGHT OUT', 'Nina Roe', 'Tomas Roe']})],
  'ferry-roll:3':[hold('Take', 'book')],
  'ferry-orchard:2':[hold('Hang', 'lantern', {move:'raise'})],
  'ferry-bell:2':[{...turn('Ring', 'bell'), world:'bell'}],
  'ferry-island:2':[write('Write', 'SHOPPING', 'bread', 'candles', 'a midwife')],
  'ferry-glove:2':[clasp('Lay', 'sil')],
  'ferry-following:3':[clasp('Cling', 'sil')],
  'ferry-keel:2':[hold('Gather', 'coins')],
  'ferry-surety:2':[sign('Sign', 'REGISTER', 'bond signatory')],
  'ferry-installments:2':[hold('Take', 'fruit', {of:'orange'})],
  'ferry-cargo:2':[hold('Open', 'bag', {lamp:true})],
  'ferry-clock:2':[clasp('Take', 'sil')],
  'ferry-carts:2':[hold('Shut', 'lever')],
  'ferry-catch:2':[hold('Mend', 'net')],
  'ferry-margin:3':[sheet('Circle', ['THE MARGIN', 'M. small shoes', 'T. one foot bigger'], {mark:'circle', row:1})],
  'ferry-stay:2':[{...let_('Hold', 'glove'), kind:'hold'}],
  'ferry-deed:4':[hold('Catch', 'rope', {coil:true})],
  'ferry-eleven:3':[clasp('Take', 'ines')],
  'ferry-spoon:3':[{...let_('Hold', 'spoon', {move:'drop'}), kind:'hold'}],
  'ferry-forgery:3':[hold('Hang', 'handset', {move:'hang'})],
  'ferry-roots:2':[sheet('Post', ['SIL', 'care of', 'the hill'], {move:'lay', wide:true})],
  'ferry-current:3':[write('Write', 'DRY HILL', 'baths open', 'no names')],
  'ferry-breach:3':[{...turn('Coil', 'rope', {coil:true}), kind:'hold'}],
};

// The last thing before a route's ending: whatever was chosen, your own hands do it, and words that were said
// to you stand over it (main.js lastAct). Lines already in the story, so they are already voiced.
const mum = (state, played) => state.flags.light === 'sealed' ? ['Teo', 'Is this what Mum did?'] : played;
export const LAST = {
  pump:{line:state => mum(state, ['Mum', 'My children are down there.']),
    want:{...turn('Turn', 'wheel'), kind:'heavy', steady:.75, what:'the wheel', hands:true, stay:true}},
  spire:{line:state => mum(state, ['Mum', 'Teo. Mara. Wake up.']),
    want:{...hold('Hold', 'mic'), what:'the microphone', hands:true, stay:true}},
  ferry:{line:() => ['Sil', 'Mara! Mara, take my hand!'],
    want:{...clasp('Take', 'sil'), what:'her hand', stay:true}},
};
