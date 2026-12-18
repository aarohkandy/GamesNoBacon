// Field routes use the combat collision map. Heights are the walkable surface,
// not the camera. Radio fragments are new stories from the same evacuation.
const aphelion = {
  name:'Aphelion', ride:'Kestrel flyby', story:'The second heartbeat',
  signals:[
    ['Flight line',0,23.5,0,'The flight log lists one pilot. Two heartbeats made it through.'],
    ['Berth 09',2,33.2,0,'A second oxygen hose is still warm.'],
    ['Port tanks',-32.65,17.2,0,'Someone emptied the reserve tanks into a flight suit.'],
    ['Hull observation',-34.94,9.8,3.04,'Through the glass, a tiny handprint under a larger one.'],
    ['Turbine',-25,-11,0,'The mechanic hid a pressure cradle behind the vanes.'],
    ['North airlock',1,-32.8,0,'A dock worker signed the departure form twice.'],
    ['Datalink',27,-27.3,0,'Two taps. One tap back. Someone small is answering Vale.'],
    ['Array',22.6,-10.1,0,'A child counted the stars until the ship went dark.'],
    ['Transfer deck',1.6,5.3,0,'The searchlight keeps passing over a red rescue blanket.']
  ],
  finish:'The cradle opens on the rescue deck. Both passengers are breathing.'
}
const seattle = {
  name:'Seattle', ride:'Monorail', story:'Last train to Westlake',
  signals:[
    ['Pike Place',-3,23.8,0,'A paper ticket is wedged behind the market clock.'],
    ['Station platform',-4.5,5.6,0,'The driver called in sick. His train left on time.'],
    ['Elliott Bay',-33.6,22.5,0,'The ferry captain watched an empty train cross the hill.'],
    ['Great Wheel',-34.5,10,0,'Cabin 17 is blinking in time with the signal.'],
    ['Foundry',-23,-10,0,'One seat heater is drawing power on the empty line.'],
    ['North Quay',3,-27.5,0,'The lost property desk is calling a number on the ticket.'],
    ['Concourse',22,-10,0,'A night cleaner left a voicemail. She needs another ten minutes.'],
    ['Club balcony',27.3,-4,2.73,'A violin case is strapped into the front seat.'],
    ['Night Market',20,26,0,'The last busker missed her stop three winters ago.']
  ],
  finish:'The cleaner plays a single note. The train finally opens its doors.'
}
const francisco = {
  name:'San Francisco', ride:'Seaplane', story:'The ghost ferry',
  signals:[
    ['Powell',0,33.5,0,'A cable car bell rang from the middle of the bay.'],
    ['Cannery',-30,21,0,'A stack of shipping crates is addressed to a ferry that sank in 1926.'],
    ['Crabwalk',-38,-9,3.42,'You can hear a tugboat whistle from under the pier.'],
    ['Fort Point jetty',-46,-47,0,'A bell rope disappears into the water below the bridge.'],
    ['Harbor arcade',1,-21,0,'Someone has been buying fares with century-old coins.'],
    ['Pier 43',23,-45,0,'An oilskin coat has been hanging here for weeks. The lining is dry.'],
    ['Ferry clock',32,-24,0,'Salt in the clockwork. It loses exactly one tide every night.'],
    ['Eastern mezzanine',40,-3,2.85,'A deckhand has filled the logbook with drawings of your street.'],
    ['Substation',13,8,0,'The underwater cable hums with the sound of a crowded deck.'],
    ['Cable shed',44,28,0,'A brass nameplate comes loose. The bell belongs to the old ferry.']
  ],
  finish:'The bell goes quiet. A hundred voices spill onto the pier.'
}

export const routes = {cape:aphelion,ridge:seattle,bay:francisco}
export function routeFor(id) {
  const route = routes[id]
  const stops = route.signals.map(([name,x,z,y,detail], index) =>
    ({index,name,x,z,y,detail,found:false}))
  return { name:route.name, ride:route.ride, story:route.story, finish:route.finish, stops }
}
