import { expect, it } from 'vitest'
import { Story, flights } from '../src/story'
it('requires each distinct tag and rejects out-of-order actions',()=>{
  const s=new Story()
  expect(s.tag('gate',0)).toBe(false)
  expect(s.choose(4)).toBe(false)
  s.choose(1)
  expect(s.extra).toBe(true)
  s.choose(0)
  expect(s.scene.flight).toBe('market')
  expect(s.choose(0)).toBe(false)
  expect(s.tag('market',0)).toBe(true)
  expect(s.tag('market',0)).toBe(false)
  s.tag('market',2)
  expect(s.stage).toBe(1)
  s.tag('market',1)
  expect(s.stage).toBe(2)
})
it.each([0,1])('finishes the entire route with signal %s',choice=>{
  const s=new Story()
  for(let n=0;n<20&&!s.complete;n++){
    const f=s.scene.flight
    if(f) flights[f].forEach((_,i)=>s.tag(f,i))
    else s.choose(s.line?.choices.length===2?choice:0)
  }
  expect(s.complete).toBe(true)
  expect(s.tags.size).toBe(10)
  expect(s.wideBeam).toBe(choice===1)
  expect(s.target).toBeNull()
  expect(s.ending).toContain(choice?'hundreds':'coffee')
})
