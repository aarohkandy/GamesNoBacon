// Exercise recoverable failures in a real browser. The damaged data is local
// to this new, isolated Playwright profile. Never load a player's save.
import { once } from 'node:events';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { Game } from '../src/engine.js';
import { nodes } from '../src/story/index.js';
import { createGameServer, gamePort } from '../scripts/server.mjs';
import { observeAudio, assertSilent } from './silence.mjs';

function until(id = null) {
  const game = new Game(nodes);
  for (let i=0; i<40 && !game.ended; i++) {
    while(game.line < game.node.lines.length) game.advance();
    if (id === null ? game.ended : game.node.id === id) return {...game.serialize(),edition:2};
    if (game.ended) break;
    game.choose(game.choices[0].id);
  }
  throw new Error('Unable to reach ' + id);
}

const server=createGameServer(resolve(import.meta.dirname,'../dist'));
server.listen(process.env.PORT ? gamePort(process.env.PORT) : 0,'127.0.0.1');
await once(server,'listening');
let browser;
try {
  browser=await chromium.launch({channel:'chrome',headless:true,args:['--mute-audio']});
  const page=await browser.newPage({viewport:{width:1280,height:720},reducedMotion:'reduce'});
  page.setDefaultTimeout(11000);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await observeAudio(page);
  await page.addInitScript(()=>{
    const get = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function(kind,...args) {
      return kind === 'webgl2' ? null : get.call(this,kind,...args);
    };
    if (!sessionStorage.getItem('seeded')) {
      localStorage.setItem('afterlight.game.v1','{broken');
      localStorage.setItem('afterlight.settings.v1',JSON.stringify({muted:false,volume:97,voices:true,motion:false,quality:'off'}));
      sessionStorage.setItem('seeded','yes');
    }
  });
  const scene=id=>page.locator('#screen[data-scene="'+id+'"]').waitFor();
  await page.goto('http://127.0.0.1:'+server.address().port+'/');
  await page.locator('.bad-save').waitFor();
  await page.locator('[data-do=new]').click();
  await page.locator('#confirm button[value=cancel]').click();
  assert.equal(await page.evaluate(()=>localStorage.getItem('afterlight.game.v1')),'{broken');
  await page.locator('[data-do=new]').click();
  await page.locator('#confirm button[value=ok]').click();
  await scene('returns');
  await page.keyboard.press('Space');
  await page.locator('#screen[data-scene=returns][data-line="1"]').waitFor();
  const voiced = await page.locator('[data-do=voices]').count();
  if (voiced) {
    await page.keyboard.press('v');
    await page.keyboard.press('v');
  }
  await page.keyboard.press('p');
  await page.keyboard.press('p');
  await assertSilent(page);
  await page.getByRole('button',{name:'Enable sound',exact:true}).click();
  assert.equal(await page.evaluate(()=>window.testContexts.length),1);
  let plays = 0;
  if (voiced) {
    await page.waitForFunction(()=>window.testVoices.at(-1)?.currentTime > .04);
    assert.equal(await page.evaluate(()=>window.testVoices.at(-1).volume),.97);
    await page.keyboard.press('Escape');
    plays = await page.evaluate(()=>window.testVoices.length);
    const sil = await page.evaluateHandle(()=>window.testVoices.at(-1));
    assert.equal(await sil.evaluate(clip=>clip.paused),true);
    await page.locator('#overlay [data-do=settings]').click();
    await page.locator('[data-pref=voices][data-val=true][aria-pressed=true]').click();
    await page.keyboard.press('Escape');
    await page.locator('#overlay [aria-label=Paused]').waitFor();
    assert.equal(await page.evaluate(()=>window.testVoices.length),plays,'settings restarted paused speech');
    assert.equal(await sil.evaluate(clip=>clip.paused),true);
    await page.keyboard.press('Escape');
    await page.waitForFunction(()=>window.testVoices.at(-1)?.paused === false);
    assert.equal(await page.evaluate(()=>window.testVoices.length),plays+1);
    assert.equal(await sil.evaluate(clip=>clip===window.testVoices.at(-1)),true,'resume replaced the Sil take');

    // Simulate a decode failure on the active line. The next take should
    // still play without the player having to turn speech back on.
    await sil.evaluate(clip=>clip.dispatchEvent(new Event('error')));
    assert.equal(await sil.evaluate(clip=>clip.paused),true);
    await sil.dispose();
    assert.equal(await page.getByRole('button',{name:'Mute dialogue (V)',exact:true}).isEnabled(),true);
  } else if (process.env.EXPECT_VOICES) assert.fail('Missing speech controls');
  await page.keyboard.press('Space');
  await page.keyboard.press('Space');
  if (voiced) {
    await page.locator('#screen[data-scene=returns][data-line="3"] .speaker').filter({hasText:'Mara'}).waitFor();
    await page.waitForFunction(count=>window.testVoices.length > count && window.testVoices.at(-1)?.currentTime > .04,plays+1);
    await page.keyboard.press('v');
    assert.equal(await page.evaluate(()=>window.testVoices.at(-1).paused),true);
    assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('afterlight.settings.v1')).voices),false);
    await page.locator('[data-do=voices]').click();
    await page.waitForFunction(()=>window.testVoices.at(-1)?.currentTime > .04);
    await page.keyboard.press('n');
    await page.locator('.an-section[aria-label="Transcript"]').click();
    const replay = page.locator('.an-replay').first();
    await replay.click();
    assert.equal(await replay.getAttribute('aria-pressed'),'true');
    await replay.click();
    assert.equal(await replay.getAttribute('aria-pressed'),'false');
    await replay.click();
    // History restoration can reuse the same document and the same audio graph.
    await page.evaluate(()=>{
      window.dispatchEvent(new PageTransitionEvent('pagehide',{persisted:true}));
      window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true}));
    });
    await page.getByRole('button',{name:'Enable sound',exact:true}).waitFor();
    assert.ok(await page.evaluate(()=>window.testVoices.every(clip=>clip.paused)));
    await page.getByRole('button',{name:'Enable sound',exact:true}).click();
    assert.equal(await page.evaluate(()=>window.testContexts.length),1);
    console.log('Decoded local speech, retained the paused take through settings, recovered after a failed line, muted and re-enabled dialogue.');
  }
  await page.keyboard.press('Space');
  await page.locator('.satchel').waitFor();
  for (const key of ['4','Enter','1','Enter']) await page.keyboard.press(key);
  await scene('notebook');
  await page.reload();
  await page.locator('[data-do=chart]').click();
  await page.locator('.ac-play[aria-label="Return to story"]').click();
  await scene('notebook');
  await assertSilent(page);
  console.log('Loud legacy settings, keyboard input and reload stayed silent until explicit opt-in.');

  async function restore(id) {
    await page.evaluate(save=>localStorage.setItem('afterlight.game.v1',JSON.stringify(save)),until(id));
    await page.reload({waitUntil:'domcontentloaded'});
    await page.locator('[data-do=resume]').click();
    await scene(id);
  }
  await restore('wick');
  await page.locator('#notice').filter({hasText:'3D graphics unavailable'}).waitFor();
  await page.locator('[data-choice=keep]').click();
  await scene('sealed');
  await page.clock.install();
  await restore('stairs');
  await page.locator('.decision-timer').waitFor();
  await page.keyboard.press('ArrowDown');
  await scene('stairs');
  await page.keyboard.press('Escape');
  await page.locator('#overlay [aria-label=Paused]').waitFor();
  await page.clock.fastForward(17000);
  await scene('stairs');
  await page.keyboard.press('Escape');
  await page.clock.fastForward(15000);
  await scene('undertow');
  await assertSilent(page);
  const readSave = ()=>page.evaluate(()=>JSON.parse(localStorage.getItem('afterlight.game.v1')));
  const local = await readSave();
  assert.equal(local.path.at(-1), 'late');

  // Simulate a different window ringing the bell and finishing the story
  // while this window is still reading the missed-bell scene.
  const other = until();
  assert.equal(other.endings.length,1);
  assert.ok(other.path.includes('pull'));
  await page.evaluate(save=>localStorage.setItem('afterlight.game.v1',JSON.stringify(save)),other);
  await page.locator('#screen .dialogue').click();
  await page.locator('#screen[data-scene=undertow][data-line="1"]').waitFor();
  const merged = await readSave();
  assert.deepEqual(merged.path,local.path);
  assert.equal(merged.line,1);
  const restored = new Game(nodes,merged);
  assert.deepEqual(restored.discoveries.stairs.sort(),['late','pull']);
  assert.deepEqual(restored.endings,other.endings);
  assert.deepEqual(restored.serialize().endingPaths,other.endingPaths);
  console.log('A second window’s completed route survived while the active window advanced in Undertow.');
  assert.deepEqual(errors,[]);
  console.log('Recovered corrupt save, keyboard investigation, chart resume, WebGL fallback, paused timer and missed-bell outcome all passed.');
  await page.close();

  // Two real tabs resume the same last decision. Completing a different
  // ending in each must keep both discoveries across a fresh load.
  const shared = await browser.newContext({reducedMotion:'reduce'});
  const first = await shared.newPage();
  const second = await shared.newPage();
  const origin = 'http://127.0.0.1:'+server.address().port+'/';
  await first.goto(origin);
  await first.evaluate(save=>localStorage.setItem('afterlight.game.v1',JSON.stringify(save)),until('pump-pilot'));
  for (const tab of [first, second]) {
    tab.on('pageerror',e=>errors.push(e.message));
    await tab.goto(origin);
    await tab.locator('[data-do=resume]').click();
    await tab.locator('#screen[data-scene="pump-pilot"] .answers').waitFor();
  }
  for (const [tab, choice] of [[first,'palm'], [second,'mark']]) {
    await tab.locator('[data-choice="'+choice+'"]').click();
    const ending = nodes.find(node=>node.id==='pump-'+choice);
    for (let i=0; i<ending.lines.length; i++) {
      await tab.locator('#screen[data-scene="'+ending.id+'"][data-line="'+i+'"]').waitFor();
      await tab.keyboard.press('Space');
    }
    await tab.locator('.finale h1').filter({hasText:ending.title}).waitFor();
  }
  await first.reload();
  await first.locator('[data-do=resume]').click();
  await first.locator('.ending-progress').filter({hasText:'02 / 81'}).waitFor();
  const both = new Game(nodes, await first.evaluate(()=>JSON.parse(localStorage.getItem('afterlight.game.v1'))));
  assert.deepEqual(both.discoveries['pump-pilot'].sort(),['mark','palm']);
  assert.deepEqual(both.endings.sort(),['pump-mark','pump-palm']);
  assert.equal(both.node.id,'pump-mark');
  await shared.close();
  console.log('Two Chrome tabs kept both final decisions and restored the latest ending.');

  // A fresh profile may support reads but reject every autosave. Returning to
  // the title must not discard this window's only copy of the current line.
  const fresh = await browser.newPage({viewport:{width:1280,height:720},reducedMotion:'reduce'});
  await observeAudio(fresh);
  fresh.setDefaultTimeout(11000);
  fresh.on('pageerror',e=>errors.push(e.message));
  await fresh.addInitScript(()=>{
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = function(key,value) {
      if (this === localStorage && key === 'afterlight.game.v1') {
        throw new DOMException('No room for autosave','QuotaExceededError');
      }
      return write.call(this,key,value);
    };
  });
  await fresh.goto('http://127.0.0.1:'+server.address().port+'/');
  assert.equal(await fresh.evaluate(()=>localStorage.getItem('afterlight.game.v1')),null);
  await assertSilent(fresh);
  await fresh.locator('[data-do=sound]').click();
  await fresh.getByRole('button',{name:'Mute sound',exact:true}).click();
  await fresh.reload();
  await fresh.locator('[data-do=settings]').click();
  const slider = fresh.getByRole('slider',{name:'Volume'});
  assert.equal(await slider.inputValue(),'0');
  await assertSilent(fresh);
  await slider.press('ArrowRight');
  assert.equal(await fresh.evaluate(()=>window.testContexts.length),1);
  await slider.press('Home');
  await fresh.keyboard.press('Escape');
  await fresh.getByRole('button',{name:'Enable sound',exact:true}).waitFor();
  await fresh.locator('[data-do=new]').click();
  await fresh.locator('#notice').filter({hasText:'Autosave unavailable'}).waitFor();
  await fresh.locator('#screen .dialogue').click();
  await fresh.locator('#screen[data-scene=returns][data-line="1"]').waitFor();
  await fresh.locator('#screen .dialogue').click();
  const line = fresh.locator('#screen[data-scene="returns"][data-line="2"] .spoken');
  const words = await line.textContent();
  const resume = fresh.locator('#screen [data-do=resume]').filter({hasText:'Continue'});
  async function returnToMenu() {
    await fresh.locator('#hud [data-do=pause]').click();
    await fresh.locator('#overlay [data-do=home]').click();
    await resume.waitFor();
  }
  await returnToMenu();
  await resume.click();
  assert.equal(await line.textContent(),words);
  await returnToMenu();
  await fresh.locator('#screen [data-do=new]').click();
  await fresh.locator('#confirm[open] button[value=cancel]').click();
  await resume.click();
  assert.equal(await line.textContent(),words);
  assert.equal(await fresh.evaluate(()=>localStorage.getItem('afterlight.game.v1')),null);
  assert.deepEqual(errors,[]);
  console.log('With autosave blocked, Continue and canceling New story both preserved the exact line.');
} finally {
  await browser?.close();
  await new Promise(done=>server.close(done));
}
