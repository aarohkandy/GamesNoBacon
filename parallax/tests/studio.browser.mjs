// Headless and isolated. Never use the host's physical webcam for QA.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
const base=new URL(process.env.STUDIO_URL||'http://127.0.0.1:4896/studio.html')
assert(['127.0.0.1','localhost'].includes(base.hostname))
const shots='.cache/studio'
await mkdir(shots,{recursive:true})
const args=['--mute-audio','--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream']
const fixture=process.env.STUDIO_SQUATS
if(fixture)args.push('--use-file-for-fake-video-capture='+fixture)
const browser=await chromium.launch({channel:'chrome',headless:true,args})
try{
  const page=await browser.newPage({viewport:{width:1512,height:920}})
  const errors=[]
  page.on('request',r=>{if(/^https?:/.test(r.url())&&new URL(r.url()).origin!==base.origin)errors.push('External request')})
  page.on('pageerror',e=>errors.push(e.message))
  page.on('response',r=>{if(r.status()>=400)errors.push(r.url())})
  const state=()=>page.evaluate(()=>JSON.parse(window.render_game_to_text()))
  const shot=name=>page.screenshot({path:shots+'/'+name+'.jpg',quality:94})
  const pick=async index=>{
    await page.locator('#motion').selectOption({index})
    await page.waitForTimeout(200)
  }
  const view=async name=>{await page.locator('[data-view="'+name+'"]').click();await page.waitForTimeout(175)}
  await page.goto(base.href)
  await page.waitForFunction(()=>window.render_game_to_text)
  await page.waitForTimeout(420)
  assert.equal((await state()).mode,'demo')
  assert.equal(await page.locator('video').evaluate(v=>!!v.srcObject),false)
  await shot('follow')
  await view('eyes')
  await shot('eyes')
  await view('orbit')
  await page.mouse.move(600,400)
  await page.mouse.down()
  await page.mouse.move(100,375,{steps:9})
  await page.mouse.up()
  await shot('orbit')
  await view('follow')
  for(const index of [1,2]){
    await pick(index)
    await page.evaluate(()=>window.advanceTime(1850))
    const s=await state()
    console.log(s.motion,s.steps,s.speed,s.z)
    assert(s.steps>=2&&s.z<3.97)
    await shot(index===1?'walk':'run')
  }
  await pick(3)
  await view('eyes')
  await page.waitForFunction(()=>JSON.parse(window.render_game_to_text()).lean>28)
  await shot('peek')
  const leaning=await state()
  await page.waitForFunction(()=>JSON.parse(window.render_game_to_text()).lean< -26)
  const covered=await state()
  assert(leaning.eye[0]-covered.eye[0]>.5)
  await shot('cover')
  await pick(4)
  await page.waitForFunction(()=>JSON.parse(window.render_game_to_text()).eye[1]<1.2)
  await shot('duck')
  await pick(5)
  await view('follow')
  await page.waitForFunction(()=>JSON.parse(window.render_game_to_text()).x>.44)
  assert.equal((await state()).steps,0)
  await page.keyboard.press('r')
  await pick(0)
  await page.locator('#help').click()
  await shot('guide')
  await page.keyboard.press('Escape')
  await page.setViewportSize({width:390,height:844})
  await shot('mobile')
  await page.setViewportSize({width:1280,height:800})
  if(fixture){
    await page.locator('#camera').click()
    await page.waitForFunction(()=>JSON.parse(window.render_game_to_text()).ready,null,{timeout:24000})
    const samples=[]
    for(let i=0;i<46;i++){
      await page.waitForTimeout(140)
      const s=await state()
      if(s.ready)samples.push(s)
    }
    const heights=samples.map(s=>s.eye[1])
    const minimum=Math.min(...heights),maximum=Math.max(...heights)
    console.log('Squat replay',samples.length,'measurements',minimum,maximum,'eye heights',Math.max(...samples.map(s=>s.steps)),'steps')
    assert(samples.length>31 && minimum<1.32 && maximum>1.46 && maximum<1.94)
    assert(samples.every(s=>s.steps===0&&s.speed===0))
    for(const [index,x,z] of [[1,-1.02,-.22],[2,1.8,3.13],[0,0,4]]){
      await page.locator('#station').selectOption({index})
      await page.waitForTimeout(125)
      const s=await state()
      assert(Math.abs(s.x-x)<.7 && Math.abs(s.z-z)<.02 && s.speed===0)
    }
    await page.locator('#camera').click()
    assert.equal(await page.locator('video').evaluate(v=>v.srcObject),null)
  }
  await page.evaluate(()=>{navigator.mediaDevices.getUserMedia=async()=>{throw new DOMException('Denied','NotAllowedError')}})
  await page.locator('#camera').click()
  await page.waitForFunction(()=>document.getElementById('notice').innerText.includes('denied'))
  await shot('denied')
  assert.equal((await state()).mode,'demo')
  assert.deepEqual(errors,[])
  console.log('Studio browser checks passed')
}finally{await browser.close()}
