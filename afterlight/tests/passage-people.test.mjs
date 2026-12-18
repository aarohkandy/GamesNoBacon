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
  const skins = meshes.filter(mesh=>mesh.isSkinnedMesh);
  assert.equal(skins.length,1);
  const [body] = skins;
  const face=meshes.find(mesh=>mesh.name.endsWith('• face'));
  assert.ok(face && face.parent.name==='Head');
  const bone = label=>body.skeleton.getBoneByName(label);
  function advance(count,speaking,target=here) {
    for (let n=0;n<count;n++) person.update(1/60,speaking,target);
    person.group.updateMatrixWorld(true);
  }
  return {...person,body,bone,advance,face,meshes};
}

test('one skin plus face, hair and eyes stay grounded within draw and triangle limits', t=>{
  for (const name of names) for (const quality of ['high','low']) {
    const {group,body,meshes} = fixture(t,name,{quality});
    // The renderer draws each pupil and the shared brow separately.
    // There is one merged body, one facial surface and one hair groom.
    assert.ok(meshes.length<=6,name+' meshes '+meshes.length);
    let total=0;
    for (const mesh of meshes) {
      const g=mesh.geometry;
      assert.equal(g.groups.length,0);
      assert.ok(g.index && !Array.isArray(mesh.material));
      if(mesh.name.startsWith('Hair /'))assert.ok(g.index.count/3<(quality==='low'?2000:6000));
      total+=g.index.count/3;
      assert.ok(g.index.array.every(i=>i<g.attributes.position.count));
      for (const attribute of Object.values(g.attributes)) {
        assert.ok(attribute.array.every(Number.isFinite),name+' '+mesh.name);
      }
      const v=new T.Vector3();
      for(let i=0;i<g.attributes.normal.count;i++){
        assert.ok(v.fromBufferAttribute(g.attributes.normal,i).lengthSq()>.99,
          name+' unlit vertex '+mesh.name+' '+i);
      }
    }
    assert.ok(total<(quality==='low'?21000:31000),name+' total triangles '+total);
    const {index,attributes} = body.geometry;
    assert.ok(index.count/3 < (quality==='low' ? 8000 : 13000),name);
    const {position,skinWeight,skinIndex} = attributes;
    const point = new T.Vector3();
    const shoulders = new T.Box3();
    for (let i=0;i<position.count;i++) {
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

test('cast has distinct facial geometry with working eyelids and lower jaw',t=>{
  const shapes=[];
  for (const name of names) {
    const {face,advance}=fixture(t,name);
    const g=face.geometry;
    const rest=g.attributes.position;
    assert.ok(rest.count>4000);
    assert.ok(g.morphTargetsRelative);
    const targets=g.morphAttributes.position;
    assert.equal(targets.length,2);
    assert.equal(g.morphAttributes.normal.length,targets.length);
    for(const normal of g.morphAttributes.normal) {
      assert.equal(normal.count,rest.count);
      assert.ok(normal.array.every(Number.isFinite));
      assert.ok(normal.array.some(value=>Math.abs(value)>.05));
    }
    for (const morph of targets) {
      assert.equal(morph.count,rest.count);
      assert.ok(morph.array.every(Number.isFinite));
      const delta=new T.Vector3();
      let max=0;
      for(let i=0;i<morph.count;i++){
        max=Math.max(max,delta.fromBufferAttribute(morph,i).length());
      }
      assert.ok(max>.002 && max<.018,name+' deformation '+max);
    }
    for (const prior of shapes) assert.ok(rest.array.some((a,i)=>Math.abs(a-prior[i])>.002));
    shapes.push(rest.array);
    let blink=0, speech=0;
    for(let i=0;i<340;i++) {
      advance(1,true);
      blink=Math.max(blink,face.morphTargetInfluences[0]);
      speech=Math.max(speech,face.morphTargetInfluences[1]);
    }
    assert.ok(blink>.88 && speech>.7,name);
  }
});

test('both lids cover the eye from tear duct to outer corner and the brow sits above the skin', t=>{
  for (const name of names) {
    const {face}=fixture(t,name,{motion:false});
    const [left,right,brow]=face.parent.children.find(part=>part.name==='Gaze').children;
    const ray=new T.Raycaster();
    const hit=(x,y,feature)=>{
      const origin=face.localToWorld(new T.Vector3(x,y,.18));
      const near=face.localToWorld(new T.Vector3(x,y,0));
      ray.set(origin,near.sub(origin).normalize());
      return ray.intersectObjects([face,feature],false)[0]?.object;
    };
    for (const eye of [left,right]) {
      const {x,y}=eye.position;
      face.morphTargetInfluences[0]=0;
      assert.ok(hit(x,y,eye)===eye,name+' open eye');
      face.morphTargetInfluences[0]=1;
      for(const dx of [-.011,-.006,0,.006,.011]) {
        for(const dy of [0,-.0025])assert.ok(hit(x+dx,y+dy,eye)===face,name+' lid '+dx+','+dy);
      }
      face.morphTargetInfluences[0]=0;
      for(const dx of [-.007,0,.007])assert.ok(hit(x+dx,y+.015,brow)===brow,name+' brow '+dx);
    }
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
  const {group,body,face,meshes,advance,dispose}=fixture(t,'Teo',{motion:false});
  const scene=new T.Scene();
  scene.add(group);
  advance(1,false);
  const snapshot=()=>body.skeleton.bones.map(b=>b.matrixWorld.toArray());
  const start=snapshot();
  advance(240,true);
  assert.deepEqual(snapshot(),start);
  assert.deepEqual(face.morphTargetInfluences,[0,0]);
  body.skeleton.computeBoneTexture();
  const resources=new Set([body.skeleton.boneTexture]);
  for (const {geometry,material} of meshes) {
    resources.add(geometry);
    resources.add(material);
    if (material.map) resources.add(material.map);
  }
  let released=0;
  for (const thing of resources) {
    thing.addEventListener('dispose',()=>{ released++; });
  }
  dispose();
  dispose();
  assert.equal(group.parent,null);
  assert.equal(released,resources.size);
});

test('local face assets exist and a delayed relief map cannot turn skin reflective',async t=>{
  const { readFile }=await import('node:fs/promises');
  const maps=new Map();
  // Node has no DOM. Intercept only the image loader to exercise the
  // browser path with a delayed decode and a late callback after leaving.
  const prior=Object.getOwnPropertyDescriptor(globalThis,'document');
  Object.defineProperty(globalThis,'document',{value:{},configurable:true});
  t.after(()=>{
    if (prior) Object.defineProperty(globalThis,'document',prior);
    else delete globalThis.document;
  });
  t.mock.method(T.TextureLoader.prototype,'load',(url,loaded)=>{
    const texture=new T.Texture();
    const key=new URL(url).pathname.split('/').pop();
    assert.ok(!maps.has(key),'redundant load of '+key);
    maps.set(key,{url,texture,decode(){
      texture.image={width:2048,height:2048};
      loaded(texture);
    }});
    return texture;
  });
  const cast=names.map(name=>fixture(t,name));
  assert.equal(maps.size,5);
  for (const {url} of maps.values()) {
    const bytes=await readFile(new URL(url));
    assert.equal(bytes.readUInt16BE(0),0xffd8);
    assert.equal(bytes.readUInt16BE(bytes.length-2),0xffd9);
  }
  const relief=maps.get('face-surface.jpg');
  const late=cast.pop();
  late.dispose();
  for (const name of names) maps.get('face-'+name.toLowerCase()+'.jpg').decode();
  assert.equal(late.face.material.map,null);
  for (const {face} of cast) {
    assert.ok(face.material.map);
    assert.equal(face.material.roughnessMap,null);
    assert.ok(face.material.roughness>.5);
  }
  relief.decode();
  let released=0;
  relief.texture.addEventListener('dispose',()=>released++);
  for (const {face,dispose} of cast) {
    assert.equal(face.material.bumpMap,relief.texture);
    assert.equal(face.material.roughnessMap,relief.texture);
    assert.equal(released,0);
    dispose();
  }
  assert.equal(released,1);
});
