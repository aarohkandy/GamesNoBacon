// Exercise first use through the same local camera path as a player. The
// browser provides a test pattern. No access to a physical device is needed.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'

const url=new URL('/?arena=cape&mode=solo&setup=1&qa=1',process.env.TACTICAL_URL || 'http://localhost:4783/')
assert.ok(['localhost','127.0.0.1'].includes(url.hostname))
await mkdir('.cache',{recursive:true})
const browser=await chromium.launch({channel:'chrome',headless:true,args:[
  '--mute-audio','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream',
]})
try{
  const page=await browser.newPage({viewport:{width:1512,height:900}})
  let joined=false
  const errors=[],models=[]
  page.on('pageerror',error=>errors.push(error.message))
  page.on('websocket',()=>{joined=true})
  page.on('request',r=>{if(r.url().includes('/vision/'))models.push(r.url())})
  await page.addInitScript(()=>{
    const acquire=navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices)
    window.requests=[]
    navigator.mediaDevices.getUserMedia=async request=>{
      window.requests.push({audio:request.audio,active:navigator.userActivation.isActive})
      if(window.requests.length===1)throw new DOMException('Test denial','NotAllowedError')
      const stream=await acquire(request)
      window.track=stream.getVideoTracks()[0]
      return stream
    }
  })
  const click=selector=>page.locator(selector).click({timeout:5000})
  const shot=name=>page.screenshot({path:'.cache/setup-'+name+'.jpg',quality:94})
  const snapshot=()=>page.evaluate(()=>window.__PARALLAX_TEST__.snapshot())
  await page.goto(url.href)
  await page.waitForFunction(()=>window.__PARALLAX_TEST__ && !document.getElementById('setup-start').disabled)
  await page.evaluate(()=>document.fonts.ready)
  assert.equal(await page.locator('#setup-name').textContent(),'Aphelion')
  assert.equal(await page.locator('#match-form').isVisible(),false)
  for(const [width,height] of [[1180,660],[390,844],[1512,900]]){
    await page.setViewportSize({width,height})
    await page.waitForFunction(()=>document.getElementById('setup-back').getBoundingClientRect().bottom<innerHeight)
    await shot(width)
  }
  await click('#setup-left')
  assert.equal(await page.locator('#setup-left').getAttribute('aria-pressed'),'true')
  assert.equal((await snapshot()).camera,'inactive')
  assert.deepEqual(await page.evaluate(()=>window.requests),[])
  await click('#setup-start')
  await page.locator('[data-motion=retry]').waitFor({timeout:6000})
  assert.equal((await snapshot()).camera,'denied')
  assert.equal((await snapshot()).aimSide,'left')
  assert.equal(models.length,0)
  await shot('denied')
  await click('[data-motion=retry]')
  await page.waitForFunction(()=>window.__PARALLAX_TEST__.snapshot().camera==='active')
  await page.waitForFunction(()=>document.querySelector('#px-lens video').currentTime>.35)
  await shot('framing')
  assert.equal(await page.locator('.mx-brief').isVisible(),false)
  await page.keyboard.press('h')
  assert.equal(await page.locator('.mx-brief').isVisible(),true)
  await click('[data-motion=cancel]')
  await page.waitForFunction(()=>!document.querySelector('#play-camera').disabled)
  assert.deepEqual(await page.evaluate(()=>[window.track.readyState,document.querySelector('#px-lens video').srcObject]),['ended',null])
  await click('#camera-practice')
  assert.equal(await page.locator('#setup-left').getAttribute('aria-pressed'),'true')
  await click('#setup-back')
  assert.equal(await page.locator('#match-form').isVisible(),true)
  assert.deepEqual(await page.evaluate(()=>window.requests),Array(2).fill({audio:false,active:true}))
  // A LAN guest should switch to the host arena before requesting video.
  await page.route('**/api/info',route=>route.fulfill({json:{lan:true,urls:[],players:1,map:'bay',level:2}}))
  await click('#mode-lan')
  await page.waitForFunction(()=>document.querySelector('#camera-label').textContent.startsWith('Switch to '))
  assert.equal(await page.locator('#camera-practice').isDisabled(),true)
  assert.equal(await page.locator('#play-camera').isEnabled(),true)
  await click('#mode-solo')
  assert.equal(await page.locator('#camera-practice').isEnabled(),true)
  assert.equal(await page.evaluate(()=>window.requests.length),2)
  assert.equal(joined,false)
  assert.deepEqual(errors,[])
  console.log('Aphelion practice setup passed. Two explicit video-only requests, no early model fetch or match, all tracks stopped.')
}finally{await browser.close()}
