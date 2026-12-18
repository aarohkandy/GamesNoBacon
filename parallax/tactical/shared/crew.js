// Exploration uses virtual avatar transforms and a shared set of collected
// signals. No callsigns, camera landmarks, state from solo saves or chat.
export const names=['Finch','Aster','Moss','Wren']
const slots=names.map((_,i)=>i)
const within=(x,n)=>Number.isFinite(x)&&Math.abs(x)<=n
export const bits=(x,n)=>Number.isInteger(x)&&x>=0&&x<=n
export function scout(p){
  return p && p.type==='scout' && Object.keys(p).length===8 &&
    within(p.x,300)&&within(p.z,300)&&within(p.y,80)&&
    within(p.yaw,3.142)&&within(p.pitch,1.571)&&bits(p.flags,31)&&bits(p.mask,65535)
}

// One temporary room per world per LAN host. Retire the story with its last
// player. The shared mask is a union, so late packets cannot erase progress.
export function crews(){
  const active=new Map()
  function join(map,send){
    const room=active.get(map) || {seats:new Map(),mask:0,last:-Infinity}
    const id=slots.find(i=>!room.seats.has(i))
    if(id==null)return
    const seat={send,avatar:null}
    room.seats.set(id,seat)
    active.set(map,room)
    send({type:'welcome',mode:'trail',map,id,mask:room.mask})
    return {
      move(msg){
        if(!scout(msg))return false
        const {x,y,z,yaw,pitch,flags,mask}=msg
        room.mask |= mask
        seat.avatar={id,x,y,z,yaw,pitch,flags}
        return true
      },
      leave(){
        if(room.seats.get(id)!==seat)return
        room.seats.delete(id)
        if(room.seats.size===0)active.delete(map)
      }
    }
  }
  function flush(now){
    for(const [map,room] of active){
      if(now-room.last<60)continue
      room.last=now
      const avatars=[]
      for(const {avatar} of room.seats.values())if(avatar)avatars.push(avatar)
      const packet={type:'state',mode:'trail',map,mask:room.mask,avatars}
      for(const {send} of room.seats.values())send(packet)
    }
  }
  return {join,flush}
}
