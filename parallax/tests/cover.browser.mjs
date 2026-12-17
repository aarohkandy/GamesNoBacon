// Capture the real animated title camera and live match at full native resolution.
// No renderer edits, still backgrounds, compositing, or player-state manipulation.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { mkdir } from 'node:fs/promises'
await mkdir('.cache',{recursive:true})
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--mute-audio']})
try{
  const page=await browser.newPage({viewport:{width:1920,height:1080},deviceScaleFactor:1})
  const issues=[]
  page.on('console',m=>{if(m.type()==='error')issues.push(m.text().slice(0,450))})
  page.on('pageerror',e=>issues.push(e.message))
  await page.addInitScript(()=>localStorage.setItem('parallax.tactical.preferences.v1',JSON.stringify({quality:'high'})))
  const shot=async name=>{
    const info=await page.evaluate(()=>window.__PARALLAX_TEST__.game())
    assert.equal(info.width,1920)
    assert.equal(info.height,1080)
    await page.screenshot({path:'.cache/cover-'+name+'.jpg',quality:98})
    console.log('Native cover candidate',name,info.quality,info.calls,info.triangles)
  }
  async function open(){
    await page.goto('http://localhost:4783/?qa=1',{timeout:60000})
    await page.waitForFunction(()=>window.__PARALLAX_TEST__?.game().screen==='title',null,{timeout:50000})
  }
  await open()
  await page.addStyleTag({content:'#menu {visibility:hidden !important}'})
  for(let i=0;i<6;i++){
    await page.waitForTimeout(i===0?1750:630)
    await shot('approach-'+i)
  }
  await open()
  await page.locator('[data-team="a"]').click()
  await page.locator('#play').click()
  await page.waitForFunction(()=>window.__PARALLAX_TEST__.game().screen==='play')
  await page.addStyleTag({content:'#hud{visibility:hidden !important}'})
  await page.keyboard.down('ArrowUp')
  try{await page.waitForFunction(()=>window.__PARALLAX_TEST__.game().pitch>.46)}
  finally{await page.keyboard.up('ArrowUp')}
  await page.keyboard.down('ArrowLeft')
  try{await page.waitForFunction(()=>window.__PARALLAX_TEST__.game().yaw>.18)}
  finally{await page.keyboard.up('ArrowLeft')}
  for(let i=0;i<5;i++){
    await page.waitForTimeout(i===0?1650:720)
    await shot('gauntlets-'+i)
  }
  assert.deepEqual(issues,[])
}finally{await browser.close()}
