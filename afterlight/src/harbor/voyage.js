import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createCity } from './city.js';
import { createBoat } from './boat.js';
import { createWater } from './water.js';
import { createStorm } from './storm.js';
import { channel, dock, newCourse, stepCourse } from './route.js';
import { icon } from '../ui.js';
import { releaseGraphics } from '../immersive.js';

function lanternGates(scene) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const glow = ctx.createRadialGradient(64,64,1,64,64,64);
  for (const [place,alpha] of [[0,1],[.05,.83],[.16,.31],[.46,.11],[1,0]]) {
    glow.addColorStop(place,'rgba(255,255,255,'+alpha+')');
  }
  ctx.fillStyle = glow;
  ctx.fillRect(0,0,128,128);
  const soft = new T.CanvasTexture(canvas);
  const rust = new T.MeshStandardMaterial({color:0x823829,metalness:.7,roughness:.55});
  const cream = new T.MeshStandardMaterial({color:0xffe7bc,emissive:0x241507,metalness:.4,roughness:.65});
  const bulb = new T.MeshBasicMaterial({color:0xfff0bc,toneMapped:false});
  const aura = new T.SpriteMaterial({map:soft,color:0xff9b23,opacity:.98,blending:T.AdditiveBlending,depthWrite:false,toneMapped:false});
  const red = [], stripes = [];
  function part(geo,y,arr=red) { const g=geo.index ? geo.toNonIndexed() : geo; arr.push(g.translate(0,y,0)); }
  const ring = (r,t,y) => part(new T.TorusGeometry(r,t,8,28).rotateX(Math.PI/2),y);
  part(new T.CylinderGeometry(.38,.74,1.12,24),.15);
  ring(.62,.065,.05);ring(.45,.044,.521);
  part(new T.CylinderGeometry(.505,.598,.26,24),.21,stripes);
  part(new T.CylinderGeometry(.39,.44,.1,28),.77);
  part(new T.CylinderGeometry(.125,.215,1.1,14),1.18);
  part(new T.CylinderGeometry(.202,.217,.27,14),.995,stripes);
  ring(.23,.035,1.72);
  for (let i=0;i<5;i++) {
    const a = i*2*Math.PI/5;
    part(new T.CylinderGeometry(.018,.018,.46,7).translate(.202*Math.cos(a),0,.202*Math.sin(a)),1.95);
  }
  part(new T.CylinderGeometry(.08,.26,.15,24),2.26);
  ring(.23,.025,2.21);
  const body = mergeGeometries(red), band = mergeGeometries(stripes);
  red.concat(stripes).forEach(g=>g.dispose());
  const lens = new T.CylinderGeometry(.19,.19,.43,18);
  const lamps = [];
  for (const {x,z,width} of channel) {
    for (const sign of [-1,1]) {
      const group = new T.Group();
      group.position.set(x+sign*width/2,0,z);
      const emitter = new T.Sprite(aura);
      emitter.position.set(0,1.95,.28);
      const light = new T.Mesh(lens,bulb);
      light.position.y = 1.95;
      group.add(new T.Mesh(body,rust),new T.Mesh(band,cream),light,emitter);
      scene.add(group);
      lamps.push({group,emitter});
    }
  }
  return {
    update(t,met) {
      lamps.forEach(({group,emitter},i)=>{
        group.position.y = Math.sin(t*1.88+i)*.09;
        group.rotation.z = Math.sin(t*1.42+i*.87)*.084;
        group.rotation.x = Math.cos(t*1.93+i)*.06;
        const target = Math.floor(i/2)===met.length;
        emitter.scale.setScalar((target ? 6.5 : 2.5) * (.86+.14*Math.sin(t*4.3)));
      });
    },
    dispose() {
      for (const {group} of lamps) group.removeFromParent();
      for (const item of [soft,rust,cream,bulb,aura,lens,band,body]) item.dispose();
    },
  };
}

// A rudder is a momentary control. Holding a key on the focused button
// must steer continuously, and leaving the button must center it again.
export function bindRudder(button, listen, engage, release) {
  const direction = Number(button.getAttribute('data-steer'));
  let heldKey = null;
  listen(button,'pointerdown',event => {
    event.preventDefault();
    button.setPointerCapture(event.pointerId);
    engage(direction);
  });
  for (const name of ['pointerup','pointercancel','lostpointercapture']) listen(button,name,release);
  listen(button,'keydown',event => {
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    if (event.repeat) return;
    heldKey = event.key;
    engage(direction);
  });
  function center() {
    if (heldKey === null) return;
    heldKey = null;
    release();
  }
  listen(button,'keyup',event => {
    if (event.key === heldKey) { event.preventDefault(); center(); }
  });
  listen(button,'blur',center);
}

export function createVoyage(scene, options) {
  const {quality, motion, camera, sound, renderer, container, onChoice, state} = options;
  scene.fog = new T.FogExp2(0x314d56,.0098);
  scene.background = new T.Color(0x314d56);
  camera.fov = 57;
  camera.rotation.order = 'YXZ';
  camera.updateProjectionMatrix();
  const hemi = new T.HemisphereLight(0x95becc,0x263037,.83);
  const moon = new T.DirectionalLight(0xa0cbe8,1.4);
  moon.position.set(-45,54,-100);
  scene.add(hemi,moon);
  const city = createCity(scene,{quality});
  const boat = createBoat({quality});
  scene.add(boat.group);
  const water = createWater(scene,{quality,renderer,camera,motion});
  const storm = createStorm(scene,{camera,quality,motion,sound});
  const gates = lanternGates(scene);
  const course = newCourse();
  const keys = new Set();
  const events = new AbortController();
  const listen = (el,name,fn) => el.addEventListener(name,fn,{signal:events.signal});
  const ui = document.createElement('section');
  ui.className = 'passage';
  ui.innerHTML = `<div class="voyage-start">
      <div class="eyebrow">South channel &nbsp; / &nbsp; 203 m</div>
      <h2>Take the helm</h2>
      <p>Steer between the pairs of amber buoys. Clear two of three to ${state.flags.fleet ? 'keep the little boats with you.' : 'find a safe way into the market.'}</p>
      <div class="voyage-commands"><button class="action" data-sail>Cast off ${icon('arrow')}</button>
      <button class="text-link" data-assist>Let Sil steer</button></div>
      <span class="voyage-help">A / D or ← / → steer &nbsp; · &nbsp; W / S or ↑ / ↓ adjust speed &nbsp; · &nbsp; Drag to turn</span></div>
    <div class="voyage-status" hidden>
      <div role="status" class="gate-message"><span></span><div class="gate-progress"><i></i><i></i><i></i></div></div>
      <div class="rudder"><button data-steer="-1" aria-label="Steer left">${icon('back')}</button>
      <div class="distance"><span></span><small>to market</small></div>
      <button data-steer="1" aria-label="Steer right">${icon('arrow')}</button></div>
      <button data-pilot class="text-link">Let Sil steer</button></div>`;
  container.append(ui);
  const title = ui.querySelector('.voyage-start');
  const controls = ui.querySelector('.voyage-status');
  const route = ui.querySelector('.gate-message span');
  const distance = ui.querySelector('.distance span');
  const assist = ui.querySelector('[data-pilot]');
  const lights = ui.querySelectorAll('.gate-progress i');
  const canvas = renderer.domElement;
  canvas.tabIndex = -1;
  const post = new T.Vector3();
  let started = false, paused = false, hand = null, turn = 0;
  let toastUntil = 0, trackText = '', oldDistance = -1;
  let look = 0, glance = 0;
  const display = message => {
    if (trackText !== message) { trackText = message; route.textContent=message; }
  };
  function sail(pilot) {
    if (paused) return;
    started = true;
    canvas.focus({preventScroll:true});
    course.pilot = pilot;
    title.setAttribute('hidden','');
    controls.removeAttribute('hidden');
    assist.textContent = pilot ? 'Land at the market' : 'Let Sil steer';
    sound.cue('horn');
  }
  const allowPilot = () => {
    if (!course.pilot) sail(true);
    else onChoice(course.met.filter(x=>!x).length > 1 ? 'ground' : 'clear');
  };
  listen(ui.querySelector('[data-sail]'),'click',()=>sail(false));
  listen(ui.querySelector('[data-assist]'),'click',()=>sail(true));
  listen(assist,'click',allowPilot);
  const input = event => {
    if (paused || event.defaultPrevented) return;
    const key = event.key.toLowerCase();
    if (['a','d','w','s','arrowleft','arrowright','arrowup','arrowdown'].includes(key)) {
      event.preventDefault();
      if (!started) sail(false);
      if (course.pilot) { course.pilot = false; assist.textContent='Let Sil steer'; }
      keys.add(key);
    }
    if (!started && !event.target.closest('button') && ['enter',' '].includes(key)) { event.preventDefault(); sail(false); }
  };
  listen(window,'keydown',input);
  listen(window,'keyup',e=>keys.delete(e.key.toLowerCase()));
  function release() {turn=0;hand=null;keys.clear();}
  listen(window,'blur',release);
  for (const button of ui.querySelectorAll('[data-steer]')) {
    bindRudder(button,listen,direction => {
      if (paused || !started) return;
      course.pilot = false;
      assist.textContent='Let Sil steer';
      turn=direction;
    },() => {turn=0;});
  }
  listen(canvas,'pointerdown',e=>{
    if (!started || paused) return;
    hand=e.clientX;
    canvas.setPointerCapture(e.pointerId);
    course.pilot=false;
    assist.textContent='Let Sil steer';
  });
  listen(canvas,'pointermove',e=>{
    if (paused) return;
    if (hand!==null) turn=T.MathUtils.clamp((e.clientX-hand)/Math.min(130,innerWidth*.14),-1,1);
    else if (!started) glance=(e.clientX/innerWidth-.5)*.29;
  });
  for (const name of ['pointerup','pointercancel','lostpointercapture']) listen(canvas,name,release);
  const held = (key,arrow) => Number(keys.has(key)||keys.has(arrow));
  function update(t,dt) {
    const stamp = motion ? t : 0;
    if (started) {
      const steer = turn || held('d','arrowright')-held('a','arrowleft');
      const thrust = held('w','arrowup')-held('s','arrowdown');
      const event = stepCourse(course,dt,steer,thrust,t);
      if (event === 'ground' || event === 'clear') {onChoice(event);return;}
      if (event !== 'running') {
        const pass=event==='passed';
        lights[course.met.length-1].className = pass ? 'passed' : 'missed';
        sound.cue(pass ? 'buoy':'splash');
        display(pass ? 'Channel clear' : 'Outside the markers');
        toastUntil = t+1.8;
      }
      const metres = Math.ceil(course.z-dock);
      if (metres !== oldDistance) {oldDistance=metres;distance.textContent=metres+' m';}
      if (t>toastUntil) {
        const gate = channel[course.met.length];
        if (course.pilot) display('Sil has the helm');
        else if (gate) {
          const delta = (gate.x-course.x);
          const cue = Math.abs(delta)<3.8 ? 'Hold course' : delta<0 ? 'Steer left' : 'Steer right';
          display(cue+'   ·   '+Math.max(1,Math.ceil(course.z-gate.z-7))+' m');
        } else display('Mooring at the market');
      }
    }
    sound.voyage(course.speed/8);
    const {x,z,vx,speed,steer} = course;
    const sway = motion ? .054*Math.sin(stamp*1.66)+.019*Math.sin(stamp*3.01) : 0;
    const roll = motion ? .014*Math.cos(stamp*1.87)-.026*steer : 0;
    const yaw = -.042*vx;
    const pitch = motion ? .006*Math.sin(stamp*1.6+1.04) : 0;
    boat.group.position.set(x,sway,z);
    boat.group.rotation.set(pitch,yaw,roll,'YXZ');
    boat.update(stamp,speed,steer);
    look = T.MathUtils.lerp(look,started ? 0 : glance,1-Math.exp(-dt*3));
    camera.position.set(x-roll*3.4,3.6+sway,z);
    camera.rotation.set(-.075+pitch*.78,yaw*.68-look,roll*.67,'YXZ');
    camera.updateMatrixWorld();
    if (started && channel[course.met.length]) {
      const gate = channel[course.met.length];
      post.set(gate.x,2.9,gate.z).project(camera);
      ui.style.setProperty('--bearing',T.MathUtils.clamp(50+post.x*50,16,84)+'%');
    }
    city.update(stamp,z);
    storm.update(stamp,z,x,speed);
    gates.update(stamp,course.met);
    water.update(t,z,x,speed);
  }
  return {
    update,
    setPaused(value){ paused=value;release(); if (value) sound.voyage(null); },
    dispose(){
      releaseGraphics(
        () => events.abort(), () => sound.voyage(null), () => ui.remove(),
        () => gates.dispose(), () => water.dispose(), () => storm.dispose(),
        () => boat.dispose(), () => city.dispose(),
      );
    },
  };
}
