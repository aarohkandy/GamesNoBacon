import { firstShot } from './first-shot.js'

// Coaching follows the same accepted input as the range. The player can
// practise more shots or start a match at any point in the lesson.
export function rangeLesson(){
  let walk=0, rest=0, turned=false, readyToTurn=false, heading=0
  let previousSide,previousTorso
  return function update(dt,run,motion,hands,aimed,input,progress,ready,focused,cta){
    const {aimSide:aim,supportSide:free,torso}=motion
    if(!focused)return ['Paused','Click here to resume practice.','Your score is saved for this session.']
    if(!motion.enabled)return ['Practice','Arrow keys to aim. Press F to tag.','Move with WASD.']
    if(!ready)return ['Get ready','Rest your arms and face the camera.','Keep both shoulders in view.']
    if(progress>0)return [cta,'Keep holding your '+free+' hand there.','Lower it to stay in practice.']
    if(previousSide!==aim || previousTorso!==torso){
      walk=rest=0
      turned=readyToTurn=false
      previousSide=aim
      previousTorso=torso
    }
    const mirrorHint=motion.mirrorHidden?'Press V to show your mirror.':''
    if(!run.hits){
      const sight=hands?.sighting
      const pinch=aimed && sight && hands.triggerReady && !hands.firing
      const detail=hands?.firing?'Separate your thumb and index finger.':
        !sight?mirrorHint||'Keep facing the screen. Look for the brackets in your mirror.':
        !aimed?'Follow the little arrow beside the center dot.':
        pinch?'Open your fingers again to stop.':'Keep your fingers apart until the camera sees them.'
      return [pinch?'Fire':'Aim',firstShot(aim,hands,aimed),detail,pinch]
    }
    if(hands?.firing && !turned)return ['Release','Open your '+aim+' hand.','Separate your fingers between shots.']
    if(walk<.2){
      walk=input.forward>.25?walk+Math.min(dt,.07):0
      if(walk<.2)return ['Walk',torso?'Lean forward a little to walk.':'Lift your '+free+' hand to walk.',
        torso?'Keep both hands down. You can also step in place.':'Raise it beside your '+free+' shoulder, or step in place.']
    }
    if(!readyToTurn){
      rest=Math.abs(input.forward)<.06?rest+Math.min(dt,.07):0
      if(rest<.25)return ['Stop',torso?'Sit or stand upright again.':'Lower your '+free+' hand to stop.',
        torso?'Return to your starting position or stop stepping.':'If you’re stepping in place, stand still.']
      readyToTurn=true
      heading=run.player.yaw
    }
    if(!turned){
      turned=Math.abs(run.player.yaw-heading)>.17
      if(!turned)return ['Turn',torso?'Lean sideways to turn.':'Reach sideways with your '+aim+' hand.',
        torso?'Keep facing the screen. Center your shoulders to stop.':mirrorHint||'Keep looking at the screen. Move past the mirror brackets.']
    }
    if(input.forward>.1)return ['Moving',torso?'Return to center to stop.':'Lower your '+free+' hand to stop.','You can keep aiming while you walk.']
    return ['Free practice',run.level===1?'Full speed. Keep your streak alive.':'Keep practicing or choose '+cta+'.',
      torso?'Center your shoulders to stop turning.':'Move your wrist back toward the center to stop turning.']
  }
}

// Show the same two highlighted fingertips used in the live mirror.
// Interpolate the joints only while the player is on target and armed.
export function pinchCue(host){
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg')
  svg.setAttribute('viewBox','0 0 86 92')
  svg.setAttribute('aria-hidden','true')
  Object.assign(svg.style,{position:'absolute',left:'.9em',top:'50%',height:'74%',maxWidth:'4.6em',display:'none'})
  svg.innerHTML='<g stroke="#90fff2" stroke-width="3.3" stroke-linecap="round" stroke-linejoin="round" fill="none">'+
    '<path d="M29 85L22 66 27 43 40 41 54 43 67 49 64 68 55 85M40 41L39 20 38 6M54 43L57 25 57 12M67 49L73 35 76 24M40 41L43 75M22 66L43 75 64 68" opacity=".84"/>'+
    '<path stroke="#fff"/></g><g fill="#ffb765"><circle r="5"/><circle r="5"/></g>'
  const joints=svg.querySelectorAll('path')[1]
  const [thumb,index]=svg.querySelectorAll('circle')
  const reduced=window.matchMedia('(prefers-reduced-motion: reduce)')
  let start=-1
  host.append(svg)
  return (on,side,time)=>{
    if(!on || window.innerWidth<820 || window.innerHeight<510){
      if(start>=0){
        svg.style.display='none'
        host.style.removeProperty('padding-left')
        start=-1
      }
      return
    }
    if(start<0){
      start=time
      svg.style.display='block'
      host.style.paddingLeft='6.2em'
    }
    svg.style.transform='translateY(-50%) scaleX('+(side==='left'?-1:1)+')'
    const t=reduced.matches?1:Math.max(0,Math.min(1,.5-.84*Math.cos(4.2*(time-start))))
    const x1=6+5*t,y1=38-10*t,x2=22-7*t,y2=10+15*t
    joints.setAttribute('d',`M22 66L${13+4*t} 49 ${x1} ${y1}M27 43L${24-2*t} ${24-5*t} ${x2} ${y2}`)
    thumb.setAttribute('cx',String(x1))
    thumb.setAttribute('cy',String(y1))
    index.setAttribute('cx',String(x2))
    index.setAttribute('cy',String(y2))
  }
}
