import assert from 'node:assert/strict';
import test from 'node:test';
import { considerFor, moveFor, moves } from '../src/film/moves.js';
import { inFrame } from '../src/film/state.js';
import { montage } from '../src/film/kept.js';
import { Game } from '../src/engine.js';
import { nodes } from '../src/story/index.js';

const node = id => nodes.find(n => n.id === id);
const sub = (a, b) => a.map((v, i) => v - b[i]);
const dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0);
const len = a => Math.hypot(...a);

test('every hand-set camera is on a line that exists, and the list is the known one', () => {
  assert.deepEqual(Object.keys(moves), ['returns','wick','recording','home','rent','authority','pump-breath','stairs','rush','line','undertow',
    'pump-cage','pump-arcade','pump-ways','spire-triage','spire-orchard','ferry-order','mooring']);
  for (const [id, lines] of Object.entries(moves)) for (const [line, m] of Object.entries(lines)) {
    assert.ok(node(id).lines[line], id + ' ' + line);
    for (const end of [m.from, m.to]) assert.ok([...end.p, ...end.at].every(Number.isFinite) && len(sub(end.at, end.p)) > .3, id);
    assert.ok(m.fov >= 20 && m.fov <= 50 && m.secs > 0, id);
  }
  assert.equal(moveFor('home', 1).secs, 12);
  assert.deepEqual(moveFor('home', 1).from, moveFor('home', 1).to, 'no push');
  assert.equal(moveFor('returns', 0), null);
  assert.equal(moveFor('nowhere', 0), null);
});

// Head positions measured in the running game, per moment.
const heads = {
  returns:[[-.58,1.59,-.35],[.57,1.67,-.34]], wick:[[.53,1.59,1.15],[.03,1.67,-.5]], home:[[.53,1.59,1.15],[.03,1.67,-.5]],
  recording:[[2,1.61,-2.96]],
  stairs:[[-2.23,1.58,-3.3]],
};
test('no face takes more than a fifth of the frame height', () => {
  for (const [id, people] of Object.entries(heads)) for (const m of Object.values(moves[id])) for (const end of [m.from, m.to]) {
    const forward = sub(end.at, end.p).map(v => v / len(sub(end.at, end.p)));
    for (const head of people) {
      const depth = dot(sub(head, end.p), forward), half = Math.tan(m.fov * Math.PI / 360) * depth;
      const off = len(sub(sub(head, end.p), forward.map(v => v * depth)));
      if (depth > 0 && off < half * 2.39) assert.ok(.23 / (2 * half) <= .2, id + ' ' + (.23 / (2 * half)).toFixed(2));
    }
  }
});

test('a choice looks at the person it costs, and the face says which way', () => {
  const state = {flags:{}, bonds:{sil:0, teo:0, ines:0}};
  const faces = id => node(id).choices.map(c => JSON.stringify(considerFor(node(id), c, state)));
  for (const id of ['little','spire-needle','ferry-promise']) assert.ok(new Set(faces(id)).size > 1, id + ' ' + faces(id));
  assert.equal(considerFor(null, {label:'Lift out the lantern'}, state).on, 'lantern');
  assert.equal(considerFor(null, {label:'Switch on the shortwave'}, state).on, 'mara');
  const up = considerFor(null, {label:'x', bond:{sil:1}}, state), down = considerFor(null, {label:'x', bond:{ines:-1}}, state);
  assert.deepEqual(up, {on:'sil', brow:.35, smile:.15, frown:0, eyesDown:false});
  assert.deepEqual(down, {on:'ines', brow:-.3, smile:0, frown:.3, eyesDown:true});
});

test('two opposite runs are visibly different pictures', () => {
  const a = inFrame({flags:{light:'sealed', ledger:true, fleet:true, evacuated:true}, bonds:{sil:1, teo:1, ines:0}});
  const b = inFrame({flags:{light:'played', ledger:false, fleet:false, evacuated:false}, bonds:{sil:-1, teo:-1, ines:0}});
  assert.ok(Object.keys(a).filter(k => a[k] !== b[k]).length >= 3);
  assert.equal(a.lantern, 1); assert.equal(b.lantern, .35);
  assert.equal(a.silDist, -.5); assert.equal(b.silDist, .5); assert.ok(b.silTurn > .69);
  assert.equal(a.boats, 6); assert.equal(b.boats, 0); assert.ok(b.waiting && !a.waiting);
  assert.equal(inFrame({flags:{}, bonds:{}}).waiting, false);
});

// Play to an ending, always taking the first or the last offered choice.
function run(pick) {
  const game = new Game(nodes);
  for (let i = 0; i < 2000 && !game.ended; i++) {
    if (game.line < game.node.lines.length) game.advance();
    else game.choose(pick(game.choices).id);
  }
  assert.ok(game.ended);
  return game.history;
}

test('what you kept: five faces from your own choices, different for different runs', () => {
  const a = montage(run(c => c[0]), nodes), b = montage(run(c => c.filter(x => !x.timeout).at(-1)), nodes);
  for (const shots of [a, b]) {
    assert.equal(shots.length, 5);
    for (const s of shots) {
      assert.ok(s.node.lines[s.line] && typeof s.art === 'string' && typeof s.text === 'string' && s.text);
      assert.ok(s.face.on && s.face.on !== 'mara');
      assert.deepEqual(s.hide, ['mara']);
    }
  }
  const key = shots => shots.map(s => s.node.id + s.face.on).join();
  assert.notEqual(key(a), key(b));
  assert.deepEqual(montage([{id:'returns', choice:null}], nodes), []);
});
