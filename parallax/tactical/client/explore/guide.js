// Keep the original radar, hit flash and reticle. Hide team-specific readouts
// while scouting and restore exactly the previous state on the way back.
const el = id => document.getElementById(id)
function block(parent, tag, style={}, text='') {
  const node=document.createElement(tag)
  Object.assign(node.style,style)
  node.textContent=text
  parent.append(node)
  return node
}
function set(node,value){ if(node.textContent!==value)node.textContent=value }
const time = seconds=>Math.floor(seconds/60)+':'+String(Math.floor(seconds%60)).padStart(2,'0')

export function createFieldGuide(session, motion) {
  const {route}=session
  const hud=el('hud')
  const previous = Array.from(hud.children, node=>({node,hidden:node.hasAttribute('hidden')}))
  for(const {node} of previous)node.toggleAttribute('hidden', !['map-block','crosshair','hitmark'].includes(node.id))
  const oldField=el('field-status').hidden
  el('field-status').hidden=true
  const sheet=block(hud,'section',{position:'absolute',inset:'0',pointerEvents:'none'})
  sheet.setAttribute('aria-label','Exploration')
  const box = {position:'absolute',color:'var(--bone)',background:'var(--glass)',clipPath:'var(--corner)'}
  const ribbon=block(sheet,'div',{...box,top:'var(--top)',left:'50%',transform:'translateX(-50%)',
    display:'flex',gap:'1.1em',alignItems:'center',padding:'.65em 1.15em',maxWidth:'47vw',borderTop:'2px solid var(--tide)'})
  const count=block(ribbon,'strong',{font:'800 clamp(22px,2.2vw,38px)/1 Barlow',color:'var(--tide)',whiteSpace:'nowrap'})
  const title=block(ribbon,'div',{display:'grid',gap:'.22rem'})
  const caption=block(title,'span',{font:'400 clamp(10px,.79vw,14px)/1.1 Plex',letterSpacing:'.11em',textTransform:'uppercase',color:'var(--fade)'})
  const hint=block(title,'strong',{fontSize:'clamp(13px,1.1vw,18px)'})
  const mission=block(sheet,'div',{...box,bottom:'var(--bottom)',left:'var(--edge)',width:'min(58vw,472px)',padding:'.84em 1.15em',borderLeft:'3px solid var(--brass)'})
  const tag=block(mission,'div',{font:'500 .8em/1.3 Plex',letterSpacing:'.1em',textTransform:'uppercase',color:'var(--brass)'})
  const line=block(mission,'div',{marginTop:'.28rem',fontSize:'clamp(12px,1.05vw,18px)'})
  const action=block(sheet,'div',{...box,bottom:'var(--bottom)',right:'var(--edge)',padding:'.86em 1em',maxWidth:'31vw',fontSize:'clamp(12px,.95vw,17px)'})
  const button=block(action,'strong',{color:'var(--brass)'})
  const tip=block(action,'div',{marginTop:'.25em'})
  const perspective=block(action,'div',{marginTop:'.32em',color:'var(--fade)',fontSize:'.92em'})
  const meter=block(action,'div',{position:'absolute',bottom:'0',left:'0',height:'4px',width:'100%',transformOrigin:'left',background:'var(--tide)'})
  let found=null, lastTime=-20, oldRide=false
  const center=el('crosshair')
  const radar=el('map-block')
  const before=[center,radar].map(node=>({node,opacity:node.style.opacity}))
  let previousFade=0
  function update(data,event) {
    const {riding,current,complete,nearStart,selected,count:total}=data
    const board=complete && nearStart && !session.together
    if (event.found) {found=event.shared ? {...event.found,name:'Crew · '+event.found.name} : event.found; lastTime=session.game.time}
    if (oldRide!==riding) {
      oldRide=riding
      el('game').animate([{opacity:.16},{opacity:1}],{duration:520,easing:'ease-out'})
    }
    el('map-block').hidden=center.hidden=riding
    center.style.filter=selected?'drop-shadow(0 0 3px #42ffdc) drop-shadow(0 0 7px #25e1d5)':''
    set(count, riding?Math.ceil(data.duration-data.rideTime)+'s':total+' / '+data.total)
    set(caption,riding?route.name+'  /  Scenic route':data.racing?'Time trial  /  '+time(data.elapsed):session.together?route.name+' · Crew '+session.game.players.length:route.name+'  /  Recorders')
    set(el('location'),data.location)
    let target=board?'Begin another time trial':'All signals recovered'
    if(current) {
      const dir=Math.abs(current.angle)<.28?'↑':Math.abs(current.angle)>2.65?'↓':current.angle>0?'←':'→'
      const delta=current.stop.y-session.player.y
      const floor=delta>1?' · Upstairs':delta< -1?' · Downstairs':''
      target=dir+'  '+current.stop.name+floor+'  ·  '+Math.ceil(current.d)+' m'
    }
    set(hint,riding?route.ride:target)
    const fresh=found && session.game.time-lastTime<5
    // Looking around is still live. Keep the HUD when a recorder is in
    // the sights or a story is playing. The mirror stays independently live.
    const fade=riding||selected||fresh||complete||data.racing||session.together ? 0 : session.game.lookout||0
    if(fade!==previousFade){
      const alpha=fade===0?'':(1-fade).toFixed(3)
      sheet.style.opacity=center.style.opacity=radar.style.opacity=alpha
      previousFade=fade
    }
    const fire=motion.enabled?'Pinch':'Click'
    const objective=selected?fire+' to recover this recording.':'Walk up to a glowing recorder or '+fire.toLowerCase()+' to shoot it.'
    const best=data.best?'  /  Best '+time(data.best):''
    set(tag,riding?'Passenger view':complete?'Signal restored'+best:fresh?found.name:route.story)
    set(line,riding?(motion.enabled?'Move your aiming hand to look around.':'Look around with your mouse or the arrow keys.'):
      complete && !session.together && data.sinceFound>8 && !board?'Follow the trail back to the start to race the clock.':complete?route.finish:fresh?found.detail:objective)
    set(button,riding?'Return to street level':board?'Begin a time trial':'Ride · '+route.ride)
    if(riding && session.game.map==='cape')set(button,'Return to deck')
    set(tip,motion.enabled?'Hold '+motion.linkCommand:'Hold E')
    const nextView=session.game.follow?'first person':'follow view'
    set(perspective,riding?'':(motion.enabled?'Wave high':'Y')+' for '+nextView)
    meter.style.transform='scaleX('+data.hold+')'
  }
  function dispose() {
    for(const {node,hidden} of previous)node.toggleAttribute('hidden',hidden)
    el('field-status').hidden=oldField
    center.style.removeProperty('filter')
    for(const {node,opacity} of before)node.style.opacity=opacity
    sheet.remove()
  }
  return {update,dispose}
}
