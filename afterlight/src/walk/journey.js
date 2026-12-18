import { routeFor } from './routes.js';

const sets = {
  quince:()=>import('./quince.js'),
  quays:()=>import('./quays.js'),
  works:()=>import('./works.js'),
  interiors:()=>import('./interiors.js'),
};

// Keep a single camera and live floor across lines and decisions. Close
// its WebGL context before handing control to a dedicated instrument.
export function createJourney({stage,surface,screen,advance,fallback}) {
  const layer=document.createElement('div');
  layer.style.cssText='position:absolute;inset:0;background:#07161a';
  const pin=document.createElement('button');
  pin.className='key-guide';
  pin.type='button';
  pin.dataset.walk='approach';
  pin.style.cssText='position:absolute;pointer-events:auto;transform:translate(-50%,-50%);min-height:42px;white-space:nowrap;letter-spacing:.1em;gap:9px;padding:6px 13px;color:#ffe1a8;text-shadow:0 2px 4px #000;background:radial-gradient(ellipse,#061216b8 0%,#06121680 42%,transparent 73%)';
  const guide=document.createElement('span');
  guide.className='key-guide';
  guide.style.cssText='position:absolute;bottom:3.9vh;left:var(--pad);font-size:clamp(9px,.8vw,14px);text-shadow:0 1px 5px black;letter-spacing:.09em;color:#fff4dbcc;pointer-events:none';
  pin.addEventListener('click',advance);
  let key='', world, live, current, paused=false, version=0, pending=false, inspected='';
  let last, disabled=false, prior='';
  const use=()=>{if(!paused&&current?.view==='line') advance();};
  function clear() {
    version++;
    if(live)last={room:current.route.room,position:live.position};
    world?.destroy();
    world=live=current=null;
    key='';
    pending=false;
    layer.remove();
    pin.remove();
    guide.remove();
    surface.style.pointerEvents='';
  }
  function note({distance,stop,queued,cinematic,x,y,behind,position}) {
    const close=distance<=.85;
    const view=close?'near':queued?'approach':'walk';
    if (layer.dataset.phase!==view) layer.dataset.phase=view;
    if (layer.dataset.stop!==stop.label) layer.dataset.stop=stop.label;
    const coord=position.x.toFixed(1)+','+position.z.toFixed(1);
    if(layer.dataset.position!==coord) layer.dataset.position=coord;
    const hide=close||cinematic;
    if (pin.hidden!==hide) pin.hidden=hide;
    const mobile=innerWidth<680;
    const hint=mobile?'Drag to look · Tap to walk':matchMedia('(pointer: coarse)').matches
      ? 'Left to walk · Right to look' : 'WASD  Move   ·   Drag  Look   ·   E  Use';
    if(guide.textContent!==hint)guide.textContent=hint;
    const next=screen.querySelector('.dialogue .next');
    const text=queued?'Walking':close?'Continue':'Approach';
    if(next?.dataset.walk!==text && next) {
      if(!next.dataset.original)next.dataset.original=next.innerHTML;
      next.dataset.walk=text;
      next.innerHTML=close?next.dataset.original:text+' &nbsp; ›';
    }
    if (hide) return;
    if(behind)x=x>0?-2:2;
    const px=Math.round(Math.max(mobile?31:14,Math.min(mobile?69:86,(1+x)*50))*5)/5;
    const py=Math.round(Math.max(24,Math.min(65,(1-y)*50))*5)/5;
    const label=(x<-.8?'‹  ':'')+stop.label+'  ·  '+Math.ceil(distance)+' m'+(x>.8?'  ›':'');
    if(prior!==label){pin.textContent=prior=label;}
    if(pin.style.left!==px+'%')pin.style.left=px+'%';
    if(pin.style.top!==py+'%')pin.style.top=py+'%';
  }
  function compose() {
    const walking=current.view==='line';
    surface.style.pointerEvents=walking?'none':'';
    if(walking) {
      const button=screen.querySelector('.dialogue');
      Object.assign(button.style,{pointerEvents:'auto',inset:'auto 0 0',height:'26vh'});
      const caption=button.querySelector('.subtitle');
      caption.style.bottom=innerWidth<680?'11vh':'9.25vh';
      surface.insertBefore(guide,screen);
      surface.insertBefore(pin,screen);
      guide.hidden=innerWidth<600 && innerHeight<530;
      pin.hidden=true;
    }else{
      pin.remove();
      guide.remove();
    }
  }
  function show(info) {
    if(disabled) return false;
    const route=routeFor(info.node);
    const id=[route.room,info.motion,info.quality].join('/');
    if(key!==id)clear();
    current={...info,route,side:screen.dataset.side};
    compose();
    pending=false;
    inspected='';
    if(key===id) {
      live?.show(current);
      return true;
    }
    key=id;
    const token=version;
    const valid=()=>version===token;
    stage.insertBefore(layer,document.getElementById('shade'));
    const fail=error=>{
      if(!valid())return;
      const resume=pending;
      disabled=true;
      clear();
      fallback(error);
      if (resume)queueMicrotask(advance);
    };
    Promise.all([import('../immersive.js'),import('./scene.js'),sets[route.area](),import('../passage/people.js')])
      .then(([{mountWorld},{makeWalk},{build},{createPerson}])=>{
        if(!valid())return;
        const position=last?.room===route.room?last.position:null;
        const opts={kind:'walk',quality:info.quality==='high'?'high':'low',motion:info.motion,room:route.room,screen,
          initial:current,makePerson:createPerson,build,onUse:use,notify:note,position,onError:fail};
        world=mountWorld(layer,(scene,params)=>(live=makeWalk(scene,params)),opts);
        world.setPaused(paused);
        live.inspect(inspected);
        if(pending&&!paused) {
          pending=false;
          if(!live.approach())queueMicrotask(use);
        }
      }).catch(fail);
    return true;
  }
  return {
    show,clear,
    get active(){return Boolean(key);},
    reset(){clear();last=null;disabled=false;},
    approach(){
      if(current?.view!=='line')return false;
      if(!live){pending=true;return true;}
      return live.approach();
    },
    inspect(id) {
      inspected=id.replace('inspect-','');
      live?.inspect(inspected);
    },
    setPaused(value) {
      paused=value;
      world?.setPaused(value);
      if(!paused && live && pending) {
        pending=false;
        if(!live.approach())queueMicrotask(use);
      }
    },
  };
}
