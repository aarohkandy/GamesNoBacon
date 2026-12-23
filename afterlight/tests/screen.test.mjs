import assert from 'node:assert/strict';
import test from 'node:test';
import { nodes } from '../src/story/index.js';
import { Game } from '../src/engine.js';
import { DialogueTrack } from '../src/dialogue.js';
import { dialogueId } from '../src/dialogue-id.js';
import { choiceForKey, coversFace, lineSeconds, offered, placeChoices, speakerColour, storyDefault, timeLimit } from '../src/ui.js';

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

test('choices stand inside the screen, off every face and off each other, at laptop and wide sizes', () => {
  for (const [width, height] of [[1280, 720], [1440, 810], [2560, 1080]]) {
    const bar = Math.max(0, (height - width / 2.39) / 2);
    const area = {left:24, right:width - 24, top:Math.max(24, bar), bottom:height - Math.max(24, bar)};
    const prompt = {x:width * .2, y:area.bottom - 70, w:width * .6, h:70};
    const shots = [
      [{who:'mara', x:width * .5, y:height * .4, r:height * .13}],
      [{who:'mara', x:width * .3, y:height * .42, r:height * .08}, {who:'sil', x:width * .72, y:height * .4, r:height * .07}],
      [{who:'sil', x:width * .15, y:height * .3, r:height * .2}, {who:'mara', x:width * .8, y:height * .45, r:height * .1}],
      [],
    ];
    for (const faces of shots) {
      for (const about of [['mara', 'mara'], ['sil', 'mara', 'lantern'], ['teo', 'ines', 'sil', 'mara']]) {
        const boxes = about.map(who => ({w:300, h:86, about:who}));
        const at = placeChoices({area, boxes, faces, blocked:[prompt]});
        const placed = at.map((p, i) => ({x:p.x, y:p.y, w:boxes[i].w, h:boxes[i].h}));
        const where = `${width}x${height} ${faces.map(f => f.who)} ${about}`;
        for (const [i, box] of placed.entries()) {
          assert.ok(box.x >= area.left && box.x + box.w <= area.right && box.y >= area.top && box.y + box.h <= area.bottom, where + ' off screen');
          for (const face of faces) assert.ok(!coversFace(box, face, 1), where + ' covers ' + face.who);
          for (const other of placed.slice(i + 1)) {
            assert.ok(box.x + box.w <= other.x || other.x + other.w <= box.x || box.y + box.h <= other.y || other.y + other.h <= box.y, where + ' overlap');
          }
        }
      }
    }
  }
});

test('a choice about someone in the picture stands nearer to them than to anyone else', () => {
  const faces = [{who:'mara', x:420, y:330, r:55}, {who:'sil', x:1040, y:320, r:55}];
  const area = {left:24, right:1416, top:104, bottom:706};
  const at = placeChoices({area, faces, boxes:[{w:260, h:80, about:'sil'}, {w:260, h:80, about:'mara'}]});
  const distance = (p, face) => Math.hypot(p.x + 130 - face.x, p.y + 40 - face.y);
  assert.ok(distance(at[0], faces[1]) < distance(at[0], faces[0]));
  assert.ok(distance(at[1], faces[0]) < distance(at[1], faces[1]));
});
