import assert from 'node:assert/strict'
import { request } from 'node:http'
import { syncBuiltinESMExports } from 'node:module'
import { Server } from 'node:net'
import os from 'node:os'
import { resolve } from 'node:path'
import { test } from 'node:test'
import WebSocket from 'ws'
import { updateParty } from '../client/lan-invite.js'
import { startHost } from '../server/host.js'

const oldIP = '192.168.20.23', newIP = '192.168.20.47', loopback = '127.0.0.1'
const nic = address => ({ address, family: 'IPv4', internal: false })

async function fixture(t, lan) {
  let wifi = oldIP
  // Simulate DHCP but keep every test listener and connection on this Mac.
  const listen = Server.prototype.listen
  t.mock.method(Server.prototype, 'listen', function (port, _host, ...args) {
    return listen.call(this, port, loopback, ...args)
  })
  const interfaces = t.mock.method(os, 'networkInterfaces', () => ({
    en0: wifi ? [nic(wifi)] : [], utun0: [nic('203.0.113.7')]
  }))
  syncBuiltinESMExports()
  t.after(() => { interfaces.mock.restore(); syncBuiltinESMExports() })
  const host = await startHost({ port: 0, lan, root: resolve(import.meta.dirname, '../..') })
  t.after(() => host.close())
  const url = ip => 'http://' + ip + ':' + host.port
  function get(ip, path = '/', origin = ip) {
    return new Promise((resolve, reject) => {
      const headers = { Host: ip + ':' + host.port, Origin: url(origin) }
      const req = request({ hostname: loopback, port: host.port, path, headers }, res => {
        let body = ''
        res.on('data', chunk => { body += chunk })
        res.on('end', () => resolve({ status: res.statusCode, body }))
      })
      req.on('error', reject)
      req.end()
    })
  }
  function upgrade(ip, origin = ip) {
    return new Promise((resolve, reject) => {
      const socket = new WebSocket('ws://' + loopback + ':' + host.port + '/match', {
        headers: { Host: ip + ':' + host.port }, origin: url(origin), handshakeTimeout: 2000
      })
      socket.once('open', () => { socket.close(); resolve(101) })
      socket.once('unexpected-response', (_req, res) => { res.resume(); resolve(res.statusCode) })
      socket.once('error', reject)
    })
  }
  return { host, get, upgrade, url, move: ip => { wifi = ip } }
}

test('an active LAN host follows Wi-Fi changes for pages, invitations and match upgrades', async t => {
  const { host, get, upgrade, url, move } = await fixture(t, true)
  assert.deepEqual(host.info.urls, [url(oldIP), url(loopback)])
  assert.equal((await get(oldIP)).status, 200)
  move(newIP)
  assert.equal((await get(newIP)).status, 200)
  assert.equal((await get(oldIP)).status, 403)
  const info = JSON.parse((await get(loopback, '/api/info')).body)
  assert.deepEqual(info.urls, [url(newIP), url(loopback)])
  assert.deepEqual(host.info.urls, info.urls)
  assert.equal(await upgrade(newIP), 101)
  assert.equal(await upgrade(oldIP), 403)
  assert.equal(await upgrade(newIP, oldIP), 403)
  assert.equal((await get(newIP, '/', oldIP)).status, 403)
  assert.equal((await get('203.0.113.7')).status, 403)
  assert.equal((await get('192.168.20.99')).status, 403)
  move(null)
  assert.deepEqual(host.info.urls, [url(loopback)])
  assert.equal((await get(newIP)).status, 403)
  assert.equal((await get('localhost')).status, 200)
})

test('solo hosts never advertise or accept Wi-Fi addresses', async t => {
  const { host, get, upgrade, url, move } = await fixture(t, false)
  move(newIP)
  assert.deepEqual(host.info.urls, [url(loopback)])
  assert.equal((await get(newIP)).status, 403)
  assert.equal(await upgrade(newIP), 403)
  assert.equal((await get(loopback)).status, 200)
})

test('the lobby explains the Mac camera helper and keeps the correct invite mode',t=>{
  const node=(tag,text='')=>({
    tag,text,children:[],append(...items){this.children.push(...items)},
    replaceChildren(){this.children=[]},addEventListener(){},setAttribute(){}
  })
  const lobby=node('div'),pause=node('div')
  const previous=globalThis.document
  globalThis.document={getElementById:id=>id==='lan-guide'?lobby:pause}
  t.after(()=>{if(previous)globalThis.document=previous;else delete globalThis.document})
  const ui={element:node,button:node,show(){},setText(){}}
  const server={lan:false,urls:['http://'+oldIP+':4783']}
  const open=crew=>updateParty({server,crew,explore:crew,together:crew,mapId:'cape',tour:{name:'Aphelion'}},ui)
  open(false)
  assert.match(lobby.innerHTML,/Host on LAN.*npm run lan/)
  server.lan=true
  server.urls.unshift('http://169.254.33.7:4783')
  for(const crew of [true,false]){
    open(crew)
    for(const panel of [lobby,pause]){
      assert.match(panel.children[0].text,/camera.*Join Parallax\.command.*keyboard/i)
      const link=panel.children.find(child=>child.tag==='div').children[0].text
      assert.equal(new URL(link).hostname,oldIP)
      assert.equal(panel.children.filter(child=>child.tag==='div').length,1)
      assert.equal(new URL(link).searchParams.get('mode'),crew?'trail':'lan')
    }
  }
})
