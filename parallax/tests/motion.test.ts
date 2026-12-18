import { describe,expect,it } from 'vitest'
import { MotionControl } from '../tactical/client/motion-control'
import type { Landmark } from '../src/tracking'

type XY = [number,number]
type Pose = { center?:number; width?:number; y?:number; left?:XY|null; right?:XY|null }
const pt = (x:number,y:number,visibility=1) => ({ x:1-x, y, visibility, z:0 })
function pose({center=.5,width=.24,y=.43,left,right}:Pose={}):Landmark[]{
  const p = Array.from({length:33},()=>pt(center,y,0))
  p[0] = pt(center,y-width*.62)
  p[11] = pt(center-width/2,y)
  p[12] = pt(center+width/2,y)
  if(left!==null)p[15] = left?pt(...left):pt(center-width*.6,y+width*1.53)
  if(right!==null)p[16] = right?pt(...right):pt(center+width*.6,y+width*1.53)
  p[23] = pt(center-width*.32,y+width)
  p[24] = pt(center+width*.32,y+width)
  return p
}

function fingers([x,y]:XY,closed:boolean){
  const hand = Array.from({length:21},()=>pt(x,y))
  hand[0] = pt(x,y)
  hand[4] = pt(x+(closed?.006:.063),y-.12)
  hand[5] = pt(x-.023,y-.062)
  hand[8] = pt(x,y-.12)
  hand[9] = pt(x,y-.07)
  hand[17] = pt(x+.024,y-.055)
  return hand
}
const controls = ()=>({
  focus:true,forward:0,strafe:0,jump:false,walk:false,crouch:false,
  interact:false,fire:false,aim:false,slot:0,reload:false,
})
function simulation(){
  const m = new MotionControl()
  let now = 0
  m.setPlaying(true)
  function frame(p:Pose={},hands:Landmark[][]=[],dt=66,age=0){
    now += dt
    m.receive({poses:[pose(p)],hands,time:now,capturedAt:now-age})
    return m.sample(now)
  }
  function lock(p:Pose={}){
    for(let i=0;i<25;i++)frame(p)
    expect(m.snapshot(now)).toMatchObject({calibrated:true,subjects:1,primaryIsCenter:true,tracking:'tracking'})
  }
  return {m,frame,lock,
    now:()=>now,
    send:(consume=true,gun='pulse')=>m.apply(controls(),consume,now,{gun}),
    absent:()=>{now+=60;m.receive({poses:[],hands:[],time:now})},
  }
}

describe('tactical camera input',()=>{
  it('preserves keyboard input in neutral pose and sends no hand or body data',()=>{
    const s = simulation();s.lock()
    const packet = {...controls(),strafe:-1,fire:true}
    const received = s.m.apply({...packet},true,s.now())
    expect(received).toEqual(packet)
    expect(s.m.snapshot(s.now())).toMatchObject({cameraMotionActive:false,cameraActionActive:false})
    expect(s.m.hands(s.frame()).webcam).toBe(true)
  })
  it('normalizes arm steering to the player and provides fine center aim with an immediate clutch',()=>{
    const s = simulation();s.lock()
    const center = s.frame({right:[.615,.396]})
    expect(s.m.steer(.02,center)).toEqual({yaw:0,pitch:0})
    let turn = s.m.steer(.02,s.frame({right:[.685,.361]}))
    expect(turn.yaw).toBeLessThan(0)
    expect(turn.pitch).toBeGreaterThan(0)
    const fine = Math.abs(turn.yaw)
    for(let n=0;n<6;n++)turn=s.m.steer(.02,s.frame({right:[.85,.19]}))
    expect(Math.abs(turn.yaw)).toBeGreaterThan(fine*2)
    expect(s.m.steer(.02,s.frame())).toEqual({yaw:0,pitch:0})
    expect(s.m.snapshot(s.now()).cameraMotionActive).toBe(false)
  })
  it('requires open right fingers, projects the live pinch and cancels fire on loss',()=>{
    const s = simulation();s.lock()
    const right:XY=[.62,.4]
    s.frame({right},[fingers(right,true)])
    expect(s.send().fire).toBe(false)
    s.frame({right},[fingers(right,false)])
    const tag = s.frame({right},[fingers(right,true)])
    expect(s.m.hands(tag)).toMatchObject({right:{x:.62,y:.4,pinch:true},firing:true})
    expect(s.send().fire).toBe(true)
    expect(s.m.snapshot(s.now()).cameraActionActive).toBe(true)
    s.absent()
    expect(s.send()).toMatchObject({fire:false,focus:false})
    expect(s.m.snapshot(s.now())).toMatchObject({calibrated:false,primaryIsCenter:false,tracking:'lost',cameraActionActive:false})
  })
  it('walks, runs, strafes and prioritizes a sustained shoulder hold over aiming or movement',()=>{
    const s = simulation();s.lock()
    s.frame({left:[.38,.36]})
    expect(s.send()).toMatchObject({forward:1,walk:true})
    s.frame({left:[.38,.24],center:.55})
    const running=s.send()
    expect(running.forward).toBeGreaterThan(.95)
    expect(running.walk).toBe(false)
    expect(s.send().strafe).toBeGreaterThan(0)
    for(let i=0;i<7;i++)s.frame({left:[.62,.43],right:[.76,.36]})
    const hold = s.send()
    expect(hold).toMatchObject({interact:true,fire:false,forward:0,strafe:0})
    expect(s.m.steer(.016,s.m.sample(s.now()))).toEqual({pitch:0,yaw:0})
    s.frame()
    expect(s.send().interact).toBe(false)
  })
  it.each([50,66,100,133,180])('does not resume a shoulder hold through a missed pose and hidden wrist at %i ms',dt=>{
    const s = simulation();s.lock()
    const reach:Pose={left:[.62,.43]}
    for(let i=0;i<6;i++)s.frame(reach,[],dt)
    expect(s.send().interact).toBe(true)
    s.absent()
    expect(s.send().focus).toBe(false)
    expect(s.frame({left:null},[],dt).status).toBe('locked')
    for(let i=0;i<Math.ceil(1700/dt);i++){
      s.frame(reach,[],dt)
      expect(s.send().interact).toBe(false)
    }
    expect(s.m.sample(s.now()).hint).toMatch(/lower your left hand/i)
    expect(s.m.snapshot(s.now()).cameraActionActive).toBe(false)
    // A single spurious wrist at rest is not a release.
    s.frame({},[],dt)
    for(let i=0;i<6;i++)s.frame(reach,[],dt)
    expect(s.send().interact).toBe(false)
    for(let i=0;i<5;i++)s.frame({left:[.39,.56]},[],dt)
    for(let i=0;i<6;i++)s.frame(reach,[],dt)
    expect(s.send().interact).toBe(true)
  })
  it('does not count inference delay as time spent lowering a wrist',()=>{
    const s = simulation();s.lock()
    s.frame({left:null})
    s.frame()
    s.frame({},[],180,145) // Only 35 ms separated the two exposures.
    expect(s.m.shoulderReady).toBe(false)
    for(let i=0;i<6;i++)s.frame({left:[.62,.43]})
    expect(s.send().interact).toBe(false)
  })
  it('keeps torso travel available with both wrists hidden, but requires a visible release for linking',()=>{
    const s = simulation();s.m.setTorso(true)
    const hidden={left:null,right:null}
    s.lock(hidden)
    for(let i=0;i<6;i++)s.frame({...hidden,width:.27})
    expect(s.send().forward).toBeGreaterThan(.6)
    for(let i=0;i<10;i++)s.frame({left:[.62,.43]})
    expect(s.send().interact).toBe(false)
    expect(s.m.apply({...controls(),interact:true},true,s.now()).interact).toBe(true)
  })
  it('disarms a held link on wrist loss or a menu handoff even if the player stays locked',()=>{
    for(const menu of [false,true]){
      const s = simulation();s.lock()
      const reach:Pose={left:[.62,.43]}
      for(let i=0;i<6;i++)s.frame(reach)
      expect(s.send().interact).toBe(true)
      if(menu){s.m.setPlaying(false);s.m.setPlaying(true)}
      expect(s.frame({left:null}).status).toBe('locked')
      for(let i=0;i<8;i++)s.frame(reach)
      expect(s.send().interact).toBe(false)
    }
  })
  it('keeps one-shot gestures through prediction, consumes once per send and ignores held pinches',()=>{
    const s = simulation();s.lock()
    const left:XY=[.35,.41]
    s.frame({left},[fingers(left,false)])
    for(let i=0;i<7;i++)s.frame({left},[fingers(left,true)])
    expect(s.send(false).reload).toBe(true)
    expect(s.send(true).reload).toBe(true)
    expect(s.send(true).reload).toBe(false)
    for(let i=0;i<8;i++)s.frame({left},[fingers(left,true)])
    expect(s.send().reload).toBe(false)
    const high:XY=[.34,.19]
    s.frame({left:high},[fingers(high,false)])
    for(let i=0;i<7;i++)s.frame({left:high},[fingers(high,true)])
    expect(s.send(false).slot).toBe(1)
    expect(s.send(true,'gust').slot).toBe(2)
    expect(s.send(true).slot).toBe(0)
  })
  it('rejects a high pinch starting from occlusion and does not equip on a short pinch',()=>{
    const s = simulation();s.lock()
    const high:XY=[.36,.21]
    for(let i=0;i<8;i++)s.frame({left:high},[fingers(high,true)])
    expect(s.send().slot).toBe(0)
    s.frame({left:high},[fingers(high,false)])
    s.frame({left:high},[fingers(high,true)])
    s.frame()
    expect(s.send().slot).toBe(0)
  })
  it('does not use a contested open palm to arm a later gear change',()=>{
    const s = simulation();s.lock()
    const left:XY=[.36,.21]
    // Both wrists claim the same open hand. Only the left remains when it closes.
    s.frame({left,right:[.375,.215]},[fingers(left,false)])
    for(let i=0;i<8;i++)s.frame({left},[fingers(left,true)])
    expect(s.send().slot).toBe(0)
    s.frame({left},[fingers(left,false)])
    for(let i=0;i<8;i++)s.frame({left},[fingers(left,true)])
    expect(s.send().slot).toBe(1)
  })
  it('walks on a fresh lift after a chest pinch without repeating a kit command',()=>{
    const s=simulation();s.lock()
    const chest:XY=[.35,.49], shoulder:XY=[.35,.4]
    s.frame({left:chest},[fingers(chest,false)])
    for(let i=0;i<4;i++)s.frame({left:chest},[fingers(chest,true)],100)
    expect(s.send()).toMatchObject({forward:0,reload:true})
    for(let i=0;i<4;i++){
      s.frame({left:shoulder},[fingers(shoulder,true)],100)
      expect(s.send()).toMatchObject({forward:1,walk:true,reload:false,slot:0})
    }
    s.frame({left:chest},[fingers(chest,true)])
    expect(s.send().forward).toBe(0)
    s.absent()
    expect(s.send()).toMatchObject({focus:false,forward:0})
  })
  it.each([.41,.19])('stays still while holding a deliberate kit pinch at height %f',y=>{
    const s=simulation();s.lock()
    const left:XY=[.35,y]
    s.frame({left},[fingers(left,false)])
    const actions=[]
    for(let i=0;i<12;i++){
      s.frame({left},[fingers(left,true)],100)
      const packet=s.send()
      expect(packet.forward).toBe(0)
      if(packet.reload||packet.slot)actions.push(packet)
    }
    expect(actions).toHaveLength(1)
  })
  it('counts observed pinching time, excluding delays waiting for inference',()=>{
    const s=simulation();s.lock()
    const left:XY=[.35,.41],closed=[fingers(left,true)]
    s.frame({left},[fingers(left,false)])
    s.frame({left},closed)
    s.frame({left},closed,160,80)
    s.frame({left},closed,160,120)
    expect(s.send().reload).toBe(false)
    s.frame({left},closed,100,100)
    expect(s.send().reload).toBe(true)
  })
  it.each([2,6])('requires fresh open fingers after a shoulder reach interrupts fire for %i frames',frames=>{
    const s=simulation();s.lock()
    const right:XY=[.69,.36],closed=[fingers(right,true)]
    s.frame({right},[fingers(right,false)])
    s.frame({right},closed)
    expect(s.send().fire).toBe(true)
    for(let i=0;i<frames;i++)s.frame({left:[.54,.43],right},closed)
    expect(s.send()).toMatchObject({fire:false,interact:frames===6})
    s.frame({right},closed)
    expect(s.send().fire).toBe(false)
    s.frame({right},[fingers(right,false)])
    s.frame({right},closed)
    expect(s.send().fire).toBe(true)
  })
  it('will not jump from a dip that happened inside a menu',()=>{
    const s=simulation();s.lock()
    s.m.setPlaying(false)
    for(let i=0;i<4;i++)s.frame({y:.49})
    s.m.setPlaying(true)
    s.frame()
    expect(s.send().jump).toBe(false)
  })
  it('ignores typing pinches at desk height without blocking seated movement, aim or a neutral return',()=>{
    const s = simulation();s.m.setTorso(true);s.lock()
    const left:XY=[.36,.74],right:XY=[.74,.35]
    s.frame({left},[fingers(left,false)])
    for(let i=0;i<7;i++)s.frame({width:.27,left,right},[fingers(left,true)])
    const sample=s.m.sample(s.now())
    expect(sample.left?.pinch).toBe(true) // The projected glove still follows the real hand.
    expect(sample.forward).toBeGreaterThan(.6)
    expect(sample.turn).toBeGreaterThan(0)
    expect(s.send()).toMatchObject({aim:false,reload:false,slot:0,interact:false})
    expect(s.m.snapshot(s.now()).cameraActionActive).toBe(false)
    s.m.setPlaying(false)
    s.m.setPlaying(true)
    s.frame({left},[fingers(left,true)])
    expect(s.m.awaitingNeutral).toBe(false)
  })
  it('keeps a low chest focus band and requires fresh open fingers after lowering to rest',()=>{
    const s = simulation();s.lock()
    const chest:XY=[.36,.58],rest:XY=[.36,.73],high:XY=[.36,.19]
    s.frame({left:chest},[fingers(chest,false)])
    expect(s.frame({left:chest},[fingers(chest,true)]).aim).toBe(true)
    expect(s.frame({left:rest},[fingers(rest,true)]).aim).toBe(false)
    s.frame({left:rest},[fingers(rest,false)])
    expect(s.frame({left:chest},[fingers(chest,true)]).aim).toBe(false)
    for(let i=0;i<8;i++)s.frame({left:high},[fingers(high,true)])
    expect(s.send()).toMatchObject({aim:false,reload:false,slot:0})
    s.frame({left:high},[fingers(high,false)])
    for(let i=0;i<8;i++)s.frame({left:high},[fingers(high,true)])
    s.frame({left:rest},[fingers(rest,true)])
    expect(s.send().slot).toBe(1)
    expect(s.send().slot).toBe(0)
  })
  it('distinguishes a short jump gesture from a held crouch',()=>{
    const s = simulation();s.lock()
    for(let i=0;i<4;i++)s.frame({y:.49})
    s.frame()
    expect(s.send(false)).toMatchObject({jump:true,crouch:false})
    expect(s.send(true).jump).toBe(true)
    expect(s.send(true).jump).toBe(false)
    for(let i=0;i<12;i++)s.frame()
    for(let i=0;i<8;i++)s.frame({y:.49})
    expect(s.send()).toMatchObject({crouch:true,jump:false})
    s.frame()
    expect(s.send()).toMatchObject({crouch:false,jump:false})
  })
  it('keeps the free hand independent of walking and lets a seated player change pace',()=>{
    const s = simulation()
    s.m.setTorso(true)
    s.lock()
    for(let i=0;i<12;i++)s.frame({left:[.38,.32]})
    expect(s.send().forward).toBe(0)
    for(let i=0;i<8;i++)s.frame({width:.262})
    const walking=s.send()
    expect(walking.forward).toBeGreaterThan(0)
    expect(walking.walk).toBe(true)
    for(let i=0;i<8;i++)s.frame({width:.285})
    const running=s.send()
    expect(running.forward).toBeGreaterThan(.95)
    expect(running.walk).toBe(false)
    s.frame({width:.26})
    s.frame()
    expect(s.send().forward).toBe(0)
  })
  it('provides torso travel and retreat without a raised arm',()=>{
    const s = simulation();s.m.setTorso(true);s.lock()
    for(let i=0;i<6;i++)s.frame({width:.27})
    expect(s.send().forward).toBeGreaterThan(.6)
    for(let i=0;i<3;i++)s.frame()
    for(let i=0;i<6;i++)s.frame({width:.21})
    expect(s.send().forward).toBeLessThan(-.5)
    for(let i=0;i<3;i++)s.frame({center:.545})
    expect(s.m.steer(.02,s.m.sample(s.now())).yaw).toBeLessThan(0)
    expect(s.send().strafe).toBe(0)
  })
  it('waits for a neutral frame on respawn when calibration completed while dead',()=>{
    const s = simulation()
    s.m.setPlaying(false)
    s.lock()
    const held = {left:[.37,.38] as XY,right:[.72,.29] as XY}
    for(let i=0;i<6;i++)s.frame(held)
    expect(s.send()).toEqual(controls())
    s.m.setPlaying(true)
    expect(s.send()).toEqual(controls())
    const waiting = s.frame(held)
    expect(s.m.awaitingNeutral).toBe(true)
    expect(s.m.steer(.02,waiting)).toEqual({yaw:0,pitch:0})
    expect(s.send()).toEqual(controls())
    s.frame()
    expect(s.m.awaitingNeutral).toBe(false)
    s.frame(held)
    s.m.setPlaying(true)
    expect(s.send().forward).toBe(1)
  })
  it('requires a fresh resting pose before accepting gestures after a menu or respawn',()=>{
    const s = simulation();s.lock()
    const held = {left:[.37,.38] as XY,right:[.72,.29] as XY}
    s.frame(held)
    expect(s.send().forward).toBe(1)
    s.m.setPlaying(false)
    for(let i=0;i<6;i++)s.frame(held)
    s.m.setPlaying(true)
    expect(s.send()).toEqual(controls())
    expect(s.m.snapshot(s.now()).cameraMotionActive).toBe(false)
    const waiting = s.frame(held)
    expect(s.m.steer(.02,waiting)).toEqual({yaw:0,pitch:0})
    expect(waiting.hint).toMatch(/relax/i)
    for(let i=0;i<5;i++)s.frame({left:[.62,.43]})
    expect(s.send().interact).toBe(false)
    s.frame()
    s.frame(held)
    expect(s.send().forward).toBe(1)
  })
  it('stops on overlapping players, stalled inference and blocked play, never emitting stale triggers',()=>{
    const s = simulation();s.lock()
    s.frame({left:[.37,.38]})
    expect(s.m.snapshot(s.now()).cameraMotionActive).toBe(true)
    s.m.setPlaying(false)
    expect(s.send()).toEqual(controls())
    s.m.setPlaying(true)
    s.m.receive({time:s.now()+65,poses:[pose(),pose({center:.56})],hands:[]})
    expect(s.m.snapshot(s.now()+65)).toMatchObject({tracking:'lost',subjects:2,primaryIsCenter:false,cameraMotionActive:false})
    expect(s.m.apply({...controls(),fire:true,forward:1},true,s.now()+65)).toMatchObject({fire:false,forward:0})
    const second = simulation();second.lock()
    second.frame({left:[.38,.36]})
    expect(second.m.snapshot(second.now()+350)).toMatchObject({subjects:0,calibrated:false,cameraMotionActive:false})
    expect(second.m.hands(second.m.sample(second.now()+350))).toMatchObject({webcam:false,left:null,right:null})
  })
})

describe('Social gesture',()=>{
  it('sends one discrete wave and never transmits pose or hand coordinates',()=>{
    const s=simulation()
    s.lock()
    for(const x of [.26,.32,.39,.31,.22,.32,.41]){
      const left:XY=[x,.21]
      s.frame({left},[fingers(left,false)])
    }
    expect(s.send(false)).not.toHaveProperty('wave')
    const packet=s.send()
    expect(packet).toHaveProperty('wave',true)
    expect(Object.keys(packet).sort()).toEqual([...Object.keys(controls()),'wave'].sort())
    expect(s.send()).not.toHaveProperty('wave')
  })
  it('drops the wave on a missing person or a raised pinch',()=>{
    for(const closed of [false,true]){
      const s=simulation()
      s.lock()
      for(const x of [.26,.32,.39,.31,.22,.32,.41]){
        const left:XY=[x,.21]
        s.frame({left},[fingers(left,closed)])
      }
      if(!closed)s.absent()
      expect(s.send()).not.toHaveProperty('wave')
    }
  })
})

describe('high hand travel and the greeting',()=>{
  it.each([false,true])('brakes on a lateral wave and waits for a visible release with either support hand (%s)',lefty=>{
    const s=simulation()
    s.m.setLeftHanded(lefty)
    s.lock()
    const high=(x:number,y=.21)=>{
      const hand:XY=[lefty?1-x:x,y]
      return s.frame(lefty?{right:hand}:{left:hand},[fingers(hand,false)])
    }
    expect(high(.26)).toMatchObject({forward:1,run:true})
    for(const x of [.32,.39,.31,.22,.32,.41])expect(high(x)).toMatchObject({forward:0,run:false})
    expect(s.send(false)).toMatchObject({forward:0})
    expect(s.send()).toMatchObject({wave:true,forward:0})
    for(let i=0;i<50;i++)expect(high(.41)).toMatchObject({forward:0,run:false})
    expect(s.send()).not.toHaveProperty('wave')
    s.frame(lefty?{right:null}:{left:null})
    s.frame(lefty?{right:null}:{left:null})
    expect(high(.4).forward).toBe(0)
    expect(high(.39,.37).forward).toBe(0)
    high(.36,.66)
    expect(high(.36)).toMatchObject({forward:1,run:true})
  })

  it('starts an ordinary sprint instantly, tolerates jitter and recovers promptly after an aborted sweep',()=>{
    const s=simulation()
    s.lock()
    const high=(x:number)=>s.frame({left:[x,.20],right:[.69,.37]})
    for(let i=0;i<32;i++)expect(high(.314+.009*Math.sin(i))).toMatchObject({forward:1,run:true})
    expect(high(.39).forward).toBe(0)
    expect(s.m.steer(1/60,high(.4)).yaw).toBeLessThan(0)
    const keyboard=s.m.apply({...controls(),forward:1,strafe:-1},true,s.now())
    expect(keyboard).toMatchObject({forward:1,strafe:-1})
    for(let i=0;i<5;i++)high(.4)
    const running=s.send()
    expect(running.forward).toBeGreaterThan(.95)
    expect(running.walk).toBe(false)
    expect(s.send()).not.toHaveProperty('wave')
  })
})

describe('capture-age cutoff',()=>{
  it.each([0,45,88])('expires an active pinch on the first frame older than 285ms, including %ims inference',delay=>{
    const s=simulation()
    s.lock()
    const right:XY=[.62,.4]
    s.frame({right},[fingers(right,false)])
    s.frame({right},[fingers(right,true)],110,delay)
    const last=s.now()-delay+285
    const held=s.m.sample(last)
    expect(held.fire).toBe(true)
    expect(s.m.hands(held)).toMatchObject({webcam:true,firing:true})
    const stale=last+.001
    const cut=s.m.sample(stale)
    expect(cut).toMatchObject({status:'lost',fire:false,forward:0,strafe:0})
    expect(s.m.hands(cut)).toMatchObject({webcam:false,left:null,right:null,firing:false,triggerReady:false})
    expect(s.m.steer(.016,cut)).toEqual({yaw:0,pitch:0})
    expect(s.m.apply({...controls(),fire:true},true,stale)).toMatchObject({fire:false,focus:false})
  })
})
