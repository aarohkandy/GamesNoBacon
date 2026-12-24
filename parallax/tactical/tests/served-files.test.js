import test from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync } from 'node:fs'
import { extname, join, relative, resolve } from 'node:path'
import { startHost } from '../server/host.js'

// A file type missing from the host's list is a silent 404: the clips of the people (.bin) once left the streets empty.
for (const folder of ['../../public', '../../../kit/people/assets']) {
  test('the host serves every kind of file in ' + folder.replaceAll('../', ''), async () => {
    const root = resolve(import.meta.dirname, folder)
    const one = new Map(readdirSync(root, { recursive: true, withFileTypes: true }).filter(f => f.isFile())
      .map(f => [extname(f.name), relative(root, join(f.parentPath, f.name))]))
    const host = await startHost({ port: 0, lan: false, root })
    try {
      for (const [kind, file] of one) {
        const reply = await fetch(`http://127.0.0.1:${host.port}/${file}`)
        await reply.body?.cancel()
        assert.equal(reply.status, 200, `${kind} (${file})`)
      }
    } finally {
      await host.close()
    }
  })
}
