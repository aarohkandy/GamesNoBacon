import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { GEAR } from '../shared/gear.js'
import { createViewModel } from '../client/models.js'

function rig(t) {
  const camera = new T.PerspectiveCamera(68, 16/9, .01, 5)
  const view = createViewModel(camera)
  t.after(view.dispose)
  function pose(state, mirror=false, high=false) {
    const y = high ? .22 : .61
    for (let i=0;i<30;i++) view.update({
      gun:'pulse', motion:{ webcam:true, leftHanded:mirror, triggerReady:true,
        left:{x:.31,y}, right:{x:.71,y} }, time:0, ...state
    },1/60)
    camera.updateMatrixWorld(true)
  }
  function instruments(side) {
    const glove = view.group.getObjectByName(side)
    return glove.children[0].children[0].children.find(m=>m.material?.isMeshBasicMaterial)
  }
  return { camera, pose, dial:instruments('supportGlove'), lamps:instruments('gripGlove') }
}

// Measure direction on the screen after the wrist tilt, camera projection,
// mirror transform, bone transforms and lens aspect have all been applied.
function heading(dial, camera, cue) {
  const { color, position, skinIndex } = dial.geometry.attributes
  const bone = dial.skeleton.bones[0]
  const screen = v => bone.localToWorld(v).project(camera)
  const center = screen(new T.Vector3(0,-44,53))
  const offset = new T.Vector3()
  let n = 0
  for(let i=0;i<position.count;i++) {
    if (skinIndex.getX(i) !== 0 || color.getX(i) < 1.1 || (color.getZ(i) < .6) !== cue) continue
    offset.add(screen(new T.Vector3().fromBufferAttribute(position,i)).sub(center))
    n++
  }
  return n ? Math.atan2(offset.x*camera.aspect,offset.y) : null
}

test('north and a contextual arrow keep independent screen bearings across wrist rolls and handedness', t => {
  const { dial, camera, pose } = rig(t)
  for(const mirror of [false,true]) for(const high of [false,true]) {
    for(const yaw of [-Math.PI, -.72, 0, 1.21, Math.PI*2+.14]) {
      const bearing = yaw + .83
      pose({ yaw, objectiveBearing:bearing, team:high?'a':'b' },mirror,high)
      for(const cue of [false,true]) {
        const observed = heading(dial,camera,cue)
        assert.ok(Number.isFinite(observed))
        const error = observed-(cue?bearing:yaw)
        assert.ok(Math.cos(error)>.988,JSON.stringify({mirror,high,yaw,cue,error}))
      }
    }
    pose({ yaw:.5, objectiveBearing:NaN },mirror,high)
    assert.equal(heading(dial,camera,true),null)
    assert.ok(dial.geometry.attributes.position.array.every(Number.isFinite))
  }
})

function activeLamps(mesh) {
  const { color, position, skinIndex } = mesh.geometry.attributes
  const active = new Set()
  for(let i=0;i<position.count;i++) {
    if (skinIndex.getX(i) !== 0 || color.getY(i) < .12) continue
    const x = position.getX(i)
    if (Math.abs(x)<19 && Math.abs(position.getY(i)+46)<8) active.add(Math.round(x/13))
  }
  return active.size
}

test('the three charge lamps show rounds remaining and go dark during a cell exchange', t => {
  const a = rig(t), b = rig(t)
  for(const gun in GEAR) {
    for(const team of ['a','b']) {
      for(const ammo of [1,0,GEAR[gun].mag,GEAR[gun].mag/2]) {
        a.pose({ gun, team, ammo })
        assert.equal(activeLamps(a.lamps),Math.ceil(ammo/GEAR[gun].mag*3))
        assert.equal(activeLamps(b.lamps),3)
      }
      a.pose({ gun, team, reload:.5*GEAR[gun].reload })
      assert.equal(activeLamps(a.lamps),0)
    }
  }
})

test('index tip brightens only when a fresh hand can fire, independently from stored charge', t => {
  const { lamps, pose } = rig(t)
  const { color, skinIndex } = lamps.geometry.attributes
  const output = () => {
    let peak = 0
    for (let i=0; i<color.count; i++) if (skinIndex.getX(i)===5) peak = Math.max(peak,color.getX(i))
    return peak
  }
  pose({})
  const lit = output()
  assert.ok(lit>1)
  for(const state of [{ motion: { webcam:false, triggerReady:false } },
    { motion:{webcam:true, triggerReady:false} }, { reload:.01 }, { interact:.5 }, { ammo:0 }]) {
    pose(state)
    assert.ok(output()<lit*.13,JSON.stringify(state))
    pose({})
    assert.equal(output(),lit)
    assert.equal(activeLamps(lamps),3)
  }
})
