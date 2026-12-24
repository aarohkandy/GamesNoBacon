import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as THREE from 'three'
import { buildCity } from '../client/city.js'
import { selectPane } from '../client/city-paint.js'
import { scanMaps, SCAN_METRES } from '../client/materials.js'
import { boxes, rooms } from '../shared/storm.js'

// Geometry and atlas layout use the production builder. Actual canvas text,
// pictures and shading are inspected in the browser playtest.
function canvas() {
  const surface = {}
  const gradient = () => ({ addColorStop() {} })
  surface.getContext = () => new Proxy({
    canvas: surface, createLinearGradient: gradient, createRadialGradient: gradient
  }, { get: (obj,key) => obj[key] ?? (() => {}) })
  return surface
}

function rayHit(group,x,y,z,dx,dy,dz) {
  const origin = new THREE.Vector3(x,y,z)
  const direction = new THREE.Vector3(dx,dy,dz).normalize()
  const ray = new THREE.Raycaster(origin,direction)
  ray.layers.enable(1)
  const hits = ray.intersectObjects(group.children.filter(child=>child.visible),false)
  return hits[0]
}

function rayDistance(group,x,y,z,dx,dy,dz) {
  return rayHit(group,x,y,z,dx,dy,dz)?.distance ?? Infinity
}

test('Blackwater architecture has open entrances, sealed roofs, and bounded material batches', () => {
  const existing = globalThis.document
  for (const id of Object.keys(SCAN_METRES)) scanMaps(id)
  globalThis.document = { createElement:canvas }
  try {
    let previous = 0
    for (const quality of ['low','high']) {
      const scene = new THREE.Scene()
      const group = buildCity(scene,quality)
      assert.equal(group.parent,scene)
      assert.ok(group.children.length <= 24)
      // The bar's picture frames once hung over the south street, transformed twice.
      const wood = group.getObjectByName('Blackwater / walnut').geometry.getAttribute('position')
      for (let i = 0; i < wood.count; i++) assert.ok(!(Math.abs(wood.getX(i)) < 8 && wood.getY(i) > 2 && wood.getZ(i) > 30 && wood.getZ(i) < 33.9), 'walnut hangs in the open street')
      let count = 0, reflected = 0, shadowed = 0
      for (const child of group.children) {
        if (!(child instanceof THREE.Mesh)) continue
        const geo = child.geometry
        const vertices = geo.getAttribute('position').count
        for (const key of ['uv','position','normal','color']) {
          const data = geo.getAttribute(key)
          assert.equal(data.count,vertices)
          assert.ok(data.array.every(Number.isFinite),child.name + ' / ' + key)
        }
        assert.ok(geo.index.array.every(i => i<vertices))
        if (child.visible) {
          const triangles = Math.min(geo.index.count,geo.drawRange.count)/3
          count += triangles
          if (child.layers.isEnabled(0)) reflected += triangles
          if (child.castShadow) shadowed += triangles
        }
      }
      assert.ok(count > previous && count < 260000,'Triangle budget: ' + count)
      previous=count
      const window=group.getObjectByName('Blackwater / pane')
      const shape=group.getObjectByName('Blackwater / simplified silhouette')
      if (quality==='low') {
        assert.ok(reflected<6500 && shadowed<1800,'Low-quality secondary passes must use the shell')
        assert.equal(shape.visible,true)
        const simple=window.material
        group.userData.setQuality('high')
        assert.equal(shape.visible,false)
        assert.notEqual(window.material,simple)
        group.userData.setQuality('low')
        assert.equal(window.material,simple)
      } else {
        assert.ok(reflected>100000 && shadowed>80000)
        assert.equal(shape.visible,false)
      }
      assert.equal(rayDistance(group,0,1.55,29,0,0,-1),Infinity,'Clock Avenue must remain open')
      assert.ok(rayDistance(group,0,1.55,16,-1,0,0)>16,'Bar entrance must remain open')
      // Look from the café to the edges, center and upper edge of SORTIE.
      // The old off-center plaque intersected the jamb. A roof brace crossed
      // the lettering when the sign moved above the actual opening.
      const doorZ=(14.2+17.7)/2
      for (const [dz,dy] of [[-.61,1.97],[0,1.97],[.61,1.97],[-.075,2.13]]) {
        const hit=rayHit(group,-12,1.55,doorZ,3.14,dy,dz)
        assert.equal(hit?.object.name,'Blackwater / sign','Café exit plaque must be unobstructed')
        assert.ok(hit.point.x< -8.5,'The visible plaque must be inside the café')
      }
      assert.ok(rayDistance(group,0,1.55,11,1,0,0)>15,'Metro entrance must remain open')
      assert.ok(rayDistance(group,23,1.55,-10,0,1,0)<2.61,'Gallery should shelter the relay')
      for (const height of [1.63,2.49,3.28]) {
        const depth=rayDistance(group,-23.05,height,-10,0,0,-1)
        assert.ok(depth>6.55 && depth<7.01,'The western arcade must have a closed door, fanlight and spandrel')
      }
      const prints=group.getObjectByName('Blackwater / print')
      const uv=prints.geometry.getAttribute('uv')
      const labels=Array(8).fill(0)
      const faceIndex=prints.geometry.index
      const drawn=Math.min(faceIndex.count,prints.geometry.drawRange.count)
      for (let face=0;face<drawn;face+=6) {
        const i=faceIndex.getX(face)
        const tile=Math.floor(uv.getX(i)*4)+4*Math.floor((1-uv.getY(i))*9)
        if (tile>=24 && tile<32) labels[tile-24]++
      }
      assert.deepEqual(labels,Array(8).fill(1),'Each museum painting, transit chart and café notice appears once')
      const lighting = group.getObjectByName('Blackwater / pooled interior light')
      for (const room of rooms) {
        group.userData.tick(1,{ position:room })
        const {x,z} = lighting.position
        assert.ok(Math.abs(x-room.x)<room.w/2 && Math.abs(z-room.z)<room.d/2)
        for (const b of boxes.filter(item=>item.room===room.id && item.kind==='wall')) {
          const dx=Math.max(Math.abs(x-b.x)-b.w/2,0)
          const dz=Math.max(Math.abs(z-b.z)-b.d/2,0)
          assert.ok(Math.hypot(dx,dz)>1.15,room.id+' lamp is too close to a wall')
        }
        assert.ok(lighting.intensity>0)
      }
      for (const z of [.74,.75,.76]) {
        group.userData.tick(2,{ position:{ x:19,z } })
        assert.ok(lighting.intensity<.05,'The pooled light should fade before changing rooms')
      }
      group.userData.tick(2,{ position:{ x:0,z:29 } })
      assert.equal(lighting.intensity,0)
    }
  } finally {
    if (existing === undefined) delete globalThis.document
    else globalThis.document = existing
  }
})

test('Pane selection uses all three atlas regions without crossing into the adjacent row', () => {
  const tiles=new Set()
  for (const [light,damage,first,last] of [[1,0,0,7],[0,0,8,18],[0,1,19,23]]) {
    for (let i=0;i<=100;i++) {
      const index=selectPane(() => i/101,light,damage)
      assert.ok(index>=first && index<=last)
      tiles.add(index)
    }
  }
  assert.equal(tiles.size,24)
})
