import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { applyDaylight, createAtmosphere } from '../src/atmosphere'

function morning() {
  const scene = new THREE.Scene()
  const sun = new THREE.DirectionalLight()
  sun.target.position.set(0,0,-26)
  const fill = new THREE.HemisphereLight(), rim = new THREE.DirectionalLight()
  scene.add(sun,sun.target,fill,rim)
  applyDaylight(scene,sun,fill,rim)
  const direction = sun.position.clone().sub(sun.target.position).normalize()
  return { scene,sun,fill,rim,direction }
}

describe('Port Meridian daylight',()=>{
  it('aligns the visible disk, the reflected path and cast shadows in the gap above the wheel',()=>{
    const {scene,direction,sun,fill,rim} = morning()
    const tick = createAtmosphere(scene)
    const camera = new THREE.PerspectiveCamera(70,16/9,.05,850)
    const sky = scene.getObjectByName('Planet Eos') as THREE.Mesh<THREE.BufferGeometry,THREE.ShaderMaterial>
    const sound = scene.getObjectByName('Western Sound') as THREE.Mesh<THREE.BufferGeometry,THREE.ShaderMaterial>
    expect(sky.material.uniforms.sun.value).toBe(sound.material.uniforms.sun.value)
    expect(direction.distanceTo(sky.material.uniforms.sun.value)).toBeLessThan(1e-6)
    const pixel = direction.clone().project(camera)
    expect((pixel.x+1)*720).toBeGreaterThan(288)
    expect((pixel.x+1)*720).toBeLessThan(350)
    expect((1-pixel.y)*405).toBeLessThan(183)
    expect((1-pixel.y)*405).toBeGreaterThan(125)
    expect(sun.color.r).toBeGreaterThan(sun.color.b)
    expect(fill.color.b).toBeGreaterThan(fill.color.r)
    expect(rim.color.b).toBeGreaterThan(rim.color.r)
    tick(5000,camera)
    expect(direction.distanceTo(sound.material.uniforms.sun.value)).toBeLessThan(1e-6)
  })

  it('bakes a bounded HDR panorama whose strongest reflection follows the same sun',()=>{
    const {scene,sun,fill,rim,direction} = morning()
    const map = scene.environment as THREE.DataTexture
    expect(map.mapping).toBe(THREE.EquirectangularReflectionMapping)
    expect(map.colorSpace).toBe(THREE.LinearSRGBColorSpace)
    expect(map.type).toBe(THREE.HalfFloatType)
    const {data,width,height} = map.image
    if(!(data instanceof Uint16Array))throw Error('Missing half-float probe pixels')
    expect(data.byteLength).toBeLessThanOrEqual(256*1024)
    let maximum=0, peak=0
    for(let i=0;i<data.length;i+=4){
      const intensity=THREE.DataUtils.fromHalfFloat(data[i])
      if(!Number.isFinite(intensity))throw Error('Nonfinite radiance at '+i)
      if(intensity>maximum){maximum=intensity;peak=i/4}
    }
    expect(maximum).toBeGreaterThan(18)
    const lat=((Math.floor(peak/width)+.5)/height-.5)*Math.PI
    const azimuth=((peak%width+.5)/width-.5)*Math.PI*2
    const brightest=new THREE.Vector3(Math.cos(azimuth)*Math.cos(lat),Math.sin(lat),Math.sin(azimuth)*Math.cos(lat))
    expect(direction.dot(brightest)).toBeGreaterThan(.9995)
    applyDaylight(scene,sun,fill,rim)
    expect(scene.environment).toBe(map)
  })

  it('keeps the pilot clear and separates distant silhouettes without hiding them',()=>{
    const {scene}=morning()
    const fog=scene.fog as THREE.FogExp2
    const obscured=(distance:number)=>1-Math.exp(-((fog.density*distance)**2))
    expect(obscured(21)).toBeLessThan(.01)
    expect(obscured(130)).toBeGreaterThan(.2)
    expect(obscured(185)).toBeLessThan(.6)
    expect(fog.color.b).toBeGreaterThan(fog.color.r)
  })
})
