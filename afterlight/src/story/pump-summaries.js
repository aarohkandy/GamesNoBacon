export const pumpSummaries = {
  'pump-ninety': s => s.flags.ledger
    ? 'Mum’s light started the pumps before either child heard her last words. Their street stayed dry, and Mara kept the signed order that could clear her name.'
    : 'Mum’s light started the pumps and kept the street dry. With her voice gone and no notebook, Mara and Teo had no proof of who gave the order.',
  'pump-palm': 'Mara burned her palm winding the pumps into life by hand. The street stayed dry, and a full ward heard Mum’s last words.',
  'pump-mark': 'Mara spent a light nobody had claimed and stopped the water at the school steps. Next morning a girl came to hear her father.',

  'pump-lots': 'Mara put the hill and the docks in the same draw. The water stopped short, and Voss lost her office for letting it happen.',
  'pump-jam': 'Teo’s lead weights jammed the sorter and set the vault on fire. The pumps never turned, and the sea took the lower city.',
  'pump-street': 'Mara kept every house on her round dry by burning their own dead. Then she delivered the empty hooks herself.',

  'pump-ledge': 'Teo jumped on his sister’s word and carried seven lights clear of the furnace. The pumps ran, and seven families got their men back.',
  'pump-seven': s => s.flags.teoCarries
    ? 'The pumps saved the street. Teo could not make the blind jump, and the furnace took him with Mum’s lantern still on his belt.'
    : 'Mara kept the pumps running, but Teo could not make the blind jump. He was the only one the street lost that night.',
  'pump-stew': 'Mara stopped the pumps to haul her brother out with all seven lights. The old street flooded, and its neighbours ate on the roof.',

  'pump-porter': 'Voss darkened the hospital to run all three lifts. The garden took the flood, and a hundred and ten people reached the roof.',
  'pump-first': 'Voss held back the emergency power. Only the children’s cage rose before the garden flooded, and the street never knew the price.',
  'pump-cellar': 'Mara sealed the garden and flooded the valley. A thousand people climbed the hill to join the sleepers she had spared.',

  'pump-scales': 'Mara sent the flood through the empty market. Everyone lived, and the sea took the city’s winter food.',
  'pump-ice': 'Mara drained the water through a full market. The fish sellers passed six children to safety, then joined the missing.',
  'pump-bones': 'Mara saved the market and the garden by flooding the burial steps. The city had to bury its dead all over again, together.',

  'pump-waltz': 'Little boats towed the bridge clear with a wedding still aboard. The reeds took the sea, and Teo found work at a bakery.',
  'pump-hem': 'Sil tried to tow the bridge alone. Her boat went down with her, after it had pulled everyone on the bridge to the bank.',
  'pump-mattresses': 'Mara let the bridge hit the houses, and the water escaped to the marsh. Nineteen homes lost their fronts and nobody died.',

  'pump-socks': 'Teo let go when his sister said to, and rode the water out to the beach. Mum’s old wheel drained the street without burning one light.',
  'pump-blue': s => s.bonds.teo >= 1
    ? 'Mara’s word came too late. The wheel struck Teo, and she brought his baby sandals to the inquest.'
    : 'Teo did not trust her enough to let go. The wheel struck him, and she brought his baby sandals to the inquest.',
  'pump-brake': 'Mara broke the old wheel to get her brother out alive. The flood climbed two floors, and nine streets slept under one roof.',

  'pump-almanac': s => s.flags.light === 'sealed'
    ? 'Mum’s tide book saved the city but the sea ruined the signatures. The inquiry left her light sealed and left the blame on her.'
    : 'Mum’s tide book saved the city but the sea ruined the signatures. The inquiry played her voice three times and still would not clear her.',
  'pump-backward': 'Mara read the wrong arrow, and the wheel pushed the sea into the drinking water. For three weeks the city queued with mugs.',
  'pump-winter': 'The city’s setting bought nine minutes before the wheel tore loose. Every patient crossed the bridge before the sea took the ward.',

  'pump-eighth': 'Sil jumped clear as her boat tore itself apart freeing the wheel. The water stayed out, and her pear tree took root on Mara’s roof.',
  'pump-refusal': 'Sil cut the line rather than give up her boat. The wheel rolled back and the sea came in, and she ferried people all night.',
  'pump-grove': 'Mara cut the tow and let the low streets flood. Sil’s boat carried seven trees and a deck of neighbours upriver to start again.',
}
