import assert from 'node:assert/strict'
import test from 'node:test'
import * as THREE from 'three'
import { buildGlove } from '../../src/gloveModel.ts'
import { createGauntlet } from '../client/gloves.js'
import { dressSkin, shadeGauges } from '../client/model-parts.js'
import { createWristModule } from '../client/taggers.js'

// Sample the actual triangle and interpolated UV at a point on the assembled
// instrument. Bind-space probes avoid a dependency on a GPU or camera pose.
function sampleSurface(mesh, x, y, bone) {
  const { material, geometry } = mesh
  const { finish, skinIndex } = geometry.attributes
  const ray = new THREE.Raycaster(new THREE.Vector3(x, y, 100), new THREE.Vector3(0, 0, -1))
  const hit = ray.intersectObject(new THREE.Mesh(geometry, material))
    .find(({ face }) => skinIndex?.getX(face.a) === bone)
  assert.ok(hit)
  const { width, height, data } = material.map.image
  const texel = Math.floor(hit.uv.y * height) * width + Math.floor(hit.uv.x * width)
  const surface = THREE.Triangle.getInterpolatedAttribute(finish, hit.face.a, hit.face.b,
    hit.face.c, hit.barycoord, new THREE.Vector4())
  return { mask: data[4 * texel + 3], surface }
}

test('cuff bolts sit in a dark recess with a worn steel shoulder and a matte socket', () => {
  const glove = createGauntlet(false)
  const rail = glove.frame.getObjectByName('Locking cuff/shell')
  for (const x of [-.039, .039]) for (const y of [-.06, -.03]) {
    const socket = sampleSurface(rail, x, y)
    const lip = sampleSurface(rail, x + .00275, y)
    const seat = sampleSurface(rail, x + .0047, y)
    assert.ok(socket.surface.y > .7 && socket.surface.z === 0)
    assert.ok(lip.surface.z > .6 && lip.mask > 175)
    assert.ok(seat.mask < 100)
  }
  glove.dispose()
})

test('the back plate has a dial shadow, clean paint and localized through-wear', () => {
  const glove = buildGlove(false)
  const mesh = glove.root.getObjectByProperty('isSkinnedMesh', true)
  dressSkin(mesh)
  const seat = sampleSurface(mesh, -19, 41, 2)
  const paint = sampleSurface(mesh, -24, 46, 2)
  const scratch = sampleSurface(mesh, 21, 20.5, 2)
  for (const { surface } of [seat, paint, scratch]) assert.ok(Math.abs(surface.x - .5) < .01)
  assert.ok(seat.mask < 65)
  assert.equal(paint.mask, 128)
  assert.ok(scratch.mask > 210, 'bare alloy at the inner edge of the rub, sampled ' + scratch.mask)
})

test('emitter wear follows the screw pattern of each housing', () => {
  for (const [id, width, length] of [
    ['pulse', .079, .085], ['gust', .098, .091], ['vector', .088, .114], ['prism', .104, .12],
  ]) {
    const alloy = createWristModule(id).getObjectByName('tagger/' + id + '/alloy')
    for (const x of [-.302 * width, .302 * width]) for (const y of [-.342 * length, .342 * length]) {
      // Offset from the shared centre vertex of the hex socket's triangle fan.
      const socket = sampleSurface(alloy, x + .0003, y + .0001)
      const lip = sampleSurface(alloy, x * 1.088, y)
      assert.equal(socket.surface.z, 0, id + ' socket ' + [x, y])
      assert.ok(lip.surface.z > .6 && lip.mask > 175, id + ' steel lip ' + [x, y, lip.surface.z, lip.mask])
    }
  }
})

test('the lens gradient is confined to the three right wrist charge indicators', () => {
  for (const right of [false, true]) {
    const glove = buildGlove(right)
    const mesh = glove.root.children.find(m => m.material === glove.lights)
    const { color, normal, position, skinIndex } = mesh.geometry.attributes
    const original = color.clone()
    shadeGauges(mesh)
    let changed = 0, bright = 0, shaded = 0
    for (let i = 0; i < color.count; i++) {
      if (color.getX(i) === original.getX(i) && color.getY(i) === original.getY(i) &&
        color.getZ(i) === original.getZ(i)) continue
      changed++
      assert.equal(skinIndex.getX(i), 0)
      assert.ok(Math.abs(position.getX(i)) < 19 && Math.abs(position.getY(i) + 46) < 8)
      if (normal.getZ(i) > .99) {
        if (color.getY(i) > original.getY(i)) bright++
        if (color.getY(i) < original.getY(i)) shaded++
      }
    }
    assert.deepEqual([changed, bright, shaded], right ? [72, 6, 6] : [0, 0, 0])
  }
})

test('the shared skin retains its topology and separates fabric, moulded plates and metal', () => {
  const glove = buildGlove(false)
  const mesh = glove.root.getObjectByProperty('isSkinnedMesh', true)
  const g = mesh.geometry
  const original = [g.index, ...Object.values(g.attributes)].map(attr => attr.array.slice())
  dressSkin(mesh)
  const { finish, position } = g.attributes
  assert.equal(finish?.count, position.count)
  assert.ok(finish.normalized)
  const materials = new Set()
  for (let i = 0; i < finish.count; i++) {
    const roughness = finish.getY(i), metal = finish.getZ(i)
    if (finish.getX(i) > .9) {
      assert.ok(roughness > .8 && metal < .04 && finish.getW(i) === 0)
      materials.add('cloth')
    } else if (metal > .55 && roughness < .4) materials.add('alloy')
    else if (metal < .1 && roughness < .5) materials.add('plate')
  }
  assert.deepEqual(materials, new Set(['cloth', 'alloy', 'plate']))
  const after = [g.index, ...Object.values(g.attributes)]
  original.forEach((data, i) => assert.deepEqual(after[i].array, data))
})

test('the emitter has polished bevels, intact flat faces and the original seven batches', () => {
  const model = createWristModule('vector')
  const shell = model.getObjectByName('tagger/vector/shell')
  const alloy = model.getObjectByName('tagger/vector/alloy')
  const { finish, normal } = shell.geometry.attributes
  let edges = 0, faces = 0, draws = 0
  model.traverse(m => { if (m.isMesh) draws++ })
  assert.equal(draws, 7)
  assert.equal(shell.geometry.index.count, 3600)
  assert.equal(alloy.geometry.index.count, 7524)
  assert.ok(shell.material.metalness < .1 && alloy.material.metalness > .55)
  for (let i = 0; i < normal.count; i++) {
    const n = new THREE.Vector3().fromBufferAttribute(normal, i)
    assert.ok(Math.abs(n.length() - 1) < .0001)
    if (n.z > .98 && finish.getW(i) < .3) faces++
    if (n.z > .35 && n.z < .9 && finish.getW(i) > .54) edges++
  }
  assert.ok(edges > 40 && faces > 40)
})

test('both hands and all four modules share the two original mipmapped texture slots', () => {
  const textures = new Set(), shaders = new Set()
  const hands = [createGauntlet(false), createGauntlet(true)]
  const modules = ['pulse', 'gust', 'vector', 'prism'].map(createWristModule)
  for (const rig of [...hands.map(hand => hand.frame), ...modules]) {
    rig.traverse(m => {
      if (!m.isMesh || !m.material.map) return
      assert.equal(m.geometry.attributes.finish?.count, m.geometry.attributes.position.count)
      shaders.add(m.material.onBeforeCompile)
      for (const value of Object.values(m.material)) if (value?.isTexture) textures.add(value)
    })
  }
  assert.equal(shaders.size, 1)
  assert.equal(textures.size, 2)
  for (const map of textures) {
    assert.ok(map.generateMipmaps && map.minFilter === THREE.LinearMipmapLinearFilter)
    assert.ok(map.image.data.byteLength <= 256 * 256 * 4)
    const roughness = map.image.data.filter((_, i) => i % 4 === 3)
    assert.ok(new Set(roughness).size > 60)
  }
  hands.forEach(hand => hand.dispose())
})

test('each of the fifteen finger guards has its own scored contact pattern and bare edges', t => {
  for(const left of [false,true]) {
    const glove = createGauntlet(left)
    t.after(glove.dispose)
    const mesh = glove.frame.getObjectByProperty('isSkinnedMesh',true)
    const { skinIndex, finish, uv } = mesh.geometry.attributes
    const { width, height, data } = mesh.material.map.image
    const masks = new Set()
    for(let bone=3;bone<18;bone++) {
      let minU=1, minV=1, maxU=0, maxV=0, count=0
      for(let i=0;i<finish.count;i++) {
        if(skinIndex.getX(i)!==bone || Math.abs(finish.getX(i)-.5)>.01) continue
        count++
        minU=Math.min(minU,uv.getX(i)); maxU=Math.max(maxU,uv.getX(i))
        minV=Math.min(minV,uv.getY(i)); maxV=Math.max(maxV,uv.getY(i))
      }
      assert.equal(count,32,'guard vertices on bone '+bone)
      assert.ok(minU>0 && maxU<1 && minV>0 && maxV<1)
      const patch = []
      for(let y=Math.ceil(minV*height);y<maxV*height;y++) {
        for(let x=Math.ceil(minU*width);x<maxU*width;x++) patch.push(data[4*(x+y*width)+3])
      }
      assert.ok(Math.min(...patch)<60 && Math.max(...patch)>205)
      masks.add(patch.join(','))
    }
    assert.equal(masks.size,15)
  }
})
