// Three starts a side on every map, taken in turn (game.js counts the rounds), so that no round
// opens like the one before: another view, other ways to the sites, and another place for the
// enemy to wait. Turn 0 is the map's own start. Data only; bots.js reads the ways and posts.
import { spawns as storm } from './storm.js'
import { spawns as cape } from './cape.js'
import { spawns as ridge } from './ridge.js'

// A seat is [x, z, atX, atZ]: where a man stands and the spot he is turned to.
const seats = list => list.map(([x, z, atX, atZ]) => Object.freeze({ x, z, yaw: Math.atan2(x - atX, z - atZ) }))
// Strikers: for each site three ways in (straight, wide, inner), each a list of points; they
// gather at its last one before going over. Defenders: five places at each site to wait in.
const start = (name, list, plan) => Object.freeze({ name, seats: seats(list), ...plan })

export const STARTS = Object.freeze({
  storm: {
    a: [
      { name: 'South Gate', seats: storm.a },
      // `own`: from round two these keep their own facing and do not turn to the night's landmark, which
      // on Blackwater stands at the clock end for every night and made the three starts one picture.
      start('The Bar', [[-11.4, 22.6, -20, 23], [-9.8, 21.6, -15.3, 14], [-12, 20.8, -15.9, 13.8], [-10, 19.6, -15.3, 14], [-13.6, 22, -9.1, 15.4]], {
        own: true,
        // The long way round, west for A and the south passage east for B: through the middle the
        // strikers were met within four seconds and took three rounds in four.
        ways: {
          A: [[[-22.4, 22.1], [-30.7, 6]], [[-32.5, 20.9], [-30.7, 6]], [[-16.25, 14.4], [-16.1, 9.5]]],
          B: [[[-6.7, 23.65], [6.45, 25.1]], [[-6.7, 23.65], [11.5, 11]], [[6.45, 25.1], [11.5, 11]]]
        } }),
      // Facing east, away from the clock and the hotel. No ways of its own: the bots' routes serve.
      start('Station Road', [[18.8, 27, 26.4, 29.4], [16.8, 27, 24.6, 28.9], [16.8, 29, 24.8, 29.6], [15.6, 25.4, 23, 28.4], [14.8, 27.4, 22.7, 28.7]], { own: true })
    ],
    b: [
      { name: 'Clock Court', seats: storm.b },
      start('Bank Steps', [[-12.2, -25, -30, -25], [-13.5, -30.4, -30, -29], [-21.4, -29.4, -33, -22], [-21.4, -25, -33, -24], [-30, -23.8, -30, 5]], {
        own: true,
        posts: {
          A: [[-21.8, -8.9], [-31, -15.6], [-21.5, -4], [-23.6, -14.8], [-13.1, -11.5]],
          B: [[25.2, -16.25], [23, -10], [31, -7.5], [13, -10.4], [27.3, -7.5]]
        } }),
      start('Library', [[13.8, -22.2, 30, -22], [15.8, -22.2, 30, -22], [17.4, -21, 30, -22], [12, -22.2, 30, -22], [16, -20.1, 30, -22]], {
        own: true,
        posts: {
          A: [[-17, .5], [-27.55, -10.35], [-18.3, -11.5], [-30.95, -15.6], [-21.5, -4]],
          B: [[21.35, -6.05], [31.8, -13.45], [17.2, -10.4], [25.2, -20], [31.7, .5]]
        } })
    ]
  },
  cape: {
    a: [
      { name: 'Quay', seats: cape.a },
      start('Moorings', [[-24, 27.6, -24, 5], [-16.4, 27.8, 0, 28], [-18.8, 32.4, -4, 29], [-12.6, 29.4, 8, 29], [-28, 25.6, -36, 27]], {
        ways: {
          A: [[[-33, 12], [-32, 5.4]], [[-24, 26], [-23.25, 12]], [[-28.5, -4.7], [-33, -5]]],
          B: [[[-5.7, 13.3], [3.5, 4.2]], [[0, 17.25], [6, 12]], [[-14, 13.75], [-5.7, 13.3]]]
        } }),
      start('Nursery', [[11, 27.8, 31, 27.8], [9.6, 29.8, -12, 29], [16.4, 28.8, 31, 22], [22.4, 28.6, 31, 8], [25.4, 23.8, 30, 0]], { back: 16,
        ways: {
          A: [[[0, 17.25], [3.35, 10.25]], [[-16, 29], [-23.25, 12]], [[6, 12], [3.5, 4.2]]],
          B: [[[31, 17.5], [29.5, 9]], [[15, 12.4], [18.5, 2]], [[24, 18.4], [24.5, 2]]]
        } })
    ],
    b: [
      { name: 'Observatory', seats: cape.b },
      start('Radio Terrace', [[-10.4, -28.6, -34, -27], [-15.6, -29.4, 10, -29.4], [-18, -27.4, -34, -27.4], [-30.5, -23, -30.5, 0], [-10.8, -23.6, -10.8, 0]], { back: 7,
        posts: {
          A: [[-29.5, -11.7], [-20, -8], [-28.5, -4.7], [-17, -6.85], [-33, -5]],
          B: [[22, -10], [28, -17], [27, -10], [23, -17], [28, -4]]
        } }),
      start('Orchard', [[18.4, -29.6, -6, -29], [13, -28.4, -10, -27], [9, -30, -14, -30], [12.4, -23.6, 12.4, 0], [6.6, -27.6, -14, -27]], {
        posts: {
          A: [[-20, -8], [-33, -5], [-11.5, -8], [-29.5, -23], [-28.5, -4.7]],
          B: [[28, -17], [14, -13], [27, -10], [22, -10], [28, -24]]
        } })
    ]
  },
  ridge: {
    a: [
      { name: 'Base Camp', seats: ridge.a },
      start('Spruce Bend', [[-23.4, 24.6, -23.4, 5], [-15.6, 30.2, 4, 28], [-26.4, 26.4, 0, 26.4], [-19, 29.8, -34, 22], [-11.6, 28.4, -30, 26]], { back: 10,
        ways: {
          A: [[[-32, 21], [-31.5, 13]], [[-23, 18.5], [-19, 8.5]], [[-33, 6], [-29, -2]]],
          B: [[[-7.5, 23.7], [-6.7, 12]], [[1.2, 22], [13.3, 27]], [[-11.7, 16.4], [-3.45, 6]]]
        } }),
      start('Loading Yard', [[12.6, 27.6, 30, 26.6], [15.6, 26, -6, 26], [20.2, 27, 20.2, 0], [9.4, 27, -10, 27], [15.6, 29.8, -10, 27.5]], {
        ways: {
          A: [[[1.2, 22], [-2, 16.5]], [[-7.5, 23.7], [-19, 15.5]], [[6.5, 13], [-6.7, 12]]],
          B: [[[20, 10], [20.8, 1.8]], [[31, 17.8], [31.2, 10.45]], [[9.8, 11], [10.5, 1.4]]]
        } })
    ],
    b: [
      { name: 'Summit', seats: ridge.b },
      start('Chalet', [[-8, -27.6, -36, -27.4], [-13, -29, -36, -27], [-17.4, -25, -36, -22], [-30.4, -23.2, -30.4, 0], [-3.6, -28.2, -24, -28.2]], {
        posts: {
          A: [[-19.2, 1], [-29, -12], [-23, -10], [-29, -5], [-18.6, -7.7]],
          B: [[18, -14.2], [26, -14], [17, -10], [26.8, -4], [22, -10]]
        } }),
      start('Dispatch', [[8.6, -29.6, -20, -29], [15.6, -29, -8, -29], [18.6, -30.2, 0, -26], [6, -27, -20, -27], [17.4, -23.6, -4, -20]], {
        posts: {
          A: [[-22, -4.7], [-27, -4.1], [-11, -12], [-25, -14], [-19.2, 1]],
          B: [[32, -13], [19.8, -4], [31, -11.8], [25.4, -20.2], [32, -4]]
        } })
    ]
  }
})

export const TURNS = 3
/** The start a side has in this game's present round. */
export const startOf = (game, team) => STARTS[game.map]?.[team][(game.turn || 0) % TURNS]

const sides = Object.fromEntries(Object.entries(STARTS).map(([map, { a, b }]) =>
  [map, a.map((s, i) => Object.freeze({ a: s.seats, b: b[i].seats }))]))
/** Both sides' places for one turn, as arena.js hands them out. */
export const spawnsFor = (map, turn = 0) => sides[map][turn % TURNS]

// Where each night's thing stands over the street, [x, z] (landmarks.js ids): a later start is turned to it.
export const AT = Object.freeze({
  searchlight: [-.6, -36], 'tram-9': [-6, -37], balloon: [-.5, -14], flares: [-18, 20], 'boat-hung': [-1, -4],
  'troop-train': [-4, 60], 'fallen-face': [1.6, -34], 'big-banner': [-3, -8], 'red-eight': [-40, 6], 'mail-plane': [3, 6]
})
// Metres of clear sight a first look must have: a later start is never turned to a wall (game.js).
export const OPEN = 14
// On a later start the picket (game.js) stands this many metres further out: nearer than this it was
// caught in the open and the company began those rounds two short. A start may name its own `back`,
// for the person's side: further, where someone was otherwise shot within four seconds.
export const BACK = 5
