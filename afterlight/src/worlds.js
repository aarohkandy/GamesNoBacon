import { icon } from './ui.js';
import { stage } from './finale/stage.js';

// Load WebGL only at an interaction. Reading, flowchart replay, and the rest
// of the story still work if WebGL is unavailable or the GPU is reset.
const builders = {
  authority: async () => (await import('./authority/sign.js')).createSigning,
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
  let shown = false;
  // black first, then the view is built behind it: building one stops the page for a second or more, and no picture
  // may stand frozen while it does. Black stays until the view has drawn.
  const loading = document.createElement('div');
  loading.className = 'world-loading cover';
  loading.style.cssText = 'z-index:5;pointer-events:auto;transition:opacity .5s';
  loading.innerHTML = icon('lantern') + '<span class="eyebrow">Bellweather</span>';
  screen.append(loading);
  const painted = () => new Promise(done => { requestAnimationFrame(() => requestAnimationFrame(done)); setTimeout(done, 200); });
  const reveal = () => {
    if (closed) return;
    if (!screen.querySelector('.live-world.ready')) return void setTimeout(reveal, 100);
    shown = true;
    loading.style.opacity = '0';
    loading.style.pointerEvents = 'none';
    setTimeout(() => loading.remove(), 600);
  };
  const onError = error => {
    if (closed) return;
    loading.remove();
    options.fallback(error);
  };
  // the clock card comes up with the cover and goes when the view has drawn. It swallows keys and clicks, so it goes
  // at once if the game is paused (a paused view never draws) and never stays for ever
  const given = performance.now();
  queueMicrotask(() => {
    if (closed || paused) return;
    options.card?.(() => new Promise(done => {
      const look = () => shown || closed || paused || performance.now() - given > 90000 ? done() : setTimeout(look, 100);
      look();
    }))?.catch(error => console.warn('Afterlight clock card', error));
  });
  // a view that has not drawn in 20 s is done without: the story's own buttons take over (main.js fallback)
  setTimeout(() => {
    if (shown || closed || paused) return;
    closed = true;
    world?.destroy();
    loading.remove();
    options.fallback(new Error('Afterlight view not there after 20 s'));
  }, 20000);
  Promise.all([import('./immersive.js'),builders[options.kind](),painted()])
    .then(([{mountWorld},build]) => {
      if (closed) return;
      world = mountWorld(screen,build,{...options,onError});
      world.setPaused(paused);
      reveal();
    }).catch(onError);
  return {
    setPaused(value) { paused = value; world?.setPaused(value); },
    destroy() { closed = true; world?.destroy(); loading.remove(); },
    key(event) { if (shown) world?.key(event); }, // a key meant for the story must not choose in the dark
  };
}

