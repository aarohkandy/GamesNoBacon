import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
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

// Our policy forbids building code from strings. A library that does it dies inside its worker and the title waits forever.
test('no script of the shared people builds code from strings', () => {
  const root = resolve(import.meta.dirname, '../../../kit/people')
  const scripts = readdirSync(root, { recursive: true, withFileTypes: true }).filter(f => f.isFile() && /\.m?js$/.test(f.name))
  assert.ok(scripts.length > 2)
  for (const f of scripts) {
    const file = join(f.parentPath, f.name)
    assert.doesNotMatch(readFileSync(file, 'utf8'), /\bnew Function\b|\bnewFunc\(Function\b|(?<![\w.])eval\(/, relative(root, file))
  }
})
