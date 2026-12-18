import { describe, expect, it } from 'vitest'
import { MotionControl } from '../tactical/client/motion-control'

type Face = {
  turn?:number; roll?:number; nod?:number; aspect?:number; scale?:number
  hidden?:boolean; invalid?:boolean; height?:number; second?:boolean
}

// Pose landmarks arrive in an unmirrored camera frame. Offsets here are
// in units of eye separation to exercise different monitor and lens shapes.
function pose({turn=0,roll=0,nod=0,aspect=4/3,scale=1,hidden=false,invalid=false,height=.39,second=false}:Face) {
  const width=.26*scale, span=width*.17*aspect
  const point=(x:number,y:number,visibility=1)=>({x:1-x,y,visibility,z:0})
  const p=Array.from({length:33},()=>point(.5,.5,0))
  const face=(x:number,y:number)=>point(.5+span*(x*Math.cos(roll)-y*Math.sin(roll))/aspect,
    height+span*(x*Math.sin(roll)+y*Math.cos(roll)))
  p[11]=point(.5-width/2,height+width*.84)
  p[12]=point(.5+width/2,height+width*.84)
  p[2]=face(-.5,0)
  p[5]=face(.5,0)
  p[0]=face(turn,.5+nod)
  if(hidden)p[2].visibility=.12
  if(invalid)p[5].x=NaN
  return {poses:second?[p,p]:[p],hands:[],sourceHeight:720,sourceWidth:720*aspect}
}

function setup(base:Face={},lefty=false) {
  const c = new MotionControl()
  c.setLeftHanded(lefty)
  c.setPlaying(true)
  let time=0
  function capture(value:Face={}) {
    time+=50
    c.receive({...pose({...base,...value}),time})
    const state=c.sample(time)
    const visual=c.hands(state)
    const command=c.apply({
      focus:true, forward:0, strafe:0, slot:0, jump:false, fire:false,
      walk:false,crouch:false,reload:false,interact:false,aim:false,
    },true,time)
    return {head:visual.head, steer:c.steer(1/60,state),command,state}
  }
  for(let i=0;i<33;i++)capture()
  expect(capture().state.status).toBe('locked')
  return {capture,c}
}

describe.each([[4/3,.78],[16/9,1.22],[1,1]])('visual head motion, aspect %f and scale %f',(aspect,scale)=>{
  it('mirrors turns, tilts and nods independently of the camera and trigger choice',()=>{
    for(const left of [false,true]) {
      const {capture}=setup({aspect,scale},left)
      const a=capture({turn:.19})
      expect(a.head?.yaw).toBeLessThan(-.21)
      expect(Math.abs(a.head!.pitch)).toBeLessThan(.021)
      expect(a.command).not.toHaveProperty('head')
      expect(a.command.fire).toBe(false)
      expect(a.steer).toEqual({yaw:0,pitch:0})
      const b=capture({roll:-.21})
      expect(b.head?.roll).toBeGreaterThan(.145)
      expect(Math.abs(b.head!.yaw)).toBeLessThan(.021)
      const c=capture({nod:.23})
      expect(c.head?.pitch).toBeLessThan(-.12)
      expect(c.steer).toEqual({yaw:0,pitch:0})
    }
  })
})

it('releases immediately on poor or ambiguous geometry and recalibrates after reset',()=>{
  const {capture,c}=setup({turn:.046,roll:.095,nod:.06})
  const neutral=capture({scale:.95,height:.37}).head!
  expect(Math.abs(neutral.yaw)+Math.abs(neutral.pitch)+Math.abs(neutral.roll)).toBeLessThan(.03)
  expect(capture({hidden:true}).head).toBeUndefined()
  expect(capture({invalid:true}).head).toBeUndefined()
  expect(capture({second:true}).head).toBeUndefined()
  c.reset()
  expect(capture().head).toBeUndefined()
})
