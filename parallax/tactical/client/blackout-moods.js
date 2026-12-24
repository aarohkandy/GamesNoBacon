// One mood per place: what it should feel like, the lamp the night crew stands against, the other colour, the air.
// Data only; blackout-light.js bakes it, blackout.js and night.js show it. y is up, -z is north.

// Lamp colours. Old sodium (green above .5, blue above .2 in linear light), a fire, and two cold ones.
export const WARM = 0xffc084, PALE = 0xffd6a8, FIRE = 0xffa45c, FROST = 0xc4d6ff, SEA = 0xcfe2e6

// lamps: [x, y, z, power, range, colour, how]. The first is the key: it stands behind the night crew of the
//   first stop, so they are dark shapes with a lit edge. how.wake = only once the place's lamp is lit,
//   how.post = a real lamp with bulb and post, otherwise the light comes from something drawn in the landmark.
// tint: every other lamp of the place takes this colour until the lamp is lit, then goes back to its own.
// fill: the sky's colour in the shade (linear rgb, then a small floor); lit: the same once the lamp is lit.
// steam: [x, y, z, rise, spread, size, alpha, warm]
export const MOODS = {
  'south-quay': {
    word: 'waiting', map: 'ridge',
    fill: [0.207, 0.355, 0.643], floor: [0.0017, 0.0026, 0.0050], litFill: [0.330, 0.363, 0.512], fog: 0x0a1322, litFog: 0x15141a, density: .019,
    rim: 0x9db6e8,
    lamps: [
      [-3.4, 3.15, 9.2, 2.7, 13, WARM, { post: true }],
      [-9.2, 3.45, 11.25, .9, 4.5, PALE],
      [2.6, 3.3, 11.6, 1.2, 8, WARM, { wake: true, post: true }],
      [-7.6, 3.2, 12.2, 1.1, 8, WARM, { wake: true, post: true }],
    ],
    steam: [[-1.2, .1, 9.8, 1.7, 1.2, 1.5, .07, .8], [-4.6, .1, 10, 1.5, 1, 1.3, .06, .8]],
  },
  'orchid-row': {
    word: 'tending', map: 'ridge',
    fill: [0.198, 0.339, 0.495], floor: [0.0014, 0.0025, 0.0040], litFill: [0.455, 0.347, 0.330], fog: 0x0b151a, litFog: 0x211914, density: .021,
    rim: 0x9ec2c8,
    lamps: [
      [-36.5, 2.9, 21.4, 2.3, 11, PALE],
      [-37.9, 2.7, 19.2, 1.5, 6, PALE],
      [-37.9, 2.7, 23.6, 1.5, 6, PALE],
      // A bulkhead lamp on the works beside you.
      [-30, 3, 20.4, .25, 6, PALE, { post: true }],
      [-34.4, 3.0, 25, 1.3, 9, WARM, { wake: true }],
      [-34.4, 3.0, 19.6, 1, 8, WARM, { wake: true }],
    ],
    steam: [[-37.3, 2.6, 19.5, 1.3, .8, 1.3, .07, .7], [-36.8, 1.1, 23, 1.6, .9, 1.2, .08, .7]],
  },
  'needle-lane': {
    word: 'cold', map: 'ridge',
    fill: [0.297, 0.413, 0.610], floor: [0.0018, 0.0027, 0.0047], litFill: [0.363, 0.330, 0.380], fog: 0x0c131e, litFog: 0x18120f, density: .016,
    rim: 0xc4d6ff, tint: FROST,
    lamps: [
      [4.6, 3.7, 16.1, 2.5, 13, FROST, { post: true }],
      [11.2, 1.1, 12.2, 1.6, 7, FIRE],
      [11.2, 1.6, 12.2, 2.2, 10, FIRE, { wake: true }],
      [7.4, 3.4, 15.4, 1.2, 9, WARM, { wake: true, post: true }],
    ],
    steam: [[11.5, .9, 12.2, 2.4, .35, .7, .09, .35], [2.6, .05, 15.6, .5, 1.8, 1.8, .06, 0]],
  },
  'north-quay': {
    word: 'listening', map: 'ridge',
    fill: [0.198, 0.372, 0.471], floor: [0.0015, 0.0029, 0.0040], litFill: [0.330, 0.372, 0.429], fog: 0x0e1a1f, litFog: 0x191917, density: .03,
    rim: 0xa8ccd2, tint: SEA,
    lamps: [
      [-7.5, 2.5, -21.5, 2.6, 11, WARM],
      [8.8, 6.05, -39.5, 1.9, 11, PALE],
      [-6.4, 3.3, -25.4, .9, 9, WARM, { post: true }],
      [-10.5, 3.2, -30.5, 1.1, 8, WARM, { wake: true, post: true }],
      [8.8, 6.1, -39.3, 2.5, 15, PALE, { wake: true }],
    ],
    steam: [[-7.5, .2, -21.5, 3.4, .8, 1.7, .09, 1], [-7.9, 2.4, -21.6, 2.4, 1, 1.8, .06, .8], [-6.4, 6.3, -18.5, 3.2, 1, 2, .06, .2], [1, .1, -37.4, .5, 6, 3.2, .08, 0]],
  },
  concourse: {
    word: 'remembrance', map: 'ridge',
    fill: [0.247, 0.297, 0.561], floor: [0.0018, 0.0022, 0.0049], litFill: [0.380, 0.347, 0.455], fog: 0x0e1022, litFog: 0x1a1518, density: .021,
    rim: 0xaab4ee, tint: 0xd4dcf2,
    lamps: [
      [18.55, .7, -25.3, 1.7, 8, FIRE],
      // The candles on the crates in front of it.
      [12.35, 1.85, -26.25, .5, 4.5, FIRE],
      [18.5, 7.5, -25.3, 1.2, 4.5, PALE],
      [17.9, 3.3, -28.6, 1.3, 9, WARM, { wake: true, post: true }],
      [18.6, 3.4, -22.6, 1.1, 8, WARM, { wake: true, post: true }],
    ],
    steam: [[18.8, .3, -25.3, 1.8, 1.6, 1.1, .06, .8]],
  },
  'relay-club': {
    word: 'welcome', map: 'ridge',
    fill: [0.297, 0.280, 0.495], floor: [0.0022, 0.0022, 0.0043], litFill: [0.396, 0.330, 0.396], fog: 0x120f1a, litFog: 0x1c1412, density: .018,
    rim: 0xffc084,
    lamps: [
      [20.2, 2.55, 2.9, 2.6, 11, WARM],
      [19.2, 2.95, 7.6, .7, 6, PALE],
      [20.4, 3.3, 11.4, .5, 7, PALE, { wake: true }],
      [18.6, 3.2, 14.2, .4, 6, PALE, { wake: true }],
    ],
    steam: [[19.6, .1, 3.6, 1.8, 1.2, 1.4, .07, 1]],
  },
  turbine: {
    word: 'stilled', map: 'cape',
    lamps: [[-30.4, 3.2, -1.6, 2.4, 11, FROST]],
    key: { at: [-33.4, 3.1, -3], colour: 0xdbe6ff, power: 82, woken: 0xffc48c },
    dim: .6, litDim: 1.15,
    sky: 0x171d27, litSky: 0x26201f, density: .019, hemi: 0.04, litHemi: 0.10, moon: .5, litMoon: .8,
    steam: [[-28.9, .05, -.2, 2.6, .5, 1.2, .15, .2], [-31.6, .05, -3.5, 3, .7, 1.5, .13, .1], [-27.2, .05, 2.2, 1.6, .9, 1, .09, .4], [-22.4, 8.4, -20, 2.4, 2.2, 3, .1, 0]],
  },
  'flight-deck': {
    word: 'hush', map: 'cape',
    lamps: [[6.9, .9, -5.9, 1.5, 6, WARM], [1.4, 2.6, -5.8, .7, 6, FROST]],
    key: { at: [6.85, 1.1, -5.6], colour: 0xffb46c, power: 20, woken: 0xffc084 },
    // The work lamps are turned down so that nobody wakes.
    dim: .34, litDim: .75,
    sky: 0x171d2b, litSky: 0x28242a, density: .017, hemi: 0.04, litHemi: 0.09, moon: .62, litMoon: .8,
    steam: [[9.3, .05, -4.6, 1.4, .5, 1.1, .08, .3]],
  },
  'port-meridian': {
    word: 'nearly', map: 'cape',
    lamps: [[25.4, 3.3, -5.2, 2, 10, PALE]],
    key: { at: [23.4, 3.2, -4.85], colour: 0xffd3a0, power: 74, woken: 0xffc084 },
    dim: .62, litDim: 1,
    sky: 0x1f2735, litSky: 0x362d2c, density: .013, hemi: 0.05, litHemi: 0.10, moon: .85, litMoon: 1.1,
    steam: [[23.8, .05, -3, 1.4, 1.2, 1.4, .09, .5], [28, .05, -5, 1.2, 1.5, 1.6, .08, .3]],
  },
}
