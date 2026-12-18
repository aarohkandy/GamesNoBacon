import { createFieldGuide } from './guide.js'
import { createExpedition } from './expedition.js'
import { createRide } from './rides.js'

export function startExplore({renderer,input,motion,ui,audio,radar}) {
  let storage
  try { storage=window.localStorage } catch { /* Private browsing can limit saves. */ }
  const session=createExpedition(storage)
  const {game,player}=session
  game.follow=motion.enabled
  const ride=createRide(session)
  const guide=createFieldGuide(session,motion)
  let lastPaint=-1
  renderer.setRide(ride.view)
  input.clear()
  input.orient(player)
  ui.enterGame(motion.enabled)
  function frame(dt,look,playing) {
    const sample=input.sample(true)
    const active = playing && document.hasFocus() && (!motion.enabled||motion.controlsReady)
    const event=session.update(dt,sample,active,motion.enabled)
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
    renderer.setRide(null)
    ride.close()
    guide.dispose()
  }
  function snapshot() {
    const {current,selected,count,total,riding,rideTime,best,complete,racing,trips}=session.data(motion.enabled)
    return {count,total,riding,follow:game.follow,rideTime,best,trips,complete,racing,selected,
      next:current?.stop.name,distance:current?.d}
  }
  return {game,player,frame,close,snapshot}
}
