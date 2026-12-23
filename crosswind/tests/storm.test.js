import test from 'node:test'
import assert from 'node:assert/strict'
import { activateMap, mapId } from '../shared/arena.js'
import { boxes, bounds, sites, spawns, nav, rooms, vehicles, fires, lamps } from '../shared/storm.js'
import { clearPath, visible, traceShot } from '../shared/physics.js'
import { botRoute } from '../shared/bots.js'
import { Scene } from 'three'
import { buildStreetProps } from '../client/streetprops.js'

function inBlackwater(fn) {
  const prev = mapId
  activateMap('storm')
  try { fn() } finally { activateMap(prev) }
}

test('Blackwater connects every navigation anchor and all twenty spawn-to-uplink routes', () => inBlackwater(() => {
  const nodes = [...spawns.a, ...spawns.b, ...sites, ...nav]
  const seen = new Set([nodes[0]])
  for (const p of seen) {
    assert.ok(clearPath(p.x,p.z,p.x,p.z,.45), 'Blocked anchor ' + JSON.stringify(p))
    for (const q of nodes) {
      if (!seen.has(q) && clearPath(p.x,p.z,q.x,q.z,.45)) seen.add(q)
    }
  }
  assert.deepEqual(nodes.filter(n => !seen.has(n)), [])
  for (const start of [...spawns.a, ...spawns.b]) {
    for (const target of sites) {
      const route = botRoute(start, target)
      assert.ok(route.length)
      let last = start
      for (const point of route) {
        assert.ok(clearPath(last.x,last.z,point.x,point.z,.38))
        last = point
      }
      assert.ok(Math.hypot(last.x-target.x,last.z-target.z) < target.r)
    }
  }
}))

test('Blackwater blocks all opening contacts while leaving the clock axis open above the tram', () => inBlackwater(() => {
  for (const a of spawns.a) for (const b of spawns.b) assert.equal(visible(a.x,a.z,b.x,b.z),false)
  assert.ok(visible(0,29,0,-39,1.55,25.5))
  assert.ok(visible(0,29,0,-39,1.55,10))
  const impact = traceShot({ ...spawns.a[0], yaw:0, pitch:0, y:0 }, [])
  // The first round out of the south start now ends in the strikers' barricade.
  assert.ok(Math.abs(impact.z-23.9) < .001)
  assert.deepEqual(bounds,{ minX:-36,maxX:36,minZ:-36,maxZ:36 })
}))

test('Walkable covered rooms have usable through routes and correctly registered ceilings', () => inBlackwater(() => {
  assert.deepEqual(new Set(rooms.map(r => r.id)),new Set(['bar','metro','gallery']))
  const paths = [
    [[-12,26],[-12,15.7],[-7,15.7]],
    [[7,11],[12,11],[13.6,7.8],[13.6,3]],
    [[13,-10.4],[23,-10.4],[21.5,-9],[21.5,-2.5]]
  ]
  for (const path of paths) {
    for (let i=1;i<path.length;i++) {
      const [x,z] = path[i-1], [u,v] = path[i]
      assert.ok(clearPath(x,z,u,v,.42), JSON.stringify(path))
    }
  }
  for (const [x,z] of [[-12,15.7],[13.6,7.8],[23,-10]]) {
    const hit = traceShot({x,y:0,z,yaw:0,pitch:Math.PI/2}, [])
    assert.ok(Math.abs(hit.y-4.15) < 1e-6)
  }
  const open = traceShot({ ...sites[0], y:0, yaw:0, pitch:Math.PI/2 }, [])
  assert.ok(open.y>120)
}))

test('Vehicle and lamp collisions match the scenery and each fire is over one burned car', () => {
  assert.ok(boxes.every(b => b.w>0 && b.h>0 && b.d>0 && b.y>=0))
  assert.equal(lamps.length,8)
  assert.ok([...vehicles,...lamps].every(b => boxes.includes(b)))
  assert.equal(vehicles.filter(b => b.burning).length, fires.length)
  for (const f of fires) {
    assert.equal(vehicles.filter(b => b.burning && Math.abs(f.x-b.x)<b.w/2 && Math.abs(f.z-b.z)<b.d/2).length,1)
  }
})


test('Batched street furniture scales to quality and registers distinct worn relay stencils', () => {
  const counts=[]
  for (const quality of ['low','high']) {
    const scene=new Scene()
    const update=buildStreetProps(scene,quality)
    const district=scene.getObjectByName('Blackwater / street furniture')
    assert.equal(district.children.length,7)
    let total=0
    for (const mesh of district.children) {
      const geo=mesh.geometry
      const {position,normal,color,uv}=geo.attributes
      assert.ok(position.array.every(Number.isFinite))
      assert.ok(normal.array.every(Number.isFinite))
      assert.ok(uv.array.every(Number.isFinite))
      assert.ok(color.array.every(Number.isFinite))
      assert.ok(geo.index.array.every(i=>i<position.count))
      total+=geo.index.count/3
    }
    for (const site of sites) {
      const stencil=district.getObjectByName('Blackwater / paint'+site.id)
      const { data,width,height } = stencil.material.map.image
      assert.equal(stencil.castShadow,false)
      assert.equal(height,width)
      let painted=0
      for (let p=3;p<data.length;p+=4) if (data[p]) painted++
      assert.ok(painted>width*height*.03 && painted<width*height*.18)
      stencil.geometry.computeBoundingBox()
      const { min,max }=stencil.geometry.boundingBox
      assert.ok(Math.abs((min.x+max.x)/2-site.x)<1e-5)
      assert.ok(Math.abs((min.z+max.z)/2-site.z)<1e-5)
      assert.ok(Math.abs((max.x-min.x)/2-site.r)<1e-5)
      assert.ok(min.y>=(site.id==='A'?.075:.082))
    }
    const light=district.getObjectByName('Blackwater / light')
    update(0)
    const intensity=light.material.color.r
    update(.2)
    assert.notEqual(light.material.color.r,intensity)
    counts.push(total)
    // One draw call per surface either way. Low stays lean; above it the rubble is laid brick by brick.
    assert.ok(total<(quality==='low' ? 40000 : 70000))
  }
  assert.ok(counts[0]<counts[1]*.65)
})
