import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { createPerson } from '../src/passage/people.js';

const names = ['Sil','Teo','Ines','Mara'];
const here = new T.Vector3(0,1.57,1.8);

function fixture(t,name,options={}) {
  const person = createPerson(name,options);
  t.after(person.dispose);
  person.group.updateMatrixWorld(true);
  const meshes = [];
  person.group.traverse(part=>{ if (part.isMesh) meshes.push(part); });
  assert.equal(meshes.length,1);
  const [body] = meshes;
  assert.ok(body.isSkinnedMesh);
  const bone = label=>body.skeleton.getBoneByName(label);
  function advance(count,speaking,target=here) {
    for (let n=0;n<count;n++) person.update(1/60,speaking,target);
    person.group.updateMatrixWorld(true);
  }
  return {...person,body,bone,advance};
}

test('cast occupies one indexed skin per person, grounded and free of collapsed seams', t=>{
  for (const name of names) for (const quality of ['high','low']) {
    const {group,body} = fixture(t,name,{quality});
    const {index,attributes,groups} = body.geometry;
    assert.equal(groups.length,0);
    assert.ok(index.count/3 < (quality==='low' ? 8000 : 13000),name);
    for (const attribute of Object.values(attributes)) {
      assert.ok(attribute.array.every(Number.isFinite));
    }
    const {position,normal,skinWeight,skinIndex} = attributes;
    const point = new T.Vector3();
    const shoulders = new T.Box3();
    for (let i=0;i<position.count;i++) {
      assert.ok(point.fromBufferAttribute(normal,i).lengthSq()>.99,
        name+' unlit vertex '+i);
      assert.ok(Math.abs(skinWeight.getX(i)+skinWeight.getY(i)-1)<1e-6);
      if (body.skeleton.bones[skinIndex.getX(i)].name.startsWith('Shoulder')) {
        body.getVertexPosition(i,point);
        shoulders.expandByPoint(point.applyMatrix4(body.matrixWorld));
      }
    }
    const bounds = new T.Box3().setFromObject(group,true);
    assert.ok(Math.abs(bounds.min.y)<1e-6);
    assert.ok(bounds.max.y>1.62 && bounds.max.y<1.83);
    const width=shoulders.getSize(point).x;
    assert.ok(width>.44 && width<.56,name+' shoulder span '+width);
  }
});

test('resting gestures distinguish the crew, with Mara reaching for her mailbag',t=>{
  const resting=names.map(name=>{
    const {bone}=fixture(t,name,{motion:false});
    return bone('Wrist -1').getWorldPosition(new T.Vector3());
  });
  for (const [i,p] of resting.entries()) {
    for (const q of resting.slice(i+1)) assert.ok(p.distanceTo(q)>.031);
  }
  assert.ok(resting[3].y>1.18);
  assert.ok(resting[3].y-resting[0].y>.1);
});

test('gaze follows a world-space observer even when the set and player are rotated',t=>{
  const {group,bone,advance} = fixture(t,'Director Ines');
  const quay = new T.Group();
  quay.position.set(-2,.42,3);
  quay.rotation.y=-.71;
  quay.add(group);
  group.position.set(1.3,0,-2.2);
  group.rotation.y=1.57;
  for (const side of [-1,1]) {
    const target=group.localToWorld(new T.Vector3(side*1.43,1.79,1.92));
    const before=target.clone();
    advance(60,false,target);
    const forward=bone('Head').getWorldDirection(new T.Vector3());
    forward.applyQuaternion(group.getWorldQuaternion(new T.Quaternion()).invert());
    assert.ok(forward.x*side>.4);
    assert.ok(forward.y>.04);
    assert.ok(bone('Gaze').position.x*side>0);
    assert.ok(before.equals(target));
  }
});

test('speech moves the jaw and wrist while planted soles stay still',t=>{
  const {advance,body,bone} = fixture(t,'Sil');
  const {position} = body.geometry.attributes;
  const soles=[];
  for (let i=0;i<position.count;i++) if (position.getY(i)<.005) {
    soles.push([i,body.getVertexPosition(i,new T.Vector3())]);
  }
  assert.ok(soles.length>=16);
  const wrist=bone('Wrist -1').getWorldPosition(new T.Vector3());
  advance(23,true);
  assert.ok(bone('Jaw').rotation.x>.012);
  assert.ok(bone('Wrist -1').getWorldPosition(new T.Vector3()).distanceTo(wrist)>.04);
  for (const [i,start] of soles) {
    assert.ok(body.getVertexPosition(i,new T.Vector3()).distanceTo(start)<1e-6);
  }
  advance(120,false);
  assert.ok(bone('Jaw').rotation.x<1e-5);
});

test('reduced motion holds a steady pose, and leaving a room disposes its own resources once', t=>{
  const {group,body,advance,dispose}=fixture(t,'Teo',{motion:false});
  const scene=new T.Scene();
  scene.add(group);
  advance(1,false);
  const snapshot=()=>body.skeleton.bones.map(b=>b.matrixWorld.toArray());
  const start=snapshot();
  advance(240,true);
  assert.deepEqual(snapshot(),start);
  body.skeleton.computeBoneTexture();
  let released=0;
  for (const thing of [body.skeleton.boneTexture,body.material,body.material.map,body.geometry]) {
    thing.addEventListener('dispose',()=>{ released++; });
  }
  dispose();
  dispose();
  assert.equal(group.parent,null);
  assert.equal(released,4);
});
