import { test } from 'node:test'
import assert from 'node:assert/strict'
import { request } from 'node:http'
import { startHost } from '../server/host.js'

function readInfo(port, host = '127.0.0.1') {
  return new Promise((resolve, reject) => {
    const req = request({ hostname: '127.0.0.1', port, path: '/api/info', headers: { Host: host + ':' + port } }, res => {
      let body = ''
      res.on('data', chunk => { body += chunk })
      res.on('end', () => resolve({ status: res.statusCode, ...body && JSON.parse(body) }))
    })
    req.on('error', reject)
    req.end()
  })
}

test('LAN updates its invite and allowed host addresses after Wi-Fi changes', async () => {
  let links = []
  const host = await startHost({ lan: true, port: 0, listInterfaces: () => ({ wlan: links }) })
  try {
    const home = 'http://127.0.0.1:' + host.port
    assert.deepEqual((await readInfo(host.port)).urls, [home])
    links = ['192.168.20.16', '192.168.20.16', '203.0.113.7'].map(address => ({ address, internal: false, family: 'IPv4' }))
    assert.deepEqual((await readInfo(host.port, links[0].address)).urls, ['http://192.168.20.16:' + host.port, home])
    assert.equal((await readInfo(host.port, links[2].address)).status, 403)
    links = []
    assert.equal((await readInfo(host.port, '192.168.20.16')).status, 403)
    assert.deepEqual((await readInfo(host.port)).urls, [home])
  } finally {
    await host.close()
  }
})
