// Every light of the game in one place: what kind it is, its colour, power, hood and reach, what
// switches it off, and the few numbers of each map's sky and camera. The live lamps, the baked sky
// and bounce light and the glow of the lamps' own glass all read from here. Change a line, bake once
// (round2/leads/crosswind/light/README.md). Plain data: the baker reads it too, so no imports.

// A lamp's colour as the night's camera sees it (linear, strongest channel 1): Planck against a
// 4000 K white balance, eased 12% to white.
export function kelvin(t) {
  const bump = (x, m, a, b) => Math.exp(-.5 * ((x - m) / (x < m ? a : b)) ** 2)
  const white = k => {
    let X = 0, Y = 0, Z = 0
    for (let l = 380; l <= 780; l += 5) {
      const p = 1 / ((l * 1e-9) ** 5 * (Math.exp(1.4388e-2 / (l * 1e-9 * k)) - 1))
      X += p * (1.056 * bump(l, 599.8, 37.9, 31) + .362 * bump(l, 442, 16, 26.7) - .065 * bump(l, 501.1, 20.4, 26.2))
      Y += p * (.821 * bump(l, 568.8, 46.9, 40.5) + .286 * bump(l, 530.9, 16.3, 31.1))
      Z += p * (1.217 * bump(l, 437, 11.8, 36) + .681 * bump(l, 459, 26, 13.8))
    }
    return [3.2406 * X - 1.5372 * Y - .4986 * Z, -.9689 * X + 1.8758 * Y + .0415 * Z, .0557 * X - .204 * Y + 1.057 * Z].map(v => Math.max(0, v))
  }
  const a = white(t), w = white(4000), c = a.map((v, i) => v / w[i]), top = Math.max(...c)
  return c.map(v => +(.12 + .88 * v / top).toFixed(3))
}

// color: linear. power: as a three.js point light's intensity. cone: [full, gone] as the cosine of
// the angle from straight down (or from `dir` for windows and doors); no cone = all round.
// radius: metres at which it has gone to nothing. soft: metres squared added to the distance.
export const KINDS = {
  post: { color: kelvin(2300), power: 330, cone: [.62, .12], radius: 9.5, soft: 1.5 },
  sconce: { color: kelvin(2300), power: 330, cone: [.62, .12], radius: 9.5, soft: 1.5 },
  window: { color: kelvin(2700), power: 11, cone: [1, -.12], radius: 7, soft: 1.6 },
  door: { color: kelvin(2700), power: 34, cone: [.9, -.1], radius: 7, soft: 1.2 },
  bar: { color: kelvin(2500), power: 26, cone: [.5, -.25], radius: 8, soft: .5 },
  gallery: { color: kelvin(2900), power: 30, cone: [.5, -.25], radius: 8, soft: .5 },
  // Enamel over a bare warm bulb: a pool on the flags, the ceiling lit only by what comes back.
  metro: { color: [1, .72, .44], power: 22, cone: [.75, .1], radius: 7, soft: .35 },
  hurricane: { color: kelvin(2000), power: 34, radius: 7, soft: .4 },
  // The little lantern on a signal box: enough to show the beams it stands on.
  relay: { color: kelvin(2100), power: 1.6, radius: 2.6, soft: .12 },
  // Cape's wall lanterns: out by day, lit in a night or dusk row.
  lantern: { color: kelvin(2200), power: 26, radius: 6, soft: .4 },
  tramWindow: { color: kelvin(2600), power: 16, cone: [1, -.1], radius: 6, soft: 1 },
  // The wreck fires: orange red, low, gone within three metres of their own size, never still.
  fire: { color: [1, .34, .06], power: 78, radius: 3.2, soft: .2 }
}

// One line per lamp that differs from its kind. Ids: post-1..8, sconce-1..18, hanging-1, door-1..7,
// bar-1..4, gallery-1..6, metro-1..6, crate-1..2, hurricane-1..4, tram-1..4, fire-1..3, window-N.
//   'post-3': { off: true },  'metro-2': { color: [.35, 1, .5] },  'sconce-4': { power: 500, k: 3200 },
//   'post-1': { breaks: true } (dies with the fusebox),  'bar-2': { at: [-12, 2.9, 19] }
// `ADDED` puts in a new one: { id: 'x-1', kind: 'sconce', at: [x, y, z], dir: [0, -1, 0] }.
// The eye needs one thing at the end of each long view: the lamp there burns harder and the ones
// beside it less, so that the whole is no brighter.
const END = { power: 720 }, BESIDE = { power: 190 }
export const EDITS = {
  storm: {
    'sconce-5': END, // the Wet Market, which no night's lamps reach
    'sconce-12': END, // behind site A, seen from the middle
    'sconce-13': END, // site A, seen from the south
    'sconce-15': END, // site B, seen from the middle and from the north start
    'sconce-17': END, // site B, seen from the north
    // Blackwater Square: the lamp on the line out of it turned into the Square, and the lit window
    // on its north side carried across the crates and whoever stands by them.
    'sconce-10': { ...END, radius: 12, dir: [-.33, -.7, -.65] },
    'window-13': { power: 90, radius: 15 },
    // The five who wait at each start: every one of them has a lamp on one side. South, the window
    // behind them on the west and the standard ahead on the east, turned back towards them; north,
    // the standard ahead and the window beside the western man.
    'window-6': { power: 60, radius: 15 },
    'post-8': { radius: 13, dir: [0, -.75, .66] },
    'post-5': { power: 500, radius: 11 },
    'window-23': { power: 45, radius: 9 },
    'sconce-16': BESIDE, 'sconce-11': BESIDE,
    // The gallery is fought end to end in dark coats. The pendants at its end walls burn hard with
    // their shades turned to the wall, so that whoever stands before it is dark against it; the two
    // over the middle of the room, which light that man's face, burn low. (Tuesday runs every lamp
    // at .3 and set the figures.)
    'gallery-1': { power: 130, dir: [0, -.6, -.8] }, 'gallery-4': { power: 130, dir: [0, -.6, -.8] },
    'gallery-6': { power: 120, dir: [0, -.45, .89] },
    'gallery-2': { power: 18 }, 'gallery-5': { power: 18 }
  },
  cape: {}
}
export const ADDED = { storm: [], cape: [] }

// Room pendants (city-rooms.js, dress-station.js): [x, z], bulb height 2.98.
export const PENDANTS = {
  bar: [-17.55, -11.95].flatMap(x => [12.6, 19.1].map(z => [x, z])),
  gallery: [18.86, 25.14].flatMap(x => [-17, -11, -5].map(z => [x, z])),
  metro: [11.95, 17.55].flatMap(x => [8, 11, 14].map(z => [x, z]))
}
// Light spilling out of the doors of the lit rooms onto the pavement: [x, z, outward x, outward z].
export const DOORS = [[-16, 10.9, 0, -1], [-8.4, 15.95, 1, 0], [-12.35, 24.1, 0, 1], [13.7, 4.9, 0, -1], [8.4, 11, -1, 0], [21.1, 10, 1, 0], [16.7, 17.1, 0, 1]]

export const MAPS = {
  storm: {
    // The sky's own radiance straight up and along the horizon, linear: today's night. A night's
    // row (nights.js) replaces both. gain: the eye's allowance for it.
    sky: { zenith: [.016, .022, .037], horizon: [.055, .040, .036], gain: 2.5 },
    // Where the moon (or a night's low sun) may stand: the bake keeps its bounce for each.
    keys: [[-20, 50, -38], [30, 10, -12], [-20, 50, 10]],
    moon: { color: [.35, .46, .71], intensity: .28, dark: 1.1 },
    // The camera: one number outdoors and one in each room of shared/storm.js, reached slowly.
    exposure: { out: 1.45, bar: 1.65, metro: 1.45, gallery: 1.6 },
    // Probe box: min, max, spacing in metres, layers up it (close together near the ground).
    probes: { min: [-36, -.1, -36], max: [36, 16, 36], spacing: 1.8, layers: 10 },
    roomSpacing: 1.25
  },
  cape: {
    sky: { zenith: [.30, .39, .56], horizon: [.56, .60, .64], gain: 1 },
    keys: [[-46, 17, 22], [20, 16, 28]],
    moon: { color: [1, .55, .29], intensity: 3.1, dark: 3.1 },
    exposure: { out: 1.12 },
    // The quick match by day: one low warm sun from the south-east, 25 degrees up, so that it rakes
    // the house fronts, throws long shadows across the plaza and still clears the roofs (the dawn
    // sun reached 4% of the plaza's ground). color and power replace and scale the row's own; sky: the blue in the shade.
    day: { sun: [20, 16, 28], color: 0xffbe7c, power: 1.65, exposure: 1.2, sky: { zenith: [.22, .36, .72], horizon: [.44, .58, .82], gain: 2.2 } },
    // Nights whose shade is set here: how much sky light, as a part of a day's, in the hue of the
    // row's probe. The eye opens at night; .18 of a dark teal was 2 percent of day, and black.
    shade: { Thursday: .85, Friday: 1.5 },
    probes: { min: [-38, -.1, -38], max: [38, 16, 38], spacing: 1.8, layers: 10 },
    roomSpacing: 1.25
  }
}

// The sky and bounce grid (sky-volume.js): the street first, then one box per room. All share one
// atlas: six faces side by side, the boxes one after another, the layers of height in depth.
export function probeBoxes(map, rooms) {
  const { probes, roomSpacing } = MAPS[map], layers = probes.layers
  const box = (min, max, spacing, curve) => ({
    min, max, curve,
    res: [Math.round((max[0] - min[0]) / spacing), layers, Math.round((max[2] - min[2]) / spacing)]
  })
  const boxes = [box(probes.min, probes.max, probes.spacing, .5), ...rooms.map(r => box(
    [r.x - r.w / 2 + .1, -.05, r.z - r.d / 2 + .1], [r.x + r.w / 2 - .1, r.h, r.z + r.d / 2 - .1], roomSpacing, 1))]
  let row = 0
  for (const b of boxes) { b.row = row; row += b.res[2] }
  const face = Math.max(...boxes.map(b => b.res[0]))
  return { boxes, face, width: face * 6, height: row, depth: layers }
}
// What each layer of the bake holds: light from a white sky overhead and at the horizon, the bounce
// of each key direction, and each switchable group of lamps. The game gives every layer its colour.
export const layersFor = map => ['zenith', 'horizon', ...MAPS[map].keys.map((_, i) => 'key' + i), 'avenue', 'steady', 'lantern', 'fire']

// The table's lamps for a list of sites. A site is { id, kind, at: [x, y, z], dir?, scale?, group? }.
// group: 'avenue' dies with the fusebox and takes a night's tint, 'lantern' comes out when it does,
// 'fire' goes out when the fire does; anything else burns on.
export function lampsFor(map, sites) {
  const edits = EDITS[map] ?? {}
  return [...sites, ...(ADDED[map] ?? [])].flatMap(site => {
    const edit = edits[site.id] ?? {}
    if (edit.off) return []
    const name = edit.kind ?? site.kind, kind = KINDS[name]
    const color = edit.color ?? (edit.k ? kelvin(edit.k) : site.color ?? kind.color)
    const power = (edit.power ?? kind.power) * (site.scale ?? 1)
    const [x, y, z] = edit.at ?? site.at
    return [{
      id: site.id, kind: name, x, y, z, color: color.map(v => v * power), dir: edit.dir ?? site.dir ?? [0, -1, 0],
      inner: kind.cone?.[0] ?? -2, outer: kind.cone?.[1] ?? -3, radius: edit.radius ?? kind.radius, soft: kind.soft,
      group: edit.breaks ? 'avenue' : site.group ?? 'steady', sweep: site.sweep
    }]
  })
}
