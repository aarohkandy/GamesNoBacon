import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createCity } from './city.js';
import { createBoat } from './boat.js';
import { createWater } from './water.js';
import { createStorm } from './storm.js';
import { channel, dock, newCourse, stepCourse } from './route.js';
import { icon } from '../ui.js';
import { releaseGraphics } from '../immersive.js';

// The buoys are what is left above water of the street's lamp posts: the head of each still burns.
function lanternGates(scene) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const glow = ctx.createRadialGradient(64,64,1,64,64,64);
  for (const [place,alpha] of [[0,1],[.05,.8],[.16,.28],[.46,.08],[1,0]]) {
    glow.addColorStop(place,'rgba(255,255,255,'+alpha+')');
  }
  ctx.fillStyle = glow;
  ctx.fillRect(0,0,128,128);
  const soft = new T.CanvasTexture(canvas);
  const iron = new T.MeshStandardMaterial({color:0x222a2a,metalness:.7,roughness:.5});
  const green = new T.MeshStandardMaterial({color:0x2f6b4a,emissive:0x0d3a22,metalness:.3,roughness:.6});
  const glass = new T.MeshBasicMaterial({color:new T.Color(3.4,1.75,.5)});
  const aura = new T.SpriteMaterial({map:soft,color:0xff9b23,opacity:.7,blending:T.AdditiveBlending,depthWrite:false,toneMapped:false});
  const black = [], band = [];
  const part = (geo,x,y,z,arr=black) => { const g=geo.index ? geo.toNonIndexed() : geo; arr.push(g.translate(x,y,z)); };
  const post = (r1,r2,h,y,arr) => part(new T.CylinderGeometry(r1,r2,h,12),0,y,0,arr);
  // the fluted post going down into the water, with its collar and ladder bar
  post(.075,.105,1.7,.05);
  post(.13,.13,.07,.35);post(.11,.11,.05,.93);
  post(.092,.092,.2,.58,band);
  part(new T.CylinderGeometry(.018,.018,.62,6).rotateZ(Math.PI/2),0,.78,0);
  // lantern: square frame, four corner irons, a pitched cap and finial
  part(new T.BoxGeometry(.34,.05,.34),0,.98,0);
  for (const sx of [-1,1]) for (const sz of [-1,1]) part(new T.BoxGeometry(.028,.42,.028),sx*.158,1.2,sz*.158);
  for (const s of [-1,1]) { part(new T.BoxGeometry(.34,.018,.018),0,1.2,s*.158); part(new T.BoxGeometry(.018,.018,.34),s*.158,1.2,0); }
  part(new T.CylinderGeometry(.06,.3,.18,4).rotateY(Math.PI/4),0,1.5,0);
  post(.035,.035,.08,1.62);part(new T.SphereGeometry(.045,8,6),0,1.69,0);
  const body = mergeGeometries(black), collar = mergeGeometries(band);
  black.concat(band).forEach(g=>g.dispose());
  const lens = new T.BoxGeometry(.27,.4,.27);
  const lamps = [];
  for (const {x,z,width} of channel) {
    for (const sign of [-1,1]) {
      const group = new T.Group();
      group.position.set(x+sign*width/2,0,z);
      group.scale.setScalar(1.55);
      const emitter = new T.Sprite(aura);
      emitter.position.set(0,1.2,.2);
      const light = new T.Mesh(lens,glass);
      light.position.y = 1.2;
      group.add(new T.Mesh(body,iron),new T.Mesh(collar,green),light,emitter);
      scene.add(group);
      lamps.push({group,emitter});
    }
  }
  // what the street let go of, riding the swell
  const wood = new T.MeshStandardMaterial({color:0x3a2a1c,roughness:.8});
  const bits = [];
  const stick = (w,h,d,x,y,z) => new T.BoxGeometry(w,h,d).translate(x,y,z);
  const chair = mergeGeometries([stick(.46,.05,.46,0,.22,0), stick(.46,.55,.05,0,.5,-.21),
    ...[[-1,-1],[1,-1],[-1,1],[1,1]].map(([a,b]) => stick(.05,.44,.05,a*.2,0,b*.2))]);
  const crate = mergeGeometries([stick(.62,.36,.44,0,0,0), stick(.66,.04,.48,0,.19,0), stick(.66,.04,.48,0,-.14,0)]);
  for (const [geo,x,z,turn] of /** @type {[T.BufferGeometry, number, number, number][]} */ ([[chair,2.6,-11,.7],[crate,-4.4,-22,.3],[crate,3.8,-47,1.2],[chair,-2.2,-68,2.6],[crate,-7.5,-84,.9],[chair,8,-118,4],[crate,1.5,-134,2.1],[crate,-3,-176,.5]])) {
    const mesh = new T.Mesh(geo,wood);
    mesh.position.set(x,0,z);
    mesh.rotation.set(.3,turn,.18);
    scene.add(mesh);
    bits.push(mesh);
  }
  return {
    update(t,met) {
      lamps.forEach(({group,emitter},i)=>{
        group.position.y = Math.sin(t*1.88+i)*.04;
        group.rotation.z = Math.sin(t*1.42+i*.87)*.03;
        const target = Math.floor(i/2)===met.length;
        emitter.scale.setScalar((target ? 4.2 : 1.8) * (.9+.1*Math.sin(t*4.3)));
      });
      bits.forEach((mesh,i)=>{
        mesh.position.y = Math.sin(t*1.5+i*2.1)*.09;
        mesh.rotation.z = .18+Math.sin(t*.9+i)*.12;
      });
    },
    dispose() {
      for (const {group} of lamps) group.removeFromParent();
      for (const mesh of bits) mesh.removeFromParent();
      for (const item of [soft,iron,green,glass,aura,lens,collar,body,wood,chair,crate]) item.dispose();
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
  scene.fog = new T.FogExp2(0x0b1a1c,.0105);
  scene.background = new T.Color(0x0b1a1c);
  camera.fov = 57;
  camera.rotation.order = 'YXZ';
  camera.updateProjectionMatrix();
  const hemi = new T.HemisphereLight(0x95becc,0x263037,.1);
  const moon = new T.DirectionalLight(0xa0cbe8,.6);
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
    camera.rotation.set(-.055+pitch*.78,yaw*.68-look,roll*.67,'YXZ');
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
