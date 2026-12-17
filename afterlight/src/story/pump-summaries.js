export const pumpSummaries = {
  'pump-ninety': s => s.flags.ledger
    ? 'Oda’s light started the pumps before either of you heard her last words. Low Bell stayed dry, and you kept the signed order that could clear her name.'
    : 'Oda’s light started the pumps and kept Low Bell dry. With her voice gone and no ledger, you and Teo had no proof of who gave the order.',
  'pump-palm': 'You burned your palm winding the starter by hand. Low Bell stayed dry, and the people at the infirmary heard Oda’s last words.',
  'pump-mark': 'You spent an unclaimed light to stop the water at the school steps. At opening time, a girl came to collect her father’s last ninety seconds.',

  'pump-lots': 'You put the hill and the harbor in the same draw. The water stopped at the tram line, and Ines lost her post for letting you use her key.',
  'pump-jam': 'Teo’s lead weights jammed the sorter and set the vault alight. The pump never turned, and the sea took the lower city.',
  'pump-street': 'You kept every house on your round above water by burning six thousand Low Bell lights. You delivered the empty hooks yourself.',

  'pump-ledge': 'Teo jumped on your word and carried seven lights clear of the furnace. The pump kept running, and Mrs Pike got her men back.',
  'pump-seven': s => s.flags.teoCarries
    ? 'The pump saved Low Bell. Teo couldn’t make the blind jump, and the furnace took him with Oda’s lantern still on his belt.'
    : 'You kept the pump running, but Teo couldn’t make the blind jump. He was the only person Low Bell lost that night.',
  'pump-stew': 'You stopped the pump to haul Teo out with all seven lights. The old street flooded, and Mrs Pike fed its neighbors on the roof.',

  'pump-porter': 'Ines cut power to the exchange to run all three lifts. The garden took the flood, and 110 people reached the roof, including a girl missing from the rolls.',
  'pump-first': 'Ines held back the emergency current. Only the children’s lift rose before the garden flooded, sparing Low Bell at the cost of the people below.',
  'pump-cellar': 'You sealed the garden and let the valley flood. A thousand people climbed the hill to join the families you’d spared in the palm house.',

  'pump-scales': 'You sent the flood through the empty fish market. Everyone survived, but eleven minutes of seawater cost Bellweather its winter stores.',
  'pump-ice': 'You opened the overflow while the market was still full. The fish sellers got six children to safety, then joined the list of the missing.',
  'pump-bones': 'You saved the market and the garden by flooding the burial terraces. The families of Bellweather had to bury their dead together.',

  'pump-waltz': 'Your volunteers towed the bridge clear with the wedding party aboard. The marsh took the surge, and a month of passing trade bought Teo a job at the bakery.',
  'pump-hem': 'Sil tried to tow the bridge alone. The Quince sank and took her down, pulling the span clear so everyone on it could reach the bank.',
  'pump-mattresses': 'You let the bridge swing into the houses, opening the spillway to the marsh. Nineteen homes lost their front walls, and everyone survived.',

  'pump-socks': 'Teo let go in time and rode the current out to the beach. The tide wheel drained Low Bell without burning a single light.',
  'pump-blue': 'Teo held on until the spoke caught him. The wheel drained Low Bell, and Works started looking for his replacement at the inquest.',
  'pump-brake': 'You broke the wheel to get Teo out alive. The flood reached the second floor, driving nine streets of neighbors into the upper station.',

  'pump-almanac': s => s.flags.light === 'sealed'
    ? 'Opening the tide tables saved the city but ruined both signatures. The inquiry left Oda’s light sealed and held her responsible for the old flood.'
    : 'Opening the tide tables saved the city but ruined both signatures. The inquiry heard Oda’s recording three times and refused to clear her.',
  'pump-backward': 'You chose the wrong arrow, and the wheel pumped seawater into the drinking mains. For three weeks Bellweather drew water at the railway siding.',
  'pump-winter': 'The city setting bought nine minutes before the wheel tore loose. The night staff got every patient across the bridge before the sea took the ward.',

  'pump-eighth': 'Sil jumped clear as the Quince tore herself apart freeing the wheel. The water stayed out, and the pear tree took root on your roof.',
  'pump-refusal': 'Sil cut the line against your orders. The stalled wheel let the water in, but she made eleven rescue trips aboard the Quince.',
  'pump-grove': 'You released the towline and let the low streets flood. The Quince carried seven trees and a boatload of neighbors to a new Bellweather upriver.',
}
