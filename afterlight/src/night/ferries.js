// STUB: owner H replaces this whole file (PLAN.md 4.6 wheelhouse, 4.10 the lines). `stub` keeps a piece out of the game.
/** @type {import('./play.js').Piece[]} */
export default [
  {id:'ferries', stub:true, at:[{node:'ferry-promise', line:0}], async run() { return {marks:[]}; }},
  {id:'lines', stub:true, at:['ferry-baths', 'ferry-bridge', 'ferry-nine'].map(node => ({node, line:0})), async run() { return {marks:[]}; }},
];
