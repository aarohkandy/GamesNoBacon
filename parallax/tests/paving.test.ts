import * as THREE from 'three'
import { beforeAll, expect, it, vi } from 'vitest'
import { addPaving } from '../src/paving'
import { World } from '../src/world'

const w=new World()
let ground:ReturnType<typeof addPaving>
let shader:THREE.WebGLProgramParametersWithUniforms
let field:THREE.DataTexture

beforeAll(()=>{
  w.floor(0,-26,88,148,0)
  w.solid(6,-15,8,10,0,9)
  w.solid(-12,4,.4,.4,0,5.3)
  w.solid(30,30,4,4,8,12)
  const lamp=new THREE.Mesh(new THREE.SphereGeometry(),new THREE.MeshBasicMaterial({color:0xffd58e}))
  lamp.position.set(-11,4.72,4)
  w.static.add(lamp)
  ground=addPaving(w)
  const standard=THREE.ShaderLib.standard
  shader={
    vertexShader:standard.vertexShader,fragmentShader:standard.fragmentShader,uniforms:{}
  } as THREE.WebGLProgramParametersWithUniforms
  ground.material.onBeforeCompile(shader,{} as THREE.WebGLRenderer)
  field=shader.uniforms.quayMap.value
})

function pixels(t:THREE.DataTexture){
  const data=t.image.data
  if(!data)throw Error('Paving maps must have CPU-side pixels')
  return data
}

function read(x:number,z:number,channel:number){
  const {width,height}=field.image
  const data=pixels(field)
  const col=Math.floor((x+44)*width/88),row=Math.floor((48-z)*height/148)
  return data[(row*width+col)*4+channel]
}

it('covers the walkable rectangle in one draw without altering collisions or the static lamp',()=>{
  const bounds=new THREE.Box3().setFromObject(ground)
  expect(bounds.min.x).toBe(-44)
  expect(bounds.max.x).toBe(44)
  expect(bounds.min.z).toBeCloseTo(-100,5)
  expect(bounds.max.z).toBeCloseTo(48,5)
  expect(bounds.max.y).toBeCloseTo(0,5)
  expect(bounds.min.y).toBeCloseTo(0,5)
  expect(ground.geometry.index?.count).toBe(6)
  expect(ground.receiveShadow).toBe(true)
  expect(w.solids).toHaveLength(3)
  expect(w.floors).toHaveLength(1)
  expect(w.scene.children).toEqual([ground])
  expect(w.static.children[0].position.toArray()).toEqual([-11,4.72,4])
})

it('softens shadow contacts, excludes elevated structures and preserves real bulb positions',()=>{
  expect(read(2,-15,0)).toBeLessThan(read(1.6,-15,0))
  expect(read(1.6,-15,0)).toBeLessThan(read(.5,-15,0))
  expect(read(-12,4,0)).toBeLessThan(180)
  expect(read(30,30,0)).toBeGreaterThan(220)
  expect(read(6,-15,2)).toBeGreaterThan(80)
  expect(read(30,30,2)).toBe(0)
  expect(read(-11,4,3)).toBeGreaterThan(210)
  expect(read(-11,4,3)).toBeGreaterThan(read(-11,4.7,3))
  expect(read(-11,1,3)).toBe(0)
})

it('keeps isolated puddles with more rain at the drains and no constant wet sheet',()=>{
  const {width,height}=field.image
  const data=pixels(field)
  let wet=0, dry=0, gutter=0, worn=0
  for(let i=1;i<data.length;i+=4){
    if(data[i]>181)wet++
    if(data[i]<101)dry++
  }
  for(let z=-99;z<48;z++){
    gutter+=read(2.85,z,1)
    worn+=read(1.2,z,1)
  }
  expect(wet/(width*height)).toBeGreaterThan(.045)
  expect(wet/(width*height)).toBeLessThan(.25)
  expect(dry/(width*height)).toBeGreaterThan(.15)
  expect(gutter).toBeGreaterThan(worn*1.16)
})

it('retains Three lighting, shadow and fog stages and disposes both textures',()=>{
  expect(shader.vertexShader).toContain('vQuayUv = uv')
  expect(shader.fragmentShader).toContain('float pool = smoothstep')
  expect(shader.fragmentShader).toContain('vec4 lamps =')
  expect(shader.fragmentShader).toContain('#include <lights_fragment_begin>')
  expect(shader.fragmentShader).toContain('#include <fog_fragment>')
  const map=ground.material.map as THREE.DataTexture
  expect(pixels(map).byteLength+pixels(field).byteLength).toBeLessThan(3*1024*1024)
  const notify=vi.fn()
  field.addEventListener('dispose',notify)
  map.addEventListener('dispose',notify)
  ground.material.dispose()
  expect(notify).toHaveBeenCalledTimes(2)
})
