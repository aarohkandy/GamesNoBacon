// Exercise both real renderers at play height. Only this in-memory build contains the free camera.
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { resolve } from 'node:path'
import { chromium } from 'playwright'
import { build } from 'vite'

const views={
  cape:{
    spawn:[[0,1.55,29],[0,1.55,-20]],
    flyin:[[0,1.55,29],[0,1.55,-20],0,9.84],
    skiff:[[0,1.55,29],[0,1.55,-20],0,9.2],
    departing:[[0,1.55,29],[0,1.55,-20],0,8.55],
    operator:[[1,1.55,26.9],[2.5,1.15,30.5]],
    arrival:[[0,1.55,29],[1,4.2,49]],
    rescue:[[0,1.55,29],[0,91,-73],4.7],
    flyby:[[-2,1.55,14],[19,91,-62],6],
    port:[[-24,1.55,-6],[-22.35,9,-25]],
    array:[[24,1.55,-6],[21.46,10,-26]],
    console:[[-33,1.55,12.47],[-30.795,1,10.9]],
    powered:[[-33,1.55,12.47],[-30.795,1,10.9]],
    stair:[[-32.6,1.55,17.85],[-34.9,2.65,9.3]],
    rail:[[-34.95,4.55,7.1],[-25,2,-8]],
    directory:[[-34.4,4.59,6.55],[-35.7,4.31,6.55]],
    radio:[[-34.8,4.59,8.15],[-35.78,4.32,8.15]],
    away:[[0,1.55,-30],[0,1.55,5]],
  },
  ridge:{
    spawn:[[-3,1.55,30],[-3,1.55,-17]],
    operator:[[-2.7,1.55,26.25],[-.5,1.12,30]],
    sky:[[-3,1.55,30],[1,16,-7]],
    taxi:[[-3,1.55,30],[6,2,24]],
    console:[[29.52,1.55,7.24],[32.78,1,5.6]],
    powered:[[29.52,1.55,7.24],[32.78,1,5.6]],
    arcade:[[20.72,1.55,11.2],[29,1.52,11.2]],
    shortcut:[[20.72,1.55,11.2],[29,1.52,11.2]],
    corridor:[[25.2,1.55,11.2],[28.1,1.43,9.6]],
    closed:[[31,1.55,11.2],[23,1.5,11.2]],
    open:[[31,1.55,11.2],[23,1.5,11.2]],
    street:[[1,1.55,15],[15,5,7]],
    club:[[34.63,4.28,-3.72],[31.1,4.15,-6.94]],
    terrace:[[26.92,4.28,-4.45],[22,1.6,-10]],
    directory:[[33.69,4.28,-6.68],[35.15,4.133,-6.68]],
    radio:[[34.66,4.28,-5.04],[35.16,4.16,-5.04]],
    away:[[0,1.55,-30],[0,2,5]],
    cover:[[-3,1.55,17],[-9,.7,7]],
    shops:[[-3,1.55,26],[-13,1.6,21]],
    under:[[18,1.55,-2],[27,1.7,-10]],
  }
}
await mkdir('.cache',{recursive:true})
const result=await build({configFile:false,publicDir:false,logLevel:'error',build:{
  write:false,lib:{entry:resolve('tests/scene-entry.mjs'),name:'inspect',formats:['iife']}
}})
const script=(Array.isArray(result)?result[0]:result).output.find(file=>file.type==='chunk').code
// BURST=1 adds during/after frames per view; PERF=1 times each view with four crew standing.
const tag=process.env.TAG?process.env.TAG+'-':''
const crew=[[-3.4,20,3.14],[-1,14,3],[-6,23,2.6],[0,24,3.3]]
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--mute-audio',...(process.env.PERF?['--disable-frame-rate-limit','--disable-gpu-vsync']:[])]})
try{
  for(const arena of (process.env.ARENA?[process.env.ARENA]:Object.keys(views))){
    const errors=[]
    const page=await browser.newPage({viewport:{width:1440,height:810}})
    page.on('pageerror',err=>{console.error(err.message);errors.push(err.message)})
    page.on('console',msg=>{if(msg.type()==='error'){errors.push(msg.text().slice(0,300));console.error(errors.at(-1))}})
    await page.route('http://localhost:4783/**',r=>{
      const path=new URL(r.request().url()).pathname
      if(path==='/inspect')return r.fulfill({contentType:'text/html',body:'<html><meta charset="utf-8"><body style="margin:0"><canvas id="scene"></canvas><script src="/scene.js"></script></body></html>'})
      if(path==='/scene.js')return r.fulfill({contentType:'application/javascript; charset=utf-8',body:script})
      if(['/models/kestrel.glb','/models/tern.glb'].includes(path))return r.fulfill({contentType:'model/gltf-binary',path:resolve('public'+path)})
      if(/^\/textures\/[\w-]+\.jpg$/.test(path))return r.fulfill({contentType:'image/jpeg',path:resolve('public'+path)})
      return r.fulfill({status:404})
    })
    await page.goto('http://localhost:4783/inspect?arena='+arena+'&quality='+(process.env.QUALITY||'medium'),{timeout:55000})
    await page.waitForFunction(()=>!!window.inspectView,null,{timeout:25000})
    await page.waitForLoadState('networkidle')
    await page.waitForTimeout(440)
    for(const [name,[eye,target,seconds,remaining]] of Object.entries(views[arena])){
      if(process.env.VIEWS&&!process.env.VIEWS.split(',').includes(name))continue
      await page.evaluate(spots=>{window.hold(false);window.stand(spots)},arena==='ridge'?crew:[])
      const stats=await page.evaluate(options=>window.inspectView(options),{eye,target,seconds,remaining,powered:['powered','shortcut','corridor','open'].includes(name)})
      await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(true)))))
      const prefix=process.env.QUALITY==='high'?'-hdr-':'-study-'
      const file='.cache/'+arena+prefix+tag+name
      await page.screenshot({path:file+'.jpg',quality:94})
      if(process.env.PERF)console.log(name,JSON.stringify(await page.evaluate(()=>window.timeFrames(300))))
      if(process.env.BURST){
        await page.evaluate(()=>{window.burst();return window.step(1)})
        await page.screenshot({path:file+'-during.jpg',quality:94})
        await page.evaluate(()=>window.step(24))
        await page.screenshot({path:file+'-after.jpg',quality:94})
        await page.evaluate(()=>window.step(90))
      }
      console.log(arena,name,stats.calls+' draws',stats.triangles+' triangles')
      assert.deepEqual(errors,[])
    }
    await page.close()
  }
}finally{await browser.close()}
