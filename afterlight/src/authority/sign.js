import * as T from 'three';
import { icon } from '../ui.js';
import { Signature } from './hand.js';
import { createDesk } from './desk.js';
import { createPen } from './pen.js';
import { createTag, nibPosition } from './tag.js';
import { createAuthorityKey } from './key.js';

const {damp,lerp} = T.MathUtils;
const near = (a,b,t) => a+(b-a)*t*t*(3-2*t);

export function createSigning(scene,options) {
  const {container,camera,renderer,sound,motion,onChoice}=options;
  const surface=renderer.domElement;
  const aborter=new AbortController();
  const on=(target,event,handle)=>target.addEventListener(event,handle,{signal:aborter.signal});
  const hand=new Signature();
  const paper=new T.Group();
  scene.add(paper);
  const desk=createDesk(scene,options);
  const key=createAuthorityKey(paper,options);
  const card=createTag(paper);
  const pen=createPen(scene,options);
  const ui=document.createElement('section');
  ui.className='authority-ui';
  ui.setAttribute('aria-label','The authority key');
  ui.innerHTML=`<div class="auth-survey">
    <div class="eyebrow">Office of Works &nbsp; / &nbsp; 04</div>
    <h2>Whose name<br> goes on the order?</h2>
    <div class="auth-choices">
      <button data-choice="sign" class="answer" aria-keyshortcuts="1">
        <span class="number"><span>1</span></span><span class="option"><strong>Pick up the pen</strong><small>Read the tag before you sign.</small></span>${icon('chevron')}</button>
      <button data-choice="refuse" class="answer" aria-keyshortcuts="2">
        <span class="number"><span>2</span></span><span class="option"><strong>Leave the key</strong><small>Works will answer for tonight.</small></span>${icon('chevron')}</button>
    </div></div>
    <div class="auth-toolbar">
      <button class="text-link" data-put-back>${icon('back')} Put it back</button>
      <div aria-live="polite" class="auth-hint" tabindex="-1"></div>
      <button data-write class="action">Write my name ${icon('chevron')}</button>
      <button data-take-key class="action">Take the key ${icon('arrow')}</button>
    </div>`;
  container.append(ui);
  const toolbar=ui.querySelector('.auth-toolbar');
  const message=/** @type {HTMLElement} */ (toolbar.querySelector('.auth-hint'));
  const get=selector=>/** @type {HTMLButtonElement} */ (ui.querySelector(selector));
  const take=get('[data-take-key]'), back=get('[data-put-back]'), write=get('[data-write]');
  const accept=get('[data-choice=sign]'), refuse=get('[data-choice=refuse]');
  const ray=new T.Raycaster(), mouse=new T.Vector2();
  let paused=false, disposed=false, drag=null, close=0, pressed=0, amount=0, final='';
  let x=0, y=0, prevInk=0, leave=0, focusAfter=false;
  function mode() {
    if (ui.dataset.mode===hand.mode) return;
    ui.dataset.mode=hand.mode;
    if (hand.mode==='signed') {
      message.textContent=options.state.flags.archive==='receipt'
        ? 'Venn first. This time it’s your hand.'
        : 'Every order will bear your name.';
      sound.cue('select');
      if (focusAfter) take.focus({preventScroll:true});
    } else if (hand.mode==='writing') {
      message.innerHTML='Drag along the line or hold <kbd>Space</kbd> to sign.';
      // The hidden pickup button can still receive Space until the next frame.
      message.focus({preventScroll:true});
    }
  }
  function pickUp(focus=false) {
    if(paused || final || hand.mode!=='survey') return;
    hand.pickUp(); mode(); sound.cue('brass');
    focusAfter=focus;
  }
  function putBack(focus=false) {
    if(paused || final || hand.mode==='survey') return;
    hand.putBack();
    prevInk=0;
    drag=null;
    mode();
    sound.cue('close');
    if(focus) accept.focus({preventScroll:true});
  }
  function finish(which) {
    if (paused || disposed || final) return;
    if (which==='sign' ? hand.mode!=='signed' : hand.mode!=='survey') return;
    final=which;
    ui.classList.add('leaving');
    sound.cue(which==='sign' ? 'brass' : 'close');
    if(!motion) onChoice(which);
  }
  on(accept,'click',e=>pickUp(!e.detail));
  on(refuse,'click',()=>finish('refuse'));
  on(back,'click',e=>putBack(!e.detail));
  on(write,'click',e=>{focusAfter=!e.detail; hand.assist();});
  on(take,'click',()=>finish('sign'));

  function project(event) {
    const bounds=surface.getBoundingClientRect();
    mouse.set((event.clientX-bounds.x)*2/bounds.width-1,1-(event.clientY-bounds.y)*2/bounds.height);
    ray.setFromCamera(mouse,camera);
    return ray.intersectObject(card.tag,false)[0]?.point;
  }
  on(surface,'pointerdown',e=>{
    if (paused || final || e.button || drag!==null) return;
    const p=project(e);
    if(hand.mode==='survey') {
      if(p || ray.intersectObject(pen.model,true).length || ray.intersectObject(paper,true).length) pickUp();
      return;
    }
    if(hand.mode!=='writing' || !p || p.z<.02) return;
    drag={start:e.clientX, at:hand.progress, id:e.pointerId};
    surface.setPointerCapture(e.pointerId);
    surface.style.cursor='grabbing';
  });
  on(surface,'pointermove',e=>{
    if (paused || final) return;
    const p=project(e);
    if(drag?.id===e.pointerId) {
      const travel=(e.clientX-drag.start)/Math.max(1,Math.min(surface.clientWidth*.39,surface.clientHeight*.68));
      hand.drag(drag.at+travel);
    } else surface.style.cursor=p ? (hand.mode==='survey'?'pointer':'crosshair') : 'default';
  });
  for(const event of ['lostpointercapture','pointercancel','pointerup']) on(surface,event,()=>{drag=null;});
  on(window,'keyup',e=>{ if(e.code==='Space') hand.hold(false); });
  on(window,'blur',()=>{ drag=null; hand.hold(false); });
  function keyboard(event) {
    if (paused || final || event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.target instanceof Element && event.target.closest('#hud')) return;
    if (event.key==='1' && hand.mode==='survey') pickUp(true);
    else if (event.key==='2' && hand.mode==='survey') finish('refuse');
    else if (event.key==='Backspace' && hand.mode!=='survey') putBack(true);
    else if (event.code==='Space' && hand.mode==='writing' && !event.target.closest('button')) {
      focusAfter=true; hand.hold(true);
    } else if (event.key==='Enter' && !event.target.closest('button')) {
      if (hand.mode==='survey') pickUp(true);
      else if (hand.mode==='writing') { focusAfter=true; hand.assist(); }
      else finish('sign');
    } else return;
    event.preventDefault();
  }
  function update(t,dt) {
    if (disposed || paused) return;
    desk.update(t);
    if(final) {
      leave=Math.min(1,leave+dt/.48);
      const n=near(0,1,leave);
      paper.position.z=n*(final==='sign' ? 2.35 : -1.82);
      paper.position.x=-n*.51;
      paper.position.y=final==='sign' ? n*.36 : .7*Math.min(1,n*1.58);
      paper.rotation.y=-n*.13;
      if(leave===1) { onChoice(final); return; }
    }
    key.update(t,dt);
    card.update();
    const zoom=hand.mode==='survey'?0:1;
    close=motion ? damp(close,zoom,6.2,dt) : zoom;
    const writing=hand.mode==='writing'?1:0;
    pressed=motion ? damp(pressed,writing,10,dt) : writing;
    if (close>.71) hand.update(dt);
    mode();
    ui.dataset.progress=String(hand.progress);
    if(amount!==hand.progress) {
      amount=hand.progress;
      card.write(amount);
      if(amount>prevInk+.066) { sound.cue('ink'); prevInk=amount; }
    }
    const tip=nibPosition(amount);
    const {model,shadow}=pen;
    model.position.set(lerp(.05,tip.x,pressed),lerp(.084,tip.y+.002,pressed)+.37*Math.sin(pressed*Math.PI),lerp(1.51,tip.z,pressed));
    model.rotation.order='YXZ';
    model.rotation.y=lerp(.065,-.41,pressed);
    model.rotation.z=lerp(0,.79,pressed);
    shadow.position.set(model.position.x,pressed*.04,model.position.z);
    shadow.rotation.y=model.rotation.y;
    shadow.scale.x=1-pressed*.38;
    const nearView=camera.aspect<1.15;
    const aiming=motion && !drag && !zoom;
    x=damp(x,aiming?mouse.x*.17:0,4.8,dt);
    y=damp(y,aiming?mouse.y*.11:0,4.8,dt);
    const widthFactor=Math.max(1,(nearView?1.29:1.57)/camera.aspect);
    const fov=lerp(39,35,close);
    if(camera.fov!==fov) { camera.fov=fov; camera.updateProjectionMatrix(); }
    const cx=lerp(nearView ? .2 : -.83,1.28,close);
    camera.position.set(lerp(-.22,1.52,close)+x,
      lerp(5.67,3.85,close)*widthFactor+y,lerp(3.37,1.32,close)*widthFactor);
    camera.lookAt(cx,0,lerp(nearView?1.06:.1,.18,close));
  }
  mode();
  return {
    update, key:keyboard,
    setPaused(value) { paused=value; drag=null; hand.pause(value); },
    dispose() {
      if (disposed) return;
      disposed=true;
      aborter.abort();
      ui.remove();
      card.dispose(); key.dispose(); pen.dispose(); desk.dispose();
      paper.removeFromParent();
    },
  };
}
