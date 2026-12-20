import test from 'node:test'
import assert from 'node:assert/strict'
import { drawPrint } from '../client/city-prints.js'
import { graphicAtlas } from '../client/arena-graphics.js'
import { ridgeSigns } from '../client/ridge-surfaces.js'
import { activateMap, mapId, tramShift } from '../shared/arena.js'
import { clearPath, visible } from '../shared/physics.js'

// Record the actual atlas calls, including which existing sheet cell owns
// each label. Rendering and legibility are checked in the player views.
function readSign(draw,key) {
  const labels = [], strokes = []
  let cell = [0,0], depth = 0, line = []
  const gradient = () => ({addColorStop(){}})
  const context = new Proxy({
    save() { depth++ },
    restore() { depth-- },
    translate(x,y) { if (depth===1) cell=[x,y] },
    fillText(text,x,y) { labels.push({text,x,y,cell,color:this.fillStyle,font:this.font}) },
    beginPath() { line=[] },
    moveTo(x,y) { line.push([x,y]) },
    lineTo(x,y) { line.push([x,y]) },
    quadraticCurveTo(x,y,u,v) { line.push([x,y],[u,v]) },
    stroke() { if (!key) strokes.push({points:line,cell,color:this.strokeStyle}) },
    createLinearGradient:gradient, createRadialGradient:gradient
  },{get:(target,k) => target[k] ?? (()=>{})})
  const previous = globalThis.document
  globalThis.document = {createElement:()=>({getContext:()=>context})}
  try {
    const atlas = draw(context)
    if (!key) return {labels,strokes,atlas}
    const [u,,,,,v] = atlas.loc[key]
    return labels.filter(({cell:[x,y]})=>x===u*2048 && y===(1-v)*2048).map(l=>l.text)
  } finally {
    globalThis.document = previous
  }
}

test('The tram cancellation crosses South Pier while the clock time remains visible',()=>{
  const {labels,strokes} = readSign(g=>drawPrint(g,29,512,192,()=>.5))
  const find = title => labels.find(l=>l.text===title)
  const route = find('17'), destination = find('SOUTH PIER'), time = find('20:09')
  assert.ok(route && destination && time && find('SECOURS'))
  assert.equal(route.y,destination.y)
  assert.equal(destination.y,time.y)
  assert.ok(strokes.some(({points})=>{
    const last = points.at(-1)
    return points.length && points[0][0]<route.x && last[0]>destination.x+100 &&
      last[0]<time.x && points.every(([,y])=>Math.abs(y-route.y)<12)
  }))
})

test('The Arrivals manifest keeps the callout and six individual names',()=>{
  const labels = readSign(ridgeSigns,'arrival')
  for (const text of ['ARRIVALS','LAST RESCUE CABIN','6 WAITING','Rosa','Milo','Inès','Yuna','Emil','Tariq']) {
    assert.equal(labels.filter(label=>label===text).length,1,text)
  }
})

test('Only real result changes repaint Arrivals and invalidate its shared atlas once',()=>{
  const {atlas,labels,strokes} = readSign(ridgeSigns)
  const {texture,updateManifest} = atlas
  const [u,,,,,v] = atlas.loc.arrival
  const onSheet = ({cell:[x,y]}) => x===u*2048 && y===(1-v)*2048
  const original = {labels:labels.filter(onSheet),strokes:strokes.filter(onSheet)}
  function update(winner,changed=true) {
    labels.length=strokes.length=0
    const before = texture.version
    updateManifest(winner)
    assert.equal(atlas.texture,texture)
    assert.equal(texture.version,before+Number(changed))
    assert.ok(labels.every(onSheet) && strokes.every(onSheet))
    if (!changed) assert.equal(labels.length+strokes.length,0)
    return labels.map(l=>l.text)
  }
  update(undefined,false)
  const tide = update('b')
  assert.ok(tide.includes('6 ABOARD') && !tide.includes('6 WAITING'))
  assert.equal(strokes.filter(s=>s.color==='#136240').length,6)
  update('b',false)
  const ember = update('a')
  assert.ok(ember.includes('SOLD') && ember.includes('Rosa') && !ember.includes('6 ABOARD'))
  assert.equal(strokes.filter(s=>s.color==='#a1251b').length,1)
  update('a',false)
  update(null)
  assert.deepEqual({labels,strokes},original)
  update('draw',false)
  update('b')
  update(undefined)
  assert.deepEqual({labels,strokes},original)
})

test('The Observatory notice identifies the red lighthouse and the last launch',()=>{
  const labels = readSign(graphicAtlas,'SECTOR 07')
  for (const text of ['SECTOR 07','FARO ROJO','CANAL CERRADO','ÚLTIMA LANCHA','MUELLE A']) {
    assert.ok(labels.includes(text),text)
  }
})

test('A standing player can see all four corners of each venue notice',()=>{
  const previous = mapId, shift = tramShift
  try {
    for (const [map,x,z,y,front,w,h] of [
      ['storm',18.175,7.4,1.98,5.648,2.86,1.41856],
      ['ridge',.95,13.85,1.28,11.493,3.21,1.18],
      ['cape',-.5,-26.35,1.86,-24.162,2.56,.96]
    ]) {
      activateMap(map)
      assert.ok(clearPath(x,z,x,z,.42),map)
      for (const dx of [-w/2,0,w/2]) for (const dy of [-h/2,0,h/2]) {
        assert.ok(visible(x,z,x+dx,front,1.55,y+dy),map)
      }
    }
  } finally {
    activateMap(previous,shift)
  }
})
