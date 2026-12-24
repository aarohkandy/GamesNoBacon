// STUB: owner G replaces this whole file (PLAN.md 4.6 her room, 4.10 On Air). `stub` keeps a piece out of the game.
/** @type {import('./play.js').Piece[]} */
export default [
  {id:'tower', stub:true, at:[{node:'spire-entry', line:0}], async run() { return {marks:[]}; }},
  {id:'onair', stub:true, at:['spire-case', 'spire-calls', 'spire-orders'].map(node => ({node, line:0})),
    if:state => !state.flags.spirePatch, async run() { return {marks:[]}; }},
];
