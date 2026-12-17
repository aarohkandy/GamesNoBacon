import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createFlypastAudio } from '../client/flypast-audio.js'

function node(){
  function param(){return {setTargetAtTime(v){this.value=v}}}
  return {gain:param(),Q:param(),pan:param(),frequency:param(),playbackRate:param(),
    start(){this.started=true},stop(t){this.end=t},connect(v){return v},disconnect(){this.released=true}}
}
test('flypast follows the listener, pitches down on departure and disconnects cleanly',()=>{
  const sources=[],levels=[],pans=[]
  const ctx={currentTime:0,createBiquadFilter:node,createGain(){levels.push(node());return levels.at(-1)},
    createBufferSource(){sources.push(node());return sources.at(-1)},createStereoPanner(){pans.push(node());return pans.at(-1)}}
  const update=createFlypastAudio(ctx,node(),{})
  update(null)
  update({distance:38,speed:8,pan:1})
  assert.equal(sources.length,0)
  update({distance:15,speed:6,pan:-1})
  const low=levels[0].gain.value
  assert.equal(pans[0].pan.value,-.92)
  ctx.currentTime+=.25
  update({distance:3,speed:6,pan:0})
  const pitch=sources[0].playbackRate.value
  assert(levels[0].gain.value>low*3)
  ctx.currentTime+=.25
  update({distance:15,speed:6,pan:1})
  assert.equal(pans[0].pan.value,.92)
  assert(sources[0].playbackRate.value<pitch)
  update(null)
  assert.equal(levels[0].gain.value,0)
  assert(sources[0].end>ctx.currentTime)
  sources[0].onended()
  assert(pans[0].released)
  assert.equal(sources.length,1)
})
