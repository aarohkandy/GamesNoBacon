import { describe, expect, it } from 'vitest'
import type { Landmark } from '../src/tracking'
import { MotionControl } from '../tactical/client/motion-control'

type Pair = [number, number]
type Player = {
  wrist?: Pair
  hand?: 'open' | 'pinch'
  lift?: number
  feet?: number
  knees?: boolean
  lean?: number
  shoulders?: number
  span?: number
  dip?: number
  walk?: boolean
  reach?: boolean
  offscreen?: boolean
  second?: boolean
  zoom?: number
  faceScale?: number
  twisted?: boolean
  lefty?: boolean
  support?: number
  gear?: Player['hand']
}

// Camera-space coordinates in a mirrored 4:3 preview. Center aim is at the
// player's right shoulder. Leg inputs are heights as fractions of thigh length.
function observation(p: Player) {
  const width = p.span ?? .13
  const height = width * .68
  const x = .5 + (p.lean ?? 0) * width
  const y = (p.shoulders ?? .20) + (p.dip ?? 0) * height
  const point = (x: number, y: number, visibility = 1) => ({x: 1-x, y, z: 0, visibility})
  const pose: Landmark[] = Array.from({length: 33}, () => point(x, y, 0))
  pose[0] = point(x, y-height)
  pose[11] = point(x-width/2, y)
  pose[12] = point(x+width/2, y)
  const hip = y+width*1.9, thigh = width*1.54
  for (const side of [0, 1]) {
    const sign = side ? 1 : -1
    const cx = x+width*.34*sign
    pose[23+side] = point(cx, hip)
    if (p.knees !== false) {
      pose[25+side] = point(cx, hip + thigh*(1-Math.max(0, sign*(p.lift ?? 0))))
      if (p.feet !== undefined) pose[27+side] = point(cx, hip + thigh*(2-Math.max(0, sign*p.feet)))
    }
  }
  const hands: Landmark[][] = []
  const side = p.lefty ? -1 : 1
  function wrist(i: number, wx: number, wy: number, shape?: Player['hand']) {
    pose[i] = point(wx, wy)
    if (!shape) return
    const hand = Array.from({length: 21}, () => point(wx, wy))
    hand[4] = point(wx+(shape === 'open' ? .24 : .02)*width, wy-height)
    hand[5] = point(wx-width*.08, wy-height*.42)
    hand[8] = point(wx, wy-height)
    hand[9] = point(wx, wy-height*.52)
    hand[17] = point(wx+width*.10, wy-height*.4)
    hands.push(hand)
  }
  wrist(p.lefty ? 16 : 15, x+(p.reach ? .5 : -.58)*width*side,
    y+(p.support ?? (p.reach || p.walk ? 0 : 1.5))*height, p.gear)
  if (p.wrist) {
    const [rx, ry] = p.wrist
    wrist(p.lefty ? 15 : 16, x+(.48*side+.64*rx)*width, y+(-.23+.8*ry)*height, p.hand)
  }
  const faceWidth = (p.faceScale ?? 1) * width
  pose[2] = point(x-faceWidth*.081, y-height*1.19)
  pose[5] = point(x+faceWidth*.081, y-height*1.19)
  if(p.twisted) {
    pose[11].z = -.29*width
    pose[12].z = .29*width
  }
  if(p.zoom) for(const v of [pose, ...hands].flat()) {
    v.x = .5+(v.x-.5)*p.zoom
    v.y = .5+(v.y-.5)*p.zoom
  }
  const poses = p.offscreen ? [] : p.second ? [pose, pose.slice()] : [pose]
  return {poses, hands}
}

function replay(base: Player = {}, hz = 15, fps = 60) {
  const control = new MotionControl()
  if (base.lefty) control.setLeftHanded(true)
  control.setPlaying(true)
  const dt = 1000 / hz
  let time = 0, nextRender = dt, yaw = 0, pitch = 0
  function frame(player: Player = {}) {
    time += dt
    control.receive({...observation({...base, ...player}), time})
    const state = control.sample(time)
    while (nextRender < time+dt-.001) {
      const delta = control.steer(1/fps, control.sample(nextRender))
      yaw += delta.yaw
      pitch += delta.pitch
      nextRender += 1000/fps
    }
    const command = control.apply({
      focus: true, forward: 0, strafe: 0, slot: 0, jump: false, fire: false,
      walk: false, crouch: false, reload: false, interact: false, aim: false,
    }, true, time)
    return {state, command, yaw, pitch}
  }
  function hold(player: Player, seconds: number) {
    return Array.from({length: Math.ceil(seconds*hz)}, () => frame(player)).at(-1)!
  }
  expect(hold({}, 1.6).state.status).toBe('locked')
  return {frame, hold, control}
}

describe.each([[10, 30], [15, 60], [24, 60]])('single screen, %i captures at %i fps', (hz, fps) => {
  it('settles fine aim on either side, even with tremor, without any head motion', () => {
    for (const side of [-1, 1]) {
      const s = replay({}, hz, fps)
      const aimed = s.hold({wrist: [.44*side, -.33]}, .48)
      expect(aimed.yaw*side).toBeLessThan(-.07)
      expect(aimed.pitch).toBeGreaterThan(.015)
      for (let i = 0; i < hz*3; i++) {
        const offset = Math.sin(i*1.9)*.024
        const next = s.frame({wrist: [.44*side+offset, -.33-offset]})
        expect(Math.abs(next.yaw-aimed.yaw)).toBeLessThan(.013)
        expect(Math.abs(next.pitch-aimed.pitch)).toBeLessThan(.012)
      }
    }
  })

  it('turns around quickly at the edges, braking on center and on release', () => {
    for (const side of [-1, 1]) {
      const s = replay({}, hz, fps)
      const sweep = s.hold({wrist: [.99*side, 0]}, 1.1)
      expect(sweep.yaw*side).toBeLessThan(-Math.PI)
      const centered = s.hold({wrist: [0, 0]}, .5)
      expect(centered.yaw).toBe(sweep.yaw)
      expect(centered.pitch).toBe(0)
      const slight = s.frame({wrist: [.26, 0]})
      expect(s.frame().yaw).toBe(slight.yaw)
    }
  })

  it('holds the last sightline as the trigger closes and still tracks a moving target', () => {
    const s = replay({}, hz, fps)
    const open = s.hold({wrist: [.38, -.18], hand: 'open'}, .5)
    const fired = s.hold({wrist: [.48, -.08], hand: 'pinch'}, .45)
    expect(fired.command.fire).toBe(true)
    expect(fired.yaw).toBe(open.yaw)
    expect(fired.pitch).toBe(open.pitch)
    const follow = s.hold({wrist: [.76, -.08], hand: 'pinch'}, .35)
    expect(follow.yaw).toBeLessThan(fired.yaw-.012)
    expect(s.frame({wrist: [.76, -.08], hand: 'open'}).command.fire).toBe(false)
  })
})

describe('framing, gesture ownership and movement', () => {
  it('makes the right turn zone reachable from a close laptop camera', () => {
    // At 58% shoulder width, the same motion as a standing player is off camera.
    const s = replay({span: .58, shoulders: .59, knees: false})
    const sweep = s.hold({wrist: [.42, 0]}, 1.25)
    expect(sweep.yaw).toBeLessThan(-2.5)
  })

  it('never borrows an open palm or a steering impulse after a loss', () => {
    const s = replay()
    expect(s.frame({wrist: [.48, 0], hand: 'open'}).state.triggerReady).toBe(true)
    const out = s.frame({offscreen: true})
    expect(out.state).toMatchObject({triggerReady: false, aimingHand: false, stride: 'hidden'})
    expect(s.frame().yaw).toBe(out.yaw)
    const held = s.frame({wrist: [0, 0], hand: 'pinch'})
    expect(held.state.triggerReady).toBe(false)
    expect(held.command.fire).toBe(false)
    const overlap = s.frame({wrist: [.75, 0], hand: 'open', second: true})
    expect(overlap.state).toMatchObject({triggerReady: false, aimingHand: false, status: 'ambiguous'})
    expect(overlap.command).toMatchObject({focus: false, fire: false, forward: 0})
  })

  it('walks from low foot lifts, runs only after quick alternating steps, and stops on two planted feet', () => {
    const s = replay({feet: 0})
    expect(s.frame().state.stride).toBe('ready')
    for (const side of [1, -1, 1]) {
      const foot = s.hold({feet: .21*side, lift: .085*side}, .17)
      expect(foot.command.forward).toBeGreaterThan(.5)
      if (side < 0) expect(foot.command.walk).toBe(true)
      s.frame()
    }
    expect(s.frame().state.stride).toBe('run')
    expect(s.hold({}, .15).command.forward).toBe(0)
  })

  it('walks in place in lean mode while keeping the support wrist independent',()=>{
    const s=replay({feet:0})
    s.control.setTorso(true)
    expect(s.hold({walk:true},.4).command.forward).toBe(0)
    s.hold({},.25)
    expect(s.hold({feet:.21,lift:.085},.17).command.forward).toBeGreaterThan(.5)
    expect(s.hold({},.24).command.forward).toBe(0)
  })

  it('brakes on knee loss and ignores a frozen knee on re-entry', () => {
    const s = replay()
    expect(s.frame({lift: .44}).command.forward).toBeGreaterThan(0)
    expect(s.frame({knees: false}).command.forward).toBe(0)
    expect(s.frame({lift: .44}).command.forward).toBe(0)
    expect(s.hold({lift: .44}, .8).command.forward).toBe(0)
    expect(s.frame({walk: true, knees: false}).command.forward).toBe(1)
  })

  it('distinguishes ordinary walking from a held knee or a jumping tracking point', () => {
    const s = replay()
    expect(s.hold({lift: .23}, .14).command).toMatchObject({forward: 1, walk: true})
    expect(s.hold({lift: .23}, .67).command.forward).toBe(0)
    s.hold({}, .5)
    for (let i = 0; i < 16; i++) {
      expect(s.frame({lift: .09*Math.sin(i*1.42)}).command.forward).toBe(0)
    }
  })

  it('keeps a reaching player still with or without leg motion and does not inherit a held step', () => {
    const s = replay()
    s.frame({lift: .4})
    const reach = s.hold({reach: true, lift: -.4, wrist: [.81, 0], hand: 'open'}, .3)
    expect(reach.command).toMatchObject({forward: 0, fire: false, interact: true})
    expect(reach.state.aimingHand).toBe(false)
    expect(s.frame({lift: -.4}).command.forward).toBe(0)
  })
})

describe.each([true, false])('left-handed preference %s', lefty => {
  it('maps controls to their physical glove and never swaps screen directions', () => {
    const s = replay({lefty})
    const trigger = lefty ? 'left' : 'right', support = lefty ? 'right' : 'left'
    const aim = s.frame({wrist: [.42, -.28], hand: 'open'})
    expect(aim.state.hint).toMatch(/pinch/i)
    expect(aim.yaw).toBeLessThan(0)
    expect(aim.pitch).toBeGreaterThan(0)
    const fired = s.frame({wrist: [.42, -.28], hand: 'pinch', walk: true})
    expect(fired.command).toMatchObject({fire: true, walk: true, forward: 1})
    expect(s.control.hands(fired.state)).toMatchObject({
      firing: true, sighting: true, leftHanded: lefty, [trigger]: {pinch: true}, [support]: {pinch: false},
    })
    expect(s.hold({reach: true}, .35).command).toMatchObject({interact: true, fire: false})
    expect(s.hold({wrist: [-.95, 0]}, .63).yaw).toBeGreaterThan(.7)
    s.control.reset()
    expect(s.control.leftHanded).toBe(lefty)
  })

  it('binds focus, reload and swap to the support hand only', () => {
    const s = replay({lefty})
    for (const [support, command] of [[.89, 'aim'], [.35, 'reload'], [-1.06, 'slot']] as const) {
      s.frame({support, gear: 'open'})
      const packets = Array.from({length: 10}, () => s.frame({support, gear: 'pinch'}).command)
      expect(packets.filter(p => p[command])).toHaveLength(command === 'aim' ? 10 : 1)
      expect(packets.every(p => !p.fire)).toBe(true)
    }
  })

  it('requires new relaxed arms after changing hands in a match', () => {
    const s = replay({lefty})
    s.frame({wrist: [0, 0], hand: 'open'})
    expect(s.frame({wrist: [0, 0], hand: 'pinch'}).command.fire).toBe(true)
    s.control.setLeftHanded(!lefty)
    expect(s.control.awaitingNeutral).toBe(true)
    const held = s.hold({lefty: !lefty, wrist: [.75, 0], hand: 'pinch'}, .4)
    expect(held.command).toMatchObject({fire: false, forward: 0})
    expect(held.state.status).toBe('locked')
    s.frame({lefty: !lefty})
    expect(s.control.awaitingNeutral).toBe(false)
    expect(s.frame({lefty: !lefty, wrist: [0, 0]}).state.hint).toContain(lefty ? 'right' : 'left')
  })

  it('will not fire a palm closing at desk height or during a gear hold', () => {
    const s = replay({lefty})
    s.frame({wrist: [0, .89], hand: 'open'})
    expect(s.frame({wrist: [0, .89], hand: 'pinch'}).command.fire).toBe(false)
    expect(s.frame({wrist: [0, 0], hand: 'pinch'}).command.fire).toBe(false)
    s.frame({wrist: [0, 0], hand: 'open', support: .36, gear: 'open'})
    const held = {wrist: [0, 0] as Pair, hand: 'pinch', support: .36, gear: 'pinch'} as const
    for (let i = 0; i < 12; i++) expect(s.frame(held).command.fire).toBe(false)
    expect(s.frame({wrist: [0, 0], hand: 'pinch'}).command.fire).toBe(false)
  })
})

describe.each([
  {span:.14, shoulders:.25, knees:true},
  {span:.48, shoulders:.57, knees:false},
])('natural retreat at shoulder width $span', base => {
  it('steps back with a sustained lean and brakes when upright without crouching', () => {
    const s = replay(base)
    expect(s.hold({zoom:.87}, .14).command.forward).toBe(0)
    const back = s.hold({zoom:.87}, .45)
    expect(back.command).toMatchObject({walk:true, crouch:false, jump:false})
    expect(back.command.forward).toBeLessThan(-.4)
    expect(s.frame().command).toMatchObject({forward:0, crouch:false, jump:false})
  })

  it('can retreat while aiming on a single screen', () => {
    const s = replay(base)
    s.hold({wrist:[0,0], hand:'open'}, .2)
    const back = s.hold({zoom:.87, wrist:[0,0], hand:'pinch'}, .56)
    expect(back.command.forward).toBeLessThan(-.4)
    expect(back.command).toMatchObject({fire:true, crouch:false, jump:false})
  })

  it('ignores shoulder foreshortening, a twisted pose, and body jitter', () => {
    const s = replay(base)
    const wobble = {zoom:.87, faceScale:1/.87, wrist:[.4,.12] as Pair}
    expect(s.hold(wobble, .43).command.forward).toBe(0)
    s.hold({}, .3)
    expect(s.hold({zoom:.87, twisted:true}, .5).command.forward).toBe(0)
    s.hold({}, .3)
    for(let i=0; i<20; i++) {
      const zoom = 1 + .056*Math.sin(i/2)
      expect(s.frame({zoom}).command.forward).toBe(0)
    }
  })

  it('will not reverse through a forward command, pause or stationary return', () => {
    const s = replay(base)
    expect(s.hold({zoom:.87, walk:true}, .5).command.forward).toBe(1)
    expect(s.hold({zoom:.87}, .5).command.forward).toBe(0)
    s.hold({}, .3)
    expect(s.hold({zoom:.87}, .5).command.forward).toBeLessThan(0)
    s.control.setPlaying(false)
    s.control.setPlaying(true)
    expect(s.hold({zoom:.87}, .4).command.forward).toBe(0)
    expect(s.frame().command.forward).toBe(0)
    expect(s.hold({zoom:.87}, .5).command.forward).toBeLessThan(0)
  })
})

describe('local body projection',()=>{
  it('scales reaches to each shoulder while keeping camera geometry out of gameplay commands',()=>{
    for(const [lefty,span] of [[false,.17],[true,.34]] as const){
      const capture = replay({lefty, span, shoulders:.39})
      const {state,command} = capture.frame({wrist:[.48,-.38],hand:'open'})
      const hands = capture.control.hands(state)
      const reach = hands[lefty?'left':'right']?.reach
      expect(reach?.lateral).toBeCloseTo(.64*.48+(lefty?.02:-.02))
      expect(reach?.lift).toBeCloseTo((.23+.38*.8)*.46)
      expect(command).not.toHaveProperty('reach')
      expect(command).not.toHaveProperty('motion')
      const lost=capture.frame({offscreen:true})
      expect(capture.control.hands(lost.state)).toMatchObject({left:null,right:null})
    }
  })
})

describe('practice target reach',()=>{
  it.each([-1,1])('reaches either pod before continuous turn begins, preserving fine aim at center (%i)', side=>{
    const s=replay()
    // The practice markers are .78 m either side at 3.8 m. Reach their
    // centres in a short sweep, then stop rotating without releasing.
    const center = Math.atan2(.78,3.8)
    const fine=s.hold({wrist:[side*.16,0]},.6)
    expect(Math.abs(fine.yaw)).toBeLessThan(.022)
    const reached=s.hold({wrist:[side*.49,0]},.6)
    expect(-reached.yaw*side).toBeGreaterThan(center)
    expect(-reached.yaw*side).toBeLessThan(center+.05)
    const settled=s.hold({wrist:[side*.49,0]},.9)
    expect(settled.yaw).toBeCloseTo(reached.yaw,5)
    expect(s.frame({}).yaw).toBe(settled.yaw)
  })
})

describe('lifting the aiming hand from a desk',()=>{
  it('does not pitch into the floor on the way up and accepts an intentional low hold',()=>{
    const s=replay()
    expect(s.frame({wrist:[.38,.38],hand:'open'}).pitch).toBe(0)
    expect(s.frame({wrist:[.38,.24],hand:'open'}).pitch).toBe(0)
    expect(s.hold({wrist:[.38,.03]},.36).pitch).toBe(0)
    s.frame()
    const low=s.hold({wrist:[0,.42]},.35)
    expect(low.pitch).toBeLessThan(-.035)
  })
})

describe('private follow-view leg cues', () => {
  it.each([false,true])('reports anatomical side with either aiming hand (lefty %s), no extra game fields', lefty => {
    const s = replay({feet:0,lefty},20)
    const pose = (player:Player) => s.control.hands(s.frame(player).state)
    expect(pose({}).step).toBeUndefined()
    expect(pose({feet:.31}).step?.lift).toBeGreaterThan(.42)
    s.hold({feet:.31},.20)
    s.hold({feet:0},.10)
    const gesture = s.frame({lift:-.43})
    const measured = s.control.hands(gesture.state).step!
    expect(measured.lift).toBeLessThan(-.67)
    expect(measured.cadence).toBeCloseTo(500/350)
    expect(gesture.command).not.toHaveProperty('step')
    expect(s.control.snapshot(0)).not.toHaveProperty('step')
    expect(pose({knees:false}).step).toBeUndefined()
    expect(pose({lift:-.45}).step).toBeUndefined()
  })

  it('gates on the existing confirmed step and suppresses hints on reset, ambiguity, crouch or seated input', () => {
    const s = replay()
    const posed = (player:Player) => s.control.hands(s.frame(player).state).step
    expect(posed({lift:.16})).toBeUndefined()
    expect(posed({lift:.16})?.lift).toBeGreaterThan(0)
    const held = s.hold({lift:.52},.8)
    expect(held.command.forward).toBe(0)
    expect(s.control.hands(held.state).step?.lift).toBe(1)
    expect(posed({lift:.42,reach:true})).toBeUndefined()
    expect(posed({})).toBeUndefined()
    expect(posed({lift:-.48})?.lift).toBeLessThan(-.8)
    const crouch = s.hold({lift:-.48,dip:.37},.56)
    expect(crouch.state.crouch).toBe(true)
    expect(s.control.hands(crouch.state).step).toBeUndefined()
    s.control.setTorso(true)
    expect(posed({lift:.35})?.lift).toBeGreaterThan(0)
    expect(posed({knees:false})).toBeUndefined()
    s.control.setTorso(false)
    expect(posed({lift:.4,second:true})).toBeUndefined()
    s.control.reset()
    expect(posed({lift:.35})).toBeUndefined()
  })
})

it('keeps a high single-leg lift visible near the lower edge after a calibrated two-foot stance', () => {
  const control = new MotionControl()
  control.setPlaying(true)
  let time = 0
  function frame(left=1,right=1) {
    const raw=observation({span:.24,shoulders:.43})
    const p=raw.poses[0]
    p[0].y=.281
    p[23].y=p[24].y=.67
    p[25].y=.67+.144*left; p[26].y=.67+.144*right
    p[27].y=.814+.144*left; p[28].y=.814+.144*right
    control.receive({...raw,time:time+=66})
    return control.sample(time)
  }
  for(let i=0;i<30;i++)frame()
  expect(frame().stride).toBe('ready')
  const high=frame(1,.39)
  expect(high.stride).toBe('walk')
  expect(control.hands(high).step?.lift).toBe(1)
  for(let i=0;i<10;i++)frame(1,.39)
  expect(frame(1,.39).forward).toBe(0)
  expect(frame(.58,.41).stride).toBe('hidden')
  expect(frame(.39,1).stride).toBe('hidden')
})
