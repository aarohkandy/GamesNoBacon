// Exercise the same fixed-port production commands used by the suite launcher.
// The check only stops processes that it started.
import { createServer } from 'node:net'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import assert from 'node:assert/strict'
import { setTimeout as delay } from 'node:timers/promises'

const local = 'http://127.0.0.1:4781'
async function check(lan) {
  const command = lan ? ['run','lan'] : ['start']
  const child = spawn('npm', command, { detached: true, stdio:['ignore','pipe','pipe'] })
  const done = once(child, 'exit')
  let log = ''
  child.stdout.on('data', chunk => { log += chunk })
  child.stderr.on('data', chunk => { log += chunk })
  try {
    const start = Date.now()
    while (!log.includes('Press Ctrl+C to stop.')) {
      if (child.exitCode !== null || Date.now() - start > 60000) {
        throw new Error('Could not start the production host. Check whether port 4781 is already occupied.\n' + log)
      }
      await delay(100)
    }
    const root = await fetch(local)
    assert.equal(root.status, 200)
    const page = await root.text()
    assert.match(page, /Crosswind/)
    const script = page.match(/<script [^>]*src="(\/assets\/[^"]+\.js)"/)?.[1]
    assert.ok(script)
    const bundle = await fetch(local + script)
    assert.equal(bundle.status, 200)
    assert.doesNotMatch(await bundle.text(), /inspectArena/)
    const info = await (await fetch(local + '/api/info')).json()
    assert.equal(info.lan, lan)
    if (!lan) assert.deepEqual(info.urls, [local])
    for (const url of info.urls) {
      const response = await fetch(url + '/api/info', { signal:AbortSignal.timeout(4000) })
      assert.equal(response.status, 200)
      assert.deepEqual((await response.json()).urls,info.urls)
    }
    console.log('npm', ...command, 'launcher, script and', info.urls.length, 'host address(es) verified')
  } finally {
    if (child.exitCode === null && child.signalCode === null) process.kill(-child.pid, 'SIGTERM')
    await done
  }
}
// Do not rebuild dist while somebody is already playing on this port.
const probe = createServer()
probe.listen(4781, '127.0.0.1')
await once(probe, 'listening')
probe.close()
await once(probe, 'close')
await check(false)
await check(true)
