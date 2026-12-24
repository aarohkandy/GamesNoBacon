import assert from 'node:assert/strict';
import { once } from 'node:events';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { chromium } from 'playwright';

import { createGameServer } from '../scripts/server.mjs';
import { nodes } from '../src/story/index.js';

const byId = new Map(nodes.map(node => [node.id, node]));

const projectRoot = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const dist = path.join(projectRoot, 'dist');

async function closeServer(server) {
  if (!server?.listening) return;
  await new Promise((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  });
}

async function scene(page, id) {
  const screen = page.locator(`#screen[data-scene="${id}"]`);
  await screen.waitFor({ state: 'attached' });
  assert.equal(await page.locator('#screen').getAttribute('data-scene'), id);
  return screen;
}

const still = () => !document.querySelector('.world-loading') && !('staging' in document.querySelector('#game').dataset);

// The thing the picture asks for before the words go on (src/film/hold.js).
async function perform(page) {
  const act = page.locator('#screen .act:not(.done)');
  const kind = await act.getAttribute('data-kind');
  const key = kind === 'turn' || kind === 'heavy' ? 'ArrowRight' : kind === 'look' ? 'e' : 'Space';
  const timed = kind === 'catch' || kind === 'haul';
  for (let tries = 0; tries < 8 && await act.count(); tries += 1) {
    // the thrown line and the swell are pressed when the picture says so
    if (timed) await page.waitForFunction(() => document.querySelector('#screen .act:not(.done)')?.dataset.beat !== 'wait', null, {timeout:60000, polling:50});
    await page.keyboard.down(key);
    await page.waitForTimeout(timed ? 1000 : 2600);
    await page.keyboard.up(key);
    await page.waitForTimeout(400);
  }
  assert.equal(await act.count(), 0, `the ${kind} moment never finished`);
  // the game gives a breath to see what it did
  await page.waitForTimeout(900);
}

// A chapter's end stands between two scenes until Continue.
async function pastChapterEnd(page) {
  const end = page.locator('.ac-finished');
  if (!await end.count()) return;
  assert.ok(await end.locator('.ac-fork, .ac-note').count(), 'a chapter ended with nothing to show');
  await capture(page, `chapter-end-${(await end.getAttribute('aria-label')).split(' ').at(-1)}`);
  await end.locator('.ac-onward').click();
  await end.waitFor({state:'detached'});
}

async function drainDialogue(page, expectedScene) {
  await pastChapterEnd(page);
  await scene(page, expectedScene);
  for (let count = 0; count < 40; count += 1) {
    await page.waitForFunction(still, null, {timeout:90000});
    const at = () => page.locator('#screen').evaluate(element => ({
      scene: element.dataset.scene, line: element.dataset.line,
      chapterEnd: Boolean(element.querySelector('.ac-finished')),
    }));
    const previous = await at();
    if (previous.scene !== expectedScene || previous.chapterEnd) break;
    if (await page.locator('#screen .act:not(.done)').count()) await perform(page);
    // clicked in the page: the line can change under a slow picture, and a waiting click would then never land
    if (!await page.evaluate(() => { const line = document.querySelector('#screen .dialogue'); line?.click(); return Boolean(line); })) return;
    await page.waitForFunction((before) => {
      const element = document.querySelector('#screen');
      return element.dataset.scene !== before.scene || element.dataset.line !== before.line
        || element.querySelector('.ac-finished') || element.querySelector('.act:not(.done)');
    }, previous);
  }
  await pastChapterEnd(page);
}

async function choose(page, id) {
  await pastChapterEnd(page);
  const choice = page.locator(`[data-choice="${id}"]`);
  await choice.waitFor({ state: 'visible' });
  await choice.click();
}

async function expectText(locator, expression, message) {
  await locator.waitFor({ state: 'visible' });
  assert.match((await locator.textContent()) ?? '', expression, message);
}

async function capture(page, name, settle = 510) {
  if (process.env.CAPTURE !== '1') return;
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all([...document.images].map(img => img.decode().catch(() => null)));
  });
  await page.waitForTimeout(settle);
  await page.screenshot({path: path.join(projectRoot,'test-results/screens',(process.env.PREFIX||'')+name+'.jpg'),type:'jpeg',quality:93});
  console.log('Captured ' + name);
}

async function journey(page) {
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  assert.equal(await page.evaluate(() => localStorage.length), 0, 'profile was not fresh');
  await capture(page, '01-title');
  await page.locator('[data-do="new"]').click();

  // Begin with the keyboard, then search the satchel before taking the ledger.
  await scene(page, 'returns');
  await page.locator('.walk-ui').waitFor({timeout:90000});
  await capture(page, '02-opening');
  await page.keyboard.press('Tab');
  await page.waitForFunction(still, null, {timeout:90000});
  await page.keyboard.press('Space');
  await capture(page, '03-crossing');
  await page.keyboard.press('n');
  await capture(page, '03-notes');
  if (await page.locator('[data-do=voices]').count()) {
    await page.locator('.an-section[aria-label="Transcript"]').click();
    const replay = page.locator('.an-replay').first();
    await replay.click();
    assert.equal(await replay.getAttribute('aria-pressed'),'true');
    await capture(page,'03-transcript');
    await replay.click();
    assert.equal(await replay.getAttribute('aria-pressed'),'false');
  }
  await page.keyboard.press('Escape');
  await drainDialogue(page, 'returns');
  await capture(page, '04-satchel');
  await page.locator('[data-object="letters"]').click();
  await expectText(page.locator('.inspect-copy'), /Past due/, 'letters were not inspected');
  await page.locator('[data-search]').click();
  await page.locator('[data-object="pencil"]').click();
  await expectText(page.locator('.inspect-copy'), /The carpenter’s mark/, 'ledger seam was not found');
  await capture(page, '05-evidence');
  await page.locator('[data-take="seam"]').click();

  await drainDialogue(page, 'notebook');
  await drainDialogue(page, 'wick');
  // chosen in the wheelhouse itself, over the real lantern, by holding
  await page.locator('[data-choice="listen"]').waitFor();
  await capture(page, '06-light');
  await page.locator('[data-choice="listen"]').dispatchEvent('click'); // a held choice: a pointerless click commits
  await drainDialogue(page, 'recording');
  await capture(page,'06-wake');
  await drainDialogue(page, 'wake');
  await capture(page, '07-choice');
  // SHORT=1: stop at the first big choice (the opening, its moments and the first chapter's end)
  if (process.env.SHORT === '1') return;
  await choose(page, 'ours');
  await page.keyboard.press('Space');
  await capture(page,'07-home');
  await drainDialogue(page, 'home');
  await drainDialogue(page, 'call');

  // The assisted tuner must acquire the carrier and take the authored success path.
  await capture(page, '08-radio');
  await page.locator('.at-auto').click();
  await scene(page, 'answer');
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('afterlight.game.v1')));
  assert.ok(saved.path.includes('signal'), 'successful tuner choice was not saved');
  assert.equal(saved.line, 0, 'save should be at the first line after tuning');

  // A reload must return to the menu and resume at the exact saved line.
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expectText(page.locator('[data-do="resume"]'), /Continue/, 'reload did not offer the save');
  await page.locator('[data-do="resume"]').click();
  await scene(page, 'answer');
  assert.equal(await page.locator('#screen').getAttribute('data-line'), '0');

  await drainDialogue(page, 'answer');
  await drainDialogue(page, 'passage');
  await page.locator('.harbor-world.ready').waitFor();
  await capture(page, '08-helm');
  await page.locator('[data-assist]').click();
  await page.locator('[data-pilot]').click();
  await drainDialogue(page, 'mooring');
  await drainDialogue(page, 'stairs');

  // Holding Space rings the bell. Wait on the resulting scene instead of a fixed delay.
  await capture(page, '09-bell');
  await page.keyboard.down('Space');
  try {
    await scene(page, 'rush');
  } finally {
    await page.keyboard.up('Space');
  }

  await drainDialogue(page, 'rush');
  await drainDialogue(page, 'little');
  assert.equal(await page.locator('#game').getAttribute('data-view'), 'choices');
  await capture(page, '10-phone');
  await page.keyboard.press('1');
  await scene(page, 'truth');
  await drainDialogue(page, 'truth');
  await drainDialogue(page, 'archive');
  await page.locator('.vault-world.ready').waitFor();
  await capture(page, '10-archive');
  await page.keyboard.press('1');
  await page.locator('.vault-search[data-mode="inspect"]').waitFor();
  await capture(page, '10-teo');
  await page.keyboard.press('e');
  await page.locator('.vault-search[data-mode="exit"]').waitFor();
  await page.keyboard.press('e');
  await drainDialogue(page, 'advance-tag');
  await drainDialogue(page, 'rent');
  await choose(page, 'cost');
  await drainDialogue(page, 'number');
  await drainDialogue(page, 'authority');
  await page.locator('.authority-world.ready').waitFor();
  await capture(page, '11-key');
  await choose(page, 'sign');
  await page.locator('.authority-ui[data-mode="writing"]').waitFor({state:'attached'});
  await capture(page, '11-tag', 800);
  // Space signs only when no button holds the keys
  await page.evaluate(() => document.activeElement?.blur());
  await page.keyboard.down('Space');
  try {
    await page.locator('.authority-ui[data-mode="signed"]').waitFor({state:'attached'});
  } finally {
    await page.keyboard.up('Space');
  }
  await scene(page, 'authority');
  await capture(page, '11-signed');
  await page.locator('[data-take-key]').click();
  await scene(page, 'signature');
  await drainDialogue(page, 'signature');
  await drainDialogue(page, 'switch');

  // A route is only committed after selecting a socket and confirming power.
  const pumpPort = page.locator('.as-port[data-choice="engine"]');
  await pumpPort.click();
  const power = page.locator('.as-confirm');
  assert.equal(await power.isEnabled(), true, 'switchboard confirmation stayed disabled');
  assert.match(await power.getAttribute('aria-label'), new RegExp(byId.get('switch').choices[0].label));
  await capture(page, '11-switchboard');
  await power.click();
  await scene(page, 'pump-entry');

  // Escape pauses and resumes. Story input must remain inert while paused.
  const pausedAt = await page.locator('#screen').getAttribute('data-line');
  await page.keyboard.press('Escape');
  await page.locator('#overlay [aria-label="Paused"]').waitFor({ state: 'visible' });
  await page.keyboard.press('Space');
  assert.equal(await page.locator('#screen').getAttribute('data-line'), pausedAt);
  await page.keyboard.press('Escape');
  await page.locator('#overlay').waitFor({ state: 'hidden' });

  await capture(page, '12-pump');
  await page.keyboard.press('Space');
  await page.keyboard.press('Space');
  await expectText(page.locator('#screen .spoken'), /youngest is carrying his dad/i, 'the duty tags did not reach the pump gate');
  await capture(page, '12-duty-gate');
  await drainDialogue(page, 'pump-entry');
  await choose(page, 'hands');
  await drainDialogue(page, 'pump-hands');
  await drainDialogue(page, 'pump-ways');
  await page.locator('.manifold-world.ready').waitFor();
  await capture(page, '12-manifold');
  await page.locator('.mf-option[data-line="garden"]').click();
  await page.locator('.mf-back').click();
  await page.locator('.mf-option[data-line="draw"]').click();
  assert.equal(await page.locator('.mf-send').isEnabled(), false, 'valve started pressurized');
  await page.locator('.mf-turn').click();
  await page.locator('.mf-send:enabled').waitFor();
  await capture(page, '12-pressure');
  await page.locator('.mf-send').click();
  await drainDialogue(page, 'pump-draw');
  await choose(page, 'names');
  await drainDialogue(page, 'pump-names');
  await choose(page, 'pilot');
  await drainDialogue(page, 'pump-pilot');
  await capture(page, '13-decision');
  await choose(page, 'palm');
  await drainDialogue(page, 'pump-palm');
  // the ending's picture stands alone: nothing of the night is written on it until it is asked for
  await page.locator('.reveal-ending').waitFor({state:'attached'});
  assert.equal(await page.locator('.finale').isVisible(),false);
  await capture(page, '14-first-light');
  await page.keyboard.press('Space');
  await expectText(page.locator('.finale h1'), /^A print in brass$/, 'first ending did not complete');
  await expectText(page.locator('.ending-progress'), /01\s*\/\s*81 endings/);
  const chartFocus = page.locator('.finale [data-do="chart"]:focus');
  const deliveryFocus = page.locator('.finale [data-do="after"]:focus');
  await chartFocus.waitFor({state:'visible'});
  await capture(page, '14-ending');

  // Activate the highlighted choice with Enter alone. A click would mask lost focus.
  await page.keyboard.press('Enter');
  await page.locator('.ac-done:focus').waitFor({state:'visible'});
  await page.keyboard.press('Tab');
  const activeMarker = page.locator('.ac-node[aria-pressed="true"]');
  const glyph = activeMarker.locator('.ac-glyph');
  assert.ok(await activeMarker.evaluate(el => el.matches(':focus-visible')));
  assert.notEqual(await glyph.evaluate(el => getComputedStyle(el).outlineStyle), 'none');
  await page.keyboard.press('Tab');
  // Hover waits for the initial map sizing to settle before the wheel pan.
  await page.locator('.ac-field').hover();
  const map = await page.locator('.ac-field').boundingBox();
  await page.mouse.wheel(map.width * 2, 0);
  await page.waitForFunction(() => document.querySelector('.ac-node[aria-pressed="true"]').getBoundingClientRect().right
    < document.querySelector('.ac-field').getBoundingClientRect().left);
  await page.keyboard.press('Shift+Tab');
  assert.ok(await activeMarker.evaluate(el => el === document.activeElement));
  const visible = await glyph.boundingBox();
  assert.ok(visible.x >= map.x && visible.x + visible.width <= map.x + map.width, 'focused marker remained outside the chart');
  await page.keyboard.press('Escape');
  await chartFocus.waitFor({state:'visible'});

  await page.keyboard.press('ArrowDown');
  await deliveryFocus.waitFor({state:'visible'});
  await page.keyboard.press('Enter');
  await expectText(page.locator('#overlay'), /youngest fitter went back for the man in the next bed/);
  await capture(page,'14-last-delivery');
  await page.keyboard.press('Escape');
  await deliveryFocus.waitFor({state:'visible'});

  // Revisit the final dilemma from the chart. Cancel once, then confirm.
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('Enter');
  await page.locator('.ac-root[aria-label="Story chart"]').waitFor({ state: 'visible' });
  await capture(page, '15-chart');
  const field = await page.locator('.ac-field').boundingBox();
  assert.ok(field.height > page.viewportSize().height * .45, 'chart lost most of the available height');
  await page.locator('.ac-tab[aria-label^="Chapter 6"]').click();
  await page.locator('.ac-node[aria-label="The first spark"]').click();
  const replay = page.locator('.ac-play[aria-label="Replay scene"]');
  await capture(page, '16-revisit');
  await replay.click();
  const dialog = page.locator('dialog#confirm[open]');
  await expectText(dialog, /Revisit “The first spark”\?/, 'replay warning did not open');
  await dialog.locator('button[value="cancel"]').click();
  await dialog.waitFor({ state: 'hidden' });
  assert.equal(await page.locator('.ac-root').isVisible(), true, 'cancel closed the chart');

  await replay.click();
  await page.locator('dialog#confirm[open] button[value="ok"]').click();
  await scene(page, 'pump-pilot');
  assert.equal(await page.locator('#screen').getAttribute('data-line'), '0');
  await drainDialogue(page, 'pump-pilot');
  await choose(page, 'mark');
  await drainDialogue(page, 'pump-mark');
  await page.locator('.reveal-ending').click();
  await expectText(page.locator('.finale h1'), /^Lost property$/, 'second ending did not complete');
  await expectText(page.locator('.ending-progress'), /02\s*\/\s*81 endings/);

  const finalSave = await page.evaluate(() => JSON.parse(localStorage.getItem('afterlight.game.v1')));
  assert.deepEqual(new Set(finalSave.endings), new Set(['pump-palm', 'pump-mark']));
}

let browser;
let server;

try {
  server = createGameServer(dist);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  assert.ok(address && typeof address === 'object');
  const origin = `http://127.0.0.1:${address.port}`;

  browser = await chromium.launch({ channel: 'chrome', headless: true });
  const context = await browser.newContext({
    baseURL: origin,
    reducedMotion: process.env.MOTION === 'full' ? 'no-preference' : 'reduce',
    serviceWorkers: 'block',
    viewport: { width: Number(process.env.WIDTH || 1440), height: Number(process.env.HEIGHT || 810) },
  });
  const page = await context.newPage();
  // the render box draws in software: a set can take a while
  page.setDefaultTimeout(Number(process.env.TIMEOUT || 120000));
  const consoleErrors = [];
  const failedRequests = [];
  const badResponses = [];
  const remoteRequests = [];

  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  });
  page.on('pageerror', (error) => { console.error(error); consoleErrors.push(error.stack ?? error.message); });
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (['http:', 'https:', 'ws:', 'wss:'].includes(url.protocol) && url.origin !== origin) {
      remoteRequests.push(request.url());
    }
  });
  page.on('requestfailed', (request) => {
    const reason = request.failure()?.errorText ?? 'unknown failure';
    if (!reason.includes('ERR_ABORTED')) failedRequests.push(`${request.url()} (${reason})`);
  });
  page.on('response', (response) => {
    if (response.status() >= 400) badResponses.push(`${response.status()} ${response.url()}`);
  });

  await journey(page);
  assert.deepEqual(remoteRequests, [], `remote requests: ${remoteRequests.join(', ')}`);
  assert.deepEqual(badResponses, [], `HTTP errors: ${badResponses.join(', ')}`);
  assert.deepEqual(failedRequests, [], `failed requests: ${failedRequests.join(', ')}`);
  assert.deepEqual(consoleErrors, [], `browser errors: ${consoleErrors.join('\n')}`);
  console.log(process.env.SHORT === '1' ? 'Browser journey passed as far as the first chapter’s end and the choice after it.'
    : 'Browser journey passed: save reload, nine interactions, chart replay and two endings.');
} finally {
  await browser?.close();
  await closeServer(server);
}
