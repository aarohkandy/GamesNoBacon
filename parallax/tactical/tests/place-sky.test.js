import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { createPlaceSky, skyUniforms, SKIES } from '../client/place-sky.js'

const scene = new T.Scene()
scene.background = new T.Color()
scene.fog = new T.FogExp2(0, .01)
const sky = createPlaceSky(scene)
const shaders = [sky.dome, sky.ring, sky.stars].map(o => o.material)
// The shader as the driver sees it, without what only one of the two stages compiles.
const stage = source => source.replace(/\/\/.*$/gm, '').replace(/#ifdef STARS[\s\S]*?#else[\s\S]*?#endif/g, '')

// A shader that does not build says nothing: the thing is simply not drawn. These are the ways it has happened.
test('the sky shaders name nothing the language keeps and their vertex stages ask for no fragment', () => {
  for (const { vertexShader, fragmentShader } of shaders) {
    for (const source of [vertexShader, fragmentShader]) {
      const taken = /\b(float|int|vec[234]|mat[34]|bool)\s+(cast|filter|input|output|sample|common|active|half|flat|smooth|patch|using|partition|resource|noise)\b/
      assert.equal(taken.exec(stage(source))?.[0], undefined)
    }
    assert.ok(!/gl_FragCoord|fwidth|dFd[xy]|discard/.test(stage(vertexShader)))
  }
})

test('every place gets its sky, its ring keeps what a place file leaves out, and nothing is built twice', () => {
  for (const id of Object.keys(SKIES)) sky.show(undefined, { id })
  sky.show({ ring: { at: [72, 27, 9], radius: 19, gap: 0 } }, { id: 'concourse' })
  assert.equal(sky.ring.visible, true)
  assert.equal(skyUniforms.bold.value, SKIES.concourse.ring.bold)
  assert.equal(skyUniforms.smoke.value, 0)
  sky.show({ sky: { zenith: 0, horizon: 0, glow: 0, glowDir: [0, 0, -1] } }, { id: 'turbine', map: 'cape' })
  assert.equal(skyUniforms.smoke.value, 1, 'a place file writes its own colours and keeps the smoke')
  sky.show(undefined, { id: 'port-meridian', map: 'cape' })
  assert.equal(sky.ring.visible, false)
  assert.equal(createPlaceSky(scene), sky)
  assert.equal(scene.children.length, 3)
})
