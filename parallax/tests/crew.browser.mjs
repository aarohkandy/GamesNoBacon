import { syncBuiltinESMExports } from 'node:module'
// Two isolated players on the actual LAN and guest code paths. Keep the test
// host on loopback, including when the workstation has a real Wi-Fi address.
import { chromium } from 'playwright'
import { WebSocket } from 'ws'
import { startHost } from '../tactical/server/host.js'
import { mock } from 'node:test'
import { Server } from 'node:http'
import os from 'node:os'
import assert from 'node:assert/strict'
import { mkdir, readFile, readdir } from 'node:fs/promises'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const base=process.env.CREW_DIST||resolve('dist')
const runtime=process.env.CREW_GUEST||resolve('../launcher/guest')
const { parseInvite, startGuest, loadAssets }=await import(pathToFileURL(resolve(runtime,'guest.mjs')))
const out=resolve('.cache/crew')
await mkdir(out,{recursive:true})
async function assets(){
  if(process.env.CREW_GUEST)return loadAssets(resolve(runtime,'game'),JSON.parse(await readFile(resolve(runtime,'manifest.json'),'utf8')))
  const data=new Map()
  for(const entry of await readdir(base,{recursive:true,withFileTypes:true})){
    if(!entry.isFile())continue
    const path=resolve(entry.parentPath,entry.name)
    if(!/\.map$/.test(path))data.set(path.slice(base.length),await readFile(path))
  }
  return data
}

const addr='192.168.198.21'
const map=process.env.CREW_MAP||'quad'
const listen=Server.prototype.listen
const bind=mock.method(Server.prototype,'listen',function(port,address,fn){
  assert.equal(address,'0.0.0.0')
  return listen.call(this,port,'127.0.0.1',fn)
})
const host=await startHost({lan:true,port:0,root:base})
bind.mock.restore()
const nic=mock.method(os,'networkInterfaces',()=>({en0:[{family:'IPv4',internal:false,address:addr,netmask:'255.255.255.0'}]}))
syncBuiltinESMExports()
const web=await chromium.launch({channel:'chrome',headless:true,args:['--mute-audio','--use-fake-device-for-media-stream']})
const faults=[],sent=[],sockets=[]
host.server.on('upgrade',(req,socket)=>{if(req.url==='/match')sockets.push(socket)})
const view=p=>p.evaluate(()=>window.__PARALLAX_TEST__.game())
const wait=(p,condition)=>p.waitForFunction(condition,null,{timeout:12000})
const take=(p,stamp)=>p.screenshot({path:out+'/'+map+'-'+stamp+'.jpg',quality:93})
async function enter(url){
  const p=await web.newPage({viewport:{width:1366,height:810}})
  p.on('websocket',ws=>ws.on('framesent',ev=>sent.push(JSON.parse(ev.payload))))
  p.on('pageerror',e=>faults.push(e.message))
  p.on('console',e=>{if(e.type()==='error')faults.push(e.text().slice(0,450))})
  p.on('request',req=>{if(!['127.0.0.1',''].includes(new URL(req.url()).hostname))faults.push(req.url().slice(0,160))})
  await p.addInitScript(()=>localStorage.setItem('parallax.explore.v1.'+new URL(location.href).searchParams.get('arena'),'{"mask":8}'))
  await p.goto(url)
  await p.waitForSelector('#explore-party',{state:'visible',timeout:20000})
  return p
}
let guest
try{
  const one=await enter('http://127.0.0.1:'+host.port+'/?qa=1&mode=explore&arena='+map)
  await one.click('#explore-together')
  await take(one,'lobby')
  const invite=await one.locator('#lan-guide code').first().textContent()
  assert.match(invite,/mode=trail/)
  assert.equal(new URL(invite).hostname,addr)
  const parsed=parseInvite(invite.replace(':'+host.port,':4783'))
  guest=await startGuest(parsed,await assets(),{dial:()=>new WebSocket('ws://127.0.0.1:'+host.port+'/match')})
  await one.click('#play')
  await wait(one,()=>window.__PARALLAX_TEST__.game().exploration?.connected)
  const two=await enter(guest.url+'&qa=1')
  assert.equal(await two.getAttribute('#explore-together','aria-pressed'),'true')
  await two.click('#play')
  await wait(two,()=>window.__PARALLAX_TEST__.game().exploration?.companions===1)
  await wait(one,()=>window.__PARALLAX_TEST__.game().exploration?.companions===1)
  assert.equal((await view(one)).exploration.count,0)
  const start=await view(two)
  assert.equal(start.exploration.count,0)
  assert.notEqual((await view(one)).x,start.x)
  await two.keyboard.press('y')
  await two.keyboard.down('w')
  await two.waitForTimeout(590)
  await two.keyboard.up('w')
  await two.waitForTimeout(260)
  await take(one,'visitor')
  await take(two,'companion')
  assert.ok((await view(two)).z<start.z-1)
  await one.keyboard.down('w')
  await wait(one,()=>window.__PARALLAX_TEST__.game().exploration.count>0)
  await one.keyboard.up('w')
  await wait(two,()=>window.__PARALLAX_TEST__.game().exploration.count>0)
  await take(two,'discovery')
  const count=(await view(one)).exploration.count
  sockets[1].destroy()
  await wait(one,()=>window.__PARALLAX_TEST__.game().exploration.companions===0)
  await wait(two,()=>window.__PARALLAX_TEST__.game().exploration?.connected&&window.__PARALLAX_TEST__.game().exploration.companions===1)
  await wait(one,()=>window.__PARALLAX_TEST__.game().exploration.companions===1)
  assert.equal((await view(two)).exploration.count,count)
  assert.equal(await two.evaluate(()=>localStorage.getItem('parallax.explore.v1.'+new URL(location.href).searchParams.get('arena'))),'{"mask":8}')
  assert.ok(sent.some(s=>s.type==='scout'&&s.mask>0))
  assert.ok(sent.every(s=>['join','scout','leave'].includes(s.type)))
  assert.ok(sent.every(s=>!Object.keys(s).some(k=>/eye|hand|camera|pose|face|skeleton|name/i.test(k))))
  assert.deepEqual(faults,[])
  console.log('Isolated host and guest',map,(await view(one)).exploration,(await view(two)).exploration,sent.length,'messages. Shared pickup, reconnect, solo save and payload passed.')
}catch(e){
  console.error('Faults',faults.slice(-4))
  for(const [i,ctx] of web.contexts().entries())for(const p of ctx.pages()){
    await take(p,'failure-'+i).catch(()=>{})
    console.error((await p.locator('body').innerText().catch(()=>'' )).slice(-350))
  }
  throw e
}finally{
  await web.close()
  await guest?.close()
  await host.close()
  nic.mock.restore()
  syncBuiltinESMExports()
}
