import { createHall } from './hall.js';
import { createExploration } from './explore.js';

export function createVisit(scene,options) {
  const hall = createHall(scene,options);
  const visit = createExploration(scene,options);
  return {
    update(time,dt) {
      visit.update(time,dt);
      hall.update(options.motion ? time : 0);
    },
    setPaused(value) { visit.setPaused(value); },
    dispose() { visit.dispose(); hall.dispose(); },
  };
}
