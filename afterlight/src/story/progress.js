import { summaries } from './index.js';
import { dynamic } from '../ui.js';

// Edition one moved directly from the wheelhouse to the market and from the
// telephone to the office. Preserve those outcomes without changing trust or
// the fleet: the safe crossing and empty-handed visit are neutral.
export function upgradeProgress(save) {
  if (!save || save.edition === 2) return save;
  if (save.edition !== undefined || save.version !== 1) throw new Error('Unsupported story edition');
  if (!Array.isArray(save.path) || !Array.isArray(save.discoveries)) throw new Error('Invalid decision history');
  // Raw engine saves with ending witnesses already use the current graph.
  if (Object.hasOwn(save, 'endingPaths')) return {...save,edition:2};
  const expand = path => path.flatMap((id,i) => {
    if (id === 'moor' && !['clear','ground'].includes(path[i+1])) return [id,'clear','quay'];
    if (id === 'tunnel' && !['living','rent','receipt','empty'].includes(path[i+1])) return [id,'empty'];
    return [id];
  });
  return {...save,edition:2,path:expand(save.path),discoveries:save.discoveries.map(expand)};
}

export function completedSummary(game,id) {
  const state = game.completedState(id);
  return state ? dynamic(summaries[id],state) : null;
}
