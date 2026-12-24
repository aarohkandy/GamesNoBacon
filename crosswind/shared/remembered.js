// What last night left standing or lying by the start. The things that are solid are listed here, so
// that bots and bullets know them (arena.js) and client/remembers.js draws each inside its own boxes.
// `at` is [x, z] on the map; a box is [east, south, wide, deep, high] from it.
export const LEFT = Object.freeze({
  // Wednesday: their lorry, burnt out on its side across the rails.
  wed_won: { at: [-1, 27], boxes: [[0, 0, 5.9, 2.4, 2.25]] },
  // Thursday: the boy in Wednesday's basket, by what the player did (save.boy): a crate near the start,
  // in front of the lit Bonded Store.
  boy_spared: { at: [-3.2, -26.3], boxes: [[0, 0, .7, .7, .75]] },
  boy_cut: { at: [-3.2, -26.3], boxes: [[0, 0, .7, .7, .75]] },
  // Friday: the anchor on the quay, or their crates stacked there.
  fri_won: { at: [-2.6, 22], boxes: [[0, 0, 2.7, 1.3, 1.1]] },
  fri_lost: { at: [-2.4, 22], boxes: [[0, 0, 3.1, 1.3, 1.8]] },
  // Saturday: the trestle table, and the two behind it.
  sat_won: { at: [7.9, -26.3], boxes: [[0, 0, 2.4, .9, .9], [0, .75, 2.2, .5, 1.75]] },
  // Saturday lost: the iron door, shut, let into the trackside wall.
  sat_lost: { at: [2.4, -24], boxes: [[0, -.2, 2.4, .4, 2.6]] },
  // Sunday, along the foot of the south barricade: coats on a rail, candles at the wall, rifles stacked.
  sun_home: { at: [-.6, 24.35], boxes: [[0, 0, 4.6, .5, 1.15]] },
  sun_shot: { at: [0, 24.25], boxes: [[0, 0, 4.6, .55, .3]] },
  sun_held: { at: [-.3, 27.4], boxes: [[-2, 0, .7, .7, 1.1], [0, .1, .7, .7, 1.1], [2, 0, .7, .7, 1.1]] }
})

const made = new Map()
/** The extra solid boxes of a night, as arena.js takes them; none for a thing that hangs or a quick match. */
export function leftBoxes(id) {
  if (!made.has(id)) {
    // Thursday may carry the boy too: 'thu_won_cut' is what hangs there and 'boy_cut' on its crate.
    const boy = id?.split('_')[2]
    made.set(id, [id, boy && 'boy_' + boy].flatMap(key => (LEFT[key]?.boxes ?? []).map(([east, south, w, d, h]) =>
      ({ kind: 'left', x: LEFT[key].at[0] + east, z: LEFT[key].at[1] + south, w, d, h, y: 0, tone: 0 }))))
  }
  return made.get(id)
}
