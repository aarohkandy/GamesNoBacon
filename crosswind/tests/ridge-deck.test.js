import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { district } from '../client/arena-mesh.js'
import { finishDeck } from '../client/ridge-deck.js'
import { ridgeSurfaces } from '../client/ridge-surfaces.js'

function stationFloor(low) {
  const previous = globalThis.document
  globalThis.document = { createElement() {
    const canvas = {}
    canvas.getContext = () => ({ canvas, fillRect() {} })
    return canvas
  } }
  try {
    const {frame,build} = district(low,ridgeSurfaces(low))
    frame(22,-9).top(0,.012,0,16,18,0xa7a5a0,'deck')
    const mesh = build().children[0]
    const {position} = mesh.geometry.attributes
    const uv = new THREE.BufferAttribute(new Float32Array(position.count*2),2)
    for (let i=0;i<position.count;i++) uv.setXY(i,(38+position.getX(i))/76,(38-position.getZ(i))/76)
    mesh.geometry.setAttribute('uv1',uv)
    mesh.material.aoMap = new THREE.Texture()
    mesh.material.aoMap.channel = 1
    return mesh
  } finally {
    globalThis.document = previous
  }
}

for (const low of [true,false]) test('Frostline stamped tread and traffic, '+(low?'low':'high'),() => {
  const floor = stationFloor(low)
  const {geometry,material} = floor
  const {uv,uv1} = geometry.attributes
  const ao = material.aoMap
  assert.ok(material.map.isDataTexture,'Deck must carry baked tread and matched roughness')
  finishDeck(floor)
  assert.equal(geometry.attributes.uv,uv)
  assert.equal(geometry.attributes.uv1,uv1)
  assert.equal(material.aoMap,ao)
  const {map,normalMap,roughnessMap} = material
  assert.equal(map.colorSpace,THREE.SRGBColorSpace)
  assert.equal(normalMap.colorSpace,THREE.NoColorSpace)
  assert.equal(roughnessMap.colorSpace,THREE.NoColorSpace)
  assert.equal(roughnessMap.channel,1)
  const shader = {fragmentShader:THREE.ShaderLib.standard.fragmentShader}
  material.onBeforeCompile(shader)
  assert.match(shader.fragmentShader,/roughnessFactor \* diffuseColor\.a/)
  assert.match(shader.fragmentShader,/texelRoughness\.r/)
  assert.match(shader.fragmentShader,/#include <lights_fragment_end>/,'Preserve traced fixture lighting')
  for (const texture of [normalMap,map]) {
    assert.equal(texture.wrapS,THREE.RepeatWrapping)
    assert.equal(texture.wrapT,THREE.RepeatWrapping)
    assert.equal(texture.minFilter,THREE.LinearMipmapLinearFilter)
    assert.ok(texture.generateMipmaps)
  }
  const size = map.image.width
  assert.equal(normalMap.image.width,size)
  const at = (x,y) => (Math.floor(y*size/4)*size+Math.floor(x*size/4))*4
  const rgb = map.image.data, n = normalMap.image.data
  const crest = at(.25,.25), base = at(.25,.295)
  assert.ok(rgb[crest]>rgb[base]+6,'Raised treads catch wear')
  assert.ok(rgb[crest+3]<rgb[base+3]-30,'Worn treads are smoother')
  assert.ok(rgb[at(0,.25)]<rgb[base]-40,'Recessed long joint')
  assert.ok(rgb[at(1,1.25)]<rgb[at(1,.25)]-40,'Offset short joints')
  assert.ok(rgb[at(.049,.049)]<rgb[base]-50,'Recessed drive on the corner fastener')
  assert.ok(n[at(.234,.25)]<120 && n[at(.266,.25)]>136,'Opposing flanks on the same ridge')
  const field = roughnessMap.image
  const traffic = (x,z) => 2*(Math.floor((38-z)*field.height/76)*field.width+Math.floor((38+x)*field.width/76))
  const central = traffic(20.7,-6), edge = traffic(15.4,-5.4)
  assert.ok(field.data[central]>field.data[edge]+30)
  assert.ok(field.data[central+1]<field.data[edge+1]-20)
})
