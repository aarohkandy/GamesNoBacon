import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as T from 'three';
import { createSearchlight, LandingSweep, landingSignals, landingPoint } from '../src/finale/searchlight.js';
import { ferry } from '../src/story/ferry.js';

const dwell = (s, index) => {
  s.focus(index);
  for (let frame = 0; frame < 90; frame++) s.update(1 / 60);
};

test('the three beacons share the shoreline bearings and lead only to real ferry choices', () => {
  const scene = ferry.find(n => n.id === 'ferry-landings');
  assert.deepEqual(landingSignals.map(s => s.id), scene.choices.map(c => c.id));
  assert.deepEqual(landingSignals.map(s => s.bearing), [-38, 0, 38]);
  for (const site of landingSignals) {
    const point = landingPoint(site.bearing);
    assert.ok(Math.abs(Math.hypot(point.x, point.z) - 65) < 1e-7);
    assert.ok(Math.abs(point.y - 3.9) < 1e-7);
    assert.ok(Math.abs(Math.atan2(point.x, -point.z) * 180 / Math.PI - site.bearing) < 1e-7);
  }
});

test('a quick pass, interrupted hold, or deliberate pause does not log a call', () => {
  const sweep = new LandingSweep(false);
  sweep.focus(1);
  sweep.update(.25);
  assert.equal(sweep.heard.size, 0);
  assert.ok(sweep.progress > 0 && sweep.progress < 1);
  sweep.aim(-20, -5);
  sweep.update(.3);
  assert.equal(sweep.progress, 0);
  sweep.focus(1);
  sweep.update(.25);
  sweep.paused = true;
  sweep.update(20);
  sweep.focus(2);
  assert.equal(sweep.heard.size, 0);
  assert.equal(sweep.target, 0);
  sweep.paused = false;
  assert.equal(sweep.update(.35), 1);
  assert.equal(sweep.update(.35), -1);
  assert.deepEqual([...sweep.heard], [1]);
});

test('all three pleas are heard before committing, and changing aim cancels confirmation', () => {
  for (const motion of [false, true]) {
    for (const [i, site] of landingSignals.entries()) {
      const sweep = new LandingSweep(motion);
      for (const index of [2, 0, 1]) {
        assert.equal(sweep.confirm(), null);
        assert.equal(sweep.prepare(), false);
        dwell(sweep, index);
      }
      assert.equal(sweep.heard.size, 3);
      assert.equal(sweep.confirm(), null);
      assert.equal(sweep.prepare(), true);
      sweep.focus(0);
      assert.equal(sweep.pending, -1);
      assert.equal(sweep.confirm(), null);
      dwell(sweep, i);
      assert.equal(sweep.prepare(), true);
      sweep.cancel();
      assert.equal(sweep.confirm(), null);
      assert.equal(sweep.prepare(), true);
      sweep.paused = true;
      assert.equal(sweep.confirm(), null);
      sweep.paused = false;
      assert.equal(sweep.confirm(), site.id);
      assert.equal(sweep.confirm(), null);
      assert.equal(sweep.prepare(), false);
    }
  }
});

test('sweeps stay in the harbor, compensate for pointer error, and work at low frame rates', () => {
  const sweep = new LandingSweep(true);
  sweep.aim(180, 80);
  assert.ok(sweep.target < 53 && sweep.pitchTarget < 14);
  sweep.aim(-180, -80);
  assert.ok(sweep.target > -53 && sweep.pitchTarget > -16);
  sweep.aim(-34, -3, true);
  assert.equal(sweep.target, -38);
  for (let i = 0; i < 20; i++) sweep.update(.09);
  assert.equal(sweep.active, 0);
  sweep.adjacent(1);
  assert.equal(sweep.target, 0);
  sweep.adjacent(1);
  assert.equal(sweep.target, 38);
  for (let i = 0; i < 20; i++) sweep.update(.09);
  assert.deepEqual([...sweep.heard], [0, 2]);
  sweep.next();
  assert.equal(sweep.target, 0);
});

// Exercise the actual Three hierarchy and event wiring without a GL context.
// The sweep's two canvas textures only write to their 2D drawing surfaces.

function simulatedDeck(t) {
  class Element extends EventTarget {
    style = { setProperty() {} };
    classList = { add() {}, toggle() {}, remove() {} };
    fields = new Map();
    attrs = new Map();
    getContext() {
      return {
        save() {}, rotate() {}, restore() {}, fillRect() {}, fillText() {}, stroke() {},
        translate() {}, beginPath() {}, arc() {}, createRadialGradient: () => ({ addColorStop() {} }),
      };
    }
    append(element) { this.child = element; }
    remove() { this.removed = true; }
    setAttribute(key, value) { this.attrs.set(key, value); }
    querySelector(key) {
      if (!this.fields.has(key)) this.fields.set(key, new Element());
      return this.fields.get(key);
    }
    setPointerCapture() {}
    getBoundingClientRect() { return {left:0,top:0,width:1280,height:720}; }
    focus() {}
  }
  for (const [name,value] of Object.entries({ window:new EventTarget(), document:{ createElement: () => new Element() } })) {
    const prior = Object.getOwnPropertyDescriptor(globalThis,name);
    Object.defineProperty(globalThis,name,{ value, configurable:true });
    t.after(() => {
      if (prior) Object.defineProperty(globalThis,name,prior);
      else delete globalThis[name];
    });
  }
  const container = new Element();
  const scene = new T.Scene();
  const canvas = new Element();
  const camera = new T.PerspectiveCamera(54,16/9,.05,110);
  const sounds = [], landings = [];
  const light = createSearchlight(scene, {
    renderer:{domElement:canvas},camera,quality:'low',container,motion:true,
    sound:{cue:name=>sounds.push(name)},onChoice:id=>landings.push(id),
    choices:ferry.find(n=>n.id==='ferry-landings').choices,
  });
  let clock = 0;
  const step = (frames = 80) => {
    for (let i = 0; i < frames; i++) light.update(clock += .025, .025);
    scene.updateMatrixWorld();
  };
  const key = value => light.key({key:value,preventDefault() {}});
  const pointer = (type,x,y) => canvas.dispatchEvent(Object.assign(new Event(type),
    { pointerId:1, button:0, clientX:x, clientY:y }));
  return {container,scene,camera,sounds,landings,step,key,pointer,light};
}

test('lamp and camera converge on real receiver positions, with one bell per first encounter', t => {
  const {scene,camera,sounds,landings,step,key,light,container} = simulatedDeck(t);
  assert.equal(camera.fov,48);
  assert.ok(camera.far >= 250);
  const lightSource = scene.getObjectByProperty('type','SpotLight');
  assert.ok(lightSource);
  for (const [index, site] of landingSignals.entries()) {
    if (index === 2) { camera.aspect = .48; camera.updateProjectionMatrix(); }
    key(String(1+index));
    step();
    const target = lightSource.target.getWorldPosition(new T.Vector3());
    assert.ok(target.distanceTo(landingPoint(site.bearing)) < .001);
    const projected = target.project(camera);
    assert.ok(Math.abs(projected.x)<.02 && Math.abs(projected.y)<.5);
  }
  key('1'); step();
  assert.deepEqual(sounds.filter(s=>s==='bell'), ['bell','bell','bell']);
  key('Enter');
  assert.deepEqual(landings,[]);
  light.setPaused(true);
  key('Enter'); step();
  assert.deepEqual(landings,[]);
  light.setPaused(false);
  key('Enter');
  key('Enter');
  assert.deepEqual(landings,['baths']);
  light.dispose();
  light.dispose();
  assert.ok(container.child.removed);
  assert.equal(scene.children.length,0);
});

test('drag, tap and keyboard can be mixed without committing the wrong landing', t => {
  const {key,step,pointer,light,sounds,landings} = simulatedDeck(t);
  pointer('pointerdown',750,350);
  pointer('pointermove',465,348);
  pointer('pointerup',465,348);
  step();
  key('ArrowRight');step();
  key('3');step();
  assert.equal(sounds.filter(s=>s==='bell').length,3);
  key('Enter');
  pointer('pointerdown',20,15);
  pointer('pointerup',20,15);
  key('Enter');
  assert.deepEqual(landings,[]);
  key('ArrowLeft');step();
  key('Enter');key('Enter');
  assert.deepEqual(landings,['bridge']);
  light.dispose();
});

test('the pointer-only course workflow supports review and cancellation before departure', t => {
  const {container,step,light,landings} = simulatedDeck(t);
  const ui = container.child;
  const click = dataset => {
    // Delegate from a button nested under the UI, as the browser would.
    const event = new Event('click');
    Object.defineProperty(event, 'target', {value:{ closest:() => ({dataset}) }});
    ui.dispatchEvent(event);
  };
  const action = lightAction => click({lightAction});
  for (let i = 0; i < 3; i++) {
    action('next');
    step();
    assert.ok(ui.querySelector('p').textContent.includes(landingSignals[i].plea));
  }
  action('choose');
  step(1);
  assert.ok(ui.querySelector('h2').textContent.includes('Dock Nine'));
  action('cancel');
  action('confirm');
  assert.deepEqual(landings,[]);
  click({signal:'baths'});step();
  action('choose');
  click({flare:'bridge'});step();
  action('confirm');
  assert.deepEqual(landings,[]);
  action('choose');
  action('confirm');
  assert.deepEqual(landings,['bridge']);
  light.dispose();
});
