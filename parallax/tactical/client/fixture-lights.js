const gold=0xffb45f, ice=0x6bdfff, frost=0xc9e3ff, copper=0xff7b3c
// Surveyed against the actual emitter bars, pressure valves and canopy soffits.
// The high bay and arrival plaza keep clear sight lines at eye height.
/** @typedef {[number[], number[], number, number, number]} Fixture */
/** @type {Fixture[]} */
const hangar=[
  [[-3.15,3.86,21.85],[-2.62,.08,23.85],1.67,gold,.285],
  [[3.15,3.86,21.85],[2.62,.08,23.85],1.67,gold,.285],
  [[-8,3.17,22.37],[-8,.07,24.52],1.56,frost,.235],
  [[9,3.17,23.87],[9.2,.07,26],1.56,gold,.24],
  [[-3.58,3.51,19.5],[-2.97,.07,19.5],1.39,gold,.12],
  [[3.58,3.51,19.5],[2.97,.07,19.5],1.39,gold,.12],
  [[-22.35,5.32,-18.13],[-22.8,.08,-15.26],2.51,gold,.26],
  [[23,5.32,-19.63],[23.4,.08,-16.83],2.55,ice,.24],
  [[-23.25,3.54,19],[-23.25,.08,17.87],1.5,frost,.2],
  [[-17,3.54,.25],[-17,.08,1.5],1.31,copper,.21],
  [[18.27,3.54,6.6],[18.27,.07,8.1],1.57,ice,.2],
  [[29,3.54,8],[29,.07,6.54],1.72,gold,.17],
  [[-2.91,3.54,-13.25],[-1.72,.08,-13.25],1.63,gold,.19],
  [[2.43,3.54,-13.25],[1.62,.08,-13.25],1.34,ice,.19],
  [[-18.5,3.17,-31.72],[-18.5,.08,-29.67],1.48,frost,.23],
  [[18.5,3.17,-30.72],[18.5,.08,-28.65],1.62,gold,.23],
  [[-8,3.17,16.7],[-7.58,.08,14.12],1.7,frost,.19],
  [[12.22,3.17,9.29],[12.22,.08,11.28],1.5,copper,.21],
  [[0,3.49,19.5],[0,.08,19.5],1.43,ice,.038]
]
// The ceiling rails share these centres with the light field and glove rig.
// Cast across the walking lane so nearby cover catches the edge of the pool.
/** @type {Fixture[]} */
export const galleryLights=[
  [[-3.19,4.04,1.5],[-4.38,.07,1.66],1.85,0xffce92,.106],
  [[-1.06,4.04,1.5],[-.9,.07,1.43],1.66,ice,.103],
  [[5.31,4.04,1.5],[5.5,.07,2.51],1.72,frost,.081],
  [[17.43,4.74,-8.97],[17.65,.07,-9.4],2.2,gold,.107],
  [[22,4.74,-8.97],[21.12,.07,-7.06],2.36,ice,.125],
  [[24.29,4.74,-8.97],[24.56,.07,-8.5],2.23,0xffce92,.103],
  [[26.57,4.74,-8.97],[26.7,.07,-10.23],1.91,0xffce92,.066]
]
/** @type {Fixture[]} */
const street=[
  [[7.19,2.61,21],[5.82,.07,22],1.7,gold,.36],
  [[-9.67,2.61,20],[-8.51,.07,20.43],1.71,0xff995c,.41],
  [[-3,4.04,7.45],[-3.68,.07,8.83],1.97,gold,.28],
  [[4.45,4.04,7.45],[5.19,.07,8.53],1.9,ice,.245],
  [[-22.6,4.9,-15.8],[-23.27,.07,-13.67],2.21,gold,.29],
  [[26.77,4.6,-17.07],[25.52,.07,-14.66],2.31,ice,.26],
  [[-22.5,3.61,19.5],[-22.5,.07,21],1.86,gold,.24],
  [[-19.25,3.55,4.8],[-19.25,.07,3.04],1.78,ice,.23],
  [[-2.4,4.03,-4.32],[-2.03,.07,-6.11],1.96,ice,.26],
  [[18.9,3.65,11.42],[18.6,.08,12.22],1.86,copper,.235],
  [[-12.04,2.86,1],[-10.31,.07,1.03],1.43,gold,.23],
  [[18.8,2.88,-31.22],[18.93,.07,-29.1],1.46,frost,.21],
  [[-19,2.88,-31.22],[-19,.07,-28.85],1.46,copper,.23],
  [[-6.65,2.87,-21.12],[-7.32,.07,-23.25],1.91,ice,.22],
  [[2.81,2.87,-12.5],[2.11,.07,-12.52],1.5,gold,.2],
  [[-15.5,2.87,24.71],[-15.5,.07,26.47],1.92,copper,.21],
  ...galleryLights
]

export function fixtureLights(city) {
  return city ? street : hangar
}


// Short window bars wash the wall directly beneath them. Work in the face
// coordinates used in metro.facade so the light stays aligned with its trim.
function windowBars(boxes) {
  /** @type {Fixture[]} */
  const rows = []
  for (const {kind,x,z,w,d,h,tone} of boxes) {
    if (kind !== 'panel' || h < 4 || Math.max(w,d) < 1.17) continue
    const nx = w < d ? (x < 10 ? -Math.sign(x) : Math.sign(22 - x)) : 0
    const nz = d < w ? Math.sign((x < 10 ? 1.5 : -8.975) - z) : 0
    const u = x + nx * w / 2, v = z + nz * d / 2
    rows.push([[u + nx * .2, 3.05, v + nz * .2], [u + nx * .86, .07, v + nz * .86],
      Math.min(1.06, .31 * Math.max(w,d)), tone ? 0xffbe76 : ice, tone ? .125 : .069])
  }
  return rows
}

// These short fixtures cast little visible haze. Only their reflected
// radiance is stored, so they add no geometry or draw calls per frame.
export function areaLights(city, boxes) {
  const lamps = fixtureLights(city).slice()
  if (city) {
    lamps.push(...windowBars(boxes))
    // The fishmonger's counter, florist's window and market clock spill.
    lamps.push(
      [[27.37,4.735,-5.31],[27.37,2.81,-5.81],1.25,0xffc082,1.3],
      [[33.06,5.07,-4.54],[32.75,2.78,-4.42],1.87,0x75defe,.79],
      [[33.87,5.08,-8.22],[34.06,2.82,-8.16],1.47,0xff6a9a,.74],
      [[30.86,5.02,-5.18],[30.36,2.79,-4.95],1.32,0xf5937e,.57],
      [[-9.86,2.54,22.6],[-10.6,.55,22.69],1.56,0xffb765,.82],
      [[-9.84,2.56,18.9],[-10.77,.58,19.31],1.52,0xff9e60,.73],
      [[7.35,2.55,22.8],[8.29,.62,22.86],1.38,0xffbd83,.67],
      [[7.33,2.55,19.8],[8.21,.45,19.56],1.37,0xffb568,.74],
      [[-7.08,4.39,20.26],[-6.87,1.13,20.43],1.52,0xff9a38,.57],
      [[4.66,4.16,20.26],[4.57,1.61,19.94],1.35,0x9fc4dc,.28],
      [[-.41,6.07,8.44],[-.63,1.67,9.13],3.83,0xff3512,.285]
    )
  }
  else for (const sign of [-1,1]) {
    const z = 19.5 + sign * .93
    lamps.push([[0,3.51,z],[0,.07,z],1.18,frost,.042])
  }
  return lamps
}
