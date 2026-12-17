import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { buildRainStreet, streetHeight } from '../client/rainstreet.js'
import { mirrorCamera, streetMirror } from '../client/rainstreet-reflection.js'
import { grain } from '../client/rainstreet-maps.js'
import { scanMaps } from '../client/materials.js'

function viewpoint(x=0, y=1.55, z=29, pitch=0, yaw=0) {
  const source = new THREE.PerspectiveCamera(72, 16/9, .05, 400)
  source.position.set(x,y,z)
  source.rotation.set(pitch,yaw,0,'YXZ')
  source.updateMatrixWorld(true)
  return source
}

test('reflected projectors keep visible imagery registered to the puddle and clip below-ground geometry', () => {
  const mirror = new THREE.PerspectiveCamera()
  const projector = new THREE.Matrix4()
  for (const [eye, object] of [
    [viewpoint(), new THREE.Vector3(-3.5, 2.3, 19)],
    [viewpoint(2.1,1.02,-19,.12,Math.PI), new THREE.Vector3(-3,1.15,6)],
    [viewpoint(-14.5,2.4,20,-.22,-.73), new THREE.Vector3(8,4,-4)]
  ]) {
    const old = eye.matrixWorld.clone()
    assert.ok(mirrorCamera(eye, mirror, projector))
    assert.ok(eye.matrixWorld.equals(old))
    assert.ok(Math.abs(mirror.matrixWorld.determinant()-1) < 1e-7)
    assert.equal(mirror.position.y,-eye.position.y)
    const reflection = object.clone().project(mirror)
    assert.ok(reflection.z > -1 && reflection.z < 1)
    const below = object.clone()
    below.y = -.3
    assert.ok(below.project(mirror).z < -1)
    const water = mirror.position.clone().lerp(object, eye.position.y / (eye.position.y + object.y)).applyMatrix4(projector)
    assert.ok(Math.abs(water.x-reflection.x) < 1e-6)
    assert.ok(Math.abs(water.y-reflection.y) < 1e-6)
  }
  assert.equal(mirrorCamera(viewpoint(0,1.55,0,1.21), mirror, projector), false)
})

test('the auxiliary pass restores a nested HDR target, suppresses recursion and skips PMREM probes', () => {
  const group = new THREE.Group(), scene = new THREE.Scene()
  scene.add(group)
  const mirror = streetMirror(group, 'medium')
  const camera = viewpoint()
  const main = new THREE.WebGLRenderTarget(1440,810)
  let target = main, passes = 0, fail = false
  const renderer = {
    xr: { enabled:true },
    shadowMap: { autoUpdate:true, needsUpdate:true },
    getRenderTarget: () => target,
    getActiveCubeFace: () => 2,
    getActiveMipmapLevel: () => 1,
    setRenderTarget(t, face, level) {
      if (t === main) assert.deepEqual([face,level],[2,1])
      target = t
    },
    state: { buffers: {depth:{setMask() {}}} },
    autoClear:false, clear() {},
    render(s,c) {
      passes++
      assert.equal(s,scene)
      assert.notEqual(c,camera)
      assert.equal(group.visible,false)
      assert.equal(renderer.shadowMap.autoUpdate,false)
      assert.equal(renderer.shadowMap.needsUpdate,false)
      assert.equal(renderer.xr.enabled,false)
      assert.equal(target.texture.type,THREE.HalfFloatType)
      assert.equal(c.layers.mask,1)
      mirror.render(renderer,scene,c)
      if (fail) throw new Error('interrupted pass')
    }
  }
  camera.userData.probe = true
  mirror.render(renderer,scene,camera)
  assert.equal(passes,0)
  camera.userData.probe = false
  const cube = new THREE.CubeCamera(.1,150,null)
  cube.children[0].position.set(0,2,0)
  mirror.render(renderer,scene,cube.children[0])
  assert.equal(passes,0)
  mirror.render(renderer,scene,camera)
  mirror.render(renderer,scene,camera)
  mirror.uniforms.rainTime.value = .01
  mirror.render(renderer,scene,camera)
  assert.equal(passes,1)
  assert.equal(mirror.uniforms.streetGlass.value.image.width,640)
  mirror.setQuality('high')
  assert.equal(mirror.uniforms.streetGlass.value.image.width,960)
  mirror.uniforms.rainTime.value = .05
  fail = true
  assert.throws(() => mirror.render(renderer,scene,camera), /interrupted pass/)
  assert.equal(target,main)
  assert.equal(renderer.shadowMap.autoUpdate,true)
  assert.equal(renderer.shadowMap.needsUpdate,true)
  assert.equal(renderer.xr.enabled,true)
  assert.equal(group.visible,true)
  mirror.dispose()
  main.dispose()
})

test('rain coverage spans smooth puddles and dry islands and is reproducible', () => {
  const a = grain(), b = grain()
  let low = 0, high = 0
  for (let i=0; i<a.image.data.length; i+=4) {
    if (a.image.data[i] < 96) low++
    if (a.image.data[i] > 158) high++
  }
  assert.ok(low > 4500 && high > 4500)
  assert.deepEqual(a.image.data,b.image.data)
  a.dispose()
  b.dispose()
})

test('batched streets cover the outside and every interior at its expected height', () => {
  for (const id of ['asphalt','concrete','timber','cobbles','rust']) scanMaps(id)
  const original = globalThis.document
  globalThis.document = {
    createElement: () => ({ getContext: () => new Proxy({}, {get: () => () => {}}) })
  }
  try {
    for (const quality of ['low','medium','high']) {
      const scene = new THREE.Scene()
      const update = buildRainStreet(scene, quality)
      update(8.44, viewpoint())
      const group = scene.getObjectByName('Blackwater wet streets')
      assert.equal(group.children.length,8)
      let triangles = 0
      for (const mesh of group.children) {
        const geometry = mesh.geometry
        geometry.computeBoundingSphere()
        assert.ok(Number.isFinite(geometry.boundingSphere.radius))
        assert.ok(geometry.index.array.every(i=>i<geometry.attributes.position.count))
        triangles += geometry.index.count/3
      }
      assert.ok(triangles < 33000, 'Ground triangle budget: ' + triangles)
      for (const [x,z,name,h] of [
        [1.2,28,'avenue',0],[7.4,17,'quays',.075],[10,0,'avenue',0],
        [-18,14,'bar',.082],[20,-10,'gallery',.082],[11,12,'metro',.082]
      ]) {
        const ray = new THREE.Raycaster(new THREE.Vector3(x,4,z),new THREE.Vector3(0,-1,0))
        const [hit] = ray.intersectObjects(group.children)
        assert.equal(hit.object.name,'Blackwater / '+name)
        assert.ok(Math.abs(hit.point.y-h)<.0001)
        assert.equal(streetHeight(x,z),h)
      }
      const iron = group.getObjectByName('Blackwater / tram rails and cast iron')
      const steel = { ...THREE.ShaderLib.standard, uniforms:{} }
      iron.material.onBeforeCompile(steel)
      assert.ok(steel.fragmentShader.includes('vec3 corrosion'))
      assert.equal(iron.material.vertexColors,true)
      assert.equal(iron.material.map.name, '/materials/rust-color.jpg')
      assert.equal(iron.geometry.attributes.uv.count,iron.geometry.attributes.position.count)
      const road = group.getObjectByName('Blackwater / avenue')
      const shader = { ...THREE.ShaderLib.standard, uniforms:{} }
      road.material.onBeforeCompile(shader)
      assert.ok(shader.fragmentShader.includes('textureLod(streetGlass'))
      assert.ok(shader.fragmentShader.includes('#include <tonemapping_fragment>'))
      assert.equal(shader.uniforms.rainTime.value,8.44)
      assert.equal(road.material.map.name, '/materials/asphalt-color.jpg')
      update.dispose()
      assert.equal(scene.children.length,0)
    }
  } finally {
    globalThis.document = original
  }
})
