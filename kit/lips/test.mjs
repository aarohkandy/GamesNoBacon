// node kit/lips/test.mjs : plays every take through lips.js on a fake head, frame by frame, as the game would.
import assert from 'node:assert/strict'
import { readFile, readdir } from 'node:fs/promises'
import { createLips, loadTrack } from './lips.js'

globalThis.fetch = async url => ({ ok: true, json: async () => JSON.parse(await readFile(new URL(url))) })
const names = ['jawOpen', 'mouthClose', 'mouthPucker', 'mouthFunnel', 'eyeBlinkLeft', 'browInnerUp', 'mouthFrownLeft']
const mesh = { morphTargetDictionary: Object.fromEntries(names.map((n, i) => [n, i])), morphTargetInfluences: names.map(() => 0) }
const at = n => mesh.morphTargetInfluences[mesh.morphTargetDictionary[n]]
const lips = createLips({ traverse: f => f(mesh) })

const dir = new URL('./data/', import.meta.url)
let takes = 0, shut = 0
for (const file of await readdir(dir)) {
  if (file === 'index.json') continue
  const track = await loadTrack(new URL(file, dir))
  mesh.morphTargetInfluences.fill(0)
  for (let i = 0; i <= track.dur * 60; i++) {
    const t = i / 60
    // a mood that rewrites the frown every frame, as skin.js does
    mesh.morphTargetInfluences[mesh.morphTargetDictionary.mouthFrownLeft] = .5
    lips.apply({ track, time: t }, 1 / 60)
    for (const v of mesh.morphTargetInfluences) assert(v >= 0 && v <= 1, file)
    if (track.mbp.some(([s, e]) => t >= s && t <= e)) { assert(at('jawOpen') - at('mouthClose') < .02, `${file}: lips open on m/b/p at ${t}`); shut++ }
  }
  for (let i = 0; i < 40; i++) lips.apply(null, 1 / 60)
  assert(at('jawOpen') < 1e-3 && at('mouthClose') < 1e-3, file + ': mouth left open')
  assert(Math.abs(at('mouthFrownLeft') - .5) < 1e-3, file + ': mood not handed back')
  takes++
}
console.log(`ok: ${takes} takes, ${shut} closed frames on m/b/p, mouth rests afterwards`)
