// Run against npm start. No camera permission is requested from macOS.
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { setTimeout as delay } from 'node:timers/promises'
import { chromium } from 'playwright'
import { GEAR } from '../tactical/shared/gear.js'
import { RULES } from '../tactical/shared/rules.js'

const origin=new URL(process.env.TACTICAL_URL || 'http://localhost:4783').origin
assert.ok(['localhost','127.0.0.1'].includes(new URL(origin).hostname))
await mkdir('.cache',{recursive:true})
// A queued check may start during npm start's build before the HTTP listener exists.
for(let attempts=0;;attempts++){
  const response=await fetch(origin+'/api/info').catch(()=>null)
  if(response?.ok)break
  if(attempts>=30)throw Error('Start Parallax at '+origin+' before running this test.')
  await delay(300)
}
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader','--mute-audio']})
try{
  for(const arena of process.env.ARENA ? [process.env.ARENA] : ['cape','ridge','bay', 'quad']){
    const page=await browser.newPage({viewport:{width:1440,height:810},deviceScaleFactor:1})
    const errors=[],external=[]
    const shot=async name=>{
      await page.screenshot({path:'.cache/'+arena+'-v2-'+name+'.jpg',quality:96,timeout:25000})
    }
    const state=()=>page.evaluate(()=>window.__PARALLAX_TEST__.game())
    const screen=async s=>page.waitForFunction(s=>window.__PARALLAX_TEST__?.game().screen===s,s,{timeout:s==='title'?60000:15000})
    const press=k=>page.keyboard.press(k)
    const click=css=>page.locator(css).first().click({timeout:7000})
    const wait=ms=>page.waitForTimeout(ms)
    page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(origin+'/'))external.push(r.url())})
    page.on('pageerror',e=>{errors.push(e.message);console.error('Client error',e.message)})
    page.on('console',m=>{
      if(m.type()==='error'){console.error('WebGL or app error',m.text().slice(0,1800));errors.push(m.text().slice(0,160))}
    })
    await page.addInitScript(()=>{
      window.permissionAttempts=0
      navigator.mediaDevices.getUserMedia=async ()=>{
        window.permissionAttempts++
        throw new DOMException('Simulated denial','NotAllowedError')
      }
    })
    await page.goto(origin+'/?qa=1&arena='+arena)
    try {await screen('title')} catch (error) {
      console.error('Unavailable title',await page.locator('body').innerText({timeout:2000}))
      await shot('startup-error')
      throw error
    }
    await wait(850)
    assert.equal((await state()).arena,arena)
    assert.equal(await page.evaluate(()=>window.permissionAttempts),0)
    await shot('title')
    if(arena==='cape'){
      await page.waitForTimeout(2200)
      await shot('approach')
    }
    await click('[data-team="a"]')
    if(arena==='cape'){
      await click('#camera-practice')
      assert.equal(await page.evaluate(()=>window.permissionAttempts),0)
      await click('#setup-start')
      await page.waitForFunction(()=>window.__PARALLAX_TEST__.snapshot().camera==='denied')
      await click('[data-motion="keyboard"]')
      await screen('practice')
      assert.equal((await state()).roster,undefined,'Keyboard fallback must stay in the requested range')
      await press('Escape')
      await screen('title')
      await click('#play-camera')
      await page.waitForFunction(()=>window.__PARALLAX_TEST__.snapshot().camera==='denied')
      await wait(280)
      await shot('denied')
      assert.equal(await page.evaluate(()=>window.__PARALLAX_TEST__.snapshot().fallbackPlayable),true)
      await click('[data-motion="keyboard"]')
    }else await click('#play')
    await screen('play')
    await wait(680)
    const initial=await state()
    assert.equal(initial.roster,10)
    assert.equal(initial.phase,'buy')
    assert.equal(initial.team,'a')
    assert.equal(initial.energy,GEAR.pulse.mag)
    assert.equal(await page.locator('#health').textContent(),String(RULES.maxHealth))
    assert.equal(await page.locator('#reserve').textContent(),'/ '+GEAR.pulse.reserve)
    await shot('spawn')
    await press('b')
    await screen('buy')
    await shot('buy')
    await click('[data-buy="vector"]')
    await click('[data-buy="armor"]')
    await page.waitForFunction(()=>window.__PARALLAX_TEST__.game().armor===100)
    await press('b')
    await screen('play')
    await wait(250)
    assert.equal((await state()).item,'vector')
    assert.equal((await state()).energy,GEAR.vector.mag)
    assert.equal(await page.locator('#reserve').textContent(),'/ '+GEAR.vector.reserve)
    await shot('vector')
    await page.keyboard.down('Tab')
    await page.locator('#scores').waitFor({state:'visible'})
    await shot('scores')
    await page.keyboard.up('Tab')
    await press('Escape')
    await screen('pause')
    await shot('pause')
    if(arena==='cape'){
      const before=await state()
      await click('#swap-controls')
      await page.waitForFunction(()=>window.__PARALLAX_TEST__.snapshot().camera==='denied')
      await click('[data-motion="cancel"]')
      await screen('pause')
      assert.equal((await state()).item,before.item)
      assert.equal((await state()).credits,before.credits)
    }
    const timer=(await state()).remaining
    await wait(450)
    assert(Math.abs(timer-(await state()).remaining)<.5,'Solo timer must stop in pause')
    await click('#resume')
    await screen('play')
    await page.waitForFunction(()=>window.__PARALLAX_TEST__.game().phase==='live',null,{timeout:35000})
    await page.keyboard.down('w')
    await page.waitForFunction(()=>window.__PARALLAX_TEST__.game().z<26,null,{timeout:9000})
    await shot('squad')
    await page.keyboard.up('w')
    await page.keyboard.down('f')
    await page.waitForFunction(mag=>window.__PARALLAX_TEST__.game().energy<=mag-3,GEAR.vector.mag,{timeout:3500})
    await shot('action')
    await page.keyboard.up('f')
    await press('r')
    await page.waitForFunction(mag=>window.__PARALLAX_TEST__.game().energy===mag,GEAR.vector.mag,{timeout:5500})
    await shot('live')
    await page.keyboard.down('ArrowRight')
    await page.waitForFunction(()=>window.__PARALLAX_TEST__.game().yaw< -2.78,null,{timeout:5000})
    await page.keyboard.up('ArrowRight')
    await shot('rear')
    await page.keyboard.down('ArrowLeft')
    await page.waitForFunction(()=>window.__PARALLAX_TEST__.game().yaw>1.43,null,{timeout:5500})
    await page.keyboard.up('ArrowLeft')
    await wait(220)
    await shot('west')
    console.log('Progression verified',arena,await state())
    assert.deepEqual(errors,[])
    assert.deepEqual(external,[])
    await page.close()
  }
}finally{await browser.close()}
