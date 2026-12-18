// Real production UI, camera sampler and match. Only the video device and worker
// responses are simulated here. The independent fixture test uses the real worker.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { mkdir } from 'node:fs/promises'

await mkdir('.cache',{recursive:true})
const browser=await chromium.launch({channel:'chrome',headless:true,args:[
  '--mute-audio','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream',
]})
try{
  const page=await browser.newPage({viewport:{width:1440,height:810},deviceScaleFactor:1})
  const errors=[],wireKeys=new Set(),commands=[]
  let joined=false
  page.on('websocket',()=>{joined=true})
  page.on('pageerror',err=>errors.push(err.message))
  page.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text().slice(0,300))})
  page.on('websocket',socket=>socket.on('framesent',({payload})=>{
    const msg=JSON.parse(payload)
    if(msg.type==='input'){commands.push(msg);for(const key of Object.keys(msg))wireKeys.add(key)}
  }))
  await page.addInitScript(()=>{
    const RealWorker=window.Worker
    const point=(x,y,visibility=1)=>({x:1-x,y,z:0,visibility})
    function pose(left=[.356,.797],right=[.644,.797],x=.5){
      const p=Array.from({length:33},()=>point(x,.43,0))
      p[0]=point(x,.281);p[11]=point(x-.12,.43);p[12]=point(x+.12,.43)
      p[15]=point(...left);p[16]=point(...right)
      p[23]=point(x-.077,.67);p[24]=point(x+.077,.67)
      return p
    }
    function hand([x,y],pinch){
      const p=Array.from({length:21},()=>point(x,y))
      p[4]=point(x+(pinch?.006:.063),y-.12)
      p[5]=point(x-.023,y-.062)
      p[8]=point(x,y-.12)
      p[9]=point(x,y-.07)
      p[17]=point(x+.024,y-.055)
      return p
    }
    window.poseCommand={}
    window.Worker=class {
      constructor(url,options){
        this.eyes=String(url).includes('eyes.worker')
        if(!this.eyes && !String(url).includes('inference.worker'))return new RealWorker(url,options)
        window.syntheticWorker=true
        queueMicrotask(()=>this.onmessage({data:{type:'ready'}}))
      }
      postMessage({time,image}){
        image.close()
        const {left,right,pinch,absent,other}=window.poseCommand
        if(this.eyes){
          const eyes=absent||other?undefined:{left:point(.46,.25),right:point(.54,.25),nose:point(.5,.281),horizontal:0}
          if(!this.terminated)this.onmessage({data:{type:'eyes',time,eyes}})
          return
        }
        const poses=absent?[]:[pose(left,right)]
        if(other)poses.push(pose(undefined,undefined,.54))
        const hands=right?[hand(right,pinch)]:[]
        if(!this.terminated)this.onmessage({data:{type:'frame',frame:{time,poses,hands}}})
      }
      terminate(){this.terminated=true}
    }
  })
  const command=data=>page.evaluate(value=>{window.poseCommand=value},data)
  const wait=ms=>page.waitForTimeout(ms)
  const match=()=>page.evaluate(()=>window.__PARALLAX_TEST__.game())
  const tracking=()=>page.evaluate(()=>window.__PARALLAX_TEST__.snapshot())
  const shot=name=>page.screenshot({path:'.cache/gesture-'+name+'.jpg',quality:94})
  const until=(fn,timeout=6000)=>page.waitForFunction(fn,null,{timeout})
  await page.goto(new URL('?qa=1',process.env.TACTICAL_URL || 'http://localhost:4783/').href)
  await until(()=>window.__PARALLAX_TEST__?.game().screen==='title',60000)
  assert.equal(await page.evaluate(()=>window.syntheticWorker),undefined)
  await page.locator('[data-team="a"]').click()
  await page.locator('#camera-practice').click()
  await until(()=>window.syntheticWorker===true)
  await until(()=>window.__PARALLAX_TEST__.game().screen==='practice',12000)
  await wait(400)
  await until(()=>window.__PARALLAX_TEST__.snapshot().eyesCalibrated)
  assert.equal((await tracking()).steady,true)
  await page.keyboard.press('p')
  assert.equal((await tracking()).steady,false)
  await page.keyboard.press('p')
  assert.equal((await tracking()).steady,true)
  assert.equal((await tracking()).eyesActive,true)
  await page.keyboard.press('g')
  assert.equal((await tracking()).eyesActive,false)
  await page.keyboard.press('g')
  await page.keyboard.press('j')
  await until(()=>window.__PARALLAX_TEST__.snapshot().aimSide==='left')
  await until(()=>/left/i.test(document.getElementById('range-title').textContent))
  await page.keyboard.press('j')
  await until(()=>window.__PARALLAX_TEST__.snapshot().aimSide==='right')
  await wait(470)
  await shot('range')
  assert.equal(joined,false,'Practice does not open a match socket')
  assert.equal((await match()).roster,undefined)
  await command({right:[.72,.396]})
  await until(()=>document.getElementById('range-dot').classList.contains('aimed'))
  await command({right:[.615,.396]})
  await wait(240)
  await command({right:[.615,.396],pinch:true})
  await until(()=>window.__PARALLAX_TEST__.game().practiceTags>=1)
  await shot('range-tag')
  await command({})
  await wait(420)
  await page.evaluate(()=>{
    Object.defineProperty(document,'hasFocus',{configurable:true,value:()=>false})
    window.dispatchEvent(new Event('blur'))
  })
  await command({left:[.62,.43]})
  await wait(1650)
  assert.equal(joined,false,'A background range cannot deploy the player')
  await page.evaluate(()=>{delete document.hasFocus;window.dispatchEvent(new Event('focus'))})
  await wait(1500)
  assert.equal(joined,false,'Returning with the same shoulder pose keeps deployment disarmed')
  await command({})
  await wait(510)
  await command({left:[.62,.43]})
  await until(()=>window.__PARALLAX_TEST__.game().screen==='play',12000)
  assert.equal(joined,true)
  await wait(225)
  assert.equal((await match()).credits,3200,'Deploying cannot purchase a kit with the same held pose')
  await command({})
  await wait(430)
  assert.equal((await tracking()).tracking,'tracking')
  await page.locator('#kit-offer').waitFor({state:'visible',timeout:5000})
  await wait(400)
  await command({left:[.62,.43]})
  await until(()=>window.__PARALLAX_TEST__.snapshot().cameraActionActive)
  await shot('offer')
  await until(()=>window.__PARALLAX_TEST__.game().item==='vector'&&window.__PARALLAX_TEST__.game().armor===100)
  assert.equal((await match()).credits,250)
  await command({})
  await wait(300)
  await command({right:[.83,.35]})
  await until(()=>window.__PARALLAX_TEST__.game().yaw<-.13)
  await command({})
  await shot('steer')
  await until(()=>window.__PARALLAX_TEST__.game().phase==='live',25000)
  await command({left:[.38,.36]})
  await until(()=>window.__PARALLAX_TEST__.game().z<28.3)
  await command({right:[.62,.40]})
  await wait(440)
  await command({right:[.62,.40],pinch:true})
  await until(()=>window.__PARALLAX_TEST__.game().energy<24)
  await shot('pinch')
  await command({absent:true})
  await until(()=>window.__PARALLAX_TEST__.snapshot().tracking==='lost')
  const stop=await tracking()
  assert.equal(stop.eyesActive,false)
  assert(!stop.cameraActionActive&&!stop.cameraMotionActive&&!stop.primaryIsCenter)
  await wait(520)
  const empty=await match()
  await command({other:true})
  await wait(650)
  assert.equal((await match()).energy,empty.energy)
  assert.equal((await tracking()).tracking,'lost')
  await shot('safety')
  assert(commands.some(packet=>packet.fire&&packet.validForMs>0&&packet.validForMs<=285),'Firing is bound to fresh camera time')
  assert(commands.some(packet=>!packet.focus&&packet.validForMs===0),'A lost observation immediately revokes the host input')
  await page.keyboard.press('b')
  assert.equal((await match()).screen,'play','Shop must not open behind camera recovery')
  await page.locator('[data-motion="options"]').click()
  await until(()=>window.__PARALLAX_TEST__.game().screen==='pause')
  await page.locator('#resume').click()
  await until(()=>window.__PARALLAX_TEST__.game().screen==='play')
  await page.keyboard.down('w')
  await page.locator('[data-motion="keyboard"]').click()
  await until(()=>window.__PARALLAX_TEST__.snapshot().camera==='inactive')
  assert.equal((await tracking()).fallbackPlayable,true)
  const neutral=(await match()).z
  await wait(310)
  assert.ok(Math.abs((await match()).z-neutral)<.16,'A held input cannot restart on keyboard handoff')
  await page.keyboard.up('w')
  await page.keyboard.down('s')
  await page.waitForFunction(z=>window.__PARALLAX_TEST__.game().z>z+.24,neutral,{timeout:3000})
  await page.keyboard.up('s')
  await page.keyboard.press('Escape')
  await until(()=>window.__PARALLAX_TEST__.game().screen==='pause')
  await command({})
  const checkpoint=await match()
  await page.locator('#swap-controls').click()
  await until(()=>window.__PARALLAX_TEST__.snapshot().calibrated&&window.__PARALLAX_TEST__.game().screen==='play',12000)
  assert.equal((await match()).item,checkpoint.item)
  assert.equal((await match()).credits,checkpoint.credits)
  assert.equal((await match()).round,checkpoint.round)
  await page.keyboard.press('Escape')
  await until(()=>window.__PARALLAX_TEST__.game().screen==='pause')
  await page.locator('#swap-controls').click()
  await until(()=>window.__PARALLAX_TEST__.snapshot().camera==='inactive'&&window.__PARALLAX_TEST__.game().screen==='play')
  const allowed=new Set('type seq focus forward strafe yaw pitch jump slot walk crouch interact reload fire aim validForMs validUntilMs'.split(' '))
  assert(wireKeys.has('validUntilMs'))
  assert(wireKeys.has('fire')&&wireKeys.has('interact')&&wireKeys.has('yaw'))
  assert.deepEqual([...wireKeys].filter(k=>!allowed.has(k)),[])
  assert.deepEqual(errors,[])
  console.log('Synthetic camera commands passed through the live game, with no pose fields on the wire.')
}finally{await browser.close()}
