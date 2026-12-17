import { frameScene } from './coverage.js';
import { opening } from './opening.js';
import { pump } from './pump.js';
import { spire } from './spire.js';
import { ferry } from './ferry.js';

import { pumpSummaries } from './pump-summaries.js';
import { spireSummaries } from './spire-summaries.js';
import { ferrySummaries } from './ferry-summaries.js';
import { pumpFrames } from './pump-frames.js';
import { ferryFrames } from './ferry-frames.js';
import { spireFrames } from './spire-frames.js';

export const chapters = ['', 'The last post', 'The crossing', 'The debt', 'One live circuit', 'The last watch', 'The breach', 'Afterlight'];
export const epilogues = {...pumpFrames, ...spireFrames, ...ferryFrames};
const instruments = { 'pump-ways':'manifold', 'spire-entry':'broadcast', 'ferry-landings':'searchlight' };
export const nodes = [...opening, ...pump, ...spire, ...ferry].map(frameScene).map(node => {
  if (instruments[node.id]) return {...node, interaction:instruments[node.id]};
  if (epilogues[node.id]) return {...node, epilogue:epilogues[node.id]};
  return node;
});
export const summaries = { ...pumpSummaries, ...spireSummaries, ...ferrySummaries };
