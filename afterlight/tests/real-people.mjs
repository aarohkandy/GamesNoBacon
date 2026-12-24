// The shared cast's real skeletons and captured clips in node, with no renderer: tests can then measure where
// the hands, hips and feet really are. Stands in for kit/people/people.js when registered (real-bodies.mjs).
import { readFileSync } from 'node:fs';
import * as T from 'three';
import { createActing, install } from '../../kit/people/acting.js';

const base = new URL('../../kit/people/assets/', import.meta.url);
const read = name => readFileSync(new URL(name, base));
const exact = buffer => buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength);
install(JSON.parse(read('clips/clips.json')), { f:exact(read('clips/f.bin')), m:exact(read('clips/m.bin')) });
const cast = JSON.parse(read('cast.json')).people;

const trees = new Map();
/** The node tree of a .glb: names and rest transforms, which is all the skeleton needs. */
function tree(key) {
  if (!trees.has(key)) {
    const file = read(`people/${key}.glb`), length = file.readUInt32LE(12);
    trees.set(key, JSON.parse(file.subarray(20, 20 + length).toString()));
  }
  const gltf = trees.get(key), bones = {};
  const make = i => {
    const node = gltf.nodes[i], bone = new T.Bone();
    bone.name = node.name ?? '';
    if (node.translation) bone.position.fromArray(node.translation);
    if (node.rotation) bone.quaternion.fromArray(node.rotation);
    if (node.scale) bone.scale.fromArray(node.scale);
    if (node.name?.startsWith('Bip01')) bones[node.name] = bone;
    for (const child of node.children ?? []) bone.add(make(child));
    return bone;
  };
  const model = new T.Group();
  for (const i of gltf.scenes[0].nodes) model.add(make(i));
  return { model, bones };
}

export const setWet = () => {};
export const preload = async () => {};
const forwarded = ['play', 'act', 'stop', 'feel', 'look', 'say', 'reach', 'hold', 'walkTo', 'face', 'joint'];

export function createPerson(name, { lod = 'near' } = {}) {
  const spec = cast[name], { model, bones } = tree(`${name}_${lod}`);
  const root = new T.Group();
  root.name = name;
  root.add(model);
  if (spec.height) model.scale.multiplyScalar(spec.height);
  root.updateMatrixWorld(true);
  const person = { name, lod, spec, root, model, bones, morphs:[], meshes:[] };
  const acting = createActing(person);
  for (const key of forwarded) person[key] = (...args) => acting[key]?.(...args);
  person.update = (dt, camera) => acting.update(dt, camera);
  person.dispose = () => {};
  return person;
}
