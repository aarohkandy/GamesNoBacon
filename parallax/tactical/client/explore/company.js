import { bits, names, scout } from '../../shared/crew.js'
import { spawns } from '../../shared/arena.js'

const angle=a=>Math.atan2(Math.sin(a),Math.cos(a))
const rounded=x=>Math.round(x*1000)/1000

export function report(session,wave) {
  const { player:p, mask, riding }=session
  const flags=(p.crouch?1:0) | (p.grounded?2:0) | (wave?4:0) | (p.aim?8:0) | (riding?16:0)
  return {type:'scout',x:rounded(p.x),y:rounded(p.y),z:rounded(p.z),
    yaw:rounded(angle(p.yaw)),pitch:rounded(p.pitch),flags,mask}
}

export function readCrew(data,map) {
  if (!data || data.map!==map || data.mode!=='trail' || !bits(data.mask,65535))return false
  if (data.type==='welcome')return bits(data.id,names.length-1)
  if (data.type!=='state'||!Array.isArray(data.avatars)||data.avatars.length>names.length)return false
  const seen=new Set()
  for(const avatar of data.avatars){
    if(!avatar||!bits(avatar.id,names.length-1)||seen.has(avatar.id))return false
    const {id,...pose}=avatar
    if(!scout({...pose,type:'scout',mask:0}))return false
    seen.add(id)
  }
  return true
}

// Remote explorers are rendered as scouts. Only virtual world coordinates
// cross the network. Every player keeps control of their own viewpoint.
export function companions(session){
  const visitors=new Map()
  function receive(list,ownId){
    const current=new Set()
    for(const p of list){
      if(p.id===ownId)continue
      current.add(p.id)
      let guest=visitors.get(p.id)
      if(!guest){
        const body={...session.player,id:101+p.id,name:names[p.id],x:p.x,y:p.y,z:p.z,yaw:p.yaw,
          pitch:p.pitch,alive:true,bot:false,vx:0,vy:0,vz:0,wave:0,lastShot:-100}
        guest={body,target:p,wave:false}
        visitors.set(p.id,guest)
      }
      if((p.flags&4) && !guest.wave)guest.body.wave=1.6
      guest.wave=!!(p.flags&4)
      guest.target=p
    }
    for(const id of visitors.keys())if(!current.has(id))visitors.delete(id)
    session.game.players=[session.player,...Array.from(visitors.values(),v=>v.body)]
  }
  function animate(dt){
    const gain=1-Math.exp(-dt*17)
    for(const {body:p,target:q} of visitors.values()){
      const dx=q.x-p.x,dy=q.y-p.y,dz=q.z-p.z
      const t=Math.hypot(dx,dy,dz)>2.5?1:gain
      p.x+=dx*t;p.y+=dy*t;p.z+=dz*t
      const rate=Math.min(17,6/Math.max(.001,Math.hypot(dx,dz)))
      p.vx=dx*rate;p.vy=dy*rate;p.vz=dz*rate
      p.yaw+=angle(q.yaw-p.yaw)*gain
      p.pitch+=(q.pitch-p.pitch)*gain
      p.crouch=!!(q.flags&1)
      p.grounded=!!(q.flags&2)
      p.aim=!!(q.flags&8)
      p.hidden=!!(q.flags&16)
      p.wave=Math.max(0,p.wave-dt)
    }
  }
  return {receive,animate}
}

export function exploreTogether(session,notice,end){
  const {player,game}=session
  const group=companions(session)
  let connection,timeout,retry,id=-1,latest=0,sent=-Infinity,attempt=0,wave=0
  let closed=false,welcome=false,spawned=false,discovery=null
  function connect(){
    if (closed)return
    const ws=connection=new WebSocket('ws://'+location.host+'/match')
    latest=performance.now()
    const fail=msg=>{close();end(msg)}
    timeout=setInterval(()=>{
      if(performance.now()-latest>5500)ws.close()
    },1000)
    ws.onopen=()=>ws.send(JSON.stringify({type:'join',map:game.map,mode:'trail'}))
    ws.onmessage=e=>{
      if(closed||ws!==connection)return
      let data
      try{data=JSON.parse(e.data)}catch{return fail('Could not read the exploration room.')}
      if(data?.type==='error')return fail(String(data.message).slice(0,140))
      if(!readCrew(data,game.map))return fail('Check that both Macs have the latest game.')
      latest=performance.now()
      if(data.type==='welcome'){
        if(welcome)return fail('This room changed. Please rejoin.')
        id=data.id
        if(!spawned){
          const {x,z}=spawns.a[id]
          player.x=x;player.z=z
          spawned=true
        }
        welcome=true
        attempt=0
        notice('Joined as '+names[id]+'. Wave to greet your crew.')
      }else if(welcome)group.receive(data.avatars,id)
      else return fail('Missing exploration welcome.')
      const found=session.combine(data.mask)
      if(found&&data.type!=='welcome')discovery=found
    }
    ws.onerror=()=>ws.close()
    ws.onclose=()=>{
      if(closed||ws!==connection)return
      clearInterval(timeout)
      group.receive([],id)
      welcome=false
      if(!spawned||attempt>=4)return fail('Exploration room offline. Check your host and rejoin.')
      notice('Rejoining your exploration crew…')
      retry=setTimeout(connect,500*2**attempt++)
    }
  }
  function close(){
    closed=true
    clearTimeout(retry);clearInterval(timeout)
    if(connection?.readyState===WebSocket.OPEN)connection.send('{"type":"leave"}')
    connection?.close()
  }
  connect()
  function step(dt,event){
    group.animate(dt)
    wave=event.switched?.64:Math.max(0,wave-dt)
    const now=performance.now()
    if(welcome&&connection.readyState===WebSocket.OPEN&&connection.bufferedAmount<8192&&
      (now-sent>=55||event.found||event.switched)){
      connection.send(JSON.stringify(report(session,wave>0)))
      sent=now
    }
    if(!event.found && discovery){event.found=discovery;event.shared=true}
    discovery=null
  }
  return {close,step,get ready(){return welcome},get name(){return names[id]}}
}
