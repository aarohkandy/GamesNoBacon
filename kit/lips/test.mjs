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
let takes = 0, shut = 0, nodded = 0, looked = 0
for (const file of await readdir(dir)) {
  if (file === 'index.json') continue
  const track = await loadTrack(new URL(file, dir))
  mesh.morphTargetInfluences.fill(0)
  for (let i = 0; i <= track.dur * 60; i++) {
    const t = i / 60
    // a mood that rewrites the frown every frame, as skin.js does
    mesh.morphTargetInfluences[mesh.morphTargetDictionary.mouthFrownLeft] = .5
    // and its own idle blink, which also shades the eyeball: the lid must never be more open than that, or the
    // eye shows black (the pixel check on real frames is in proof/live.mjs)
    const idle = Math.max(0, 1 - Math.abs((t % 1.9) - .5) / .14)
    mesh.morphTargetInfluences[mesh.morphTargetDictionary.eyeBlinkLeft] = idle
    const cue = lips.motion({ track, time: t }, 1 / 60)
    for (const k of ['pitch', 'yaw', 'roll', 'gazeX', 'gazeY']) assert(Math.abs(cue[k]) <= .4, `${file}: ${k} ${cue[k]}`)
    if (Math.abs(cue.pitch) > .03) nodded++
    if (Math.abs(cue.gazeX) > .1) looked++
    lips.apply({ track, time: t }, 1 / 60)
    assert(at('eyeBlinkLeft') >= idle - 1e-6, `${file}: lid open over a shaded eye at ${t}`)
    for (const v of mesh.morphTargetInfluences) assert(v >= 0 && v <= 1, file)
    if (track.mbp.some(([s, e]) => t >= s && t <= e)) { assert(at('jawOpen') - at('mouthClose') < .02, `${file}: lips open on m/b/p at ${t}`); shut++ }
  }
  let cue
  for (let i = 0; i < 120; i++) { cue = lips.motion(null, 1 / 60); lips.apply(null, 1 / 60) }
  assert(Math.abs(cue.pitch) < .001 && Math.abs(cue.gazeX) < .001, file + ': head or eyes left turned')
  assert(at('jawOpen') < 1e-3 && at('mouthClose') < 1e-3, file + ': mouth left open')
  assert(Math.abs(at('mouthFrownLeft') - .5) < 1e-3, file + ': mood not handed back')
  takes++
}
assert(nodded && looked, 'no head or eye motion in any take: data is older than lips.js')
console.log(`ok: ${takes} takes, ${shut} closed frames on m/b/p, mouth, head and eyes rest afterwards`)
