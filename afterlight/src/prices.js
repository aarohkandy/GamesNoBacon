// What each choice costs, in plain words, and who the camera turns to while it is weighed.
// 'scene:choice': [on, hint]. on is a cast id or 'lantern' (film.consider shows Mara for anyone not in the
// picture). A hint written in the story wins; these only fill the gap, and never say how it turns out.
import { considerFor } from './film/moves.js';

export const prices = {
  'wick:listen':['lantern'], 'wick:keep':['sil'],
  'wake:ours':['sil'], 'wake:job':['sil'],
  'little:doubt':['teo'], 'little:bury':['teo'],
  'rent:cost':['ines', 'You will have to hear the number.'],
  'rent:name':['ines', 'Push her. She may not like it.'],
  'pump-entry:hands':['teo', 'You trust him with her.'],
  'pump-entry:strap':['teo', 'He will see you do not.'],
  'pump-draw:names':['lantern', 'Slow. Every light has to be offered.'],
  'pump-draw:lot':['lantern', 'Some lose theirs without saying yes.'],
  'pump-draw:hooks':['mara', 'Some lights are missing already.'],
  'pump-names:pilot':['lantern', 'Only what was given. It is one light short.'],
  'pump-names:lot':['lantern'],
  'pump-pilot:ninety':['lantern'], 'pump-pilot:palm':['lantern'],
  'pump-pilot:mark':['lantern', 'A stranger’s light. Nobody to ask.'],
  'pump-lottery:street':['lantern', 'Our dead pay. The hill keeps theirs.'],
  'pump-lift:stew':['teo', 'Teo comes out. The pumps stop.'],
  'pump-garden:sleepers':['ines', 'The hospital laundry goes dark.'],
  'pump-garden:arcade':['teo', 'Half your family lies past it.'],
  'pump-garden:span':['sil', 'A wedding is crossing it now.'],
  'pump-arcade:terraces':['teo', 'Children are up on the stalls.'],
  'pump-cage:cellar':['ines', 'The sleepers stay dry. You get the water.'],
  'pump-terraces:bones':['teo', 'Your own dead are in the first row.'],
  'pump-tow:mattresses':['sil', 'A whole street of houses takes the blow.'],
  'pump-wheel:pit':['teo', 'Both of you, in the water.'],
  'pump-wheel:marks':['mara', 'Trust what Mum left on the wall.'],
  'pump-wheel:hawser':['sil', 'Sil’s boat does the pulling.'],
  'pump-marks:arrows':['teo', 'Mum’s marks over the city’s setting.'],
  'pump-marks:hawser':['sil'],
  'pump-breath:brake':['teo', 'The wheel is finished for good.'],
  'pump-arrows:winter':['ines', 'Nobody has tried it since Mum.'],
  'pump-pull:grove':['sil', 'Sil keeps her boat. The low streets wait.'],
  'spire-needle:cut':['teo'],
  'spire-needle:private':['teo', 'Nothing kept. Nothing to prove it later.'],
  'spire-case:court':['mara', 'The court wants Mum’s own record.'],
  'spire-case:fitters':['teo', 'Teo has to give the word out loud.'],
  'spire-case:families':['lantern', 'Disputed lights burn if power drops.'],
  'spire-calls:channel':['sil'], 'spire-calls:market':['mara'], 'spire-calls:stairs':['mara'],
  'spire-orders:hill':['ines', 'It only opens for her call sign.'],
  'spire-orders:link':['teo', 'Three crews must hear a voice in turn.'],
  'spire-orders:office':['ines', 'Nobody may take her orders again.'],
  'spire-stay:name':['ines', 'Mum’s name is cleared. The work goes on.'],
  'spire-brother:mine':['teo', 'Your name goes on whatever happens.'],
  'spire-claims:ask':['lantern', 'A light given is gone for good.'],
  'spire-bells:chain':['mara', 'It stops every boat, coming or going.'],
  'spire-shutters:office':['mara', 'Every deed on your street is in there.'],
  'spire-bridge:load':['sil', 'One trip, then the stairs are gone.'],
  'spire-seal:banks':['ines', 'The sea takes their orchard.'],
  'spire-reserve:clock':['teo', 'A slow watch traps a crew. Teo is on one.'],
  'ferry-promise:go':['sil', 'She may have to leave you behind.'],
  'ferry-promise:return':['sil', 'A full boat may turn back for one.'],
  'ferry-baths:lift':['teo', 'Teo loses his lamps to lower the cage.'],
  'ferry-baths:roof':['sil', 'There is room for one roof.'],
  'ferry-baths:ward':['lantern', 'The winch takes what is left of a light.'],
  'ferry-bridge:gap':['sil', 'Your hand on the throttle, her on the post.'],
  'ferry-bridge:customs':['mara', 'One name answers for every loss.'],
  'ferry-bridge:arcade':['sil', 'Two crowds could meet head on.'],
  'ferry-nine:account':['mara', 'You argue it in front of the keeper.'],
  'ferry-nine:order':['ines', 'Her seal holds every ship, not one.'],
  'ferry-nine:hatch':['sil', 'Shallow water. Somebody swims.'],
  'ferry-lift:guide':['teo', 'He comes down in the dark, on your word.'],
  'ferry-lift:plead':['teo', 'His lamps stay on. He stays in there.'],
  'ferry-lift:floor':['sil', 'Sil first. Others wait longer.'],
  'ferry-roof:share':['sil', 'The volunteers take the risk.'],
  'ferry-roof:signal':['sil', 'Nobody is at that launch’s wheel.'],
  'ferry-roof:nursery':['sil', 'The other roof has to wait.'],
  'ferry-ward:spend':['lantern', 'Mum’s light, gone for good.'],
  'ferry-ward:trickle':['lantern', 'A few links at the most.'],
  'ferry-ward:release':['sil', 'They drift, on an old hull.'],
  'ferry-gap:astern':['sil', 'You must not ease off.'],
  'ferry-gap:convince':['sil', 'She makes the turn on your promise.'],
  'ferry-gap:sink':['sil', 'Sil loses her home.'],
  'ferry-customs:city':['ines', 'The city has to stand for it.'],
  'ferry-customs:mine':['mara', 'You owe for anything that is lost.'],
  'ferry-customs:glass':['sil', 'Sil’s boat may never come out.'],
  'ferry-arcade:run':['sil', 'Straight through, and leave the boat.'],
  'ferry-arcade:divide':['sil', 'Two lanes through a market still full.'],
  'ferry-arcade:net':['sil', 'Ten at a time while the bridge strains.'],
  'ferry-account:proof':['mara', 'What Mum wrote goes on his desk.'],
  'ferry-account:witness':['mara', 'His name on paper, if he dares.'],
  'ferry-account:sell':['sil', 'Sil’s boat for sixty-three people.'],
  'ferry-order:seal':['ines', 'Your word stands behind hers.'],
  'ferry-order:demand':['ines'],
  'ferry-order:impostor':['ines', 'You speak as Voss. No way back.'],
  'ferry-hatch:raft':['sil', 'Sil’s trees go.'],
  'ferry-hatch:swim':['mara', 'One line, cold water, you in it.'],
  'ferry-hatch:swing':['sil', 'Dock Nine and its work go with it.'],
};

/** What film.consider() is asked for while `choice` is weighed. */
export function costOf(node, choice, state) {
  const on = prices[node.id + ':' + choice.id]?.[0];
  const want = considerFor(node, choice, state);
  return on ? {...want, on} : want;
}

export const hintFor = (node, choice) => choice.hint ?? prices[node.id + ':' + choice.id]?.[1] ?? '';

const names = {sil:'Sil', teo:'Teo', ines:'Director Voss'};
const DID = {
  'wick:listen':'Her light has been played once. A trickle is left.',
  'wick:keep':'Her light stays sealed.',
  'switch:engine':'The power goes to the pumps.',
  'switch:air':'The power goes to the tower.',
  'switch:water':'The power goes to Sil’s boat.',
  'authority:sign':'The key is signed out in your name.',
  'authority:refuse':'The key stays on her desk.',
  'call:signal':'The little boats have heard you.',
  'call:miss':'Nobody heard the call.',
  'stairs:pull':'The market heard the bell.',
  'stairs:wait':'The market is still on the ground floor.',
};
/** The one line said as a choice takes hold: what it did, or who will remember it. */
export function consequence(node, choice) {
  const did = DID[node.id + ':' + choice.id];
  if (did) return did;
  const [who, delta] = Object.entries(choice.bond ?? {}).find(([name]) => names[name]) ?? [];
  return who && delta ? `${names[who]} trusts you ${delta > 0 ? 'more' : 'less'}.` : '';
}
