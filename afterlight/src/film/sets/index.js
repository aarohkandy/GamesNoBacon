// The film's sets. createSet(name, { renderer, quality }) -> Promise of
// { group, background, fog, environment, envIntensity, exposure, anchors, walk, practicals,
//   update(t, dt, camera), dispose() }.
// The caller puts `group` in its scene, copies background/fog/environment (and envIntensity to
// scene.environmentIntensity), sets renderer.toneMappingExposure, enables renderer.shadowMap,
// and calls update() after moving the camera and before rendering (it draws the reflections).
import { createKit, bakeEnvironment } from './lib.js';

const sets = {
  quay: () => import('./quay.js'),
  deck: () => import('./deck.js'),
  wheelhouse: () => import('./wheelhouse.js'),
  memory: () => import('./memory.js'),
  sump: () => import('./sump.js'),
  office: () => import('./office.js'),
  vault: () => import('./office.js'),
  ward: () => import('./office.js'),
  heights: () => import('./heights.js'),
  tower: () => import('./tower.js'),
};

export async function createSet(name, { renderer, quality = 'medium' }) {
  const kit = createKit(renderer, quality);
  const { default: build } = await sets[name]();
  const set = await build(kit, name);
  await kit.ready();
  // Lamps breathe a little; each keeps its own rhythm.
  const flames = set.practicals.filter(x => x.light).map(x => ({ light: x.light, base: x.light.intensity }));

  set.hide.forEach(o => { o.visible = false; });
  set.environment = bakeEnvironment(kit, set.group, set.background, set.envAt);
  set.hide.forEach(o => { o.visible = true; });

  let frame = 0;
  set.update = (t, dt, camera) => {
    set.time.value = t;
    set.tick?.(t, dt, camera);
    flames.forEach(({ light, base }, i) => {
      light.intensity = base * (1 + .035 * Math.sin(t * 9.3 + i * 2.1) + .02 * Math.sin(t * 23.7 + i));
    });
    let scene = set.group;
    while (scene.parent) scene = scene.parent;
    const count = set.mirrors.length;
    // One reflection pass per frame, taking turns. The first frame waits for shadow maps.
    if (count && scene !== set.group && frame > 0) set.mirrors[frame % count].render(scene, camera, set.hide);
    frame++;
  };
  set.dispose = () => {
    set.group.removeFromParent();
    set.group.traverse(o => o.shadow?.dispose());
    kit.dispose();
  };
  return set;
}
