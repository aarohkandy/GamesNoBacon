import { rooms, boxes, sites } from '../shared/storm.js'
import { serviceDetails } from './city-landmarks.js'
import { walls } from './city-mesh.js'
import { selectPane, signLamps, lampSpread } from './city-paint.js'
import { turned, pendant, clockFace, gooseneck } from './city-fittings.js'
import * as THREE from 'three'
import { STATION_LAMPS, stationColumn, stationLamp } from './dress-station.js'
import { interiorWall, billWall, photograph, coats, barRail, barTop, caseTop, furnish, scars, stationWall, bookingCounter, stationFurnish } from './dress-interiors.js'

const cream=0xebdebf, brass=0xc4a167, walnut=0xc39161, black=0x21272a
const script = { bar:0, gallery:2, metro:3 }
const cafeExitZ = (14.2+17.7)/2 // East door jambs in shared/storm.js
const enamel = { bar:0x513626, gallery:0x384b4d, metro:0x1d454b }
const glow = { bar:0xffc98e, gallery:0xffdfb0, metro:0xffcf96 }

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
  if (image>=28) {
    // Boards and notices have two enamel goosenecks; a lit strip above them read as a fluorescent tube.
    for (const side of [-1,1]) gooseneck(f,u+side*w*.27,2.12+height/2+.16,.05,.26,true)
  } else {
    // A brass picture lamp: a short hood on two arms. It was a long lit plane once, which read
    // as a fluorescent tube; only a small warm heart shows under the hood now.
    const hood=Math.min(.62,w*.26)
    f.beam([u,1.98+height/2+.09,.1],[u,2.2+height/2,.2],.016,brass,'iron',3)
    f.beam([u-hood/2,2.21+height/2,.21],[u+hood/2,2.21+height/2,.21],.045,brass,'iron',6)
    f.horizontal(u,2.162+height/2,.21,hood*.5,.03,0xffb45e,'fixture',false)
  }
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
  // Regulars and the port's crews, hung high on the bar's shorter walls.
  if (room.id==='bar' && w>1.1 && w<=4) {
    const seed=Math.abs(Math.round(f.x*5+f.z*3))
    for (let i=0,n=Math.min(3,Math.floor(w/1.05));i<n;i++) photograph(f,art,(i-(n-1)/2)*.98,2.93+((seed+i)%2)*.12,seed+i*3,.46)
  }
  if (w<1.8) return
  if (room.id==='gallery') {
    if (f.nz===1 && w>7) hanging(f,art,0,3.67,24)
    else if (f.nx===1 && w>5) hanging(f,art,0,2.61,25)
    else if (f.nz===-1 && w>5) coats(f,w)
    else if (f.nx===-1 && w>7) hanging(f,art,0,3.81,26)
    else if (f.nz===1 && w<2.5 && Math.abs(f.z-room.z)<4) hanging(f,art,-.12,1.73,27)
    else {
      const seed=Math.abs(Math.round(f.x*7+f.z*3))
      for (let i=0,n=Math.min(2,Math.floor(w/1.7));i<n;i++) photograph(f,art,(i-(n-1)/2)*1.3,2.0-(seed+i)%2*.14,seed+i)
    }
  } else if (room.id==='metro') {
    if (f.nz===1 && w>5) hanging(f,art,0,2.86,29)
    else if (f.nz===-1 && w>5) hanging(f,art,0,2.67,28)
    else if (f.nx===-1 && w>4) clockFace(f,art,2.03,.569,true)
  } else {
    if (w>4 && f.nx===1) backBar(f,w,high,random)
    else if (f.nx===1 && Math.abs(f.x-room.x)<1) clockFace(f,art,2.19,.68,false)
    else if (f.nz===1 && w>4) hanging(f,art,0,2.12,30)
    else if (f.nz===-1 && w>5) hanging(f,art,0,2.01,31)
    else if (f.nx===-1 && w>5) coats(f,w)
    else billWall(f,art,w)
  }
}

function wallSection(f,w,b,room,art,random,high) {
  const id = room.id
  const ext = Math.abs(f.x-room.x)>=room.w/2-.014 || Math.abs(f.z-room.z)>=room.d/2-.014
  const station = id==='metro' && !ext
  // The station's piers and door jambs are riveted iron.
  if (station && w<.91) {
    stationColumn(f,w,b.h)
    return
  }
  const body = ext ? 'stone' : id==='gallery' ? 'plaster' : id==='bar' ? 'masonry' : 'concrete'
  const colour = ext ? 0xefe9da : id==='metro' ? 0x8f8878 : cream
  f.plane(0,b.h*.5,0,w,b.h,colour,body,null,[.66,.66,.99,.99])
  f.relief(0,.15,.051,w,.30,.079,station ? 0x3a271b : 0x7b6c60,station ? 'tile' : 'concrete')
  f.relief(0,3.84,.097,w,.25,.135,station ? 0x9d9378 : cream,station ? 'limewash' : 'concrete')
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
    interiorWall(f,w,id)
    return
  }
  if (id==='metro') {
    // exhibits() hangs something on the long north, south and west faces only.
    stationWall(f,art,w,!(f.nz && w>5) && !(f.nx===-1 && w>4))
  } else {
    interiorWall(f,w,id)
    // Tobacco, stove smoke and a leaking roof, run down from the cornice.
    for (let i=0,n=Math.max(1,Math.round(w/1.9));i<n;i++) {
      const tile=Math.abs(Math.round(f.x*3+f.z*5)+i*3)%7
      f.plane((i+.5-n/2)*w/n,3.2,.0132,Math.min(w/n,1.5),1.5,0xffffff,'stain',art.grime.tiles[tile])
    }
  }
  if (id==='gallery') scars(f,art,w)
  exhibits(f,w,room,art,random,high)
}

function roomSigns(room,world,art) {
  const id=room.id, shop=script[id]
  // Lintels occupy only the upper 90 cm of each 4.15 m opening.
  walls(room,world.frame,(f,w) => {
    f.relief(0,3.69,.03,w,.91,.37,enamel[id],'timber',true)
    f.relief(0,3.28,.173,w+.058,id==='metro'?.103:.05,.52,id==='metro'?brass:0x5c4a2c,'iron',true)
    f.relief(0,4.006,.29,w+.18,.205,.61,id==='metro'?0xffffff:cream,id==='metro'?'ironwork':'concrete',true)
    f.plane(0,3.625,.042,Math.min(w-.43,6.12),.57,0xffffff,'sign',art.signs.tiles[shop])
    signLamps(shop).forEach((on,k) => gooseneck(f,(k?1:-1)*Math.min(w-.43,6.12)*(.5-lampSpread),4.06,.29,.22,on))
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

function roomInterior(room,world,art,high) {
  const f = world.frame(room.x,room.z)
  const { w, d, id } = room
  const metal = id==='metro'
  const timber = metal ? 'ironwork' : 'walnut'
  const beam = metal ? 0xd8d8d0 : 0x9a8270
  f.horizontal(0,4.142,0,w,d,id==='bar'?0x8d7c66:metal?0x968c72:0x8f8a7d,'limewash',false)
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
    if (!metal && i%2===0) for (const s of [-1,1]) {
      const x=s*w*.224
      f.beam([x,3.81,v],[x,3.24,v],.026,black,'iron',5)
      pendant(f,x,v,glow[id],id!=='bar')
    }
  }
  f.relief(0,3.96,d/2-.13,.22,.27,d-.26,beam,timber,true)
  if (metal) for (const [i,[x,y,z]] of STATION_LAMPS.entries()) {
    stationLamp(world,x,y,z)
    // Soot on the ceiling above each lamp.
    world.frame(x,z).horizontal(0,4.139,0,1.3,1.3,0xffffff,'stain',false,art.grime.tiles[8+i%4])
  }
  if (id==='metro') {
    // A thin framed board on two rods: seen end-on it is four centimetres of dark wood.
    f.relief(0,3.28,.022,2.66,.6,.044,0x3a2c20,'walnut',true)
    for (const side of [f,f.child(0,0,Math.PI)]) side.plane(0,3.28,.025,2.56,.52,cream,'sign',art.signs.tiles[3])
    for (const u of [-1.1,1.1]) f.beam([u,3.56,0],[u,4.14,0],.012,black,'iron',5)
  }
}

function counter(b,world,art) {
  const f=world.frame(b.x,b.z)
  const club = b.room==='bar'
  const metro = b.room==='metro'
  const body = 'walnut'
  f.relief(0,b.h/2,b.d/2,b.w,b.h,b.d,metro?0xb89474:0xa18975,body,true)
  f.relief(0,b.h-.016,b.d/2+.044,b.w+.09,.099,b.d+.088,metro?0xd8b088:0xd2b298,'walnut',true)
  walls(b,world.frame,(face,w) => {
    face.relief(0,b.h-.119,.014,w,.018,.029,metro?brass:0x6b5630,'iron')
    face.relief(0,.139,.015,w,.158,.052,black,'iron')
    const count = Math.floor(w/.58)
    for (let i=0;i<count;++i) {
      const u=(i+.5-.5*count)*w/count
      face.relief(u,.516,.014,w/count-.12,.537,.018,metro?[0x8c6a4e,0x7d5c44,0x967458][i%3]:[0x8d735f,0x6e5848,0x9c826c][i%3],body)
      // The station's panels are raised and fielded, rubbed pale where knees and cases have caught them.
      if (metro) {
        face.plane(u,.516,.029,w/count-.24,.41,[0xbe9a78,0xae8a6a,0xc9a582][i%3],body)
        face.plane(u+((i*7)%3-1)*.04,.3,.0295,w/count-.34,.05+(i%3)*.018,0xd9bb98,body)
      }
      for (const s of [-1,1]) {
        face.relief(u,.516+s*.28,.026,w/count-.08,.028,.02,metro?(s>0?0xd2ac84:0x6e503a):(s>0?0xc3a68c:0x5c483a),'walnut')
        face.relief(u+s*(w/count-.11)/2,.516,.026,.028,.54,.02,0x6b5646,'walnut')
      }
    }
    if (club) barRail(face,w)
    else if (metro && w>=1) {
      face.beam([-w/2+.06,.21,.13],[w/2-.06,.21,.13],.028,brass,'iron',6)
      for (const u of [-w/2+.2,w/2-.2]) face.beam([u,.21,.13],[u,.14,0],.016,brass,'iron',4)
    }
    if (metro) {
      // The front edge of the top, worn through the varnish.
      face.relief(0,b.h+.034,.066,w*.9,.006,.022,0xf0d2ac,'walnut')
    }
  })
  if (!metro) {
    if (club) barTop(f,b,art)
    else caseTop(f,b,art)
    return
  }
  bookingCounter(f,b,art)
}

export function buildRooms(world,art,random,high,scene) {
  for (const b of boxes) {
    if (b.kind==='wall') {
      const room = rooms.find(s => s.id===b.room)
      walls(b,world.frame,(f,w) => wallSection(f,w,b,room,art,random,high))
    }
    if (b.kind==='counter') counter(b,world,art)
  }
  for (const room of rooms) {
    roomSigns(room,world,art)
    roomInterior(room,world,art,high)
  }
  furnish(world.frame(0,0),art,scene)
  stationFurnish(world.frame(0,0),art)
}

function swingLamp() {
  const lamp = new THREE.Group()
  lamp.name = 'Blackwater / gallery swinging lamp'
  lamp.position.set(sites[1].x,4.12,sites[1].z)
  const part = (geometry,material,y) => {
    const mesh = new THREE.Mesh(geometry,material)
    mesh.position.y = y
    mesh.layers.set(1)
    lamp.add(mesh)
  }
  const iron = new THREE.MeshStandardMaterial({ color:0x17130f, roughness:.6, metalness:.5 })
  const enamel = new THREE.MeshStandardMaterial({ color:0x1f3b30, roughness:.35, metalness:.25 })
  // White enamel inside the shade, lit warm by its own bulb.
  const lining = new THREE.MeshBasicMaterial({ color:0xc98f52, side:THREE.BackSide })
  const glowing = new THREE.MeshBasicMaterial({ color:new THREE.Color(0xffc486).multiplyScalar(1.6) })
  part(new THREE.CylinderGeometry(.012,.012,1.14,5),iron,-.57)
  part(new THREE.CylinderGeometry(.05,.06,.09,10),iron,-1.16)
  const shade = new THREE.CylinderGeometry(.07,.29,.2,20,1,true)
  part(shade,enamel,-1.29)
  part(shade,lining,-1.29)
  part(new THREE.SphereGeometry(.065,10,8),glowing,-1.37)
  return lamp
}

export function addInteriorLighting(group,clock) {
  const light = new THREE.PointLight(0xffd4a4,0,7.8,2)
  light.name = 'Blackwater / pooled interior light'
  group.add(light)
  const hang = swingLamp()
  group.add(hang)
  let room
  group.userData.tick = (time,camera) => {
    const sway = Math.sin(time*1.9)*.17, drift = Math.sin(time*1.3+.8)*.07
    hang.rotation.set(drift,0,sway)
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
    if (room.id==='gallery') {
      light.position.set(hang.position.x+Math.sin(sway)*1.4,hang.position.y-Math.cos(sway)*1.4,hang.position.z-Math.sin(drift)*1.4)
    }
    const fade=THREE.MathUtils.smoothstep(other-distance,0,1.35)
    light.intensity = (room.id==='bar'?17:24)*fade*(1-THREE.MathUtils.smoothstep(distance,0,1.6))
  }
}
