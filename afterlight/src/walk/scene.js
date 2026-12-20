import * as T from 'three';
import { createLens } from './lens.js';
import { createWalker } from './move.js';
import { frameBag, makeCast } from './camera.js';

export function makeWalk(scene, options) {
  const {camera,renderer,screen,build,makePerson,initial,onUse,notify,motion} = options;
  camera.far=440;
  const layout=build(scene,{...options,node:initial.node,state:initial.state});
  const canvas=renderer.domElement;
  const cast=makeCast(scene,camera,makePerson,options);
  let optical=options.quality==='high' && renderer.extensions?.has('EXT_color_buffer_float');
  if (optical) renderer.shadowMap.enabled=true;
  let lens;
  function rejectLens() {
    optical=false;
    lens?.dispose();
    lens=null;
  }
  const flood=initial.node.id==='recording' ? scene.getObjectByName('Flooded intake') : null;
  const wheel=flood && scene.getObjectByName('wheel rotor');
  if(flood) flood.position.y=-.09;
  const pointFor=s=>layout.stops[s.route.stop] || layout.stops[0];
  const origin=pointFor(initial);
  // A save inside a conversation resumes in place. Crossing back from a
  // physical instrument restores the position on its side of the room.
  const spawn=initial.line ? [origin.x,origin.z] : options.position || layout.spawn;
  const walker=createWalker({camera,canvas,layout:{...layout,spawn},motion,onUse});
  const events=new AbortController();
  let current, stop, paused=false, free=false, queued=false, item='', waiting=0;
  const marker=new T.Vector3();
  function interrupt() {
    if (paused || current.view!=='line') return;
    free=true;
    queued=false;
  }
  canvas.addEventListener('pointerdown',interrupt,{signal:events.signal});
  window.addEventListener('keydown',event=>{
    if (event.repeat || !event.defaultPrevented) return;
    if (['w','a','s','d','arrowleft','arrowright','arrowup','arrowdown'].includes(event.key.toLowerCase())) interrupt();
  },{signal:events.signal});
  function show(snapshot) {
    const changed=current?.node.id!==snapshot.node.id;
    current=snapshot;
    if (changed) layout.setNode?.(snapshot.node,snapshot.state);
    layout.setBeat?.(snapshot);
    stop=pointFor(snapshot);
    if (!stop) throw new Error('Missing walking destination for '+snapshot.node.id);
    queued=false;
    free=false;
    item='';
    if (changed) walker.occupant(snapshot.route.actor ? (stop.person || [stop.x+.72,stop.z-1.64]) : null);
    walker.target(stop,changed);
    walker.setPaused(paused || current.view!=='line');
    cast.stage(current,stop);
  }
  show(initial);
  function approach() {
    if (current.view!=='line' || walker.distance<=.85) return false;
    if (!queued) {
      queued=walker.walkTo(stop);
      waiting=0;
    }
    return queued;
  }
  function update(t,dt) {
    if (paused) return;
    if (camera.view?.enabled) camera.clearViewOffset();
    camera.fov=camera.aspect<1.08?74:63;
    camera.updateProjectionMatrix();
    const walking=current.view==='line';
    if (walking) walker.update(t,dt);
    const distance=walker.distance;
    const arrived=distance<=.85;
    const cinematic=!walking || (arrived&&!free&&!walker.moving);
    cast.shoot(dt,walker.position,cinematic);
    if(current.view==='satchel')frameBag(camera,layout,screen,item);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    if(flood) {
      // Oda's final ninety seconds. The intake submerges the same grating
      // the player can cross on the present-day South Sump route.
      const level=[-.09,-.09,-.03,.17,.34,.46][current.line] ?? .46;
      const turn=current.line>=3?-2.48:0;
      if(wheel)wheel.rotation.z=motion?T.MathUtils.damp(wheel.rotation.z,turn,2.8,dt):turn;
      flood.position.y=motion?T.MathUtils.damp(flood.position.y,level,1.6,dt):level;
    }
    layout.update?.(t,dt);
    if(!walking) return;
    marker.set(stop.x,1.15,stop.z).project(camera);
    notify({distance,stop,queued,cinematic,x:marker.x,y:marker.y,behind:marker.z>1,position:walker.position});
    if (queued) {
      waiting=walker.moving?0:waiting+dt;
      if ((arrived && !walker.moving) || waiting>1.6) {
        queued=false;
        queueMicrotask(onUse);
      }
    }
  }
  return {
    show,update,approach,
    rejectLens,
    render() {
      // Keep the same target and material shaders through every camera cut.
      // Walking uses the sharp pass, conversations add depth of field.
      if(optical) {
        try {
          lens??=createLens(renderer);
          lens.draw(scene,camera,cast.focus);
          return;
        } catch {
          // Incomplete depth targets still allow the normal scene draw.
          rejectLens();
        }
      }
      renderer.render(scene,camera);
    },
    inspect(value) { item=value; },
    get position() {const {x,z}=walker.position;return [x,z];},
    setPaused(value) {
      paused=value;
      walker.setPaused(value || current.view!=='line');
      if (!value && queued) queued=walker.walkTo(stop);
    },
    dispose() {
      events.abort();
      walker.dispose();
      lens?.dispose();
      cast.dispose();
      layout.dispose();
    },
  };
}
