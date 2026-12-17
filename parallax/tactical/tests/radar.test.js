import assert from 'node:assert/strict'
import test from 'node:test'
import {drawPassage,drawPower,paintUpperDeck} from '../client/radar.js'
import {extensions} from '../shared/extensions.js'

for(const arena of ['cape','ridge'])test(arena+' radar shows both stairways and the overhanging floor',()=>{
  const boxes=[],edges=[]
  let saved=0
  const ctx={save(){saved++},restore(){saved--},fillRect(...box){boxes.push(box)},strokeRect(...box){edges.push(box)}}
  paintUpperDeck(ctx,arena)
  const route=extensions[arena]
  assert.equal(saved,0)
  assert.equal(edges.length,route.filter(p=>p.role==='deck').length)
  assert.equal(boxes.length,route.filter(p=>p.step||p.role==='deck').length)
  for(const [x,y,w,h] of boxes){
    assert(x>=17&&y>=17&&x+w<=343&&y+h<=343)
    assert(w>0&&h>0)
  }
})

for(const arena of ['cape','ridge'])test(arena+' radar distinguishes a ready switch, active field and spent charge',()=>{
  const rings=[],points=[]
  let saved=0
  const ctx={
    save(){saved++},restore(){saved--},translate(...p){points.push(p)},
    arc(x,y,r){rings.push(r)},beginPath(){},closePath(){},moveTo(){},lineTo(){},stroke(){},fill(){}
  }
  drawPower(ctx,arena,{used:false,active:false})
  assert.equal(rings.length,1)
  const [x,z]=points[0]
  assert(arena==='cape'?x<60:x>300)
  assert(z>180&&z<300)
  drawPower(ctx,arena,{used:true,active:true})
  assert.equal(rings.length,3)
  assert(rings[1]>0)
  drawPower(ctx,arena,{used:true,active:false})
  drawPower(ctx,arena,null)
  assert.equal(points.length,2)
  assert.equal(saved,0)
})

test('Arcade passage remains on radar after the recharge field fades, until the next round',()=>{
  let marks=0
  const ctx={save(){},restore(){},translate(){},fillRect(){marks++},beginPath(){},moveTo(){},lineTo(){},stroke(){}}
  drawPassage(ctx,'cape',{active:true,used:true})
  drawPassage(ctx,'ridge',{active:false,used:false})
  assert.equal(marks,0)
  drawPassage(ctx,'ridge',{active:true,used:true})
  drawPassage(ctx,'ridge',{active:false,used:true})
  assert.equal(marks,2)
})
