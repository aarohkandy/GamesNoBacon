import * as THREE from 'three'
import { expect, it, vi } from 'vitest'
import { districtLight } from '../src/districtLight'
import { addPaving } from '../src/paving'
import { World } from '../src/world'

function prepared(material:THREE.Material, template:'basic'|'standard') {
  const {vertexShader,fragmentShader}=THREE.ShaderLib[template]
  const shader={vertexShader,fragmentShader,uniforms:{}} as THREE.WebGLProgramParametersWithUniforms
  material.onBeforeCompile(shader,{} as THREE.WebGLRenderer)
  return shader
}

it('packs shallow recessed joints and opposing bevel slopes into one mipmapped stone texture',()=>{
  const world=new World()
  const ground=addPaving(world)
  const map=ground.material.map as THREE.DataTexture
  expect(map.colorSpace).toBe(THREE.NoColorSpace)
  expect(map.generateMipmaps).toBe(true)
  expect(map.anisotropy).toBeGreaterThanOrEqual(4)
  const {data,width}=map.image
  if(!data)throw Error('Missing slab texels')
  const sample=(x:number,y:number,component:number)=>data[(y*width+x)*4+component]
  let edge=0,face=0,left=0,right=0,vertical=0
  for(let y=5;y<58;y++){
    edge+=sample(100,y,0)
    face+=sample(60,y,0)
    left+=sample(98,y,1)-128
    right+=sample(101,y,1)-128
    vertical+=Math.abs(sample(60,y,2)-128)
  }
  expect(edge).toBeLessThan(face*.7)
  expect(left/53).toBeGreaterThan(15)
  expect(right/53).toBeLessThan(-15)
  expect(vertical/53).toBeGreaterThan(.5)
  const shader=prepared(ground.material,'standard')
  expect(shader.fragmentShader).toContain('waterfrontSky(')
  expect(shader.fragmentShader.indexOf('quayNormal =')).toBeLessThan(shader.fragmentShader.indexOf('#include <lights_physical_fragment>'))
  expect(shader.fragmentShader).toContain('#include <normal_fragment_maps>')
  expect(Object.keys(shader.uniforms)).toEqual(['quayMap'])
  expect(world.scene.children).toEqual([ground])
})

it('keeps all facades in one opaque pane batch with correctly oriented view-dependent glass',()=>{
  const scene=new THREE.Scene()
  const lights=districtLight()
  const draw=()=>undefined
  const ctx={
    save:draw, restore:draw, translate:draw, fillRect:draw, beginPath:draw, arc:draw, lineTo:draw,
    closePath:draw,fill:draw,rect:draw,clip:draw,ellipse:draw,stroke:draw,strokeRect:draw,
  }
  vi.stubGlobal('document',{createElement:()=>({getContext:()=>ctx})})
  try {
    for(let i=0;i<4;i++)lights.pane(i*3,2,0,2,3,i*Math.PI/2,i)
    lights.finish(scene)
  } finally {vi.unstubAllGlobals()}
  expect(scene.children).toHaveLength(3)
  const windows=scene.getObjectByName('Waterfront / window recesses') as THREE.Mesh<THREE.BufferGeometry,THREE.MeshBasicMaterial>
  const {normal,position}=windows.geometry.attributes
  expect(position.count).toBe(24)
  expect(normal.count).toBe(24)
  for(let i=0;i<4;i++){
    expect(normal.getX(i*6)).toBeCloseTo(Math.sin(i*Math.PI/2))
    expect(normal.getZ(i*6)).toBeCloseTo(Math.cos(i*Math.PI/2))
  }
  expect(windows.material.transparent).toBe(false)
  const shader=prepared(windows.material,'basic')
  expect(shader.fragmentShader).toContain('waterfrontSky(')
  expect(shader.fragmentShader).toContain('texture2D(map,')
  expect(shader.fragmentShader).toContain('cameraPosition')
  expect(shader.fragmentShader).toContain('#include <fog_fragment>')
  expect(Object.keys(shader.uniforms)).toEqual([])
})
