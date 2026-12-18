import { firstShot, practiceCoach } from './first-shot.js'
import { spawns } from '../shared/arena.js'
import { eyeHeight, movePlayer } from '../shared/physics.js'

const clamp=(x,a,b)=>Math.min(b,Math.max(a,x))
const node=id=>document.getElementById(id)
const setText=(id,text)=>{const el=node(id);if(el.textContent!==text)el.textContent=text}

// Ray / sphere test matches the actual view, including a seated crouch and raised platform.
export function aimAt(player,targets){
  const {x,y,z,yaw,pitch}=player
  const ax=-Math.sin(yaw)*Math.cos(pitch),ay=Math.sin(pitch),az=-Math.cos(yaw)*Math.cos(pitch)
  const eye=y+eyeHeight(player)
  let distance=9,index=-1
  for(const [i,target] of targets.entries()){
    if(!(target.radius>0))continue
    const dx=target.x-x,dy=target.y-eye,dz=target.z-z
    const along=ax*dx+ay*dy+az*dz
    if(along<=0 || along>distance)continue
    if(dx*dx+dy*dy+dz*dz-along*along<=target.radius**2){distance=along;index=i}
  }
  return {index,x,y:eye,z,tx:x+ax*distance,ty:eye+ay*distance,tz:z+az*distance}
}

export function createRangeSession(origin){
  const player={
    id:-77,x:origin.x,y:0,z:origin.z,yaw:0,pitch:0,vx:0,vy:0,vz:0,grounded:true,
    alive:true,gun:'pulse',ammo:14,team:'a',reload:0,interact:0,lastShot:-100,aim:false,crouch:false,
  }
  const game={time:0,round:0,phase:'practice',players:[player]}
  let trigger=false,hold=0,neutral=0,hits=0,moved=false
  let streak=0, best=0, level=0
  function hit(){
    hits++
    best=Math.max(best,++streak)
    if(hits>=2)level=Math.min(1,level+.25)
  }
  function miss(){
    streak=0
    level=Math.max(0,level-.25)
  }
  function step(dt,input,steer,ready){
    if(!ready){
      player.vx=player.vz=0
      trigger=true
      hold=neutral=0
      player.aim=false
      return {fire:false,deploy:false,progress:0}
    }
    game.time+=dt
    player.aim=input.aim
    movePlayer(player,{...input,yaw:clamp(player.yaw+steer.yaw,-.79,.79),pitch:clamp(player.pitch+steer.pitch,-.45,.49)},dt)
    player.x=clamp(player.x,origin.x-1.42,origin.x+1.42)
    player.z=clamp(player.z,origin.z-1.26,origin.z+.8)
    if(Math.hypot(player.x-origin.x,player.z-origin.z)>.25)moved=true
    const fire=input.fire&&!trigger&&game.time-player.lastShot>.17
    trigger=!!input.fire
    if(fire)player.lastShot=game.time
    if(!input.interact){neutral+=dt;hold=0}
    else if(neutral>=.26)hold+=Math.min(.08,dt)
    return {fire,deploy:hold>=1.25,progress:Math.min(1,hold/1.25)}
  }
  return {game,player,step,hit,miss,get hits(){return hits},get moved(){return moved},
    get streak(){return streak},get best(){return best},get level(){return level}}
}

export function createPractice(motion,audio){
  let run,rig,renderer,done,coach
  const keys=new Set()
  const hud=node('range')
  function close(result){
    if(!run || (result && (motion.recovering||document.hidden||!document.hasFocus())))return
    rig.hide()
    keys.clear()
    hud.hidden=true
    run=undefined
    done(result)
  }
  node('range-start').addEventListener('click',()=>close(true))
  node('range-back').addEventListener('click',()=>close(false))
  window.addEventListener('keydown',e=>{
    if(!run||e.altKey||e.ctrlKey||e.metaKey)return
    if(e.code==='Escape'){e.preventDefault();close(false);return}
    if(motion.recovering)return
    if(e.code==='Enter'&&!(e.target instanceof HTMLButtonElement)){e.preventDefault();close(true);return}
    if(['KeyW','KeyA','KeyS','KeyD','KeyF','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code)){
      e.preventDefault()
      keys.add(e.code)
    }
  })
  window.addEventListener('keyup',e=>keys.delete(e.code))
  window.addEventListener('blur',()=>keys.clear())
  window.addEventListener('click',event=>{
    if(event.target instanceof Element&&event.target.closest('[data-motion="keyboard"]'))keys.clear()
  },true)
  function open(view){
    coach??=practiceCoach(node('range-dot'))
    renderer=view
    run=createRangeSession(spawns.a[0])
    rig=renderer.practice(run.player)
    node('menu').hidden=true
    hud.inert=false
    hud.hidden=false
    if(document.activeElement instanceof HTMLElement)document.activeElement.blur()
    return new Promise(resolve=>{done=resolve})
  }
  function frame(dt,steering){
    const {game,player}=run
    if(hud.inert!==motion.recovering)hud.inert=motion.recovering
    if(motion.recovering)keys.clear()
    const key=code=>Number(keys.has(code))
    const input=motion.apply({
      focus:true,forward:key('KeyW')-key('KeyS'),strafe:key('KeyD')-key('KeyA'),
      fire:!!key('KeyF'),aim:false,slot:0,jump:false,interact:false,crouch:false,walk:true,reload:false
    },true,player)
    const ready=!document.hidden && document.hasFocus() && (!motion.enabled || motion.controlsReady)
    const command=run.step(dt,input,{
      yaw:steering.yaw+dt*(key('ArrowLeft')-key('ArrowRight')),
      pitch:steering.pitch+dt*.8*(key('ArrowUp')-key('ArrowDown'))
    },ready)
    rig.update(game.time,ready?dt:0,run.level)
    const ray=aimAt(player,rig.targets())
    if(command.fire){
      const hit=ray.index>=0&&rig.hit(ray.index)
      renderer.shot({...ray,gun:player.gun,team:player.team,hit:hit?ray.index+1:null},true)
      audio.play('fire',{gun:player.gun,distance:0,pan:0})
      if(hit){
        run.hit()
        audio.play('hit')
        node('range-dot').animate([{transform:'scale(1.8)'},{transform:'scale(1)'}],{duration:240})
      }else run.miss()
    }
    const aimed=ray.index>=0&&ready
    const hands=motion.enabled?motion.hands:null
    coach(ready && !aimed && hands?.sighting && !hands.firing && run.hits<2,player,ray.y,rig.targets())
    node('range-dot').classList.toggle('aimed',aimed)
    node('range-progress').style.transform='scaleX('+command.progress+')'
    const score=run.hits+' '+(run.hits===1?'tag':'tags')
    setText('range-score',run.hits<2?score:score+' · Streak '+run.streak+' · Best '+run.best)
    setText('range-title',!document.hasFocus()?'Click here to resume practice.':!ready?'Rest your arms and face the camera.':
      !motion.enabled?'Arrow keys to aim. Press F to tag.':
      command.progress>0?'Hold to enter the match…':
      run.level>0?run.level===1?'Full speed. Keep your streak alive.':'Track the moving rings, or start the match.':
      run.hits>=2?'Find your rhythm. Tag either ring to speed up.':
      firstShot(motion.aimSide,hands,aimed))
    setText('range-move',!motion.enabled?'Move with WASD.':(input.forward || input.strafe)?(motion.torso?'Movement detected. Return to center to stop.':'Stand still and lower your '+motion.supportSide+' hand to stop.'):
      run.hits<2 && !hands?.sighting?'Keep facing forward. Aim inside the brackets in your mirror.':
      run.hits<2 && !aimed?'Small moves to aim. Reach past the brackets to turn.':
      motion.torso?'Lean forward to walk. Shift sideways to turn.':'Step in place or raise your '+motion.supportSide+' hand to walk.')
    setText('range-shortcut',motion.enabled?'Or hold '+motion.linkCommand:'Or press Enter')
    audio.update({phase:'menu'},dt)
    renderer.draw(game,player,dt,{x:-steering.yaw,y:steering.pitch},hands?{...hands,firing:command.fire}:null)
    if(command.deploy)close(true)
  }
  return {open,frame,cancel:()=>close(false),get active(){return !!run},get hits(){return run?.hits??0}}
}
