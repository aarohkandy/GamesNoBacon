import assert from 'node:assert/strict';
import { test } from 'node:test';

import * as T from 'three';

import { createPen } from '../src/authority/pen.js';

const TOLERANCE = .001;

function verticesRelativeTo(root, subtree) {
  root.updateWorldMatrix(true, true);
  const inverseRoot = root.matrixWorld.clone().invert();
  const vertices = [];

  subtree.traverse(object => {
    const position = object.geometry?.attributes?.position;
    if (!position) return;
    const objectToRoot = inverseRoot.clone().multiply(object.matrixWorld);
    const instanceCount = object.isInstancedMesh ? object.count : 1;
    for (let instance = 0; instance < instanceCount; instance++) {
      const transform = objectToRoot.clone();
      if (object.isInstancedMesh) {
        const instanceMatrix = new T.Matrix4();
        object.getMatrixAt(instance, instanceMatrix);
        transform.multiply(instanceMatrix);
      }
      for (let index = 0; index < position.count; index++) {
        vertices.push(new T.Vector3().fromBufferAttribute(position, index).applyMatrix4(transform));
      }
    }
  });
  return vertices;
}

function boundsOf(vertices) {
  assert.ok(vertices.length > 0, 'expected rendered geometry');
  const bounds = {
    maxX: -Infinity, maxY: -Infinity, maxZ: -Infinity,
    minX: Infinity, minY: Infinity, minZ: Infinity,
  };
  for (const vertex of vertices) {
    bounds.minX = Math.min(bounds.minX, vertex.x);
    bounds.maxX = Math.max(bounds.maxX, vertex.x);
    bounds.minY = Math.min(bounds.minY, vertex.y);
    bounds.maxY = Math.max(bounds.maxY, vertex.y);
    bounds.minZ = Math.min(bounds.minZ, vertex.z);
    bounds.maxZ = Math.max(bounds.maxZ, vertex.z);
  }
  return bounds;
}

function materialsIn(root) {
  const materials = new Set();
  root.traverse(object => {
    const list = Array.isArray(object.material) ? object.material : [object.material];
    for (const material of list) if (material?.isMaterial) materials.add(material);
  });
  return materials;
}

function texturesIn(materials) {
  const textures = new Set();
  for (const material of materials) {
    for (const value of Object.values(material)) if (value?.isTexture) textures.add(value);
    for (const uniform of Object.values(material.uniforms ?? {})) {
      if (uniform?.value?.isTexture) textures.add(uniform.value);
    }
  }
  return textures;
}

function pixelChannels(texture, x, y) {
  const { data, height, width } = texture.image;
  const channels = data.length / (width * height);
  const offset = (Math.min(height - 1, y) * width + Math.min(width - 1, x)) * channels;
  return Array.from(data.slice(offset, offset + channels));
}

function assertFeathered(texture) {
  const { data, height, width } = texture.image ?? {};
  assert.ok(data?.length && width > 2 && height > 2, 'shadow map should contain procedural pixel data');
  const center = pixelChannels(texture, Math.floor(width / 2), Math.floor(height / 2));
  const edges = [
    pixelChannels(texture, 0, 0),
    pixelChannels(texture, width - 1, 0),
    pixelChannels(texture, 0, height - 1),
    pixelChannels(texture, width - 1, height - 1),
    pixelChannels(texture, Math.floor(width / 2), 0),
    pixelChannels(texture, 0, Math.floor(height / 2)),
  ];
  const strongestFade = center.reduce((strongest, value, channel) => {
    const edgePeak = Math.max(...edges.map(pixel => pixel[channel] ?? 0));
    return Math.max(strongest, value - edgePeak);
  }, 0);
  assert.ok(strongestFade > 4, 'shadow texture should fade toward every sampled edge');
}

function trackResources(...roots) {
  const geometries = new Set();
  const materials = new Set();
  const disposedGeometries = new Set();
  const disposedMaterials = new Set();
  const disposedTextures = new Set();
  for (const root of roots) {
    root.traverse(object => {
      if (object.geometry?.isBufferGeometry) geometries.add(object.geometry);
    });
    for (const material of materialsIn(root)) materials.add(material);
  }
  const textures = texturesIn(materials);
  for (const geometry of geometries) {
    geometry.addEventListener('dispose', () => disposedGeometries.add(geometry));
  }
  for (const material of materials) {
    material.addEventListener('dispose', () => disposedMaterials.add(material));
  }
  for (const texture of textures) {
    texture.addEventListener('dispose', () => disposedTextures.add(texture));
  }
  return () => {
    for (const geometry of geometries) assert.ok(disposedGeometries.has(geometry), 'geometry leaked');
    for (const material of materials) assert.ok(disposedMaterials.has(material), 'material leaked');
    for (const texture of textures) assert.ok(disposedTextures.has(texture), 'texture leaked');
  };
}

test('pen geometry has an exact tip-origin envelope along +x', () => {
  const group = new T.Group();
  const pen = createPen(group, {});
  try {
    assert.ok(pen.model?.isGroup);
    assert.ok(pen.shadow?.isGroup);
    assert.equal(pen.model.parent, group);
    assert.equal(pen.shadow.parent, group);
    assert.equal(group.children.length, 2);
    assert.ok(group.children.includes(pen.model) && group.children.includes(pen.shadow));

    const vertices = verticesRelativeTo(pen.model, pen.model);
    const bounds = boundsOf(vertices);
    assert.ok(Math.abs(bounds.minX) <= TOLERANCE, `tip begins at x=${bounds.minX}`);
    assert.ok(Math.abs(bounds.maxX - 2.38) <= TOLERANCE, `pen ends at x=${bounds.maxX}`);
    assert.ok(Math.abs((bounds.minY + bounds.maxY) / 2) <= TOLERANCE, 'Y axis is off-center');
    assert.ok(Math.abs((bounds.minZ + bounds.maxZ) / 2) <= TOLERANCE, 'Z axis is off-center');
    const radius = Math.max(...vertices.map(vertex => Math.hypot(vertex.y, vertex.z)));
    assert.ok(Math.abs(radius - .079) <= TOLERANCE, `maximum radius is ${radius}`);
  } finally {
    pen.dispose();
  }
});

test('shadow is a separate feathered contact plane aligned with the footprint', () => {
  const group = new T.Group();
  const pen = createPen(group, {});
  try {
    const modelBounds = boundsOf(verticesRelativeTo(group, pen.model));
    const shadowBounds = boundsOf(verticesRelativeTo(group, pen.shadow));
    assert.ok(shadowBounds.maxY - shadowBounds.minY <= TOLERANCE, 'contact shadow must be flat');
    assert.ok(Math.abs((shadowBounds.minY + shadowBounds.maxY) / 2 - .003) <= TOLERANCE);
    assert.ok(Math.abs((shadowBounds.minX + shadowBounds.maxX) / 2 - (modelBounds.minX + modelBounds.maxX) / 2) <= .02);
    assert.ok(shadowBounds.minX <= modelBounds.minX + .05);
    assert.ok(shadowBounds.maxX >= modelBounds.maxX - .05);
    assert.ok(shadowBounds.maxZ - shadowBounds.minZ >= .1, 'shadow should cover the pen width');

    const shadowMaterials = materialsIn(pen.shadow);
    assert.ok([...shadowMaterials].some(material => material.transparent && material.depthWrite === false));
    const maps = [...texturesIn(shadowMaterials)].filter(texture => texture.isDataTexture);
    assert.ok(maps.length > 0, 'shadow should use a procedural DataTexture');
    assertFeathered(maps[0]);

    const modelStart = pen.model.getWorldPosition(new T.Vector3());
    const shadowStart = pen.shadow.getWorldPosition(new T.Vector3());
    pen.model.position.x += .4;
    group.updateMatrixWorld(true);
    assert.ok(pen.shadow.getWorldPosition(new T.Vector3()).distanceTo(shadowStart) < 1e-12);
    const movedModel = pen.model.getWorldPosition(new T.Vector3());
    pen.shadow.position.z += .3;
    group.updateMatrixWorld(true);
    assert.ok(pen.model.getWorldPosition(new T.Vector3()).distanceTo(movedModel) < 1e-12);
    assert.ok(movedModel.distanceTo(modelStart) > .39);
  } finally {
    pen.dispose();
  }
});

test('dispose removes both siblings and releases owned resources', () => {
  const group = new T.Group();
  const pen = createPen(group, {});
  const assertDisposed = trackResources(pen.model, pen.shadow);
  pen.dispose();
  assert.equal(pen.model.parent, null);
  assert.equal(pen.shadow.parent, null);
  assert.equal(group.children.length, 0);
  assertDisposed();
  assert.doesNotThrow(() => pen.dispose(), 'dispose should be safe to repeat');
});
