import assert from 'node:assert/strict';
import { test } from 'node:test';

import * as T from 'three';

import { createTower } from '../src/finale/tower.js';

const CAMERA_TARGET = new T.Vector3(0, 1.18, 0);
const CLEAR_TO_Z = -1.58;

function createCamera() {
  const camera = new T.PerspectiveCamera(51, 16 / 9, 0.01, 100);
  camera.position.set(0, 1.46, 1.45);
  camera.lookAt(CAMERA_TARGET);
  camera.updateMatrixWorld(true);
  return camera;
}

function createHarness(quality, motion = true) {
  const scene = new T.Scene();
  const camera = createCamera();
  const loadedTextures = [];
  const originalLoad = T.TextureLoader.prototype.load;
  T.TextureLoader.prototype.load = function mockTextureLoad() {
    const texture = new T.Texture();
    loadedTextures.push(texture);
    return texture;
  };

  let tower;
  try {
    tower = createTower(scene, { camera, motion, quality, renderer: undefined });
  } finally {
    T.TextureLoader.prototype.load = originalLoad;
  }

  assert.equal(typeof tower?.update, 'function');
  assert.equal(typeof tower?.dispose, 'function');
  return { camera, loadedTextures, scene, tower };
}

function meshTriangleCount(mesh) {
  const geometry = mesh.geometry;
  if (!geometry || !mesh.isMesh) return 0;
  const available = geometry.index?.count ?? geometry.attributes.position?.count ?? 0;
  const requested = Number.isFinite(geometry.drawRange.count)
    ? Math.min(available, geometry.drawRange.count)
    : available;
  const instances = mesh.isInstancedMesh ? mesh.count : 1;
  return Math.floor(requested / 3) * instances;
}

function sceneCost(scene) {
  let draws = 0;
  let triangles = 0;
  scene.traverseVisible((object) => {
    if (object.isMesh) {
      triangles += meshTriangleCount(object);
      draws += Math.max(1, object.geometry?.groups?.length ?? 0);
    } else if (object.isLine || object.isPoints || object.isSprite) {
      draws += 1;
    }
  });
  return { draws, triangles };
}

function assertClearCameraRay(camera, scene) {
  scene.updateMatrixWorld(true);
  const direction = CAMERA_TARGET.clone().sub(camera.position).normalize();
  const distanceToClearPlane = (CLEAR_TO_Z - camera.position.z) / direction.z;
  assert.ok(distanceToClearPlane > 0);
  const raycaster = new T.Raycaster(camera.position, direction, 0.01, distanceToClearPlane);
  raycaster.camera = camera;
  const hits = raycaster.intersectObjects(scene.children, true).filter(({ object }) => object.isMesh);
  assert.deepEqual(
    hits.map(({ object }) => object.name || object.type),
    [],
    'the central camera ray must stay clear through the performance area',
  );
}

function materialTextures(material) {
  const textures = new Set();
  for (const value of Object.values(material)) {
    if (value?.isTexture) textures.add(value);
    if (value && typeof value === 'object' && value.value?.isTexture) textures.add(value.value);
  }
  return textures;
}

function trackDisposableResources(scene) {
  const geometries = new Set();
  const materials = new Set();
  const textures = new Set();
  const disposableLights = new Set();
  const disposedGeometries = new Set();
  const disposedMaterials = new Set();
  const disposedTextures = new Set();
  const disposedLights = new Set();

  scene.traverse((object) => {
    if (object.geometry) geometries.add(object.geometry);
    const objectMaterials = Array.isArray(object.material) ? object.material : [object.material];
    for (const material of objectMaterials) {
      if (!material?.isMaterial) continue;
      materials.add(material);
      for (const texture of materialTextures(material)) textures.add(texture);
    }
    if (object.isLight && typeof object.dispose === 'function') {
      disposableLights.add(object);
      const originalDispose = object.dispose.bind(object);
      object.dispose = () => {
        disposedLights.add(object);
        originalDispose();
      };
    }
  });

  for (const geometry of geometries) {
    geometry.addEventListener('dispose', () => disposedGeometries.add(geometry));
  }
  for (const material of materials) {
    material.addEventListener('dispose', () => disposedMaterials.add(material));
  }
  for (const texture of textures) {
    texture.addEventListener('dispose', () => disposedTextures.add(texture));
  }

  return {
    assertDisposed() {
      for (const geometry of geometries) assert.ok(disposedGeometries.has(geometry), 'geometry leaked');
      for (const material of materials) assert.ok(disposedMaterials.has(material), 'material leaked');
      for (const texture of textures) assert.ok(disposedTextures.has(texture), 'texture leaked');
      for (const light of disposableLights) assert.ok(disposedLights.has(light), 'light leaked');
    },
  };
}

for (const quality of ['high', 'low']) {
  test(`${quality} quality stays within the scene budget and preserves the camera sightline`, () => {
    const { camera, scene, tower } = createHarness(quality);
    try {
      const cost = sceneCost(scene);
      assert.ok(cost.triangles > 0, 'tower should contain rendered geometry');
      assert.ok(cost.triangles < 130_000, `${cost.triangles} triangles exceeds the 130k budget`);
      assert.ok(cost.draws > 0, 'tower should contain rendered objects');
      assert.ok(cost.draws < 65, `${cost.draws} draws exceeds the 65-draw budget`);
      assertClearCameraRay(camera, scene);
    } finally {
      tower.dispose();
    }
  });

  test(`${quality} quality updates safely and disposes every owned resource`, () => {
    const { scene, tower } = createHarness(quality);
    const resources = trackDisposableResources(scene);
    assert.doesNotThrow(() => {
      tower.update(1.25, 1 / 60);
      tower.update(1.25, 1 / 60);
    });
    assert.doesNotThrow(() => tower.dispose());
    resources.assertDisposed();
    assert.equal(scene.children.length, 0, 'dispose should remove every tower child from the scene');
    assert.doesNotThrow(() => tower.dispose(), 'dispose should be idempotent');
    assert.doesNotThrow(() => tower.update(2, 1 / 60), 'update after dispose should be harmless');
    assert.equal(scene.children.length, 0);
  });
}

test('motion rotates Harbor sweep when enabled', () => {
  const { scene, tower } = createHarness('high', true);
  try {
    const sweep = scene.getObjectByName('Harbor sweep');
    assert.ok(sweep, 'tower should name its animated Harbor sweep object');
    const before = sweep.quaternion.clone();
    tower.update(2.375, 1 / 60);
    assert.ok(1 - Math.abs(before.dot(sweep.quaternion)) > 1e-8, 'Harbor sweep did not rotate');
  } finally {
    tower.dispose();
  }
});

test('motion leaves Harbor sweep fixed when disabled', () => {
  const { scene, tower } = createHarness('low', false);
  try {
    const sweep = scene.getObjectByName('Harbor sweep');
    assert.ok(sweep, 'tower should name its Harbor sweep object');
    const before = sweep.quaternion.clone();
    tower.update(2.375, 1 / 60);
    assert.ok(before.angleTo(sweep.quaternion) < 1e-12, 'disabled motion changed Harbor sweep');
  } finally {
    tower.dispose();
  }
});
