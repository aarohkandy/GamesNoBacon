import * as THREE from 'three'
import { expect, it } from 'vitest'
import { batchGeometry } from '../src/batch'
import { coastGrain } from '../src/weathering'

it('keeps brass, dark enamel and plaster distinct inside one lit batch',()=>{
  const input=new THREE.Group(),output=new THREE.Scene()
  for(const [x,color] of [0xe6b570,0x1a354e,0xd4ccc0].entries()){
    const shape=new THREE.Mesh(new THREE.BoxGeometry(),new THREE.MeshStandardMaterial({color}))
    shape.position.x=x*2
    shape.position.y=2
    if(x===2)shape.scale.set(3,5,1)
    input.add(shape)
  }
  batchGeometry(input,output)
  expect(output.children).toHaveLength(1)
  const mesh=output.children[0] as THREE.Mesh<THREE.BufferGeometry,THREE.MeshStandardMaterial>
  const response=mesh.geometry.getAttribute('finish')
  expect(response.count).toBe(72)
  expect(response.normalized).toBe(true)
  expect(response.getY(0)).toBeGreaterThan(response.getY(24))
  expect(response.getX(24)).toBeLessThan(response.getX(48))
  expect(response.getZ(48)).toBeGreaterThan(.8)
  expect(mesh.geometry.index?.count).toBe(108)
  const shader={uniforms:{},vertexShader:THREE.ShaderLib.standard.vertexShader,fragmentShader:THREE.ShaderLib.standard.fragmentShader}
  Reflect.apply(mesh.material.onBeforeCompile,mesh.material,[shader,{}])
  expect(shader.fragmentShader).toContain('texture2D(coastGrain')
  expect(shader.vertexShader).toContain('vFinish = finish')
  expect(shader.uniforms).toHaveProperty('coastGrain.value')
})
it('uses one mipmapped weathering texture across cells and leaves signage emissive',()=>{
  const t=coastGrain()
  expect(t).toBe(coastGrain())
  expect(t.generateMipmaps).toBe(true)
  expect(t.wrapS).toBe(THREE.RepeatWrapping)
  expect(t.image.data?.byteLength).toBe(256*256*4)
  const input=new THREE.Group(),output=new THREE.Scene()
  input.add(new THREE.Mesh(new THREE.BoxGeometry(),new THREE.MeshBasicMaterial({color:0xf9ac72})))
  batchGeometry(input,output)
  expect((output.children[0] as THREE.Mesh).geometry.getAttribute('finish')).toBeUndefined()
})
