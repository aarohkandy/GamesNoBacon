import { GEAR } from '../../shared/gear.js'
import { RULES } from '../../shared/rules.js'
import { wayfinder } from './navigation.js'
import { routeFor } from './routes.js'
import { visible, eyeHeight, movePlayer } from '../../shared/physics.js'
import { activateExplore, callouts, mapId, spawns } from '../../shared/arena.js'
import { createRangeSession } from '../practice.js'

const planar = (a,b) => Math.hypot(a.x-b.x,a.z-b.z)
const height = (beacon, t) => beacon.y + 1.49 + .09*Math.sin(1.6*t + beacon.index*2.1)
const stationKey = id => 'parallax.explore.v1.'+id

function savedRoute(storage, id) {
  try { return JSON.parse(storage?.getItem(stationKey(id)) || '{}') || {} }
  catch { return {} }
}

function readStop(stop, player, time, camera) {
  const x=stop.x, y=height(stop,time), z=stop.z
  const dx=x-player.x, dy=y-(player.y+eyeHeight(player)), dz=z-player.z
  const horizontal = Math.hypot(dx,dz), d = Math.hypot(horizontal,dy)
  // Turn the ray into player space. Smaller sight cone for a mouse, with a
  // little allowance for sampling cadence with camera controls. No snapping.
  const bearing = Math.atan2(-dx,-dz) - player.yaw
  const angle = Math.atan2(Math.sin(bearing),Math.cos(bearing))
  const vertical = Math.atan2(dy,horizontal)-player.pitch
  const inSight = d<38 && visible(player.x,player.z,x,z,player.y+eyeHeight(player),y)
  const radius = .365 + Math.min(.32,d*(camera ? .024 : .006))
  const aimed = inSight && Math.hypot(angle*Math.cos(player.pitch),vertical) < Math.atan2(radius,d)
  const touch = inSight && horizontal<=1.35 && Math.abs(stop.y-player.y)<.83
  return {stop,x,y,z,d,angle,vertical,inSight,aimed,touch}
}

export function createExpedition(storage,together=false) {
  activateExplore(mapId)
  const route = routeFor(mapId)
  const id = mapId
  const origin = spawns.a[0]
  const {game:base,player} = createRangeSession(origin)
  const game = {...base,signals:route.stops,trail:null,destination:null,follow:false,riding:false,focusDistance:14}
  Object.assign(game,{mode:'explore',map:id,phase:'explore',round:-1})
  Object.assign(player,{id:-113,ammo:GEAR.vector.mag,gun:'vector',name:'Scout',health:RULES.maxHealth,armor:100,walk:false,bot:false})
  const saved = together ? {} : savedRoute(storage,id)
  const stops = route.stops
  const directions=wayfinder()
  const start=[{...origin,y:0,index:-1,name:'Time trial start'}]
  const full = 2**stops.length-1
  let mask = Number.isInteger(saved.mask) && saved.mask>=0 && saved.mask<=full ? saved.mask : 0
  let best = saved.best>0 && Number.isFinite(saved.best) ? saved.best : 0
  let trips = Number.isInteger(saved.trips) && saved.trips>0 ? saved.trips : 0
  let racing=false, elapsed=0, previous=0, finishedAt=-100
  let threshold=.28, hold=0, latched=true, trigger=true
  let riding=false, rideTime=0, launchYaw=0, launchPitch=0, pilotYaw=0, pilotPitch=0
  let savedLocally=true
  const duration = id==='ridge'?15:id==='cape'?23:29
  const sync = () => {
    for(const stop of stops)stop.found=!!(mask & 2**stop.index)
  }
  function persist() {
    if(together)return
    try {
      storage?.setItem(stationKey(id),JSON.stringify({mask: racing?full:mask,trips,best}))
      savedLocally=!!storage
    } catch { savedLocally=false }
  }
  sync()
  function halt() {
    player.vx=player.vz=0
    trigger=true
    threshold=.24
    hold=0
    latched=true
  }
  function destination() {
    const open = stops.filter(s=>!s.found)
    return open.length ? open.reduce((a,b)=>planar(player,a)<planar(player,b)?a:b) : null
  }
  function land() {
    game.riding=riding=false
    trips++
    player.yaw=launchYaw
    player.pitch=launchPitch
    halt()
    persist()
  }
  function takeOff(input) {
    game.riding=riding=true
    rideTime=pilotYaw=pilotPitch=0
    launchYaw=input.yaw
    launchPitch=input.pitch
    halt()
  }
  function collect(stop) {
    mask |= 2**stop.index
    sync()
    if(mask===full) {
      finishedAt=game.time
      if(racing && (!best || elapsed<best)) best=elapsed
      racing=false
    }
    persist()
  }
  function update(dt, input, active, camera=false) {
    const events = { shot:null, found:null, boarding:false, landing:false, restart:false, switched:false }
    if(!active || !input.focus || !(dt>0) || dt>.12) {halt();return events}
    game.time+=dt
    if(racing)elapsed+=dt
    if(!input.interact){
      threshold=Math.max(0,threshold-dt)
      if(threshold===0)latched=false
      hold=0
    } else if (!latched) {
      hold+=dt/(riding ? .6 : 1)
      if(hold>=1) {
        hold=0
        latched=true
        if (riding) {land();events.landing=true}
        else if (!together && mask===full && planar(player,origin)<3 && game.time-finishedAt>1) {
          racing=true
          mask=elapsed=0
          sync()
          events.restart=true
        } else {
          takeOff(input)
          events.boarding=true
        }
        return events
      }
    }
    if (riding) {
      rideTime+=dt
      pilotYaw=input.yaw-launchYaw
      pilotPitch=Math.max(-1.15,Math.min(1.15,input.pitch-launchPitch))
      if (rideTime>=duration) { land(); events.landing=true }
      return events
    }
    if(input.wave){
      game.follow=!game.follow
      events.switched=true
    }
    const pulse=!!input.fire&&!trigger
    trigger=!!input.fire
    player.aim=!!input.aim
    movePlayer(player,input,dt)
    const beacons=stops.filter(s=>!s.found).map(s=>readStop(s,player,game.time,camera))
    const close=beacons.find(b=>b.touch)
    if(game.follow) {
      const near=beacons.filter(b=>b.inSight && b.d>1 && Math.hypot(b.angle,b.vertical)<.22)
      game.focusDistance=near.sort((a,b)=>a.d-b.d)[0]?.d || 14
    }
    const shot=pulse && game.time-player.lastShot>.155
    const hit=shot && beacons.filter(b=>b.aimed).sort((a,b)=>a.d-b.d)[0]
    if(shot) {
      player.lastShot=game.time
      const {x,z,yaw,pitch}=player
      const y = player.y+eyeHeight(player)
      const range=26*Math.cos(pitch)
      events.shot = {x,y,z,id:player.id,team:player.team,gun:player.gun,hit:hit?hit.stop.index+1:null,
        tx:hit?hit.x:x-Math.sin(yaw)*range, ty:hit?hit.y:y+26*Math.sin(pitch),tz:hit?hit.z:z-Math.cos(yaw)*range}
    }
    if(hit || close){
      events.found=(hit || close).stop
      previous=game.time
      collect(events.found)
    }
    return events
  }
  function data(camera=false) {
    const home=mask===full,nearStart=planar(player,origin)<3
    const path=(home&&(nearStart||together))||riding?null:directions(player,home?start:stops,mask)
    const target=path?.goal || destination()
    const current=target && readStop(target,player,game.time,camera)
    game.destination=target
    game.trail=null
    if(current && path && (!current.inSight || Math.abs(target.y-player.y)>.6 || home)){
      game.trail=path.path
      const next=path.path.find(p=>planar(p,player)>.37) || target
      const turn=Math.atan2(player.x-next.x, player.z-next.z)-player.yaw
      current.angle=Math.atan2(Math.sin(turn),Math.cos(turn))
      current.d=path.distance
    }
    const selected=stops.some(s=>!s.found && readStop(s,player,game.time,camera).aimed)
    const place=callouts.reduce((a,b)=>planar(player,a)<planar(player,b)?a:b)
    return { current, selected, location:place.name, mask, best, trips, elapsed, racing, savedLocally,
      count:stops.filter(s=>s.found).length, total:stops.length, hold,
      complete:mask===full, nearStart, sinceFound:game.time-previous,
      riding, rideTime, duration, pilotPitch, pilotYaw }
  }
  function combine(bits) {
    if(!together || !Number.isInteger(bits) || bits<0 || bits>full)return
    const first=stops.find(s=>!s.found&&(bits & 2**s.index))
    if(first){
      mask|=bits
      previous=game.time
      sync()
    }
    return first
  }
  return {game,player,route,update,data,halt,together,combine,get mask(){return mask},get riding(){return riding},
    get flight(){return {rideTime, duration, pilotPitch, pilotYaw}}}
}
export { height as signalHeight, readStop }
