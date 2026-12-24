import assert from 'node:assert/strict';
import test from 'node:test';
import { nodes } from '../src/story/index.js';
import { Game } from '../src/engine.js';
import { DialogueTrack } from '../src/dialogue.js';
import { dialogueId } from '../src/dialogue-id.js';
import { choiceForKey, coversFace, coversPerson, lineSeconds, offered, placeChoices, speakerColour, storyDefault, timeLimit } from '../src/ui.js';

const timed = nodes.filter(n => n.seconds);

test('when a time limit runs out the story has its own answer, and it is never one the player is offered', () => {
  assert.ok(timed.length);
  for (const node of timed) {
    const fallback = storyDefault(node.choices);
    assert.ok(fallback, node.id + ' has a limit and no default');
    assert.equal(timeLimit(node, 'normal'), node.seconds, node.id);
    assert.ok(!offered(node.choices).includes(fallback), node.id);
    assert.ok(nodes.some(n => n.id === fallback.to), node.id);
  }
});

test('time limits can be doubled or turned off, and untimed scenes never have one', () => {
  for (const node of timed) {
    assert.equal(timeLimit(node, 'long'), node.seconds * 2, node.id);
    assert.equal(timeLimit(node, 'off'), 0, node.id);
  }
  for (const node of nodes.filter(n => !n.seconds)) assert.equal(timeLimit(node, 'normal'), 0, node.id);
});

test('number keys choose what is on screen, in order, and nothing else', () => {
  const node = timed[0];
  const shown = offered(node.choices);
  assert.equal(choiceForKey('1', node.choices), shown[0]);
  assert.equal(choiceForKey(String(shown.length), node.choices), shown.at(-1));
  assert.equal(choiceForKey(String(shown.length + 1), node.choices), undefined);
  for (const key of ['0', 'a', 'Enter']) assert.equal(choiceForKey(key, node.choices), undefined, key);
  const game = new Game(nodes);
  while (game.line < game.node.lines.length) game.advance();
  game.choose(choiceForKey('1', game.choices).id);
  assert.notEqual(game.node.id, 'returns');
});

test('a voice file that fails to load stops quietly and leaves the line time to be read', async () => {
  const text = 'You are late. Come aboard.';
  const errors = [], activity = [];
  const track = new DialogueTrack({[dialogueId('Sil', text)]:4}, {
    create:() => ({play:() => Promise.reject(new Error('404')), pause() {}, removeAttribute() {}, load() {}, currentTime:0}),
    onActivity:active => activity.push(active),
    onError:error => errors.push(error.message),
  });
  track.start('Sil', text);
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(errors, ['404']);
  assert.equal(track.speaking, false);
  assert.equal(activity.at(-1), false);
  assert.ok(lineSeconds(text) >= 3);
});

test('a subtitle stays at least as long as its voice, and each speaker keeps one colour', () => {
  assert.ok(lineSeconds('Yes.', 9) > 9);
  assert.ok(lineSeconds('word '.repeat(30)) > 10);
  assert.equal(speakerColour('Mum · recording'), speakerColour('Mum'));
  const leads = ['Mara', 'Sil', 'Teo', 'Voss', 'Mum'];
  assert.equal(new Set([...leads, 'Porter'].map(speakerColour)).size, 6, 'no lead shares the plain colour');
  const speaking = new Set(nodes.flatMap(n => n.lines.map(l => l[0])));
  assert.deepEqual(leads.filter(name => !speaking.has(name)), [], 'the names are the ones the story uses');
});

test('choices read like their keys, stay inside the picture and off people, at laptop and wide sizes', () => {
  for (const [width, height] of [[1280, 720], [1440, 810], [1920, 1080], [2560, 1080]]) {
    const bar = Math.max(0, (height - width / 2.39) / 2), edge = 24;
    const area = {left:edge, right:width - edge, top:Math.max(edge, bar + 8), bottom:Math.min(height - edge, height - bar - 8)};
    const prompt = {x:width * .25, y:area.bottom - 60, w:width * .5, h:60};
    const person = (x, y, r) => ({x:width * x, y:height * y, r:height * r, half:height * r * 2});
    const shots = {
      one:[person(.5, .4, .1)],
      two:[person(.42, .4, .06), person(.58, .42, .06)],
      empty:[],
      // over a near back on the left, on to the other face: nothing is free in the left third
      shoulder:[person(.18, .3, .17), person(.5, .37, .12)],
    };
    for (const [shot, faces] of Object.entries(shots)) {
      for (const count of [2, 3, 4]) {
        const boxes = Array.from({length:count}, () => ({w:Math.min(380, width * .25), h:110, narrow:{w:Math.max(190, width * .125), h:150}}));
        const at = placeChoices({area, boxes, faces, blocked:[prompt]});
        const where = `${width}x${height} ${shot}, ${count} choices`;
        for (const [i, box] of at.entries()) {
          assert.ok(box.x >= area.left && box.x + box.w <= area.right && box.y >= area.top && box.y + box.h <= area.bottom, where + ': outside the picture');
          for (const face of faces) assert.ok(!coversFace(box, face, 1), where + ': ' + (i + 1) + ' is over a face');
          const left = box.x + box.w / 2 < width / 2;
          // 1 on the left and 2 on the right; in a column, a later key is never higher than an earlier one
          if (i < 2) assert.equal(left, i === 0, where + ': ' + (i + 1) + ' is on the wrong side');
          for (const before of at.slice(0, i)) {
            if ((before.x + before.w / 2 < width / 2) === left) assert.ok(box.y >= before.y + before.h, where + ' order down the column');
          }
          const overBack = faces.some(face => coversPerson(box, face));
          if (shot !== 'shoulder') assert.ok(!overBack, where + ': ' + (i + 1) + ' is over a person');
        }
        if (shot === 'shoulder') assert.ok(at[0].y + at[0].h / 2 > (area.top + area.bottom) / 2 && at[0].x + at[0].w <= width / 2, where + ': 1 is not lower left');
      }
    }
  }
});
