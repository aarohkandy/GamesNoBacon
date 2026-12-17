import { rooms, boxes, sites } from '../shared/storm.js'
import { serviceDetails } from './city-landmarks.js'
import { walls } from './city-mesh.js'
import { selectPane } from './city-paint.js'
import { turned, pendant, clockFace, cup, ticketReader, coatRail } from './city-fittings.js'
import * as THREE from 'three'

const cream=0xebdebf, brass=0xc4a167, walnut=0xc39161, black=0x21272a
const script = { bar:0, gallery:2, metro:3 }
const cafeExitZ = (14.2+17.7)/2 // East door jambs in shared/storm.js
const enamel = { bar:0x513626, gallery:0x384b4d, metro:0x1d454b }
const glow = { bar:0xffaa52, gallery:0xffdb9c, metro:0xaddef8 }

function backBar(f,w,high,random) {
  const span = Math.min(w-.34,4)
  f.relief(0,1.93,.082,span,1.84,.056,black,'timber')
  for (let i=0;i<4;++i) {
    const y = 1.08+i*.53
    f.relief(0,y,.19,span+.08,.065,.22,walnut,'timber')
    if (high) f.plane(0,y+.037,.191,span,.017,brass,'iron')
    const count = Math.floor(span/.18)
    for (let j=0;j<count;j++) {
      if (random()<.31) continue
      const x = (j+.5-count/2)*span/count
      const h = .16+random()*.122
      const glass = [0x42634a,0x97643c,0x295057,0x633c28][Math.floor(random()*4)]
      const radius=.039+.011*random(), base=y+.035
      turned(f,x,base,.123,[[0,radius],[h-.045,radius],[h,.021],[h+.08,.019]],glass,'glass',7)
      turned(f,x,base,.123,[[h+.073,.022],[h+.102,.022],[h+.102,.001]],brass,'iron',7)
      if (high || random()>.39) f.detail(() => turned(f,x,base,.123,[[h*.19,radius+.002],[h*.57,radius+.002]],random()<.5?0xe2caa4:0xbd945a,'tile',7))
    }
  }
}

function hanging(f,art,u,w,image) {
  const museum=image<28
  const height = Math.min(1.56,w*(museum ? .562 : .496))
  const colour=frameColour(image)
  f.relief(u,1.98,.077,w+.19,height+.19,.10,colour,'iron')
  f.relief(u,1.98,.088,w+.133,height+.133,.036,black,'timber')
  f.relief(u,1.98,.096,w+.061,height+.061,.027,colour,'iron')
  f.plane(u,1.98,.098,w,height,0xfff8ec,'print',art.signs.tiles[image])
  f.relief(u,2.17+height/2,.164,w*.42,.051,.16,brass,'iron')
  f.plane(u,2.127+height/2,.163,w*.36,.034,cream,'fixture')
  f.plane(u,2.13,.105,w+.5,height+.46,0xc6965a,'pool',art.grime.tiles[7])
  if (museum) {
    f.relief(u+w/2+.297,1.59,.053,.324,.165,.057,brass,'iron')
    f.plane(u+w/2+.297,1.59,.057,.29,.131,cream,'print',art.signs.tiles[35])
  }
}

function frameColour(image) {
  if (image===28 || image===29) return 0x78817f
  return image===25 || image===27 ? 0xa8967e : brass
}

// Choose exhibits by the facing and span of the actual partition. Empty
// wall remains around each feature so players can read the route in motion.
function exhibits(f,w,room,art,random,high) {
  if (w<1.8) return
  if (room.id==='gallery') {
    if (f.nz===1 && w>7) hanging(f,art,0,3.67,24)
    else if (f.nx===1 && w>5) hanging(f,art,0,2.61,25)
    else if (f.nx===-1 && w>7) hanging(f,art,0,3.81,26)
    else if (f.nz===1 && w<2.5 && Math.abs(f.z-room.z)<4) hanging(f,art,-.12,1.73,27)
  } else if (room.id==='metro') {
    if (f.nz===1 && w>5) hanging(f,art,0,2.86,29)
    else if (f.nz===-1 && w>5) hanging(f,art,0,2.67,28)
    else if (f.nx===-1 && w>4) clockFace(f,art,2.03,.569,true)
  } else {
    if (w>4 && f.nx===1) backBar(f,w,high,random)
    else if (f.nx===1 && Math.abs(f.x-room.x)<1) clockFace(f,art,2.19,.68,false)
    else if (f.nz===1 && w>4) hanging(f,art,0,2.12,30)
    else if (f.nz===-1 && w>5) hanging(f,art,0,2.01,31)
    else if (f.nx===-1 && w>5) coatRail(f,w)
  }
}

function wallSection(f,w,b,room,art,random,high) {
  const id = room.id
  const ext = Math.abs(f.x-room.x)>=room.w/2-.014 || Math.abs(f.z-room.z)>=room.d/2-.014
  const body = ext ? 'stone' : id==='gallery' ? 'plaster' : id==='bar' ? 'masonry' : 'concrete'
  const colour = ext ? 0xefe9da : id==='metro' ? 0xb4c8c6 : cream
  f.plane(0,b.h*.5,0,w,b.h,colour,body,null,[.66,.66,.99,.99])
  f.relief(0,.15,.051,w,.30,.079,0x7b6c60,'concrete')
  f.relief(0,3.84,.097,w,.25,.135,cream,'concrete')
  f.plane(0,3.68,.025,w,.082,0x403731,'iron')
  if (ext) {
    if (w<.9) return
    if (w>3.25 && high && !f.nz) f.detail(() => serviceDetails(f,w/2-.271,1.28))
    // A shallow, lit display vitrine and a brick pier on each street side.
    const n = Math.max(1,Math.floor(w/1.45)), span=(w-.34)/n
    for (let i=0;i<n;i++) {
      const u=(i+.5-n/2)*span
      f.relief(u,1.57,.054,span-.095,2.42,.096,enamel[id],'timber')
      const lit = (i+Math.floor(f.z))%3===0
      const scorched=id==='bar' && f.nx>0 && Math.abs(f.z-u-19.55)<2.65
      const pick = selectPane(random,lit ? 1 : 0,scorched ? .82 : .19)
      f.plane(u,1.67,.059,span-.19,1.97,0xffffff,'pane',art.windows.tiles[pick])
      f.relief(u,1.56,.12,.063,2.28,.13,enamel[id],'iron')
      f.relief(u,2.216,.115,span-.12,.068,.08,enamel[id],'iron')
      f.relief(u,.592,.16,span,.127,.197,cream,'concrete')
      if (scorched) f.plane(u,1.712,.124,span-.115,2.127,cream,'stain',art.grime.tiles[8+i%4])
      if (i===0 && span>1.1 && high && !scorched) {
        f.plane(u,1.45,.142,span*.73,.49,0xffefde,'print',art.signs.tiles[20+Math.floor(random()*4)])
      }
    }
    for (const s of [-1,1]) {
      const x = s*(w*.5-.098)
      f.relief(x,1.67,.138,.21,3.36,.213,0xefe6cd,'concrete')
      f.relief(x,.31,.173,.294,.61,.214,0xd7c7ac,'concrete')
      f.relief(x,3.04,.19,.34,.247,.244,cream,'concrete')
    }
    return
  }
  if (w<.91) {
    f.relief(0,2.05,.026,w*.72,3.04,.04,enamel[id],'iron')
    f.relief(0,3.26,.115,w,.241,.14,cream,'concrete')
    f.plane(0,1.244,.037,w*.8,.085,brass,'iron')
    return
  }
  if (id==='metro') {
    f.plane(0,1.41,.018,w,2.47,0xc4dddb,'tile')
    f.plane(0,1.05,.022,w,.251,enamel[id],'iron')
    f.plane(0,1.23,.024,w,.05,brass,'iron')
    f.plane(0,2.524,.031,w,.171,enamel[id],'iron')
    if (high) {
      for (let y=.22;y<2.41;y+=.19) f.plane(0,y,.026,w,.009,0x464d4a,'iron')
      for (let x=.2;x<w;x+=.39) f.plane(x-w*.5,1.29,.027,.011,2.28,0x454c47,'iron')
    }
  } else {
    f.relief(0,.577,.041,w,.93,.057,id==='bar'?walnut:0x52635d,'timber')
    f.relief(0,1.07,.082,w,.073,.096,brass,'iron')
    const n = Math.floor(w/.6)
    for (let i=0;i<n;++i) f.relief((i+.5-n*.5)*w/n,.604,.073,.043,.81,.038,0x6a5443,'timber')
  }
  exhibits(f,w,room,art,random,high)
}

function roomSigns(room,world,art) {
  const id=room.id, shop=script[id]
  // Lintels occupy only the upper 90 cm of each 4.15 m opening.
  walls(room,world.frame,(f,w) => {
    f.relief(0,3.69,.03,w,.91,.37,enamel[id],'timber',true)
    f.relief(0,3.28,.173,w+.058,.103,.52,brass,'iron',true)
    f.relief(0,4.006,.29,w+.18,.205,.61,cream,'concrete',true)
    f.plane(0,3.625,.042,Math.min(w-.43,6.12),.57,0xffffff,'sign',art.signs.tiles[shop])
    if (w>8.3) {
      for (const side of [-1,1]) {
        const x = (w/2-1.36)*side
        f.relief(x,3.623,.064,1.45,.52,.094,black,'iron')
        const target = sites[id==='bar' ? 0 : 1]
        const alongWall = (target.x-f.x)*f.nz - (target.z-f.z)*f.nx
        const key = (id==='bar'?16:17)+(alongWall>0 ? 2 : 0)
        f.plane(x,3.623,.072,1.38,.485,0xfffdfa,'sign',art.signs.tiles[key])
      }
    }
    if ((id==='bar' && f.nx===1) || (id!=='bar' && f.nx===-1)) {
      const cafe=id==='bar'
      const beam = f.child(cafe ? room.z-cafeExitZ : 0,-.33,Math.PI)
      beam.plane(0,cafe ? 3.52 : 3.62,.026,1.29,cafe ? .392 : .429,0xe4d6bb,'sign',art.signs.tiles[34])
    }
  })
}

function roomInterior(room,world,art,high,lamps) {
  const f = world.frame(room.x,room.z)
  const { w, d, id } = room
  const metal = id==='metro'
  const timber = metal ? 'iron' : 'timber'
  const beam = metal ? 0x5a6666 : 0xb29472
  f.horizontal(0,4.142,0,w,d,id==='bar'?0xc69f7f:cream,id==='bar'?'timber':'concrete',false)
  const span = Math.max(3,Math.floor(d/3))
  for (let i=0; i<span; ++i) {
    const v=(i+.5-span/2)*d/span
    f.relief(0,3.92,v+.11,w-.24,.31,.22,beam,timber,true)
    f.relief(0,3.765,v+.136,w-.24,.063,.28,beam,timber,true)
    if (high) for (const side of [-1,1]) {
      // The east exit lintel spans the opening without a central knee brace.
      if (id==='bar' && side===1 && Math.abs(room.z+v-cafeExitZ)<.65) continue
      f.beam([side*(w/2-.3),3.029,v],[side*(w/2-1.48),3.857,v],.083,beam,timber,6)
    }
    if (i%2===0 || id==='metro') for (const s of [-1,1]) {
      const x=s*w*.224
      lamps.push({x:room.x+x,y:metal?3.135:3.045,z:room.z+v,
        w:metal?1.4:.45,d:metal?.22:.45,radius:metal?2.38:id==='bar'?4.21:2.95,cool:metal})
      f.beam([x,3.81,v],[x,3.24,v],.026,black,'iron',5)
      if (metal) {
        f.relief(x,3.27,v+.157,1.55,.151,.312,black,'iron',true)
        f.relief(x,3.183,v+.112,1.4,.091,.221,glow[id],'fixture',true)
      } else pendant(f,x,v,glow[id],id==='gallery')
    }
  }
  f.relief(0,3.96,d/2-.13,.22,.27,d-.26,beam,timber,true)
  if (id==='metro') {
    f.relief(0,3.237,.09,3.17,.81,.18,enamel[id],'iron',true)
    f.plane(0,3.237,.095,3.07,.73,cream,'sign',art.signs.tiles[3])
    f.child(0,0,Math.PI).plane(0,3.237,.095,3.07,.73,cream,'sign',art.signs.tiles[3])
  }
}

function counter(b,world,art,random,high) {
  const f=world.frame(b.x,b.z)
  const club = b.room==='bar'
  const surface = club ? 0xca9b79 : 0xd1cebd
  f.relief(0,b.h/2,b.d/2,b.w,b.h,b.d,club?walnut:cream,club?'timber':'concrete',true)
  f.relief(0,b.h-.016,b.d/2+.044,b.w+.09,.099,b.d+.088,surface,club?'timber':'stone',true)
  walls(b,world.frame,(face,w) => {
    face.relief(0,b.h-.119,.014,w,.046,.029,brass,'iron')
    face.relief(0,.139,.015,w,.158,.052,black,'iron')
    const count = Math.floor(w/.58)
    for (let i=0;i<count;++i) {
      const u=(i+.5-.5*count)*w/count
      face.relief(u,.516,.014,w/count-.12,.537,.018,club?0x846243:0xb9bdbe,club?'timber':'concrete')
    }
  })
  if (high) f.detail(() => {
    for (let i=0;i<6;i++) {
      const x=(random()-.5)*b.w*.83, z=(random()-.5)*b.d*.77
      const p = f.child(x,z,random()*.6-.3)
      p.relief(0,b.h+.037+i*.001,.103,.151,.002,.206,0xe0d3b7,'tile',true)
    }
    if (club) {
      cup(f,b.w*.195,b.h+.033,b.d*.21,random()*6.28)
      cup(f,-b.w*.22,b.h+.033,b.d*.09,random()*6.28)
      f.child(-b.w*.16,-b.d*.19,.12).horizontal(0,b.h+.046,0,.46,.33,cream,'print',true,art.signs.tiles[33])
    } else if (b.room==='metro') ticketReader(f,-b.w*.26,b.h+.034,0)
    else f.child(.12,-.12,-.2).horizontal(0,b.h+.046,0,.52,.37,cream,'print',true,art.signs.tiles[33])
  })
}

export function buildRooms(world,art,random,high) {
  for (const b of boxes) {
    if (b.kind==='wall') {
      const room = rooms.find(s => s.id===b.room)
      walls(b,world.frame,(f,w) => wallSection(f,w,b,room,art,random,high))
    }
    if (b.kind==='counter') counter(b,world,art,random,high)
  }
  const lamps = []
  for (const room of rooms) {
    roomSigns(room,world,art)
    roomInterior(room,world,art,high,lamps)
  }
  return lamps
}

export function addInteriorLighting(group,clock) {
  const light = new THREE.PointLight(0xffc380,0,10.2,2)
  light.name = 'Blackwater / pooled interior light'
  group.add(light)
  let room
  group.userData.tick = (time,camera) => {
    if (clock) clock.value=time
    const p=camera.position
    // Between the station and gallery both rooms can be visible. Fade out
    // through the crossing so the pooled lamp never jumps at full intensity.
    let nearest, distance=7, other=Infinity
    for (const r of rooms) {
      const d=Math.max(Math.abs(p.x-r.x)-r.w/2,Math.abs(p.z-r.z)-r.d/2)
      if (d<distance) {
        other=distance
        nearest=r
        distance=d
      } else other=Math.min(other,d)
    }
    if (nearest!==room) {
      room=nearest
      if (room) {
        if (room.id==='bar') light.position.set(room.x+1.86,3.07,room.z+1.25)
        else light.position.set(room.x,3.17,room.z)
        light.color.set(glow[room.id])
      }
    }
    if (!room) { light.intensity=0; return }
    const fade=THREE.MathUtils.smoothstep(other-distance,0,1.35)
    light.intensity = (room.id==='bar'?28:33)*fade*(1-THREE.MathUtils.smoothstep(distance,2,7))
  }
}
