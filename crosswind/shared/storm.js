// Blackwater. Origin is the junction between the clock axis and the tram line.
// The collision solids also drive the architecture, cover and vehicle placement.
export const bounds = { minX: -36, maxX: 36, minZ: -36, maxZ: 36 }
export const streetWidth = 17
export const sites = [
  { id: 'A', x: -23, z: -10, r: 4.4 },
  { id: 'B', x: 23, z: -10, r: 4.2 }
]
// Each start faces down an open lane past its barricade, not into it.
// Uneven on purpose, so no first view shows the team as a mirror picture. A mate moved here must
// keep his running time to both sites; slot 0 and the slots in LOOKS do not move.
export const spawns = {
  a: [[0,34,-.56],[-2.6,29.9,-1.13],[2.8,31.7,1.13],[-4.5,30.7,.1],[5.6,32.8,1.15]].map(([x,z,yaw]) => ({ x,z,yaw })),
  b: [[0,-29,-1.99],[2.4,-31.3,1.96],[-3.3,-28.6,-1.94],[7.3,-32.5,1.96],[-3.8,-31.2,-1.68]].map(([x,z,yaw]) => ({ x,z,yaw }))
}
export const callouts = [
  ['South Gate',0,29], ['Clock Court',0,-29], ['Wet Market',-16,28],
  ['Coach Yard',-28,24], ['Bar',-14.7,17.5], ['Distillery',-27,11],
  ['Clock Avenue',0,14], ['Tram Crossing',0,.5], ['Northbound',0,-11],
  ['West Viaduct',-14,1], ['Foundry',-30,1], ['Blackwater Square',-23,-10],
  ['Embankment',-32,-14], ['Bank Steps',-13,-12], ['Arcade',-23,-26],
  ['Station Road',17,27], ['Freight',29,23], ['Metro',15,11],
  ['Dock Lane',29,9], ['Museum Road',18,.5], ['Gallery',23,-10],
  ['East Wall',32,-11], ['Backstage',25,-24], ['Library',11,-24]
].map(([name,x,z]) => ({ name,x,z }))

export const boxes = []
export const rooms = []
export const vehicles = []
export const fires = [
  { x:-3.5, y:.68, z:19.55, size:1 },
  { x:3, y:.62, z:-8.7, size:.79 },
  { x:-27.7, y:.55, z:-13.85, size:.64 }
]
function volume(kind, x0,z0,x1,z1,h, tone=0, y=0, metadata={}) {
  const b = { kind, x:(x0+x1)/2, z:(z0+z1)/2, w:x1-x0, d:z1-z0, y,h,tone,...metadata }
  boxes.push(b)
  return b
}
const floor = 4.15
const block = (x0,z0,x1,z1,storeys,tone) =>
  volume('building',x0,z0,x1,z1,floor + storeys*3.35,tone)
const barrier = (...args) => volume('barrier',...args)
const crate = (...args) => volume('crate',...args)
const rubble = (...args) => volume('rubble',...args)

function room(id,x0,z0,x1,z1,storeys,tone) {
  const upper = volume('upper',x0,z0,x1,z1,storeys*3.35,tone,floor,{ room:id })
  rooms.push({ id,x:upper.x,z:upper.z,w:upper.w,d:upper.d,y:0,h:floor,tone })
  return {
    wall:(a,b,c,d) => volume('wall',a,b,c,d,floor,tone,0,{ room:id }),
    counter:(a,b,c,d,h=1.07) => volume('counter',a,b,c,d,h,tone,0,{ room:id })
  }
}
function vehicle(kind,x,z,w,d,h,yaw,burning,tone) {
  const b = volume(kind,x-w/2,z-d/2,x+w/2,z+d/2,h,tone,0,{ yaw,burning })
  vehicles.push(b)
}

// Lantern posts just behind the wet curbs. Their crown brackets clear the lane.
export const lamps = []
for (const x of [-6.65,6.65]) {
  for (const z of [-25,-10,4.9,21.6]) {
    lamps.push(volume('lamp',x-.18,z-.18,x+.18,z+.18,4.65))
  }
}

// North terminus needs a low parapet for a continuous view to the clock.
volume('edge',-37,-37,-36,37,1.35)
volume('edge',36,-37,37,37,1.35)
volume('edge',-36,-37,36,-36,1.35)
volume('edge',-36,36,36,37,1.35)

// West side. The bar has three public entrances, a staff exit and a private
// dining nook. Two independently traversable cuts lead into the cross street.
const bar = room('bar',-21,11,-8.5,24,4,1)
bar.wall(-21,11,-18,11.55)
bar.wall(-14,11,-8.5,11.55)
bar.wall(-21,11.55,-20.45,12.6)
bar.wall(-21,15.9,-20.45,23.45)
bar.wall(-9.05,11.55,-8.5,14.2)
bar.wall(-9.05,17.7,-8.5,23.45)
bar.wall(-21,23.45,-14,24)
bar.wall(-10.7,23.45,-8.5,24)
bar.wall(-15.4,16.1,-14.95,19.45)
bar.wall(-20.45,16.1,-18.5,16.55)
bar.counter(-18.55,18.25,-15.4,19.45)
bar.counter(-16.45,19.45,-15.4,21.7)
bar.counter(-12.3,12.25,-10.8,13.55,.92)

// The chandlery. Its plug is the shop floor that burns out into a passage.
block(-19.5,4.5,-15.2,8.1,3,3)
block(-12.6,4.5,-8.5,8.1,3,3)
volume('upper',-15.2,4.5,-12.6,8.1,3*3.35,3,floor)
volume('plug',-15.2,4.5,-12.6,8.1,floor,3,0,{ change:'chandlery' })
block(-31,8.2,-25.2,19.65,4,4)
block(-36,22.5,-29,30,3,1)
block(-27.1,31,-14.9,36,4,3)
block(-14.9,32,-8.5,36,3,0)
block(-36,32.6,-31,36,3,2)
block(-36,3.9,-32.5,8.2,4,2)
crate(-25.2,16.7,-23.6,19.65,1.6,2)
rubble(-10.6,24,-8.65,24.85,.65)
barrier(-30.5,26.6,-26.4,27.6,1.12)
crate(-21.7,28.65,-19.8,31,2,1)
rubble(-36,12.05,-33.75,15.8,1.85)
crate(-28.8,6.25,-25.2,8.2,1.2,1)
barrier(-23.55,4.55,-22.45,7.9,1.45)

// The western uplink is in the rain. A burned estate, service hatch and
// masonry abutment break the long diagonals into Clock Court.
block(-36,-9.15,-31,-3.5,3,5)
block(-29,-21.7,-17.5,-16.8,4,0)
block(-16.5,-9.45,-8.5,-3.5,5,0)
block(-17.5,-21.7,-8.5,-13.8,4,3)
block(-36,-36,-28,-27.6,4,1)
block(-25,-36,-15.1,-31.25,5,4)
block(-15.1,-36,-8.5,-32.5,3,2)
block(-36,-22.4,-33.2,-17.9,3,3)
crate(-25.6,-7.75,-23.5,-5.8,1.25,2)
barrier(-20.7,-13.95,-19.6,-10.9,1.45)
crate(-20.25,-6.45,-18.35,-4.8,1.88,1)
rubble(-32.8,-12.55,-30.7,-9.15,1.18)
crate(-26.05,-24.05,-23.7,-21.7,1.32)
barrier(-18.8,-28.65,-15.7,-27.6,1.8)
rubble(-12.45,-23.25,-8.5,-21.7,1.05)

// East side. The elevated railway office bridges an open ticket hall.
// Its double row of entries gives the long eastern route two ways back in.
const metro = room('metro',8.5,5,21,17,3,5)
metro.wall(8.5,5,12.1,5.55)
metro.wall(15.35,5,21,5.55)
metro.wall(8.5,5.55,9.05,9.4)
metro.wall(8.5,12.65,9.05,16.45)
metro.wall(20.45,5.55,21,8.1)
metro.wall(20.45,11.85,21,16.45)
metro.wall(8.5,16.45,15,17)
metro.wall(18.4,16.45,21,17)
metro.wall(14.65,9.1,15.35,9.8)
metro.wall(14.65,12.4,15.35,13.1)
metro.counter(11.45,13.65,13.9,15.4,1.22)
metro.counter(15.35,7.95,18.5,9.2,1.31)
block(8.5,17,15,23.8,4,1)
block(15,20.2,22,23.8,3,4)
block(25.35,8.8,30.8,20.85,4,3)
block(32.85,4.5,36,11.5,3,2)
block(32.9,21.8,36,29.9,5,4)
block(21.35,31.8,31,36,3,2)
block(8.5,32,21.35,36,4,1)
crate(23.45,14.5,25.35,16.2,1.3,2)
barrier(23.4,5.65,26.7,6.7,1.75,1)
crate(28.3,20.85,30.8,22.4,1.85)
rubble(18,23.8,21.8,25.1,.75)
barrier(12.35,28.4,16.1,29.45,1.42)
crate(26.25,26.8,28.35,29.1,2.05,1)

// The eastern uplink is sheltered. Visitors enter from Museum Road or the
// avenue. The north and east passages open into a separate service corridor.
const gallery = room('gallery',15,-18.5,29,-3.5,4,2)
gallery.wall(15,-18.5,23.35,-17.95)
gallery.wall(26.65,-18.5,29,-17.95)
gallery.wall(15,-17.95,15.55,-12.4)
gallery.wall(15,-8.8,15.55,-4.05)
gallery.wall(28.45,-17.95,29,-9)
gallery.wall(28.45,-5.95,29,-4.05)
gallery.wall(15,-4.05,19.9,-3.5)
gallery.wall(23.25,-4.05,29,-3.5)
gallery.wall(25.7,-14.25,26.2,-10.25)
gallery.wall(21.6,-14.35,24.05,-13.85)
gallery.wall(19.1,-8.1,19.8,-7.4)
gallery.counter(17.8,-13.8,19.8,-12.25,1.23)
gallery.counter(23.3,-8.4,25.45,-6.95,1.1)
gallery.counter(15.55,-6.1,17.95,-4.6,.95)
block(8.5,-20.8,15,-12.9,4,4)
block(8.5,-8.15,15,-3.5,3,1)
block(33.25,-12.8,36,-3.5,4,4)
block(19.2,-27.15,29,-22.55,3,1)
block(29.8,-36,36,-29.7,4,0)
block(8.5,-36,20.35,-32.45,5,3)
block(20.35,-36,26.1,-31.3,3,1)
block(33.75,-25.45,36,-18.65,3,3)
crate(29,-16.55,30.5,-13.95,1.76,2)
barrier(31.85,-20.65,33.75,-19.55,1.3)
rubble(24.45,-22.55,27.1,-21.45,1.1)
crate(13.85,-25.45,16.65,-23.7,1.72)
barrier(8.5,-28.5,11.1,-27.5,1.18)

// Strike barricades across the clock axis. With the tram moved they are all that
// stands between the two starts; both ends keep a way round on each side.
crate(-5.2,22.4,-1.8,23.6,2.4,1)
crate(-1.8,22.8,1.6,23.9,2.1,2)
crate(1.6,22.3,5.2,23.5,2.6)
crate(-5.2,-24.4,-1.6,-23.2,2.4)
crate(-1.6,-24,1.8,-22.9,2.1,1)
crate(1.8,-24.5,5.2,-23.3,2.6,2)

// Boulevard. Vehicles are authored facing local -Z. The stalled tram occupies
// the cross-line, keeping the clock axis visible above it from both starts.
vehicle('car',-3.5,19,2.05,4.75,1.44,Math.PI,true,0)
vehicle('van',5,16,2.45,5.8,2.65,Math.PI,false,1)
vehicle('tram',.1,.5,10.6,2.66,3.35,-Math.PI/2,false,2)
vehicle('car',3,-8.15,2.05,4.75,1.44,0,true,1)
vehicle('car',-27.7,-14.4,2.05,4.75,1.44,Math.PI,true,2)
vehicle('van',-4.55,-16.6,2.45,5.8,2.65,0,false,2)
vehicle('car',25.25,23.75,2.05,4.75,1.44,0,false,3)
rubble(-8.5,17.45,-5.55,20.4,1.32)
barrier(-6.05,7.1,-2.05,8.05,1.24)
rubble(6.8,5.6,8.5,8.75,1.35,1)
barrier(-6.15,-8.8,-3.65,-7.75,1.65)
crate(5.75,-14.6,8.5,-13.1,1.55)
barrier(1.4,-21.6,5.25,-20.6,1.08)
rubble(-8.5,-31.5,-6.8,-28.2,1.15)
rubble(6.55,27.5,8.5,31.35,1.1)

// More anchors on intersections, both sides of each doorway and blind corners
// keep the squad plans varied even without a fine route grid.
export const nav = [
  [0,29],[-8,27],[-16,27],[-23,26],[-27.5,24.75],[-32.5,20.9],
  [-32.65,16.3],[-32.25,10],[-30.7,6],[-27,4.4],[-23.1,10.1],
  [-22.85,14.4],[-19.45,14.4],[-16.25,14.4],[-16.1,9.5],[-12.35,9.5],
  [-11.8,15.7],[-7.1,15.7],[-12.2,21.7],[-12.2,25.9],[-22.4,22.1],
  [-20.9,5.9],[-22.05,1],[-32.3,1],[-29.2,-4.15],[-27.55,-10.35],
  [-23,-10],[-23.6,-14.8],[-30.95,-15.6],[-31,-23.7],[-28,-25.7],
  [-21.7,-26.5],[-13.8,-26.15],[-7.25,-23.1],[-13.1,-11.5],[-18.3,-11.5],
  [-21.8,-8.9],[-21.5,-4],[-17,.5],[-9,.5],
  [-6.7,23.65],[.8,21.3],[7.05,20.45],[1,14],[-2.7,13.5],[-7.4,6.4],
  [-1.1,6],[4.3,5],[-6.75,.5],[6.95,.5],[-6,-3.5],[0,-3.25],
  [6,-4.05],[6.2,-11.1],[-7.05,-11.25],[0,-11.7],[.1,-17.5],
  [-2,-22.05],[6.4,-23.75],[0,-29],[8,-25.3],[16,-21.8],[18,-24.2],
  [23.85,-29.1],[30.95,-27.15],[31.4,-21.35],[25.2,-20],[25.2,-16.25],
  [27.35,-12.25],[27.3,-7.5],[31,-7.5],[31.8,-13.45],[23,-10],
  [17.2,-10.4],[13,-10.4],[21.35,-6.05],[21.35,-2.15],[31.7,.5],
  [25.35,.5],[13.7,.5],[13.7,7.8],[11.5,11],[7.4,11],[17.75,10.7],
  [22.6,10.6],[22.55,7.65],[31.1,6.1],[32.75,14.6],[31.95,20.6],
  [29.95,24.35],[30.7,29.75],[23.25,28.3],[22.85,18.5],[17.05,18.5],
  [16.7,14.35],[12,26.65],[6.45,25.1]
].map(([x,z]) => ({ x,z }))
