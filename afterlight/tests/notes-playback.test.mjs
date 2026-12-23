import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Game } from '../src/engine.js';
import { mountNotes } from '../src/notes.js';
import { nodes as story, chapters } from '../src/story/index.js';

// The first scene with two voices in a fixed order, so the ledger's buttons can
// be told apart whatever the script says there.
const nodes = [{...story[0], choices: story[0].choices, lines: [
  ['', 'A quiet room.'], ['Sil', 'You took your time.'], ['', 'She sets it down.'], ['Mara', 'I came.'],
]}, ...story.slice(1)];

// Mount the real ledger with just enough DOM for its tabs, lines and buttons.
class Item extends EventTarget {
  children = [];
  style = {};
  append(child) { this.children.push(child); }
  prepend(child) { this.children.unshift(child); }
  replaceChildren() { this.children = []; }
  setAttribute(key,value) { this[key] = value; }
  focus() {}
  remove() { this.removed = true; }
  click() { this.dispatchEvent(new Event('click')); }
  find(name) {
    return [ ...(this.className === 'an-' + name ? [this] : []), ...this.children.flatMap(c => c.find(name)) ];
  }
}

function transcript(t, replay, line = 3) {
  globalThis.document = {createElement: () => new Item()};
  globalThis.HTMLElement = Item;
  t.after(() => {
    delete globalThis.document;
    delete globalThis.HTMLElement;
  });
  const game = new Game(nodes);
  while (game.line < line) game.advance();
  const root = new Item();
  const close = mountNotes(root,{game,nodes,chapters,replay,onClose:()=>close()});
  root.find('section')[2].click();
  return {root,close,buttons: root.find('replay')};
}

test('the ledger only offers playback for recorded dialogue already in the transcript', t => {
  const checked = [];
  const replay = {has(who,text) { checked.push([who,text]); return who === 'Sil'; }};
  const {root,buttons,close} = transcript(t,replay,1);
  const sil = nodes[0].lines[1].slice(0,2);
  assert.deepEqual(checked,[sil]);
  assert.equal(buttons.length,1);
  assert.match(buttons[0]['aria-label'],/Sil/);
  assert.equal(buttons[0]['aria-pressed'],'false');
  assert.ok(buttons[0]['aria-describedby']);
  assert.equal(root.find('words')[1].id,buttons[0]['aria-describedby']);
  close();
  assert.equal(transcript(t,replay).buttons.length,1);
  assert.equal(transcript(t,undefined).buttons.length,0);
});

test('a synchronous completion or a jump within the transcript clears the pressed button', t => {
  let stops = 0;
  const replay = {
    has: () => true,
    play(who,text,finish) { if (who === 'Sil') finish(); },
    stop() { stops++; },
  };
  const {root,buttons:[sil,mara],close} = transcript(t,replay);
  sil.click();
  assert.equal(sil['aria-pressed'],'false');
  for (const target of ['chapter','latest']) {
    mara.click();
    root.find(target)[0].click();
    assert.equal(mara['aria-pressed'],'false');
  }
  assert.equal(stops,2);
  close();
});

test('switching speakers, clicking again, finishing and leaving the transcript release the right line', t => {
  const calls = [], ends = [];
  const replay = {
    has: () => true,
    play(who,text,finish) { calls.push([who,text]); ends.push(finish); },
    stop() { calls.push('stop'); },
  };
  const {root,buttons:[sil,mara],close} = transcript(t,replay);
  sil.click();
  assert.equal(sil['aria-pressed'],'true');
  mara.click();
  assert.deepEqual(calls,[nodes[0].lines[1].slice(0,2),'stop',nodes[0].lines[3].slice(0,2)]);
  assert.equal(sil['aria-pressed'],'false');
  assert.equal(mara['aria-pressed'],'true');
  mara.click();
  assert.equal(calls.at(-1),'stop');
  assert.equal(mara['aria-pressed'],'false');
  mara.click();
  ends[0]();
  ends[1]();
  assert.equal(mara['aria-pressed'],'true','a stale callback stopped the new take');
  ends[2]();
  assert.equal(mara['aria-pressed'],'false');
  sil.click();
  root.find('section')[0].click();
  assert.equal(sil['aria-pressed'],'false');
  assert.equal(calls.at(-1),'stop');
  root.find('section')[2].click();
  const [next] = root.find('replay');
  next.click();
  ends[3]();
  assert.equal(next['aria-pressed'],'true');
  close();
  assert.equal(calls.at(-1),'stop');
  assert.equal(next['aria-pressed'],'false');
  ends[4]();
});
