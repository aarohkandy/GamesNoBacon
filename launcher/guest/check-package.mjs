// Run using the extracted runtime to catch missing dependencies and lost executable bits.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import os from 'node:os'

const runtime = process.argv[2]
const {parseInvite,loadAssets,startGuest}=await import(pathToFileURL(resolve(runtime,'guest.mjs')).href)
const manifest=JSON.parse(await readFile(resolve(runtime,'manifest.json'),'utf8'))
const files=await loadAssets(resolve(runtime,'game'),manifest)
// Simulate a private adapter for this isolated child process. Package checks
// run offline and never connect to the synthetic address.
os.networkInterfaces=()=>({en0:[{
  family:'IPv4',internal:false,address:'192.168.1.10',netmask:'255.255.255.0',
  mac:'00:00:00:00:00:00',cidr:'192.168.1.10/24'
}]})
const app=await startGuest(parseInvite('192.168.1.9:4783/?arena=ridge&mode=lan'),files)
try {
  const page=await fetch(app.url)
  assert.equal(page.status,200)
  assert.match(await page.text(),/id="play-camera"/)
  assert.equal(new URL(app.url).searchParams.get('arena'),'ridge')
  assert.equal(new URL(app.url).hostname,'127.0.0.1')
  const api=await (await fetch(new URL('/api/info', app.url))).json()
  assert.deepEqual(api,{lan:true,urls:['http://192.168.1.9:4783/']})
  for(const name of Object.keys(manifest)){
    const response=await fetch(new URL('/'+name,app.url),{method:'HEAD'})
    assert.equal(response.status,200,name)
    assert.equal(Number(response.headers.get('Content-Length')),files.get('/'+name).length,name)
  }
  console.log('Extracted runtime served the tactical menu, LAN settings and all '+files.size+' local resources.')
} finally {
  await app.close()
}
