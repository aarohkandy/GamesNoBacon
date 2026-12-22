// Standalone inspection camera. Not part of the app entry points or production bundle.
import { createRenderer } from '../tactical/client/render.js'
import { activateMap, mapId } from '../tactical/shared/arena.js'
import { createGame } from '../tactical/shared/game.js'
import { eyeHeight } from '../tactical/shared/physics.js'

const quality=new URLSearchParams(location.search).get('quality')||'medium'
const renderer=createRenderer(document.getElementById('scene'),quality)
const game=createGame({map:mapId})
const player=game.players[0]
const look={x:0,y:0}
let time=0
window.inspectView=({eye,target,seconds,powered,remaining})=>{
  Object.assign(game.power,{active:!!powered,used:!!powered,remaining:powered?17:0})
  game.phase=remaining===undefined?'live':'buy'
  game.remaining=remaining??94
  activateMap(mapId,game.power)
  const [x,y,z]=eye
  const [dx,dy,dz]=target.map((v,i)=>v-eye[i])
  Object.assign(player,{x,y:y-eyeHeight(player),z,
    yaw:Math.atan2(-dx,-dz),pitch:Math.atan2(dy,Math.hypot(dx,dz))})
  if(seconds>time){renderer.draw(game,player,seconds-time,look);time=seconds}
  return renderer.stats()
}
// Lighting proofs: freeze the loop, then step by hand through a burst.
let held=false
window.stand=spots=>game.players.forEach((p,i)=>{
  if(!i)return
  const s=spots[i-1]
  p.hidden=!s
  if(s)Object.assign(p,{x:s[0],y:0,z:s[1],yaw:s[2]||0,alive:true})
})
window.burst=()=>{held=true;renderer.world.flash.fire({},true)}
window.hold=value=>{held=value}
window.step=(frames,dt=1/60)=>new Promise(done=>requestAnimationFrame(()=>{
  for(let i=0;i<frames;i++){renderer.draw(game,player,dt,look);time+=dt}
  requestAnimationFrame(()=>done(true))
}))
window.timeFrames=count=>new Promise(done=>{
  const gaps=[]
  let last
  const sample=now=>{
    if(last!==undefined)gaps.push(now-last)
    last=now
    if(gaps.length<count)return requestAnimationFrame(sample)
    gaps.sort((a,b)=>a-b)
    done({median:gaps[count>>1],p95:gaps[Math.floor(count*.95)],max:gaps[count-1],...renderer.stats()})
  }
  requestAnimationFrame(sample)
})
function tick(){
  if(!held){renderer.draw(game,player,1/60,look);time+=1/60}
  requestAnimationFrame(tick)
}
tick()
