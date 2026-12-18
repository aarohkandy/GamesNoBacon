import { LocalCamera } from '../camera'
import type { DeliveredFrame } from '../camera-timing'
import { BodyTracker, LEASE } from './tracker'
import { Gait } from './gait'
import { sample, demos } from './sample'
import { trace } from './mirror'
import { createWorld, type View } from './world'
import type { Travel } from './types'

const el=<T extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id) as T
const video=el<HTMLVideoElement>('video'),traceCanvas=el<HTMLCanvasElement>('trace')
const picker=el<HTMLSelectElement>('motion'),guide=el<HTMLDialogElement>('guide')
const station=el<HTMLSelectElement>('station')
const notice=el('notice'),meter=notice.querySelector('meter')!
const tracker=new BodyTracker(),gait=new Gait()
const camera=new LocalCamera(video,receive,failed,true)
const world=createWorld(el<HTMLCanvasElement>('world'),()=>select('orbit'))
const none:Travel={speed:0,steps:0,side:0,planted:true,cadence:0}
let travel=none,mode:'demo'|'starting'|'camera'='demo',view:View='follow'
let pose=sample(0,0).pose,side=0,last=-Infinity,active=true,ready=false,visible=0
let generation=0,elapsed=0,rate=0,latency=0,stale=false
let details:ReturnType<typeof world.render>|undefined
let demoKind=0

function message(heading='',detail='',progress=0){
  notice.hidden=!heading
  text(notice.querySelector('strong')!,heading)
  text(notice.querySelector('small')!,detail)
  meter.hidden=!progress
  meter.value=progress
}
function text(node:HTMLElement,s:string){if(node.textContent!==s)node.textContent=s}
function select(next:View){
  view=next
  world.choose(view)
  document.querySelectorAll<HTMLButtonElement>('[data-view]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.view===view)))
}
function reset(){
  gait.reset()
  tracker.reset()
  world.reset(mode==='demo'?picker.selectedIndex:Number(station.value))
  side=elapsed=rate=latency=visible=0
  last=-Infinity
  travel=none
  stale=ready=false
  active=mode==='demo'
  trace(traceCanvas)
  if(active){
    demoKind=picker.selectedIndex
    pose=sample(demoKind,0).pose
    gait.update(sample(0,0).pose.joints,0)
    message()
  }else message('Stand where you can see both shoes.','Face the screen with your feet planted.')
}

function receive(frame:DeliveredFrame){
  if(mode!=='camera')return
  const body=tracker.update(frame)
  const gap=frame.capturedAt-last
  if(gap>0 && gap<500)rate=rate ? .88*rate+.12*1000/gap : 1000/gap
  latency=frame.time-frame.capturedAt
  last=frame.capturedAt
  stale=false
  trace(traceCanvas,frame)
  active=!!body
  ready=!!body?.calibrated
  visible=body?.visible??0
  if(body){
    pose=body.pose
    if(ready)side=body.lateral
  }
  if(body&&!ready)gait.reset()
  travel=gait.update(ready&&body?.legs?pose.joints:[],frame.capturedAt)
  message(tracker.hint,ready?'':body?'Keep both feet on the floor.':'Fit your whole body inside the mirror. Video stays on this device.',ready?0:tracker.progress)
}
function stop(){
  generation++
  camera.stop()
  mode='demo'
  el('camera').setAttribute('aria-pressed','false')
  text(el('camera').querySelector('span')!,'Start camera')
  el('sample').hidden=false
  el('feed').hidden=true
  reset()
}
function failed(reason:string){
  stop()
  message('Camera unavailable',reason)
}
async function start(){
  if(mode!=='demo'){stop();return}
  const id=++generation
  station.value=String([3,4].includes(picker.selectedIndex)?picker.selectedIndex:-1)
  mode='starting'
  reset()
  el('sample').hidden=true
  el('camera').setAttribute('aria-pressed','true')
  text(el('camera').querySelector('span')!,'Cancel')
  message('Allow camera access','Step back until your head and feet fit. Video stays on this device.')
  try{
    await camera.start()
    if(id!==generation)return
    mode='camera'
    el('feed').hidden=false
    text(el('camera').querySelector('span')!,'Stop camera')
    message('Stand tall with both shoes in view.','Hold still for a moment.')
  }catch(error){
    if(id===generation)failed(error instanceof Error?error.message:'Please try again.')
  }
}

function update(dt:number){
  if(mode==='demo'){
    elapsed+=dt
    const data=sample(demoKind,elapsed)
    pose=data.pose
    side=data.lateral
    travel=gait.update(pose.joints,elapsed*1000)
    if(details && details.z< -10.8 && travel.speed>0)reset()
  }else if(mode==='camera'&&!stale&&last!==-Infinity&&performance.now()-last>LEASE){
    travel=gait.update([],last+LEASE)
    trace(traceCanvas)
    ready=active=false
    stale=true
    visible=rate=0
    message('Waiting for a fresh frame.','Movement has stopped.')
  }
  if(active&&(ready||mode==='demo'))world.simulate(dt,pose,travel.speed,side)
}
function draw(){
  details=world.render(pose,active,ready||mode==='demo')
  text(el('speed'),travel.speed.toFixed(1))
  text(el('steps'),String(travel.steps))
  text(el('angle'),active?Math.round(details.lean)+'°':'··')
  if(mode==='camera'){
    text(el('seen'),visible+'/33 body · '+(active?pose.left.length+pose.right.length:0)+'/42 hand')
    text(el('rate'),stale?'Paused':Math.round(rate)+' Hz · '+Math.round(latency)+' ms')
    text(el('grip'),ready?details.status:active?'Centering':'Paused')
  }
}
function help(){
  if(guide.open)guide.close()
  else guide.showModal()
}
async function fullscreen(){
  try{
    if(document.fullscreenElement)await document.exitFullscreen()
    else await document.documentElement.requestFullscreen()
  }catch{message('Fullscreen unavailable','Use the window controls to expand the view.')}
}
document.querySelectorAll<HTMLButtonElement>('[data-view]').forEach(b=>b.onclick=()=>select(b.dataset.view as View))
picker.onchange=reset
station.onchange=()=>{
  world.reset(Number(station.value))
  station.blur()
}
el('camera').onclick=start
el('help').onclick=help
guide.querySelector('button')!.onclick=help
el('expand').onclick=fullscreen
if(!document.fullscreenEnabled)el('expand').hidden=true
el('reset').onclick=reset
window.addEventListener('pagehide',stop)
window.addEventListener('keydown',event=>{
  if(event.repeat||event.altKey||event.ctrlKey||event.metaKey||event.target===picker||event.target===station)return
  const key=event.key.toLowerCase()
  if(key==='h')help()
  if(guide.open)return
  if(key==='f')void fullscreen()
  if(key==='r')reset()
  if(['1','2','3'].includes(key))select((['follow','eyes','orbit'] as const)[Number(key)-1])
})
Object.assign(window,{
  render_game_to_text:()=>JSON.stringify({mode,view,active,ready,motion:mode==='demo'?demos[demoKind]:undefined,
    axes:'+X right, +Y up, -Z ahead in metres',visible,rate,latency,stale,...travel,...details,
    hint:notice.hidden?'':notice.innerText}),
  advanceTime:(ms:number)=>{
    const n=Math.max(1,Math.round(ms/(1000/60)))
    for(let i=0;i<n;i++)update(ms/1000/n)
    draw()
  }
})
reset()
let then=performance.now()
function animate(now:number){
  const dt=Math.min(.075,(now-then)/1000)
  if(dt>0 && !document.hidden){
    then=now
    if(!guide.open||mode==='camera')update(dt)
    draw()
  }else if(document.hidden)then=now
  requestAnimationFrame(animate)
}
requestAnimationFrame(animate)
