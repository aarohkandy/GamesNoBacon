import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { ValveInterlock, rotationDelta, manifoldView, createManifold, createValveBank } from '../src/finale/manifold.js';
import { pump } from '../src/story/pump.js';

const choices = pump.find(node => node.id === 'pump-ways').choices;

test('clockwise turns survive the angular wrap, and branch changes reset the ratchet', () => {
  const control = new ValveInterlock();
  assert.equal(control.commit(), null);
  assert.ok(Math.abs(rotationDelta(Math.PI-.05,-Math.PI+.04)-.09) < 1e-6);
  assert.ok(Math.abs(rotationDelta(-Math.PI+.05,Math.PI-.04)+.09) < 1e-6);
  control.select(0);
  control.turn(1);
  assert.ok(control.stroke > 0 && control.stroke < 1);
  const partial = control.stroke;
  control.tick(20);
  assert.equal(control.stroke, partial);
  control.turn(15);
  assert.equal(control.ready, true);
  control.select(2);
  assert.equal(control.ready, false);
  assert.equal(control.stroke, 0);
  assert.equal(control.commit(), null);
  control.assisted = true;
  for (let i=0;i<105;i++) control.tick(1/60);
  assert.equal(control.commit(), 'wheel');
  control.select(1);
  assert.equal(control.selected, 2);
  assert.equal(control.commit(), null);
});

test('on desktop and portrait the overview and detailed camera keep controls in view', () => {
  for(const aspect of [16/9,4/3,390/844]){
    for(const index of [-1,0,1,2]){
      const view=manifoldView(aspect,index);
      const camera=new T.PerspectiveCamera(view.fov,aspect,.05,110);
      camera.position.fromArray(view.eye);
      camera.lookAt(...view.look);
      camera.updateMatrixWorld();
      for (let i=0;i<3;i++) {
        if(index>=0&&index!==i)continue;
        const x=(i-1)*1.36;
        for(const [dx,y,z] of [[0,1.754,.08],[-.36,1.075,.39],[.36,1.075,.39],[0,.72,.39]]){
          const p=new T.Vector3(x+dx,y,z).project(camera);
          assert.ok(Math.abs(p.x)<1&&Math.abs(p.y)<1, 'offscreen '+JSON.stringify({aspect,index,i,dx,y,x:p.x,v:p.y}));
        }
      }
    }
  }
});

// A narrow host fixture for the canvas drawing commands and DOM listeners.
// Geometry, projection, UVs, ray intersections and transforms all use Three.
function fixture(t) {
  const elements=new Map(), inputs=['draw','garden','wheel'];
  const ctx=new Proxy({createRadialGradient:()=>({addColorStop(){}})}, {
    get:(target,key)=>target[key]??(()=>{}),
  });
  class Control extends EventTarget {
    classList={toggle(){}};
    style={setProperty(key,value){this[key]=value;}};
    captured=-1;
    children=[];
    setAttribute(key,value) {this[key]=value;}
    append(child) {this.children.push(child);}
    querySelector(selector) {
      if(!elements.has(selector))elements.set(selector,new Control());
      return elements.get(selector);
    }
    querySelectorAll(selector) { return inputs.map(k=>this.querySelector(selector+'-'+k)); }
    getContext() {return ctx;}
    getBoundingClientRect() {return {left:0,top:0,width:1440,height:810};}
    setPointerCapture(id){this.captured=id;}
    hasPointerCapture(id){return this.captured===id;}
    releasePointerCapture(){this.captured=-1;}
    focus(){document.activeElement=this;}
    closest(selector){return selector==='button'?this:null;}
    remove(){this.removed=true;}
    send(type,values={}){this.dispatchEvent(Object.assign(new Event(type),values));}
  }
  const document={createElement:()=>new Control(),activeElement:null};
  for(const [key,value] of Object.entries({document,window:new Control()})){
    const old=Object.getOwnPropertyDescriptor(globalThis,key);
    Object.defineProperty(globalThis,key,{value,configurable:true});
    t.after(()=>{if(old)Object.defineProperty(globalThis,key,old);else delete globalThis[key];});
  }
  const renderer={domElement:new Control()};
  const camera=new T.PerspectiveCamera(57,16/9,.05,110);
  const container=new Control();
  const scene=new T.Scene(), answers=[], sounds=[];
  const opts={
    container, camera, renderer, motion:false, quality:'low', choices,
    sound:{cue:name=>sounds.push(name)},onChoice:id=>answers.push(id),
  };
  return {scene,opts,answers,sounds,elements};
}

test('assembled valves meet the floor, align with hall pipes, and expose dial, name and glass', t => {
  fixture(t);
  let detailed=0;
  for(const quality of ['high','low']){
    const {group,stations,dispose}=createValveBank(quality);
    const scene=new T.Scene();
    scene.add(group);
    group.updateMatrixWorld(true);
    const unique=new Set();
    let calls=0,triangles=0;
    group.traverse(item=>{
      if(!item.isMesh)return;
      calls++;
      const g=item.geometry;
      triangles+=(g.index?.count??g.attributes.position.count)/3;
      if(unique.has(g))return;
      unique.add(g);
      for(const attr of Object.values(g.attributes))assert.ok(attr.array.every(Number.isFinite), item.name);
    });
    assert.ok(calls<100,'too many console batches');
    if(quality==='high')detailed=triangles;
    else assert.ok(triangles<detailed);
    for(const [index,unit] of stations.entries()){
      const x=(index-1)*1.36;
      const box=new T.Box3().setFromObject(unit.assembly);
      assert.ok(Math.abs(box.min.y)<1e-5 && Math.abs(box.min.z+.75)<1e-5);
      assert.ok(box.max.x-x<=.57 && x-box.min.x<=.57);
      const ray=new T.Raycaster();
      function hits(y,dx=0) {
        ray.set(new T.Vector3(x+dx,y,3),new T.Vector3(0,0,-1));
        return ray.intersectObject(unit.assembly).map(h=>h.object);
      }
      const dial=hits(1.82,.07);
      assert.ok(dial[0].material.transparent,'dial needs a physical glass lens');
      assert.equal(dial.find(obj=>!obj.material.transparent),unit.gauge);
      assert.equal(hits(.479)[0],unit.name);
      const marks=unit.assembly.getObjectByName('Venn scratches');
      if(index===2){
        assert.ok(marks && hits(1.528,-.027).at(0)===marks,'scratches should sit on the old tide bezel');
      }else assert.equal(marks,undefined);
    }
    let disposals=0;
    for(const g of unique)g.addEventListener('dispose',()=>disposals++);
    dispose();dispose();
    assert.equal(group.parent,null);
    assert.equal(disposals,unique.size);
  }
});

test('polished rims, greasy hub seams and painted spokes share the original rotor draw budget', t => {
  fixture(t);
  for(const quality of ['high','low']) {
    const bank=createValveBank(quality);
    const finishes=new Set();
    for(const {wheel} of bank.stations) {
      assert.equal(wheel.children.length,5);
      const weld=wheel.children.find(mesh=>mesh.material.name.endsWith('handwheel'));
      const contact=wheel.children.find(mesh=>mesh.material.name.endsWith('contact'));
      assert.ok(contact && contact.material.map!==weld.material.map,'the long rim needs its own wear pattern');
      const {position,uv}=contact.geometry.attributes;
      let spokes=0;
      for(let i=0;i<position.count;i++){
        const radius=Math.hypot(position.getX(i),position.getY(i));
        if(radius<.13||radius>.29)continue;
        assert.ok(uv.getY(i)>.6 && uv.getX(i)>.5 && uv.getX(i)<.75);
        spokes++;
      }
      assert.ok(spokes,'spokes need their own portion of the finish');
      const {map,roughnessMap,metalnessMap,bumpMap}=contact.material;
      assert.equal(roughnessMap,metalnessMap);
      assert.equal(roughnessMap,bumpMap);
      assert.equal(map.colorSpace,T.SRGBColorSpace);
      assert.equal(map.image.width,quality==='high'?1024:512);
      const mean=(image,u,v,channel)=>{
        const {width,height,data}=image;
        const y=Math.floor(v*height), end=Math.floor(u*width);
        let sum=0;
        for(let x=0;x<end;x++)sum+=data[4*(y*width+x)+channel];
        return sum/end;
      };
      const packed=roughnessMap.image;
      assert.ok(mean(packed,1,.6*.2,1)+25 < mean(packed,1,.6*.7,1),'grips polish the crown');
      assert.ok(mean(map.image,.5,.6+.4*.625,0) < mean(map.image,.5,.6+.4*.5,0)*.72,'grease collects at the hub ring');
      finishes.add(map);
      finishes.add(roughnessMap);
    }
    let disposed=0;
    for(const texture of finishes)texture.addEventListener('dispose',()=>disposed++);
    bank.dispose();
    bank.dispose();
    assert.equal(disposed,finishes.size);
  }
});

test('drag, reselect, keyboard, assisted turning, pausing and explicit confirmation work together', t => {
  const {scene,opts,elements,answers,sounds}=fixture(t);
  const world=createManifold(scene,opts);
  const input=opts.renderer.domElement;
  const press=key=>world.key({key,preventDefault(){}});
  const tick=(frames=1)=>{for(let i=0;i<frames;i++)world.update(i/60,1/60);};
  function sendAt(type,angle) {
    const p=new T.Vector3(-1.36+.34*Math.cos(angle),1.075-.34*Math.sin(angle),.387).project(opts.camera);
    input.send(type,{clientX:(1+p.x)*720,clientY:(1-p.y)*405,pointerId:12,button:0});
  }
  tick();
  for(const choice of choices){
    const target=elements.get('.mf-option-'+choice.id).style;
    const plate=scene.getObjectByName(choice.id+' plate');
    const center=plate.getWorldPosition(new T.Vector3()).project(opts.camera);
    assert.ok(Math.abs(parseFloat(target['--mf-x'])-(1+center.x)*50)<.06);
    assert.ok(Math.abs(parseFloat(target['--mf-y'])-(1-center.y)*50)<.06);
    assert.ok(parseFloat(target['--mf-w'])>10);
  }
  sendAt('pointerdown',0);sendAt('pointerup',0);tick();
  const send=elements.get('[data-send-pressure]');
  assert.equal(elements.get('.mf-option-draw')['aria-pressed'],'true');
  sendAt('pointerdown',0);
  for(let i=1;i<11;i++)sendAt('pointermove',i*.45);
  sendAt('pointerup',4.5);
  tick();
  assert.equal(send.disabled,false);
  assert.ok(scene.getObjectByName('draw rotor').rotation.z < -4);
  assert.ok(scene.getObjectByName('draw interlock').position.y < .85);
  assert.ok(sounds.includes('brass'));
  press('2');tick();
  assert.equal(send.disabled,true);
  assert.ok(Math.abs(scene.getObjectByName('draw rotor').rotation.z)<1e-6);
  press(' ');tick(30);
  window.send('keyup',{code:'Space'});
  const partial=elements.get('.mf-meter')['aria-valuenow'];
  assert.ok(Number(partial)>0&&Number(partial)<8);
  tick(120);
  assert.equal(elements.get('.mf-meter')['aria-valuenow'],partial);
  world.setPaused(true);
  press('1');
  elements.get('.mf-turn').send('click');
  tick(120);
  assert.equal(elements.get('.mf-meter')['aria-valuenow'],partial);
  world.setPaused(false);
  elements.get('.mf-turn').send('click');
  tick(120);
  assert.equal(send.disabled,false);
  assert.deepEqual(answers,[]);
  send.send('click');send.send('click');tick(30);
  assert.deepEqual(answers,['garden']);
  world.dispose();world.dispose();
  assert.equal(scene.children.length,0);
  assert.equal(opts.container.children[0].removed,true);
});

test('switching valves by keyboard keeps Enter on the line that was just primed', t => {
  const {scene,opts,elements,answers}=fixture(t);
  const world=createManifold(scene,opts);
  t.after(()=>world.dispose());
  const vault=elements.get('.mf-option-draw'), spillway=elements.get('.mf-option-garden');
  function press(key) {
    const target=document.activeElement;
    let prevented=false;
    world.key({key,target,preventDefault(){prevented=true;}});
    if(key==='Enter'&&!prevented)target.send('click');
  }
  vault.focus();
  press('Enter');
  press('3');
  assert.equal(document.activeElement,elements.get('.mf-option-wheel'));
  press('ArrowLeft');
  assert.equal(document.activeElement,spillway);
  assert.equal(spillway['aria-pressed'],'true');
  press(' ');
  for(let i=0;i<120;i++)world.update(i/60,1/60);
  window.send('keyup',{code:'Space'});
  assert.equal(elements.get('[data-send-pressure]').disabled,false);
  assert.deepEqual(answers,[]);
  press('Enter');
  world.update(2,1/60);
  assert.deepEqual(answers,['garden']);
});

test('Space leaves focused buttons available for their own actions', t => {
  const {scene,opts,elements}=fixture(t);
  const world=createManifold(scene,opts);
  t.after(()=>world.dispose());
  elements.get('.mf-option-draw').send('click');
  for(const selector of ['.mf-back','.mf-turn','.mf-option-wheel']) {
    const target=elements.get(selector);
    target.focus();
    world.key({key:' ',target,preventDefault(){assert.fail('Space captured on '+selector);}});
    world.update(0,1/60);
    assert.equal(elements.get('.mf-meter')['aria-valuenow'],'0.0');
  }
  const turn=elements.get('.mf-turn'), send=elements.get('[data-send-pressure]');
  turn.focus();
  turn.send('click');
  for(let i=0;i<120;i++)world.update(i/60,1/60);
  assert.equal(document.activeElement,send);
  world.key({key:' ',target:send,preventDefault(){assert.fail('Space captured on Send pressure');}});
});

test('an animated pressure release pauses safely and sends the final choice only once', t => {
  const {scene,opts,elements,answers}=fixture(t);
  const world=createManifold(scene,{...opts,motion:true});
  const tick=(frames=1)=>{for(let i=0;i<frames;i++)world.update(i/60,1/60);};
  tick();
  elements.get('.mf-option-wheel').send('click');
  elements.get('.mf-turn').send('click');
  tick(104);
  const bleed=scene.getObjectByName('Bleed valve condensate');
  assert.equal(bleed.visible,true);
  assert.ok(bleed.geometry.attributes.position.array.every(Number.isFinite));
  assert.equal(elements.get('[data-send-pressure]').disabled,false);
  world.key({key:'Enter',preventDefault(){}});
  tick(8);
  world.setPaused(true);
  tick(180);
  assert.deepEqual(answers,[]);
  world.setPaused(false);
  elements.get('.mf-option-draw').send('click');
  tick(90);
  assert.deepEqual(answers,['wheel']);
  world.dispose();
  assert.equal(scene.children.length,0);
});
