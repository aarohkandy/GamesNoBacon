import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import test from 'node:test';
import * as T from 'three';
import { createHall } from '../src/vault/hall.js';

function headlessAtlas(t) {
  const previous = globalThis.document;
  const context = {
    beginPath() {}, closePath() {}, save() {}, restore() {}, scale() {}, translate() {},
    moveTo() {}, lineTo() {}, arc() {}, fill() {}, stroke() {}, fillRect() {}, strokeRect() {}, fillText() {},
    createRadialGradient: () => ({ addColorStop() {} }),
    createLinearGradient: () => ({ addColorStop() {} }),
  };
  globalThis.document = { createElement: () => ({ getContext: () => context }) };
  t.after(() => {
    if (previous === undefined) delete globalThis.document;
    else globalThis.document = previous;
  });
  t.mock.method(T.TextureLoader.prototype, 'load', url => {
    assert.ok(existsSync(new URL(url)), 'Missing vault surface ' + url);
    return new T.Texture();
  });
}

test('vault keeps both paths and exhibit shelves clear within the render budget', t => {
  headlessAtlas(t);
  const camera = new T.PerspectiveCamera(61, 16 / 9, 0.05, 110);
  const renderer = { extensions: { has: name => name === 'EXT_color_buffer_float' } };
  const scene = new T.Scene();
  const previous = scene.fog = new T.Fog(0x101110, 3, 30);
  for (const quality of ['high', 'low']) {
    camera.position.set(0, 1.65, 6);
    const hall = createHall(scene, { camera, renderer, quality });
    scene.updateMatrixWorld();
    const solids = [];
    let lamps = 0, batches = 0;
    const reflect = scene.getObjectByName('Shallow water')?.getReflectionCamera(camera);
    assert.equal(!!reflect, quality === 'high');
    scene.traverseVisible(obj => {
      if (!obj.isMesh && !obj.isLineSegments && !obj.isPoints) return;
      batches += reflect?.layers.test(obj.layers) ? 2 : 1;
      if (obj.name === 'The borrowed lights' || obj.name === 'East and west stacks') lamps += obj.count;
      if (obj.isMesh && !obj.material.transparent) solids.push(obj);
    });
    assert.ok(lamps >= 2000, String(lamps));
    assert.ok(batches <= 130, String(batches));
    for (const x of [-2.1, 0, 2.1]) {
      const ray = new T.Raycaster(new T.Vector3(x, 1.65, 6), new T.Vector3(0, 0, -1), 0, 25);
      assert.equal(ray.intersectObjects(solids, false).length, 0, 'Aisle blocked at x=' + x);
    }
    for (const [side, z] of [[-1, 1], [1, -6], [-1, -13]]) {
      camera.position.set(side * 1.5, 1.65, z);
      hall.update(7 - z);
      for (const mesh of solids) if (mesh.isInstancedMesh) mesh.computeBoundingSphere();
      for (const [h, dz] of [[0.83, -0.68], [1.29, 0], [1.94, 0.68]]) {
        const ray = new T.Raycaster(new T.Vector3(side * 2, h, z + dz), new T.Vector3(side, 0, 0), 0, 1.15);
        assert.equal(ray.intersectObjects(solids, false).length, 0, 'Recess obstructed at z=' + z);
      }
      const down = new T.Raycaster(new T.Vector3(side * 2.78, 1.4, z), new T.Vector3(0, -1, 0), 0, 1);
      const [hit] = down.intersectObjects(solids, false);
      assert.ok(hit && Math.abs(hit.point.y - 0.82) < 0.001, 'Wrong shelf height at z=' + z);
    }
    hall.dispose();
    hall.dispose();
    assert.equal(scene.children.length, 0);
    assert.equal(scene.fog, previous);
  }
});
