// Cape Solis / WX–07. World units are metres. North is -Z.
export const bounds = { minX: -36, maxX: 36, minZ: -36, maxZ: 36 }
export const sites = [
  { id: 'A', x: -25, z: -11, r: 4.5 },
  { id: 'B', x: 24, z: -12, r: 4.5 }
]
// The third coordinate turns each slot from team forward into a clear lane.
export const spawns = {
  a: [[0, 29, 0], [-1.9, 31, 0], [2.4, 29.5, 0], [-5, 32, 74], [3.6, 32, -76]]
    .map(([x, z, turn]) => ({ x, z, yaw: turn * Math.PI / 180 })),
  b: [[0, -29, 58], [-2.5, -30.5, -38], [2.5, -32.5, 47], [-5, -32, -74], [5, -33.4, 42]]
    .map(([x, z, turn]) => ({ x, z, yaw: Math.PI + turn * Math.PI / 180 }))
}
export const callouts = [
  ['Quay', 0, 30], ['Observatory', 0, -30],
  ['Moorings', -25, 27], ['Sea wall', -32, 6], ['Slipway', -16, 8],
  ['Jetty', -25, -11], ['Radio', -22, -29], ['Exchange', -11, -14],
  ['Portico', 0, 18], ['Plaza', 1, 3], ['Arcade', 1, -11],
  ['Cistern', 13, 7], ['Nursery', 24, 26], ['Market', 27, 5],
  ['Atrium', 24, -12], ['Orchard', 26, -27]
].map(([name, x, z]) => ({ name, x, z }))

// Author walls by their plan extents so adjoining walls meet exactly.
export const boxes = []
function block(kind, x0, z0, x1, z1, h, tone = 0, y = 0) {
  boxes.push({ kind, x: (x0 + x1) / 2, z: (z0 + z1) / 2, w: x1 - x0, d: z1 - z0, h, tone, y })
}
const house = (...a) => block('house', ...a)
const wall = (...a) => block('wall', ...a)
const planter = (...a) => block('planter', ...a)
const cargo = (...a) => block('cargo', ...a)
const arch = (x0,z0,x1,z1,h,tone,y = 3.65) => block('arch',x0,z0,x1,z1,h,tone,y)

// Harbour edge, back gardens, and observatory terrace.
wall(-37, -37, -36, 37, 1.04)
wall(-36, -37, 36, -36, 1.32)
wall(-36, 36, 36, 37, 1.04)
wall(36, -37, 37, 37, 2.55)
house(-36, 30, -23, 36, 5.7, 2)
house(-18, 33.5, -10, 36, 4.4, 0)
house(11, 33.5, 21, 36, 6.2, 3)
house(28, 26, 36, 36, 7.3, 4)
house(-36, -36, -28, -28, 5.5, 1)
house(-24, -36, -13, -32, 6.5, 3)
house(12, -36, 25, -31, 4.7, 0)
house(30, -36, 36, -19, 8.9, 2)
house(31, -15, 36, -5, 5.3, 0)
house(32, 4, 36, 14, 8.7, 1)
arch(26, 5, 32, 11, 1.15, 0, 4.3)

// Quay. The first fork leads left to the water, right to the nursery,
// or through a covered passage towards the central square.
house(-21, 16, -12, 25, 6.1, 4)
house(-12, 17, -4, 22, 8.25, 0)
house(4, 15, 14, 23.5, 6.6, 1)
house(14, 18, 20, 25, 4.6, 2)
arch(-4, 17.5, 4, 21.5, 2.6, 0)
planter(-15.5, 25, -12, 26.5, .82)
planter(4, 23.5, 9, 24.75, .9)
cargo(-7.5, 15.2, -4, 17, 1.85, 1)
cargo(16.3, 25, 18, 26.65, 1.35, 2)

// Seaward, the route wraps around the net loft and signal stores.
house(-30.5, 10, -25.5, 21, 4.5, 2)
arch(-25.5, 16, -21, 21, 1.05, 2)
cargo(-28.5, 7.5, -25.5, 10, 2.15, 0)
planter(-36, 18.8, -34, 22.5, .82)
wall(-36, 1.5, -30.75, 3.25, 2.7, 4)
// The bonded store. Its middle is boarded until the rum cask by the south door burns it through.
house(-26, -2, -23.4, 4.75, 5.3, 0)
house(-21, -2, -19, 4.75, 5.3, 0)
block('upper', -23.4, -2, -21, 4.75, 2.1, 0, 3.2)
boxes.push({ kind: 'plug', change: 'bond', x: -22.2, z: 1.375, w: 2.4, d: 6.75, h: 3.2, tone: 0, y: 0 })
// The sluice wheel's post, beside where you stand to turn it.
block('wheel', 16.45, 12.85, 16.75, 13.15, 1.1)
cargo(-20.5, 4.75, -19, 6.25, 1.1, 1)
house(-15, -5, -8, 7.7, 7.8, 3)
house(-12, 7.7, -8, 11.5, 5.1, 3)
arch(-19, -1.5, -15, 2, 1.55, 0)
cargo(-17.8, 11.75, -15.5, 14, 1.6, 2)

// Jetty A. Open to the cliff with a recessed service route at the rear.
house(-35.95, -20, -31.25, -13, 4.65, 1)
wall(-33.75, -13, -31.25, -8, 1.3, 1)
cargo(-28, -9.75, -25.9, -7.7, 2.25, 0)
cargo(-25.9, -9.75, -23.85, -7.7, 1.14, 1)
cargo(-23, -14.85, -20.5, -12.35, 1.42, 2)
house(-27.5, -23.9, -17.2, -18.5, 6.3, 2)
planter(-27.5, -18.5, -24.5, -17.2, .8)
house(-18, -18.5, -13.8, -10.5, 4.65, 4)
cargo(-17.45, -10.5, -15, -8.75, 1, 0)
wall(-36, -26, -32.5, -24.8, 2.3)

// Middle. Offset walls protect each team's opening position.
wall(-4.2, 6, 1.5, 8, 2.75, 0)
planter(-4.2, 8, -.5, 9.2, .68)
cargo(-6.25, -.5, -4.25, 1.4, 1.55, 1)
house(-8.5, -16.2, -3.6, -5.6, 5.35, 2)
house(3.1, -18, 12, -7, 8.55, 0)
arch(-3.6, -14.9, 3.1, -11.5, 2, 2)
planter(3.1, -7, 4.55, -4, .86)
wall(-6, -24, 4.85, -21, 3, 4)
cargo(-.65, -20.95, 1.7, -19.5, 1.65, 2)
cargo(-13.5, -26.75, -10.5, -24.5, 2.2, 1)
planter(4.85, -24, 6.3, -21, .8)

// Eastern orchard, service shed, and sheltered market route.
house(8.15, -.5, 16.3, 9, 5.3, 4)
planter(9.8, 9, 13.3, 10.35, .85)
house(20.25, 4.75, 26, 15.5, 6.4, 0)
arch(16.3, 5.15, 20.25, 8, 1.65, 4)
cargo(26, 11, 28.6, 13.5, 1.22, 2)
cargo(27, 18, 29.55, 20.5, 2.24, 0)
planter(30, 4, 32, 9, .95)
house(14.5, -6.5, 21, -.5, 4.65, 1)
wall(21, -4.35, 25.25, -2.6, 2.1, 1)
cargo(28.5, -.75, 31.5, 2, 1.65, 1)
house(16.2, -25.65, 26.6, -20, 7.25, 3)
house(16.2, -20, 19.2, -15.5, 4.9, 3)
arch(26.6, -23, 30, -20, 2, 3)
cargo(13, -21, 15.95, -18, 1.5, 2)
planter(16.2, -26.8, 19.6, -25.65, .9)
cargo(22.35, -15, 24.1, -13.55, 2.12, 0)
cargo(24.1, -15, 25.85, -13.55, 1.06, 1)
planter(28.7, -10.25, 31, -7.5, .96)

// Route anchors augment the bots' visibility graph.
export const nav = [
  [0,29],[-16,29],[-24,26],[-32.8,25],[-33,12],[-32,5.4],[-28,4.5],
  [-28.5,-4.7],[-33,-5],[-29.5,-11.7],[-25,-11],[-29.5,-23],[-28,-26.5],
  [-20,-28],[-11,-30],[-8,-23],[-11,-18],[-11.5,-8],[-17,-6.85],[-20,-8],
  [-23.25,12],[-23,7.65],[-17,8],[-17,0],[-14,13.75],[-5.7,13.3],
  [0,17.25],[3.35,10.25],[3.5,4.2],[-1.5,2],[-6,4.25],[-2,-5],
  [0,-11],[0,-17.5],[0,-29],[9,-26],[9,-20],[14,-13],[15.7,-9.15],
  [11.8,-3.6],[6.4,-1],[6,12],[15,12.4],[18.4,5],[18.5,2],[24.5,2],
  [28,-4],[27,-10],[22,-10],[23,-17],[28,-17],[28,-24],[27,-29],
  [20,-28.5],[22.8,28],[24,18.4],[31,17.5],[29.5,9],[14,29]
].map(([x, z]) => ({ x, z }))
