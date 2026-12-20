import test from 'node:test'
import assert from 'node:assert/strict'
import { equipment, createTagger, peerWrist } from '../client/taggers.js'
import { uniform, ALLOY, PLATE, RUBBER, GLASS } from '../client/operator-mesh.js'
import { trim } from '../client/operator-detail.js'

function meshes(model){
  const visible = []
  model.traverse(obj=>{ if(obj.isMesh) visible.push(obj) })
  assert.equal(visible.length,2)
  assert.ok(visible.reduce((n,m)=>n+m.geometry.index.count/3,0)<800)
  return {
    shell:visible.find(m=>m.material===uniform)?.geometry,
    lights:visible.find(m=>m.material.isMeshBasicMaterial)?.geometry,
  }
}

test('world equipment shares the wearer’s existing material and carries stamped grip, shell and metal in two batches',()=>{
  for(const gun in equipment)for(const model of [createTagger(gun,true),peerWrist(gun)]){
    const {shell}=meshes(model)
    assert.ok(shell,model.name+' missing shared shell atlas')
    const {position,normal,uv,seam,detail}=shell.attributes
    for(const array of [normal,uv,seam,detail]){
      assert.equal(array.count,position.count)
      assert.ok(array.array.every(Number.isFinite))
    }
    const tiles=new Set(),marks=new Set()
    for(let i=0;i<uv.count;i++){
      const tile=Math.floor(uv.getX(i)*2)+2*Math.floor(uv.getY(i)*4)
      tiles.add(tile)
      marks.add(Math.floor(detail.getX(i)*4)+4*Math.floor(detail.getY(i)*4))
      const n=Math.hypot(normal.getX(i),normal.getY(i),normal.getZ(i))
      assert.ok(Math.abs(1-n)<.001)
    }
    assert.ok(tiles.has(PLATE) && tiles.has(ALLOY) && tiles.has(RUBBER))
    assert.ok(marks.has(trim.clasp) && marks.size>2,model.name+' missing stamped relief')
  }
})

test('the three shoulder optics have actual glass and the four coils have graded emission',()=>{
  for(const gun in equipment){
    if(gun!=='pulse'){
      const {shell}=meshes(createTagger(gun,true))
      const {uv,position}=shell.attributes
      const isLens=i=>Math.floor(uv.getX(i)*2)+2*Math.floor(uv.getY(i)*4)===GLASS
      let lens=0
      for(let i=0;i<uv.count;i++)if(isLens(i) && position.getY(i)>.075)lens++
      assert.ok(lens>15,'missing sensor glass on '+gun)
    }
    const {lights}=meshes(peerWrist(gun))
    const {color}=lights.attributes
    const levels=new Set()
    for(let i=0;i<color.count;i++) levels.add(Math.round(100*(color.getX(i)+color.getY(i)+color.getZ(i))))
    assert.ok(levels.size>=5,'a flat contact ring on '+gun)
  }
})
