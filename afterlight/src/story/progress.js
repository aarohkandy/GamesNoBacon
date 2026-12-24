import { nodes, summaries } from './index.js';
import { dynamic } from '../ui.js';
import { base } from '../engine.js';

// Edition one moved directly from the wheelhouse to the market and from the
// telephone to the office. Preserve those outcomes without changing trust or
// the fleet: the safe crossing and empty-handed visit are neutral.
export function upgradeProgress(save) {
  if (!save) return save;
  if (save.edition === 2) return fit(save);
  if (save.edition !== undefined || save.version !== 1) throw new Error('Unsupported story edition');
  if (!Array.isArray(save.path) || !Array.isArray(save.discoveries)) throw new Error('Invalid decision history');
  // Raw engine saves with ending witnesses already use the current graph.
  if (Object.hasOwn(save, 'endingPaths')) return fit({...save,edition:2});
  const expand = path => path.flatMap((id,i) => {
    if (id === 'moor' && !['clear','ground'].includes(path[i+1])) return [id,'clear','quay'];
    if (id === 'tunnel' && !['living','rent','receipt','empty'].includes(path[i+1])) return [id,'empty'];
    return [id];
  });
  return fit({...save,edition:2,path:expand(save.path),discoveries:save.discoveries.map(expand)});
}

// A rewritten scene can have fewer lines than the one a save stopped in. Stop at
// its last line instead of refusing the save. Anything else wrong with the save
// is left for the engine to reject.
function fit(save) {
  if (!Array.isArray(save.path)) return save;
  let node = nodes[0];
  for (const id of save.path) node = nodes.find(n => n.id === node?.choices.find(c => c.id === base(id))?.to);
  return node && save.line > node.lines.length ? {...save,line:node.lines.length} : save;
}

export function completedSummary(game,id) {
  const state = game.completedState(id);
  return state ? dynamic(summaries[id],state) : null;
}
