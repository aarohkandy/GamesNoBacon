// A reload asks for every file again; an unchanged one must cost a tag, not the file.
import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, mkdir, rm, utimes, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { startHost } from '../server/host.js'

test('an unchanged file is answered with its tag alone, a changed one is sent again', async t => {
  const root = await mkdtemp(join(tmpdir(), 'cache-'))
  await mkdir(join(root, 'assets'))
  await writeFile(join(root, 'index.html'), '<p>one</p>')
  await writeFile(join(root, 'assets', 'index-abc.js'), 'export {}')
  const host = await startHost({ port: 0, root })
  t.after(async () => { await host.close(); await rm(root, { recursive: true, force: true }) })
  const get = (path, headers = {}) => fetch('http://127.0.0.1:' + host.port + path, { headers })

  const first = await get('/')
  const tag = first.headers.get('etag')
  assert.equal(first.status, 200)
  assert.equal(first.headers.get('cache-control'), 'no-cache')
  await first.text()
  const again = await get('/', { 'If-None-Match': tag })
  assert.equal(again.status, 304)
  assert.equal(await again.text(), '')

  await writeFile(join(root, 'index.html'), '<p>two, and longer</p>')
  await utimes(join(root, 'index.html'), new Date(), new Date(Date.now() + 2000))
  const changed = await get('/', { 'If-None-Match': tag })
  assert.equal(changed.status, 200)
  assert.equal(await changed.text(), '<p>two, and longer</p>')

  const built = await get('/assets/index-abc.js')
  assert.match(built.headers.get('cache-control'), /immutable/)
  await built.text()
})
