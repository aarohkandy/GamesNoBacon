import { Game } from '../engine.js';
import { nodes } from './index.js';

const endingLengths = new Map(nodes.filter(node => node.ending).map(node => [node.id, node.lines.length]));

function samePath(previous, current) {
  return previous?.length === current.length && current.every((choice, i) => previous[i] === choice);
}

// All inputs are validated Game snapshots. A new tab may have no base yet.
// The tab advancing the story owns the cursor. Keep the other tab's newer
// ending records unless this tab also completed that ending since its base.
export function mergeProgress(base, local, incoming) {
  const endingPaths = { ...incoming.endingPaths };
  for (const id of local.endings) {
    const path = local.endingPaths[id];
    const changed = !samePath(base?.endingPaths[id], path);
    // A partial reread can have the same path as a completed ending. Only
    // the summary itself requires its witness to match the active cursor.
    const active = local.line === endingLengths.get(id) && samePath(local.path, path);
    if (!Object.hasOwn(endingPaths, id) || changed || active) endingPaths[id] = path;
  }

  // Rebuild through the engine so repeated edges and overlapping prefixes
  // collapse just as they do in play, without retaining references to inputs.
  return new Game(nodes, {
    version: local.version,
    path: local.path,
    line: local.line,
    discoveries: [...incoming.discoveries, ...local.discoveries],
    endings: Object.keys(endingPaths),
    endingPaths,
  }).serialize();
}
