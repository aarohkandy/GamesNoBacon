// A chapter's end must never hold the player: Continue is on screen, uncovered and focused, however
// many choices the chapter had. A browser test on the built game: npm run build && node tests/chapter-end.mjs
import assert from 'node:assert/strict';
import { once } from 'node:events';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { chromium } from 'playwright';

import { createGameServer } from '../scripts/server.mjs';
import { Game } from '../src/engine.js';
import { nodes } from '../src/story/index.js';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));

// the way through chapters 2 and 5 that leaves the most rows on the end screen
const two = 'seam look listen return ours band signal moor clear quay pull'.split(' ');
const five = [...two, ...'phone doubt tunnel living register cost ask sign board engine hands ways draw names'.split(' ')];
const ENDS = [{ chapter: 2, path: two, lines: -1 }, { chapter: 5, path: five, lines: 0, choice: 'pilot' }];
const SIZES = [[1280, 720], [1366, 768], [1920, 1080], [390, 844, true], [844, 390, true]];

function save({ path: way, lines }) {
  const game = new Game(nodes);
  for (const id of way) { while (game.line < game.node.lines.length) game.advance(); game.choose(id); }
  while (game.line < game.node.lines.length + lines) game.advance();
  return JSON.stringify({ ...game.serialize(), edition: 2 });
}

const measure = () => {
  const go = document.querySelector('.ac-onward'), r = go.getBoundingClientRect();
  const onTop = [[.5, .5], [.05, .15], [.95, .15], [.05, .85], [.95, .85]]
    .every(([a, b]) => go.contains(document.elementFromPoint(r.left + r.width * a, r.top + r.height * b)));
  const list = document.querySelector('.ac-finished .ac-info');
  return {
    inside: r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight && r.height >= 30,
    onTop, focus: document.activeElement === go,
    overflows: list.scrollHeight - list.clientHeight > 4,
    saysMore: Boolean(document.querySelector('.ac-finished .ac-detail.ac-more')),
  };
};
const onScreen = state => state.inside && state.onTop;
const scrolled = page => page.waitForFunction(() => document.querySelector('.ac-finished .ac-info').scrollTop > 0);
const toTop = page => page.evaluate(() => { document.querySelector('.ac-finished .ac-info').scrollTop = 0; });

async function chapterEnd(page, end) {
  await page.goto(page.origin);
  await page.locator('[data-do=resume]:not([disabled])').click();
  const press = end.choice ? `[data-choice="${end.choice}"]` : '#screen .dialogue';
  for (let tries = 0; tries < 20 && !await page.locator('.ac-finished').count(); tries += 1) {
    await page.evaluate(selector => (document.querySelector(selector) || document.querySelector('#screen [data-choice]'))?.click(), press);
    await page.waitForTimeout(500);
  }
  await page.locator('.ac-onward').waitFor();
  await page.waitForTimeout(500); // the panel fades in
}

const server = createGameServer(path.join(root, 'dist'));
server.listen(0, '127.0.0.1');
await once(server, 'listening');
const browser = await chromium.launch({ args: ['--mute-audio'] });
try {
  for (const end of ENDS) for (const [width, height, touch] of SIZES) {
    const where = `chapter ${end.chapter} at ${width}x${height}`;
    const context = await browser.newContext({ viewport: { width, height }, hasTouch: Boolean(touch), isMobile: Boolean(touch) });
    const page = await context.newPage();
    page.origin = `http://127.0.0.1:${server.address().port}/`;
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.addInitScript(stored => {
      // the chart is page layout only, so no 3D is asked for: quick on a machine without a graphics card
      const get = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (type, ...rest) { return /webgl/.test(type) ? null : get.call(this, type, ...rest); };
      localStorage.setItem('afterlight.game.v1', stored);
      localStorage.setItem('afterlight.settings.v1', '{"muted":true}');
    }, save(end));

    await chapterEnd(page, end);
    const first = await page.evaluate(measure);
    assert.ok(onScreen(first), `${where}: Continue is off screen or covered`);
    assert.ok(first.focus, `${where}: Continue does not have the focus`);
    if (first.overflows) {
      assert.ok(first.saysMore, `${where}: nothing says the list goes on`);
      await page.keyboard.press('ArrowDown');
      await scrolled(page);
      await toTop(page);
      const box = await page.locator('.ac-finished .ac-info').boundingBox();
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.wheel(0, 2000);
      await scrolled(page);
      assert.ok(onScreen(await page.evaluate(measure)), `${where}: Continue left the screen when the list scrolled`);
    }
    // a scene picked on the map changes the panel, never the way on
    await page.evaluate(() => document.querySelector('.ac-finished .ac-node[aria-pressed="false"]').click());
    assert.ok(onScreen(await page.evaluate(measure)), `${where}: Continue lost after a scene was picked on the map`);
    await page.keyboard.press('Escape');
    await page.locator('.ac-finished').waitFor({ state: 'detached' });

    for (const way of ['Enter', 'Escape', touch ? 'tap' : 'click']) {
      await chapterEnd(page, end);
      if (way === 'tap') await page.locator('.ac-onward').tap();
      else if (way === 'click') await page.locator('.ac-onward').click();
      else await page.keyboard.press(way);
      await page.locator('.ac-finished').waitFor({ state: 'detached', timeout: 8000 });
    }

    // the check itself: with one panel that scrolls as a whole (the layout that trapped a player) it must fail
    if (end.chapter === 5 && !touch && height === 720) {
      await chapterEnd(page, end);
      await page.addStyleTag({ content: '.ac-root.ac-finished .ac-detail{overflow:auto}.ac-root.ac-finished .ac-info{flex:none;overflow:visible}' });
      assert.ok(!onScreen(await page.evaluate(measure)), `${where}: this test no longer notices a Continue below the screen`);
    }
    assert.deepEqual(errors, [], where);
    console.log('ok', where);
    await context.close();
  }
} finally {
  await browser.close();
  server.close();
}
