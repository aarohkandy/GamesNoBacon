// STUB for little: the owner replaces this whole file (PLAN.md section 4). `stub` keeps it out of the game.
/** @type {import('./play.js').Piece} */
export default {
  id:'little',
  stub:true,
  at:[0, 2, 3, 4].map(line => ({node:'little', line})),
  async run() { return {marks:[]}; },
};
