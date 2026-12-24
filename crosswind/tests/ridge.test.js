import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { activateMap, mapId } from '../shared/arena.js'
import { bounds, boxes, sites, spawns, nav } from '../shared/ridge.js'
import { clearPath, visible, traceShot } from '../shared/physics.js'
import { buildRidge, configureRidgeLighting } from '../client/ridge.js'
import { buildSky } from '../client/alpine-weather.js'
import { night } from '../client/nights.js'
import { scanMaps } from '../client/materials.js'
import { arrival } from '../client/nights/Saturday.js'

test('Frostline spawns, flanks and both relay centres share a connected walkable plan', () => {
  const previous = mapId
  activateMap('ridge')
  try {
    const nodes = [...spawns.a, ...spawns.b, ...sites, ...nav]
    const reached = new Set([nodes[0]])
    for (const a of reached) {
      assert.ok(clearPath(a.x,a.z,a.x,a.z,.42), 'Blocked anchor ' + JSON.stringify(a))
      for (const b of nodes) {
        if (!reached.has(b) && clearPath(a.x,a.z,b.x,b.z,.42)) reached.add(b)
      }
    }
    assert.deepEqual(nodes.filter(n => !reached.has(n)), [])
    for (const a of spawns.a) for (const b of spawns.b) {
      assert.equal(visible(a.x,a.z,b.x,b.z), false)
    }
    assert.deepEqual(bounds, { minX:-36, maxX:36, minZ:-36, maxZ:36 })
    for (const b of boxes) {
      assert.ok(b.w>0 && b.d>0 && b.h>0)
      assert.ok(b.kind === 'canopy' ? b.y>=3.5 : b.y===0)
    }
    // The east relay has clear entrances and a solid ceiling. Cableway A is open.
    const [a,b] = sites
    assert.ok(clearPath(12,-10,b.x,b.z))
    assert.ok(clearPath(b.x,b.z,20.6,-9.25))
    assert.ok(clearPath(20.6,-9.25,20.6,1.4))
    assert.ok(clearPath(-29,-10,a.x,a.z))
    for (const [site,expected] of [[a,125],[b,4.85]]) {
      const end = traceShot({ ...site, y:0, yaw:0, pitch:Math.PI/2 },[])
      if (site === b) assert.ok(Math.abs(end.y-expected) < 1e-6)
      else assert.ok(end.y > expected)
    }
  } finally {
    activateMap(previous)
  }
})

test('Frostline generates finite batched geometry, scaled details and contact shading', () => {
  // Resolve headless scan handles before installing the canvas-only test DOM.
  for (const id of ['timber','stone','rust']) scanMaps(id)
  const previous = globalThis.document
  globalThis.document = {
    createElement() {
      const canvas = {}
      canvas.getContext = () => new Proxy({
        canvas,
        createRadialGradient: () => ({ addColorStop() {} }),
        createLinearGradient: () => ({ addColorStop() {} }),
        getImageData: () => ({ data: new Uint8ClampedArray(canvas.width * canvas.height * 4) })
      }, { get: (target, key) => target[key] ?? (() => {}) })
      return canvas
    }
  }
  try {
    const counts = []
    for (const quality of ['low','high']) {
      const scene = new THREE.Scene()
      const group = buildRidge(scene,quality)
      assert.equal(group.parent,scene)
      assert.ok(group.children.length <= 14)
      let triangles = 0
      for (const mesh of group.children) {
        const geo = mesh.geometry
        const count = geo.getAttribute('position').count
        for (const attr of ['uv','normal','color']) assert.equal(geo.getAttribute(attr).count,count)
        assert.ok(geo.index.array.every(i => i<count))
        geo.computeBoundingSphere()
        assert.ok(Number.isFinite(geo.boundingSphere.radius) && geo.boundingSphere.radius > 0)
        triangles += geo.index.count / 3
      }
      counts.push(triangles)
      const glass = group.getObjectByName('Frostline / glazing')
      assert.equal(glass.material.uniforms.sheet.value,group.getObjectByName('Frostline / graphics').material.map)
      const paneUV = glass.geometry.getAttribute('uv')
      const rooms = new Set()
      let outlook=0
      for (let i=0;i<paneUV.count;i++) {
        if (paneUV.getY(i)>.125) {
          // Panes seen from indoors show the dusk outside: one tile, above the rooms.
          assert.ok(paneUV.getY(i)<.25 && paneUV.getX(i)<.25)
          outlook++
          continue
        }
        assert.ok(paneUV.getY(i)>0)
        rooms.add(Math.floor(paneUV.getX(i)*4))
      }
      assert.ok(outlook>0,'No window looks out from the booking hall')
      assert.equal(rooms.size,4)
      const snow = group.getObjectByName('Frostline / paving')
      assert.equal(snow.geometry.getAttribute('uv1').count, snow.geometry.getAttribute('uv').count)
      assert.equal(snow.material.aoMap.channel,1)
      const deck=group.getObjectByName('Frostline / deck')
      assert.equal(deck.geometry.getAttribute('uv1').count,deck.geometry.getAttribute('position').count)
      // No painted pools of light: every pool on the ground comes from a lamp.
      assert.equal(snow.material.lightMap,null)
      assert.equal(deck.material.lightMap,null)
      assert.equal(deck.material.aoMap,snow.material.aoMap)
      assert.equal(snow.material.normalMap.image.width,quality==='low'?256:512)
      assert.equal(snow.material.map.colorSpace,THREE.SRGBColorSpace)
      assert.equal(snow.material.roughnessMap.colorSpace,THREE.NoColorSpace)
      const banks=group.getObjectByName('Frostline / snow cushions')
      assert.equal(snow.material.normalMap,banks.material.normalMap)
      assert.equal(snow.material.aoMap,banks.material.aoMap)
      const uv1=banks.geometry.getAttribute('uv1')
      const positions=banks.geometry.getAttribute('position')
      assert.equal(uv1.count,positions.count)
      let frontBank=0
      for (let i=0;i<positions.count;i++) {
        const x=positions.getX(i),y=positions.getY(i),z=positions.getZ(i)
        if (y>.35) {
          // Rooftop snow should not inherit the darkness of the walls below.
          assert.equal(uv1.getX(i),0)
          assert.equal(uv1.getY(i),1)
        } else if (x>2 && x<4.4 && z>19.1 && z<19.45) {
          // The first blue cargo case sits immediately ahead of Base Camp.
          assert.ok(Math.abs(uv1.getX(i)-(x+38)/76)<1e-6)
          assert.ok(Math.abs(uv1.getY(i)-(38-z)/76)<1e-6)
          frontBank++
        }
      }
      assert.ok(frontBank>0,'Missing bank at the Base Camp cargo case')
      for (const [layer,scan] of [['timber','timber'],['stone','stone'],['metal','rust']]) {
        const material=group.getObjectByName('Frostline / '+layer).material
        assert.equal(material.normalMap,scanMaps(scan).normalMap)
        assert.equal(material.roughnessMap,scanMaps(scan).roughnessMap)
      }
      assert.equal(group.getObjectByName('Frostline / weather').material.depthWrite,false)
      // Regression for the roof fascia cutting through the clock in both the
      // first-person south start and the lobby establishing shot.
      group.updateMatrixWorld()
      // Initial sightlines to the fork plates must beat the container or
      // retaining wall behind them. The hall exits also need visible headers.
      for (const [x,z,tx,ty,tz] of [
        [-3,29,-5.29,.716,21.134],[-3,29,3.13,1.27,19.234],
        [4,-29,5.64,.673,-24.134],[4,-29,-10.52,1.18,-27.134],
        [-5,1.25,-7.615,3.52,1.25],[5,1.25,7.615,3.52,1.25],
        [-4.8,5.7,7.615,3.52,1.25],
        [20.7,-4,20.7,3.91,.347],[18,-10.5,13.963,3.91,-10.5],
        [25.65,-14,25.65,3.91,-18.297],[26,-4.1,30.037,3.91,-4.1]
      ]) {
        const origin=new THREE.Vector3(x,1.55,z)
        const target=new THREE.Vector3(tx,ty,tz)
        const direction=target.clone().sub(origin).normalize()
        const [front]=new THREE.Raycaster(origin,direction).intersectObjects(group.children,false)
        assert.equal(front.object.name,'Frostline / graphics','Obscured route to '+target.toArray())
        assert.ok(front.point.distanceTo(target)<.002)
      }
      const arrivals=spawns.a.map(({x,z})=>new THREE.Vector3(x,1.55,z))
      for (const origin of [...arrivals, new THREE.Vector3(4,11.5,24)]) {
        for (const height of [7.1,7.56,8.07,8.19,8.33,8.7,9.27,9.55]) {
          const direction = new THREE.Vector3(0,height,8.1).sub(origin).normalize()
          const ray = new THREE.Raycaster(origin,direction)
          const [front] = ray.intersectObjects(group.children,false)
          assert.equal(front.object.name,'Frostline / graphics')
          assert.ok(Math.abs(front.point.z-8.1)<.001)
        }
      }
    }
    assert.ok(counts[0] < counts[1])
    // About 30,000 of them are the rounded snow on roofs, walls and cargo.
    assert.ok(counts[1] < 150000, 'Too many station triangles ' + counts[1])
  } finally {
    if (previous === undefined) delete globalThis.document
    else globalThis.document = previous
  }
})


test('Frostline shares a winter sun direction across the sky, mountain shader and shadows, and takes its night', () => {
  const scene = new THREE.Scene(), overlay = new THREE.Scene()
  scene.fog = new THREE.Fog(0xffffff, 50, 255)
  const { uniforms, stone } = buildSky(scene, 'low')
  const key = new THREE.DirectionalLight(), fill = new THREE.DirectionalLight()
  const hemi = new THREE.HemisphereLight()
  overlay.add(new THREE.Camera(), fill)
  const renderer = {}
  configureRidgeLighting(scene, overlay, key, hemi, renderer)
  assert.ok(key.position.equals(uniforms.sunPosition.value))
  assert.equal(stone.uniforms.sunPosition, uniforms.sunPosition)
  assert.equal(scene.fog.color, uniforms.mist.value)
  assert.equal(renderer.toneMapping, THREE.ACESFilmicToneMapping)
  assert.ok(key.intensity > hemi.intensity && key.color.r > key.color.b)
  assert.ok(hemi.color.b > hemi.color.r)

  // A night's row is the base of the next frame, and leaving it gives the dusk back.
  const dusk = { fog: scene.fog.color.getHex(), far: scene.fog.far, key: key.intensity, exposure: renderer.toneMappingExposure }
  const was = night.row
  // render.js sets the scene's own hook afterwards; the night must not depend on it.
  scene.onBeforeRender = () => {}
  const frame = () => scene.getObjectByName('Alpine afternoon').onBeforeRender()
  night.row = { fog: [0x1c2c4c, 30, 260], key: [0x8fb1d6, .6], sky: [0x0a1230, 0x3a5080], exposure: .5, probe: [.45, 0x6080c0] }
  frame()
  assert.deepEqual([scene.fog.color.getHex(), scene.fog.far, key.intensity], [0x1c2c4c, 260, .6])
  assert.equal(scene.environmentIntensity, .18 * .45)
  night.row = {}
  frame()
  assert.deepEqual([scene.fog.color.getHex(), scene.fog.far, key.intensity, renderer.toneMappingExposure], [dusk.fog, dusk.far, dusk.key, dusk.exposure])
  night.row = was
})

test('the troop train rolls in from the east, stops in six seconds and stays there', () => {
  assert.equal(arrival(0), 60)
  for (let t = .25; t < 6; t += .25) assert.ok(arrival(t) < arrival(t - .25) && arrival(t) > 0)
  assert.ok(Math.abs(arrival(6)) < 1e-9)
  for (let t = 6; t < 8; t += .05) assert.ok(Math.abs(arrival(t)) < .8)
  assert.equal(arrival(15), 0)
})
