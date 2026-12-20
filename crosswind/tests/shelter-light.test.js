import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { boxes as ridge } from '../shared/ridge.js'
import { boxes as storm } from '../shared/storm.js'
import { boxes as cape } from '../shared/cape.js'
import { shelterLight } from '../client/shelter-light.js'

test('sky light enters through open doors, fades inside and leaves roofs untouched', () => {
  for (const [boxes,x,z,wall] of [[ridge,20.7,.3,17],[storm,-12.25,24,-18]]) {
    const light = shelterLight(boxes)
    const samples = [-1.5,.1,1,2.5,4.5].map(d => light.at(x,1.55,z-d).sky)
    assert.ok(samples[0]>.97 && samples[1]>.65,samples.join())
    assert.ok(samples[2]<.6 && samples[3]<.24 && samples[4]<.11,samples.join())
    assert.ok(samples[2]>samples[3] && samples[3]>samples[4])
    assert.ok(light.at(wall,1.55,z-1).sky < samples[2]*.7)
    assert.equal(light.at(x,6,z-4).sky,1)
    assert.equal(light.at(x,1.55,z+2).sky,1)
  }
})

test('lamp spill follows the fixtures, with a continuous threshold at walking speed', () => {
  const light=shelterLight(cape,[{x:0,z:19.5,radius:1.4}])
  assert.ok(light.at(0,1.5,19.5).lamp>.8)
  assert.equal(light.at(0,1.5,23).lamp,0)
  assert.equal(light.at(0,6,19.5).lamp,0)
  let last=1
  for (let i=0;i<52;i++) {
    const {sky}=light.at(0,1.55,21.8-i*.04)
    assert.ok(Math.abs(last-sky)<.09)
    last=sky
  }
  assert.ok(last<.4)
})

test('existing material edits and cached shader variants survive shelter lighting', () => {
  const light=shelterLight(ridge)
  const material=new THREE.MeshStandardMaterial()
  material.customProgramCacheKey=()=>'scan'
  material.onBeforeCompile=shader=>{shader.uniforms.original={value:true}}
  const group=new THREE.Group()
  group.add(new THREE.Mesh(new THREE.BoxGeometry(),material))
  light.install(group)
  light.install(group)
  const shader={uniforms:{},vertexShader:'#include <project_vertex>',fragmentShader:'#include <lights_fragment_end>'}
  material.onBeforeCompile(shader)
  assert.equal(shader.uniforms.original.value,true)
  assert.equal(shader.uniforms.shelterMap.value,light.map)
  const direction=shader.uniforms.shelterDirection.value
  assert.equal(direction.format,THREE.RGFormat)
  assert.equal(direction.image.data.length,light.map.image.data.length/2)
  assert.equal(direction.minFilter,THREE.LinearFilter)
  assert.ok(material.customProgramCacheKey().startsWith('scan'))
  assert.equal(shader.fragmentShader.match(/uniform sampler2D shelterMap/g).length,1)
  assert.match(shader.fragmentShader,/reflectedLight.indirectSpecular/)
})

test('the first-person rig interpolates the same three light slices as a visible operator', () => {
  const light=shelterLight(ridge,[{x:22,y:4.58,z:-10.49,w:.37,d:1.73,radius:4.17}])
  const {width,height,data}=light.map.image
  assert.equal(height,3*width)
  assert.equal(data.length,width*height*4)
  const x=20.625, z=-10.375
  const i=Math.floor(width*(.5+x/80)), j=Math.floor(width*(.5+z/80))
  const texel=layer=>data[((layer*width+j)*width+i)*4+1]/255
  for (const [y,expected] of [[.12,texel(0)],[.81,(texel(0)+texel(1))/2],
    [1.5,texel(1)],[2.35,(texel(1)+texel(2))/2],[3.2,texel(2)]]) {
    assert.ok(Math.abs(light.at(x,y,z).warm-expected)<1e-6)
  }
  assert.ok(texel(1)>texel(0))
  assert.deepEqual(light.at(x,6,z),{sky:1,lamp:0,warm:0,cool:0})
})

test('gloves turn toward the visible end of a strip and lose its tint outdoors', () => {
  const lamp={x:22,y:4.58,z:-10.49,w:.37,d:1.73,radius:4.17}
  const light=shelterLight(ridge,[lamp])
  const toward=new THREE.Vector3()
  for (const x of [20.7,23.3]) {
    const energy=light.at(x,1.35,-10.49,toward)
    assert.ok(energy.warm>.6)
    assert.ok(toward.y>.85 && toward.y<1)
    assert.ok(Math.abs(toward.z)<.05)
    assert.ok(toward.x*(lamp.x-x)>.3)
    assert.ok(Math.abs(toward.length()-1)<1e-6)
  }
  assert.equal(light.at(20.7,1.35,2,toward).lamp,0)
  assert.deepEqual(toward.toArray(),[0,1,0])
})
