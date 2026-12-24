// Every piece of the night, in one list. Nobody else edits this file: a piece is its own module
// (one piece, or a list of them) exporting {id, at, if?, run(ctx)}. play.js runs them.
import seven from './seven.js';
import lesson from './lesson.js';
import wake from './wake.js';
import little from './little.js';
import market from './market.js';
import desk from './desk.js';
import vossSide from './voss-side.js';
import deck from './deck.js';
import pumps from './pumps.js';
import tower from './tower.js';
import ferries from './ferries.js';
import ninety from './ninety.js';
import morning from './morning.js';
import rooms from './rooms.js';

/** @type {import('./play.js').Piece[]} */
export const PIECES = [seven, lesson, wake, little, market, desk, vossSide, deck, pumps, tower, ferries, ninety, morning, rooms].flat();

/**
 * The pieces the real game plays: the lead adds an id when somebody who did not build it has played it.
 * On localhost ?piece=, ?node= and ?night=all play every piece that is not a stub.
 */
export const OPEN = [];

export const key = (piece, node, line) => `${piece.id}@${node}:${line}`;

/** The first piece due here. line: a line number (lines.length: before the choices), 'commit' or 'ending'. */
export function due({node, line, state, done = [], forced = '', pieces = PIECES, open = pieces === PIECES ? OPEN : null}) {
  return pieces.find(p => (p.id === forced || (!p.stub && (!open || open.includes(p.id)))) && !done.includes(key(p, node.id, line))
    && (p.at === 'ending' ? line === 'ending' : p.at.some(a => a.node === node.id && a.line === line))
    && (p.id === forced || !p.if || p.if(state, node))) ?? null;
}
