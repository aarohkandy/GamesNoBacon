import { createLookout } from './lookout.js'
import { activateMap, mapId } from '../../shared/arena.js'
import { exploreTogether } from './company.js'
import { createFieldGuide } from './guide.js'
import { createExpedition } from './expedition.js'
import { createRide } from './rides.js'

// Share the first draw with calibration. No input, network, timer,
// audio or save operations run until startExplore actually takes over.
export function prepareExplore(renderer,together=false){
  let storage
  try { storage=window.localStorage } catch { /* Private browsing can limit saves. */ }
  const session=createExpedition(storage,together)
  const {game,player}=session
  const ride=createRide(session)
  renderer.setRide(ride.view)
  game.follow=true
  session.data(true)
  return {
    session,
    draw(dt,hands){renderer.draw(game,player,dt,{x:0,y:0},hands)},
    cancel(){
      renderer.setRide(null)
      ride.close()
      activateMap(mapId)
    }
  }
}

export function startExplore({renderer,input,motion,ui,audio,radar,together=false,onEnd=null,prepared=null}) {
  const stage=prepared ?? prepareExplore(renderer,together)
  const {session}=stage
  const {game,player}=session
  game.follow=motion.enabled
  const watch=createLookout()
  const guide=createFieldGuide(session,motion)
  const crew=together ? exploreTogether(session,ui.notify,onEnd) : null
  let lastPaint=-1
  input.clear()
  input.orient(player)
  ui.enterGame(motion.enabled)
  function frame(dt,look,playing) {
    const sample=input.sample(true)
    const active = (!crew || crew.ready) && playing && document.hasFocus() && (!motion.enabled||motion.controlsReady)
    const event=session.update(dt,sample,active,motion.enabled)
    crew?.step(dt,event)
    watch(session,sample,dt,active,event.found)
    if(event.landing) input.orient(player)
    if(event.switched)ui.notify(game.follow?'Follow view · Focus for first person':'First person')
    if(event.shot) {
      renderer.shot(event.shot,true)
      audio.play('fire',{gun:player.gun,distance:0,pan:0})
    }
    if(event.found) {
      ui.hit(false)
      audio.play('recording',{index:event.found.index,count:session.route.stops.filter(s=>s.found).length})
    }
    if(event.boarding||event.landing)audio.play('click')
    if(event.restart)ui.notify('Time trial started. Recover every recorder.')
    const flypast=renderer.draw(game,player,dt,look,motion.enabled?motion.hands:null)
    if(game.time-lastPaint>=.04 || event.found||event.boarding||event.landing||event.restart || !active) {
      const data=session.data(motion.enabled)
      guide.update(data,event)
      if(!session.riding)radar(game,player)
      lastPaint=game.time
    }
    audio.update({listener:player,phase:active?'live':'menu',speed:Math.hypot(player.vx,player.vz),walk:player.walk||player.crouch,
      grounded:player.grounded,alive:true,time:game.time,flypast,remaining:100},dt)
  }
  function close() {
    crew?.close()
    stage.cancel()
    guide.dispose()
  }
  function snapshot() {
    const {current,selected,count,total,riding,rideTime,best,complete,racing,trips}=session.data(motion.enabled)
    return {count,total,riding,lookout:game.lookout,crew:crew?.name,connected:crew?.ready,companions:game.players.length-1,follow:game.follow,rideTime,best,trips,complete,racing,selected,
      next:current?.stop.name,distance:current?.d}
  }
  return {game,player,frame,close,snapshot}
}
