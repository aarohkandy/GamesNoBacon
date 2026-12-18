import {describe,expect,it} from 'vitest'
import {MotionControl} from '../tactical/client/motion-control'
import type {Landmark} from '../src/tracking'

function seated(center=.53,raised=false,width=.43): Landmark[] {
  const point=(x:number,y:number,visibility=1)=>({x:1-x,y,visibility})
  const p=Array.from({length:33},()=>point(center,.45,0))
  p[0]=point(center,.247)
  p[11]=point(center-width/2,.45)
  p[12]=point(center+width/2,.45)
  if(raised)p[16]=point(center+width*.5,.38)
  return p
}
function subject(){
  const m=new MotionControl()
  let now=0
  m.setPlaying(true)
  function tick(poses=[seated()],dt=100,age=24){
    now+=dt
    m.sample(now)
    m.receive({time:now,capturedAt:now-age,hands:[],poses})
    return m.sample(now)
  }
  function hold(p=seated(),count=15){
    for(let i=0;i<count;i++) tick([p])
    return m.sample(now)
  }
  expect(hold().status).toBe('locked')
  return {m,tick,hold}
}

describe('camera continuity with a seated player',()=>{
  it('keeps looking while an arm is raised after one missed frame and resumes only at rest',()=>{
    const {tick,hold}=subject()
    tick([seated(.53,true)])
    tick([])
    for(let i=0;i<24;i++){
      const s=tick([seated(.53,true)])
      expect(s).toMatchObject({status:'lost',fire:false,forward:0,interact:false})
    }
    expect(hold().status).toBe('locked')
  })
  it('lets a single person settle after a small shift without drifting or walking',()=>{
    const {tick,hold}=subject()
    tick([])
    const shifted=seated(.599)
    for(let i=0;i<6;i++)expect(tick([shifted])).toMatchObject({status:'lost',strafe:0,fire:false})
    expect(hold(shifted)).toMatchObject({status:'locked',strafe:0,forward:0})
  })
  it('requires a fresh neutral hold after a short delivery stall',()=>{
    const {tick,hold}=subject()
    expect(tick([seated()],1300)).toMatchObject({status:'lost',forward:0})
    for(let i=0;i<5;i++)expect(tick().status).toBe('lost')
    expect(hold().status).toBe('locked')
  })
  it.each(['missing','raised','malformed','stale','future','replayed','moved'])(
    'restarts the entire recovery hold after a %s sample', bad => {
      const {m,tick,hold}=subject()
      const shifted=seated(.599)
      tick([shifted],1100)
      for(let i=0;i<8;i++)tick([shifted])
      expect(tick([shifted]).progress).toBeGreaterThan(.9)
      const frame=seated(bad==='moved'?.76:.599,bad==='raised')
      if(bad==='malformed')frame[11].x=NaN
      const age=bad==='stale'?310:bad==='future'?-1:bad==='replayed'?124:24
      expect(tick(bad==='missing'?[]:[frame],100,age)).toMatchObject({
        status:'lost',progress:0,forward:0,strafe:0,fire:false,interact:false,
      })
      expect(m.tracker.subject).toBeUndefined()
      expect(tick([shifted])).toMatchObject({status:'lost',progress:0,framing:'hold'})
      expect(hold(shifted,9).status).toBe('lost')
      expect(tick([shifted])).toMatchObject({status:'locked',forward:0,strafe:0,fire:false})
    })
  it('cannot shortcut a shifted recovery by returning quickly to the old position',()=>{
    const {tick,hold}=subject()
    tick([])
    tick([seated(.599)])
    tick([seated(.599,true)])
    expect(tick()).toMatchObject({status:'lost',progress:0,framing:'hold'})
    expect(hold(seated(),9).status).toBe('lost')
    expect(tick().status).toBe('locked')
  })
  it('counts only fresh captures while delivery latency varies during recovery',()=>{
    const {tick}=subject()
    tick([seated()],1100)
    for(let i=0;i<8;i++) tick()
    // 1,000 ms on the delivery clock, only 854 ms between exposures.
    expect(tick([seated()],200,170)).toMatchObject({status:'lost',fire:false,forward:0})
    expect(tick([seated()],100,170).status).toBe('locked')
  })
  it('requires explicit calibration if two players appear during recovery or detection stalls',()=>{
    for(const interruption of ['multiple','stall']){
      const {m,tick,hold}=subject()
      tick([seated()],1100)
      hold(seated(),8)
      if(interruption==='multiple')tick([seated(.19,false,.18),seated()])
      else tick([seated()],3100)
      expect(hold().hint).toMatch(/recalibrate/i)
      expect(m.tracker.subject).toBeUndefined()
      m.reset()
      expect(hold().status).toBe('locked')
    }
  })
  it('rejects two unmatched detections on the first frame of a loss',()=>{
    const {tick,hold}=subject()
    tick([seated(.18,false,.17),seated(.82,false,.17)])
    expect(hold().hint).toMatch(/recalibrate/i)
  })
  it('checks recovery against the last accepted proportions, including after a missed sample',()=>{
    const {tick,hold}=subject()
    function face(scale:number){
      const p=seated()
      for(const [i,offset] of [[2,.034],[5,-.034],[7,.09],[8,-.09]]){
        p[i]={x:p[0].x+scale*offset,y:p[0].y-.02,visibility:1}
      }
      return p
    }
    expect(tick([face(1)]).status).toBe('locked')
    tick([face(1)],1100)
    hold(face(1),6)
    tick([])
    expect(tick([face(1.42)])).toMatchObject({status:'ambiguous',forward:0,fire:false})
    expect(hold(face(1)).hint).toMatch(/recalibrate/i)
  })
  it('allows an extended pause with a visible raised wrist but requires a new neutral hold',()=>{
    const {tick,hold}=subject()
    tick([])
    const waiting=hold(seated(.53,true),45)
    expect(waiting).toMatchObject({status:'lost',framing:'rest',progress:0,fire:false,interact:false})
    expect(hold(seated(),10).status).toBe('lost')
    expect(tick().status).toBe('locked')
  })
  it('never promotes stale poses to a calibration',()=>{
    const m=new MotionControl()
    for(let i=4;i<28;i++){
      m.receive({time:i*100,capturedAt:i*100-310,poses:[seated()],hands:[]})
      expect(m.lockedOnce).toBe(false)
    }
  })
  it('keeps multiple players, scale changes and prolonged absence behind explicit calibration',()=>{
    for(const obstacle of [[seated(),seated(.56)],[seated(.53,false,.25)],[]]){
      const {tick,hold}=subject()
      tick([])
      for(let i=0;i<38;i++)tick(obstacle)
      expect(hold(seated(),22).status).not.toBe('locked')
    }
  })
})
