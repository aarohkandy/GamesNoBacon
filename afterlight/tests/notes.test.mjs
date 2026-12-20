import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Game } from '../src/engine.js';
import { readLedger } from '../src/notes.js';
import { chartCamera, chartChapter, readEnding } from '../src/chart.js';
import { nodes } from '../src/story/index.js';

function follow(game, ...choices) {
  for (const choice of choices) {
    while (game.line < game.node.lines.length) game.advance();
    game.choose(choice);
  }
  return game;
}

function cross(signal = 'signal', helm = 'clear') {
  return follow(new Game(nodes), 'brass', 'turn', 'keep', 'deck', 'ours', 'band', signal, 'moor', helm);
}

const record = (ledger, id) => ledger.records.find(r => r.entry.id === id)?.text;
const profile = (ledger, id) => ledger.cast.find(p => p.key === id);
const notes = game => readLedger(game, nodes);

test('the crossing keeps the radio reply, but only records a recall once Sil says it', () => {
  const game = cross('signal','ground');
  const first = notes(game);
  assert.equal(game.node.id, 'cables');
  assert.match(record(first, 'answer'), /Six/);
  assert.doesNotMatch(record(first,'cables'), /turn|back|sent/);
  assert.deepEqual(first.bookmarks.map(b => b.id), ['passage']);
  game.advance();
  assert.match(record(notes(game), 'cables'), /turned .*back/);
  follow(game, 'quay');
  assert.equal(game.state.flags.fleet, false);
  const restored = notes(new Game(nodes, game.serialize()));
  assert.match(record(restored,'answer'), /Six/);
  assert.match(record(restored,'cables'), /turned .*back/);
  assert.match(profile(restored, 'sil').note, /turned .*back/);
  assert.match(restored.entries.find(e => e.id === 'passage').lines.at(-1)[1], /little boats/);
  assert.match(restored.entries.find(e => e.id === 'cables').lines[1][1], /Everyone behind us/);
});

test('a clean crossing and a lone ferry never inherit the wrong fleet', () => {
  for (const call of ['signal','leave','miss']) {
    const docked = follow(cross(call,'clear'), 'quay');
    const caught = follow(cross(call,'ground'), 'quay');
    assert.equal(docked.state.flags.fleet, call === 'signal');
    assert.equal(caught.state.flags.fleet, false);
    if (call === 'signal') assert.match(record(notes(docked),'mooring'), /six/i);
    else {
      assert.doesNotMatch(record(notes(docked),'mooring'), /six|volunteer/i);
      assert.doesNotMatch(record(notes(caught),'cables'), /turn|volunteer/i);
    }
  }
});

function archive() {
  return follow(cross(), 'quay', 'pull', 'phone', 'doubt', 'tunnel');
}

test('the vault has a transcript bookmark, with no premature names or outcomes', () => {
  const game = archive();
  const first = notes(game);
  assert.equal(game.node.id, 'archive');
  assert.deepEqual(first.bookmarks.map(b => b.id), ['passage','archive']);
  assert.equal(profile(first,'ines'), undefined);
  assert.doesNotMatch(record(first,'archive'), /Nell|Teo|receipt|twelve|forg/);
  game.advance();
  assert.ok(profile(notes(game),'ines'));
  follow(game, 'empty');
  const skip = notes(game);
  assert.match(record(skip,'archive'), /straight/);
  for (const id of ['advance-tag','sixpence','backhand']) assert.equal(record(skip,id), undefined);
});

test('each vault document develops line by line and remains distinct from Oda’s ledger', () => {
  const game = archive();
  const choices = [
    ['living','advance-tag',/twelve/i],
    ['rent','sixpence',/envelope/],
    ['receipt','backhand',/void/],
  ];
  for (const [choice,id,result] of choices) {
    game.replay('archive');
    follow(game,choice);
    assert.equal(game.node.id,id);
    const first = notes(game);
    assert.doesNotMatch(record(first,id),result);
    for (const [,other] of choices) if (other !== id) assert.equal(record(first,other),undefined);
    while (game.line < game.node.lines.length) game.advance();
    const last = notes(game);
    assert.match(record(last,id),result);
    assert.equal(game.state.flags.ledger,false);
    assert.equal(last.entries.at(-1).lines.length,game.node.lines.length);
  }
  game.replay('passage');
  assert.deepEqual(notes(game).bookmarks.map(b => b.id), ['passage']);
  assert.equal(record(notes(game),'backhand'), undefined);
});

test('the cash in Nell’s envelope agrees with Ines and the account book', () => {
  const game = follow(archive(),'rent','count');
  const ledger = notes(game);
  assert.match(profile(ledger,'ines').note,/ten pounds/i);
  assert.match(record(ledger,'sixpence'),/ten pounds/i);
});

test('only signing after finding the forged receipt recalls the order of Mara’s names', () => {
  const game = follow(archive(),'receipt','slips','cost','ask');
  assert.equal(record(notes(game),'authority'),undefined);
  follow(game,'sign');
  assert.match(record(notes(game),'authority'),/Venn first, then Mara/);
  game.replay('authority');
  follow(game,'refuse');
  assert.doesNotMatch(record(notes(game),'authority'),/Venn first/);
  game.replay('archive');
  follow(game,'empty','cost','ask','sign');
  assert.doesNotMatch(record(notes(game),'authority'),/Venn first/);
});

test('all scene markers fit their chapter and route with no duplicate or colliding targets', () => {
  const seen = new Set();
  for (let chapter = 1; chapter <= 7; chapter++) {
    for (const route of chapter >= 5 ? ['pump','ferry','spire'] : [null]) {
      const {main, visible, links, layout} = chartChapter(nodes,chapter,route);
      const {position, width, height} = layout;
      assert.equal(position.size, visible.length);
      assert.ok(main.length && visible.length <= 40);
      for (const node of main) seen.add(node.id);
      const points = [...position.values()];
      for (const [i,p] of points.entries()) {
        assert.ok(p.x >= 85 && p.x <= width - 85 && p.y >= 45 && p.y <= height - 45);
        for (const other of points.slice(i+1)) {
          // Leave room for two title lines below and a clock above each marker.
          assert.ok(Math.abs(p.x-other.x) >= 176 || Math.abs(p.y-other.y) >= 116);
        }
      }
      for (const [a,b] of links) assert.ok(position.has(a) && position.has(b));
      if (chapter === 3) assert.ok(links.some(([a,b]) => a === 'archive' && b === 'rent'));
    }
  }
  assert.equal(seen.size,nodes.length);
});

test('a focused ending keeps its decision in view and Fit clears the map controls', () => {
  // Map area after subtracting the header, chapter strip and detail panel.
  for (const [width,height] of [[1080,613],[960,530]]) {
    for (const route of ['pump','ferry','spire']) {
      const {links,layout} = chartChapter(nodes,7,route);
      for (const [from,to] of links) {
        const {x,y,zoom} = chartCamera(layout,to,width,height);
        assert.ok(zoom >= 1, 'opening the chart should preserve full-size labels');
        for (const id of [from,to]) {
          const p = layout.position.get(id);
          const cx = x + p.x * zoom, cy = y + p.y * zoom;
          assert.ok(cx >= 88 && cx <= width - 88, id + ' title clipped horizontally');
          assert.ok(cy >= 44 && cy <= height - 64 - 67, id + ' title or clock obscured');
        }
      }
      const fit = chartCamera(layout,links[0][1],width,height,true);
      assert.ok(fit.x >= 0 && fit.x + layout.width * fit.zoom <= width);
      assert.ok(fit.y >= 0 && fit.y + layout.height * fit.zoom <= height - 64);
    }
  }
});

test('only the last completed decision opens a recap, even after another path reaches the same ending', () => {
  const blue = nodes.find(n => n.id === 'pump-blue');
  const completed = { 'pump-blue': { id: 'pump-breath', choice: 'still' } };
  const reveal = id => id === blue.id ? 'Completed ending.' : null;
  assert.equal(readEnding(blue,nodes,{},() => { throw new Error('An unfinished ending was requested'); }), null);
  const previous = readEnding(blue,nodes,completed,reveal);
  assert.equal(previous.summary,'Completed ending.');
  assert.equal(previous.choice.id,'still');
  assert.equal(previous.from,'pump-breath');
  assert.equal(previous.choice.timeout,true);
  assert.throws(() => readEnding(blue,nodes,{'pump-blue':{id:'pump-breath',choice:'brake'}},reveal), /Invalid completed decision/);
});

test('opening the transcript on an unread ending does not reveal its title', () => {
  const game = follow(archive(), 'empty','cost','ask','sign','board','engine','hands','ways','draw','names','pilot','ninety');
  assert.equal(game.node.id,'pump-ninety');
  assert.equal(notes(game).entries.at(-1).title, 'Ending in progress');
  while (!game.ended) game.advance();
  assert.equal(notes(game).entries.at(-1).title, 'Ninety seconds of daylight');
});
