import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { createAvatar } from '../client/models.js'

test('all twelve kits keep weighted fabric, single-bone equipment and one indexed draw', () => {
  for (const team of ['a','b']) for (const id of [0,1,2]) for (const wrist of [true,false]) {
    const actor = createAvatar(team,id)
    actor.update({id,gun:'pulse',wrist,alive:true},1/60)
    const body = actor.group.getObjectByName('Athlete')
    const { skinIndex, skinWeight } = body.geometry.attributes
    assert.ok(body.geometry.index.count / 3 < 10000)
    assert.equal(body.geometry.groups.length,0)
    const seams = new Set()
    for (let i=0; i<skinWeight.count; i++) {
      const a = skinWeight.getX(i), b = skinWeight.getY(i)
      assert.ok(a >= 0 && b >= 0 && Math.abs(a+b-1) < 1e-5)
      if (b) seams.add(body.skeleton.bones[skinIndex.getY(i)].name)
    }
    assert.deepEqual([...seams].sort(), ['Ankle.L','Ankle.R','Elbow.L','Elbow.R',
      'Knee.L','Knee.R','Shoulder.L','Shoulder.R'])
    actor.dispose()
  }
})

test('both boot collars pivot at the ankle while knee and elbow fabric follow the bend', t => {
  const actor = createAvatar('b',2)
  t.after(actor.dispose)
  const bone = name => actor.group.getObjectByName(name)
  const at = name => bone(name).getWorldPosition(new T.Vector3())
  const rotation = name => bone(name).getWorldQuaternion(new T.Quaternion())
  for (let frame=0; frame<96; frame++) {
    actor.update({id:2,gun:'vector',alive:true,speed:frame<60?5.4:0,crouch:frame>42,
      strafe:.35,forward:.93,grounded:frame<85,pitch:.3*Math.sin(.05*frame)},1/60)
    actor.group.updateMatrixWorld()
    for (const side of ['.L','.R']) {
      for (const [seam, joint] of [['Ankle','Shoe'],['Elbow','Forearm'],['Knee','Shin'],['Shoulder','Sleeve']]) {
        assert.ok(at(seam+side).distanceTo(at(joint+side)) < 1e-6)
      }
      assert.ok(rotation('Ankle'+side).angleTo(rotation('Shin'+side)) < 1e-6)
      for (const [pivot, proximal, distal] of [['Knee','Thigh','Shin'],['Elbow','Sleeve','Forearm']]) {
        const q = rotation(pivot+side), a = rotation(proximal+side), b = rotation(distal+side)
        assert.ok(Math.abs(q.angleTo(a)+q.angleTo(b)-a.angleTo(b)) < 1e-5)
      }
    }
  }
})

test('woven seams reuse the packed finish and retain finite UVs on every moving joint', t => {
  const actor = createAvatar('a',0)
  t.after(actor.dispose)
  const { material, geometry } = actor.group.getObjectByName('Athlete')
  const { seam, position } = geometry.attributes
  assert.equal(seam.count,position.count)
  const tiles = new Set()
  for (let i=0; i<seam.count; i++) {
    const u=seam.getX(i), v=seam.getY(i)
    assert.ok(u>0 && u<1 && v>0 && v<1)
    tiles.add(Math.floor(u*2)+2*Math.floor(v*4))
  }
  assert.ok(tiles.size>=6)
  assert.equal(material.roughnessMap, material.bumpMap)
  const { width, data } = material.roughnessMap.image
  assert.equal(new Set(data.filter((_,i)=>i%4===3)).size>120,true)
  assert.ok(width<=512)
})

test('the outside sleeve clears both hard shoulder shells through a cross-body reach', t => {
  const actor = createAvatar('b',1)
  t.after(actor.dispose)
  const body = actor.group.getObjectByName('Athlete')
  const pose = lateral => ({reach:{lateral,lift:.38,forward:.51}})
  const motion = {webcam:true,left:pose(.79),right:pose(-.79)}
  for(let i=0;i<40;i++)actor.update({gun:'pulse',wrist:true,alive:true,motion},1/60)
  actor.group.updateMatrixWorld(true)
  const {index,attributes:{skinIndex,uv}} = body.geometry
  for(const side of [-1,1]) {
    const bone = actor.group.getObjectByName(side<0?'Sleeve.L':'Sleeve.R')
    const inv = bone.matrixWorld.clone().invert()
    const triangles = [[],[]]
    const vertex = i => body.getVertexPosition(index.getX(i),new T.Vector3()).applyMatrix4(inv)
    for(let i=0;i<index.count;i+=3) {
      const k=index.getX(i)
      if(skinIndex.getX(k)!==bone.userData.paletteIndex)continue
      const layer = Math.floor(2*uv.getX(k))+2*Math.floor(4*uv.getY(k))
      if(layer<2)triangles[layer].push([vertex(i),vertex(i+1),vertex(i+2)])
    }
    const ray = new T.Ray(new T.Vector3(),new T.Vector3(-side,0,0)), hit = new T.Vector3()
    const shell = faces => Math.max(...faces.map(f=>(ray.intersectTriangle(...f,false,hit)?.x || 0)*side))
    for(const y of [-.096,-.06,-.048,-.036,-.03,.039]) for(const z of [-.046,-.023,.009,.029,.048]) {
      ray.origin.set(.16*side,y,z)
      const cloth = shell(triangles[0]), plate = shell(triangles[1])
      assert.ok(plate > .04 && plate-cloth>.0016, 'guard clearance '+(plate-cloth))
    }
  }
})
