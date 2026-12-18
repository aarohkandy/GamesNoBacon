// Field routes use the combat collision map. Heights are the walkable surface,
// not the camera. Radio fragments are new stories from the same evacuation.
const aphelion = {
  name:'Aphelion', ride:'Kestrel flyby', story:'The second heartbeat',
  signals:[
    ['Flight line',0,23.5,0,'The flight log lists one pilot. Two heartbeats made it through.'],
    ['Berth 09',2,33.2,0,'A second oxygen hose is still warm.'],
    ['Reserve tanks',-71.12,-1.69,6.46,'Someone emptied the reserve tanks into a flight suit.'],
    ['Hull observation',-34.94,9.8,3.04,'Through the glass, a tiny handprint under a larger one.'],
    ['Turbine',-25,-11,0,'The mechanic hid a pressure cradle behind the vanes.'],
    ['North airlock',1,-32.8,0,'A dock worker signed the departure form twice.'],
    ['Datalink',27,-27.3,0,'Two taps. One tap back. Someone small is answering Vale.'],
    ['Array',22.6,-10.1,0,'A child counted the stars until the ship went dark.'],
    ['Transfer deck',1.6,5.3,0,'The searchlight keeps passing over a red rescue blanket.'],
    ['Tern shuttle',1,40.2,1.1,'The pilot left the aft ramp down for someone.'],
    ['Service apron',10.42,57.09,1.1,'A small glove is caught under the ramp.'],
    ['Launch rails',-7.4,-53.2,0,'Headlights in the launch tunnel. A tug came through without clearance.'],
    ['Quarantine',.1,-65.1,0,'A medical scanner counted four lungs in a single suit.'],
    ['Escape pod',3.1,-81,0,'One seat, two safety harnesses. The seal is intact.'],
    ['Emergency lock',0,-90.4,0,'Two short bursts of static. The second is a laugh.'],
    ['Forward observatory',0,-110.4,0,'A voice asks if you can see their little ship from here.']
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
    ['Kobe Terrace',71.8,-30.05,5.04,'The Night Market busker missed her stop three winters ago.'],
    ['Fish landing',-45.5,21.5,0,'An empty fish crate is still marked with the busker’s tip jar.'],
    ['Ticket office',-59,17.8,0,'An attendant gives a girl two tickets for the price of one.'],
    ['Wheel lookout',-82.4,31.8,0,'In cabin 17, someone raises an invisible bow.'],
    ['Carousel',-75.1,13.8,0,'The organ plays the first four bars of the lost violin tune.'],
    ['Bainbridge gate',-84.6,8.3,0,'An old ferry worker hums the rest.'],
    ['North watch',-79.3,-15.1,5.1,'Train lights across the water draw a line back to the Market.'],
    ['Boat landing',-47.4,9,0,'The last ticket is stamped with the cleaner’s name.']
  ],
  finish:'The cleaner plays a single note. The train finally opens its doors.'
}
const francisco = {
  name:'San Francisco', ride:'Seaplane', story:'The ghost ferry',
  signals:[
    ['Powell',0,33.5,0,'A cable car bell rang from the middle of the bay.'],
    ['Cannery',-91.5,30.63,3.42,'A stack of shipping crates is addressed to a ferry that sank in 1926.'],
    ['Crabwalk',-38,-9,3.42,'You can hear a tugboat whistle from under the pier.'],
    ['Fort Point jetty',-46,-47,0,'A bell rope disappears into the water below the bridge.'],
    ['Lombard kiosk',0,166,19.2,'Someone has been buying fares with century-old coins.'],
    ['Pier 43',23,-45,0,'An oilskin coat has been hanging here for weeks. The lining is dry.'],
    ['Ferry clock',32,-24,0,'Salt in the clockwork. It loses exactly one tide every night.'],
    ['Eastern mezzanine',40,-3,2.85,'A deckhand has filled the logbook with drawings of your street.'],
    ['Substation',13,8,0,'The underwater cable hums with the sound of a crowded deck.'],
    ['Signal House',90,-28,12.16,'A brass nameplate comes loose. The bell belongs to the old ferry.'],
    ['Fish hall',-41.5,-70,0,'One crate is full of paper boats. Each one carries a passenger’s name.'],
    ['Outer landing',0,-84,0,'A fresh wake but no footprints on the dock.'],
    ['Marine stores',41,-70,0,'The missing roll of piano wire was signed out by a ship’s cook.'],
    ['Saloon piano',-12,-110,0,'The keys move under your fingers. The same four notes as the bell.'],
    ['Pilothouse',-8.4,-110,3.04,'The captain left a map of every slip except this one.'],
    ['Breakwater light',-43,-124,0,'A beam sweeps the mist. The ferry’s name glows through a hundred coats of paint.']
  ],
  finish:'The bell goes quiet. A hundred voices spill onto the pier.'
}

const quad = {
  name:'UW Quad', ride:'Petal drift', story:'The thirteenth bell',
  signals:[
    ['Cherry walk',0,32,0,'A blossom hangs in the air. Its shadow keeps moving.'],
    ['Arts court',39,22,0,'A student drew the Quad at noon. The clock has thirteen numbers.'],
    ['Coffee cart',22,9,0,'Two coffees wait by the till. The milk in one is frozen solid.'],
    ['Lily house',110,-8,4.56,'A water lily unfurls a whole season in a single breath.'],
    ['Rainier walk',33,-45,0,'The snow on the mountain climbs back into the clouds.'],
    ['Drumheller',0,-40,0,'The fountain drops fall upward. One carries a tiny brass key.'],
    ['Bell tower',-29,-36,0,'The key fits a lock beneath a brass pendulum.'],
    ['Reading terrace',-41,-7,3.04,'Someone wrote in the margin. Please give us one more hour of spring.'],
    ['Cloister',-22.7,-16,0,'Footsteps echo through the arch before you take a step.'],
    ['Suzzallo',0,-6,0,'One last chime. The library doors start to breathe.'],
    ['Memorial gate',0,50,0,'The last page of a thesis is warm from the printer.'],
    ['Reading room',15.2,-18,0,'A green lamp is still on. The notes beside it are dated tomorrow.'],
    ['Campanile',-42,-76,0,'A flock of starlings slips back inside the tower.'],
    ['Fisher’s pier',-40,-94,0,'The lake reflects stars in the middle of the afternoon.'],
    ['Rowing club',35,-91,0,'Eight oars hit the water in perfect time. No boat.'],
    ['Lake lookout',0,-137,0,'Beyond the dock, a second hand draws circles in the water.']
  ],
  finish:'The clock strikes one. A student runs across the lawn, just in time.'
}
export const routes = {cape:aphelion,ridge:seattle,bay:francisco,quad}
export function routeFor(id) {
  const route = routes[id]
  const stops = route.signals.map(([name,x,z,y,detail], index) =>
    ({index,name,x,z,y,detail,found:false}))
  return { name:route.name, ride:route.ride, story:route.story, finish:route.finish, stops }
}
