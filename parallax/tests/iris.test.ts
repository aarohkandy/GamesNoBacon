import { it, expect } from 'vitest'
import { assistTurn, belongsToPlayer, EyeCue, readEyes } from '../src/iris'

const pt=(x:number,y:number)=>({x,y})
const face = (offset=0) => {
  const p = Array.from({length:478},()=>pt(.5,.24))
  p[1]=pt(.5,.3)
  p[33]=pt(.40,.24);p[133]=pt(.46,.24)
  p[362]=pt(.54,.24);p[263]=pt(.60,.24)
  p[468]=pt(.43-offset,.24);p[473]=pt(.57-offset,.24)
  p[159]=pt(.43,.23);p[145]=pt(.43,.25)
  p[386]=pt(.57,.23);p[374]=pt(.57,.25)
  return p
}
const pose = Array.from({length:33},()=>pt(.5,.3))
pose[11]=pt(.72,.56);pose[12]=pt(.28,.56)
const eyes = (offset=0)=>readEyes([face(offset)],960,720)!

it('horizontal cue is local to each eye and mirrors exactly once',()=>{
  expect(eyes().horizontal).toBeCloseTo(0)
  expect(eyes(.006).horizontal).toBeCloseTo(.1)
  const translated=face(.006).map(p=>pt(.13+p.x*.6,.01+p.y*.6))
  expect(readEyes([translated],640,480)?.horizontal).toBeCloseTo(.1)
  expect(eyes(-.006).horizontal).toBeCloseTo(-.1)
})
it('rejects closed eyelids, partial and small eyes, disagreement, other people and invalid numbers',()=>{
  const shut=face(); shut[386]=shut[374]
  const crossed=face(.01); crossed[468].x=.44
  const bad=face(); bad[473].x=NaN
  for(const faces of [[shut],[crossed],[bad],[face().slice(0,468)],[face(),face()],[]])
    expect(readEyes(faces,960,720)).toBeUndefined()
  expect(readEyes([face()],115,64)).toBeUndefined()
  expect(belongsToPlayer(eyes(),pose)).toBe(true)
  expect(belongsToPlayer(eyes(),[pt(.7,.31),...pose.slice(1)])).toBe(false)
})
it('calibrates only on a steady single subject and immediately releases after a blink',()=>{
  const cue=new EyeCue()
  for(let i=0;i<5;i++)cue.observe(eyes(.002),i*125,i*125+25,pose)
  expect(cue.calibrated).toBe(true)
  expect(cue.sample(540)?.offset).toBe(0)
  for(let t=625;t<=875;t+=125)cue.observe(eyes(.01),t,t+40,pose)
  expect(cue.sample(940)?.offset).toBeGreaterThan(.75)
  expect(cue.sample(1140)).toBeUndefined()
  cue.observe(undefined,1170,1190,pose)
  expect(cue.sample(1190)).toBeUndefined()
  cue.observe(eyes(),1300,1550,pose)
  expect(cue.sample(1550)).toBeUndefined()
  cue.clear(true)
  expect(cue.calibrated).toBe(false)
})
it('never initiates a turn, aims or fires by looking across the display',()=>{
  const s={aimingHand:true,turn:.9,aim:false,fire:false,interact:false}
  expect(assistTurn(0,1,s)).toBe(0)
  expect(assistTurn(-.01,1,s)).toBeCloseTo(-.0122,6)
  expect(assistTurn(.01,-1,{...s,turn:-1})).toBeCloseTo(.0122,6)
  for(const cue of [0,-1,NaN,.2])expect(assistTurn(-.01,cue,s)).toBe(-.01)
  for(const delta of [{turn:.25},{turn:-1},{aim:true},{fire:true},{interact:true},{aimingHand:false}])
    expect(assistTurn(-.01,1,{...s,...delta})).toBe(-.01)
})
