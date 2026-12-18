import { traceShot } from '../shared/physics.js'

// In solo matches a high wave in live play changes the local perspective.
// Buy-phase greetings still travel to the host. No view preference or pose
// needs to accompany the input packet.
export function canSwitch(game,player,ready){
  return !!ready && game?.mode==='solo' && game.phase==='live' &&
    !!player?.alive && !player.waiting
}

// Shoulder parallax matters at short distances. Project the centre of the
// existing, unmodified shot ray. This never feeds coordinates back to input.
export function sightPoint(view,players,project){
  const {x,y,z}=traceShot(view,players.filter(p=>!p.hidden && !p.waiting && p.id!==view.id))
  const point=project(x,y,z)
  if(!(point.z>=-1 && point.z<=1 && Math.abs(point.x)<1 && Math.abs(point.y)<1))return null
  return {x:(point.x+1)*50,y:(1-point.y)*50}
}

export function createSoloView(crosshair,hitmark){
  let enabled=false,offset=false
  const set=(x,y)=>{
    for(const el of [crosshair,hitmark]){
      el.style.left=x
      el.style.top=y
    }
  }
  function center(){
    if(offset)set('','')
    offset=false
  }
  return {
    reset(){enabled=false;center()},
    get enabled(){return enabled},
    toggle(){return enabled=!enabled},
    state(game,player,localId){
      return enabled && canSwitch(game,player,player.id===localId)?{...game,follow:true}:game
    },
    afterDraw(renderer,game,view){
      if(!game.follow || !renderer.following)return center()
      const p=sightPoint(view,game.players,renderer.project)
      if(!p)return center()
      offset=true
      set(p.x.toFixed(3)+'%',p.y.toFixed(3)+'%')
    }
  }
}
