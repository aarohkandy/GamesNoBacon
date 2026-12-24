// The ferry route's two pieces (PLAN.md 4.6 wheelhouse, 4.10 the lines): a tin of letters nobody opened,
// and three people in black water with one rope.
import { loadedWheelhouse } from './ferry-loaded.js';
import { theLines } from './ferry-lines.js';

/** @type {import('./play.js').Piece[]} */
export default [
  {id:'ferries', at:[{node:'ferry-promise', line:0}], run:loadedWheelhouse},
  {id:'lines', at:['ferry-baths', 'ferry-bridge', 'ferry-nine'].map(node => ({node, line:0})), run:theLines},
];
