// The start page: its list tells the matches apart, and the credits name what the game is built on.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { loads } from '../client/prepare.js'

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8')

test('each entry in the list is different, and a quick match says which map', () => {
  const names = loads.flatMap(load => load.places.map(place => place.name))
  assert.equal(new Set(names).size, names.length)
  assert.deepEqual(names.filter(name => name.startsWith('Quick match')),
    ['Quick match · Blackwater', 'Quick match · Cape Solis', 'Quick match · Frostline'])
})

test('every runtime dependency is credited with its installed version', () => {
  const credits = read('ATTRIBUTION.md')
  for (const name of Object.keys(JSON.parse(read('package.json')).dependencies)) {
    const { version } = JSON.parse(read(`node_modules/${name}/package.json`))
    assert.ok(credits.toLowerCase().includes(`[${name === 'three' ? 'three.js' : name}]`) && credits.includes(version), `${name} ${version}`)
  }
})

test('the credits on screen keep every CC BY credit and leave the build notes out', () => {
  const page = read('index.html')
  const screen = page.slice(page.indexOf('id="credits-text"'), page.indexOf('id="ask"'))
  const rows = [...read('ATTRIBUTION.md').matchAll(/\[([^\]]+)\]\((https:\/\/sketchfab\.com\/[^)]+)\) \| (\S+) \|/g)]
  assert.equal(rows.length, 6)
  for (const [, title, url, author] of rows) assert.ok(screen.includes(`href="${url}"`) && screen.includes(title) && screen.includes(author), title)
  for (const need of ['licenses/by/4.0', 'were changed', 'NSF EIA-0196217']) assert.ok(screen.includes(need), need)
  assert.doesNotMatch(screen.replaceAll('three.js', 'three'), /MD5|client\/|public\/|\.(js|glb|jpg|py|txt)\b|channel|game server/i)
})
