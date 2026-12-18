import test from 'node:test'
import assert from 'node:assert/strict'
import { renderBed } from '../client/ambience.js'
import { fieldSample, landmarkMix, localAudio } from '../client/local-sound.js'

function inspect(wave){
  let max=0,power=0
  for(const s of wave){
    max=Math.max(Math.abs(s),max)
    power+=s*s
  }
  assert.ok(max<1&&max>.1)
  assert.ok(power/wave.length>.0005)
  assert.ok(Math.abs(wave[0])+Math.abs(wave.at(-1))<1e-6)
  return power
}

test('four environments have different stereo beds with clean seams and headroom',()=>{
  const powers=new Set()
  for(const id of ['quad','bay','ridge','cape']){
    for(const side of [-1,1])powers.add(inspect(renderBed(id,side)))
  }
  assert.equal(powers.size,8)
})
test('recordings and landmarks use finite, smoothly gated samples',()=>{
  for(const key of ['sparrow','gull','stop','bell','monitor','horn'])inspect(fieldSample(key))
})
test('the same bell pans across a half turn and recedes inside the library',()=>{
  const player={x:0,z:-15,yaw:0}
  const inside=landmarkMix('quad',player)
  const outside=landmarkMix('quad',{...player,z:-8})
  assert.ok(inside.inside&&!outside.inside)
  assert.ok(inside.level<outside.level*.5)
  assert.ok(inside.pan<0)
  assert.ok(landmarkMix('quad',{...player,yaw:Math.PI}).pan>0)
  assert.equal(landmarkMix('quad',{...player,z:-119}).air,'gull')
})
test('urgent uplinks suppress environmental cues and a finished route plays its coda just once',()=>{
  const played=[],buffers=[]
  const node=()=>({gain:{},pan:{},playbackRate:{},connect(other){return other},disconnect(){},start(at){played.push(at)}})
  const ctx={createGain:node,createStereoPanner:node,createBufferSource:node,currentTime:1,
    createBuffer(ch,n){buffers.push(n);return {getChannelData:()=>new Float32Array(n)}}}
  const sound=localAudio(ctx,node(),'quad')
  const state={phase:'live',listener:{x:14,z:4,yaw:0}}
  sound.update(state)
  ctx.currentTime=8
  sound.update({...state,device:{remaining:4}})
  assert.deepEqual(played,[])
  sound.update(state)
  sound.update(state)
  assert.deepEqual(played,[8])
  sound.recover(4,15)
  sound.recover(6,16)
  assert.equal(played.length,7)
  assert.equal(buffers.length,2)
})
