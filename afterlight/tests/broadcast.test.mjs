import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from 'three';
import { createBroadcast } from '../src/finale/broadcast.js';
import { spire } from '../src/story/spire.js';

class Surface extends EventTarget {
  dataset={};
  style={};
  parts=new Map();
  clientWidth=110;
  setAttribute(key,value) { this[key]=value; }
  querySelector(key) {
    if (!this.parts.has(key)) this.parts.set(key,new Surface());
    return this.parts.get(key);
  }
  append(node) { this.ui=node; }
  remove() { this.removed=true; }
  setPointerCapture() {}
  getContext() {
    return {
      fillText() {}, fillRect() {}, strokeRect() {}, translate() {}, rotate() {},
      save() {}, restore() {}, beginPath() {}, arc() {}, stroke() {},
      scale() {}, fill() {}, roundRect() {}, moveTo() {}, lineTo() {},
      createRadialGradient() { return { addColorStop() {} }; },
    };
  }
}

function createFixture(t, motion=true, w=1440, h=810) {
  globalThis.document={createElement:()=>new Surface(),createElementNS:()=>new Surface()};
  globalThis.window=new EventTarget();
  globalThis.matchMedia=()=>({matches:w<h});
  const camera=new T.PerspectiveCamera(54,w/h,.05,110);
  const scene=new T.Scene();
  const container=Object.assign(new Surface(),{clientWidth:w,clientHeight:h});
  const picked=[],cues=[];
  const world=createBroadcast(scene,{
    quality:motion?'high':'low',motion,container,camera,
    onChoice:id=>picked.push(id),sound:{cue:id=>cues.push(id)},
    choices:spire.find(node=>node.id==='spire-entry').choices,
  });
  const ui=container.ui;
  const stage=()=>ui.dataset.stage;
  let time=0;
  function tick(n=24) {
    for(let i=0;i<n;i++) world.update(time+=.05,.05);
  }
  function key(key) {
    const e=Object.assign(new Event('keydown',{cancelable:true}),{key});
    window.dispatchEvent(e);
    return e.defaultPrevented;
  }
  t.after(()=>{
    world.dispose();
    delete globalThis.window;
    delete globalThis.document;
    delete globalThis.matchMedia;
  });
  return {world,ui,stage,scene,camera,picked,cues,key,tick};
}

test('broadcast desk locks the relay until a circuit is chosen and confirmed',t=>{
  const {world,ui,stage,scene,key,tick,picked}=createFixture(t);
  key('e');
  assert.equal(stage(),'idle');
  key('1');
  assert.equal(stage(),'listen');
  key('e');
  assert.equal(stage(),'armed');
  assert.deepEqual(picked,[]);
  assert.equal(key('Escape'),true);
  assert.equal(stage(),'listen');
  key('e');
  key('2');
  assert.equal(stage(),'listen','switching the patch must disarm the transmitter');
  key('e');
  key('e');
  assert.equal(stage(),'live');
  tick(6);
  const glass=scene.getObjectByName('On air glass');
  assert.ok(glass.material.color.r>.8);
  world.setPaused(true);
  tick();
  assert.deepEqual(picked,[]);
  world.setPaused(false);
  tick();
  key('e');
  tick();
  assert.deepEqual(picked,['green']);
  let releases=0;
  glass.material.addEventListener('dispose',()=>releases++);
  world.dispose();
  world.dispose();
  assert.equal(releases,1);
  assert.equal(scene.children.length,0);
  assert.ok(ui.removed);
  assert.equal(key('1'),false);
});

test('tuning changes the caption and turns the mechanical pointer without sending',t=>{
  const {ui,scene,key,tick,picked,cues}=createFixture(t);
  const caption=ui.querySelector('.broadcast-caption');
  const pointer=scene.getObjectByName('Frequency pointer');
  const meter=scene.getObjectByName('VU 0');
  key('1');
  tick(8);
  const angle=pointer.rotation.z;
  const start=meter.rotation.z;
  assert.match(caption.innerHTML,/kitchen/);
  for(let i=0;i<4;i++) key('ArrowRight');
  tick(8);
  assert.match(caption.innerHTML,/inquest/);
  assert.ok(Math.abs(pointer.rotation.z-angle)>.15);
  assert.notEqual(meter.rotation.z,start);
  assert.equal(cues.filter(c=>c==='radio').length,2);
  assert.deepEqual(picked,[]);
});

for (const [i,id] of ['red','green','black'].entries()) {
  test('compact desk can send the '+id+' line without camera animation',t=>{
    const {ui,stage,key,tick,picked,camera}=createFixture(t,false,390,844);
    const pose=camera.position.clone();
    for (const selector of ['[data-line="red"]','[data-line="green"]','[data-line="black"]','[data-tune]','[data-transmit]']) {
      const rect=ui.querySelector(selector).style;
      assert.ok(parseFloat(rect.left)>21&&parseFloat(rect.left)<369,selector);
      assert.ok(parseFloat(rect.top)>110&&parseFloat(rect.top)<690,selector);
    }
    key(String(i+1));
    key('e');
    assert.equal(stage(),'armed');
    tick();
    assert.deepEqual(camera.position.toArray(),pose.toArray());
    key('e');
    assert.deepEqual(picked,[id]);
  });
}

test('projected keys actually hit the matching hardware in the 3D desk',t=>{
  const {ui,scene,camera,key,tick}=createFixture(t);
  const root=scene.getObjectByName('Municipal radio desk');
  let calls=0,triangles=0;
  root.traverse(part=>{
    if (!part.isMesh) return;
    calls++;
    const points=part.geometry.getAttribute('position');
    assert.ok(points.array.every(Number.isFinite),part.name);
    triangles+=points.count/3;
  });
  assert.ok(calls<150,'excessive material batches');
  assert.ok(triangles<125000,'desk geometry budget');
  const ray=new T.Raycaster();
  function checkHit(selector,groupName) {
    const pos=ui.querySelector(selector).style;
    const x=parseFloat(pos.left)/1440;
    const y=parseFloat(pos.top)/810;
    assert.ok(x>0 && x<1 && y>.1 && y<.82,selector+' is outside the usable picture');
    ray.setFromCamera(new T.Vector2(x*2-1,1-y*2),camera);
    const hit=ray.intersectObject(root).find(item=>item.object.isMesh && !item.object.material.transparent);
    assert.equal(hit?.object.parent.name,groupName,selector+' blocked by '+hit?.object.name);
  }
  for (const action of [null,'2','e']) {
    if (action) key(action);
    tick();
    scene.updateMatrixWorld();
    for (const id of ['red','green','black']) checkHit('[data-line="'+id+'"]','Monitor '+id);
    checkHit('[data-transmit]','Transmit relay');
    checkHit('[data-tune]','Tuning knob');
    checkHit('[data-mic]','Ribbon capsule');
  }
});

test('dragging the dial and cancelling a transmission never picks a route',t=>{
  const {ui,key,picked}=createFixture(t);
  const tune=ui.querySelector('[data-tune]');
  function pointer(type,x) {
    tune.dispatchEvent(Object.assign(new Event(type),{
      isPrimary:true, button:0, pointerId:5,clientX:x,clientY:10,
    }));
  }
  key('3');
  pointer('pointerdown',0);
  pointer('pointermove',36);
  pointer('pointerup',36);
  assert.match(ui.querySelector('.broadcast-caption').innerHTML,/mother/);
  key('e');
  key('Escape');
  assert.deepEqual(picked,[]);
});

test('the spring lead plugs into the visible front jack and rests on the desktop',t=>{
  const {scene,camera}=createFixture(t);
  const desk=scene.getObjectByName('Municipal radio desk');
  const jack=desk.getObjectByName('Microphone input');
  const cord=desk.children.find(item=>item.name==='Plaited cord');
  const print=desk.getObjectByName('Desk contact print');
  assert.ok(print.material.transparent && !print.material.depthWrite);
  const ink=new T.Box3().setFromObject(print);
  assert.ok(ink.min.y>.84 && ink.max.y<.841);
  const socket=jack.localToWorld(new T.Vector3(0,0,.047));
  const ray=new T.Raycaster();
  const point=socket.clone().project(camera);
  ray.setFromCamera(new T.Vector2(point.x,point.y),camera);
  const hit=ray.intersectObject(desk).find(item=>item.object.isMesh && !item.object.material.transparent);
  assert.ok(hit?.object.parent===jack || hit?.object===cord,'jack blocked by '+hit?.object.name);
  const positions=cord.geometry.getAttribute('position');
  const vertex=new T.Vector3();
  let end=Infinity,lowest=Infinity;
  for(let i=0;i<positions.count;i++) {
    vertex.fromBufferAttribute(positions,i);
    end=Math.min(end,socket.distanceTo(vertex));
    if (vertex.z>.17) lowest=Math.min(lowest,vertex.y);
  }
  assert.ok(end<.014,'microphone cable terminates outside the strain relief');
  assert.ok(lowest>.839 && lowest<.842,'spring lead misses the desktop');
});
