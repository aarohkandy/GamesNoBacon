import assert from 'node:assert/strict';
import test from 'node:test';
import { Group, PerspectiveCamera, Scene, Vector3 } from 'three';
import { createWalker } from '../src/walk/move.js';
import { makeWalk } from '../src/walk/scene.js';

const ahead = {x:0, z:-4, label:'Bow'};
const near = (a, b) => assert.ok(Math.abs(a-b) < 1e-6, `${a} should equal ${b}`);

function inputs() {
  const win = new EventTarget();
  const doc = Object.assign(new EventTarget(), {defaultView:win, hidden:false});
  const captures = new Set();
  const canvas = Object.assign(new EventTarget(), {
    ownerDocument:doc, style:{touchAction:'auto'}, inert:false,
    closest() { return this.inert ? this : null; },
    getBoundingClientRect: () => ({width:800,height:450,left:30,top:40}),
    setPointerCapture: id => captures.add(id),
    hasPointerCapture: id => captures.has(id),
    releasePointerCapture: id => captures.delete(id),
  });
  const camera = new PerspectiveCamera(64,800/450,.05,100);
  const send = (target, type, data) => target.dispatchEvent(Object.assign(new Event(type,{cancelable:true}),data));
  const key = (key, type = 'keydown', detail = {}) => send(win,type,{key,...detail});
  const pointer = (type, x, y, id = 0) => send(canvas,type,{
    pointerId:id, button:0, pointerType:id ? 'touch' : 'mouse', clientX:x, clientY:y,
  });
  return {camera,canvas,win,doc,captures,key,pointer};
}

function setup(t, changes = {}, motion = false) {
  const control = inputs();
  const {camera,canvas} = control;
  const layout = {spawn:[0,0], bounds:[-5,5,-6,6], blocks:[], stops:[ahead], ...changes};
  const uses = [];
  const walker = createWalker({camera,canvas,layout,motion,onUse:() => uses.push(walker.distance)});
  t.after(() => walker.dispose());
  let time = 0;
  const tick = (count=1, dt=1/60) => {
    for (let i=0; i<count; i++) walker.update(time+=dt,dt);
  };
  return {...control,walker,uses,tick};
}

test('camera-relative diagonal walking is normalized, with keyboard turning and no reduced-motion bob', t => {
  const {walker,camera,tick,key} = setup(t);
  near(walker.yaw,0);
  near(camera.position.y,1.57);
  assert.ok(camera.rotation.x < 0);
  key('w');
  key('D');
  tick(30);
  assert.ok(walker.moving);
  near(camera.position.y,1.57);
  near(walker.position.x,-walker.position.z);
  near(Math.hypot(walker.position.x,walker.position.z),3.35/2);
  key('w','keyup');
  key('d','keyup');
  key('ArrowRight');
  tick(30);
  assert.ok(walker.yaw < -1);
  key('ArrowRight','keyup');
  const before = walker.position;
  walker.target({x:4, z:before.z},true);
  key('ArrowUp');
  tick(15);
  near(walker.position.z,before.z);
  assert.ok(walker.position.x > before.x);
});

test('a thin obstacle blocks a sprint and still lets the walker slide sideways to its edge', t => {
  const {walker,key,tick} = setup(t,{blocks:[[-2,2,-1.01,-1]]});
  key('w');
  tick(10,.1);
  near(walker.position.z,-.76);
  assert.equal(walker.moving,false);
  key('d');
  tick(30);
  near(walker.position.z,-.76);
  assert.ok(walker.position.x > 1);
  tick(120);
  assert.ok(walker.position.z < -1.25);
  tick(200);
  near(walker.position.x,4.76);
  near(walker.position.z,-5.76);
});

test('assisted movement finds the walkable corners of a dogleg and faces the stop without crossing props', t => {
  const blocks = [[-5,1,1,1.5],[-1,5,-1.5,-1]];
  const {walker,camera,tick} = setup(t,{spawn:[0,4],blocks});
  assert.ok(walker.walkTo(ahead));
  let minX = 0, maxX = 0;
  for (let i=0; i<480; i++) {
    tick();
    const {x,z} = walker.position;
    minX = Math.min(x,minX);
    maxX = Math.max(x,maxX);
    for (const [l,r,b,f] of blocks) {
      assert.ok(x <= l-.2399 || x >= r+.2399 || z <= b-.2399 || z >= f+.2399);
    }
  }
  assert.ok(minX <= -1.24 && maxX >= 1.24);
  near(walker.distance,.3);
  assert.equal(walker.moving,false);
  const {x,z} = camera.getWorldDirection(new Vector3());
  near(x*(ahead.z-walker.position.z),z*(ahead.x-walker.position.x));
  assert.ok(z < 0);
});

test('unreachable destinations stay put and manual steering interrupts an assisted approach', t => {
  const {walker,tick,key,pointer} = setup(t,{blocks:[[-5,5,-2,-1]]});
  assert.equal(walker.walkTo(ahead),false);
  tick(120);
  near(walker.position.z,0);
  const right = {x:4,z:0};
  walker.target(right,true);
  walker.walkTo(right);
  tick(15);
  key('s');
  tick(15);
  key('s','keyup');
  tick(60);
  near(walker.position.x,0);
  walker.walkTo(right);
  tick(10);
  pointer('pointerdown',400,240);
  pointer('pointermove',560,250);
  pointer('pointerup',560,250);
  const interrupted = walker.position;
  tick(120);
  assert.deepEqual(walker.position,interrupted);
});

test('a companion stops manual walking, redirects an active route and leaves no invisible blocker', t => {
  const {walker,tick,key} = setup(t);
  assert.ok(walker.occupant([0,-2]));
  key('w');
  tick(60);
  near(walker.position.z,-1.49);
  key('w','keyup');
  walker.occupant(null);
  assert.ok(walker.walkTo(ahead));
  walker.occupant([0,-2]);
  let cleared = false;
  for (let i=0; i<210; i++) {
    tick();
    const {x,z} = walker.position;
    if (Math.abs(z+2) < .50999) {
      assert.ok(Math.abs(x) >= .50999);
      cleared = true;
    }
  }
  assert.ok(cleared);
  near(walker.distance,.3);
  walker.occupant([2,-2]);
  walker.target({x:0,z:0},true);
  key('w');
  tick(60);
  assert.ok(walker.position.z > -1);
});

test('an actor appearing over Mara nudges her onto a clear edge, avoiding the adjacent cabinet', t => {
  const {walker,camera,key,tick} = setup(t,{blocks:[[-5,-.32,-1,1]]});
  assert.ok(walker.occupant([.1,0]));
  near(walker.position.x,0);
  near(Math.abs(walker.position.z),.51);
  near(camera.position.z,walker.position.z);
  walker.occupant(null);
  key(walker.position.z > 0 ? 'w' : 's');
  tick(9);
  assert.ok(Math.abs(walker.position.z) < .02);
});

test('an actor between the tower desk and chair leaves Mara on the walkable side', t => {
  const stop = {x:.82,z:1.30,person:[1.46,-.22]};
  const {walker,tick} = setup(t,{
    spawn:[1.46,-.72], bounds:[-2.96,2.96,-1.26,7.17],
    blocks:[[-.89,.89,-1.17,-.062],[1.747,2.34,-1.13,-.551]],
    stops:[stop],
  });
  assert.ok(walker.occupant(stop.person));
  assert.ok(walker.walkTo(stop));
  tick(120);
  near(walker.distance,.3);
});

const mailbag = {x:.72,z:3.22,person:[.14,1.59],label:'The mailbag'};
const stern = {
  spawn:[-.62,6.28],bounds:[-2.34,2.34,-4.24,7.55],stops:[mailbag],
  blocks:[[1.19,2.36,1.5,3.56],[-2.4,-1.49,4.23,7.38],[1.49,2.4,4.23,7.38]],
};

test('on Quince, walking from the mailbag toward Sil slides around the occupied space', t => {
  const {walker,key,tick} = setup(t,{...stern,spawn:[mailbag.x,mailbag.z]});
  const [x,z] = mailbag.person;
  walker.occupant(mailbag.person);
  walker.target({x,z},true);
  key('w');
  tick(31);
  near(walker.position.z,z+.51);
  assert.ok(Math.abs(walker.position.x-x)<.51);
  for (let i=0; i<50; i++) {
    tick();
    const p = walker.position;
    assert.ok(Math.max(Math.abs(p.x-x),Math.abs(p.z-z)) >= .509999);
  }
  assert.ok(walker.position.z < z-.51);
});

test('walking and the first conversation share a render target, with blur only on the actor shot', t => {
  const {win,canvas,camera,key} = inputs();
  const previous = globalThis.window;
  globalThis.window = win;
  t.after(() => {
    if (previous === undefined) delete globalThis.window;
    else globalThis.window = previous;
  });
  const scene=new Scene(), frames=[];
  let active=null;
  const renderer={
    domElement:canvas,shadowMap:{},extensions:{has:()=>true},
    getDrawingBufferSize:size=>size.set(800,450),
    getContext:()=>({FRAMEBUFFER_COMPLETE:1,checkFramebufferStatus:()=>1}),
    getRenderTarget:()=>active,
    setRenderTarget:target=>{ active=target; },
    render(object) {
      if(object===scene) frames.push({target:active,blur:active?.texture.mipmapsAutoUpdate});
      else frames.at(-1).focus=object.material.uniforms.focus.value;
    },
  };
  const world=makeWalk(scene,{
    camera,renderer,motion:false,quality:'high',
    initial:{node:{id:'returns'},route:{stop:0,actor:'Sil'},view:'line',line:0,speaker:'Sil'},
    build:()=>({...stern,dispose(){}}),
    makePerson:()=>({group:new Group(),update(){},dispose(){}}),
    notify(){},onUse(){},
  });
  t.after(world.dispose);
  function frame() {
    world.update(0,1/30);
    world.render();
    assert.equal(active,null);
  }
  frame();
  const target=frames[0].target;
  assert.ok(target?.depthTexture);
  assert.ok(world.approach());
  for (let i=0;i<90;i++) world.update(i/30,1/30);
  frame();
  key('s');
  frame();
  assert.deepEqual(frames.map(f=>f.blur),[false,true,false]);
  assert.deepEqual(frames.map(f=>f.focus>0),[false,true,false]);
  assert.ok(frames.every(f=>f.target===target));
  world.rejectLens();
  frame();
  assert.equal(frames.at(-1).target,null);
});

test('holding W into E and pausing on Quince still delivers one arrival', async t => {
  const {win,canvas,camera,key} = inputs();
  const previous = globalThis.window;
  globalThis.window = win;
  t.after(() => {
    if (previous === undefined) delete globalThis.window;
    else globalThis.window = previous;
  });
  let advances = 0, distance;
  const world = makeWalk(new Scene(),{
    camera,renderer:{domElement:canvas},motion:false,
    initial:{node:{id:'returns'},route:{stop:0,actor:'Sil'},view:'line',line:0,speaker:'Sil'},
    build:() => ({...stern,dispose(){}}),
    makePerson:() => ({group:new Group(),update(){},dispose(){}}),
    notify:info => { distance = info.distance; },
    onUse:() => { if (!world.approach()) advances++; },
  });
  t.after(() => world.dispose());
  key('w');
  world.update(0,1/30);
  key('e');
  world.update(1/30,1/30);
  world.setPaused(true);
  world.setPaused(false);
  key('w','keydown',{repeat:true});
  key('w','keyup');
  for (let i=2; i<90; i++) world.update(i/30,1/30);
  await Promise.resolve();
  near(distance,.3);
  assert.equal(advances,1);
});

test('ground taps use the actual canvas viewport and camera lens, ignoring the sky', t => {
  const {walker,tick,pointer,camera} = setup(t);
  pointer('pointerdown',375,46);
  pointer('pointerup',375,46);
  tick(100);
  near(walker.position.z,0);
  const point = new Vector3(.75,0,-3.5).project(camera);
  const x = 30+(point.x+1)*400, y = 40+(1-point.y)*225;
  pointer('pointerdown',x,y,1);
  pointer('pointerup',x,y,1);
  tick(180);
  near(walker.position.x,.75);
  near(walker.position.z,-3.5);
  near(walker.distance,Math.hypot(.75,.5));
});

test('both thumbs can move and look independently and pointer cancellation ends steering', t => {
  const {walker,tick,pointer,camera} = setup(t,{},true);
  pointer('pointerdown',130,360,1);
  pointer('pointermove',130,260,1);
  pointer('pointerdown',565,375,2);
  pointer('pointermove',750,275,2);
  pointer('pointerup',750,275,2);
  tick(10);
  assert.ok(walker.position.x > .2 && walker.position.z < -.2);
  assert.ok(camera.rotation.x > 0);
  assert.notEqual(camera.position.y,1.57);
  pointer('pointercancel',130,260,1);
  const stopped = walker.position;
  tick(60);
  assert.deepEqual(walker.position,stopped);
  near(camera.position.y,1.57);
});

test('held movement, touch and an approach release on pause, lost capture or a hidden tab', t => {
  const {walker,doc,key,pointer,tick} = setup(t);
  key('w');
  tick(5);
  const held = walker.position;
  walker.setPaused(true);
  tick(5);
  walker.setPaused(false);
  key('w','keydown',{repeat:true});
  tick(5);
  assert.deepEqual(walker.position,held);
  key('w','keyup');
  pointer('pointerdown',100,350,1);
  pointer('pointermove',100,240,1);
  tick(5);
  const dragged = walker.position;
  assert.ok(dragged.z < held.z);
  pointer('lostpointercapture',100,240,1);
  tick(5);
  assert.deepEqual(walker.position,dragged);
  assert.ok(walker.walkTo(ahead));
  tick(5);
  const interrupted = walker.position;
  assert.ok(interrupted.z < dragged.z);
  doc.hidden = true;
  doc.dispatchEvent(new Event('visibilitychange'));
  assert.ok(key('s'));
  doc.hidden = false;
  doc.dispatchEvent(new Event('visibilitychange'));
  tick(15);
  assert.deepEqual(walker.position,interrupted);
  assert.ok(walker.walkTo(ahead));
  tick(60,1/30);
  near(walker.distance,.3);
});

test('E works at either range, with no repeated use, field shortcuts, stale inputs or disposal leaks', t => {
  const {walker,canvas,win,key,pointer,uses,tick,captures} = setup(t);
  for (const k of ['Enter',' ','Escape','n']) assert.ok(key(k));
  win.closest = selector => selector.includes('input');
  assert.ok(key('e'));
  assert.ok(key('w'));
  win.closest = selector => selector.includes('button');
  assert.ok(key('e','keydown',{ctrlKey:true}));
  assert.equal(key('e'),false);
  key('e','keydown',{repeat:true});
  walker.walkTo(ahead);
  tick(120);
  key('e');
  assert.equal(uses.length,2);
  near(uses[0],4);
  near(uses[1],.3);
  const stopped = walker.position;
  key('w');
  pointer('pointerdown',500,250);
  walker.setPaused(true);
  assert.equal(captures.size,0);
  assert.ok(key('e'));
  walker.setPaused(false);
  key('w','keydown',{repeat:true});
  tick(20);
  key('s');
  win.dispatchEvent(new Event('blur'));
  tick(20);
  canvas.inert = true;
  assert.ok(key('e'));
  assert.equal(walker.walkTo({x:2,z:0}),false);
  canvas.inert = false;
  walker.dispose();
  assert.equal(canvas.style.touchAction,'auto');
  assert.ok(key('w'));
  assert.ok(key('e'));
  tick(20);
  assert.deepEqual(walker.position,stopped);
  assert.equal(uses.length,2);
});
