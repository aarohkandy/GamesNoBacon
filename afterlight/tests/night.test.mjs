import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { Game, base } from '../src/engine.js';
import { dialogueId } from '../src/dialogue-id.js';
import { PIECES, due, key } from '../src/night/index.js';
import { LINES } from '../src/night/lines.js';
import { createLedger, findSave, runPiece } from '../src/night/play.js';
import { nodes } from '../src/story/index.js';
import { upgradeProgress } from '../src/story/progress.js';
import { voiceManifest } from '../scripts/voices.mjs';

const byId = new Map(nodes.map(node => [node.id, node]));
const night = join(import.meta.dirname, '..', 'src', 'night');
const fresh = save => new Game(nodes, save);
function atRent() {
  const found = findSave(Game, nodes, null, {node:'rent', line:byId.get('rent').lines.length});
  return fresh(found.save);
}

test('a mark is written onto the choice, becomes a flag and survives a save', () => {
  const game = atRent();
  const before = game.history.length;
  game.choose('cost+cracked+photo');
  assert.equal(game.state.flags.cracked, true);
  assert.equal(game.state.flags.photo, true);
  assert.deepEqual(game.history[before - 1], {id:'rent', choice:'cost', marks:['cracked', 'photo']});
  assert.ok(game.discoveries.rent.includes('cost'));
  assert.ok(!game.discoveries.rent.some(id => id.includes('+')));
  const saved = game.serialize();
  assert.equal(saved.path.at(-1), 'cost+cracked+photo');
  const again = fresh(saved);
  assert.deepEqual(again.state, game.state);
  assert.deepEqual(again.serialize(), saved);
  assert.deepEqual(fresh(upgradeProgress({...saved, edition:2})).state, game.state);
  assert.deepEqual(fresh(upgradeProgress(saved)).state, game.state);
  assert.equal(base('name+a'), 'name');
});

test('a bad mark or an unknown choice throws', () => {
  for (const id of ['cost+Bad!', 'cost+', 'nothing+cracked', 'nothing']) assert.throws(() => atRent().choose(id), Error, id);
});

test('a choice with no mark gives a history entry with no marks key', () => {
  const game = atRent();
  const before = game.history.length;
  game.choose('name');
  assert.deepEqual(game.history[before - 1], {id:'rent', choice:'name'});
  assert.deepEqual(game.history.at(-1), {id:game.node.id, choice:null});
});

test('every piece stands on a real line, and the hands-on decisions are exactly the last ones', () => {
  assert.equal(new Set(PIECES.map(p => p.id)).size, PIECES.length);
  for (const piece of PIECES) {
    if (piece.at === 'ending') continue;
    for (const {node, line} of piece.at) {
      assert.ok(byId.has(node), piece.id + ' ' + node);
      assert.ok(line === 'commit' || Number.isInteger(line) && line >= 0 && line <= byId.get(node).lines.length, piece.id + ' ' + node + ':' + line);
    }
  }
  const last = nodes.filter(n => n.choices.some(c => byId.get(c.to).ending)).map(n => n.id).sort();
  assert.deepEqual(PIECES.find(p => p.id === 'ninety').at.map(a => a.node).sort(), last);
});

test('every line a piece says is written, and no take collides with the story', async () => {
  const story = new Set(Object.keys(voiceManifest()));
  const ids = Object.values(LINES).map(([speaker, text]) => dialogueId(speaker, text));
  assert.equal(new Set(ids).size, ids.length);
  assert.deepEqual(ids.filter(id => story.has(id)), []);
  for (const file of await readdir(night)) {
    if (file === 'lines.js') continue;
    const source = await readFile(join(night, file), 'utf8');
    for (const [, name] of source.matchAll(/\bsay\(\s*'(\w+)'/g)) assert.ok(LINES[name], file + ' says ' + name);
    for (const [, list] of source.matchAll(/\bsay:\s*\[([^\]]*)\]/g))
      // `as:'name'` names whose mouth moves, not a line key
      for (const [, name] of list.replace(/\bas:\s*'\w+'/g, '').matchAll(/'(\w+)'/g)) assert.ok(LINES[name], file + ' says ' + name);
  }
});

test('stubs stay out of the game; what is done is not done twice', () => {
  const state = {flags:{}, bonds:{}};
  const piece = {id:'x', at:[{node:'wick', line:1}], run:async () => ({})};
  const at = (extra = {}) => due({node:byId.get('wick'), line:1, state, pieces:[{...piece, ...extra}]});
  assert.equal(at()?.id, 'x');
  assert.equal(at({stub:true}), null);
  assert.equal(at({if:() => false}), null);
  assert.equal(due({node:byId.get('wick'), line:1, state, pieces:[piece], done:[key(piece, 'wick', 1)]}), null);
  assert.equal(due({node:byId.get('wick'), line:1, state, pieces:[{...piece, stub:true}], forced:'x'})?.id, 'x');
  assert.equal(due({node:byId.get('wick'), line:'ending', state, pieces:[{...piece, at:'ending'}]})?.id, 'x');
});

test('the ledger keeps marks for one path only', () => {
  const store = new Map();
  globalThis.localStorage = /** @type {any} */ ({getItem:k => store.get(k) ?? null, setItem:(k, v) => store.set(k, v), removeItem:k => store.delete(k)});
  let path = ['a'];
  const ledger = createLedger(() => path);
  ledger.finish('seven@wick:1', ['told', 'no good']);
  assert.deepEqual(createLedger(() => path).marks(), ['told']);
  assert.deepEqual(createLedger(() => path).done(), ['seven@wick:1']);
  path = ['a', 'b'];
  assert.deepEqual(ledger.marks(), []);
  assert.deepEqual(ledger.done(), []);
  delete globalThis.localStorage;
});

test('?piece= finds its way there by real choices', () => {
  const wick = findSave(Game, nodes, {id:'seven', at:[{node:'wick', line:1}]}, {flags:['ledger', 'told']});
  const game = fresh(wick.save);
  assert.equal(game.node.id, 'wick');
  assert.equal(game.line, 1);
  assert.deepEqual(wick.marks.includes('told'), true);
  const last = findSave(Game, nodes, PIECES.find(p => p.id === 'ninety'), {});
  assert.equal(fresh(last.save).line, byId.get('pump-pilot').lines.length);
});

/** Enough of a page for a piece to start in node: what it does with it does not matter, only that it ends. */
function element() {
  const self = new Proxy(function () {}, {
    get:(target, name) => name in target ? target[name] : name === 'then' ? undefined : name === Symbol.toPrimitive ? () => 0 : element(),
    apply:() => element(),
  });
  return self;
}

test('every piece resolves when the signal aborts', async () => {
  globalThis.window = element();
  globalThis.document = element();
  const film = {direct:() => new Promise(() => {}), release() {}, act:() => null};
  for (const piece of PIECES) {
    const stop = new AbortController();
    const node = byId.get(piece.at === 'ending' ? nodes.find(n => n.ending).id : piece.at[0].node);
    const run = runPiece(piece, {root:element(), film, node, line:0, state:{flags:{}, bonds:{}}, history:[], prefs:{motion:true}}, stop.signal);
    setTimeout(() => stop.abort(), 5);
    const result = await Promise.race([run, new Promise(done => setTimeout(done, 1000, 'hung'))]);
    assert.notEqual(result, 'hung', piece.id);
    assert.ok(Array.isArray(result.marks), piece.id);
  }
  delete globalThis.window;
  delete globalThis.document;
});
