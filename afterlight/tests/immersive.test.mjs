import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from 'three';
import { mountWorld, nextRenderScale, releaseGraphics } from '../src/immersive.js';
import { createWater } from '../src/harbor/water.js';
import { bindRudder } from '../src/harbor/voyage.js';

test('economy resolution recovers at its 30 FPS limit and does not oscillate at 25 FPS', () => {
  for (const high of [false, true]) {
    let scale = 1;
    for (let i = 0; i < 8; i++) scale = nextRenderScale(scale, .062, high);
    assert.equal(scale, .62);
    assert.equal(nextRenderScale(scale, 1 / 25, high), scale);
    if (high) assert.equal(nextRenderScale(scale, 1 / 30, true), scale);
    for (let i = 0; i < 12; i++) scale = nextRenderScale(scale, 1 / (high ? 60 : 30), high);
    assert.equal(scale, 1);
  }
});

test('failed graphics cleanup reports each failure without skipping later releases', t => {
  const reported = [];
  t.mock.method(console, 'error', (_, error) => reported.push(error.message));
  const cleaned = [];
  releaseGraphics(
    () => { throw new Error('lost target'); },
    () => cleaned.push('scene'),
    () => { throw new Error('missing context'); },
    () => cleaned.push('canvas'),
  );
  assert.deepEqual(reported, ['lost target', 'missing context']);
  assert.deepEqual(cleaned, ['scene', 'canvas']);
});

test('initialization preserves the original WebGL error if removing its canvas also fails', t => {
  const previous = { document: globalThis.document, cancelAnimationFrame: globalThis.cancelAnimationFrame };
  t.after(() => {
    for (const [name, value] of Object.entries(previous)) {
      if (value === undefined) delete globalThis[name];
      else globalThis[name] = value;
    }
  });
  const cleanup = new Error('disconnected canvas');
  const log = t.mock.method(console, 'error', () => {});
  const root = { append() {}, remove() { throw cleanup; } };
  const canvas = { setAttribute() {}, getContext() { return null; } };
  globalThis.document = { createElement: name => name === 'canvas' ? canvas : root };
  globalThis.cancelAnimationFrame = () => {};
  assert.throws(() => mountWorld({ append() {} }, () => assert.fail('Unexpected world'), { kind: 'harbor' }),
    /WebGL 2 is unavailable/);
  assert.equal(log.mock.calls.length, 1);
  assert.equal(log.mock.calls[0].arguments[1], cleanup);
});

test('water reflects the advancing boat at reduced motion without advancing the waves', () => {
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(57, 1.78, .05, 520);
  camera.position.set(1, 3.6, 0);
  const poses = [];
  const main = {};
  let target = main;
  const renderer = {
    extensions: { has: () => false },
    xr: { enabled: true },
    shadowMap: { autoUpdate: true },
    state: { buffers: { depth: { setMask() {} } } },
    autoClear: true,
    getActiveCubeFace: () => 0,
    getActiveMipmapLevel: () => 0,
    getRenderTarget: () => target,
    setRenderTarget(next) { target = next; },
    render(world, mirror) {
      assert.equal(world, scene);
      assert.notEqual(target, main);
      assert.equal(renderer.xr.enabled, false);
      assert.equal(renderer.shadowMap.autoUpdate, false);
      poses.push(mirror.position.clone());
    },
  };
  const water = createWater(scene, { camera, renderer, quality: 'high', motion: false });
  const mesh = scene.getObjectByName('South channel · water');
  water.update(0, 0, 1, 3);
  camera.position.set(2, 3.6, -4);
  water.update(.016, -4, 2, 3);
  assert.equal(poses.length, 1, 'reflection refresh is rate limited');
  water.update(.05, -4, 2, 3);
  assert.equal(poses.length, 2);
  assert.deepEqual(poses[1].toArray(), [2, -3.6, -4]);
  assert.equal(mesh.material.uniforms.tideTime.value, 0);
  renderer.render = () => { throw new Error('lost device'); };
  assert.throws(() => water.update(.2, -4, 2, 3), /lost device/);
  assert.equal(renderer.xr.enabled, true);
  assert.equal(renderer.shadowMap.autoUpdate, true);
  assert.equal(mesh.visible, true);
  assert.equal(target, main);
  water.dispose();
  assert.equal(scene.children.length, 0);
});

test('focused rudders steer on held Space or Enter and release on keyup or blur', () => {
  for (const direction of [-1, 1]) {
    const button = Object.assign(new EventTarget(), {
      getAttribute: () => String(direction),
      setPointerCapture() {},
    });
    const pressed = [];
    bindRudder(button, (el, name, fn) => el.addEventListener(name, fn),
      value => pressed.push(value), () => pressed.push(0));
    const key = (name, value, repeat = false) => button.dispatchEvent(
      Object.assign(new Event(name, { cancelable: true }), { key: value, repeat }));
    assert.equal(key('keydown', 'Tab'), true);
    assert.equal(key('keydown', ' '), false);
    key('keydown', ' ', true);
    key('keyup', 'a');
    assert.deepEqual(pressed, [direction]);
    key('keyup', ' ');
    key('keydown', 'Enter');
    button.dispatchEvent(new Event('blur'));
    key('keyup', 'Enter');
    assert.deepEqual(pressed, [direction, 0, direction, 0]);
    button.dispatchEvent(new Event('pointerdown'));
    button.dispatchEvent(new Event('pointercancel'));
    assert.deepEqual(pressed.slice(-2), [direction, 0]);
  }
});
