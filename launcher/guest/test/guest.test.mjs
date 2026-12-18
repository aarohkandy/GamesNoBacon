import test from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { mock } from 'node:test'
import { Server } from 'node:net'
import os from 'node:os'
import { mkdtemp, writeFile, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { createHash } from 'node:crypto'
import { WebSocket } from 'ws'
import { parseInvite, gameCommand, startGuest, loadAssets, guestInstructions } from '../guest.mjs'
import { startHost } from '../../../parallax/tactical/server/host.js'
import { productionClient } from './production-client.mjs'

const target='192.168.1.100'
const seat = { type:'join', mode:'lan', team:'a', name:'Guest', level:4, map:'cape', resumeToken:null }

test('host-only addresses or LAN invites are pinned to a private IPv4 and port 4783', t => {
  t.mock.method(os,'networkInterfaces',()=>({en0:[
    nic('192.168.1.11','255.255.255.0'),nic('10.23.1.9'),nic('172.31.8.3')
  ]}))
  assert.deepEqual(parseInvite(target), { host:target, arena:'cape' })
  assert.deepEqual(parseInvite('http://10.23.1.2:4783/?arena=ridge&mode=lan'), { host:'10.23.1.2', arena:'ridge' })
  assert.equal(parseInvite('172.31.8.34:4783').host,'172.31.8.34')
  for (const bad of ['', '127.0.0.1', '0.0.0.0', '172.32.8.2', '8.8.8.8', '169.254.169.254', '224.1.1.1', '192.168.1.255', '10.2.01.2',
    'host.local', 'https://10.0.0.3:4783', '192.168.0.2:22', 'http://10.1.1.2@public.com/', 'http://10.0.0.1/bad',
    'http://10.0.0.2:4783/?to=public.com', '10.0.0.1#frag', '10.0.0.1/?arena=bad', '10.0.0.1/?mode=solo', '10.0.0.1/?arena=cape&arena=ridge']) {
    assert.throws(()=>parseInvite(bad),undefined,bad)
  }
})

function nic(address,netmask='255.255.254.0'){
  return {family:'IPv4',internal:false,address,netmask}
}

test('both .0 and .255 can be unicast on the same private /23',t=>{
  const cards=[nic('192.168.20.23')]
  t.mock.method(os,'networkInterfaces',()=>({en0:cards}))
  const url='http://192.168.21.0:4783/?arena=ridge&mode=lan'
  assert.deepEqual(parseInvite(url),{host:'192.168.21.0',arena:'ridge'})
  const upper='192.168.20.255'
  assert.deepEqual(parseInvite(upper),{host:upper,arena:'cape'})
  for(const bad of ['192.168.20.0','192.168.21.255','192.168.23.0','192.168.22.255',
    '192.168.22.37','10.23.1.2','8.8.9.0','8.8.9.255','169.254.17.0']) {
    assert.throws(()=>parseInvite(bad),undefined,bad)
  }
  cards.push(nic('192.168.21.23','255.255.255.0'),nic('192.168.20.3','255.255.255.0'))
  assert.throws(()=>parseInvite(url),'a conflicting /24 treats this address as its network')
  assert.throws(()=>parseInvite(upper),'a conflicting /24 treats this address as its broadcast')
  for (const broken of [[],[nic('192.168.20.23','255.0.255.0')],[nic('192.168.20.23','0.0.0.0')],
    [nic('192.168.20.23','bogus')],[{...nic('192.168.20.23'),internal:true}]]) {
    cards.splice(0,cards.length,...broken)
    assert.throws(()=>parseInvite(url))
    assert.throws(()=>parseInvite(upper))
    assert.throws(()=>parseInvite('192.168.20.42'))
  }
})

test('narrow subnets also reject network and broadcast addresses with ordinary suffixes',t=>{
  t.mock.method(os,'networkInterfaces',()=>({en0:[
    nic('10.0.1.2','255.255.255.128'),nic('10.0.1.130','255.255.255.128')
  ]}))
  assert.equal(parseInvite('10.0.1.126').host,'10.0.1.126')
  assert.equal(parseInvite('10.0.1.129').host,'10.0.1.129')
  for (const bad of ['10.0.1.0','10.0.1.127','10.0.1.128','10.0.1.255']) {
    assert.throws(()=>parseInvite(bad),undefined,bad)
  }
})

test('allow only the gameplay wire contract, not sensor data or arbitrary payloads',()=>{
  assert.deepEqual(gameCommand(seat),seat)
  const action={type:'input',seq:1,forward:.9,fire:true,yaw:Math.PI,pitch:0,slot:1,interact:false}
  assert.deepEqual(gameCommand(action),action)
  assert.deepEqual(gameCommand({...action,wave:true}),{...action,wave:true})
  assert.equal(gameCommand({...action,wave:[]}),null)
  for (const validForMs of [0,80,285]) assert.deepEqual(gameCommand({...action,validForMs}),{...action,validForMs})
  for (const validForMs of [-1,286,'80',null,NaN]) assert.equal(gameCommand({...action,validForMs}),null)
  const stamped={...action,validForMs:140,validUntilMs:8120800456.125}
  assert.deepEqual(gameCommand(stamped),stamped)
  for (const validUntilMs of [-1,Number.MAX_SAFE_INTEGER+1,Infinity,NaN,null,'100']) {
    assert.equal(gameCommand({...stamped,validUntilMs}),null)
  }
  assert.equal(gameCommand({...action,validUntilMs:100}),null)
  const reconnect={...seat,resumeToken:'t'.repeat(32),resumeAttempt:'ab'.repeat(24)}
  assert.deepEqual(gameCommand(reconnect),reconnect)
  assert.equal(gameCommand({...reconnect,resumeToken:null}),null)
  for (const resumeAttempt of ['bad','x'.repeat(48),'f'.repeat(49),{},null]) {
    assert.equal(gameCommand({...reconnect,resumeAttempt}),null)
  }
  for (const msg of [{...seat,mode:'solo'},{...seat,resumeToken:'anything'}, {...seat,name: 'c'.repeat(80)},
    {...action,landmarks:[]},{...action,fire:'video'}, {...action,yaw:Infinity}, {...action,forward:3}, {type:'buy',id:'anything'},
    {type:'photo',data:'x'}, {type:'ping',t:'x'}, {type:'leave',frames:[]}, [], null]) assert.equal(gameCommand(msg),null)
})

test('asset manifest rejects missing and modified files', async t=>{
  const dir=await mkdtemp(join(import.meta.dirname,'assets-'))
  t.after(()=>rm(dir,{recursive:true}))
  const data='A local build'
  const manifest={ 'index.html':createHash('sha256').update(data).digest('hex') }
  await assert.rejects(loadAssets(dir, manifest),/ENOENT/)
  await writeFile(join(dir,'index.html'),data)
  const assets = await loadAssets(dir,manifest)
  assert.equal(assets.get('/index.html').toString(),data)
  await writeFile(join(dir,'index.html'),data+'!')
  await assert.rejects(loadAssets(dir,manifest),/changed/)
  await assert.rejects(loadAssets(dir,{'../index.html':manifest['index.html']}),/Invalid/)
})

function assets(){return new Map([['/index.html',Buffer.from('LOCAL')]])}
function client(port, path='/match', origin='http://127.0.0.1:'+port) {
  return new WebSocket('ws://127.0.0.1:'+port+path,{origin})
}
function packet(socket, predicate) {
  return new Promise((resolve,reject)=>{
    const timeout=setTimeout(()=>{socket.off('message',read); reject(Error('Timed out waiting for match response'))},4000)
    function read(bytes){
      const message=JSON.parse(bytes.toString())
      const matches=predicate(message)
      if(!matches && message.type!=='error')return
      clearTimeout(timeout)
      socket.off('message',read)
      if(matches)resolve(message)
      else reject(Error(message.message))
    }
    socket.on('message',read)
  })
}

test('guest binds only to loopback, rejects unrelated pages and never forwards HTTP',async t=>{
  t.mock.method(os,'networkInterfaces',()=>({en0:[nic('192.168.1.12')]}))
  const invite=parseInvite(target)
  let dials=0
  const app=await startGuest(invite,assets(),{dial:()=>{dials++;throw Error('unused')}})
  t.after(()=>app.close())
  const base='http://127.0.0.1:'+app.port
  const home=await fetch(base+'/?mode=lan')
  assert.equal(await home.text(),'LOCAL')
  assert.match(home.headers.get('content-security-policy'),/connect-src 'self' blob: ws:\/\/127\.0\.0\.1:/)
  assert.equal((await fetch(base+'/api/info')).status,200)
  assert.equal((await fetch(base+'/something')).status,404)
  assert.equal((await fetch(base+'/',{headers:{Origin:'http://example.org'}})).status,403)
  assert.equal((await fetch(base+'/',{method:'POST'})).status,405)
  for (const socket of [client(app.port,'/other'),client(app.port,'/match','http://example.org')]){
    const [err] = await once(socket,'error')
    assert.match(err.message, /403/)
  }
  const user=client(app.port)
  await once(user,'open')
  const error=packet(user,m=>m.type==='error')
  user.send(JSON.stringify({...seat,mode:'solo'}))
  assert.match((await error).message,/Private LAN/)
  assert.equal(dials,0)
})

for (const map of ['cape','ridge','bay', 'quad']) test(map+' LAN invite supports two players and a guest reconnect',async t=>{
  const target=map==='cape'?'192.168.20.255':'192.168.21.0'
  t.mock.method(os,'networkInterfaces',()=>({en0:[nic('192.168.20.23')]}))
  const invite=parseInvite('http://'+target+':4783/?arena='+map+'&mode=lan')
  const joining={...seat,map}
  // Force the real LAN-mode game server to loopback before it can listen.
  const listen=Server.prototype.listen
  const binding=mock.method(Server.prototype,'listen',function(port,host,callback){
    assert.equal(host,'0.0.0.0')
    return listen.call(this,port,'127.0.0.1',callback)
  })
  let host
  try { host=await startHost({port:0,lan:true}) } finally { binding.mock.restore() }
  t.after(()=>host.close())
  assert.equal(host.server.address().address,'127.0.0.1')
  const lan='ws://127.0.0.1:'+host.port+'/match'
  const app=await startGuest(invite,assets(),{dial:url=>{
    assert.equal(url,'ws://'+target+':4783/match')
    return new WebSocket(lan)
  }})
  t.after(()=>app.close())
  assert.equal(app.url,'http://127.0.0.1:'+app.port+'/?mode=lan&arena='+map)
  const first=client(host.port)
  t.after(()=>first.terminate())
  await once(first,'open')
  const owner=packet(first,m=>m.type==='welcome')
  first.send(JSON.stringify({...joining,name:'Host'}))
  const ownerId=(await owner).id
  const browser=productionClient(t,app.url)
  const second=browser.join(joining)
  const welcome=packet(second,m=>m.type==='welcome')
  const roster=packet(first,m=>m.game?.players.filter(p=>!p.bot).length===2)
  const {id,resumeToken,game}=await welcome
  assert.equal(game.map,map)
  assert.notEqual(id,ownerId)
  assert((await roster).game.players.some(p=>p.id===id&&p.name==='Guest'&&p.team==='a'))
  const purchased=packet(second,m=>m.type==='purchase')
  browser.send({type:'buy',id:'armor'})
  assert.equal((await purchased).ok,true)
  for (const camera of [false,true]) {
    const sample=browser.pulse({camera})
    assert.equal(Object.hasOwn(sample,'validUntilMs'),camera)
    if(camera){
      assert.equal(sample.validForMs,285)
      assert(sample.validUntilMs>=game.sentAt+sample.validForMs)
    }
    const state=await packet(second,m=>m.game?.players.some(p=>p.id===id&&p.lastSeq===sample.seq))
    assert.equal(state.game.mode,'lan')
  }
  const release=browser.pulse({release:true})
  assert.equal(release.validForMs,0)
  assert.equal(release.focus,false)
  assert(Number.isFinite(release.validUntilMs))
  const pong=packet(second,m=>m.type==='pong')
  browser.send({type:'ping',t:8})
  await pong
  second.terminate()
  const replacement=browser.join(joining)
  t.after(()=>replacement.terminate())
  const rejoined=packet(replacement,m=>m.type==='welcome')
  assert.equal((await rejoined).id,id)
  assert.equal(browser.sent.at(-1).resumeToken,resumeToken)
  assert.match(browser.sent.at(-1).resumeAttempt,/^[0-9a-f]{48}$/)
  const closed=once(replacement,'close')
  browser.leave()
  await closed
  for (const frame of browser.sent) assert.deepEqual(gameCommand(frame),frame)
})

test('Explore together keeps invite pinning and accepts only a quantized game pose and progress',t=>{
  t.mock.method(os,'networkInterfaces',()=>({en0:[nic('192.168.1.11','255.255.255.0')]}))
  assert.deepEqual(parseInvite('http://192.168.1.100:4783/?arena=quad&mode=trail'),{host:target,arena:'quad',tour:true})
  const join={type:'join',mode:'trail',map:'quad'}
  assert.deepEqual(gameCommand(join),join)
  assert.equal(gameCommand({...join,name:'x'}),null)
  const move={type:'scout',x:3,y:1.22,z:-46,yaw:-.427,pitch:.17,flags:8,mask:1025}
  assert.deepEqual(gameCommand(move),move)
  for(const fields of [{left:[]},{flags:32},{mask:65536},{mask:1.5},{eye:0},{x:null},{y:'5'},{yaw:4},{pitch:2}]){
    assert.equal(gameCommand({...move,...fields}),null)
  }
  assert.equal(gameCommand({type:'scout',flags:4}),null)
  assert.throws(()=>parseInvite('http://192.168.1.100:4783/?arena=quad&mode=trail&name=Aster'))
})

test('the Terminal instructions match the mode in the host invite',t=>{
  t.mock.method(os,'networkInterfaces',()=>({en0:[nic('192.168.1.11')]}))
  const base='http://'+target+':4783/?arena=cape&mode='
  const shared=guestInstructions(parseInvite(base+'trail'))
  assert.match(shared,/Explore together.*Explore with camera/)
  assert.doesNotMatch(shared,/Private LAN/)
  for(const link of [target, base+'lan']){
    assert.match(guestInstructions(parseInvite(link)),/Private LAN.*Join with camera/)
  }
})
