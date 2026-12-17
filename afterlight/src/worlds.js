import { icon } from './ui.js';
import { stage } from './finale/stage.js';

// Load WebGL only at an interaction. Reading, flowchart replay, and the rest
// of the story still work if WebGL is unavailable or the GPU is reset.
const builders = {
  authority: async () => (await import('./authority/sign.js')).createSigning,
  lantern: async () => (await import('./lantern.js')).createInspection,
  harbor: async () => (await import('./harbor/voyage.js')).createVoyage,
  vault: async () => (await import('./vault/visit.js')).createVisit,
  manifold: async () => {
    const [set, control] = await Promise.all([import('./finale/plant.js'), import('./finale/manifold.js')]);
    return stage(set.createPlant, control.createManifold);
  },
  broadcast: async () => {
    const [set, control] = await Promise.all([import('./finale/tower.js'), import('./finale/broadcast.js')]);
    return stage(set.createTower, control.createBroadcast);
  },
  searchlight: async () => {
    const [set, control] = await Promise.all([import('./finale/shore.js'), import('./finale/searchlight.js')]);
    return stage(set.createShore, control.createSearchlight);
  },
};
export const isWorld = kind => Object.hasOwn(builders,kind);

export function enterWorld(screen, options) {
  let world = null;
  let paused = false;
  let closed = false;
  const loading = document.createElement('div');
  loading.className = 'world-loading';
  loading.innerHTML = icon('lantern') + '<span class="eyebrow">Bellweather</span>';
  screen.append(loading);
  const onError = error => {
    if (closed) return;
    loading.remove();
    options.fallback(error);
  };
  Promise.all([import('./immersive.js'),builders[options.kind]()])
    .then(([{mountWorld},build]) => {
      if (closed) return;
      world = mountWorld(screen,build,{...options,onError});
      loading.remove();
      world.setPaused(paused);
    }).catch(onError);
  return {
    setPaused(value) { paused = value; world?.setPaused(value); },
    destroy() { closed = true; world?.destroy(); loading.remove(); },
    key(event) { world?.key(event); },
  };
}

