import assert from 'node:assert/strict';
import test from 'node:test';
import { nodes } from '../src/story/index.js';
import { Game } from '../src/engine.js';
import { DialogueTrack } from '../src/dialogue.js';
import { dialogueId } from '../src/dialogue-id.js';
import { choiceForKey, coversPerson, lineSeconds, offered, placeChoices, speakerColour, storyDefault, timeLimit } from '../src/ui.js';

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
  assert.equal(speakerColour('Oda · recording'), speakerColour('Oda'));
  assert.equal(new Set(['Mara', 'Sil', 'Teo', 'Ines', 'Oda'].map(speakerColour)).size, 5);
});

test('choices read like their keys, stand inside the screen and never on a person, at laptop and wide sizes', () => {
  for (const [width, height] of [[1280, 720], [1440, 810], [1920, 1080], [2560, 1080]]) {
    const bar = Math.max(0, (height - width / 2.39) / 2), edge = 24;
    const screen = {left:edge, right:width - edge, top:edge, bottom:height - edge};
    const area = {...screen, top:Math.max(edge, bar), bottom:Math.min(height - edge, height - bar)};
    const prompt = {x:width * .25, y:area.bottom - 60, w:width * .5, h:60};
    const person = (x, y, r) => ({x:width * x, y:height * y, r:height * r, half:height * r * 2});
    const shots = [
      [person(.5, .4, .1)],
      [person(.26, .44, .15), person(.49, .42, .08)], // over one shoulder on to the other face
      [person(.4, .4, .07), person(.62, .42, .07)],
      [],
    ];
    for (const faces of shots) {
      for (const count of [2, 3, 4]) {
        const boxes = Array.from({length:count}, () => ({w:Math.min(380, width * .25), h:110, narrow:{w:Math.max(190, width * .15), h:150}}));
        const at = placeChoices({area, screen, boxes, faces, blocked:[prompt]});
        const where = `${width}x${height} ${faces.length} people, ${count} choices`;
        for (const [i, box] of at.entries()) {
          assert.ok(box.x >= screen.left && box.x + box.w <= screen.right && box.y >= screen.top && box.y + box.h <= screen.bottom, where + ' off screen');
          for (const face of faces) assert.ok(!coversPerson(box, face), where + ': ' + (i + 1) + ' is over a person');
          const left = box.x + box.w / 2 < width / 2;
          // 1 on the left and 2 on the right; in a column, a later key is never higher than an earlier one
          if (i < 2) assert.equal(left, i === 0, where + ': ' + (i + 1) + ' is on the wrong side');
          for (const before of at.slice(0, i)) {
            if ((before.x + before.w / 2 < width / 2) === left) assert.ok(box.y >= before.y + before.h, where + ' order down the column');
          }
        }
      }
    }
  }
});
