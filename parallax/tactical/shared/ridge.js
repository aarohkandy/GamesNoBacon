// Rain District. The transit exchange and both quays share world-space
// footprints with the authoritative simulation. North is -Z.
export const bounds = { minX: -36, maxX: 36, minZ: -36, maxZ: 36 }
export const sites = [
  { id: 'A', x: -23, z: -10, r: 4.35 },
  { id: 'B', x: 22, z: -10, r: 4.35 }
]
export const spawns = {
  a: [[-3,29],[-.5,30],[-5.5,30],[2,31],[-8,31]].map(([x,z]) => ({ x, z, yaw: 0 })),
  b: [[4,-29],[1.5,-30],[6.5,-30],[-1,-31],[9,-31]].map(([x,z]) => ({ x, z, yaw: Math.PI }))
}
export const callouts = [
  ['South Quay',-3,29], ['North Quay',4,-29], ['Orchid Row',-28,26],
  ['Skywalk',-33,8], ['Tea House',-21,12], ['Needle Lane',-13,2],
  ['Foundry',-23,-10], ['West Promenade',-33,-10], ['Bathhouse',-20,-26],
  ['Arrivals',0,15], ['Central Exchange',0,2], ['Service Yard',-4,-8],
  ['Monument',0,-19], ['Dispatch',15,-26], ['Concourse',22,-10],
  ['Relay Club',33.4,-7.6], ['East Promenade',31,-3], ['Arcade',20,8], ['Night Market',21,24]
].map(([name,x,z]) => ({ name, x, z }))

export const boxes = []
function extent(kind, x0,z0,x1,z1,h, tone = 0, y = 0) {
  boxes.push({ kind, x: (x0+x1)/2, z: (z0+z1)/2, w: x1-x0, d: z1-z0, h, tone, y })
}
const lodge = (...args) => extent('lodge', ...args)
const bin = (...args) => extent('bin', ...args)
const curb = (...args) => extent('curb', ...args)
const panel = (...args) => extent('panel', ...args)
const gallery = (x0,z0,x1,z1,y,h,tone) => extent('canopy', x0,z0,x1,z1,h,tone,y)

// 01. The cliff face. The lower parapets preserve the view across the valley.
curb(-37,-37,-36,37,1.05)
curb(36,-37,37,37,1.25)
curb(-36,36,36,37,1.17)
curb(-36,-37,36,-36,1.17)
export const spruceBeds = [
  [-33,28,4.5,6],[-34,-21,3.8,4],[-10,-33.5,5,4],[32,22,5,4],
  [9.5,32.5,4,5],[33,-30,4,5],[-10.5,8,2.4,3.5]
]
for (const [x,z,w,d] of spruceBeds) extent('spruce',x-w/2,z-d/2,x+w/2,z+d/2,.59)

lodge(-30,32,-15,36,5.05,1)
lodge(17,29,31,36,6.2,3)
lodge(-36,-36,-27,-28,5.8,2)
lodge(-23,-36,-15,-32,4.25,0)
lodge(13,-36,26,-32,6.1,1)
lodge(30,-24,36,-17.5,5.9,3)
lodge(33,4,36,15,4.8,0)

// 02. Arrivals. The player sees the high clock tower through a split entrance.
lodge(-20,17.5,-11,24,5.1,0)
lodge(8.5,18.5,19,24,5.75,1)
bin(-13.8,24,-11,25.2,1.2,1)
bin(11.8,24,16,25.4,1.42,2)
curb(-7.7,18,-4.4,21,1.25,1)
bin(2,16.5,6.45,19.1,2.1,1)
bin(4.4,19.1,6.45,21,1.1,2)
panel(-1.5,10.1,3.6,11.3,2.35,2)
curb(-3.4,10.1,-1.5,11.3,.83,1)

// 03. West. A cliff walk, a small covered checkpoint and a dogleg bypass.
lodge(-29.5,12,-25,21.5,4.2,2)
gallery(-25,17.5,-20,21.5,3.7,.55,2)
bin(-29.5,10,-27.5,12,1.6,1)
curb(-36,14.7,-32.9,16.3,1.07)
panel(-36,1.5,-30.5,3.1,2.45,0)
lodge(-27.5,.1,-21,6.5,4.9,3)
bin(-24.2,6.5,-21,7.8,1.25,0)
lodge(-17.5,-4.8,-12.5,9,5.35,1)
gallery(-21,3.1,-17.5,6.5,3.65,.64,1)
bin(-17.5,9,-15.5,11,1.8,0)
curb(-14.8,13,-10.5,14.2,1.1,1)
bin(-20.5,-2.7,-17.5,-.85,1.45,1)

// 04. A is open on three sides. Cut behind the uphill chalet for the west flank.
lodge(-27.5,-22.1,-15.5,-16,6.15,0)
lodge(-35.9,-15.8,-31.5,-10,4.7,2)
bin(-27.3,-8.4,-25,-5.95,2.05,0)
bin(-25,-8.4,-23.3,-6.75,1.05,2)
bin(-21.8,-16,-19.7,-13.8,1.45,2) // against the chalet: it stood half a metre off the walk to the Foundry
panel(-29.9,-26.8,-26.9,-25.4,2.1,2)
curb(-21,-23.6,-17.5,-22.1,.91,1)
bin(-15.5,-18.25,-13.5,-16,1.65,1)
panel(-14.8,-12.2,-13.2,-8.4,2.1,0)
curb(-14.8,-8.4,-13.2,-6.9,1.15)

// 05. The trussed transfer hall. Walk below an inhabited upper storey.
// Side doors and offset entrances keep the sheltered crossing useful both ways.
gallery(-8.5,-4.5,8.5,7.5,4.15,2.68,1)
for (const x of [-8.5,7.7]) {
  panel(x,-4.5,x+.8,-.7,4.15,1)
  panel(x,3.25,x+.8,7.5,4.15,1)
}
panel(-7.7,6.7,-5.25,7.5,4.15,1)
panel(-1.2,6.7,2.3,7.5,4.15,1)
panel(6.6,6.7,7.7,7.5,4.15,1)
panel(-7.7,-4.5,-3.8,-3.7,4.15,1)
panel(.25,-4.5,7.7,-3.7,4.15,1)
bin(-3.8,-.65,-1.65,2.6,1.28,1)
bin(.65,1.15,3.1,3.45,2.09,2)
bin(3.1,1.15,4.6,3.45,1.21,0)

// 06. Summit approach. Defenders have two short exits and a long rotation.
lodge(-9.45,-20.5,-3.85,-10,6.2,2)
lodge(3.7,-17.9,10.45,-7.1,5.1,0)
bin(-6.6,-10,-3.85,-8.55,1.37,2)
bin(3.7,-20.2,6.2,-17.9,1.6,0)
panel(-1.8,-24,4,-22.3,2.65,1)
curb(4,-24,7.3,-22.3,1.15)
bin(-12.3,-27,-8.7,-25,2.03,0)
bin(13,-27.25,16.75,-25.2,1.44,1)
lodge(19.3,-28.3,27.5,-22.25,4.35,2)

// 07. East. A broad covered instrument gallery with four ways in.
gallery(14,-18.25,30,.3,4.85,.68,0)
panel(14,-18.25,14.8,-12.6,4.85,0)
panel(14,-8.4,14.8,.3,4.85,0)
panel(29.2,-18.25,30,-6.25,4.85,0)
panel(29.2,-2,30,.3,4.85,0)
panel(14.8,-18.25,23.5,-17.45,4.85,0)
panel(27.8,-18.25,29.2,-17.45,4.85,0)
panel(14.8,-.5,18.5,.3,4.85,0)
panel(22.9,-.5,29.2,.3,4.85,0)
bin(16.25,-7.75,18.85,-5.55,1.5,1)
bin(23.3,-7.9,25.65,-5.45,2.06,0)
bin(22.05,-7.9,23.3,-5.45,1,1)
bin(20.1,-15.6,22.4,-13.45,1.43,2)
bin(25.9,-2.1,28.8,-.5,1.3,2)
curb(28,-12.4,29.2,-8.5,1)
panel(31.85,-10.85,36,-9.4,2.55,2)

// 08. A sheltered workshop arch and an exposed loading yard.
lodge(12,5.6,16.75,13.8,4.7,3)
lodge(23.5,7,29,18.5,5.85,2)
gallery(16.75,9,23.5,13.8,3.75,.66,2)
bin(21.5,15,23.5,17.5,1.6,1)
bin(26.35,5,29,7,1.24,0)
bin(10.7,4.1,13,5.6,1.58,1)
panel(18.75,3.45,24,4.8,2.38,0)
curb(17,3.45,18.75,4.8,1.15)
bin(24,21,26.7,24.35,2.15,0)
bin(26.7,21,28,23,1.12,2)

// Tactical anchors are placed in pairs across doorways for short route segments.
export const nav = [
  [-3,29],[-17,28],[-23,26.5],[-27,23.8],[-32,21],[-31.5,13],[-33,6],
  [-29,5],[-29,-2],[-33,-5],[-29,-12],[-29,-18],[-31,-25],[-24,-26],
  [-19,-28],[-15,-24],[-11,-21],[-11,-12],[-16.45,-12],[-18.6,-7.7],
  [-23,-10],[-25,-14],[-27,-4.1],[-22,-4.7],[-19.2,1],[-19,8.5],
  [-21.8,12],[-23,18.5],[-19,15.5],[-11.7,16.4],[-7.5,23.7],
  [-2,16.5],[1.2,22],[6.5,13],[-6.7,12],[-3.45,6],[-4.75,1.8],
  [-10,1.45],[-1.3,-2],[-1.5,-7.25],[2.3,-5.85],[1.2,-12.5],
  [1.4,-20],[-4.6,-23.2],[6,-27],[12.3,-23.5],[18,-21],[25.4,-20.2],
  [26,-14],[18,-14.2],[22,-10],[17,-10],[12.2,-10],[12.5,-3.5],
  [19.8,-4],[26.8,-4],[32,-4],[31,-7.8],[31,-11.8],[32,-13],[32,1.75],[26,2],[20.8,1.8],
  [15.8,2.25],[10.5,1.4],[5.65,1.6],[4.5,6],[9.8,11],[13,16.5],
  [18.5,15.5],[20,10],[25.7,5.25],[31.2,10.45],[31,17.8],[27.8,19.9],
  [22,26.8],[21.3,21.5],[13.3,27]
].map(([x,z]) => ({ x, z }))
