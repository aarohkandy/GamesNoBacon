import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from 'three';
import { nodes } from '../src/story/index.js';
import { routeFor } from '../src/walk/routes.js';
import { detailFor } from '../src/walk/inserts.js';
import { teaMug } from '../src/walk/tea.js';

const byId=new Map(nodes.map(n=>[n.id,n]));
const walk=id=>routeFor(byId.get(id));

test('every authored scene and each of the 81 ending paths have a walkable set and stop',()=>{
  const count={quince:9,quays:4,works:4,interiors:4};
  const rooms=new Map();
  for(const node of nodes) {
    const {area,room,actor,stop}=routeFor(node);
    assert.ok(Object.hasOwn(count,area),node.id);
    assert.ok(Number.isInteger(stop) && stop>=0 && stop<count[area],node.id);
    assert.ok(['','Sil','Teo','Ines'].includes(actor),node.id);
    if(rooms.has(room))assert.equal(area,rooms.get(room),node.id);
    rooms.set(room,area);
  }
  assert.equal(nodes.filter(node=>node.ending).length,81);
  assert.equal(nodes.length,171);
});

test('the flood memory leaves the boat, rent shows Ines among the vault lights and quays react in place',()=>{
  assert.deepEqual(walk('recording'),{area:'interiors',room:'pump',stop:2,actor:''});
  assert.equal(walk('wake').room,'quince');
  assert.deepEqual(walk('rent'),{area:'works',room:'vault',stop:1,actor:'Ines'});
  assert.equal(walk('little').actor,'');
  for(const id of ['rush','line','undertow']) {
    assert.equal(walk(id).room,walk('stairs').room);
    assert.notEqual(walk(id).stop,walk('stairs').stop);
  }
  for(const id of ['pump-winter','ferry-baths','ferry-account','ferry-bridge','ferry-nine']){
    assert.equal(walk(id).area,'quays',id);
  }
  assert.notEqual(walk('ferry-bridge').room,walk('ferry-nine').room);
  assert.notEqual(walk('ferry-nine').room,walk('ferry-baths').room);
});

test('the remote callers cut to the correct physical circuit, and cutaways release on a decision',()=>{
  const node=byId.get('switch');
  const inspect=(line,view='line')=>detailFor({node,line,view});
  for(const [speaker,x] of [['Teo',-1.47],['Sil',1.47]]) {
    const line=node.lines.findIndex(item=>item[0]===speaker);
    assert.equal(inspect(line)[1][0],x);
    assert.equal(inspect(line,'stations'),null);
  }
  assert.equal(inspect(node.lines.findIndex(item=>item[0]==='Ines')),null);
});

test('Teo shares the cup on the strap route, including on restore, then leaves it empty',()=>{
  const root=new T.Group();
  const materials=new Set();
  function own(item){materials.add(item);return item;}
  const mug=teaMug({root,own,m:{paint:own(new T.MeshBasicMaterial())},
    finish:color=>own(new T.MeshStandardMaterial({color}))},{x:-2.398,z:3.779});
  const beat=(id,line,teoCarries)=>mug.setBeat({node:{id},state:{flags:{teoCarries}},line});
  const cup=root.getObjectByName('Teo’s mug');
  const liquid=cup.children.find(piece=>piece.geometry.type==='CircleGeometry' && piece.position.y>.01);
  beat('pump-entry',0);
  const hanging=cup.position.clone();
  mug.swing(.1);
  assert.ok(cup.rotation.z!==0);
  beat('pump-strap',2,false);
  assert.equal(cup.rotation.z,0);
  assert.ok(cup.position.equals(hanging));
  beat('pump-strap',3,false);
  const shared=cup.position.clone();
  assert.ok(shared.x>2.4 && shared.y===.918 && cup.rotation.y>0);
  assert.ok(liquid.visible && liquid.position.y<.08);
  mug.swing(.15);
  assert.ok(cup.position.equals(shared));
  beat('pump-ways',0,false);
  assert.equal(liquid.visible,false);
  assert.ok(cup.position.equals(shared));
  beat('pump-hands',1,true);
  assert.ok(cup.position.equals(hanging));
  assert.ok(liquid.visible);
  beat('pump-ways',0,true);
  assert.ok(cup.position.equals(hanging));
  beat('pump-strap',3,false);
  assert.ok(cup.position.equals(shared));
  for(const item of materials)item.dispose();
});
