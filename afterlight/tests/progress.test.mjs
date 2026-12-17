import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Game} from '../src/engine.js';
import {nodes} from '../src/story/index.js';
import {completedSummary,upgradeProgress} from '../src/story/progress.js';

const path = ['seam','look','listen','return','ours','band','signal','moor','pull','phone','doubt','tunnel','cost','ask','sign','board','engine','hands','ways','draw','names','pilot','palm'];

test('a prior-edition completed journey keeps its ending and state after adding two locations', () => {
  const save = {version:1,path,discoveries:[path],line:nodes.find(n=>n.id==='pump-palm').lines.length,endings:['pump-palm']};
  const full = upgradeProgress(save);
  assert.deepEqual(upgradeProgress(full),full);
  const game = new Game(nodes,full);
  assert.equal(game.node.id,'pump-palm');
  assert.ok(game.ended);
  assert.equal(game.state.flags.fleet,true);
  assert.equal(game.state.flags.evacuated,true);
  assert.equal(game.state.bonds.sil,1);
  assert.match(completedSummary(game,'pump-palm'),/palm/);
  assert.equal(completedSummary(game,'pump-ninety'),null);
  const oldState = game.serialize();
  game.restart();
  assert.match(completedSummary(game,'pump-palm'),/palm/);
  assert.equal(game.node.id,'returns');
  assert.deepEqual(game.discoveries,new Game(nodes,oldState).discoveries);
});

test('the new edition resumes at either interaction without manufacturing a choice', () => {
  for (const [marker,id] of [['moor','passage'],['tunnel','archive']]) {
    const save = upgradeProgress({version:1,path,discoveries:[path],line:0,endings:[]});
    save.path = save.path.slice(0,save.path.indexOf(marker)+1);
    const game = new Game(nodes,upgradeProgress(save));
    assert.equal(game.node.id,id);
    assert.equal(game.line,0);
  }
  assert.throws(()=>upgradeProgress({edition:99}), /edition/);
});

function take(game, choices) {
  for (const id of choices) {
    while (game.line < game.node.lines.length) game.advance();
    game.choose(id);
  }
}

test('a dynamic recap follows the last read ending even when another promise reaches it', () => {
  let game = new Game(nodes);
  const first = upgradeProgress({version:1,path,discoveries:[],line:0,endings:[]});
  take(game,[...first.path.slice(0,first.path.indexOf('engine')), 'water','raft']);
  const toBeds = promise => take(game,[promise,'baths','lift','floor']);
  toBeds('go');
  assert.equal(completedSummary(game,'ferry-beds'),null);
  game.replay('ferry-promise');
  toBeds('return');
  while (!game.ended) game.advance();
  assert.match(completedSummary(game,'ferry-beds'),/turned back for Sil/);
  game.replay('ferry-promise');
  toBeds('go');
  game = new Game(nodes, JSON.parse(JSON.stringify(game.serialize())));
  const before = game.serialize();
  assert.match(completedSummary(game,'ferry-beds'),/turned back for Sil/);
  assert.deepEqual(game.serialize(),before);
  game.restart();
  game.replay('ferry-beds');
  assert.equal(game.state.flags.ferryPromise,'return');
  assert.equal(game.line,0);
  game.replay('ferry-promise');
  toBeds('go');
  while (!game.ended) game.advance();
  game.restart();
  assert.match(completedSummary(game,'ferry-beds'),/held course/);
  assert.deepEqual(game.endings,['ferry-beds']);
});

test('untagged saves with completed paths already use the new scene graph', () => {
  const game = new Game(nodes);
  take(game,path.slice(0,path.indexOf('moor')+1));
  assert.equal(game.node.id,'passage');
  const resumed = new Game(nodes,upgradeProgress(game.serialize()));
  assert.equal(resumed.node.id,'passage');
  assert.equal(resumed.line,0);
});

const withoutBook = [
  'brass','turn','listen','return','ours','band','signal','moor','clear','quay',
  'pull','phone','doubt','tunnel','empty','cost','ask','sign','board',
];

test('triage remembers who boarded, including no passenger decision after the gate timeout', () => {
  const game = new Game(nodes);
  take(game,[...withoutBook,'air']);
  for (const [cord,choice,passenger,outcome] of [
    ['green','pilot',/pilot/,/four breathing machines/],
    ['green','nurse',/nurse/,/three toes/],
    ['black','miss',/orderly/,/four breathing machines/],
  ]) {
    game.replay('spire-entry');
    take(game,[cord,choice,'stairs','load']);
    assert.equal(game.node.id,'spire-triage');
    while (!game.ended) game.advance();
    const recap = completedSummary(game,'spire-triage');
    assert.match(recap,passenger);
    assert.match(recap,outcome);
    if (choice === 'miss') assert.doesNotMatch(recap,/pilot|nurse/);
  }
});

test('the keeper grants a stay until six, consistent with the 06:01 pay window scene', () => {
  const game = new Game(nodes);
  take(game,[...withoutBook,'water','raft','go','nine','account','witness']);
  assert.equal(game.node.id,'ferry-stay');
  while (!game.ended) game.advance();
  assert.equal(game.node.time,'06:01');
  assert.match(game.node.lines[0][1],/until six/i);
  assert.match(game.node.lines[1][1],/at six/i);
  assert.match(completedSummary(game,'ferry-stay'),/until six/i);
});
