// Use only normal controls to inspect a squad member, the rear dock and live graphics changes.
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright'

const origin=new URL(process.env.TACTICAL_URL || 'http://localhost:4783').origin
assert.ok(['localhost','127.0.0.1'].includes(new URL(origin).hostname))
await mkdir('.cache',{recursive:true})
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--mute-audio']})
try{
  const page=await browser.newPage({viewport:{width:1440,height:810},deviceScaleFactor:1})
  const bad=[],assets=[]
  page.on('pageerror',e=>bad.push(e.message))
  page.on('console',m=>{if(m.type()==='error'){bad.push(m.text().slice(0,600));console.error(bad.at(-1))}})
  page.on('response',r=>{if(new URL(r.url()).pathname.startsWith('/models/'))assets.push(r.url().split('/').pop())})
  const shot=name=>page.screenshot({path:'.cache/live-'+name+'.jpg',quality:96})
  const state=()=>page.evaluate(()=>window.__PARALLAX_TEST__.game())
  const click=id=>page.locator(id).first().click()
  const turn=async (key,until)=>{
    await page.keyboard.down(key)
    try {await page.waitForFunction(until,null,{timeout:7500})}
    finally{await page.keyboard.up(key)}
    await page.waitForTimeout(140)
  }
  const home=await page.goto(origin+'/?qa=1',{timeout:60000})
  assert.match(home.headers()['content-type'],/charset=utf-8/i)
  await page.waitForFunction(()=>window.__PARALLAX_TEST__?.game().screen==='title',null,{timeout:60000})
  await page.waitForTimeout(1650)
  await shot('carrier-menu')
  const capable=await page.evaluate(()=>navigator.hardwareConcurrency>=10 && /Macintosh/.test(navigator.userAgent))
  assert.equal((await state()).quality,capable?'high':'medium')
  await click('[data-team="a"]')
  await click('#play')
  await page.waitForFunction(()=>window.__PARALLAX_TEST__.game().screen==='play')
  await page.waitForFunction(()=>window.__PARALLAX_TEST__.game().remaining<9.36,null,{timeout:15000})
  await shot('skiff')
  await turn('ArrowUp',()=>window.__PARALLAX_TEST__.game().pitch>.59)
  await shot('carrier')
  await turn('ArrowDown',()=>window.__PARALLAX_TEST__.game().pitch<.015)
  await turn('ArrowRight',()=>window.__PARALLAX_TEST__.game().yaw< -1.94)
  await shot('operator')
  await turn('ArrowRight',()=>window.__PARALLAX_TEST__.game().yaw< -3.00)
  await shot('dock')
  await page.keyboard.press('Escape')
  await page.locator('#resume').waitFor({state:'visible'})
  const dimensions={}
  for(const quality of ['low','high','medium']){
    await click('#pause [data-open="settings"]')
    await page.selectOption('#quality',quality)
    await page.waitForFunction(q=>window.__PARALLAX_TEST__.game().quality===q,quality)
    await click('#settings .primary')
    const sample=await state()
    dimensions[quality]=sample.width
    await click('#resume')
    await page.waitForTimeout(410)
    await shot('graphics-'+quality)
    await page.keyboard.press('Escape')
    await page.locator('#resume').waitFor({state:'visible'})
  }
  assert(dimensions.low<dimensions.medium)
  await click('#leave')
  await page.waitForFunction(()=>window.__PARALLAX_TEST__.game().screen==='title')
  await click('#map-next')
  await page.waitForFunction(()=>window.__PARALLAX_TEST__?.game().arena==='ridge',null,{timeout:45000})
  await page.waitForTimeout(350)
  await shot('district-menu')
  assert.deepEqual(assets.sort(),['kestrel.glb','tern.glb'])
  assert.deepEqual(bad,[])
  console.log('Live deployment, quality changes, return and map switch passed.',dimensions)
}finally{await browser.close()}
