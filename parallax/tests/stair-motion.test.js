import { describe, expect, it } from 'vitest'
import { MotionControl } from '../tactical/client/motion-control'
import { activateMap } from '../tactical/shared/arena.js'
import { clearPath, movePlayer } from '../tactical/shared/physics.js'

const landings = [
  { map:'cape', side:'south', x:-32.65, lane:-34.8, z:17.61, top:3.04 },
  { map:'cape', side:'north', x:-32.45, lane:-34.8, z:-6.58, top:3.04 },
  { map:'ridge', side:'south', x:32, lane:34.66, z:2.725, top:2.73 },
  { map:'ridge', side:'north', x:32, lane:34.66, z:-16.29, top:2.73 },
]

// Calibrate a neutral player, then lean sideways and lift the left hand
// mid-turn. Feed pose observations at half the client's frame rate.
function camera(fps, torso = false) {
  const m = new MotionControl()
  let tick = 0
  m.setTorso(torso)
  m.setPlaying(true)
  function frame(lean = 0, hand = .79, scale = 1) {
    const time = ++tick * 1000 / fps
    if (tick % 2) {
      const pt = (x,y) => ({ x:.5-(x-.5)*scale-lean, y:.43+(y-.43)*scale, visibility:1 })
      const p = Array.from({length:33}, () => ({x:0,y:0,visibility:0}))
      p[0] = pt(.5,.28)
      p[11] = pt(.38,.43); p[12] = pt(.62,.43)
      p[15] = pt(.36,hand); p[16] = pt(.64,.79)
      p[23] = pt(.423,.67); p[24] = pt(.577,.67)
      m.receive({ poses:[p], hands:[], time })
    }
    const { yaw } = m.steer(1/fps, m.sample(time))
    return { ...m.apply({ focus:true, forward:0, strafe:0 },true,time), deltaYaw:yaw }
  }
  for (let i=0;i<2*fps;i++) frame()
  expect(m.snapshot(2000).calibrated).toBe(true)
  return frame
}

describe.each(landings)('$map $side stair approach', ({map,side,x,lane,z,top}) => {
  it('allows a broad lateral turn even with the bot clearance margin', () => {
    activateMap(map)
    for (const offset of [-.70,0,.70]) {
      expect(clearPath(x,z+offset,lane,z+offset,.45), 'offset '+offset).toBe(true)
    }
  })

  it.each([24,30])('handles an off-center diagonal camera walk and sprint at %i fps', fps => {
    activateMap(map)
    const sign = Math.sign(lane-x)
    for (const run of [false,true]) for (const error of [-.55,.55]) {
      const frame = camera(fps)
      const p = { x, z:z+error, y:0, yaw:side==='south' ? 0 : Math.PI }
      let diagonal = false
      for (let i=0;i<5*fps && p.y<top;i++) {
        const distance = sign*(lane-p.x)
        const lean = distance>.2 ? sign*(side==='south' ? 1 : -1)*.055 : 0
        const input = frame(lean, distance<.68 ? (run ? .23 : .36) : .79)
        diagonal ||= !!(input.strafe && input.forward && input.walk===!run)
        const previous = p.y
        movePlayer(p,input,1/fps)
        expect(p.y-previous).toBeLessThanOrEqual(.20)
        expect(p.grounded).toBe(true)
      }
      expect(diagonal).toBe(true)
      expect(p.y,JSON.stringify({run,error,p})).toBe(top)
    }
  })

  it('turns onto the flight with arms down using only torso gestures', () => {
    activateMap(map)
    const fps = 30, frame = camera(fps,true)
    const sign = Math.sign(lane-x)
    const p = { x, z, y:0, yaw:-sign*Math.PI/2 }
    const target = side==='south' ? 0 : -sign*Math.PI
    function move(lean, scale) {
      const input = frame(lean,.79,scale)
      p.yaw += input.deltaYaw
      movePlayer(p,input,1/fps)
    }
    for (let i=0;i<2*fps && sign*(lane-p.x)>.24;i++) move(0,1.115)
    for (let i=0;i<8;i++) move(0,1)
    expect(Math.abs(p.x-lane)).toBeLessThan(.32)
    for (let i=0;i<3*fps && Math.abs(target-p.yaw)>.04;i++) {
      move(Math.sign(p.yaw-target)*.054,1)
    }
    for (let i=0;i<3*fps && p.y<top;i++) move(0,1.115)
    expect(p.y,JSON.stringify(p)).toBe(top)
    expect(p.grounded).toBe(true)
  })

  it('matches every 60 Hz physics substep through repeated 100 ms prediction hitches', () => {
    activateMap(map)
    const hitched = { x:lane, z, y:0 }
    const steady = { ...hitched }
    const input = { forward:side==='south' ? 1 : -1 }
    let risers = 0
    for (let i=0;i<25 && hitched.y<top;i++) {
      movePlayer(hitched,input,.1)
      for (let j=0;j<6;j++) {
        const previous = steady.y
        movePlayer(steady,input,1/60)
        if (steady.y>previous) risers++
        expect(steady.y-previous).toBeLessThanOrEqual(.20)
      }
      expect(hitched).toEqual(steady)
    }
    expect(risers).toBe(map==='cape' ? 16 : 14)
    expect(hitched.y).toBe(top)
  })
})
