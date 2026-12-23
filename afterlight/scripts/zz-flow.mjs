// Continue, lines and answers through the real page until an ending. Server only.
import { once } from 'node:events';
import { resolve } from 'node:path';
import { createGameServer } from './server.mjs';
import { createRequire } from 'node:module';
const root=resolve(import.meta.dirname,'..');
const {chromium}=createRequire(resolve(root,'package.json'))('playwright');
const server=createGameServer(resolve(root,'dist')); server.listen(0,'127.0.0.1'); await once(server,'listening');
const url='http://127.0.0.1:'+server.address().port+'/';
const browser=await chromium.launch({args:['--mute-audio']});
const page=await browser.newPage({viewport:{width:640,height:360},reducedMotion:'reduce'}); page.setDefaultTimeout(200000);
const errors=[]; page.on('pageerror',e=>errors.push(e.message));
await page.addInitScript(()=>{if(!localStorage.getItem('afterlight.settings.v1'))localStorage.setItem('afterlight.settings.v1',JSON.stringify({muted:true,quality:'low',timers:'off'}))});
const T=Date.now(), at=()=>((Date.now()-T)/1000).toFixed(0)+'s';
const state=()=>page.evaluate(()=>({scene:document.querySelector('#screen')?.dataset.scene,ready:document.querySelector('canvas.film')?.dataset.ready,end:!!document.querySelector('#screen [data-do=retry]'),cover:!!document.querySelector('.world-loading')}));
await page.goto(url);
await page.locator('[data-do=new]').click(); console.log(at(),'Begin');
const seen=new Set(); let stuck=Date.now(), last='', reloaded=false, ready=new Set();
while(Date.now()-T<1000*780){
  await page.waitForTimeout(500);
  const s=await state(); if(s.scene&&!seen.has(s.scene)){seen.add(s.scene); console.log(at(),seen.size,s.scene,s.ready,s.cover?'loading':'')}
  if(s.ready)ready.add(s.ready);
  if(s.end){console.log(at(),'ENDING',s.scene);break}
  if(seen.size>=4&&!reloaded){reloaded=true; await page.reload(); await page.locator('[data-do=resume]').click(); console.log(at(),'reload + Continue'); await page.waitForTimeout(3000); console.log(at(),'after Continue',JSON.stringify(await state())); continue}
  // the radio: the same arrow keys a player uses, then hold still
  if(await page.locator('#screen').innerText().then(t=>/SHORTWAVE/i.test(t),()=>false)){
    for(let i=0;i<60&&(await state()).scene===s.scene;i++){ await page.keyboard.press(i<30?'ArrowRight':'ArrowLeft'); await page.waitForTimeout(1200); }
    continue;
  }
  const key=await page.evaluate(()=>{const q=x=>[...document.querySelectorAll(x)].find(e=>e.offsetParent!==null&&!e.disabled);
    const b=q('.walk-skip')||q('#screen [data-choice]')||q('#screen .dialogue')||q('#screen button:not([data-do=chart])'); const k=document.querySelector('#screen')?.innerText.slice(0,200); b?.click(); return k});
  if(key!==last){last=key;stuck=Date.now()} else if(Date.now()-stuck>90000){console.log(at(),'STUCK',JSON.stringify(await state()),key);break}
}
console.log('scenes',seen.size,'film ready values',[...ready].join(' '),'errors',errors.join(' / ')||'none');
await browser.close(); server.close();
