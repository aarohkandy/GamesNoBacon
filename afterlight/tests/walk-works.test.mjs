import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import test from 'node:test';
import * as T from 'three';
import { createWalker } from '../src/walk/move.js';
import { build } from '../src/walk/works.js';

function textures(t) {
  const previous=globalThis.document;
  const lettering=[];
  const gradient=()=>({addColorStop(){}});
  const ink=new Proxy({
    createLinearGradient:gradient,createRadialGradient:gradient,
    fillText(text){lettering.push(text);},
  },{get:(o,k)=>o[k]??(()=>{})});
  globalThis.document={createElement:()=>({getContext:()=>ink})};
  t.after(()=>{
    if(previous===undefined)delete globalThis.document;
    else globalThis.document=previous;
  });
  t.mock.method(T.TextureLoader.prototype,'load',url=>{
    assert.ok(existsSync(new URL(url)),'Missing material '+url);
    return new T.Texture();
  });
  return lettering;
}

function checkSightlines(scene,stop) {
  const solids=[];
  scene.traverseVisible(m=>{
    if(m.isMesh&&!m.material.transparent)solids.push(m);
  });
  const eye=new T.Vector3(stop.x,1.57,stop.z);
  const actor=new T.Vector3(stop.person[0],1.57,stop.person[1]);
  const aim=new T.Vector3(...stop.look);
  function firstHit(to){
    const direction=to.clone().sub(eye).normalize();
    return new T.Raycaster(eye,direction,0,eye.distanceTo(to)+.55).intersectObjects(solids,false)[0];
  }
  const subject=firstHit(aim);
  assert.ok(subject&&subject.point.distanceTo(aim)<.56,'Missing prop at '+stop.label);
  const obstruction=firstHit(actor);
  assert.ok(!obstruction||obstruction.distance>eye.distanceTo(actor),'Obstructed conversation at '+stop.label);
}

for(const [room,id] of [
  ['landing','little'],['office','number'],['distribution','switch'],['vault','archive'],['vault','pump-draw'],
]){
  test('Works route from '+id+' has walkable stations, real props and clear eyelines',t=>{
    const ink=textures(t);
    const scene=new T.Scene();
    const fog=scene.fog=new T.FogExp2(0,.006);
    const camera=new T.PerspectiveCamera(63,16/9,.05,440);
    const canvas=Object.assign(new EventTarget(),{
      ownerDocument:Object.assign(new EventTarget(),{defaultView:new EventTarget()}),
      closest:()=>false,style:{},
    });
    const renderer={extensions:{has:()=>false}};
    const motion=id!=='switch';
    const quality=motion?'low':'high';
    const layout=build(scene,{camera,renderer,motion,quality,room,node:{id,time:'01:39'}});
    const walker=createWalker({camera,canvas,layout,motion,onUse(){}});
    assert.equal(layout.stops.length,4);
    assert.ok(walker.distance>=2&&walker.distance<=4);
    if(room==='office'){
      const key=scene.getObjectByName('Works / authority key and tag');
      assert.equal(key.visible,false);
      layout.setNode({id:'authority',time:'01:43'});
      assert.equal(key.visible,true);
      assert.ok(key.getObjectByName('Office of Works · authority key'));
      assert.equal(scene.getObjectByName('Works / Minute').rotation.z,-43*Math.PI/30);
    }
    layout.update(.2,.033);
    if(room==='distribution'){
      assert.deepEqual(ink.filter(s=>['SOUTH SUMP','SIGNAL TOWER','FERRY BERTH'].includes(s)),
        ['SOUTH SUMP','SIGNAL TOWER','FERRY BERTH']);
      const needle=scene.getObjectByName('Works / VOLTS');
      const angle=needle.rotation.z;
      layout.update(3.7,.033);
      assert.equal(needle.rotation.z,angle,'Reduced motion keeps the needle still');
    }
    scene.updateMatrixWorld(true);
    scene.traverse(m=>{
      if(m.isMesh)assert.ok(m.geometry.attributes.position.array.every(Number.isFinite),m.name);
    });
    for(const stop of layout.stops){
      walker.occupant(stop.person);
      assert.ok(walker.walkTo(stop),stop.label);
      for(let i=0;i<150;i++)walker.update(i/30,1/30);
      assert.ok(walker.distance<=.301,stop.label);
      checkSightlines(scene,stop);
    }
    if(room==='office'){
      layout.setNode({id:'refusal',time:'01:45'});
      assert.equal(scene.getObjectByName('Works / authority key and tag').visible,false);
    }
    if(id==='pump-draw'){
      const lights=scene.getObjectByName('Works / volunteers');
      assert.equal(lights.count,0);
      layout.setNode({id:'pump-names'});
      layout.update(8,.033);
      layout.update(9,.033);
      assert.ok(lights.count>0&&lights.count<lights.instanceMatrix.count);
      layout.update(21,.033);
      assert.equal(lights.count,lights.instanceMatrix.count);
      layout.setNode({id:'pump-hooks'});
      assert.equal(layout.stops[1].label,'The brass hooks');
      assert.equal(lights.count,0);
      checkSightlines(scene,layout.stops[1]);
    }
    walker.dispose();
    layout.dispose();
    layout.dispose();
    assert.equal(scene.children.length,0);
    assert.equal(scene.fog,fog);
  });
}
