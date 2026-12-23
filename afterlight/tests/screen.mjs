// What a player sees on screen, checked in a real browser:
//   farm.py shot afterlight --scale 1 -- node tests/screen.mjs
// Pictures go to test-results/screen/. ONLY=name,name runs some of the steps.
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium } from 'playwright';
import { createGameServer } from '../scripts/server.mjs';
import { Game } from '../src/engine.js';
import { nodes } from '../src/story/index.js';
import { offered, storyDefault } from '../src/ui.js';

const root = resolve(import.meta.dirname, '..'), out = resolve(root, 'test-results/screen');
await mkdir(out, {recursive:true});
await mkdir(resolve(root, 'assets/art'), {recursive:true});
const byId = new Map(nodes.map(n => [n.id, n]));
const paths = new Map([['returns', []]]);
for (const [id, path] of paths) {
  for (const choice of byId.get(id).choices) if (!paths.has(choice.to)) paths.set(choice.to, [...path, [id, choice.id]]);
}
/** A game standing in `target`, `back` lines before its choices. */
function gameAt(target, back = 0) {
  const game = new Game(nodes);
  for (const [, choice] of paths.get(target)) {
    while (game.line < game.node.lines.length) game.advance();
    game.choose(choice);
  }
  assert.equal(game.node.id, target);
  while (game.line < game.node.lines.length - back) game.advance();
  return game;
}
const saveAt = (target, back = 0) => ({...gameAt(target, back).serialize(), edition:2});
const plain = nodes.filter(n => paths.has(n.id) && !n.interaction && offered(n.choices).length > 1);
// two choices really on offer after this path, not just two in the script
const limited = plain.filter(n => n.seconds && offered(gameAt(n.id).choices).length > 1).sort((a, b) => a.seconds - b.seconds);
const timed = limited[0], roomy = limited.at(-1);
const quiet = plain.find(n => n.id === 'wake') ?? plain[0];
const three = plain.find(n => !n.seconds && offered(gameAt(n.id).choices).length === 3);
console.log('choice scenes:', quiet.id, '| timed:', timed?.id, timed?.seconds);

const server = createGameServer(resolve(root, 'dist'));
server.listen(0, '127.0.0.1');
await once(server, 'listening');
const url = 'http://127.0.0.1:' + server.address().port + '/';
const browser = await chromium.launch({channel:'chrome', headless:true, args:['--mute-audio']});
const results = [];

async function open({save, settings = {}, size = [1440, 810], block = false}) {
  const context = await browser.newContext({viewport:{width:size[0], height:size[1]}});
  const page = await context.newPage();
  page.setDefaultTimeout(75000);
  page.on('console', m => { if (['error', 'warning'].includes(m.type())) console.log(m.text().slice(0, 300)); });
  page.errors = [];
  page.on('pageerror', e => page.errors.push(e.message));
  await page.addInitScript(({save, settings}) => {
    if (save) localStorage.setItem('afterlight.game.v1', JSON.stringify(save));
    localStorage.setItem('afterlight.settings.v1', JSON.stringify(settings));
  }, {save, settings});
  page.on('response', r => { if (r.status() >= 400) console.log(r.status(), r.url().slice(url.length)); });
  if (block) await page.route('**/assets/voices/**', route => route.abort());
  await page.goto(url);
  return page;
}
const ready = page => page.waitForFunction(() => document.querySelector('canvas.film')?.dataset.ready);
const shot = async (page, name, wait = 3500) => {
  await page.waitForTimeout(wait);
  await page.screenshot({path:resolve(out, name + '.jpg'), type:'jpeg', quality:92});
};
const scene = page => page.locator('#screen').getAttribute('data-scene');
/** Choices on screen: inside the window, clear of each other and of faces, 1 left of 2, and readable. */
async function placedWell(page) {
  const [top, bottom] = await page.evaluate(() => { const r = document.querySelector('canvas.film').getBoundingClientRect(); return [r.top, r.bottom]; });
  for (const box of await page.locator('.dilemma .answer').all()) {
    const r = await box.boundingBox();
    assert.ok(r.y >= top && r.y + r.height <= bottom, `a choice is in the black bar: ${Math.round(r.y)}..${Math.round(r.y + r.height)}`);
  }
  const [boxes, width, height] = await page.evaluate(() => [[...document.querySelectorAll('.dilemma .answer')].map(el => {
    const r = el.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom];
  }), innerWidth, innerHeight]);
  assert.ok(boxes.length > 1);
  const faces = JSON.parse(await page.locator('.dilemma').getAttribute('data-faces'));
  console.log(width + 'x' + height, 'faces', JSON.stringify(faces), 'choices', JSON.stringify(boxes.map(b => b.map(Math.round))));
  assert.ok(boxes[0][0] + boxes[0][2] < width && boxes[1][0] + boxes[1][2] > width, '1 is not left of 2');
  for (const [i, a] of boxes.entries()) {
    assert.ok(a[0] >= 0 && a[1] >= 0 && a[2] <= width && a[3] <= height, 'choice off screen ' + a);
    for (const [who, x, y, r] of faces) {
      assert.ok(Math.hypot(x - Math.max(a[0], Math.min(x, a[2])), y - Math.max(a[1], Math.min(y, a[3]))) >= r, 'a choice covers ' + who);
    }
    for (const b of boxes.slice(i + 1)) assert.ok(a[2] <= b[0] || b[2] <= a[0] || a[3] <= b[1] || b[3] <= a[1], 'choices overlap');
  }
  // contrast of the words against the picture as it is behind them (95th percentile, so lamps count)
  const hide = await page.addStyleTag({content:'.dilemma .option,.dilemma .number{opacity:0!important}.dilemma .answer{transition:none!important}'});
  const behind = (await page.screenshot({type:'png'})).toString('base64');
  await hide.evaluate(el => el.remove());
  const worst = await page.evaluate(async png => {
    const image = new Image();
    image.src = 'data:image/png;base64,' + png;
    await image.decode();
    const canvas = Object.assign(document.createElement('canvas'), {width:image.width, height:image.height});
    const ctx = canvas.getContext('2d', {willReadFrequently:true});
    ctx.drawImage(image, 0, 0);
    const scale = image.width / innerWidth;
    const lum = ([r, g, b]) => [r, g, b].map(c => (c /= 255) <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4)
      .reduce((sum, c, i) => sum + c * [.2126, .7152, .0722][i], 0);
    return Math.min(...[...document.querySelectorAll('.dilemma .option > *, .dilemma .number')].map(el => {
      const r = el.getBoundingClientRect();
      const data = ctx.getImageData(r.left * scale, r.top * scale, r.width * scale, r.height * scale).data;
      const found = [];
      for (let i = 0; i < data.length; i += 16) found.push(lum([data[i], data[i + 1], data[i + 2]]));
      found.sort((a, b) => a - b);
      const ink = lum(getComputedStyle(el).color.match(/[\d.]+/g).slice(0, 3).map(Number));
      return (ink + .05) / (found[Math.floor(found.length * .95)] + .05);
    }));
  }, behind);
  console.log('lowest contrast behind a choice', worst.toFixed(1));
  assert.ok(worst >= 4.5, 'contrast ' + worst.toFixed(2));
}

/** A pad that is plugged in, and a way to press its buttons. */
async function gamepad(page) {
  await page.evaluate(() => {
    window.pad = {axes:[0, 0], buttons:Array.from({length:17}, () => ({pressed:false}))};
    navigator.getGamepads = () => [window.pad];
    window.dispatchEvent(new Event('gamepadconnected'));
  });
  return async button => {
    for (const pressed of [true, false]) {
      await page.evaluate(([button, pressed]) => { window.pad.buttons[button] = {pressed}; }, [button, pressed]);
      await page.waitForTimeout(250);
    }
  };
}

const steps = {
  async plate() {
    const page = await open({});
    await ready(page);
    await page.addStyleTag({content:'#surface{display:none}#shade{display:none}'});
    await page.waitForTimeout(3000);
    await page.screenshot({path:resolve(root, 'assets/art/loading.jpg'), type:'jpeg', quality:72});
  },
  async 'missing voice keeps the subtitle'() {
    const page = await open({save:saveAt(quiet.id, 2), block:true, settings:{subtitles:false}});
    await page.locator('[data-do=resume]').click();
    await page.locator('.subtitle').waitFor({state:'visible'});
    assert.equal(await page.locator('#notice').isHidden(), true, 'an error box appeared');
    const line = await page.locator('#screen').getAttribute('data-line');
    await page.locator('.dialogue').click();
    assert.notEqual(await page.locator('#screen').getAttribute('data-line'), line);
    assert.deepEqual(page.errors, []);
  },
  async 'keyboard choice and pause menu'() {
    const page = await open({save:saveAt(quiet.id), settings:{muted:true}});
    await page.locator('[data-do=resume]').click();
    await ready(page);
    await page.locator('.dilemma.placed').waitFor();
    await shot(page, 'choice');
    await placedWell(page);
    await page.keyboard.press('ArrowRight');
    await shot(page, 'choice-focus', 700);
    assert.equal(await page.locator('.dilemma .answer:focus').count(), 1);
    for (const [w, h] of [[1280, 720], [2560, 1080]]) {
      await page.setViewportSize({width:w, height:h});
      await shot(page, `choice-${w}`, 3000);
      await placedWell(page);
    }
    await page.setViewportSize({width:1280, height:720});
    await page.keyboard.press('Escape');
    await page.locator('#overlay [data-do=limits]').waitFor();
    await shot(page, 'pause', 900);
    assert.equal(await page.evaluate(() => document.activeElement.dataset.do), 'resume');
    await page.locator('#overlay [data-do=controls]').click();
    await shot(page, 'controls', 700);
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
    await page.locator('#overlay').waitFor({state:'hidden'});
    await page.keyboard.press('1');
    await page.waitForFunction(id => document.querySelector('#screen').dataset.scene !== id, quiet.id);
    assert.equal(await scene(page), offered(quiet.choices)[0].to);
    assert.deepEqual(page.errors, []);
  },
  async pictures() {
    for (const [name, node] of [['two', quiet], ['three', three], ['timed', roomy]]) {
      const page = await open({save:saveAt(node.id), size:[1920, 1080], settings:{muted:true, timers:name === 'timed' ? 'long' : 'normal'}});
      await page.locator('[data-do=resume]').click();
      await ready(page);
      await page.locator('.dilemma.placed').waitFor();
      await shot(page, name, 4000);
      await placedWell(page).catch(error => { process.exitCode = 1; console.log('FAIL', name, error.message.split('\n')[0]); });
      await page.context().close();
    }
  },
  async 'controller chooses'() {
    const page = await open({save:saveAt(quiet.id), settings:{muted:true}});
    const tap = await gamepad(page);
    await page.locator('[data-do=resume]').click();
    await page.locator('.dilemma.placed').waitFor();
    await tap(0); // the first press only shows where you are
    assert.equal(await scene(page), quiet.id);
    assert.equal(await page.locator('.dilemma .answer:focus').count(), 1);
    await tap(15);
    await tap(0);
    await page.waitForFunction(id => document.querySelector('#screen').dataset.scene !== id, quiet.id);
    assert.equal(await scene(page), offered(quiet.choices)[1].to);
  },
  async 'time limit ends in the story default'() {
    const page = await open({save:saveAt(timed.id), settings:{muted:true}});
    await page.locator('[data-do=resume]').click();
    await ready(page);
    await page.locator('.decision-timer').waitFor();
    await page.locator('.dilemma.placed').waitFor();
    await shot(page, 'timed', 2500);
    await page.waitForFunction(id => document.querySelector('#screen').dataset.scene !== id, timed.id, {timeout:(timed.seconds + 60) * 1000});
    assert.equal(await scene(page), storyDefault(timed.choices).to);
  },
  async 'time limits can be turned off'() {
    const page = await open({save:saveAt(timed.id), settings:{muted:true}});
    await page.locator('[data-do=resume]').click();
    await page.locator('.decision-timer').waitFor();
    await page.keyboard.press('Escape');
    const limits = page.locator('#overlay [data-do=limits]');
    while (!(await limits.textContent()).includes('Off')) await limits.click();
    await page.keyboard.press('Escape');
    await page.waitForTimeout((timed.seconds + 3) * 1000);
    assert.equal(await page.locator('.decision-timer').count(), 0);
    assert.equal(await scene(page), timed.id);
  },
};

steps['the radio keeps the same line'] = async () => {
  const radio = nodes.find(n => n.interaction === 'tuner' && paths.has(n.id));
  for (const [timers, lines] of [['normal', 1], ['off', 0]]) {
    const page = await open({save:saveAt(radio.id), settings:{muted:true, timers}});
    await page.locator('[data-do=resume]').click();
    await page.locator('.at-root').waitFor();
    assert.equal(await page.locator('.decision-timer').count(), lines, timers);
    assert.equal(await page.locator('.at-clock').count(), 0, 'a dial of its own');
    await ready(page);
    await shot(page, 'radio-' + timers, 1500);
    await page.context().close();
  }
};
// every way of choosing, with the time limit on and off
for (const timers of ['normal', 'off']) {
  steps[`inputs ${timers}: keyboard, mouse and controller choose`] = async () => {
    for (const input of ['keyboard', 'mouse', 'controller']) {
      const page = await open({save:saveAt(roomy.id), settings:{muted:true, timers}});
      const pad = input === 'controller' && await gamepad(page);
      await page.locator('[data-do=resume]').click();
      await page.locator('.dilemma.placed').waitFor();
      assert.equal(await page.locator('.decision-timer').count(), timers === 'off' ? 0 : 1, input);
      if (timers !== 'off') {
        const [w, h, inner] = await page.evaluate(() => {
          const r = document.querySelector('.decision-timer').getBoundingClientRect();
          return [r.width, r.height, innerWidth];
        });
        assert.ok(Math.abs(w - inner / 3) < 3 && h >= 2, `the line is ${w} x ${h}`);
      }
      if (input === 'keyboard') await page.keyboard.press('2');
      if (input === 'mouse') await page.locator('.dilemma .answer').nth(1).click();
      if (pad) { await pad(0); await pad(15); await pad(0); }
      await page.waitForFunction(id => document.querySelector('#screen').dataset.scene !== id, roomy.id);
      assert.equal(await scene(page), offered(roomy.choices)[1].to, input);
      console.log(' ', input, timers, 'chose');
      await page.context().close();
    }
  };
}
const only = process.env.ONLY?.split(',');
for (const [name, step] of Object.entries(steps)) {
  if (only && !only.some(part => name.includes(part))) continue;
  try { await step(); results.push('ok   ' + name); }
  catch (error) {
    results.push('FAIL ' + name + ': ' + error.message.split('\n').slice(0, 6).join(' / '));
    for (const page of browser.contexts().flatMap(c => c.pages())) {
      console.log('page errors:', page.errors.join(' | ') || 'none');
      await page.screenshot({path:resolve(out, 'fail-' + results.length + '.jpg'), type:'jpeg', quality:80}).catch(() => {});
    }
  }
  console.log(results.at(-1));
  for (const context of browser.contexts()) await context.close();
}
await browser.close();
server.close();
process.exit(results.some(r => r.startsWith('FAIL')) ? 1 : process.exitCode ?? 0);
