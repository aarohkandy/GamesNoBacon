// STUB: owner I replaces this whole file (PLAN.md 4.11). Runs after the click on a last decision, before it is taken.
// `stub` keeps it out of the game.
export const LAST = ['pump-pilot', 'pump-lottery', 'pump-lift', 'pump-cage', 'pump-terraces', 'pump-tow', 'pump-breath', 'pump-arrows', 'pump-pull',
  'spire-stay', 'spire-brother', 'spire-claims', 'spire-bells', 'spire-shutters', 'spire-bridge', 'spire-seal', 'spire-reserve', 'spire-office',
  'ferry-lift', 'ferry-roof', 'ferry-ward', 'ferry-gap', 'ferry-customs', 'ferry-arcade', 'ferry-account', 'ferry-order', 'ferry-hatch'];
/** @type {import('./play.js').Piece} */
export default {id:'ninety', stub:true, at:LAST.map(node => ({node, line:'commit'})), async run() { return {marks:[]}; }};
