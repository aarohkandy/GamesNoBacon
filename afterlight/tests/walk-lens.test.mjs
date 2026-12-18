import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from 'three';
import { createLens } from '../src/walk/lens.js';
import { makeCast } from '../src/walk/camera.js';

test('the portrait pass restores the active buffer and checks depth once per size',t=>{
  const scene=new T.Scene(), camera=new T.PerspectiveCamera();
  const original={}, drawn=[];
  let buffer=original, width=1280, probes=0, complete=true;
  const gl={
    FRAMEBUFFER:1,FRAMEBUFFER_COMPLETE:2,
    checkFramebufferStatus(target) {
      assert.equal(target,1);
      probes++;
      return complete?2:0;
    },
  };
  const lens=createLens({
    getDrawingBufferSize:size=>size.set(width,720),
    getContext:()=>gl,
    setRenderTarget:target=>{buffer=target;},
    getRenderTarget:()=>buffer,
    render(object){drawn.push({object,buffer});},
  });
  t.after(lens.dispose);
  for(let i=0;i<3;i++)lens.draw(scene,camera,1.2);
  assert.equal(probes,1);
  assert.equal(drawn.length,6);
  assert.ok(drawn[0].buffer.depthTexture.isDepthTexture);
  assert.equal(drawn[0].object,scene);
  assert.equal(drawn[1].buffer,original);
  assert.ok(drawn[1].object.isMesh);
  width=1024;
  complete=false;
  assert.throws(()=>lens.draw(scene,camera,1.2),/Depth attachment/);
  assert.equal(probes,2);
  assert.equal(buffer,original);
  assert.equal(drawn.length,6);
});

test('in conversation the cast shares one eyeline, opposite screen thirds and a camera exit',()=>{
  const scene=new T.Scene();
  const camera=new T.PerspectiveCamera(60,16/9,.05,440);
  const cast=makeCast(scene,camera,name=>{
    const group=new T.Group();
    group.name=name;
    return {group,update(){},dispose(){}};
  },{quality:'high',motion:false});
  const route={area:'quince',room:'quince',actor:'Sil'};
  const stop={x:.72,z:3.22,person:[.14,1.59],look:[1.72,1.09,2.53]};
  const p={x:.62,z:3.53};
  const project=speaker=>{
    cast.stage({node:{id:'returns'},speaker,route,line:speaker==='Sil'?1:3,view:'line'},stop);
    cast.shoot(.04,p,true);
    assert.ok(cast.focus>.8 && cast.focus<1.6);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    const actor=scene.getObjectByName(speaker);
    assert.ok(actor.visible);
    const eye=new T.Vector3(0,speaker==='Sil'?1.585:1.562,.08);
    return actor.localToWorld(eye).project(camera);
  };
  const sil=project('Sil'), mara=project('Mara');
  assert.ok(sil.x>.1 && sil.x<.52);
  assert.ok(mara.x<-.1 && mara.x>-.52);
  assert.ok(Math.abs(sil.y-mara.y)<.2);
  const player=new T.Vector3(p.x,1.57,p.z);
  camera.position.copy(player);
  cast.shoot(.04,p,false);
  assert.equal(cast.focus,0);
  assert.ok(camera.position.equals(player));
  assert.ok(scene.getObjectByName('Sil').visible);
  assert.ok(!scene.getObjectByName('Mara').visible);
  cast.dispose();
  assert.equal(scene.children.length,0);
});
