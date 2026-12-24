// The film's sets. createSet(name, { renderer, quality }) -> Promise of
// { group, background, fog, environment, envIntensity, exposure, anchors, walk, practicals,
//   update(t, dt, camera), dispose() }.
// The caller puts `group` in its scene, copies background/fog/environment (and envIntensity to
// scene.environmentIntensity), sets renderer.toneMappingExposure, enables renderer.shadowMap,
// and calls update() after moving the camera and before rendering (it draws the reflections).
import { createKit, bakeEnvironment } from './lib.js';
import { applyBake } from '../baked.js';

const sets = {
  quay: () => import('./quay.js'),
  lane: () => import('./lane.js'),
  kitchen: () => import('./kitchen.js'),
  stairs: () => import('./stairs.js'),
  deck: () => import('./deck.js'),
  wheelhouse: () => import('./wheelhouse.js'),
  memory: () => import('./memory.js'),
  sump: () => import('./sump.js'),
  office: () => import('./office.js'),
  vault: () => import('./office.js'),
  ward: () => import('./office.js'),
  heights: () => import('./heights.js'),
  tower: () => import('./tower.js'),
  market: () => import('./market.js'),
  bay: () => import('./bay.js'),
};

export async function createSet(name, { renderer, quality = 'medium', bake = true }) {
  const kit = createKit(renderer, quality);
  const { default: build } = await sets[name]();
  const set = await build(kit, name);
  await kit.ready();
  // Lamps breathe a little; each keeps its own rhythm.
  const flames = set.practicals.filter(x => x.light).map(x => ({ light: x.light, base: x.light.intensity }));
  let lamps = 1;
  set.light ??= skyLight(kit, set, on => { lamps = on; });
  set.water ??= () => {};
  // surge(metres, seconds): the water climbs while the shot runs
  let level = 0, climb = null;
  const place = set.water.bind(set);
  set.water = metres => { climb = null; level = metres ?? 0; place(level); };
  set.surge = (to, seconds = 6) => { climb = { from: level, to, seconds, at: null }; };
  set.flood ??= () => {};

  set.hide.forEach(o => { o.visible = false; });
  set.environment = await bakeEnvironment(kit, set.group, set.background, set.envAt);
  set.hide.forEach(o => { o.visible = true; });

  let frame = 0;
  set.update = (t, dt, camera) => {
    set.time.value = t;
    set.tick?.(t, dt, camera);
    if (climb) {
      climb.at ??= t;
      const k = Math.min(1, (t - climb.at) / climb.seconds);
      level = climb.from + (climb.to - climb.from) * k * k * (3 - 2 * k);
      place(level);
      if (k === 1) climb = null;
    }
    flames.forEach(({ light, base }, i) => {
      light.intensity = lamps * base * (1 + .035 * Math.sin(t * 9.3 + i * 2.1) + .02 * Math.sin(t * 23.7 + i));
    });
    let scene = set.group;
    while (scene.parent) scene = scene.parent;
    const count = set.mirrors.length;
    // One reflection pass per frame, taking turns. The first frame waits for shadow maps.
    const every = set.mirrorEvery ?? 1;
    if (count && scene !== set.group && frame > 0 && frame % every === 0) set.mirrors[frame / every % count].render(scene, camera, set.hide);
    frame++;
  };
  set.dispose = () => {
    set.group.removeFromParent();
    set.group.traverse(o => o.shadow?.dispose());
    kit.dispose();
  };
  // path-traced light, place by place (the table is in baked.js); kit/bake's export asks for the bare set
  if (bake) await applyBake(set, new URL('../../../assets/bake/' + name + '/', import.meta.url).href, renderer);
  return set;
}

// light('night'|'first'|'day') for sets without their own: the sky, fog and sky fill come up,
// and by day the lamps go out. Night is the set exactly as built.
const SKIES = {
  night: null,
  first: { air: 0x3d4a59, low: 0x8a96a4, high: 0x26344a, fill: 2, lamps: 1 },
  day: { air: 0x7d868c, low: 0xaab2b6, high: 0x5d6870, fill: 3.2, lamps: 0 },
};
function skyLight(kit, set, setLamps) {
  const fills = [], skies = [], halos = [], colors = [];
  set.group.traverse(o => {
    if (o.isHemisphereLight || o.isDirectionalLight) fills.push([o, o.intensity]);
    if (o.name === 'sky') skies.push(o.material.uniforms);
    if (o.isSprite) halos.push(o);
  });
  for (const c of [set.background, set.fog?.color]) if (c) colors.push([c, c.clone()]);
  for (const u of skies) for (const key of ['low', 'high']) u[key].night ??= u[key].value.clone();
  const glows = ['bulb', 'farLight', 'glassLit', 'lampGlow', 'stormGlass'].map(n => kit.materials[n]).filter(Boolean).map(m => [m.color, m.color.clone()]);
  set.group.traverse(o => { if (o.isSpotLight) glows.push([o.color, o.color.clone()]); });
  return mode => {
    const sky = SKIES[mode];
    for (const [c, was] of colors) sky ? c.set(sky.air) : c.copy(was);
    for (const u of skies) for (const key of ['low', 'high']) sky ? u[key].value.set(sky[key]) : u[key].value.copy(u[key].night);
    // a set lit only by its own lamps asks for a real sky by day (skyFloor): little to multiply there
    for (const [o, was] of fills) o.intensity = sky ? Math.max(was * sky.fill, set.skyFloor ? (mode === 'day' ? 2.6 : 1.4) : 0) : was;
    const on = sky?.lamps ?? 1;
    setLamps(on);
    halos.forEach(h => { h.visible = on > 0; });
    for (const [c, was] of glows) c.copy(was).multiplyScalar(on ? 1 : .12);
  };
}
