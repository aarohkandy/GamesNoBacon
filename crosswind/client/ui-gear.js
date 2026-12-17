// The darker parts of each silhouette pick up the surface behind the icon.
/** @type {Record<string, string>} */
const silhouettes = {
  pulse: `
    <path opacity=".55" d="M64 31h42l-9 10H82l-3 9-4 4H59l6-20zm22 2-2 5h10l5-5zM124 14h6l3 3v10l-3 2h-6z"/>
    <path d="M51 20q0-7 7-7h6l-6 17h-3q-4 0-4-5zm17-7h48q9 0 9 7v6l-5 5H84l-5 7H64l2-7h-4zm14 11h36v-3H85zM63 41h12l-3 9H60zm3-31 4-4h10l2 4zm42 0 2-3h6l2 3z"/>
  `,
  gust: `
    <path opacity=".55" d="M27 24l28-5v17l-24 7-5-4zm5 4-1 9 17-5v-7zm34 5h26l-9 10-3 11H64l6-15zm38 1h22l-3 11-12 4zm35-15h12l4 5v9l-4 3h-12z"/>
    <path d="M48 22l6-5h8L76 5h34l8 12h17l7 6v10l-5 5H93l-6-4H48zm25-5h38l-5-7H81zm-8 3h-5l-5 11h5zm9 0h-5l-5 11h5zm26 5v3h33v-3zM24 25l5-2v13l-5 1zm7 14 12-3v5l-10 3zm38 4h9l-2 8h-9zm81-21h5v11h-5z"/>
  `,
  vector: `
    <path opacity=".55" d="M14 26l41-8v16l-37 9-5-4zm8 3-1 8 22-7 1-5zm40 5h38l-8 9H78l-3 10H58l8-15zm19 1-2 5h10l5-5zm19-1h25l-10 17h-13zm48-14h15l5 4v6l-5 3h-15z"/>
    <path d="M11 26l7-2v17l-7 2zm13 0 28-10h21l6-10h23l5 10h35l12 7-7 12H93l-6-4H53l-7-8zm54-10h23l-3-6H83zm3 6-4 5h58l6-5zm-20-2h-4l6 8h4zm9 0h-4l6 8h4zm36 18h13l-7 10h-7zm49-15h5v10h-5zm-93 27 4-9h9l-3 9z"/>
  `,
  prism: `
    <path opacity=".55" d="M6 26l39-7v17L8 44zm9 3 1 8 17-5 3-8zm39 6h30l-8 9H65l-3 10H45l12-15zm14 1-2 5h8l5-5zm26-1h33l-11 11H94zm-34-23h36v9H60zm66 8h43v6h-43zm0 11h43v6h-43z"/>
    <path d="M4 25l7-1v20l-7 2zm13-1 13-8h18l8 4h74l7 8-8 10H85l-7-5H42l-8-9zm46 1H42l5 4h12zm20 0h-7l-5 4h7zm10 0h-5l-5 4h5zm12 0h-7l-5 4h7zm10 0h-5l-5 4h5zM46 6l5-4h13l4 3h24l4-3h11l6 5v5l-6 4H96l-4-3H68l-4 3H51l-5-4zm9 0h-4v6h4zm47-1h-4v8h4zm39 14h11l-4 7h-7zm0 12h11l-4 7h-7zm21-12h12l2 2v5h-14zm0 12h14v5l-2 2h-12zM52 51l6-9h6l-4 9z"/>
  `,
  armor: `
    <path opacity=".55" d="M69 7l10-4 3 7 8 4 8-4 3-7 10 4-2 14 5 6v23l-24 7-24-7V27l5-6zm3 22v15l18 6 18-6V29l-18-6z"/>
    <path d="M67 8l8-3 2 11 13 5 13-5 2-11 8 3-1 11 6 7v7l-9-2-4-8-15 4-15-4-4 8-9 2v-7l6-7zm10 18 13 4 13-4 4 8-17 6-17-6zm-4 12 17 6 17-6v7l-17 6-17-6zm-11-2 7-2v14l-7-2zm49-2 7 2v10l-7 2z"/>
  `,
}

/** @param {string} id */
export function gearIcon(id) {
  if (!Object.hasOwn(silhouettes, id)) throw new RangeError(`Unknown equipment icon: ${id}`)
  return `<svg viewBox="0 0 180 60" preserveAspectRatio="xMidYMid meet" fill="currentColor" fill-rule="evenodd" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">${silhouettes[id]}</svg>`
}
