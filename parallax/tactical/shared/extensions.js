// Traversable second-storey spaces, in metres. Use the same extents for the
// server, prediction, tags and architecture. Keep these separate from the
// street footprints, which feed the facade generators and ground-level radar.
function route() {
  const solids = []
  function add(role, x0, z0, x1, z1, y, h) {
    solids.push({
      kind: 'extension', role, x: (x0+x1)/2, z: (z0+z1)/2,
      w: x1-x0, d: z1-z0, y, h, step: role === 'stair'
    })
  }
  function flight(x0, x1, start, end, rise, count) {
    for (let i=0; i<count; i++) {
      const a = start + (end-start)*i/count
      const b = start + (end-start)*(i+1)/count
      add('stair', x0, Math.min(a,b), x1, Math.max(a,b), 0, (i+1)*rise/count)
    }
  }
  return { solids, add, flight }
}

// Aphelion. A double-ended inspection track bridges the pressure door.
// The cantilevered observation bay has two low armoured firing positions.
// 33 cm treads leave a full turn between each foot and the neighbouring wall.
const hull = route()
hull.flight(-35.94,-33.88,16.42,11.14,3.04,16)
hull.flight(-35.94,-33.88,-5.16,.12,3.04,16)
hull.add('deck',-35.94,.12,-33.88,11.14,2.77,.27)
hull.add('deck',-33.88,1.42,-30.56,4.52,2.77,.27)
hull.add('guard',-30.79,1.42,-30.56,3.55,3.04,.83)
hull.add('guard',-33.99,6.16,-33.88,8.92,3.04,.79)
hull.add('back',-35.94,.12,-35.83,11.14,3.04,.69)
hull.add('strut',-35.9,10.63,-35.58,11.14,0,2.77)
hull.add('strut',-35.9,4.15,-35.58,4.52,0,2.77)
hull.add('directory',-35.83,5.65,-35.64,7.45,3.64,1.34)

// Rain District. The club spans the existing service partition. The western
// balcony passes through a real opening in B under the 4.85 m gallery ceiling.
// With 30 cm treads the narrower north landing has 1.70 m of clear travel.
const club = route()
club.flight(33.92,35.94,1.45,-2.75,2.73,14)
club.flight(33.92,35.94,-15.08,-10.88,2.73,14)
club.add('deck',30.05,-10.88,35.94,-2.75,2.55,.18)
club.add('deck',26.4,-6.02,30.05,-2.75,2.55,.18)
club.add('roof',30.15,-10.88,35.94,-2.75,5.38,.29)
club.add('rack',35.34,-9.27,35.94,-4.15,2.73,2.65)
club.add('rack',30.25,-9.9,30.94,-6.57,2.73,2.65)
club.add('rack',32.3,-7.89,33.01,-6.34,2.73,2.65)
club.add('guard',26.4,-6.02,28.34,-5.83,2.73,.82)
club.add('guard',30.25,-2.94,32.5,-2.75,2.73,.86)
club.add('strut',30.24,-3.11,30.55,-2.8,0,2.55)
club.add('strut',35.45,-3.15,35.85,-2.75,0,5.38)
club.add('strut',35.45,-10.85,35.85,-10.45,2.73,2.65)
club.add('strut',30.25,-10.85,30.57,-10.53,0,5.38)
club.add('directory',35.15,-7.58,35.34,-5.78,3.463,1.34)

// An open trestle rises above the western wharf. Two entrances at street
// level and a lower edge over site A allow either a crossing or a drop.
const pier = route()
pier.flight(-40.6,-37.4,12,5.7,3.42,18)
pier.flight(-40.6,-37.4,-21,-14.7,3.42,18)
pier.add('deck',-40.6,-14.7,-37.4,5.7,3.12,.3)
pier.add('deck',-37.4,-13.2,-34.6,-8.6,3.12,.3)
pier.add('back',-40.6,-14.7,-40.45,5.7,3.42,.85)
pier.add('guard',-34.74,-12.95,-34.6,-10.06,3.42,.82)
for(const z of [-14.7,-5,5.4]){
  pier.add('strut',-40.58,z,-40.3,z+.3,0,3.12)
  pier.add('strut',-37.7,z,-37.42,z+.3,0,3.12)
}

// A second route passes the mezzanine in front of the east shop windows.
pier.flight(38,41.2,11.3,6.2,2.85,15)
pier.flight(38,41.2,-15,-9.9,2.85,15)
pier.add('deck',38,-9.9,41.2,6.2,2.6,.25)
pier.add('deck',41.2,-5.7,45,6.2,2.6,.25)
pier.add('guard',38,-7.3,38.13,-4.5,2.85,.83)
pier.add('guard',38,1.3,38.13,5.6,2.85,.83)
pier.add('roof',38,-5.7,45,6.2,6.3,.22)
for(const z of [-5.7,.1,5.9]){
  pier.add('strut',38,z,38.3,z+.3,0,6.3)
  pier.add('strut',44.62,z,44.92,z+.3,0,6.3)
}

// Covered reading terrace west of the court.
const walk = route()
walk.flight(-43,-39.8,9,3,3.04,16)
walk.flight(-43,-39.8,-18,-12,3.04,16)
walk.add('deck',-43,-12,-39.8,3,2.76,.28)
walk.add('deck',-39.8,-9,-36.8,-5,2.76,.28)
walk.add('guard',-36.97,-9,-36.8,-6.2,3.04,.84)
walk.add('back',-43,-12,-42.83,3,3.04,.82)
for (const z of [-12,-5,2.6]){
  walk.add('strut',-43,z,-42.6,z+.4,0,2.76)
  walk.add('strut',-40.2,z,-39.8,z+.4,0,2.76)
}

export const extensions = { quad: walk.solids, cape: hull.solids, ridge: club.solids, bay: pier.solids }
