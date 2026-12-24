// Builds every film set, headless. A batch.add('name') with no material of that name in the set's own kit
// throws while the set is built, and the game then quietly plays the scene in another room (film.js borrow):
// nobody notices unless something here fails. Textures, models and people are stand-ins; the set code is real.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { register } from 'node:module';
import test from 'node:test';

const stub = source => 'data:text/javascript,' + encodeURIComponent(source);
const three = import.meta.resolve('three');
// anything a set asks of a person or a hand, answered
const person = stub(`
  import * as T from ${JSON.stringify(three)};
  const make = () => {
    const root = new T.Group(), at = v => v?.set?.(0, 1.6, 0) ?? new T.Vector3(0, 1.6, 0);
    const any = o => new Proxy(o, { get: (t, k) => k in t ? t[k] : k === 'then' ? undefined : () => {} });
    const bones = new Proxy({}, { get: (t, k) => t[k] ??= root.add(new T.Object3D()).children.at(-1) });
    return any({ root, bones, morphs: [], person: any({ meshes: [], bones, root }), head: at, hand: at, hands: [], meshes: [] });
  };
  export const createActor = async () => make();
  export const createHand = async () => make();
  export const gloveGeometry = async () => new T.BoxGeometry(.08, .18, .03);
  export const grip = () => {};
  export const preload = async () => {};
  export const setRenderer = () => {};
  export const createPerson = () => make();
`);
register(stub(`export async function resolve(spec, context, next) {
  if (/(^|\\/)(cast|hand)\\.js$|kit\\/people\\/people\\.js$/.test(spec) && /\\/src\\//.test(context.parentURL ?? '')) return { url: ${JSON.stringify(person)}, shortCircuit: true };
  // kit/people/ has no node_modules of its own
  if (/^three($|\\/)/.test(spec)) return next(spec, { ...context, parentURL: ${JSON.stringify(import.meta.url)} });
  return next(spec, context);
}`));

// a canvas that takes any drawing call
const paint = new Proxy(function () {}, {
  get: (_, k) => k === 'data' ? new Uint8ClampedArray(4 * 2048 * 2048) : k === 'width' || k === 'height' ? 10 : k === Symbol.toPrimitive ? () => 0 : paint,
  apply: () => paint, set: () => true,
});
const canvas = () => ({ width: 4, height: 4, style: {}, getContext: () => paint, toDataURL: () => '' });
globalThis.document ??= { createElement: canvas, createElementNS: canvas, fonts: { load: async () => [], ready: Promise.resolve() } };
globalThis.self ??= globalThis;

const T = await import('three');
const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
T.TextureLoader.prototype.load = function (url, loaded) {
  const texture = new T.Texture({ width: 4, height: 4 });
  queueMicrotask(() => loaded?.(texture));
  return texture;
};
GLTFLoader.prototype.loadAsync = async () => {
  const scene = new T.Group();
  scene.add(new T.Mesh(new T.BoxGeometry(.3, .3, .3), new T.MeshStandardMaterial()));
  scene.getObjectByName = () => scene;
  return { scene, animations: [] };
};

const sets = [...readFileSync(new URL('../src/film/sets/index.js', import.meta.url), 'utf8')
  .matchAll(/(\w+): \(\) => import\('\.\/([\w-]+)\.js'\)/g)].map(m => [m[1], m[2]]);

test('the index names the sets', () => assert.ok(sets.length >= 14, String(sets.length)));

const { createKit } = await import('../src/film/sets/lib.js');
for (const [name, file] of sets) {
  test(`set ${name} builds with its own materials`, async () => {
    const real = { capabilities: { getMaxAnisotropy: () => 8, isWebGL2: true }, getContext: () => paint, extensions: { has: () => false, get: () => null } };
    const renderer = new Proxy(real, { get: (t, k) => k in t ? t[k] : () => paint });
    const kit = createKit(renderer, 'medium');
    const asked = new Set();
    Object.setPrototypeOf(kit.materials, new Proxy({}, { get: (_, k) => { if (typeof k === 'string') asked.add(k); return undefined; } }));
    const { default: build } = await import(`../src/film/sets/${file}.js`);
    try {
      const set = await build(kit, name);
      assert.ok(set.group, 'no group');
    } catch (error) {
      const missing = [...asked].filter(k => !Object.hasOwn(kit.materials, k));
      assert.fail(`${name}: ${error.message}\nasked for and never made: ${missing.join(', ')}\n${error.stack?.split('\n').slice(1, 5).join('\n')}`);
    }
  });
}
