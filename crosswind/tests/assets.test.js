import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const game = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const sources = readdirSync(join(game, 'client'), { recursive: true })
  .map(name => join(game, 'client', String(name)))
  .filter(name => /\.(js|css)$/.test(name))

// A path from the root of the site lives in public/ (or beside index.html); the rest beside the file.
const place = (from, path) => path.startsWith('/')
  ? [join(game, 'public', path), join(game, path)].find(existsSync) ?? join(game, 'public', path)
  : resolve(dirname(from), path)

function named(file) {
  // Examples written in comments name nothing.
  const text = readFileSync(file, 'utf8').replace(/^\s*\/\/.*$/gm, '')
  const pattern = file.endsWith('.js')
    ? /new URL\(\s*['"](\.{1,2}\/[^'"$]+)['"]\s*,\s*import\.meta\.url/g
    : /url\(\s*['"]?([^'")#]+)['"]?\s*\)/g
  return [...text.matchAll(pattern)].map(match => match[1]).filter(path => !/^(data|https?):/.test(path))
}

test('every file named in new URL(...) or url(...) exists', () => {
  let count = 0
  for (const file of [...sources, join(game, 'index.html')]) {
    for (const path of named(file)) {
      count++
      const found = place(file, path.split('?')[0])
      assert.ok(existsSync(found), file.slice(game.length + 1) + ' names ' + path + ', and there is no such file')
    }
  }
  assert.ok(count > 8, 'the search found the references at all')
})

test('no two things on the page answer to one name', () => {
  const ids = [...readFileSync(new URL('../index.html', import.meta.url), 'utf8').matchAll(/\sid="([^"]+)"/g)].map(m => m[1])
  assert.deepEqual(ids.filter((id, i) => ids.indexOf(id) !== i), [])
})
