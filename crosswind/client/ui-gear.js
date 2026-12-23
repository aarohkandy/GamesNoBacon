// The 1947 names and shop copy. Ids stay the ones in shared/gear.js.
/** @type {Record<string, [string, string]>} */
const period = {
  pulse: ['Harbour Pistol', 'Every striker has one. Tap, do not spray.'],
  coach: ['Coach Gun', 'Two barrels of buckshot. Nothing past the next room.'],
  gust: ['Dockyard SMG', 'Fast and short ranged. Rooms and doorways.'],
  vector: ['Relief Carbine', 'Climbs, then drifts. Learn it and pull against it.'],
  prism: ['Signal Rifle', 'One heavy round. Hold the sight to see far.'],
  armor: ['Waistcoat', 'Plated lining. Guards the body, not the head.']
}
export const gearName = (id, fallback = id) => period[id]?.[0] ?? fallback
export const gearNote = (id, fallback = '') => period[id]?.[1] ?? fallback

// Side views, muzzle to the right, 180 x 60.
/** @type {Record<string, string>} */
const silhouettes = {
  pulse: `<path d="M52 13h76v3h6v8h-6v3H52zM54 12l-7-4v9h6zM121 9h5v4h-5zM56 27h56v6H94q-1 13-14 13h-6v-4h5q9 0 10-9h-9v3l-10 25H49l8-28z"/>`,
  gust: `<path d="M6 25l34-9v14L12 45H6zM40 14h68v16H40zM108 18h46v7h-46zM155 15h16v13h-16zM50 30h12l-6 20H45zM80 30h12v28H80zM108 30h9l4 15h-10zM62 30q1 11 10 11t9-11h-4q-1 7-5 7t-6-7zM96 9h6v5h-6z"/>`,
  vector: `<path d="M3 29l36-11h24v13l-21 2-33 13H3zM50 16h58v13H50zM108 19h38v10h-38zM146 21h28v4h-28zM167 14h3v7h-3zM82 29h15q0 12 7 20l-13 5q-8-11-9-25zM58 31h10l-4 13H54z"/>`,
  prism: `<path d="M2 33l38-12h34v-1h64v10H92l-6-2H64l-24 5-32 16H2zM138 22h40v4h-40zM58 7h16v3h32V6h16v11h-16v-3H74v3H58zM76 14h5v6h-5zM98 14h5v6h-5zM70 30l-4 11 4 2 5-11zM75 30q1 9 9 9t9-9h-3q-1 6-6 6t-6-6z"/>`,
  coach: `<path d="M3 34l40-15h22v13l-21 2-32 14H5zM60 18h24v13H60zM82 18h94v5H82zM82 24h94v5H82zM84 30h38v5H84zM66 31q0 9 9 9t9-9h-3q-1 6-6 6t-6-6zM70 12l4-3 3 8h-5z"/>`,
  armor: `<path d="M68 3l14 3 8 19 8-19 14-3 2 13q1 7 9 11v30l-18 4-15-8-15 8-18-4V27q8-4 9-11zM87 31v5h6v-5zm0 10v5h6v-5zM72 44h11v2H72zm25 0h11v2H97z"/>`
}

/** @param {string} id */
export function gearIcon(id) {
  const shape = Object.hasOwn(silhouettes, id) ? silhouettes[id] : silhouettes.prism
  return `<svg viewBox="0 0 180 60" preserveAspectRatio="xMidYMid meet" fill="currentColor" fill-rule="evenodd" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">${shape}</svg>`
}
