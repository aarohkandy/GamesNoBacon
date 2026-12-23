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

export const chapters = ['', 'The last delivery', 'The crossing', 'Director Voss', 'The switch', 'Before two', 'The flood', 'Afterlight'];
export const epilogues = {...pumpFrames, ...spireFrames, ...ferryFrames};
// What the player is trying to do, on screen beside the clock. A scene may name
// its own (`goal`); otherwise the route she is on names it.
const goals = {
  pump: ['Start the pumps with Teo before 2:00.', 'Get the street dry.'],
  spire: ['Stop the sea gate order before 2:00.', 'Save the street from the tower.'],
  ferry: ['Get people off the water before 2:00.', 'Bring them in alive.'],
};
const goalFor = node => node.goal ?? goals[node.id.split('-')[0]]?.[node.chapter === 6 ? 1 : 0];
const instruments = { 'pump-ways':'manifold', 'spire-entry':'broadcast', 'ferry-landings':'searchlight' };
export const nodes = [...opening, ...pump, ...spire, ...ferry].map(frameScene).map(scene => {
  const node = scene.ending ? scene : {...scene, goal: goalFor(scene)};
  if (instruments[node.id]) return {...node, interaction:instruments[node.id]};
  if (epilogues[node.id]) return {...node, epilogue:epilogues[node.id]};
  return node;
});
export const summaries = { ...pumpSummaries, ...spireSummaries, ...ferrySummaries };
