// The walk through the vault: the same aisle the clerk's desk stands before (film/sets/vault.js),
// with three shelf recesses left open for explore.js and the clerk's white lamp at the far end.
import * as T from 'three';
import { createAisle, AISLE_FOG } from '../film/sets/vault.js';
import { createExploration } from './explore.js';

const NICHES = [{ side: -1, z: 1 }, { side: 1, z: -6 }, { side: -1, z: -13 }];

function createVaultHall(scene, motion) {
  const owned = new Set();
  const own = x => (owned.add(x), x);
  const time = { value: 0 };
  const aisle = createAisle({ x: 0, z0: 8.6, z1: -21, time, own, niches: NICHES,
    // both ends are filed as well: turn round and the flames are still there
    walls: [{ axis: 'x', at: 8.6, n: -1, from: -1.8, to: 1.8 }, { axis: 'x', at: -21.6, n: 1, from: -1.8, to: 1.8 }] });
  const root = aisle.group;
  const box = (material, w, h, d, x, y, z) => {
    const mesh = new T.Mesh(own(new T.BoxGeometry(w, h, d)), material);
    mesh.position.set(x, y, z);
    root.add(mesh);
  };
  const wood = own(new T.MeshStandardMaterial({ color: 0x2c1a10, roughness: .55 }));
  const dark = own(new T.MeshStandardMaterial({ color: 0x120c08, roughness: .8 }));
  const lights = [];
  const light = (color, power, reach, x, y, z) => {
    const lamp = new T.PointLight(color, power, reach, 2);
    lamp.position.set(x, y, z);
    root.add(lamp);
    lights.push([lamp, power]);
  };
  for (const { side, z } of NICHES) {
    box(wood, .5, .05, 1.3, side * 2.04, .795, z);
    box(dark, .04, 1.4, 1.3, side * 2.32, 1.5, z);
    light(0xffc27a, 1.6, 2.2, side * 1.55, 1.9, z);
  }
  // two lamps stand in for the glow of all the others, as in the film set
  light(0xffa14a, 8, 9, 0, 2.2, -2.5);
  light(0xffa14a, 8, 9, 0, 2.2, -10.5);
  root.add(new T.HemisphereLight(0x8a8690, 0x3c2e24, .1));
  const before = { fog: scene.fog, background: scene.background };
  const fog = new T.FogExp2(AISLE_FOG, .05);
  scene.fog = fog;
  scene.background = new T.Color(AISLE_FOG);
  scene.add(root);
  let disposed = false;
  return {
    update(t) {
      time.value = motion ? t : 0;
      lights.forEach(([lamp, power], i) => {
        lamp.intensity = power * (1 + .035 * Math.sin(time.value * 9.3 + i * 2.1) + .02 * Math.sin(time.value * 23.7 + i));
      });
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      root.removeFromParent();
      if (scene.fog === fog) Object.assign(scene, before);
      owned.forEach(x => x.dispose?.());
    },
  };
}

export function createVisit(scene, options) {
  const visit = createExploration(scene, options);
  const hall = createVaultHall(scene, options.motion);
  return {
    update(time, dt) {
      visit.update(time, dt);
      hall.update(time);
    },
    setPaused(value) { visit.setPaused(value); },
    dispose() { visit.dispose(); hall.dispose(); },
  };
}
