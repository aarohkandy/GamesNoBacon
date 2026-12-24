// Three writes the number of lamps of each kind into every lit program's key, so a street with ten lamps and a cabin
// with six each built every material anew: 566 programs over five places on an M3, 227 with one count. Every set is
// made up to the same count with stand-ins that give no light. lamp-loop.js passes over dark ones, and nothing reads
// the shadow map of a dark lamp.
import * as T from 'three';

// The most any place shows: 16 points on the quay; 9 spots, 4 of them casting (the Quince casts 4, the wheelhouse
// has 7 of which 2 cast); a sun that casts on the heights beside one that does not; the baked sets' probe.
const WANT = {point:16, spot:9, spotCast:4, dir:2, dirCast:1, hemi:1, probe:1};
let told = false;

/** From here on every render of this scene counts the same lamps. ready.js calls scene.onBeforeRender for compile(). */
export function steady(scene) {
  if (scene.userData.steady) return;
  scene.userData.steady = true;
  const stand = (kind, make, casts) => Array.from({length:WANT[kind]}, () => {
    const light = make();
    light.userData.standIn = true;
    light.position.set(0, -500, 0); // under everything: its shadow map holds nothing
    if (casts) {
      light.castShadow = true;
      light.shadow.mapSize.set(4, 4);
      light.shadow.camera.near = .01;
      light.shadow.autoUpdate = false;
      light.shadow.needsUpdate = true; // once, so that there is a map to bind
    }
    if (light.target) { light.target.position.set(0, -501, 0); light.target.updateMatrixWorld(); }
    light.visible = false;
    scene.add(light);
    return light;
  });
  const spot = () => new T.SpotLight(0, 0, .02), sun = () => new T.DirectionalLight(0, 0);
  const spare = {point:stand('point', () => new T.PointLight(0, 0, .02)), spot:stand('spot', spot), spotCast:stand('spotCast', spot, true),
    dir:stand('dir', sun), dirCast:stand('dirCast', sun, true), hemi:stand('hemi', () => new T.HemisphereLight(0, 0, 0)),
    probe:stand('probe', () => new T.LightProbe())};
  scene.onBeforeRender = (...args) => {
    const camera = args[2];
    const have = {point:0, spot:0, spotCast:0, dir:0, dirCast:0, hemi:0, probe:0};
    scene.traverseVisible(light => {
      if (!light.isLight || light.userData.standIn || !light.layers.test(camera.layers)) return;
      const kind = light.isPointLight ? 'point' : light.isSpotLight ? 'spot' : light.isDirectionalLight ? 'dir'
        : light.isHemisphereLight ? 'hemi' : light.isLightProbe ? 'probe' : null;
      if (!kind) return;
      have[kind]++;
      if (light.castShadow && (kind === 'spot' || kind === 'dir')) have[kind + 'Cast']++;
      // a lamp turned right down casts nothing: its map is not drawn again until it comes up
      const {shadow} = light;
      if (light.castShadow && shadow.map) {
        if (light.intensity <= 0 && shadow.autoUpdate) { shadow.autoUpdate = false; light.userData.dozing = true; }
        else if (light.intensity > 0 && light.userData.dozing) { shadow.autoUpdate = true; light.userData.dozing = false; }
      }
    });
    const want = {...WANT};
    for (const kind of ['spot', 'dir']) {
      want[kind + 'Cast'] = Math.max(0, WANT[kind + 'Cast'] - have[kind + 'Cast']);
      want[kind] = WANT[kind] - want[kind + 'Cast'];
    }
    for (const [kind, lights] of Object.entries(spare)) {
      const n = (kind.endsWith('Cast') ? want[kind] : want[kind] - have[kind]);
      if (n < 0 && !told) { told = true; console.warn('Afterlight: more lamps than stand-ins.js counts on', kind, have[kind], scene.children[0]?.name); }
      lights.forEach((light, i) => { light.visible = i < n; light.layers.enableAll(); });
    }
  };
}
