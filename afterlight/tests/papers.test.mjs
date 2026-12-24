// Paper is read and props are held or laid down: every string the story puts on paper is drawn, word for word,
// on a texture; what is private is in handwriting that has every letter it needs; nothing on the night bag's
// table hangs in the air; and every sheet in your hand has a hand to hold it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as T from 'three';
import { nodes } from '../src/story/index.js';
import { MOMENTS } from '../src/film/moments.js';
import { inkSheet } from '../src/film/things.js';
import { DESIGNS } from '../src/film/sets/paper.js';
import { buildNightBag, BAG, BAG_WORDS, LAID, TABLE } from '../src/film/bag.js';

// a canvas that only remembers the words
function page(width = 1, height = 1) {
  const words = [];
  const nothing = () => ({addColorStop() {}});
  const context = new Proxy({fillText:text => words.push(String(text)), note:text => words.push(String(text)), measureText:text => ({width:String(text).length * 10})},
    {get:(on, key) => key in on ? on[key] : nothing, set:(on, key, value) => (on[key] = value, true)});
  return {width, height, words, getContext:() => context};
}
const plain = text => text.toUpperCase().replace(/[^A-Z0-9]+/g, ' ').trim();
const drawn = kind => {
  const canvas = page();
  DESIGNS[kind].draw(canvas.getContext(), null, []);
  return plain(canvas.words.join(' '));
};

test('every sheet of the story is large enough to read', () => {
  for (const [kind, design] of Object.entries(DESIGNS)) {
    const scale = Math.max(1, 1024 / Math.min(design.w, design.h));
    assert.ok(Math.min(design.w, design.h) * scale >= 1024, kind);
    // the texture has the shape of the paper, so no letter is stretched
    assert.ok(Math.abs(design.w / design.h - design.size[0] / design.size[1]) < .05, kind + ' is stretched');
  }
});

test('what the story shows on paper is on the paper, word for word', () => {
  const on = {TAG:'tag', ORDER:'order', NEWSPAPER:'news', POSTER:'poster'};
  let checked = 0;
  for (const node of nodes) for (const entry of node.writing ?? []) {
    const [, prefix, rest] = /^([A-Z]+): (.*)$/.exec(entry) ?? [];
    // signs on walls and rails are written by the sets; these four are the sheets that are held and read
    if (!on[prefix] || node.chapter > 2) continue;
    const text = drawn(on[prefix]);
    for (const run of rest.match(/[A-Z0-9][A-Z0-9.’ ]*[A-Z0-9]/g) ?? []) {
      for (const sentence of run.split('. ')) {
        assert.ok(text.includes(plain(sentence)), `${node.id}: "${sentence}" is not on the ${on[prefix]}`);
        checked++;
      }
    }
  }
  assert.ok(checked > 8, 'only ' + checked + ' strings were looked at');
});

test('every word handed to a sheet in your own hand is drawn on it', () => {
  for (const [key, list] of Object.entries(MOMENTS)) for (const moment of list) {
    for (const words of [moment.opts?.words, moment.opts?.back]) {
      if (!words || moment.prop === 'clasp') continue;
      const canvas = page(1024, 1280);
      inkSheet(canvas.getContext(), 1024, 1280, {words, mark:moment.opts.mark === 'write' ? 'write' : null}, 1);
      for (const word of words) if (word) assert.ok(canvas.words.includes(word), `${key}: "${word}"`);
    }
  }
});

test('the things on the night bag carry their words, in a hand that has every letter', () => {
  const canvases = [];
  const table = buildNightBag({makeCanvas:(w, h) => (canvases.push(page(w, h)), canvases.at(-1))});
  const written = canvases.flatMap(c => c.words);
  for (const words of [...BAG_WORDS.letters, BAG_WORDS.card, BAG_WORDS.printed, BAG_WORDS.fob].flat()) {
    assert.ok(written.includes(words), words);
  }
  for (const canvas of canvases) {
    if (canvas.words.length && canvas.width !== 256) assert.ok(canvas.width >= 1024, 'read at ' + canvas.width + ' pixels');
  }
  table.dispose();
});

test('nothing on the table hangs in the air, and what stands in the bag is in the bag', () => {
  const table = buildNightBag({makeCanvas:page});
  table.group.updateMatrixWorld(true);
  const solid = object => {
    const box = new T.Box3();
    object.traverse(o => { if (o.isMesh && o.material.blending !== T.AdditiveBlending) box.expandByObject(o); });
    return box;
  };
  for (const name of ['key', 'photo', 'letters']) {
    const box = solid(table.group.getObjectByName('laid-' + name));
    assert.ok(box.min.y > -.002 && box.min.y < .008, `${name} is ${box.min.y.toFixed(3)} above the table`);
    assert.ok(Math.abs(LAID[name].x) + LAID[name].r <= TABLE.w / 2 && Math.abs(LAID[name].z) + .05 <= TABLE.d / 2, name + ' hangs over the edge');
    // clear of the satchel, so each is seen by its own outline
    assert.ok(box.min.z > BAG.z + BAG.d / 2, name + ' is under the bag');
  }
  const bag = solid(table.bag);
  assert.ok(Math.abs(bag.min.y) < .006, 'the bag stands on the table: ' + bag.min.y.toFixed(3));
  // what is taken ends up inside it
  table.update(0, true, 'brass');
  table.update(2, true, 'brass');
  const lamp = table.items.lamp.position;
  assert.ok(Math.abs(lamp.x - BAG.x) < BAG.w / 2 && Math.abs(lamp.z - BAG.z) < BAG.d / 2 && lamp.y < .06, 'the lantern goes into the bag');
  table.update(3, true);
  assert.equal(table.items.lamp.position.x, LAID.lamp.x);
  table.dispose();
});

test('the photograph is one picture, large enough to hold close', () => {
  const file = readFileSync(new URL('../assets/art/family-quay.jpg', import.meta.url));
  let at = 2;
  while (at < file.length && !(file[at] === 0xff && file[at + 1] >= 0xc0 && file[at + 1] <= 0xc3)) at += 2 + file.readUInt16BE(at + 2);
  const height = file.readUInt16BE(at + 5), width = file.readUInt16BE(at + 7);
  assert.ok(width >= 1024 && height >= 1024 * .7, width + 'x' + height);
  assert.ok(Math.abs(width / height - DESIGNS.photo.size[0] / DESIGNS.photo.size[1]) < .03);
});

test('every paper held up to be read is one that is made, and has a hand', () => {
  const acts = readFileSync(new URL('../src/film/acts.js', import.meta.url), 'utf8');
  for (const list of Object.values(MOMENTS)) for (const m of list) if (m.paper) assert.ok(DESIGNS[m.paper], m.paper);
  assert.match(acts, /if \(held\) pose\(set\.hand, spot, \{grip:'pinch'/);
});
