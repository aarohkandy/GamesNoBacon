// Real render check for a specific authored scene. Seed only decisions through
// Game, then resume normally. Capture actual pixels in a single Chrome process.
import { once } from 'node:events';
import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { Game } from '../src/engine.js';
import { isWorld } from '../src/worlds.js';
import { nodes } from '../src/story/index.js';
import { createGameServer, gamePort } from '../scripts/server.mjs';
import { observeAudio, assertSilent } from './silence.mjs';

const root=resolve(import.meta.dirname,'..');
const target=process.argv[2] || 'wick';
const width=Number(process.env.WIDTH || 1440);
const height=Number(process.env.HEIGHT || 810);
const dir=resolve(root,'test-results/screens');
await mkdir(dir,{recursive:true});
const game = new Game(nodes);
for (let i=0; i<40 && game.node.id!==target; i++) {
  if (game.node.ending) break;
  while (game.line < game.node.lines.length) game.advance();
  const circuit = {spire:'air',pump:'engine',ferry:'water'}[target.split('-')[0]];
  const choice = game.choices.find(c=>c.to === target) ||
    (target==='authority' && game.node.id==='archive' && game.choices.find(c=>c.id==='receipt')) ||
    (game.node.id === 'switch' && game.choices.find(c=>c.id === circuit)) || game.choices[0];
  game.choose(choice.id);
}
assert.equal(game.node.id,target,'Unable to reach this scene along the first-choice path');
while(game.line<game.node.lines.length) game.advance();
const server=createGameServer(resolve(root,'dist'));
server.listen(process.env.PORT ? gamePort(process.env.PORT) : 0,'127.0.0.1');
await once(server,'listening');
let browser;
try {
  browser=await chromium.launch({channel:'chrome',headless:true,args:['--mute-audio']});
  const context=await browser.newContext({viewport:{width,height},deviceScaleFactor:1});
  const page=await context.newPage();
  await observeAudio(page);
  page.setDefaultTimeout(22000);
  const errors=[];
  page.on('pageerror',e=>{errors.push(e.message);console.error(e);});
  page.on('console',m=>{
    if (m.type()==='error') errors.push(m.text());
    if (['error','warning'].includes(m.type())) console.log(m.text().slice(0,650));
  });
  page.on('response',r=>{if (r.status()>=400) errors.push(r.url());});
  await page.addInitScript(({save,quality})=>{
    localStorage.setItem('afterlight.game.v1',JSON.stringify(save));
    localStorage.setItem('afterlight.settings.v1',JSON.stringify({quality,muted:false,volume:100,voices:true}));
  },{save:{...game.serialize(),edition:2}, quality:process.env.QUALITY || 'high'});
  await page.goto('http://127.0.0.1:'+server.address().port+'/');
  await page.locator('[data-do=resume]').click();
  async function capture(name,ms=800) {
    await page.waitForTimeout(ms);
    await page.screenshot({path:resolve(dir,(process.env.PREFIX||'')+name+'.jpg'),type:'jpeg',quality:95});
    console.log('Captured',name);
  }
  if (isWorld(game.node.interaction)) {
    await page.locator('.live-world.ready').waitFor();
    await page.waitForFunction(()=>document.querySelector('canvas.viewfinder')?.width>100);
  }
  if (target === 'authority') {
    await page.locator('.authority-ui[data-mode="survey"]').waitFor({state:'attached'});
  }
  await capture('live-'+target,1400);
  if (target === 'authority') {
    const desk = page.locator('.authority-ui');
    await page.locator('[data-choice="sign"]').click();
    await page.locator('.authority-ui[data-mode="writing"]').waitFor({state:'attached'});
    assert.ok(await page.locator('.auth-hint').evaluate(el=>el===document.activeElement),
      'Space pressed immediately after pickup must reach the pen');
    await page.keyboard.down('Space');
    try {
      await page.waitForFunction(() => Number(document.querySelector('.authority-ui')?.dataset.progress) > 0);
      await page.keyboard.press('Escape');
      await page.locator('#overlay [aria-label="Paused"]').waitFor();
      const ink = Number(await desk.getAttribute('data-progress'));
      assert.ok(ink > 0 && ink < 1, 'pause missed the pen stroke');
      await page.waitForTimeout(300);
      assert.equal(Number(await desk.getAttribute('data-progress')),ink,'writing continued while paused');
      await page.keyboard.press('Escape');
      await page.locator('#overlay').waitFor({state:'hidden'});
      await page.waitForTimeout(300);
      assert.equal(Number(await desk.getAttribute('data-progress')),ink,'the old Space hold resumed after pause');
    } finally {
      await page.keyboard.up('Space');
    }
    await page.locator('[data-write]').click();
    await page.locator('.authority-ui[data-mode="signed"]').waitFor({state:'attached'});
    assert.match(await page.locator('.auth-hint').textContent(),/Venn first/);
    await capture('live-signed');
    await page.locator('[data-put-back]').click();
    await page.locator('.authority-ui[data-mode="survey"]').waitFor({state:'attached'});
    await page.keyboard.press('1');
    await page.locator('.authority-ui[data-mode="writing"]').waitFor({state:'attached'});
    await capture('live-writing');
    await page.mouse.move(width*.29,height*.55);
    await page.mouse.down();
    await page.mouse.move(width*.72,height*.68,{steps:10});
    await page.mouse.up();
    await page.locator('.authority-ui[data-mode="signed"]').waitFor({state:'attached'});
    await capture('live-drag');
    await page.keyboard.press('Backspace');
    await page.locator('[data-choice="sign"]:focus').waitFor();
    await page.locator('[data-choice="refuse"]').click();
    await page.locator('#screen[data-scene="refusal"]').waitFor();
    console.log('Receipt pause, assisted signing, drag, put-back and refusal passed.');
  }
  if(game.node.interaction === 'harbor' && process.env.MANUAL) {
    await page.locator('[data-sail]').click();
    const steering = page.locator('.gate-message span');
    const distance = page.locator('.distance span');
    await page.keyboard.down('w');
    if (process.env.MANUAL === 'ground') {
      await page.keyboard.down('d');
      await page.locator('.gate-progress .missed').nth(1).waitFor({timeout:45000});
      await page.keyboard.up('d');
      await page.keyboard.up('w');
      await capture('live-grounding',50);
      await page.locator('[data-pilot]').click();
      await page.locator('[data-pilot]').click();
      await page.locator('#screen[data-scene="cables"]').waitFor();
    } else {
      for (const [i,key] of ['a','d','a'].entries()) {
        await page.keyboard.down(key);
        await steering.filter({hasText:'Hold course'}).waitFor({timeout:16000});
        await page.keyboard.up(key);
        await page.locator('.gate-progress .passed').nth(i).waitFor({timeout:16000});
        if (i===0) {
          await page.keyboard.up('w');
          await page.keyboard.press('Escape');
          const before = await distance.textContent();
          await page.waitForTimeout(400);
          assert.equal(await distance.textContent(),before);
          await page.keyboard.press('Escape');
          await page.keyboard.down('w');
        }
        if (i===1) await capture('live-under-bridge',80);
      }
      await page.keyboard.up('w');
      await page.locator('#screen[data-scene="mooring"]').waitFor({timeout:30000});
    }
    console.log('Manual voyage outcome',await page.locator('#screen').getAttribute('data-scene'));
  }
  if(game.node.interaction==='lantern') {
    await page.locator('[data-inspect="2"]').click();
    await capture('live-wax',1000);
    await page.locator('[data-inspect="1"]').click();
    await capture('live-plate',1000);
    await page.locator('[data-inspect="0"]').click();
    await page.mouse.move(.66*width,.54*height);
    await page.mouse.down();
    await page.mouse.move(.53*width,.61*height,{steps:5});
    await page.mouse.up();
    await capture('live-turn',700);
    await page.locator('[data-choice="listen"]').click();
    await page.locator('#screen[data-scene="recording"]').waitFor();
  }
  if (game.node.interaction === 'searchlight') {
    for (const id of ['baths','bridge','nine']) {
      const button = page.locator('[data-signal="'+id+'"]');
      await button.click();
      await page.locator('[data-signal="'+id+'"].heard').waitFor();
      await capture('live-call-'+id,220);
    }
    await page.locator('[data-light-action="choose"]').click();
    await page.locator('[data-light-action="cancel"]').click();
    await page.keyboard.press('2');
    await page.locator('[data-signal="bridge"][aria-pressed="true"]').waitFor();
    await page.locator('[data-light-action="choose"]').click();
    await page.locator('[data-light-action="confirm"]').click();
    await page.locator('#screen[data-scene="ferry-bridge"]').waitFor();
  }
  if (game.node.interaction === 'broadcast') {
    await page.locator('.broadcast-desk [data-line="green"]').click();
    await capture('live-green',1000);
    await page.keyboard.press('3');
    await capture('live-black',1000);
    await page.locator('[data-transmit]').click();
    await capture('live-transmit',800);
    await page.locator('[data-transmit]').click();
    await page.locator('#screen[data-scene="spire-pledge"]').waitFor();
  }
  if (game.node.interaction === 'manifold') {
    await page.locator('.mf-option[data-line=draw]').focus();
    await page.keyboard.press('Enter');
    await page.keyboard.press('2');
    await page.keyboard.press('ArrowRight');
    await page.locator('.mf-option[data-line=wheel]:focus').waitFor();
    await capture('live-seawheel',1000);
    await page.keyboard.down('Space');
    try { await page.locator('[data-send-pressure]:enabled').waitFor(); }
    finally { await page.keyboard.up('Space'); }
    await capture('live-seawheel-pressure',220);
    await page.keyboard.press('Enter');
    await page.locator('#screen[data-scene="pump-wheel"]').waitFor();
  }
  await assertSilent(page);
  assert.deepEqual(errors,[]);
} finally {
  await browser?.close();
  await new Promise(done=>server.close(done));
}
