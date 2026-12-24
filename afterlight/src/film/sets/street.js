// The three scanned street fronts (Poly Haven's modular facades, composed in Blender into
// assets/models/sets/fronts/fronts.glb): each 12 m long, its foot on y = 0, facing +z, x from 0 to 12.
import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const FILE = new URL('../../../assets/models/sets/fronts/fronts.glb', import.meta.url).href;
let loaded;

/** places: [[name 'frontA'|'frontB'|'frontC', [x, y, z] of the left end, turn]] */
export async function addFronts(kit, batch, places) {
  loaded ??= new GLTFLoader().loadAsync(FILE);
  const { scene } = await loaded;
  scene.updateMatrixWorld(true);
  kit.materials.paneLit ??= kit.basic('paneLit', { map: kit.own(pane()), color: new T.Color(1.5, 1.2, .9) });
  kit.materials.paneLit.userData.tile = 1.15;
  for (const [name, p, turn] of places) {
    const place = new T.Matrix4().makeRotationY(turn).setPosition(.../** @type {[number, number, number]} */ (p));
    scene.getObjectByName(name).traverse((/** @type {any} */ o) => {
      if (!o.isMesh) return;
      const matrix = place.clone().multiply(o.matrixWorld), m = o.material;
      if (m.name === 'glassLit') return batch.add('paneLit', o.geometry, { matrix });
      if (m.name === 'glassDark') return batch.add('glassDark', o.geometry, { matrix });
      m.vertexColors = true;
      m.userData.noShadow = !/trim|objects|doors|windows/.test(m.name);
      // wet northern brick, not fresh from the kiln
      if (!m.userData.toned) { m.color.setRGB(.55, .56, .6); m.userData.toned = true; }
      kit.own(m); kit.own(o.geometry);
      for (const v of Object.values(m)) if (v?.isTexture) kit.own(v);
      batch.add(m, o.geometry, { matrix, keepUV: true });
    });
  }
}

// a lamp-lit room behind glass: a curtain, a shelf shadow, warmer low down
function pane() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const glow = g.createRadialGradient(80, 90, 4, 64, 70, 100);
  glow.addColorStop(0, '#ffd9a0'); glow.addColorStop(.5, '#a9672e'); glow.addColorStop(1, '#2a170c');
  g.fillStyle = glow; g.fillRect(0, 0, 128, 128);
  g.fillStyle = 'rgba(30,14,6,.75)';
  for (let x = 0; x < 34; x += 7) g.fillRect(x, 0, 4, 128);
  g.fillRect(70, 58, 50, 4); g.fillRect(78, 40, 9, 18); g.fillRect(96, 46, 14, 12);
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  t.wrapS = t.wrapT = T.RepeatWrapping;
  return t;
}
