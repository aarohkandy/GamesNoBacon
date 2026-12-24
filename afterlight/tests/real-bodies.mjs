// Loads the film's own actors (film/cast.js) on the real skeletons in node. Import this, then `await actors()`.
import { registerHooks } from 'node:module';

const root = new URL('../', import.meta.url);
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === 'three') return next(new URL('node_modules/three/build/three.module.js', root).href, context);
    if (specifier.startsWith('three/addons/')) return next(new URL('node_modules/three/examples/jsm/' + specifier.slice(13), root).href, context);
    if (specifier.endsWith('kit/people/people.js')) return next(new URL('tests/real-people.mjs', root).href, context);
    return next(specifier, context);
  },
});

export const actors = () => import('../src/film/cast.js');
