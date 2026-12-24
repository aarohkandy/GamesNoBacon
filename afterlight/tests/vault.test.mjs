import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as T from 'three';
import { createExploration } from '../src/vault/explore.js';

// No graphics context needed. Let Three.js build and project the real shelf
// meshes. Only the document, canvas drawing surface and keyboard are stubbed.
class Surface extends EventTarget {
  style = {};
  dataset = {};
  classList = { toggle() {}, add() {}, remove() {} };
  elements = new Map();
  querySelector(selector) {
    if (!this.elements.has(selector)) this.elements.set(selector, new Surface());
    return this.elements.get(selector);
  }
  querySelectorAll(selector) {
    return Array.from({ length: 4 }, (_, i) => {
      const child = this.querySelector(selector + i);
      child.dataset.select = i;
      return child;
    });
  }
  setAttribute(key,value) { this[key] = value; }
  append(child) { this.hud = child; }
  remove() { this.removed = true; }
  focus() {}
  getContext() {
    const gradient = { addColorStop() {} };
    return {
      createLinearGradient: () => gradient, createRadialGradient: () => gradient,
      getImageData: () => ({ data: new Uint8ClampedArray(4) }),
      scale() {}, fillRect() {}, strokeRect() {}, fillText() {}, save() {},
      rotate() {}, restore() {}, translate() {}, putImageData() {},
    };
  }
}

function fixture(t, motion, width = 1440, height = 810) {
  globalThis.document = { createElement: () => new Surface(), createElementNS: () => new Surface() };
  globalThis.window = new EventTarget();
  const container = Object.assign(new Surface(), { clientWidth: width, clientHeight: height });
  const camera = new T.PerspectiveCamera(54, width/height, .05, 110);
  const scene = new T.Scene();
  const choices = [];
  const game = createExploration(scene, {
    camera, container, motion, quality: motion ? 'high' : 'low',
    onChoice: choice => choices.push(choice), sound: { cue() {} },
  });
  t.after(() => {
    game.dispose();
    delete globalThis.document;
    delete globalThis.window;
  });
  function key(key, down = true) {
    const e = Object.assign(new Event(down ? 'keydown' : 'keyup', { cancelable: true }), { key });
    window.dispatchEvent(e);
    return e.defaultPrevented;
  }
  let time = 0;
  function tick(n = 32) {
    for (let frame = 0; frame < n; frame++) game.update(time += .083,.083);
  }
  return { game, camera, scene, key, choices, tick, hud: container.hud };
}

test('vault approach frames each piece of evidence and keeps it inside the case', t => {
  const { scene, key, tick, camera, hud } = fixture(t,true);
  const exhibits = scene.children[0].children;
  assert.equal(exhibits.length,3);
  for (const [i, exhibit] of exhibits.entries()) {
    const box = new T.Box3().setFromObject(exhibit);
    assert.ok(box.min.y>=.82 && box.max.y<1.95);
    for (const x of [box.min.x,box.max.x]) assert.ok(Math.abs(x)>=1.64 && Math.abs(x)<=2.37);
    for (const z of [box.min.z,box.max.z]) assert.ok(Math.abs(z-(1-i*7))<.72);
    key(String(i+1));
    tick();
    assert.equal(hud.dataset.mode,'inspect');
    const focus = box.getCenter(new T.Vector3()).project(camera);
    assert.ok(focus.x>-.6 && focus.x<-.2 && Math.abs(focus.y)<.15);
    const fov = camera.fov;
    key('z');
    tick();
    assert.ok(camera.fov<fov);
    assert.equal(key('Escape'),true);
    tick();
    assert.equal(hud.dataset.mode,'walk');
  }
});

test('vault walk respects walls, pause, empty exit and disposal', t => {
  const { key, game, tick, camera, scene, choices, hud } = fixture(t,true);
  key('w');
  tick(130);
  key('w',false);
  key('d');
  tick();
  assert.deepEqual([camera.position.x,camera.position.z],[1.35,-19]);
  game.setPaused(true);
  assert.equal(key('e'),false);
  tick();
  assert.equal(hud.dataset.mode,'walk');
  game.setPaused(false);
  key('e');
  tick();
  assert.equal(hud.dataset.mode,'exit');
  assert.deepEqual(choices,[]);
  key('e');
  key('e');
  assert.deepEqual(choices,['empty']);
  const map = scene.children[0].getObjectsByProperty('isMesh',true).find(mesh=>mesh.material.map).material.map;
  let disposals = 0;
  map.addEventListener('dispose',()=>disposals++);
  game.dispose();
  game.dispose();
  assert.equal(hud.removed,true);
  assert.equal(scene.children.length,0);
  assert.equal(key('1'),false);
  assert.equal(disposals,1);
});

for (const [i, choice] of ['living','rent','receipt'].entries()) {
  test('vault reduced motion can inspect, change and hand over ' + choice, t => {
    const { scene, camera, key, choices, hud } = fixture(t,false,390,844);
    key(String(i+1));
    assert.equal(hud.dataset.mode,'inspect');
    const item = scene.children[0].children[i];
    const focus = new T.Box3().setFromObject(item).getCenter(new T.Vector3()).project(camera);
    assert.ok(Math.abs(focus.x)<.1 && focus.y>.22 && focus.y<.6);
    key('Escape');
    key('4');
    assert.equal(hud.dataset.mode,'exit');
    // An unread document must open for inspection before it can be selected.
    key(String((i+1)%3+1));
    assert.equal(hud.dataset.mode,'inspect');
    key('e');
    assert.equal(hud.dataset.mode,'exit');
    key(String(i+1));
    assert.deepEqual(choices,[]);
    key('e');
    assert.deepEqual(choices,[choice]);
  });
}

test('at the office, 4 puts down what was picked up and moves the mark', t => {
  const { key, tick, choices, hud } = fixture(t,true);
  const marked = () => [0,1,2,3].filter(i =>
    hud.querySelector('[data-select]' + i)['aria-pressed'] === 'true');
  key('1');
  tick(40);
  key('e');              // take Teo's tag, and walk to the office
  tick(60);
  assert.equal(hud.dataset.mode,'exit');
  assert.match(hud.querySelector('.vault-panel').innerHTML,/data-select="0"[^>]*aria-pressed="true"/);
  key('4');
  assert.deepEqual(marked(),[3]);
  key('Escape');         // away and back again: still empty-handed
  tick(40);
  assert.equal(hud.querySelector('.vault-status h2').textContent.startsWith('Carrying'),false);
  key('4');
  tick(60);
  assert.match(hud.querySelector('.vault-panel').innerHTML,/data-select="3"[^>]*aria-pressed="true"/);
  key('e');
  assert.deepEqual(choices,['empty']);
});
