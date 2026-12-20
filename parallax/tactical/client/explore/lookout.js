// Lower first-person gear only when watching from a panoramic spot. Keep
// the pickup prompt readable and never hide the race clock or input status.
export function vista(id,p) {
  switch(id) {
    case 'quad': return p.z< -96 || (p.x>78 && p.y>2.3)
    case 'ridge': return p.x< -64 || (p.x>53 && p.y>3)
    case 'bay': return p.z< -102 || p.y>10 || p.x< -110
    case 'cape': return p.z< -93 || Math.abs(p.x)>75
    default: return false
  }
}

export function createLookout() {
  let rest=0
  return (session,input,dt,active,found)=>{
    const {player,game}=session
    const engaged=input.fire||input.aim||input.wave||input.jump||input.interact||input.reload||
      input.forward||input.strafe||Math.hypot(player.vx,player.vz)>.15
    if(!active||found||!input.focus||engaged||game.riding||!vista(game.map,player))rest=0
    else rest=Math.min(2,rest+dt)
    const f=Math.min(1,Math.max(0,(rest-.91)/.64))
    game.lookout=f*f*(3-2*f)
  }
}
