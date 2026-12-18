// Project both pods onto camera right/up. Keep the current target until
// the other is appreciably closer so wrist tremor cannot flicker the cue.
export function nearestRing(player,eye,targets,previous=-1) {
  const sy=Math.sin(player.yaw),cy=Math.cos(player.yaw)
  const sp=Math.sin(player.pitch),cp=Math.cos(player.pitch)
  let ring
  for(const [index,target] of targets.entries()){
    if(!(target.radius>0))continue
    const x=target.x-player.x,y=target.y-eye,z=target.z-player.z
    const forward=-(x*sy+z*cy)
    const right=x*cy-z*sy,up=y*cp-forward*sp
    const theta=Math.atan2(Math.hypot(right,up),forward*cp+y*sp)
    const score=theta-(index===previous?.044:0)
    if(!ring || score<ring.score)ring={angle:Math.atan2(-up,right),score,index}
  }
  return ring
}

export function practiceCoach(dot) {
  const chevron=document.createElementNS('http://www.w3.org/2000/svg','svg')
  chevron.setAttribute('aria-hidden','true')
  chevron.setAttribute('viewBox','-34 -34 68 68')
  chevron.innerHTML='<path d="M22 -6 L28 0 22 6" stroke="#06202c" stroke-width="6"/><path d="M22 -6 L28 0 22 6" stroke="#ffce87" stroke-width="3"/>'
  Object.assign(chevron.style,{position:'absolute',pointerEvents:'none',width:'68px',height:'68px',
    left:'50%',top:'50%',margin:'-34px',strokeLinejoin:'round',strokeLinecap:'round',fill:'none'})
  dot.append(chevron)
  let target=-1
  return (visible,player,eye,targets)=>{
    const ring=visible && nearestRing(player,eye,targets,target)
    chevron.style.display=ring?'block':'none'
    target=ring?ring.index:-1
    if(ring)chevron.style.transform='rotate('+ring.angle+'rad)'
  }
}

export function firstShot(hand,hands,aimed){
  if(!hands?.sighting)return 'Lift your '+hand+' wrist to shoulder height.'
  if(hands.firing)return 'Open your '+hand+' hand for the next shot.'
  if(!aimed)return 'Move your '+hand+' wrist toward a ring.'
  if(!hands.triggerReady)return 'Show your open '+hand+' palm to the camera.'
  return 'Touch your '+hand+' thumb and index finger to fire.'
}
