// Every action word of the staging notes -> what the body does. First match wins; `business.js` does it.
// A word made of two halves ('let-go-of-wheel then point-at-window') plays them in turn.
// An 'x-or-y' choice plays x. tests/acting.test.mjs checks that every word in the story matches.

/** What is in the hand, from the words. */
/** @type {[string, RegExp][]} */
const PROPS = [
  ['mic', /microphone/], ['phone', /phone|handset|receiver|radio(?!-dial)|telephone|listening-tube/], ['photo', /photo/],
  ['book', /notebook|book(?!s)|ledger|register/], ['tag', /\btag|-tag|ticket|receipt|slip(?!-)|disc/],
  ['lantern', /lantern|afterlight|wrapped-light|set-light|\blight\b|-lamp\b/], ['rope', /rope|coil|mooring-line|catch-line|throw-line|drop-coil|coil-line|cable(?!-brake)|lead-weights|wire/],
  ['paper', /paper|order|letter|page|chit|form\b|poster|list|card|bill\b|envelope|menu|names\b|red-pad|map/],
  ['mug', /\bmug|cup|tea\b|teapot/], ['key', /key/], ['coin', /coin|money|sixpence|notes\b|petty/],
  ['pencil', /pencil|\bpen\b|chalk|needle|stamp|grease/], ['bedding', /bedding|mattress/], ['linen', /bedsheet|sheet\b|linen|hem|silk|handkerchief/],
  ['cloth', /scarf|coat|blanket|clothes|sandals|boots|glove|sleeve|socks|shirt|shoes/], ['pail', /pail|bucket/],
  ['sack', /sack|hooks|sieve|groceries|string-bag|lead-wedge/], ['case', /case|\bbag\b/], ['box', /box|crate|basket|drawer|barrow|printer|rack/],
  ['bread', /bread|roll\b|fish|eggs|plate|spoon-and/], ['fruit', /pear|quince|lily|fruit|orange(?!-)|tree|cuttings|roots/],
  ['bell', /bell/], ['tool', /screwdriver|shovel|broom|spoon|teaspoon|stick|net\b/],
];
export const propOf = words => PROPS.find(([, re]) => re.test(words))?.[0] ?? null;

/** [pattern, business, args]. Order matters. */
/** @type {[RegExp, string, any?][]} */
export const RULES = [
  // ---- moments with their own clock (business.js), chapters 3 to 7
  [/^wipe-face-at-the-phone/, 'moment', {phone:true, keys:[[-1, 'side'], [.2, 'brow'], [1.6, 'chin'], [2.8, 'side']]}],
  [/^phone-and-point-at-roof/, 'moment', {phone:true, keys:[[-1, 'side'], [.3, 'roof']]}],
  [/^phone-hand-on-coat/, 'moment', {phone:true, keys:[[-1, 'side'], [.8, 'coat']]}],
  [/^phone-and-knock/, 'moment', {phone:true, ease:.2, keys:[[-1, 'side'], [.7, 'fist'], [1.7, 'rap'], [1.95, 'fist'], [2.3, 'rap'], [2.55, 'fist'], [2.9, 'rap'], [3.15, 'fist']]}],
  [/^phone-and-open-hand/, 'moment', {phone:true, keys:[[-1, 'side'], [.5, 'open']]}],
  [/^thumb-over-her-shoulder/, 'moment', {keys:[[-1, 'side'], [.5, 'back']]}],
  [/^turn-her-hand-over/, 'moment', {ease:1, keys:[[-1, 'turned'], [1.3, 'over']]}],
  [/^hand-over-her-eyes/, 'moment', {keys:[[-1, 'side'], [.3, 'brow'], [3.2, 'side']]}],
  [/^drop-flat-hand/, 'moment', {ease:.28, keys:[[-1, 'side'], [0, 'high'], [2.1, 'low']]}],
  [/^let-offered-hand-fall/, 'moment', {ease:1.4, keys:[[-1, 'offered'], [.9, 'side']]}],
  [/^palm-to-the-glass/, 'moment', {ease:1, keys:[[-1, 'side'], [.3, 'glass']]}],
  [/^point-up-and-cover-mouth/, 'moment', {keys:[[-1, 'roof'], [2.1, 'mouth']]}],
  [/^dangle-records-key/, 'moment', {prop:'key', keys:[[-1, 'side'], [.4, 'up']]}],
  [/^reach-to-red-wheel/, 'redWheel'],
  [/^take-hand-back-from-red-wheel/, 'redWheel', {back:true}],
  [/^reach-and-stop/, 'reachStop'],
  [/^sit-down-on-crate/, 'crate', {sink:true}],
  [/^sit-on-crate-with-phone/, 'crate', {phone:true}],
  [/^sit-on-crate-and-point/, 'crate', {phone:true, point:true}],
  [/^lay-key-and-keep-hold/, 'layKey'],
  [/^plug-at-ferries/, 'plug', {at:'ferries'}],
  [/^plug-at-tower/, 'plug', {at:'tower'}],
  [/^plug-over-jacks/, 'plug', {at:'all'}],
  [/^touch-each-jack/, 'jackTour'],
  [/^write-and-stop/, 'writeStop'],
  [/^brace-shutter-with-back/, 'braceBack'],
  [/^hand-up-for-the-word/, 'moment', {keys:[[-1, 'side'], [.6, 'glass']]}],
  [/^listen-at-shutter/, 'listenDoor'],
  [/^bring-key-to-coat/, 'keyToCoat'],
  // ---- the few that would be caught by a wider word below
  [/^wring-sleeve/, 'wring'],
  [/^coil-rope/, 'job', {name:'coil', seed:1}],
  [/^take-the-handset/, 'receive', {kind:'phone'}],
  [/^give-call-sign/, 'ear'],
  [/^rest-wrist-on-order/, 'rest'],
  [/^hold-(boat|gate-open|door-for|train-door)/, 'reachOut', {two:true}],
  [/^hand-over-mouth/, 'face', {at:'mouth'}],
  [/^hold-door-frame/, 'frame'],
  [/^(slam-tag)/, 'work', {mode:'slap', prop:'tag'}],
  [/^(steady-|hold-his-arm)/, 'grip', {}],
  [/^crawl-out/, 'kneel', {}],
  [/^both-hands-on/, 'rest', {two:true}],
  [/^(hold-orange-shaped-hand)/, 'reachOut', {palm:'up'}],
  [/^(hold-phone-on-bridge)/, 'ear'],
  [/^(ring-the-desk-handbell)/, 'work', {mode:'shake', prop:'bell'}],
  [/^(paddle|shove|close-hill|back-away)/, 'work'],
  // ---- two people
  [/^offer-tag-and-lantern/, 'give', {kind:'lantern', also:'tag'}],
  [/^take-lantern-two-hands/, 'receive', {kind:'lantern', two:true}],
  [/^guide-his-hands/, 'guide'],
  [/hand-on-shoulder|^nudge/, 'touch', {part:'shoulder'}],
  [/put-arm-round|hang-arm/, 'around'],
  [/^(hug-(?!dressing)|sleep-standing)/, 'hug'],
  [/^(rest-hand-over-hers|lay-hand-over-hers|take-womans-hand|take-palm|find-glove|grab-hand|take-off-shoes-pull-hand)/, 'clasp'],
  [/^(grab-mara-arm|hold-mara-by-arms|grip-her-wrist|hold-his-wrist)/, 'grip', {}],
  [/^carry-mara-on-her-back/, 'walk', {dist:1.2, speed:.55}],
  [/^wrap-them-in-her-scarf/, 'wrap'],
  [/^help-plug-in/, 'rest', {high:.02}],
  [/^(push-plug-home|wedge-switch)/, 'work', {mode:'push', prop:'tool'}],
  [/^(hold-out-both-hands|hold-hands-up-to-be-lifted)/, 'reachOut', {two:true, palm:'up'}],
  [/^(hold-out-hand|reach-out|hold-out-open|open-wet-hand|open-raw-hands|open-fist|show-rope-burns|show-her)/, 'reachOut', {palm:'up'}],
  [/^reach-down/, 'reachOut', {down:true}],
  [/^offer-hand$/, 'reachOut', {}],
  [/^(offer|hand-over|hand-her|hand-him|hand-mara|hand-back|hand-tree|hand-down|give|slide|hold-out|push-brass-key|fold-list-into|press-key-or-stamp|lift-cuff|turn-register|hold-up-records-key|put-boat-key)/, 'give', {}],
  [/^(take-it|take-mug|take-slip|take-envelope|take-groceries|take-orders|take-empty-shell|take-coat)/, 'receive', {}],
  // ---- the wheel
  [/^(take-one-side-of-wheel)/, 'wheel', {side:-1}],
  [/^take-other-side/, 'wheel', {side:1}],
  [/^(step-back-from-wheel-offer-it)/, 'offerWheel'],
  [/^(lift-hand-off-wheel|take-hand-off-wheel|let-go-of-wheel)/, 'offWheel'],
  [/^(hold-phone-at-red-wheel|hold-wheel-phone|hold-phone-at-lower-gate|hold-phone-at-gate)/, 'wheel', {one:'left', phone:true}],
  [/^(steer-one-handed|hand-on-wheel|hand-on-red-wheel|wait-hand-on-wheel|wait-at-wheel|hold-the-boats-wheel|rest-wrist-on-order)/, 'wheel', {one:'right'}],
  [/(^|-)(grab-wheel|take-wheel|hold-wheel-hard|swing-the-wheel|turn-back-to-wheel|hands-on-gate-wheel|hands-on-bypass-wheel|wheel$|wind-brother)|red-wheel/, 'wheel', {}],
  [/^(hand-on-lever|hand-on-brake|hand-on-cable-brake|take-throttle|hand-on-red-switch|flip-switch|hand-hovers|hand-on-buttons|set-foot-on-pedal)/, 'rest', {high:.02}],
  // ---- sit, kneel, lean
  [/^sit-on-step-lantern|^sit-with-lantern|^sit-wet-seven/, 'sit', {lap:'lantern'}],
  [/^(climb-into-bed|climb-into-rack|sit)/, 'sit', {}],
  [/^kneel-open-bag/, 'kneel', {work:'open', at:'bag'}],
  [/^(kneel-and-lay-coin)/, 'kneel', {prop:'coin'}],
  [/^(kneel|crouch)/, 'kneel', {}],
  [/^lie-with/, 'kneel', {}],
  [/^(lean-on|lean-to)/, 'lean'],
  // ---- walking and whole-body moves
  [/^(walk-away)/, 'walk', {dist:1.6, away:true, prop:'keep'}],
  [/^(walk-in|walk)/, 'walk', {dist:1.3}],
  [/^(run|rush|climb|file-up|step-up|jump|cast-off|row-children|haul-woman|bring-boat|shiver-laugh$)/, 'walk', {dist:1}],
  [/^(carry-bedding)/, 'hold', {kind:'bedding', two:true}],
  [/^(carry-sack)/, 'hang', {kind:'sack'}], [/^carry-two-pails/, 'hang', {kind:'pail', both:true}],
  [/^carry-lantern/, 'hang', {kind:'lantern'}],
  [/^carry/, 'hold', {two:true}],
  [/^(clip-lantern-to-belt|clip-key|hang-key-round|unstrap|clutch-seven|hide)/, 'belt'],
  // ---- the hands and the head
  [/^(cover-mouth|hand-over-mouth|kiss-fingertips|whisper|cup-hands)/, 'face', {at:'mouth'}],
  [/^(wipe|laugh-and-wipe|close-eyes|squint|rub-steam|raise-lamp)/, 'face', {at:'eyes'}],
  [/^(push-red-pencil-behind|tuck-red-pencil|take-red-pencil-from-behind)/, 'face', {at:'ear', prop:'pencil'}],
  [/^take-lily-from-own-hair/, 'face', {at:'ear', prop:'fruit'}],
  [/^(shout-into|speak-into-phone|speak-into-handset|hold-phone-to-ear|hold-phone-close|keep-phone-to-ear|hold-handset$|answer-radio|hold-radio-handset|give-call-sign|hold-listening|hold-phone-both)/, 'ear'],
  [/^(speak-into-microphone|lean-to-microphone|draw-microphone|hold-microphone|grip-microphone|read-names-aloud|read-labels|sing|hum|recite|speak-from)/, 'mouth'],
  [/^(put-both-hands-behind|hands-behind)/, 'behind'],
  [/^stand-with-hands-down/, 'still'], // no business of that name: the arms hang as the idle has them
  [/^hang-mug-on-gauge/, 'behind'], // pump-entry: the reach to the gauge folded his neck into his shoulder; he stands upright
  [/^(fold-hands)/, 'folded', {low:true}], [/^arms-folded/, 'folded', {}],
  [/^(hold-both-hands-up|hands-up|raise-her-own-hand|hold-paper-up|hold-up-signed|hold-up-order|wave-sheet|hold-up)/, 'up', {}],
  [/^(cover-coat|hold-coat-closed|hold-lantern-to-coat|hold-radio-to-chest|hold-sandal-to-chest|hug-dressing|plug-nothing|hold-phone-water|do-up|open-her-coat)/, 'chest'],
  [/^(hand-to-coat-pocket|watch-him-not-the-light then hand-to-coat-pocket|touch-scratch$|turn-coin|put-hand-on-book)/, 'pocket'],
  [/^(point|finger)/, 'point'],
  [/^(count|mime-the-gap|swing-hand)/, 'count'],
  [/^(wave|salute)/, 'clip', {clip:'wave_1'}], [/^shrug/, 'clip', {clip:'shrug'}],
  [/^knock|^slap-green-door|^slap-winch/, 'clip', {clip:'door_knock'}],
  // ---- reading and writing
  [/^(unfold-order-and-red-notebook)/, 'read', {kind:'paper', also:'book'}],
  [/^(read-list|read-name|stand-with-papers|hold-two-pages|hold-photo|hold-tag|turn-tag-over|turn-the-tag|lift-lantern-turn-tag|open-book|look-at-wall|hold-receipt|compare-clock|square-papers|unfold|open-red-notebook|open-notebook|hold-red-notebook|read|hold-list|fold-slip|tear-ticket|take-numbered)/, 'read', {}],
  [/^(sign-after-her|sign|sign-menu|write|chalk|strike|draw|print-name|cross|uncap|trace|count-dots|tap-debt|wash-ink|mark)/, 'write'],
  // ---- lantern, rope, things
  [/^(set-lantern-on|set-mums|set-small|set-light|hang-lamp|hold-mums-lantern-over|hold-mums-lantern-to)/, 'place', {kind:'lantern'}],
  [/^(take-lantern-from-rack|lift-lantern-from|lift-small-lantern)/, 'place', {kind:'lantern', take:true}],
  [/^(light-seven)/, 'work', {mode:'push', prop:'pencil'}],
  [/^(hold-plug|hold-pencil|hold-needle|hold-key|hold-coin|hold-handful|hold-lamp|hold-empty|hold-orange|hold-disc|hold-gate|hold-boat|hold-door|hold-train|hold-rope|hold-the-end|hold-white|hold-up-little)/, 'hold', {}],
  [/^(catch-line|throw|haul|pull|cut|drop-coil|coil|tie|wrap-rope|unlock-the|ring|lower-gangway|take-rope|hand-on-rope|hand-on-mooring)/, 'haul'],
  [/^(tap|unscrew|wind|turn|mend|flip|press|unlock|close-hatch|roll-back|crack|fit|stir|fry|sweep|dig|scrape|pour|sew|peel|rub|wash|fish|sift|push|drag|open|light|set|lay|square|put|rattle|step-back|stand-and-push|lay-three|pick|take|lift|carry|tear|hook|hang|clip|plug|brace|bring|touch|row|idle|watch-gauges|one-hand|cling)/, 'work'],
  [/^(hand-on|grip|rest-hand|lay-her-hand|press-knuckles|check|mend|rest)/, 'rest', {}],
  [/^(hold|draw|keep|clutch)/, 'hold', {}],
  // ---- the head alone: the arms stay with the captured acting
  [/^shake-head/, 'head', {move:'shake'}],
  [/^nod/, 'head', {move:'nod'}],
  [/^(look-away|look-down|stare|look-at-own|stand-beside-her-not|smile-without-looking|watch-flood|watch-beds)/, 'head', {move:'away'}],
  [/^(look|watch|snap-head|listen|peek|find|show)/, 'head', {move:'look'}],
  [/^(almost-smile|half-smile|small-smile|smile|laugh|half-laugh|raise-eyebrow)/, 'head', {move:'smile', feel:'warm'}],
  [/^(cough|hands-slip|stand|queue|remain|wait|eat|sleep)/, 'head', {move:'look'}],
  [/^(shout|answer|speak|call|cheer)/, 'head', {move:'look'}],
  [/^(hang-up)/, 'work'],
  [/^(replace|leaning)/, 'work'],
];

export function ruleFor(words) {
  const first = words.split(/ then /)[0];
  for (const [re, business, args] of RULES) if (re.test(first)) return {business, args:args ?? {}};
  return null;
}
