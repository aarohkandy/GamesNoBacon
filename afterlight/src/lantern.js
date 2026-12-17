import * as T from 'three';
import { createLantern } from './lantern-model.js';
import { createCabin } from './cabin.js';
import { icon } from './ui.js';

const {clamp, lerp} = T.MathUtils;
const views = [
  {id:'whole', label:'The afterlight', text:'A lamp can play a memory many times. The first time spends its charge.'},
  {id:'plate', label:'The brass plate', text:'Oda Venn. Below her name, two crooked scratches in the brass. You made the first. Teo made the other.'},
  {id:'seal', label:'The red seal', text:'Unbroken. The city has taken nine years of light, but your mother’s last ninety seconds are still here.'},
];
export function createInspection(scene, {quality, motion, camera, renderer, container, sound, onChoice}) {
  const cabin = createCabin(scene,{quality});
  const model = createLantern({quality});
  const { group, seal } = model;
  scene.add(group);
  const keyLight = new T.DirectionalLight(0xffd299,1.61);
  keyLight.position.set(-2.4,4.8,2.6);
  keyLight.castShadow = quality === 'high';
  Object.assign(keyLight.shadow.camera,{top:2,bottom:-2,left:-2,right:2,near:.2,far:11});
  keyLight.shadow.mapSize.set(1024,1024);
  keyLight.shadow.normalBias = .012;
  keyLight.shadow.bias = -.0004;
  keyLight.shadow.radius = 3.6;
  const rim = new T.DirectionalLight(0x72cdf2,1.22);
  rim.position.set(1.6,2.5,-3.8);
  const fill = new T.HemisphereLight(0xf3e2d3,0x312719,.26);
  const pool = new T.PointLight(0xff9437,1.52,2.6,2);
  pool.position.set(0,-.74,.18);
  scene.add(keyLight,rim,fill,pool);
  const focus = new T.Vector3();
  const pointer = new T.Vector2();
  const ray = new T.Raycaster();
  const canvas = renderer.domElement;
  const interfaceLayer = document.createElement('section');
  interfaceLayer.className = 'lamp-ui';
  interfaceLayer.innerHTML = `<div class="light-panel">
    <div class="eyebrow">Office of Returns &nbsp; / &nbsp; 09&thinsp;117</div>
    <h2>Oda Venn</h2>
    <div class="inspect-info" aria-live="polite"><h3></h3><p></p></div>
    <div class="lamp-options">
      <button class="answer" data-choice="listen" aria-keyshortcuts="1"><span class="number"><span>1</span></span>
      <span class="option"><strong>Break the seal</strong><small>Listen to Oda now.</small></span>${icon('chevron')}</button>
      <button class="answer" data-choice="keep" aria-keyshortcuts="2"><span class="number"><span>2</span></span>
      <span class="option"><strong>Keep it intact</strong><small>Wait for Teo.</small></span>${icon('chevron')}</button>
    </div>
  </div>
  <div class="lamp-inspect">
    <div class="detail-controls">${views.map((v,i)=>`<button data-inspect="${i}" aria-pressed="${!i}">${['Whole','Plate','Seal'][i]}</button>`).join('')}</div>
    <span><span>Drag or ← → to rotate</span><span>↑ ↓ to inspect</span><span>Scroll to zoom</span></span>
  </div>`;
  container.append(interfaceLayer);
  const choices = interfaceLayer.querySelectorAll('[data-choice]');
  const detail = interfaceLayer.querySelectorAll('[data-inspect]');
  const events = new AbortController();
  const listen = (el,name,fn) => el.addEventListener(name,fn,{signal:events.signal});
  let paused = false, dragging = null, turn = -.19, angle = -.19, velocity = 0, targetY = 0, tilt = .32;
  let zoom = 1, nextZoom = 1, view = 0, lastTick = 0, spinX = 0;
  let starting = true, release = 0, broken = false;
  function select(i, play = true) {
    if (paused) return;
    view = i;
    interfaceLayer.querySelector('h3').textContent = views[i].label;
    interfaceLayer.querySelector('.inspect-info p').textContent = views[i].text;
    detail.forEach((button,j)=>button.setAttribute('aria-pressed',String(j===i)));
    turn = [0,0,-.49][i] + Math.round(angle/(Math.PI*2)) * Math.PI*2;
    velocity = 0;
    targetY = i === 1 ? -.93 : i === 2 ? -.19 : 0;
    nextZoom = [1,2.46,2.18][i];
    tilt = i === 1 ? .38 : .26;
    if (play) sound.cue('rotate');
  }
  function act(id) {
    if (paused || broken) return;
    if (id === 'listen' && motion) {
      select(2,false);
      broken = true;
      sound.cue('brass');
      interfaceLayer.classList.add('opening');
      return;
    }
    onChoice(id);
  }
  select(0,false);
  detail.forEach((button,i) => listen(button,'click',()=>select(i)));
  choices.forEach(button => listen(button,'click',()=>act(button.getAttribute('data-choice'))));
  const ndc = event => {
    const rect = canvas.getBoundingClientRect();
    pointer.set(((event.clientX-rect.left)/rect.width)*2-1, 1-((event.clientY-rect.top)/rect.height)*2);
  };
  listen(canvas,'pointerdown',event => {
    if (paused || broken) return;
    event.preventDefault();
    canvas.setPointerCapture(event.pointerId);
    dragging = {x:event.clientX, y:event.clientY, distance:0};
    spinX = 0;
    velocity = 0;
    canvas.style.cursor='grabbing';
  });
  listen(canvas,'pointermove',event => {
    if (paused || broken) return;
    ndc(event);
    if (!dragging) return;
    const dx = event.clientX-dragging.x, dy = event.clientY-dragging.y;
    dragging.x = event.clientX;
    dragging.y = event.clientY;
    dragging.distance += Math.abs(dx)+Math.abs(dy);
    turn += dx*.012;
    velocity = clamp(dx*.18,-2.8,2.8);
    tilt = clamp(tilt+dy*.009,-.04,1.9);
    if (Math.abs(turn-lastTick) > 1.15) { sound.cue('rotate'); lastTick = turn; }
  });
  listen(canvas,'pointerup',event => {
    canvas.style.cursor='grab';
    const moved = dragging?.distance;
    dragging = null;
    if (paused || broken || moved === undefined || moved > 5) return;
    ndc(event);
    ray.setFromCamera(pointer,camera);
    const chosenSeal = ray.intersectObject(seal,true);
    const picked = ray.intersectObject(group,true);
    if (chosenSeal.length) select(view === 2 ? 0 : 2);
    else if (picked.length && picked[0].point.y < -.82) select(view === 1 ? 0 : 1);
    else select(view ? 0 : 2);
  });
  listen(canvas,'pointercancel',()=>{dragging=null;canvas.style.cursor='grab';});
  listen(canvas,'wheel',event => {
    event.preventDefault();
    if (!paused && !broken) nextZoom=clamp(nextZoom*Math.exp(-event.deltaY*.0017),.9,2.75);
  });
  function key(event) {
    if (paused || broken) return;
    const k = event.key;
    if (k === '1' || k === '2') act(k === '1' ? 'listen' : 'keep');
    else if (k === 'ArrowLeft' || k === 'ArrowRight') turn += k === 'ArrowLeft' ? -.38 : .38;
    else if (k === 'ArrowUp' || k === 'ArrowDown') select((view + (k === 'ArrowUp' ? 1 : 2))%3);
    else return;
    event.preventDefault();
  }
  function update(time, dt) {
    const k = starting || !motion ? 1 : 1 - Math.exp(-dt*9);
    starting = false;
    if (!dragging) { turn += velocity * dt; velocity *= Math.exp(-6*dt); }
    zoom = lerp(zoom,nextZoom,k);
    angle = lerp(angle,turn,dragging?.distance ? .77 : k);
    spinX = lerp(spinX,clamp(pointer.x,-1,1)*.22,k*.5);
    group.rotation.y = angle;
    const sway = motion ? Math.sin(time*.56)*.022 : 0;
    const portrait = camera.aspect < 1.14;
    const fov = portrait ? 42 : 32;
    camera.fov = fov;
    const distance = (portrait ? 2.39 : 1.64)/Math.tan(fov*Math.PI/360)/zoom;
    const centerY = targetY - (portrait ? .88 / zoom : .12 / zoom);
    focus.y = lerp(focus.y,centerY,k);
    const x = motion ? spinX + sway : 0;
    camera.position.set(x,lerp(camera.position.y,targetY+tilt+sway,k),distance+.1);
    focus.x = portrait ? 0 : -Math.min(1.45,camera.aspect*.483)/zoom;
    focus.z = .13;
    camera.lookAt(focus);
    camera.updateProjectionMatrix();
    if (broken) {
      release += dt;
      const t = clamp((release-.38)*3.6,0,1);
      seal.rotation.x = -.88*t;
      seal.position.y = -.165-.71*t*t;
      seal.position.z = .43 + .14*t;
      if (release > .77) { onChoice('listen'); return; }
    }
    model.update(motion ? time : 0);
    cabin.update(motion ? time : 0);
  }
  return {
    update,key,
    setPaused(value) {paused=value;dragging=null;},
    dispose() {
      events.abort();
      interfaceLayer.remove();
      keyLight.shadow.dispose();
      model.dispose(); cabin.dispose();
    },
  };
}
