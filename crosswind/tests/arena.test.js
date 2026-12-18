import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { boxes, nav, sites, spawns } from '../shared/arena.js'
import { clearPath, visible } from '../shared/physics.js'
import { buildArena } from '../client/arena.js'
import { scanMaps } from '../client/materials.js'

test('every start and uplink connects to the same navigable street network', () => {
  const nodes = [...spawns.a, ...spawns.b, ...sites, ...nav]
  const reached = new Set([nodes[0]])
  for (const a of reached) {
    assert.ok(clearPath(a.x, a.z, a.x, a.z), JSON.stringify(a))
    for (const b of nodes) {
      if (!reached.has(b) && clearPath(a.x, a.z, b.x, b.z)) reached.add(b)
    }
  }
  assert.deepEqual(nodes.filter(n => !reached.has(n)), [])
  for (const a of spawns.a) for (const b of spawns.b) {
    assert.ok(!visible(a.x, a.z, b.x, b.z), 'opposing starts need solid cover')
  }
  for (const b of boxes) {
    assert.ok(b.w > 0 && b.d > 0 && b.h > 0 && b.y >= 0)
    assert.ok(b.kind === 'arch' ? b.y > 2.8 : b.y === 0)
  }
})

// Exercise the real mesh generator independently of the browser rasterizer.
// Canvas drawing is checked in the browser smoke test.
test('Cape Solis meshes are finite, batched, and less dense on low quality', () => {
  for (const id of ['concrete','plaster','masonry','stone','timber']) scanMaps(id)
  const previous = globalThis.document
  globalThis.document = {
    createElement() {
      const canvas = {}
      canvas.getContext = () => new Proxy({
        canvas,
        createLinearGradient: () => ({ addColorStop() {} }),
        getImageData: () => ({ data: new Uint8ClampedArray(canvas.width * canvas.height * 4) })
      }, { get: (target, key) => target[key] ?? (() => {}) })
      return canvas
    }
  }
  try {
    const counts = []
    for (const quality of ['low', 'high']) {
      const scene = new THREE.Scene()
      const group = buildArena(scene, quality)
      assert.equal(group.parent, scene)
      assert.equal(group.children.length, 10)
      let triangles = 0
      for (const mesh of group.children) {
        const geo = mesh.geometry
        const vertices = geo.getAttribute('position').count
        assert.equal(geo.getAttribute('uv').count, vertices)
        assert.equal(geo.getAttribute('normal').count, vertices)
        assert.ok(geo.index.array.every(i => i < vertices))
        geo.computeBoundingSphere()
        assert.ok(Number.isFinite(geo.boundingSphere.radius) && geo.boundingSphere.radius > 0)
        triangles += geo.index.count / 3
      }
      counts.push(triangles)
      const paving = group.getObjectByName('Solis / paving')
      assert.equal(paving.geometry.getAttribute('uv1').count, paving.geometry.getAttribute('uv').count)
      assert.equal(paving.material.aoMap.channel, 1)
      for (const name of ['stone','plaster','timber','paving']) {
        const {material} = group.getObjectByName('Solis / ' + name)
        const scan=scanMaps(name==='paving' ? 'concrete' : name)
        const reduced=quality==='low' && name==='timber'
        assert.ok(material.normalMap===(reduced?null:scan.normalMap), name+' should use the scan normal')
        assert.ok(material.roughnessMap===(reduced?null:scan.roughnessMap), name+' should use surface roughness')
        assert.equal(material.bumpMap,null)
        if (name!=='paving') assert.ok(material.map===scan.map, name+' should use its colour scan')
      }
      // Both routes should be legible from the covered walkway before the
      // player chooses a side of the planter. The sign faces the Quay.
      for (const x of [-3.22, .72]) {
        const eye = new THREE.Vector3(0,1.58,18)
        const dir = new THREE.Vector3(x,1.88,8.162).sub(eye).normalize()
        const [marker] = new THREE.Raycaster(eye,dir).intersectObject(group)
        assert.equal(marker?.object.name, 'Solis / graphics')
        assert.ok(Math.abs(marker.point.z - 8.162) < .01)
      }

      // From either spawn, the Jetty paint points west and Atrium points east.
      for (const z of [25.64,-25.84]) for (const side of [-1,1]) {
        const origin = new THREE.Vector3(2.9 * side,1,z - .2 * side)
        const [paint] = new THREE.Raycaster(origin,new THREE.Vector3(0,-1,0)).intersectObject(group)
        assert.equal(paint.object,paving)
        assert.ok(Math.abs(paint.point.y - .011) < .0001)
        const colors = paving.geometry.getAttribute('color')
        const red = colors.getX(paint.face.a), blue = colors.getZ(paint.face.a)
        assert.ok(side < 0 ? red > blue : blue > red)
      }

      // The market planter is high enough to jump into a low arch haunch.
      const jump = new THREE.Raycaster(new THREE.Vector3(31.6, 3.05, 9.36), new THREE.Vector3(0, 1, 0))
      const [vault] = jump.intersectObject(group)
      assert.ok(vault && vault.point.y > 3.79, 'the curved market vault must clear the jumping avatar')
      const sign = new THREE.Raycaster(new THREE.Vector3(29, 5.03, 14), new THREE.Vector3(0, 0, -1))
      const [lettering] = sign.intersectObject(group)
      assert.equal(lettering?.object.name, 'Solis / graphics')
      assert.ok(Math.abs(lettering.point.z - 11.162) < .01, 'the MERCADO sign must stay on the raised arch')
    }
    assert.ok(counts[0] < counts[1])
    assert.ok(counts[1] < 100000)
  } finally {
    if (previous === undefined) delete globalThis.document
    else globalThis.document = previous
  }
})
